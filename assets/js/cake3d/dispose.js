/* Освобождение геометрии и материалов при перестроении частей торта. */

export function disposeObject3D(root, disposer, options) {
  if (!root) return;
  const opts = options || {};
  const skipGeo = opts.skipGeometries || null;
  const skipMat = opts.skipMaterials || null;
  const seenGeo = new Set();
  const seen = new Set();
  root.traverse((obj) => {
    // InstancedMesh держит собственные GPU-буферы (instanceMatrix / instanceColor),
    // которые освобождаются только через mesh.dispose(), а не через geometry.dispose().
    if (obj.isInstancedMesh && typeof obj.dispose === 'function') {
      try { obj.dispose(); } catch (e) { /* контекст мог быть уже потерян */ }
    }
    const geo = obj.geometry;
    if (geo && typeof geo.dispose === 'function' && !seenGeo.has(geo)) {
      seenGeo.add(geo);
      if (!skipGeo || !skipGeo.has(geo)) geo.dispose();
    }
    const mat = obj.material;
    if (!mat) return;
    const list = Array.isArray(mat) ? mat : [mat];
    list.forEach((m) => {
      if (seen.has(m)) return;
      seen.add(m);
      if (skipMat && skipMat.has(m)) return;
      if (typeof disposer === 'function') disposer(m);
      else if (m && typeof m.dispose === 'function') m.dispose();
    });
  });
}

export function disposeList(list, disposer) {
  (list || []).forEach((item) => {
    if (!item) return;
    if (typeof disposer === 'function') disposer(item);
    else if (typeof item.dispose === 'function') item.dispose();
  });
}
