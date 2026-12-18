/* Сборка и частичное обновление модели торта.
   Модель помнит, какие части зависят от каких полей конфигурации,
   и перестраивает только затронутые группы. */

import * as THREE from '../../vendor/three/three.module.js';
import { getTiers } from './configuration.js';
import { getProfile } from './quality.js';
import { disposeObject3D } from './dispose.js';
import {
  buildWholeShellGeometry, buildCutShellGeometry, buildCutCaps, buildTierInterior,
  buildTierDivider, tierDimensions, SHELL_THICKNESS, CUT_GAP, CUT_CENTER
} from './generators/cake-body.js';
import { buildPlate } from './generators/plate.js';
import { buildGlazeGroup, buildShardGeometry, buildTruffleGeometry } from './generators/chocolate-drip.js';
import { buildRosetteGeometry, buildShellGeometry, buildShellBorder } from './generators/piping.js';
import { createBerryKit } from './generators/berries.js';
import { flameGeometry, createCandle, createTopper, createPearl, buildCandleGeometry, buildTopperHeartGeometry } from './generators/accents.js';
import { sectorGeometry } from './generators/sponge.js';
import { createRng, findFreeSpot, polarOnTop, circleOverlaps } from './generators/rng.js';
import { layoutInscription, ensureInscriptionFont, createInscriptionTexture } from './inscriptions.js';
import { DEFAULT_THETA } from './camera.js';

const BOARD_TOP = 0.58;
const TIER_GAP = 0.28;

function lightenHex(hex, amount) {
  const n = parseInt(String(hex).replace('#', ''), 16);
  const r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
  const mix = (c) => Math.round(c + (255 - c) * amount);
  return '#' + [mix(r), mix(g), mix(b)].map((v) => v.toString(16).padStart(2, '0')).join('');
}

