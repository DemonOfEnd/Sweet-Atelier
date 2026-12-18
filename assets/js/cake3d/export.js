/* Скачивание эскиза: PNG из WebGL-холста или SVG-фолбэк. */

import * as THREE from '../../vendor/three/three.module.js';

export function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.rel = 'noopener';
  link.style.display = 'none';
  document.body.appendChild(link);
  link.click();
  setTimeout(() => {
    try { link.remove(); } catch (e) { /* уже удалена */ }
    URL.revokeObjectURL(url);
  }, 1200);
}

/* Рендер кадра в высоком разрешении во временном размере буфера.
   После экспорта размеры, pixelRatio и проекция камеры возвращаются как были. */
export function renderHighResPng(renderer, scene, camera, longEdge) {
  return new Promise((resolve, reject) => {
    try {
      const size = renderer.getSize(new THREE.Vector2());
      const pr = renderer.getPixelRatio();
      const aspect = size.x / Math.max(1, size.y);
      const outW = longEdge || 1600;
      const outH = Math.round(outW / aspect);
      const prevAspect = camera.aspect;

      renderer.setPixelRatio(1);
      renderer.setSize(outW, outH, false);
      camera.aspect = outW / outH;
      camera.updateProjectionMatrix();
      renderer.render(scene, camera);

      const canvas = renderer.domElement;
      canvas.toBlob((blob) => {
        renderer.setPixelRatio(pr);
        renderer.setSize(size.x, size.y, false);
        camera.aspect = prevAspect;
        camera.updateProjectionMatrix();
        renderer.render(scene, camera);
        if (blob) resolve(blob);
        else reject(new Error('Пустой результат экспорта'));
      }, 'image/png');
    } catch (err) {
      reject(err);
    }
  });
}

export function svgToBlob(svgElement) {
  if (!svgElement) return null;
  const clone = svgElement.cloneNode(true);
  if (!clone.getAttribute('xmlns')) clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  const text = new XMLSerializer().serializeToString(clone);
  return new Blob([text], { type: 'image/svg+xml;charset=utf-8' });
}
