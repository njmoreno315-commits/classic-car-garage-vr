// v24 horsepower and decal checks: node tests/horsepower.cjs (serve the repo first, see custom-car.cjs)
// Every car shows its HP, the HP is the speed it really drives with, and each decal really changes a solo race.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
(async()=>{
  const browser=await chromium.launch({headless:true,...(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{}),args:['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--mute-audio']});
  try{
    const page=await browser.newPage({viewport:{width:1000,height:650}});
    const errors=[]; page.on('pageerror',e=>errors.push(e.message)); page.on('console',m=>{ if(m.type()==='error')errors.push(m.text()); });
    await page.goto(process.env.GARAGE_URL||'http://127.0.0.1:8765'); await page.waitForFunction(()=>window.__garageVR); await page.click('#playBtn');

    // 1. the numbers are shown, and they are the numbers the car drives with
    assert.match(await page.textContent('#carBtn'),/250 HP/,'the Car button shows the HP');
    const specs=await page.evaluate(()=>{ const g=window.__garageVR; return Object.keys(g.CAR_SPECS).map(k=>[k,g.CAR_SPECS[k].feel.top]); });
    assert.deepEqual(specs,[['kustom',0],['sedan',1.5],['pickup',-1.5],['hotrod',2.5]],'top speed comes from the HP');
    const shop=await page.evaluate(()=>{ document.getElementById('shopBtn').click(); const t=document.getElementById('shopList').textContent; document.getElementById('shopClose').click(); return t; });
    assert.match(shop,/\+25 HP/,'the shop says what Desert Flames adds');

    // a race with rivals kept out of the way and no cones: only the car and the decal decide the speed
    const run=(decal,kind,seconds)=>page.evaluate(([decal,kind,seconds])=>{
      const g=window.__garageVR,s=g.state; g.renderer.setAnimationLoop(null);
      if(kind!=='kustom'){ g.collectibles.forEach(e=>{ if(e.kind===kind)e.owned=true; }); g.selectCar(kind); } else g.selectCar('kustom');
      s.decal=decal; if(decal)s.decals[decal]=3;
      g.startRace(); s.countdown=0;
      const dash=g.dashText.userData; let start=null;
      window.dispatchEvent(new KeyboardEvent('keydown',{key:'w'}));
      let early=0, top=0; const n=Math.round(seconds*72);
      for(let i=0;i<n;i++){
        g.conesPool.forEach(c=>{ c.visible=false; });
        g.rivals.forEach(r=>{ r.dist=s.race.dist-400; r.v=0; });
        g.updateDrive(1/72);
        if(i===50)early=s.speed;
        if(i>=n-72)top+=s.speed/72;
      }
      window.dispatchEvent(new KeyboardEvent('keyup',{key:'w'}));
      const line=document.getElementById('toast').textContent;
      g.endDrive(); return {early,top,line}; },[decal,kind,seconds]);

    const plain=await run(null,'kustom',14), flames=await run('flames','kustom',14);
    const gain=flames.top-plain.top;
    assert.ok(gain>1.8&&gain<3.2,`Desert Flames adds about 2.5 m/s of top speed (got ${gain.toFixed(2)})`);
    assert.match(flames.line,/275 HP/,'the race start says 275 HP with flames'); assert.match(plain.line,/250 HP/);
    const bolt=await run('bolt','kustom',14);
    assert.ok(bolt.early>plain.early+1,`Thunder Bolt starts quicker (${bolt.early.toFixed(1)} vs ${plain.early.toFixed(1)})`);
    assert.ok(Math.abs(bolt.top-plain.top)<.6,'Thunder Bolt does not change the top speed');
    const rod=await run(null,'hotrod',14);
    assert.ok(rod.top-plain.top>1.8,'the 275 HP hot rod is faster than the 250 HP Arroyo');
    assert.match(rod.line,/275 HP/);

    // 2. Checker Dash: a stronger pull behind a rival
    const draft=decal=>page.evaluate(decal=>{
      const g=window.__garageVR,s=g.state; g.selectCar('kustom'); s.decal=decal; if(decal)s.decals[decal]=3;
      g.startRace(); s.countdown=0;
      for(let i=0;i<72*3;i++){ g.conesPool.forEach(c=>{ c.visible=false; });
        g.rivals.forEach((r,j)=>{ if(j===0){ r.dist=s.race.dist+g.driveShift+8; r.x=r.tx=s.carX; r.v=s.speed; } else { r.dist=s.race.dist-400; r.v=0; } });
        g.updateDrive(1/72); }
      const d=s.race.draft; g.endDrive(); return d; },decal);
    const d0=await draft(null), d1=await draft('checker');
    assert.ok(d0>3&&d0<3.6&&d1>5.4,`Checker Dash pulls harder in the draft (${d0.toFixed(2)} vs ${d1.toFixed(2)})`);

    // 3. Lucky Stars: grabs a coin a lane-width away
    const grab=decal=>page.evaluate(decal=>{
      const g=window.__garageVR,s=g.state; s.decal=decal; if(decal)s.decals[decal]=3;
      g.startRace(); s.countdown=0; g.updateDrive(1/72);
      g.coinsPool.forEach(c=>{ c.visible=false; }); const c=g.coinsPool[0];
      c.visible=true; c.userData.hit=false; c.userData.lane=s.carX+2; c.position.set(s.carX+2,1,0);
      const before=s.driveCoins; g.updateDrive(1/72); const got=s.driveCoins-before; g.endDrive(); return got; },decal);
    assert.equal(await grab(null),0,'a coin 2 m away is missed without Lucky Stars');
    assert.equal(await grab('stars'),5,'Lucky Stars grabs it');

    // 4. friend races: decals are off, and the dashboard says so
    const online=await page.evaluate(()=>{ const g=window.__garageVR,s=g.state; s.decal='flames'; s.decals.flames=3;
      g.startRace(); s.countdown=0; s.race.online=true; const t=g.dashLabel(); s.race.online=false; g.endDrive(); return t; });
    assert.match(online,/250 HP · decals off/);
    assert.deepEqual(errors,[]);
    console.log(`horsepower: all checks passed. Flames +${gain.toFixed(2)} m/s, bolt ${bolt.early.toFixed(1)} vs ${plain.early.toFixed(1)} m/s after 0.7 s, draft ${d0.toFixed(2)} vs ${d1.toFixed(2)}`);
  } finally { await browser.close(); }
})().catch(e=>{ console.error(e); process.exit(1); });
