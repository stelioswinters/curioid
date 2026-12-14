/* CURIOID category bundle: tiny-games. Release identity is synchronized from the homepage footer. */
(() => {
  'use strict';
  const window = globalThis.window;

  // Monotonic best-score commits are serialized across tabs.
  async function commitTinyGameBest(key, candidate, direction = 'max') {
    if (!Number.isFinite(candidate) || candidate < 0) throw new TypeError('Best-score candidate must be a finite non-negative number.');
    const locks = window.navigator?.locks;
    if (!locks?.request) throw new Error('Cross-tab score protection is unavailable. The score was not saved.');
    return locks.request('curioid:tiny-games:best-scores:v1', { mode: 'exclusive' }, async () => {
      let raw;
      try { raw = localStorage.getItem(key); }
      catch (error) { throw new Error(`Could not read the saved best score: ${String(error?.message || error).slice(0, 120)}`); }
      let current = null;
      if (raw !== null) {
        if (typeof raw !== 'string' || raw.trim() === '') throw new Error('The saved best score is malformed and was left untouched.');
        current = Number(raw);
        if (!Number.isFinite(current) || current < 0) throw new Error('The saved best score is malformed and was left untouched.');
      }
      const next = current === null ? candidate : direction === 'min' ? Math.min(current, candidate) : Math.max(current, candidate);
      if (current !== null && next === current) return current;
      const serialized = String(next);
      try {
        localStorage.setItem(key, serialized);
        if (localStorage.getItem(key) !== serialized) throw new Error('Best-score read-back verification failed.');
        return next;
      } catch (error) {
        let observed = null;
        try { observed = localStorage.getItem(key); } catch (_) {}
        if (observed === serialized) return next;
        throw new Error(`Best score was not confirmed. ${String(error?.message || error).slice(0, 120)}`);
      }
    });
  }
  function readTinyGameBest(key, fallback = 0) {
    try {
      const raw = localStorage.getItem(key);
      if (raw === null || raw.trim() === '') return fallback;
      const value = Number(raw);
      return Number.isFinite(value) && value >= 0 ? value : fallback;
    } catch (_) {
      return fallback;
    }
  }
  function reportTinyGameStorageFailure(error) {
    console.warn('[CURIOID Games] Best-score save was not confirmed:', error);
  }

function pocketMarkup(){return projectFrame('Game / 01','Pocket Universe','The delivery route has become crowded. Collect the shards, dodge the moving things and use your boost before the field folds around you.',`<div class="tool-canvas-wrap game-wrap"><canvas class="tool-canvas pocket-canvas" aria-label="Pocket Universe arcade game" tabindex="0"></canvas><div class="game-hud"><span>SHARDS <b data-score>0 / 9</b></span><span>HULL <b data-hull>100%</b></span><span>BOOST <b data-boost>100%</b></span><span>COMBO <b data-combo>×1</b></span><span>TIME <b data-time>00:00</b></span></div><div class="game-start show" data-game-cover><div><strong>THE ROUTE HAS MOVED.</strong><span>WASD / arrows to steer · Space to dash · drag or point on the field to guide the ship.</span><button class="tool-button primary" type="button" data-action="pocket-start">Begin delivery</button></div></div></div><div class="tool-button-row">${action('↻ Restart run','pocket-restart')}</div>`,panel('Flight notes',`<p class="tool-small">Collect nine light shards and reach the gate. Gravity wells pull you off course, drones chase you, and small orbs can restore your hull or boost.</p><div class="tool-readout"><span>Delivery record</span><strong data-delivery>NOT STARTED</strong></div><div class="tool-readout"><span>Fastest completed run</span><strong data-best-delivery>-</strong></div><p class="tool-small">Hold direction to steer. Press Space for a short dash and temporary invulnerability. Touch controls work too.</p>`),'A short, local arcade run. The field changes every time you launch.');}

function bindPocket(root){
    const canvas=$('.pocket-canvas',root),cover=$('[data-game-cover]',root),recordKey='curioid-pocket-universe-best-v2';let bestTime=Infinity;const storedBestTime=readTinyGameBest(recordKey,Infinity);if(storedBestTime>0)bestTime=storedBestTime;
    const ctx=canvas.getContext('2d',{alpha:false});let w=1,h=1,dpr=1,raf=0,running=false,last=0,time=0,score=0,hull=100,boost=100,combo=1,comboClock=0,invincible=0,player={x:.1,y:.5,vx:0,vy:0},target={x:.1,y:.5},keys={},shards=[],wells=[],drones=[],pickups=[],particles=[],gate={x:.9,y:.5},animationAllowed=siteMotionEnabled&&!document.hidden;
    const fmt=n=>`${String(Math.floor(n/60)).padStart(2,'0')}:${String(Math.floor(n%60)).padStart(2,'0')}`;function showBest(){$('[data-best-delivery]',root).textContent=Number.isFinite(bestTime)?fmt(bestTime):'-';}
    function reset(){time=0;score=0;hull=100;boost=100;combo=1;comboClock=0;invincible=0;player={x:.1,y:.5,vx:0,vy:0};target={x:.1,y:.5};shards=Array.from({length:9},(_,i)=>({x:rand(.2,.83),y:rand(.09,.91),got:false,p:rand(0,7),spin:rand(0,7)}));wells=Array.from({length:7},()=>({x:rand(.25,.84),y:rand(.08,.92),r:rand(.025,.065),p:rand(0,7),m:rand(.28,.8)}));drones=Array.from({length:3},(_,i)=>({x:rand(.34,.82),y:rand(.12,.9),vx:rand(-.02,.02),vy:rand(-.02,.02),phase:rand(0,7),r:rand(7,11)}));pickups=Array.from({length:4},()=>({x:rand(.22,.8),y:rand(.1,.9),type:pick(['shield','boost']),taken:false,phase:rand(0,7)}));particles=[];gate={x:.91,y:rand(.24,.76)};updateHud();draw(0);}
    function resize(){const r=canvas.getBoundingClientRect(),nw=Math.max(1,r.width||canvas.clientWidth||1),nh=Math.max(1,r.height||canvas.clientHeight||1),nd=Math.min(1.5,window.devicePixelRatio||1);w=nw;h=nh;dpr=nd;const pw=Math.max(1,Math.round(w*dpr)),ph=Math.max(1,Math.round(h*dpr));if(canvas.width!==pw)canvas.width=pw;if(canvas.height!==ph)canvas.height=ph;ctx.setTransform(dpr,0,0,dpr,0,0);draw(performance.now());}const stopResize=observeResize(canvas,resize);
    function updateHud(){$('[data-score]',root).textContent=`${score} / 9`;$('[data-hull]',root).textContent=`${Math.max(0,Math.round(hull))}%`;$('[data-boost]',root).textContent=`${Math.round(boost)}%`;$('[data-combo]',root).textContent=`×${combo}`;$('[data-time]',root).textContent=fmt(time);}
    function burst(x,y,color,count=14){for(let i=0;i<count;i++){const a=rand(0,Math.PI*2),v=rand(.05,.32);particles.push({x,y,vx:Math.cos(a)*v,vy:Math.sin(a)*v,life:rand(.25,.8),max:.8,color});}}
    function draw(now=0){if(!ctx)return;ctx.fillStyle='#080e19';ctx.fillRect(0,0,w,h);const bg=ctx.createRadialGradient(w*.48,h*.48,4,w*.48,h*.48,Math.max(w,h)*.68);bg.addColorStop(0,'#1d2435');bg.addColorStop(.55,'#11182a');bg.addColorStop(1,'#070b13');ctx.fillStyle=bg;ctx.fillRect(0,0,w,h);
      for(let i=0;i<150;i++){const sx=(i*97%997)/997*w,sy=(i*173%991)/991*h;ctx.globalAlpha=.14+(i%7)*.055;ctx.fillStyle=i%11===0?'#ff9cba':'#dbe8ff';ctx.fillRect(sx,sy,i%17===0?2:1,i%17===0?2:1);}ctx.globalAlpha=1;
      ctx.strokeStyle='rgba(186,167,255,.12)';ctx.lineWidth=1;for(let r=28;r<Math.max(w,h);r+=35){ctx.beginPath();ctx.ellipse(w*.48,h*.5,r,r*.6,Math.sin(now*.00015)*.12,0,Math.PI*2);ctx.stroke();}
      wells.forEach(z=>{const x=z.x*w+Math.sin(now*.00032+z.p)*w*.015,y=z.y*h+Math.cos(now*.0004+z.p)*h*.018,R=z.r*w*2;const g=ctx.createRadialGradient(x,y,1,x,y,R);g.addColorStop(0,'#08070d');g.addColorStop(.35,'#171020');g.addColorStop(.7,'rgba(128,72,133,.25)');g.addColorStop(1,'rgba(125,91,170,0)');ctx.fillStyle=g;ctx.beginPath();ctx.arc(x,y,R,0,Math.PI*2);ctx.fill();ctx.strokeStyle='rgba(195,153,230,.5)';ctx.lineWidth=1.3;ctx.beginPath();ctx.ellipse(x,y,z.r*w*(1.15+Math.sin(now*.001+z.p)*.08),z.r*w*.62,now*.0002+z.p,0,Math.PI*2);ctx.stroke();});
      shards.forEach(s=>{if(s.got)return;const x=s.x*w,y=s.y*h,a=now*.002+s.spin;ctx.save();ctx.translate(x,y);ctx.rotate(a);ctx.shadowColor='#d6ff69';ctx.shadowBlur=18;ctx.fillStyle='#d6ff69';ctx.beginPath();ctx.moveTo(0,-9);ctx.lineTo(7,0);ctx.lineTo(0,9);ctx.lineTo(-7,0);ctx.closePath();ctx.fill();ctx.restore();});
      pickups.forEach(o=>{if(o.taken)return;const x=o.x*w,y=o.y*h,a=now*.001+o.phase;ctx.save();ctx.translate(x,y);ctx.rotate(a);ctx.strokeStyle=o.type==='shield'?'#75e6d8':'#ffb86b';ctx.lineWidth=2;ctx.shadowColor=ctx.strokeStyle;ctx.shadowBlur=16;ctx.beginPath();ctx.rect(-7,-7,14,14);ctx.stroke();ctx.beginPath();ctx.moveTo(-12,0);ctx.lineTo(12,0);ctx.moveTo(0,-12);ctx.lineTo(0,12);ctx.stroke();ctx.restore();});
      drones.forEach(d=>{const x=d.x*w,y=d.y*h;ctx.save();ctx.translate(x,y);ctx.rotate(Math.atan2(d.vy,d.vx));ctx.fillStyle='#ff668c';ctx.shadowColor='#ff376f';ctx.shadowBlur=17;ctx.beginPath();ctx.moveTo(12,0);ctx.lineTo(-8,-7);ctx.lineTo(-3,0);ctx.lineTo(-8,7);ctx.closePath();ctx.fill();ctx.strokeStyle='#ffe4ee';ctx.lineWidth=1;ctx.stroke();ctx.restore();});
      const gx=gate.x*w,gy=gate.y*h;ctx.strokeStyle=score===9?'#d6ff69':'#806a9b';ctx.lineWidth=3;ctx.shadowColor=score===9?'#d6ff69':'transparent';ctx.shadowBlur=16;ctx.beginPath();ctx.ellipse(gx,gy,18,39,Math.sin(now*.0006)*.2,0,Math.PI*2);ctx.stroke();ctx.beginPath();ctx.ellipse(gx,gy,8,23,0,0,Math.PI*2);ctx.stroke();ctx.shadowBlur=0;
      particles.forEach(p=>{ctx.globalAlpha=clamp(p.life/p.max,0,1);ctx.fillStyle=p.color;ctx.fillRect(p.x*w,p.y*h,3,3);});ctx.globalAlpha=1;
      const px=player.x*w,py=player.y*h;ctx.save();ctx.translate(px,py);ctx.rotate(Math.atan2(player.vy,player.vx));if(invincible>0){ctx.strokeStyle='#75e6d8';ctx.lineWidth=2;ctx.shadowColor='#75e6d8';ctx.shadowBlur=18;ctx.beginPath();ctx.arc(0,0,16,0,Math.PI*2);ctx.stroke();}ctx.fillStyle='#d6ff69';ctx.shadowColor='#d6ff69';ctx.shadowBlur=15;ctx.beginPath();ctx.moveTo(16,0);ctx.lineTo(-10,-8);ctx.lineTo(-5,0);ctx.lineTo(-10,8);ctx.closePath();ctx.fill();ctx.fillStyle='#fff4d7';ctx.beginPath();ctx.arc(-4,0,2.1,0,Math.PI*2);ctx.fill();ctx.restore();
    }
    function frame(now){if(!running||!siteMotionEnabled||!animationAllowed){raf=0;return;}const dt=Math.min(.035,Math.max(.001,(now-last)/1000));last=now;time+=dt;comboClock=Math.max(0,comboClock-dt);if(comboClock===0)combo=1;invincible=Math.max(0,invincible-dt);
      let ax=(keys.ArrowRight||keys.d?1:0)-(keys.ArrowLeft||keys.a?1:0),ay=(keys.ArrowDown||keys.s?1:0)-(keys.ArrowUp||keys.w?1:0);const dx=target.x-player.x,dy=target.y-player.y;if(Math.abs(dx)+Math.abs(dy)>.012){ax+=clamp(dx*4.8,-1,1);ay+=clamp(dy*4.8,-1,1);}const mag=Math.hypot(ax,ay)||1;ax/=mag;ay/=mag;player.vx=(player.vx+ax*dt*1.7)*.988;player.vy=(player.vy+ay*dt*1.7)*.988;player.vx=clamp(player.vx,-.78,.78);player.vy=clamp(player.vy,-.78,.78);
      wells.forEach(z=>{const hx=z.x+Math.sin(now*.00032+z.p)*.015,hy=z.y+Math.cos(now*.0004+z.p)*.018,dx=hx-player.x,dy=hy-player.y,d=Math.hypot(dx,dy)+.014,force=z.m*.00013/(d*d);player.vx-=dx*force*dt;player.vy-=dy*force*dt;});
      player.x=clamp(player.x+player.vx*dt,.025,.975);player.y=clamp(player.y+player.vy*dt,.04,.96);
      shards.forEach(s=>{if(!s.got&&Math.hypot((s.x-player.x)*w,(s.y-player.y)*h)<18){s.got=true;score++;combo=Math.min(9,combo+1);comboClock=4.2;boost=Math.min(100,boost+11);burst(s.x,s.y,'#d6ff69',22);}});
      pickups.forEach(o=>{if(!o.taken&&Math.hypot((o.x-player.x)*w,(o.y-player.y)*h)<20){o.taken=true;if(o.type==='shield'){hull=Math.min(100,hull+23);invincible=Math.max(invincible,1.8);burst(o.x,o.y,'#75e6d8',24);}else{boost=Math.min(100,boost+48);burst(o.x,o.y,'#ffb86b',20);}}});
      drones.forEach(d=>{const dx=player.x-d.x,dy=player.y-d.y,dist=Math.hypot(dx,dy)+.001;d.vx=(d.vx+dx/dist*.0008)*.995;d.vy=(d.vy+dy/dist*.0008)*.995;d.x=clamp(d.x+d.vx,.03,.97);d.y=clamp(d.y+d.vy,.04,.96);if(invincible<=0&&Math.hypot((d.x-player.x)*w,(d.y-player.y)*h)<22){hull-=dt*78;player.vx-=dx*.82;player.vy-=dy*.82;}});
      wells.forEach(z=>{if(invincible<=0&&Math.hypot((z.x-player.x)*w,(z.y-player.y)*h)<z.r*w*.62)hull-=dt*54;});
      particles.forEach(p=>{p.x+=p.vx*dt;p.y+=p.vy*dt;p.life-=dt;});particles=particles.filter(p=>p.life>0);if(boost<100)boost=Math.min(100,boost+dt*2.2);
      gate.y=.5+Math.sin(now*.0006)*.29;
      if(hull<=0||score===9&&Math.hypot((gate.x-player.x)*w,(gate.y-player.y)*h)<29){running=false;cover.classList.add('show');const win=hull>0;cover.querySelector('strong').textContent=win?'DELIVERY ACCEPTED.':'THE FIELD KEPT THE PACKAGE.';cover.querySelector('span').textContent=win?`Nine shards delivered in ${fmt(time)}. The route is already different.`:'Your hull ran out. The gate is still there.';cover.querySelector('button').textContent='Run it again';$('[data-delivery]',root).textContent=win?'DELIVERED':'INTERRUPTED';if(win&&time<bestTime){const achieved=time;void commitTinyGameBest(recordKey,achieved,'min').then(value=>{if(root.isConnected&&Number.isFinite(value)){bestTime=value;showBest();}}).catch(reportTinyGameStorageFailure);}if(win)showTinyGameCongratulations(root,`You delivered all nine shards in ${fmt(time)}. The next field has a fresh route.`,start);}
      updateHud();draw(now);raf=requestAnimationFrame(frame);
    }
    function dash(){if(!running||boost<25)return;boost-=25;invincible=.62;const dx=target.x-player.x,dy=target.y-player.y,m=Math.hypot(dx,dy)||1;player.vx+=dx/m*.72;player.vy+=dy/m*.72;burst(player.x,player.y,'#75e6d8',18);updateHud();}
    function setTarget(e){const r=canvas.getBoundingClientRect();target={x:clamp((e.clientX-r.left)/r.width,0,1),y:clamp((e.clientY-r.top)/r.height,0,1)};}
    function start(){reset();cover.classList.remove('show');running=true;last=performance.now();$('[data-delivery]',root).textContent='IN TRANSIT';canvas.focus({preventScroll:true});if(raf)cancelAnimationFrame(raf);raf=animationAllowed?requestAnimationFrame(frame):0;}
    const stopActivity=watchAnimationActivity(canvas,active=>{animationAllowed=active;if(!active&&raf){cancelAnimationFrame(raf);raf=0;}else if(active&&running&&!raf){last=performance.now();raf=requestAnimationFrame(frame);}});
    canvas.addEventListener('pointerdown',/** @param {CurioidDOMEvent} e */ e=>{setTarget(e);canvas.setPointerCapture(e.pointerId);});canvas.addEventListener('pointermove',/** @param {CurioidDOMEvent} e */ e=>{if(e.pointerType==='touch'||e.buttons||e.pointerType==='mouse')setTarget(e);});const keydown=e=>{if(!running)return;if(['ArrowUp','ArrowDown','ArrowLeft','ArrowRight',' ','Space'].includes(e.key)||e.code==='Space')e.preventDefault();keys[e.key]=true;if(e.code==='Space'&&!e.repeat)dash();},keyup=e=>{keys[e.key]=false;};canvas.addEventListener('keydown',keydown);canvas.addEventListener('keyup',keyup);
    $('[data-action="pocket-start"]',root).addEventListener('click',start);$('[data-action="pocket-restart"]',root).addEventListener('click',start);reset();showBest();return()=>{running=false;if(raf)cancelAnimationFrame(raf);stopResize();stopActivity();canvas.removeEventListener('keydown',keydown);canvas.removeEventListener('keyup',keyup);};
  }

function ritualMarkup(){return projectFrame('Game / 02','One-Button Ritual','A moving green mark circles the ring. Time one press to meet it. Later rounds move faster; when the opposite mark appears, the two-pointer bar must line up with both at once.',`<div class="ritual-stage"><div class="ritual-ring"><div class="ritual-target ritual-target-a"></div><div class="ritual-target ritual-target-b" hidden></div><div class="ritual-pointer" data-ritual-pointer></div><div class="ritual-core"><strong data-ritual-round>01</strong><small>ROUND / 50</small></div></div><div class="ritual-progress"><span data-ritual-progress></span></div><div class="ritual-feedback" data-ritual-feedback>THE MACHINE IS WAITING.</div><div class="ritual-actions"><button class="tool-button primary" type="button" data-action="ritual-begin">BEGIN RITUAL</button><button class="tool-button ritual-hit" type="button" data-action="ritual-hit" disabled>PRESS / SPACE</button></div><p class="ritual-instruction" data-ritual-instruction>LINE UP THE POINTER WITH THE GREEN MARK</p></div>`,panel('Ritual record',`<div class="tool-readout"><span>Round</span><strong data-ritual-round-readout>0 / 50</strong></div><div class="tool-readout"><span>Successful marks</span><strong data-ritual-score>0</strong></div><div class="tool-readout"><span>Current chain</span><strong data-ritual-chain>0</strong></div><div class="tool-readout"><span>Best chain</span><strong data-ritual-best>0</strong></div><div class="tool-readout"><span>Precision</span><strong data-ritual-precision>-</strong></div><div class="tool-readout"><span>Final instruction</span><strong data-ritual-final>LOCKED</strong></div><p class="tool-small">Targets keep moving during every round. The pointer has two opposite ends, so one accurate press lines up with both green marks together once dual-lock rounds begin.</p>${action('Restart ritual','ritual-reset')}`),'A timing game built around a single reliable rule: press when the moving pointer reaches the moving green mark. Dual-lock rounds require both opposite ends to align on the same press.');}

function bindRitual(root){
    const bestKey='curioid-ritual-best-chain-v4';let best=readTinyGameBest(bestKey,0);
    let angle=0,raf=0,running=false,round=0,targetRounds=50,score=0,chain=0,precision=[],baseTarget=0,targetAngle=0,width=.82,last=0,roundStart=0,done=false,misses=0,animationAllowed=siteMotionEnabled&&!document.hidden,hitLock=false,hitUnlockTimer=0,hitUnlockToken=0,disposed=false;
    const pointer=$('[data-ritual-pointer]',root),stage=$('.ritual-ring',root),hitButton=$('[data-action="ritual-hit"]',root),beginButton=$('[data-action="ritual-begin"]',root),targetA=$('.ritual-target-a',root),targetB=$('.ritual-target-b',root),instruction=$('[data-ritual-instruction]',root);
    const wrap=a=>((a%(Math.PI*2))+(Math.PI*2))%(Math.PI*2),diff=(a,b)=>Math.atan2(Math.sin(a-b),Math.cos(a-b));
    function updateTargetArt(){const dual=round>=Math.ceil(targetRounds/2),spanDeg=Math.max(8,width*180/Math.PI),startDeg=-spanDeg/2,arc=`conic-gradient(from ${startDeg}deg,#d6ff69 0deg ${spanDeg}deg,transparent ${spanDeg}deg 360deg)`;targetA.style.background=arc;targetB.style.background=arc;targetA.style.transform=`rotate(${targetAngle}rad)`;targetB.hidden=!dual;targetB.style.transform=`rotate(${wrap(targetAngle+Math.PI)}rad)`;}
    function configureRound(){const p=(round-1)/Math.max(1,targetRounds-1);width=.82-Math.pow(p,1.12)*.61;baseTarget=rand(0,Math.PI*2);targetAngle=baseTarget;roundStart=performance.now();stage.classList.toggle('ritual-final-round',round===targetRounds);stage.classList.toggle('ritual-dual-round',round>=Math.ceil(targetRounds/2));instruction.textContent=round>=Math.ceil(targetRounds/2)?'DUAL LOCK · BOTH OPPOSITE MARKS MUST ALIGN TOGETHER':'LINE UP THE POINTER WITH THE GREEN MARK';updateTargetArt();}
    function update(){const r=Math.min(targetRounds,Math.max(0,round));$('[data-ritual-round]',root).textContent=String(r||1).padStart(2,'0');$('.ritual-core small',root).textContent=`ROUND / ${targetRounds}`;$('[data-ritual-round-readout]',root).textContent=`${r} / ${targetRounds}`;$('[data-ritual-score]',root).textContent=score;$('[data-ritual-chain]',root).textContent=chain;$('[data-ritual-best]',root).textContent=best;$('[data-ritual-precision]',root).textContent=precision.length?`${Math.round(precision.reduce((a,b)=>a+b,0)/precision.length)}%`:'-';$('[data-ritual-final]',root).textContent=round>=Math.ceil(targetRounds/2)?'DUAL LOCK ACTIVE':round>=Math.ceil(targetRounds*.36)?'TARGETS ACCELERATING':'SINGLE LOCK';$('[data-ritual-progress]',root).style.width=`${clamp((round/targetRounds)*100,0,100)}%`;}
    function persistBest(){if(chain>best){const achieved=chain;void commitTinyGameBest(bestKey,achieved,'max').then(value=>{if(root.isConnected&&Number.isFinite(value)){best=value;update();}}).catch(reportTinyGameStorageFailure);}}
    function clearHitUnlockTimer(){hitUnlockToken++;if(hitUnlockTimer)clearTimeout(hitUnlockTimer);hitUnlockTimer=0;}
    function scheduleHitUnlock(){clearHitUnlockTimer();const token=hitUnlockToken;hitUnlockTimer=setTimeout(()=>{if(token!==hitUnlockToken)return;hitUnlockTimer=0;if(!disposed&&running)hitLock=false;},100);}
    function finish(){done=true;running=false;if(raf)cancelAnimationFrame(raf);raf=0;hitButton.disabled=true;beginButton.hidden=false;beginButton.textContent='PLAY AGAIN';$('[data-ritual-feedback]',root).textContent=`RITUAL COMPLETE · ${score} / ${targetRounds} MARKS · ${misses} MISSES`;stage.classList.remove('ritual-flicker');update();showTinyGameCongratulations(root,`You completed ${targetRounds} timing marks. The next ritual adds ten rounds and tightens the timing window.`,()=>{targetRounds+=10;start();});}
    function frame(now){if(!running||!siteMotionEnabled||!animationAllowed){raf=0;return;}const dt=Math.min(.04,Math.max(.001,(now-last)/1000));last=now;const p=(round-1)/49,pace=1+Math.pow(p,1.55)*4.2,dir=Math.sin(now*.00055+round*.71)>.12?1:-1;angle=wrap(angle+dt*(1.12+pace*.74)*(round<20?1:dir));const targetSpeed=(.24+pace*.18)*(round<25?1:1.18);targetAngle=wrap(baseTarget+((now-roundStart)/1000)*targetSpeed*(round%2?1:-1));pointer.style.transform=`rotate(${angle}rad)`;updateTargetArt();if(round>34&&Math.sin(now*.009)>0.995)stage.classList.add('ritual-flicker');else stage.classList.remove('ritual-flicker');raf=requestAnimationFrame(frame);}
    function hit(){if(!running||done||hitLock)return;hitLock=true;const dual=round>=25,delta=Math.abs(diff(angle,targetAngle)),tolerance=Math.max(.07,width*(.5-(round/50)*.035)),accuracy=clamp(1-delta/tolerance,0,1);
      if(accuracy>0){score++;chain++;precision.push(Math.round(accuracy*100));persistBest();$('[data-ritual-feedback]',root).textContent=dual?(accuracy>.72?'BOTH LOCKED. CLEAN.':'DUAL LOCK CONFIRMED.'):(accuracy>.82?'CLEAN. TOO CLEAN.':accuracy>.42?'ACCEPTED.':'BARELY ACCEPTED.');}
      else{chain=0;misses++;$('[data-ritual-feedback]',root).textContent=dual?'THE TWO MARKS MISSED TOGETHER.':'MISSED. FOLLOW THE GREEN MARK.';}
      update();
      if(round>=targetRounds){finish();hitLock=false;return;}
      round++;configureRound();update();scheduleHitUnlock();
    }
    function start(){clearHitUnlockTimer();if(raf)cancelAnimationFrame(raf);round=1;score=0;chain=0;precision=[];misses=0;done=false;running=true;hitLock=false;angle=rand(0,Math.PI*2);last=performance.now();beginButton.hidden=true;hitButton.disabled=false;hitButton.focus({preventScroll:true});$('[data-ritual-feedback]',root).textContent='FOLLOW THE GREEN MARK. PRESS ONCE.';configureRound();update();if(animationAllowed)raf=requestAnimationFrame(frame);}
    const stopActivity=watchAnimationActivity(stage,active=>{animationAllowed=active;if(!active&&raf){cancelAnimationFrame(raf);raf=0;}else if(active&&running&&!done&&!raf){last=performance.now();raf=requestAnimationFrame(frame);}});
    hitButton.addEventListener('click',e=>{e.preventDefault();hit();});beginButton.addEventListener('click',e=>{e.preventDefault();start();});$('[data-action="ritual-reset"]',root).addEventListener('click',e=>{e.preventDefault();start();});
    const key=e=>{if(e.code==='Space'&&running&&!done&&root.contains(document.activeElement)&&!e.repeat){e.preventDefault();hit();}};document.addEventListener('keydown',key);update();return()=>{disposed=true;running=false;clearHitUnlockTimer();if(raf)cancelAnimationFrame(raf);stopActivity();document.removeEventListener('keydown',key);};
  }

function corridorMarkup(){return projectFrame('Game / 03','The Last Corridor','A building with twenty to fifty rooms. Every door is plausible. Something learns to follow you, then walks out of the light.',`<div class="corridor-view" data-corridor-view><div class="corridor-ceiling"></div><div class="corridor-walls"></div><div class="corridor-floor"></div><div class="corridor-door"></div><div class="corridor-light"></div><span class="corridor-sign" data-corridor-sign>LEVEL 01</span><span class="corridor-shadow" data-corridor-shadow aria-hidden="true"><i class="watcher-head"></i><i class="watcher-body"></i><i class="watcher-arm watcher-arm-left"></i><i class="watcher-arm watcher-arm-right"></i><i class="watcher-legs"></i><i class="watcher-eyes"><i></i><i></i></i></span><span class="corridor-shadow corridor-shadow-second" data-corridor-shadow-second aria-hidden="true"></span></div><div class="corridor-narrative" data-corridor-text>The corridor smells of rain. There is no rain in the building.</div><div class="corridor-choices" data-corridor-choices></div>`,panel('Building record',`<div class="tool-readout"><span>Hallway</span><strong data-corridor-room>01 / 20–50</strong></div><div class="tool-readout"><span>Repeated turns</span><strong data-corridor-repeat>0</strong></div><div class="tool-readout"><span>Watcher proximity</span><strong data-corridor-watch>LOW</strong></div><div class="tool-readout"><span>Found object</span><strong data-corridor-object>NONE</strong></div><div class="tool-readout"><span>Run length</span><strong data-corridor-length>-</strong></div><p class="tool-small">Each run contains 20–50 rooms, chosen at the beginning. The watcher learns your habits. Objects can change the choices available later.</p><p class="tool-small" data-corridor-storage-status role="status" aria-live="polite">Progress is saved in this browser.</p>${action('Start a new building','corridor-reset')}${action('Save progress backup','corridor-export')}${action('Replace damaged progress after export','corridor-recovery-reset')}`),'A procedural corridor run with 20–50 rooms. The watcher slowly enters the light, approaches the camera, then the same human-shaped shadow grows into a black face that fills the camera view; its large red eyes keep jittering and blinking independently. No jumpscares or sound.');}

async function commitCorridorProgress({locks,storage,key,expectedRaw,nextRaw,isActive=()=>true}){
  if(!locks||typeof locks.request!=='function')return{ok:false,reason:'lock-unavailable'};
  return locks.request('curioid:last-corridor:v2',{mode:'exclusive'},async()=>{
    if(!isActive())return{ok:false,reason:'disposed'};
    const current=storage.getItem(key);
    if(current!==expectedRaw)return{ok:false,reason:'conflict',current};
    storage.setItem(key,nextRaw);
    const verified=storage.getItem(key);
    if(verified!==nextRaw)return{ok:false,reason:'verify-failed',current:verified};
    return{ok:true,serialized:nextRaw};
  });
}

function bindCorridor(root){
    const storageKey='curioid-last-corridor-progress-v2',view=$('[data-corridor-view]',root),light=$('.corridor-light',root),watcherFigure=$('[data-corridor-shadow]',root),watcherEcho=$('[data-corridor-shadow-second]',root),storageStatus=$('[data-corridor-storage-status]',root),exportButton=$('[data-action="corridor-export"]',root),recoveryResetButton=$('[data-action="corridor-recovery-reset"]',root),startButton=$('[data-action="corridor-reset"]',root);
    let room=1,targetRooms=Math.floor(rand(20,51)),repeats=0,lastChoice='',object='NONE',watcher=0,lightPhaseStartRoom=0,runSeed=Math.floor(rand(1,2147483646)),doorsOpened=0,finalBlackoutTimer=0,finalSequenceStarted=false,finalBlackoutDone=false,corridorRaw, corridorReadOnly=false,corridorRecoveryExported=false,corridorStorageReadable=false,corridorRecoveryAllowed=false,corridorSaveQueue=Promise.resolve(),corridorDisposed=false;const corridorLocks=window.navigator?.locks||null;
    const corridorRecord=()=>({room,targetRooms,repeats,lastChoice,object,watcher,lightPhaseStartRoom,runSeed,doorsOpened});
    const setCorridorStatus=(message)=>{if(storageStatus)storageStatus.textContent=message;};
    try{
      corridorRaw=localStorage.getItem(storageKey);corridorStorageReadable=true;
      if(corridorRaw!==null){
        if(corridorRaw.length>24000)throw new Error('Saved corridor progress exceeds the 24 KB safety limit.');
        const saved=JSON.parse(corridorRaw);
        if(!saved||typeof saved!=='object'||Array.isArray(saved)||!Number.isInteger(saved.room)||!Number.isInteger(saved.targetRooms)||saved.targetRooms<20||saved.targetRooms>50||saved.room<1||saved.room>saved.targetRooms+1)throw new Error('Saved corridor progress has an invalid room structure.');
        const optionalNumber=(key,min,max,defaultValue)=>{if(saved[key]===undefined)return defaultValue;if(!Number.isSafeInteger(saved[key])||saved[key]<min||saved[key]>max)throw new Error(`Saved corridor field ${key} is invalid.`);return saved[key];};
        if(saved.lastChoice!==undefined&&!['','left','straight','right'].includes(saved.lastChoice))throw new Error('Saved corridor choice is invalid.');
        if(saved.object!==undefined&&(typeof saved.object!=='string'||saved.object.length>100))throw new Error('Saved corridor object label is invalid.');
        if(saved.room!==optionalNumber('room',1,51,saved.room))throw new Error('Saved corridor room is invalid.');
        targetRooms=saved.targetRooms;room=saved.room;repeats=optionalNumber('repeats',0,10000,0);lastChoice=saved.lastChoice||'';object=saved.object||'NONE';
        watcher=saved.watcher===undefined?0:Number(saved.watcher);if(!Number.isFinite(watcher)||watcher<0||watcher>6)throw new Error('Saved watcher state is invalid.');
        lightPhaseStartRoom=optionalNumber('lightPhaseStartRoom',0,targetRooms+1,0);
        runSeed=optionalNumber('runSeed',1,2147483646,runSeed);doorsOpened=optionalNumber('doorsOpened',0,10000,Math.max(0,room-1));
        if(doorsOpened!==room-1)throw new Error('Saved corridor counters do not agree.');
        if(watcher>=6&&!lightPhaseStartRoom)lightPhaseStartRoom=Math.min(room,targetRooms);
      }
    }catch(error){corridorReadOnly=true;corridorRecoveryAllowed=corridorStorageReadable&&typeof corridorRaw==='string';setCorridorStatus(`PROGRESS READ-ONLY / ${String(error?.message||error).slice(0,130)} Original data has not been changed.`);}
    if(!corridorStorageReadable){corridorReadOnly=true;setCorridorStatus('PROGRESS UNAVAILABLE / Browser storage could not be read. Restore storage access before editing.');}
    if(recoveryResetButton)recoveryResetButton.hidden=true;
    if(startButton)startButton.disabled=corridorReadOnly;
    const disableCorridorChoices=()=>{$$('[data-choice]',root).forEach(button=>{button.disabled=true;});const endButton=$('[data-corridor-end]',root);if(endButton)endButton.disabled=true;if(startButton)startButton.disabled=true;};
    const markCorridorConflict=current=>{corridorReadOnly=true;corridorRecoveryAllowed=false;corridorRecoveryExported=false;corridorRaw=typeof current==='string'?current:null;disableCorridorChoices();if(recoveryResetButton)recoveryResetButton.hidden=true;setCorridorStatus('PROGRESS CONFLICT / Another tab changed this run. Its newer value was left untouched. Export the current saved data and reload before editing.');};
    const saveProgress=()=>{
      if(corridorReadOnly){setCorridorStatus('PROGRESS LOCKED / Export the original data and recover storage before changing this run.');return Promise.resolve(false);}
      const serialized=JSON.stringify(corridorRecord());
      const task=corridorSaveQueue.then(async()=>{
        if(corridorDisposed||corridorReadOnly)return false;
        if(!corridorStorageReadable){setCorridorStatus('PROGRESS UNAVAILABLE / Browser storage is not readable. No changes were saved.');return false;}
        const expectedRaw=corridorRaw;
        try{
          const result=await commitCorridorProgress({locks:corridorLocks,storage:localStorage,key:storageKey,expectedRaw,nextRaw:serialized,isActive:()=>!corridorDisposed});
          if(corridorDisposed||result.reason==='disposed')return false;
          if(result.ok){corridorRaw=result.serialized;setCorridorStatus('PROGRESS SAVED / This run is stored in this browser.');return true;}
          if(result.reason==='conflict'){markCorridorConflict(result.current);return false;}
          if(result.reason==='lock-unavailable'){setCorridorStatus('PROGRESS NOT SAVED / This browser does not support safe cross-tab saving (Web Locks). No storage was changed. Export your current run before closing.');return false;}
          setCorridorStatus('PROGRESS NOT SAVED / The saved run could not be verified. No reset or rollback was attempted.');return false;
        }catch(error){
          let current;
          try{current=localStorage.getItem(storageKey);}catch(readError){setCorridorStatus(`PROGRESS RECOVERY REQUIRED / Storage could not be inspected (${String(readError?.message||readError).slice(0,100)}). No rollback was attempted.`);return false;}
          if(current===serialized){corridorRaw=serialized;setCorridorStatus('PROGRESS SAVED / The write was present on verification retry.');return true;}
          if(current!==expectedRaw){markCorridorConflict(current);return false;}
          setCorridorStatus(`PROGRESS NOT SAVED / ${String(error?.message||error).slice(0,150)} Your current run remains in this tab; export a backup before closing.`);return false;
        }
      });
      corridorSaveQueue=task.then(()=>undefined,()=>undefined);
      return task;
    };
    exportButton?.addEventListener('click',async()=>{
      if(corridorDisposed)return;await corridorSaveQueue;if(corridorDisposed)return;
      if(!corridorStorageReadable){setCorridorStatus('RECOVERY EXPORT UNAVAILABLE / Browser storage could not be read. Restore access before exporting the original.');return;}
      const payload=corridorReadOnly&&typeof corridorRaw==='string'?corridorRaw:JSON.stringify(corridorRecord(),null,2);const recoveryName=corridorRecoveryAllowed?'last-corridor-raw-recovery.json':corridorReadOnly?'last-corridor-conflict-copy.json':'last-corridor-progress.json';
      try{const ok=await downloadBlob(new Blob([payload],{type:'application/json'}),recoveryName,{requirePersistent:corridorReadOnly,source:'The Last Corridor progress recovery'});if(ok){corridorRecoveryExported=true;setCorridorStatus(corridorRecoveryAllowed?'RAW RECOVERY COPY SAVED IN BROWSER VAULT / You may now choose to replace the damaged saved run.':corridorReadOnly?'CONFLICT COPY SAVED IN BROWSER VAULT / Reload before editing.':'PROGRESS BACKUP SAVED IN BROWSER VAULT.');if(corridorRecoveryAllowed&&recoveryResetButton)recoveryResetButton.hidden=false;}else setCorridorStatus('BACKUP NOT CONFIRMED / Original progress remains unchanged.');}catch(error){setCorridorStatus(`BACKUP FAILED / ${String(error?.message||error).slice(0,150)}`);}
    });
    recoveryResetButton?.addEventListener('click',async()=>{
      if(corridorDisposed||!corridorReadOnly||!corridorRecoveryAllowed||!corridorRecoveryExported||typeof corridorRaw!=='string')return;
      if(!confirm('The original raw progress has been saved to Browser Vault. Replace the damaged saved run with a new run?'))return;
      await corridorSaveQueue;if(corridorDisposed||!corridorReadOnly||!corridorRecoveryAllowed||!corridorRecoveryExported)return;
      const previous=corridorRaw;
      const nextRun={room:1,targetRooms:Math.floor(rand(20,51)),repeats:0,lastChoice:'',object:'NONE',watcher:0,lightPhaseStartRoom:0,runSeed:Math.floor(rand(1,2147483646)),doorsOpened:0};
      const nextRaw=JSON.stringify(nextRun);
      try{
        const result=await commitCorridorProgress({locks:corridorLocks,storage:localStorage,key:storageKey,expectedRaw:previous,nextRaw,isActive:()=>!corridorDisposed});
        if(corridorDisposed||result.reason==='disposed')return;
        if(!result.ok){
          if(result.reason==='conflict')markCorridorConflict(result.current);
          else if(result.reason==='lock-unavailable')setCorridorStatus('RECOVERY BLOCKED / This browser does not support safe cross-tab recovery (Web Locks). The original progress remains unchanged.');
          else setCorridorStatus('RECOVERY FAILED / The new run could not be verified. Original progress was not removed first.');
          return;
        }
        room=nextRun.room;targetRooms=nextRun.targetRooms;repeats=nextRun.repeats;lastChoice=nextRun.lastChoice;object=nextRun.object;watcher=nextRun.watcher;lightPhaseStartRoom=nextRun.lightPhaseStartRoom;runSeed=nextRun.runSeed;doorsOpened=nextRun.doorsOpened;lastSceneIndex=-1;corridorRaw=result.serialized;corridorReadOnly=false;corridorRecoveryAllowed=false;corridorRecoveryExported=false;if(startButton)startButton.disabled=false;if(recoveryResetButton)recoveryResetButton.hidden=true;setCorridorStatus('DAMAGED PROGRESS WAS EXPORTED AND REPLACED / A new run is saved.');render();
      }catch(error){
        let current;
        try{current=localStorage.getItem(storageKey);}catch(readError){corridorReadOnly=true;setCorridorStatus(`RECOVERY FAILED / Current storage could not be inspected (${String(readError?.message||readError).slice(0,100)}). No rollback was attempted; preserve the exported copy.`);return;}
        if(current!==previous)markCorridorConflict(current);
        else setCorridorStatus(`RESET CANCELLED / ${String(error?.message||error).slice(0,140)} Original progress remains intact.`);
      }
    });
    const scenes=[
      'The corridor smells of rain. There is no rain in the building.','A carpet seam runs against the direction of the hallway.','Someone has written your height on the wall. The number is current.','The EXIT sign points toward a door you have already opened.','A doorbell rings from inside the ceiling.','The light behind you takes a second longer to turn off.','A framed photograph shows this corridor before the carpet was installed.','The wallpaper has a small raised shape. It feels like a key from the other side.','A telephone is ringing in a room with no door.','A floor tile is warm enough to leave a print on your shoe.','The fire plan contains a room labelled YOU ARE HERE. It is two floors below.','A small moth is resting on the handle. Its wings are folded like an envelope.','The corridor is a little wider than it was at the last junction. You cannot tell where it widened.','A service trolley rolls away from you, then returns with one wheel missing.','There are two shadows beneath the door. One is facing the wrong way.','A wall clock advances only while you are choosing.','The air smells like a recently opened drawer.','A wet footprint appears in front of your next step. No sound follows it.','The ceiling vent exhales once, softly, like a person trying not to interrupt.','A room number has been carefully painted over. The paint is still wet.','The corridor ends in a mirror. The mirror shows a door behind you.','A bell rings three times. The third ring comes from inside your pocket.','The carpet is dry except for a small perfect circle under the nearest light.','A door is marked STAFF ONLY. The handle is warm from the outside.','The evacuation map now includes a tiny red dot moving one room behind you.','There is a second light switch beside the first. It has no wall around it.','A voice says “wrong building” in the same tone as a lift announcement.','The hallway smells like the sea. The doors have small brass portholes.','A framed certificate lists the corridor as an employee of the month.','The exit sign is correctly spelled. Its arrow points at the floor.'
    ];
    const choiceNotes={left:['A narrow door with a brass number','A door with a keyhole shaped like a comma','A door that leans slightly inward'],straight:['A door without a handle','A white door with a damp threshold','A door whose frame is a little too tall'],right:['A door standing open by one finger','A door with a brass eye at shoulder height','A door painted the exact color of the wall']};
    let lastSceneIndex=-1,corridorWinShown=false;
    function render(){
      const complete=room>targetRooms,lightPhase=lightPhaseStartRoom>0,approach=lightPhase?clamp((room-lightPhaseStartRoom)/Math.max(1,targetRooms-lightPhaseStartRoom),0,1):0;
      if(complete&&!finalSequenceStarted){finalSequenceStarted=true;finalBlackoutDone=false;clearTimeout(finalBlackoutTimer);const delay=window.matchMedia?.('(prefers-reduced-motion: reduce)').matches?120:3400;finalBlackoutTimer=setTimeout(()=>{if(!root.isConnected)return;finalBlackoutDone=true;render();},delay);}
      const idx=(Math.floor((room*17+runSeed)%scenes.length));let line=scenes[idx];if(idx===lastSceneIndex)line=scenes[(idx+7)%scenes.length];lastSceneIndex=idx;
      if(complete)line='The thing that came through the light is now against the camera. Its remaining shape is a face-shaped absence, filling the entire view. Two large red eyes keep twitching and blinking at different times.';else if(lightPhase&&approach>.35)line='The face is at the centre of the light now. The head moves in small corrections, as if it is trying to keep looking directly at you.';else if(watcher>=4&&Math.random()>.35)line='You hear a second set of footsteps. When you stop, they keep going for two more steps.';
      $('[data-corridor-room]',root).textContent=`${String(Math.min(room,targetRooms)).padStart(2,'0')} / ${targetRooms}`;$('[data-corridor-repeat]',root).textContent=repeats;$('[data-corridor-object]',root).textContent=object;$('[data-corridor-length]',root).textContent=`${targetRooms} ROOMS`;$('[data-corridor-watch]',root).textContent=complete?'AT THE CAMERA':lightPhase?'IN THE LIGHT':watcher<2?'DISTANT':watcher<4?'NEARBY':watcher<6?'AT YOUR BACK':'IN THE LIGHT';
      $('[data-corridor-sign]',root).textContent=complete?'GROUND FLOOR':`LEVEL ${String(room).padStart(2,'0')}`;$('[data-corridor-text]',root).textContent=line;
      const shadow=watcherFigure,shadow2=watcherEcho,presence=clamp(watcher/6,0,1),visibility=Math.pow(presence,1.12);
      view.classList.toggle('corridor-light-phase',lightPhase&&!complete);view.classList.toggle('corridor-final-approach',complete&&!finalBlackoutDone);view.classList.toggle('corridor-final-room',complete&&finalBlackoutDone);view.style.setProperty('--corridor-dread',String(.12+presence*.78));view.style.setProperty('--corridor-approach',String(approach));
      light.style.opacity=String(1-presence*.62);light.style.filter=`blur(${presence*1.7}px)`;
      shadow.style.opacity=String(complete?1:lightPhase?.92+approach*.08:Math.max(.08,visibility*.96));
      const creep=lightPhase?approach:presence*.42,jitter=(Math.sin(performance.now()/73)+Math.sin(performance.now()/119)*.55)*(.15+creep*2.2),sway=Math.sin(room*.63)*(.4+creep*1.8);
      shadow.style.transform=complete?`translate(${jitter*.35}px,${jitter*.35}px) scale(1) rotate(${jitter*.08}deg)`:lightPhase?`translate(${jitter}px,${(1-approach)*6+approach*30+jitter*.3}px) scale(${1.2+approach*4.4}) rotate(${jitter*.32}deg)`:`translate(${(1-presence)*5+jitter}px,${(1-presence)*7+jitter*.4}px) scale(${.58+presence*.62}) skewX(${sway+jitter*.16}deg) rotate(${jitter*.22}deg)`;
      const watcherBlur = complete ? 0 : lightPhase ? Math.max(0.05, 0.8 - approach * 0.75) : Math.max(0.25, 5.8 - presence * 5.35);shadow.style.filter=`blur(${watcherBlur}px) drop-shadow(0 0 ${2+creep*9}px rgba(0,0,0,.82))`;
      shadow.style.setProperty('--watcher-eyes',String(complete?1:lightPhase?clamp(.72+approach*.28,0,1):clamp(.12+presence*.72,0,.88)));shadow.style.setProperty('--watcher-jitter',`${(.2+creep*1.1).toFixed(2)}px`);shadow.style.setProperty('--watcher-approach',String(creep));
      shadow2.style.opacity=String(lightPhase||complete?0:watcher>=3?Math.pow((watcher-2)/4,1.4)*.19:0);shadow2.style.transform=`translateX(${-watcher*3}px) scale(${.48+presence*.42})`;shadow2.style.filter=`blur(${Math.max(3,10-presence*4)}px)`;
      const choices=['left','straight','right'],choiceRoot=$('[data-corridor-choices]',root),choiceFragment=document.createDocumentFragment();
      if(complete){
        const finish=document.createElement('div');finish.className='corridor-finish';
        const heading=document.createElement('b');heading.textContent='BUILDING COMPLETE';
        const summary=document.createElement('span');summary.textContent=`${doorsOpened} doors opened · ${repeats} repeated turns`;
        const again=document.createElement('button');again.type='button';again.className='tool-button primary';again.dataset.corridorEnd='';again.disabled=corridorReadOnly;again.textContent='Enter another building';
        finish.append(heading,summary,again);choiceFragment.append(finish);
      }else{
        for(const direction of choices){const button=document.createElement('button');button.type='button';button.className='tool-button';button.dataset.choice=direction;button.disabled=corridorReadOnly;
          const label=document.createTextNode(direction.toUpperCase());const hint=document.createElement('small');hint.textContent=pick(choiceNotes[direction]);button.append(label,hint);choiceFragment.append(button);}
      }
      choiceRoot.replaceChildren(choiceFragment);$$('[data-choice]',root).forEach(button=>button.addEventListener('click',()=>choose(button.dataset.choice)));
      $('[data-corridor-end]',root)?.addEventListener('click',reset);
      if(complete&&finalBlackoutDone&&!corridorWinShown&&!corridorReadOnly){corridorWinShown=true;showTinyGameCongratulations(root,`You survived all ${targetRooms} rooms and opened ${doorsOpened} doors. A new building has a different floor plan.`,reset);}
    }
    function choose(c){
      if(corridorReadOnly||!['left','straight','right'].includes(c)||room>targetRooms)return;if(c===lastChoice)repeats++;else repeats=Math.max(0,repeats-1);lastChoice=c;doorsOpened++;
      const pressure=watcher/7+(repeats*.16)+(room/targetRooms*.3);watcher=clamp(watcher+(repeats>1?1.15:Math.random()<pressure?.7:.12),0,6);
      if(room>=Math.floor(targetRooms*.58))watcher=6;
      if(object==='NONE'&&room>=Math.max(3,Math.floor(targetRooms*.18))&&Math.random()>.48)object=pick(['BRASS KEY','MOTH ENVELOPE','ROOM 0 TOKEN','COLD MATCHBOOK','GLASS BUTTON','UNSENT NOTE']);if(object==='BRASS KEY'&&c==='left'&&Math.random()>.45){object='KEY WITH NO TEETH';watcher=Math.max(0,watcher-.6);}if(room>targetRooms*.72)object='THE ROOM NUMBER';
      room++;if(watcher>=6&&!lightPhaseStartRoom)lightPhaseStartRoom=room;saveProgress();render();
    }
    function reset(){if(corridorReadOnly){setCorridorStatus('PROGRESS LOCKED / Export and recover the original saved data before starting over.');return;}clearTimeout(finalBlackoutTimer);finalBlackoutTimer=0;finalSequenceStarted=false;finalBlackoutDone=false;corridorWinShown=false;room=1;targetRooms=Math.floor(rand(20,51));repeats=0;lastChoice='';object='NONE';watcher=0;lightPhaseStartRoom=0;runSeed=Math.floor(rand(1,2147483646));doorsOpened=0;lastSceneIndex=-1;view.classList.remove('corridor-end','corridor-light-phase','corridor-final-approach','corridor-final-room');saveProgress();render();}
    let watcherFrame=0;const canAnimate=()=>siteMotionEnabled&&!document.hidden&&root.isConnected;const watcherMotion=now=>{if(!root.isConnected)return;if(!canAnimate()){watcherFrame=0;return;}const t=now||performance.now(),approach=Number(view.style.getPropertyValue('--corridor-approach'))||0,presence=Number(view.style.getPropertyValue('--corridor-dread'))||.12,main=watcherFigure,second=watcherEcho;const snap=Math.sin(t/17)+Math.sin(t/29)*.73+Math.sin(t/5.6)*.31+Math.sin(t/2.9)*.13+Math.sin(t/83)*.48;const jitterX=snap*(.55+approach*8.2),jitterY=(Math.cos(t/21)+Math.sin(t/34)*.61+Math.cos(t/4.6)*.3)*( .4+approach*4.7),twist=(Math.sin(t/19)+Math.cos(t/43)*.42+Math.sin(t/3.7)*.12)*(.12+approach*1.9);if(main){main.style.translate=`${jitterX.toFixed(2)}px ${jitterY.toFixed(2)}px`;main.style.rotate=`${twist.toFixed(2)}deg`;main.style.setProperty('--watcher-twitch',String(1+approach*3.2));main.style.setProperty('--watcher-presence',String(presence));main.style.setProperty('--watcher-phase',String(t));
        const finalFace=view.classList.contains('corridor-final-room'),eyes=main.querySelectorAll('.watcher-eyes>i');
        const blink=(phase)=>phase<.08?1-.96*(phase/.08):phase<.16?.04:phase<.29?.04+.96*((phase-.16)/.13):1;
        eyes.forEach((eye,index)=>{const period=index===0?3.86:5.27,offset=index===0?.73:2.91,phase=((t/1000+offset)%period+period)%period,closure=blink(phase),amp=finalFace?7.4:.7+approach*2.6;const ex=(Math.sin(t/(index===0?7.7:9.1)+index*1.8)+Math.sin(t/(3.8+index)*1.0)*.42)*amp,ey=(Math.cos(t/(8.4+index*2)+index)+Math.sin(t/4.7+index)*.3)*amp*.68,tilt=Math.sin(t/(11+index*2)+index*2)* (finalFace?4.8:1.1+approach*1.8);eye.style.transform=`translate(${ex.toFixed(2)}px,${ey.toFixed(2)}px) scaleY(${closure.toFixed(3)}) rotate(${tilt.toFixed(2)}deg)`;eye.style.opacity=String(.88+.12*Math.sin(t/420+index));});
      }if(second){second.style.translate=`${(-jitterX*.55).toFixed(2)}px ${(jitterY*.42).toFixed(2)}px`;second.style.rotate=`${(-twist*.55).toFixed(2)}deg`;}watcherFrame=requestAnimationFrame(watcherMotion);};const startWatcher=()=>{if(canAnimate()&&!watcherFrame)watcherFrame=requestAnimationFrame(watcherMotion);};const stopWatcher=()=>{if(watcherFrame)cancelAnimationFrame(watcherFrame);watcherFrame=0;};const onVisibility=()=>{if(document.hidden)stopWatcher();else startWatcher();};const unsubscribeMotion=subscribeMotion(enabled=>{if(enabled)startWatcher();else stopWatcher();});document.addEventListener('visibilitychange',onVisibility);startWatcher();$('[data-action="corridor-reset"]',root).addEventListener('click',reset);render();return()=>{corridorDisposed=true;stopWatcher();unsubscribeMotion();document.removeEventListener('visibilitychange',onVisibility);if(finalBlackoutTimer)clearTimeout(finalBlackoutTimer);};
  }

function curioidsMarkup(){
    return `<div class="curioids-room">
      <header class="curioids-room-intro"><div><p class="tool-eyebrow">GAMES / FIELD EXPEDITION 00</p><h3>Curioids: The Oddity League</h3><p>Build a five-creature team, recruit from the shop, discover synergies and battle through a replayable arena run. Permanent collection creatures are found separately by spotting small, timed eggs around CURIOID. Every creature is drawn locally in SVG.</p></div><div class="curioids-room-stamp"><span>100</span><small>FULL-BODY<br>CREATURES</small></div></header>
      <div class="curioids-room-strip"><span>LOCAL SAVE</span><span>100 ORIGINAL CREATURES</span><span>100 HIDDEN EGG TASKS</span><span>ARENA RUNS ARE RESTARTABLE</span></div>
      <div class="curioids-room-toolbar"><span>Play here in your browser, or open the game as its own page.</span><div><a class="tool-button" data-curioids-open href="curioids.html" target="_blank" rel="noopener">Open standalone ↗</a><button class="tool-button tool-button-primary" type="button" data-curioids-fullscreen>⛶ Fullscreen</button></div></div>
      <div class="curioids-embed-frame-wrap" data-curioids-frame-wrap><iframe class="curioids-embed-frame" data-curioids-frame data-curioid-embedded-frame src="curioids.html" title="Curioids creature auto-battler" loading="eager" referrerpolicy="same-origin" allow="fullscreen" allowfullscreen></iframe></div>
      <p class="curioids-room-foot">Permanent creatures are earned by completing secret activities around the site and clicking their shaking egg within five seconds. The shop only recruits creatures for the current arena run. Your saved collection is kept on this device.</p>
    </div>`;
  }

function bindCurioids(root){
    const frame=$('[data-curioids-frame]',root);
    const wrap=$('[data-curioids-frame-wrap]',root);
    const fullscreen=$('[data-curioids-fullscreen]',root);
    if(!frame||!wrap)return()=>{};
    const detach=window.CurioidSiteActivity?.attachFrame(frame)||(()=>{});
    frame.setAttribute('allow','fullscreen');frame.setAttribute('allowfullscreen','');
    const toggleFullscreen=async()=>{
      try{
        if(document.fullscreenElement){await document.exitFullscreen();return;}
        const request=frame.requestFullscreen||frame.webkitRequestFullscreen||wrap.requestFullscreen||wrap.webkitRequestFullscreen;
        if(!request)throw new Error('This browser does not expose the Fullscreen API.');
        await request.call(frame.requestFullscreen||frame.webkitRequestFullscreen?frame:wrap);
      }catch(error){
        console.warn('Curioids fullscreen is unavailable in this browser:',error);
        const notice=root.querySelector('[data-curioids-fullscreen-status]');
        if(notice){notice.textContent='Fullscreen is unavailable here. Try the browser fullscreen control.';notice.hidden=false;}
      }
      syncFullscreen();
    };
    const syncFullscreen=()=>{if(fullscreen)fullscreen.textContent=(document.fullscreenElement===wrap||document.fullscreenElement===frame)?'✕ Exit fullscreen':'⛶ Fullscreen';};
    fullscreen?.addEventListener('click',toggleFullscreen);
    frame.addEventListener('fullscreenchange',syncFullscreen);
    document.addEventListener('fullscreenchange',syncFullscreen);
    return()=>{try{detach();}catch(_){};fullscreen?.removeEventListener('click',toggleFullscreen);frame.removeEventListener('fullscreenchange',syncFullscreen);document.removeEventListener('fullscreenchange',syncFullscreen);try{frame.src='about:blank';}catch(_){};};
  }

function showTinyGameCongratulations(root,message,next){
    let layer=root.querySelector('[data-tiny-game-congratulations]');
    if(!layer){
      layer=document.createElement('section');layer.className='tiny-game-congratulations';layer.dataset.tinyGameCongratulations='';layer.hidden=true;layer.setAttribute('role','dialog');layer.setAttribute('aria-modal','true');layer.setAttribute('aria-labelledby','tiny-game-congratulations-title');
      const card=document.createElement('div'),eyebrow=document.createElement('small'),title=document.createElement('h3'),copy=document.createElement('p'),button=document.createElement('button');
      eyebrow.textContent='CHALLENGE COMPLETE';title.id='tiny-game-congratulations-title';title.textContent='CONGRATULATIONS!';copy.dataset.tinyGameCongratulationsCopy='';button.type='button';button.textContent='OK';card.append(eyebrow,title,copy,button);layer.append(card);if(getComputedStyle(root).position==='static')root.style.position='relative';root.append(layer);
      button.addEventListener('click',()=>{layer.hidden=true;const action=layer._continueAction;layer._continueAction=null;action?.();});
    }
    layer._continueAction=typeof next==='function'?next:null;layer.querySelector('[data-tiny-game-congratulations-copy]').textContent=String(message||'You completed the challenge.').slice(0,320);layer.hidden=false;layer.querySelector('button').focus();
  }

function borrowedGravityMarkup(){return projectFrame('Game / 04','Borrowed Gravity','A courier has one small advantage: gravity can be moved. Cross the chamber, collect the signal fragments and reach the door before the room changes its mind.',`<div class="tool-canvas-wrap"><canvas class="tool-canvas" data-borrowed-canvas width="900" height="500" tabindex="0" aria-label="Borrowed Gravity game arena"></canvas></div><div class="tool-button-row">${action('Start / restart run','borrowed-start',true)}${action('Flip gravity','borrowed-flip')}</div><div class="game-touch-pad"><button type="button" class="tool-button" data-action="borrowed-left">← Move left</button><button type="button" class="tool-button" data-action="borrowed-right">Move right →</button></div><p class="tool-small" data-borrowed-status>Collect 5 fragments. Use ← → or A / D to move. Space flips gravity.</p>`,panel('Run record',`<div class="tool-readout"><span>FRAGMENTS</span><strong data-borrowed-score>0 / 5</strong></div><div class="tool-readout"><span>BEST RUN</span><strong data-borrowed-best>0</strong></div><p class="tool-small">The room has two safe surfaces. The middle is not one of them.</p>`),'Keyboard: A / D or arrow keys to move. Space flips gravity. The canvas can also be controlled with the buttons for touch devices.');}

function bindBorrowedGravity(root){const canvas=$('[data-borrowed-canvas]',root);let running=false,keys={left:false,right:false},player,fragments,gravity=1,score=0,best=0,won=false,renderer=null,winTimer=0;best=readTinyGameBest('curioid-borrowed-gravity-best',0);$('[data-borrowed-best]',root).textContent=String(best);function reset(){player={x:54,y:430,vy:0,r:13};gravity=1;score=0;won=false;fragments=[{x:175,y:90},{x:315,y:410},{x:470,y:95},{x:630,y:410},{x:770,y:100}];$('[data-borrowed-score]',root).textContent='0 / 5';$('[data-borrowed-status]',root).textContent='Find all five fragments, then reach the door.';}
    function flip(){gravity*=-1;player.vy=gravity*90;$('[data-borrowed-status]',root).textContent=gravity>0?'Gravity: floor':'Gravity: ceiling';}
    function paint(c,w,h,t,dt){c.fillStyle='#10151c';c.fillRect(0,0,w,h);const g=c.createLinearGradient(0,0,w,h);g.addColorStop(0,'#1c2533');g.addColorStop(1,'#12151d');c.fillStyle=g;c.fillRect(0,0,w,h);c.strokeStyle='rgba(214,255,105,.12)';c.lineWidth=1;for(let x=0;x<w;x+=32){c.beginPath();c.moveTo(x,0);c.lineTo(x,h);c.stroke();}for(let y=0;y<h;y+=32){c.beginPath();c.moveTo(0,y);c.lineTo(w,y);c.stroke();}
      c.fillStyle='#313c48';c.fillRect(0,14,w,18);c.fillRect(0,h-32,w,18);c.fillStyle='#d6ff69';c.fillRect(w-57,h*.34,11,h*.32);c.fillStyle='rgba(255,156,186,.18)';const beamY=h*.5+Math.sin(t*1.2)*h*.08;c.fillRect(0,beamY-3,w,6);c.fillStyle='rgba(255,156,186,.8)';c.fillRect((t*92)%(w+80)-40,beamY-7,80,14);
      if(running&&dt>0){const speed=230;player.x+=(keys.right?1:0)*speed*dt;player.x-=(keys.left?1:0)*speed*dt;player.x=clamp(player.x,player.r+12,w-player.r-16);player.vy+=gravity*690*dt;player.y+=player.vy*dt;if(gravity>0&&player.y>h-45-player.r){player.y=h-45-player.r;player.vy=0;}if(gravity<0&&player.y<45+player.r){player.y=45+player.r;player.vy=0;}if(Math.abs(player.y-beamY)<22&&Math.abs(player.x-((t*92)%(w+80)-40))<42){player.x=54;player.y=gravity>0?h-50:50;score=Math.max(0,score-1);$('[data-borrowed-score]',root).textContent=`${score} / 5`;$('[data-borrowed-status]',root).textContent='The scanner caught the courier. One fragment slipped away.';}
        fragments=fragments.filter(f=>{if(Math.hypot(player.x-f.x,player.y-f.y)<player.r+13){score++;$('[data-borrowed-score]',root).textContent=`${score} / 5`;return false;}return true;});if(score>=5&&player.x>w-78){running=false;won=true;const achieved=score;void commitTinyGameBest('curioid-borrowed-gravity-best',achieved,'max').then(value=>{if(root.isConnected&&Number.isFinite(value)){best=value;$('[data-borrowed-best]',root).textContent=String(best);}}).catch(reportTinyGameStorageFailure);$('[data-borrowed-status]',root).textContent='The door opened. The courier was not listed on the manifest.';clearTimeout(winTimer);winTimer=setTimeout(()=>{if(root.isConnected&&won)showTinyGameCongratulations(root,'All five signal fragments are delivered. The next chamber rearranges the route.',start);},0);}}
      fragments.forEach(f=>{c.fillStyle='#d6ff69';c.shadowColor='#d6ff69';c.shadowBlur=16;c.beginPath();c.arc(f.x,f.y,7+Math.sin(t*3+f.x)*1.6,0,Math.PI*2);c.fill();c.shadowBlur=0;});c.fillStyle=gravity>0?'#85e6da':'#baa7ff';c.beginPath();c.arc(player.x,player.y,player.r,0,Math.PI*2);c.fill();c.strokeStyle='#f4f0e8';c.lineWidth=2;c.stroke();c.fillStyle='#11151b';c.beginPath();c.arc(player.x+4,player.y-2,3,0,Math.PI*2);c.fill();if(!running){c.fillStyle='rgba(5,8,13,.52)';c.fillRect(0,0,w,h);c.fillStyle='#e8e7e1';c.textAlign='center';c.font='bold 20px system-ui';c.fillText(won?'DOOR OPEN':'BORROWED GRAVITY',w/2,h/2-10);c.fillStyle='#a7a4b0';c.font='12px monospace';c.fillText(won?'The courier is gone.':'Press Start / restart run',w/2,h/2+18);c.textAlign='left';}}
    reset();renderer=fitCanvas(canvas,paint,true);function start(){reset();running=true;canvas.focus({preventScroll:true});renderer.redraw();}$('[data-action="borrowed-start"]',root).addEventListener('click',start);$('[data-action="borrowed-flip"]',root).addEventListener('click',()=>{if(running)flip();});function onKeyDown(e){if(!root.contains(document.activeElement))return;if(['ArrowLeft','ArrowRight',' ','a','A','d','D'].includes(e.key))e.preventDefault();if(e.key==='ArrowLeft'||e.key.toLowerCase()==='a')keys.left=true;if(e.key==='ArrowRight'||e.key.toLowerCase()==='d')keys.right=true;if(e.key===' '&&running)flip();}function onKeyUp(e){if(e.key==='ArrowLeft'||e.key.toLowerCase()==='a')keys.left=false;if(e.key==='ArrowRight'||e.key.toLowerCase()==='d')keys.right=false;}document.addEventListener('keydown',onKeyDown);document.addEventListener('keyup',onKeyUp);[['borrowed-left','left'],['borrowed-right','right']].forEach(([actionName,direction])=>{const b=$(`[data-action="${actionName}"]`,root);b.addEventListener('pointerdown',e=>{e.preventDefault();keys[direction]=true;});['pointerup','pointerleave','pointercancel'].forEach(type=>b.addEventListener(type,()=>keys[direction]=false));});reset();renderer.redraw();return()=>{clearTimeout(winTimer);renderer.stop();document.removeEventListener('keydown',onKeyDown);document.removeEventListener('keyup',onKeyUp);keys.left=keys.right=false;};}

function roomRemembersMarkup(){return projectFrame('Game / 05','The Room Remembers','A sequence of rooms lights up. Repeat the order. Each round adds another room, and the floor plan begins to disagree with the sequence you remember.',`<div class="memory-game-wrap"><div class="memory-game-top"><span data-memory-status>WAITING FOR THE FIRST ROOM</span><strong data-memory-round>ROUND 0</strong></div><div class="memory-game-grid" data-memory-grid>${Array.from({length:16},(_,i)=>`<button type="button" class="memory-tile" data-memory-tile="${i}" aria-label="Room ${i+1}"><span>${String(i+1).padStart(2,'0')}</span></button>`).join('')}</div><div class="tool-button-row">${action('Begin sequence','memory-start',true)}${action('Replay sequence','memory-replay')}${action('Reset rooms','memory-reset')}</div></div>`,panel('Room notes',`<div class="tool-readout"><span>BEST ROUND</span><strong data-memory-best>0</strong></div><div class="tool-readout"><span>REMAINING ERRORS</span><strong data-memory-lives>3</strong></div><p class="tool-small">Watch first. Then tap the rooms in the exact order. Three errors are permitted before the building closes.</p>`),'The sequence is generated locally and the best round is saved on this device. Use a mouse, touch or keyboard focus to select a room.');}

function bindRoomRemembers(root,api){const tiles=$$('[data-memory-tile]',root),status=$('[data-memory-status]',root),roundOut=$('[data-memory-round]',root),bestOut=$('[data-memory-best]',root),livesOut=$('[data-memory-lives]',root);let sequence=[],input=[],round=0,targetRound=20,lives=3,locked=true,timers=new Set(),best=0,disposed=false;best=readTinyGameBest('curioid-room-remembers-best',0);bestOut.textContent=String(best);function recordBest(){if(round<=best)return;const achieved=round;void commitTinyGameBest('curioid-room-remembers-best',achieved,'max').then(value=>{if(!disposed&&Number.isFinite(value)){best=value;bestOut.textContent=String(best);}}).catch(reportTinyGameStorageFailure);}const later=(fn,ms)=>{const t=setTimeout(()=>{timers.delete(t);if(!disposed)fn();},ms);timers.add(t);};function clearTimers(){timers.forEach(clearTimeout);timers.clear();}function light(index,on){tiles[index].classList.toggle('lit',on);}function setStatus(text){status.textContent=text;}function showSequence(){clearTimers();locked=true;input=[];setStatus('WATCH THE ROOMS');let at=0;const flash=()=>{if(disposed)return;if(at>0)light(sequence[at-1],false);if(at>=sequence.length){locked=false;setStatus('YOUR TURN - REPEAT THE ORDER');return;}light(sequence[at],true);at++;later(flash,at===1?400:500);};later(flash,320);}function nextRound(){round++;roundOut.textContent=`ROUND ${round} / ${targetRound}`;sequence.push(Math.floor(Math.random()*16));showSequence();}function begin(){sequence=[];round=0;lives=3;livesOut.textContent='3';roundOut.textContent='ROUND 0';nextRound();}function fail(){lives--;livesOut.textContent=String(lives);locked=true;setStatus('THE ROOM CHANGED ITS MIND');tiles.forEach(t=>t.classList.add('wrong'));later(()=>tiles.forEach(t=>t.classList.remove('wrong')),280);if(lives<=0){setStatus(`BUILDING CLOSED AT ROUND ${round}`);recordBest();return;}later(showSequence,620);}function press(index){if(locked||disposed)return;light(index,true);later(()=>light(index,false),130);if(sequence[input.length]!==index){fail();return;}input.push(index);if(input.length===sequence.length){locked=true;setStatus('THAT IS CORRECT. FOR NOW.');recordBest();if(round>=targetRound){setStatus(`BUILDING MASTERED AT ROUND ${round}`);showTinyGameCongratulations(root,`You memorised ${targetRound} rooms without exhausting your three errors. The next building adds five more rooms to the sequence.`,()=>{targetRound+=5;begin();});}else later(nextRound,780);}}tiles.forEach((tile,i)=>tile.addEventListener('click',()=>press(i)));$('[data-action="memory-start"]',root).addEventListener('click',begin);$('[data-action="memory-replay"]',root).addEventListener('click',()=>{if(sequence.length)showSequence();else begin();});$('[data-action="memory-reset"]',root).addEventListener('click',()=>{clearTimers();sequence=[];round=0;lives=3;locked=true;tiles.forEach(t=>{t.classList.remove('lit','wrong')});roundOut.textContent=`ROUND 0 / ${targetRound}`;livesOut.textContent='3';setStatus('WAITING FOR THE FIRST ROOM');});return()=>{disposed=true;clearTimers();};}

function unreliableLiftMarkup(){return projectFrame('Game / 06','Unreliable Lift','A small lift serves thirteen floors. The building is mostly ordinary, except the floor display occasionally remembers a different arrangement.',`<div class="lift-board"><div class="lift-screen"><span>CAR / 01</span><strong data-lift-current>00</strong><small data-lift-state>WAITING</small></div><div class="lift-mission"><span>PASSENGER REQUEST</span><strong data-lift-request>-</strong><small data-lift-message>Start the shift to receive a call.</small></div><div class="lift-stats"><span>DELIVERED <b data-lift-score>0</b></span><span>TIME <b data-lift-time>90</b></span></div><div class="lift-floor-grid" data-lift-floors></div></div><div class="tool-button-row">${action('Start shift','lift-start',true)}${action('Reset shift','lift-reset')}${action('Open / close doors','lift-doors')}</div>`,panel('Building notes',select('Shift length','lift-duration',[['60','One minute'],['90','Ninety seconds'],['150','Extended shift']])+select('Building behaviour','lift-behaviour',[['normal','Mostly normal'],['drift','Floor drift'],['unhelpful','Unhelpful signage']])+`<p class="tool-small">Go to the requested pickup floor first. When the passenger boards, choose their destination. The doors only open when the lift is stopped.</p>`),'A small route-management game. Passenger requests are generated locally and each completed delivery increases your score.');}

function bindUnreliableLift(root){const floors=$('[data-lift-floors]',root),currentOut=$('[data-lift-current]',root),stateOut=$('[data-lift-state]',root),requestOut=$('[data-lift-request]',root),message=$('[data-lift-message]',root),scoreOut=$('[data-lift-score]',root),timeOut=$('[data-lift-time]',root);let current=0,score=0,time=90,request=null,onboard=false,running=false,moving=false,moveTimer=0,clockTimer=0,arrivalTimer=0;const floorNames=['BASEMENT','LOBBY','ARCHIVE','OFFICE','STORAGE','CLINIC','CAFETERIA','ROOF','OBSERVATORY','QUIET FLOOR','SEALED FLOOR','RETURN FLOOR','UNKNOWN'];function newRequest(){let from=Math.floor(Math.random()*13),to=Math.floor(Math.random()*12);if(to>=from)to++;request={from,to};onboard=false;requestOut.textContent=`${String(from).padStart(2,'0')}  →  ${String(to).padStart(2,'0')}`;message.textContent=`Someone is waiting at ${floorNames[from]}.`;}
    function render(){currentOut.textContent=String(current).padStart(2,'0');scoreOut.textContent=score;timeOut.textContent=time;stateOut.textContent=moving?'IN TRANSIT':onboard?'PASSENGER ON BOARD':running?'READY':'WAITING';$$('[data-floor]',floors).forEach(b=>{b.classList.toggle('current',+b.dataset.floor===current);b.disabled=!running||moving;});}
    function arrive(){moving=false;if(!request){render();return;}if(!onboard&&current===request.from){onboard=true;message.textContent=`Passenger aboard. Destination: ${floorNames[request.to]}.`;requestOut.textContent=`DESTINATION ${String(request.to).padStart(2,'0')}`;}else if(onboard&&current===request.to){score++;message.textContent=pick(['Delivered. The passenger left without looking back.','Trip complete. The floor indicator pauses for a moment.','Passenger delivered. Another request is waiting.']);newRequest();}else{message.textContent=`The doors open onto ${floorNames[current]}. Nobody is waiting.`;}render();}
    function go(f){if(!running||moving||f===current)return;const target=f;moving=true;render();let steps=0;moveTimer=setInterval(()=>{current+=Math.sign(target-current);steps++;render();if(current===target){clearInterval(moveTimer);moveTimer=0;clearTimeout(arrivalTimer);arrivalTimer=setTimeout(arrive,260);}},180);}
    const floorButtons=document.createDocumentFragment();
    for(let floor=12;floor>=0;floor--){const button=document.createElement('button');button.type='button';button.dataset.floor=String(floor);button.setAttribute('aria-label',`Go to floor ${floor}`);button.textContent=String(floor).padStart(2,'0');floorButtons.appendChild(button);}
    floors.replaceChildren(floorButtons);floors.addEventListener('click',/** @param {CurioidDOMEvent} e */ e=>{const b=e.target.closest('[data-floor]');if(b)go(+b.dataset.floor);});
    function start(){clearInterval(clockTimer);clearInterval(moveTimer);clearTimeout(arrivalTimer);arrivalTimer=0;current=0;score=0;time=+$('[data-select="lift-duration"]',root).value;running=true;moving=false;newRequest();message.textContent='Shift started. Collect the waiting passenger.';render();clockTimer=setInterval(()=>{if(!running)return;time--;render();if(time<=0){running=false;clearInterval(clockTimer);message.textContent=`Shift ended. ${score} passenger${score===1?'':'s'} delivered.`;stateOut.textContent='SHIFT COMPLETE';render();}},1000);}
    $('[data-action="lift-start"]',root).addEventListener('click',start);$('[data-action="lift-reset"]',root).addEventListener('click',()=>{running=false;clearInterval(clockTimer);clearInterval(moveTimer);clearTimeout(arrivalTimer);current=0;score=0;time=90;request=null;onboard=false;moving=false;message.textContent='The shift has been reset.';requestOut.textContent='-';render();});$('[data-action="lift-doors"]',root).addEventListener('click',()=>{if(!running||moving)return;clearTimeout(arrivalTimer);arrivalTimer=0;if(request&&!onboard&&current===request.from){onboard=true;message.textContent=`Passenger aboard. Destination: ${floorNames[request.to]}.`;requestOut.textContent=`DESTINATION ${String(request.to).padStart(2,'0')}`;}else if(request&&onboard&&current===request.to){score++;newRequest();}else if(request&&onboard){message.textContent='The passenger is on board. Choose their destination floor.';}else message.textContent='The doors open. The car is empty.';render();});$('[data-select="lift-duration"]',root).addEventListener('change',()=>{if(!running)time=+$('[data-select="lift-duration"]',root).value;render();});render();return()=>{clearInterval(clockTimer);clearInterval(moveTimer);clearTimeout(arrivalTimer);};}

function mothCensusMarkup(){
  const stage='<div class="tool-canvas-wrap"><canvas class="tool-canvas moth-census-canvas" role="application" tabindex="0" aria-label="Moth census game. Use arrow keys to aim and Enter or Space to count." aria-describedby="moth-census-help"></canvas><div class="canvas-overlay"><span data-moth-status>THE LAMP IS WARM</span><span data-moth-best>BEST / 0</span></div></div>';
  const stats='<div class="moth-stats"><span>COUNTED <b data-moth-score>0</b></span><span>FALSE COUNTS <b data-moth-misses>0</b></span><span>ACCURACY <b data-moth-accuracy>--</b></span><span>TIME <b data-moth-time>30</b></span></div>';
  const controls='<div class="tool-button-row">'+action('Begin census','moth-start',true)+action('Reset','moth-reset')+action('Show decoys','moth-hint')+'</div>';
  return projectFrame('Game / 07','Moth Census','A tiny night survey. Count the moths around the lamp, avoid the convincing decoys, and try to beat your best result.',stage+stats+controls+'<p class="tool-small" id="moth-census-help">Click or tap a visitor to count it. For keyboard play, focus the scene, use the arrow keys to aim, then press Enter or Space. Showing decoys is a free observation aid.</p>',panel('Observation settings',select('Night conditions','moth-night',[['calm','Calm'],['wind','Side wind'],['wrong','Unusual migration']])+range('Population','moth-population',8,36,22)+range('Movement','moth-movement',10,100,62,'%')+'<p class="tool-small">The census ends after 30 seconds or when every real moth has been counted. Your best score stays in this browser.</p>'),'Local score only. No account, upload, or daily streak.');
}

function bindMothCensus(root){
  const canvas=$('.moth-census-canvas',root),scoreOut=$('[data-moth-score]',root),missOut=$('[data-moth-misses]',root);
  const accuracyOut=$('[data-moth-accuracy]',root),timeOut=$('[data-moth-time]',root),bestOut=$('[data-moth-best]',root),status=$('[data-moth-status]',root);
  let moths=[],running=false,score=0,misses=0,time=30,renderer=null,showDecoys=false;
  let best=readTinyGameBest('curioid-moth-census-best',0),targetCount=0,cursor={x:.5,y:.5};
  function update(){
    scoreOut.textContent=String(score);missOut.textContent=String(misses);timeOut.textContent=String(Math.max(0,Math.ceil(time)));
    const attempts=score+misses;accuracyOut.textContent=attempts?Math.round(score/attempts*100)+'%':'--';bestOut.textContent='BEST / '+String(best);
  }
  function finish(reason){
    if(!running)return;running=false;
    const accuracy=score+misses?Math.round(score/(score+misses)*100):0;
    status.textContent=reason+' / '+score+'/'+targetCount+' / '+accuracy+'% ACCURACY';
    if(score>best){
      best=score;update();
      void commitTinyGameBest('curioid-moth-census-best',score,'max').then(value=>{
        if(root.isConnected&&Number.isFinite(value)){best=value;update();}
      }).catch(reportTinyGameStorageFailure);
    }
    update();
  }
  function reset(){
    const population=+$('[data-range="moth-population"]',root).value;targetCount=population;
    moths=Array.from({length:population+Math.round(population*.45)},(_,i)=>({
      x:rand(.08,.92),y:rand(.12,.88),vx:rand(-.12,.12),vy:rand(-.12,.12),
      size:rand(5,12),phase:rand(0,6.28),moth:i<population,hit:false
    }));
    score=0;misses=0;time=30;running=false;showDecoys=false;cursor={x:.5,y:.5};
    $('[data-action="moth-hint"]',root).textContent='Show decoys';
    status.textContent='LAMP READY / FOCUS THE SCENE';update();renderer?.redraw();
  }
  function inspect(x,y){
    if(!running)return;cursor={x:clamp(x,0,1),y:clamp(y,0,1)};
    const width=Math.max(1,canvas.width),height=Math.max(1,canvas.height),radius=Math.max(16,Math.min(width,height)*.045);let nearest=null,distance=radius*radius;
    moths.forEach(item=>{if(item.hit)return;const dx=(item.x-cursor.x)*width,dy=(item.y-cursor.y)*height,d=dx*dx+dy*dy;if(d<distance){distance=d;nearest=item;}});
    if(nearest){nearest.hit=true;if(nearest.moth){score++;if(score>=targetCount)finish('ALL MOTHS COUNTED');}else misses++;}
    else misses++;
    if(running)status.textContent=score+' OF '+targetCount+' MOTHS / '+misses+' FALSE COUNTS';
    update();renderer?.redraw();
  }
  function paint(c,w,h,t,dt,initial){
    c.fillStyle='#10141d';c.fillRect(0,0,w,h);
    const glow=c.createRadialGradient(w*.5,h*.42,3,w*.5,h*.42,Math.min(w,h)*.46);
    glow.addColorStop(0,'rgba(255,224,158,.27)');glow.addColorStop(1,'rgba(255,224,158,0)');
    c.fillStyle=glow;c.fillRect(0,0,w,h);c.fillStyle='#ecd9ad';c.beginPath();c.arc(w*.5,h*.42,13,0,Math.PI*2);c.fill();
    c.fillStyle='#b89a70';c.fillRect(w*.5-3,h*.42+12,6,h*.16);
    const frameDelta=Math.min(Math.max(0,dt||0),.08);
    if(running&&!initial){time=Math.max(0,time-frameDelta);if(time<=0)finish('TIME');update();}
    const movement=+$('[data-range="moth-movement"]',root).value/100,night=$('[data-select="moth-night"]',root).value;
    moths.forEach(m=>{
      if(running&&!m.hit){
        m.x+=m.vx*frameDelta*movement;m.y+=m.vy*frameDelta*movement;
        const wind=night==='wind' ? .08 : night==='wrong' ? .15 : 0;
        m.vx+=Math.sin(t*.7+m.phase)*frameDelta*.025+wind*frameDelta*.02;m.vy+=Math.cos(t*.55+m.phase)*frameDelta*.02;
        if(m.x<.04||m.x>.96)m.vx*=-1;if(m.y<.08||m.y>.94)m.vy*=-1;
        m.x=clamp(m.x,.04,.96);m.y=clamp(m.y,.08,.94);
      }
      const x=m.x*w,y=m.y*h,a=Math.sin(t*2+m.phase)*.5,size=m.size;
      c.save();c.translate(x,y);c.rotate(a*.28);c.globalAlpha=m.hit?.22:1;c.fillStyle=m.moth?'#d8c6a0':'#b8a8a0';c.beginPath();
      c.ellipse(-size*.62,-1,size*.72,size*(.48+a*.12),-.35,0,Math.PI*2);c.ellipse(size*.62,-1,size*.72,size*(.48-a*.12),.35,0,Math.PI*2);c.fill();
      c.strokeStyle=m.moth?'#f4e3bf':'#8e7770';c.lineWidth=1;c.beginPath();c.moveTo(0,-size*.65);c.lineTo(0,size*.9);c.stroke();
      if(m.moth){c.fillStyle='rgba(69,58,47,.45)';c.beginPath();c.arc(-size*.55,-1,1.3,0,Math.PI*2);c.arc(size*.55,-1,1.3,0,Math.PI*2);c.fill();}
      else if(showDecoys){c.strokeStyle='#e2a36f';c.setLineDash([2,2]);c.strokeRect(-size*.9,-size*.75,size*1.8,size*1.5);c.setLineDash([]);}
      c.restore();
    });
    if(document.activeElement===canvas){
      const x=cursor.x*w,y=cursor.y*h;c.save();c.strokeStyle='#d6ff69';c.lineWidth=2;c.beginPath();c.arc(x,y,13,0,Math.PI*2);
      c.moveTo(x-20,y);c.lineTo(x-8,y);c.moveTo(x+8,y);c.lineTo(x+20,y);c.moveTo(x,y-20);c.lineTo(x,y-8);c.moveTo(x,y+8);c.lineTo(x,y+20);c.stroke();c.restore();
    }
  }
  const onClick=event=>{const rect=canvas.getBoundingClientRect();if(rect.width&&rect.height)inspect((event.clientX-rect.left)/rect.width,(event.clientY-rect.top)/rect.height);};
  const onKeyDown=event=>{
    const step=.045;
    if(['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(event.key)){
      event.preventDefault();cursor.x=clamp(cursor.x+(event.key==='ArrowLeft'?-step:event.key==='ArrowRight'?step:0),0,1);
      cursor.y=clamp(cursor.y+(event.key==='ArrowUp'?-step:event.key==='ArrowDown'?step:0),0,1);renderer?.redraw();return;
    }
    if(event.key==='Enter'||event.key===' '||event.key==='Spacebar'){event.preventDefault();inspect(cursor.x,cursor.y);}
  };
  const onFocus=()=>renderer?.redraw(),onBlur=()=>renderer?.redraw();
  const onStart=()=>{reset();running=true;status.textContent='SURVEY ACTIVE / COUNT THE MOTHS';canvas.focus();renderer?.redraw();};
  const onHint=()=>{showDecoys=!showDecoys;$('[data-action="moth-hint"]',root).textContent=showDecoys?'Hide decoys':'Show decoys';status.textContent=showDecoys?'OBSERVATION AID / DECOYS MARKED':'OBSERVATION AID OFF';renderer?.redraw();};
  canvas.setAttribute('aria-keyshortcuts','ArrowUp ArrowDown ArrowLeft ArrowRight Enter Space');
  canvas.addEventListener('click',onClick);canvas.addEventListener('keydown',onKeyDown);canvas.addEventListener('focus',onFocus);canvas.addEventListener('blur',onBlur);
  $('[data-action="moth-start"]',root).addEventListener('click',onStart);$('[data-action="moth-reset"]',root).addEventListener('click',reset);
  $('[data-action="moth-hint"]',root).addEventListener('click',onHint);$('[data-range="moth-population"]',root).addEventListener('change',reset);
  renderer=fitCanvas(canvas,paint,true);reset();
  return()=>{canvas.removeEventListener('click',onClick);canvas.removeEventListener('keydown',onKeyDown);canvas.removeEventListener('focus',onFocus);canvas.removeEventListener('blur',onBlur);renderer?.stop();};
}

  function duoMarkup(){
    return `<section class="curioid-embedded-app curioid-duo-shell" data-curioid-embedded-shell aria-label="DUO games">
      <div class="curioid-duo-status" data-duo-status role="status" aria-live="polite">Loading DUO · 78 games</div>
      <aside class="curioid-duo-registry-board" data-duo-registry-board hidden aria-label="Optional DUO bulletin board"></aside>
      <iframe title="DUO · 78 games for solo, local and optional online play" loading="eager" sandbox="allow-scripts allow-downloads" referrerpolicy="strict-origin" allow="autoplay; clipboard-write; fullscreen" allowfullscreen data-curioid-duo-frame></iframe>
    </section>`;
  }
  function bindDuo(host,api={}){
    const frame=host.querySelector('[data-curioid-duo-frame]');
    const status=host.querySelector('[data-duo-status]');
    if(!frame)return()=>{};
    const storageKey='curioid-duo-profile-v1';
    const maxStorageChars=1500000;
    const allowedKeys=new Set(['name','friend','bot','muted','animations','played','wins','mode','favorite','recent','history','gameStats','savedMatch','volume','sort','challenge']);
    let nonce='',hostPort=null,hostToken='',disposed=false,disposing=false,flushTimer=0,flushFinished=false;
    frame._curioidDuoReady=false;frame._curioidDuoNonce='';frame._curioidDuoPort=null;
    let lastStored=null,storageAvailable=true,lastStorageRequestId=0,storageRequestWindowAt=Date.now(),storageRequestCount=0,flushStorageWriteAccepted=false;
    let latestDuoContentHeight=900;
    const fitDuoFrameHeight=()=>{if(disposed||!frame?.isConnected)return;const compact=window.matchMedia?.('(max-width: 700px)').matches===true;const viewportHeight=window.visualViewport?.height||window.innerHeight||700;const mobileCap=Math.max(420,Math.floor(viewportHeight-155));const height=compact?Math.max(420,Math.min(latestDuoContentHeight,mobileCap)):Math.max(760,Math.min(1900,latestDuoContentHeight));frame.style.height=`${height}px`;};
    const registryBoard=host.querySelector('[data-duo-registry-board]');
    const renderRegistryBoard=()=>{
      if(!registryBoard)return;
      const snap=window.CurioidAnomalies?.snapshot?.();
      const hasArchive=snap?.available===true&&['curious','deep-explorer'].includes(snap.mode)&&snap.notes.some(note=>note.eventId==='registry:room-00-59:001');
      registryBoard.hidden=!hasArchive;
      registryBoard.replaceChildren();
      if(!hasArchive)return;
      const kicker=document.createElement('small');kicker.textContent='BULLETIN BOARD / UNLISTED WING';
      const heading=document.createElement('strong');heading.textContent='SIDE ROOM / 00-59';
      const copy=document.createElement('p');copy.textContent='A paper sign has appeared beside the match listings. The attendant says the room number is not on the building plan.';
      const actions=document.createElement('div');actions.className='curioid-duo-registry-actions';
      const inspect=document.createElement('button');inspect.type='button';inspect.textContent='Inspect the sign';
      inspect.addEventListener('click',async()=>{inspect.disabled=true;const result=await window.CurioidAnomalies?.file?.('duo:side-room-sign:001',{explicit:true,sourceProjectId:'duo',trigger:'inspect-duo-bulletin'});inspect.disabled=false;const feedback=document.createElement('span');feedback.textContent=result?.ok?'Filed in Field Notes.':(result?.reason||'The sign could not be filed.');actions.appendChild(feedback);});
      const notes=document.createElement('button');notes.type='button';notes.textContent='Open Field Notes';notes.addEventListener('click',()=>document.getElementById('openFieldNotes')?.click());
      actions.append(inspect,notes);registryBoard.append(kicker,heading,copy,actions);
    };
    const unsubscribeAnomaly=window.CurioidAnomalies?.subscribe?.(()=>renderRegistryBoard)||(()=>{});
    renderRegistryBoard();
    const setStatus=(message,warning=false)=>{if(!status)return;status.textContent=message;status.dataset.state=warning?'warning':'ready';};
    const post=(type,extra={})=>{try{hostPort?.postMessage({type,...extra});return !!hostPort;}catch(_){return false;}};
    try{if(typeof MessageChannel!=='function'||!globalThis.crypto?.getRandomValues)throw new Error('Secure browser messaging is unavailable.');const bytes=crypto.getRandomValues(new Uint8Array(32));hostToken=Array.from(bytes,value=>value.toString(16).padStart(2,'0')).join('');}catch(_){setStatus('DUO could not establish a secure private browser channel. Reload in a modern browser.',true);return()=>{};}
    const isRecord=value=>!!value&&typeof value==='object'&&!Array.isArray(value)&&Object.getPrototypeOf(value)===Object.prototype;
    const validateProfileRaw=raw=>{
      if(typeof raw!=='string'||raw.length>maxStorageChars)return false;
      let value;try{value=JSON.parse(raw)}catch(_){return false}
      if(!isRecord(value))return false;
      const keys=Object.keys(value);
      if(keys.some(key=>!allowedKeys.has(key)||key==='__proto__'||key==='constructor'))return false;
      if(typeof value.name!=='string'||value.name.length>40||typeof value.friend!=='string'||value.friend.length>40)return false;
      if(!['easy','normal','hard','expert'].includes(value.bot)||!['bot','local','online'].includes(value.mode))return false;
      if(typeof value.muted!=='boolean'||typeof value.animations!=='boolean')return false;
      if(!Number.isSafeInteger(value.played)||value.played<0||value.played>1000000000||!Number.isSafeInteger(value.wins)||value.wins<0||value.wins>1000000000)return false;
      if(!Number.isFinite(value.volume)||value.volume<0||value.volume>1||!['recommended','name','played','recent'].includes(value.sort))return false;
      const validIds=list=>Array.isArray(list)&&list.length<=100&&list.every(id=>typeof id==='string'&&id.length>0&&id.length<=80&&/^[a-z0-9_-]+$/i.test(id));
      if(!validIds(value.favorite)||!Array.isArray(value.recent)||value.recent.length>12||!value.recent.every(id=>typeof id==='string'&&id.length>0&&id.length<=80&&/^[a-z0-9_-]+$/i.test(id)))return false;
      if(!Array.isArray(value.history)||value.history.length>50)return false;
      if(!value.history.every(item=>isRecord(item)&&typeof item.gameId==='string'&&item.gameId.length<=80&&typeof item.title==='string'&&item.title.length<=100&&['bot','local','online'].includes(item.mode)&&['win','loss','draw','P1','P2'].includes(item.result)&&Number.isInteger(item.winner)&&[0,1,2].includes(item.winner)&&Number.isInteger(item.role)&&[1,2].includes(item.role)&&Number.isSafeInteger(item.seed)&&item.seed>=0&&item.seed<=0xffffffff&&Number.isFinite(item.at)&&Array.isArray(item.actions)&&item.actions.length<=1500))return false;
      if(!isRecord(value.gameStats)||Object.keys(value.gameStats).length>65||Object.entries(value.gameStats).some(([id,stat])=>id.length>80||!isRecord(stat)))return false;
      if(!isRecord(value.challenge)||!isRecord(value.challenge.records||{} )||Object.keys(value.challenge.records||{}).length>45)return false;
      return true;
    };
    const finishFlush=()=>{if(flushFinished)return;flushFinished=true;frame._curioidDuoReady=false;frame._curioidDuoNonce='';frame._curioidDuoPort=null;clearTimeout(flushTimer);try{unsubscribeAnomaly?.();}catch(_){};window.removeEventListener('message',onWindowMessage);window.removeEventListener('resize',fitDuoFrameHeight);window.removeEventListener('orientationchange',fitDuoFrameHeight);window.visualViewport?.removeEventListener('resize',fitDuoFrameHeight);try{hostPort?.close();}catch(_){}hostPort=null;try{frame.src='about:blank'}catch(_){};};
    const onMessage=event=>{
      if(disposed||flushFinished)return;
      const data=event.data;
      if(!data||typeof data!=='object'||Array.isArray(data)||!nonce||data.nonce!==nonce)return;
      if(data.type==='CURIOID_DUO_STORAGE_GET')return;
      if(data.type==='CURIOID_DUO_STORAGE_SET'){
        const requestId=data.requestId;
        if(disposed||flushFinished||!Number.isSafeInteger(requestId)||requestId<1||requestId<=lastStorageRequestId||!storageAvailable||!validateProfileRaw(data.raw))return;
        if(disposing){if(flushStorageWriteAccepted)return;flushStorageWriteAccepted=true;}
        lastStorageRequestId=requestId;
        const now=Date.now();
        if(now-storageRequestWindowAt>=60000){storageRequestWindowAt=now;storageRequestCount=0;}
        if(storageRequestCount>=120){post('CURIOID_DUO_STORAGE_STATUS',{nonce,requestId,ok:false,reason:'rate-limit'});return;}
        storageRequestCount++;
        const incoming=data.raw;
        void navigator.locks.request('curioid:duo-profile-storage:v1',{mode:'exclusive'},()=>{
          if(disposed||flushFinished||!frame.isConnected)throw new Error('The DUO frame closed before its profile save could commit.');
          const current=localStorage.getItem(storageKey);
          if(current!==lastStored){const conflict=new Error('Another DUO tab changed this profile.');conflict.code='DUO_PROFILE_CONFLICT';throw conflict;}
          if(incoming!==current){localStorage.setItem(storageKey,incoming);if(localStorage.getItem(storageKey)!==incoming)throw new Error('Profile read-back verification failed.');}
          lastStored=incoming;
          return incoming;
        }).then(savedRaw=>{
          if(disposed||flushFinished)return;
          post('CURIOID_DUO_STORAGE_STATUS',{nonce,requestId,ok:true,raw:savedRaw});
        }).catch(error=>{
          storageAvailable=false;
          const conflict=error?.code==='DUO_PROFILE_CONFLICT';
          setStatus(conflict?'Another DUO tab changed this profile. Saving is paused to protect the newer data; export a backup, then reload.':'DUO could not safely save its profile. Export a backup before closing.',true);
          post('CURIOID_DUO_STORAGE_STATUS',{nonce,requestId,ok:false,reason:conflict?'conflict':'write-failed'});
        });
        return;
      }
      if(data.type==='CURIOID_DUO_READY'){
        frame._curioidDuoReady=true;frame._curioidDuoNonce=nonce;
        const count=Number(data.gameCount);if(Number.isInteger(count)&&count>=1&&count<=100)setStatus(`${count} games ready · ${storageAvailable?'Profile saves stay in this browser.':'Local saving is unavailable; export backups.'}`,!storageAvailable);
        const pendingGameId=window.CurioidPendingDuoGameId;
        if(typeof pendingGameId==='string'&&/^[a-z0-9_-]{1,80}$/i.test(pendingGameId)){
          post('CURIOID_DUO_OPEN_GAME',{nonce,gameId:pendingGameId});
          window.CurioidPendingDuoGameId=null;
        }
        return;
      }
      if(data.type==='CURIOID_APP_HEIGHT'){
        const height=Number(data.height);if(Number.isFinite(height)&&height>=1&&height<=100000){latestDuoContentHeight=Math.min(1900,Math.ceil(height+16));fitDuoFrameHeight();}
        return;
      }
      if(data.type==='CURIOID_DUO_ACTIVITY'&&['game-start','match-complete'].includes(data.event)){
        if(data.event==='match-complete')window.CurioidSiteActivity?.recordStat('actions');
        return;
      }
      if(data.type==='CURIOID_DUO_STORAGE_FLUSHED'&&disposing){
        if(data.ok!==true)setStatus('DUO closed before its latest profile save was confirmed. Export a backup and reload to protect your data.',true);
        finishFlush();
      }
    };
    const onWindowMessage=event=>{
      if(disposed||disposing||flushFinished||nonce||event.source!==frame.contentWindow||event.origin!=='null')return;
      const data=event.data;
      if(!data||typeof data!=='object'||Array.isArray(data)||data.type!=='CURIOID_DUO_STORAGE_GET'||data.hostToken!==hostToken)return;
      if(typeof data.nonce!=='string'||!/^[a-f0-9-]{16,128}$/i.test(data.nonce)||!event.ports||event.ports.length!==1)return;
      nonce=data.nonce;frame._curioidDuoNonce=nonce;hostPort=event.ports[0];frame._curioidDuoPort=hostPort;
      hostPort.addEventListener('message',onMessage);hostPort.addEventListener('messageerror',()=>{storageAvailable=false;setStatus('DUO private profile channel failed. Export a backup before closing.',true);});hostPort.start?.();
      let raw=null;storageAvailable=true;
      try{
        if(!navigator.locks||typeof navigator.locks.request!=='function')throw new Error('Safe multi-tab profile coordination is unavailable in this browser.');
        raw=localStorage.getItem(storageKey);
        if(raw===null){
          const legacyRaw=localStorage.getItem('duo-ultra-v2');
          if(legacyRaw!==null&&validateProfileRaw(legacyRaw)){localStorage.setItem(storageKey,legacyRaw);raw=legacyRaw;}
        }
        if(raw!==null&&!validateProfileRaw(raw)){storageAvailable=false;raw=null;setStatus('DUO found an unreadable saved profile. Your existing data was left untouched.',true)}
      }catch(_){storageAvailable=false;raw=null;setStatus('Browser storage is blocked. Export a DUO backup before closing the app.',true)}
      lastStored=raw;post('CURIOID_DUO_STORAGE_INIT',{nonce,raw,storageAvailable});
      if(storageAvailable)setStatus('Your DUO profile is saved in this browser.');
    };
    window.addEventListener('message',onWindowMessage);
    window.addEventListener('resize',fitDuoFrameHeight,{passive:true});
    window.addEventListener('orientationchange',fitDuoFrameHeight,{passive:true});
    window.visualViewport?.addEventListener('resize',fitDuoFrameHeight,{passive:true});
    frame.style.height='900px';fitDuoFrameHeight();
    frame.addEventListener('load',()=>{if(!disposed&&status&&status.textContent.startsWith('Loading DUO'))setStatus('DUO loaded · Preparing your private browser profile.')},{once:true});
    let duoUrl;
    try {
      duoUrl=new URL('duo.html',window.CURIOID_PROJECT_ASSET_BASE_URL||new URL('.',location.href).href);
      // The fragment is a one-launch capability. Never disclose it to a CDN,
      // alternate origin, or URL carrying embedded credentials.
      if(duoUrl.origin!==window.location.origin||duoUrl.username||duoUrl.password||duoUrl.protocol!==window.location.protocol)throw new Error('DUO must load from the current site origin.');
      duoUrl.hash=`curioid-host=${hostToken}`;
    } catch (_) {
      setStatus('DUO could not establish a trusted same-site game frame. Reload the website from its canonical address.',true);
      window.removeEventListener('message',onWindowMessage);try{unsubscribeAnomaly?.();}catch(_){}
      return ()=>{try{hostPort?.close();}catch(_){};try{frame.src='about:blank';}catch(_){};};
    }
    frame.src=duoUrl.href;
    const cleanup=()=>{
      if(disposed||disposing)return;disposing=true;
      post('CURIOID_DUO_STORAGE_FLUSH',{nonce});
      flushTimer=setTimeout(()=>{
        setStatus('DUO profile save did not confirm before the close timeout. The last confirmed profile remains unchanged.',true);
        finishFlush();
      },2800);
      if(!nonce)finishFlush();
    };
    api.registerCleanup?.(cleanup,'duo-iframe-and-profile-bridge');
    return cleanup;
  }

  function sparkPalaceMarkup(){
    return `<section class="curioid-embedded-app curioid-spark-palace-shell" data-curioid-embedded-shell aria-label="Spark Palace arcade">
      <div class="curioid-spark-palace-status" data-spark-palace-status role="status" aria-live="polite">Connecting to your independent House Chips wallet…</div>
      <iframe title="Spark Palace · independent House Chips arcade" loading="eager" sandbox="allow-scripts" referrerpolicy="strict-origin" data-spark-palace-frame></iframe>
    </section>`;
  }
  function bindSparkPalace(host,api={}){
    const frame=host.querySelector('[data-spark-palace-frame]');
    const status=host.querySelector('[data-spark-palace-status]');
    if(!frame)return()=>{};
    let disposed=false,sessionRelease=null,port=null,connected=false,sessionSpend=0,sessionReturned=0,hostToken='',handshakeAccepted=false;
    let latestSparkContentHeight=960,lastHouseChipsBalance=0,lastPracticeRefillAvailable=false;
    const fitSparkFrameHeight=()=>{if(disposed||!frame?.isConnected)return;const compact=window.matchMedia?.('(max-width: 700px)').matches===true;const viewportHeight=window.visualViewport?.height||window.innerHeight||700;const mobileCap=Math.max(420,Math.floor(viewportHeight-155));const height=compact?Math.max(420,Math.min(latestSparkContentHeight,mobileCap)):Math.max(800,Math.min(1900,latestSparkContentHeight));frame.style.height=`${height}px`;};
    let operationQueue=Promise.resolve(),connectTimer=0,unsubscribeWallet=null,transactionInFlight=false,deferredBalance=null;
    let queuedTransactions=0,transactionWindowAt=Date.now(),transactionWindowCount=0,profileWindowAt=Date.now(),profileWindowCount=0;
    let queuedRunSaves=0,runWindowAt=Date.now(),runWindowCount=0,queuedAnomalyFiles=0,anomalyWindowAt=Date.now(),anomalyWindowCount=0;
    const MAX_GAME_BALANCE=9000000000000000;
    const MAX_GAME_MULTIPLIER=4000;
    const setStatus=(message,warning=false)=>{if(status){status.textContent=String(message).slice(0,240);status.dataset.state=warning?'warning':'ready';}};
    const stopFrame=()=>{try{frame.src='about:blank';}catch(_){}};
    const cleanup=()=>{
      if(disposed)return;disposed=true;clearTimeout(connectTimer);
      window.removeEventListener('message',onWindowMessage);
      window.removeEventListener('resize',fitSparkFrameHeight);
      window.removeEventListener('orientationchange',fitSparkFrameHeight);
      window.visualViewport?.removeEventListener('resize',fitSparkFrameHeight);
      try{unsubscribeWallet?.();}catch(_){};unsubscribeWallet=null;
      try{port?.close();}catch(_){};port=null;
      // A transaction already accepted from the private MessagePort is durable
      // work, even if its iframe disappears before the wallet lock is granted.
      // Drain the bounded queue before releasing the exclusive game-session lock.
      const releaseAfterDrain=()=>{try{sessionRelease?.();}catch(_){};sessionRelease=null;};
      Promise.resolve(operationQueue).then(releaseAfterDrain,releaseAfterDrain);
      stopFrame();
    };
    api.registerCleanup?.(cleanup,'spark-palace-frame-wallet-and-session');
    const send=(message)=>{try{port?.postMessage(message);return true;}catch(_){return false;}};
    const sendWalletError=message=>{send({type:'wallet-error',reason:String(message||'The House Chips wallet is unavailable.').slice(0,220)});setStatus(message,true);};
    const processPortMessage=event=>{
      if(disposed||!event?.data||typeof event.data!=='object'||Array.isArray(event.data))return;
      const data=event.data;
      if(data.type==='hello'){
        if(connected||data.protocol!==1)return;
        const wallet=window.CurioidPalaceWallet;
        if(!wallet||typeof wallet.snapshot!=='function'||typeof wallet.applyGameDelta!=='function'){
          sendWalletError('CURIOID could not load the independent House Chips wallet. Reload the website and try again.');return;
        }
        operationQueue=operationQueue.then(async()=>{
          const snapshot=await wallet.snapshot();
          if(snapshot.available!==true||!Number.isSafeInteger(snapshot.balance)){
            sendWalletError(snapshot.reason||'Your House Chips wallet is unavailable. Existing saved data was not changed.');return;
          }
          connected=true;lastHouseChipsBalance=snapshot.balance;lastPracticeRefillAvailable=snapshot.practiceRefillAvailable===true;
          unsubscribeWallet=wallet.subscribe?.(next=>{
            if(next?.available!==true||!Number.isSafeInteger(next.balance))return;
            lastHouseChipsBalance=next.balance;lastPracticeRefillAvailable=next.practiceRefillAvailable===true;
            if(transactionInFlight)deferredBalance=next.balance;
            else send({type:'wallet-balance',balance:next.balance,practiceRefillAvailable:lastPracticeRefillAvailable});
          });
          const anomaly=window.CurioidAnomalies?.snapshot?.();
          send({type:'wallet-ready',balance:snapshot.balance,practiceRefillAvailable:lastPracticeRefillAvailable,profile:wallet.getGameProfile?.()||{},palaceRun:wallet.getPalaceRun?.()||null,anomalyMode:anomaly?.mode||'subtle',anomalyIds:Array.isArray(anomaly?.notes)?anomaly.notes.map(note=>note.eventId).filter(id=>typeof id==='string').slice(0,20):[]});
          setStatus('House Chips connected · separate from CURIOID Sparks. Expedition Run Chits stay separate too.');
          clearTimeout(connectTimer);
        }).catch(()=>sendWalletError('The House Chips wallet could not be opened safely. Existing saved data was left unchanged.'));
        return;
      }
      if(!connected)return;
      if(data.type==='delta'){
        if(typeof data.requestId!=='string'||!/^[A-Za-z0-9:_-]{8,100}$/.test(data.requestId)||!Number.isSafeInteger(data.delta)||data.delta===0||Math.abs(data.delta)>MAX_GAME_BALANCE)return;
        const now=Date.now();
        if(now-transactionWindowAt>=60000){transactionWindowAt=now;transactionWindowCount=0;}
        if(transactionWindowCount>=120||queuedTransactions>=16){
          const balance=lastHouseChipsBalance;
          send({type:'delta-result',requestId:data.requestId,ok:false,balance:Number.isSafeInteger(balance)?balance:0,reason:'Spark Palace received too many House Chips requests. Reload the game before continuing.'});
          return;
        }
        transactionWindowCount++;queuedTransactions++;
        operationQueue=operationQueue.then(async()=>{
          // Do not cancel a request that crossed the trusted port boundary just
          // because navigation occurred while it waited behind another wallet op.
          // The result may no longer be delivered, but the ledger must complete.
          transactionInFlight=true;
          try{
            const delta=data.delta;
            if(delta<0){
              const result=await window.CurioidPalaceWallet.applyGameDelta(delta,data.requestId);
              if(result?.ok===true){sessionSpend=Math.min(Number.MAX_SAFE_INTEGER,sessionSpend+Math.abs(delta));if(Number.isSafeInteger(result.balance))lastHouseChipsBalance=result.balance;}
              send({type:'delta-result',requestId:data.requestId,ok:result?.ok===true,balance:Number.isSafeInteger(result?.balance)?result.balance:lastHouseChipsBalance,reason:result?.reason||''});
            }else{
              const allowed=Math.max(0,Math.floor(sessionSpend*MAX_GAME_MULTIPLIER-sessionReturned));
              if(delta>allowed){send({type:'delta-result',requestId:data.requestId,ok:false,balance:lastHouseChipsBalance,reason:'The game return exceeded the session stake limit. The balance was not credited.'});}
              else {
                const result=await window.CurioidPalaceWallet.applyGameDelta(delta,data.requestId);
                if(result?.ok===true){sessionReturned=Math.min(Number.MAX_SAFE_INTEGER,sessionReturned+delta);if(Number.isSafeInteger(result.balance))lastHouseChipsBalance=result.balance;}
                send({type:'delta-result',requestId:data.requestId,ok:result?.ok===true,balance:Number.isSafeInteger(result?.balance)?result.balance:lastHouseChipsBalance,reason:result?.reason||''});
              }
            }
          }catch(_){
            const balance=lastHouseChipsBalance;
            send({type:'delta-result',requestId:data.requestId,ok:false,balance:Number.isSafeInteger(balance)?balance:0,reason:'The wallet could not confirm this game transaction. No payout was assumed.'});
          }finally{
            transactionInFlight=false;
            queuedTransactions=Math.max(0,queuedTransactions-1);
            if(deferredBalance!==null){const balance=deferredBalance;deferredBalance=null;lastHouseChipsBalance=balance;send({type:'wallet-balance',balance,practiceRefillAvailable:lastPracticeRefillAvailable});}
          }
        }).catch(()=>{
          queuedTransactions=Math.max(0,queuedTransactions-1);
          transactionInFlight=false;
          const balance=lastHouseChipsBalance;
          send({type:'delta-result',requestId:data.requestId,ok:false,balance:Number.isSafeInteger(balance)?balance:0,reason:'The wallet request could not be completed safely.'});
          if(deferredBalance!==null){const next=deferredBalance;deferredBalance=null;lastHouseChipsBalance=next;send({type:'wallet-balance',balance:next,practiceRefillAvailable:lastPracticeRefillAvailable});}
        });
        return;
      }
      if(data.type==='practice-refill'){
        operationQueue=operationQueue.then(async()=>{
          try{
            const result=await window.CurioidPalaceWallet?.practiceRefill?.();
            const snapshot=await window.CurioidPalaceWallet?.snapshot?.();
            if(Number.isSafeInteger(snapshot?.balance))lastHouseChipsBalance=snapshot.balance;lastPracticeRefillAvailable=snapshot?.practiceRefillAvailable===true;send({type:'practice-refill-result',ok:result?.ok===true,balance:lastHouseChipsBalance,practiceRefillAvailable:lastPracticeRefillAvailable,reason:result?.reason||''});
          }catch(_){send({type:'practice-refill-result',ok:false,balance:lastHouseChipsBalance??0,practiceRefillAvailable:lastPracticeRefillAvailable,reason:'The free House Chips practice refill could not be confirmed.'});}
        }).catch(()=>send({type:'practice-refill-result',ok:false,balance:lastHouseChipsBalance??0,practiceRefillAvailable:lastPracticeRefillAvailable,reason:'The free practice refill could not be completed safely.'}));
        return;
      }
      if(data.type==='run-save'){
        if(typeof data.requestId!=='string'||!/^[A-Za-z0-9:_-]{8,100}$/.test(data.requestId)||!data.run||typeof data.run!=='object'||Array.isArray(data.run))return;
        try{if(JSON.stringify(data.run).length>24000)return;}catch(_){return;}
        const now=Date.now();if(now-runWindowAt>=60000){runWindowAt=now;runWindowCount=0;}
        if(runWindowCount>=90||queuedRunSaves>=8){send({type:'run-saved',requestId:data.requestId,ok:false,reason:'The expedition save queue is busy. No new choice was accepted.'});return;}
        runWindowCount++;queuedRunSaves++;
        operationQueue=operationQueue.then(async()=>{
          try{const result=await window.CurioidPalaceWallet.savePalaceRun?.(data.run);send({type:'run-saved',requestId:data.requestId,ok:result?.ok===true,run:result?.run||null,reason:result?.reason||''});}
          catch(_){send({type:'run-saved',requestId:data.requestId,ok:false,reason:'The expedition could not confirm its save.'});}
          finally{queuedRunSaves=Math.max(0,queuedRunSaves-1);}
        }).catch(()=>{queuedRunSaves=Math.max(0,queuedRunSaves-1);send({type:'run-saved',requestId:data.requestId,ok:false,reason:'The expedition save operation failed safely.'});});
        return;
      }
      if(data.type==='anomaly-file'){
        if(typeof data.requestId!=='string'||!/^[A-Za-z0-9:_-]{8,100}$/.test(data.requestId)||typeof data.eventId!=='string'||typeof data.trigger!=='string')return;
        const now=Date.now();if(now-anomalyWindowAt>=60000){anomalyWindowAt=now;anomalyWindowCount=0;}
        if(anomalyWindowCount>=30||queuedAnomalyFiles>=4){send({type:'anomaly-filed',requestId:data.requestId,ok:false,eventId:data.eventId,reason:'The Registry is busy. Please try again.'});return;}
        anomalyWindowCount++;queuedAnomalyFiles++;
        operationQueue=operationQueue.then(async()=>{
          try{const registry=window.CurioidAnomalies;const result=await registry?.file?.(data.eventId,{explicit:true,sourceProjectId:'spark-palace',trigger:data.trigger});send({type:'anomaly-filed',requestId:data.requestId,ok:result?.ok===true,eventId:data.eventId,duplicate:result?.duplicate===true,reason:result?.reason||''});}
          catch(_){send({type:'anomaly-filed',requestId:data.requestId,ok:false,eventId:data.eventId,reason:'The note could not be safely filed.'});}
          finally{queuedAnomalyFiles=Math.max(0,queuedAnomalyFiles-1);}
        }).catch(()=>{queuedAnomalyFiles=Math.max(0,queuedAnomalyFiles-1);send({type:'anomaly-filed',requestId:data.requestId,ok:false,eventId:data.eventId,reason:'The Registry could not complete this action.'});});
        return;
      }
      if(data.type==='open-field-notes'){document.getElementById('openFieldNotes')?.click();return;}
      if(data.type==='save-profile'){
        const profile=data.profile;
        if(!profile||typeof profile!=='object'||Array.isArray(profile)||Object.keys(profile).length>5)return;
        try{if(JSON.stringify(profile).length>12000)return;}catch(_){return;}
        const now=Date.now();
        if(now-profileWindowAt>=60000){profileWindowAt=now;profileWindowCount=0;}
        if(profileWindowCount>=60)return;
        profileWindowCount++;
        operationQueue=operationQueue.then(async()=>{await window.CurioidPalaceWallet.saveGameProfile?.(profile);}).catch(()=>{});
      }
    };
    const onWindowMessage=event=>{
      if(disposed||event.source!==frame.contentWindow||event.origin!=='null')return;
      const data=event.data;
      if(!data||typeof data!=='object'||Array.isArray(data))return;
      if(data.type==='ready'&&data.channel==='CURIOID_SPARK_WALLET'&&data.protocol===1&&!handshakeAccepted&&data.hostToken===hostToken&&event.ports?.length===1){
        handshakeAccepted=true;port=event.ports[0];
        try{port.addEventListener('message',processPortMessage);port.addEventListener('messageerror',()=>{if(!disposed)setStatus('The private Spark Palace House Chips channel failed. Reopen the game before making another transaction.',true);});port.start?.();port.postMessage({type:'connect',protocol:1});}
        catch(_){setStatus('The private wallet channel could not be activated.',true);cleanup();}
        return;
      }
      if(data.type==='CURIOID_APP_HEIGHT'){const height=Number(data.height);if(Number.isFinite(height)&&height>=300&&height<=10000){latestSparkContentHeight=Math.min(1900,Math.ceil(height+24));fitSparkFrameHeight();}}
    };
    window.addEventListener('message',onWindowMessage);
    window.addEventListener('resize',fitSparkFrameHeight,{passive:true});
    window.addEventListener('orientationchange',fitSparkFrameHeight,{passive:true});
    window.visualViewport?.addEventListener('resize',fitSparkFrameHeight,{passive:true});
    frame.style.height='960px';fitSparkFrameHeight();
    if(typeof window.MessageChannel!=='function'||!window.navigator?.locks?.request){setStatus('Spark Palace needs a browser with MessageChannel and Web Locks support so its separate House Chips balance cannot be double-spent.',true);return cleanup;}
    let resolveSession;
    const sessionReady=new Promise(resolve=>{resolveSession=resolve;});
    let sessionResolved=false;
    const lockTask=window.navigator.locks.request('curioid:spark-palace-session:v1',{mode:'exclusive',ifAvailable:true},lock=>{
      if(!lock){if(!sessionResolved){sessionResolved=true;resolveSession(false);}return;}
      sessionRelease=()=>{try{lockRelease?.();}catch(_){}};
      let lockRelease;
      const hold=new Promise(resolve=>{lockRelease=resolve;});
      if(disposed){lockRelease();if(!sessionResolved){sessionResolved=true;resolveSession(false);}return;}
      if(!sessionResolved){sessionResolved=true;resolveSession(true);}
      return hold;
    }).catch(()=>{if(!sessionResolved){sessionResolved=true;resolveSession(false);}});
    void lockTask;
    sessionReady.then(granted=>{
      if(disposed)return;
      if(!granted){setStatus('Spark Palace is already open in another CURIOID tab, or this browser could not reserve the wallet session. Close the other game tab and try again.',true);return;}
      try{if(typeof MessageChannel!=='function'||!globalThis.crypto?.getRandomValues)throw new Error('Secure browser messaging is unavailable.');const tokenBytes=crypto.getRandomValues(new Uint8Array(32));hostToken=Array.from(tokenBytes,value=>value.toString(16).padStart(2,'0')).join('');}
      catch(_){setStatus('This browser could not create a secure game capability.',true);cleanup();return;}
      let palaceUrl;
      try {
        palaceUrl=new URL('spark-palace.html',window.CURIOID_PROJECT_ASSET_BASE_URL||new URL('.',location.href).href);
        // Wallet bootstrap token is a capability: it must never leave this origin.
        if(palaceUrl.origin!==window.location.origin||palaceUrl.username||palaceUrl.password||palaceUrl.protocol!==window.location.protocol)throw new Error('Spark Palace must load from the current site origin.');
        palaceUrl.hash=`curioid-host=${hostToken}`;
      } catch (_) {
        setStatus('Spark Palace could not establish a trusted same-site game frame. Your wallet was not opened.',true);cleanup();return;
      }
      frame.src=palaceUrl.href;
      connectTimer=window.setTimeout(()=>{if(!connected&&!disposed)setStatus('Spark Palace did not complete its wallet handshake. Close and reopen the game to retry.',true);},7000);
    });
    return cleanup;
  }

  if (!window.CurioidProjects?.registerCategory) throw new Error('CURIOID shared core must load before the tiny-games category bundle.');
  window.CurioidProjects.registerCategory("tiny-games", {
    "duo": [duoMarkup, bindDuo],
    "spark-palace": [sparkPalaceMarkup, bindSparkPalace],
    "curioids": [curioidsMarkup, bindCurioids],
    "pocket-universe": [pocketMarkup, bindPocket],
    "one-button-ritual": [ritualMarkup, bindRitual],
    "last-corridor": [corridorMarkup, bindCorridor],
    "borrowed-gravity": [borrowedGravityMarkup, bindBorrowedGravity],
    "room-remembers": [roomRemembersMarkup, bindRoomRemembers],
    "unreliable-lift": [unreliableLiftMarkup, bindUnreliableLift],
    "moth-census": [mothCensusMarkup, bindMothCensus]
  });
})();
