import {settings} from './config.js';

export function observe(onStatus, onEvent) {
  const url = new URL('/ws/vehiculos/' + settings.vehicle, settings.api);
  url.protocol = 'wss:';
  const delays = [1000, 2000, 4000];
  const events = new Set(['estado_actual', 'movimiento', 'demo_movimiento']);
  let socket, timeout, retry, attempt = 0;

  function disconnect() {
    clearTimeout(timeout);
    clearTimeout(retry);
    const previous = socket;
    socket = null;
    previous?.close();
  }

  function reconnect(reason) {
    if (attempt === delays.length) {
      onStatus(reason + ' · Pulsa Comprobar conexión');
      return;
    }
    const delay = delays[attempt++];
    onStatus(reason + ' · Reintento ' + attempt + '/' + delays.length);
    retry = setTimeout(connect, delay);
  }

  function connect() {
    if (socket) return;
    onStatus('Conectando…');
    let current;
    try {
      current = new WebSocket(url);
    } catch {
      onStatus('No se pudo abrir WSS · Pulsa Comprobar conexión');
      return;
    }
    socket = current;
    timeout = setTimeout(() => {
      disconnect();
      reconnect('Sin respuesta del servidor');
    }, 12000);

    current.onopen = () => {
      if (socket !== current) return;
      clearTimeout(timeout);
      onStatus('Conectado');
    };
    current.onmessage = ({data}) => {
      if (socket !== current) return;
      let message;
      try { message = JSON.parse(data); } catch { return; }
      if (message?.id_vehiculo === settings.vehicle && events.has(message.evento)) {
        attempt = 0;
        onEvent(message);
      }
    };
    current.onclose = ({code}) => {
      if (socket !== current) return;
      clearTimeout(timeout);
      socket = null;
      if ([1008, 4401, 4403].includes(code)) {
        onStatus('Acceso rechazado (' + code + ')');
      } else {
        reconnect('Conexión cerrada (' + code + ')');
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
