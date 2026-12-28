// VR BEST v17 look engine: node tests/look-engine.cjs (serve the repo first, see custom-car.cjs)
// Checks the neon sign, the shiny floor's room picture, the flicker-on and the draw-call cost.
// SHOTS=dir saves a garage picture. It proves the logic, NOT how it looks in a Quest.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const fs=require('node:fs');
(async()=>{
  const browser=await chromium.launch({headless:true,...(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{}),args:['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
  try{
    const page=await browser.newPage({viewport:{width:1200,height:700}});
    const errors=[]; page.on('pageerror',e=>errors.push(e.message));
    page.on('console',m=>{ if(m.type()==='error')errors.push(m.text()); });
    await page.goto(process.env.GARAGE_URL||'http://127.0.0.1:8765');
    await page.waitForFunction(()=>window.__garageVR); await page.click('#playBtn');
    await page.waitForTimeout(800);
    const r=await page.evaluate(()=>{
      const g=window.__garageVR,out={},T=g.lookSample.constructor; g.renderer.setAnimationLoop(null);
      // 1. the floor is polished and reflects a picture of this garage, not the generic studio
      const fm=g.garageFloor.material; out.floorShiny=fm.type==='MeshStandardMaterial'&&fm.roughness<.5;
      out.roomPicture=!!g.roomEnv&&fm.envMap===g.roomEnv&&fm.envMap!==g.scene.environment;
      out.recapture=g.captureRoom()&&fm.envMap===g.roomEnv;
      // 2. the sample sign, glow and ring: additive, never baked away, inside the garage
      const parts=[]; g.lookSample.traverse(o=>{ if(o.isMesh)parts.push(o); });
      out.parts=parts.length; out.additive=parts.every(o=>o.material.blending===2||o.material.type==='MeshBasicMaterial');
      out.notBaked=parts.every(o=>o.userData.noBake===true);
      out.hidesInDrive=(()=>{ let p=g.lookSample; while(p.parent&&p.parent!==g.scene)p=p.parent; return p.parent===g.scene; })();
      // 3. flicker on: dark at first, flickering, then steady
      const L=g.LOOK; L.start=null; const op=t=>{ g.updateLook(100+t); return L.signs[0].mat.opacity; };
      const seen=[op(0),op(.1)]; const mids=[]; for(let t=.3;t<1.2;t+=.05)mids.push(op(t));
      out.startsDark=seen.every(v=>v===0); out.flickers=mids.some(v=>v<.5)&&mids.some(v=>v>.9);
      out.steady=[2,3,5,9].every(t=>op(t)>.93&&op(t)<=1); out.count=L.signs.length;
      // 4. draw calls in the garage view, with and without the sample
      const cam=g.camera, rd=g.renderer; rd.info.autoReset=false;
      const calls=()=>{ rd.info.reset(); rd.render(g.scene,cam); return rd.info.render.calls; };
      out.callsWith=calls(); g.lookSample.visible=false; out.callsWithout=calls(); g.lookSample.visible=true; rd.info.autoReset=true;
      // 5. moods: night darkens the room and lights the car from the garage picture; driving stays in daylight; day restores all
      const lum=()=>{ rd.render(g.scene,cam); const gl=rd.getContext(),a=new Uint8Array(4); let t=0; for(const [x,y] of [[200,500],[600,560],[1000,500],[600,300]]){ gl.readPixels(x,y,1,1,gl.RGBA,gl.UNSIGNED_BYTE,a); t+=a[0]+a[1]+a[2]; } return t; };
      const studio=g.scene.environment, dayLum=lum(); out.callsDay=calls();
      g.setMood('night'); out.nightEnv=g.scene.environment===g.roomEnv&&g.roomEnv!==studio; out.darker=lum()<dayLum*.85; out.callsNight=calls();
      g.startDrive(); out.driveDay=g.scene.environment===studio; g.endDrive&&g.endDrive(); out.backToNight=g.scene.environment===g.roomEnv;
      g.renderer.setAnimationLoop(null); g.setMood('day'); out.dayBack=g.scene.environment===studio&&g.scene.environmentIntensity===1;
      calls(); out.shot=rd.domElement.toDataURL('image/png');
      return out; });
    if(process.env.SHOTS){ fs.mkdirSync(process.env.SHOTS,{recursive:true}); fs.writeFileSync(process.env.SHOTS+'/look-v17.png',Buffer.from(r.shot.split(',')[1],'base64')); }
    delete r.shot; console.log(JSON.stringify(r));
    assert.ok(r.floorShiny,'floor is polished'); assert.ok(r.roomPicture,'floor reflects the garage picture'); assert.ok(r.recapture,'the room can be captured again');
    assert.equal(r.parts,5,'sign, wall glow, floor glow, ring and its halo'); assert.ok(r.additive,'glow parts are additive'); assert.ok(r.notBaked,'glow parts are not merged away');
    assert.ok(r.hidesInDrive,'the sample sits in the garage group, which hides while driving');
    assert.ok(r.startsDark&&r.flickers&&r.steady,'neon flickers on then holds steady');
    assert.equal(r.callsWith-r.callsWithout,5,'the sample costs 5 draw calls');
    assert.ok(r.nightEnv&&r.darker,'night mood darkens the garage and lights it from its own picture');
    assert.equal(r.callsNight,r.callsDay,'night mood costs no draw calls');
    assert.ok(r.driveDay&&r.backToNight&&r.dayBack,'driving stays in daylight; the mood comes back after; day restores the studio light');
    assert.deepEqual(errors,[],'no page errors');
    console.log('look engine: all checks passed');
  } finally { await browser.close(); }
})().catch(e=>{ console.error(e); process.exit(1); });
