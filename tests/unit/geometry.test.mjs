import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../../assets/vendor/three/three.module.js';

import {
  buildWholeShellGeometry, buildCutShellGeometry, buildCutCaps, tierDimensions,
  CUT_CENTER, CUT_GAP, SHELL_THICKNESS
} from '../../assets/js/cake3d/generators/cake-body.js';
import { buildDripGeometry, buildGlazeGroup } from '../../assets/js/cake3d/generators/chocolate-drip.js';
import { disposeObject3D, disposeList } from '../../assets/js/cake3d/dispose.js';
import { layoutInscription } from '../../assets/js/cake3d/inscriptions.js';

function finite(geo) {
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    assert.ok(Number.isFinite(pos.getX(i)) && Number.isFinite(pos.getY(i)) && Number.isFinite(pos.getZ(i)), 'вершина ' + i + ' конечна');
  }
  const nrm = geo.attributes.normal;
  assert.ok(nrm && nrm.count === pos.count, 'нормали соответствуют вершинам');
  for (let i = 0; i < nrm.count; i++) {
    const len = Math.hypot(nrm.getX(i), nrm.getY(i), nrm.getZ(i));
    assert.ok(len > 0.0001, 'нормаль не нулевая');
  }
  assert.ok(geo.attributes.uv && geo.attributes.uv.count === pos.count, 'UV соответствуют вершинам');
}

test('tierDimensions переводит миллиметры в сантиметры', () => {
  const d = tierDimensions({ diameterMm: 160, heightMm: 95, weightKg: 1 });
  assert.equal(d.radius, 8);
  assert.equal(d.height, 9.5);
});

test('цельная оболочка: корректные габариты, нормали и UV', () => {
  const R = 8, H = 9.5;
  const geo = buildWholeShellGeometry(R, H, 42, 40, 12);
  finite(geo);
  geo.computeBoundingBox();
  const bb = geo.boundingBox;
  assert.ok(bb.min.x >= -R - 0.4 && bb.max.x <= R + 0.4, 'ширина в пределах радиуса');
  assert.ok(bb.min.z >= -R - 0.4 && bb.max.z <= R + 0.4, 'глубина в пределах радиуса');
  assert.ok(bb.min.y >= -0.05, 'низ оболочки на уровне подложки');
  assert.ok(bb.max.y >= H && bb.max.y <= H + R * 0.05, 'верх с небольшим куполом');
  assert.ok(geo.attributes.position.count > 500);
  assert.ok(geo.index && geo.index.count / 3 > 800, 'достаточно треугольников для гладкого силуэта');

  // Детерминизм: тот же seed — та же геометрия; другой seed — другие вершины
  const again = buildWholeShellGeometry(R, H, 42, 40, 12);
  const other = buildWholeShellGeometry(R, H, 442, 40, 12);
  const a = geo.attributes.position.array;
  const b = again.attributes.position.array;
  const c = other.attributes.position.array;
  assert.equal(a.length, b.length);
  assert.equal(a.length, c.length);
  let same = 0, diff = 0;
  for (let i = 0; i < a.length; i += 37) {
    if (Math.abs(a[i] - b[i]) < 1e-6) same++; else diff++;
  }
  assert.equal(diff, 0, 'одинаковый seed даёт одинаковую геометрию');
  let changed = 0;
  for (let i = 0; i < a.length; i += 37) if (Math.abs(a[i] - c[i]) > 1e-4) changed++;
  assert.ok(changed > 5, 'другой seed меняет микрорельеф крема');
});

