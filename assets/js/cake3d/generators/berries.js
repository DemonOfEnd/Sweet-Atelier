/* Ягоды, листья и макарон: отдельные оптимизированные процедурные модели.
   Единичные геометрии создаются один раз в наборе (kit) и переиспользуются. */

import * as THREE from '../../../vendor/three/three.module.js';
import { mergeGeometries } from './merge.js';
import { createRng } from './rng.js';

const V2 = THREE.Vector2;

/* ---------- Клубника ---------- */

const STRAWBERRY_H = 1.34;
function strawberryRadius(t) {
  // t: 0 — острый кончик, 1 — широкая верхушка под чашелистиками
  const s = Math.sin(Math.PI * Math.pow(Math.min(1, Math.max(0, t)), 1.22));
  return Math.pow(Math.max(0, s), 0.78);
}

function buildStrawberryBodyGeometry(lowDetail) {
  const steps = lowDetail ? 14 : 22;
  const pts = [];
  pts.push(new V2(0, -STRAWBERRY_H / 2));
  for (let i = 1; i < steps; i++) {
    const t = i / steps;
    const r = 0.97 * strawberryRadius(t) * (1 + 0.035 * Math.sin(t * 9.5));
    pts.push(new V2(r, (t - 0.5) * STRAWBERRY_H));
  }
  pts.push(new V2(0.42, STRAWBERRY_H / 2 - 0.02));
  pts.push(new V2(0, STRAWBERRY_H / 2 - 0.12));
  const geo = new THREE.LatheGeometry(pts, lowDetail ? 18 : 28);
  return geo;
}

function seedPositions(count, seed) {
  const rng = createRng(seed || 3);
  const out = [];
  const golden = Math.PI * (3 - Math.sqrt(5));
  for (let i = 0; i < count; i++) {
    const t = 0.16 + 0.67 * ((i + 0.5) / count);
    const phi = i * golden + rng.range(-0.18, 0.18);
    const r = 0.97 * strawberryRadius(t) * (1 + 0.035 * Math.sin(t * 9.5)) - 0.012;
    out.push({ phi, t, r, y: (t - 0.5) * STRAWBERRY_H, s: rng.range(0.8, 1.15) });
  }
  return out;
}

export function buildCalyxGeometry() {
  // 6 чашелистиков + плодоножка, объединённые в одну геометрию
  const leafShape = new THREE.Shape();
  leafShape.moveTo(0, 0);
  leafShape.bezierCurveTo(0.34, 0.28, 0.46, 0.72, 0, 1.28);
  leafShape.bezierCurveTo(-0.46, 0.72, -0.34, 0.28, 0, 0);
  const baseLeaf = new THREE.ShapeGeometry(leafShape, 10);
  {
    const pos = baseLeaf.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), y = pos.getY(i);
      const across = Math.abs(x) / 0.46;
      pos.setZ(i, -0.32 * y * y - 0.12 * across * y);
    }
    baseLeaf.computeVertexNormals();
  }
  const parts = [];
  const topY = STRAWBERRY_H / 2 - 0.06;
  for (let k = 0; k < 6; k++) {
    const phi = (k / 6) * Math.PI * 2 + (k % 2) * 0.18;
    const g = baseLeaf.clone();
    const m = new THREE.Matrix4();
    const rotY = new THREE.Matrix4().makeRotationY(phi);
    const tilt = new THREE.Matrix4().makeRotationX(1.82 + (k % 3) * 0.14);
    const scale = new THREE.Matrix4().makeScale(0.62, 0.78, 0.78);
    m.multiply(rotY).multiply(tilt).multiply(scale);
    m.setPosition(0, topY, 0);
    g.applyMatrix4(m);
    parts.push(g);
  }
  // Плодоножка
  const stem = new THREE.CylinderGeometry(0.055, 0.075, 0.62, 8, 2);
  {
    const pos = stem.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const y = pos.getY(i);
      pos.setX(i, pos.getX(i) + (y + 0.31) * 0.12);
      pos.setZ(i, pos.getZ(i) + (y + 0.31) * 0.06);
    }
    stem.computeVertexNormals();
    stem.translate(0.06, topY + 0.2, 0.03);
    parts.push(stem);
  }
  const merged = mergeGeometries(parts);
  baseLeaf.dispose();
  parts.forEach((g) => g.dispose());
  return merged;
}

/* ---------- Лист мяты ---------- */

export function buildLeafGeometry() {
  const shape = new THREE.Shape();
  shape.moveTo(0, 0);
  shape.bezierCurveTo(0.3, 0.16, 0.56, 0.52, 0, 1.45);
  shape.bezierCurveTo(-0.56, 0.52, -0.3, 0.16, 0, 0);
  const geo = new THREE.ShapeGeometry(shape, 14);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i);
    pos.setZ(i, 0.22 * Math.sin(y * 2.2) * 0.6 - 0.22 * x * x);
  }
  geo.computeVertexNormals();
  return geo;
}

