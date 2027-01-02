// Property-based tests: node tests/properties.cjs (serve the repo first, see custom-car.cjs)
// Idea borrowed from the Blood language (idea board A23): instead of a few hand-picked
// examples, try each rule on hundreds of random inputs, and when one fails, shrink it
// to the smallest input that still fails, so the report is easy to read.
// Same seed, same inputs: PROP_SEED=<number> replays a run. PROP_RUNS sets how many inputs.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');

const SEED=Number(process.env.PROP_SEED||Date.now()%1e9), RUNS=Number(process.env.PROP_RUNS||400);

// mulberry32: a small seeded random generator, so a failure can be replayed exactly
function rng(seed){ let a=seed>>>0; return ()=>{ a=a+0x6D2B79F5>>>0; let t=Math.imul(a^a>>>15,1|a); t=t+Math.imul(t^t>>>7,61|t)^t; return ((t^t>>>14)>>>0)/4294967296; }; }

// simpler numbers to try in place of x: 0, 1, a whole number, half (and whole halves), one step closer to 0
function shrinkNum(x){ const out=[0,1,Math.trunc(x),Math.round(x*10)/10,x/2,Math.floor(x/2),Math.ceil(x/2),x-Math.sign(x)]; return [...new Set(out)].filter(v=>Math.abs(v)<Math.abs(x)||(v!==x&&String(v).length<String(x).length)); }
// shrink one argument at a time. A list of lists (curves) can lose entries; a list of
// numbers is one fixed-size entry like [start, length, amount], so only its numbers shrink.
function shrinkValue(v){ if(typeof v==='number')return shrinkNum(v);
  if(Array.isArray(v)){ const out=[]; if(v.every(Array.isArray))for(let i=0;i<v.length;i++)out.push(v.filter((_,j)=>j!==i));
    v.forEach((e,i)=>shrinkValue(e).forEach(s=>{ const c=v.slice(); c[i]=s; out.push(c); })); return out; }
  return []; }
function shrinkArgs(args){ const out=[]; args.forEach((a,i)=>shrinkValue(a).forEach(s=>{ const c=args.slice(); c[i]=s; out.push(c); })); return out; }

// run prop on RUNS generated inputs; prop returns '' when the rule holds, else what went wrong.
// check() is async because the game's functions run in the browser page.
async function check(name,gen,prop,{runs=RUNS,valid=()=>true}={}){
  const r=rng(SEED^[...name].reduce((h,c)=>h*31+c.charCodeAt(0)|0,7));
  const inputs=[]; for(let i=0;i<runs;i++)inputs.push(gen(r));
  const results=await prop(inputs);
  const bad=results.findIndex(m=>m); if(bad<0)return {name,ok:true,runs};
  let worst=inputs[bad],msg=results[bad];
  for(let step=0;step<200;step++){ // keep the first simpler input that still fails
    const tries=shrinkArgs(worst).filter(valid); if(!tries.length)break;
    const res=await prop(tries), i=res.findIndex(m=>m); if(i<0)break; worst=tries[i]; msg=res[i]; }
  return {name,ok:false,input:worst,found:inputs[bad],msg}; }

