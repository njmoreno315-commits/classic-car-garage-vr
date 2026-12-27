// Simulated-headset checks: node tests/vr-controls.cjs (serve the repo first, see custom-car.cjs)
// Fakes the WebXR session, poses and gamepads. It proves the logic, NOT the feel on a real Quest.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
(async()=>{
  const browser=await chromium.launch({headless:true,...(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{}),args:['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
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
      const L=mk('left'),Rt=mk('right'),pose={},down=new Q().setFromAxisAngle(new V(1,0,0),-Math.PI/2);
      const setPose=(k,p,q)=>pose[k]={transform:{position:p,orientation:q||new Q()}};
      ['left','right'].forEach(h=>{setPose(h+'R',new V(0,1,0));setPose(h+'G',new V(0,-5,0));});
      const session={inputSources:[L,Rt]};
      xr.isPresenting=true; xr.getSession=()=>session; xr.getReferenceSpace=()=>({}); xr.getFrame=()=>({getPose:s=>pose[s]});
      const tick=(n=1,dt=1/72)=>{for(let i=0;i<n;i++){g.updateVRInput(dt);if(g.state.mode==='drive'){g.updateDrive(dt);if(g.state.mode==='drive')g.placeSeatRig();}}};
      const press=(s,i,on,v)=>{s.gamepad.buttons[i].pressed=on;s.gamepad.buttons[i].value=v==null?(on?1:0):v;};
      const wait=ms=>{const t=performance.now();while(performance.now()-t<ms);};
      const head=()=>{g.rig.updateMatrixWorld(true);return g.rig.localToWorld(g.camera.position.clone());};
      const yawQ=a=>new Q().setFromAxisAngle(new V(0,1,0),a);
      const aim=target=>{ g.rig.updateMatrixWorld(true); // right-hand ray at a world point
        const o=g.rig.localToWorld(new V(0,1,0)),d=target.clone().sub(o).normalize().applyQuaternion(g.rig.quaternion.clone().invert());
        setPose('rightR',new V(0,1,0),new Q().setFromUnitVectors(new V(0,0,-1),d)); };
      // spawn: head 0.8 m off and turned 40 deg
      g.rig.position.y=0; g.camera.position.set(.8,1.2,.5); g.camera.quaternion.copy(yawQ(.7));
      g.spawnWait=2; tick(3); let h=head(); const f=new V(); g.camera.getWorldDirection(f);
      out.spawn=Math.hypot(h.x,h.z-8.2)<.01&&f.z<-.999;
      // aim + trigger repairs exactly once
      g.camera.position.set(0,1.2,0); g.camera.quaternion.identity(); g.spawnWait=1; tick(2);
      const at=o=>o.getWorldPosition(new V());
      g.panel.position.set(-2.95,1.98,4.75); g.panel.rotation.y=.62; g.panel.scale.setScalar(1); g.scene.updateMatrixWorld(true);
      aim(at(g.repairBtn3d)); tick(); press(Rt,0,true); tick(5); press(Rt,0,false); tick();
      out.repairOnce=g.state.repairs===1;
      // jump to the floor
      wait(380); aim(new V(1.5,.2,5.5)); tick(); out.marker=g.jumpMarker.visible;
      press(Rt,0,true); tick(2); press(Rt,0,false); tick(); h=head(); out.jump=Math.hypot(h.x-1.5,h.z-5.5)<.05;
      out.noCarJump=g.floorSpot(new V(0,3,3),new V(0,-3,-4.6).normalize())===null;
      // held squeeze must not move you
      press(Rt,1,true); tick(120); press(Rt,1,false); let h2=head(); out.squeezeSafe=h2.distanceTo(h)<.001;
      // snap turn pivots on an off-centre head
      g.camera.position.set(.6,1.2,.4); h=head(); Rt.gamepad.axes[2]=1; tick(); Rt.gamepad.axes[2]=0; tick(40);
      h2=head(); out.turnPivot=h2.distanceTo(h)<.001&&Math.abs(g.rigYaw+Math.PI/6)<1e-6;
      // walk straight at the car: stopped, never inside
      g.camera.position.set(0,1.2,0); press(Rt,5,true); tick(); press(Rt,5,false); tick(); L.gamepad.axes[3]=-1; 
      let inside=false; for(let i=0;i<500;i++){tick();h=head();inside=inside||g.insideCar(h.x,h.z,0);} L.gamepad.axes[3]=0; tick(60);
      out.walked=h.z<6; out.solid=!inside;
      // toast is at eye height in "local" style tracking too
      out.toast=Math.abs(g.vrToast.position.y-1.45)<.01||!g.vrToast.visible;
      // start drive while glancing 25 deg left: seat faces the road, not the glance
      g.camera.quaternion.copy(yawQ(.44)); g.startDrive(); tick(6);
      out.seatYaw=Math.abs(g.rig.rotation.y-g.driveCar.rotation.y)<1e-6; h=head();
      out.seatEye=Math.hypot(h.x-(70-.38),h.y-1.4,h.z-.3)<.02;
      g.camera.quaternion.identity();
      out.frozen=g.state.speed===0&&g.state.driveTime===60; tick(72*5+5);
      out.creep=g.state.speed>0&&g.state.speed<6;
      // gas with the ray resting on EXIT: keeps driving, speeds up
      wait(380); aim(at(g.exitBtn3d)); tick(); out.rayOnExit=g.vrDebug.hover==='EXIT DRIVE'; press(Rt,0,true); tick(72*3); out.gasNotExit=g.state.mode==='drive'&&g.state.speed>20; out.top=g.state.speed;
      press(Rt,0,false); press(L,0,true); tick(72*3); out.brakeStops=g.state.speed===0; press(L,0,false);
      // grab the wheel and turn it counter-clockwise = left
      const m=g.driveCar.userData.parts.wheelMount,grab=a=>{m.updateMatrixWorld(true);g.rig.updateMatrixWorld(true);
        setPose('rightG',g.rig.worldToLocal(m.localToWorld(new V(Math.cos(a)*.2,Math.sin(a)*.2,0))));};
      grab(0); tick(); out.glow=g.wheelGlow.visible; press(Rt,1,true); tick(); for(let a=0;a<=1;a+=.05){grab(a);tick();} tick(30);
      out.wheelLeft=g.state.steerAngle<-.3; press(Rt,1,false); setPose('rightG',new V(0,-5,0)); tick(40);
      // B tap stays, hold leaves
      press(Rt,5,true); tick(10); press(Rt,5,false); tick(); out.tapStays=g.state.mode==='drive';
      press(Rt,5,true); tick(60); out.holdExits=g.state.mode==='garage'; press(Rt,5,false); tick();
      // A on EXIT works
      g.startDrive(); tick(6); g.scene.updateMatrixWorld(true); wait(380); aim(at(g.exitBtn3d)); press(Rt,4,true); tick(); out.aExits=g.state.mode==='garage'; press(Rt,4,false);
      return out;
    });
    console.log(r);
    for(const [k,v] of Object.entries(r))assert(v,k);
    assert.deepEqual(errors,[]);
    console.log('PASS: simulated VR controls. Real headset still required.');
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
