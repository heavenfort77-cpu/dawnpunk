// The robot crossbowman (XB-3), built from code after 1795964356101.jpeg: bowl helmet with a faceplate, lamellar coat
// of lacquered scales over a dark core, bronze pauldrons, segmented arms holding a crossbow low, greaves and boots.
// Character faces +z, ground at y = 0, height 1.8. Every part that will come apart is its own group, named, with an
// anchor (userData.anchor, world rest point). pose(state) sets the whole object for one moment.
import * as THREE from 'three';
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js';
import {put, rbox, cylX, cylZ, ring, tube, taperTube, gearGeo, aimX, instances, merge, coil, V3} from '../tarantula-shared/parts.js';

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
    clothDS: std({color: CFG.cloth, metalness: 0, roughness: 0.85, side: THREE.DoubleSide}),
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
// lamellar rows round an ellipse. Plates line up in columns (one count per section). range [th0, th1] keeps a slice
// (theta 0 = front, +x = his left); perRow puts each row in its own group (returned) so a panel can fan open.
// game build (buildXbow(M, {game: true})): plates are single quads with a small alternating yaw so each still catches
// the light on its own, no stitches, and each cord is a flat band; the film build is unchanged
let GAME = false;
// game LODs 1-2 (opts.coat = 'band'): each coat row is one solid band of `BAND` segments per slice, no single plates
let COAT = 'plates';
let BAND = 16;
function band(pts, hgt) {
  const pos = [];
  const idx = [];
  pts.forEach((p) => pos.push(p.x, p.y - hgt / 2, p.z, p.x, p.y + hgt / 2, p.z));
  for (let i = 0; i < pts.length - 1; i++) {
    const k = i * 2;
    idx.push(k, k + 2, k + 1, k + 1, k + 2, k + 3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}
function lamellar(parent, rows, {w, h, t, gap, tilt, mat, lace, cord = 0.006, skip = () => false, range = null, perRow = false}) {
  const {a: a0, b: b0} = rows[0];
  const n = Math.floor((2 * Math.PI * Math.sqrt((a0 * a0 + b0 * b0) / 2)) / (w + gap));
  const inRange = (th) => {
    if (!range) return true;
    const x = th > Math.PI ? th - Math.PI * 2 : th;
    return range[0] <= range[1] ? x >= range[0] && x < range[1] : x >= range[0] || x < range[1];
  };
  const plateGeo = GAME ? new THREE.PlaneGeometry(w, h).translate(0, 0, t / 2) : new RoundedBoxGeometry(w, h, t, 1, 0.003);
  const bandRow = COAT === 'band';
  const stitchGeo = new THREE.BoxGeometry(w * 0.12, h * 0.22, t * 0.5);
  const groups = [];
  let count = 0;
  let all = {mats: [], stitches: [], bands: [], rows: []};
  rows.forEach(({y, a, b}) => {
    const acc = perRow ? {mats: [], stitches: [], bands: [], rows: []} : all;
    const ths = [];
    for (let i = 0; i < n; i++) {
      const th = (i / n) * Math.PI * 2;
      if (skip(th) || !inRange(th)) continue;
      ths.push(th);
      if (bandRow) continue;
      const x = a * Math.sin(th);
      const z = b * Math.cos(th);
      const nx = x / (a * a);
      const nz = z / (b * b);
      const nl = Math.hypot(nx, nz);
      tmpO.position.set(x, y, z);
      tmpO.rotation.set(0, 0, 0);
      tmpO.lookAt(x + nx / nl, y, z + nz / nl);
      tmpO.rotateX(tilt);
      if (GAME) tmpO.rotateY(i % 2 ? 0.1 : -0.1);
      tmpO.updateMatrix();
      acc.mats.push(tmpO.matrix.clone());
      if (GAME) continue;
      // two short vertical stitches just under the cord
      for (const sx of [-0.22, 0.22]) {
        tmpO.translateX(sx * w);
        tmpO.translateY(h * 0.06);
        tmpO.translateZ(t * 0.55);
        tmpO.updateMatrix();
        acc.stitches.push(tmpO.matrix.clone());
        tmpO.translateX(-sx * w);
        tmpO.translateY(-h * 0.06);
        tmpO.translateZ(-t * 0.55);
      }
    }
    if (lace) {
      // the cord: a maroon band round the row a little above its middle, over the slice's plates only
      const pts = [];
      const full = !range;
      const th0 = full ? 0 : Math.min(...ths.map((x) => (x > Math.PI ? x - Math.PI * 2 : x))) - Math.PI / n;
      const th1 = full ? Math.PI * 2 : Math.max(...ths.map((x) => (x > Math.PI ? x - Math.PI * 2 : x))) + Math.PI / n;
      const back = range && range[0] > range[1];
      const A0 = back ? range[0] : th0;
      const A1 = back ? range[1] + Math.PI * 2 : th1;
      const N = bandRow ? (full ? BAND * 2 : BAND) : full ? 64 : 32;
      for (let i = 0; i <= N - (full ? 1 : 0); i++) {
        const th = A0 + ((A1 - A0) * i) / N;
        pts.push(new V3((a + t * (GAME ? 1.2 : 0.7)) * Math.sin(th), y + h * 0.2, (b + t * (GAME ? 1.2 : 0.7)) * Math.cos(th)));
      }
      if (GAME) {
        if (full) pts.push(pts[0].clone());
        // the row itself, as one band at the plates' face (LOD 1-2), then the cord over it
        if (bandRow) acc.rows.push(band(pts.map((p) => new V3(p.x * (a + t * 0.5) / (a + t * 1.2), y, p.z * (b + t * 0.5) / (b + t * 1.2))), h));
        acc.bands.push(band(pts, cord * 2));
      } else acc.bands.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, full), full ? 128 : 64, cord, 6, full));
    }
    if (perRow) {
      const g = new THREE.Group();
      g.userData.y = y;
      parent.add(g);
      groups.push(g);
      flush(g, acc);
    }
  });
  if (!perRow) flush(parent, all);
  function flush(g, acc) {
    if (acc.mats.length) instances(g, plateGeo, mat, acc.mats);
    if (lace && acc.stitches.length) instances(g, stitchGeo, lace, acc.stitches);
    if (acc.rows.length) put(g, merge(acc.rows), mat);
    if (lace && acc.bands.length) put(g, merge(acc.bands), lace);
    count += acc.mats.length + acc.stitches.length;
  }
  groups.count = count;
  return groups;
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

