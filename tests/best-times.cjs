// Finish times and personal bests: node tests/best-times.cjs (serve the repo first, see custom-car.cjs)
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
(async()=>{
  const browser=await chromium.launch({headless:true,...(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{}),args:['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
  try{
    const page=await browser.newPage({viewport:{width:1000,height:650}});
    const errors=[]; page.on('pageerror',e=>errors.push(e.message));
    page.on('console',m=>{ if(m.type()==='error')errors.push(m.text()); });
    const url=process.env.GARAGE_URL||'http://127.0.0.1:8765';
    await page.goto(url); await page.evaluate(()=>localStorage.clear()); await page.reload();
    await page.waitForFunction(()=>window.__garageVR); await page.click('#playBtn');
    const r=await page.evaluate(()=>{
      const g=window.__garageVR,s=g.state,out={}; g.renderer.setAnimationLoop(null);
      const key=(k,on)=>dispatchEvent(new KeyboardEvent(on?'keydown':'keyup',{key:k}));
      const dodge=()=>{ const a=g.rivals.filter(r=>r.dist-s.race.dist>0&&r.dist-s.race.dist<22).sort((p,q)=>p.dist-q.dist)[0];
        const goal=a?[-2.9,0,2.9].filter(l=>Math.abs(l-a.x)>2).sort((p,q)=>Math.abs(p-s.carX)-Math.abs(q-s.carX))[0]:s.carX;
        return Math.max(-1,Math.min(1,(goal-s.carX)*1.2)); };
      // one race on the sprint track; returns the finish time and the clock on the last frame
      const run=gas=>{ let n=0,clock=0,label=''; g.startRace(); s.countdown=0; if(gas)key('w',true);
        while(s.mode==='drive'&&n++<12000){ s.steer=dodge(); if(s.race){ clock=s.race.time; if(n===600)label=g.dashLabel(); } g.updateDrive(1/60); }
        if(gas)key('w',false); s.steer=0; return {time:s.lastTime,newBest:s.newBest,best:s.best.kustom.sprint,clock,label}; };
      g.doTrack('sprint');
      out.noBestAtStart=s.best.kustom.sprint===undefined&&/No best time yet/.test(document.getElementById('toast').textContent);
      const first=run(true), slow=run(false);
      out.first=first; out.slow=slow;
      out.firstIsBest=first.newBest===true&&first.best===first.time&&first.time>900/60&&first.time<90;
      out.finishBeforeLastFrame=first.time<=first.clock+1/60+.05&&first.time>=first.clock-.1;
      out.slowerKeepsBest=slow.time>first.time&&slow.newBest===false&&s.best.kustom.sprint===first.time;
      out.dashShowsTimes=/⏱ 0:\d\d/.test(slow.label)&&/Best /.test(slow.label);
      out.buttonShowsBest=document.getElementById('trackBtn').textContent.includes('⭐ '+g.fmtTime(first.time));
      // a faster drive replaces the best
      s.best.kustom.sprint=89.9; const quick=run(true); out.fasterReplaces=quick.newBest===true&&s.best.kustom.sprint===quick.time&&quick.time<89.9;
      // leaving early never records a time
      const before=s.best.kustom.sprint; g.startRace(); s.countdown=0; for(let i=0;i<200;i++)g.updateDrive(1/60); g.handleAction({type:'exitDrive'});
      out.quitNoTime=s.best.kustom.sprint===before&&s.mode==='garage';
      out.fmt=[g.fmtTime(0),g.fmtTime(9.94),g.fmtTime(65.25),g.fmtTime(600)].join(' ');
      g.saveGame(); out.saved=JSON.parse(localStorage.getItem(g.SAVE_KEY)).best.kustom.sprint===s.best.kustom.sprint;
      // a hand-edited save with impossible times is ignored on load
      const d=JSON.parse(localStorage.getItem(g.SAVE_KEY));
      d.best={kustom:{sprint:1,desert:100.04,mesa:'fast',bogus:5},sedan:{mesa:200},pickup:'x',spaceship:{sprint:30}};
      localStorage.setItem(g.SAVE_KEY,JSON.stringify(d));
      return out; });
    await page.reload(); await page.waitForFunction(()=>window.__garageVR);
    r.loaded=await page.evaluate(()=>window.__garageVR.state.best);
    // a v13 save (one best per track) loads as the Arroyo Custom's times
    r.oldSave=await page.evaluate(()=>{ const g=window.__garageVR,d=JSON.parse(localStorage.getItem(g.SAVE_KEY));
      d.best={sprint:40,desert:70.2}; localStorage.setItem(g.SAVE_KEY,JSON.stringify(d)); return true; });
    await page.reload(); await page.waitForFunction(()=>window.__garageVR);
    r.oldSave=await page.evaluate(()=>window.__garageVR.state.best);
    console.log(JSON.stringify(r,null,1));
    assert.ok(r.noBestAtStart,'no best time before the first race');
    assert.ok(r.firstIsBest,'first finished race sets the best time');
    assert.ok(r.finishBeforeLastFrame,'finish time is the moment the line is crossed');
    assert.ok(r.slowerKeepsBest,'a slower race keeps the old best');
    assert.ok(r.dashShowsTimes,'windshield readout shows the race clock and the best time');
    assert.ok(r.buttonShowsBest,'track button shows the best time');
    assert.ok(r.fasterReplaces,'a faster race replaces the best');
    assert.ok(r.quitNoTime,'leaving early records no time');
    assert.equal(r.fmt,'0:00.0 0:09.9 1:05.3 10:00.0');
    assert.ok(r.saved,'best time is saved');
    assert.deepEqual(r.loaded,{kustom:{desert:100},sedan:{mesa:200},pickup:{},hotrod:{}},'only possible times for real cars load from a save');
    assert.deepEqual(r.oldSave,{kustom:{sprint:40,desert:70.2},sedan:{},pickup:{},hotrod:{}},'a v13 save keeps its times on the Arroyo Custom');
    assert.deepEqual(errors,[],'no page errors');
    console.log('best-times: all checks passed');
  } finally { await browser.close(); }
})().catch(e=>{ console.error(e); process.exit(1); });
