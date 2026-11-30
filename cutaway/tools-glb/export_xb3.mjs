// XB-3 game model: builds the robot in game mode (sims/xbow-shared/xbow.js, {game: true}), simplifies each part with
// meshoptimizer toward a triangle budget, merges by material into skinned meshes with one bone per moving part
// (rigid skin: every vertex weight 1.0 to its part's bone), bakes the clips from the film's own pose(), and writes a GLB.
// Usage: node export_xb3.mjs <lod> <out.glb>   (lod 0 = gameplay model, ~15k triangles)
import fs from 'node:fs';
import * as THREE from 'three';
import {GLTFExporter} from 'three/addons/exporters/GLTFExporter.js';
import {mergeVertices, mergeGeometries, toCreasedNormals} from 'three/addons/utils/BufferGeometryUtils.js';
import {MeshoptSimplifier} from 'meshoptimizer';
import {buildXbow, makeMats, pose, LEG, CFG as XCFG} from '../sims/xbow-shared/xbow.js';

// ------------------------------------------------------------ CONFIG
const CFG = {
  // triangle budget per LOD (owner rule: characters about 10-15k; owner approved LOD0 2026-11-30)
  budget: {0: 15000, 1: 5000, 2: 1500},
  // coat per LOD: single plates (0) or one solid band per row with this many segments per slice (1, 2)
  coat: {0: 'plates', 1: 'band', 2: 'band'},
  band: {0: 16, 1: 16, 2: 8},
  // parts smaller than this (bounding radius, metres) are left out: none at LOD0, rivets and bars at 1, small gears and caps at 2 (0.03 left it 90 over budget)
  minRadius: {0: 0, 1: 0.012, 2: 0.04},
  // materials left out per LOD: the maroon cords at LOD2 (hairlines at that distance; with them LOD2 sat 22 over at
  // the 50 mm error ceiling)
  dropMats: {0: [], 1: [], 2: ['lace']},
  // the simplifier works to one absolute error (metres) for every part, searched so the total lands on the budget:
  // even quality everywhere, and thin parts (1 cm gold rims) keep their round section instead of flattening to ribbons
  // parts left unsimplified below this many triangles
  floor: 8,
  // normals are rebuilt after simplifying: faces meeting at more than this angle keep a hard edge (radians); 57 deg
  // keeps gear teeth and box edges crisp and shades the simplified curves smooth (0.6 left facets that sparkled)
  crease: 1.0,
  // clip sample rates (frames per second)
  fps: {idle: 15, walk: 30, break_apart: 30},
  // the walk, as the film's tour (tour_xb.js WALK): GUESS until checked against a Muybridge plate
  walk: {cycle: 1.15, stance: 0.6, v: 0.85, lift: 0.12, bob: 0.022, sway: 0.03},
  // idle: two breaths; the head scan loops on the same length
  idle: 6.4,
  // break_apart length; play it backwards (timeScale -1) to reassemble
  breakApart: 2.0,
};

// GLTFExporter reads Blobs with FileReader, which Node lacks
globalThis.FileReader = class {
  readAsArrayBuffer(b) {
    b.arrayBuffer().then((r) => {
      this.result = r;
      this.onloadend?.();
    });
  }
  readAsDataURL(b) {
    b.arrayBuffer().then((r) => {
      this.result = 'data:application/octet-stream;base64,' + Buffer.from(r).toString('base64');
      this.onloadend?.();
    });
  }
};

const LOD = Number(process.argv[2] ?? 0);
const OUT = process.argv[3] ?? `xb3_lod${LOD}.glb`;
await MeshoptSimplifier.ready;

