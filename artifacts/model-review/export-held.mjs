import { registerHooks } from 'node:module';
import { writeFileSync } from 'node:fs';
registerHooks({resolve(s,c,next){return s==='three'?{url:new URL('./three.mjs',import.meta.url).href,shortCircuit:true}:next(s,c);}});
const THREE=await import('./three.mjs');
const {getAsset,buildAsset}=await import('../../site_v2/js/models/index.js');
const ids=['softserve','cake','rice','spoon','chopsticks','fork','schoolbag','bubbletea','corn','waterbottle','ballpointpen'];
const output=[];
for(const id of ids){
  const group=new THREE.Group();
  for(const [personId,hand,x] of [['person','r',-0.4],['kid','l',0.4]]){
    const model=buildAsset(personId,'stand',{held:{[hand]:{assetId:id}}});
    model.scale.setScalar(getAsset(personId).size/2);
    model.position.x=x;group.add(model);
  }
  group.updateMatrixWorld(true);
  const faces=[];
  group.traverse(mesh=>{
    if(!mesh.isMesh)return;
    const pos=mesh.geometry.attributes.position,idx=mesh.geometry.index;
    const vertices=Array.from({length:pos.count},(_,i)=>new THREE.Vector3().fromBufferAttribute(pos,i).applyMatrix4(mesh.matrixWorld).toArray());
    const color=mesh.material.color.clone().convertLinearToSRGB().toArray().map(v=>Math.round(v*255));
    for(let i=0;i<(idx?idx.count:pos.count);i+=3)faces.push([vertices[idx?idx.getX(i):i],vertices[idx?idx.getX(i+1):i+1],vertices[idx?idx.getX(i+2):i+2],color]);
  });
  output.push({id,name:getAsset(id).name,faces});
}
writeFileSync(new URL('./held-audit.json',import.meta.url),JSON.stringify(output));
console.log('Exported 11 held pairs: adult right hand / child left hand');
