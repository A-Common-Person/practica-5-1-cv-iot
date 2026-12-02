import {settings} from './config.js';

export function observe(onStatus, onEvent, onFailure = () => {}) {
  const url = new URL('/ws/vehiculos/' + settings.vehicle, settings.api);
  url.protocol = 'wss:';
  const routes = [url];
  if (location.origin === 'https://practica-5-1-cv-iot-xi.vercel.app') {
    routes.push(new URL('/api/telemetria', 'wss://' + location.host));
  }
  const delays = [1000, 2000, 4000];
  const events = new Set(['estado_actual', 'movimiento', 'demo_movimiento', 'gesto_simulado']);
  let socket, timeout, retry, attempt = 0, route = 0;

  function disconnect() {
    clearTimeout(timeout);
    clearTimeout(retry);
    const previous = socket;
    socket = null;
    previous?.close();
  }

  function reconnect(reason, changeRoute = false) {
    onFailure(reason);
    if (attempt === delays.length) {
      onStatus(reason + ' · Pulsa Comprobar conexión');
      return;
    }
    if (changeRoute) route = (route + 1) % routes.length;
    const delay = delays[attempt++];
    onStatus(reason + ' · Reintento ' + attempt + '/' + delays.length);
    retry = setTimeout(connect, delay);
  }

  function connect() {
    if (socket) return;
    onStatus(route ? 'Conectando vía Vercel…' : 'Conectando…');
    let current;
    try {
      current = new WebSocket(routes[route]);
    } catch {
      reconnect('No se pudo abrir WSS', true);
      return;
    }
    socket = current;
    timeout = setTimeout(() => {
      disconnect();
      reconnect('Sin respuesta del servidor', true);
    }, 12000);

    current.onopen = () => {
      if (socket !== current) return;
      onStatus('Esperando evento…');
    };
    current.onmessage = ({data}) => {
      if (socket !== current) return;
      let message;
      try { message = JSON.parse(data); } catch { return; }
      if (message?.id_vehiculo === settings.vehicle && events.has(message.evento)) {
        clearTimeout(timeout);
        attempt = 0;
        onStatus(route ? 'Conectado vía Vercel' : 'Conectado');
        onEvent(message);
      }
    };
    current.onclose = ({code}) => {
      if (socket !== current) return;
      clearTimeout(timeout);
      socket = null;
      if ([1008, 4401, 4403].includes(code)) {
        onFailure('Acceso WSS rechazado');
        onStatus('Acceso rechazado (' + code + ')');
      } else {
        reconnect('Conexión cerrada (' + code + ')', [1006, 1011].includes(code));
      }
    };
  }

  return {
    start() {
      if (socket) return;
      clearTimeout(retry);
      attempt = 0;
      connect();
    },
    disconnect
  };
}
