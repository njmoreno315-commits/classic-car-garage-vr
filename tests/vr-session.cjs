// v21 a whole VR visit: node tests/vr-session.cjs (serve the repo first, see custom-car.cjs)
// A stand-in headset runs the real "Enter VR" button and Three's real session code: enter, reset view, quit
// from the menu during a race, enter again. (From the ruflo test run, without the floor-height part.) It proves the logic, NOT that a real Quest behaves the same way.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const fakeHeadset=()=>{
  delete window.XRWebGLBinding; WebGL2RenderingContext.prototype.makeXRCompatible=async()=>{};
  window.XRWebGLLayer=class{ constructor(){ this.framebuffer=null; this.framebufferWidth=200; this.framebufferHeight=100; this.ignoreDepthValues=true; }
    getViewport(v){ return {x:v.eye==='left'?0:100,y:0,width:100,height:100}; } };
  window.HEAD=[0,1.7,0]; window.SPACES=[]; window.ACTIVE=null; window.ASKED=0;
  const mat=(x,y,z)=>new Float32Array([1,0,0,0,0,1,0,0,0,0,1,0,x,y,z,1]);
  const rt=(x,y,z)=>({matrix:mat(x,y,z),position:{x,y,z},orientation:{x:0,y:0,z:0,w:1},inverse:{matrix:mat(-x,-y,-z)}});
  const lens=()=>{ const n=.03,f=340; return new Float32Array([1,0,0,0,0,1,0,0,0,0,-(f+n)/(f-n),-1,0,0,-2*f*n/(f-n),0]); };
  const make=features=>{ const s=new EventTarget(); s.inputSources=[]; s.visibilityState='visible'; s.renderState={};
    s.updateRenderState=o=>Object.assign(s.renderState,o);
    /* WebXR rule: "local" and "viewer" always work in VR, "local-floor" only when it was asked for */
    s.requestReferenceSpace=async type=>{ if(!['local','viewer'].includes(type)&&!features.includes(type))throw new DOMException(type,'NotSupportedError');
      const o=new EventTarget(); o.type=type; SPACES.push(o); return o; };
    const frame={session:s,getPose:x=>x?{transform:rt(...x)}:null,
      getViewerPose:()=>({transform:rt(...HEAD),views:['left','right'].map(eye=>({eye,projectionMatrix:lens(),transform:rt(HEAD[0]+(eye==='left'?-.03:.03),HEAD[1],HEAD[2])}))})};
    s.requestAnimationFrame=cb=>requestAnimationFrame(t=>{ if(!s.dead)cb(t,frame); }); s.cancelAnimationFrame=()=>{};
    s.end=async()=>{ if(s.dead)return; s.dead=true; ACTIVE=null; s.dispatchEvent(new Event('end')); }; return s; };
  Object.defineProperty(navigator,'xr',{configurable:true,value:{isSessionSupported:async()=>true,requestSession:async(mode,init)=>{ ASKED++;
    if(ACTIVE)throw new DOMException('already in VR','InvalidStateError'); return ACTIVE=make((init&&init.optionalFeatures)||[]); }}});
};
(async()=>{
  const browser=await chromium.launch({headless:true,...(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{}),args:['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--autoplay-policy=no-user-gesture-required']});
  try{
    const page=await browser.newPage({viewport:{width:800,height:500}}),errors=[];
    page.on('pageerror',e=>errors.push(e.message)); page.on('console',m=>{ if(m.type()==='error')errors.push(m.text()); });
    await page.addInitScript(fakeHeadset); await page.goto(process.env.GARAGE_URL||'http://127.0.0.1:8765');
    await page.waitForFunction(()=>window.__garageVR);
    const until=(f,a)=>page.waitForFunction(f,a,{timeout:15000});
    const frames=n=>page.evaluate(n=>new Promise(done=>{ const next=()=>n--?requestAnimationFrame(next):done(); next(); }),n);
    const eye=()=>page.evaluate(()=>{ const g=__garageVR; g.scene.updateMatrixWorld(true); const V=g.camera.position.constructor;
      return g.driveCar.worldToLocal(g.camera.getWorldPosition(new V())).toArray(); });
    const inSeat=p=>Math.abs(p[0]+.38)<.05&&Math.abs(p[1]-1.4)<.05&&Math.abs(p[2]-.3)<.05;

    await page.click('#vrBtn'); await until(()=>__garageVR.renderer.xr.isPresenting); await frames(10);
    assert.ok(await page.evaluate(()=>document.getElementById('overlay').classList.contains('hidden')),'start card is gone');

    // Enter VR again while already in VR: nothing breaks
    await page.evaluate(()=>document.getElementById('vrBtn2').click()); await frames(5);
    assert.deepEqual(await page.evaluate(()=>[ASKED,document.getElementById('overlay').classList.contains('hidden')]),[1,true],'a second Enter VR is ignored');

    // the headset's own "reset view" during a race
    await page.evaluate(()=>{ HEAD=[.6,1.7,.5]; __garageVR.startRace(); __garageVR.state.countdown=0; }); await frames(12);
    assert.ok(inSeat(await eye()),'starts in the driver seat');
    await page.evaluate(()=>{ HEAD=[0,1.7,0]; SPACES.forEach(s=>s.dispatchEvent(new Event('reset'))); }); await frames(12);
    assert.ok(inSeat(await eye()),'still in the driver seat after reset view');

    // two controllers that both say "none": one held trigger is one press, not many
    await page.evaluate(()=>{ __garageVR.endDrive(); const mk=x=>({handedness:'none',targetRayMode:'tracked-pointer',targetRaySpace:[x,1.2,-.4],gripSpace:[x,1.2,-.4],
      gamepad:{axes:[0,0,0,0],buttons:Array.from({length:6},()=>({pressed:false,touched:false,value:0}))}});
      ACTIVE.inputSources=[mk(-.2),mk(.2)]; }); await frames(6);
    await page.evaluate(()=>{ const d=__garageVR.vrDebug; let v=d.lastVia; window.presses=0;
      Object.defineProperty(d,'lastVia',{get:()=>v,set:x=>{ v=x; window.presses++; }});
      ACTIVE.inputSources[0].gamepad.buttons[0]={pressed:true,touched:true,value:1}; });
    await page.waitForTimeout(1500);
    assert.equal(await page.evaluate(()=>window.presses),1,'one press');
    await page.evaluate(()=>{ ACTIVE.inputSources=[]; });

    // quit VR from the headset menu in the middle of a race, after the browser window changed size
    const coins=await page.evaluate(()=>{ const g=__garageVR; g.startRace(); g.state.countdown=0; g.state.driveCoins=15; return g.state.coins; });
    await page.setViewportSize({width:640,height:600});
    await page.evaluate(()=>{ ACTIVE.visibilityState='visible-blurred'; ACTIVE.dispatchEvent(new Event('visibilitychange')); });
    await frames(3); assert.ok(await page.evaluate(()=>__garageVR.menuPaused),'menu pauses');
    await page.evaluate(()=>ACTIVE.end()); await until(()=>!__garageVR.renderer.xr.isPresenting); await frames(4);
    const after=await page.evaluate(()=>{ const g=__garageVR,c=g.renderer.domElement;
      return {mode:g.state.mode,paused:g.menuPaused,coins:g.state.coins,size:[c.clientWidth,c.clientHeight],aspect:+g.camera.aspect.toFixed(3),fov:Math.round(g.camera.fov)}; });
    assert.ok(after.coins>=coins+15,'the coins picked up are kept'); delete after.coins;
    assert.doesNotMatch(await page.textContent('#toast'),/Back from VR/,'the race result stays on screen');
    assert.deepEqual(after,{mode:'garage',paused:false,size:[640,600],aspect:+(640/600).toFixed(3),fov:62},'back in the garage, nothing driving itself, picture not stretched');

    // and in again
    await page.evaluate(()=>document.getElementById('vrBtn2').click()); await until(()=>__garageVR.renderer.xr.isPresenting); await frames(10);
    assert.equal(await page.evaluate(()=>+__garageVR.rig.position.z.toFixed(1)),8.2,'second visit starts at the start spot');
    await page.evaluate(()=>ACTIVE.end()); await until(()=>!__garageVR.renderer.xr.isPresenting);

    assert.deepEqual(errors,[],'no page errors');
    console.log('vr-session: all checks passed. Real headset still required.');
  } finally { await browser.close(); }
})().catch(e=>{ console.error(e); process.exit(1); });
