import test from 'node:test';
import assert from 'node:assert/strict';
import {interpret} from '../js/gesture-engine.js';
import {controller} from '../js/command-controller.js';

const extended=[170,170,170,170],closed=[70,70,70,70];
const left={side:'Left',g:{x:0,z:0,fingers:extended,pinch:1}};
const right={side:'Right',g:{x:0,z:0,fingers:closed,pinch:1}};
const index={...right,g:{...right.g,fingers:[170,70,70,70],indexUp:1}};
const turn={...left,g:{...left.g,x:.6}};
const center={x:0,z:0};
test('Dos manos sin calibrar: señas de dedos y reposo incluso al inclinar la palma',()=>{
  const drive=(g,r=right)=>interpret([{...left,g:{...left.g,...g}},r],'auto',null,0,true,'pairedFingers');
  const v={fingers:[170,170,70,70]};
  assert.equal(drive(v),1);
  assert.equal(drive({fingers:[70,170,170,170],pinch:.15}),2);
  for(const [x,y,code] of [[1,0,3],[-1,0,4],[-.7,.7,10],[.7,.7,11]]){
    assert.equal(drive({fingers:[170,70,70,70],indexRight:x,indexUp:y}),code);
  }
  assert.equal(drive({z:.8}),0);
  assert.equal(drive({z:.8},index),5);
  assert.equal(drive(v,index),'conflicto');
  assert.equal(drive({fingers:closed}),9);
});
test('Palma relajada para el brazo y giro con el índice izquierdo para el conflicto',()=>{
  const relaxed={...left,g:{...left.g,fingers:[145,145,145,133]}};
  const pointing={...left,g:{...left.g,fingers:[170,70,70,70],indexRight:.95,indexUp:.05}};
  assert.equal(interpret([relaxed,right],'auto',center,0,true),0);
  assert.equal(interpret([relaxed,index],'auto',center,0,true),5);
  assert.equal(interpret([pointing,right],'auto',center,0,true),3);
  assert.equal(interpret([pointing,index],'auto',center,3,true),'conflicto');
});

test('Centro calibrado, brazo derecho y reposo con dos manos',()=>{
  const sent=[],control=controller(code=>sent.push(code));
  control.iniciar();
  for(const [time,hand] of [[0,right],[300,right],[400,index],[700,index],[800,right]]){
    control.actualizar(interpret([left,hand],'auto',center,control.activo,true),time);
  }
  assert.deepEqual(sent,[5,9]);
});
test('Giro activo y brazo solicitado durante 200 ms detienen y desarman',()=>{
  const sent=[],control=controller((code,reason)=>sent.push([code,reason]));
  control.iniciar();
  for(const [time,l,r] of [[0,left,right],[300,left,right],[400,turn,right],[700,turn,right],[800,turn,index],[999,turn,index]]){
    control.actualizar(interpret([l,r],'auto',center,control.activo,true),time);
  }
  assert.equal(control.activo,3);
  control.actualizar(interpret([turn,index],'auto',center,3,true),1000);
  assert.deepEqual(sent,[[3,'Gesto estable'],[9,'Conflicto entre manos']]);
  assert.equal(control.iniciado,false);
});