// ------------------------------------------------------------ build and name the bones (every part that pose() moves)
const M = makeMats();
const root = buildXbow(M, {game: true, coat: CFG.coat[LOD], band: CFG.band[LOD]});
const U = root.userData;
const P = U.parts;
const named = [[root, 'root'], [U.hips, 'hips'], [U.upper, 'upper'], [P.helmet, 'helmet'], [U.crown, 'helmet_crown'], [U.brim, 'helmet_brim'], [P.face, 'face'], [U.visor, 'visor'], [U.eyes[0], 'eye_R'], [U.eyes[1], 'eye_L'], [U.jawGear, 'jaw_gear'], [P.neck, 'neck'], [P.chest, 'chest'], [P.chestFront, 'chest_front'], [P.chestBack, 'chest_back'], [P.skirtF, 'skirt_front'], [P.skirtB, 'skirt_back'], [P.pauldronR, 'pauldron_R'], [P.pauldronL, 'pauldron_L'], [P.armR, 'arm_R'], [P.armL, 'arm_L'], [P.crossbow, 'crossbow'], [U.gear, 'crossbow_gear']];
U.hPlates.forEach((o, i) => named.push([o, `helmet_plate_${i}`]));
U.guard.forEach((o, i) => named.push([o, `helmet_guard_${i}`]));
U.frontRows.forEach((o, i) => named.push([o, `chest_row_${i}`]));
U.gears.forEach((o, i) => named.push([o, `chest_gear_${i}`]));
for (const [k, sd] of [['legR', 'R'], ['legL', 'L']]) {
  const L = U.legs[k];
  named.push([L.root, `leg_${sd}`], [L.thigh, `thigh_${sd}`], [L.knee, `knee_${sd}`], [L.cop, `knee_cop_${sd}`], [L.greave[0], `greave_upper_${sd}`], [L.greave[1], `greave_lower_${sd}`], [L.ankle, `ankle_${sd}`], [L.boot, `boot_${sd}`]);
}
const boneOf = new Map(named.map(([o, n]) => [o, n]));
const objs = named.map(([o]) => o);
const nearest = (o) => {
  for (let p = o; p; p = p.parent) if (boneOf.has(p)) return p;
  return root;
};
const parentBoneObj = (o) => (o === root ? null : nearest(o.parent));

// ------------------------------------------------------------ export materials (glow becomes emissive so glTF keeps it)
const glowCol = new THREE.Color(XCFG.glow);
const expMat = new Map();
const matFor = (m) => {
  if (expMat.has(m)) return expMat.get(m);
  let e;
  if (m.isMeshBasicMaterial) e = new THREE.MeshStandardMaterial({color: 0x000000, emissive: glowCol, emissiveIntensity: XCFG.glowGain, roughness: 1});
  else e = m.clone();
  const name = Object.entries(M).find(([, v]) => v === m)?.[0] ?? 'mat';
  e.name = name;
  // plates are single quads in the game build: show both sides (the inside shows when the coat opens)
  if (name === 'lacquer') e.side = THREE.DoubleSide;
  // glTF has no environment-reflection strength: carried in extras, applied on load (see viewer: applyExtras)
  if (m.envMapIntensity !== undefined && m.envMapIntensity !== 1) e.userData = {envMapIntensity: m.envMapIntensity};
  expMat.set(m, e);
  return e;
};

