// The robot crossbowman (XB-3), built from code after 1795964356101.jpeg: bowl helmet with a faceplate, lamellar coat
// of lacquered scales over a dark core, bronze pauldrons, segmented arms holding a crossbow low, greaves and boots.
// Character faces +z, ground at y = 0, height 1.8. Every part that will come apart is its own group, named, with an
// anchor (userData.anchor, world rest point). pose(state) sets the whole object for one moment.
import * as THREE from 'three';
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js';
import {put, rbox, cylX, cylZ, ring, tube, taperTube, gearGeo, aimX, instances, merge, V3} from '../tarantula-shared/parts.js';

// ------------------------------------------------------------ CONFIG: colours and sizes
export const CFG = {
  // helmet, pauldrons, bracers, greaves: aged bronze from the reference
  bronze: '#7a4a2b',
  // trim on brims and rims: the reference's gold edging
  gold: '#c99a45',
  // lamellar plates: dark lacquered brown, as on the sheet (owner 2026-11-29: not red bricks)
  lacquer: '#36201a',
  // upper-arm sleeve rings: the approved red lacquer (round 3)
  sleeve: '#3c120e',
  // lacing cords and stitches on the coat: maroon
  maroon: '#4d0e14',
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
    lace: std({color: CFG.maroon, metalness: 0, roughness: 0.8}),
    sleeve: phys({color: CFG.sleeve, metalness: 0.1, roughness: 0.5, clearcoat: 0.5, clearcoatRoughness: 0.25, envMapIntensity: 0.6}),
    // crossbow prod and magazine: dark iron
    iron: std({color: '#4a4e54', metalness: 0.8, roughness: 0.4}),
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
function lamellar(parent, rows, {w, h, t, gap, tilt, mat, lace, cord = 0.006, skip = () => false}) {
  const mats = [];
  const stitches = [];
  // one column count for the whole section, from its first row, so plates line up in columns, never staggered
  const {a: a0, b: b0} = rows[0];
  const n = Math.floor((2 * Math.PI * Math.sqrt((a0 * a0 + b0 * b0) / 2)) / (w + gap));
  rows.forEach(({y, a, b}) => {
    for (let i = 0; i < n; i++) {
      const th = (i / n) * Math.PI * 2;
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
      // two short vertical stitches just under the cord
      for (const sx of [-0.22, 0.22]) {
        tmpO.translateX(sx * w);
        tmpO.translateY(h * 0.06);
        tmpO.translateZ(t * 0.55);
        tmpO.updateMatrix();
        stitches.push(tmpO.matrix.clone());
        tmpO.translateX(-sx * w);
        tmpO.translateY(-h * 0.06);
        tmpO.translateZ(-t * 0.55);
      }
    }
  });
  // one bevel segment per plate keeps the coat cheap (about 1/6 of a 3-segment box)
  instances(parent, new RoundedBoxGeometry(w, h, t, 1, 0.003), mat, mats);
  if (lace) {
    instances(parent, new THREE.BoxGeometry(w * 0.12, h * 0.22, t * 0.5), lace, stitches);
    // the cord: one maroon band round each row a little above its middle, all rows in one mesh
    const bands = rows.map(({y, a, b}) => {
      const pts = [];
      for (let i = 0; i < 64; i++) {
        const th = (i / 64) * Math.PI * 2;
        pts.push(new V3((a + t * 0.7) * Math.sin(th), y + h * 0.2, (b + t * 0.7) * Math.cos(th)));
      }
      return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, true), 128, cord, 6, true);
    });
    put(parent, merge(bands), lace);
  }
  return mats.length + stitches.length;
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
  // the bowl: inner dark dome, 4 plates, ribs, crown; squashed to the reference's low bowl
  const bowl = new THREE.Group();
  bowl.scale.set(1, 0.78, 1);
  helmet.add(bowl);
  // dark inner bowl so the gaps between the 4 plates read dark
  put(bowl, new THREE.SphereGeometry(0.158, 32, 16, 0, Math.PI * 2, 0, Math.PI * 0.5), M.graphite);
  for (let k = 0; k < 4; k++) {
    put(bowl, new THREE.SphereGeometry(0.168, 24, 14, k * (Math.PI / 2) + 0.035, Math.PI / 2 - 0.07, 0.12, Math.PI * 0.5 - 0.12), M.bronze);
    // a gold rib along each seam
    const th = k * (Math.PI / 2);
    const rib = [];
    for (let i = 0; i <= 10; i++) {
      const p = 0.1 + (i / 10) * (Math.PI * 0.5 - 0.1);
      rib.push([0.171 * Math.sin(p) * Math.sin(th), 0.171 * Math.cos(p), 0.171 * Math.sin(p) * Math.cos(th)]);
    }
    put(bowl, tube(rib, 0.006, 24, 6), M.gold);
  }
  // crown cap and knob
  put(bowl, new THREE.SphereGeometry(0.05, 20, 10, 0, Math.PI * 2, 0, Math.PI * 0.5), M.bronze, 0, 0.152, 0);
  put(bowl, new THREE.CylinderGeometry(0.012, 0.018, 0.035, 12), M.gold, 0, 0.21, 0);
  // the brim: a wide flat lip sloping down, gold rim
  const brimPts = [new THREE.Vector2(0.15, 0.012), new THREE.Vector2(0.235, -0.012), new THREE.Vector2(0.238, -0.026), new THREE.Vector2(0.15, -0.006)];
  put(helmet, new THREE.LatheGeometry([...brimPts, brimPts[0]], 64), M.bronze, 0, 0, 0);
  put(helmet, new THREE.TorusGeometry(0.238, 0.008, 8, 72).rotateX(Math.PI / 2), M.gold, 0, -0.02, 0);
  // neck guard: 3 tiered bronze lames hanging at the sides and back, gold edge on the last
  for (let l = 0; l < 3; l++) {
    const r = 0.16 + l * 0.014;
    put(helmet, new THREE.CylinderGeometry(r, r + 0.012, 0.05, 40, 1, true, Math.PI * 0.32, Math.PI * 1.36), M.bronze, 0, -0.05 - l * 0.042, -0.01);
    if (l === 2) put(helmet, new THREE.TorusGeometry(r + 0.012, 0.005, 6, 40, Math.PI * 1.36).rotateX(Math.PI / 2).rotateY(-Math.PI * 0.82), M.gold, 0, -0.075 - l * 0.042, -0.01);
  }
  // brim rivets
  ringOf(helmet, new THREE.SphereGeometry(0.005, 6, 4), M.gold, 20, 0.19, 0.004);
  small += 26;

  // ================================================================ FACE (a full bronze mask, opens on its own)
  const face = (P.face = part(root, 'face', 0, 1.53, 0.02));
  // the mask is the front of a sphere, widened so the cheeks fill the brim's inner edge
  const MR = 0.138;
  const MX = 1.26;
  const mask = new THREE.Group();
  mask.position.set(0, 0.02, 0);
  mask.scale.set(MX, 1, 1);
  face.add(mask);
  // a point on the mask's surface at (x, y) in face space, lifted off it by `lift`
  const onMask = (x, y, lift = 0.003) => {
    const u = x / MX;
    const v = y - 0.02;
    return [x, y, Math.sqrt(Math.max(0, MR * MR - u * u - v * v)) + lift];
  };
  // dark skull behind it
  put(mask, new THREE.SphereGeometry(0.13, 28, 16), M.graphite, 0, 0, -0.012);
  // the mask plate
  put(mask, new THREE.SphereGeometry(MR, 40, 20, Math.PI / 2 - 1.15, 2.3, 0.92, 1.5), M.bronze);
  // eye band: a dark recess under the brim, the green slit inside it
  put(mask, new THREE.SphereGeometry(MR + 0.004, 40, 4, Math.PI / 2 - 0.95, 1.9, 1.24, 0.18), M.black);
  put(mask, new THREE.SphereGeometry(MR + 0.006, 32, 2, Math.PI / 2 - 0.62, 1.24, 1.315, 0.028), M.glow);
  // brow ridge over the band
  put(mask, new THREE.SphereGeometry(MR + 0.01, 40, 3, Math.PI / 2 - 1.0, 2.0, 1.17, 0.07), M.bronze);
  // moulded nose: a tapered ridge from the band to the tip
  put(face, taperTube([onMask(0, 0.045, 0.004), onMask(0, 0.02, 0.016), onMask(0, -0.005, 0.022)], 0.016, 0.022, 12, 10), M.bronze);
  put(face, new THREE.SphereGeometry(0.02, 14, 10), M.bronze, ...onMask(0, -0.01, 0.016)).scale.set(1.5, 0.8, 0.9);
  // cheekbones: flattened bronze swells either side of the nose
  for (const sx of [-1, 1]) put(face, new THREE.SphereGeometry(0.04, 18, 12), M.bronze, ...onMask(0.075 * sx, -0.005, -0.03)).scale.set(1.4, 0.55, 0.45);
  // the mouth: a wide downturned open slot, centre higher than the corners, a dark recess with a lip rim
  const mouth = [onMask(-0.068, -0.058), onMask(-0.04, -0.044), onMask(0, -0.04), onMask(0.04, -0.044), onMask(0.068, -0.058)];
  put(face, tube(mouth, 0.012, 32, 10), M.black);
  put(face, tube(mouth.map(([x, y]) => onMask(x, y - 0.016, 0.006)), 0.005, 32, 8), M.bronze);
  // vent teeth inside the mouth: 5 thin dark-steel bars
  for (let i = 0; i < 5; i++) {
    const x = -0.04 + i * 0.02;
    put(face, rbox(0.004, 0.016, 0.004, 0.001), M.graphite, ...onMask(x, -0.045 - Math.abs(x) * 0.25, 0.008));
  }
  // chin: the bottom of the mask, a little forward
  put(face, new THREE.SphereGeometry(0.05, 18, 10), M.bronze, ...onMask(0, -0.085, -0.035)).scale.set(1.6, 0.7, 0.8);
  small += 12;

  // ================================================================ NECK
  const neck = (P.neck = part(root, 'neck', 0, 1.42, 0));
  put(neck, new THREE.CylinderGeometry(0.06, 0.075, 0.12, 20), M.graphite, 0, 0.03, 0);
  for (let i = 0; i < 4; i++) {
    const th = (i / 4) * Math.PI * 2 + Math.PI / 4;
    piston(neck, [Math.sin(th) * 0.11, -0.02, Math.cos(th) * 0.09], [Math.sin(th) * 0.06, 0.09, Math.cos(th) * 0.05], 0.009, M);
  }
  put(neck, new THREE.TorusGeometry(0.068, 0.004, 6, 32).rotateX(Math.PI / 2), M.glow, 0, 0.06, 0);
  // the red cloth collar (gorget) flaring onto the shoulders
  const colPts = [new THREE.Vector2(0.15, 0.045), new THREE.Vector2(0.315, 0.0), new THREE.Vector2(0.315, -0.025), new THREE.Vector2(0.15, 0.02)];
  const collar = put(neck, new THREE.LatheGeometry([...colPts, colPts[0]], 48), M.cloth, 0, 0, 0);
  collar.scale.set(1, 1, 0.82);
  small += 9;

  // ================================================================ CHEST (lamellar over a dark core)
  const chest = (P.chest = part(root, 'chest', 0, 0, 0));
  chest.userData.anchor = [0, 1.15, 0.2];
  const core = put(chest, new THREE.CylinderGeometry(0.3, 0.29, 0.62, 32), M.graphite, 0, 1.13, 0);
  core.scale.set(1, 1, 0.72);
  // the top of the barrel: a dark shoulder cap from the neck out to the coat
  put(chest, new THREE.SphereGeometry(0.32, 32, 12, 0, Math.PI * 2, 0, Math.PI / 2), M.cloth, 0, 1.4, 0).scale.set(1, 0.13, 0.75);
  // mechanism on the core that shows through the gaps: horizontal ribs, a few gears and cables
  for (let i = 0; i < 7; i++) {
    const r = put(chest, new THREE.TorusGeometry(0.298 - i * 0.002, 0.006, 6, 40).rotateX(Math.PI / 2), M.black, 0, 0.88 + i * 0.075, 0);
    r.scale.set(1, 1, 0.72);
  }
  for (const [x, y, s] of [[-0.12, 1.25, 0.06], [0.13, 1.1, 0.05], [-0.07, 0.98, 0.045]]) {
    const gm = put(chest, gearGeo(12, s, s * 0.82, 0.02, s * 0.3, 4), M.steel, x, y, 0.2);
    gm.rotation.y = x * 2.2;
  }
  small += 10;
  // torso rows: y from shoulders down to the belt, the barrel bellies a little at the chest
  const tRows = [];
  for (let r = 0; r < 7; r++) {
    const y = 1.385 - r * 0.07;
    const bell = 1 + 0.06 * Math.sin((r / 6) * Math.PI);
    tRows.push({y, a: 0.32 * bell, b: 0.235 * bell});
  }
  small += lamellar(chest, tRows, {w: 0.036, h: 0.085, t: 0.011, gap: 0.003, tilt: 0.06, mat: M.lacquer, lace: M.lace});
  // ================================================================ BELT and SKIRT
  const skirt = (P.skirt = part(root, 'skirt', 0, 0, 0));
  skirt.userData.anchor = [0, 0.68, 0.24];
  const under = put(skirt, new THREE.CylinderGeometry(0.3, 0.35, 0.4, 32, 1, true), M.graphite, 0, 0.69, 0);
  under.scale.set(1, 1, 0.78);
  under.material = M.bronzeIn;
  const sash = put(skirt, new THREE.TorusGeometry(0.332, 0.032, 10, 48).rotateX(Math.PI / 2), M.cloth, 0, 0.9, 0);
  sash.scale.set(1, 1, 0.76);
  const belt = put(skirt, new THREE.CylinderGeometry(0.325, 0.325, 0.035, 48, 1, true), M.black, 0, 0.865, 0);
  belt.scale.set(1, 1, 0.76);
  put(skirt, rbox(0.06, 0.05, 0.02, 0.006), M.gold, 0, 0.87, 0.255);
  for (const [y, r] of [[0.915, 0.352], [0.885, 0.356]]) put(skirt, new THREE.TorusGeometry(r, 0.008, 6, 64).rotateX(Math.PI / 2), M.lace, 0, y, 0).scale.set(1, 1, 0.77);
  for (const s of [-1, 1]) put(skirt, rbox(0.07, 0.08, 0.04, 0.012), M.stock, 0.25 * s, 0.84, 0.17);
  const sRows = [];
  for (let r = 0; r < 4; r++) {
    const y = 0.8 - r * 0.085;
    const k = r / 3;
    sRows.push({y, a: 0.335 + 0.05 * k, b: 0.255 + 0.045 * k});
  }
  small += lamellar(skirt, sRows, {w: 0.05, h: 0.1, t: 0.012, gap: 0.004, tilt: 0.08, mat: M.lacquer, lace: M.lace, cord: 0.007, skip: (th) => Math.abs(th) < 0.06 || Math.abs(th - Math.PI * 2) < 0.06});
  // the red cloth hem
  const hem = put(skirt, new THREE.CylinderGeometry(0.392, 0.4, 0.035, 48, 1, true), M.cloth, 0, 0.495, 0);
  hem.scale.set(1, 1, 0.8);
  hem.material = M.cloth.clone();
  hem.material.side = THREE.DoubleSide;

  // ================================================================ PAULDRONS (large plates, 3 lames each)
  for (const s of [-1, 1]) {
    const key = s < 0 ? 'pauldronR' : 'pauldronL';
    const p = (P[key] = part(root, key, 0.35 * s, 1.37, 0));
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
      put(shell, new THREE.TorusGeometry(r0 + 0.012, 0.005, 6, 48, 3.8).rotateX(Math.PI / 2).rotateY(1.9 - Math.PI / 2), M.gold, 0, y0 - 0.019, 0).scale.set(1, 1, 1.05);
      ringOf(shell, new THREE.SphereGeometry(0.0045, 6, 4), M.gold, 7, r0 + 0.008, y0 + 0.004, {a0: -1.7, a1: 1.7, sz: 1.05});
      small += 10;
    }
    ringOf(shell, new THREE.SphereGeometry(0.005, 6, 4), M.gold, 12, rimR * 0.93, 0.17 * Math.cos(1.15) * 0.72 + 0.02, {sz: 1.05});
    small += 17;
  }

  // ================================================================ ARMS
  // shoulder, elbow, hand per side; right arm (-x) on the trigger by the right hip, left hand on the fore-stock
  const ARM = {
    R: {sh: [-0.38, 1.33, 0], el: [-0.49, 0.96, 0.08], ha: [-0.19, 0.8, 0.39]},
    L: {sh: [0.38, 1.33, 0], el: [0.47, 0.95, 0.22], ha: [0.16, 0.78, 0.6]},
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
    for (let i = 0; i < 7; i++) {
      const x0 = 0.02 + i * (uLen - 0.06) / 7;
      seg(arm, S, E, ring(x0, x0 + (uLen - 0.06) / 7 - 0.005, 0.04, 0.066 - i * 0.002, 0.006), M.sleeve);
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
    put(root, tube([[0.08 * s, 1.36, -0.21], [0.24 * s, 1.42, -0.21], [0.38 * s, 1.36, -0.1], [0.42 * s, 1.24, 0]], 0.012, 32, 8), M.rubber);
    put(root, tube([[0.04 * s, 1.3, -0.21], [0.26 * s, 1.34, -0.22], [0.41 * s, 1.28, -0.07]], 0.009, 32, 8), M.rubber);
    small += 2;
  }

  // ================================================================ LEGS
  for (const s of [-1, 1]) {
    const key = s < 0 ? 'legR' : 'legL';
    const hip = [0.15 * s, 0.82, 0];
    const kn = [0.22 * s, 0.45, 0.03];
    const an = [0.26 * s, 0.11, 0];
    const leg = (P[key] = part(root, key, ...kn));
    const loc = (p) => [p[0] - kn[0], p[1] - kn[1], p[2] - kn[2]];
    const Hp = loc(hip);
    const A = loc(an);
    const tl = new V3(...Hp).length();
    const sl = new V3(...A).length();
    // thigh (mostly under the skirt) and shin core
    seg(leg, [0, 0, 0], Hp, cylX(0.105, 0.12, tl, 18).translate(tl / 2, 0, 0), M.graphite);
    seg(leg, [0, 0, 0], A, cylX(0.09, 0.075, sl, 18).translate(sl / 2, 0, 0), M.graphite);
    // knee cop: bronze dome with gold rim
    const kc = put(leg, new THREE.SphereGeometry(0.09, 24, 12, 0, Math.PI * 2, 0, 1.1), M.bronze, 0, 0, 0.065);
    kc.rotation.x = Math.PI / 2 - 0.15;
    const kr = put(leg, new THREE.TorusGeometry(0.09 * Math.sin(1.1), 0.007, 8, 40), M.gold, 0, -0.002, 0.065 + 0.09 * Math.cos(1.1));
    kr.rotation.x = -0.15;
    put(leg, new THREE.TorusGeometry(0.09, 0.0045, 6, 32).rotateX(Math.PI / 2), M.glow, 0, -0.01, 0);
    // greave: two bronze plates down the front of the shin with a gap, gold edge at the top
    for (let g = 0; g < 2; g++) {
      seg(leg, [0, -0.06, 0.012], [A[0], A[1] + 0.04, A[2] + 0.012], ring(0.04 + g * 0.14, 0.17 + g * 0.13, 0.086 - g * 0.008, 0.104 - g * 0.008, 0.01, {a0: -1.5, a1: 1.5}), M.bronze);
    }
    seg(leg, [0, -0.06, 0.012], [A[0], A[1] + 0.04, A[2] + 0.012], ring(0.03, 0.042, 0.088, 0.108, 0.004, {a0: -1.6, a1: 1.6}), M.gold);
    // calf pistons behind
    piston(leg, [0.03 * s, -0.04, -0.07], [A[0] + 0.02 * s, A[1] + 0.08, A[2] - 0.06], 0.012, M);
    piston(leg, [-0.03 * s, -0.04, -0.07], [A[0] - 0.02 * s, A[1] + 0.08, A[2] - 0.06], 0.01, M);
    // boot: dark block, bronze toe cap, black sole, ankle collar
    const bx = A[0];
    put(leg, rbox(0.15, 0.11, 0.22, 0.035), M.graphite, bx, A[1] - 0.045, A[2] + 0.04);
    put(leg, new THREE.SphereGeometry(0.075, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2).rotateX(Math.PI / 2), M.bronze, bx, A[1] - 0.07, A[2] + 0.13).scale.set(1, 0.7, 0.8);
    put(leg, rbox(0.16, 0.022, 0.24, 0.008), M.black, bx, A[1] - 0.099, A[2] + 0.045);
    put(leg, ring(-0.03, 0.03, 0.075, 0.098, 0.008).rotateZ(Math.PI / 2), M.bronze, bx, A[1] + 0.02, A[2]);
    small += 10;
  }

  // ================================================================ CROSSBOW (a repeating crossbow held across the waist)
  // sized off the sheet: stock about 0.45 of height, prod span about 0.42, magazine box on top over the grip
  const xb = (P.crossbow = part(root, 'crossbow', 0.0, 0.8, 0.5));
  const bow = new THREE.Group();
  xb.add(bow);
  // local +x along the stock toward the prod; points to his left-front, a little down
  aimX(bow, new V3(0.85, -0.08, 0.5));
  // stock: a thick wooden beam, the butt flaring behind the right hand
  put(bow, rbox(0.7, 0.075, 0.06, 0.015), M.stock, 0.0, 0, 0);
  put(bow, rbox(0.15, 0.105, 0.066, 0.022), M.stock, -0.36, -0.015, 0);
  // rail and the bolt groove
  put(bow, rbox(0.6, 0.012, 0.026, 0.004), M.steel, 0.06, 0.043, 0);
  // magazine: a grey box over the grip with dark slots and a bolt follower on top
  put(bow, rbox(0.18, 0.08, 0.068, 0.01), M.iron, -0.1, 0.087, 0);
  for (let i = 0; i < 4; i++) put(bow, rbox(0.006, 0.055, 0.071, 0.001), M.black, -0.165 + i * 0.043, 0.09, 0);
  put(bow, rbox(0.14, 0.012, 0.04, 0.004), M.steel, -0.1, 0.133, 0);
  // cocking lever from the magazine down to the prod block
  put(bow, tube([[-0.1, 0.13, 0.04], [0.06, 0.11, 0.045], [0.22, 0.05, 0.04], [0.33, 0.0, 0.04]], 0.009, 24, 8), M.iron);
  // the gear that drives it, on the outer side (faces the hero camera)
  put(bow, cylZ(0.024, 0.024, 0.04, 16), M.graphite, 0.08, -0.005, 0.03);
  const cg = put(bow, gearGeo(16, 0.055, 0.046, 0.014, 0.012, 5), M.steel, 0.08, -0.005, 0.055);
  put(bow, cylZ(0.009, 0.009, 0.03, 10), M.gold, 0.08, -0.005, 0.067);
  // trigger and guard under the grip
  put(bow, rbox(0.012, 0.05, 0.012, 0.004), M.black, -0.12, -0.055, 0);
  put(bow, new THREE.TorusGeometry(0.03, 0.006, 6, 16, Math.PI), M.iron, -0.12, -0.045, 0).rotation.z = Math.PI;
  // prod: heavy dark limbs on a block, gold tip caps
  put(bow, rbox(0.07, 0.08, 0.09, 0.014), M.graphite, 0.36, 0, 0);
  const tipZ = 0.38;
  for (const s of [-1, 1]) {
    put(bow, taperTube([[0.36, 0, 0], [0.35, -0.004, 0.14 * s], [0.31, -0.008, 0.27 * s], [0.25, -0.01, tipZ * s]], 0.024, 0.012, 32, 12), M.iron);
    put(bow, new THREE.SphereGeometry(0.017, 12, 8), M.gold, 0.25, -0.01, tipZ * s);
    // the string: glow line from each tip to the nut
    put(bow, tube([[0.25, -0.01, tipZ * s], [-0.01, 0.045, 0]], 0.0035, 8, 5), M.glow);
  }
  // stirrup at the front: a bronze triangle loop
  put(bow, tube([[0.39, -0.02, -0.045], [0.5, -0.06, 0], [0.39, -0.02, 0.045]], 0.009, 24, 8), M.bronze);
  small += 16;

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
