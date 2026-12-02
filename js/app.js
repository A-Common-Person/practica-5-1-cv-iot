import {names,signs,fingerGuide,settings} from './config.js';
import {geometry,interpret,drivePalm,captureCenter,frontDriveAxes} from './gesture-engine.js';
import {controller} from './command-controller.js';
import {openCamera,closeCamera} from './camera.js';
import {createTracker,track} from './hand-tracker.js';
import {el,draw,guide,log} from './ui.js';
import {inspectHealth} from './api-client.js';
import {observe} from './ws-client.js';
import {gesturePublisher} from './gesture-publisher.js';
import {panelPruebas} from './panel-pruebas.js';
const video=el('video'),canvas=el('canvas'), mode=el('mode');
const easyPair=()=>mode.value==='auto' && !el('tilt').checked;
const leftRole=()=>easyPair()?'pairedFingers':'pairedDrive';
const frontDrive=()=>mode.value==='drive' && el('altura').checked;
let model,cancelLoop,center,lastHands=[],owner,lastFrame=0,starting=false,generation=0;
let sampleCenter=null;
let neutralSince = null;
let awaitingCameraStart = false;
function prepareCameraStart() {
  awaitingCameraStart = publisher.enabled && Boolean(cancelLoop) && !control.iniciado && !el('caso').disabled;
  if (awaitingCameraStart) {
    neutralSince = null;
    el('help').textContent = el('start').disabled ? 'Calibra el centro para publicar con la cámara.' :
      'Mantén la posición neutral medio segundo. Al ver «Listo para la seña», haz el gesto.';
    status();
  }
}
const publishButton = el('publish');
let accessToken = '';
let testId, testCode, testTimeout;
const manualButtons = el('manual-buttons');
function finishTest(message) {
  clearTimeout(testTimeout);
  testId = null;
  el('test-result').textContent = message;
  manualButtons.disabled = !publisher.enabled;
}
function sendManualTest(code) {
  if (!publisher.enabled || testId) return;
  testCode = code;
  testId = publisher.emit(code);
  if (!testId) return;
  log('Prueba manual · ' + names.get(code) + ' · ' + testId);
  manualButtons.disabled = true;
  el('test-result').textContent = names.get(code) + ' · Esperando confirmación WSS…';
  testTimeout = setTimeout(() => finishTest('Sin confirmación WSS en 12 s. Revisa Envío HTTP y el registro.'), 12000);
}
for (const [code, name] of names) {
  const button = document.createElement('button');
  button.type = 'button';
  button.textContent = signs[code] + ' ' + name;
  button.onclick = () => sendManualTest(code);
  manualButtons.append(button);
}
const publisher = gesturePublisher(message => {
  el('http').textContent = message;
  log(message);
}, reason => {
  const manualFailed = Boolean(testId);
  communicationFailure(reason);
  if (reason.startsWith('HTTP 401')) resetAccount('Sesión vencida. Vuelve a iniciar sesión.');
  el('http').textContent = reason;
  if (manualFailed) el('test-result').textContent = reason;
  log(reason);
});
function disablePublishing() {
  awaitingCameraStart = false;
  publisher.disable();
  if (testId) finishTest('Prueba interrumpida. Consulta el registro.');
  manualButtons.disabled = true;
  publishButton.textContent = 'Habilitar publicación de gestos';
  el('http').textContent = 'Solo simulación local';
}
publishButton.onclick = () => {
  if (publisher.enabled) return disablePublishing();
  if (!el('ws').textContent.startsWith('Conectado')) {
    el('http').textContent = 'Espera a que conecte WSS';
    return;
  }
  if (!accessToken) return;
  publisher.enable(accessToken);
  manualButtons.disabled = false;
  el('test-result').textContent = 'Selecciona un movimiento.';
  publishButton.textContent = 'Deshabilitar publicación';
  el('http').textContent = 'Esperando gesto';
  prepareCameraStart();
};
function resetAccount(message) {
  disablePublishing();
  accessToken = '';
  el('account').hidden = false;
  el('logout').hidden = publishButton.hidden = true;
  el('account-status').textContent = message;
}
el('account').onsubmit = async event => {
  event.preventDefault();
  if (el('login').disabled) return;
  el('login').disabled = true;
  el('account-status').textContent = 'Iniciando sesión…';
  try {
    const response = await fetch(settings.api + '/auth/login', {
      method: 'POST', headers: {'Content-Type': 'application/json'}, redirect: 'error',
      body: JSON.stringify({correo: el('email').value.trim(), password: el('password').value}),
      signal: AbortSignal.timeout(10000)
    });
    if (!response.ok) throw Error(response.status === 401 ? 'Correo o contraseña incorrectos.' : 'Inicio de sesión · HTTP ' + response.status);
    const session = await response.json();
    if (!session.access_token) throw Error('La API no devolvió la sesión.');
    accessToken = session.access_token;
    el('account').hidden = true;
    el('logout').hidden = publishButton.hidden = false;
    el('account-status').textContent = 'Sesión de ' + session.usuario.nombre;
    publishButton.click();
  } catch (error) {
    resetAccount(error.message);
  } finally {
    el('password').value = '';
    el('login').disabled = false;
  }
};
el('logout').onclick = async () => {
  const token = accessToken;
  disablePublishing();
  stop('Cierre de sesión');
  el('logout').disabled = true;
  try {
    const response = await fetch(settings.api + '/auth/logout', {method:'POST', redirect:'error',
      headers:{Authorization:'Bearer ' + token}, signal:AbortSignal.timeout(8000)});
    if (!response.ok && response.status !== 401) throw Error();
    resetAccount('Sesión cerrada.');
  } catch {
    resetAccount('Sesión cerrada en esta página. No se pudo confirmar el cierre en CONTROL.');
  } finally { el('logout').disabled = false; }
};
const control=controller((code,reason)=>{
  el('order').textContent=names.get(code)+' · '+code;
  log(names.get(code)+' · '+reason);
  if (code === 9 && ['Seguimiento perdido o gesto ambiguo','Cámara sin fotogramas','Ambos puños'].includes(reason)) {
    el('help').textContent = reason + '. Coloca la mano en reposo y pulsa Activar simulación.';
  }
  const evidencia=reason==='Seguimiento perdido o gesto ambiguo' && !lastHands.length?'Mano fuera del encuadre':reason;
  pruebas.record(code,evidencia);
  publisher.emit(code);
});
const pruebas=panelPruebas(caso=>{
  if(!cancelLoop) return false;
  mode.value=caso.dual?'auto':'fingers';change();
  if(caso.dual)el('help').textContent=caso.vision?'Sigue los pasos de reconocimiento de ambas manos.':'La prueba calibra el centro automáticamente.';
  else control.iniciar();
  status();return true;
},()=>control.iniciado,()=>stop('Prueba cancelada'));
function status(){
  el('state').textContent = control.iniciado
    ? (control.neutralConfirmado ? 'Listo para la seña' : 'Esperando posición de reposo')
    : awaitingCameraStart ? 'Esperando posición neutral' : 'Desarmado';
}
function stop(reason){awaitingCameraStart=false;neutralSince=null;sampleCenter=null;control.detener(reason);owner=null;status();}
function ready(){
  el('tilt-option').hidden=mode.value!=='auto';
  el('altura-option').hidden=mode.value!=='drive';
  const needsCenter=mode.value==='drive' || (mode.value==='auto' && !easyPair());
  el('calibrate').disabled=!cancelLoop || !needsCenter;
  el('start').disabled=!cancelLoop || (needsCenter && !center);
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
    const g=geometry(metric);
    return {points,side,g:frontDrive()?frontDriveAxes(g,points[0].y):g};
  });
  draw(canvas,lastHands);el('count').textContent=lastHands.length+(lastHands.length===1?' mano':' manos');
  if(sampleCenter){
    const hand=mode.value==='auto'?lastHands.find(h=>h.side==='Left'):lastHands.length===1?lastHands[0]:null;
    center=sampleCenter(hand && {...hand,time:now});
    if(center){
      sampleCenter=null;ready();log('Centro calibrado');
      el('help').textContent='Centro listo. Activa la simulación con la palma en reposo durante medio segundo.';
      prepareCameraStart();
    }
  }
  pruebas.frame(lastHands,now,g=>{center={x:g.x,z:g.z};control.iniciar({neutralConfirmado:true});ready();},center,control.activo,leftRole());
  let code=interpret(lastHands,mode.value,center,control.activo,true,leftRole());
  if(pruebas.requiresPair && lastHands.length!==2)code=null;
  if(owner && !lastHands.some(h=>h.side===owner) && code!==9) code=null;
  neutralSince = code === 0 ? (neutralSince ?? performance.now()) : null;
  if (awaitingCameraStart && !el('start').disabled && neutralSince !== null &&
      performance.now() - neutralSince >= settings.stableMs) {
    awaitingCameraStart = false;
    control.iniciar({neutralConfirmado:true});
    log('Cámara lista para publicar gestos');
    el('help').textContent = 'Haz la seña y mantenla medio segundo para publicarla.';
  }
  const icon=mode.value==='fingers'||(easyPair() && code!==9 && fingerGuide[code])?fingerGuide[code]?.[0]:signs[code];
  let hint=lastHands.length?'Gesto sin identificar':'Muestra tu mano';
  if(mode.value==='drive' && lastHands.length===1){
    if(!center)hint=sampleCenter?'Calibrando · mantén la palma abierta y quieta':'Pulsa Calibrar centro';
    else if(!drivePalm(lastHands[0].g))hint='Abre la palma para inclinarla';
  }
  el('candidate').textContent=code==='conflicto'?'⚠️ Conflicto entre manos':code===0?'Neutral':code===null?hint:(icon+' '+names.get(code));
  control.actualizar(code,now);
  if(control.activo && code===control.activo) owner=mode.value==='auto'?([1,2,3,4,10,11].includes(control.activo)?'Left':'Right'):lastHands[0]?.side;
  if(!control.activo) owner=null;
  status();
}
function close(reason){
  document.body.classList.remove('camera-on');
  generation++;stop(reason);cancelLoop?.();cancelLoop=null;model?.close();model=null;closeCamera(video);
  if(pruebas.preparing)pruebas.cancel();
  lastHands=[];center=null;el('placeholder').hidden=false;draw(canvas,[]);
  el('count').textContent='0 manos';el('candidate').textContent='—';
  el('close').disabled=true;el('open').disabled=starting;el('calibrate').disabled=true;ready();
  el('help').textContent=reason;
}
function fail(error){close(error.message);log(error.message);}
el('open').onclick=async()=>{
  starting=true;const ticket=++generation;el('open').disabled=true;el('close').disabled=false;
  el('help').textContent='Esperando la cámara. Si el navegador pide permiso, selecciona Permitir.';
  try{
    const stream=await openCamera(video);
    if(ticket!==generation){closeCamera(video);return;}
    document.body.classList.add('camera-on');
    el('placeholder').hidden=true;
    el('help').textContent='Cámara abierta. Cargando el detector de manos…';
    const detector=await createTracker();
    if(ticket!==generation){detector.close();return;}
    model=detector;
    stream.getVideoTracks()[0].onended=()=>close('Cámara desconectada');
    el('placeholder').hidden=true;el('calibrate').disabled=false;lastFrame=performance.now();
    cancelLoop=track(video,model,frame,fail);ready();instructions();prepareCameraStart();
  }catch(e){if(ticket===generation)fail(e);}
  finally{starting=false;el('open').disabled=Boolean(cancelLoop);}
};
function instructions(){el('help').textContent=easyPair()?'Activa la simulación con izquierda 🖐️ y derecha ✊. Mantén medio segundo y haz la seña.':['tools','fingers'].includes(mode.value)?'Activa la simulación y muestra un puño ✊ durante medio segundo para empezar.':'Muestra la palma vertical y abierta, con los dedos hacia arriba, y pulsa Calibrar centro.';}
el('close').onclick=()=>close('Cámara cerrada');
el('calibrate').onclick=()=>{
  stop('Calibración');
  center=null;sampleCenter=captureCenter();ready();
  el('help').textContent=mode.value==='auto'?'Mantén la palma izquierda abierta y quieta medio segundo.':'Muestra una sola palma abierta y mantenla quieta medio segundo.';
};
function change(){pruebas.cancel();stop('Cambio de configuración');center=null;guide(mode.value,easyPair(),frontDrive());ready();if(cancelLoop)instructions();}
mode.onchange=el('swap').onchange=el('tilt').onchange=el('altura').onchange=()=>{change();prepareCameraStart();};
el('start').onclick=()=>{
  awaitingCameraStart=false;
  const now = performance.now();
  const neutralConfirmado = neutralSince !== null && now - neutralSince >= settings.stableMs && now - lastFrame < settings.lossMs;
  control.iniciar({neutralConfirmado});
  owner=null;status();log(el('state').textContent);
};
el('stop').onclick=()=>{stop('Botón DETENER');el('help').textContent='Desarmado. Pulsa Activar simulación para reanudar.';};
document.addEventListener('visibilitychange',()=>{if(document.hidden)close('Página oculta');});
function communicationFailure(reason) {
  disablePublishing();
  if (!control.iniciado && !el('caso').disabled) return;
  stop(reason);
  pruebas.cancel();
  el('help').textContent = 'Desarmado por ' + reason + '. Pulsa Activar simulación para reanudar.';
  log(el('help').textContent);
}
const monitor = observe(
  status => { el('ws').textContent = status; },
  event => {
    const entry = [event.evento, event.comando, event.codigo, event.timestamp, event.id_evento].filter(value => value != null).join(' · ');
    el('event').textContent = entry;
    if (testId && event.evento === 'gesto_simulado' && event.codigo === testCode && event.id_evento === testId) {
      finishTest('Confirmado por WSS · ' + names.get(testCode) + ' · ' + testCode + ' · ' + testId);
    }
    if (event.evento === 'gesto_simulado' && event.codigo !== 9) {
      el('ws-motion').textContent = event.comando + ' · ' + event.codigo + ' · ' + new Date(event.timestamp).toLocaleTimeString();
    }
    log('WSS · ' + entry);
  },
  communicationFailure
);
function updateConnection() {
  if (navigator.onLine) monitor.start();
  else {
    communicationFailure('pérdida de red');
    monitor.disconnect();
    el('ws').textContent = 'Sin red · Esperando conexión';
  }
}
window.addEventListener('online', updateConnection);
window.addEventListener('offline', updateConnection);
window.addEventListener('pageshow', updateConnection);
window.addEventListener('pagehide',()=>{disablePublishing();close('Sesión cerrada');monitor.disconnect();});
updateConnection();
setInterval(()=>{if(control.iniciado && performance.now()-lastFrame>200)stop('Cámara sin fotogramas');},100);
el('inspect').onclick=async()=>{
  const button=el('inspect');button.disabled=true;
  updateConnection();
  el('api').textContent='Consultando…';
  try{
    el('rds').textContent='Sin verificar';
    const health=await inspectHealth();
    el('api').textContent=health.api==='ok'?'Disponible':'Estado desconocido';
    el('rds').textContent=health.database==='ok'?'Disponible':(health.database??'Sin verificar');
  }catch(e){el('api').textContent=e.message;log('API · '+e.message);communicationFailure('error de consulta HTTP');}
  finally{button.disabled=false;}
};
guide(mode.value,easyPair());ready();
