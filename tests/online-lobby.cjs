// Friend-room safety in the page: node tests/online-lobby.cjs (serve the repo on 8765 first).
// Leaving mid-race clears the room, solo driving waits while in a room, no decal charge is used,
// nothing a server sends can become page code, and the button hides when no server is set up.
const {chromium}=require('playwright'); const assert=require('node:assert/strict');
const {spawn}=require('node:child_process'); const net=require('node:net'), path=require('node:path');
const freePort=()=>new Promise(r=>{ const s=net.createServer().listen(0,'127.0.0.1',()=>{ const p=s.address().port; s.close(()=>r(p)); }); });
(async()=>{
  const port=await freePort();
  const server=spawn(process.execPath,[path.join(__dirname,'..','server','race-server.mjs')],{env:{...process.env,PORT:String(port)},stdio:['ignore','pipe','inherit']});
  await new Promise(r=>server.stdout.once('data',r));
  const {WebSocketServer}=require(path.join(__dirname,'..','server','node_modules','ws'));
  const evilPort=await freePort(), evil=new WebSocketServer({port:evilPort,host:'127.0.0.1'});
  evil.on('connection',ws=>ws.on('message',raw=>{ const m=JSON.parse(raw); if(m.t==='create'){ ws.send(JSON.stringify({t:'you',slot:1}));
    ws.send(JSON.stringify({t:'lobby',code:'AB<img src=x onerror="window.__pwned=1">',track:'sprint',hostSlot:1,players:[{slot:'<img src=x onerror="window.__pwned=2">',car:'<b>x</b>',paint:'red'},{slot:2,car:'__proto__',paint:3}]})); } }));
  const browser=await chromium.launch({headless:true,args:['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--mute-audio']});
  const base=process.env.GARAGE_URL||'http://127.0.0.1:8765';
  const open=async(q,host)=>{ const c=await browser.newContext({viewport:{width:900,height:600}}); const p=await c.newPage(); const errs=[]; p.on('pageerror',e=>errs.push(e.message)); p.errs=errs;
    await p.goto((host||base)+'/'+q); await p.waitForFunction(()=>window.__garageVR,null,{timeout:90000}); await p.click('#playBtn'); await p.evaluate(()=>window.__garageVR.renderer.setAnimationLoop(null)); return p; };
  try{
    const out={};
    // the button hides on a page not served from this machine and with no server set (same page through another host name)
    const lan=await open('',base.replace('127.0.0.1','127.0.0.2')).catch(()=>null);
    if(lan){ out.hiddenOffMachine=await lan.evaluate(()=>document.querySelector('#onlineBtn').classList.contains('hidden')); await lan.context().close(); }
    const q='?server='+encodeURIComponent('ws://127.0.0.1:'+port);
    const a=await open(q), b=await open(q);
    out.shownLocal=await a.evaluate(()=>!document.querySelector('#onlineBtn').classList.contains('hidden'));
    await a.click('#onlineBtn'); await a.click('#onlineMakeBtn'); await a.waitForFunction(()=>/^[A-Z]{4}$/.test(document.querySelector('#onlineCode').textContent));
    const code=await a.textContent('#onlineCode');
    await b.click('#onlineBtn'); await b.fill('#onlineCodeIn',code); await b.click('#onlineJoinBtn'); await b.waitForFunction(()=>window.__garageVR.net.slot===2);
    await b.click('#onlineClose');
    out.chip=await b.textContent('#onlineBtn');
    // starting a solo race leaves the room (works in VR too), then the guest joins again
    out.soloLeaves=await b.evaluate(()=>{ const g=window.__garageVR; g.startRace(); const r=g.state.mode==='drive'&&!g.state.race.online&&g.net.slot===0&&/Left friend room/.test(document.querySelector('#toast').textContent); g.endDrive(false); return r; });
    await a.waitForFunction(()=>document.querySelectorAll('#onlinePlayers .lobbyRow:not(.dim)').length===1);
    await b.evaluate(()=>window.__garageVR.openOnline()); await b.fill('#onlineCodeIn',code); await b.click('#onlineJoinBtn'); await b.waitForFunction(()=>window.__garageVR.net.slot>0); await b.click('#onlineClose');
    // a friend race uses no decal charge
    await b.evaluate(()=>{ const s=window.__garageVR.state; s.decal='flames'; s.decals.flames=3; });
    for(const p of [a,b])await p.evaluate(()=>{ const g=window.__garageVR,s=g.state; let last=performance.now();
      setInterval(()=>{ const n=performance.now(),dt=Math.min(.05,(n-last)/1000); last=n; if(s.mode==='drive'&&s.race&&s.race.online){ if(s.countdown<=0)dispatchEvent(new KeyboardEvent('keydown',{key:'w'})); g.updateDrive(dt);} },16); });
    await a.click('#onlineStart');
    await b.waitForFunction(()=>window.__garageVR.net.results,null,{timeout:90000});
    out.noCharge=await b.evaluate(()=>window.__garageVR.state.decals.flames===3);
    // after the race both are back in the lobby; a second race starts and the guest leaves mid-race
    await a.evaluate(()=>window.__garageVR.openOnline()); await a.waitForFunction(()=>!document.querySelector('#onlineStart').disabled); await a.click('#onlineStart');
    await b.waitForFunction(()=>window.__garageVR.state.mode==='drive'&&window.__garageVR.state.countdown<=0,null,{timeout:15000}); await b.waitForTimeout(1500);
    await b.evaluate(()=>window.__garageVR.handleAction({type:'exitDrive'}));
    out.leftClean=await b.evaluate(()=>{ window.__garageVR.openOnline(); return !document.querySelector('#onlineJoinRow').classList.contains('hidden')&&document.querySelector('#onlineRoom').classList.contains('hidden')&&window.__garageVR.net.slot===0; });
    out.soloAfterLeave=await b.evaluate(()=>{ document.querySelector('#onlineClose').click(); const g=window.__garageVR; g.startRace(); const r=g.state.mode==='drive'&&!g.state.race.online; g.endDrive(false); return r; });
    // a hostile server cannot run code in the page
    const c=await open('?server='+encodeURIComponent('ws://127.0.0.1:'+evilPort));
    await c.click('#onlineBtn'); await c.click('#onlineMakeBtn'); await c.waitForTimeout(800);
    out.noScript=await c.evaluate(()=>!window.__pwned&&!document.querySelector('#onlineCard img'));
    out.cleaned=await c.evaluate(()=>document.querySelector('#onlinePlayers').textContent);
    // ?server= that is not ws(s) is refused
    const d=await open('?server='+encodeURIComponent('javascript:alert(1)'));
    out.badSchemeRefused=await d.evaluate(()=>{ document.querySelector('#onlineBtn').click(); return true; }) && await d.evaluate(()=>document.querySelector('#onlineBtn').classList.contains('hidden'));
    out.errors=[a,b,c,d].flatMap(p=>p.errs);
    console.log(JSON.stringify(out,null,1));
    for(const k of ['shownLocal','soloLeaves','noCharge','leftClean','soloAfterLeave','noScript','badSchemeRefused'])assert.equal(out[k],true,k);
    if('hiddenOffMachine' in out)assert.equal(out.hiddenOffMachine,true,'hiddenOffMachine');
    assert.match(out.chip,/Room [A-Z]{4}/); assert.match(out.cleaned,/Car 2 · .*Arroyo Custom/); assert.deepEqual(out.errors,[]);
    console.log('PASS: friend rooms: leaving clears the room, a solo race leaves the room, no decal charge, no page code from a server, button only when set up.');
  } finally { await browser.close(); server.kill(); evil.close(); }
})().catch(e=>{ console.error(e); process.exit(1); });