export function createCakeModel(options) {
  const { config, materials, profile, onUpdate } = options;
  let cfg = config;
  let cut = false;
  let modelDisposed = false;

  const root = new THREE.Group();
  root.name = 'cake-root';

  /* Общие материалы, живущие вместе с моделью */
  let frostingMat = materials.creamMaterial(cfg.frosting.color, { repeatU: 3, repeatV: 2, normalStrength: 0.3 });
  let pipingMat = materials.creamPlainMaterial(lightenHex(cfg.frosting.color, 0.09));

  /* Геометрии-наборы, не зависящие от конфигурации */
  const rosetteGeo = buildRosetteGeometry({ steps: profile.rosetteSteps, profile: profile.rosetteLobes, lobes: 6 });
  const shellGeo = buildShellGeometry({ steps: Math.max(12, Math.round(profile.rosetteSteps * 0.42)), profile: Math.max(10, profile.rosetteLobes - 2), lobes: 7 });
  const candleGeo = buildCandleGeometry();
  const topperHeartGeo = buildTopperHeartGeometry();
  const flameGeo = flameGeometry(1);
  const flameInnerGeo = flameGeometry(0.58);
  const shardGeo = buildShardGeometry(2.4, 5.2);
  const pearlGeo = new THREE.SphereGeometry(1, 16, 12);

  const sharedGeos = new Set([rosetteGeo, shellGeo, candleGeo, topperHeartGeo, flameGeo, flameInnerGeo, shardGeo, pearlGeo]);
  const sharedMats = () => new Set([frostingMat, pipingMat]);
  function decorSkipGeos() {
    const set = new Set(sharedGeos);
    if (activeBerryKit && activeBerryKit.geometries) {
      activeBerryKit.geometries().forEach((g) => set.add(g));
    }
    return set;
  }

  /* Части модели */
  let geometryGroup = new THREE.Group();
  let decorRoot = new THREE.Group();
  let inscriptionGroup = new THREE.Group();
  let plateGroup = null;
  let tierState = [];
  let interiorEntries = [];
  let activeBerryKit = null;
  let decorHeight = 0;
  let topRadius = 8;
  let topSurfaceY = 12;
  let inscriptionToken = 0;
  let inscriptionTexture = null;
  let sharedPipingGeo = null;

  geometryGroup.name = 'geometry';
  decorRoot.name = 'decor';
  inscriptionGroup.name = 'inscription-group';
  root.add(geometryGroup, decorRoot, inscriptionGroup);

  function ownedMaterialDisposer(keepList) {
    return (mat) => {
      if (mat && keepList.indexOf(mat) !== -1) return;
      materials.disposeMaterial(mat);
    };
  }

  /* ---------- Геометрия: подставка, оболочки, слои ---------- */

  function rebuildGeometry() {
    disposeObject3D(geometryGroup, (m) => materials.disposeMaterial(m), {
      skipMaterials: sharedMats()
    });
    root.remove(geometryGroup);
    geometryGroup = new THREE.Group();
    geometryGroup.name = 'geometry';
    root.add(geometryGroup);
    interiorEntries = [];

    const tiers = getTiers(cfg).map(tierDimensions);
    const maxR = Math.max.apply(null, tiers.map((t) => t.radius));
    const plate = buildPlate({ boardRadius: maxR + 1.4, materials, radialSegments: profile.radialSegments });
    plateGroup = plate.group;
    plateGroup.position.y = 0;
    geometryGroup.add(plateGroup);

    let y = BOARD_TOP;
    tierState = [];
    tiers.forEach((tier, i) => {
      const R = tier.radius, H = tier.height;
      const baseY = y;
      const tierRoot = new THREE.Group();
      tierRoot.name = 'tier-' + i;
      tierRoot.position.y = baseY;

      const wholeGeo = buildWholeShellGeometry(R, H, cfg.seed + i * 97, profile.radialSegments, profile.profileSteps);
      const whole = new THREE.Mesh(wholeGeo, frostingMat);
      whole.name = 'shell-whole';
      whole.castShadow = true;
      whole.receiveShadow = true;

      const cutGeo = buildCutShellGeometry(R, H, SHELL_THICKNESS, cfg.seed + i * 97, profile.radialSegments, profile.profileSteps);
      const cutShell = new THREE.Mesh(cutGeo, frostingMat);
      cutShell.name = 'shell-cut';
      cutShell.castShadow = true;
      cutShell.receiveShadow = true;

      const caps = buildCutCaps(R, H, SHELL_THICKNESS, pipingMat);
      const interior = buildTierInterior({
        radius: R, height: H, seed: cfg.seed + i * 31,
        curveSegments: profile.curveSegments, materials,
        spongeId: cfg.sponge, fillingId: cfg.filling, creamMaterial: pipingMat
      });
      interior.position.y = 0;

      tierRoot.add(whole, cutShell, caps, interior);
      geometryGroup.add(tierRoot);

      interiorEntries.push({ tierRoot, interior, baseY, radius: R, height: H });

      // Прослойка-подложка между ярусами (секторная, чтобы не перекрывать разрез)
      if (i > 0) {
        const divGeo = sectorGeometry(R - 0.08, 0.3, CUT_GAP, CUT_CENTER, profile.radialSegments);
        const divider = new THREE.Mesh(divGeo, materials.boardMaterial());
        divider.name = 'tier-divider';
        divider.position.y = baseY - TIER_GAP - 0.02;
        divider.castShadow = true;
        divider.receiveShadow = true;
        geometryGroup.add(divider);
      }

      tierState.push({ radius: R, height: H, baseY, whole, cutShell, caps });
      y = baseY + H + (i < tiers.length - 1 ? TIER_GAP : 0);
    });

    const last = tierState[tierState.length - 1];
    topRadius = last.radius;
    topSurfaceY = last.baseY + last.height;
    applyCutVisibility();
  }

  function rebuildInterior() {
    interiorEntries.forEach((entry, index) => {
      entry.tierRoot.remove(entry.interior);
      disposeObject3D(entry.interior, (m) => materials.disposeMaterial(m), {
        skipMaterials: sharedMats()
      });
      const interior = buildTierInterior({
        radius: entry.radius, height: entry.height, seed: cfg.seed + index * 31,
        curveSegments: profile.curveSegments, materials,
        spongeId: cfg.sponge, fillingId: cfg.filling, creamMaterial: pipingMat
      });
      interior.position.y = 0;
      interior.visible = cut;
      entry.tierRoot.add(interior);
      entry.interior = interior;
    });
  }

  function applyCutVisibility() {
    tierState.forEach((t) => {
      t.whole.visible = !cut;
      t.cutShell.visible = cut;
      t.caps.visible = cut;
    });
    interiorEntries.forEach((e) => { e.interior.visible = cut; });
    inscriptionGroup.visible = !cut;
  }

  function applyFrostingColor() {
    frostingMat.color.set(cfg.frosting.color);
    pipingMat.color.set(lightenHex(cfg.frosting.color, 0.09));
  }

  /* ---------- Декор ---------- */

  function rebuildDecor() {
    disposeObject3D(decorRoot, (m) => materials.disposeMaterial(m), {
      skipGeometries: decorSkipGeos(),
      skipMaterials: sharedMats()
    });
    root.remove(decorRoot);
    decorRoot = new THREE.Group();
    decorRoot.name = 'decor';
    root.add(decorRoot);

    if (activeBerryKit) { activeBerryKit.dispose(); activeBerryKit = null; }
    activeBerryKit = createBerryKit(materials, profile);

    const rng = createRng((cfg.seed ^ 0x9a3c51) >>> 0);
    const R = topRadius;
    const fs = Math.min(1.12, Math.max(0.86, R / 9.5));
    const top = new THREE.Group();
    top.name = 'top-decor';
    top.position.y = topSurfaceY;
    decorRoot.add(top);

    // Точки, занятые декором: { x, z, r }
    const occupied = [];

    const addTopBorder = (radius, scale) => {
      const count = Math.max(14, Math.min(56, Math.round((Math.PI * 2 * radius) / (1.62 * scale))));
      const border = buildShellBorder({ radius, y: 0.06, count, geometry: shellGeo, material: pipingMat });

      top.add(border);
      return border;
    };
    const addBaseBorder = (radius, scale) => {
      const count = Math.max(16, Math.min(60, Math.round((Math.PI * 2 * radius) / (1.7 * scale))));
      const border = buildShellBorder({ radius, y: tierState[0].baseY + 0.12, count, geometry: shellGeo, material: pipingMat });

      decorRoot.add(border);
      return border;
    };
    const addRosette = (x, z, s) => {
      const mesh = new THREE.Mesh(rosetteGeo, pipingMat);
      mesh.scale.set(s, s * 1.02, s);
      mesh.position.set(x, 0.02, z);
      mesh.rotation.y = rng.range(0, Math.PI * 2);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      mesh.name = 'rosette';
      top.add(mesh);
      occupied.push({ x, z, r: s * 1.02 });
      return mesh;
    };
    const addLeaf = (x, z, yaw, len, tilt) => {
      const mesh = activeBerryKit.leaf();
      mesh.scale.setScalar(len / 1.45);
      mesh.position.set(x, 0.035, z);
      mesh.rotation.set(-Math.PI / 2 + (tilt == null ? 0.16 : tilt), yaw, 0);
      mesh.castShadow = true;
      mesh.name = 'leaf';
      top.add(mesh);
    };
    const addStrawberry = (x, z, s) => {
      const berry = activeBerryKit.strawberry(occupied.length);
      berry.scale.setScalar(s);
      berry.position.set(x, 0.95 * s, z);
      top.add(berry);
    };
    const addRaspberry = (x, z, s) => {
      const berry = activeBerryKit.raspberry();
      berry.scale.setScalar(s);
      berry.position.set(x, 0.08, z);
      top.add(berry);
    };
    const addBlueberry = (x, z, s) => {
      const berry = activeBerryKit.blueberry();
      berry.scale.multiplyScalar(s);
      berry.position.set(x, 0.74 * berry.scale.y + 0.09, z);
      top.add(berry);
    };
    const addMacaron = (x, z, s, kind) => {
      const mac = activeBerryKit.macaron(kind || 'pistachio');
      mac.scale.setScalar(s);
      mac.position.set(x, 0.56 * s, z);
      mac.rotation.y = rng.range(-0.5, 0.5);
      top.add(mac);
    };

    const place = (zone) => findFreeSpot(rng, zone, occupied, 80);
    const inside = R * 0.86;

    if (cfg.inscription.enabled) {
      const spot = polarOnTop(R * 0.47, DEFAULT_THETA);
      occupied.push({ x: spot.x, z: spot.z, r: R * 0.42 });
    }

    const addLeaves = (count, phiStart, phiEnd) => {
      for (let i = 0; i < count; i++) {
        const phi = phiStart + (phiEnd - phiStart) * ((i + 0.5) / count) + rng.range(-0.12, 0.12);
        const rad = R * rng.range(0.56, 0.72);
        const pos = polarOnTop(rad, phi);
        const yaw = phi + rng.range(-0.9, 0.9) + Math.PI;
        addLeaf(pos.x, pos.z, yaw, rng.range(1.45, 2.05) * fs, rng.range(0.02, 0.3));
      }
    };

    // Свободная от надписи и свечей дуга: почти вся дальняя половина верха
    // плюс бока, чтобы декор читался с ракурса по умолчанию.
    const berryZone = (rMin, rMax, extra) => Object.assign({
      phiStart: 1.38, phiEnd: 4.9, rMin: R * rMin, rMax: R * rMax, inside
    }, extra || {});

    function layoutMinimal() {
      const sizes = [0.15, 0.17, 0.21, 0.17, 0.15];
      const count = sizes.length;
      for (let i = 0; i < count; i++) {
        const phi = 2.2 + (Math.PI - 2.2) * 2 * (i / (count - 1)) + rng.range(-0.05, 0.05);
        const rad = R * (i === 2 ? 0.6 : 0.66) * (1 + rng.range(-0.03, 0.03));
        const pos = polarOnTop(rad, phi);
        addRosette(pos.x, pos.z, R * sizes[i] * fs);
      }
      addLeaves(2, 2.55, 3.75);
    }

    function layoutVintage() {
      addBaseBorder(tierState[0].radius, fs * 1.04);
      addTopBorder(R - 0.62 * fs, fs * 0.9);
      // Венок из розеток: крупная в центре и шесть вокруг
      const centerR = R * 0.43 * fs;
      if (!cfg.candles && !cfg.decorations.includes("topper")) addRosette(0, -centerR, R * 0.215 * fs);
      const ringR = R * 0.69;
      for (let i = 0; i < 6; i++) {
        const phi = Math.PI - 1.06 + (i * 0.424);
        const pos = polarOnTop(ringR * (1 + rng.range(-0.03, 0.03)), phi);
        const candidate = { x: pos.x, z: pos.z, r: R * 0.15 * fs };
        if (occupied.some((o) => circleOverlaps(candidate, o, 0.1))) continue;
        addRosette(pos.x, pos.z, R * (0.145 + rng.range(-0.012, 0.014)) * fs);
      }
      addLeaves(4, 2.12, 4.2);
    }

    function layoutBerries() {
      addBaseBorder(tierState[0].radius, fs * 1.0);
      const zone = (r, margin) => berryZone(0.34, 0.82, { r, margin: margin == null ? 0.1 : margin });
      const reserve = (pos, r) => occupied.push({ x: pos.x, z: pos.z, r });
      addLeaves(6, 1.8, 4.6);
      for (let i = 0; i < 5; i++) {
        const pos = place(zone(0.95 * fs));
        if (!pos) break;
        reserve(pos, 0.95 * fs);
        addLeaf(pos.x, pos.z, Math.PI + rng.range(-0.9, 0.9), rng.range(1.55, 2.05) * fs, rng.range(0.02, 0.22));
      }
      for (let i = 0; i < 5; i++) {
        const pos = place(zone(1.05 * fs));
        if (!pos) break;
        reserve(pos, 1.05 * fs);
        addStrawberry(pos.x, pos.z, rng.range(0.86, 1.02) * fs);
      }
      for (let i = 0; i < 6; i++) {
        const pos = place(zone(0.95 * fs));
        if (!pos) break;
        reserve(pos, 0.95 * fs);
        addRaspberry(pos.x, pos.z, rng.range(0.92, 1.08) * fs);
      }
      for (let i = 0; i < 8; i++) {
        const pos = place(zone(0.72 * fs, 0.06));
        if (!pos) break;
        reserve(pos, 0.72 * fs);
        addBlueberry(pos.x, pos.z, rng.range(0.92, 1.14) * fs);
      }
    }

    function layoutChocolate() {
      addBaseBorder(tierState[0].radius, fs * 1.0);
      const last = tierState[tierState.length - 1];
      const glaze = buildGlazeGroup({
        radius: R, height: last.height, seed: cfg.seed, radialSegments: profile.radialSegments,
        materials, cut, dripCount: profile.name === 'low' ? 10 : 15
      });
      glaze.position.y = last.baseY;
      decorRoot.add(glaze);

      const shardMat = materials.chocolateMaterial('dark');
      const truffleMat = materials.chocolateMaterial('truffle');
      const zone = (r) => berryZone(0.38, 0.72, { r, margin: 0.25 });

      for (let i = 0; i < 4; i++) {
        const pos = place(zone(1.0 * fs));
        if (!pos) break;
        const shard = new THREE.Mesh(shardGeo, shardMat);
        shard.scale.setScalar(rng.range(0.8, 1.08) * fs);
        shard.position.set(pos.x, 0.02, pos.z);
        shard.rotation.set(rng.range(-0.16, 0.06), (i - 1.5) * 0.24 + rng.range(-0.18, 0.18), rng.range(-0.24, 0.24));
        shard.castShadow = true;
        shard.name = 'chocolate-shard';
        top.add(shard);
        occupied.push({ x: pos.x, z: pos.z, r: 0.95 * fs });

      }
      for (let i = 0; i < 3; i++) {
        const pos = place(berryZone(0.42, 0.72, { r: 1.15 * fs, margin: 0.3 }));
        if (!pos) break;
        const tr = new THREE.Mesh(buildTruffleGeometry(1.0, cfg.seed + i * 17), truffleMat);
        tr.scale.setScalar(rng.range(0.92, 1.08) * fs);
        tr.position.set(pos.x, 0.86 * fs, pos.z);
        tr.castShadow = true;
        tr.name = 'truffle';
        top.add(tr);
        occupied.push({ x: pos.x, z: pos.z, r: 1.2 * fs });
      }
      for (let i = 0; i < 5; i++) {
        const pos = place(berryZone(0.36, 0.74, { r: 0.36 * fs, margin: 0.1 }));
        if (!pos) break;
        const pearl = createPearl({ materials, radius: rng.range(0.3, 0.4) * fs, geometry: pearlGeo });
        pearl.position.set(pos.x, 0.3 * fs, pos.z);
        top.add(pearl);
        occupied.push(pos);
      }
    }

    function layoutCustom() {
      addBaseBorder(tierState[0].radius, fs * 1.02);
      // Правая половина — розетки и листья, левая — ягоды, шоколад и жемчужины.
      // Надпись и свечи остаются на свободном переднем плане.
      const rosetteSpots = [
        { phi: 1.72, rad: 0.62, s: 0.15 },
        { phi: 2.08, rad: 0.48, s: 0.185 },
        { phi: 2.44, rad: 0.64, s: 0.17 },
        { phi: 2.82, rad: 0.5, s: 0.19 },
        { phi: 3.12, rad: 0.68, s: 0.145 }
      ];
      rosetteSpots.forEach((spot) => {
        const pos = polarOnTop(R * spot.rad, spot.phi);
        addRosette(pos.x, pos.z, R * spot.s * fs);
        occupied.push({ x: pos.x, z: pos.z, r: R * spot.s * fs * 1.05 });
      });
      addLeaves(4, 1.75, 3.15);
      const left = (rMin, rMax, r, margin) => berryZone(rMin, rMax, {
        phiStart: 3.34, phiEnd: 4.92, r, margin: margin == null ? 0.08 : margin
      });
      const reserve = (pos, r) => occupied.push({ x: pos.x, z: pos.z, r });
      for (let i = 0; i < 3; i++) {
        const pos = place(left(0.34, 0.8, 1.05 * fs));
        if (!pos) break;
        reserve(pos, 1.05 * fs);
        addStrawberry(pos.x, pos.z, rng.range(0.86, 1.0) * fs);
      }
      for (let i = 0; i < 4; i++) {
        const pos = place(left(0.32, 0.82, 0.95 * fs));
        if (!pos) break;
        reserve(pos, 0.95 * fs);
        addRaspberry(pos.x, pos.z, rng.range(0.92, 1.06) * fs);
      }
      for (let i = 0; i < 6; i++) {
        const pos = place(left(0.3, 0.84, 0.72 * fs, 0.06));
        if (!pos) break;
        reserve(pos, 0.72 * fs);
        addBlueberry(pos.x, pos.z, rng.range(0.94, 1.12) * fs);
      }
      const shardMat = materials.chocolateMaterial('dark');
      for (let i = 0; i < 2; i++) {
        const pos = place(left(0.34, 0.76, 1.0 * fs));
        if (!pos) break;
        const shard = new THREE.Mesh(shardGeo, shardMat);
        shard.scale.setScalar(rng.range(0.72, 0.95) * fs);
        shard.position.set(pos.x, 0.02, pos.z);
        shard.rotation.set(rng.range(-0.14, 0.05), rng.range(-0.5, 0.5), rng.range(-0.22, 0.22));
        shard.castShadow = true;
        shard.name = 'chocolate-shard';
        top.add(shard);
        occupied.push({ x: pos.x, z: pos.z, r: 0.95 * fs });
      }
      for (let i = 0; i < 5; i++) {
        const pos = place(left(0.3, 0.84, 0.36 * fs, 0.05));
        if (!pos) break;
        const pearl = createPearl({ materials, radius: rng.range(0.28, 0.38) * fs, geometry: pearlGeo });
        pearl.position.set(pos.x, 0.28 * fs, pos.z);
        top.add(pearl);
        occupied.push({ x: pos.x, z: pos.z, r: 0.36 * fs });
      }
      const mac = place(left(0.38, 0.62, 2.2 * fs));
      if (mac) {
        addMacaron(mac.x, mac.z, 0.88 * fs, rng.next() < 0.5 ? 'pistachio' : 'raspberry');
        occupied.push({ x: mac.x, z: mac.z, r: 2.2 * fs });
      }
    }

    /* Дополнения */
    if (cfg.candles) {
      const spots = [
        { x: -0.27 * R, z: -0.17 * R, a: '#873C43' },
        { x: 0, z: -0.3 * R, a: '#C9A15B' },
        { x: 0.27 * R, z: -0.17 * R, a: '#7F9274' }
      ];
      spots.forEach((spot, i) => {
        const candle = createCandle({
          materials, colorA: spot.a, colorB: '#F3E7D5', seed: 11 + i,
          geometry: candleGeo, flameGeo, flameInnerGeo
        });
        candle.position.set(spot.x, 0.02, spot.z);
        candle.scale.set(rng.range(0.82, 0.98), rng.range(0.56, 0.66), 0.9);
        candle.rotation.y = rng.range(0, Math.PI * 2);
        top.add(candle);
        occupied.push({ x: spot.x, z: spot.z, r: 0.85 * fs });
      });
      if (profile.flameLight) {
        const light = new THREE.PointLight('#FFB067', 0.35, 17, 2);
        light.position.set(0, 5.2, -0.24 * R);
        light.name = 'candle-glow';
        top.add(light);
      }
    }

    if (cfg.decorations && cfg.decorations.indexOf('topper') !== -1) {
      const pos = findFreeSpot(rng, {
        phiStart: Math.PI - 0.22, phiEnd: Math.PI + 0.22,
        rMin: R * 0.56, rMax: R * 0.65, r: 1.0 * fs, margin: 0.25, inside: R * 0.82
      }, occupied, 30) || {x: 0, z: -0.61 * R};
      if (pos) {
        const topper = createTopper({ materials, color: '#873C43', heartGeo: topperHeartGeo });
        topper.position.set(pos.x, 0.02, pos.z);
        topper.scale.setScalar(0.82 * fs);
        topper.rotation.y = rng.range(-0.1, 0.1);
        top.add(topper);
        occupied.push({ x: pos.x, z: pos.z, r: 1.05 * fs });
      }
    }

    const layouts = { minimal: layoutMinimal, vintage: layoutVintage, berries: layoutBerries, chocolate: layoutChocolate, custom: layoutCustom };
    (layouts[cfg.exterior] || layoutMinimal)();

    if (cfg.decorations && cfg.decorations.indexOf('decor') !== -1) {
      const zone = (r) => berryZone(0.36, 0.72, { r, margin: 0.24 });
      const pos = place(zone(2.15 * fs));
      if (pos) {
        const kind = rng.next() < 0.5 ? 'pistachio' : 'raspberry';
        addMacaron(pos.x, pos.z, 0.88 * fs, kind);
        occupied.push({ x: pos.x, z: pos.z, r: 2.25 * fs });
      }
      for (let i = 0; i < 2; i++) {
        const p = place(zone(1.95 * fs));
        if (!p) break;
        occupied.push(p);
        addStrawberry(p.x, p.z, rng.range(0.84, 0.98) * fs);
      }
      const rp = place(zone(1.15 * fs));
      if (rp) { occupied.push(rp); addRaspberry(rp.x, rp.z, 1.0 * fs); }
      const bp = place(berryZone(0.34, 0.74, { r: 0.78 * fs, margin: 0.12 }));
      if (bp) { occupied.push(bp); addBlueberry(bp.x, bp.z, 1.0 * fs); }
    }

    // Ободок на открытой ступени поддерживает верхний ярус.
    if (tierState.length > 1 && cfg.exterior !== 'minimal') {
      const edge = R + 0.17;
      const border = buildShellBorder({radius: edge, y: tierState.at(-1).baseY + 0.035,
        count: Math.round(2*Math.PI*edge / 1.35), geometry: shellGeo, material: pipingMat});
      decorRoot.add(border);
    }
    decorHeight = new THREE.Box3().setFromObject(top).max.y - topSurfaceY;
    if (cut) {
      // Не оставляем декор висеть в вырезанном секторе.
      const missing = (x,z) => {
        const a = Math.atan2(x,z) - CUT_CENTER;
        return Math.abs(Math.atan2(Math.sin(a),Math.cos(a))) < CUT_GAP/2;
      };
      for (const child of top.children) {
        if (!child.isInstancedMesh && missing(child.position.x, child.position.z)) child.visible = false;
      }
      const m = new THREE.Matrix4();
      decorRoot.traverse(obj => {
        if (obj.name !== 'shell-border') return;
        let kept = 0;
        for (let i=0; i<obj.count; i++) {
          obj.getMatrixAt(i,m);
          if (!missing(m.elements[12],m.elements[14])) obj.setMatrixAt(kept++,m);
        }
        obj.count = kept;
        obj.instanceMatrix.needsUpdate = true;
      });
    }
    // Лёгкая проверка: декор не выходит за пределы верхней плоскости
    decorRoot.traverse((obj) => {
      if (obj.isMesh) { obj.frustumCulled = true; }
    });
  }

  /* ---------- Надпись ---------- */

  function clearInscription() {
    disposeObject3D(inscriptionGroup, (m) => materials.disposeMaterial(m));
    while (inscriptionGroup.children.length) inscriptionGroup.remove(inscriptionGroup.children[0]);
    if (inscriptionTexture) {
      inscriptionTexture.dispose();
      inscriptionTexture = null;
    }
  }

  async function updateInscription() {
    const token = ++inscriptionToken;
    clearInscription();
    if (!cfg.inscription.enabled || !cfg.inscription.text) {
      if (typeof onUpdate === 'function') onUpdate();
      return;
    }
    const lines = layoutInscription(cfg.inscription.text, 14);
    if (!lines.length) return;
    await ensureInscriptionFont(cfg.inscription.text);
    if (token !== inscriptionToken || modelDisposed) return;
    const drawn = createInscriptionTexture(lines, cfg.inscription.color, Math.min(8, profile.anisotropy || 4));
    if (token !== inscriptionToken || modelDisposed) { drawn.texture.dispose(); return; }
    inscriptionTexture = drawn.texture;

    // У «винтажного» оформления по краю верха идёт бордюр из безе — надпись
    // должна помещаться внутри него, не наезжая на бусины.
    const maxW = topRadius * (cfg.exterior === 'vintage' ? 1.08 : 1.36);
    let w = maxW;
    let h = w / drawn.aspect;
    const maxH = topRadius * (cfg.exterior === 'vintage' ? 0.38 : 0.44);
    if (h > maxH) { h = maxH; w = h * drawn.aspect; }

    // Надпись — не плоская картинка, а декаль, повторяющая купол крема:
    // вершины сетки садятся на реальную высоту глазури с учётом ряби от шпателя.
    const at = polarOnTop(topRadius * 0.47, DEFAULT_THETA);
    const lastTier = tierState[tierState.length - 1];
    const H = lastTier ? lastTier.height : 10;
    const corner = Math.min(0.42, H * 0.105, topRadius * 0.09);
    const dome = topRadius * 0.03;
    const c0 = dome * (1 - Math.pow((topRadius - corner) / topRadius, 2));
    const phase = ((cfg.seed >>> 0) % 6283) / 1000;
    const surfaceLift = function (x, z) {
      const rr = Math.min(1, Math.sqrt(x * x + z * z) / topRadius);
      const ang = Math.atan2(x, z);
      const wave = (0.05 * Math.sin(4 * ang + rr * 4.5 + phase) * 0.6
        + 0.032 * Math.sin(7 * ang - rr * 8 + 1.3 + phase * 0.5)) * (1 - rr * rr);
      return dome * (1 - rr * rr) - c0 + (cfg.exterior === 'chocolate' ? 0.115 : wave);
    };
    const geo = new THREE.PlaneGeometry(w, h, 22, 10);
    geo.rotateX(-Math.PI / 2);
    const pos = geo.attributes.position;
    const cosT = Math.cos(DEFAULT_THETA), sinT = Math.sin(DEFAULT_THETA);
    for (let i = 0; i < pos.count; i++) {
      const lx = pos.getX(i), lz = pos.getZ(i);
      const wx = at.x + lx * cosT + lz * sinT;
      const wz = at.z - lx * sinT + lz * cosT;
      pos.setXYZ(i, wx, topSurfaceY + surfaceLift(wx, wz) + 0.03, wz);
    }
    pos.needsUpdate = true;
    geo.computeVertexNormals();
    const mat = materials.inscription(drawn.texture);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.renderOrder = 6;
    mesh.name = 'inscription';
    mesh.visible = !cut;
    inscriptionGroup.add(mesh);
    if (typeof onUpdate === 'function') onUpdate();
  }

  /* ---------- Публичные методы ---------- */

  function setCut(nextCut) {
    const value = Boolean(nextCut);
    if (value === cut) return false;
    cut = value;
    applyCutVisibility();
    rebuildDecor();
    return true;
  }

  function update(nextConfig, changes) {
    if (modelDisposed) return;

    cfg = nextConfig;
    const list = changes || ['all'];
    const has = (key) => list.indexOf(key) !== -1 || list.indexOf('all') !== -1;

    if (has('size')) {
      applyFrostingColor();
      rebuildGeometry();
      rebuildDecor();
      updateInscription();
      return;
    }
    if (has('exterior')) applyFrostingColor();
    if (has('exterior') || has('seed') || has('additions') || has('inscription')) rebuildDecor();
    if (has('base')) rebuildInterior();
    if (has('inscription') || has('exterior') || has('seed')) updateInscription();

  }

  function dispose() {
    modelDisposed = true;
    inscriptionToken++;
    clearInscription();
    disposeObject3D(root, (m) => materials.disposeMaterial(m));
    if (activeBerryKit) { activeBerryKit.dispose(); activeBerryKit = null; }
    sharedGeos.forEach((g) => g.dispose());
    materials.disposeMaterial(frostingMat);
    materials.disposeMaterial(pipingMat);
    if (root.parent) root.parent.remove(root);
  }

  /* Первичная сборка */
  rebuildGeometry();
  rebuildDecor();
  updateInscription();

  return {
    root,
    get group() { return root; },
    get profile() { return profile; },
    get state() {
      const baseRadius = tierState.length
        ? Math.max.apply(null, tierState.map((t) => t.radius))
        : topRadius;

      // Границы кадра: подставка целиком плюс реальная высота декора сверху.
      // Рамка не зависит от того, включён ли разрез, поэтому камера не дёргается.
      return {
        topRadius,
        baseRadius,
        topSurfaceY,
        cut,
        frameRadius: baseRadius + 3.0,
        frameBottom: -7.2,
        frameTop: topSurfaceY + Math.max(1.5, decorHeight + 0.15),
        tiers: tierState.map((t) => ({ radius: t.radius, height: t.height, baseY: t.baseY }))
      };
    },
    setCut,
    update,
    dispose,
    focus: { root }
  };
}