export function buildXbow(M, opts = {}) {
  GAME = !!opts.game;
  COAT = opts.coat ?? 'plates';
  BAND = opts.band ?? 16;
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
  const hPlates = [];
  for (let k = 0; k < 4; k++) {
    // plate k spans sphere phi k*90..k*90+90; its middle points along (-cos phi, sin phi) in x, z
    const pg = new THREE.Group();
    const pm = k * (Math.PI / 2) + Math.PI / 4;
    pg.userData.dir = [-Math.cos(pm), 0, Math.sin(pm)];
    bowl.add(pg);
    hPlates.push(pg);
    put(pg, new THREE.SphereGeometry(0.168, 24, 14, k * (Math.PI / 2) + 0.035, Math.PI / 2 - 0.07, 0.12, Math.PI * 0.5 - 0.12), M.bronze);
    // a gold rib along each seam
    const th = k * (Math.PI / 2);
    const rib = [];
    for (let i = 0; i <= 10; i++) {
      const p = 0.1 + (i / 10) * (Math.PI * 0.5 - 0.1);
      rib.push([0.171 * Math.sin(p) * Math.sin(th), 0.171 * Math.cos(p), 0.171 * Math.sin(p) * Math.cos(th)]);
    }
    put(pg, tube(rib, 0.006, 24, 6), M.gold);
  }
  // crown cap and knob
  const crown = new THREE.Group();
  bowl.add(crown);
  put(crown, new THREE.SphereGeometry(0.05, 20, 10, 0, Math.PI * 2, 0, Math.PI * 0.5), M.bronze, 0, 0.152, 0);
  put(crown, new THREE.CylinderGeometry(0.012, 0.018, 0.035, 12), M.gold, 0, 0.21, 0);
  // the brim: a wide flat lip sloping down, gold rim
  const brimPts = [new THREE.Vector2(0.15, 0.012), new THREE.Vector2(0.235, -0.012), new THREE.Vector2(0.238, -0.026), new THREE.Vector2(0.15, -0.006)];
  const brim = new THREE.Group();
  helmet.add(brim);
  put(brim, new THREE.LatheGeometry([...brimPts, brimPts[0]], 64), M.bronze, 0, 0, 0);
  put(brim, new THREE.TorusGeometry(0.238, 0.008, 8, 72).rotateX(Math.PI / 2), M.gold, 0, -0.02, 0);
  // neck guard: 3 tiered bronze lames hanging at the sides and back, gold edge on the last
  const guard = [];
  for (let l = 0; l < 3; l++) {
    const r = 0.16 + l * 0.014;
    const lg = new THREE.Group();
    helmet.add(lg);
    guard.push(lg);
    put(lg, new THREE.CylinderGeometry(r, r + 0.012, 0.05, 40, 1, true, Math.PI * 0.32, Math.PI * 1.36), M.bronze, 0, -0.05 - l * 0.042, -0.01);
    if (l === 2) put(lg, new THREE.TorusGeometry(r + 0.012, 0.005, 6, 40, Math.PI * 1.36).rotateX(Math.PI / 2).rotateY(-Math.PI * 0.82), M.gold, 0, -0.075 - l * 0.042, -0.01);
  }
  // brim rivets
  ringOf(brim, new THREE.SphereGeometry(0.005, 6, 4), M.gold, 20, 0.19, 0.004);
  small += 26;

  // ================================================================ FACE (a full bronze mask, opens on its own)
  const face = (P.face = part(root, 'face', 0, 1.53, 0.02));
  // the mask is the front of a sphere, widened so the cheeks fill the brim's inner edge
  const MR = 0.138;
  const MX = 1.26;
  // the visor: everything bronze on the face hangs from a hinge at the chin (FH): its top tips out under the brim
  // first, then the whole visor rises forward, clear of the brim and the collar
  const FH = [0, -0.11, 0.06];
  const visor = new THREE.Group();
  visor.position.set(...FH);
  face.add(visor);
  const vIn = new THREE.Group();
  vIn.position.set(-FH[0], -FH[1], -FH[2]);
  visor.add(vIn);
  const mask = new THREE.Group();
  mask.position.set(0, 0.02, 0);
  mask.scale.set(MX, 1, 1);
  vIn.add(mask);
  // the skull stays: a dark head under the visor, widened like the mask
  const skull = new THREE.Group();
  skull.position.set(0, 0.02, 0);
  skull.scale.set(MX, 1, 1);
  face.add(skull);
  // a point on the mask's surface at (x, y) in face space, lifted off it by `lift`
  const onMask = (x, y, lift = 0.003) => {
    const u = x / MX;
    const v = y - 0.02;
    return [x, y, Math.sqrt(Math.max(0, MR * MR - u * u - v * v)) + lift];
  };
  // dark skull behind it
  put(skull, new THREE.SphereGeometry(0.13, 28, 16), M.graphite, 0, 0, -0.012);
  // the mask plate
  put(mask, new THREE.SphereGeometry(MR, 40, 20, Math.PI / 2 - 1.15, 2.3, 0.92, 1.5), M.bronze);
  // eye band: a dark recess under the brim, the green slit inside it
  put(mask, new THREE.SphereGeometry(MR + 0.004, 40, 4, Math.PI / 2 - 0.95, 1.9, 1.24, 0.18), M.black);
  put(mask, new THREE.SphereGeometry(MR + 0.006, 32, 2, Math.PI / 2 - 0.62, 1.24, 1.315, 0.028), M.glow);
  // brow ridge over the band
  put(mask, new THREE.SphereGeometry(MR + 0.01, 40, 3, Math.PI / 2 - 1.0, 2.0, 1.17, 0.07), M.bronze);
  // moulded nose: a tapered ridge from the band to the tip
  put(vIn, taperTube([onMask(0, 0.045, 0.004), onMask(0, 0.02, 0.016), onMask(0, -0.005, 0.022)], 0.016, 0.022, 12, 10), M.bronze);
  put(vIn, new THREE.SphereGeometry(0.02, 14, 10), M.bronze, ...onMask(0, -0.01, 0.016)).scale.set(1.5, 0.8, 0.9);
  // cheekbones: flattened bronze swells either side of the nose
  for (const sx of [-1, 1]) put(vIn, new THREE.SphereGeometry(0.04, 18, 12), M.bronze, ...onMask(0.075 * sx, -0.005, -0.03)).scale.set(1.4, 0.55, 0.45);
  // the mouth: a wide downturned open slot, centre higher than the corners, a dark recess with a lip rim
  const mouth = [onMask(-0.068, -0.058), onMask(-0.04, -0.044), onMask(0, -0.04), onMask(0.04, -0.044), onMask(0.068, -0.058)];
  put(vIn, tube(mouth, 0.012, 32, 10), M.black);
  put(vIn, tube(mouth.map(([x, y]) => onMask(x, y - 0.016, 0.006)), 0.005, 32, 8), M.bronze);
  // vent teeth inside the mouth: 5 thin dark-steel bars
  for (let i = 0; i < 5; i++) {
    const x = -0.04 + i * 0.02;
    put(vIn, rbox(0.004, 0.016, 0.004, 0.001), M.graphite, ...onMask(x, -0.045 - Math.abs(x) * 0.25, 0.008));
  }
  // chin: the bottom of the mask, a little forward
  put(vIn, new THREE.SphereGeometry(0.05, 18, 10), M.bronze, ...onMask(0, -0.085, -0.035)).scale.set(1.6, 0.7, 0.8);
  // behind the visor: two lens eyes (glossy black, thin green bezel, dark collar) and a jaw gear
  const eyes = [];
  for (const sx of [-1, 1]) {
    const e = new THREE.Group();
    e.position.set(0.046 * sx, 0.062, 0.094);
    face.add(e);
    eyes.push(e);
    put(e, cylZ(0.027, 0.027, 0.016, 24), M.graphite, 0, 0, -0.004);
    put(e, new THREE.SphereGeometry(0.019, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2).rotateX(Math.PI / 2), M.black, 0, 0, 0.004);
    put(e, new THREE.TorusGeometry(0.021, 0.0018, 6, 28), M.glow, 0, 0, 0.005);
  }
  const jawGear = put(face, gearGeo(10, 0.024, 0.019, 0.008, 0.006, 3), M.steel, 0, -0.045, 0.098);
  small += 21;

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
  const gears = [];
  for (const [x, y, s] of [[-0.12, 1.25, 0.06], [0.13, 1.1, 0.05], [-0.07, 0.98, 0.045], [0.14, 1.3, 0.04], [-0.15, 1.05, 0.035]]) {
    const gm = put(chest, gearGeo(12, s, s * 0.82, 0.02, s * 0.3, 4), M.steel, x, y, 0.2);
    gm.rotation.y = x * 2.2;
    gm.userData.k = (0.06 / s) * (gears.length % 2 ? -1 : 1);
    gears.push(gm);
  }
  // the power core: a lit coil in a dark cradle, inside the mechanism behind the plates
  put(chest, coil(0.045, 0.0035, 7, 0.3).rotateZ(Math.PI / 2), M.glow, 0, 1.0, 0.13);
  put(chest, new THREE.CylinderGeometry(0.03, 0.03, 0.34, 16), M.black, 0, 1.15, 0.13);
  for (const y of [0.99, 1.31]) put(chest, new THREE.CylinderGeometry(0.06, 0.06, 0.02, 24), M.graphite, 0, y, 0.13);
  small += 14;
  // torso rows: y from shoulders down to the belt, the barrel bellies a little at the chest
  const tRows = [];
  for (let r = 0; r < 7; r++) {
    const y = 1.385 - r * 0.07;
    const bell = 1 + 0.06 * Math.sin((r / 6) * Math.PI);
    tRows.push({y, a: 0.32 * bell, b: 0.235 * bell});
  }
  const LAM = {w: 0.036, h: 0.085, t: 0.011, gap: 0.003, tilt: 0.06, mat: M.lacquer, lace: M.lace};
  const chestFront = (P.chestFront = part(chest, 'chestFront', 0, 0, 0));
  const chestBack = (P.chestBack = part(chest, 'chestBack', 0, 0, 0));
  const frontRows = lamellar(chestFront, tRows, {...LAM, range: [-Math.PI / 2, Math.PI / 2], perRow: true});
  small += frontRows.count + lamellar(chestBack, tRows, {...LAM, range: [Math.PI / 2, -Math.PI / 2]}).count;
  // ================================================================ BELT and SKIRT
  const skirt = (P.skirt = part(root, 'skirt', 0, 0, 0));
  skirt.userData.anchor = [0, 0.68, 0.24];
  // the skirt in a front half and a back half, so the explode can pull it apart round the legs
  const skirtF = (P.skirtF = part(skirt, 'skirtF', 0, 0, 0));
  const skirtB = (P.skirtB = part(skirt, 'skirtB', 0, 0, 0));
  for (const [g, ts, ra] of [[skirtF, -Math.PI / 2, 0], [skirtB, Math.PI / 2, Math.PI]]) {
    const under = put(g, new THREE.CylinderGeometry(0.3, 0.35, 0.4, 32, 1, true, ts, Math.PI), M.bronzeIn, 0, 0.69, 0);
    under.scale.set(1, 1, 0.78);
    put(g, new THREE.TorusGeometry(0.332, 0.032, 10, 24, Math.PI).rotateX(Math.PI / 2).rotateY(ra), M.cloth, 0, 0.9, 0).scale.set(1, 1, 0.76);
    put(g, new THREE.CylinderGeometry(0.325, 0.325, 0.035, 24, 1, true, ts, Math.PI), M.black, 0, 0.865, 0).scale.set(1, 1, 0.76);
    for (const [y, r] of [[0.915, 0.352], [0.885, 0.356]]) put(g, new THREE.TorusGeometry(r, 0.008, 6, 32, Math.PI).rotateX(Math.PI / 2).rotateY(ra), M.lace, 0, y, 0).scale.set(1, 1, 0.77);
    const hem = put(g, new THREE.CylinderGeometry(0.392, 0.4, 0.035, 24, 1, true, ts, Math.PI), M.cloth, 0, 0.495, 0);
    hem.scale.set(1, 1, 0.8);
    hem.material = M.clothDS;
  }
  put(skirtF, rbox(0.06, 0.05, 0.02, 0.006), M.gold, 0, 0.87, 0.255);
  for (const s of [-1, 1]) put(skirtF, rbox(0.07, 0.08, 0.04, 0.012), M.stock, 0.25 * s, 0.84, 0.17);
  const sRows = [];
  for (let r = 0; r < 4; r++) {
    const y = 0.8 - r * 0.085;
    const k = r / 3;
    sRows.push({y, a: 0.335 + 0.05 * k, b: 0.255 + 0.045 * k});
  }
  const SL = {w: 0.05, h: 0.1, t: 0.012, gap: 0.004, tilt: 0.08, mat: M.lacquer, lace: M.lace, cord: 0.007, skip: (th) => Math.abs(th) < 0.06 || Math.abs(th - Math.PI * 2) < 0.06};
  small += lamellar(skirtF, sRows, {...SL, range: [-Math.PI / 2, Math.PI / 2]}).count + lamellar(skirtB, sRows, {...SL, range: [Math.PI / 2, -Math.PI / 2]}).count;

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
    put(chestBack, tube([[0.08 * s, 1.36, -0.21], [0.24 * s, 1.42, -0.21], [0.38 * s, 1.36, -0.1], [0.42 * s, 1.24, 0]], 0.012, 32, 8), M.rubber);
    put(chestBack, tube([[0.04 * s, 1.3, -0.21], [0.26 * s, 1.34, -0.22], [0.41 * s, 1.28, -0.07]], 0.009, 32, 8), M.rubber);
    small += 2;
  }

  // ================================================================ LEGS (hip -> thigh -> knee -> ankle -> boot)
  // each leg is a chain in its own plane: the hip group rolls out by the splay, then y runs down the leg, z forward
  const legs = {};
  for (const s of [-1, 1]) {
    const key = s < 0 ? 'legR' : 'legL';
    const {Lt, Ls, splay} = LEG;
    const legRoot = (P[key] = part(root, key, LEG.hipX * s, LEG.hipY, 0));
    legRoot.rotation.z = splay * s;
    const thigh = new THREE.Group();
    legRoot.add(thigh);
    // thigh (mostly under the skirt)
    seg(thigh, [0, 0, 0], [0, -Lt, 0], cylX(0.12, 0.105, Lt, 18).translate(Lt / 2, 0, 0), M.graphite);
    const knee = new THREE.Group();
    knee.position.set(0, -Lt, 0);
    thigh.add(knee);
    seg(knee, [0, 0, 0], [0, -Ls, 0], cylX(0.09, 0.075, Ls, 18).translate(Ls / 2, 0, 0), M.graphite);
    put(knee, new THREE.TorusGeometry(0.09, 0.0045, 6, 32).rotateX(Math.PI / 2), M.glow, 0, -0.01, 0);
    // knee cop: bronze dome with gold rim
    const cop = new THREE.Group();
    knee.add(cop);
    const kc = put(cop, new THREE.SphereGeometry(0.09, 24, 12, 0, Math.PI * 2, 0, 1.1), M.bronze, 0, 0, 0.065);
    kc.rotation.x = Math.PI / 2 - 0.15;
    const kr = put(cop, new THREE.TorusGeometry(0.09 * Math.sin(1.1), 0.007, 8, 40), M.gold, 0, -0.002, 0.065 + 0.09 * Math.cos(1.1));
    kr.rotation.x = -0.15;
    // greave: two bronze plates down the front of the shin with a gap, gold edge at the top
    const greave = [];
    for (let g = 0; g < 2; g++) {
      const gg = new THREE.Group();
      knee.add(gg);
      greave.push(gg);
      seg(gg, [0, -0.06, 0.012], [0, -Ls + 0.04, 0.012], ring(0.04 + g * 0.14, 0.17 + g * 0.13, 0.086 - g * 0.008, 0.104 - g * 0.008, 0.01, {a0: -1.5, a1: 1.5}), M.bronze);
      if (g === 0) seg(gg, [0, -0.06, 0.012], [0, -Ls + 0.04, 0.012], ring(0.03, 0.042, 0.088, 0.108, 0.004, {a0: -1.6, a1: 1.6}), M.gold);
    }
    // calf pistons behind
    piston(knee, [0.03 * s, -0.04, -0.07], [0.02 * s, -Ls + 0.08, -0.06], 0.012, M);
    piston(knee, [-0.03 * s, -0.04, -0.07], [-0.02 * s, -Ls + 0.08, -0.06], 0.01, M);
    const ankle = new THREE.Group();
    ankle.position.set(0, -Ls, 0);
    knee.add(ankle);
    // boot, level with the floor whatever the splay: dark block, bronze toe cap, black sole, ankle collar
    const boot = new THREE.Group();
    boot.rotation.z = -splay * s;
    ankle.add(boot);
    put(boot, rbox(0.15, 0.11, 0.22, 0.035), M.graphite, 0, -0.045, 0.04);
    put(boot, new THREE.SphereGeometry(0.075, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2).rotateX(Math.PI / 2), M.bronze, 0, -0.07, 0.13).scale.set(1, 0.7, 0.8);
    put(boot, rbox(0.16, 0.022, 0.24, 0.008), M.black, 0, -0.099, 0.045);
    put(boot, ring(-0.03, 0.03, 0.075, 0.098, 0.008).rotateZ(Math.PI / 2), M.bronze, 0, 0.02, 0);
    legs[key] = {root: legRoot, thigh, knee, ankle, cop, greave, boot, s};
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

  // ================================================================ RIG: hips (bob, sway) -> upper body (lean, twist) and the legs
  const hips = new THREE.Group();
  hips.name = 'hips';
  hips.position.set(0, PELVIS, 0);
  root.add(hips);
  const upper = new THREE.Group();
  upper.name = 'upper';
  hips.add(upper);
  root.updateMatrixWorld(true);
  for (const k of ['helmet', 'face', 'neck', 'chest', 'skirt', 'pauldronR', 'pauldronL', 'armR', 'armL', 'crossbow']) upper.attach(P[k]);
  for (const k of ['legR', 'legL']) hips.attach(P[k]);

  // ================================================================ EXPLODE: each assembly flies out along its own line
  const X = [];
  const ex = (obj, dir, dist, s = 0, spin = [0, 0, 0]) => X.push({obj, home: obj.position.clone(), rot: obj.rotation.clone(), dir: new V3(...dir).normalize(), dist, s, spin});
  ex(P.helmet, [0, 1, 0.1], 0.5, 0.0, [0, 0.7, 0]);
  ex(P.face, [0, 0.25, 1], 0.5, 0.08, [0.15, 0, 0]);
  ex(P.neck, [0, 1, 0], 0.2, 0.05);
  ex(P.chestFront, [0, 0.12, 1], 0.6, 0.12);
  ex(P.chestBack, [0, 0.12, -1], 0.5, 0.12);
  for (const sd of [-1, 1]) {
    const k = sd < 0 ? 'R' : 'L';
    ex(P['pauldron' + k], [sd, 0.55, -0.1], 0.5, 0.04, [0, 0, 0.35 * sd]);
    ex(P['arm' + k], [sd, -0.05, 0.45], 0.55, 0.1, [0, 0.25 * sd, 0]);
    ex(P['leg' + k], [sd, -0.15, 0], 0.34, 0.28);
  }
  ex(P.crossbow, [0.15, -0.25, 1], 0.85, 0.18, [0, 0.6, 0]);
  ex(P.skirtF, [0, -0.35, 1], 0.42, 0.22);
  ex(P.skirtB, [0, -0.35, -1], 0.42, 0.22);

  // ================================================================ LABEL ANCHORS: {obj, at} (a point in the part's frame)
  const anchors = {};
  const anchor = (key, obj, x, y, z) => (anchors[key] = {obj, at: new V3(x, y, z)});
  anchor('lens', eyes[1], 0, 0, 0.02);
  anchor('visor', vIn, 0.11, 0.0, 0.12);
  anchor('mouth', vIn, 0.05, -0.05, 0.13);
  anchor('jaw', jawGear, 0, 0, 0.01);
  anchor('cop', legs.legR.cop, 0, 0, 0.12);
  anchor('greave', legs.legR.greave[1], 0, -0.24, 0.1);
  anchor('calf', legs.legR.knee, 0, -0.18, -0.08);
  anchor('boot', legs.legR.boot, 0, -0.05, 0.16);
  anchor('plates', frontRows[2], 0.2, frontRows[2].userData.y, 0.2);
  anchor('core', chest, 0, 1.15, 0.18);
  anchor('gears', gears[0], 0, 0, 0.02);
  anchor('crown', crown, 0, 0.23, 0);
  anchor('bowl', hPlates[0], -0.1, 0.12, 0.1);
  anchor('guard', guard[2], -0.15, -0.14, -0.1);
  anchor('brim', brim, 0.23, 0, 0.05);
  anchor('bow', bow, 0.3, 0, 0.3);
  anchor('pauldron', P.pauldronL, 0.05, 0.1, 0.05);

  root.userData = {small, parts: P, gear: cg, hips, upper, legs, X, hPlates, crown, brim, guard, visor, eyes, jawGear, gears, frontRows, anchors};
  root.userData.rest = solveRest();
  return root;
}