// ------------------------------------------------------------ geometry: simplify each part, place it at rest, skin it
pose(root, {t: 0, scan: 0});
root.updateMatrixWorld(true);
const meshes = [];
root.traverse((o) => o.isMesh && o.visible && meshes.push(o));
const trisOf = (g) => (g.index ? g.index.count : g.attributes.position.count) / 3;
// positions only, welded, so hard-edged parts (gears, boxes) can be simplified too; normals come back after, creased
const prep = (src) => {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', src.attributes.position.clone());
  if (src.index) g.setIndex(src.index.clone());
  return mergeVertices(g, 1e-6);
};
const simplify = (g, err) => {
  const n = g.index.count / 3;
  let h = g;
  if (n > CFG.floor) {
    const [out] = MeshoptSimplifier.simplify(new Uint32Array(g.index.array), g.attributes.position.array, 3, CFG.floor * 3, err, ['ErrorAbsolute']);
    h = g.clone();
    h.setIndex(new THREE.BufferAttribute(new Uint32Array(out), 1));
  }
  return h;
};
const finish = (g) => mergeVertices(toCreasedNormals(g, CFG.crease), 1e-6);
// leave out the parts too small for this LOD (bounding radius in the world)
const sizeOf = (m) => {
  if (!m.geometry.boundingSphere) m.geometry.computeBoundingSphere();
  return m.geometry.boundingSphere.radius * m.matrixWorld.getMaxScaleOnAxis();
};
const dropMat = new Set(CFG.dropMats[LOD].map((n) => M[n]));
const kept = meshes.filter((m) => sizeOf(m) >= CFG.minRadius[LOD] && !dropMat.has(m.material));
const dropped = meshes.length - kept.length;
const base = kept.map((m) => ({m, g: prep(m.geometry), n: m.isInstancedMesh ? m.count : 1}));
const totalAt = (e) => {
  let tot = 0;
  for (const b of base) tot += trisOf(simplify(b.g, e)) * b.n;
  return tot;
};
// search the smallest shared error (log scale, 0.05 mm .. 50 mm) that keeps the total within the budget
let lo = Math.log(0.00005);
let hi = Math.log(0.05);
for (let i = 0; i < 24; i++) {
  const mid = (lo + hi) / 2;
  if (totalAt(Math.exp(mid)) > CFG.budget[LOD]) lo = mid;
  else hi = mid;
}
const ERR = Math.exp(hi);
const groups = new Map();
const tmp = new THREE.Matrix4();
const iM = new THREE.Matrix4();
for (const b of base) {
  const owner = nearest(b.m);
  const bi = objs.indexOf(owner);
  const g = finish(simplify(b.g, ERR));
  const mats = [];
  if (b.m.isInstancedMesh) for (let i = 0; i < b.m.count; i++) {
    b.m.getMatrixAt(i, iM);
    mats.push(tmp.clone().multiplyMatrices(b.m.matrixWorld, iM));
  }
  else mats.push(b.m.matrixWorld.clone());
  const em = matFor(b.m.material);
  for (const mw of mats) {
    const c = g.clone().applyMatrix4(mw);
    const nv = c.attributes.position.count;
    c.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(new Uint16Array(nv * 4).map((_, j) => (j % 4 === 0 ? bi : 0)), 4));
    c.setAttribute('skinWeight', new THREE.Float32BufferAttribute(new Float32Array(nv * 4).map((_, j) => (j % 4 === 0 ? 1 : 0)), 4));
    if (!groups.has(em)) groups.set(em, []);
    groups.get(em).push(c.index ? c : c);
  }
}

// ------------------------------------------------------------ skeleton at rest
const bones = objs.map((o) => {
  const b = new THREE.Bone();
  b.name = boneOf.get(o);
  return b;
});
const localOf = (o, out) => {
  const p = parentBoneObj(o);
  if (!p) return out.copy(o.matrixWorld);
  return out.copy(p.matrixWorld).invert().multiply(o.matrixWorld);
};
const L4 = new THREE.Matrix4();
objs.forEach((o, i) => {
  localOf(o, L4).decompose(bones[i].position, bones[i].quaternion, bones[i].scale);
  const p = parentBoneObj(o);
  if (p) bones[objs.indexOf(p)].add(bones[i]);
});
// bones and skinned meshes sit at the scene root (glTF: a skinned mesh's parent transforms do not apply)
const scene = new THREE.Scene();
scene.name = 'XB3';
const model = scene;
model.add(bones[0]);
model.updateMatrixWorld(true);
const skeleton = new THREE.Skeleton(bones);
let tris = 0;
for (const [em, list] of groups) {
  const g = mergeGeometries(list.map((c) => (c.index ? c.toNonIndexed() : c)), false);
  const gi = mergeVertices(g, 1e-6);
  tris += gi.index.count / 3;
  const sm = new THREE.SkinnedMesh(gi, em);
  sm.name = `xb3_${em.name}`;
  sm.frustumCulled = true;
  model.add(sm);
  sm.bind(skeleton, new THREE.Matrix4());
}

