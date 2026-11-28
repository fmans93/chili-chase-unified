import * as THREE from 'three';
import {Orientation,Gesture,movementFromRay,clamp} from './core.js';
export class Input {
  constructor({renderer,overlay,log,action,pause,notice}) {
    Object.assign(this,{renderer,overlay,log,action,pause,notice});this.orientation=new Orientation();this.gesture=new Gesture();this.keys=new Set();this.session=null;this.xrReady=false;this.xrOrigin=null;this.xrBase=null;this.source=null;this.manualYaw=0;this.manualPitch=0;this.dodge=0;this.duck=0;this.touchWalk=0;this.touchTurn=0;this.lastAction=-1000;this.mode='touch / keyboard';this.trackingLost=false;
    addEventListener('deviceorientation',e=>this.orientation.sample(e.alpha,e.beta,e.gamma,performance.now(),screen.orientation?.angle??0));
    screen.orientation?.addEventListener('change',()=>this.recenter());
    addEventListener('keydown',e=>{if(/INPUT|SELECT|TEXTAREA/.test(e.target.tagName)||e.target.tagName==='BUTTON'&&['Space','Enter'].includes(e.code))return;if(['Space','ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.code))e.preventDefault();this.keys.add(e.code);if(!e.repeat){if(e.code==='Space'||e.code==='Enter')this.trigger();if(e.code==='KeyL')action('lasso');if(e.code==='Escape')pause();if(e.code==='KeyR')this.recenter();}});
    addEventListener('keyup',e=>this.keys.delete(e.code));
    addEventListener('blur',()=>this.clear());
    renderer.domElement.addEventListener('pointerdown',e=>{if(e.button!==0)return;this.pointer={id:e.pointerId,x:e.clientX,y:e.clientY,lastX:e.clientX,lastY:e.clientY,at:performance.now(),moved:false};renderer.domElement.setPointerCapture(e.pointerId);});
    renderer.domElement.addEventListener('pointermove',e=>{const p=this.pointer;if(!p||p.id!==e.pointerId)return;const dx=e.clientX-p.lastX,dy=e.clientY-p.lastY;p.lastX=e.clientX;p.lastY=e.clientY;if(Math.hypot(e.clientX-p.x,e.clientY-p.y)>8)p.moved=true;this.manualYaw-=dx*.004;this.manualPitch=clamp(this.manualPitch-dy*.004,-1.1,1.1);});
    renderer.domElement.addEventListener('pointerup',e=>{if(this.pointer?.id===e.pointerId&&!this.pointer.moved&&performance.now()-this.pointer.at<300)this.trigger();this.pointer=null;});
    renderer.domElement.addEventListener('pointercancel',()=>this.pointer=null);
    this.probe=Promise.race([navigator.xr?.isSessionSupported('immersive-ar')??Promise.resolve(false),new Promise(r=>setTimeout(()=>r(false),2000))]).then(s=>{this.xrReady=!!s;this.log('xr-capability',{supported:!!s});}).catch(()=>{});
  }
  trigger(){const now=performance.now();if(now-this.lastAction<180)return;this.lastAction=now;this.action();}
  // Called directly by Play/Resume. Permission requests precede every await.
  enter(){
    this.clear();this.recenter();
    let permission=Promise.resolve('unrestricted');
    try{if(typeof DeviceOrientationEvent!=='undefined'&&typeof DeviceOrientationEvent.requestPermission==='function')permission=DeviceOrientationEvent.requestPermission();}catch(e){permission=Promise.reject(e);}
    permission.then(result=>{this.log('motion-permission',{result});if(result==='denied')this.notice('Motion permission declined. Touch and keyboard controls are ready.');}).catch(e=>{this.log('motion-unavailable',{message:e.message});this.notice('Motion is unavailable. Touch and keyboard controls are ready.');});
    if(this.xrReady&&!this.session&&!this.entering){
      this.entering=true;
      let request;
      try{request=navigator.xr.requestSession('immersive-ar',{requiredFeatures:['local','dom-overlay'],optionalFeatures:['local-floor','hand-tracking'],domOverlay:{root:this.overlay}});}catch(e){request=Promise.reject(e);}
      request.then(async session=>{
        this.session=session;this.xrBase=null;this.xrOrigin=null;this.renderer.xr.setReferenceSpaceType('local');
        session.addEventListener('selectstart',e=>{this.source=e.inputSource;this.gesture.begin(performance.now(),this.handPosition);});
        session.addEventListener('selectend',()=>{if(this.gesture.end(performance.now()))this.trigger();});
        session.addEventListener('inputsourceschange',()=>{this.gesture.cancel();this.source=null;});
        session.addEventListener('end',()=>{this.session=null;this.source=null;this.xrBase=null;this.clear();this.pause(true);this.log('xr-ended');});
        session.addEventListener('visibilitychange',()=>{if(session.visibilityState!=='visible'){this.clear();this.pause(true);}});
        await this.renderer.xr.setSession(session);this.log('xr-started',{overlay:session.domOverlayState?.type});
      }).catch(e=>{this.session?.end().catch(()=>{});this.session=null;this.log('xr-unavailable',{message:e.message});this.notice('Spatial mode unavailable. The game continues with available controls.');}).finally(()=>this.entering=false);
    }
  }
  clear(){this.keys.clear();this.gesture.cancel();this.touchWalk=this.touchTurn=this.dodge=this.duck=0;this.pointer=null;}
  recenter(){this.orientation.recenter();this.manualYaw=this.manualPitch=0;this.xrBase=null;this.log('recenter');}
  update(dt,frame,profile){
    let walk=(this.keys.has('KeyW')?1:0)-(this.keys.has('KeyS')?1:0)+this.touchWalk;
    const strafe=(this.keys.has('KeyD')?1:0)-(this.keys.has('KeyA')?1:0);
    this.manualYaw+=((this.keys.has('ArrowLeft')?1:0)-(this.keys.has('ArrowRight')?1:0)-this.touchTurn)*dt*1.1;
    this.manualPitch=clamp(this.manualPitch+((this.keys.has('ArrowUp')?1:0)-(this.keys.has('ArrowDown')?1:0))*dt*.85,-1.1,1.1);
    let yaw=this.manualYaw,pitch=this.manualPitch,roll=0,pose=null,position=null;
    const now=performance.now();
    if(frame&&this.session){
      pose=frame.getViewerPose(this.renderer.xr.getReferenceSpace());
      if(pose){const t=pose.transform;const q=new THREE.Quaternion(t.orientation.x,t.orientation.y,t.orientation.z,t.orientation.w);const e=new THREE.Euler().setFromQuaternion(q,'YXZ');
        if(!this.xrBase)this.xrBase={x:t.position.x,y:t.position.y,z:t.position.z,yaw:e.y,pitch:e.x,roll:e.z};
        this.xrOrigin={x:t.position.x,y:t.position.y,z:t.position.z};yaw+=e.y-this.xrBase.yaw;pitch+=e.x-this.xrBase.pitch;roll=e.z-this.xrBase.roll;
        if(!pose.emulatedPosition)position={x:t.position.x-this.xrBase.x,y:t.position.y-this.xrBase.y,z:t.position.z-this.xrBase.z};
        this.mode=position?'XR positional':'XR rotation';
      }else {this.mode='XR tracking lost';if(!this.trackingLost){this.trackingLost=true;this.pause(true);this.notice('Tracking paused. Resume when the view is stable.');}return {walk:0,strafe:0,yaw,pitch,roll,offset:{x:0,y:0,z:0},pose:null};}
      this.trackingLost=false;
      const source=this.source??this.session.inputSources[0];
      const ray=source&&frame.getPose(source.targetRaySpace,this.renderer.xr.getReferenceSpace());
      this.handPosition=ray?{...ray.transform.position}:null;
      if(ray&&this.gesture.update(now,this.handPosition)){
        const q=ray.transform.orientation,d=new THREE.Vector3(0,0,-1).applyQuaternion(new THREE.Quaternion(q.x,q.y,q.z,q.w));
        // Relative to head, so turning the head does not propel the player.
        d.applyAxisAngle(new THREE.Vector3(0,1,0),-yaw);
        const movement=movementFromRay(d.x,d.y,profile.speed);walk+=movement.walk/profile.speed;this.manualYaw-=movement.turn*dt;
        if(this.gesture.origin&&this.handPosition){const delta=this.handPosition.z-this.gesture.origin.z;if(Math.abs(delta)>.035)walk=clamp(delta/.18);}
      }
    }else if(this.orientation.active(now)){
      yaw+=this.orientation.yaw*profile.sensitivity;pitch+=this.orientation.pitch*profile.sensitivity;roll=this.orientation.roll;this.mode='motion rotation';
    }else this.mode='touch / keyboard';
    // Rotation cannot measure translation. Tilt produces an explicit virtual sidestep.
    const lean=position?0:clamp(-roll/.38)*.75;
    const duck=position?0:-clamp((-pitch-.20)/.38,0,1)*.65;
    const sidestep=((this.keys.has('KeyE')?1:0)-(this.keys.has('KeyQ')?1:0)+this.dodge)*.85;
    return {walk:clamp(walk),strafe,yaw,pitch:clamp(pitch,-1.15,1.15),roll,pose,
      offset:{x:(position?.x??0)+(lean+sidestep)*Math.cos(yaw),y:(position?.y??duck)-((this.keys.has('KeyX')||this.duck)? .65:0),z:(position?.z??0)-(lean+sidestep)*Math.sin(yaw)}};
  }
}