// ------------------------------------------------------------ the leg chain's measures (rest pose off the approved still)
export const PELVIS = 0.85;
export const LEG = {
  // hip joint: x out from the middle, height
  hipX: 0.15,
  hipY: 0.82,
  // ankle at rest: x out, height above the floor (sole 0.11 below it)
  ankX: 0.26,
  ankY: 0.11,
  // thigh and shin lengths
  Lt: 0.378,
  Ls: 0.344,
  // the outward roll of each leg's plane
  splay: Math.atan2(0.11, 0.71),
};

// two-bone IK in the leg's plane: hip joint h and ankle target a, both in the hips' parent frame (root-local, metres).
// Returns {hip, knee, ankle} rotations about x (the ankle keeps the sole level), with the knee always bending forward.
export function legIK(s, h, a) {
  const al = LEG.splay * s;
  const dx = a[0] - h[0];
  const dy = a[1] - h[1];
  const dz = a[2] - h[2];
  const yy = -dx * Math.sin(al) + dy * Math.cos(al);
  const L = Math.min(LEG.Lt + LEG.Ls - 1e-4, Math.max(Math.abs(LEG.Lt - LEG.Ls) + 1e-3, Math.hypot(yy, dz)));
  const phi = Math.atan2(dz, -yy);
  const A = Math.acos(Math.min(1, Math.max(-1, (LEG.Lt * LEG.Lt + L * L - LEG.Ls * LEG.Ls) / (2 * LEG.Lt * L))));
  const K = Math.acos(Math.min(1, Math.max(-1, (LEG.Lt * LEG.Lt + LEG.Ls * LEG.Ls - L * L) / (2 * LEG.Lt * LEG.Ls))));
  const bend = Math.PI - K;
  return {hip: -(phi + A), knee: bend, ankle: phi + A - bend};
}
function solveRest() {
  return [-1, 1].map((s) => legIK(s, [LEG.hipX * s, LEG.hipY, 0], [LEG.ankX * s, LEG.ankY, 0]));
}

