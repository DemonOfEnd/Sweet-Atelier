/* Шоколадная глазурь, потёки, пластинки и трюфели. */

import * as THREE from '../../../vendor/three/three.module.js';
import { CUT_CENTER, CUT_GAP } from './cake-body.js';
import { createRng } from './rng.js';

const V2 = THREE.Vector2;

function domeFn(r, R, dome) {
  const t = Math.min(1, r / R);
  return dome * (1 - t * t);
}

/* Глазурь на верхней плоскости с бортиком, переходящим в потёки */
export function buildGlazeProfile(R, H) {
  const dome = R * 0.03;
  const corner = Math.min(0.42, H * 0.105, R * 0.09);
  const c0 = dome * (1 - Math.pow((R - corner) / R, 2));
  const pts = [];
  const topSteps = 9;
  for (let i = 0; i <= topSteps; i++) {
    const r = (R - 0.12) * (i / topSteps);
    pts.push(new V2(r, H + domeFn(r, R, dome) - c0 + 0.07));
  }
  // Плавный загиб через кромку на наружную стенку
  const edge = [
    [R + 0.02, H - 0.02], [R + 0.11, H - 0.1], [R + 0.17, H - 0.26],
    [R + 0.185, H - 0.48], [R + 0.17, H - 0.66]
  ];
  edge.forEach((p) => pts.push(new V2(p[0], p[1])));
  // Внутренняя сторона бортика (чтобы не было видно тонкой плёнки)
  pts.push(new V2(R + 0.06, H - 0.64));
  pts.push(new V2(R - 0.02, H - 0.14));
  pts.push(new V2(R - 0.3, H + 0.02));
  return pts;
}

/* Тейдроп-потёк: расширенный сверху (сливается с бортиком глазури), сужается к
   скруглённому кончику. Плоская грань прижата к стенке торта, тыл вдавливается
   в глазурь, поэтому элементы не плавают и не имеют видимых швов. */
export function buildDripGeometry(width, length, depth) {
  const w = Math.max(0.18, width);
  const L = Math.max(0.3, length);
  const d = Math.max(0.06, depth || 0.2);
  const shape = new THREE.Shape();
  const top = 0;
  const tip = -L;
  const shoulder = -L * 0.30;
  const t8 = -L * 0.80;
  shape.moveTo(-w * 0.5, top);
  shape.bezierCurveTo(-w * 0.5, -L * 0.22, -w * 0.46, shoulder, -w * 0.30, t8);
  shape.bezierCurveTo(-w * 0.18, -L * 0.94, -w * 0.10, tip + L * 0.05, 0, tip);
  shape.bezierCurveTo(w * 0.10, -L * 0.94, w * 0.18, -L * 0.94, w * 0.30, t8);
  shape.bezierCurveTo(w * 0.46, shoulder, w * 0.5, -L * 0.22, w * 0.5, top);
  shape.lineTo(-w * 0.5, top);
  const bt = d * 0.28;
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: d, bevelEnabled: true, bevelThickness: bt, bevelSize: bt, bevelSegments: 4, curveSegments: 24
  });
  geo.translate(0, 0, -(d / 2 + bt));
  geo.computeVertexNormals();
  geo.computeBoundingBox();
  return geo;
}

