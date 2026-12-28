// VR hands: node tests/vr-hands.cjs (serve the repo first, see custom-car.cjs)
// Fakes the WebXR frame, controllers and tracked hands. It proves the logic and the shapes, NOT how they feel on a real Quest.
// SHOTS=dir saves pictures of the hands.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
(async()=>{
  const browser=await chromium.launch({headless:true,...(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{}),args:['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
  try{
    const page=await browser.newPage({viewport:{width:900,height:600}});
    const errors=[]; page.on('pageerror',e=>errors.push(e.message));
    page.on('console',m=>{ if(m.type()==='error')errors.push(m.text()); });
    // capture what Enter VR asks for, without a headset
    await page.addInitScript(()=>{ window.__xrAsked=[]; Object.defineProperty(navigator,'xr',{value:{
      isSessionSupported:()=>Promise.resolve(true),
      requestSession:(mode,init)=>{ window.__xrAsked.push(init===undefined?null:init); return Promise.reject(new Error('no headset in this test')); } }}); });
    await page.goto(process.env.GARAGE_URL||'http://127.0.0.1:8765');
    await page.waitForFunction(()=>window.__garageVR);
    await page.click('#vrBtn'); await page.waitForTimeout(300);
    const asked=await page.evaluate(()=>window.__xrAsked);
    await page.click('#playBtn').catch(()=>{});
    await page.evaluate(()=>{ document.getElementById('overlay').classList.add('hidden'); });
    const r=await page.evaluate(()=>{
      const g=window.__garageVR,xr=g.renderer.xr,out={};
      const V=g.rig.position.constructor,Q=g.rig.quaternion.constructor;
      g.renderer.setAnimationLoop(null);
      const btn=()=>({pressed:false,touched:false,value:0});
      const mk=h=>({handedness:h,targetRayMode:'tracked-pointer',targetRaySpace:h+'R',gripSpace:h+'G',
        gamepad:{axes:[0,0,0,0],buttons:[0,0,0,0,0,0,0].map(btn)}});
      const L=mk('left'),Rt=mk('right'),pose={};
      const setPose=(k,p,q)=>pose[k]={transform:{position:p,orientation:q||new Q()}};
      // controllers held in front of the face, handles tipped forward like a real grip
      const tilt=new Q().setFromAxisAngle(new V(1,0,0),.96);
      setPose('leftG',new V(-.17,1.18,-.34),tilt); setPose('rightG',new V(.17,1.18,-.34),tilt);
      setPose('leftR',new V(-.17,1.2,-.4)); setPose('rightR',new V(.17,1.2,-.4));
      const joints={}; // tracked-hand joint poses, by "<hand>:<joint>"
      const frame={getPose:s=>pose[s]||null,getJointPose:s=>joints[s]||null};
      const session={inputSources:[L,Rt]};
      xr.isPresenting=true; xr.getSession=()=>session; xr.getReferenceSpace=()=>({}); xr.getFrame=()=>frame;
      g.camera.position.set(0,1.4,0); g.camera.quaternion.identity(); g.rig.position.set(0,0,8.2); g.rig.rotation.set(0,0,0);
      const tick=(n=1)=>{ for(let i=0;i<n;i++)g.updateVRInput(1/72); };
      const P=s=>g.handPts[s];
      const tipToWrist=(s,j)=>P(s)[j].distanceTo(P(s)[0]);
      tick();
      out.bothOn=g.handOn[0]&&g.handOn[1]&&g.handMode.join()==='controller,controller'&&g.handBones.visible;
      out.boneCount=g.HAND_BONES.length; out.jointCount=g.HAND_JOINTS.length;
      // the hand sits around the controller grip: wrist and fingertips within 15 cm of it
      out.onGrip=[0,1].every(s=>P(s).every(p=>p.distanceTo(pose[(s?'right':'left')+'G'].transform.position)<.15));
      // the left hand is the mirror of the right
      out.mirror=Math.abs(P(0)[9].x+P(1)[9].x)<1e-6&&Math.abs(P(0)[9].y-P(1)[9].y)<1e-6;
      // finger poses follow the controller
      const b=Rt.gamepad.buttons;
      b[0].touched=true; tick(); const restIndex=tipToWrist(1,9), restMid=tipToWrist(1,14), restThumbZ=P(1)[4].clone();
      b[0].touched=false; tick(); const point=tipToWrist(1,9);
      b[0].touched=true; b[0].value=1; b[0].pressed=true; tick(); const pulled=tipToWrist(1,9);
      b[1].value=1; b[1].pressed=true; tick(); const fist=tipToWrist(1,14);
      b[3].touched=true; tick(); const thumbOn=P(1)[4].clone(); b[3].touched=false; tick(); const thumbOff=P(1)[4].clone();
      out.poses={restIndex,point,pulled,restMid,fist};
      out.indexPoints=point>pulled+.03&&point>restIndex;
      out.gripCurls=fist<restMid-.02;
      out.thumbMoves=thumbOn.distanceTo(thumbOff)>.015;
      b.forEach(x=>{x.pressed=false;x.touched=false;x.value=0;});
      // 2 draw calls for both hands
      xr.isPresenting=false; g.scene.updateMatrixWorld(true);
      const info=g.renderer.info; info.autoReset=false; info.reset();
      const hidden=[]; g.scene.traverse(o=>{ if((o.isMesh||o.isSprite||o.isLine||o.isPoints)&&o!==g.handBones&&o!==g.handBalls&&o.visible){ o.visible=false; hidden.push(o); } });
      g.renderer.render(g.scene,g.camera); out.handCalls=info.render.calls; hidden.forEach(o=>o.visible=true); info.autoReset=true;
      xr.isPresenting=true;
      // tracked hands: build joint poses from an open (or closed) glove pose, then swap the controllers for hands
      const handSrc=h=>{ const m=new Map(); g.HAND_JOINTS.forEach(n=>m.set(n,h+':'+n)); return {handedness:h,targetRayMode:'tracked-pointer',targetRaySpace:h+'R',gripSpace:h+'G',hand:m}; };
      const placeHand=(h,curl,at)=>{ const pts=g.controllerHandPose(g.HAND_JOINTS.map(()=>new V()),h==='left',curl,curl,true);
        pts.forEach((p,j)=>{ joints[h+':'+g.HAND_JOINTS[j]]={transform:{position:p.clone().applyQuaternion(tilt).add(at),orientation:new Q()},radius:.01}; }); };
      const HL=handSrc('left'),HR=handSrc('right'); session.inputSources=[HL,HR];
      placeHand('left',.05,new V(-.17,1.18,-.34)); placeHand('right',.05,new V(.17,1.18,-.34)); tick();
      out.tracked=g.handMode.join()==='tracked,tracked'&&!g.handFist[0]&&!g.handFist[1];
      out.trackedFollows=P(1)[9].distanceTo(joints['right:index-finger-tip'].transform.position)<1e-6;
      placeHand('right',1,new V(.17,1.18,-.34)); tick(); out.fistClosed=g.handFist[1]===true&&!g.handFist[0];
      placeHand('right',.05,new V(.17,1.18,-.34)); tick(); out.fistOpens=g.handFist[1]===false;
      // lost tracking for a moment: that hand hides, nothing breaks
      delete joints['left:wrist']; tick(); out.lostHides=!g.handOn[0]&&g.handOn[1];
      // fingertip poke on REPAIR: once per push
      g.panel.position.set(-2.95,1.98,4.75); g.panel.rotation.y=.62; g.panel.scale.setScalar(1); g.scene.updateMatrixWorld(true);
      const plate=g.repairBtn3d.userData.plate; plate.updateMatrixWorld(true);
      const front=d=>{ const w=plate.localToWorld(new V(0,0,.07+d)); g.rig.updateMatrixWorld(true); return g.rig.worldToLocal(w); };
      const tipAt=(h,p)=>{ placeHand(h,.05,new V()); const off=joints[h+':index-finger-tip'].transform.position.clone();
        g.HAND_JOINTS.forEach(n=>joints[h+':'+n].transform.position.sub(off).add(p)); };
      session.inputSources=[HR]; const r0=g.state.repairs;
      tipAt('right',front(.15)); tick(3); out.noPokeFromAfar=g.state.repairs===r0;
      tipAt('right',front(.0)); tick(10); out.pokeOnce=g.state.repairs===r0+1;
      const wait=ms=>{const t=performance.now();while(performance.now()-t<ms);};
      tipAt('right',front(.2)); tick(2); wait(380); tipAt('right',front(-.01)); tick(3); out.pokeAgain=g.state.repairs===r0+2;
      tipAt('right',front(.2)); tick(2);
      // a closed fist on the rim holds the steering wheel and turns it
      g.startDrive(); g.state.countdown=0; tick(6);
      const mount=g.driveCar.userData.parts.wheelMount; mount.updateMatrixWorld(true);
      const rim=a=>{ const w=mount.localToWorld(new V(Math.cos(a)*.2,Math.sin(a)*.2,0)); g.rig.updateMatrixWorld(true); return g.rig.worldToLocal(w); };
      const fistAt=(h,p,curl)=>{ placeHand(h,curl,new V()); setPose(h+'G',p.clone()); const c=joints[h+':wrist'].transform.position.clone();
        g.HAND_JOINTS.forEach(n=>joints[h+':'+n].transform.position.sub(c).add(p)); };
      fistAt('right',rim(0),.05); tick(2); out.openHandNoGrab=!g.wheelGrabs().right;
      fistAt('right',rim(0),1); tick(2); out.fistGrabs=!!g.wheelGrabs().right;
      const s0=g.state.steerAngle; for(let i=1;i<=20;i++){ fistAt('right',rim(i*.03),1); tick(); g.updateDrive(1/72); }
      out.fistSteers=Math.abs(g.state.steerAngle-s0)>.1;
      fistAt('right',rim(.6),.05); tick(2); out.letGo=!g.wheelGrabs().right;
      g.handleAction({type:'exitDrive'});
      // not in VR: hands hidden
      xr.isPresenting=false; g.updateVRInput(1/72); out.hiddenFlat=!g.handBones.visible&&!g.handBalls.visible;
      return out;
    });
    r.askedHandTracking=asked.length>0&&!!asked[0]&&asked[0].optionalFeatures.includes('hand-tracking')&&!(asked[0].requiredFeatures||[]).includes('hand-tracking');
    r.fallsBack=asked.length>=2&&asked[1]===null;
    console.log(JSON.stringify(r,null,1));
    for(const k of ['askedHandTracking','fallsBack','bothOn','onGrip','mirror','indexPoints','gripCurls','thumbMoves','tracked','trackedFollows',
      'fistClosed','fistOpens','lostHides','noPokeFromAfar','pokeOnce','pokeAgain','openHandNoGrab','fistGrabs','fistSteers','letGo','hiddenFlat'])assert.equal(r[k],true,k);
    assert.equal(r.handCalls,2,'both hands are 2 draw calls');
    assert.deepEqual(errors,[]);
    if(process.env.SHOTS){
      // pictures: controller hands at rest, pulling the trigger and gripping, and tracked open hands
      for(const [name,setup] of [['controller-rest','rest'],['controller-pointing','point'],['controller-grip','grip'],['tracked-open','open']]){
        const png=await page.evaluate(setup=>{ const g=window.__garageVR,xr=g.renderer.xr,V=g.rig.position.constructor,Q=g.rig.quaternion.constructor;
          g.renderer.setAnimationLoop(null);
          const btn=()=>({pressed:false,touched:false,value:0}),tilt=new Q().setFromAxisAngle(new V(1,0,0),.96);
          const mk=h=>({handedness:h,targetRayMode:'tracked-pointer',targetRaySpace:h+'R',gripSpace:h+'G',gamepad:{axes:[0,0,0,0],buttons:[0,0,0,0,0,0,0].map(btn)}});
          const L=mk('left'),R=mk('right'),pose={leftG:{transform:{position:new V(-.12,1.25,-.32),orientation:tilt}},rightG:{transform:{position:new V(.12,1.25,-.32),orientation:tilt}}};
          if(setup==='point'){ R.gamepad.buttons[0].touched=false; R.gamepad.buttons[3].touched=true; L.gamepad.buttons[0].touched=false; }
          else if(setup==='grip'){ [L,R].forEach(s=>{ s.gamepad.buttons[0].touched=true; s.gamepad.buttons[0].value=1; s.gamepad.buttons[1].value=1; s.gamepad.buttons[4].touched=true; }); }
          else { [L,R].forEach(s=>{ s.gamepad.buttons[0].touched=true; s.gamepad.buttons[0].value=.1; s.gamepad.buttons[1].value=.2; s.gamepad.buttons[3].touched=true; }); }
          const joints={}; let srcs=[L,R];
          if(setup==='open'){ srcs=['left','right'].map(h=>{ const m=new Map(); g.HAND_JOINTS.forEach(n=>m.set(n,h+':'+n));
            const at=new V(h==='left'?-.12:.12,1.25,-.32), pts=g.controllerHandPose(g.HAND_JOINTS.map(()=>new V()),h==='left',0,0,false);
            pts.forEach((p,j)=>joints[h+':'+g.HAND_JOINTS[j]]={transform:{position:p.applyQuaternion(tilt).add(at),orientation:new Q()}});
            return {handedness:h,targetRayMode:'tracked-pointer',targetRaySpace:h+'R',hand:m}; }); }
          const session={inputSources:srcs}; xr.isPresenting=true; xr.getSession=()=>session; xr.getReferenceSpace=()=>({});
          xr.getFrame=()=>({getPose:s=>pose[s]||null,getJointPose:s=>joints[s]||null});
          g.rig.position.set(0,0,8.2); g.rig.rotation.set(0,0,0); g.camera.position.set(0,1.55,.3); g.camera.lookAt(0,1.22,-.3);
          g.updateHands(srcs); xr.isPresenting=false; g.renderer.render(g.scene,g.camera);
          return g.renderer.domElement.toDataURL('image/png'); },setup);
        require('fs').writeFileSync(`${process.env.SHOTS}/hands-${name}.png`,Buffer.from(png.split(',')[1],'base64'));
      }
    }
    console.log('vr-hands: all checks passed');
  } finally { await browser.close(); }
})().catch(e=>{ console.error(e); process.exit(1); });
