/* Процедурное тело торта: гладкая оболочка из крема, вариант с вырезанным
   клином для режима разреза и слоистая внутренняя структура. */

import * as THREE from '../../../vendor/three/three.module.js';
import { createSpongeLayer, sectorGeometry } from './sponge.js';
import { createFillingLayer, createCreamLayer } from './filling.js';

export const CUT_CENTER = 1.22;     // направление вырезанного клина (рад, 0 — к зрителю)
export const CUT_GAP = 1.15;        // ширина клина ≈ 66°
export const SHELL_THICKNESS = 0.42; // толщина наружного слоя крема, см

const V2 = THREE.Vector2;

function smoothstep(a, b, x) {
  if (a === b) return x < a ? 0 : 1;
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

/* Дуга продолжает профиль: её начальная точка уже добавлена в out, поэтому
   пропускаем i = 0, иначе в профиле появляются совпадающие точки и
   вырожденные треугольники с нулевыми нормалями. */
function arc(out, cx, cy, r, a0, a1, steps) {
  for (let i = 1; i <= steps; i++) {
    const a = a0 + (a1 - a0) * (i / steps);
    out.push(new V2(cx + Math.cos(a) * r, cy + Math.sin(a) * r));
  }
}

export function tierDimensions(tier) {
  return {
    radius: tier.diameterMm / 20,
    height: tier.heightMm / 10
  };
}

function domeFn(r, R, dome) {
  const t = Math.min(1, r / R);
  return dome * (1 - t * t);
}

/* Профиль сплошной оболочки (вращение вокруг Y) */
export function wholeShellProfile(R, H, steps) {
  const corner = Math.min(0.42, H * 0.105, R * 0.09);
  const dome = R * 0.03;
  const pts = [];
  pts.push(new V2(0, 0));
  pts.push(new V2(R - corner, 0));
  arc(pts, R - corner, corner, corner, -Math.PI / 2, 0, 4);
  if (H - corner * 2 > 1.2) {
    pts.push(new V2(R, corner + (H - corner * 2) * 0.33));
    pts.push(new V2(R, corner + (H - corner * 2) * 0.66));
  }
  arc(pts, R - corner, H - corner, corner, 0, Math.PI / 2, 4);
  const topSteps = Math.max(4, Math.round((steps || 30) / 5));
  const c0 = dome * (1 - Math.pow((R - corner) / R, 2));
  for (let i = 1; i <= topSteps; i++) {
    const t = i / topSteps;
    const r = (R - corner) * (1 - t);
    pts.push(new V2(r, H + domeFn(r, R, dome) - c0));
  }
  return pts;
}

/* Профиль оболочки-кольца для разреза: наружная стенка, верх и внутренняя стенка */
export function cutShellProfile(R, H, thickness, steps) {
  // Скругление заметно меньше толщины стенки: иначе внутренняя стенка
  // совпадает с центром скругления и верхнее кольцо вырождается в точку.
  const corner = Math.min(0.42, thickness * 0.5, H * 0.105, R * 0.09);
  const dome = R * 0.03;
  const rIn = R - thickness;
  const c0 = dome * (1 - Math.pow((R - corner) / R, 2));
  const pts = [];
  pts.push(new V2(rIn, 0));
  pts.push(new V2(R - corner, 0));
  arc(pts, R - corner, corner, corner, -Math.PI / 2, 0, 4);
  if (H - corner * 2 > 1.2) {
    pts.push(new V2(R, corner + (H - corner * 2) * 0.33));
    pts.push(new V2(R, corner + (H - corner * 2) * 0.66));
  }
  arc(pts, R - corner, H - corner, corner, 0, Math.PI / 2, 4);
  const topSteps = Math.max(4, Math.round((steps || 30) / 5));
  for (let i = 1; i <= topSteps; i++) {
    const t = i / topSteps;
    const r = (R - corner) + (rIn - (R - corner)) * t;
    pts.push(new V2(r, H + domeFn(r, R, dome) - c0));
  }
  // Замыкаем профиль кольца: внутренняя стенка спускается к начальной точке.
  pts.push(new V2(rIn, 0));
  return pts;
}

/* Ручные неровности крема: периодические по окружности, затухают у кромок */
export function perturbShell(geometry, R, H, seed) {
  const pos = geometry.attributes.position;
  const corner = Math.min(0.42, H * 0.105, R * 0.09);
  const phase = ((seed >>> 0) % 6283) / 1000;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    const r = Math.sqrt(x * x + z * z);
    if (r < 1e-4) continue;
    const theta = Math.atan2(x, z);
    if (y <= H + 0.02) {
      // Боковая поверхность: только наружная стенка
      const f = smoothstep(R - corner * 1.2, R - corner * 0.2, r);
      const fy = smoothstep(corner * 0.7, corner * 2.0, y) * smoothstep(corner * 0.7, corner * 2.0, H - y);
      if (f > 0 && fy > 0) {
        const k = y / H;
        const n = 0.5 * Math.sin(3 * theta + phase + 1.1)
          + 0.3 * Math.sin(5 * theta - 0.7 + k * 2.3 + phase)
          + 0.2 * Math.sin(2 * theta + 3.9)
          + 0.14 * Math.sin(9 * theta + k * 4.6 + 0.4);
        const scale = 1 + 0.0115 * n * f * fy;
        pos.setX(i, x * scale);
        pos.setZ(i, z * scale);
      }
      // Верхняя поверхность: лёгкие волны шпателя
      const topStart = H - 0.02;
      if (y >= topStart && r < R * 0.97) {
        const rr = r / R;
        const fyTop = smoothstep(0, 0.12, y - (H - corner - 0.3)); // только верхняя плоскость, не боковина
        if (fyTop > 0) {
          const dy = (0.05 * Math.sin(4 * theta + rr * 4.5 + phase) * 0.6
            + 0.032 * Math.sin(7 * theta - rr * 8 + 1.3 + phase * 0.5)) * (1 - rr * rr) * fyTop;
          pos.setY(i, y + dy);
        }
      }
    }
  }
  geometry.computeVertexNormals();
  // Полюса на оси вращения: у вырожденных вееров нормаль нулевая — задаём
  // её явно (низ смотрит вниз, верх — вверх), чтобы не было тёмной точки.
  const nrm = geometry.attributes.normal;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i);
    if (x * x + z * z < 1e-8) nrm.setXYZ(i, 0, pos.getY(i) > H * 0.5 ? 1 : -1, 0);
  }
  return geometry;
}

