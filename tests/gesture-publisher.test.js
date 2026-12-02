import test from 'node:test';
import assert from 'node:assert/strict';
import {gesturePublisher} from '../js/gesture-publisher.js';

test('Publica las transiciones en orden y cancela la cola tras un error', async t => {
  const sent = [];
  const failure = Promise.withResolvers();
  t.mock.method(globalThis, 'fetch', async (url, request) => {
    assert.match(url, /\/1\/laboratorio\/gestos$/);
    assert.equal(request.headers.Authorization, 'Bearer prueba');
    const body = JSON.parse(request.body);
    sent.push(body);
    return body.codigo === 9 ? new Response(null, {status: 403}) :
      Response.json(body, {status: 201});
  });
  const publisher = gesturePublisher(() => {}, failure.resolve);
  publisher.emit(2);
  publisher.enable('prueba');
  for (const code of [5, 9, 1]) publisher.emit(code);
  assert.match(await failure.promise, /403/);
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(publisher.enabled, false);
  assert.deepEqual(sent.map(item => item.codigo), [5, 9]);
  assert.notEqual(sent[0].id_evento, sent[1].id_evento);
});
