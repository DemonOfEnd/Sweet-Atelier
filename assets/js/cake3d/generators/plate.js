/* Керамическая подставка и кондитерская подложка. Все размеры в сантиметрах. */

import * as THREE from '../../../vendor/three/three.module.js';

function arcPoints(out, cx, cy, r, a0, a1, steps) {
  for (let i = 0; i <= steps; i++) {
    const a = a0 + (a1 - a0) * (i / steps);
    out.push(new THREE.Vector2(cx + Math.cos(a) * r, cy + Math.sin(a) * r));
  }
}

/* Профиль керамической подставки: ножка, плавное расширение, тарелка с бортиком */
export function buildStandProfile(boardRadius) {
  const topR = boardRadius + 1.6;
  const footR = Math.max(5.0, topR * 0.52);
  const stemR = Math.max(1.9, topR * 0.14);
  const height = 7.2;
  const pts = [];
  const half = Math.PI / 2;
  // Нижняя часть и скруглённая кромка ножки
  pts.push(new THREE.Vector2(0, -height));
  arcPoints(pts, footR - 0.7, -height + 0.7, 0.7, -half, 0, 5);
  // Внешняя стенка ножки и плавный переход к стойке
  pts.push(new THREE.Vector2(footR - 0.02, -height + 1.25));
  const p0 = { x: footR - 0.12, y: -height + 1.45 };
  const p1 = { x: stemR + 0.3, y: -height + 2.35 };
  const p2 = { x: stemR, y: -height + 3.2 };
  for (let i = 0; i <= 8; i++) {
    const t = i / 8, u = 1 - t;
    pts.push(new THREE.Vector2(u * u * p0.x + 2 * u * t * p1.x + t * t * p2.x, u * u * p0.y + 2 * u * t * p1.y + t * t * p2.y));
  }
  // Стойка
  pts.push(new THREE.Vector2(stemR, -2.3));
  // Плавное расширение к тарелке
  const q0 = { x: stemR, y: -2.15 };
  const q1 = { x: stemR + 0.25, y: -1.15 };
  const q2 = { x: topR * 0.62, y: -0.78 };
  const q3 = { x: topR - 0.7, y: -0.6 };
  for (let i = 0; i <= 8; i++) {
    const t = i / 8, u = 1 - t;
    const x = u * u * u * q0.x + 3 * u * u * t * q1.x + 3 * u * t * t * q2.x + t * t * t * q3.x;
    const y = u * u * u * q0.y + 3 * u * u * t * q1.y + 3 * u * t * t * q2.y + t * t * t * q3.y;
    pts.push(new THREE.Vector2(x, y));
  }
  // Скруглённый бортик тарелки
  arcPoints(pts, topR - 0.5, -0.5, 0.5, -half, 0, 6);
  // Верхняя плоскость тарелки
  pts.push(new THREE.Vector2(topR * 0.45, -0.02));
  pts.push(new THREE.Vector2(0, 0));
  return { points: pts, topR, height };
}

export function buildBoardProfile(boardRadius) {
  const r = boardRadius;
  const h = 0.58;
  const edge = 0.16;
  const pts = [];
  pts.push(new THREE.Vector2(0, 0));
  pts.push(new THREE.Vector2(r - edge, 0));
  arcPoints(pts, r - edge, edge, edge, -Math.PI / 2, 0, 4);
  pts.push(new THREE.Vector2(r, h - edge));
  arcPoints(pts, r - edge, h - edge, edge, 0, Math.PI / 2, 4);
  pts.push(new THREE.Vector2(r * 0.4, h));
  pts.push(new THREE.Vector2(0, h));
  return pts;
}

/* Возвращает группу: подставка + подложка. Верх подложки — на высоте 0.58 см. */
export function buildPlate(options) {
  const { boardRadius, materials, radialSegments } = options;
  const segs = Math.max(48, Math.round((radialSegments || 96) * 0.75));
  const group = new THREE.Group();
  group.name = 'stand';

  const stand = buildStandProfile(boardRadius);
  const standGeo = new THREE.LatheGeometry(stand.points, segs);
  standGeo.computeVertexNormals();
  const standMesh = new THREE.Mesh(standGeo, materials.ceramicMaterial());
  standMesh.name = 'ceramic-stand';
  standMesh.castShadow = true;
  standMesh.receiveShadow = true;
  group.add(standMesh);

  const boardGeo = new THREE.LatheGeometry(buildBoardProfile(boardRadius), segs);
  boardGeo.computeVertexNormals();
  const boardMesh = new THREE.Mesh(boardGeo, materials.boardMaterial());
  boardMesh.name = 'cake-board';
  boardMesh.castShadow = true;
  boardMesh.receiveShadow = true;
  group.add(boardMesh);

  return { group, topY: 0.58, topPlateR: stand.topR, standHeight: stand.height, boardR: boardRadius };
}
