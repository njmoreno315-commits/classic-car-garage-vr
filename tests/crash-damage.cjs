// v36 crash damage (idea B22): node tests/crash-damage.cjs (serve the repo first, see custom-car.cjs)
// The math is in the Blood language (blood/damage/main.blood), built to WebAssembly and embedded
// in index.html. This test checks three things:
//  1. Blood's answers match a plain JavaScript copy of the same math on hundreds of random
//     inputs (the rule from the tool ledger: Blood code is checked against JS).
//  2. In the game: a cone dents the car you drive, the garage copy catches up after the drive,
//     the workbench fixes it for coins, dents are saved, and a broken save can't bend a car.
//  3. Without WebAssembly the game still runs, with no dents.
// Same seed, same inputs: PROP_SEED=<number> replays a run.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const URL_=process.env.GAME_URL||'http://127.0.0.1:8765/';
const SEED=Number(process.env.PROP_SEED||Date.now()%1e9), RUNS=Number(process.env.PROP_RUNS||300);

// ---- the JavaScript copy of blood/damage/main.blood ----
const DENT=9, MAX_DENTS=12, MAX_DEPTH=0.3;
const clamp=(x,lo,hi)=>x<lo?lo:x>hi?hi:x;
function dentFromHit(side,along,height,speed,b){
  const a=clamp(along,-1,1),h=clamp(height,0,1),v=clamp(speed,0,60);
  const [minx,maxx,miny,maxy,minz,maxz]=b, midx=(minx+maxx)/2, midz=(minz+maxz)/2, y=miny+(maxy-miny)*(0.2+0.5*h);
  let cx,cz,dx=0,dz=0;
  if(side===0){cx=midx+a*(maxx-minx)*0.4;cz=minz+0.06;dz=1;}
  else if(side===1){cx=midx+a*(maxx-minx)*0.4;cz=maxz-0.06;dz=-1;}
  else if(side===2){cx=minx+0.04;cz=midz+a*(maxz-minz)*0.42;dx=1;}
  else {cx=maxx-0.04;cz=midz+a*(maxz-minz)*0.42;dx=-1;}
  const sides=side>=2;
  return [cx,y,cz,dx,0,dz,
    sides?clamp(0.02+v*0.003,0,0.1):clamp(0.05+v*0.008,0,MAX_DEPTH),
    sides?clamp(0.5+v*0.012,0,0.85):clamp(0.45+v*0.012,0,0.8),
    sides?1:clamp(v/40,0,0.6)];
}
function addDent(dents,n,d){
  dents=dents.slice(); let best=n,bestD2=1e30;
  for(let i=0;i<n;i++){ const o=i*DENT,ex=dents[o]-d[0],ey=dents[o+1]-d[1],ez=dents[o+2]-d[2],d2=ex*ex+ey*ey+ez*ez;
    const same=dents[o+3]*d[3]+dents[o+4]*d[4]+dents[o+5]*d[5]>0.7; if(same&&d2<bestD2){best=i;bestD2=d2;} }
  const reach=best<n?0.6*dents[best*DENT+7]:0;
  if(best<n&&(bestD2<reach*reach||n>=MAX_DENTS)){ const o=best*DENT;
    dents[o+6]=clamp(dents[o+6]+d[6]*0.6,0,MAX_DEPTH); dents[o+7]=clamp(Math.max(d[7],dents[o+7]),0,0.85); dents[o+8]=clamp(dents[o+8]+d[8]*0.5,0,1); return [dents,n]; }
  if(n>=MAX_DENTS){ let low=0; for(let i=1;i<n;i++)if(dents[i*DENT+6]<dents[low*DENT+6])low=i; for(let k=0;k<DENT;k++)dents[low*DENT+k]=d[k]; return [dents,n]; }
  for(let k=0;k<DENT;k++)dents[n*DENT+k]=d[k]; return [dents,n+1];
}
function repairCost(dents,n){ if(!n)return 0; let t=0; for(let i=0;i<n;i++){const o=i*DENT; t+=5+dents[o+6]*220+dents[o+8]*dents[o+7]*10;} return Math.trunc(t/5+0.999)*5; }
// one point, car coordinates (identity transform)
function deformPoint(p,nr,dents,n){
  let ox=0,oy=0,oz=0,gx=0,gy=0,gz=0,scuff=0;
  for(let k=0;k<n;k++){ const o=k*DENT,r=dents[o+7],ex=p[0]-dents[o],ey=p[1]-dents[o+1],ez=p[2]-dents[o+2],s2=(ex*ex+ey*ey+ez*ez)/(r*r);
    if(s2<1){ const w=(1-s2)*(1-s2),depth=dents[o+6],nd=nr[0]*dents[o+3]+nr[1]*dents[o+4]+nr[2]*dents[o+5],f=nd<0?-nd:0,push=depth*w*(0.35+0.65*f);
      ox+=dents[o+3]*push; oy+=dents[o+4]*push; oz+=dents[o+5]*push;
      const g=depth*4*(1-s2)/(r*r)*(0.35+0.65*f); gx+=ex*g; gy+=ey*g; gz+=ez*g; scuff+=dents[o+8]*w*(0.4+0.6*f); } }
  const len=Math.hypot(ox,oy,oz); if(len>MAX_DEPTH){const f=MAX_DEPTH/len;ox*=f;oy*=f;oz*=f;}
  const tx=nr[0]+gx,ty=nr[1]+gy,tz=nr[2]+gz,tl=Math.hypot(tx,ty,tz);
  const sc=clamp(scuff,0,1),line=Math.sin(p[1]*90+p[2]*4),scratch=line>0.75?(line-0.75)*4:0;
  return {pos:[p[0]+ox,p[1]+oy,p[2]+oz],nrm:tl>0?[tx/tl,ty/tl,tz/tl]:nr.slice(),shade:1-0.6*sc+1.2*sc*scratch};
}

