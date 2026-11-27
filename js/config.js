export const settings = {
  api: 'https://vehiculo-iot-erik.duckdns.org',
  vehicle: 1, stableMs: 250, lossMs: 200,
  tilt: 0.30, release: 0.19, pinch: 0.34
};
export const gestures = [
  [1,'Avanzar','Inclina los dedos hacia la cámara'],
  [2,'Retroceder','Inclina los dedos hacia ti'],
  [3,'Girar a la derecha','Inclina la palma hacia tu derecha'],
  [4,'Girar a la izquierda','Inclina la palma hacia tu izquierda'],
  [10,'Diagonal izquierda','Combina avance e izquierda'],
  [11,'Diagonal derecha','Combina avance y derecha'],
  [5,'Subir brazo','Extiende solo el índice'],
  [6,'Bajar brazo','Forma una V con índice y medio'],
  [12,'Velocidad','Extiende índice, medio y anular'],
  [13,'Sonido','Une índice y pulgar con los otros tres extendidos'],
  [15,'Luz','Abre toda la mano y separa el pulgar'],
  [9,'DETENER','Cierra ambos puños o pulsa el botón']
];
export const names = new Map(gestures.map(([code,name])=>[code,name]));
