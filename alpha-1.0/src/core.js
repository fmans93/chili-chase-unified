// Pure game rules shared by the browser and automated tests.
import {tokenLayout} from './campaign.js';
export const VERSION = '1.0.0-alpha.1';
export const clamp = (v, a=-1, b=1) => Math.max(a, Math.min(b, v));
export const angleDifference = (current, baseline) => ((current-baseline+180)%360+360)%360-180;
export const distance = (a,b) => Math.hypot(a.x-b.x,(a.y??0)-(b.y??0),a.z-b.z);
export const flatDistance = (a,b) => Math.hypot(a.x-b.x,a.z-b.z);
export function segmentHit(a,b,c,r) {
  const d={x:b.x-a.x,y:b.y-a.y,z:b.z-a.z};
  const length=d.x*d.x+d.y*d.y+d.z*d.z;
  const t=length?clamp(((c.x-a.x)*d.x+(c.y-a.y)*d.y+(c.z-a.z)*d.z)/length,0,1):0;
  return distance({x:a.x+d.x*t,y:a.y+d.y*t,z:a.z+d.z*t},c)<=r;
}
// Relative swept collision also accounts for a player moving during the frame.
export function movingHit(a,b,playerBefore,playerAfter,r) {
  return segmentHit({x:a.x-playerBefore.x,y:a.y-playerBefore.y,z:a.z-playerBefore.z},
    {x:b.x-playerAfter.x,y:b.y-playerAfter.y,z:b.z-playerAfter.z},{x:0,y:0,z:0},r);
}
export function rayTarget(origin,dir,targets,maxRange=10,clear=()=>true) {
  const len=Math.hypot(dir.x,dir.y,dir.z);
  if (!len) return null;
  const d={x:dir.x/len,y:dir.y/len,z:dir.z/len};
  return targets.map(t=>{
    const v={x:t.x-origin.x,y:t.y-origin.y,z:t.z-origin.z};
    const along=v.x*d.x+v.y*d.y+v.z*d.z;
    const miss=Math.hypot(v.x-along*d.x,v.y-along*d.y,v.z-along*d.z);
    const radius=t.hitRadius??.45;
    return {t,along,miss,near:along-Math.sqrt(Math.max(0,radius*radius-miss*miss))};
  }).filter(h=>h.along>0&&h.along<=maxRange&&h.miss<= (h.t.hitRadius??.45)&&clear(origin,h.t))
    .sort((a,b)=>a.near-b.near)[0]?.t??null;
}
export class Orientation {
  constructor(){this.reset();}
  reset(){this.base=null;this.raw=null;this.yaw=0;this.pitch=0;this.roll=0;this.last=0;}
  sample(a,b,g,now,screenAngle=0){
    if(![a,b,g].every(Number.isFinite))return false;
    this.raw={a,b,g};this.last=now;
    if(!this.base)this.base={a,b,g};
    const rotation=screenAngle*Math.PI/180;
    const beta=angleDifference(b,this.base.b),gamma=angleDifference(g,this.base.g);
    this.yaw=-angleDifference(a,this.base.a)*Math.PI/180||0;
    this.pitch=(beta*Math.cos(rotation)-gamma*Math.sin(rotation))*Math.PI/180;
    this.roll=(gamma*Math.cos(rotation)+beta*Math.sin(rotation))*Math.PI/180;
    return true;
  }
  recenter(){this.base=this.raw?{...this.raw}:null;this.yaw=this.pitch=this.roll=0;}
  active(now){return !!this.raw&&now-this.last<1800;}
}
// Game8's short select / held ray locomotion, with bounded, slower speeds.
export function movementFromRay(x,y,speed=1){
  const axis=(v,dead,range)=>Math.abs(v)>dead?Math.sign(v)*clamp((Math.abs(v)-dead)/range,0,1):0;
  return {turn:axis(x,.10,.35)*.85,walk:axis(y,.09,.28)*clamp(speed,.25,1.8)};
}
export class Gesture {
  constructor(){this.cancel();}
  begin(now,position=null){if(this.down)return;this.down=true;this.at=now;this.origin=position?{...position}:null;this.moved=false;}
  update(now,position){if(this.down&&position&&this.origin&&distance(position,this.origin)>.035)this.moved=true;return this.down&&(now-this.at>=240||this.moved);}
  end(now){const tap=this.down&&!this.moved&&now-this.at<240;this.cancel();return tap;}
  cancel(){this.down=false;this.at=0;this.origin=null;this.moved=false;}
}
export const DEFAULTS={speed:.75,sensitivity:1,sound:true,scene:'campaign',outfit:'classic',upgrades:{rope:0,heart:0},tokens:0,xp:0,best:0,round:1,scenery:[],layouts:[]};
export function sanitizeProfile(raw={}){
  const n=(v,def,min,max)=>Number.isFinite(v)?clamp(v,min,max):def;
  return {...DEFAULTS,speed:n(raw.speed,.75,.25,1.8),sensitivity:n(raw.sensitivity,1,.4,1.8),sound:raw.sound!==false,
    scene:['campaign','sunset','moon','mesa','fiesta','winter'].includes(raw.scene)?raw.scene:'campaign',outfit:['classic','jade','gold'].includes(raw.outfit)?raw.outfit:'classic',
    tokens:Math.floor(n(raw.tokens,0,0,1e7)),xp:Math.floor(n(raw.xp,0,0,1e9)),best:Math.floor(n(raw.best,0,0,1e9)),round:Math.floor(n(raw.round,1,1,99)),
    scenery:cleanScenery(raw.scenery),layouts:Array.isArray(raw.layouts)?raw.layouts.slice(0,100).filter(x=>x&&typeof x.name==='string').map(x=>({name:x.name.slice(0,40),items:cleanScenery(x.items)})):[],
    upgrades:{rope:Math.floor(n(raw.upgrades?.rope,0,0,3)),heart:Math.floor(n(raw.upgrades?.heart,0,0,3))}};
}
export function cleanScenery(items){return Array.isArray(items)?items.slice(0,80).filter(x=>x&&['cactus','crate','tree','lantern'].includes(x.type)&&Number.isFinite(x.x)&&Number.isFinite(x.z)&&Math.abs(x.x)<15&&Math.abs(x.z)<15).map(x=>({type:x.type,x:x.x,z:x.z})):[];}
export function buyUpgrade(profile,id){
  if(!['rope','heart'].includes(id)||profile.upgrades[id]>=3)return false;
  const cost=10+profile.upgrades[id]*10;if(profile.tokens<cost)return false;
  profile.tokens-=cost;profile.upgrades[id]++;return true;
}
export function newRun(level=1){
  const tokens=tokenLayout(level);
  return {level,time:0,duration:240,status:'playing',phase:'meet',health:100,score:0,captures:0,dodges:0,tags:0,droneTime:0,deliveryDone:false,
    player:{x:0,y:1.6,z:3,yaw:0,pitch:-.12},chili:{x:0,z:-2.8,wait:4,stun:0,tagged:false,heading:0},tokens,npcs:[],projectiles:[],serial:0};
}
export function validateRun(v){
  if(!v||v.status!=='playing'||!['meet','rush'].includes(v.phase)||!v.player||!v.chili||!Array.isArray(v.tokens)||v.tokens.length!==tokenLayout(v.level).length)return null;
  const nums=[v.level,v.time,v.duration,v.health,v.score,v.tags,v.captures,v.dodges,v.serial,v.player.x,v.player.z,v.player.yaw,v.player.pitch,v.chili.x,v.chili.z,v.chili.wait,v.chili.stun,v.chili.heading];
  if(!nums.every(Number.isFinite)||v.level<1||v.level>5||v.time<0||v.time>300||v.health<=0||v.health>160||v.duration!==240||Math.abs(v.player.x)>18||Math.abs(v.player.z)>18||Math.abs(v.chili.x)>18||Math.abs(v.chili.z)>18)return null;
  if(v.tokens.some((t,i)=>t.id!=='token-'+i||t.kind!=='token'||![t.x,t.y,t.z].every(Number.isFinite)||Math.abs(t.x)>18||Math.abs(t.z)>18||!['ground','hooked','player','chili','cargo'].includes(t.owner)))return null;
  if(!Array.isArray(v.npcs)||v.npcs.length>6||v.npcs.some(n=>!n||!['outlaw','civilian'].includes(n.type)||!['wander','idle','alert','chase','combat','flee'].includes(n.state)||![n.x,n.z,n.hp,n.wait,n.alertTimer,n.attackTimer,n.repositionTimer,n.strafeDirection,n.phase,n.target?.x,n.target?.z].every(Number.isFinite)||Math.abs(n.x)>18||Math.abs(n.z)>18))return null;
  if(!Array.isArray(v.projectiles)||v.projectiles.length>40||v.projectiles.some(p=>!p||![p.x,p.y,p.z,p.vx,p.vy,p.vz,p.life,p.age].every(Number.isFinite)||!['taco','bandit'].includes(p.kind)))return null;
  const run=JSON.parse(JSON.stringify(v));for(const t of run.tokens)if(t.owner==='hooked')t.owner='ground';
  return run;
}
export class SaveStore {
  constructor(storage,log=()=>{}){this.storage=storage;this.log=log;this.profile=sanitizeProfile();this.run=null;this.available=!!storage;this.load();}
  load(){try{const value=JSON.parse(this.storage?.getItem('chili-production-alpha-1')??'null');if(value?.schema===1){this.profile=sanitizeProfile(value.profile);this.run=validateRun(value.run);}}catch(e){this.log('save-load-failed',{message:e.message});}}
  save(run){this.run=run?validateRun(run):null;try{if(!this.storage)throw Error('Storage unavailable');this.storage.setItem('chili-production-alpha-1',JSON.stringify({schema:1,profile:this.profile,run:this.run}));this.available=true;return true;}catch(e){this.available=false;this.log('save-write-failed',{message:e.message});return false;}}
}