/* Глазурь на верхней плоскости с бортиком, переходящим в потёки */
// Радиальные сечения образуют единый лист. Угол отсчитывается от +Z,
// как у оболочки торта. При разрезе сохраняем тот же рисунок потёков.
export function buildGlazeGeometry({radius: R, height: H, seed, radialSegments = 64, cut, dripCount = 15}) {
  const tau = 2 * Math.PI;
  const rng = createRng((seed ^ 0x5f356495) >>> 0);
  const step = tau / dripCount;
  const drops = Array.from({length: dripCount}, (_, i) => ({
    center: step * (i + rng.range(-0.2, 0.2)),
    width: Math.min(step * 0.27, rng.range(0.64, 1.08) / R),
    depth: Math.min(H * 0.48, i % 4 === 0 ? rng.range(2.85, 4.1) : rng.range(1.05, 2.45))
  }));
  const start = cut ? CUT_CENTER + CUT_GAP / 2 : 0;
  const span = tau - (cut ? CUT_GAP : 0);
  const segments = Math.max(radialSegments * 3, dripCount * 32);
  const positions = [0, H + R * 0.03 + 0.09, 0], uv = [0.5, 0.5], indices = [];
  const top = buildGlazeProfile(R, H).slice(1, 10);
  const rows = top.length + 9;
  for (let i = 0; i <= segments; i++) {
    const a = !cut && i === segments ? 0 : start + span * i / segments;
    let length = 0;
    for (const drop of drops) {
      const delta = a - drop.center;
      const x = Math.abs(Math.atan2(Math.sin(delta), Math.cos(delta))) / drop.width;
      if (x < 1) length += drop.depth * (1 - x*x)**2 / (1 + 9*x**4);
    }
    const edge = H - 0.53 - 0.065*Math.sin(5*a) - 0.045*Math.cos(9*a) - length;
    const bulge = 0.062 * Math.min(1, length);
    const section = [
      ...top.map(p => [p.x, p.y + 0.045]),
      [R+0.015,H+0.045], [R+0.097,H-0.045], [R+0.125,H-0.18],
      [R+0.123,(H-0.18 + edge+0.14)/2], [R+0.13+bulge,edge+0.14],
      [R+0.116+bulge,edge+0.055], [R+0.066+bulge/2,edge],
      [R-0.015,edge+0.004], [R-0.12,edge+0.085]
    ];
    for (const [r,y] of section) {
      const x = r*Math.sin(a), z = r*Math.cos(a);
      positions.push(x,y,z);
      uv.push(0.5+x/(2*R), 0.5+z/(2*R)+(H-y)/(2*R));
    }
    if (!i) continue;
    const first = 1 + (i-1)*rows;
    indices.push(0, first, first+rows);
    for (let j = first; j < first+rows-1; j++)
      indices.push(j,j+1,j+rows, j+1,j+1+rows,j+rows);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions,3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv,2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  if (!cut) {
    const n = geo.attributes.normal;
    for (let j = 1; j <= rows; j++) {
      const last = j + segments*rows;
      const avg = new THREE.Vector3().fromBufferAttribute(n,j)
        .add(new THREE.Vector3().fromBufferAttribute(n,last)).normalize();
      n.setXYZ(j,avg.x,avg.y,avg.z);
      n.setXYZ(last,avg.x,avg.y,avg.z);
    }
  }
  geo.userData = {rows, segments};
  return geo;
}

export function buildGlazeGroup(options) {
  const group = new THREE.Group();
  group.name = 'chocolate-glaze';
  const glaze = new THREE.Mesh(buildGlazeGeometry(options), options.materials.chocolateMaterial('glaze'));
  glaze.receiveShadow = true;
  glaze.name = 'glaze-sheet';
  group.add(glaze);
  return group;
}

/* Тонкая изогнутая шоколадная пластинка */
export function buildShardGeometry(width, height) {
  const w = width || 2.4, h = height || 5.2;
  const shape = new THREE.Shape();
  shape.moveTo(0, 0);
  shape.bezierCurveTo(w * 0.74, h * 0.07, w * 1.12, h * 0.3, w, h * 0.56);
  shape.quadraticCurveTo(w * 0.91, h * 0.86, w * 0.19, h);
  shape.bezierCurveTo(-w * 0.17, h * 0.6, w * 0.24, h * 0.42, 0, 0);
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.085, bevelEnabled: true, bevelThickness: 0.04, bevelSize: 0.04, bevelSegments: 2, curveSegments: 14
  });
  // Слегка изгибаем пластинку, чтобы она не выглядела плоской
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const z = pos.getZ(i);
    const x = pos.getX(i);
    pos.setZ(i, z + Math.sin((x / w) * Math.PI * 0.6) * 0.45 - 0.1);
  }
  geo.computeVertexNormals();
  geo.translate(-w * 0.45, 0, -0.08);
  return geo;
}

/* Трюфель: слегка неровный шар, обваленный в какао */
export function buildTruffleGeometry(radius, seed) {
  const geo = new THREE.IcosahedronGeometry(radius || 1, 3);
  const pos = geo.attributes.position;
  const rng = createRng(seed || 7);
  const bump = rng.range(0.06, 0.12);
  const k1 = rng.range(2.1, 3.4), k2 = rng.range(3.1, 4.6);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    const n = Math.sin(x * k1 + y * 1.7) * Math.cos(z * k2 - y * 1.1) * 0.6 + Math.sin(y * 7.3 + x * 2.1) * 0.4;
    const s = 1 + bump * n;
    pos.setXYZ(i, x * s, y * s * 0.9, z * s);
  }
  geo.computeVertexNormals();
  return geo;
}