export function buildWholeShellGeometry(R, H, seed, radialSegments, profileSteps) {
  const geo = new THREE.LatheGeometry(wholeShellProfile(R, H, profileSteps), radialSegments);
  perturbShell(geo, R, H, seed);
  return geo;
}

export function buildCutShellGeometry(R, H, thickness, seed, radialSegments, profileSteps) {
  const geo = new THREE.LatheGeometry(
    cutShellProfile(R, H, thickness, profileSteps),
    radialSegments,
    CUT_CENTER + CUT_GAP / 2,
    Math.PI * 2 - CUT_GAP
  );
  perturbShell(geo, R, H, seed);
  return geo;
}

/* Торцевые срезы оболочки в плоскостях разреза */
export function buildCutCaps(R, H, thickness, material) {
  const group = new THREE.Group();
  group.name = 'cut-caps';
  const rMid = R - thickness / 2;
  const geo = new THREE.BoxGeometry(thickness + 0.08, H, 0.16);
  [CUT_CENTER - CUT_GAP / 2, CUT_CENTER + CUT_GAP / 2].forEach((a) => {
    const cap = new THREE.Mesh(geo, material);
    cap.position.set(Math.sin(a) * rMid, H / 2, Math.cos(a) * rMid);
    cap.rotation.y = a - Math.PI / 2;
    cap.name = 'cut-cap';
    group.add(cap);
  });
  return group;
}

/* Слоистая сердцевина: 3 коржа, 2 прослойки начинки и кремовая шапка.
   Видна только в режиме разреза, но строится сразу — переключение мгновенное. */
export function buildTierInterior(options) {
  const { radius, height, seed, curveSegments, materials } = options;
  const group = new THREE.Group();
  group.name = 'tier-interior';
  const R = radius - SHELL_THICKNESS + 0.03;
  const topFrost = Math.min(0.62, height * 0.06);
  const usable = height - topFrost;
  const spongeH = usable * 0.295;
  const fillingH = usable * 0.0575;
  const spongeMat = materials.spongeMaterial(options.spongeId);
  const fillingMat = materials.fillingMaterial(options.fillingId);
  const creamMat = options.creamMaterial;

  let y = 0;
  for (let i = 0; i < 3; i++) {
    group.add(createSpongeLayer({ radius: R, y0: y, height: spongeH, gap: CUT_GAP, cutCenter: CUT_CENTER, curveSegments, material: spongeMat }));
    y += spongeH;
    if (i < 2) {
      group.add(createFillingLayer({ radius: R + 0.004, y0: y, height: fillingH, gap: CUT_GAP, cutCenter: CUT_CENTER, curveSegments, material: fillingMat }));
      y += fillingH;
    }
  }
  group.add(createCreamLayer({ radius: R + 0.004, y0: usable - 0.01, height: topFrost + 0.01, gap: CUT_GAP, cutCenter: CUT_CENTER, curveSegments, material: creamMat }));
  return group;
}

/* Тонкая прослойка-подложка под верхним ярусом: физически разделяет ярусы */
export function buildTierDivider(radius, material) {
  const H = 0.3;
  const geo = new THREE.LatheGeometry([
    new V2(0, 0), new V2(radius - 0.12, 0), new V2(radius, 0.1), new V2(radius, H), new V2(0, H)
  ], 48);
  const mesh = new THREE.Mesh(geo, material);
  mesh.name = 'tier-divider';
  mesh.receiveShadow = true;
  mesh.castShadow = true;
  return mesh;
}

export { sectorGeometry };
