// Online room races, 3 browsers through the local room server: node tests/online-race.cjs
// (serve the repo on 8765 first, see custom-car.cjs; the test starts its own room server).
// Car 1 makes a room, Cars 2 and 3 join by code, all race Cactus Sprint in real time.
// Car 3 drops out. Car 2's page cheats: it teleports its own car near the line, and the server removes it.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const {spawn}=require('node:child_process');
const net=require('node:net'), path=require('node:path');
const freePort=()=>new Promise(r=>{ const s=net.createServer().listen(0,'127.0.0.1',()=>{ const p=s.address().port; s.close(()=>r(p)); }); });
(async()=>{
  const port=await freePort();
  const server=spawn(process.execPath,[path.join(__dirname,'..','server','race-server.mjs')],{env:{...process.env,PORT:String(port)},stdio:['ignore','pipe','inherit']});
  await new Promise(r=>server.stdout.once('data',r));
  const browser=await chromium.launch({headless:true,...(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{}),args:['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--mute-audio']});
  try{
    const url=(process.env.GARAGE_URL||'http://127.0.0.1:8765')+'/?server='+encodeURIComponent('ws://127.0.0.1:'+port);
    const errors=[], pages=[];
    for(let i=0;i<3;i++){ const ctx=await browser.newContext({viewport:{width:900,height:600}}); const p=await ctx.newPage();
      p.on('pageerror',e=>errors.push(i+': '+e.message)); p.on('console',m=>{ if(m.type()==='error'&&!/net::|WebSocket/.test(m.text()))errors.push(i+': '+m.text()); });
      await p.goto(url); await p.waitForFunction(()=>window.__garageVR,null,{timeout:90000}); await p.click('#playBtn');
      await p.evaluate(()=>window.__garageVR.renderer.setAnimationLoop(null)); // drawing is not needed and three pages would starve each other
      await p.evaluate(i=>{ window.__garageVR.state.paint=[1,2,4][i]; window.__garageVR.doTrack('sprint'); },i); pages.push(p); }
    const [a,b,c]=pages;
    // Car 1 makes a room; the code shows in the dialog
    await a.click('#onlineBtn'); await a.click('#onlineMakeBtn');
    await a.waitForFunction(()=>/^[A-Z]{4}$/.test(document.querySelector('#onlineCode').textContent));
    const code=await a.textContent('#onlineCode');
    assert.equal(await a.isDisabled('#onlineStart'),true,'cannot start alone');
    // a wrong code is refused, then Cars 2 and 3 type the right one
    await b.click('#onlineBtn'); await b.fill('#onlineCodeIn','ZZZZ'); await b.click('#onlineJoinBtn');
    await b.waitForFunction(()=>/No room/.test(document.querySelector('#onlineStatus').textContent));
    for(const p of [b,c]){ if(p===c)await p.click('#onlineBtn'); await p.fill('#onlineCodeIn',code.toLowerCase()); await p.click('#onlineJoinBtn');
      await p.waitForFunction(()=>window.__garageVR.net.slot>0); }
    await a.waitForFunction(()=>document.querySelectorAll('#onlinePlayers .lobbyRow:not(.dim)').length===3);
    const lobby=await c.textContent('#onlinePlayers');
    assert.match(lobby,/Car 1.*Car 2.*Car 3 .*\(you\)/s); assert.equal(await c.isVisible('#onlineStart'),false,'only the host sees Start');
    // every page drives itself in real time at 60 fps, full gas from GO, steering around anyone ahead
    for(const [i,p] of pages.entries())await p.evaluate(i=>{ const g=window.__garageVR,s=g.state; g.renderer.setAnimationLoop(null);
      const D=window.__drive={go:null,maxJump:0,snaps:0,samples:0,claimedFinish:null,remoteSeen:0};
      const key=(k,on)=>dispatchEvent(new KeyboardEvent(on?'keydown':'keyup',{key:k}));
      const orig=g.netMessage; let last=performance.now(), prev=null;
      const ws0=()=>g.net.ws; setInterval(()=>{ const w=ws0(); if(w&&!w.__counted){ w.__counted=true; w.addEventListener('message',e=>{ if(e.data.includes('"snap"'))D.snaps++; }); } },50);
      setInterval(()=>{ const now=performance.now(), dt=Math.min(.05,(now-last)/1000); last=now;
        if(s.mode!=='drive'||!s.race||!s.race.online)return;
        if(s.countdown<=0&&D.go==null){ D.go=g.serverNow(); key('w',true); }
        g.updateDrive(dt); if(!s.race)return;
        if(s.race.waiting&&D.claimedFinish==null)D.claimedFinish=g.serverNow()-g.net.startAt;
        // smoothness of an honest car (Car 1 watches Car 3 until it drops, the others watch Car 1): movement between frames beyond its speed
        const other=g.net.slot===1?3:1, o=g.net.dropped[other]?null:g.remoteAt(other,g.serverNow()-150);
        if(o&&D.go!=null){ D.samples++; if(prev)D.maxJump=Math.max(D.maxJump,Math.abs(o.d-prev.d-o.v*dt)); prev=o; if(g.net.cars[other]&&g.net.cars[other].visible)D.remoteSeen++; }
        const ahead=g.net.roster.filter(p=>p.slot!==g.net.slot).map(p=>g.remoteAt(p.slot,g.serverNow()-150)).filter(o=>o&&o.d-s.race.dist>0&&o.d-s.race.dist<14)[0];
        s.steer=ahead?Math.max(-1,Math.min(1,((Math.abs(ahead.x-2.1)<3.3?ahead.x-2.1:ahead.x+2.1)-s.carX)*1.2)):0;
      },16); },i);
    await a.click('#onlineStart');
    await Promise.all(pages.map(p=>p.waitForFunction(()=>window.__drive.go!=null,null,{timeout:15000})));
    const go=await Promise.all(pages.map(p=>p.evaluate(()=>window.__drive.go)));
    // Car 2's page cheats 3 s in: it puts its own car 20 m from the line
    await b.waitForTimeout(3000); await b.evaluate(()=>{ window.__garageVR.state.race.dist=880; });
    // Car 3 drops out 8 s into the race
    await c.waitForTimeout(5000); const cDist=await c.evaluate(()=>window.__garageVR.state.race.dist); await c.close();
    const results=await Promise.all([a,b].map(p=>p.waitForFunction(()=>window.__garageVR.net.results,null,{timeout:90000}).then(h=>h.jsonValue())));
    const info=await Promise.all([a,b].map(p=>p.evaluate(()=>({D:window.__drive,mode:window.__garageVR.state.mode,toast:document.querySelector('#toast').textContent,last:window.__garageVR.state.lastPlace,lastTime:window.__garageVR.state.lastTime,races:window.__garageVR.state.races,track:window.__garageVR.state.track,
      raceBtn:!document.querySelector('#raceBtn').classList.contains('hidden')}))));
    const fastest=(await import('../server/rooms.mjs')).fastest('kustom','sprint').tMin;
    const out={code,go,goSpread:Math.max(...go)-Math.min(...go),cDist:+cDist.toFixed(0),results:results[0].list,info,fastest,errors};
    console.log(JSON.stringify(out,null,1));
    assert.ok(out.goSpread<150,'every screen says GO within 150 ms');
    assert.deepEqual(results[0],results[1],'the same results on every screen');
    const list=results[0].list, byslot=Object.fromEntries(list.map(r=>[r.slot,r]));
    assert.equal(byslot[3].status,'dropped','the dropped player is listed as dropped');
    assert.equal(byslot[1].status,'finished','the honest car finished after the drop and the cheat');
    assert.equal(byslot[1].place,1,'the honest car wins');
    assert.equal(byslot[2].status,'removed','the teleporting page is removed by the server');
    assert.ok(info[1].D.claimedFinish<6000,'the cheating page believed it finished in under 6 s');
    assert.ok(info.every(x=>x.D.snaps/ (fastest/1000) >= 10),'10+ updates a second');
    assert.ok(info.every(x=>x.D.maxJump<3),'other cars glide: no jump over 3 m between frames ('+info.map(x=>x.D.maxJump.toFixed(2))+')');
    assert.ok(info.every(x=>x.D.remoteSeen>60),'the other car was on screen');
    assert.ok(info.every(x=>x.D.samples>200),'enough frames sampled');
    // back in the garage with the server's place and time, the solo track restored
    const h=info[0]; assert.equal(h.mode,'garage'); assert.equal(h.last,1); assert.equal(h.lastTime,Math.round(byslot[1].time/100)/10); assert.equal(h.races,1); assert.match(h.toast,/Room results/); assert.equal(h.raceBtn,true);
    const ch=info[1]; assert.equal(ch.mode,'garage'); assert.equal(ch.races,0,'the removed car earns no race'); assert.match(ch.toast,/removed/);
    assert.deepEqual(errors,[]);
    console.log('PASS: online room race, 3 browsers, code join, shared countdown, smooth cars, server finish, drop, teleport cheat removed.');
  } finally { await browser.close(); server.kill(); }
})().catch(e=>{ console.error(e); process.exit(1); });