test('оболочка с разрезом: клин вырезан, стенки толщиной SHELL_THICKNESS, край ровный', () => {
  const R = 8, H = 9.5;
  const geo = buildCutShellGeometry(R, H, SHELL_THICKNESS, 42, 40, 12);
  finite(geo);
  geo.computeBoundingBox();
  const bb = geo.boundingBox;
  assert.ok(bb.max.x <= R + 0.4 && bb.min.x >= -R - 0.4);
  // В направлении разреза (CUT_CENTER) внешняя стенка отсутствует: максимальный радиус
  // точек, близких по углу к CUT_CENTER, меньше R - толщины
  const pos = geo.attributes.position;
  const half = CUT_GAP / 2;
  let maxRInSector = 0;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i);
    const r = Math.hypot(x, z);
    if (r < 1e-6) continue;
    let phi = Math.atan2(x, z) - CUT_CENTER;
    phi = Math.atan2(Math.sin(phi), Math.cos(phi));
    if (Math.abs(phi) < half * 0.55) maxRInSector = Math.max(maxRInSector, r);
  }
  assert.ok(maxRInSector <= R - SHELL_THICKNESS + 0.35, 'в клине нет внешней стенки, максимум ' + maxRInSector);
  // Вне клина внешняя стенка сохраняется
  let maxROutside = 0;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i);
    const r = Math.hypot(x, z);
    let phi = Math.atan2(x, z) - CUT_CENTER;
    phi = Math.atan2(Math.sin(phi), Math.cos(phi));
    if (Math.abs(phi) > half * 1.3) maxROutside = Math.max(maxROutside, r);
  }
  assert.ok(maxROutside > R - 0.6, 'вне клина радиус близок к R');
  assert.ok(geo.attributes.position.count > buildWholeShellGeometry(R, H, 42, 40, 12).attributes.position.count, 'добавлены торцы разреза');
});

test('buildCutCaps: две крышки разреза с корректными именами и конечными вершинами', () => {
  const caps = buildCutCaps(8, 9.5, 0.42, new THREE.MeshBasicMaterial());
  assert.equal(caps.children.length, 2);
  for (const cap of caps.children) {
    assert.equal(cap.name, 'cut-cap');
    finite(cap.geometry);
    assert.ok(cap.geometry.attributes.position.count > 10);
  }
});

test('disposeObject3D: освобождает своё, не трогает общее, чистит InstancedMesh', () => {
  const calls = { geo: [], instanced: [], mat: [] };
  // Метки освобождения вместо настоящих GPU-ресурсов: проверяем именно
  // адресацию disposeObject3D, не завися от внутренностей Three.js.
  const makeGeo = (name) => {
    const g = new THREE.BufferGeometry();
    g.name = name;
    g.dispose = () => calls.geo.push(name);
    return g;
  };
  const makeMat = (name) => {
    const m = new THREE.MeshBasicMaterial();
    m.name = name;
    m.dispose = () => calls.mat.push(name);
    return m;
  };

  const sharedGeo = makeGeo('shared');
  const ownGeoA = makeGeo('ownA');
  const ownGeoB = makeGeo('ownB');
  const berryGeo = makeGeo('berry');
  const sharedMat = makeMat('sharedMat');
  const ownMat = makeMat('ownMat');
  const berryMat = makeMat('berryMat');

  const root = new THREE.Group();
  const m1 = new THREE.Mesh(ownGeoA, ownMat);
  const m2 = new THREE.Mesh(ownGeoA, [ownMat, sharedMat]); // та же геометрия и материал повторно
  const m3 = new THREE.Mesh(sharedGeo, sharedMat);
  const m4 = new THREE.Mesh(ownGeoB, berryMat);
  const inst = new THREE.InstancedMesh(berryGeo, berryMat, 4);
  inst.name = 'raspberry';
  inst.dispose = () => { calls.instanced.push('raspberry'); };
  root.add(m1, m2, m3, m4, inst);

  disposeObject3D(root, (mat) => calls.mat.push('disposed:' + mat.name), {
    skipGeometries: new Set([sharedGeo, berryGeo]),
    skipMaterials: new Set([sharedMat])
  });

  assert.deepEqual(calls.geo.slice().sort(), ['ownA', 'ownB'], 'каждая своя геометрия освобождена один раз, общие пропущены');
  assert.deepEqual(calls.instanced, ['raspberry'], 'буферы InstancedMesh освобождены через mesh.dispose()');
  assert.deepEqual(calls.mat.filter((m) => m.startsWith('disposed:')).sort(), ['disposed:berryMat', 'disposed:ownMat'], 'общий материал пропущен');
  assert.ok(!calls.mat.some((m) => m.includes('shared')), 'общий материал не освобождается');
});