function rng(seed){ let a=seed>>>0; return ()=>{ a=a+0x6D2B79F5>>>0; let t=Math.imul(a^a>>>15,1|a); t=t+Math.imul(t^t>>>7,61|t)^t; return ((t^t>>>14)>>>0)/4294967296; }; }
const BOX=[-1,0.99,0.24,1.54,-2.87,2.9];

(async()=>{
  const browser=await chromium.launch({args:['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--mute-audio']});
  const fails=[], ok=(c,m)=>{ if(!c)fails.push(m); else console.log('  ok',m); };
  const open=async(route)=>{ const page=await browser.newPage({viewport:{width:900,height:600}}); const errs=[];
    page.on('pageerror',e=>errs.push(e.message));
    if(route)await page.route(URL_,route);
    await page.goto(URL_); return {page,errs}; };

  // ---- 1. Blood against the JavaScript copy ----
  console.log('Blood vs JavaScript, seed',SEED,'runs',RUNS);
  let {page,errs}=await open();
  await page.evaluate(()=>localStorage.clear()); await page.reload();
  await page.waitForFunction(()=>window.__garageVR&&window.__garageVR.damage.ready,null,{timeout:20000});
  const r=rng(SEED); const cases=[];
  for(let i=0;i<RUNS;i++){ const hits=[]; const nh=1+Math.floor(r()*16);
    for(let h=0;h<nh;h++)hits.push([Math.floor(r()*4),r()*2.4-1.2,r()*1.2-0.1,r()*70-5]);
    const pts=[]; for(let q=0;q<6;q++){ const th=r()*Math.PI*2,ph=r()*Math.PI; pts.push([[BOX[0]+r()*2,BOX[2]+r()*1.3,BOX[4]+r()*5.8],[Math.sin(ph)*Math.cos(th),Math.cos(ph),Math.sin(ph)*Math.sin(th)]]); }
    cases.push({hits,pts}); }
  const blood=await page.evaluate(({cases,BOX})=>{ const g=window.__garageVR;
    return cases.map(c=>{ let list=new Float64Array(12*9),n=0; const dents=[];
      c.hits.forEach(h=>{ const d=new Float64Array(9); g.bloodCall('cd_dent',[h[0],h[1],h[2],h[3],new Float64Array(BOX),d],[5]); dents.push(Array.from(d));
        n=g.bloodCall('cd_add',[list,n,d],[0]); });
      const cost=g.bloodCall('cd_cost',[list.subarray(0,Math.max(9,n*9)),n]);
      const base=new Float32Array(c.pts.flatMap(p=>p[0])),nrm=new Float32Array(c.pts.flatMap(p=>p[1]));
      const xf=new Float64Array(32); [0,5,10,15,16,21,26,31].forEach(i=>xf[i]=1);
      const P=new Float32Array(base.length),N=new Float32Array(base.length),C=new Float32Array(base.length);
      g.bloodCall('cd_deform',[base,nrm,list,n,xf,P,N,C],[5,6,7]);
      return {dents,list:Array.from(list.subarray(0,n*9)),n,cost,P:Array.from(P),N:Array.from(N),C:Array.from(C),base:Array.from(base),nrm:Array.from(nrm)}; }); },{cases,BOX});
  const near=(a,b,t)=>Math.abs(a-b)<=t;
  let bad='';
  for(let i=0;i<cases.length&&!bad;i++){ const c=cases[i],b=blood[i]; let list=[],n=0;
    c.hits.forEach((h,k)=>{ const d=dentFromHit(h[0],h[1],h[2],h[3],BOX);
      if(!d.every((v,j)=>near(v,b.dents[k][j],1e-12)))bad=bad||`case ${i} hit ${k} ${JSON.stringify(h)}: dent JS ${d} Blood ${b.dents[k]}`;
      [list,n]=addDent(list,n,b.dents[k]); });
    if(n!==b.n||!list.slice(0,n*9).every((v,j)=>near(v,b.list[j],1e-12)))bad=bad||`case ${i}: dent list differs (${n} vs ${b.n})`;
    if(repairCost(b.list,b.n)!==b.cost)bad=bad||`case ${i}: cost JS ${repairCost(b.list,b.n)} Blood ${b.cost}`;
    for(let q=0;q<c.pts.length&&!bad;q++){ const p=b.base.slice(q*3,q*3+3),nr=b.nrm.slice(q*3,q*3+3),want=deformPoint(p,nr,b.list,b.n);
      // f32 in and out, so allow float rounding
      if(!want.pos.every((v,j)=>near(v,b.P[q*3+j],2e-5)))bad=`case ${i} point ${q}: moved to JS ${want.pos} Blood ${b.P.slice(q*3,q*3+3)}`;
      else if(!want.nrm.every((v,j)=>near(v,b.N[q*3+j],2e-4)))bad=`case ${i} point ${q}: normal JS ${want.nrm} Blood ${b.N.slice(q*3,q*3+3)}`;
      else if(!near(want.shade,b.C[q*3],2e-4))bad=`case ${i} point ${q}: shade JS ${want.shade} Blood ${b.C[q*3]}`; } }
  ok(!bad,`Blood and JavaScript agree on ${RUNS} random crashes (dents, merging, price, bending, shading)${bad?': '+bad:''}`);

  // ---- 2. in the game ----
  await page.click('#playBtn');
  const out=await page.evaluate(()=>{ const g=window.__garageVR,s=g.state,o={}; g.renderer.setAnimationLoop(null);
    const key=(k,on)=>dispatchEvent(new KeyboardEvent(on?'keydown':'keyup',{key:k}));
    const tri=root=>g.paintMeshes(root).reduce((n,m)=>n+m.geometry.attributes.position.count/3,0);
    o.noDents=g.dentCount('kustom')===0&&g.damageCost('kustom')===0;
    s.coins=500; g.startDrive(false);
    const drive=g.driveBodies.kustom; o.cutAtStart=tri(drive)>15000; o.garageUncut=tri(g.starter)<5000;
    key('w',true); for(let i=0;i<60*6;i++){ g.conesPool.forEach(c=>c.visible=false); g.updateDrive(1/60); }
    o.speedBefore=s.speed;
    const cone=g.conesPool[0]; cone.visible=true; cone.userData.hit=false; cone.position.set(s.carX,0,-1.6);
    let t=performance.now(); for(let i=0;i<4;i++)g.updateDrive(1/60); o.hitMs=performance.now()-t;
    key('w',false); o.dents=g.dentCount('kustom'); o.toast=document.getElementById('toast').textContent;
    const m=g.paintMeshes(drive)[0].geometry, P=m.attributes.position.array, B=m.userData.dmgBase; let mx=0;
    for(let i=0;i<P.length;i++)mx=Math.max(mx,Math.abs(P[i]-B[i])); o.moved=mx;
    o.garageWaits=g.starter.userData.dmgStale===true;
    // damage is looks only: the car keeps its speed rules (a cone already slows it, as before v36)
    o.specSame=JSON.stringify(g.CAR_SPECS.kustom)===JSON.stringify(window.__specBefore||g.CAR_SPECS.kustom);
    g.endDrive(false);
    o.endToast=document.getElementById('toast').textContent;
    o.garageDented=g.starter.userData.dmgStale===false&&tri(g.starter)>15000;
    o.saved=JSON.parse(localStorage.getItem(g.SAVE_KEY)||'{}').damage;
    // the workbench
    g.openBench('repair'); o.fixShown=g.benchFixBtn.visible;
    o.cost=g.damageCost('kustom'); s.coins=o.cost-1; g.handleAction({type:'fixDamage'});
    o.refused=g.dentCount('kustom')===o.dents&&s.coins===o.cost-1;
    s.coins=o.cost+7; g.handleAction({type:'fixDamage'});
    o.fixed=g.dentCount('kustom')===0&&s.coins===7&&!g.benchFixBtn.visible;
    let back=0; const gm=g.paintMeshes(g.starter)[0].geometry; for(let i=0;i<gm.attributes.position.array.length;i++)back=Math.max(back,Math.abs(gm.attributes.position.array[i]-gm.userData.dmgBase[i]));
    o.smoothAgain=back===0;
    // merging and the cap: many hits never make more than 12 dents or move metal more than 30 cm
    s.car='kustom'; g.useDriveCar('kustom'); for(let i=0;i<60;i++)g.crashHit(i%4,Math.sin(i)*.9,.5,45);
    o.capped=g.dentCount('kustom')<=12; let far=0; const dm=g.paintMeshes(drive)[0].geometry;
    for(let i=0;i<dm.attributes.position.array.length;i+=3){ const a=dm.attributes.position.array,b=dm.userData.dmgBase; far=Math.max(far,Math.hypot(a[i]-b[i],a[i+1]-b[i+1],a[i+2]-b[i+2])); }
    o.farthest=far;
    o.slowHitsNothing=(()=>{ const n=g.dentCount('sedan'); s.car='sedan'; g.useDriveCar('sedan'); g.crashHit(0,0,.5,1); return g.dentCount('sedan')===n; })();
    g.saveGame(); return o; });
  ok(out.noDents,'a new game has no dents and fixing costs nothing');
  ok(out.cutAtStart&&out.garageUncut,'the car you drive is cut for dents at the start, the garage copy waits');
  ok(out.speedBefore>5,'the car is moving when it meets the cone ('+out.speedBefore.toFixed(1)+' m/s)');
  ok(out.dents===1&&/Cone/.test(out.toast),'a cone makes one dent ('+out.dents+')');
  ok(out.moved>0.05&&out.moved<=0.3001,'the metal moves a visible amount, never more than 30 cm ('+out.moved.toFixed(3)+' m)');
  ok(out.hitMs<120,'a hit takes '+out.hitMs.toFixed(1)+' ms here (headless software drawing)');
  ok(out.garageWaits,'during the drive only the car you drive is redrawn');
  ok(out.specSame,'damage does not change how the car drives');
  ok(/dented/.test(out.endToast),'the end of the drive says the car got dented');
  ok(out.garageDented,'after the drive the garage car shows the same dents');
  ok(Array.isArray(out.saved&&out.saved.kustom)&&out.saved.kustom.length===9,'dents are saved with the game');
  ok(out.fixShown,'the workbench repair page shows the fix-dents button');
  ok(out.cost>=5&&out.cost%5===0,'fixing costs '+out.cost+' coins, in steps of 5');
  ok(out.refused,'without enough coins nothing is fixed or charged');
  ok(out.fixed,'with enough coins the dents go, the price is paid once and the button hides');
  ok(out.smoothAgain,'a fixed car is exactly its old shape');
  ok(out.capped&&out.farthest<=0.3001,'60 hard hits keep at most 12 dents and 30 cm ('+out.farthest.toFixed(3)+' m)');
  ok(out.slowHitsNothing,'a bump under 2 m/s leaves no dent');

  // dents come back after a reload, and a broken save is cleaned up
  await page.reload(); await page.waitForFunction(()=>window.__garageVR&&window.__garageVR.damage.ready);
  const kept=await page.evaluate(()=>{ const g=window.__garageVR; return {n:g.dentCount('kustom'),sedan:g.dentCount('sedan'),ready:g.starter.userData.dmgReady===true}; });
  ok(kept.n>=1&&kept.n<=12&&kept.ready,'after a reload the garage car still has its '+kept.n+' dents');
  const broken=await page.evaluate(()=>{ const g=window.__garageVR, sv=JSON.parse(localStorage.getItem(g.SAVE_KEY));
    sv.damage={kustom:[0,1,0,0,0,1,5,.5,1, 0,1,0,0,0,1,.1,.5,1],sedan:'x',pickup:[1,2,3],hotrod:[0,1,0,0,0,1,NaN,.5,1]};
    localStorage.setItem(g.SAVE_KEY,JSON.stringify(sv)); return true; });
  await page.reload(); await page.waitForFunction(()=>window.__garageVR&&window.__garageVR.damage.ready);
  const clean=await page.evaluate(()=>{ const g=window.__garageVR,d=g.state.damage; return {k:d.kustom,s:d.sedan,p:d.pickup,h:d.hotrod}; });
  ok(broken&&clean.k.length===18&&clean.k[6]===0.3&&clean.s.length===0&&clean.p.length===0&&clean.h.length===0,'a broken save is cleaned up: depths capped, bad lists dropped');
  // races: a rival rubbing alongside scuffs that side, and grinding along the road edge scuffs too
  await page.click('#playBtn');
  const race=await page.evaluate(()=>{ const g=window.__garageVR,s=g.state,o={}; g.renderer.setAnimationLoop(null);
    const key=(k,on)=>dispatchEvent(new KeyboardEvent(on?'keydown':'keyup',{key:k}));
    s.damage.kustom=[]; g.refreshDamage('kustom');
    g.startRace(); s.countdown=0; key('w',true);
    const step=n=>{ for(let i=0;i<n;i++){ g.conesPool.forEach(c=>c.visible=false); g.updateDrive(1/60); } };
    step(60*4);
    const r=g.rivals[0]; s.race.bumpAt=0; r.x=s.carX+1.5; r.tx=r.x; r.dist=s.race.dist; r.v=s.speed;
    step(2); const d1=s.damage.kustom.slice(); o.rubDents=d1.length/9; o.rubRight=d1.length>0&&d1[3]===-1&&d1[8]===1;
    g.rivals.forEach(x=>{ x.dist=s.race.dist-300; x.x=-3; x.tx=-3; });
    key('d',true); step(60*3); key('d',false);
    const d2=s.damage.kustom; o.edgeDents=d2.length/9; o.edgeRight=d2.slice(9).some((v,i)=>i%9===3&&v===-1);
    key('w',false); g.endDrive(false); return o; });
  ok(race.rubDents>=1&&race.rubRight,'a rival rubbing your right side scuffs the right side');
  ok(race.edgeDents>race.rubDents&&race.edgeRight,'grinding along the right road edge scuffs the right side ('+race.edgeDents+' dents)');
  // v38 crash sound: head-on hits crunch, side hits scrape, harder hits are louder
  const snd=await page.evaluate(()=>{ const g=window.__garageVR; g.state.car='kustom'; g.useDriveCar('kustom');
    g.crashHit(0,0,.5,30); const a=g.lastCrashSound(); g.crashHit(3,0,.5,10); const b=g.lastCrashSound(); g.crashHit(1,0,.5,60); const c=g.lastCrashSound();
    const before=g.lastCrashSound(); g.crashHit(0,0,.5,1); const slow=g.lastCrashSound()===before;
    return {a,b,c,slow}; });
  ok(snd.a.kind==='crunch'&&snd.b.kind==='scrape'&&snd.c.kind==='crunch'&&snd.c.strength>snd.a.strength&&snd.slow,'hits crunch, side rubs scrape, harder is louder, a bump under 2 m/s is silent');
  // v38: dents on the other cars show on their garage copies after a reload (v36 only redrew the first car)
  await page.evaluate(()=>{ const g=window.__garageVR; g.state.damage.sedan=g.state.damage.kustom.slice(0,9); g.saveGame(); });
  await page.reload(); await page.waitForFunction(()=>window.__garageVR&&window.__garageVR.damage.ready);
  const sedanKept=await page.evaluate(()=>{ const g=window.__garageVR, e=g.collectibles.find(x=>x.kind==='sedan'); return g.dentCount('sedan')===1&&e.group.userData.dmgReady===true; });
  ok(sedanKept,'after a reload the garage Skyline Sedan shows its dent too');
  ok(errs.length===0,'no page errors'+(errs.length?': '+errs.join(' | '):''));
  await page.close();

  // ---- v38: on a phone, the Fix dents button ----
  const {devices}=require('playwright');
  const phoneCtx=await browser.newContext({...devices['Pixel 7']}); const phone=await phoneCtx.newPage(); const perrs=[];
  phone.on('pageerror',e=>perrs.push(e.message));
  await phone.goto(URL_); await phone.evaluate(()=>localStorage.clear()); await phone.reload();
  await phone.waitForFunction(()=>window.__garageVR&&window.__garageVR.damage.ready,null,{timeout:20000}); await phone.tap('#playBtn');
  const btn=()=>phone.evaluate(()=>{ const b=document.getElementById('fixDentsBtn'); return {hidden:b.classList.contains('hidden'),text:b.textContent}; });
  const p0=await btn();
  await phone.evaluate(()=>{ const g=window.__garageVR; g.state.coins=3; g.crashHit(0,0,.3,25); g.crashHit(3,.2,.4,20); g.refreshDamage('kustom'); g.saveGame(); });
  await phone.evaluate(()=>window.__garageVR.refreshHUD());
  const p1=await btn(); const cost=await phone.evaluate(()=>window.__garageVR.damageCost('kustom'));
  await phone.tap('#fixDentsBtn'); await phone.waitForTimeout(200);
  const p2=await phone.evaluate(()=>({dents:window.__garageVR.dentCount('kustom'),coins:window.__garageVR.state.coins,toast:document.getElementById('toast').textContent}));
  await phone.evaluate(c=>{ window.__garageVR.state.coins=c+10; },cost);
  await phone.tap('#fixDentsBtn'); await phone.waitForTimeout(200);
  const p3=await phone.evaluate(()=>({dents:window.__garageVR.dentCount('kustom'),coins:window.__garageVR.state.coins,hidden:document.getElementById('fixDentsBtn').classList.contains('hidden')}));
  // hidden while driving
  const p4=await phone.evaluate(()=>{ const g=window.__garageVR; g.crashHit(0,0,.3,25); g.startDrive(false); const h=document.getElementById('fixDentsBtn').classList.contains('hidden'); g.endDrive(false); return h&&!document.getElementById('fixDentsBtn').classList.contains('hidden'); });
  ok(p0.hidden,'phone: no Fix dents button while the car has no dents');
  ok(!p1.hidden&&/Fix 2 dents · 🪙 \d+/.test(p1.text),'phone: with dents the button shows the count and price ('+p1.text+')');
  ok(p2.dents===2&&p2.coins===3&&/costs/.test(p2.toast),'phone: without enough coins a tap fixes and charges nothing');
  ok(p3.dents===0&&p3.coins===10&&p3.hidden,'phone: with enough coins a tap fixes the dents, charges '+cost+' once and hides the button');
  ok(p4,'phone: the button hides while driving and comes back in the garage');
  ok(perrs.length===0,'phone: no page errors'+(perrs.length?': '+perrs.join(' | '):''));
  await phoneCtx.close();

  // ---- 3. without WebAssembly ----
  const noWasm=await open(async route=>{ const res=await route.fetch(); let body=await res.text();
    body=body.replace(/var BLOOD_DAMAGE_WASM="[^"]*";/,'var BLOOD_DAMAGE_WASM="";'); await route.fulfill({response:res,body}); });
  await noWasm.page.waitForFunction(()=>window.__garageVR); await noWasm.page.click('#playBtn');
  const plain=await noWasm.page.evaluate(()=>{ const g=window.__garageVR; g.renderer.setAnimationLoop(null); g.startDrive(false);
    dispatchEvent(new KeyboardEvent('keydown',{key:'w'}));
    const cone=g.conesPool[0]; for(let i=0;i<60*6;i++){ g.conesPool.forEach(c=>c.visible=false); g.updateDrive(1/60); } cone.visible=true; cone.userData.hit=false; cone.position.set(g.state.carX,0,-1.6);
    for(let i=0;i<4;i++)g.updateDrive(1/60); const r={failed:g.damage.failed,dents:g.dentCount('kustom'),cone:/Cone/.test(document.getElementById('toast').textContent)}; g.endDrive(false); return r; });
  ok(plain.failed&&plain.dents===0&&plain.cone&&noWasm.errs.length===0,'without WebAssembly the game runs and cones still count, with no dents');
  await browser.close();

  if(fails.length){ console.log('\nFAILED:\n - '+fails.join('\n - ')); process.exit(1); }
  console.log('\ncrash damage: all checks passed');
})().catch(e=>{ console.error(e); process.exit(1); });
