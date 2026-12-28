// Headset menu pauses the game: node tests/menu-pause.cjs (serve the repo first, see custom-car.cjs)
// Fakes the VR session's "menu open" signal. It proves the logic, NOT that a real Quest sends it the same way.
// SHOTS=dir saves pictures of the paused and resumed view.
const {chromium}=require('playwright');
const assert=require('node:assert/strict'),fs=require('node:fs');
(async()=>{
  const browser=await chromium.launch({headless:true,...(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{}),args:['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--autoplay-policy=no-user-gesture-required']});
  try{
    const page=await browser.newPage({viewport:{width:900,height:600}});
    const errors=[]; page.on('pageerror',e=>errors.push(e.message));
    page.on('console',m=>{ if(m.type()==='error')errors.push(m.text()); });
    await page.goto(process.env.GARAGE_URL||'http://127.0.0.1:8765');
    await page.waitForFunction(()=>window.__garageVR); await page.click('#playBtn');
    const words=await page.evaluate(()=>document.body.innerText+document.getElementById('hint').textContent);
    assert.ok(!/oculus/i.test(words)&&/Meta Quest/.test(words),'the page says Meta Quest, not Oculus');
    const r=await page.evaluate(async()=>{
      const g=window.__garageVR,s=g.state,xr=g.renderer.xr,out={shots:{}}; g.renderer.setAnimationLoop(null);
      const V=g.camera.position.constructor,Q=g.rig.quaternion.constructor;
      const mk=(h,x)=>({handedness:h,targetRayMode:'tracked-pointer',targetRaySpace:x,gripSpace:x,
        gamepad:{axes:[0,0,0,0],buttons:Array.from({length:6},()=>({pressed:false,touched:false,value:0}))}});
      const L=mk('left',-.2),R=mk('right',.2),session=new EventTarget();
      session.inputSources=[L,R]; session.visibilityState='visible';
      xr.isPresenting=true; xr.getSession=()=>session; xr.getReferenceSpace=()=>({});
      xr.getFrame=()=>({getPose:x=>({transform:{position:new V(x,1.2,-.45),orientation:new Q()}})});
      g.attachSessionInput(session); g.camera.position.set(0,1.4,0); g.camera.quaternion.identity();
      const tick=n=>{ for(let i=0;i<n;i++){ g.updateVRInput(1/72); if(s.mode==='drive')g.updateDrive(1/72); if(s.mode==='drive')g.placeSeatRig(); } };
      const press=(c,i,v)=>{ c.gamepad.buttons[i]={pressed:v>.1,touched:v>0,value:v}; };
      const vis=v=>{ session.visibilityState=v; session.dispatchEvent(new Event('visibilitychange')); };
      const wait=ms=>new Promise(f=>setTimeout(f,ms));
      const shot=n=>{ g.camera.updateProjectionMatrix(); xr.isPresenting=false; g.renderer.render(g.scene,g.camera); out.shots[n]=g.renderer.domElement.toDataURL('image/png'); xr.isPresenting=true; };
      const snap=()=>JSON.stringify([s.race&&s.race.dist,s.race&&s.race.time,s.speed,s.carX,s.countdown,s.driveTime,s.driveCoins,g.rivals.map(q=>[q.dist,q.x])]);
      const handsSeen=()=>g.handBones.visible||g.handBalls.visible||g.rayVisuals.some(v=>v.group.visible);
      // a race at speed with the gas down
      g.startRace(); s.countdown=0; press(R,0,1); tick(72*6); await wait(150);
      out.racing=s.speed>25&&handsSeen()&&g.audioState==='running';
      const before=snap(); vis('visible-blurred'); await wait(150);
      out.quietAtOnce=g.audioState==='suspended'; out.goneAtOnce=!handsSeen();
      tick(72*4); out.frozen=snap()===before; out.stillNoHands=!handsSeen(); out.sign=g.vrToast.visible; shot('paused');
      // nothing on the controllers works: hold B to leave, stick, A
      press(R,5,1); press(R,4,1); R.gamepad.axes[2]=1; tick(72*2); out.ignored=s.mode==='drive'&&snap()===before;
      await wait(100); out.staysQuiet=g.audioState==='suspended'; press(R,4,0); R.gamepad.axes[2]=0;
      // menu closes with B still held: hands back, 3-2-1, then on with the same speed
      vis('visible'); tick(1); out.handsBack=handsSeen(); tick(72*2); out.waits=snap()===before&&g.resumeWait>0&&s.mode==='drive'; shot('resuming');
      press(R,5,0); await wait(100); out.soundBack=g.audioState==='running';
      const d0=s.race.dist,t0=s.race.time; tick(73); tick(72); out.goesOn=s.race.dist>d0+20&&s.speed>25&&s.race.time>t0+.9&&s.race.time<t0+1.1;
      // a second menu during the wait starts the wait again
      vis('hidden'); vis('visible'); tick(72); vis('visible-blurred'); tick(10); vis('visible'); out.waitRestarts=g.resumeWait===3;
      // a new drive never inherits the wait
      g.endDrive(); g.startRace(); out.freshStart=g.resumeWait===0;
      // during the start countdown there is no second countdown, only the normal 3-2-1
      s.countdown=.5; vis('visible-blurred'); tick(72); vis('visible'); out.startCount=s.countdown===3&&g.resumeWait===0; tick(72*4); out.started=s.race.dist>0;
      g.endDrive();
      // garage: menu open means the trigger presses nothing, and a held trigger is not a press afterwards
      press(R,0,0); press(L,0,0); tick(3); g.rig.position.set(0,0,8.2); g.rig.rotation.set(0,0,0); g.scene.updateMatrixWorld(true);
      const b=g.repairBtn3d.getWorldPosition(new V()),o=b.clone().add(new V(0,0,1).applyQuaternion(g.panel.getWorldQuaternion(new Q())));
      const dir=b.clone().sub(o).normalize(),aim=h=>g.pressFromRay(o,dir,h,'test');
      s.repairs=0; vis('visible-blurred'); aim('a'); out.garageIgnored=s.repairs===0;
      vis('visible'); aim('b'); out.garageWorks=s.repairs===1;
      vis('visible-blurred'); press(R,0,1); tick(2); vis('visible'); const last=g.vrDebug.lastVia; tick(2); out.heldIsNoPress=g.vrDebug.lastVia===last;
      press(R,0,0); tick(2); await wait(400); press(R,0,1); tick(1); out.newPressCounts=g.vrDebug.lastVia==='gamepad trigger'; press(R,0,0);
      // leaving VR from the menu must not leave the flat-screen game stuck
      vis('hidden'); const stuck=g.menuPaused; xr.isPresenting=false; xr.dispatchEvent({type:'sessionend'}); await wait(100);
      out.leftVR=stuck&&!g.menuPaused&&g.audioState==='running';
      g.startRace(); s.countdown=0; tick(72); out.flatDrives=s.race.dist>0; g.endDrive();
      return out; });
    if(process.env.SHOTS){ fs.mkdirSync(process.env.SHOTS,{recursive:true}); for(const [n,d] of Object.entries(r.shots))fs.writeFileSync(process.env.SHOTS+'/menu-'+n+'.png',Buffer.from(d.split(',')[1],'base64')); }
    delete r.shots; console.log(JSON.stringify(r,null,1));
    for(const [k,v] of Object.entries(r))assert.equal(v,true,k);
    assert.equal(Object.keys(r).length,22); assert.deepEqual(errors,[]);
    console.log('PASS: the headset menu pauses the race, hides the hands and mutes the game. Real headset still required.');
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
