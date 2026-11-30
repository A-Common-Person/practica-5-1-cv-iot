import {settings} from './config.js';

export function observe(onStatus,onEvent){
  const url=new URL('/ws/vehiculos/'+settings.vehicle,settings.api);
  url.protocol='wss:';
  const delays=[1000,2000,4000];
  let socket,timer,attempt=0,closed=false;
  function connect(){
    socket=new WebSocket(url);
    socket.onopen=()=>onStatus('Conectado');
    socket.onmessage=e=>{
      if(closed)return;
      try{
        const msg=JSON.parse(e.data);
        if(msg?.id_vehiculo===settings.vehicle && ['estado_actual','movimiento'].includes(msg.evento)){
          onEvent(msg);
        }
      }catch{onStatus('Evento inválido');}
    };
    socket.onerror=()=>{if(!closed)onStatus('Error de conexión');};
    socket.onclose=e=>{
      if(closed)return;
      if(attempt>=delays.length || [1008,4401,4403].includes(e.code)){
        onStatus('Cerrado · '+e.code+' · Pulsa Comprobar conexión');
        return;
      }
      const delay=delays[attempt++];
      onStatus('Reconexión '+attempt+' de '+delays.length+' en '+delay/1000+' s');
      timer=setTimeout(connect,delay);
    };
  }
  connect();
  return {close(){closed=true;clearTimeout(timer);socket.close();}};
}
