// v22 polish and safety fixes (from the ruflo test run, without the floor-height and auto-VR parts): node tests/store-ready.cjs (serve the repo first, see custom-car.cjs)
// Fakes the headset. It proves the logic, NOT that a real Quest behaves the same way.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const URL0=process.env.GARAGE_URL||'http://127.0.0.1:8765';
const link=q=>{ const u=new URL(URL0); u.search=q; return u.href; };
(async()=>{
  const browser=await chromium.launch({headless:true,...(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{}),args:['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--autoplay-policy=no-user-gesture-required']});
  const errors=[];
  const open=async(query='',before)=>{
    const ctx=await browser.newContext({viewport:{width:700,height:460}}),page=await ctx.newPage();
    page.on('pageerror',e=>errors.push(e.message)); page.on('console',m=>{ if(m.type()==='error')errors.push(m.text()); });
    if(before)await page.addInitScript(before);
    await page.goto(link(query)); return page; };
  const ready=p=>p.waitForFunction(()=>window.__garageVR);
  const fakeHeadset=()=>{ window.asked=[]; const xr=new EventTarget(); xr.isSessionSupported=async()=>true;
    xr.requestSession=(m,i)=>{ window.asked.push(i||null); return Promise.reject(new DOMException('needs a tap','SecurityError')); };
    Object.defineProperty(navigator,'xr',{value:xr}); };
  try{
    // 1. a plain visit: no test readouts, keys behave, switching away pauses a race
    let page=await open(); await ready(page);
    const text=()=>page.evaluate(()=>document.getElementById('card').innerText);
    assert.doesNotMatch(await text(),/VR BEST|secure-context|Attempt/,'no test readouts on the start card');
    await page.keyboard.press('Space');
    assert.equal(await page.evaluate(()=>window.__garageVR.state.repairs),0,'Space behind the start card repairs nothing');
    await page.click('#playBtn'); await page.evaluate(()=>document.activeElement.blur());
    await page.keyboard.press('Space');
    assert.equal(await page.evaluate(()=>window.__garageVR.state.repairs),1,'Space in the garage repairs once');
    // LEVEL UP shows in the repair message, not in a message of its own that is replaced at once
    const lvl=await page.evaluate(()=>{ const g=window.__garageVR; g.state.xp=95; g.state.level=1; window.__garageVR.handleAction({type:'repair'}); return [g.state.level,document.getElementById('toast').textContent]; });
    assert.equal(lvl[0],2,'level went up'); assert.match(lvl[1],/LEVEL UP! Level 2/,'LEVEL UP is in the message on screen');
    const repairsNow=await page.evaluate(()=>window.__garageVR.state.repairs);
    // typing a room code: M does not mute and Space does not repair
    const muted0=await page.evaluate(()=>document.getElementById('soundBtn').textContent);
    await page.evaluate(()=>{ const i=document.getElementById('onlineCodeIn'); i.closest('#online').classList.remove('hidden'); i.focus(); });
    await page.keyboard.type('m ');
    assert.deepEqual(await page.evaluate(()=>[window.__garageVR.state.repairs,document.getElementById('soundBtn').textContent]),[repairsNow,muted0],'keys in the code box stay in the code box');
    await page.evaluate(()=>{ document.getElementById('online').classList.add('hidden'); document.activeElement.blur(); });
    await page.click('#shopBtn'); await page.focus('#shopClose'); await page.keyboard.press('Space');
    assert.deepEqual(await page.evaluate(()=>[window.__garageVR.state.repairs,document.getElementById('shop').classList.contains('hidden')]),[repairsNow,true],'Space in the shop presses the button, not Repair');
    const away=await page.evaluate(async()=>{
      const g=window.__garageVR,s=g.state,out={}; g.renderer.setAnimationLoop(null);
      const tick=n=>{ for(let i=0;i<n;i++){ g.updateVRInput(1/72); g.updateDrive(1/72); } };
      const key=(t,k)=>window.dispatchEvent(new KeyboardEvent(t,{key:k}));
      let vis='visible'; Object.defineProperty(document,'visibilityState',{get:()=>vis});
      const see=v=>{ vis=v; document.dispatchEvent(new Event('visibilitychange')); };
      const wait=ms=>new Promise(f=>setTimeout(f,ms));
      g.startRace(); s.countdown=0; key('keydown','w'); key('keydown','d'); tick(72*4); out.racing=s.speed>25&&s.steerAngle>.9;
      window.dispatchEvent(new Event('blur')); tick(72); out.keyLetGo=Math.abs(s.steerAngle)<.05;
      const at=s.race.dist; see('hidden'); await wait(200); tick(72); out.paused=s.race.dist===at&&g.menuPaused; out.quiet=g.audioState==='suspended';
      see('visible'); tick(72*2); out.countsDown=s.race.dist===at&&g.resumeWait>0; tick(72*2); out.goesOn=s.race.dist>at;
      // the headset's own "reset view" finds the driver seat again
      g.placeSeatRig(); for(let i=0;i<5;i++)g.placeSeatRig(); out.seated=!!g.seatCalib; g.viewReset(); out.seatAgain=!g.seatCalib;
      for(let i=0;i<5;i++)g.placeSeatRig(); out.seatedAgain=!!g.seatCalib; g.endDrive();
      g.startRace(); see('hidden'); const up=()=>document.getElementById('toast').classList.contains('show'); out.saysPaused=up(); see('visible'); out.pausedGoesAway=!up(); g.endDrive(); return out; });
    for(const [k,v] of Object.entries(away))assert.ok(v,k);

    // 2. a save this version cannot read is kept aside
    for(const bad of ['{"v":2,"coins":900}','{broken']){
      await page.evaluate(b=>{ localStorage.clear(); localStorage.setItem('ccgvr-save-1',b); },bad); await page.reload(); await ready(page);
      assert.equal(await page.evaluate(()=>localStorage.getItem('ccgvr-save-1-backup')),bad,'unreadable save set aside');
    }
    await page.context().close();

    // 3. test readouts come back with ?debug=1
    page=await open('?debug=1',fakeHeadset); await ready(page); await page.waitForTimeout(100);
    assert.match(await text(),/VR BEST v\d+/,'debug link shows the version log');
    await page.context().close();

    // a failed Enter VR on the website shows one plain line, not the attempt log
    page=await open('',fakeHeadset); await ready(page); await page.click('#vrBtn'); await page.waitForTimeout(400);
    assert.doesNotMatch(await text(),/Attempt|requestSession|VR BEST/,'no attempt log without ?debug=1');
    assert.match(await text(),/VR didn't start/,'a plain line says what happened');
    await page.context().close();
    // and while the headset is still thinking, no attempt log either
    page=await open('',()=>{ Object.defineProperty(navigator,'xr',{value:{isSessionSupported:async()=>true,requestSession:()=>new Promise(()=>{})}}); });
    await ready(page); await page.click('#vrBtn'); await page.waitForTimeout(400);
    assert.doesNotMatch(await text(),/Attempt|requestSession|VR BEST/,'no attempt log while VR is starting');
    await page.context().close();

    // 4. the device takes the graphics away and gives them back: the game restarts with its save
    page=await open(); await ready(page); await page.click('#playBtn');
    await page.evaluate(()=>{ window.oldPage=true; const g=window.__garageVR; g.state.coins=777; g.saveGame();
      const x=g.renderer.getContext().getExtension('WEBGL_lose_context'); x.loseContext(); setTimeout(()=>x.restoreContext(),300); });
    await page.waitForFunction(()=>!window.oldPage&&window.__garageVR,null,{timeout:20000});
    assert.equal(await page.evaluate(()=>window.__garageVR.state.coins),777,'progress survives a graphics restart');
    await page.context().close();
    assert.deepEqual(errors.filter(e=>!/context lost/i.test(e)),[],'no page errors');

    // 5. no 3D graphics at all: plain words, not a dead button
    errors.length=0;
    page=await open('',()=>{ HTMLCanvasElement.prototype.getContext=()=>null; });
    await page.waitForFunction(()=>/could not start 3D graphics/.test(document.getElementById('xrStatus').textContent));
    assert.ok(await page.isDisabled('#playBtn'),'no button that does nothing');
    console.log('store-ready: all checks passed. Real headset still required.');
  } finally { await browser.close(); }
})().catch(e=>{ console.error(e); process.exit(1); });
