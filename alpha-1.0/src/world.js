import * as THREE from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {THEMES} from './campaign.js';
import {createNPCSystem} from './reused/game7.js';
import {clamp,flatDistance} from './core.js';
export class World {
  constructor(canvas,log){
    this.log=log;this.scene=new THREE.Scene();this.renderer=new THREE.WebGLRenderer({canvas,antialias:true,powerPreference:'high-performance'});this.renderer.setPixelRatio(Math.min(1.5,devicePixelRatio));this.renderer.setSize(innerWidth,innerHeight);this.renderer.xr.enabled=true;this.renderer.outputColorSpace=THREE.SRGBColorSpace;this.renderer.toneMapping=THREE.ACESFilmicToneMapping;this.renderer.toneMappingExposure=1.2;
    this.camera=new THREE.PerspectiveCamera(65,innerWidth/innerHeight,.05,100);this.rig=new THREE.Group();this.rig.add(this.camera);this.scene.add(this.rig);
    this.hemi=new THREE.HemisphereLight(0xffe8ce,0x444454,2.6);this.sun=new THREE.DirectionalLight(0xffce9d,3.2);this.sun.position.set(-10,20,10);this.scene.add(this.hemi,this.sun);
    this.environment=new THREE.Group();this.scene.add(this.environment);this.tokenMeshes=new Map();this.projectiles=new Map();this.npcs=[];this.obstacles=[];this.time=0;
    this.npcSystem=createNPCSystem({getPlayerPosition:()=>new THREE.Vector3(this.eye.x,this.eye.y,this.eye.z),enemyShoot:n=>this.onShot?.(n),randomGroundPoint:()=>new THREE.Vector3((Math.random()-.5)*23,0,(Math.random()-.5)*23)});
    this.eye={x:0,y:1.6,z:3};this.targetRing=new THREE.Mesh(new THREE.TorusGeometry(.65,.018,6,40),new THREE.MeshBasicMaterial({color:0xffd576}));this.scene.add(this.targetRing);this.targetRing.visible=false;
    this.ropeGeo=new THREE.BufferGeometry();this.ropePositions=new Float32Array(33*3);this.ropeGeo.setAttribute('position',new THREE.BufferAttribute(this.ropePositions,3));this.rope=new THREE.Line(this.ropeGeo,new THREE.LineBasicMaterial({color:0xffdc93}));this.rope.frustumCulled=false;this.scene.add(this.rope);this.rope.visible=false;
    addEventListener('resize',()=>{this.camera.aspect=innerWidth/innerHeight;this.camera.updateProjectionMatrix();if(!this.renderer.xr.isPresenting)this.renderer.setSize(innerWidth,innerHeight);});
    canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();this.log('webgl-context-lost');this.onContextLost?.();});
    this.makeChiliFallback();this.makeDrone();
  }
  mesh(geo,color,x=0,y=0,z=0,parent=this.environment){const m=new THREE.Mesh(geo,new THREE.MeshStandardMaterial({color,roughness:.85}));m.position.set(x,y,z);parent.add(m);return m;}
  makeChiliFallback(){this.chili=new THREE.Group();this.scene.add(this.chili);const body=this.mesh(new THREE.CapsuleGeometry(.30,.65,5,12),0xdf4734,0,.75,0,this.chili);body.rotation.z=-.2;this.mesh(new THREE.CylinderGeometry(.045,.08,.27,6),0x3c8a44,.12,1.39,0,this.chili);this.modelStatus='fallback';}
  async load(){
    const decode=id=>{const s=document.getElementById(id)?.textContent.trim();if(!s)return null;const binary=atob(s),arr=new Uint8Array(binary.length);for(let i=0;i<binary.length;i++)arr[i]=binary.charCodeAt(i);return arr.buffer;};
    const loader=new GLTFLoader();
    const load=async(file,id)=>{const bytes=decode(id);return bytes?loader.parseAsync(bytes,''):loader.loadAsync('./assets/'+file);};
    try {const gltf=await load('chili.glb','chili-model');this.chili.clear();const model=gltf.scene;const box=new THREE.Box3().setFromObject(model),size=box.getSize(new THREE.Vector3()),center=box.getCenter(new THREE.Vector3());const scale=1.5/size.y;model.scale.setScalar(scale);model.position.set(-center.x*scale,-box.min.y*scale,-center.z*scale);this.chili.add(model);this.mixer=new THREE.AnimationMixer(model);this.clips=new Map(gltf.animations.map(a=>[a.name.toLowerCase(),this.mixer.clipAction(a)]));this.animate('idle');this.modelStatus='original GLB';this.log('model-loaded',{clips:gltf.animations.map(a=>a.name),height:size.y});}catch(e){this.log('model-failed',{message:e.message});}
    try{const gltf=await load('token.glb','token-model');this.tokenTemplate=gltf.scene;const box=new THREE.Box3().setFromObject(this.tokenTemplate),size=box.getSize(new THREE.Vector3()),center=box.getCenter(new THREE.Vector3());const s=.45/Math.max(size.x,size.y,size.z);this.tokenTemplate.scale.setScalar(s);this.tokenTemplate.position.copy(center.multiplyScalar(-s));this.log('token-model-loaded');}catch(e){this.log('token-model-failed',{message:e.message});}
  }
  animate(name){const next=this.clips?.get(name);if(!next||next===this.animation)return;next.reset().fadeIn(.18).play();this.animation?.fadeOut(.18);this.animation=next;}
  setTheme(name,scenery=[]){
    this.theme=name;const p=THEMES[name]??THEMES.sunset;this.scene.background=new THREE.Color(p.sky);this.scene.fog=new THREE.Fog(p.fog,24,65);this.sun.color.set(p.light);
    const geometries=new Set(),materials=new Set();this.environment.traverse(o=>{if(o.isMesh){geometries.add(o.geometry);materials.add(o.material);}});this.environment.clear();for(const g of geometries)g.dispose();for(const m of materials)m.dispose();this.obstacles=[];
    const floor=this.mesh(new THREE.PlaneGeometry(80,80),p.ground);floor.rotation.x=-Math.PI/2;
    const stones=new THREE.GridHelper(34,34,0xc9a682,0xc69c7b);stones.position.y=.005;stones.material.transparent=true;stones.material.opacity=.18;this.environment.add(stones);
    // Perimeter streets remain open; buildings provide recognizable landmarks.
    for(let i=0;i<12;i++){const side=i%4,k=Math.floor(i/4)-1;let x=side<2?(side===0?-18:18):k*10,z=side<2?k*10:(side===2?-18:18);const h=3+(i%3)*.9;const color=new THREE.Color(p.wall).offsetHSL(i*.02,0,(i%2)*.06);
      this.mesh(new THREE.BoxGeometry(7,h,5),color,x,h/2,z);this.mesh(new THREE.BoxGeometry(7.5,.24,5.5),p.accent,x,h,z);this.obstacles.push({x,z,r:3.7});
      for(let w=-1;w<=1;w++){this.mesh(new THREE.BoxGeometry(.8,1.1,.08),0x29454d,x+w*1.7,h*.57,z+(side===2?2.56:-2.56));}
    }
    for(let i=0;i<5;i++){const x=(i-2)*6;for(let j=0;j<8;j++){const z=-8+j*2.2;const flag=this.mesh(new THREE.PlaneGeometry(1.3,.8),[0xe95760,0xf2b94c,0x278e86,0x8a61a8][(i+j)%4],x,4-Math.sin(j/7*Math.PI)*.6,z);flag.rotation.y=Math.PI/2;flag.material.side=THREE.DoubleSide;}}
    for(let i=0;i<18;i++){const a=i*2.4;this.prop('cactus',Math.sin(a)*15,Math.cos(a)*15,p);}
    // Stalls sit between token lanes. They block bodies, targeting and projectiles.
    for(const [x,z] of [[-6,2],[6,4],[-6,-8],[6,-9]]){this.mesh(new THREE.BoxGeometry(2,1,1.4),p.wall,x,.5,z);this.mesh(new THREE.BoxGeometry(2.7,.14,2),p.accent,x,2.2,z);for(const dx of [-1,1])this.mesh(new THREE.CylinderGeometry(.055,.055,2.2,6),0x704a35,x+dx,1.1,z);this.obstacles.push({x,z,r:1.2});}
    for(const item of scenery)this.prop(item.type,item.x,item.z,p);
    if(name==='winter')for(const [x,z]of [[-10,5],[10,-5],[0,-14]])this.prop('tree',x,z,p);
    this.scenery=scenery;
  }
  prop(type,x,z,p=THEMES.sunset){
    if(type==='crate'){this.mesh(new THREE.BoxGeometry(.8,.8,.8),0x9e633d,x,.4,z);this.obstacles.push({x,z,r:.58});}
    if(type==='cactus'){this.mesh(new THREE.CapsuleGeometry(.15,1.2,4,6),0x397d65,x,.75,z);const arm=this.mesh(new THREE.CapsuleGeometry(.1,.42,3,6),0x397d65,x+.25,1,z);arm.rotation.z=1.1;}
    if(type==='tree'){this.mesh(new THREE.CylinderGeometry(.12,.17,.6,6),0x745239,x,.3,z);for(let i=0;i<3;i++)this.mesh(new THREE.ConeGeometry(.8-i*.18,1.2,7),i===2?0x38856a:0x23684d,x,.9+i*.55,z);this.mesh(new THREE.OctahedronGeometry(.18),0xffce64,x,2.7,z);}
    if(type==='lantern'){this.mesh(new THREE.CylinderGeometry(.04,.04,2.4,6),0x423a43,x,1.2,z);const lantern=this.mesh(new THREE.SphereGeometry(.19,8,6),0xffd490,x,2.45,z);lantern.material.emissive.set(0xffb63b);lantern.material.emissiveIntensity=1.5;}
  }
  makeDrone(){this.drone=new THREE.Group();this.scene.add(this.drone);this.mesh(new THREE.BoxGeometry(.6,.16,.38),0xf3d9a7,0,0,0,this.drone);this.rotors=[];for(const x of [-.48,.48])for(const z of [-.35,.35]){const rotor=this.mesh(new THREE.BoxGeometry(.55,.025,.08),0x3c494e,x,.1,z,this.drone);this.rotors.push(rotor);}this.cargo=this.mesh(new THREE.BoxGeometry(.4,.36,.4),0xdc8c4e,0,-.4,0,this.drone);this.drone.visible=false;}
  blocked(x,z,r=.32){return Math.abs(x)>15.3||Math.abs(z)>15.3||this.obstacles.some(o=>Math.hypot(x-o.x,z-o.z)<o.r+r);}
  move(body,dx,dz,r=.32){if(!this.blocked(body.x+dx,body.z,r))body.x+=dx;if(!this.blocked(body.x,body.z+dz,r))body.z+=dz;}
  clear(a,b){const len=flatDistance(a,b);for(let d=.2;d<len;d+=.2){const t=d/len;if(this.obstacles.some(o=>Math.hypot(a.x+(b.x-a.x)*t-o.x,a.z+(b.z-a.z)*t-o.z)<o.r))return false;}return true;}
  spawnNPCs(saved=[]){
    for(const n of this.npcs){n.traverse(o=>{o.geometry?.dispose();if(o.material)o.material.dispose();});n.removeFromParent();}this.npcs=[];
    for(let i=0;i<6;i++){const s=saved[i];const type=s?.type??(i<3?'civilian':'outlaw');const model=this.npcSystem.createHuman(type),n=new THREE.Group();n.add(model);n.position.set(s?.x??[-3,7,-9,10,-11,8][i],0,s?.z??[-5,-3,5,-8,-9,9][i]);
      n.userData={type,model,speed:type==='civilian'?.43:.50,health:s?.hp??100,state:s?.state??'wander',target:new THREE.Vector3(s?.target?.x??(i-3)*3,0,s?.target?.z??-i),wait:s?.wait??0,alertTimer:s?.alertTimer??0,attackTimer:s?.attackTimer??(4+i),strafeDirection:s?.strafeDirection??1,repositionTimer:s?.repositionTimer??2,phase:s?.phase??i*2,dead:s?.dead??false,stun:0};n.visible=!n.userData.dead;this.scene.add(n);this.npcs.push(n);
    }
  }
  serializeNPCs(){return this.npcs.map(n=>({x:n.position.x,z:n.position.z,type:n.userData.type,hp:n.userData.health,state:n.userData.state,target:{x:n.userData.target.x,z:n.userData.target.z},wait:n.userData.wait,alertTimer:n.userData.alertTimer,attackTimer:n.userData.attackTimer,repositionTimer:n.userData.repositionTimer,strafeDirection:n.userData.strafeDirection,phase:n.userData.phase,dead:n.userData.dead}));}
  updateNPCs(dt,time){for(const n of this.npcs){const before=n.position.clone();if(n.userData.stun>0){n.userData.stun-=dt;continue;}this.npcSystem.updateNPC(n,dt,time*1000);if(this.blocked(n.position.x,n.position.z,.35)){n.position.copy(before);n.userData.target.set(-before.z,0,before.x);n.userData.state='wander';}}}
  sync(run,dt){
    this.time+=dt;this.chili.position.set(run.chili.x,0,run.chili.z);this.chili.rotation.y=run.chili.heading;
    this.animate(run.chili.stun>0?'idle':run.chili.wait<.65?'attack':run.phase==='meet'?'idle':'run');this.mixer?.update(dt);
    for(const t of run.tokens){let mesh=this.tokenMeshes.get(t.id);if(!mesh){mesh=new THREE.Group();if(this.tokenTemplate)mesh.add(this.tokenTemplate.clone(true));else this.mesh(new THREE.TorusGeometry(.19,.07,5,18),0xffcf60,0,0,0,mesh);this.scene.add(mesh);this.tokenMeshes.set(t.id,mesh);}mesh.visible=t.owner==='ground'||t.owner==='hooked';mesh.position.set(t.x,t.y+Math.sin(this.time*2+t.x)*.06,t.z);mesh.rotation.y=this.time*.8;}
    for(const [id,mesh]of this.tokenMeshes)if(!run.tokens.some(t=>t.id===id))mesh.visible=false;
    const ids=new Set();for(const p of run.projectiles){ids.add(p.id);let mesh=this.projectiles.get(p.id);if(!mesh){mesh=new THREE.Group();const shell=this.mesh(new THREE.SphereGeometry(.19,10,6,0,Math.PI),0xffc24c,0,0,0,mesh);shell.scale.y=.55;this.mesh(new THREE.BoxGeometry(.25,.055,.08),0x61a341,0,.05,0,mesh);this.scene.add(mesh);this.projectiles.set(p.id,mesh);}mesh.position.set(p.x,p.y,p.z);mesh.rotation.set(p.age*5,0,p.age*3);}
    for(const [id,mesh]of this.projectiles)if(!ids.has(id)){mesh.traverse(o=>{o.geometry?.dispose();o.material?.dispose();});mesh.removeFromParent();this.projectiles.delete(id);}
    const t=run.droneTime??0;this.drone.visible=t>0&&t<22;
    if(this.drone.visible){const x=t<8?-22+t*2:t<14?-6:-6+(t-14)*3;this.drone.position.set(x,4.7+Math.sin(t)*.1,-10);this.cargo.visible=t<12;for(const r of this.rotors)r.rotation.y+=dt*50;}
  }
  drawRope(s){this.rope.visible=s.state!=='READY';if(!this.rope.visible)return;for(let i=0;i<=32;i++){const t=i/32;this.ropePositions[i*3]=s.origin.x+(s.tip.x-s.origin.x)*t;this.ropePositions[i*3+1]=s.origin.y+(s.tip.y-s.origin.y)*t-Math.sin(Math.PI*t)*.18;this.ropePositions[i*3+2]=s.origin.z+(s.tip.z-s.origin.z)*t;}this.ropeGeo.attributes.position.needsUpdate=true;this.rope.material.color.set(s.band==='high'?0xf16159:s.band==='low'?0xc6b18d:0xffdb87);}
  look(eye,yaw,pitch,input){
    this.eye=eye;
    if(this.renderer.xr.isPresenting&&input.xrOrigin){const angle=input.manualYaw-(input.xrBase?.yaw??0);const raw=new THREE.Vector3(input.xrOrigin.x,input.xrOrigin.y,input.xrOrigin.z).applyAxisAngle(new THREE.Vector3(0,1,0),angle);this.rig.position.set(eye.x-raw.x,eye.y-raw.y,eye.z-raw.z);this.rig.rotation.set(0,angle,0);}
    else {this.rig.position.set(0,0,0);this.rig.rotation.set(0,0,0);this.camera.position.set(eye.x,eye.y,eye.z);this.camera.rotation.set(pitch,yaw,0,'YXZ');}
  }
  render(){this.renderer.render(this.scene,this.camera);}
}
