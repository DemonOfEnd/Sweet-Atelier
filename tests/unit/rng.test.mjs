import test from 'node:test';
import assert from 'node:assert/strict';

import { createRng, mulberry32, polarOnTop, circleOverlaps, findFreeSpot } from '../../assets/js/cake3d/generators/rng.js';

test('mulberry32 детерминирован и равномерен в грубом приближении', () => {
  const a = mulberry32(12345);
  const b = mulberry32(12345);
  let sum = 0;
  let min = 1;
  let max = 0;
  for (let i = 0; i < 2000; i++) {
    const x = a();
    assert.equal(x, b());
    assert.ok(x >= 0 && x < 1);
    sum += x;
    if (x < min) min = x;
    if (x > max) max = x;
  }
  const mean = sum / 2000;
  assert.ok(mean > 0.45 && mean < 0.55, 'среднее ' + mean);
  assert.ok(min < 0.01 && max > 0.99);
  assert.notEqual(mulberry32(12346)(), mulberry32(12345)());
});

test('createRng: range, int, pick, sign в своих границах и воспроизводимы', () => {
  const rng = createRng(777);
  const twin = createRng(777);
  for (let i = 0; i < 200; i++) {
    const r = rng.range(-2.5, 4.5);
    assert.equal(r, twin.range(-2.5, 4.5));
    assert.ok(r >= -2.5 && r <= 4.5);
    const n = rng.int(0, 3);
    assert.equal(n, twin.int(0, 3));
    assert.ok(Number.isInteger(n) && n >= 0 && n <= 3);
    const p = rng.pick(['a', 'b', 'c']);
    assert.equal(p, twin.pick(['a', 'b', 'c']));
    assert.ok(['a', 'b', 'c'].includes(p));
    assert.equal(rng.sign(), twin.sign());
  }
  // sign() действительно выдаёт оба знака
  const signs = new Set();
  const s = createRng(31);
  for (let i = 0; i < 40; i++) signs.add(s.sign());
  assert.deepEqual([...signs].sort(), [-1, 1]);
});

test('polarOnTop: phi = 0 — передний край к зрителю (+Z), phi = π — дальний', () => {
  const front = polarOnTop(5, 0);
  assert.ok(Math.abs(front.x) < 1e-12 && Math.abs(front.z - 5) < 1e-12);
  const far = polarOnTop(5, Math.PI);
  assert.ok(Math.abs(far.x) < 1e-12 && Math.abs(far.z + 5) < 1e-12);
  const right = polarOnTop(5, Math.PI / 2);
  assert.ok(Math.abs(right.x - 5) < 1e-12 && Math.abs(right.z) < 1e-12);
  // Все точки лежат на окружности заданного радиуса
  for (let i = 0; i < 24; i++) {
    const p = polarOnTop(3.7, (i / 24) * Math.PI * 2);
    assert.ok(Math.abs(Math.hypot(p.x, p.z) - 3.7) < 1e-9);
  }
});

test('circleOverlaps учитывает радиусы и зазор', () => {
  assert.equal(circleOverlaps({ x: 0, z: 0, r: 1 }, { x: 0, z: 0, r: 1 }), true);
  assert.equal(circleOverlaps({ x: 0, z: 0, r: 1 }, { x: 2.1, z: 0, r: 1 }), false);
  assert.equal(circleOverlaps({ x: 0, z: 0, r: 1 }, { x: 2.1, z: 0, r: 1 }, 0.2), true);
  assert.equal(circleOverlaps({ x: 0, z: 0, r: 1 }, { x: 2.4, z: 0, r: 1 }, 0.2), false);
});

test('findFreeSpot: не пересекает занятые круги, уважает кольцо и границу inside', () => {
  const zone = { phiStart: 0, phiEnd: Math.PI * 2, rMin: 4, rMax: 6, r: 0.8, margin: 0.1, inside: 6 };
  // Занимаем почти всё кольцо: свободных мест не остаётся
  const occupied = [];
  for (let i = 0; i < 36; i++) {
    const p = polarOnTop(5, (i / 36) * Math.PI * 2);
    occupied.push({ x: p.x, z: p.z, r: 0.9 });
  }
  const rng = createRng(21);
  assert.equal(findFreeSpot(rng, zone, occupied, 30), null);

  // Свободна вторая половина кольца — место находится только там
  occupied.length = 0;
  for (let i = 0; i < 18; i++) {
    const p = polarOnTop(5, (i / 36) * Math.PI * 2);
    occupied.push({ x: p.x, z: p.z, r: 0.9 });
  }
  const spot = findFreeSpot(createRng(5), zone, occupied, 80);
  assert.ok(spot, 'свободное место должно найтись');
  assert.ok(occupied.every((o) => !circleOverlaps(spot, o, 0.1)));
  const rad = Math.hypot(spot.x, spot.z);
  assert.ok(rad <= 6 + 1e-9 && rad >= 4 - 1e-9, 'радиус в кольце: ' + rad);
  assert.ok(spot.r === zone.r, 'радиус круга взят из зоны');
  let phi = Math.atan2(spot.x, spot.z);
  if (phi < 0) phi += Math.PI * 2;
  assert.ok(phi > Math.PI - 0.2, 'место в свободной половине, phi=' + phi);
});

test('findFreeSpot: детерминирован при одном seed и уважает сектор phi', () => {
  const zone = { phiStart: 2.0, phiEnd: 3.0, rMin: 3, rMax: 5, r: 0.6, margin: 0.2, inside: 5.5 };
  const a = findFreeSpot(createRng(99), zone, [], 10);
  const b = findFreeSpot(createRng(99), zone, [], 10);
  assert.deepEqual(a, b);
  const phi = Math.atan2(a.x, a.z);
  assert.ok(phi >= 2.0 - 1e-9 && phi <= 3.0 + 1e-9);
});
