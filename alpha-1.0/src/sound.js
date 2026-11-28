export class Sound {
  unlock(){try{this.context??=new (window.AudioContext??window.webkitAudioContext)();this.context.resume().catch(()=>{});}catch{}}
  play(name,enabled=true){if(!enabled||this.context?.state!=='running')return;const a=this.context,o=a.createOscillator(),g=a.createGain();o.type=name==='hurt'?'sawtooth':'sine';const f={tag:650,collect:880,reel:320,throw:180,win:1040,hurt:100,miss:180}[name]??440;o.frequency.setValueAtTime(f,a.currentTime);o.frequency.exponentialRampToValueAtTime(f*(name==='hurt'?.5:1.3),a.currentTime+.12);g.gain.setValueAtTime(.055,a.currentTime);g.gain.exponentialRampToValueAtTime(.001,a.currentTime+.18);o.connect(g);g.connect(a.destination);o.start();o.stop(a.currentTime+.2);o.onended=()=>{o.disconnect();g.disconnect();};}
}
