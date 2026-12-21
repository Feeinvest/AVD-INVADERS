'use strict';
const $=id=>document.getElementById(id), canvas=$('canvas'), ctx=canvas.getContext('2d'), arena=$('arena');
const overlay=$('overlay'), menu=$('menu'), startHTML=menu.innerHTML, scoreEl=$('score'),waveEl=$('wave'),bestEl=$('best'),shieldEl=$('shield');
const fighterImage=new Image();fighterImage.src='assets/fighter.png';
const music=$('music'), audioNotice=$('audioNotice');
music.volume=1;music.muted=false;
let mediaAttempt=0, loopFallback=null, loopBuffer=null, fallbackPending=0;
const recordedEffects=new Map();
const TAU=Math.PI*2, H=700; let W=1000, dpr=1, sx=1,sy=1, status='menu', best=0, score=0, wave=1, hp=3, waveT=0, spawned=0, total=0, spawnTimer=0, waveDelay=0, fireTimer=0, invuln=0, rapid=0, bannerTimer=0, shake=0, gameTime=0, last=performance.now(), soundOn=true, newBest=false;
try {best=Number(localStorage.getItem('avd_invaders_best_v1'))||0} catch {}
let ship={x:500,y:602}, shots=[], enemies=[], hostile=[], particles=[], powerups=[], keys=new Set(), control={left:false,right:false,fire:false}, pointer=null, pointerID=null, audio=null, audioOutput=null, audioUnlock=null;
const rnd=(a,b)=>a+Math.random()*(b-a), clamp=(n,a,b)=>Math.max(a,Math.min(b,n)), fmt=n=>String(Math.floor(n)).padStart(5,'0');
const reducedMotion=matchMedia('(prefers-reduced-motion: reduce)').matches;
const stars=Array.from({length:220},()=>({x:Math.random(),y:Math.random(),s:rnd(.4,2.1),a:rnd(.18,.75),v:rnd(4,23),h:Math.random()>.8?'#ef7eff':'#a9d8ff'}));
function resize(){
 const box=arena.getBoundingClientRect(); if(!box.width||!box.height)return;
 const oldW=W; W=Math.max(280,box.width/box.height*H); dpr=Math.min(devicePixelRatio||1,2);
 canvas.width=Math.round(box.width*dpr); canvas.height=Math.round(box.height*dpr);
 sx=canvas.width/W;sy=canvas.height/H;
 ship.x=clamp(ship.x/oldW*W,32,W-32);
 for (const list of [shots,enemies,hostile,particles,powerups]) for (const obj of list){obj.x=obj.x/oldW*W;if(obj.baseX!==undefined)obj.baseX=obj.baseX/oldW*W;}
}
new ResizeObserver(resize).observe(arena); window.addEventListener('resize',resize); resize();
function updateHUD(){scoreEl.textContent=fmt(score);waveEl.textContent=String(wave).padStart(2,'0');bestEl.textContent=fmt(best);[...shieldEl.children].forEach((el,i)=>el.classList.toggle('empty',i>=hp));shieldEl.setAttribute('aria-label',hp+' von 3 Schilde')}
function updateSound(){
 const b=$('sound');b.classList.toggle('on',soundOn);
 const label=soundOn?'Ton ausschalten':'Ton einschalten';
 b.title=label;b.setAttribute('aria-label',label);b.setAttribute('aria-pressed',String(soundOn));
 if(audioOutput&&audio)audioOutput.gain.setValueAtTime(soundOn?1:0,audio.currentTime);
}
function configureAudioSession(){
 try{if(navigator.audioSession)navigator.audioSession.type='playback'}catch{}
}
function stopLoopFallback(){
 if(loopFallback){try{loopFallback.stop();loopFallback.disconnect()}catch{}loopFallback=null}
}
function pauseMusic(){mediaAttempt++;music.pause();stopLoopFallback();audioNotice.hidden=true}
async function tryLoopFallback(attempt,initialTime){
 if(attempt!==mediaAttempt||!soundOn||status!=='playing'||fallbackPending===attempt)return;
 if(!music.paused&&Math.abs(music.currentTime-initialTime)>.08)return;
 fallbackPending=attempt;audioNotice.hidden=false;
 try{
  const c=await unlockAudio();
  if(!c||c.state!=='running')return;
  if(!loopBuffer){
   const response=await fetch('assets/audio/neon-orbit-tempo-v10.wav');
   if(!response.ok)throw new Error('Audio unavailable');
   loopBuffer=await c.decodeAudioData(await response.arrayBuffer());
  }
  if(attempt!==mediaAttempt||!soundOn||status!=='playing')return;
  if(!music.paused&&Math.abs(music.currentTime-initialTime)>.08){audioNotice.hidden=true;return}
  music.pause();stopLoopFallback();
  const source=c.createBufferSource(), gain=c.createGain();
  source.buffer=loopBuffer;source.loop=true;gain.gain.value=.95;
  source.connect(gain);gain.connect(audioOutput);source.start();loopFallback=source;audioNotice.hidden=true;
 }catch{}finally{if(fallbackPending===attempt)fallbackPending=0}
}
function startMusic(restart=false){
 if(!soundOn||status!=='playing')return;
 configureAudioSession();stopLoopFallback();
 const attempt=++mediaAttempt;
 music.muted=false;music.defaultMuted=false;music.volume=1;
 if(restart){try{music.currentTime=0}catch{}}
 const initialTime=music.currentTime;
 const check=()=>{if(attempt===mediaAttempt&&soundOn&&status==='playing'&&(music.paused||Math.abs(music.currentTime-initialTime)<.08))tryLoopFallback(attempt,initialTime)};
 try{
  const result=music.play();
  if(result?.then)result.then(()=>{if(attempt===mediaAttempt)audioNotice.hidden=true}).catch(check);
 }catch{check()}
 setTimeout(check,1900);
}
music.addEventListener('playing',()=>{if(loopFallback)stopLoopFallback();audioNotice.hidden=true});
music.addEventListener('error',()=>{if(soundOn&&status==='playing')tryLoopFallback(mediaAttempt,music.currentTime)});
audioNotice.addEventListener('click',()=>{if(soundOn){startMusic();unlockAudio();sound('start')}});
function mediaEffect(type){
 if(!soundOn)return;
 try{
  if(!recordedEffects.has(type)){const el=new Audio('assets/audio/'+type+'.wav');el.preload='auto';recordedEffects.set(type,el)}
  const el=recordedEffects.get(type);el.currentTime=0;el.play()?.catch(()=>{});
 }catch{}
}
function unlockAudio(){
 if(!soundOn)return Promise.resolve(null);
 configureAudioSession();
 try{
  if(!audio||audio.state==='closed'){
   const Context=window.AudioContext||window.webkitAudioContext;
   if(!Context)return Promise.resolve(null);
   audio=new Context();audioOutput=audio.createGain();audioOutput.gain.value=1;audioOutput.connect(audio.destination);
  }
  if(audio.state==='running')return Promise.resolve(audio);
  if(!audioUnlock)audioUnlock=audio.resume().then(()=>audio).catch(()=>null).finally(()=>{audioUnlock=null});
  return audioUnlock;
 }catch{return Promise.resolve(null)}
}
function sound(type){
 if(!soundOn)return;
 const requested=performance.now();
 const play=()=>{if(!soundOn||!audio||audio.state!=='running'||performance.now()-requested>1000)return;try{
  const osc=audio.createOscillator(),gain=audio.createGain(),now=audio.currentTime;
  const spec={shoot:[680,250,.065,.045,'triangle'],hit:[115,42,.13,.085,'sawtooth'],power:[390,860,.20,.10,'sine'],hurt:[190,48,.25,.12,'square'],wave:[300,620,.25,.085,'triangle'],start:[240,560,.28,.11,'sine'],end:[250,45,.55,.10,'triangle']}[type]||[300,100,.10,.04,'sine'];
  osc.type=spec[4];osc.frequency.setValueAtTime(spec[0],now);osc.frequency.exponentialRampToValueAtTime(spec[1],now+spec[2]);gain.gain.setValueAtTime(spec[3],now);gain.gain.exponentialRampToValueAtTime(.0001,now+spec[2]);osc.connect(gain);gain.connect(audioOutput);osc.start(now);osc.stop(now+spec[2]+.01)
 }catch{}};
 if(audio?.state==='running')play();else unlockAudio().then(ready=>{if(ready?.state==='running')play();else if(performance.now()-requested<=1000)mediaEffect(type)});
}
$('sound').addEventListener('click',()=>{
 soundOn=!soundOn;updateSound();
 if(soundOn){if(status==='playing')startMusic();sound('start')}
 else{pauseMusic();for(const el of recordedEffects.values())el.pause()}
});
/* Retry the browser's audio permission when play controls receive a real gesture. */
document.addEventListener('pointerdown',e=>{if(status==='playing'&&soundOn){if(audio?.state!=='running')unlockAudio();if(music.paused&&!loopFallback&&!e.target.closest?.('#sound,#pause,#audioNotice'))startMusic()}},{passive:true});

