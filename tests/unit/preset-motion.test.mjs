import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../../assets/vendor/three/three.module.js';
import {createCamera} from '../../assets/js/cake3d/camera.js';
import {createControls} from '../../assets/js/cake3d/controls.js';

const tier = {
  topRadius:8.25, baseRadius:12.5, topSurfaceY:23.2,
  frameTop:31.2, frameBottom:-7.2, frameRadius:15.5,
  tiers:[{baseY:0.58,radius:12.5,height:12.4},{baseY:13.26,radius:8.25,height:9.94}]
};
for (const reducedMotion of [true,false]) {
  test('Камера с реальным контроллером, reducedMotion=' + reducedMotion, () => {
    const cam = new THREE.PerspectiveCamera(30,1,0.5,420);
    const controls = createControls({element:new EventTarget(), camera:cam, reducedMotion});
    const ctl = createCamera(cam,controls,{reducedMotion});
    for (const aspect of [1.395,0.6,2.1]) {
      cam.aspect = aspect;
      cam.updateProjectionMatrix();
      const fit = ctl.setFraming(tier,aspect,true).fit;
      for (const [view,phi] of [['top',0.22],['close',1.02],['side',1.44],['overview',1.07]]) {
        ctl.setView(view);
        if (!reducedMotion) {
          const start = performance.now();
          for (let i=0;i<200;i++) controls.update(start+16*i);
        }
        const {radius,phi:actual} = controls.spherical;
        assert.ok(Math.abs(radius-fit*(view==='close'?0.68:1))<0.001);
        assert.ok(Math.abs(actual-phi)<0.0001);
        for (const [r,y] of [[15.5,0],[8.06,-7.2],[12.5,13],[8.25,23.2],[5.7,31.2]]) {
          for (let i=0;i<100;i++) {
            const a = i*Math.PI/50;
            const p = new THREE.Vector3(Math.sin(a)*r,y,Math.cos(a)*r).project(cam);
            assert.ok(Math.abs(p.x)<0.98 && Math.abs(p.y)<0.98 && Math.abs(p.z)<1, view+' '+JSON.stringify(p));
          }
        }
      }
    }
    controls.dispose();
  });
}
