/* Детерминированный генератор случайных чисел и вспомогательные функции размещения. */

export function mulberry32(seed) {
  let a = (seed >>> 0) || 1;
  return function next() {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function createRng(seed) {
  const next = mulberry32(seed);
  return {
    next,
    range(min, max) { return min + (max - min) * next(); },
    int(min, max) { return Math.floor(min + (max - min + 1) * next()); },
    pick(list) { return list[Math.floor(next() * list.length) % list.length]; },
    sign() { return next() < 0.5 ? -1 : 1; }
  };
}

/* Круговое размещение: позиция в декартовых координатах на верхней плоскости торта.
   phi = 0 — передний край (к зрителю), phi = π — дальний. */
export function polarOnTop(radius, phi) {
  return { x: Math.sin(phi) * radius, z: Math.cos(phi) * radius };
}

export function circleOverlaps(a, b, margin) {
  const dx = a.x - b.x, dz = a.z - b.z;
  const r = a.r + b.r + (margin || 0);
  return dx * dx + dz * dz < r * r;
}

/* Ищет свободное место в кольце, избегая уже занятых кругов и запретных зон */
export function findFreeSpot(rng, zone, occupied, attempts) {
  const tries = attempts || 24;
  for (let i = 0; i < tries; i++) {
    const phi = zone.phiStart + (zone.phiEnd - zone.phiStart) * (i === 0 && zone.start != null ? zone.start : rng.next());
    const radius = zone.rMin + (zone.rMax - zone.rMin) * rng.next();
    const pos = polarOnTop(radius, phi);
    const candidate = { x: pos.x, z: pos.z, r: zone.r };
    if (occupied.every((o) => !circleOverlaps(candidate, o, zone.margin == null ? 0.15 : zone.margin))) {
      if (zone.inside && (candidate.x * candidate.x + candidate.z * candidate.z) > zone.inside * zone.inside) continue;
      return candidate;
    }
  }
  return null;
}
