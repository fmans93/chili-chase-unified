import {VERSION} from './core.js';
export class Diagnostics {
  constructor(){this.events=[];this.fps=0;this.frames=0;this.last=performance.now();this.storage=null;try{this.storage=localStorage;}catch{}this.log('boot',{version:VERSION,secure:globalThis.isSecureContext,protocol:location.protocol});
    addEventListener('error',e=>this.log('error',{message:e.message,file:e.filename,line:e.lineno}));
    addEventListener('unhandledrejection',e=>this.log('rejection',{message:String(e.reason?.message??e.reason)}));}
  log(type,data={}){this.events.push({at:new Date().toISOString(),type,...data});this.events=this.events.slice(-500);}
  frame(now){this.frames++;if(now-this.last>1000){this.fps=Math.round(this.frames*1000/(now-this.last));this.frames=0;this.last=now;}}
  snapshot(extra={}){return {version:VERSION,at:new Date().toISOString(),platform:navigator.userAgent,secure:globalThis.isSecureContext,fps:this.fps,...extra,events:this.events};}
  persist(extra={}){try{this.storage?.setItem('chili-alpha-diagnostics',JSON.stringify(this.snapshot(extra)));}catch{}}
  export(extra={}){const a=document.createElement('a'),url=URL.createObjectURL(new Blob([JSON.stringify(this.snapshot(extra),null,2)],{type:'application/json'}));a.href=url;a.download='chili-chase-diagnostics-'+Date.now()+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),2000);}
}
