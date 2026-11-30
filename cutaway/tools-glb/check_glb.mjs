// Checks a game GLB: Khronos validator (errors/warnings), re-import in three.js (skinned meshes, bones, clips),
// skin weights (unweighted vertices, weight sums, influences per vertex), triangles against the budget.
// Usage: node check_glb.mjs <file.glb> <triangle budget>
import fs from 'node:fs';
import validator from 'gltf-validator';
import * as THREE from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {MeshoptDecoder} from 'meshoptimizer';
await MeshoptDecoder.ready;
const [file, budget] = [process.argv[2], Number(process.argv[3] ?? 15000)];
const buf = fs.readFileSync(file);
const rep = await validator.validateBytes(new Uint8Array(buf));
const R = [];
const ok = (name, pass, detail) => R.push(`${pass ? 'PASS' : 'FAIL'}  ${name}: ${detail}`);
ok('validator', rep.issues.numErrors === 0, `${rep.issues.numErrors} errors, ${rep.issues.numWarnings} warnings`);
const gltf = await new Promise((res, rej) => new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parse(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength), '', res, rej));
const skinned = [];
gltf.scene.traverse((o) => o.isSkinnedMesh && skinned.push(o));
ok('re-import', skinned.length > 0, `${skinned.length} skinned meshes, ${skinned[0]?.skeleton.bones.length} bones`);
let tris = 0, verts = 0, unweighted = 0, badSum = 0, maxInf = 0;
for (const m of skinned) {
  const g = m.geometry;
  tris += (g.index ? g.index.count : g.attributes.position.count) / 3;
  const w = g.attributes.skinWeight;
  for (let i = 0; i < w.count; i++) {
    const a = [w.getX(i), w.getY(i), w.getZ(i), w.getW(i)];
    const s = a.reduce((x, y) => x + y, 0);
    const inf = a.filter((x) => x > 1e-6).length;
    verts++;
    if (inf === 0) unweighted++;
    if (Math.abs(s - 1) > 1e-3) badSum++;
    maxInf = Math.max(maxInf, inf);
  }
}
ok('triangles', tris <= budget, `${tris} (budget ${budget})`);
ok('unweighted vertices', unweighted === 0, `${unweighted} of ${verts}`);
ok('weights sum to 1', badSum === 0, `${badSum} off`);
ok('influences per vertex', maxInf <= 4, `max ${maxInf}`);
const want = {idle: 6.4, walk: 1.15, break_apart: 2.0};
for (const [n, d] of Object.entries(want)) {
  const c = gltf.animations.find((a) => a.name === n);
  ok(`clip ${n}`, !!c && Math.abs(c.duration - d) < 1e-3, c ? `${c.duration.toFixed(3)} s, ${c.tracks.length} tracks` : 'missing');
}
// a clip's first and last frames must match for the loops
for (const n of ['idle', 'walk']) {
  const c = gltf.animations.find((a) => a.name === n);
  let worst = 0;
  for (const t of c.tracks) {
    const k = t.getValueSize();
    const v = t.values;
    for (let j = 0; j < k; j++) worst = Math.max(worst, Math.abs(v[j] - v[v.length - k + j]));
  }
  ok(`loop seam ${n}`, worst < 1e-3, `max first/last difference ${worst.toExponential(2)}`);
}
const mats = new Set(skinned.map((m) => m.material.name));
ok('draw calls', skinned.length <= 20, `${skinned.length} meshes, ${mats.size} materials`);
console.log(R.join('\n'));
console.log(`${R.filter((x) => x.startsWith('PASS')).length} of ${R.length} PASS`);