// ------------------------------------------------------------ clips, baked from pose()
const W = CFG.walk;
const sm3 = (x) => x * x * (3 - 2 * x);
const walkState = (t) => {
  const ph = t / W.cycle;
  const S = W.v * W.cycle;
  const foot = (i) => {
    const s = i === 0 ? -1 : 1;
    const u = (((ph + (i === 0 ? 0 : 0.5)) % 1) + 1) % 1;
    let zo;
    let lift = 0;
    let toe = 0;
    if (u < W.stance) zo = S * (0.5 * W.stance - u);
    else {
      const q = (u - W.stance) / (1 - W.stance);
      zo = S * (-0.5 * W.stance + W.stance * sm3(q));
      lift = W.lift * Math.sin(Math.PI * q);
      toe = 0.35 * Math.sin(Math.PI * q) * Math.min(1, S / 0.4);
    }
    return {p: [LEG.ankX * s, LEG.ankY + lift, zo], toe};
  };
  const f = [foot(0), foot(1)];
  const roll = -0.03 * Math.sin(2 * Math.PI * ph);
  return {t: 0, scan: 0, hips: {x: W.sway * Math.sin(2 * Math.PI * ph), y: -W.bob * (0.5 + 0.5 * Math.cos(4 * Math.PI * ph)), z: 0, roll, pitch: 0.03}, upper: {pitch: 0.02, yaw: -0.05 * Math.sin(2 * Math.PI * ph), roll: -roll * 0.5}, feet: f.map((x) => x.p), toe: f.map((x) => x.toe)};
};
const CLIPS = [
  ['idle', CFG.idle, CFG.fps.idle, (t) => ({t, scan: 0.06 * Math.sin((2 * Math.PI * t) / CFG.idle)})],
  ['walk', W.cycle, CFG.fps.walk, walkState],
  ['break_apart', CFG.breakApart, CFG.fps.break_apart, (t) => ({t: 0, scan: 0, explode: t / CFG.breakApart, spinT: t * 3, spinA: t * 3})],
];
const pv = new THREE.Vector3();
const pq = new THREE.Quaternion();
const ps = new THREE.Vector3();
const samples = CLIPS.map(([name, dur, fps, st]) => {
  const n = Math.round(dur * fps) + 1;
  const times = new Float32Array(n);
  const data = objs.map(() => ({p: new Float32Array(n * 3), q: new Float32Array(n * 4), s: new Float32Array(n * 3)}));
  for (let k = 0; k < n; k++) {
    const t = (k / (n - 1)) * dur;
    times[k] = t;
    pose(root, st(t));
    root.updateMatrixWorld(true);
    objs.forEach((o, i) => {
      localOf(o, L4).decompose(pv, pq, ps);
      const d = data[i];
      if (k > 0) {
        const j = (k - 1) * 4;
        if (pq.x * d.q[j] + pq.y * d.q[j + 1] + pq.z * d.q[j + 2] + pq.w * d.q[j + 3] < 0) pq.set(-pq.x, -pq.y, -pq.z, -pq.w);
      }
      d.p.set([pv.x, pv.y, pv.z], k * 3);
      d.q.set([pq.x, pq.y, pq.z, pq.w], k * 4);
      d.s.set([ps.x, ps.y, ps.z], k * 3);
    });
  }
  return {name, dur, times, data};
});
// keep a channel for a bone in every clip if it moves in any clip (so switching clips always resets it)
const varies = (arr, w) => {
  for (let k = w; k < arr.length; k++) if (Math.abs(arr[k] - arr[k % w]) > 1e-5) return true;
  return false;
};
const keep = objs.map((_, i) => ({p: samples.some((c) => varies(c.data[i].p, 3)), q: samples.some((c) => varies(c.data[i].q, 4)), s: samples.some((c) => varies(c.data[i].s, 3))}));
const clips = samples.map(({name, dur, times, data}) => {
  const tracks = [];
  objs.forEach((o, i) => {
    const bn = bones[i].name;
    if (keep[i].p) tracks.push(new THREE.VectorKeyframeTrack(`${bn}.position`, times, data[i].p));
    if (keep[i].q) tracks.push(new THREE.QuaternionKeyframeTrack(`${bn}.quaternion`, times, data[i].q));
    if (keep[i].s) tracks.push(new THREE.VectorKeyframeTrack(`${bn}.scale`, times, data[i].s));
  });
  return new THREE.AnimationClip(name, dur, tracks);
});

model.userData = {
  name: 'BASTION XB-3 robot crossbowman',
  lod: LOD,
  triangles: tris,
  walkSpeed: W.v,
  walkCycle: W.cycle,
  walkTiming: 'guess, not checked against a Muybridge plate',
  clips: 'idle (loop), walk (loop, in place: move the root at walkSpeed), break_apart (play with timeScale -1 to reassemble)',
  bones: bones.length,
};

const exporter = new GLTFExporter();
const glb = await exporter.parseAsync(scene, {binary: true, animations: clips, onlyVisible: true});
fs.writeFileSync(OUT, Buffer.from(glb));
console.log(JSON.stringify({out: OUT, lod: LOD, dropped, errorMm: +(ERR * 1000).toFixed(2), triangles: tris, meshes: groups.size, bones: bones.length, clips: clips.map((c) => [c.name, c.duration, c.tracks.length]), bytes: glb.byteLength}));
