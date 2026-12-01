import test from 'node:test';
import assert from 'node:assert/strict';
import {classify,geometry,interpret,captureCenter,frontDriveAxes} from '../js/gesture-engine.js';
import {controller} from '../js/command-controller.js';
const center={x:0,z:0};
test('Conducción frontal desde la altura calibrada, sin depender de profundidad',()=>{
  const palm={x:.1,z:.9,fingers:[150,160,145,125]};
  const origin=frontDriveAxes(palm,.55);
  for(const [height,tilt,code] of [[.55,0,0],[.40,0,1],[.70,0,2],[.55,-.3,4],[.55,.3,3],[.40,-.3,10],[.40,.3,11]]){
    assert.equal(classify(frontDriveAxes({...palm,z:-.8,x:palm.x+tilt},height),'drive',origin),code);
  }
});
test('Calibra tras el clic con palma relajada y reconoce inclinaciones pequeñas',()=>{
  const sample=captureCenter();
  const g={x:.12,z:-.2,fingers:[153,155,143,115]};
  const hand={side:'Left',g};
  assert.equal(sample(null),null);
  for(const t of [0,100,200,300,400])assert.equal(sample({...hand,time:t}),null);
  const zero=sample({...hand,time:500});
  for(const [x,z,expected] of [[0,0,0],[.27,0,3],[-.27,0,4],[0,.27,1],[0,-.27,2],[-.27,.27,10],[.27,.27,11]]){
    assert.equal(interpret([{...hand,g:{...g,x:zero.x+x,z:zero.z+z}}],'drive',zero,0),expected);
  }
});
test('Perder la palma durante la calibración reinicia la captura',()=>{
  const sample=captureCenter(),g={x:0,z:0,fingers:[160,160,160,160]};
  for(const t of [0,100,200,300,400])sample({side:'Left',time:t,g});
  sample(null);
  assert.equal(sample({side:'Left',time:600,g}),null);
});
test('Pinza relajada y margen de salida para retroceso y sonido',()=>{
  const g={fingers:[125,146,145,134],pinch:.37};
  for(const [role,code] of [['fingers',2],['tools',13],['pairedFingers',2]]){
    assert.equal(classify(g,role,null),code);
    assert.equal(classify({...g,pinch:.44},role,null,code),code);
    assert.equal(classify({...g,pinch:.44},role,null),null);
    assert.equal(classify({...g,fingers:[125,146,80,134]},role,null),null);
  }
});
test('Conducción con dedos sin calibración',()=>{
  const hand={indexUp:0,indexRight:0,pinch:.8,fingers:[170,170,75,75]};
  const detect=overrides=>classify({...hand,...overrides},'fingers',null);
  assert.equal(detect({}),1);
  assert.equal(detect({pinch:.1,fingers:[75,170,170,170]}),2);
  assert.equal(detect({fingers:[75,75,75,75]}),0);
  for(const [right,up,code] of [[1,0,3],[-1,0,4],[.7,.7,11],[-.7,.7,10],[0,1,1],[.2,-.9,2],[.1,.2,null]]){
    assert.equal(detect({indexRight:right,indexUp:up,fingers:[170,75,75,75]}),code);
  }
});
const palm={x:0,z:0,fingers:[170,170,170,170],thumb:.9,pinch:.8};
for(const [x,z,code] of [[0,0,0],[0,.5,1],[0,-.5,2],[.5,0,3],[-.5,0,4],[-.5,.5,10],[.5,.5,11],[.5,-.5,null]]){
  test('Inclinación '+[x,z],()=>assert.equal(classify({...palm,x,z},'drive',center),code));
}
for(const [shape,pinch,code,indexUp] of [['1000',.8,5,.9],['1000',.8,6,-.9],['1000',.8,null,.1],['1100',.8,12],['0111',.1,13],['1111',.8,15],['0000',.8,0]]){
  test('Mecanismo '+code,()=>assert.equal(classify({...palm,fingers:[...shape].map(s=>s==='1'?170:70),pinch,indexUp},'tools'),code));
}
test('Luz con dedos relajados y pulgar cerca de la palma',()=>{
  assert.equal(classify({...palm,fingers:[144,146,142,132],thumb:.3},'tools'),15);
});
test('21 puntos, orientación y escala',()=>{
  const p=Array.from({length:21},()=>({x:0,y:0,z:0}));
  for(const i of [5,9,13,17]) for(let j=0;j<4;j++)p[i+j]={x:(i-9)*.05,y:-(1+j*.2),z:0};
  p[4]={x:1,y:-1,z:0};
  assert.deepEqual(geometry(p).fingers,[180,180,180,180]);
  assert.equal(geometry(p).indexUp,1);
  assert.equal(geometry(p.map(a=>({...a,y:-a.y}))).indexUp,-1);
  const scaled=p.map(a=>({x:-a.x*2,y:a.y*2,z:a.z*2}));
  assert.equal(geometry(p).pinch,geometry(scaled).pinch);
  assert.equal(geometry(p.slice(1)),null);
});
test('Histéresis al mantener el giro',()=>{
  assert.equal(classify({...palm,x:.23},'drive',center,3),3);
  assert.equal(classify({...palm,x:.23},'drive',center),0);
});
test('Un solo operador, conflictos y parada prioritaria',()=>{
  const left={side:'Left',g:{...palm,x:.5}},right={side:'Right',g:palm};
  assert.equal(interpret([left],'drive',center,0),3);
  assert.equal(interpret([right],'tools',center,0),15);
  assert.equal(interpret([left,right],'auto',center,0),null);
  const fist={...palm,fingers:[70,70,70,70]};
  assert.equal(interpret([{...left,g:fist},{...right,g:fist}],'drive',center,0),9);
});
test('Neutral, estabilidad, duplicados, pérdida y rearme',()=>{
  const sent=[],c=controller(code=>sent.push(code));
  c.iniciar();
  for(const [code,t] of [[1,0],[1,300],[0,350],[0,610],[1,700],[1,949]])c.actualizar(code,t);
  assert.deepEqual(sent,[]);
  c.actualizar(1,950);c.actualizar(1,990);c.actualizar(null,1000);c.actualizar(null,1199);
  assert.deepEqual(sent,[1]);
  c.actualizar(null,1200);c.actualizar(1,2000);assert.deepEqual(sent,[1,9]);assert.equal(c.iniciado,false);
});
test('Ambos puños detienen de inmediato',()=>{
  const sent=[],c=controller(code=>sent.push(code));c.iniciar();c.actualizar(9,0);
  assert.deepEqual(sent,[9]);assert.equal(c.iniciado,false);
});
