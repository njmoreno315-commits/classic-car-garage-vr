// Drive any collected car: node tests/drive-cars.cjs (serve the repo first, see custom-car.cjs)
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
      const toast=()=>document.getElementById('toast').textContent;
      const entry=k=>g.collectibles.find(e=>e.kind===k);
      const key=(k,on)=>dispatchEvent(new KeyboardEvent(on?'keydown':'keyup',{key:k}));
      // no cones, so every car is measured on the same clear road
      const step=n=>{ for(let i=0;i<n;i++){ g.conesPool.forEach(c=>c.visible=false); g.updateDrive(1/60); } };
      // only the Arroyo Custom at the start; a locked car cannot be picked
      out.startKustom=s.car==='kustom'&&g.driveKind==='kustom';
      g.selectCar('hotrod'); out.lockedRefused=s.car==='kustom'&&/Collect the T-Bucket Rod first/.test(toast());
      out.oneCarButton=!/next/.test(document.getElementById('carBtn').textContent);
      // collect all three, then tapping an owned car picks it
      s.coins=1000; ['sedan','pickup','hotrod'].forEach(k=>g.handleAction({type:'collect',entry:entry(k)}));
      out.collected=g.collectibles.every(e=>e.owned)&&s.car==='kustom';
      g.handleAction({type:'collect',entry:entry('pickup')});
      out.tapPicks=s.car==='pickup'&&g.driveKind==='pickup'&&/Desert Pickup is your car/.test(toast())&&s.coins===1000-80-140-220;
      out.hoverSaysDrive=g.actionLabel({type:'collect',entry:entry('pickup')})==='DRIVE 1955 Desert Pickup';
      // the HUD button cycles through the owned cars and back
      const seen=[]; for(let i=0;i<4;i++){ g.doCar(); seen.push(s.car); }
      out.cycle=seen.join(',');
      // each car: one visible body in the drive holder, its eye on the seat, its own wheel and needle
      const kinds=['kustom','sedan','pickup','hotrod'], feel={};
      for(const k of kinds){
        g.selectCar(k); g.startDrive(false); s.countdown=0;
        const bodies=Object.keys(g.driveBodies).filter(n=>g.driveBodies[n].visible);
        const parts=g.driveCar.userData.parts, b=g.driveBodies[k];
        g.driveCar.updateMatrixWorld(true);
        const wheelP=parts.wheelMount.getWorldPosition(new g.camera.position.constructor());
        const eyeW=g.SEAT_EYE.clone(); g.driveCar.localToWorld(eyeW);
        // let it settle at cruise, then floor it
        step(60*8); const cruise=s.speed; key('w',true); step(90);
        const gas15=s.speed; step(60*10); const top=s.speed; key('w',false);
        // steering: from the centre, full left for half a second
        s.carX=0; s.steerAngle=0; s.speed=s.wasSpeed=22; s.steer=-1; step(30); const moved=-s.carX; s.steer=0;
        // the dirt shoulder
        for(let i=0;i<60*8;i++){ s.carX=3.4; step(1); } const dirt=s.speed;
        feel[k]={bodies:bodies.join(','),name:g.driveCar.name,wheelDist:+eyeW.distanceTo(wheelP).toFixed(2),
          wheelBelow:+(eyeW.y-wheelP.y).toFixed(2),cruise:+cruise.toFixed(1),gas15:+gas15.toFixed(1),top:+top.toFixed(1),
          steer:+moved.toFixed(2),dirt:+dirt.toFixed(1),hasNeedle:!!parts.speedNeedle,
          hudY:+g.driveHud.position.y.toFixed(2),eyeY:g.SEAT_EYE.y};
        g.handleAction({type:'exitDrive'});
      }
      out.feel=feel;
      // a race in the hot rod: rivals bump your real body, which sits ahead of the seat
      g.selectCar('hotrod'); g.startRace(); s.countdown=0; out.raceShift=g.driveShift;
      step(60*6);
      out.raceInHotrod=g.driveKind==='hotrod'&&s.mode==='drive';
      g.handleAction({type:'exitDrive'});
      // each car keeps its own best time on each track
      const race=()=>{ g.startRace(); s.countdown=0; let n=0; key('w',true);
        while(s.mode==='drive'&&n++<20000){ const a=g.rivals.filter(q=>q.dist-s.race.dist>-3&&q.dist-s.race.dist<22).sort((p,q)=>p.dist-q.dist)[0];
          const goal=a?[-2.9,0,2.9].filter(l=>Math.abs(l-a.x)>2).sort((p,q)=>Math.abs(p-s.carX)-Math.abs(q-s.carX))[0]:s.carX;
          s.steer=Math.max(-1,Math.min(1,(goal-s.carX)*1.2)); step(1); }
        key('w',false); s.steer=0; return s.lastTime; };
      g.doTrack('sprint'); g.selectCar('sedan'); out.noBestYet=/Sprint[^\n]*: No best time yet/i.test(toast())||/No best time yet/.test(toast());
      const tSedan=race(); out.sedanMsg=/NEW BEST in the Skyline Sedan/.test(toast());
      g.selectCar('pickup'); out.pickupNoBest=s.best.pickup.sprint===undefined&&/No best time yet/.test(toast());
      const tPickup=race(); out.perCar=s.best.sedan.sprint===tSedan&&s.best.pickup.sprint===tPickup&&s.best.kustom.sprint===undefined;
      out.buttonIsThisCar=document.getElementById('trackBtn').textContent.includes('⭐ '+g.fmtTime(tPickup));
      g.selectCar('sedan'); out.buttonFollowsCar=document.getElementById('trackBtn').textContent.includes('⭐ '+g.fmtTime(tSedan))&&/Best /.test(toast());
      out.times={sedan:tSedan,pickup:tPickup};
      // cannot swap cars mid-drive
      g.selectCar('sedan'); g.startDrive(false); g.selectCar('kustom'); out.noSwapMidDrive=g.driveKind==='sedan'; g.handleAction({type:'exitDrive'});
      // the choice is saved, and a save naming a car you do not own is ignored
      g.selectCar('pickup'); g.saveGame(); out.saved=JSON.parse(localStorage.getItem(g.SAVE_KEY)).car==='pickup';
      const d=JSON.parse(localStorage.getItem(g.SAVE_KEY)); s.car='kustom';
      d.car='spaceship'; localStorage.setItem(g.SAVE_KEY,JSON.stringify(d)); g.loadGame(); out.bogusIgnored=s.car==='kustom';
      d.car='sedan'; localStorage.setItem(g.SAVE_KEY,JSON.stringify(d)); g.loadGame(); out.loaded=s.car==='sedan';
      // draw calls in the drive scene for the heaviest car
      g.selectCar('hotrod'); g.startDrive(false); s.countdown=0; for(let i=0;i<5;i++)g.updateDrive(1/60);
      g.renderer.info.autoReset=true; g.renderer.render(g.scene,g.camera); out.driveCalls=g.renderer.info.render.calls;
      g.handleAction({type:'exitDrive'});
      d.car='hotrod'; d.owned=[true,true,false]; localStorage.setItem(g.SAVE_KEY,JSON.stringify(d)); /* checked after a reload */
      return out;
    });
    // a fresh page: a saved car you do not own falls back to the Arroyo Custom; one you own comes back
    await page.reload(); await page.waitForFunction(()=>window.__garageVR);
    r.notOwnedIgnored=await page.evaluate(()=>window.__garageVR.state.car==='kustom'&&window.__garageVR.driveKind==='kustom');
    await page.evaluate(()=>{ const g=window.__garageVR,d=JSON.parse(localStorage.getItem(g.SAVE_KEY)); d.car='pickup'; localStorage.setItem(g.SAVE_KEY,JSON.stringify(d)); });
    await page.reload(); await page.waitForFunction(()=>window.__garageVR);
    r.reloaded=await page.evaluate(()=>window.__garageVR.state.car==='pickup'&&window.__garageVR.driveKind==='pickup'&&/Desert Pickup/.test(document.getElementById('carBtn').textContent));
    console.log(JSON.stringify(r,null,1));
    const f=r.feel;
    for(const [k,v] of Object.entries({startKustom:1,lockedRefused:1,oneCarButton:1,collected:1,tapPicks:1,hoverSaysDrive:1,
      raceInHotrod:1,noBestYet:1,sedanMsg:1,pickupNoBest:1,perCar:1,buttonIsThisCar:1,buttonFollowsCar:1,noSwapMidDrive:1,saved:1,notOwnedIgnored:1,bogusIgnored:1,loaded:1,reloaded:1}))assert.equal(r[k],true,k);
    assert.equal(r.cycle,'hotrod,kustom,sedan,pickup');
    for(const k of ['kustom','sedan','pickup','hotrod']){
      assert.equal(f[k].bodies,k,k+' shows only its own body');
      assert.ok(f[k].hasNeedle,k+' needle');
      assert.ok(f[k].wheelDist>.45&&f[k].wheelDist<.75,k+' wheel within reach '+f[k].wheelDist);
      assert.ok(f[k].wheelBelow>.12&&f[k].wheelBelow<.4,k+' wheel below the eye '+f[k].wheelBelow);
      assert.ok(Math.abs(f[k].hudY-(f[k].eyeY-1.4))<1e-6,k+' hud at eye');
    }
    assert.equal(f.kustom.name,'Arroyo Custom');
    // each car has its own feel
    assert.ok(f.hotrod.top>f.sedan.top+.5&&f.sedan.top>f.kustom.top+1,'hot rod has the best top speed, then the sedan');
    assert.ok(f.pickup.top<f.kustom.top-1,'pickup is slower flat out');
    assert.ok(f.pickup.dirt>f.kustom.dirt+4&&f.hotrod.dirt<f.kustom.dirt,'pickup is happy on the dirt, hot rod is not');
    assert.ok(f.hotrod.steer>f.kustom.steer*1.15&&f.sedan.steer<f.kustom.steer*.9,'hot rod steers quickest, sedan slowest');
    assert.ok(f.hotrod.gas15-f.hotrod.cruise>f.sedan.gas15-f.sedan.cruise+1&&f.pickup.gas15-f.pickup.cruise>f.sedan.gas15-f.sedan.cruise+1,'hot rod and pickup pick up faster than the sedan');
    assert.ok(r.raceShift>1,'hot rod body sits ahead of the seat');
    assert.ok(r.driveCalls<200,'drive draw calls '+r.driveCalls);
    assert.deepEqual(errors,[]);
    console.log('drive-cars: all checks passed');
  } finally { await browser.close(); }
})().catch(e=>{ console.error(e); process.exit(1); });
