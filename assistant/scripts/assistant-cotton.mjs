import { deflateSync } from 'node:zlib';
import * as THREE from 'three';

// Fine, continuous cotton pile shading. No alpha transparency or dark flecks.
export function cottonUVs(geometry) {
  // Cylindrical coordinates keep the pile isotropic on both the belly and
  // sides. A planar projection stretched into horizontal streaks in profile.
  if (geometry.index) geometry.copy(geometry.toNonIndexed());
  geometry.computeBoundingBox();
  const size = geometry.boundingBox.getSize(new THREE.Vector3());
  const center = geometry.boundingBox.getCenter(new THREE.Vector3());
  const repeats = Math.max(1, Math.round(Math.PI * (size.x + size.z) * .5 * 1.7));
  const p = geometry.attributes.position;
  const uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) {
    uv[i * 2] = (Math.atan2(p.getZ(i) - center.z, p.getX(i) - center.x) / (2 * Math.PI) + .5) * repeats;
    uv[i * 2 + 1] = p.getY(i) * 1.7;
  }
  for (let i = 0; i < p.count; i += 3) {
    const values = [uv[i * 2], uv[(i + 1) * 2], uv[(i + 2) * 2]];
    if (Math.max(...values) - Math.min(...values) > repeats * .5) {
      for (let j = 0; j < 3; j++) if (uv[(i + j) * 2] < repeats * .5) uv[(i + j) * 2] += repeats;
    }
  }
  geometry.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
}

function crc32(bytes) {
  let crc = 0xffffffff;
  for (const byte of bytes) {
    crc ^= byte;
    for (let i = 0; i < 8; i++) crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
  }
  return (crc ^ 0xffffffff) >>> 0;
}
function chunk(type, data) {
  const header = Buffer.alloc(8), checksum = Buffer.alloc(4);
  header.writeUInt32BE(data.length); header.write(type, 4);
  checksum.writeUInt32BE(crc32(Buffer.concat([Buffer.from(type), data])));
  return Buffer.concat([header, data, checksum]);
}
function normalPNG(size = 512) {
  let seed = 84219;
  const rng = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
  const height = new Float32Array(size * size);
  // Smoothed multiscale tufts create a fine soft nap, not pixel noise.
  for (const [frequency, amplitude] of [[24, .55], [56, .30], [112, .12], [200, .03]]) {
    const grid = Float32Array.from({ length: frequency * frequency }, rng);
    const smooth = t => t * t * t * (t * (t * 6 - 15) + 10);
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      const gx = x / size * frequency, gy = y / size * frequency;
      const ix = Math.floor(gx), iy = Math.floor(gy), u = smooth(gx - ix), v = smooth(gy - iy);
      const at = (a, b) => grid[(b % frequency) * frequency + a % frequency];
      const a = at(ix, iy) * (1 - u) + at(ix + 1, iy) * u;
      const b = at(ix, iy + 1) * (1 - u) + at(ix + 1, iy + 1) * u;
      height[y * size + x] += amplitude * (a * (1 - v) + b * v);
    }
  }
  const scanlines = Buffer.alloc((size * 3 + 1) * size);
  const at = (x, y) => height[((y + size) % size) * size + (x + size) % size];
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const dx = (at(x + 1, y) - at(x - 1, y)) * 3.8;
    const dy = (at(x, y + 1) - at(x, y - 1)) * 3.8;
    const norm = Math.hypot(dx, dy, 1), i = y * (size * 3 + 1) + 1 + x * 3;
    scanlines[i] = Math.round((-.5 * dx / norm + .5) * 255);
    scanlines[i + 1] = Math.round((-.5 * dy / norm + .5) * 255);
    scanlines[i + 2] = Math.round((.5 / norm + .5) * 255);
  }
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(size); ihdr.writeUInt32BE(size, 4); ihdr[8] = 8; ihdr[9] = 2;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(scanlines)), chunk('IEND', Buffer.alloc(0))]);
}

export function embedCottonNormal(arrayBuffer) {
  const input = Buffer.from(arrayBuffer), jsonLength = input.readUInt32LE(12);
  const json = JSON.parse(input.subarray(20, 20 + jsonLength).toString());
  const binStart = 20 + jsonLength + 8;
  const oldBin = input.subarray(binStart, binStart + input.readUInt32LE(20 + jsonLength));
  const texture = normalPNG();
  const imageOffset = oldBin.length;
  json.bufferViews ??= [];
  const view = json.bufferViews.length;
  json.bufferViews.push({ buffer: 0, byteOffset: imageOffset, byteLength: texture.length });
  json.images = [{ bufferView: view, mimeType: 'image/png', name: 'Fine cotton nap' }];
  json.samplers = [{ magFilter: 9729, minFilter: 9987, wrapS: 10497, wrapT: 10497 }];
  json.textures = [{ sampler: 0, source: 0 }];
  for (const material of json.materials) if (material.name === 'Opaque cotton azure') material.normalTexture = { index: 0, scale: .40 };
  const rawBin = Buffer.concat([oldBin, texture]);
  const bin = Buffer.concat([rawBin, Buffer.alloc((4 - rawBin.length % 4) % 4)]);
  json.buffers[0].byteLength = rawBin.length;
  const rawJSON = Buffer.from(JSON.stringify(json));
  const jsonBytes = Buffer.concat([rawJSON, Buffer.alloc((4 - rawJSON.length % 4) % 4, 32)]);
  const header = Buffer.alloc(20); header.writeUInt32LE(0x46546c67); header.writeUInt32LE(2, 4); header.writeUInt32LE(28 + jsonBytes.length + bin.length, 8); header.writeUInt32LE(jsonBytes.length, 12); header.writeUInt32LE(0x4e4f534a, 16);
  const binHeader = Buffer.alloc(8); binHeader.writeUInt32LE(bin.length); binHeader.writeUInt32LE(0x004e4942, 4);
  return { glb: Buffer.concat([header, jsonBytes, binHeader, bin]), texture };
}
