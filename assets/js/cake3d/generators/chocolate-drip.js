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
  const bt = d * 0.18;
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: d, bevelEnabled: true, bevelThickness: bt, bevelSize: bt, bevelSegments: 2, curveSegments: 18
  });
  geo.translate(0, 0, -(d / 2 + bt));
  geo.computeVertexNormals();
  geo.computeBoundingBox();
  return geo;
}

/* Глазурь на верхней плоскости с бортиком, переходящим в потёки */
export function buildGlazeGroup(options) {
  const { radius: R, height: H, seed, radialSegments, materials, cut } = options;
  const group = new THREE.Group();
  group.name = 'chocolate-glaze';
  const glazeMat = materials.chocolateMaterial('glaze');
  const geo = new THREE.LatheGeometry(
    buildGlazeProfile(R, H),
    radialSegments,
    cut ? CUT_CENTER + CUT_GAP / 2 : 0,
    cut ? Math.PI * 2 - CUT_GAP : Math.PI * 2
  );
  geo.computeVertexNormals();
  const glaze = new THREE.Mesh(geo, glazeMat);
  glaze.castShadow = false;
  glaze.receiveShadow = true;
  glaze.name = 'glaze-sheet';
  group.add(glaze);

  // Drips: teardrops emerging from the glaze lip and running down the side.
  // Top sits inside the lip (y ~ H-0.5, below lip bottom H-0.66) so the lower
  // part rests on the cake surface and does not float; radial back is embedded
  // in the cake (R - depth/2), face protrudes. No visible seams.
  const rng = createRng((seed ^ 0x5f356495) >>> 0);
  const count = options.dripCount || 15;
  const base = (Math.PI * 2) / count;
  const dripDepth = 0.22;
  for (let i = 0; i < count; i++) {
    let phi = i * base + rng.range(-0.35, 0.35) * base;
    phi = ((phi % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
    if (cut) {
      const rel = Math.atan2(Math.sin(phi - CUT_CENTER), Math.cos(phi - CUT_CENTER));
      if (Math.abs(rel) < CUT_GAP / 2 + 0.1) continue;
    }
    const hero = i % 4 === 0;
    const w = (hero ? rng.range(0.72, 0.92) : rng.range(0.46, 0.68)) * Math.min(1.12, R / 9.5);
    const L = (hero ? rng.range(2.9, 4.6) : rng.range(1.35, 3.0)) * Math.min(1.1, H / 10.5) * Math.min(1.15, 0.72 + R / 24);
    const dripGeo = buildDripGeometry(w, L, dripDepth);
    const mesh = new THREE.Mesh(dripGeo, glazeMat);
    mesh.position.set(Math.sin(phi) * R, H - 0.5, Math.cos(phi) * R);
    mesh.rotation.y = phi;
    mesh.name = 'drip';
    mesh.castShadow = false;
    group.add(mesh);
  }
  return group;
}

/* Тонкая изогнутая шоколадная пластинка */
export function buildShardGeometry(width, height) {
  const w = width || 2.4, h = height || 5.2;
  const shape = new THREE.Shape();
  shape.moveTo(0, 0);
  shape.quadraticCurveTo(w * 0.5, -h * 0.08, w, h * 0.32);
  shape.quadraticCurveTo(w * 0.72, h * 0.68, w * 0.52, h);
  shape.quadraticCurveTo(w * 0.26, h * 0.62, 0, 0);
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.16, bevelEnabled: true, bevelThickness: 0.04, bevelSize: 0.04, bevelSegments: 2, curveSegments: 14
  });
  // Слегка изгибаем пластинку, чтобы она не выглядела плоской
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const z = pos.getZ(i);
    const x = pos.getX(i);
    pos.setZ(i, z + Math.sin((x / w) * Math.PI * 0.6) * 0.28 - 0.1);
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
