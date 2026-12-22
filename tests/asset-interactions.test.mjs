import test from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
registerHooks({ resolve(specifier, context, nextResolve) {
  if (specifier === 'three') return { url: new URL('../artifacts/model-review/three.mjs', import.meta.url).href, shortCircuit: true };
  return nextResolve(specifier, context);
} });
const THREE = await import('../artifacts/model-review/three.mjs');
const { ASSETS, CATEGORIES, getAsset, buildAsset } = await import('../site_v2/js/models/index.js');
const additions = ['softserve','cake','rice','spoon','chopsticks','fork','schoolbag','bubbletea','corn','waterbottle','ballpointpen','flower','milk'];
const close = (a,b,label) => assert.ok(a.distanceTo(b)<1e-7, label);

test('catalog identifiers, categories, sizes and declared poses are valid', () => {
  assert.equal(new Set(ASSETS.map(a=>a.id)).size,ASSETS.length);
  for (const a of ASSETS) {
    assert.ok(CATEGORIES.some(c=>c.id===a.cat),a.id);
    assert.ok(Number.isFinite(a.size) && a.size>0,a.id);
    assert.ok(a.name && typeof a.build==='function',a.id);
    if (a.poses) assert.equal(new Set(a.poses.map(p=>p.id)).size,a.poses.length);
    for (const p of a.poses || [{id:null}]) {
      assert.equal(buildAsset(a.id,p.id).userData.pose,p.id);
    }
  }
});

test('new handheld assets attach to either hand in every adult and child pose and restore from JSON', () => {
  let cases=0;
  for (const id of additions) {
    const a=getAsset(id);
    assert.ok(a.grip,`${id}: missing grip removes item from take menu`);
    const grip=a.grip.at;
    assert.ok(grip?.length===3 && grip.every(Number.isFinite),id);
    for (const personId of ['person','kid']) for (const pose of getAsset(personId).poses) {
      for (const hand of ['l','r']) {
        const saved={assetId:personId,pose:pose.id,held:{[hand]:{assetId:id,pose:null,scale:1.25,stickers:[],as:'test'}}};
        const restored=JSON.parse(JSON.stringify(saved));
        const person=buildAsset(restored.assetId,restored.pose,{held:restored.held});
        person.updateMatrixWorld(true);
        const item=person.userData.held[hand];
        assert.equal(item?.userData.assetId,id,`${personId}/${pose.id}/${hand}/${id}`);
        const inner=item.children[0];
        close(inner.localToWorld(new THREE.Vector3(...grip)),
          person.userData.hands[hand].getWorldPosition(new THREE.Vector3()),`${id}: grip misses palm`);
        // Scene size must agree with a freestanding copy at the saved item scale.
        const actualScale=item.getWorldScale(new THREE.Vector3()).x*getAsset(personId).size;
        assert.ok(Math.abs(actualScale-a.size*1.25)<1e-7,`${id}: held size changes`);
        const first=buildAsset(personId,pose.id,{held:saved.held});
        first.updateMatrixWorld(true);
        const aBox=new THREE.Box3().setFromObject(item);
        const bBox=new THREE.Box3().setFromObject(first.userData.held[hand]);
        close(aBox.min,bBox.min,`${id}: JSON changed minimum bounds`);
        close(aBox.max,bBox.max,`${id}: JSON changed maximum bounds`);
        cases++;
      }
    }
  }
  assert.equal(cases, additions.length * 12);
});

test('new held assets keep grip alignment when joints are repositioned and both hands are occupied', () => {
  for (const id of additions) {
    const person=buildAsset('person','stand',{
      joints:{rSh:[0.5,-0.4,0.6],rEl:[0,-0.2,1],lSh:[-0.5,-0.4,0.6]},
      held:{l:{assetId:id},r:{assetId:id}},
    });
    person.updateMatrixWorld(true);
    for (const hand of ['l','r']) {
      close(person.userData.held[hand].children[0].localToWorld(new THREE.Vector3(...getAsset(id).grip.at)),
        person.userData.hands[hand].getWorldPosition(new THREE.Vector3()),`${id}/${hand}: detached from moved joint`);
    }
    assert.notEqual(person.userData.held.l,person.userData.held.r);
  }
});
