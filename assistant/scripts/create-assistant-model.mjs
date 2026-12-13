import * as THREE from 'three';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import { mkdir, writeFile, copyFile, readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { cottonUVs, embedCottonNormal } from './assistant-cotton.mjs';
import { roundedFlameGeometry } from './assistant-shape.mjs';

// GLTFExporter uses browser FileReader for its binary container, but no canvas
// is required: the cotton PNG is embedded into the binary after export.
globalThis.FileReader = class {
  readAsArrayBuffer(blob) {
    blob.arrayBuffer().then(value => { this.result = value; this.onloadend?.(); });
  }
  readAsDataURL(blob) {
    blob.arrayBuffer().then(value => {
      this.result = `data:${blob.type};base64,${Buffer.from(value).toString('base64')}`;
      this.onloadend?.();
    });
  }
};

const out = fileURLToPath(new URL('../', import.meta.url));
const threeRoot = fileURLToPath(new URL('../', import.meta.resolve('three')));
await mkdir(out, { recursive: true });
const scene = new THREE.Scene();
const mascot = new THREE.Group();
mascot.name = 'FlameAssistant';
mascot.position.y = 1.03;
scene.add(mascot);
const blue = new THREE.MeshStandardMaterial({ name: 'Opaque cotton azure', color: '#16adf4', roughness: 1, transparent: false, opacity: 1 });
const black = new THREE.MeshStandardMaterial({ name: 'Charcoal felt eyes', color: '#11161d', roughness: .9 });
const cream = new THREE.MeshStandardMaterial({ name: 'Ivory paper', color: '#fff2d2', roughness: .94 });
const navy = new THREE.MeshStandardMaterial({ name: 'Navy cloth book cover', color: '#1d3252', roughness: .91 });
const ivoryCover = new THREE.MeshStandardMaterial({ name: 'Ivory cloth book cover', color: '#fff1d7', roughness: .98 });

const bodyGeometry = roundedFlameGeometry(blue);
cottonUVs(bodyGeometry);
function mesh(name, geometry, material, parent = mascot) {
  const result = new THREE.Mesh(geometry, material);
  result.name = name; parent.add(result); return result;
}
const body = mesh('Flame body', bodyGeometry, blue);

// A rounded, fully opaque volume supports the embedded cotton normal map.

function ellipsoid(name, x, y, z, sx, sy, sz, material) {
  const geometry = new THREE.SphereGeometry(1, 36, 28);
  geometry.scale(sx, sy, sz);
  if (material === blue) cottonUVs(geometry);
  const result = mesh(name, geometry, material);
  result.position.set(x, y, z);
  return result;
}
scene.updateMatrixWorld(true);
for (const side of [-1,1]) {
  const ray = new THREE.Raycaster(new THREE.Vector3(side * .18,.03 + mascot.position.y,2),new THREE.Vector3(0,0,-1));
  const hit = ray.intersectObject(body)[0];
  if (!hit) throw new Error('Unable to place an eye on the rounded face');
  const eye = ellipsoid(side < 0 ? 'Left eye' : 'Right eye',side * .18,.03,hit.point.z + .014,.058,.119,.039,black);
  eye.rotation.y = side * .15;
}

const book = new THREE.Group(); book.name = 'Open book'; mascot.add(book);
function bookLeaf(side, width, height, depth, material, label) {
  const vertices = [], faces = [];
  const cols = 24, rows = 8;
  for (let layer = 0; layer < 2; layer++) for (let j = 0; j <= rows; j++) for (let i = 0; i <= cols; i++) {
    const u = i / cols, v = j / rows - .5;
    vertices.push(side * (.009 + width * u), -.66 + v * height + .07 * Math.sin(Math.PI * u) + .025 * u,
      .78 + .115 * Math.sin(u * Math.PI / 2) + depth + (layer ? -.036 : 0));
  }
  const plane = (cols + 1) * (rows + 1);
  for (let layer = 0; layer < 2; layer++) for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
    const a = layer * plane + j * (cols + 1) + i, b = a + 1, c = a + cols + 1, d = c + 1;
    const reverse = (side < 0) !== (layer === 1);
    faces.push(...(reverse ? [a, c, b, b, c, d] : [a, b, c, b, d, c]));
  }
  const edge = [];
  for (let i = 0; i <= cols; i++) edge.push(i);
  for (let j = 1; j <= rows; j++) edge.push(j * (cols + 1) + cols);
  for (let i = cols - 1; i >= 0; i--) edge.push(rows * (cols + 1) + i);
  for (let j = rows - 1; j > 0; j--) edge.push(j * (cols + 1));
  for (let i = 0; i < edge.length; i++) {
    const a = edge[i], b = edge[(i + 1) % edge.length];
    faces.push(...(side > 0 ? [a, a + plane, b, b, a + plane, b + plane] : [a, b, a + plane, b, b + plane, a + plane]));
  }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
  geo.setIndex(faces); geo.computeVertexNormals();
  mesh(label, geo, material, book);
}
for (const side of [-1, 1]) {
  const label = side < 0 ? 'Left' : 'Right';
  bookLeaf(side, .48, .50, -.070, ivoryCover, `${label} ivory outer cover`);
  const trimPoints = [];
  const trimPoint = (u,v) => new THREE.Vector3(side*(.009+.46*u),-.66+v*.47+.07*Math.sin(Math.PI*u)+.025*u,.78+.115*Math.sin(u*Math.PI/2)-.110);
  for(let i=0;i<=18;i++)trimPoints.push(trimPoint(i/18,-.47));
  for(let i=1;i<=12;i++)trimPoints.push(trimPoint(1,-.47+i/12*.94));
  for(let i=17;i>=0;i--)trimPoints.push(trimPoint(i/18,.47));
  mesh(`${label} navy trim`,new THREE.TubeGeometry(new THREE.CatmullRomCurve3(trimPoints),64,.009,8,false),navy,book);
  bookLeaf(side, .448, .435, 0, cream, `${label} curved pages`);
  // Fine page edges help the book read as a volume when turned sideways.
  for (let j = 0; j < 3; j++) bookLeaf(side, .450, .009, -.007 - j * .009, cream, `${label} page edge ${j + 1}`);
}
// Pages face the reader; the outward cover is ivory with a fine navy border.
// Move the whole book forward so there is visible air between it and the body.
for (const child of book.children) child.geometry.translate(0, .66, -.84);
book.position.set(0, -.42, 1.08);
book.scale.setScalar(.85);
book.rotation.set(.32, Math.PI, 0);
for (const side of [-1, 1]) {
  const label = side < 0 ? 'Left' : 'Right';
  // Embed the shoulder into the body and carry the arm continuously to the
  // palm. The palm overlaps the final segment, leaving no floating pieces.
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(side * .42, -.40, .66),
    new THREE.Vector3(side * .43, -.43, .86),
    new THREE.Vector3(side * .42, -.46, 1.05),
    new THREE.Vector3(side * .40, -.47, 1.18),
  ]);
  const armGeometry = new THREE.TubeGeometry(curve, 28, .117, 20, false);
  cottonUVs(armGeometry);
  mesh(`${label} connected arm`, armGeometry, blue);
  const hand = ellipsoid(`${label} hand`, side * .40, -.47, 1.18, .135, .15, .135, blue);
  hand.rotation.z = side * -.18;
}

