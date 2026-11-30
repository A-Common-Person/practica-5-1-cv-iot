import {settings} from './config.js';

export async function inspectHealth() {
  const local=['localhost','127.0.0.1'].includes(location.hostname);
  const vercel=location.hostname.endsWith('.vercel.app');
  const url=local||vercel?'/diagnostico-aws':settings.api+'/health';
  const response=await fetch(url,{signal:AbortSignal.timeout(9000),cache:'no-store'});
  if(!response.ok) throw Error('Diagnóstico HTTP '+response.status+(local && response.status===404?' · Reinicia Iniciar.cmd':''));
  return response.json();
}
