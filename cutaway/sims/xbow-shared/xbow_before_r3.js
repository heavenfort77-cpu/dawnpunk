// The robot crossbowman (XB-3), built from code after 1795964356101.jpeg: bowl helmet with a faceplate, lamellar coat
// of lacquered scales over a dark core, bronze pauldrons, segmented arms holding a crossbow low, greaves and boots.
// Character faces +z, ground at y = 0, height 1.8. Every part that will come apart is its own group, named, with an
// anchor (userData.anchor, world rest point). pose(state) sets the whole object for one moment.
import * as THREE from 'three';
import {put, rbox, cylX, ring, tube, taperTube, gearGeo, aimX, instances, V3} from '../tarantula-shared/parts.js';

// ------------------------------------------------------------ CONFIG: colours and sizes
export const CFG = {
  // helmet, pauldrons, bracers, greaves: aged bronze from the reference
  bronze: '#7a4a2b',
  // trim on brims and rims: the reference's gold edging
  gold: '#c99a45',
  // lamellar scales: dark brick red, lacquered (luma ~60 so the coat reads dark like the reference)
  lacquer: '#4a1712',
  // collar, sash, hem: the red cloth of the tunic
  cloth: '#8c2a1e',
  // crossbow stock: dark brown composite
  stock: '#4a2f1e',
  // the mechanism under every gap
  graphite: '#2a2c30',
  black: '#121315',
  steel: '#b8bcc2',
  // the one accent, as lines only: visor slit, joint rings, crossbow string
  glow: '#39ff9a',
  // glow strength above 1 so bloom picks it up
  glowGain: 2.2,
  // total height in world units
  height: 1.8,
};

export function makeMats() {
  const phys = (o) => new THREE.MeshPhysicalMaterial(o);
  const std = (o) => new THREE.MeshStandardMaterial(o);
  const g = new THREE.Color(CFG.glow).multiplyScalar(CFG.glowGain);
  return {
    bronze: phys({color: CFG.bronze, metalness: 0.6, roughness: 0.48, clearcoat: 0.2, clearcoatRoughness: 0.3}),
    bronzeIn: std({color: '#3a2416', metalness: 0.6, roughness: 0.6, side: THREE.DoubleSide}),
    gold: std({color: CFG.gold, metalness: 0.9, roughness: 0.35}),
    lacquer: phys({color: CFG.lacquer, metalness: 0.1, roughness: 0.5, clearcoat: 0.5, clearcoatRoughness: 0.25, envMapIntensity: 0.6}),
    cloth: std({color: CFG.cloth, metalness: 0, roughness: 0.85}),
    stock: phys({color: CFG.stock, metalness: 0.1, roughness: 0.5, clearcoat: 0.6, clearcoatRoughness: 0.2}),
    graphite: std({color: CFG.graphite, metalness: 0.72, roughness: 0.4}),
    black: phys({color: CFG.black, metalness: 0.15, roughness: 0.35, clearcoat: 0.7, clearcoatRoughness: 0.15}),
    rubber: std({color: '#1a1b1e', metalness: 0, roughness: 0.75}),
    steel: std({color: CFG.steel, metalness: 1, roughness: 0.22}),
    glow: new THREE.MeshBasicMaterial({color: g, toneMapped: false}),
  };
}

const D = THREE.MathUtils.degToRad;
const tmpO = new THREE.Object3D();

// A part group with a named anchor (world rest point the film's cameras aim at)
function part(parent, name, ax, ay, az) {
  const g = new THREE.Group();
  g.name = name;
  g.position.set(ax, ay, az);
  g.userData.anchor = [ax, ay, az];
  parent.add(g);
  return g;
}

// a segment of geometry built along +x, laid from a to b inside parent
function seg(parent, a, b, geo, mat) {
  const A = new V3(...a);
  const dir = new V3(...b).sub(A);
  const m = put(parent, geo, mat, A.x, A.y, A.z);
  aimX(m, dir);
  return m;
}