test('disposeObject3D без опций освобождает всё и устойчив к пустым узлам', () => {
  const calls = { geo: 0, mat: 0 };
  const geo = new THREE.BufferGeometry();
  geo.dispose = () => { calls.geo++; };
  const mat = new THREE.MeshBasicMaterial();
  mat.dispose = () => { calls.mat++; };
  const root = new THREE.Group();
  root.add(new THREE.Mesh(geo, mat), new THREE.Mesh(geo, [mat, mat]), new THREE.Group());
  disposeObject3D(root);
  assert.equal(calls.geo, 1);
  assert.equal(calls.mat, 1);
  disposeObject3D(null);
  assert.equal(calls.geo, 1);
});

test('disposeList освобождает только переданные элементы своим dispose', () => {
  const log = [];
  disposeList([{ dispose() { log.push('a'); } }, null, { dispose() { log.push('b'); } }]);
  assert.deepEqual(log, ['a', 'b']);
  log.length = 0;
  disposeList([{ dispose() { log.push('c'); } }], (m) => log.push('custom'));
  assert.deepEqual(log, ['custom']);
});

test('layoutInscription: короткий текст — одной строкой, длинный — двумя сбалансированными', () => {
  assert.deepEqual(layoutInscription('Маме'), ['Маме']);
  assert.deepEqual(layoutInscription('  С   днём   рождения!  ', 20), ['С днём рождения!']);
  assert.deepEqual(layoutInscription('  С   днём   рождения!  '), ['С днём', 'рождения!'], '15 символов при лимите 14 делятся на две строки');
  assert.deepEqual(layoutInscription(''), []);
  assert.deepEqual(layoutInscription(null), []);
  assert.deepEqual(layoutInscription('   '), []);

  const two = layoutInscription('С днём рождения, любимая мама!', 14);
  assert.equal(two.length, 2);
  assert.equal(two.join(' '), 'С днём рождения, любимая мама!');
  const lengths = two.map((l) => Array.from(l).length);
  assert.ok(Math.abs(lengths[0] - lengths[1]) <= 4, 'строки близки по длине: ' + lengths.join(' / '));

  const longWord = layoutInscription('Поздравляемспраздником', 14);
  assert.equal(longWord.length, 2);
  assert.equal(longWord.join(''), 'Поздравляемспраздником');
  assert.ok(Math.abs(Array.from(longWord[0]).length - Array.from(longWord[1]).length) <= 1);

  // Любой ввод из 40 символов даёт не больше двух строк
  let seed = 7;
  for (let i = 0; i < 30; i++) {
    seed = (seed * 1103515245 + 12345) & 0x7fffffff;
    const words = [];
    let len = 0;
    while (len < 40) { const w = 'абвгд'[(seed >> (len % 20)) & 3].repeat(1 + (seed % 5)); words.push(w); len += w.length + 1; }
    const text = words.join(' ').slice(0, 40).trim();
    const lines = layoutInscription(text, 14);
    assert.ok(lines.length >= 1 && lines.length <= 2, 'строк: ' + lines.length + ' для «' + text + '»');
    assert.equal(lines.join('').replace(/\s+/g, ''), text.replace(/\s+/g, ''));
  }
});

test('buildDripGeometry: конечные вершины, нормали, UV, корректные габариты', () => {
  const geo = buildDripGeometry(1.2, 3.5, 0.22);
  finite(geo);
  geo.computeBoundingBox();
  const bb = geo.boundingBox;
  // Тейдроп: высота ≈ L (с учётом фасонки), ширина ≈ w, глубина ≈ d
  assert.ok(Math.abs(bb.max.y - bb.min.y - 3.5) < 0.3, 'высота близка к L, got ' + (bb.max.y - bb.min.y));
  assert.ok(Math.abs(bb.max.x - bb.min.x - 1.2) < 0.4, 'ширина близка к w, got ' + (bb.max.x - bb.min.x));
  assert.ok(Math.abs(bb.max.z - bb.min.z - 0.22) < 0.3, 'глубина близка к d, got ' + (bb.max.z - bb.min.z));
  // Кончик внизу: min.y — самая нижняя точка (тейдроп свисает вниз)
  assert.ok(bb.min.y < bb.max.y - 2.0, 'есть длинный хвост вниз');
  // Тейдроп симметричен по X и центрирован около 0 (расширен сверху, сужен к кончику)
  assert.ok(Math.abs((bb.min.x + bb.max.x) / 2) < 0.1, 'тейдроп центрирован по X, cx=' + (bb.min.x + bb.max.x) / 2);
  assert.ok(Math.abs(bb.max.x - bb.min.x - 1.2) < 0.4, 'ширина близка к w, got ' + (bb.max.x - bb.min.x));
  // Детерминизм
  const again = buildDripGeometry(1.2, 3.5, 0.22);
  assert.ok(geo.attributes.position.count === again.attributes.position.count, 'одинаковое число вершин');
});

