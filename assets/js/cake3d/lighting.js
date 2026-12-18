/* Студийное освещение: мягкий рисующий свет, заполнение, контровой свет
   и собственное процедурное окружение для реалистичных отражений. */

import * as THREE from '../../vendor/three/three.module.js';

/* Панель-софтбокс с яркостью выше 1 (HDR-подобная) для PMREM */
function softbox(w, h, rgb, position, lookAt) {
  const mat = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide });
  mat.color.setRGB(rgb[0], rgb[1], rgb[2]);
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
  mesh.position.set(position[0], position[1], position[2]);
  mesh.lookAt(lookAt[0], lookAt[1], lookAt[2]);
  return mesh;
}

export function buildStudioEnvironment(renderer, size) {
  const envScene = new THREE.Scene();
  const roomGeo = new THREE.SphereGeometry(60, 24, 16);
  const roomMat = new THREE.MeshBasicMaterial({ side: THREE.BackSide });
  roomMat.color.setRGB(0.34, 0.29, 0.25);
  envScene.add(new THREE.Mesh(roomGeo, roomMat));

  // Тёплый «пол» студии
  const floorMat = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide });
  floorMat.color.setRGB(0.55, 0.47, 0.4);
  const floor = new THREE.Mesh(new THREE.CircleGeometry(40, 32), floorMat);
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = -14;
  envScene.add(floor);

  // Большой рисующий софтбокс сверху-слева
  envScene.add(softbox(30, 22, [9.2, 8.6, 7.9], [-18, 22, 18], [0, 4, 0]));
  // Узкая полоса справа — мягкие блики на креме и шоколаде
  envScene.add(softbox(9, 34, [4.2, 3.9, 3.6], [26, 10, 6], [0, 4, 0]));
  // Контровая полоса сзади
  envScene.add(softbox(24, 11, [6.4, 6.2, 6.6], [2, 17, -28], [0, 5, 0]));
  // Слабое заполнение спереди
  envScene.add(softbox(24, 10, [1.5, 1.4, 1.3], [0, 5, 30], [0, 5, 0]));

  const pmrem = new THREE.PMREMGenerator(renderer);
  const target = pmrem.fromScene(envScene, 0.035, 0.1, 140);
  const texture = target.texture;

  envScene.traverse((obj) => {
    if (obj.geometry) obj.geometry.dispose();
    if (obj.material) obj.material.dispose();
  });
  pmrem.dispose();
  void size;
  return { texture, target };
}

export function buildStudioLights(profile) {
  const group = new THREE.Group();
  group.name = 'studio-lights';

  const key = new THREE.DirectionalLight('#FFF1DF', 2.45);
  key.position.set(-24, 38, 30);
  key.target.position.set(0, 9, 0);
  key.castShadow = true;
  key.shadow.camera.left = -27;
  key.shadow.camera.right = 27;
  key.shadow.camera.top = 30;
  key.shadow.camera.bottom = -27;
  key.shadow.camera.near = 2;
  key.shadow.camera.far = 140;
  key.shadow.bias = -0.0003;
  key.shadow.normalBias = 0.03;
  key.shadow.radius = 3;
  group.add(key, key.target);

  const fill = new THREE.DirectionalLight('#FFE9DD', 0.24);
  fill.position.set(30, 14, 24);
  fill.target.position.set(0, 8, 0);
  group.add(fill, fill.target);

  const rim = new THREE.DirectionalLight('#F4ECFF', 0.62);
  rim.position.set(-6, 22, -34);
  rim.target.position.set(0, 11, 0);
  group.add(rim, rim.target);

  const hemi = new THREE.HemisphereLight('#FFF7EC', '#B7A694', 0.12);
  group.add(hemi);

  let currentProfile = profile;
  let shadowType = null;

  function applyProfile(next) {
    currentProfile = next;
    const size = next.shadowMap;
    key.shadow.mapSize.set(size, size);
    if (key.shadow.map) {
      key.shadow.map.dispose();
      key.shadow.map = null;
    }
    shadowType = next.shadowType === 'basic' ? THREE.BasicShadowMap : THREE.PCFShadowMap;
    key.castShadow = next.shadowMap > 0;
  }
  applyProfile(profile);

  return {
    group, key, fill, rim, hemi,
    get profile() { return currentProfile; },
    get shadowType() { return shadowType; },
    applyProfile,
    dispose() {
      if (key.shadow.map) { key.shadow.map.dispose(); key.shadow.map = null; }
    }
  };
}
