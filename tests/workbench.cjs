// Workbench tools (v35): node tests/workbench.cjs (serve the repo first, see custom-car.cjs)
// Fakes the WebXR session like vr-controls.cjs. It proves the logic, NOT the feel on a real Quest.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
(async()=>{
  const browser=await chromium.launch({headless:true,...(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{}),args:['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--mute-audio']});
  try{
    const page=await browser.newPage({viewport:{width:900,height:600}});
    const errors=[]; page.on('pageerror',e=>errors.push(e.message));
    page.on('console',m=>{ if(m.type()==='error')errors.push(m.text()); });
    await page.goto(process.env.GARAGE_URL||'http://127.0.0.1:8765');
    await page.waitForFunction(()=>window.__garageVR);
    await page.click('#playBtn');
    const r=await page.evaluate(()=>{
      const g=window.__garageVR,xr=g.renderer.xr,out={};
      const V=g.rig.position.constructor,Q=g.rig.quaternion.constructor;
      g.renderer.setAnimationLoop(null);
      const btn=()=>({pressed:false,value:0});
      const mk=h=>({handedness:h,targetRayMode:'tracked-pointer',targetRaySpace:h+'R',gripSpace:h+'G',
        gamepad:{axes:[0,0,0,0],buttons:[0,0,0,0,0,0].map(btn)}});
      const L=mk('left'),Rt=mk('right'),pose={};
      const setPose=(k,p,q)=>pose[k]={transform:{position:p,orientation:q||new Q()}};
      ['left','right'].forEach(h=>{setPose(h+'R',new V(0,1,0));setPose(h+'G',new V(0,-5,0));});
      const session={inputSources:[L,Rt]};
      xr.isPresenting=true; xr.getSession=()=>session; xr.getReferenceSpace=()=>({}); xr.getFrame=()=>({getPose:s=>pose[s]});
      const tick=(n=1,dt=1/72)=>{for(let i=0;i<n;i++){g.updateVRInput(dt);}};
      const pressBtn=(s,i,on)=>{s.gamepad.buttons[i].pressed=on;s.gamepad.buttons[i].value=on?1:0;};
      const wait=ms=>{const t=performance.now();while(performance.now()-t<ms);};
      const head=()=>{g.rig.updateMatrixWorld(true);return g.rig.localToWorld(g.camera.position.clone());};
      const at=o=>{g.scene.updateMatrixWorld(true);return o.getWorldPosition(new V());};
      const toolAt=t=>at(g.benchToolsByName[t]).add(new V(0,.12,0));
      // right-hand ray from a given height (rig-local), under the head, at a world point
      let rayH=1;
      const rayFrom=()=>{g.rig.updateMatrixWorld(true);return g.rig.localToWorld(new V(g.camera.position.x,rayH,g.camera.position.z));};
      const aim=target=>{const o=rayFrom(),d=target.clone().sub(o).normalize().applyQuaternion(g.rig.quaternion.clone().invert());
        setPose('rightR',new V(g.camera.position.x,rayH,g.camera.position.z),new Q().setFromUnitVectors(new V(0,0,-1),d)); };
      const pick=target=>{const o=rayFrom();return g.pickFrom(o,target.clone().sub(o).normalize());};
      const press=target=>{aim(target);tick();pressBtn(Rt,0,true);tick(5);pressBtn(Rt,0,false);tick();wait(380);};
      const yawQ=a=>new Q().setFromAxisAngle(new V(0,1,0),a);
      g.rig.position.y=0; g.camera.position.set(0,1.5,0); g.camera.quaternion.identity(); g.spawnWait=1; tick(2);
      g.setPanelLayout(true);
      // three tools on the bench top, inside the garage group (hidden while racing), each baked to one mesh per material
      const names=['paint','decal','repair'];
      out.threeTools=names.every(t=>{const o=g.benchToolsByName[t];let p=o,inGarage=false;while(p){if(p===g.benchTools.parent)inGarage=true;p=p.parent;}
        const w=at(o);return inGarage&&Math.abs(w.y-g.BENCH.top)<.01&&Math.abs(w.z-g.BENCH.z)<.01&&w.x>3.6&&w.x<6;});
      out.toolsBaked=names.every(t=>g.benchToolsByName[t].userData.art.children.length<=4); // one mesh per material after bakeStatic
      out.menuHidden=!g.benchMenu.visible&&g.benchState()===null;
      // the VR sign near the start jumps you to the bench, facing it, even with the head turned
      out.signShown=g.benchSign.visible;
      g.camera.quaternion.copy(yawQ(.7)); press(at(g.benchSign));
      let h=head(); const f=new V(); g.camera.getWorldDirection(f);
      out.jumped=Math.hypot(h.x-g.BENCH_SPOT.x,h.z-g.BENCH_SPOT.z)<.05;
      out.facesBench=f.z<-.99;
      // stay where the jump put you: head turned .7, rig turned back, so you face the bench
      // from a child's and an adult's hand height, every tool is hit by its own ray
      const heights=[1.0,1.5];
      out.toolPicks=heights.every(y=>{rayH=y;return names.every(t=>{const p=pick(toolAt(t));return p&&p.action.type==='benchTool'&&p.action.tool===t;});});
      rayH=1.2;
      // spray gun opens the colours; every swatch is reachable from both heights; picking one paints the car
      press(toolAt('paint')); out.paintOpens=g.benchState()==='paint'&&g.benchMenu.visible&&g.benchPages.paint.visible&&!g.benchPages.decal.visible;
      out.tagsHidden=names.every(t=>!g.benchToolsByName[t].userData.tag.visible);
      out.swatchPicks=heights.every(y=>{rayH=y;return g.benchSwatchBtns.every((b,i)=>{const p=pick(at(b));return p&&p.action.type==='paintPick'&&p.action.index===i;});});
      rayH=1.2; press(at(g.benchSwatchBtns[5])); out.painted=g.state.paint===5&&g.benchState()==='paint';
      // stickers switch the menu to decals; buying one spends coins; "No decal" takes it off
      press(toolAt('decal')); out.decalOpens=g.benchState()==='decal'&&g.benchPages.decal.visible&&!g.benchPages.paint.visible;
      out.decalPicks=heights.every(y=>{rayH=y;return Object.keys(g.benchDecalBtns).every(id=>{const p=pick(at(g.benchDecalBtns[id]));return p&&p.action.type==='decal'&&p.action.id===id;});});
      rayH=1.2; g.state.coins=500; press(at(g.benchDecalBtns.flames)); out.decalBought=g.state.decal==='flames'&&g.state.coins===380;
      press(at(g.benchDecalBtns.none)); out.decalOff=g.state.decal===null;
      // the same tool again puts the menu away
      press(toolAt('decal')); out.sameToolCloses=g.benchState()===null&&!g.benchMenu.visible&&names.every(t=>g.benchToolsByName[t].userData.tag.visible);
      // the wrench opens repair; its button does one repair step
      const r0=g.state.repairs; press(toolAt('repair')); out.repairOpens=g.benchState()==='repair';
      out.repairPicks=heights.every(y=>{rayH=y;const p=pick(at(g.benchRepairBtn));return p&&p.action.type==='repair';});
      rayH=1.2; press(at(g.benchRepairBtn)); out.repaired=g.state.repairs===r0+1;
      // walking away puts it away
      g.rig.position.set(0,0,8.2); g.benchTick(); out.walkAwayCloses=g.benchState()===null;
      // driving hides the sign and closes the menu; coming back shows the sign again
      g.openBench('paint'); g.startDrive(); out.driveCloses=g.benchState()===null&&!g.benchSign.visible&&!g.benchTools.parent.visible;
      g.endDrive(); out.signBack=g.benchSign.visible&&g.state.mode==='garage';
      // the sign is VR only
      g.setPanelLayout(false); out.signVrOnly=!g.benchSign.visible;
      out.version=g.VERSION;
      return out;
    });
    console.log(JSON.stringify(r));
    for(const k of Object.keys(r)){ if(k!=='version')assert.equal(r[k],true,k); }
    assert.equal(errors.length,0,'page errors: '+errors.join(' | '));
    console.log('workbench ok');
  } finally { await browser.close(); }
})().catch(e=>{ console.error(e); process.exit(1); });