/* ---------- Набор ---------- */

export function createBerryKit(materials, quality) {
  const low = quality && quality.name === 'low';
  const rng = createRng(0x51a7be11);

  const unitSphere = new THREE.SphereGeometry(1, low ? 10 : 16, low ? 8 : 12);
  const cheapSphere = new THREE.SphereGeometry(1, low ? 8 : 14, low ? 6 : 10);
  cheapSphere.scale(1, 0.8, 1);

  const strawberryBody = buildStrawberryBodyGeometry(low);
  const calyx = buildCalyxGeometry();
  const leafGeo = buildLeafGeometry();
  const seedGeo = new THREE.SphereGeometry(1, 6, 4);

  const matStrawberry = materials.berry('strawberry');
  const matStrawberryDark = materials.berry('strawberryDark');
  const matSeed = materials.berry('seed');
  const matCalyx = materials.berry('calyx');
  const matLeaf = materials.berry('leaf');
  const matRaspberry = materials.berry('raspberry');
  const matRaspberryCore = materials.berry('raspberryCore');
  const matBlueberry = materials.berry('blueberry');
  const matBlueberryCrown = materials.berry('blueberryCrown');
  const matMacaronRaspberry = materials.berry('macaronRaspberry');
  const matMacaronPistachio = materials.berry('macaronPistachio');
  const matMacaronFilling = materials.berry('macaronFilling');
  // Набор создаёт материалы заранее, поэтому освобождает их сам: часть из них
  // может не попасть ни на одну мешь (например, малина в минимализме), и обход
  // сцены такие материалы не увидит.
  const kitMaterials = [
    matStrawberry, matStrawberryDark, matSeed, matCalyx, matLeaf,
    matRaspberry, matRaspberryCore, matBlueberry, matBlueberryCrown,
    matMacaronRaspberry, matMacaronPistachio, matMacaronFilling
  ];

  const seedCache = new Map();
  function getSeedPositions(count) {
    if (!seedCache.has(count)) seedCache.set(count, seedPositions(count, 3));
    return seedCache.get(count);
  }
  function createSeeds(count) {
    const positions = getSeedPositions(count);
    const mesh = new THREE.InstancedMesh(seedGeo, matSeed, positions.length);
    const dummy = new THREE.Object3D();
    positions.forEach((p, i) => {
      dummy.position.set(Math.cos(p.phi) * p.r, p.y, Math.sin(p.phi) * p.r);
      dummy.rotation.set(0, -p.phi + Math.PI / 2, 0);
      dummy.scale.set(0.024 * p.s, 0.048 * p.s, 0.025 * p.s);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    });
    mesh.instanceMatrix.needsUpdate = true;
    mesh.name = 'strawberry-seeds';
    return mesh;
  }

  /* Клубника: размер ~2.4×3.4 см, основание — на y=0 */
  function strawberry(variant) {
    const r = rng.range(0.98, 1.26);
    const h = rng.range(2.25, 2.95);
    const body = new THREE.Mesh(strawberryBody, variant % 3 === 1 ? matStrawberryDark : matStrawberry);
    body.scale.set(r, h / STRAWBERRY_H, r * rng.range(0.85, 0.98));
    body.castShadow = true;
    body.receiveShadow = true;
    body.name = 'strawberry';
    const group = new THREE.Group();
    group.add(body);
    if (!low) {
      const seeds = createSeeds(46);
      body.add(seeds);
    }
    const cal = new THREE.Mesh(calyx, matCalyx);
    cal.castShadow = true;
    cal.name = 'strawberry-calyx';
    body.add(cal);
    // Наклоняем ягоду, чтобы она лежала естественно
    group.rotation.set(rng.range(-0.22, 0.22), rng.range(0, Math.PI * 2), rng.range(-0.2, 0.2));
    return group;
  }

  /* Малина: составная из костянок, ~1.7×2 см */
  function raspberry() {
    const group = new THREE.Group();
    group.name = 'raspberry';
    const N = low ? 20 : 34;
    const drupe = new THREE.InstancedMesh(cheapSphere, matRaspberry, N);
    const dummy = new THREE.Object3D();
    const color = new THREE.Color();
    const golden = Math.PI * (3 - Math.sqrt(5));
    for (let i = 0; i < N; i++) {
      const y = -0.62 + 1.5 * ((i + 0.5) / N);
      const ang = i * golden;
      const ring = Math.sqrt(Math.max(0.05, 1 - Math.pow(Math.max(-0.95, Math.min(0.95, y)), 2)));
      const shape = 1 - 0.16 * Math.max(0, y);
      const px = Math.cos(ang) * ring * 0.56 * shape;
      const pz = Math.sin(ang) * ring * 0.56 * shape;
      const py = y * 0.78 + 0.42;
      dummy.position.set(px, py, pz);
      dummy.rotation.set(0, 0, 0);
      const s = 0.30 * (0.91 + 0.18 * rng.next());
      dummy.scale.set(s, s * 1.05, s);
      dummy.updateMatrix();
      drupe.setMatrixAt(i, dummy.matrix);
      const v = 0.86 + rng.next() * 0.22;
      color.setRGB(v, v * (0.9 + rng.next() * 0.1), v);
      drupe.setColorAt(i, color);
    }
    drupe.instanceMatrix.needsUpdate = true;
    if (drupe.instanceColor) drupe.instanceColor.needsUpdate = true;
    drupe.castShadow = true;
    drupe.name = 'raspberry-drupelets';
    group.add(drupe);
    const coreGeo = new THREE.SphereGeometry(0.48, 14, 10);
    coreGeo.scale(1, 1.2, 1);
    const core = new THREE.Mesh(coreGeo, matRaspberryCore);
    core.position.y = 0.44;
    core.name = 'raspberry-core';
    group.add(core);
    group.rotation.y = rng.range(0, Math.PI * 2);
    return group;
  }

  /* Голубика: приплюснутый шар с чашечкой, ~1.2 см */
  function blueberry() {
    const group = new THREE.Group();
    group.name = 'blueberry';
    const body = new THREE.Mesh(cheapSphere, matBlueberry);
    body.castShadow = true;
    group.add(body);
    const crownGeo = new THREE.TorusGeometry(0.19, 0.045, 8, 40);
    const cp = crownGeo.attributes.position;
    for (let i = 0; i < cp.count; i++) {
      const x = cp.getX(i), y = cp.getY(i);
      const a = Math.atan2(y, x);
      const k = 1 + 0.27 * Math.cos(5 * a);
      cp.setXYZ(i, x * k, y * k, cp.getZ(i) + 0.025 * Math.cos(5 * a));
    }
    crownGeo.computeVertexNormals();
    const crown = new THREE.Mesh(crownGeo, matBlueberryCrown);
    crown.rotation.x = Math.PI / 2;
    crown.position.y = 0.78;
    group.add(crown);
    const dimple = new THREE.Mesh(new THREE.CircleGeometry(0.13, 20), matBlueberryCrown);
    dimple.rotation.x = -Math.PI / 2;
    dimple.position.y = 0.795;
    group.add(dimple);
    const s = rng.range(0.5, 0.64);
    group.scale.setScalar(s);
    return group;
  }

  function leaf() {
    const mesh = new THREE.Mesh(leafGeo, matLeaf);
    mesh.castShadow = true;
    mesh.name = 'mint-leaf';
    return mesh;
  }

  /* Макарон: две половинки с «ножками» и начинка. ~4 см в диаметре */
  function macaron(kind) {
    const group = new THREE.Group();
    group.name = 'macaron';
    const shellMat = kind === 'raspberry' ? matMacaronRaspberry : matMacaronPistachio;
    const R = 1.9;
    const dome = new THREE.SphereGeometry(1, 26, 12, 0, Math.PI * 2, 0, Math.PI / 2);
    dome.scale(R, R * 0.42, R);
    const top = new THREE.Mesh(dome, shellMat);
    top.position.y = 1.28;
    top.castShadow = true;
    group.add(top);
    const bottom = new THREE.Mesh(dome, shellMat);
    bottom.rotation.x = Math.PI;
    bottom.position.y = 0.12;
    bottom.castShadow = true;
    group.add(bottom);
    const footGeo = new THREE.TorusGeometry(R * 0.95, 0.16, 8, 30);
    const footTop = new THREE.Mesh(footGeo, shellMat);
    footTop.rotation.x = Math.PI / 2;
    footTop.position.y = 1.12;
    group.add(footTop);
    const footBot = new THREE.Mesh(footGeo, shellMat);
    footBot.rotation.x = Math.PI / 2;
    footBot.position.y = 0.3;
    group.add(footBot);
    const fillGeo = new THREE.CylinderGeometry(R * 0.88, R * 0.88, 0.42, 28);
    const fill = new THREE.Mesh(fillGeo, matMacaronFilling);
    fill.position.y = 0.72;
    group.add(fill);
    group.userData.height = 1.7;
    return group;
  }

  function geometries() {
    return [strawberryBody, calyx, leafGeo, unitSphere, cheapSphere, seedGeo];
  }

  function dispose() {
    geometries().forEach((g) => g.dispose());
    kitMaterials.forEach((m) => {
      if (typeof materials.disposeMaterial === 'function') materials.disposeMaterial(m);
      else if (m && typeof m.dispose === 'function') m.dispose();
    });
  }

  return { strawberry, raspberry, blueberry, leaf, macaron, geometries, dispose };
}