function setStatus(next){
 status=next; if(next!=='playing')pauseMusic(); menu.classList.toggle('startMenu',next==='menu'); overlay.classList.toggle('hidden',next==='playing');$('pause').disabled=!(next==='playing'||next==='paused');$('pause').textContent=next==='paused'?'▶':'Ⅱ';$('pause').title=$('pause').ariaLabel=next==='paused'?'Fortsetzen':'Pause (P)';resetInput();
}
function resetInput(){keys.clear();control={left:false,right:false,fire:false};pointer=null;pointerID=null;document.querySelectorAll('.active').forEach(e=>e.classList.remove('active'))}
function startGame(){if(soundOn)configureAudioSession();score=0;wave=1;hp=3;gameTime=0;newBest=false;ship={x:W/2,y:H-72};shots=[];enemies=[];hostile=[];particles=[];powerups=[];rapid=0;invuln=0;fireTimer=0;shake=0;setStatus('playing');if(soundOn){startMusic(true);unlockAudio()}beginWave();sound('start');updateHUD()}
function beginWave(){waveT=0;spawned=0;total=Math.min(8+wave*3,45);spawnTimer=.8;waveDelay=0;hostile=[];$('waveBanner').textContent='WELLE '+String(wave).padStart(2,'0');$('waveBanner').classList.add('show');bannerTimer=1.85;sound('wave');updateHUD()}
function addScore(n){score+=n;if(score>best){best=score;newBest=true;try{localStorage.setItem('avd_invaders_best_v1',String(best))}catch{}}updateHUD()}
function showPause(){
 if(status==='playing'){setStatus('paused');menu.innerHTML='<div class="eyebrow"><span></span> SPIEL PAUSIERT <span></span></div><h1>PAUSE</h1><p class="tagline">Bereit für den nächsten Angriff?</p><button class="primary" data-action="resume">WEITERSPIELEN <b>▶</b></button><button class="secondary" data-action="menu">Zum Hauptmenü</button>'}
 else if(status==='paused'){setStatus('playing');if(soundOn){startMusic();unlockAudio()}}
}
function showMenu(){menu.innerHTML=startHTML;renderEnemyLegend();setStatus('menu');$('waveBanner').classList.remove('show');$('powerBanner').classList.remove('show')}
function gameOver(){setStatus('over');$('waveBanner').classList.remove('show');$('powerBanner').classList.remove('show');sound('end');menu.innerHTML='<div class="eyebrow"><span></span> MISSION BEENDET <span></span></div><h1>GAME OVER</h1>'+(newBest?'<p class="newBest">✦ NEUER BESTWERT ✦</p>':'<p class="tagline">Die Galaxie braucht dich.</p>')+'<div class="results"><div>PUNKTE<strong>'+fmt(score)+'</strong></div><div>WELLE<strong>'+String(wave).padStart(2,'0')+'</strong></div><div>BESTWERT<strong>'+fmt(best)+'</strong></div></div><button class="primary" data-action="start">NOCH EINMAL <b>▶</b></button><button class="secondary" data-action="menu">Zum Hauptmenü</button>'}
menu.addEventListener('click',e=>{const btn=e.target.closest('button');if(!btn)return;const act=btn.dataset.action||btn.id;if(act==='start')startGame();if(act==='resume')showPause();if(act==='menu')showMenu()});
$('pause').addEventListener('click',showPause);window.addEventListener('keydown',e=>{
 const k=e.key.toLowerCase();if([' ','arrowleft','arrowright','arrowup','arrowdown','w','a','s','d','p','escape','enter'].includes(k))e.preventDefault();
 if(!e.repeat&&(k==='p'||k==='escape'))showPause();
 else if(!e.repeat&&k==='enter'&&status!=='playing'){if(status==='paused')showPause();else startGame()}
 if(status==='playing')keys.add(k);
});window.addEventListener('keyup',e=>keys.delete(e.key.toLowerCase()));
window.addEventListener('blur',()=>{if(status==='playing')showPause()});document.addEventListener('visibilitychange',()=>{if(document.hidden&&status==='playing')showPause()});
function bindHold(id,name){const b=$(id);const off=e=>{control[name]=false;b.classList.remove('active');if(e&&b.hasPointerCapture(e.pointerId))b.releasePointerCapture(e.pointerId)};b.addEventListener('pointerdown',e=>{e.preventDefault();if(status!=='playing')return;b.setPointerCapture(e.pointerId);control[name]=true;b.classList.add('active')});b.addEventListener('pointerup',off);b.addEventListener('pointercancel',off);b.addEventListener('lostpointercapture',off)}
bindHold('left','left');bindHold('right','right');bindHold('fire','fire');
function getPointer(e){const r=canvas.getBoundingClientRect();return {x:(e.clientX-r.left)/r.width*W,y:(e.clientY-r.top)/r.height*H}}
canvas.addEventListener('pointerdown',e=>{if(status!=='playing'||pointerID!==null)return;e.preventDefault();canvas.setPointerCapture(e.pointerId);pointerID=e.pointerId;const p=getPointer(e);pointer={...p,fire:true,touch:e.pointerType!=='mouse'}});
canvas.addEventListener('pointermove',e=>{if(pointerID!==e.pointerId||!pointer)return;Object.assign(pointer,getPointer(e))});
function clearPointer(e){if(pointerID===e.pointerId){pointerID=null;pointer=null}}
canvas.addEventListener('pointerup',clearPointer);canvas.addEventListener('pointercancel',clearPointer);canvas.addEventListener('lostpointercapture',clearPointer);
function enemy(){
 const type=wave>=4&&Math.random()<.19?'hunter':wave>=2&&Math.random()<.29?'tank':'drone', radius=type==='tank'?23:type==='hunter'?18:16;
 const x=rnd(radius+17,W-radius-17);const life=type==='tank'?3:type==='hunter'?2:1;
 enemies.push({type,x,y:-40,baseX:x,r:radius,hp:life,max:life,age:0,phase:rnd(0,TAU),speed:(type==='tank'?40:type==='hunter'?82:57)+wave*4.4,amp:type==='hunter'?rnd(30,75):rnd(12,40),shoot:rnd(1.7,4.7)/(1+wave*.035)});
}
function shoot(){const double=rapid>0;shots.push({x:ship.x-(double?9:0),y:ship.y-22,vy:-650});if(double)shots.push({x:ship.x+9,y:ship.y-22,vy:-650});fireTimer=double?.12:.235;sound('shoot')}
function burst(x,y,color,n=15){if(reducedMotion)n=Math.min(8,n);for(let i=0;i<n;i++){const a=rnd(0,TAU),speed=rnd(30,250),life=rnd(.25,.68);particles.push({x,y,vx:Math.cos(a)*speed,vy:Math.sin(a)*speed,life,max:life,color,size:rnd(1.8,4.4)})}}
function damage(){if(invuln>0)return;hp--;invuln=1.65;shake=reducedMotion?0:.18;burst(ship.x,ship.y,'#ff468f',26);sound('hurt');updateHUD();if(hp<=0)gameOver()}
function drop(x,y){const type=hp<3&&Math.random()<.48?'shield':'rapid';powerups.push({x,y,type,age:0});}
function update(dt){
 gameTime+=dt;waveT+=dt;fireTimer-=dt;invuln=Math.max(0,invuln-dt);rapid=Math.max(0,rapid-dt);shake=Math.max(0,shake-dt);
 if(bannerTimer>0){bannerTimer-=dt;if(bannerTimer<=0)$('waveBanner').classList.remove('show')}
 const pb=$('powerBanner');pb.classList.toggle('show',rapid>0);if(rapid>0)pb.textContent='✦ DOPPELFEUER  '+Math.ceil(rapid)+'s';
 let dx=(keys.has('arrowright')||keys.has('d')||control.right?1:0)-(keys.has('arrowleft')||keys.has('a')||control.left?1:0),dy=(keys.has('arrowdown')||keys.has('s')?1:0)-(keys.has('arrowup')||keys.has('w')?1:0);
 if(dx&&dy){dx*=.707;dy*=.707}
 ship.x+=dx*330*dt;ship.y+=dy*260*dt;
 if(pointer){const tx=pointer.x,ty=clamp(pointer.y-(pointer.touch?40:0),H*.63,H-35);ship.x+=(tx-ship.x)*Math.min(1,dt*15);ship.y+=(ty-ship.y)*Math.min(1,dt*12)}
 ship.x=clamp(ship.x,32,W-32);ship.y=clamp(ship.y,H*.63,H-35);
 if((keys.has(' ')||control.fire||pointer?.fire)&&fireTimer<=0)shoot();
 if(spawned<total){spawnTimer-=dt;if(spawnTimer<=0){enemy();spawned++;spawnTimer=Math.max(.31,.91-wave*.055)}}else if(!enemies.length){waveDelay+=dt;if(waveDelay>1.3){wave++;addScore(250);beginWave()}}
 for(let i=shots.length-1;i>=0;i--){const b=shots[i];b.y+=b.vy*dt;if(b.y<-20){shots.splice(i,1);continue}for(let j=enemies.length-1;j>=0;j--){const e=enemies[j];if(Math.abs(b.x-e.x)<e.r+4&&Math.abs(b.y-e.y)<e.r+8){shots.splice(i,1);e.hp--;burst(b.x,b.y,'#5affff',5);if(e.hp<=0){enemies.splice(j,1);addScore(e.type==='tank'?250:e.type==='hunter'?180:100);burst(e.x,e.y,e.type==='tank'?'#ff3aa9':'#7d74ff',18);sound('hit');if(Math.random()<.13)drop(e.x,e.y)}else sound('hit');break}}}
 for(let i=enemies.length-1;i>=0;i--){const e=enemies[i];e.age+=dt;e.y+=e.speed*dt;e.x=clamp(e.baseX+Math.sin(e.age*(e.type==='hunter'?2.9:1.55)+e.phase)*e.amp,e.r+8,W-e.r-8);e.shoot-=dt;
 if(e.shoot<=0&&e.y>25&&e.y<H*.57){const ax=ship.x-e.x,ay=ship.y-e.y,mag=Math.hypot(ax,ay)||1,sp=155+wave*12;hostile.push({x:e.x,y:e.y+10,vx:ax/mag*sp,vy:ay/mag*sp});e.shoot=rnd(2.6,4.8)/(1+wave*.07)}
 if(Math.hypot(e.x-ship.x,e.y-ship.y)<e.r+17){enemies.splice(i,1);burst(e.x,e.y,'#ff509b',16);damage()}
 else if(e.y>H+30){enemies.splice(i,1);damage()}
 if(status!=='playing')return}
 for(let i=hostile.length-1;i>=0;i--){const b=hostile[i];b.x+=b.vx*dt;b.y+=b.vy*dt;if(b.y>H+15||b.x<-15||b.x>W+15){hostile.splice(i,1);continue}if(Math.hypot(b.x-ship.x,b.y-ship.y)<17){hostile.splice(i,1);damage();if(status!=='playing')return}}
 for(let i=powerups.length-1;i>=0;i--){const p=powerups[i];p.y+=58*dt;p.age+=dt;if(Math.hypot(p.x-ship.x,p.y-ship.y)<37){if(p.type==='shield')hp=Math.min(3,hp+1);else rapid=7;addScore(50);sound('power');burst(p.x,p.y,'#5df6ea',22);powerups.splice(i,1)}else if(p.y>H+20)powerups.splice(i,1)}
 for(let i=particles.length-1;i>=0;i--){const p=particles[i];p.life-=dt;if(p.life<=0){particles.splice(i,1);continue}p.x+=p.vx*dt;p.y+=p.vy*dt;p.vx*=1-dt*1.6;p.vy*=1-dt*1.6}
}
function line(points,color,width=2,fill,target=ctx){target.beginPath();points.forEach((v,i)=>i?target.lineTo(v[0],v[1]):target.moveTo(v[0],v[1]));if(fill){target.closePath();target.fillStyle=fill;target.fill()}target.strokeStyle=color;target.lineWidth=width;target.stroke()}
function background(t){
 const g=ctx.createRadialGradient(W*.5,H*.33,50,W*.5,H*.46,Math.max(W*.73,H*.8));g.addColorStop(0,'#131d3a');g.addColorStop(.52,'#090e24');g.addColorStop(1,'#040714');ctx.fillStyle=g;ctx.fillRect(0,0,W,H);
 const neb=ctx.createRadialGradient(W*.78,H*.19,0,W*.78,H*.19,Math.max(W*.35,100));neb.addColorStop(0,'#582b9049');neb.addColorStop(1,'#300d5500');ctx.fillStyle=neb;ctx.fillRect(0,0,W,H);
 const neb2=ctx.createRadialGradient(W*.22,H*.77,0,W*.22,H*.77,Math.max(W*.35,100));neb2.addColorStop(0,'#0e7ca52e');neb2.addColorStop(1,'#0e7ca500');ctx.fillStyle=neb2;ctx.fillRect(0,0,W,H);
 for(const star of stars){ctx.globalAlpha=star.a;ctx.fillStyle=star.h;const y=(star.y*H+t*star.v*.35)%H;ctx.fillRect(star.x*W,y,star.s,star.s*(status==='playing'?1.5:1))}ctx.globalAlpha=1;
 ctx.save();ctx.globalAlpha=.12;ctx.strokeStyle='#38a9ff';ctx.lineWidth=.75;const horizon=H*.72;for(let i=0;i<=6;i++){const y=horizon+(H-horizon)*Math.pow(i/6,1.8);ctx.beginPath();ctx.moveTo(0,y);ctx.lineTo(W,y);ctx.stroke()}for(let i=-12;i<=12;i++){ctx.beginPath();ctx.moveTo(W/2+i*11,horizon);ctx.lineTo(W/2+i*W/7,H);ctx.stroke()}ctx.restore();
}
function drawAvdMark(y,t){
 ctx.save();
 const pulse=reducedMotion ? .5 : (1+Math.sin(t*5))/2;
 const hue=reducedMotion?185:(188+t*48)%360;
 ctx.shadowBlur=0;ctx.font='900 21px ui-monospace,monospace';ctx.textAlign='center';ctx.textBaseline='middle';
 ctx.strokeStyle='#050b19';ctx.lineWidth=3.5;ctx.lineJoin='round';
 ctx.strokeText('AVD',0,y);
 ctx.shadowColor='hsl('+hue+',100%,55%)';ctx.shadowBlur=4+9*pulse;
 ctx.fillStyle='hsl('+hue+',100%,'+(76+10*pulse)+'%)';
 ctx.fillText('AVD',0,y);
 ctx.restore();
}
function drawShip(t){
 if(invuln>0&&Math.floor(invuln*12)%2===0)return;
 ctx.save();ctx.translate(ship.x,ship.y);
 ctx.shadowColor='#12e6ff';ctx.shadowBlur=14;
 if(fighterImage.complete&&fighterImage.naturalWidth){
  const size=64;ctx.drawImage(fighterImage,-size/2,-size/2,size,size);
  drawAvdMark(7,t);
 }else{
 const flame=10+Math.sin(t*35)*4;line([[-9,15],[0,15+flame],[9,15]],'#49efff',1.8,'#2daefa');
 line([[-25,15],[-14,-3],[-8,-5],[0,-25],[8,-5],[14,-3],[25,15],[11,10],[0,14],[-11,10]],'#34efff',2.4,'#102b57');
 line([[-7,-1],[0,-15],[7,-1],[0,7]],'#aafeff',1.7,'#32daec');
 line([[-21,12],[-12,8]],'#fd53ac',3);line([[21,12],[12,8]],'#fd53ac',3);
 drawAvdMark(8,t);
 }
 ctx.shadowBlur=0;ctx.strokeStyle='#1b82bf66';ctx.beginPath();ctx.arc(0,0,33,.2,Math.PI-.2);ctx.stroke();
 if(invuln>0){ctx.strokeStyle='#6bffff';ctx.lineWidth=2;ctx.beginPath();ctx.arc(0,0,35,0,TAU);ctx.stroke()}
 if(rapid>0){ctx.strokeStyle='#fa51c9';ctx.lineWidth=1.8;ctx.beginPath();ctx.arc(0,0,37,t*2,t*2+Math.PI*.75);ctx.stroke();ctx.beginPath();ctx.arc(0,0,37,t*2+Math.PI,t*2+Math.PI*1.75);ctx.stroke()}
 ctx.restore()
}
function drawEnemy(e,target=ctx){
 const path=(points,color,width,fill)=>line(points,color,width,fill,target);
 target.save();target.translate(e.x,e.y);target.shadowBlur=11;const c=e.type==='tank'?'#ff41a6':e.type==='hunter'?'#f7bd4d':'#a275ff';target.shadowColor=c;
 if(e.type==='tank'){path([[-24,-10],[-14,-22],[14,-22],[24,-10],[24,9],[12,19],[-12,19],[-24,9]],c,2.4,'#311645');path([[-12,-14],[12,-14],[15,6],[0,13],[-15,6]],'#f997dd',1.8,'#67235b');target.fillStyle='#ffb3ed';target.fillRect(-6,-4,12,7)}
 else if(e.type==='hunter'){path([[-21,-8],[0,-18],[21,-8],[14,14],[0,8],[-14,14]],c,2.3,'#3b2749');path([[-12,-5],[0,8],[12,-5]],'#ffe99f',2);target.fillStyle='#ffd68a';target.fillRect(-4,-7,8,7)}
 else{path([[-19,-10],[-7,-16],[0,-9],[7,-16],[19,-10],[15,10],[7,15],[0,7],[-7,15],[-15,10]],c,2.3,'#2c2057');target.fillStyle='#ff6fc6';target.fillRect(-10,-5,6,6);target.fillRect(4,-5,6,6);path([[-8,4],[0,10],[8,4]],'#a275ff',1.3)}
 if(e.hp<e.max){target.shadowBlur=0;target.fillStyle='#3d244a';target.fillRect(-18,-29,36,3);target.fillStyle=c;target.fillRect(-18,-29,36*e.hp/e.max,3)}
 target.restore()
}
function renderEnemyLegend(){
 const art=menu.querySelector('.enemyLegendArt');if(!art)return;
 const c=art.getContext('2d');if(!c)return;
 c.setTransform(2,0,0,2,0,0);c.clearRect(0,0,144,48);
 ['drone','tank','hunter'].forEach((type,i)=>{
  c.save();c.translate(25+i*47,24);c.scale(.74,.74);
  drawEnemy({type,x:0,y:0,hp:1,max:1},c);c.restore();
 });
}

