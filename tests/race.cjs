// Race, road shape, XP, decal, chest and save checks: node tests/race.cjs (serve the repo first, see custom-car.cjs)
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
(async()=>{
  const browser=await chromium.launch({headless:true,...(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{}),args:['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
  try{
    const page=await browser.newPage({viewport:{width:1000,height:650}});
    const errors=[]; page.on('pageerror',e=>errors.push(e.message));
    page.on('console',m=>{ if(m.type()==='error')errors.push(m.text()); });
    const url=process.env.GARAGE_URL||'http://127.0.0.1:8765';
    await page.goto(url); await page.waitForFunction(()=>window.__garageVR); await page.click('#playBtn');
    for(let i=0;i<5;i++)await page.click('#repairBtn');
    // buy from the page shop with earned coins
    await page.click('#shopBtn'); await page.click('[data-decal=flames]'); await page.click('#shopClose');
    const r=await page.evaluate(()=>{
      const g=window.__garageVR,s=g.state,out={},log=[]; g.renderer.setAnimationLoop(null);
      out.bought=s.decal==='flames'&&s.decals.flames===3&&s.coins===80;
      const key=(k,on)=>dispatchEvent(new KeyboardEvent(on?'keydown':'keyup',{key:k}));
      const run=(gas,steer)=>{ // returns {place,time,overlap,maxSpeed}
        const xp0=s.xp; let t=0,overlap=0,max=0,moved=0; g.startRace(); if(gas)key('w',true);
        while(s.mode==='drive'&&t<200){ if(steer)s.steer=steer(g,s); g.updateDrive(1/60); t+=1/60; max=Math.max(max,s.speed);
          if(s.race)g.rivals.forEach(r=>{ if(Math.abs(r.dist-s.race.dist)<4.4&&Math.abs(r.x-s.carX)<1.5)overlap++; });
          for(let i=0;i<3;i++)for(let j=i+1;j<3;j++){const a=g.rivals[i],b=g.rivals[j]; if(s.race&&Math.abs(a.dist-b.dist)<4.4&&Math.abs(a.x-b.x)<1.4)moved++;} }
        if(gas)key('w',false); s.steer=0; return {place:s.lastPlace,xp:s.xp-xp0,t:+t.toFixed(1),max:+max.toFixed(1),overlap,rivalOverlap:moved}; };
      // drive around whoever is ahead
      const dodge=(g,s)=>{ const a=g.rivals.filter(r=>r.dist-s.race.dist>0&&r.dist-s.race.dist<22).sort((p,q)=>p.dist-q.dist)[0];
        let goal=0; if(a)goal=[-2.9,0,2.9].filter(l=>Math.abs(l-a.x)>2).sort((p,q)=>Math.abs(p-s.carX)-Math.abs(q-s.carX))[0]; else goal=s.carX;
        return Math.max(-1,Math.min(1,(goal-s.carX)*1.2)); };
      const good=run(true,dodge),lazy=run(false,null),third=run(true,dodge); log.push(good,lazy,third);
      out.goodWins=good.place===1||third.place===1; out.finished=s.races===3; out.skillPays=good.place<lazy.place;
      out.noDriveThrough=[good,lazy,third].every(r=>r.overlap===0); out.rivalsApart=[good,lazy,third].every(r=>r.rivalOverlap<30);
      out.boostUsed=s.decals.flames===0; out.chest=s.chests===1;
      // pinned against either road edge by an outer-lane rival, alone or three wide: nobody overlaps
      const pinned=(side,wide)=>{ g.startRace(); s.countdown=0; let worst=9;
        const place=(r,x,d)=>{ r.x=r.tx=x; r.dist=s.race.dist+d; r.v=r.base=20; };
        s.race.dist=100; s.speed=s.wasSpeed=20; s.carX=side*3.6;
        place(g.rivals[0],side*2.9,0); place(g.rivals[1],0,wide?0:80); place(g.rivals[2],-side*2.9,wide?0:120);
        for(let i=0;i<240;i++){ s.steer=side; g.updateDrive(1/60);
          const all=g.rivals.concat([{dist:s.race.dist,x:s.carX}]);
          all.forEach((a,m)=>all.slice(m+1).forEach(b=>{ if(Math.abs(a.dist-b.dist)<4.4)worst=Math.min(worst,Math.abs(a.x-b.x)); }));
          if(all.some(c=>Math.abs(c.x)>3.61))worst=-1; }
        s.steer=0; g.handleAction({type:'exitDrive'}); return +worst.toFixed(2); };
      out.edge=[pinned(-1,false),pinned(1,false),pinned(-1,true),pinned(1,true)]; log.push(out.edge); out.edge=out.edge.every(w=>w>=1.5);
      // curves and hills on every track: smooth, gentle, back to level at the finish, and everything sits on the road
      const shape=id=>{ g.doTrack(id); const out={}; const T=g.track(), step=1; let maxBend=0,maxSlope=0,jump=0,left=0,right=0,up=0,down=0,prev=null;
        for(let m=0;m<=g.track().len;m+=step){ const t=g.sumBends(T.turns,m),h=g.sumBends(T.hills,m);
          maxBend=Math.max(maxBend,Math.abs(t[2])); maxSlope=Math.max(maxSlope,Math.abs(h[1]));
          if(t[2]>.002)right++; if(t[2]<-.002)left++; if(h[1]>.02)up++; if(h[1]<-.02)down++;
          if(prev)jump=Math.max(jump,Math.abs(t[0]-prev[0]-prev[1]*step),Math.abs(h[0]-prev[2]-prev[3]*step)); prev=[t[0],t[1],h[0],h[1]]; }
        out.roadGentle=maxBend<=.0045&&maxSlope<=.06&&jump<.01&&g.sumBends(T.turns,60)[0]===0&&g.sumBends(T.hills,60)[0]===0; out.roadVaried=left>80&&right>80&&up>80&&down>80;
        out.roadLevelAtFinish=Math.abs(g.sumBends(T.hills,g.track().len)[1])<1e-9;
        const drive=(to,steer)=>{ g.startRace(); s.countdown=0; let off=0,under=0,far=0,edge=0,n=0;
          while(s.race&&s.race.dist<to&&n++<9000){ s.steer=steer?Math.max(-1,Math.min(1,-s.carX*.8)):0; g.updateDrive(1/60); if(!s.race)break;
            edge=Math.max(edge,Math.abs(s.carX)); const here=g.bendAt(0); under=Math.max(under,Math.abs(here.x),Math.abs(here.y));
            g.rivals.forEach(r=>{ const b=g.bendAt(s.race.dist-r.dist); off=Math.max(off,Math.abs(r.car.position.x-r.x-b.x),Math.abs(r.car.position.y-b.y)); });
            g.coinsPool.filter(c=>c.visible).forEach(c=>{ const b=g.bendAt(c.position.z); off=Math.max(off,Math.abs(c.position.x-c.userData.lane-b.x),Math.abs(c.position.y-1-b.y)); });
            far=Math.max(far,Math.abs(g.bendAt(-120).x)); }
          s.steer=0; g.handleAction({type:'exitDrive'}); return {off,under,far,edge}; };
        const a=drive(T.len-10,true), b=drive(T.len-10,false); log.push([id,a,b]);
        out.thingsSitOnRoad=a.off<1e-6&&a.under<.02; out.curvesShow=a.far>8;
        out.curvePullsButNeverOffRoad=b.edge>.5&&b.edge<3.3;
        // the drawn road surface matches the place used for cars, also between its cross rows
        g.startRace(); s.countdown=0; while(s.race.dist<230)g.updateDrive(1/60);
        const p=g.road.geometry.attributes.position; let gap=0;
        for(let i=0;i<p.count;i+=2){ const z=p.getZ(i); if(z>30)continue; const q=g.bendAt(z); gap=Math.max(gap,Math.abs(p.getY(i)-.02-q.y),Math.abs((p.getX(i)+p.getX(i+1))/2-q.x)); }
        out.roadMeshMatches=gap<1e-4; g.handleAction({type:'exitDrive'});
        out.garageGroundBack=g.ground.visible;
        // Drive Test stays straight and flat, also right after a race
        g.startDrive(); s.countdown=0; for(let i=0;i<300;i++)g.updateDrive(1/60);
        const f=g.bendAt(-150); out.driveTestStraight=f.x===0&&f.y===0&&s.carX===0&&!g.ground.visible; g.handleAction({type:'exitDrive'}); return out; };
      out.threeTracks=g.TRACKS.length===3&&g.TRACKS.every((k,i)=>!i||k.len>=g.TRACKS[i-1].len+500);
      g.TRACKS.forEach(k=>Object.entries(shape(k.id)).forEach(([n,ok])=>out[k.id+'_'+n]=ok));
      // v11 track choice: the button steps through all three, not during a race, and the finish is at the track's own length
      g.doTrack('desert'); const seen=[]; for(let i=0;i<3;i++){ g.handleAction({type:'track'}); seen.push(s.track); }
      out.trackButton=seen.join()==='mesa,sprint,desert'; g.doTrack('nope'); out.badTrackIgnored=s.track==='desert';
      g.startRace(); g.handleAction({type:'track'}); out.noSwitchInRace=s.track==='desert'; g.handleAction({type:'exitDrive'});
      const per=g.TRACKS.map(k=>{ g.doTrack(k.id); s.decal=null; const c0=s.coins,n0=s.races,x=run(true,dodge),coins=s.coins-c0-s.driveCoins;
        return {id:k.id,len:k.len,...x,coins,prize:x.xp-s.driveCoins,done:s.races===n0+1}; }); log.push(per);
      out.tracksFinish=per.every(p=>p.done&&p.overlap===0); out.longerTakesLonger=per[0].t+10<per[1].t&&per[1].t+10<per[2].t;
      const pays=[[100,70,50,35],[60,40,25,15]].map(l=>per.map((p,i)=>Math.round(l[p.place-1]*[.6,1,1.6][i])));
      out.payFollowsLength=per.every((p,i)=>p.prize===pays[0][i]&&p.coins===pays[1][i])&&g.TRACKS.every(k=>Math.abs(k.pay-k.len/1500)<.01);
      out.winnableOnEveryTrack=g.TRACKS.every(k=>{ g.doTrack(k.id); for(let i=0;i<3;i++)if(run(true,dodge).place===1)return true; return false; });
      // v12 rival difficulty: the button steps through three, not during a race; harder is faster and pays more
      g.doTrack('desert'); out.normalByDefault=s.rivals==='normal'; const levels=[]; for(let i=0;i<3;i++){ g.handleAction({type:'rivals'}); levels.push(s.rivals); }
      out.rivalsButton=levels.join()==='hard,easy,normal'; g.doRivals('nope'); out.badRivalsIgnored=s.rivals==='normal';
      g.startRace(); g.handleAction({type:'rivals'}); out.noRivalsSwitchInRace=s.rivals==='normal'; g.handleAction({type:'exitDrive'});
      const lvl=(id,xp,gas)=>{ s.xp=xp; s.level=1+Math.floor(xp/100); s.xp2=0; s.decal=null; g.doRivals(id); const c=s.coins,x=run(gas,dodge); return {id,xp,gas,...x,prize:x.xp-s.driveCoins,coins:s.coins-c-s.driveCoins}; };
      const hold=id=>{ s.xp=0; s.level=1; g.doRivals(id); g.startRace(); s.countdown=0; for(let i=0;i<900;i++)g.updateDrive(1/60); const d=Math.max(...g.rivals.map(q=>q.dist)); g.handleAction({type:'exitDrive'}); return d; };
      const pace=['easy','normal','hard'].map(hold); log.push(pace); out.harderIsFaster=pace[0]+20<pace[1]&&pace[1]+10<pace[2];
      const by=['easy','normal','hard'].map(id=>lvl(id,0,true)), mult=[.7,1,1.4]; log.push(by);
      out.harderPaysMore=by.every((q,i)=>q.prize===Math.round([100,70,50,35][q.place-1]*mult[i])&&q.coins===Math.round([60,40,25,15][q.place-1]*mult[i]));
      out.rivalsStaySolid=by.every(q=>q.overlap===0&&q.rivalOverlap<30);
      out.hardWinnable=[0,1100].every(xp=>g.TRACKS.every(k=>{ g.doTrack(k.id); for(let i=0;i<4;i++){ const q=lvl('hard',xp,true); if(q.place===1)return true; } return false; }));
      // easy: a phone player who only steers (no gas) still gets on the podium, new or level 12
      out.easyWithoutGas=[0,1100].every(xp=>g.TRACKS.every(k=>{ g.doTrack(k.id); return lvl('easy',xp,false).place<=2; }));
      g.doRivals('normal');
      // v13 finish times: exact at the line, one best per track, only a faster finish replaces it, unfinished races never count
      const msg=()=>document.getElementById('toast').textContent, T=g.TRACKS.map(k=>k.id);
      out.timeText=[g.timeText(48.2),g.timeText(59.999),g.timeText(61.05),g.timeText(125)].join()==='0:48.20,1:00.00,1:01.05,2:05.00';
      out.everyTrackHasBest=g.TRACKS.every(k=>s.best[k.id]>=k.len/60&&s.best[k.id]<=k.len/10);
      const timed=()=>{ let n=0; s.decal=null; g.startRace(); s.countdown=0; while(s.mode==='drive'&&n<12000){ s.steer=dodge(g,s); if(n===600)out.clock=g.dashLabel().includes('⏱ 0:10 ')&&g.dashText.material.map.image.width<1010; g.updateDrive(1/60); n++; } s.steer=0; return n; };
      s.best={}; g.doTrack('desert'); out.noBestYet=!/best/i.test(document.getElementById('trackBtn').textContent);
      const steps=timed(), first=s.best.desert; log.push(['time',steps,first]);
      out.timeExact=first*60>steps-2-.4&&first*60<=steps-1+.4; out.firstIsBest=msg().includes(g.timeText(first)+' · NEW BEST!')&&Object.keys(s.best).join()==='desert';
      s.best.desert=20; timed(); out.slowerKeepsBest=s.best.desert===20&&msg().includes(' · best 0:20.00')&&!msg().includes('NEW');
      s.best.desert=149; timed(); out.fasterReplacesBest=s.best.desert<149&&msg().includes('NEW BEST!');
      const kept=JSON.stringify(s.best); g.startRace(); s.countdown=0; for(let i=0;i<600;i++)g.updateDrive(1/60); g.handleAction({type:'exitDrive'});
      g.startRace(); s.countdown=0; key('s',true); for(let i=0;i<9100;i++)g.updateDrive(1/60); key('s',false); out.unfinishedNeverCounts=s.mode==='garage'&&JSON.stringify(s.best)===kept;
      g.startRace(); for(let i=0;i<60;i++)g.updateDrive(1/60); out.countdownIsFree=s.race.time===0&&s.countdown>0; g.handleAction({type:'exitDrive'});
      out.bestShown=document.getElementById('trackBtn').textContent.includes('best '+g.timeText(s.best.desert)); g.doTrack(T[0]); out.bestPerTrack=!/best/i.test(document.getElementById('trackBtn').textContent);
      s.best={sprint:31.25,desert:48.07};
      s.chests=1; s.xp2=0; g.doTrack('desert'); g.doDecal('flames');
      // chest prizes
      const c0=s.coins; g.openChest(()=>.2); out.coins=s.coins>c0&&s.chests===0;
      g.openChest(()=>.2); out.noFreeRepeat=s.chests===0&&s.coins>c0;
      s.chests=2; g.openChest(()=>.6); out.decalPrize=s.decals.checker===3;
      g.openChest(()=>.9); out.xp2=s.xp2===3;
      const dbl=run(true,dodge); log.push(dbl); out.doubled=s.xp2===2&&dbl.xp%2===0&&dbl.xp>=70;
      // leaving early gives no race reward; parking to the time limit neither
      const x=s.xp,n=s.races; g.startRace(); s.countdown=0; for(let i=0;i<60;i++)g.updateDrive(1/60); g.handleAction({type:'exitDrive'});
      out.quit=s.races===n&&s.xp-x===0;
      s.coins=77; g.doTrack('mesa'); g.doRivals('hard'); g.saveGame(); out.want=JSON.stringify([s.coins,s.xp,s.level,s.repairs,s.races,s.wins,s.decal,s.decals,s.xp2,s.track,s.rivals,s.best]); out.log=log; return out; });
    console.log(JSON.stringify(r,null,1));
    for(const [k,v] of Object.entries(r))assert(v,k);
    await page.reload(); await page.waitForFunction(()=>window.__garageVR);
    assert.equal(await page.evaluate(()=>{const s=window.__garageVR.state;return JSON.stringify([s.coins,s.xp,s.level,s.repairs,s.races,s.wins,s.decal,s.decals,s.xp2,s.track,s.rivals,s.best]);}),r.want,'save survives reload');
    // a broken save must not break the game
    await page.evaluate(()=>localStorage.setItem('ccgvr-save-1','{"v":1,"coins":"x","decal":"nope","track":"nope","rivals":"nope","best":{"sprint":0.01,"desert":"fast","mesa":100,"nope":50},"owned":5,"repairs":-3}'));
    await page.reload(); await page.waitForFunction(()=>window.__garageVR);
    assert.equal(await page.evaluate(()=>window.__garageVR.state.coins),0);
    // times no car could drive are dropped, a real one stays
    assert.equal(await page.evaluate(()=>JSON.stringify(window.__garageVR.state.best)),'{"mesa":100}');
    // a save from before v11 has no track, a broken one a wrong track: both get the road players know
    assert.equal(await page.evaluate(()=>window.__garageVR.track().id),'desert');
    assert.equal(await page.evaluate(()=>window.__garageVR.state.rivals),'normal');
    await page.click('#playBtn'); await page.click('#rivalsBtn'); assert.match(await page.textContent('#rivalsBtn'),/Rivals: Hard/);
    await page.click('#trackBtn'); assert.match(await page.textContent('#trackBtn'),/Mesa Tour · 2400 m/);
    assert.deepEqual(errors,[]);
    console.log('PASS: race, three tracks, rival difficulty, finish times, curves and hills, rivals, XP, decals, chests, saving.');
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
