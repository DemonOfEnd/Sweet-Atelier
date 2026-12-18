/* Кондитерские розетки и бордюры из крема: свип звёздного профиля по спирали. */

import * as THREE from '../../../vendor/three/three.module.js';

function sub(a, b) { return [a[0] - b[0], a[1] - b[1], a[2] - b[2]]; }
function cross(a, b) { return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; }
function normalize(a) {
  const l = Math.sqrt(a[0] * a[0] + a[1] * a[1] + a[2] * a[2]) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
}

/* Свип: center(t) — точка осевой линии, frame(t) — [T, N, B] в этой точке */
function sweepStar(options) {
  const { steps, profile, lobes, lobeAmp, twist, radiusFn, centerFn, frameFn } = options;
  const P = profile;
  const cols = P + 1;
  const positions = [];
  const uvs = [];
  const indices = [];
  const STAR = Math.PI * 2;

  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const c = centerFn(t);
    const [T, N, B] = frameFn(t);
    const r = radiusFn(t);
    for (let j = 0; j <= P; j++) {
      const psi = (j % P) / P * STAR;
      const phase = lobes * psi + twist * t * STAR;
      const ridge = 1 + lobeAmp * (0.82 * Math.cos(phase) + 0.18 * Math.cos(2 * phase));
      const rad = r * ridge;
      const cx = Math.cos(psi), sx = Math.sin(psi);
      positions.push(
        c[0] + (N[0] * cx + B[0] * sx) * rad,
        c[1] + (N[1] * cx + B[1] * sx) * rad,
        c[2] + (N[2] * cx + B[2] * sx) * rad
      );
      uvs.push(j / P, t);
    }
  }
  for (let i = 0; i < steps; i++) {
    for (let j = 0; j < P; j++) {
      const a = i * cols + j, b = a + 1, c = (i + 1) * cols + j, d = c + 1;
      indices.push(a, b, c, b, d, c);
    }
  }
  // Заглушки на концах, чтобы не было видно полости
  const addCap = (ringStart, center, flip) => {
    const centerIndex = positions.length / 3;
    positions.push(center[0], center[1], center[2]);
    uvs.push(0.5, flip ? 1 : 0);
    for (let j = 0; j < P; j++) {
      const a = ringStart + j, b = ringStart + j + 1;
      if (flip) indices.push(centerIndex, a, b);
      else indices.push(centerIndex, b, a);
    }
  };
  const c0 = centerFn(0), c1 = centerFn(1);
  addCap(0, c0, false);
  addCap(steps * cols, c1, true);

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  // Приводим нормали к наружному направлению относительно оси (страховка от выворота)
  const nrm = geo.attributes.normal;
  const p = geo.attributes.position;
  let outward = 0;
  for (let k = 0; k < Math.min(40, p.count); k++) {
    const mid = c0;
    const dx = p.getX(k) - mid[0], dy = p.getY(k) - mid[1], dz = p.getZ(k) - mid[2];
    outward += dx * nrm.getX(k) + dy * nrm.getY(k) + dz * nrm.getZ(k);
  }
  if (outward < 0) {
    for (let k = 0; k < indices.length; k += 3) {
      [indices[k + 1], indices[k + 2]] = [indices[k + 2], indices[k + 1]];
    }
    geo.setIndex(indices);
    geo.computeVertexNormals();
  }
  geo.computeBoundingSphere();
  return geo;
}

/* Розетка: спираль, поднимающаяся от широкого основания к тонкому кончику.
   Строится в единичном масштабе (радиус 1, высота 1), затем масштабируется мешем. */
export function buildRosetteGeometry(options) {
  const opts = options || {};
  const steps = opts.steps || 44;
  const profile = opts.profile || 16;
  const lobes = opts.lobes || 6;
  const turns = opts.turns || 1.68;

  const centerFn = (t) => {
    const a = t * turns * Math.PI * 2;
    const ring = 0.72 * Math.pow(1 - t, 0.82);
    const y = 0.74 * t + 0.28 * t ** 7;
    return [Math.cos(a) * ring, y * 0.98, Math.sin(a) * ring];
  };
  const radiusFn = (t) => 0.37 * (1 - 0.96 * Math.pow(t, 2.6));
  const frameFn = (t) => {
    const e = 0.004;
    const t0 = Math.max(0, t - e), t1 = Math.min(1, t + e);
    const a = centerFn(t0), b = centerFn(t1);
    const T = normalize(sub(b, a));
    let ref = [0, 1, 0];
    if (Math.abs(T[1]) > 0.93) ref = [1, 0, 0];
    let B = normalize(cross(T, ref));
    const N = normalize(cross(B, T));
    return [T, N, B];
  };
  return sweepStar({
    steps,
    profile,
    lobes,
    lobeAmp: 0.23,
    twist: 1.2,
    radiusFn,
    centerFn,
    frameFn
  });
}

/* Кремовая «ракушка» для бордюра: изогнутая капля с рельефом насадки.
   Локальные оси: X — вдоль бордюра, Y — вверх, +Z — наружу. */
export function buildShellGeometry(options) {
  const opts = options || {};
  const steps = opts.steps || 18;
  const profile = opts.profile || 14;
  const lobes = opts.lobes || 7;
  const length = 2.1;
  const height = 0.78;
  const baseTube = 0.36;

  const centerFn = (t) => {
    const ang = Math.PI * (1 - t);
    const x = (t - 0.5) * length * 1.22;
    const y = Math.sin(ang) * (height / 2) * 0.92 + baseTube * 0.35;
    const z = Math.sin(ang) * 0.1;
    return [x, y, z];
  };
  const radiusFn = (t) => baseTube * (0.10 + 1.22 * Math.sin(Math.PI * Math.pow(t, 0.56)) ** 0.72);
  const frameFn = () => [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
  return sweepStar({
    steps,
    profile,
    lobes,
    lobeAmp: 0.21,
    twist: 0.18,
    radiusFn,
    centerFn,
    frameFn
  });
}

/* Бордюр из ракушек по окружности. Возвращает InstancedMesh. */
export function buildShellBorder(options) {
  const { radius, y, count, scale, geometry, material } = options;
  const mesh = new THREE.InstancedMesh(geometry, material, count);
  const dummy = new THREE.Object3D();
  const step = (Math.PI * 2) / count;
  for (let i = 0; i < count; i++) {
    const phi = i * step + 0.02;
    const s = scale || (step * (radius + 0.12)) / 2.1;
    dummy.position.set(Math.sin(phi) * (radius + 0.03), y, Math.cos(phi) * (radius + 0.03));
    dummy.rotation.set(0, phi, 0);
    dummy.scale.set(s, s * 0.96, s);
    dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix);
  }
  mesh.instanceMatrix.needsUpdate = true;
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.name = 'shell-border';
  mesh.computeBoundingSphere();
  return mesh;
}

/* Ряд жемчужин из сахарной глазури */
export function buildPearlRow(options) {
  const { radius, y, count, pearlR, material, geometry } = options;
  const mesh = new THREE.InstancedMesh(geometry, material, count);
  const dummy = new THREE.Object3D();
  for (let i = 0; i < count; i++) {
    const phi = (i / count) * Math.PI * 2;
    dummy.position.set(Math.sin(phi) * radius, y, Math.cos(phi) * radius);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.setScalar(pearlR);
    dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix);
  }
  mesh.instanceMatrix.needsUpdate = true;
  mesh.castShadow = true;
  mesh.name = 'pearl-row';
  mesh.computeBoundingSphere();
  return mesh;
}