function drawBullet(b,enemy){ctx.save();ctx.shadowBlur=11;ctx.shadowColor=enemy?'#ff429c':'#24edff';ctx.strokeStyle=enemy?'#ff5ab3':'#66ffff';ctx.lineWidth=enemy?4:3;ctx.lineCap='round';ctx.beginPath();ctx.moveTo(b.x,b.y);if(enemy)ctx.lineTo(b.x-b.vx*.052,b.y-b.vy*.052);else ctx.lineTo(b.x,b.y+14);ctx.stroke();ctx.restore()}
function drawPower(p){ctx.save();ctx.translate(p.x,p.y);ctx.rotate(p.age*.9);ctx.shadowColor=p.type==='shield'?'#34ffbc':'#ff58d4';ctx.shadowBlur=13;ctx.fillStyle='#132a3f';ctx.strokeStyle=ctx.shadowColor;ctx.lineWidth=2;ctx.beginPath();ctx.roundRect(-14,-14,28,28,5);ctx.fill();ctx.stroke();ctx.rotate(-p.age*.9);ctx.fillStyle=ctx.shadowColor;ctx.font='bold 20px system-ui';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(p.type==='shield'?'+':'✦',0,1);ctx.restore()}
function draw(t){ctx.setTransform(sx,0,0,sy,0,0);background(t);if(status==='menu')return;ctx.save();if(shake>0)ctx.translate(rnd(-4,4)*shake*5,rnd(-4,4)*shake*5);
 for(const p of powerups)drawPower(p);for(const e of enemies)drawEnemy(e);for(const b of shots)drawBullet(b,false);for(const b of hostile)drawBullet(b,true);
 for(const p of particles){ctx.globalAlpha=p.life/p.max;ctx.fillStyle=p.color;ctx.fillRect(p.x,p.y,p.size,p.size)}ctx.globalAlpha=1;if(status!=='over')drawShip(t);ctx.restore()}
function frame(now){const dt=Math.min(.034,Math.max(0,(now-last)/1000));last=now;if(status==='playing')update(dt);draw(now/1000);requestAnimationFrame(frame)}
updateHUD();updateSound();renderEnemyLegend();requestAnimationFrame(frame);