const clips = [new THREE.AnimationClip('Gentle idle', 4, [
  new THREE.VectorKeyframeTrack('FlameAssistant.position', [0, 1, 2, 3, 4], [0, 1.03, 0, 0, 1.06, 0, 0, 1.03, 0, 0, 1.05, 0, 0, 1.03, 0]),
  ...['Left eye', 'Right eye'].map(name => new THREE.VectorKeyframeTrack(`${name}.scale`, [0, 2.65, 2.73, 2.81, 4], [1, 1, 1, 1, 1, 1, 1, .1, 1, 1, 1, 1, 1, 1, 1])),
])];
const rawGLB = await new GLTFExporter().parseAsync(scene, { binary: true, animations: clips });
const { glb, texture } = embedCottonNormal(rawGLB);
await writeFile(path.join(out, 'cotton-normal.png'), texture);
await writeFile(path.join(out, 'flame-assistant.glb'), Buffer.from(glb));
await copyFile(path.join(out, 'ai-assistant-mascot.png'), path.join(out, 'reference.png'));
await mkdir(path.join(out, 'vendor'), { recursive: true });
for (const file of ['three.module.js', 'three.core.js']) await copyFile(path.join(threeRoot, 'build', file), path.join(out, 'vendor', file));
for (const [source, dest] of [['controls/OrbitControls.js', 'OrbitControls.js'], ['loaders/GLTFLoader.js', 'GLTFLoader.js'], ['utils/BufferGeometryUtils.js', 'BufferGeometryUtils.js'], ['utils/SkeletonUtils.js', 'SkeletonUtils.js']]) {
  let text = await readFile(path.join(threeRoot, 'examples/jsm', source), 'utf8');
  text = text.replaceAll('../utils/BufferGeometryUtils.js', './BufferGeometryUtils.js');
  text = text.replaceAll('../utils/SkeletonUtils.js', './SkeletonUtils.js');
  await writeFile(path.join(out, 'vendor', dest), text);
}
await copyFile(path.join(threeRoot, 'LICENSE'), path.join(out, 'vendor/LICENSE.txt'));
// A standalone viewer also works by double-clicking, with no local server,
// CDN, network requests, or browser file-access configuration required.
const embeddedImports = {};
for (const [key, filename] of [['three', 'three.module.js'], ['three/core', 'three.core.js'], ['assistant-controls', 'OrbitControls.js'], ['assistant-loader', 'GLTFLoader.js'], ['assistant-geometry', 'BufferGeometryUtils.js'], ['assistant-skeleton', 'SkeletonUtils.js']]) {
  let source = await readFile(path.join(out, 'vendor', filename), 'utf8');
  source = source.replaceAll('./three.core.js', 'three/core').replaceAll('./BufferGeometryUtils.js', 'assistant-geometry').replaceAll('./SkeletonUtils.js', 'assistant-skeleton');
  embeddedImports[key] = 'data:text/javascript;base64,' + Buffer.from(source).toString('base64');
}
let viewer = await readFile(path.join(out, 'index.html'), 'utf8');
viewer = viewer.replace(/<script type="importmap">.*?<\/script>/, `<script type="importmap">${JSON.stringify({ imports: embeddedImports })}</script>`)
  .replaceAll('./vendor/OrbitControls.js', 'assistant-controls')
  .replaceAll('./vendor/GLTFLoader.js', 'assistant-loader')
  .replace("'./flame-assistant.glb',gltf", `'data:application/octet-stream;base64,${Buffer.from(glb).toString('base64')}',gltf`);
await writeFile(path.join(out, 'flame-assistant-preview.html'), viewer);
const bounds = new THREE.Box3().setFromObject(scene);
let triangles = 0, meshes = 0;
scene.traverse(o => { if (o.isMesh) { meshes++; triangles += (o.geometry.index?.count ?? o.geometry.attributes.position.count) / 3; } });
console.log(JSON.stringify({ file: path.join(out, 'flame-assistant.glb'), bytes: glb.byteLength, meshes, triangles, bounds: { min: bounds.min.toArray(), max: bounds.max.toArray() } }, null, 2));