const sm = (x) => {
  const u = Math.min(1, Math.max(0, x));
  return u * u * (3 - 2 * u);
};

// one moment. S = {hips: {x, y, z, roll, pitch}, upper: {pitch, yaw, roll}, feet: [R, L] ankle targets (root-local),
// toe: [R, L] toe-down radians, open: {eyes, leg, chest, head} 0..1, explode 0..1, spinT, spinA, t}. Pure: sets
// every moving transform from its rest each call.
export function pose(root, S) {
  const U = root.userData;
  const P = U.parts;
  const e = S.explode ?? 0;
  const O = S.open ?? {};
  const t = S.t ?? 0;
  // hips and upper body
  const H = S.hips ?? {};
  U.hips.position.set(H.x ?? 0, PELVIS + (H.y ?? 0), H.z ?? 0);
  U.hips.rotation.set(H.pitch ?? 0, 0, H.roll ?? 0);
  const Up = S.upper ?? {};
  U.upper.rotation.set(Up.pitch ?? 0, Up.yaw ?? 0, Up.roll ?? 0);
  // the explode: every assembly from its rest along its line, staggered
  for (const x of U.X) {
    const k = sm((e - x.s) / (1 - x.s));
    x.obj.position.copy(x.home).addScaledVector(x.dir, x.dist * k);
    x.obj.rotation.set(x.rot.x + x.spin[0] * k, x.rot.y + x.spin[1] * k, x.rot.z + x.spin[2] * k);
  }
  // breathing and a slow head scan (scan off while the head or face is open)
  const b = Math.sin((t / 3.2) * Math.PI * 2);
  P.chest.scale.set(1 + 0.004 * b, 1 + 0.003 * b, 1 + 0.004 * b);
  const quiet = 1 - Math.max(O.eyes ?? 0, O.head ?? 0, e);
  // S.scan overrides the scan angle (the game's idle clip needs one that loops); the film never passes it
  const scan = (S.scan ?? 0.06 * Math.sin((t / 5) * Math.PI * 2)) * quiet;
  P.face.rotation.y += scan;
  P.helmet.rotation.y += scan;
  // the face: helmet up, visor up, out and down; the lenses run out to focus
  const oe = Math.max(O.eyes ?? 0, e);
  // the helmet lifts 90 mm first, so the visor can rise (60 mm), slide out (240 mm) and drop (160 mm) below the eyes
  // without touching the brim or the coat
  P.helmet.position.y += 0.09 * sm(oe / 0.35);
  const up = sm((oe - 0.15) / 0.3);
  const out = sm((oe - 0.4) / 0.35);
  const dn = sm((oe - 0.7) / 0.3);
  U.visor.position.set(0, -0.11 + 0.06 * up - 0.16 * dn, 0.06 + 0.24 * out);
  U.visor.rotation.set(0, 0, 0);
  for (const ey of U.eyes) ey.position.z = 0.094 + 0.014 * oe + 0.003 * Math.sin(t * 3) * oe;
  U.jawGear.rotation.z = (S.spinT ?? 0) * 3;
  // the helmet: plates lift and splay, the crown rises, the brim lifts, the neck guard lames drop and spread
  const oh = Math.max(O.head ?? 0, e);
  for (const pg of U.hPlates) {
    const [dx, , dz] = pg.userData.dir;
    pg.position.set(dx * 0.09 * oh, 0.08 * oh, dz * 0.09 * oh);
    pg.rotation.set(dz * 0.35 * oh, 0, -dx * 0.35 * oh);
  }
  U.crown.position.y = 0.15 * oh;
  U.crown.rotation.y = (S.spinT ?? 0) * 2 * oh;
  U.brim.position.y = 0.03 * oh;
  U.guard.forEach((lg, l) => {
    lg.position.y = -(l + 1) * 0.028 * oh;
    const sc = 1 + 0.05 * (l + 1) * oh;
    lg.scale.set(sc, 1, sc);
  });
  // the chest: the front panel pulls forward and its rows fan apart; the gears run fast inside
  const oc = Math.max(O.chest ?? 0, 0);
  P.chestFront.position.z += 0.24 * oc;
  P.chestFront.position.y += 0.04 * oc;
  U.frontRows.forEach((g, r) => {
    g.position.set(0, (r - 3) * 0.032 * Math.max(oc, e), 0.025 * (r % 2) * Math.max(oc, e));
  });
  for (const g of U.gears) g.rotation.z = (S.spinA ?? 0) * g.userData.k * 6;
  U.gear.rotation.z = (S.spinT ?? 0) * 1.5;
  // the legs: IK to the feet (rest angles while exploded), then the right leg's own teardown
  const feet = S.feet ?? [[-LEG.ankX, LEG.ankY, 0], [LEG.ankX, LEG.ankY, 0]];
  const toe = S.toe ?? [0, 0];
  [-1, 1].forEach((s, i) => {
    const L = U.legs[s < 0 ? 'legR' : 'legL'];
    let q;
    if (e > 0.001) q = U.rest[i];
    else {
      const hx = U.hips.position.x + LEG.hipX * s;
      const hy = U.hips.position.y + (LEG.hipY - PELVIS);
      q = legIK(s, [hx, hy, U.hips.position.z], feet[i]);
    }
    // keep the leg planes level in the world whatever the hips do
    L.root.rotation.set(-(H.pitch ?? 0), 0, LEG.splay * s - (H.roll ?? 0));
    L.thigh.rotation.x = q.hip;
    L.knee.rotation.x = q.knee;
    L.ankle.rotation.x = q.ankle + toe[i];
    const ol = s < 0 ? Math.max(O.leg ?? 0, e) : e;
    L.knee.position.y = -LEG.Lt - 0.045 * ol;
    L.ankle.position.y = -LEG.Ls - 0.06 * ol;
    L.cop.position.set(0, 0.02 * ol, 0.1 * ol);
    L.greave.forEach((gg, g) => {
      gg.position.set(0, -0.02 * g * ol, (0.06 + 0.03 * g) * ol);
      gg.rotation.x = -0.12 * (g ? 1 : -1) * ol;
    });
    L.boot.position.y = -0.03 * ol;
  });
}
