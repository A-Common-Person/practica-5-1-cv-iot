import {createServer} from 'node:http';
import WebSocket, {WebSocketServer} from 'ws';
import {settings} from '../js/config.js';

const site = 'https://practica-5-1-cv-iot-xi.vercel.app';
const endpoint = new URL('/ws/vehiculos/' + settings.vehicle, settings.api);
endpoint.protocol = 'wss:';
const server = createServer((_req, res) => {
  res.writeHead(426, {Upgrade: 'websocket'}).end();
});
const subscribers = new WebSocketServer({noServer: true, maxPayload: 1024, clientTracking: false});

server.on('upgrade', (request, socket, head) => {
  if (request.headers.origin !== site) {
    socket.end('HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n');
    return;
  }
  subscribers.handleUpgrade(request, socket, head, browser => {
    const upstream = new WebSocket(endpoint, {
      origin: request.headers.origin, handshakeTimeout: 8000, maxPayload: 8192
    });
    browser.on('message', () => browser.close(1008, 'Solo lectura'));
    browser.on('close', () => upstream.terminate());
    browser.on('error', () => upstream.terminate());
    upstream.on('error', () => browser.close(1011, 'AWS no disponible'));
    upstream.on('close', code => {
      const policy = [1008, 4401, 4403].includes(code);
      browser.close(policy ? code : 1011, policy ? 'Acceso rechazado' : 'Canal AWS cerrado');
    });
    upstream.on('message', (data, binary) => {
      if (binary || browser.readyState !== WebSocket.OPEN) return;
      let event;
      try { event = JSON.parse(data); } catch { return; }
      if (event?.id_vehiculo !== settings.vehicle ||
          !['estado_actual', 'movimiento', 'demo_movimiento','gesto_simulado'].includes(event.evento)) return;
      const {evento, id_vehiculo, comando, codigo, timestamp, conectado} = event;
      browser.send(JSON.stringify({evento, id_vehiculo, comando, codigo, timestamp, conectado,
        id_evento: evento === 'gesto_simulado' ? event.id_evento : undefined}));
    });
  });
});

export default server;
