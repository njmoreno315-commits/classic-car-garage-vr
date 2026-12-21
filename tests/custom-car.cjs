// Run with Node and Playwright installed: node tests/custom-car.cjs
// Serve the repository at GARAGE_URL (default http://127.0.0.1:8765).
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
(async()=>{
  const browser=await chromium.launch({headless:true,...(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{}),args:['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
  try {
    const page=await browser.newPage({viewport:{width:1280,height:800}});
    const errors=[]; page.on('pageerror',e=>errors.push(e.message));
    await page.goto(process.env.GARAGE_URL||'http://127.0.0.1:8765');
    await page.waitForFunction(()=>window.__garageVR);
    await page.click('#playBtn');
    assert.equal(await page.locator('#vrBtn2').count(),1);
    let result=await page.evaluate(()=>{
      const g=window.__garageVR;
      const starter=g.scene.children.find(o=>o.name==='Arroyo Custom');
      return {name:g.driveCar.name,wheels:starter.userData.parts.wheels.length,
        driveWheels:g.driveCar.userData.parts.wheels.length,
        steer:!!g.driveCar.userData.parts.steerWheel};
    });
    assert.deepEqual(result,{name:'Arroyo Custom',wheels:4,driveWheels:4,steer:true});
    for(let i=0;i<5;i++)await page.click('#repairBtn');
    assert.equal(await page.evaluate(()=>window.__garageVR.state.repairs),5);
    assert(await page.evaluate(()=>{
      const s=window.__garageVR.scene.children.find(o=>o.name==='Arroyo Custom');
      const p=s.userData.parts;
      return p.bumpers.every(b=>b.visible)&&p.wheels[1].scale.y===1&&p.headlights[0].emissiveIntensity===1.6;
    }));
    await page.click('#paintBtn');
    assert(await page.evaluate(()=>{
      const g=window.__garageVR;
      const s=g.scene.children.find(o=>o.name==='Arroyo Custom');
      return g.state.paint===1&&s.userData.parts.paint.color.equals(g.driveCar.userData.parts.paint.color);
    }));
    // Exercise the same collection action used by controller/ray interactions.
    assert(await page.evaluate(()=>{
      const g=window.__garageVR;
      const target=g.hitTargets.find(o=>o.userData.action?.type==='collect');
      if(!target)return false;
      g.handleAction(target.userData.action);
      return target.userData.action.entry.owned;
    }));
    await page.click('#driveBtn');
    assert.equal(await page.evaluate(()=>window.__garageVR.state.mode),'drive');
    await page.keyboard.down('w'); await page.waitForTimeout(1000); await page.keyboard.up('w');
    assert(await page.evaluate(()=>window.__garageVR.state.speed>0));
    await page.keyboard.down('a'); await page.waitForTimeout(300); await page.keyboard.up('a');
    assert(await page.evaluate(()=>Math.abs(window.__garageVR.state.steerAngle)>0));
    await page.click('#driveBtn');
    assert.equal(await page.evaluate(()=>window.__garageVR.state.mode),'garage');
    assert.deepEqual(errors,[]);
    console.log('PASS: model, VR entry button, five repairs, paint, collection, acceleration, steering, garage return; no page errors.');
  } finally {await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
