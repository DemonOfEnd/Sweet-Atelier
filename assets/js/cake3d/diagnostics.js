/* Лёгкая диагностика без отправки данных куда-либо.
   Используется тестами и панелью разработчика: window.SweetAtelier3D.diagnostics(). */

export function createDiagnostics() {
  const data = {
    engineImportMs: 0,
    openMs: [],
    firstFrameMs: 0,
    framesTotal: 0,
    framesWhileClosed: 0,
    staticFramesWhileOpen: 0,
    viewerOpen: false,
    quality: null,
    qualityChanges: [],
    updates: { total: 0, rebuilt: 0, skipped: 0 },
    exports: 0,
    cycles: 0,
    contextLosses: 0,
    contextRestores: 0,
    fpsSamples: [],
    errors: [],
    cache: { textures: 0, materials: 0, geometries: 0 },
    renderer: null,
    reducedMotion: false
  };

  return {
    data,
    recordError(scope, error) {
      data.errors.push({
        scope: String(scope || 'unknown'),
        message: error && error.message ? String(error.message) : String(error),
        at: Date.now()
      });
      if (data.errors.length > 20) data.errors.shift();
    },
    snapshot(extra) {
      return Object.assign({}, data, extra || {});
    }
  };
}
