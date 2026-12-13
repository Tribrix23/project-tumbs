import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const bytes = await readFile(new URL('../flame-assistant.glb', import.meta.url));
assert.equal(bytes.readUInt32LE(0), 0x46546c67);
assert.equal(bytes.readUInt32LE(8), bytes.length);
const jsonLength = bytes.readUInt32LE(12);
const json = JSON.parse(bytes.subarray(20, 20 + jsonLength).toString());
const binary = bytes.subarray(28 + jsonLength);
assert.equal(json.images?.[0].mimeType, 'image/png', 'Cotton image is embedded');
const imageView = json.bufferViews[json.images[0].bufferView];
assert.deepEqual([...binary.subarray(imageView.byteOffset, imageView.byteOffset + 8)], [137,80,78,71,13,10,26,10]);
assert.ok(json.materials.some(m => m.name === 'Opaque cotton azure' && m.normalTexture), 'Cotton material uses the embedded normal texture');
// Geometry and animation checks run without a browser image decoder. The
// embedded PNG is validated above, then omitted only from this in-memory load.
for (const m of json.materials) delete m.normalTexture;
delete json.images; delete json.textures; delete json.samplers;
const rawJSON = Buffer.from(JSON.stringify(json));
const paddedJSON = Buffer.concat([rawJSON, Buffer.alloc((4 - rawJSON.length % 4) % 4, 32)]);
const header = Buffer.alloc(20); header.writeUInt32LE(0x46546c67); header.writeUInt32LE(2,4); header.writeUInt32LE(28 + paddedJSON.length + binary.length,8); header.writeUInt32LE(paddedJSON.length,12); header.writeUInt32LE(0x4e4f534a,16);
const binHeader = Buffer.alloc(8); binHeader.writeUInt32LE(binary.length); binHeader.writeUInt32LE(0x004e4942,4);
const structural = Buffer.concat([header,paddedJSON,binHeader,binary]);
const gltf = await new GLTFLoader().parseAsync(structural.buffer.slice(structural.byteOffset, structural.byteOffset + structural.byteLength), '');
const root = gltf.scene;
root.updateMatrixWorld(true);
root.traverse(object => {
  if (!object.isMesh) return;
  assert.equal(object.material.transparent, false, `${object.name} must be opaque`);
  assert.equal(object.material.opacity, 1);
  for (const value of object.geometry.attributes.position.array) assert.ok(Number.isFinite(value));
});
const body = root.getObjectByName('Flame_body');
assert.ok(body, 'Body mesh is present');
const geometry = body.geometry, p = geometry.attributes.position, n = geometry.attributes.normal;
const ix = geometry.index ?? new THREE.BufferAttribute(Uint32Array.from({length:p.count},(_,i)=>i),1);
const edges = new Map();
const pointKey = i => [p.getX(i), p.getY(i), p.getZ(i)].map(v => Math.round(v * 1e7)).join(',');
const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
let outward = 0, triangles = 0, volume = 0;
for (let i = 0; i < ix.count; i += 3) {
  const ids = [ix.getX(i), ix.getX(i + 1), ix.getX(i + 2)];
  const keys = ids.map(pointKey);
  for (let e = 0; e < 3; e++) {
    const key = [keys[e], keys[(e + 1) % 3]].sort().join('|');
    edges.set(key, (edges.get(key) ?? 0) + 1);
  }
  a.fromBufferAttribute(p, ids[0]); b.fromBufferAttribute(p, ids[1]); c.fromBufferAttribute(p, ids[2]);
  volume += a.dot(b.clone().cross(c)) / 6;
  const face = b.clone().sub(a).cross(c.clone().sub(a));
  const normal = ids.reduce((sum, id) => sum.add(new THREE.Vector3().fromBufferAttribute(n, id)), new THREE.Vector3());
  if (face.dot(normal) > 0) outward++;
  triangles++;
}
assert.ok(volume > 0, 'Outward triangle winding encloses a positive volume');
assert.ok(outward / triangles > .999, 'Surface normals agree with outward triangle winding');
const unpaired = [...edges.values()].filter(count => count !== 2).length;
assert.equal(unpaired, 0, `Every body edge belongs to exactly two faces: ${JSON.stringify([...edges.entries()].filter(([,count]) => count !== 2).slice(0,12))}`);
const book = root.getObjectByName('Open_book');
assert.ok(book, 'Book group is present');
const pageDirection = new THREE.Vector3(0, 0, 1).transformDirection(book.matrixWorld);
assert.ok(pageDirection.z < -.9 && pageDirection.y > .2, 'Open pages face inward and upward toward the character');
const bodyBounds = new THREE.Box3().setFromObject(body), bookBounds = new THREE.Box3().setFromObject(book);
const bookGap = bookBounds.min.z - bodyBounds.max.z;
assert.ok(bookGap > .05, 'There is an air gap between the body and the book');
for (const label of ['Left','Right']) {
  assert.equal(root.getObjectByName(`${label}_ivory_outer_cover`).material.name,'Ivory cloth book cover');
  assert.ok(root.getObjectByName(`${label}_navy_trim`));
}
const size = new THREE.Box3().setFromObject(body).getSize(new THREE.Vector3());
assert.ok(size.z / size.x > .9, 'Body has substantial round volume in profile');
const surfaceDepth = (x, side) => {
  const ray = new THREE.Raycaster(new THREE.Vector3(x,1.03+.03,side*2),new THREE.Vector3(0,0,-side));
  return Math.abs(ray.intersectObject(body)[0].point.z);
};
for (const side of [-1,1]) assert.ok(surfaceDepth(0,side)-surfaceDepth(.65,side) > .20, 'Both face and back curve continuously across the width');
for (const label of ['Left','Right']) {
  const arm = root.getObjectByName(`${label}_connected_arm`), hand = root.getObjectByName(`${label}_hand`);
  assert.ok(arm && hand, `${label} arm and hand exist`);
  const side = label === 'Left' ? -1 : 1;
  const rootPoint = new THREE.Vector3(side * .42,-.40,.66).applyMatrix4(body.matrixWorld);
  const ray = new THREE.Raycaster(rootPoint,new THREE.Vector3(0,0,-1));
  const double = body.material.side; body.material.side = THREE.DoubleSide;
  const hits = ray.intersectObject(body); body.material.side = double;
  assert.ok(hits.length > 0, `${label} arm root is embedded in body`);
  const end = new THREE.Vector3(side*.40,-.47,1.18).applyMatrix4(body.matrixWorld);
  assert.ok(end.distanceTo(hand.getWorldPosition(new THREE.Vector3())) < .001, `${label} palm overlaps its arm endpoint`);
}
const undersideAt = (x,z) => new THREE.Raycaster(new THREE.Vector3(x,-1,z),new THREE.Vector3(0,1,0)).intersectObject(body)[0].point.y;
const bottomCenter=undersideAt(0,0);
assert.ok(undersideAt(.60,0)-bottomCenter > .12, 'Underside curves upward toward the sides');
assert.ok(undersideAt(0,.60)-bottomCenter > .12, 'Underside curves upward toward the front and back');
assert.equal(gltf.animations.length, 1);
const mixer = new THREE.AnimationMixer(root);
mixer.clipAction(gltf.animations[0]).play();
mixer.update(2.73);
assert.ok(root.getObjectByName('Left_eye').scale.y < .2, 'Blink animation targets the eye mesh');
console.log(JSON.stringify({ valid: true, opaque: true, bodyClosed: true, outwardNormals: outward, bodyTriangles: triangles, bodyVolume: volume, bookGap, faceAndBackCurved: true, pageDirection: pageDirection.toArray(), idleAndBlink: true, bytes: bytes.length }, null, 2));
export { root };
