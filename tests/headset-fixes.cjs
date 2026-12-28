// Joey's v11 headset report (drift, floating cars, slowing down on full gas): node tests/headset-fixes.cjs (serve the repo first, see custom-car.cjs)
// Fakes the headset session and gamepads. It proves the logic, NOT the feel on a real Quest.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
(async()=>{
  const browser=await chromium.launch({headless:true,...(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{}),args:['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
  try{
    const page=await browser.newPage({viewport:{width:900,height:600}});
    const errors=[]; page.on('pageerror',e=>errors.push(e.message));
    page.on('console',m=>{ if(m.type()==='error')errors.push(m.text()); });
    await page.goto(process.env.GARAGE_URL||'http://127.0.0.1:8765');
    await page.waitForFunction(()=>window.__garageVR); await page.click('#playBtn');
    // 1. unlocked cars: parked, on the floor, inside the walls (the real render loop runs here)
    await page.evaluate(()=>{ const g=window.__garageVR; g.state.coins=1000; g.collectibles.forEach(e=>g.handleAction({type:'collect',entry:e})); window.__yaw=g.collectibles.map(e=>e.group.rotation.y); });
    await page.waitForTimeout(1500);
    const cars=await page.evaluate(()=>{ const g=window.__garageVR,V=g.camera.position.constructor,v=new V();
      return g.collectibles.map((e,i)=>{ const o={kind:e.kind,turned:Math.abs(e.group.rotation.y-window.__yaw[i]),low:9,x0:9,x1:-9}; e.group.updateMatrixWorld(true);
        e.group.traverse(m=>{ if(!m.isMesh||m.geometry.type==='PlaneGeometry')return; const a=m.geometry.attributes.position; /* not the soft shadow */
          for(let k=0;k<a.count;k++){ v.fromBufferAttribute(a,k).applyMatrix4(m.matrixWorld); o.low=Math.min(o.low,v.y); o.x0=Math.min(o.x0,v.x); o.x1=Math.max(o.x1,v.x); } });
        g.handleAction({type:'collect',entry:e}); o.picked=g.state.car===e.kind; return o; }); });
    console.log(JSON.stringify(cars));
    for(const c of cars){ assert.equal(c.turned,0,c.kind+' stays parked'); assert.ok(Math.abs(c.low-.18)<.03,c.kind+' stands on the floor '+c.low);
      assert.ok(c.x0>-8.13&&c.x1<8.13,c.kind+' is inside the side walls'); assert.ok(c.picked,c.kind+' can be picked'); }
    const r=await page.evaluate(()=>{
      const g=window.__garageVR,s=g.state,xr=g.renderer.xr,out={}; g.renderer.setAnimationLoop(null); g.selectCar('kustom');
      const V=g.camera.position.constructor,Q=g.rig.quaternion.constructor;
      const mk=h=>({handedness:h,targetRayMode:'tracked-pointer',targetRaySpace:h,gripSpace:h,
        gamepad:{axes:[0,0,0,0],buttons:Array.from({length:6},()=>({pressed:false,touched:false,value:0}))}});
      const L=mk('left'),R=mk('right'),session={inputSources:[L,R]};
      xr.isPresenting=true; xr.getSession=()=>session; xr.getReferenceSpace=()=>({}); xr.getFrame=()=>({getPose:()=>({transform:{position:new V(0,-5,0),orientation:new Q()}})});
      g.camera.position.set(0,1.4,0); g.camera.quaternion.identity(); g.spawnWait=1;
      const tick=(n,each)=>{ for(let i=0;i<n;i++){ g.updateVRInput(1/72); if(s.mode==='drive'){ g.updateDrive(1/72); if(s.mode==='drive')g.placeSeatRig(); } if(each)each(); } };
      const stick=(c,x,y,touched)=>{ c.gamepad.axes[2]=x; c.gamepad.axes[3]=y; c.gamepad.buttons[3].touched=touched; };
      const trig=(c,v)=>{ c.gamepad.buttons[0].value=v; c.gamepad.buttons[0].pressed=v>.1; };
      const moved=(c,x,y,touched)=>{ g.rig.position.set(4.5,0,7); const a=g.rig.position.clone(); stick(c,x,y,touched); tick(72); stick(c,0,0,false); return g.rig.position.distanceTo(a); };
      // 2. drift: nobody touching the stick, or a thumb only resting on it, never moves you; a push still does
      tick(3); out.noThumbNoWalk=[L,R].every(c=>[.2,.35,.55].every(d=>moved(c,0,d,false)===0&&moved(c,d,0,false)===0));
      out.restingThumb=moved(L,0,.22,true)===0; out.oldBrowserDrift=moved(L,0,.22,undefined)===0;
      const slow=moved(L,0,.5,true),fast=moved(L,0,1,true); out.pushWalks=slow>.4&&fast>slow*1.5; out.fullPushAlwaysCounts=moved(L,0,1,false)>1;
      stick(L,0,.34,false); out.board=/left 0 \/ 0\.3/.test(g.stickText()); stick(L,0,0,false);
      // 3. full gas in a race: reaches full speed and holds it to the finish, whatever the other fingers do
      const race=(alone,each)=>{ g.startRace(); s.countdown=0; trig(R,.88); const log={reached:0,low:99,at:0}; let best=4,n=0;
        while(s.mode==='drive'&&n++<72*150){ if(alone)g.rivals.forEach((q,i)=>{ q.dist=-500-i*20; }); each(n); tick(1); if(s.mode!=='drive')break;
          if(s.speed>39.5)log.reached=1; if(log.reached&&s.speed<log.low){ log.low=s.speed; log.at=Math.round(s.race.dist); } }
        trig(R,0); trig(L,0); stick(R,0,0,false); stick(L,0,0,false); if(s.mode==='drive')g.handleAction({type:'exitDrive'}); log.low=+log.low.toFixed(1); return log; };
      const runs={}; g.TRACKS.forEach(t=>{ g.doTrack(t.id);
        runs[t.id+' hands off']=race(true,()=>{});
        runs[t.id+' finger resting on brake']=race(true,n=>trig(L,.15+.3*Math.abs(Math.sin(n/40))));
        runs[t.id+' steering with the stick pulled back']=race(true,n=>stick(R,Math.sin(n/60)*.7,.75,true));
        runs[t.id+' leaning on the road edge']=race(true,()=>stick(R,1,0,true)); });
      g.doTrack('desert'); let gone=0;
      runs['gas hand lost for half a second']=race(true,n=>{ gone=n>900&&n%400<36; session.inputSources=gone?[L]:[L,R]; }); session.inputSources=[L,R];
      runs['door to door with a rival']=race(false,()=>{ g.rivals.forEach((q,i)=>{ q.dist=i?-500-i*20:s.race.dist+.5; q.x=q.tx=s.carX+1.7; }); });
      out.runs=runs; out.fullGasHolds=Object.values(runs).every(x=>x.reached&&x.low>=39.4);
      // a rival behind may close in, but is never faster than your flat-out speed (downhill boost aside, which every car gets)
      let worst=-9; ['easy','normal','hard'].forEach(lv=>[0,12].forEach(level=>['kustom','pickup','hotrod'].forEach(car=>{ g.selectCar(car); s.level=level; g.doRivals(lv); g.startRace(); s.countdown=0; trig(R,1);
        for(let i=0;i<72*25&&s.mode==='drive';i++){ s.race.dist=Math.max(s.race.dist,Math.max(...g.rivals.map(q=>q.dist))+60); tick(1); if(i>72*15&&s.race)g.rivals.forEach(q=>worst=Math.max(worst,q.v-Math.max(0,-g.sumBends(g.track().hills,q.dist-20)[1]*30,-g.sumBends(g.track().hills,q.dist)[1]*30)-40-g.CAR_SPECS[car].feel.top)); }
        trig(R,0); if(s.mode==='drive')g.handleAction({type:'exitDrive'}); })));
      out.worstRivalEdge=+worst.toFixed(2); out.noUnfairCatchUp=worst<.3; g.selectCar('kustom'); g.doRivals('normal');
      // the brake still brakes: a real squeeze stops the car, also with the gas down, and letting go of the gas slows it
      const sp=(gas,brake,sec)=>{ g.startRace(); s.countdown=0; s.speed=s.wasSpeed=38; g.rivals.forEach((q,i)=>q.dist=-500-i*20); trig(R,gas); trig(L,brake); tick(72*sec); const v=s.speed; trig(R,0); trig(L,0); g.handleAction({type:'exitDrive'}); return +v.toFixed(1); };
      out.brake=[sp(0,1,2.5),sp(1,1,2.5),sp(0,.6,3.5),sp(0,0,4)]; out.brakeWorks=out.brake[0]===0&&out.brake[1]===0&&out.brake[2]===0&&out.brake[3]<20;
      return out; });
    console.log(JSON.stringify(r,null,1));
    for(const k of ['noThumbNoWalk','restingThumb','oldBrowserDrift','pushWalks','fullPushAlwaysCounts','board','fullGasHolds','noUnfairCatchUp','brakeWorks'])assert.equal(r[k],true,k);
    assert.deepEqual(errors,[]);
    console.log('PASS: no drift, parked cars, full gas stays full speed. Real headset still required.');
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
