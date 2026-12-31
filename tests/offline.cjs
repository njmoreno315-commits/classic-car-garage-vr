// v23 offline play, updates, manifest, icons (from the ruflo test run; now fails if the game itself does not register the service worker or link the manifest): node tests/offline.cjs (serve the repo first, see custom-car.cjs)
// A small server in this test passes the game on from a SUB-FOLDER, so it can also play "new version", "slow" and "broken".
// It proves a desktop browser works offline, NOT a packaged app on a Quest.
const {chromium}=require('playwright');
const assert=require('node:assert/strict'),http=require('node:http');
const from=new URL('./',(process.env.GARAGE_URL||'http://127.0.0.1:8765').replace(/\/?$/,'/'));
const TITLE='<title>Classic Car Garage VR</title>', DIR='/some/folder/';
const site={version:'one',delay:0,status:200};
const server=http.createServer(async(req,res)=>{
  try{
    const u=new URL(req.url,'http://x');
    if(!u.pathname.startsWith(DIR)){ res.writeHead(200,{'content-type':'text/html'}); return res.end('<title>neighbor</title>'); }
    const file=u.pathname.slice(DIR.length), page=file===''||file==='index.html', {delay,status,version}=site;
    if(page&&delay)await new Promise(r=>setTimeout(r,delay));
    if(page&&status!==200){ res.writeHead(status,{'content-type':'text/html'}); return res.end('<title>broken</title>'); }
    const r=await fetch(new URL(file,from)); let body=Buffer.from(await r.arrayBuffer());
    if(page){ const t=body.toString(); assert.ok(t.includes(TITLE),'the game page has its title'); body=Buffer.from(t.replace(TITLE,`<title>${version}</title>`)); }
    // max-age like GitHub Pages: the browser's own cache must not hide an update
    res.writeHead(r.status,{'content-type':r.headers.get('content-type')||'application/octet-stream','cache-control':'max-age=600'}); res.end(body);
  }catch(e){ res.writeHead(502); res.end(String(e)); }
});
(async()=>{
  await new Promise(r=>server.listen(0,'127.0.0.1',r));
  const root=`http://127.0.0.1:${server.address().port}`, url=root+DIR;
  const browser=await chromium.launch({headless:true,...(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{}),args:['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
  try{
    // ---- manifest and files ----
    const mres=await fetch(url+'manifest.webmanifest'); assert.equal(mres.status,200,'manifest.webmanifest is there');
    const m=await mres.json();
    assert.equal(m.name,'Classic Car Garage VR'); assert.ok(m.short_name&&m.description&&m.id&&m.display);
    assert.equal(new URL(m.start_url,url).href,url); assert.equal(new URL(m.scope,url).href,url);
    for(const p of [m.start_url,m.scope,...m.icons.map(i=>i.src)])assert.ok(!/^(\/|https?:)/.test(p),'relative path: '+p);
    assert.equal(m.background_color,'#1a0f14'); assert.equal(m.theme_color,'#1a0f14');
    assert.deepEqual(m.icons.map(i=>i.sizes+' '+i.purpose).sort(),['192x192 any','512x512 any','512x512 maskable']);

    const context=await browser.newContext({viewport:{width:480,height:320}}), page=await context.newPage();
    const errors=[]; page.on('pageerror',e=>errors.push(e.message));
    // ---- icons: real pixels ----
    await page.goto(root+'/neighbor');
    const icons=await page.evaluate(async list=>Promise.all(list.map(async i=>{
      const b=await createImageBitmap(await (await fetch(i.src)).blob()),c=document.createElement('canvas'); c.width=b.width; c.height=b.height;
      const x=c.getContext('2d'); x.drawImage(b,0,0); const d=x.getImageData(0,0,c.width,c.height).data;
      let low=255; for(let p=3;p<d.length;p+=4)low=Math.min(low,d[p]); return {size:b.width+'x'+b.height,want:i.sizes,low}; })),
      m.icons.map(i=>({src:new URL(i.src,url).href,sizes:i.sizes})));
    for(const i of icons){ assert.equal(i.size,i.want); assert.equal(i.low,255,'icon has no see-through pixel'); }

    // ---- things that must survive: a neighbor's cache and saves, and our progress ----
    const old=`classic-car-garage-vr|${url}|v0`, twin=`classic-car-garage-vr|${root}/other/|v0`;
    await page.evaluate(async([old,twin])=>{
      for(const n of [old,twin,'neighbor-v1'])await (await caches.open(n)).put('/x',new Response('keep'));
      localStorage.setItem('neighbor','mine'); localStorage.setItem('ccgvr-save-1',JSON.stringify({v:1,coins:777,xp:250,repairs:2,paint:3}));
    },[old,twin]);

    const boots=async(label,want)=>{
      await page.waitForFunction(()=>window.__garageVR,null,{timeout:20000});
      const s=await page.evaluate(()=>{ window.__garageVR.renderer.setAnimationLoop(null); /* stop drawing: keeps this test quick */ return {title:document.title,coins:window.__garageVR.state.coins,paint:window.__garageVR.state.paint,other:localStorage.getItem('neighbor')}; });
      assert.deepEqual(s,{title:want,coins:777,paint:3,other:'mine'},label);
    };
    const savedVersion=()=>page.evaluate(async u=>{ for(const n of await caches.keys()){ if(!n.startsWith('classic-car-garage-vr|'+u+'|'))continue;
      const r=await (await caches.open(n)).match(u); if(r)return /<title>(.*?)<\/title>/.exec(await r.text())[1]; } return null; },url);
    const waitSaved=async want=>{ const end=Date.now()+10000; let v; while((v=await savedVersion())!==want){ assert.ok(Date.now()<end,`saved copy is "${v}", want "${want}"`); await page.waitForTimeout(100); } };

    // ---- first start, online ----
    await page.goto(url); await boots('first start','one');
    await page.waitForTimeout(500);
    assert.equal(await page.locator('link[rel="manifest"]').count(),1,'the game links its manifest');
    await page.waitForFunction(async()=>!!(await navigator.serviceWorker.getRegistration()),null,{timeout:10000}).catch(()=>{});
    assert.ok(await page.evaluate(async()=>!!(await navigator.serviceWorker.getRegistration())),'the game registers its own service worker');
    await page.waitForFunction(async()=>(await navigator.serviceWorker.getRegistration()).active.state==='activated');
    await waitSaved('one');
    const names=await page.evaluate(()=>caches.keys());
    assert.ok(!names.includes(old),'our own old cache is gone');
    assert.ok(names.includes(twin)&&names.includes('neighbor-v1'),'other caches survive');

    // ---- a new version shows at once when online ----
    site.version='two'; await page.goto(url); await boots('new version','two'); await waitSaved('two');
    assert.ok(await page.evaluate(()=>!!navigator.serviceWorker.controller),'the page is under the service worker');

    // ---- offline ----
    await context.setOffline(true);
    assert.ok(await page.evaluate(()=>fetch('not-saved.txt?'+Math.random()).then(()=>false,()=>true)),'the browser really is offline');
    await page.reload(); await boots('offline reload','two');
    await page.goto(url+'?debug=1'); await boots('offline with a link option','two');
    await page.evaluate(()=>{ document.getElementById('playBtn').click(); document.getElementById('driveBtn').click(); });
    assert.equal(await page.evaluate(()=>window.__garageVR.state.mode),'drive','you can drive offline');
    await page.goto(url+'index.html?mood=night',{waitUntil:'commit'}); await page.waitForFunction(()=>document.title==='two');
    assert.ok(await page.evaluate(async list=>(await Promise.all(list.map(s=>fetch(s).then(r=>r.ok)))).every(Boolean),['manifest.webmanifest',...m.icons.map(i=>i.src)]),'manifest and icons offline');
    assert.ok(await page.goto(root+'/neighbor').then(()=>false,()=>true),'other pages on the site are left alone');
    await context.setOffline(false);

    // ---- a broken site shows the saved game, and the error page is never saved ----
    site.status=503; await page.goto(url,{waitUntil:'commit'}); await page.waitForFunction(()=>document.title==='two'); assert.equal(await savedVersion(),'two');
    site.status=200;
    // ---- a slow site: saved game after about 3 s, new version saved for next time ----
    site.version='three'; site.delay=5000; const t=Date.now();
    await page.goto(url,{waitUntil:'commit'}); const waited=Date.now()-t;
    assert.ok(waited>2500&&waited<4800,`saved game after ${waited} ms`);
    await boots('slow site','two'); await waitSaved('three');
    site.delay=0; await page.goto(url,{waitUntil:'commit'}); await page.waitForFunction(()=>document.title==='three');

    // ---- the browser accepts it as an app ----
    const cdp=await context.newCDPSession(page), app=await cdp.send('Page.getAppManifest');
    assert.equal(app.url,url+'manifest.webmanifest'); assert.deepEqual(app.errors,[],'the browser reads the manifest without errors');
    const end=await page.evaluate(()=>caches.keys());
    assert.ok(end.includes(twin)&&end.includes('neighbor-v1')); assert.equal(end.length,3,'one cache of our own');
    assert.deepEqual(errors,[]);
    console.log(`PASS: manifest, 3 solid icons, offline start in a sub-folder, driving offline, new version at once, broken site, slow site (${waited} ms), other caches and progress kept.`);
  } finally { await browser.close(); server.closeAllConnections(); server.close(); }
})().catch(e=>{console.error(e);server.closeAllConnections();server.close();process.exitCode=1;});
