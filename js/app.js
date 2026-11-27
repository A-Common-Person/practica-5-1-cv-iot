import {names} from './config.js';
import {geometry,interpret} from './gesture-engine.js';
import {controller} from './command-controller.js';
import {openCamera,closeCamera} from './camera.js';
import {createTracker,track} from './hand-tracker.js';
import {el,draw,guide,log} from './ui.js';
import {inspectContract} from './api-client.js';
import {observe} from './ws-client.js';
const video=el('video'),canvas=el('canvas'), mode=el('mode');
let model,cancelLoop,center,lastHands=[],owner,lastFrame=0,socket,starting=false,generation=0;
const control=controller((code,reason)=>{
  el('order').textContent=names.get(code)+' · '+code;
  log(names.get(code)+' · '+reason);
});
function status(){el('state').textContent=control.iniciado?'Local activo':'Desarmado';}
function stop(reason){control.detener(reason);owner=null;status();}
function ready(){
  el('start').disabled=!cancelLoop || (mode.value!=='tools' && !center);
}
function frame(result,now){
  lastFrame=performance.now();
  if(canvas.width!==video.videoWidth||canvas.height!==video.videoHeight){
    canvas.width=video.videoWidth;canvas.height=video.videoHeight;
    video.parentElement.style.aspectRatio=canvas.width+'/'+canvas.height;
  }
  lastHands=result.landmarks.map((points,i)=>{
    let side=result.handedness[i]?.[0]?.categoryName;
    if(!el('swap').checked) side=side==='Left'?'Right':'Left';
    const metric=result.worldLandmarks?.[i]??points.map(p=>({...p,y:p.y*canvas.height/canvas.width}));
    return {points,side,g:geometry(metric)};
  });
  draw(canvas,lastHands);el('count').textContent=lastHands.length+(lastHands.length===1?' mano':' manos');
  let code=interpret(lastHands,mode.value,center,control.activo);
  if(owner && !lastHands.some(h=>h.side===owner) && code!==9) code=null;
  el('candidate').textContent=code===0?'Neutral':code===null?'Sin gesto definido':names.get(code);
  control.actualizar(code,now);
  if(control.activo && code===control.activo) owner=mode.value==='auto'?([1,2,3,4,10,11].includes(control.activo)?'Left':'Right'):lastHands[0]?.side;
  if(!control.activo) owner=null;
  status();
}
function close(reason){
  generation++;stop(reason);cancelLoop?.();cancelLoop=null;model?.close();model=null;closeCamera(video);
  lastHands=[];center=null;el('placeholder').hidden=false;draw(canvas,[]);
  el('count').textContent='0 manos';el('candidate').textContent='—';
  el('close').disabled=true;el('open').disabled=starting;el('calibrate').disabled=true;ready();
  el('help').textContent=reason;
}
function fail(error){close(error.message);log(error.message);}
el('open').onclick=async()=>{
  starting=true;const ticket=++generation;el('open').disabled=true;el('close').disabled=false;
  el('help').textContent='Preparando el detector y la cámara…';
  try{
    const detector=await createTracker();
    if(ticket!==generation){detector.close();return;}
    model=detector;
    const stream=await openCamera(video);
    if(ticket!==generation){closeCamera(video);return;}
    stream.getVideoTracks()[0].onended=()=>close('Cámara desconectada');
    el('placeholder').hidden=true;el('calibrate').disabled=false;lastFrame=performance.now();
    cancelLoop=track(video,model,frame,fail);ready();instructions();
  }catch(e){if(ticket===generation)fail(e);}
  finally{starting=false;el('open').disabled=Boolean(cancelLoop);}
};
function instructions(){el('help').textContent=mode.value==='tools'?'Activa la simulación y muestra un puño durante un instante para empezar.':'Muestra la palma vertical y abierta, con los dedos hacia arriba, y pulsa Calibrar centro.';}
el('close').onclick=()=>close('Cámara cerrada');
el('calibrate').onclick=()=>{
  stop('Calibración');
  const hand=mode.value==='auto'?lastHands.find(h=>h.side==='Left'):lastHands.length===1?lastHands[0]:null;
  if(!hand?.g?.fingers.every(a=>a>150)){el('help').textContent='Para calibrar, muestra una palma abierta de conducción.';return;}
  center={x:hand.g.x,z:hand.g.z};ready();el('help').textContent='Centro calibrado. Activa la simulación y mantén la postura neutral un instante.';log('Centro calibrado');
};
function change(){stop('Cambio de configuración');center=null;guide(mode.value);ready();if(cancelLoop)instructions();}
mode.onchange=el('swap').onchange=change;
el('start').onclick=()=>{control.iniciar();owner=null;status();log('Simulación iniciada. Esperando posición neutral');};
el('stop').onclick=()=>{stop('Botón DETENER');el('help').textContent='Desarmado. Pulsa Activar simulación para reanudar.';};
document.addEventListener('visibilitychange',()=>{if(document.hidden)close('Página oculta');});
window.addEventListener('pagehide',()=>{close('Sesión cerrada');socket?.close();});
setInterval(()=>{if(control.iniciado && performance.now()-lastFrame>200)stop('Cámara sin fotogramas');},100);
el('inspect').onclick=async()=>{
  const button=el('inspect');button.disabled=true;socket?.close();socket=null;
  el('api').textContent='Consultando…';el('ws').textContent='Sin conectar';
  try{
    const items=await inspectContract();
    el('api').textContent='Catálogo consultado · '+items.length+' comandos';
    el('ws').textContent='Conectando…';
    const session=observe(s=>{if(socket===session)el('ws').textContent=s;},e=>{el('event').textContent=e.codigo+' · '+e.timestamp;});
    socket=session;
  }catch(e){el('api').textContent=e.message;log('API · '+e.message);}
  finally{button.disabled=false;}
};
guide(mode.value);