// lamellar rows round an ellipse. rows: [{y, a, b}], each scale w x h x t; gap between scales in metres; tilt flares
// the lower edge outward; skip(theta) leaves a scale out (a slit at the front of the skirt)
function lamellar(parent, rows, {w, h, t, gap, tilt, mat, rivetMat, skip = () => false}) {
  const mats = [];
  const rivets = [];
  rows.forEach(({y, a, b}, r) => {
    const per = 2 * Math.PI * Math.sqrt((a * a + b * b) / 2);
    const n = Math.floor(per / (w + gap));
    for (let i = 0; i < n; i++) {
      const th = ((i + (r % 2 ? 0.5 : 0)) / n) * Math.PI * 2;
      if (skip(th)) continue;
      const x = a * Math.sin(th);
      const z = b * Math.cos(th);
      const nx = x / (a * a);
      const nz = z / (b * b);
      const nl = Math.hypot(nx, nz);
      tmpO.position.set(x, y, z);
      tmpO.lookAt(x + nx / nl, y, z + nz / nl);
      tmpO.rotateX(tilt);
      tmpO.updateMatrix();
      mats.push(tmpO.matrix.clone());
      tmpO.translateY(h * 0.32);
      tmpO.translateZ(t * 0.5);
      tmpO.updateMatrix();
      rivets.push(tmpO.matrix.clone());
    }
  });
  instances(parent, rbox(w, h, t, t * 0.45), mat, mats);
  if (rivetMat) instances(parent, new THREE.SphereGeometry(t * 0.42, 8, 6), rivetMat, rivets);
  return mats.length + rivets.length;
}

// a ring of n small things round the y axis at radius r, height y (rivets, bolts)
function ringOf(parent, geo, mat, n, r, y, {sx = 1, sz = 1, a0 = 0, a1 = Math.PI * 2} = {}) {
  const mats = [];
  for (let i = 0; i < n; i++) {
    const th = a0 + ((i + 0.5) / n) * (a1 - a0);
    tmpO.position.set(Math.sin(th) * r * sx, y, Math.cos(th) * r * sz);
    tmpO.rotation.set(0, th, 0);
    tmpO.updateMatrix();
    mats.push(tmpO.matrix.clone());
  }
  return instances(parent, geo, mat, mats);
}

// a hydraulic piston from a to b: dark sleeve on the first 55%, steel rod beyond
function piston(parent, a, b, r, M) {
  const len = new V3(...b).distanceTo(new V3(...a));
  seg(parent, a, b, cylX(r, r, len * 0.55, 12).translate(len * 0.275, 0, 0), M.graphite);
  seg(parent, a, b, cylX(r * 0.5, r * 0.5, len, 10).translate(len * 0.5, 0, 0), M.steel);
}

