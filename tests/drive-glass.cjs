// v30 clear side view: node tests/drive-glass.cjs (serve the repo first, see custom-car.cjs)
// Joey's headset test of v28: "blue boxes to the right and left of the car when racing block the view".
// They were the 3D steer arrows (0.8 x 0.7 m, at eye height either side of the road).
// v31: the buttons live in one control panel; folded it stays out of the view, and open it never covers the road ahead.
// From the driver's eye, looking ahead and to the sides: no drive button in the view at or just
// below the horizon, no showroom glass on the car you drive, and no glass pane beside your head.
// Parked cars keep the showroom glass.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
(async()=>{
  const browser=await chromium.launch({headless:true,...(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{}),args:['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--mute-audio']});
  try{
    const page=await browser.newPage({viewport:{width:1000,height:650}});
    const errors=[]; page.on('pageerror',e=>errors.push(e.message)); page.on('console',m=>{ if(m.type()==='error')errors.push(m.text()); });
    await page.goto(process.env.GARAGE_URL||'http://127.0.0.1:8765'); await page.waitForFunction(()=>window.__garageVR); await page.click('#playBtn');
    await page.evaluate(()=>{ window.__garageVR.collectibles.forEach(e=>{ e.owned=true; }); });

    const showroom=m=>m&&m.transparent&&Math.abs(m.opacity-.4)<1e-6&&m.color&&m.color.getHex()===0x9fc6d2;
    for(const kind of ['kustom','sedan','pickup','hotrod']){
      const r=await page.evaluate(kind=>{
        const g=window.__garageVR,s=g.state; g.renderer.setAnimationLoop(null);
        g.selectCar(kind); g.startRace(); s.countdown=0; s.lookYaw=0; s.lookPitch=0;
        g.updateDrive&&g.updateDrive(1/72);
        const car=g.driveCar; g.scene.updateMatrixWorld(true);
        const eye=car.localToWorld(new THREE.Vector3(-.38,g.CAR_SPECS[kind].eye[1],.30)); /* the seat eye, in every car */
        const q=new THREE.Quaternion(); car.getWorldQuaternion(q);
        const showroom=m=>m&&m.transparent&&Math.abs(m.opacity-.4)<1e-6&&m.color&&m.color.getHex()===0x9fc6d2;
        let glassMeshes=0, showroomMeshes=0;
        car.traverse(o=>{ if(o.isMesh&&o.visible&&o.material&&o.material.transparent&&o.material.depthWrite===false){ glassMeshes++; if(showroom(o.material))showroomMeshes++; } });
        const bad=[];
        /* v31 control panel: folded it is a small tab, open it sits at one of three spots */
        const hudHits=(yaws,pitches)=>{ const out=[]; g.scene.updateMatrixWorld(true); const hud=[]; g.driveHud.traverse(o=>{ if(o.isMesh)hud.push(o); });
          for(const yawDeg of yaws)for(const pitchDeg of pitches){
            const yaw=yawDeg*Math.PI/180,pitch=pitchDeg*Math.PI/180;
            const dir=new THREE.Vector3(-Math.sin(yaw)*Math.cos(pitch),Math.sin(pitch),-Math.cos(yaw)*Math.cos(pitch)).applyQuaternion(q);
            const rc=new THREE.Raycaster(eye,dir,.05,40); rc.camera=g.camera;
            for(const h of rc.intersectObjects(hud,false)){ let o=h.object,vis=true; while(o){ if(o.visible===false)vis=false; o=o.parent; }
              if(vis)out.push(`${yawDeg}°/${pitchDeg}° at ${h.distance.toFixed(2)} m`); } }
          return out; };
        const sweep=[]; for(let y=-110;y<=110;y+=5)sweep.push(y);
        const ahead=[]; for(let y=-30;y<=30;y+=5)ahead.push(y);
        g.setCtrlPanel(false);
        if(!g.ctrlTab.visible||g.ctrlBoard.visible)bad.push('the panel does not start folded to the tab');
        for(const h of hudHits(sweep,[4,0,-3]))bad.push('folded tab in the view: '+h);
        g.setCtrlPanel(true);
        g.PANEL_SPOTS.forEach((sp,n)=>{ while(g.ctrlPanel.spot!==n)g.moveCtrlPanel();
          for(const h of hudHits(ahead,[4,0,-3]))bad.push(`open panel (${sp.name}) covers the road ahead: `+h); });
        g.moveCtrlPanel(); /* back to the dash spot */
        let under=0; g.ctrlBoard.traverse(o=>{ if(o.material&&o.material.depthTest!==false)under++; }); g.ctrlTab.traverse(o=>{ if(o.material&&o.material.depthTest!==false)under++; });
        if(under)bad.push(`${under} panel piece(s) can be hidden by the car`);
        /* v32: every label sits centred inside its button, and the panel is see-through */
        for(const btn of [g.ctrlTabBtn,g.steerL3d,g.steerR3d,g.soundBtn3d,g.exitBtn3d,g.moveBtn3d,g.hideBtn3d]){
          const pl=btn.userData.plate, t=btn.userData.text, w=pl.geometry.parameters.width, h=pl.geometry.parameters.height;
          const img=t.material.map.image, tsx=t.scale.x/img.width, textW=(img.width-52)*tsx, textH=(img.height-36)*tsx;
          const label=g.actionLabel(btn.userData.action)||'tab';
          if(textW>w*.82||textH>h*.75)bad.push(`${label}: label ${textW.toFixed(3)} x ${textH.toFixed(3)} m does not fit its ${w} x ${h} m button`);
          if(Math.abs(t.position.x)>1e-6||Math.abs(t.position.y)>1e-6)bad.push(`${label}: label is not centred`);
          if(!(pl.material.transparent&&pl.material.opacity<1))bad.push(`${label}: button is not see-through`);
        }
        if(!(g.ctrlBack.material.transparent&&g.ctrlBack.material.opacity<=.6))bad.push('panel backing is not see-through');
        g.setCtrlPanel(false);
        for(const yawDeg of [-110,-85,-60,-35,-15,0,15,35,60,85,110])for(const pitchDeg of [0,-8]){
          const yaw=yawDeg*Math.PI/180,pitch=pitchDeg*Math.PI/180;
          const dir=new THREE.Vector3(-Math.sin(yaw)*Math.cos(pitch),Math.sin(pitch),-Math.cos(yaw)*Math.cos(pitch)).applyQuaternion(q);
          const rc=new THREE.Raycaster(eye,dir,.05,3);
          for(const h of rc.intersectObject(car,true)){
            let o=h.object,vis=true; while(o){ if(o.visible===false)vis=false; o=o.parent; }
            const m=h.object.material; if(!vis||!m||!m.transparent)continue;
            if(showroom(m)||m.opacity>.2)bad.push(`${yawDeg}°/${pitchDeg}°: glass ${m.opacity} at ${h.distance.toFixed(2)} m`);
            else if(Math.abs(yawDeg)>=60&&h.distance<1.2)bad.push(`${yawDeg}°/${pitchDeg}°: a glass pane beside your head at ${h.distance.toFixed(2)} m`);
          }
        }
        if(kind==='kustom'){ /* the Arroyo's old side vent windows stood at x ±.75, y 1.10-1.40, z -.48 */
          const body=car.children.find(c=>c.visible&&c.isObject3D&&c.children.length>0);
          for(const sx of [-1,1]){ const t=body.localToWorld(new THREE.Vector3(sx*.75,1.25,-.48)), d=t.clone().sub(eye);
            for(const h of new THREE.Raycaster(eye,d.clone().normalize(),.05,d.length()+.1).intersectObject(car,true)){
              const m=h.object.material; if(m&&m.transparent&&m.depthWrite===false)bad.push(`vent window still at x ${sx*.75}`); } }
        }
        g.endDrive(); return {glassMeshes,showroomMeshes,bad};
      },kind);
      assert.equal(r.showroomMeshes,0,`${kind}: the car you drive has no showroom glass`);
      assert.deepEqual(r.bad,[],`${kind}: nothing blocks the view ahead and to the sides`);
      console.log(`ok ${kind}: control panel out of the road view, folded and at all 3 spots; ${r.glassMeshes} glass piece(s), all see-through, none beside your head`);
    }

    // the parked cars in the garage keep the showroom glass
    const parked=await page.evaluate(()=>{ const g=window.__garageVR; let n=0; const inDrive=new Set(); g.driveCar.traverse(o=>inDrive.add(o));
      g.scene.traverse(o=>{ const m=o.material; if(o.isMesh&&!inDrive.has(o)&&m&&m.transparent&&Math.abs(m.opacity-.4)<1e-6&&m.color&&m.color.getHex()===0x9fc6d2)n++; }); return n; });
    assert.ok(parked>0,'parked cars still use the showroom glass');
    console.log(`ok parked cars: ${parked} showroom glass piece(s) unchanged`);
    assert.deepEqual(errors,[],'no page errors');
    console.log('drive-glass: all checks passed');
  } finally { await browser.close(); }
})().catch(e=>{ console.error(e); process.exit(1); });
