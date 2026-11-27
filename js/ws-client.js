import {settings} from './config.js';
// Observer for the classic contract only. Never opens the joystick channel.
export function observe(onStatus,onEvent) {
  const url=new URL('/ws/vehiculos/'+settings.vehicle,settings.api);
  url.protocol='wss:';
  const socket=new WebSocket(url);
  socket.onopen=()=>onStatus('Conectado');
  socket.onclose=e=>onStatus('Cerrado · '+e.code);
  socket.onerror=()=>onStatus('Error de conexión');
  socket.onmessage=e=>{
    try{
      const msg=JSON.parse(e.data);
      if(msg.id_vehiculo===settings.vehicle && msg.evento==='movimiento') onEvent(msg);
    }catch{onStatus('Evento inválido');}
  };
  return socket;
}
