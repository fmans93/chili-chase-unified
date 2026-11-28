export const CHAPTERS=[
  {title:'The missing salsa',place:'Plaza del Sol',story:'Chili has raided the fiesta pantry. Tag him, find the ten stolen tokens around the plaza, and bring the celebration back.',theme:'sunset',pepper:'classic',goal:10,total:10,speed:.7,attack:5.5,drone:false},
  {title:'Special delivery',place:'Mercado de Colores',story:'The market needs supplies. A courier drone carries the last three tokens. Follow its delivery and catch Chili before he steals them.',theme:'fiesta',pepper:'jade',goal:12,total:12,speed:.85,attack:5,drone:true},
  {title:'The agave trail',place:'Valle del Agave',story:'Chili slipped into the fields. Search the agave rows, recover his stash, and protect the courier’s next delivery.',theme:'mesa',pepper:'gold',goal:14,total:14,speed:1,attack:4.5,drone:true},
  {title:'Noche de fiesta',place:'Plaza de la Luna',story:'Lanterns are lit, the bandits are out, and Chili is faster than ever. Collect the festival tokens before the music ends.',theme:'moon',pepper:'classic',goal:16,total:16,speed:1.1,attack:4.2,drone:true},
  {title:'The grand return',place:'Gran Fiesta',story:'One last delivery. One very determined pepper. Return every token and lasso Chili to complete the fiesta.',theme:'fiesta',pepper:'gold',goal:18,total:18,speed:1.2,attack:3.8,drone:true,capture:true}
];
export const THEMES={
  sunset:{label:'Plaza del Sol',sky:0xeab17d,fog:0xe0b690,ground:0xb87951,wall:0xd66d4e,accent:0x237c79,light:0xffd2a2},
  fiesta:{label:'Cinco de Mayo',sky:0x86c9d4,fog:0xa9d4ca,ground:0xc29b6c,wall:0xe8b655,accent:0xe24868,light:0xffefc0},
  mesa:{label:'Agave sunset',sky:0xd88774,fog:0xd59b82,ground:0xad7055,wall:0xc57e53,accent:0x447d6c,light:0xffc193},
  moon:{label:'Noche de fiesta',sky:0x172441,fog:0x25344b,ground:0x69546c,wall:0x9b6677,accent:0xe8a95d,light:0xa9c6ff},
  winter:{label:'Navidad',sky:0x7b9fae,fog:0xabbfc7,ground:0xdde4de,wall:0xb65b54,accent:0x2f7359,light:0xe0f0ff}
};
export function levelSpec(level){return CHAPTERS[Math.min(4,Math.max(0,level-1))];}
export function tokenLayout(level){const spec=levelSpec(level);return Array.from({length:spec.total},(_,i)=>{
  // Wide, traversable lanes. Some tokens deliberately sit outside the starting view/range.
  const points=[[0,-1.8],[-4,-2],[4,-3],[-8,-5],[8,-6],[-11,2],[11,1],[-5,8],[6,10],[0,-11],[-10,-10],[10,-11],[-12,8],[12,8],[-3,13],[3,13],[-13,-2],[13,-3]];
  const [x,z]=points[i];return {id:'token-'+i,kind:'token',x,z,y:.44,owner:spec.drone&&i>=spec.total-3?'cargo':'ground',hitRadius:.34};});}
