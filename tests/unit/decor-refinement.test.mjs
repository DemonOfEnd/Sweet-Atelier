import test from 'node:test';
import assert from 'node:assert/strict';
import {buildRosetteGeometry, buildShellGeometry} from '../../assets/js/cake3d/generators/piping.js';
import {buildDripGeometry} from '../../assets/js/cake3d/generators/chocolate-drip.js';
for (const [name, build] of [['rosette',()=>buildRosetteGeometry()],['shell',()=>buildShellGeometry()],['drip',()=>buildDripGeometry(.8,3,.3)]]) {
  test(`${name}: finite geometry and consistent triangle normals`,()=>{
    const g=build();
    const p=g.attributes.position, n=g.attributes.normal;
    assert.ok(p.count>100);
    assert.ok([...p.array,...n.array].every(Number.isFinite));
    g.computeBoundingBox();
    assert.ok(g.boundingBox.max.y>g.boundingBox.min.y);
    const idx=g.index?.array;
    let good=0,bad=0;
    for(let i=0;i<(idx?.length??p.count);i+=3){
      const a=idx?idx[i]:i,b=idx?idx[i+1]:i+1,c=idx?idx[i+2]:i+2;
      const u=[p.getX(b)-p.getX(a),p.getY(b)-p.getY(a),p.getZ(b)-p.getZ(a)],v=[p.getX(c)-p.getX(a),p.getY(c)-p.getY(a),p.getZ(c)-p.getZ(a)];
      const cross=[u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]];
      if(Math.hypot(...cross)<1e-8)continue;
      const dot=cross[0]*(n.getX(a)+n.getX(b)+n.getX(c))+cross[1]*(n.getY(a)+n.getY(b)+n.getY(c))+cross[2]*(n.getZ(a)+n.getZ(b)+n.getZ(c));
      if(dot>0)good++;else bad++;
    }
    assert.ok(good>bad*9,`${good} aligned, ${bad} opposed`);
    g.dispose();
  });
}
