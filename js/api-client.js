import {settings} from './config.js';
export async function inspectContract() {
  const get=async path=>{
    const response=await fetch(settings.api+path,{signal:AbortSignal.timeout(8000),credentials:'omit'});
    if(!response.ok) throw Error('HTTP '+response.status+' en '+path);
    return response.json();
  };
  const spec=await get('/openapi.json');
  const path='/vehiculos/{id_vehiculo}/movimientos';
  if(!spec.paths?.[path]?.post) throw Error('Swagger no expone el registro de movimientos sin hardware.');
  const items=await get('/vehiculos/'+settings.vehicle+'/comandos');
  if(!Array.isArray(items)) throw Error('Formato del catálogo desconocido');
  return items.filter(i=>i.activo===true && i.id_vehiculo===settings.vehicle && Number.isInteger(i.id_comando));
}
