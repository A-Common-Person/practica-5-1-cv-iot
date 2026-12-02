import {settings} from './config.js';

export function gesturePublisher(report, fail) {
  let session;
  function disable() {
    session?.abort.abort();
    session = null;
  }
  function emit(codigo) {
    const current = session;
    if (!current) return;
    const id = crypto.randomUUID();
    if (current.pending >= 8) {
      disable();
      fail('Publicación detenida por demora de la API');
      return;
    }
    current.pending++;
    current.queue = current.queue.then(async () => {
      if (session !== current) return;
      report('Enviando · ' + codigo + ' · ' + id);
      const res = await fetch(settings.api + '/vehiculos/' + settings.vehicle + '/laboratorio/gestos', {
        method: 'POST', redirect: 'error',
        headers: {'Content-Type': 'application/json', Authorization: 'Bearer ' + current.token},
        body: JSON.stringify({codigo, id_evento: id}),
        signal: AbortSignal.any([current.abort.signal, AbortSignal.timeout(7000)])
      });
      if (res.status !== 201) {
        const error = await res.json().catch(() => ({}));
        throw Error('HTTP ' + res.status + ' · ' + codigo + (typeof error.detail === 'string' ? ' · ' + error.detail : ''));
      }
      const event = await res.json();
      if (event.id_evento !== id || event.codigo !== codigo) throw Error('Respuesta inesperada de la API');
      if (session === current) report('HTTP 201 · ' + codigo + ' · ' + id);
    }).catch(error => {
      if (session !== current) return;
      disable();
      fail(error.message);
    }).finally(() => { current.pending--; });
    return id;
  }
  return {
    enable(token) { disable(); session = {token, abort: new AbortController(), queue: Promise.resolve(), pending: 0}; },
    disable, emit, get enabled() { return Boolean(session); }
  };
}
