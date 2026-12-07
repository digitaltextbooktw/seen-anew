import * as THREE from 'three';
import { G, mat, lathe, torus, put } from './kit.js';

export function softServe() {
  const g = G();
  const cream = '#fff1d5', wafer = '#c89455';
  g.add(lathe([[0,0],[0.018,0.015],[0.23,0.61],[0.235,0.64],[0,0.64]], wafer, 32));
  g.add(put(torus(0.229,0.018,'#dfb478',6,32),0,0.625,0,Math.PI/2));

  // Raised diamond lattice follows the cone instead of floating in front of it.
  const lattice = [];
  const point = (t, angle) => {
    const y = 0.06+t*0.55, radius = 0.018+(y-0.015)/0.595*0.212+0.002;
    return [Math.cos(angle)*radius,y,Math.sin(angle)*radius];
  };
  for (const direction of [-1,1]) for (let line=0;line<10;line++) {
    for (let j=0;j<18;j++) {
      const t=j/18, next=(j+1)/18;
      const a=line*Math.PI/5+direction*t*2.1;
      const b=line*Math.PI/5+direction*next*2.1;
      const p=point(t,a-0.025), q=point(t,a+0.025);
      const r=point(next,b-0.025), s=point(next,b+0.025);
      lattice.push(...p,...r,...q,...q,...r,...s);
    }
  }
  const waffle = new THREE.BufferGeometry();
  waffle.setAttribute('position',new THREE.Float32BufferAttribute(lattice,3));
  waffle.computeVertexNormals();
  g.add(new THREE.Mesh(waffle,mat('#e5b977')));

  // One closed surface: spiral ridges flow into a curved, tapered peak.
  const positions=[], indices=[], levels=60, sides=28;
  for (let i=0;i<=levels;i++) {
    const t=i/levels, y=0.62+t*0.65;
    const envelope=0.245*Math.pow(1-t,0.72);
    for (let j=0;j<sides;j++) {
      const angle=j/sides*Math.PI*2;
      const radius=envelope*(1+0.23*Math.cos(angle-t*Math.PI*2*3.5));
      positions.push(Math.cos(angle)*radius+0.075*Math.pow(t,7),y,Math.sin(angle)*radius);
    }
  }
  for (let i=0;i<levels;i++) for (let j=0;j<sides;j++) {
    const a=i*sides+j,b=i*sides+(j+1)%sides,c=a+sides,d=b+sides;
    indices.push(a,c,b,b,c,d);
  }
  for (let j=1;j<sides-1;j++) indices.push(0,j,j+1);
  const swirl=new THREE.BufferGeometry();
  swirl.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
  swirl.setIndex(indices);
  swirl.computeVertexNormals();
  g.add(new THREE.Mesh(swirl,mat(cream)));
  return g;
}