test('buildDripGeometry: разные размеры дают разные габариты, но конечную геометрию', () => {
  for (const [w, l, d] of [[0.5, 1.4, 0.16], [1.6, 4.6, 0.3], [0.9, 2.5, 0.22]]) {
    const geo = buildDripGeometry(w, l, d);
    finite(geo);
    geo.computeBoundingBox();
    const bb = geo.boundingBox;
    assert.ok(bb.max.y > bb.min.y, 'не вырожденная геометрия');
    assert.ok(Number.isFinite(bb.max.x) && Number.isFinite(bb.max.z));
  }
});

test('buildGlazeGroup: подтёки — тейдропы, соединены с глазурью, без blob и капсул', () => {
  // Мок материалов: buildGlazeGroup использует только chocolateMaterial('glaze').
  // Настоящая библиотека генерирует canvas-текстуры и требует DOM, поэтому в
  // Node-юните подменяем её простым MeshStandardMaterial.
  const glazeMat = new THREE.MeshStandardMaterial({ color: 0x3a2418 });
  const mockMaterials = {
    chocolateMaterial: () => glazeMat,
    disposeMaterial() {},
    dispose() {}
  };
  const group = buildGlazeGroup({
    radius: 8, height: 9.5, seed: 777, radialSegments: 48,
    materials: mockMaterials, cut: false, dripCount: 12
  });
  const drips = [];
  group.traverse((o) => { if (o.name === 'drip') drips.push(o); });
  assert.equal(drips.length, 12, 'ровно 12 подтёков');
  // Никаких старых капсул/блоб
  let blobs = 0;
  group.traverse((o) => { if (o.name === 'drip-blob') blobs += 1; });
  assert.equal(blobs, 0, 'нет старых blob-объектов');
  // Каждый подтёк — ExtrudeGeometry (тейдроп), не CapsuleGeometry
  for (const d of drips) {
    assert.ok(d.geometry.type === 'ExtrudeGeometry', 'подтёк — тейдроп (ExtrudeGeometry)');
    assert.ok(d.geometry.attributes.position.count > 50, 'подтёк детальный');
    const pos = d.geometry.attributes.position;
    let maxY = -Infinity;
    for (let i = 0; i < pos.count; i++) maxY = Math.max(maxY, pos.getY(i));
    // Верх тейдропа у кромки бортика (max.y ≈ 0 локально), хвост вниз
    assert.ok(maxY > -0.1 && maxY < 0.3, 'верх тейдропа у кромки, maxY=' + maxY);
    let minY = Infinity;
    for (let i = 0; i < pos.count; i++) minY = Math.min(minY, pos.getY(i));
    assert.ok(minY < maxY - 0.8, 'есть видимый хвост вниз, tail=' + (maxY - minY));
  }
  // Подтёки встали на радиус R (8) на уровне бортика (H-0.5 = 9.0)
  for (const d of drips) {
    const r = Math.hypot(d.position.x, d.position.z);
    assert.ok(Math.abs(r - 8) < 0.01, 'подтёк на радиус торта, r=' + r);
    assert.ok(Math.abs(d.position.y - 9.0) < 0.01, 'верх на уровне бортика, y=' + d.position.y);
  }
  // Вариативность: подтёки разной длины (не все одинаковые), есть длинные hero-капли
  const lens = drips.map((d) => {
    d.geometry.computeBoundingBox();
    return d.geometry.boundingBox.max.y - d.geometry.boundingBox.min.y;
  });
  assert.ok(new Set(lens.map((v) => Math.round(v * 100))).size > 1, 'подтёки вариативны по длине: ' + lens.join(','));
  assert.ok(Math.max(...lens) > 2.5, 'есть длинные hero-потёки, max=' + Math.max(...lens).toFixed(2));
  // Очистка не падает
  disposeObject3D(group, (m) => m.dispose && m.dispose());
});
