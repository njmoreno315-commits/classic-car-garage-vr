// VR BEST v18 Quest tuning: node tests/quest-tuning.cjs (serve the repo first, see custom-car.cjs)
// Checks the picture size per headset, the frame-rate watcher and the roadside draw calls.
// SHOTS=dir saves race pictures. It proves the logic, NOT the sharpness or speed on a real Quest.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const URL0=process.env.GARAGE_URL||'http://127.0.0.1:8765';
const UA=q=>`Mozilla/5.0 (X11; Linux x86_64; ${q}) AppleWebKit/537.36 (KHTML, like Gecko) OculusBrowser/40.0 Chrome/138.0 VR Safari/537.36`;
(async()=>{
  const browser=await chromium.launch({headless:true,...(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{}),args:['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
  const errors=[];
  const open=async(ua,query)=>{ const ctx=await browser.newContext({viewport:{width:1000,height:600},...(ua?{userAgent:ua}:{})}),page=await ctx.newPage();
    page.on('pageerror',e=>errors.push(e.message)); page.on('console',m=>{ if(m.type()==='error')errors.push(m.text()); });
    await page.goto(URL0+(query||'')); await page.waitForFunction(()=>window.__garageVR); return page; };
  try{
    // 1. picture size and lens edges per headset, and the ?sharp= link
    const start=async(ua,query)=>{ const p=await open(ua,query),r=await p.evaluate(()=>{ const g=window.__garageVR; return [g.headset,g.quality.scale,g.quality.base.step]; }); await p.context().close(); return r; };
    assert.deepEqual(await start(UA('Quest 3')),['Quest 3',1.25,0]);
    assert.deepEqual(await start(UA('Quest 3S')),['Quest 3S',1.15,0]);
    assert.deepEqual(await start(UA('Quest 2')),['Quest 2',1,1],'Quest 2 keeps the v17 settings');
    assert.deepEqual(await start(),['other',1,1],'an unknown headset keeps the v17 settings');
    assert.equal((await start(UA('Quest 2'),'/?sharp=1.4'))[1],1.4); assert.equal((await start(null,'/?sharp=9'))[1],1.6,'limited'); assert.equal((await start(null,'/?sharp=abc'))[1],1);

    // 2. the frame watcher, on a Quest 3
    const page=await open(UA('Quest 3')); await page.click('#playBtn');
    const r=await page.evaluate(()=>{ const g=window.__garageVR,q=g.quality,out={}; g.renderer.setAnimationLoop(null);
      const shiny=g.garageFloor.material,run=(sec,dt)=>{ for(let t=0;t<sec;t+=dt)g.watchFrames(dt,72); };
      const good=1/72,slow=2/72;
      g.startSteady(); run(60,good); out.goodStays=q.step;
      run(1.5,slow); run(10,good); out.shortHitch=q.step;
      for(let i=0;i<20;i++){ g.watchFrames(1,72); run(1,good); } out.menuIgnored=q.step;
      run(6,slow); out.oneDown=q.step; run(6,slow); out.twoDown=q.step; out.plainFloor=g.garageFloor.material!==shiny; out.plainText=g.qualityText();
      run(30,good); out.oneBack=q.step; out.floorBack=g.garageFloor.material===shiny; run(120,good); out.onlyOnce=q.step;
      g.endSteady(); out.noCut=localStorage.getItem(g.SHARP_KEY); out.reset=q.step;
      // too slow with everything turned down: a smaller picture next time, never below 85%
      g.startSteady(); run(60,slow); g.endSteady(); out.nextScale=q.scale;
      for(let i=0;i<6;i++){ g.startSteady(); run(60,slow); g.endSteady(); } out.floorScale=q.scale;
      // 90 Hz: a headset holding 72 of 90 is late only on real misses
      g.startSteady(); for(let i=0;i<3000;i++)g.watchFrames(1/90,90); out.ninety=q.step; g.endSteady();
      return out; });
    console.log(JSON.stringify(r));
    assert.equal(r.goodStays,0); assert.equal(r.shortHitch,0,'one hitch changes nothing'); assert.equal(r.menuIgnored,0,'the headset menu is not a slow game');
    assert.equal(r.oneDown,1); assert.equal(r.twoDown,2); assert.ok(r.plainFloor&&/saving power/.test(r.plainText));
    assert.equal(r.oneBack,1); assert.ok(r.floorBack); assert.equal(r.onlyOnce,1,'one try back up per session');
    assert.equal(r.noCut,null); assert.equal(r.reset,0); assert.equal(r.nextScale,1.15); assert.equal(r.floorScale,.95,'a Quest 3 never drops below 95%'); assert.equal(r.ninety,0);
    await page.reload(); await page.waitForFunction(()=>window.__garageVR);
    assert.equal(await page.evaluate(()=>window.__garageVR.quality.scale),.95,'remembered on this headset');

    // 3. the real loop feeds the watcher from the headset's frame clock
    const loop=await open(UA('Quest 2')); await loop.click('#playBtn');
    const fed=await loop.evaluate(()=>{ const g=window.__garageVR,xr=g.renderer.xr; let cb; const was=g.renderer.setAnimationLoop; return new Promise(done=>{
      const session={inputSources:[],frameRate:72,visibilityState:'visible'}; g.startSteady(); g.quality.wait=0;
      xr.getSession=()=>session; xr.getReferenceSpace=()=>({}); xr.getFrame=()=>({getPose:()=>null}); xr.isPresenting=true;
      const isXR=g.renderer.render; g.renderer.render=()=>{}; // the flat test browser has no headset to draw to
      setTimeout(()=>{ const n=g.quality.n+g.quality.badRun+g.quality.step; g.renderer.setAnimationLoop(null); xr.isPresenting=false; g.renderer.render=isXR; done(n); },1500); }); });
    assert.ok(fed>0,'frames are counted while in VR'); await loop.context().close();

    // 4. roadside: shared models, few draw calls, still moving and following the bends
    const road=await open(); await road.click('#playBtn');
    const d=await road.evaluate(()=>{ const g=window.__garageVR,rd=g.renderer,out={}; rd.setAnimationLoop(null);
      g.startRace(); g.state.countdown=0; for(let i=0;i<400;i++)g.updateDrive(1/72);
      out.props=g.roadProps.length; out.draws=g.roadShared.length;
      const M=g.driveCar.matrix.constructor,m=new M(); let off=0,seen=0;
      g.roadShared.forEach(s=>s.holders.forEach((h,i)=>{ s.mesh.getMatrixAt(i,m); off=Math.max(off,Math.abs(m.elements[12]-h.position.x),Math.abs(m.elements[13]-h.position.y),Math.abs(m.elements[14]-h.position.z)); seen++; }));
      out.off=off; out.seen=seen; out.bends=g.roadProps.some(p=>Math.abs(p.position.x-p.userData.lx)>1);
      const z=g.roadProps[3].position.z; g.updateDrive(1/72); out.moves=g.roadProps[3].position.z!==z;
      g.rig.position.set(g.road.parent.position.x,0,0); g.camera.position.set(-.38,1.4,.36); g.camera.rotation.set(-.08,0,0); rd.info.autoReset=false; const calls=()=>{ rd.info.reset(); rd.render(g.scene,g.camera); return rd.info.render.calls; };
      g.roadShared.forEach(x=>x.mesh.visible=false); const bare=calls(); g.roadShared.forEach(x=>x.mesh.visible=true); out.calls=calls(); out.roadside=out.calls-bare; out.shot=rd.domElement.toDataURL('image/png'); return out; });
    if(process.env.SHOTS){ fs.mkdirSync(process.env.SHOTS,{recursive:true}); fs.writeFileSync(process.env.SHOTS+'/race-v18.png',Buffer.from(d.shot.split(',')[1],'base64')); }
    delete d.shot; console.log(JSON.stringify(d));
    assert.equal(d.props,62); assert.equal(d.seen,62); assert.ok(d.draws<=4,'the whole roadside is a few draws'); assert.ok(d.off<1e-3,'models sit where the props are');
    assert.ok(d.bends&&d.moves,'props move and follow the bends'); assert.equal(d.roadside,3,'the roadside costs 3 draw calls');
    assert.deepEqual(errors,[],'no page errors');
    console.log('quest tuning: all checks passed');
  } finally { await browser.close(); }
})().catch(e=>{ console.error(e); process.exit(1); });
