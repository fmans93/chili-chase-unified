import {World} from './world.js';
import {Game} from './game.js';
import {Input} from './input.js';
import {Diagnostics} from './diagnostics.js';
import {Sound} from './sound.js';
import {SaveStore,buyUpgrade,clamp,cleanScenery} from './core.js';
import {CHAPTERS,THEMES,levelSpec,tokenLayout} from './campaign.js';
import {Loyalty} from './loyalty.js';
const $=id=>document.getElementById(id),diagnostics=new Diagnostics(),log=(t,d)=>diagnostics.log(t,d);
let storage;try{storage=localStorage;}catch{}
const store=new SaveStore(storage,log),loyalty=new Loyalty(storage,log),sound=new Sound();
let world,game,input,page='home',toastTimer,last=0,autosave=0,uiClock=0,nextLevel=1,editorTool='cactus',isReady=false;
const escape=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function message(text){$('toast').textContent=text;$('toast').classList.add('visible');clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('toast').classList.remove('visible'),5500);}
function save(){if(game?.run?.status==='playing')game.save();else store.save(null);}
function pause(force=false){if(!game?.active)return;game.active=false;game.run.player.yaw=game.yaw??game.run.player.yaw;game.run.player.pitch=0;game.save();input.clear();$('hud').hidden=true;$('menu').hidden=false;show('home');$('resume').focus();log('paused',{automatic:force});}
function enter(saved=null,level=1){
  if(!isReady)return;
  sound.unlock();input.enter(); // No await before browser-gated permission requests.
  $('menu').hidden=true;$('result').hidden=true;$('hud').hidden=false;
  game.start(saved,level);last=performance.now();updateHUD();
}
function summary(won,run){
  loyalty.record(run);$('hud').hidden=true;$('result').hidden=false;input.clear();
  nextLevel=won?Math.min(5,run.level+1):run.level;
  $('result-eyebrow').textContent=won?'CHAPTER '+run.level+' COMPLETE':'THE CHASE ISN’T OVER';
  $('result-title').textContent=won?(run.level===5?'The fiesta is back.':'Tokens home. Chili caught out.'):'A pepper got the better of you.';
  $('result-story').textContent=won?(run.level===5?'You restored the grand fiesta. Revisit any chapter or make your own seasonal plaza.':'Next: '+levelSpec(nextLevel).title+'. '+levelSpec(nextLevel).story):'Your earned tokens are kept. Try again with a stronger rope or a different route.';
  $('result-stats').innerHTML=`<span><b>${run.score}</b>Score</span><span><b>${run.tokens.filter(t=>t.owner==='player').length}</b>Tokens earned</span><span><b>${run.dodges}</b>Dodges</span>`;
  $('continue').textContent=won&&run.level<5?'Next chapter':'Play again';$('continue').focus();sound.play(won?'win':'hurt',store.profile.sound);
}
function home(){
  $('play').textContent='Start chapter '+store.profile.round;$('play').disabled=!isReady;
  $('resume').hidden=!store.run;$('chapter-label').textContent='CHAPTER '+store.profile.round+' / 5';
  $('chapter-title').textContent=levelSpec(store.profile.round).title;$('chapter-story').textContent=levelSpec(store.profile.round).story;
  $('load-status').textContent=isReady?(store.run?'Your saved chase is ready.':store.available?'Ready when you are. Progress saves automatically.':'Ready. Browser storage is blocked; export session records before closing.'):'Loading your chili and the plaza.';
}
function show(which){
  page=which;$('home').hidden=which!=='home';$('panel').hidden=which==='home';
  for(const b of document.querySelectorAll('[data-page]'))b.classList.toggle('selected',b.dataset.page===which);
  if(which==='home'){home();return;}
  const p=store.profile,el=$('panel');
  if(which==='scenes'){
    el.innerHTML=`<p class="eyebrow">MAKE IT YOUR FIESTA</p><h2>A world for every occasion.</h2><p>Choose a seasonal atmosphere. Build and save your own plaza layouts below. Themes change the setting; campaign progress stays with you.</p><div class="cards">${[['campaign','Story settings',0xc8a373],...Object.entries(THEMES).map(([k,v])=>[k,v.label,v.sky])].map(([id,label,color])=>`<article class="card"><div class="swatch" style="background:#${color.toString(16).padStart(6,'0')}"></div><strong>${label}</strong><button data-theme="${id}" class="${p.scene===id?'selected':''}">${p.scene===id?'Selected':'Choose theme'}</button></article>`).join('')}</div><h3>Build your plaza</h3><p>Choose a prop and tap the map. Keep token routes open. Changes save automatically and apply when you resume.</p><div class="editor-tools">${['cactus','crate','tree','lantern','erase'].map(t=>`<button data-tool="${t}" class="${t===editorTool?'selected':''}">${t}</button>`).join('')}</div><canvas id="editor" class="editor" width="390" height="390" aria-label="Scene editor, tap to place a prop"></canvas><div class="row"><input id="layout-name" maxlength="40" placeholder="Name this layout" aria-label="Layout name"><button id="save-layout">Save layout</button><button id="export-layout">Export layout</button><label>Import <input id="import-layout" type="file" accept="application/json" style="width:130px"></label></div><div class="editor-tools">${p.layouts.map((l,i)=>`<button data-layout="${i}">${escape(l.name)}</button>`).join('')}</div>`;
    for(const b of el.querySelectorAll('[data-theme]'))b.onclick=()=>{p.scene=b.dataset.theme;save();world.setTheme(p.scene==='campaign'?levelSpec(game?.run?.level??p.round).theme:p.scene,p.scenery);show('scenes');};
    for(const b of el.querySelectorAll('[data-tool]'))b.onclick=()=>{editorTool=b.dataset.tool;show('scenes');};
    $('editor').onclick=e=>{const rect=e.target.getBoundingClientRect(),x=Math.round(((e.clientX-rect.left)/rect.width-.5)*30),z=Math.round(((e.clientY-rect.top)/rect.height-.5)*30);if(editorTool==='erase'){p.scenery=p.scenery.filter(o=>Math.hypot(o.x-x,o.z-z)>1.3);}else if(p.scenery.length>=80){message('This layout has 80 props. Erase a prop to make room.');return;}else if(editorTool==='crate'&&[...tokenLayout(5),{x:0,z:3}].some(t=>Math.hypot(t.x-x,t.z-z)<1.5)){message('Keep this token route clear. Place the crate a little farther away.');return;}else p.scenery.push({type:editorTool,x,z});save();drawEditor();};
    $('save-layout').onclick=()=>{const name=$('layout-name').value.trim()||'My plaza '+(p.layouts.length+1);p.layouts.push({name,items:structuredClone(p.scenery)});save();show('scenes');};
    for(const b of el.querySelectorAll('[data-layout]'))b.onclick=()=>{p.scenery=structuredClone(p.layouts[Number(b.dataset.layout)].items);save();drawEditor();message('Layout loaded. Resume to explore it.');};
    $('export-layout').onclick=()=>download('chili-plaza-layout.json',{schema:1,theme:p.scene,items:p.scenery});
    $('import-layout').onchange=async e=>{try{const file=e.target.files[0];if(!file||file.size>100000)throw Error('Choose a scene file below 100 KB.');const data=JSON.parse(await file.text());p.scenery=cleanScenery(data.items).filter(o=>o.type!=='crate'||![...tokenLayout(5),{x:0,z:3}].some(t=>Math.hypot(t.x-o.x,t.z-o.z)<1.5));if(THEMES[data.theme])p.scene=data.theme;save();show('scenes');message('Scene imported.');}catch(e){message('Could not import that scene: '+e.message);}};drawEditor();
  }
  if(which==='upgrades'){
    el.innerHTML=`<p class="eyebrow">A FEW TRICKS UP YOUR SLEEVE</p><h2>Ready for a hotter chase.</h2><div class="wallet"><b>${p.tokens}</b><span>Game tokens available<small>Spending these never reduces your earned loyalty record.</small></span></div><div class="cards">${[['rope','Rodeo rope','Reel Chili in faster while keeping the tension challenge.'],['heart','Second helping','Add 20 health to new rounds.']].map(([id,name,desc])=>`<article class="card"><strong>${name}</strong><p>${desc}</p><p>Level ${p.upgrades[id]} / 3</p><button data-buy="${id}" ${p.upgrades[id]>=3||p.tokens<10+p.upgrades[id]*10?'disabled':''}>${p.upgrades[id]>=3?'Fully upgraded':10+p.upgrades[id]*10+' tokens'}</button></article>`).join('')}</div><h3>Chili wardrobe</h3><p>Choose Chili’s color for your next chase. New looks unlock as the story advances.</p><div class="cards">${[['classic','Classic red',1],['jade','Serrano green',2],['gold','Golden habanero',3]].map(([id,name,level])=>`<article class="card"><strong>${name}</strong><button data-outfit="${id}" ${p.round<level?'disabled':''}>${p.round<level?'Unlock in chapter '+level:p.outfit===id?'Wearing this':'Choose look'}</button></article>`).join('')}</div><h3>Your chapters</h3><div class="row">${CHAPTERS.map((c,i)=>`<button data-chapter="${i+1}" ${i+1>p.round?'disabled':''}>${i+1}. ${c.title}</button>`).join('')}</div>`;
    for(const b of el.querySelectorAll('[data-buy]'))b.onclick=()=>{if(buyUpgrade(p,b.dataset.buy)){save();sound.play('collect',p.sound);show('upgrades');}};
    for(const b of el.querySelectorAll('[data-outfit]'))b.onclick=()=>{p.outfit=b.dataset.outfit;save();show('upgrades');};
    for(const b of el.querySelectorAll('[data-chapter]'))b.onclick=()=>{if(store.run){message('Resume your current chase or finish it before switching chapters.');return;}enter(null,Number(b.dataset.chapter));};
  }
  if(which==='rewards'){
    const completed=loyalty.receipts.filter(r=>r.ended),count=loyalty.receipts.reduce((n,r)=>n+r.tokens,0),latest=completed.at(-1);
    el.innerHTML=`<p class="eyebrow">YOUR CHASE HAS ITS REWARDS</p><h2>Every token counts.</h2><div class="wallet"><b>${count}</b><span>Tokens recorded on this device<small>${loyalty.connected?'Restaurant ledger connected: '+escape(loyalty.config.location):'Stored locally. No internet needed.'}</small></span></div><p>Completed sessions create a receipt for the restaurant. Staff confirms earned loyalty points and links them to your account. These game receipts cannot redeem a reward on their own.</p>${latest?`<div class="receipt"><div class="qr">${loyalty.qr(latest)}</div><div><strong>Your latest session</strong><p>${latest.tokens} tokens · ${latest.score} game score</p><p class="code">${escape(latest.id)}</p><p>${latest.synced?'Sent to restaurant · awaiting staff review':'Saved on this device · awaiting submission'}</p></div></div>`:'<p>Complete your first chase to create a session receipt.</p>'}<div class="row"><button id="sync-rewards">Submit saved sessions</button><button id="export-rewards">Export session records</button></div>`;
    $('export-rewards').onclick=()=>loyalty.export();$('sync-rewards').onclick=async()=>{await loyalty.connect();await loyalty.sync();message(loyalty.connected?'Saved sessions submitted for staff review.':'The restaurant ledger is not connected here. Your records remain saved on this device.');show('rewards');};
  }
  if(which==='ranks'){
    el.innerHTML=`<p class="eyebrow">THE PLAZA’S MOST WANTED</p><h2>A little friendly competition.</h2><p>Best chases on this device. Restaurant-wide rankings appear when staff verifies sessions in the local loyalty ledger.</p><table class="table"><thead><tr><th>Place</th><th>Player</th><th>Chapter</th><th>Score</th></tr></thead><tbody>${loyalty.leaderboard.map((r,i)=>`<tr><td>${i+1}</td><td>${escape(r.nickname)}</td><td>${r.level}</td><td>${r.score}</td></tr>`).join('')||'<tr><td colspan="4">The first spot is waiting for you.</td></tr>'}</tbody></table><div id="shared-ranks"></div>`;
    if(loyalty.connected)fetch('./v1/leaderboard').then(r=>r.json()).then(data=>{if(page==='ranks')$('shared-ranks').innerHTML='<h3>Verified restaurant leaderboard</h3><table class="table">'+data.entries.map(r=>`<tr><td>${escape(r.nickname)}</td><td>${r.score}</td><td>${escape(r.location)}</td></tr>`).join('')+'</table>';}).catch(()=>{});
  }
  if(which==='settings'){
    el.innerHTML=`<p class="eyebrow">MAKE YOURSELF COMFORTABLE</p><h2>Your pace. Your play.</h2><label class="field">Player nickname <input id="nickname" maxlength="24" value="${escape(loyalty.nickname)}"></label><label class="field">Walking speed <span><input id="speed" type="range" min="0.25" max="1.8" step=".05" value="${p.speed}"> <output id="speed-value">${p.speed.toFixed(2)}</output></span></label><label class="field">Look sensitivity <input id="sensitivity" type="range" min=".4" max="1.8" step=".1" value="${p.sensitivity}"></label><label class="field">Sound <input id="sound" type="checkbox" ${p.sound?'checked':''}></label><h3>Play from your seat</h3><p>Look at Chili and make a short pinch to tag. Look at a token or a tagged Chili to throw the lasso. Repeat short pinches at a steady pace to reel; keep tension in the green.</p><p>Hold a pinch to move: gently raise or lower the ray for forward and backward, left or right to turn. With a tracked hand position, pull toward you to walk forward. Release to stop. Rotation-only devices use head tilt for a virtual sidestep and looking down to duck.</p><p>Keyboard: WASD move, arrows or drag look, Space acts, L throws a lasso, Q/E sidestep, X ducks, Escape pauses, R recenters. Touch controls appear automatically on touch devices.</p><div class="row"><button id="recenter">Recenter view</button><button id="save-exit">Save & return to title</button></div><p class="quiet">Play requests supported browser permissions automatically. If declined or unavailable, the visible controls remain usable. No camera recording or upload is implemented.</p>`;
    $('nickname').onchange=e=>loyalty.setName(e.target.value);$('speed').oninput=e=>{p.speed=Number(e.target.value);$('speed-value').textContent=p.speed.toFixed(2);};$('speed').onchange=save;$('sensitivity').onchange=e=>{p.sensitivity=Number(e.target.value);save();};$('sound').onchange=e=>{p.sound=e.target.checked;save();};$('recenter').onclick=()=>{input.recenter();if(game.run){game.run.player.yaw=0;game.run.player.pitch=0;}message('Forward view centered.');};$('save-exit').onclick=()=>{save();input.session?.end();show('home');};
  }
  if(which==='diagnostics'){
    el.innerHTML=`<p class="eyebrow">ALPHA FIELD REPORT</p><h2>Behind the chase.</h2><p>Export a report after a problem. Logs stay on this device and include no camera images.</p><div class="row"><button id="export-log">Export diagnostics</button><button id="refresh-log">Refresh</button><a href="./diagnostics/dashboard.html" target="_blank" rel="noopener">Saved diagnostic dashboard</a></div><pre>${escape(JSON.stringify(report(),null,2))}</pre>`;$('export-log').onclick=()=>diagnostics.export(report());$('refresh-log').onclick=()=>show('diagnostics');
  }
}
function drawEditor(){const c=$('editor');if(!c)return;const ctx=c.getContext('2d');ctx.fillStyle='#213b3e';ctx.fillRect(0,0,390,390);ctx.strokeStyle='#b7d7c422';for(let i=0;i<=30;i++){ctx.beginPath();ctx.moveTo(i*13,0);ctx.lineTo(i*13,390);ctx.moveTo(0,i*13);ctx.lineTo(390,i*13);ctx.stroke();}for(const t of tokenLayout(5)){ctx.fillStyle='#f5c47566';ctx.beginPath();ctx.arc(195+t.x*13,195+t.z*13,5,0,7);ctx.fill();}for(const o of store.profile.scenery){ctx.fillStyle={cactus:'#80bc91',crate:'#df9c69',tree:'#3ba37d',lantern:'#ffe6ab'}[o.type];ctx.fillRect(190+o.x*13,190+o.z*13,10,10);}ctx.fillStyle='#fff';ctx.fillRect(191,230,8,8);}
function download(name,data){const a=document.createElement('a'),url=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}));a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),2000);}
function report(){return {input:input?.mode,model:world?.modelStatus,storage:store.available,xrSupported:input?.xrReady,xrActive:!!input?.session,cameraAccess:input?.session?.enabledFeatures?.includes('camera-access')??false,vision:'Not validated on glasses; no object recognition claimed',level:game?.run?.level,phase:game?.run?.phase,lasso:game?.lasso?.snapshot(),loyalty:{connected:loyalty.connected,unsent:loyalty.receipts.filter(r=>!r.synced).length},fps:diagnostics.fps,events:diagnostics.events.slice(-25)};}
function updateHUD(){
  const r=game.run;if(!r)return;const collected=r.tokens.filter(t=>t.owner==='player').length;$('hud-chapter').textContent='CHAPTER '+r.level+' · '+game.spec.place;$('health').textContent=Math.ceil(r.health)+' ♥';$('tokens').textContent=collected+' / '+game.spec.goal;
  const remaining=Math.max(0,Math.ceil(r.duration-r.time));$('timer').textContent=Math.floor(remaining/60)+':'+String(remaining%60).padStart(2,'0');
  $('objective').textContent=r.phase==='meet'?'Find and tag Chili':collected>=game.spec.goal?'Lasso Chili to finish':'Search the plaza · '+(game.spec.goal-collected)+' tokens to find';
  const t=game.aim(),s=game.lasso.snapshot();$('reticle').classList.toggle('lock',!!t);$('target-label').textContent=t?(t.kind==='chili'?'CHILI':t.kind==='token'?'CHILI TOKEN':t.kind==='civilian'?'NEIGHBOR · KEEP SAFE':'BANDIT'):'';
  $('action').textContent=s.state!=='READY'?'Reel':t?.kind==='token'||r.chili.tagged&&t?.kind==='chili'?'Throw lasso':'Tag';
  $('tension').hidden=s.tension==null;$('tension-marker').style.left=(s.tension??.5)*100+'%';$('reel-progress').textContent=Math.round(s.progress*100)+'%';$('tension-label').textContent=s.band==='high'?'Ease off — too tight':s.band==='low'?'Reel now — slack':'Steady reeling';
  const dx=r.chili.x-game.eye.x,dz=r.chili.z-game.eye.z,targetAngle=Math.atan2(-dx,-dz),delta=Math.atan2(Math.sin(targetAngle-(game.yaw??0)),Math.cos(targetAngle-(game.yaw??0)));$('chili-direction').textContent=Math.abs(delta)<.7?'Chili · '+Math.round(Math.hypot(dx,dz))+' m':delta>0?'◀ Chili is to your left':'Chili is to your right ▶';
  $('warning').hidden=!(r.chili.wait<.8&&r.chili.stun<=0||r.projectiles.some(p=>Math.hypot(p.x-game.eye.x,p.z-game.eye.z)<3));
  const c=$('map'),ctx=c.getContext('2d');ctx.clearRect(0,0,160,160);ctx.fillStyle='#163331';ctx.beginPath();ctx.arc(80,80,80,0,7);ctx.fill();ctx.strokeStyle='#b3c8ba33';for(let i=20;i<160;i+=20){ctx.beginPath();ctx.moveTo(i,0);ctx.lineTo(i,160);ctx.moveTo(0,i);ctx.lineTo(160,i);ctx.stroke();}
  for(const token of r.tokens.filter(t=>t.owner==='ground'&&Math.hypot(t.x-r.player.x,t.z-r.player.z)<8)){ctx.fillStyle='#f3c676';ctx.beginPath();ctx.arc(80+token.x*4.7,80+token.z*4.7,3,0,7);ctx.fill();}ctx.fillStyle='#e77260';ctx.beginPath();ctx.arc(80+r.chili.x*4.7,80+r.chili.z*4.7,3.5,0,7);ctx.fill();ctx.save();ctx.translate(80+r.player.x*4.7,80+r.player.z*4.7);ctx.rotate(-(game.yaw??0));ctx.fillStyle='#fff';ctx.beginPath();ctx.moveTo(0,-6);ctx.lineTo(-4,5);ctx.lineTo(4,5);ctx.fill();ctx.restore();
}
async function boot(){
  try{
    world=new World($('world'),log);world.setTheme('sunset',store.profile.scenery);
    game=new Game(world,store,{message,log,onEnd:summary,onSave:()=>{if(game?.run)loyalty.record(game.run);},sound:name=>sound.play(name,store.profile.sound)});
    input=new Input({renderer:world.renderer,overlay:$('overlay'),log,action:force=>game.action(force),pause,notice:message});
    world.onContextLost=()=>{pause(true);message('Graphics interrupted. Your progress was saved. Reload to resume.');};
    $('play').onclick=()=>{if(store.run){message('Your current chase is saved. Use Resume chase to continue.');$('resume').focus();return;}enter(null,store.profile.round);};$('resume').onclick=()=>enter(store.run);$('pause').onclick=()=>pause();$('action').onclick=()=>input.trigger();$('continue').onclick=()=>enter(null,nextLevel);$('result-menu').onclick=()=>{$('result').hidden=true;$('menu').hidden=false;show('home');};
    for(const b of document.querySelectorAll('[data-page]'))b.onclick=()=>show(b.dataset.page);$('diagnostics-link').onclick=()=>show('diagnostics');
    for(const b of document.querySelectorAll('[data-hold]')){const set=value=>{const k=b.dataset.hold;if(k==='forward')input.touchWalk=value;if(k==='back')input.touchWalk=-value;if(k==='left')input.touchTurn=-value;if(k==='right')input.touchTurn=value;if(k==='dodgeLeft')input.dodge=-value;if(k==='dodgeRight')input.dodge=value;};b.onpointerdown=e=>{b.setPointerCapture(e.pointerId);set(1);};b.onpointerup=()=>set(0);b.onpointercancel=()=>set(0);b.onlostpointercapture=()=>set(0);}
    $('overlay').addEventListener('beforexrselect',e=>{if(e.target.closest('button,input,select'))e.preventDefault();});
    document.addEventListener('visibilitychange',()=>{if(document.hidden){pause(true);diagnostics.persist(report());}});
    addEventListener('pagehide',()=>{if(game.run?.status==='playing')game.save();diagnostics.persist(report());});
    addEventListener('online',()=>loyalty.sync());
    world.renderer.setAnimationLoop((now,frame)=>{
      const dt=Math.min(.05,Math.max(0,(now-last)/1000));last=now;diagnostics.frame(now);document.body.classList.toggle('xr',!!input.session);
      if(game.active){const controls=input.update(dt,frame,store.profile);game.update(dt,controls);world.look(game.eye,game.yaw??0,game.pitch??0,input);world.sync(game.run,dt);world.drawRope(game.lasso.snapshot());
        const target=game.aim();world.targetRing.visible=target?.kind==='chili';if(world.targetRing.visible){world.targetRing.position.set(target.x,target.y,target.z);world.targetRing.lookAt(world.camera.position);}
        const hooked=game.lasso.target?.kind==='token'&&world.tokenMeshes.get(game.lasso.target.id);if(hooked&&game.lasso.state==='REELING'){const tip=game.lasso.tip;hooked.position.set(tip.x,tip.y,tip.z);}
        uiClock+=dt;if(uiClock>.08){updateHUD();uiClock=0;}autosave+=dt;if(autosave>4){autosave=0;game.save();diagnostics.persist(report());}
      }else if(!input.session&&!$('menu').hidden){world.rope.visible=false;world.targetRing.visible=false;world.chili.position.set(2.4,0,-2);world.chili.rotation.y=-.3;world.animate('idle');world.mixer?.update(dt);world.rig.position.set(0,0,0);world.rig.rotation.set(0,0,0);world.camera.position.set(0,1.8,4.5);world.camera.rotation.set(-.08,0,0);}
      world.render();
    });
    await Promise.all([world.load(),input.probe,loyalty.connect()]);isReady=true;home();log('ready');
    if(world.modelStatus==='fallback')message('The original model could not load. A lightweight chili keeps the game playable.');
  }catch(e){log('boot-failed',{message:e.message,stack:e.stack});$('fatal').hidden=false;$('fatal-text').textContent=e.message+' Your saved progress is kept.';}
}
boot();
