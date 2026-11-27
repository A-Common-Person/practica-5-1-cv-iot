import {settings} from './config.js';
const vector = (a,b) => [b.x-a.x,b.y-a.y,b.z-a.z];
const length = (a,b) => Math.hypot(...vector(a,b));
function angle(a,b,c) {
  const u=vector(b,a), v=vector(b,c);
  const cos=u.reduce((sum,x,i)=>sum+x*v[i],0)/(Math.hypot(...u)*Math.hypot(...v));
  return Math.acos(Math.max(-1,Math.min(1,cos)))*180/Math.PI;
}
export function geometry(p) {
  if (p?.length!==21 || !p.every(a=>a && [a.x,a.y,a.z].every(Number.isFinite))) return null;
  const scale=length(p[0],p[9]);
  if(scale<0.001) return null;
  const fingers=[5,9,13,17].map(i=>angle(p[i],p[i+1],p[i+3]));
  if (!fingers.every(Number.isFinite)) return null;
  return {
    x:(p[0].x-p[9].x)/scale, z:(p[0].z-p[9].z)/scale,
    fingers, pinch:length(p[4],p[8])/scale, thumb:length(p[4],p[5])/scale
  };
}
export function classify(g,role,center,previous=0,cfg=settings) {
  if (!g) return null;
  const shape=g.fingers.map(a=>a>150?'1':a<120?'0':'?').join('');
  if(shape==='0000') return 0;
  if(role==='tools') {
    if(g.pinch<cfg.pinch && shape.slice(1)==='111') return 13;
    return ({1000:5,1100:6,1110:12,1111:g.thumb>0.6?15:null})[shape]??null;
  }
  if(shape!=='1111' || !center) return null;
  const dx=g.x-center.x, dz=g.z-center.z;
  const right=dx>([3,11].includes(previous)?cfg.release:cfg.tilt);
  const left=-dx>([4,10].includes(previous)?cfg.release:cfg.tilt);
  const forward=dz>([1,10,11].includes(previous)?cfg.release:cfg.tilt);
  const back=-dz>(previous===2?cfg.release:cfg.tilt);
  if(back && (left||right)) return null;
  if(forward) return left?10:right?11:1;
  return back?2:left?4:right?3:0;
}
// mode selects the function of a single visible hand. Auto uses anatomical sides.
export function interpret(hands,mode,center,previous) {
  if(!hands.length || new Set(hands.map(h=>h.side)).size!==hands.length) return null;
  if(hands.length===2 && hands.every(h=>h.g?.fingers.every(a=>a<120))) return 9;
  if(mode!=='auto' && hands.length!==1) return null;
  const candidates=hands.map(h=>classify(h.g,mode==='auto'?(h.side==='Left'?'drive':'tools'):mode,center,previous));
  if(candidates.includes(null)) return null;
  const active=candidates.filter(Boolean);
  return active.length>1?null:active[0]??0;
}
