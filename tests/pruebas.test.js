import test from 'node:test';
import assert from 'node:assert/strict';
import {casos,intento} from '../js/pruebas.js';

for(const c of casos.filter(c=>!c.vision)){
  test('Prueba guiada: '+c.title,()=>{
    const run=intento(c);
    c.expected.forEach((step,i)=>run.record(step.code,step.reason||'Gesto estable',i*2500));
    if(c.guard){
      assert.equal(run.outcome,'En curso');
      run.check((c.expected.length-1)*2500+1000,false);
    }
    assert.equal(run.outcome,'Aprobada');
  });
}
test('Un duplicado, una parada anticipada o ambigüedad requieren revisión',()=>{
  for(const [i,code,reason,time] of [[0,1,'Gesto estable',2000],[0,9,'Posición neutral',400],[2,9,'Seguimiento perdido o gesto ambiguo',2500]]){
    const run=intento(casos[i]);run.record(1,'Gesto estable',0);run.record(code,reason,time);
    assert.equal(run.outcome,'Revisar');
  }
});
test('Un rearme interrumpe la comprobación de seguridad',()=>{
  const run=intento(casos[4]);run.record(1,'Gesto estable',0);run.record(9,'Botón DETENER',500);
  run.check(1500,true);assert.equal(run.outcome,'Revisar');
});