export function buildXbow(M) {
  const root = new THREE.Group();
  root.name = 'xb3';
  const P = {};
  let small = 0;

  // ================================================================ HELMET (large plate)
  const helmet = (P.helmet = part(root, 'helmet', 0, 1.62, 0));
  // dark inner bowl so the gaps between the 4 plates read dark
  put(helmet, new THREE.SphereGeometry(0.158, 32, 16, 0, Math.PI * 2, 0, Math.PI * 0.5), M.graphite);
  for (let k = 0; k < 4; k++) {
    put(helmet, new THREE.SphereGeometry(0.168, 24, 14, k * (Math.PI / 2) + 0.035, Math.PI / 2 - 0.07, 0.12, Math.PI * 0.5 - 0.12), M.bronze);
    // a gold rib along each seam
    const th = k * (Math.PI / 2);
    const rib = [];
    for (let i = 0; i <= 10; i++) {
      const p = 0.1 + (i / 10) * (Math.PI * 0.5 - 0.1);
      rib.push([0.171 * Math.sin(p) * Math.sin(th), 0.171 * Math.cos(p), 0.171 * Math.sin(p) * Math.cos(th)]);
    }
    put(helmet, tube(rib, 0.006, 24, 6), M.gold);
  }
  // crown cap and knob
  put(helmet, new THREE.SphereGeometry(0.05, 20, 10, 0, Math.PI * 2, 0, Math.PI * 0.5), M.bronze, 0, 0.152, 0);
  put(helmet, new THREE.CylinderGeometry(0.012, 0.018, 0.035, 12), M.gold, 0, 0.21, 0);
  // the brim: a wide flat lip sloping down, gold rim
  const brimPts = [new THREE.Vector2(0.15, 0.012), new THREE.Vector2(0.235, -0.012), new THREE.Vector2(0.238, -0.026), new THREE.Vector2(0.15, -0.006)];
  put(helmet, new THREE.LatheGeometry([...brimPts, brimPts[0]], 64), M.bronze, 0, 0, 0);
  put(helmet, new THREE.TorusGeometry(0.238, 0.008, 8, 72).rotateX(Math.PI / 2), M.gold, 0, -0.02, 0);
  // brim rivets
  ringOf(helmet, new THREE.SphereGeometry(0.0075, 8, 6), M.steel, 24, 0.19, 0.004);
  small += 26;

  // ================================================================ FACE (opens on its own)
  const face = (P.face = part(root, 'face', 0, 1.53, 0.02));
  // the dark skull under the plate
  put(face, new THREE.SphereGeometry(0.128, 28, 16), M.graphite, 0, 0.02, -0.01);
  // the faceplate: the front of a sphere, bronze
  put(face, new THREE.SphereGeometry(0.138, 32, 16, Math.PI / 2 - 1.05, 2.1, 0.95, 1.45), M.bronze, 0, 0.02, 0);
  // visor: a dark band and the glowing slit across it
  put(face, new THREE.SphereGeometry(0.141, 32, 4, Math.PI / 2 - 0.85, 1.7, 1.08, 0.16), M.black, 0, 0.02, 0);
  put(face, new THREE.SphereGeometry(0.1425, 32, 2, Math.PI / 2 - 0.62, 1.24, 1.135, 0.035), M.glow, 0, 0.02, 0);
  // brow ridge
  put(face, new THREE.SphereGeometry(0.15, 32, 3, Math.PI / 2 - 0.95, 1.9, 0.98, 0.09), M.bronze, 0, 0.02, 0);
  // nose guard
  put(face, rbox(0.022, 0.07, 0.03, 0.008), M.bronze, 0, 0.05, 0.142);
  // the mustache vent: two dark curved grilles sweeping down and out, plus vent slats under them
  for (const s of [-1, 1]) {
    put(face, taperTube([[0.004 * s, 0.018, 0.152], [0.05 * s, 0.006, 0.142], [0.085 * s, -0.035, 0.112], [0.095 * s, -0.07, 0.09]], 0.016, 0.004, 24, 10), M.black);
  }
  for (let i = 0; i < 4; i++) put(face, rbox(0.06 - i * 0.008, 0.005, 0.01, 0.002), M.black, 0, -0.025 - i * 0.012, 0.135 - i * 0.004);
  // jaw: dark slotted block
  put(face, rbox(0.12, 0.05, 0.08, 0.015), M.graphite, 0, -0.085, 0.07);
  small += 8;

  // ================================================================ NECK
  const neck = (P.neck = part(root, 'neck', 0, 1.42, 0));
  put(neck, new THREE.CylinderGeometry(0.06, 0.075, 0.12, 20), M.graphite, 0, 0.03, 0);
  for (let i = 0; i < 4; i++) {
    const th = (i / 4) * Math.PI * 2 + Math.PI / 4;
    piston(neck, [Math.sin(th) * 0.11, -0.02, Math.cos(th) * 0.09], [Math.sin(th) * 0.06, 0.09, Math.cos(th) * 0.05], 0.009, M);
  }
  put(neck, new THREE.TorusGeometry(0.068, 0.004, 6, 32).rotateX(Math.PI / 2), M.glow, 0, 0.06, 0);
  // the red cloth collar (gorget) flaring onto the shoulders
  const colPts = [new THREE.Vector2(0.085, 0.07), new THREE.Vector2(0.25, -0.02), new THREE.Vector2(0.255, -0.05), new THREE.Vector2(0.09, 0.03)];
  const collar = put(neck, new THREE.LatheGeometry([...colPts, colPts[0]], 48), M.cloth, 0, 0, 0);
  collar.scale.set(1, 1, 0.82);
  small += 9;

  // ================================================================ CHEST (lamellar over a dark core)
  const chest = (P.chest = part(root, 'chest', 0, 0, 0));
  chest.userData.anchor = [0, 1.15, 0.2];
  const core = put(chest, new THREE.CylinderGeometry(0.23, 0.215, 0.62, 32), M.graphite, 0, 1.13, 0);
  core.scale.set(1, 1, 0.72);
  // the top of the barrel: a dark shoulder cap from the neck out to the coat
  put(chest, new THREE.SphereGeometry(0.25, 32, 12, 0, Math.PI * 2, 0, Math.PI / 2), M.graphite, 0, 1.4, 0).scale.set(1, 0.42, 0.78);
  // mechanism on the core that shows through the gaps: horizontal ribs, a few gears and cables
  for (let i = 0; i < 7; i++) {
    const r = put(chest, new THREE.TorusGeometry(0.228 - i * 0.002, 0.006, 6, 40).rotateX(Math.PI / 2), M.black, 0, 0.88 + i * 0.075, 0);
    r.scale.set(1, 1, 0.72);
  }
  for (const [x, y, s] of [[-0.09, 1.25, 0.06], [0.1, 1.1, 0.05], [-0.05, 0.98, 0.045]]) {
    const gm = put(chest, gearGeo(12, s, s * 0.82, 0.02, s * 0.3, 4), M.steel, x, y, 0.15);
    gm.rotation.y = x * 2.2;
  }
  small += 10;
  // torso rows: y from shoulders down to the belt, the barrel bellies a little at the chest
  const tRows = [];
  for (let r = 0; r < 11; r++) {
    const y = 1.4 - r * 0.046;
    const bell = 1 + 0.06 * Math.sin((r / 10) * Math.PI);
    tRows.push({y, a: 0.25 * bell, b: 0.19 * bell});
  }
  small += lamellar(chest, tRows, {w: 0.04, h: 0.062, t: 0.01, gap: 0.005, tilt: 0.08, mat: M.lacquer, rivetMat: M.black});
  // shoulder yoke: bronze strap over each shoulder
  for (const s of [-1, 1]) {
    const y = put(chest, rbox(0.12, 0.02, 0.36, 0.008), M.bronze, 0.15 * s, 1.43, 0);
    y.rotation.z = -0.35 * s;
  }

  // ================================================================ BELT and SKIRT
  const skirt = (P.skirt = part(root, 'skirt', 0, 0, 0));
  skirt.userData.anchor = [0, 0.68, 0.24];
  const under = put(skirt, new THREE.CylinderGeometry(0.235, 0.28, 0.4, 32, 1, true), M.graphite, 0, 0.69, 0);
  under.scale.set(1, 1, 0.78);
  under.material = M.bronzeIn;
  const sash = put(skirt, new THREE.TorusGeometry(0.262, 0.03, 10, 48).rotateX(Math.PI / 2), M.cloth, 0, 0.9, 0);
  sash.scale.set(1, 1, 0.76);
  const belt = put(skirt, new THREE.CylinderGeometry(0.255, 0.255, 0.035, 48, 1, true), M.black, 0, 0.865, 0);
  belt.scale.set(1, 1, 0.76);
  put(skirt, rbox(0.06, 0.05, 0.02, 0.006), M.gold, 0, 0.87, 0.2);
  for (const s of [-1, 1]) put(skirt, rbox(0.07, 0.08, 0.04, 0.012), M.stock, 0.19 * s, 0.84, 0.12);
  const sRows = [];
  for (let r = 0; r < 8; r++) {
    const y = 0.83 - r * 0.045;
    const k = r / 7;
    sRows.push({y, a: 0.265 + 0.05 * k, b: 0.205 + 0.045 * k});
  }
  small += lamellar(skirt, sRows, {w: 0.042, h: 0.058, t: 0.01, gap: 0.005, tilt: 0.1, mat: M.lacquer, rivetMat: M.black, skip: (th) => Math.abs(th) < 0.06 || Math.abs(th - Math.PI * 2) < 0.06});
  // the red cloth hem
  const hem = put(skirt, new THREE.CylinderGeometry(0.322, 0.33, 0.035, 48, 1, true), M.cloth, 0, 0.495, 0);
  hem.scale.set(1, 1, 0.8);
  hem.material = M.cloth.clone();
  hem.material.side = THREE.DoubleSide;

  // ================================================================ PAULDRONS (large plates, 3 lames each)
  for (const s of [-1, 1]) {
    const key = s < 0 ? 'pauldronR' : 'pauldronL';
    const p = (P[key] = part(root, key, 0.33 * s, 1.37, 0));
    const shell = new THREE.Group();
    shell.rotation.z = -0.5 * s;
    p.add(shell);
    put(shell, new THREE.SphereGeometry(0.17, 36, 18, 0, Math.PI * 2, 0, 1.15), M.bronze).scale.set(1, 0.72, 1.05);
    put(shell, new THREE.SphereGeometry(0.162, 30, 14, 0, Math.PI * 2, 0, 1.15), M.bronzeIn).scale.set(1, 0.72, 1.05);
    const rimR = 0.17 * Math.sin(1.15);
    const rim = put(shell, new THREE.TorusGeometry(rimR, 0.01, 8, 64).rotateX(Math.PI / 2), M.gold, 0, 0.17 * Math.cos(1.15) * 0.72, 0);
    rim.scale.set(1, 1, 1.05);
    // 2 lames below, each a band of a cone, a little smaller, gaps between
    for (let l = 0; l < 2; l++) {
      const r0 = rimR - 0.012 - l * 0.016;
      const y0 = 0.17 * Math.cos(1.15) * 0.72 - 0.03 - l * 0.045;
      const lame = put(shell, new THREE.CylinderGeometry(r0, r0 + 0.012, 0.038, 48, 1, true, -1.9, 3.8), M.bronze, 0, y0, 0);
      lame.material = M.bronze;
      lame.scale.set(1, 1, 1.05);
      put(shell, new THREE.TorusGeometry(r0 + 0.012, 0.005, 6, 48, 3.8).rotateX(Math.PI / 2).rotateY(-1.9 + Math.PI / 2 - Math.PI / 2), M.gold, 0, y0 - 0.019, 0).scale.set(1, 1, 1.05);
      ringOf(shell, new THREE.SphereGeometry(0.006, 8, 6), M.steel, 9, r0 + 0.008, y0 + 0.004, {a0: -1.7, a1: 1.7, sz: 1.05});
      small += 10;
    }
    ringOf(shell, new THREE.SphereGeometry(0.007, 8, 6), M.steel, 16, rimR * 0.93, 0.17 * Math.cos(1.15) * 0.72 + 0.02, {sz: 1.05});
    small += 17;
  }

  // ================================================================ ARMS
  // shoulder, elbow, hand per side; right arm (-x) on the trigger by the right hip, left hand on the fore-stock
  const ARM = {
    R: {sh: [-0.33, 1.33, 0], el: [-0.37, 1.02, 0.07], ha: [-0.17, 0.8, 0.3]},
    L: {sh: [0.33, 1.33, 0], el: [0.39, 1.0, 0.1], ha: [0.19, 0.79, 0.4]},
  };
  for (const side of ['R', 'L']) {
    const {sh, el, ha} = ARM[side];
    const arm = (P['arm' + side] = part(root, 'arm' + side, ...el));
    const loc = (p) => [p[0] - el[0], p[1] - el[1], p[2] - el[2]];
    const S = loc(sh);
    const E = [0, 0, 0];
    const Hd = loc(ha);
    const uLen = new V3(...S).distanceTo(new V3(...E));
    // upper arm: dark core and 5 red lacquer rings (accordion), so the sleeve reads red like the tunic
    seg(arm, S, E, cylX(0.045, 0.04, uLen, 16).translate(uLen / 2, 0, 0), M.graphite);
    for (let i = 0; i < 5; i++) {
      const x0 = 0.02 + i * (uLen - 0.06) / 5;
      seg(arm, S, E, ring(x0, x0 + (uLen - 0.06) / 5 - 0.008, 0.04, 0.075 - i * 0.003, 0.008), M.lacquer);
    }
    piston(arm, [S[0] * 0.8, S[1] * 0.85, S[2] - 0.06], [0, 0.04, -0.05], 0.011, M);
    // elbow: dark ball, glow ring
    put(arm, new THREE.SphereGeometry(0.055, 20, 12), M.black);
    const er = seg(arm, E, Hd, new THREE.TorusGeometry(0.058, 0.0045, 6, 32).rotateY(Math.PI / 2), M.glow);
    er.position.set(0, 0, 0);
    // forearm: dark core and a bronze bracer in 2 plates with a gap, gold cuff
    const fLen = new V3(...Hd).length();
    seg(arm, E, Hd, cylX(0.04, 0.034, fLen, 16).translate(fLen / 2, 0, 0), M.graphite);
    seg(arm, E, Hd, ring(0.06, fLen * 0.55, 0.04, 0.068, 0.012, {a0: 0, a1: Math.PI * 2}), M.bronze);
    seg(arm, E, Hd, ring(fLen * 0.57, fLen - 0.05, 0.036, 0.062, 0.012), M.bronze);
    seg(arm, E, Hd, ring(fLen - 0.05, fLen - 0.035, 0.035, 0.066, 0.004), M.gold);
    seg(arm, E, Hd, ring(0.045, 0.058, 0.04, 0.072, 0.004), M.gold);
    // hand: dark block and a fist of 4 finger rolls
    const hand = put(arm, rbox(0.075, 0.085, 0.06, 0.02), M.graphite, ...Hd);
    hand.lookAt(new V3(...ha).add(new V3(0.5, 0, 0.3)));
    for (let f = 0; f < 4; f++) {
      put(arm, new THREE.CylinderGeometry(0.014, 0.014, 0.05, 10).rotateX(Math.PI / 2), M.black, Hd[0] + 0.01, Hd[1] + 0.03 - f * 0.02, Hd[2] + 0.035);
    }
    small += 14;
  }
  // hoses from the back to each shoulder joint
  for (const s of [-1, 1]) {
    put(root, tube([[0.08 * s, 1.36, -0.17], [0.2 * s, 1.42, -0.17], [0.31 * s, 1.36, -0.08], [0.35 * s, 1.24, 0]], 0.012, 32, 8), M.rubber);
    put(root, tube([[0.04 * s, 1.3, -0.17], [0.22 * s, 1.34, -0.18], [0.34 * s, 1.28, -0.06]], 0.009, 32, 8), M.rubber);
    small += 2;
  }

  // ================================================================ LEGS
  for (const s of [-1, 1]) {
    const key = s < 0 ? 'legR' : 'legL';
    const hip = [0.12 * s, 0.82, 0];
    const kn = [0.15 * s, 0.45, 0.03];
    const an = [0.17 * s, 0.11, 0];
    const leg = (P[key] = part(root, key, ...kn));
    const loc = (p) => [p[0] - kn[0], p[1] - kn[1], p[2] - kn[2]];
    const Hp = loc(hip);
    const A = loc(an);
    const tl = new V3(...Hp).length();
    const sl = new V3(...A).length();
    // thigh (mostly under the skirt) and shin core
    seg(leg, [0, 0, 0], Hp, cylX(0.085, 0.1, tl, 18).translate(tl / 2, 0, 0), M.graphite);
    seg(leg, [0, 0, 0], A, cylX(0.07, 0.055, sl, 18).translate(sl / 2, 0, 0), M.graphite);
    // knee cop: bronze dome with gold rim
    const kc = put(leg, new THREE.SphereGeometry(0.075, 24, 12, 0, Math.PI * 2, 0, 1.1), M.bronze, 0, 0, 0.05);
    kc.rotation.x = Math.PI / 2 - 0.15;
    const kr = put(leg, new THREE.TorusGeometry(0.075 * Math.sin(1.1), 0.007, 8, 40), M.gold, 0, -0.002, 0.05 + 0.075 * Math.cos(1.1));
    kr.rotation.x = -0.15;
    put(leg, new THREE.TorusGeometry(0.07, 0.0045, 6, 32).rotateX(Math.PI / 2), M.glow, 0, -0.01, -0.0);
    // greave: two bronze plates down the front of the shin with a gap, gold edge at the top
    for (let g = 0; g < 2; g++) {
      seg(leg, [0, -0.06, 0.012], [A[0], A[1] + 0.04, A[2] + 0.012], ring(0.04 + g * 0.14, 0.17 + g * 0.13, 0.066 - g * 0.006, 0.084 - g * 0.006, 0.01, {a0: -1.5, a1: 1.5}), M.bronze);
    }
    seg(leg, [0, -0.06, 0.012], [A[0], A[1] + 0.04, A[2] + 0.012], ring(0.03, 0.042, 0.068, 0.088, 0.004, {a0: -1.6, a1: 1.6}), M.gold);
    // calf pistons behind
    piston(leg, [0.03 * s, -0.04, -0.07], [A[0] + 0.02 * s, A[1] + 0.08, A[2] - 0.06], 0.012, M);
    piston(leg, [-0.03 * s, -0.04, -0.07], [A[0] - 0.02 * s, A[1] + 0.08, A[2] - 0.06], 0.01, M);
    // boot: dark block, bronze toe cap, black sole, ankle collar
    const bx = A[0];
    put(leg, rbox(0.13, 0.11, 0.24, 0.035), M.graphite, bx, A[1] - 0.045, A[2] + 0.04);
    put(leg, new THREE.SphereGeometry(0.068, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2).rotateX(Math.PI / 2), M.bronze, bx, A[1] - 0.07, A[2] + 0.14).scale.set(1, 0.7, 0.8);
    put(leg, rbox(0.14, 0.022, 0.26, 0.008), M.black, bx, A[1] - 0.099, A[2] + 0.045);
    put(leg, ring(-0.03, 0.03, 0.06, 0.08, 0.008).rotateZ(Math.PI / 2), M.bronze, bx, A[1] + 0.02, A[2]);
    small += 10;
  }

  // ================================================================ CROSSBOW (held across the waist)
  const xb = (P.crossbow = part(root, 'crossbow', 0.01, 0.795, 0.35));
  const bow = new THREE.Group();
  xb.add(bow);
  // stock points to his left-front, slightly down
  aimX(bow, new V3(0.85, -0.06, 0.5));
  // local +x = forward along the stock; butt at x = -0.36, prod at x = +0.34
  put(bow, rbox(0.6, 0.05, 0.045, 0.012), M.stock, -0.02, 0, 0);
  put(bow, rbox(0.16, 0.085, 0.05, 0.02), M.stock, -0.3, -0.02, 0);
  put(bow, rbox(0.5, 0.012, 0.02, 0.004), M.steel, 0.05, 0.031, 0);
  put(bow, rbox(0.1, 0.06, 0.055, 0.01), M.graphite, -0.12, 0.0, 0);
  put(bow, new THREE.TorusGeometry(0.022, 0.005, 6, 16, Math.PI), M.black, -0.12, -0.045, 0);
  // cocking gear on the left side of the housing
  const cg = put(bow, gearGeo(14, 0.04, 0.033, 0.014, 0.01, 4), M.steel, -0.12, 0.0, 0.034);
  put(bow, new THREE.CylinderGeometry(0.008, 0.008, 0.03, 10).rotateX(Math.PI / 2), M.gold, -0.12, 0, 0.045);
  // prod: steel limbs curving back to capped tips
  const tipZ = 0.3;
  for (const s of [-1, 1]) {
    put(bow, taperTube([[0.34, 0, 0], [0.33, 0, 0.12 * s], [0.29, 0, 0.23 * s], [0.24, 0, tipZ * s]], 0.016, 0.008, 32, 10), M.steel);
    put(bow, new THREE.SphereGeometry(0.014, 10, 8), M.gold, 0.24, 0, tipZ * s);
    // the string: glow line from each tip to the nut
    put(bow, tube([[0.24, 0.0, tipZ * s], [0.02, 0.03, 0]], 0.003, 8, 5), M.glow);
  }
  put(bow, rbox(0.04, 0.05, 0.05, 0.01), M.graphite, 0.34, 0, 0);
  // bolt on the rail with dark fletching
  put(bow, cylX(0.005, 0.005, 0.32, 8), M.steel, 0.17, 0.042, 0);
  put(bow, new THREE.ConeGeometry(0.01, 0.03, 8).rotateZ(-Math.PI / 2), M.steel, 0.34, 0.042, 0);
  for (const s of [-1, 1]) put(bow, rbox(0.05, 0.002, 0.016, 0.001), M.black, 0.03, 0.046, 0.008 * s);
  small += 12;

  root.userData.small = small;
  root.userData.parts = P;
  root.userData.gear = cg;
  return root;
}

// one moment: idle breathing, head scan, crossbow sway. Pure function of t.
export function pose(root, t) {
  const P = root.userData.parts;
  const b = Math.sin((t / 3.2) * Math.PI * 2);
  P.chest.scale.set(1 + 0.004 * b, 1 + 0.003 * b, 1 + 0.004 * b);
  P.helmet.position.y = 1.62 + 0.004 * b;
  P.face.position.y = 1.53 + 0.004 * b;
  P.face.rotation.y = 0.08 * Math.sin((t / 5) * Math.PI * 2);
  P.helmet.rotation.y = P.face.rotation.y;
  P.crossbow.rotation.z = 0.01 * b;
  root.userData.gear.rotation.z = t * 0.4;
}