(async()=>{
  const browser=await chromium.launch({headless:true,...(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{}),args:['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--mute-audio']});
  try{
    const page=await browser.newPage({viewport:{width:1000,height:650}});
    const errors=[]; page.on('pageerror',e=>errors.push(e.message)); page.on('console',m=>{ if(m.type()==='error')errors.push(m.text()); });
    await page.goto(process.env.GARAGE_URL||'http://127.0.0.1:8765'); await page.waitForFunction(()=>window.__garageVR);
    await page.evaluate(()=>window.__garageVR.renderer.setAnimationLoop(null)); // only the math runs, no drawing
    // call one of the game's own functions on many argument lists at once
    const call=(fn,list)=>page.evaluate(([fn,list])=>list.map(a=>window.__garageVR[fn](...a)),[fn,list]);
    const TRACKS=await page.evaluate(()=>window.__garageVR.TRACKS.map(k=>({id:k.id,len:k.len,turns:k.turns,hills:k.hills})));
    const results=[];

    // 0. the checker itself must catch a known bug and shrink it. This is Blood's README example:
    // page count rounds down, so a partly full last page is lost. The smallest failing case is 1 row.
    const selfTest=await check('self-test: a rounding bug is caught and shrunk',r=>[Math.floor(r()*1000)+1],
      async list=>list.map(([rows])=>Math.floor(rows/25)*25>=rows?'':rows+' rows do not fit on '+Math.floor(rows/25)+' pages'),
      {valid:a=>a[0]>=1&&Number.isInteger(a[0])});
    assert.equal(selfTest.ok,false,'the checker finds the page-count bug');
    assert.deepEqual(selfTest.input,[1],'and shrinks it to 1 row, found at '+JSON.stringify(selfTest.found));

    // 1. finish times: m:ss.s for any time, reading the text back gives the time to the tenth,
    // and a faster time never shows as a slower one
    const parse=s=>{ const [m,sec]=s.split(':'); return Number(m)*60+Number(sec); };
    const times=r=>[(r()*r())*7300-100];
    results.push(await check('finish time is always m:ss.s',times,async list=>{
      const out=await call('fmtTime',list);
      return out.map((s,i)=>/^\d+:[0-5]\d\.\d$/.test(s)?'':list[i][0]+' shows as '+JSON.stringify(s)); }));
    results.push(await check('finish time reads back as the time to the tenth',times,async list=>{
      const out=await call('fmtTime',list);
      return out.map((s,i)=>{ const want=Math.max(0,Math.round(list[i][0]*10)/10); return Math.abs(parse(s)-want)<1e-6?'':list[i][0]+' shows as '+s+', not '+want; }); }));
    results.push(await check('a faster time never shows as slower',r=>{ const a=(r()*r())*7200,b=a+r()*r()*60; return [a,b]; },async list=>{
      const out=await call('fmtTime',list.flat().map(t=>[t]));
      return list.map((p,i)=>parse(out[2*i])<=parse(out[2*i+1])?'':p[0]+' shows as '+out[2*i]+' but '+p[1]+' as '+out[2*i+1]); },{valid:a=>a[0]<=a[1]}));

    // 2. road shape. sumBends(list,s) gives [offset, slope, bend] at meter s for a list of
    // [start, length, amount] curves. The slope is how the offset changes and the bend is how the
    // slope changes, so the road has no kinks or jumps. Before any curve the road is straight,
    // and after every curve the slope is the sum of the amounts and the road is straight again.
    const curves=r=>{ const n=1+Math.floor(r()*5),list=[]; let s=r()*200;
      for(let i=0;i<n;i++){ const len=20+r()*300; list.push([Math.round(s),Math.round(len),Math.round((r()-.5)*100)/100]); s+=len*(r()*1.4); } return list; };
    const road=r=>[curves(r),r()*2500-50];
    const h=1e-3, near=(a,b)=>Math.abs(a-b)<=2e-5+1e-4*Math.abs(b);
    results.push(await check('the road has no kinks: offset, slope and bend agree',road,async list=>{
      const q=[]; list.forEach(([c,s])=>q.push([c,s-h],[c,s],[c,s+h]));
      const o=await call('sumBends',q);
      return list.map((a,i)=>{ const [m,z,p]=o.slice(3*i,3*i+3), k=(p[0]-m[0])/(2*h), b=(p[1]-m[1])/(2*h);
        if(!o.slice(3*i,3*i+3).flat().every(Number.isFinite))return 'a number is not finite';
        if(!near(k,z[1]))return 'offset changes at '+k+' per meter, slope says '+z[1];
        if(!near(b,z[2]))return 'slope changes at '+b+' per meter, bend says '+z[2];
        return ''; }); },{valid:a=>a[0].every(e=>e.length===3&&e[1]>0)}));
    results.push(await check('the road is straight before and after its curves',r=>[curves(r),r()],async list=>{
      const q=[]; list.forEach(([c,t])=>{ const first=Math.min(...c.map(e=>e[0])), last=Math.max(...c.map(e=>e[0]+e[1]));
        q.push([c,first*t],[c,last+1+t*500]); });
      const o=await call('sumBends',q);
      return list.map(([c],i)=>{ const [a,z]=[o[2*i],o[2*i+1]], total=c.reduce((n,e)=>n+e[2],0);
        if(a.some(v=>Math.abs(v)>1e-9))return 'the road already bends before the first curve: '+a;
        if(Math.abs(z[2])>1e-9)return 'the road still bends after the last curve: '+z[2];
        if(Math.abs(z[1]-total)>1e-9)return 'the slope after all curves is '+z[1]+', not the sum '+total;
        return ''; }); },{valid:a=>a[0].length>0&&a[0].every(e=>e.length===3&&e[1]>0)}));

    // 3. the real tracks: every curve and hill ends before the finish, the finish is straight and
    // level (hills add up to no slope), and no hill anywhere is steeper than a road should be
    for(const k of TRACKS){
      for(const [kind,list] of [['turns',k.turns],['hills',k.hills]])
        list.forEach(e=>assert.ok(e[0]+e[1]<k.len,k.id+': a '+kind+' entry runs past the finish: '+e));
      const [turn,hill]=await call('sumBends',[[k.turns,k.len],[k.hills,k.len]]);
      assert.ok(Math.abs(turn[2])<1e-9&&Math.abs(hill[2])<1e-9,k.id+': the finish line is straight');
      assert.ok(Math.abs(hill[1])<1e-9,k.id+': the road ends level, hill slope '+hill[1]);
      results.push(await check(k.id+': hills stay under a 12% grade',r=>[r()*k.len],async list=>{
        const o=await call('sumBends',list.map(([s])=>[k.hills,s]));
        return o.map((v,i)=>Math.abs(v[1])<.12?'':'meter '+list[i][0]+' has slope '+v[1]); },{valid:a=>a[0]>=0&&a[0]<=k.len}));
    }

    const failed=results.filter(x=>!x.ok);
    results.forEach(x=>console.log((x.ok?'ok   ':'FAIL ')+x.name+(x.ok?' ('+x.runs+' inputs)':'\n     smallest failing input: '+JSON.stringify(x.input)+'\n     '+x.msg)));
    console.log('seed '+SEED+' (replay: PROP_SEED='+SEED+' node tests/properties.cjs)');
    assert.deepEqual(errors,[],'no page errors');
    assert.equal(failed.length,0,failed.length+' properties failed');
    console.log('PASS property tests');
  } finally { await browser.close(); }
})().catch(e=>{ console.error(e); process.exit(1); });
