export async function openCamera(video) {
  if(!navigator.mediaDevices?.getUserMedia) throw Error('Abre la aplicación en localhost o HTTPS para acceder a la cámara.');
  const stream=await navigator.mediaDevices.getUserMedia({video:{facingMode:'user'},audio:false});
  video.srcObject=stream;
  try { await video.play(); } catch(error) { closeCamera(video); throw error; }
  return stream;
}
export function closeCamera(video) {
  video.srcObject?.getTracks().forEach(t=>t.stop());
  video.srcObject=null;
}
