/* Свечи, топпер, жемчужины и шоколадные акценты. */

import * as THREE from '../../../vendor/three/three.module.js';

const V2 = THREE.Vector2;

export function flameGeometry(scale) {
  const s = scale || 1;
  const pts = [
    new V2(0, 0), new V2(0.16 * s, 0.16 * s), new V2(0.28 * s, 0.44 * s), new V2(0.27 * s, 0.72 * s),
    new V2(0.16 * s, 1.02 * s), new V2(0.04 * s, 1.24 * s), new V2(0, 1.36 * s)
  ];
  const curve = new THREE.SplineCurve(pts);
  const profile = curve.getPoints(24).map(p => new V2(Math.max(0, p.x), p.y));
  const geo = new THREE.LatheGeometry(profile, 24);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const t = pos.getY(i) / (1.36 * s);
    pos.setX(i, pos.getX(i) + 0.16 * s * t * t);
  }
  geo.computeVertexNormals();
  return geo;
}

export function buildCandleGeometry() {
  const geo = new THREE.CylinderGeometry(0.3, 0.32, 7.2, 20, 8);
  // Слегка неровный верх и лёгкая волнистость воска
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i);
    const a = Math.atan2(pos.getZ(i), pos.getX(i));
    const n = 1 + 0.025 * Math.sin(a * 3 + y * 0.9);
    pos.setX(i, pos.getX(i) * n);
    pos.setZ(i, pos.getZ(i) * n);
  }
  geo.computeVertexNormals();
  return geo;
}

export function createCandle(options) {
  const { materials, colorA, colorB, seed } = options;
  const group = new THREE.Group();
  group.name = 'candle';
  const bodyGeo = options.geometry || buildCandleGeometry();
  const body = new THREE.Mesh(bodyGeo, materials.candle(colorA, colorB, seed));
  body.position.y = 3.6;
  body.castShadow = true;
  body.receiveShadow = true;
  group.add(body);

  const wickGeo = new THREE.CylinderGeometry(0.035, 0.045, 0.62, 6);
  const wick = new THREE.Mesh(wickGeo, materials.register(new THREE.MeshStandardMaterial({ color: '#2B1E18', roughness: 0.9 })));
  wick.position.y = 7.45;
  wick.rotation.z = 0.12;
  group.add(wick);

  const flameOuter = new THREE.Mesh(options.flameGeo || flameGeometry(1), materials.flame(false));
  flameOuter.position.y = 7.55;
  flameOuter.name = 'flame-outer';
  group.add(flameOuter);
  const flameInner = new THREE.Mesh(options.flameInnerGeo || flameGeometry(0.55), materials.flame(true));
  flameInner.position.y = 7.72;
  group.add(flameInner);
  return group;
}

/* Сердце-топпер на шпажке. Начало координат — на уровне поверхности торта. */
export function buildTopperHeartGeometry() {
  const shape = new THREE.Shape();
  shape.moveTo(0, 0.55);
  shape.bezierCurveTo(-0.12, 0.98, -1.0, 1.06, -1.0, 0.36);
  shape.bezierCurveTo(-1.0, -0.16, -0.34, -0.58, 0, -1.0);
  shape.bezierCurveTo(0.34, -0.58, 1.0, -0.16, 1.0, 0.36);
  shape.bezierCurveTo(1.0, 1.06, 0.12, 0.98, 0, 0.55);
  const hole = new THREE.Path();
  hole.moveTo(0, 0.42);
  hole.bezierCurveTo(0.3, 0.46, 0.78, 0.52, 0.78, 0.3);
  hole.bezierCurveTo(0.78, 0.0, 0.34, -0.3, 0, -0.68);
  hole.bezierCurveTo(-0.34, -0.3, -0.78, 0.0, -0.78, 0.3);
  hole.bezierCurveTo(-0.78, 0.52, -0.3, 0.46, 0, 0.42);
  shape.holes.push(hole);
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.2, bevelEnabled: true, bevelThickness: 0.035, bevelSize: 0.035, bevelSegments: 2, curveSegments: 16
  });
  geo.scale(2.15, 2.15, 1);
  geo.translate(0, 2.0, -0.1);
  return geo;
}

export function createTopper(options) {
  const { materials, color } = options;
  const group = new THREE.Group();
  group.name = 'topper';
  const heartGeo = options.heartGeo || buildTopperHeartGeometry();
  const heart = new THREE.Mesh(heartGeo, materials.lacquer(color || '#873C43'));
  heart.position.y = 6.05;
  heart.rotation.y = 0.12;
  heart.castShadow = true;
  group.add(heart);
  const stickGeo = new THREE.CylinderGeometry(0.075, 0.075, 7.3, 10);
  const stick = new THREE.Mesh(stickGeo, materials.gold());
  stick.position.y = 3.04;
  stick.castShadow = true;
  group.add(stick);
  return group;
}

export function createPearl(options) {
  const { materials, radius } = options;
  const geo = options.geometry || new THREE.SphereGeometry(1, 16, 12);
  const mesh = new THREE.Mesh(geo, materials.gold());
  mesh.scale.setScalar(radius || 0.42);
  mesh.castShadow = true;
  mesh.name = 'gold-pearl';
  return mesh;
}
