import {Lasso,Struggle} from './reused/lasso.js';
import {newRun,rayTarget,flatDistance,movingHit,clamp} from './core.js';
import {levelSpec,tokenLayout} from './campaign.js';
export class Game {
  constructor(world,store,{message,log,onEnd,onSave,sound}){Object.assign(this,{world,store,message,log,onEnd,onSave,sound});this.active=false;this.eye={x:0,y:1.6,z:3};this.direction={x:0,y:0,z:-1};this.cooldown=0;world.onShot=n=>{if(this.run?.phase==='rush'&&this.active)this.shoot({x:n.position.x,y:1.35,z:n.position.z},'bandit');};}
  start(saved=null,level=1){
    this.run=saved??newRun(level);this.spec=levelSpec(this.run.level);this.run.health=saved?this.run.health:100+this.store.profile.upgrades.heart*20;
    this.run.id??=globalThis.crypto?.randomUUID?.()??Date.now()+'-'+Math.random().toString(36).slice(2);this.run.started??=new Date().toISOString();
    this.run.droneTime=Number.isFinite(this.run.droneTime)?this.run.droneTime:0;
    this.world.spawnNPCs(this.run.npcs);this.world.setTheme(this.store.profile.scene==='campaign'?this.spec.theme:this.store.profile.scene,this.store.profile.scenery);
    this.world.chili.traverse(o=>{if(o.isMesh&&o.material){o.material.color?.set(this.store.profile.outfit==='jade'?0xa8e5bd:this.store.profile.outfit==='gold'?0xffd386:0xffffff);}});
    this.lasso=new Lasso({maxRange:8,resolveTarget:id=>this.targets().find(t=>t.id===id),canAttach:t=>this.world.clear(this.eye,t),struggleFactory:()=>new Struggle({duration:5-this.store.profile.upgrades.rope*.4}),onEvent:e=>this.lassoEvent(e)});
    // Resume a mid-struggle without losing its tension. Functions remain from this build.
    const s=this.run.rope;if(s&&['READY','THROWING','EXTENDED','ATTACHED_TOKEN','ATTACHED_CHILI','MISSED','REELING','RETRACTING'].includes(s.state)&&[s.age,s.time,s.progress,s.force,s.travel??0,s.retrieve??0].every(Number.isFinite)){
      const vectors=['origin','end','tip'];if(vectors.every(k=>s[k]&&[s[k].x,s[k].y,s[k].z].every(Number.isFinite))){
        for(const k of ['state','age','time','progress','force','lastPulse','serial','origin','end','tip','target','travel','retrieve','retractStart','outcome'])if(s[k]!==undefined)this.lasso[k]=s[k];
        if(s.struggle&&[s.struggle.duration,s.struggle.time,s.struggle.tension,s.struggle.progress,s.struggle.slack,s.struggle.overload].every(Number.isFinite)){this.lasso.struggle=new Struggle({duration:s.struggle.duration});for(const k of ['time','tension','progress','slack','overload','outcome','resistance'])this.lasso.struggle[k]=s.struggle[k];}
        if(this.lasso.target?.kind==='token'){const t=this.run.tokens.find(t=>t.id===this.lasso.target.id);if(t&&t.owner==='ground')t.owner='hooked';}
      }
    }
    this.cooldown=0;this.active=true;this.eye={x:this.run.player.x,y:1.6,z:this.run.player.z};this.beforeEye={...this.eye};this.message(saved?'Your chase continues.':this.spec.story);this.log('game-enter',{level:this.run.level,resume:!!saved});this.save();
  }
  targets(){if(!this.run)return[];return [{id:'chili',kind:'chili',x:this.run.chili.x,y:.85,z:this.run.chili.z,hitRadius:.7},...this.run.tokens.filter(t=>['ground','hooked'].includes(t.owner)),...this.world.npcs.filter(n=>!n.userData.dead).map((n,i)=>({id:'npc-'+this.world.npcs.indexOf(n),kind:n.userData.type,x:n.position.x,y:1,z:n.position.z,hitRadius:.48,npc:n}))];}
  aim(){return rayTarget(this.eye,this.direction,this.targets(),8,(a,b)=>this.world.clear(a,b));}
  action(force){
    if(!this.active||this.run.status!=='playing'||this.cooldown>0)return false;
    this.cooldown=.2;
    if(this.lasso.state!=='READY'){const accepted=this.lasso.pulse();if(accepted)this.sound?.('reel');return accepted;}
    const target=this.aim();
    if(target?.kind==='civilian'){this.message('Blue shirts are neighbors. Keep them safe.');this.run.score=Math.max(0,this.run.score-10);this.sound?.('miss');return false;}
    if(target?.kind==='outlaw'){
      const n=target.npc;n.userData.health-=50;n.userData.stun=1.6;this.run.score+=25;if(n.userData.health<=0){n.userData.dead=true;n.visible=false;this.message('Bandit stopped. The market is safer.');}else this.message('Bandit tagged. One more!');this.sound?.('tag');this.log('npc-tag');return true;
    }
    if(target?.kind==='chili'&&!this.run.chili.tagged&&force!=='lasso'){
      this.run.chili.tagged=true;this.run.chili.stun=2.4;this.run.tags++;this.run.score+=50;this.run.phase='rush';this.run.chili.wait=5;this.message('Tagged! Chili Rush is on. Search the streets for tokens.');this.sound?.('tag');this.log('tag-hit');this.save();return true;
    }
    if(target&&['chili','token'].includes(target.kind))return this.lasso.throw(this.eye,target,this.direction);
    this.message('Look at Chili or a token. Move closer if it is far away.');this.sound?.('miss');this.log('action-miss');return false;
  }
  lassoEvent(e){
    if(e.type==='throw'){this.sound?.('throw');this.message('Rope away.');}
    if(e.type==='attached'){
      if(e.target.kind==='token'){const t=this.run.tokens.find(t=>t.id===e.target.id);if(t)t.owner='hooked';this.lasso.struggle=new Struggle({duration:3});}
      this.message('Connected. Pinch or tap steadily to reel. Keep the marker in green.');
    }
    if(e.type==='captured'){
      if(e.target.kind==='token'){
        const token=this.run.tokens.find(t=>t.id===e.target.id);if(token&&token.owner==='hooked'){token.owner='player';this.store.profile.tokens++;this.store.profile.xp+=10;this.run.score+=10;this.sound?.('collect');this.message('Token secured. Keep exploring.');this.log('token-collected',{id:token.id});}
      }else {
        this.run.captures++;this.run.score+=100;this.run.chili.stun=5;this.run.chili.tagged=true;this.run.phase='rush';let returned=0;const original=tokenLayout(this.run.level);for(const t of this.run.tokens)if(t.owner==='chili'){t.owner='ground';const initial=original.find(x=>x.id===t.id);t.x=initial.x;t.z=initial.z;returned++;}
        this.message('Chili caught! '+(returned?returned+' stolen tokens returned.':'Keep hunting for tokens.'));this.sound?.('win');this.log('chili-captured');
      }
      this.save();
    }
    if(e.type==='release'){
      if(e.target?.kind==='token'){const t=this.run.tokens.find(t=>t.id===e.target.id);if(t?.owner==='hooked')t.owner='ground';}
      if(!['captured','retrieved'].includes(e.reason))this.message(e.reason==='rope broke'?'Too tight! Ease off between pinches.':e.reason==='escaped'?'Too much slack. Keep a steady rhythm.':'Rope returning.');
      this.log('lasso-release',{reason:e.reason});
    }
  }
  shoot(origin,kind='taco'){
    if(!this.world.clear(origin,this.eye))return;
    const dx=this.eye.x-origin.x,dy=this.eye.y-origin.y,dz=this.eye.z-origin.z,len=Math.hypot(dx,dy,dz);const speed=kind==='taco'?3.3:3;
    this.run.projectiles.push({id:++this.run.serial,kind,...origin,vx:dx/len*speed,vy:dy/len*speed,vz:dz/len*speed,life:len/speed+1,age:0});this.log('projectile-thrown',{kind});this.sound?.('throw');
  }
  update(dt,input){
    if(!this.active)return;const r=this.run,p=r.player;this.cooldown=Math.max(0,this.cooldown-dt);const before={...this.eye};
    const yaw=input.yaw+p.yaw,pitch=input.pitch+p.pitch;
    const speed=this.store.profile.speed;this.world.move(p,(-Math.sin(yaw)*input.walk+Math.cos(yaw)*input.strafe)*speed*dt,(-Math.cos(yaw)*input.walk-Math.sin(yaw)*input.strafe)*speed*dt);
    this.eye={x:p.x+input.offset.x,y:1.6+input.offset.y,z:p.z+input.offset.z};this.direction={x:-Math.sin(yaw)*Math.cos(pitch),y:Math.sin(pitch),z:-Math.cos(yaw)*Math.cos(pitch)};this.yaw=yaw;this.pitch=pitch;
    const chili=r.chili;chili.stun=Math.max(0,chili.stun-dt);
    const attached=this.lasso.target?.kind==='chili'&&['ATTACHED_CHILI','REELING'].includes(this.lasso.state);
    if(r.phase==='rush'){
      r.time+=dt;
      if(this.spec.drone&&!r.deliveryDone){r.droneTime+=dt;if(r.droneTime>12){r.deliveryDone=true;const cargo=r.tokens.filter(t=>t.owner==='cargo');cargo.forEach((t,i)=>{t.owner='ground';t.x=-6+(i-1)*1.1;t.z=-10;});this.message('Delivery landed by the north market. Three tokens are waiting.');this.log('drone-delivered');}}
      else if(r.deliveryDone&&r.droneTime<23)r.droneTime+=dt;
      if(chili.stun<=0&&!attached){
        const nearby=r.tokens.filter(t=>t.owner==='ground').sort((a,b)=>flatDistance(a,chili)-flatDistance(b,chili))[0];
        const dPlayer=flatDistance(p,chili);let target=nearby??{x:Math.sin(r.time*.2)*7,z:Math.cos(r.time*.2)*7};
        if(dPlayer<2.3)target={x:chili.x+(chili.x-p.x)*3,z:chili.z+(chili.z-p.z)*3};
        const dx=target.x-chili.x,dz=target.z-chili.z,len=Math.hypot(dx,dz)||1;this.world.move(chili,dx/len*this.spec.speed*dt,dz/len*this.spec.speed*dt,.4);chili.heading=Math.atan2(dx,dz);
        if(nearby&&flatDistance(nearby,chili)<.42){nearby.owner='chili';this.message('Chili stole a token. Lasso him to get it back!');this.log('token-stolen',{id:nearby.id});}
      }
      this.world.updateNPCs(dt,r.time);
    }
    if(!attached&&chili.stun<=0){chili.wait-=dt;if(chili.wait<=0){this.shoot({x:chili.x,y:1.1,z:chili.z});chili.wait=this.spec.attack;}}
    this.lasso.update(dt,this.eye);
    if(attached){const dx=p.x-chili.x,dz=p.z-chili.z,len=Math.hypot(dx,dz)||1;if(len>1.4&&this.lasso.struggle?.band==='ideal')this.world.move(chili,dx/len*.25*dt,dz/len*.25*dt);}
    const alive=[];for(const shot of r.projectiles){const old={...shot};shot.x+=shot.vx*dt;shot.y+=shot.vy*dt;shot.z+=shot.vz*dt;shot.life-=dt;shot.age+=dt;
      if(movingHit(old,shot,before,this.eye,.29)){r.health=Math.max(0,r.health-(shot.kind==='taco'?12:8));this.message('Taco hit! Tilt, duck, or sidestep when it flies.');this.sound?.('hurt');this.log('projectile-hit',{kind:shot.kind});}
      else if(!this.world.clear(old,shot)){this.log('projectile-blocked');}
      else if(shot.life<=0){r.dodges++;r.score+=5;this.log('projectile-dodged',{kind:shot.kind});}
      else alive.push(shot);
    }r.projectiles=alive;
    const count=r.tokens.filter(t=>t.owner==='player').length;
    if(count>=this.spec.goal&&(!this.spec.capture||r.captures>0))this.end(true);
    else if(r.health<=0||r.time>=r.duration)this.end(false);
  }
  end(won){if(!this.active)return;this.active=false;this.run.status=won?'won':'lost';const p=this.store.profile;p.best=Math.max(p.best,this.run.score);if(won){p.round=Math.max(p.round,Math.min(5,this.run.level+1));p.xp+=100;}this.log('round-ended',{won,score:this.run.score,level:this.run.level});this.store.save(null);this.onEnd(won,this.run);}
  snapshot(){if(!this.run)return null;this.run.npcs=this.world.serializeNPCs();const l=this.lasso;this.run.rope={};for(const k of ['state','age','time','progress','force','lastPulse','serial','origin','end','tip','target','travel','retrieve','retractStart','outcome'])if(l[k]!==undefined)this.run.rope[k]=l[k];this.run.rope.struggle=l.struggle?{...l.struggle}:null;return JSON.parse(JSON.stringify(this.run));}
  save(){if(!this.run)return;this.store.save(this.run.status==='playing'?this.snapshot():null);this.onSave?.();}
}
