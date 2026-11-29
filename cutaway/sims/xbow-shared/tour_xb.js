// The XB-3 film tour, ported 1:1 from the approved tarantula film (tarantula-shared/tour.js): the same script times,
// the same act clocks (open, hold, close), the same camera machinery (each act's view on a gaussian-smoothed copy of
// the body's path, blended over 0.9 s with a short dolly out, the follow easing to a stop before a jump), the same
// explode and turntable. What changes is the body: a biped walk with planted feet (two-bone IK in xbow.js), a biped
// jump (crouch, push, tuck, absorb), and cameras aimed at this body's parts, each from its own side, height, distance.
// Walk timing is a GUESS until checked against a Muybridge plate (owner's PDF not attached): heavy walk, cycle 1.15 s,
// stance 60 %, step 0.5 m. Everything is a pure function of film time t.
import {LEG} from './xbow.js';

const smoother = (x) => {
  const u = Math.min(1, Math.max(0, x));
  return u * u * u * (u * (u * 6 - 15) + 10);
};
const ss = (a, b, t) => smoother((t - a) / (b - a));
const lerp = (a, b, k) => a + (b - a) * k;
const D2R = Math.PI / 180;
const pulse = (a, b, c, t) => ss(a, b, t) * (1 - ss(b, c, t));
const frac = (x) => x - Math.floor(x);

// ------------------------------------------------------------ CONFIG: the walk and the jumps
export const WALK = {
  // full gait cycle in seconds (two steps): GUESS, heavy armoured walk
  cycle: 1.15,
  // share of the cycle a foot is on the floor
  stance: 0.6,
  // top walking speed, m/s
  vmax: 0.85,
  // swing foot lift at full stride, m
  lift: 0.12,
  // pelvis dip at each contact, m
  bob: 0.022,
  // pelvis side shift over the stance foot, m
  sway: 0.03,
};
// the jump: how far the pelvis sinks before the push, and the absorb after touch-down
const CROUCH = 0.14;
const LAND = 0.45;

export const ACT_KEYS = ['eyes', 'leg', 'chest', 'head'];
const ACT = {
  eyes: {open: [0.3, 1.3], close: [1.95, 2.45]},
  leg: {open: [0.5, 1.45], close: [2.05, 2.5]},
  chest: {open: [0.3, 1.35], close: [2.0, 2.5]},
  head: {open: [0.3, 1.3], close: [1.95, 2.45]},
};

// ------------------------------------------------------------ cameras: [az, el, d, tx, ty, tz, sx, sy, fov], az from
// the face (0 = straight at it, + toward his left), target offsets in the body's frame (x his left, z forward), ty is
// a height above the floor; u = seconds into the view
const H = 32;
export const CAMS = {
  intro: (u) => {
    const k = ss(0, 3.2, u);
    return [lerp(H + 10, H - 2, k), lerp(8, 6, k), lerp(4.9, 4.4, k), lerp(-0.1, 0.1, k), 0.95, 0.0, 0, -14, 36];
  },
  // the face in macro, nearly head-on and level
  eyes: (u) => [lerp(H - 24, H - 16, ss(0, 2.6, u)), lerp(4, 1, ss(0, 2.6, u)), lerp(2.0, 1.6, ss(0, 1.8, u)), 0.0, 1.74, 0.2, 0, -14, 36],
  // the right leg from his right side, low
  leg: (u) => [lerp(-58, -72, ss(0, 2.6, u)), lerp(8, 12, ss(0, 2.6, u)), lerp(3.6, 3.3, ss(0, 1.8, u)), -0.22, 0.85, 0.15, 0, -14, 36],
  // the chest from above the front
  chest: (u) => [lerp(H - 6, H - 20, ss(0, 2.6, u)), lerp(34, 28, ss(0, 2.6, u)), lerp(3.9, 3.4, ss(0, 1.8, u)), 0.0, 1.08, 0.26, 0, -14, 36],
  // the helmet from behind his left shoulder, above
  head: (u) => [lerp(H + 96, H + 112, ss(0, 2.6, u)), lerp(24, 19, ss(0, 2.6, u)), lerp(2.5, 2.15, ss(0, 1.8, u)), 0.0, 1.68, 0.0, 0, -14, 36],
  exploded: (u) => [H + 6 * u, lerp(14, 20, ss(0, 2.0, u)), lerp(6.8, 7.4, ss(0, 1.6, u)), 0.0, 1.0, 0.1, 0, -14, 36],
  hero: (u) => [lerp(H - 40, H + 20, ss(0, 3.0, u)), lerp(12, 6, ss(0, 3.0, u)), lerp(5.4, 4.8, ss(0, 3.0, u)), 0.15, 0.92, 0.0, 0, -14, 36],
  jump: (u) => [lerp(H + 16, H + 8, ss(0, 3.0, u)), lerp(6, 3, ss(0, 1.6, u)), lerp(5.0, 4.6, ss(0, 1.2, u)) - 0.3 * ss(1.4, 3.3, u), 0.25, lerp(0.92, 1.0, ss(0.4, 1.8, u)), 0.0, 0, -14, 36],
};

export function makeTour(TL) {
  const SCRIPT = [...TL.script].sort((a, b) => a.t - b.t);
  const DURATION = TL.duration;
  const EVENTS = SCRIPT.map((e) => e.t);
  const at = (act) => SCRIPT.filter((e) => e.act === act).map((e) => e.t);
  const T_EXP = at('exploded')[0] ?? 999;
  const T_ASM = at('assemble')[0] ?? 999;
  const T_HERO = at('hero')[0] ?? 999;
  const T_JUMP = at('jump')[0] ?? 999;
  // the two jumps, at the tarantula's times: out of the walk-in, and the last one
  const J1 = {t0: 1.5, tl: 1.98, ta: 2.55, dist: 0.55, h: 0.3};
  const J2 = {t0: T_JUMP + 0.25, tl: T_JUMP + 0.72, ta: T_JUMP + 1.3, dist: 0.7, h: 0.36};
  const jumpAt = (t, J) => {
    const {t0, tl, ta, h} = J;
    if (t < t0 || t > ta + LAND) return {dy: 0, pitch: 0, tuck: 0, air: 0, win: 0};
    const win = 1;
    if (t < tl) {
      const c = ss(t0, tl - 0.12, t);
      const push = ss(tl - 0.12, tl, t);
      return {dy: -CROUCH * c * (1 - push), pitch: 0.12 * c * (1 - push) - 0.06 * push, tuck: 0, air: 0, win};
    }
    if (t < ta) {
      const q = (t - tl) / (ta - tl);
      const tuck = ss(0, 0.28, q) * (1 - ss(0.7, 1.0, q));
      return {dy: 4 * h * q * (1 - q), pitch: -0.06 * (1 - 2 * q) + 0.05 * Math.sin(Math.PI * q), tuck, air: 1, win};
    }
    const k = (t - ta) / LAND;
    const s = Math.sin(Math.PI * Math.min(1, k)) * (1 - 0.35 * k);
    return {dy: -0.1 * s, pitch: 0.08 * s, tuck: 0, air: 0, win};
  };
  const jumpBoth = (t) => {
    const a = jumpAt(t, J1);
    const b = jumpAt(t, J2);
    return {dy: a.dy + b.dy, pitch: a.pitch + b.pitch, tuck: Math.max(a.tuck, b.tuck), air: Math.max(a.air, b.air), win: Math.max(a.win, b.win)};
  };
  const openOf = (act, t) => {
    let v = 0;
    for (const t0 of at(act)) {
      const A = ACT[act];
      v = Math.max(v, ss(t0 + A.open[0], t0 + A.open[1], t) * (1 - ss(t0 + A.close[0], t0 + A.close[1], t)));
    }
    return v;
  };
  const explodeAt = (t) => ss(T_EXP + 0.2, T_EXP + 1.8, t) * (1 - ss(T_ASM, T_ASM + 1.0, t));
  const TT = [T_EXP + 0.2, T_ASM + 1.3];
  const turnAt = (t) => {
    const [a, b] = TT;
    if (t <= a) return 0;
    const R = 0.6;
    const span = b - a;
    const v = 360 / (span - R);
    const x = Math.min(t, b) - a;
    if (x < R) return (v * x * x) / (2 * R);
    if (x < span - R) return v * (x - R / 2);
    const y = x - (span - R);
    return v * (span - 1.5 * R) + v * y - (v * y * y) / (2 * R);
  };
  const activity = (t) => Math.max(...ACT_KEYS.map((a) => openOf(a, t)), explodeAt(t));

  // ---------------------------------------------------------- tables at 240 Hz: speed, heading, position, gait phase,
  // and the busy clocks (gears turn 6x while an assembly is open, the chest's gears 5x again while it is open)
  const KEYS = [
    [-1.5, WALK.vmax, 12],
    [0.7, WALK.vmax * 0.95, 9],
    [1.42, 0, 0],
    [J1.tl, 0, 0],
    [(J1.tl + J1.ta) / 2, (2 * J1.dist) / (J1.ta - J1.tl), 0],
    [J1.ta, 0, 0],
    [T_HERO + 0.3, 0, 0],
    [T_HERO + 0.8, WALK.vmax * 0.7, -16],
    [T_JUMP - 0.55, WALK.vmax * 0.65, -16],
    [T_JUMP - 0.05, 0, 0],
    [J2.tl, 0, 0],
    [(J2.tl + J2.ta) / 2, (2 * J2.dist) / (J2.ta - J2.tl), 0],
    [J2.ta, 0, 0],
  ];
  const keyAt = (t) => {
    if (t <= KEYS[0][0]) return [KEYS[0][1], KEYS[0][2]];
    for (let i = 0; i < KEYS.length - 1; i++) {
      const [a, va, wa] = KEYS[i];
      const [b, vb, wb] = KEYS[i + 1];
      if (t <= b) {
        const k = ss(a, b, t);
        return [lerp(va, vb, k), lerp(wa, wb, k)];
      }
    }
    const L = KEYS[KEYS.length - 1];
    return [L[1], L[2]];
  };
  const T0 = -1.5;
  const DT = 1 / 240;
  const N = Math.ceil((DURATION + 1 - T0) / DT) + 2;
  const PX = new Float64Array(N);
  const PZ = new Float64Array(N);
  const PY = new Float64Array(N);
  const PH = new Float64Array(N);
  const SV = new Float64Array(N);
  const SPIN = new Float64Array(N);
  const SPINA = new Float64Array(N);
  // the walk-in ends at the origin facing +z: integrate, then shift and turn the whole path so the stop at 1.42 lands
  // at (0, 0) with yaw 0
  let x = 0;
  let z = 0;
  let yaw = 0;
  let ph = 0;
  let sp = 0;
  let spa = 0;
  for (let i = 0; i < N; i++) {
    const t = T0 + i * DT;
    const [v, w] = keyAt(t);
    const j = jumpBoth(t);
    // walking speed: the path speed outside the jump windows (the jump's own travel is a hop, not steps)
    const vw = v * (1 - j.win);
    PX[i] = x;
    PZ[i] = z;
    PY[i] = yaw;
    PH[i] = ph;
    SV[i] = vw;
    SPIN[i] = sp;
    SPINA[i] = spa;
    x += Math.sin(yaw) * v * DT;
    z += Math.cos(yaw) * v * DT;
    yaw += w * D2R * DT;
    ph += (DT / WALK.cycle) * ss(0.0, 0.06, vw);
    const r = 1 + 5 * activity(t);
    sp += r * DT;
    spa += (r + 5 * openOf('chest', t)) * DT;
  }
  const iStop = Math.round((1.42 - T0) / DT);
  const [ox, oz, oy] = [PX[iStop], PZ[iStop], PY[iStop]];
  for (let i = 0; i < N; i++) {
    const dx = PX[i] - ox;
    const dz = PZ[i] - oz;
    const c = Math.cos(-oy);
    const s = Math.sin(-oy);
    PX[i] = dx * c + dz * s;
    PZ[i] = -dx * s + dz * c;
    PY[i] -= oy;
  }
  const look = (A, t) => {
    const u = Math.max(0, Math.min(N - 1.000001, (t - T0) / DT));
    const i = Math.floor(u);
    return A[i] + (A[i + 1] - A[i]) * (u - i);
  };
  const pathAt = (t) => ({x: look(PX, t), z: look(PZ, t), yaw: look(PY, t)});
  const spinAt = (t) => look(SPIN, t);
  const spinAAt = (t) => look(SPINA, t);
  const rateAt = (t) => (look(SV, t) > 0.02 ? 1 / WALK.cycle : 0);

  // the camera's path: the body's path low-passed (gaussian, sigma 0.4 s)
  const CHZ = 60;
  const CN = Math.ceil((DURATION + 1 - T0) * CHZ);
  const raw = Array.from({length: CN}, (_, i) => pathAt(T0 + i / CHZ));
  const SIG = 0.4 * CHZ;
  const KR = Math.ceil(3 * SIG);
  const KW = Array.from({length: 2 * KR + 1}, (_, j) => Math.exp(-0.5 * Math.pow((j - KR) / SIG, 2)));
  const CX = new Float64Array(CN);
  const CZ = new Float64Array(CN);
  const CY = new Float64Array(CN);
  for (let i = 0; i < CN; i++) {
    let sx = 0;
    let sz = 0;
    let sy = 0;
    let sw = 0;
    for (let j = -KR; j <= KR; j++) {
      const p = raw[Math.max(0, Math.min(CN - 1, i + j))];
      const w = KW[j + KR];
      sx += p.x * w;
      sz += p.z * w;
      sy += p.yaw * w;
      sw += w;
    }
    CX[i] = sx / sw;
    CZ[i] = sz / sw;
    CY[i] = sy / sw;
  }
  const camPath = (t) => {
    const u = Math.max(0, Math.min(CN - 1.000001, (t - T0) * CHZ));
    const i = Math.floor(u);
    const f = u - i;
    return {x: CX[i] + (CX[i + 1] - CX[i]) * f, z: CZ[i] + (CZ[i + 1] - CZ[i]) * f, yaw: CY[i] + (CY[i + 1] - CY[i]) * f};
  };

  // the right leg: the knee lifted high in front before it comes apart, the body over the left foot
  const legLiftAt = (t) => {
    let v = 0;
    for (const t0 of at('leg')) v = Math.max(v, ss(t0 + 0.05, t0 + 0.45, t) * (1 - ss(t0 + 2.2, t0 + 2.65, t)));
    return v;
  };

  // the feet, root-local: planted in stance (they slide back at the walking speed), a lifted arc in swing; the
  // stride shrinks with the speed so the feet come together as he stops
  const footAt = (t, i) => {
    const s = i === 0 ? -1 : 1;
    const v = look(SV, t);
    const S = v * WALK.cycle;
    const u = frac(look(PH, t) + (i === 0 ? 0 : 0.5));
    const st = WALK.stance;
    let zo;
    let lift = 0;
    let toe = 0;
    if (u < st) zo = S * (0.5 * st - u) / 1;
    else {
      const q = (u - st) / (1 - st);
      const e = q * q * (3 - 2 * q);
      zo = S * (-0.5 * st + st * e);
      lift = WALK.lift * Math.min(1, S / (WALK.vmax * WALK.cycle)) * Math.sin(Math.PI * q);
      toe = 0.35 * Math.sin(Math.PI * q) * Math.min(1, S / 0.4);
    }
    return {p: [LEG.ankX * s, LEG.ankY + lift, zo], toe};
  };

  const bodyAt = (t) => {
    const p = pathAt(t);
    const v = look(SV, t);
    const k = Math.min(1, v / (WALK.vmax * 0.5));
    const ph = look(PH, t);
    const j = jumpBoth(t);
    const kl = legLiftAt(t);
    // pelvis: dips at each contact, shifts over the stance foot; leans into the walk; over the left foot for the leg act
    const hy = j.dy - WALK.bob * k * (0.5 + 0.5 * Math.cos(4 * Math.PI * ph)) + 0.004 * Math.sin(t * 1.7);
    const hx = WALK.sway * k * Math.sin(2 * Math.PI * ph) + 0.08 * kl;
    const roll = -0.03 * k * Math.sin(2 * Math.PI * ph) - 0.05 * kl;
    const pitch = 0.05 * k + j.pitch;
    const feet = [footAt(t, 0), footAt(t, 1)];
    const F = feet.map((f) => f.p);
    // in the air the feet hang under the hips, tucked up; on the floor they stay down
    // the ankle height with the leg hanging nearly straight from the hip (equals LEG.ankY when the pelvis is at rest)
    const hang = LEG.hipY + hy - (LEG.hipY - LEG.ankY);
    for (const f of F) f[1] = Math.max(f[1], hang + 0.25 * j.tuck);
    // the right foot lifted forward for the leg act
    F[0][1] += 0.3 * kl;
    F[0][2] += 0.2 * kl;
    return {
      x: p.x,
      z: p.z,
      yaw: p.yaw,
      v,
      k,
      ph,
      jump: j,
      kl,
      hips: {x: hx, y: hy, z: 0, roll, pitch: 0.03 * k},
      upper: {pitch: pitch - 0.03 * k, yaw: -0.05 * k * Math.sin(2 * Math.PI * ph), roll: -roll * 0.5},
      feet: F,
      toe: feet.map((f) => f.toe),
    };
  };

  // ---------------------------------------------------------- the camera, exactly as the tarantula's
  const VIEWS = [{t: -1, key: 'intro'}, ...SCRIPT.map((e) => ({t: e.t, key: e.act === 'assemble' ? 'exploded' : e.act}))];
  const viewIdx = (t) => {
    let i = 0;
    while (i < VIEWS.length - 1 && VIEWS[i + 1].t <= t) i++;
    return i;
  };
  const camFn = (V, t) => CAMS[V.key](t - (V.key === 'intro' ? 0 : V.t));
  const ease = (t, a, b) => {
    if (t <= a) return t;
    const u = Math.min(1, (t - a) / (b - a));
    return a + (b - a) * (u - (u * u) / 2);
  };
  const followT = (V, t) => (V.key === 'intro' ? ease(t, 0.8, 1.95) : V.key === 'jump' ? ease(t, J2.t0 - 0.6, J2.tl) : t);
  const world = (V, t) => {
    const o = camFn(V, t);
    const p = camPath(followT(V, t));
    const cy = Math.cos(p.yaw);
    const sy = Math.sin(p.yaw);
    return [o[0] + p.yaw / D2R, o[1], o[2], p.x + o[3] * cy + o[5] * sy, o[4], p.z - o[3] * sy + o[5] * cy, o[6], o[7], o[8]];
  };
  const camAt = (t) => {
    const i = viewIdx(t);
    let o = world(VIEWS[i], t);
    if (VIEWS[i].key === 'exploded' && i > 0 && VIEWS[i - 1].key === 'exploded') o = world(VIEWS[i - 1], t);
    else if (i > 0) {
      const k = ss(VIEWS[i].t, VIEWS[i].t + 0.9, t);
      if (k < 1) {
        const a = world(VIEWS[i - 1], t);
        const dAz = ((((o[0] - a[0]) % 360) + 540) % 360) - 180;
        const b = o.map((v, n) => lerp(a[n], v, k));
        b[0] = a[0] + dAz * k;
        b[2] += 0.6 * Math.sin(Math.PI * k);
        o = b;
      }
    }
    return {az: o[0], el: o[1], d: o[2], tx: o[3], ty: o[4], tz: o[5], sx: o[6], sy: o[7], fov: o[8]};
  };
  const actAt = (t) => VIEWS[viewIdx(t)].key;

  const stateAt = (t) => {
    const ex = explodeAt(t);
    const open = Object.fromEntries(ACT_KEYS.map((a) => [a, openOf(a, t)]));
    const body = bodyAt(t);
    return {
      t,
      spinT: spinAt(t),
      spinA: spinAAt(t),
      explode: ex,
      open,
      body,
      cam: camAt(t),
      view: actAt(t),
      guides: 0.35 + 0.65 * Math.min(1, ex * 2.5 + activity(t)),
      turn: turnAt(t),
    };
  };

  // labels: on while an act's parts move apart and hang open, gone before they close
  const LABELS = {
    eyes: [['visor', 'FACE VISOR', 'OUT 240 MM · DOWN 100 MM'], ['lens', 'LENS EYES', '2 · GREEN BEZEL'], ['jaw', 'JAW GEAR', '10 TEETH'], ['mouth', 'MOUTH VENT', '5 BARS']],
    leg: [['cop', 'KNEE COP', 'OFF 100 MM'], ['greave', 'GREAVES', '2 PLATES'], ['calf', 'CALF PISTONS', '2 PER LEG'], ['boot', 'BOOT', 'BRONZE TOE CAP']],
    chest: [['plates', 'LAMELLAR', '7 ROWS · LACED'], ['core', 'POWER COIL', '7 TURNS · LIT'], ['gears', 'CORE GEARS', '5 · 6× SPEED']],
    head: [['crown', 'CROWN', 'LIFTS · SPINS'], ['bowl', 'BOWL PLATES', '4 · GOLD RIBS'], ['guard', 'NECK GUARD', '3 LAMES'], ['brim', 'BRIM', 'Ø 476 MM']],
    exploded: [['bow', 'REPEATING CROSSBOW', 'MAGAZINE · LEVER'], ['core', 'POWER COIL', 'RUNNING FREE'], ['pauldron', 'PAULDRON', '3 LAMES'], ['crown', 'HELMET', '4 PLATES']],
  };
  const labelAt = (t, s) => {
    const v = s.view;
    if (ACT[v]) {
      const t0 = at(v).filter((x) => x <= t).pop();
      const A = ACT[v];
      return {set: LABELS[v], o: ss(t0 + A.open[0] + 0.1, t0 + A.open[0] + 0.45, t) * (1 - ss(t0 + A.close[0] - 0.25, t0 + A.close[0], t))};
    }
    if (v === 'exploded') return {set: LABELS.exploded, o: ss(T_EXP + 0.4, T_EXP + 0.8, t) * (1 - ss(T_EXP + 2.3, T_EXP + 2.6, t))};
    return {set: [], o: 0};
  };

  const telemetry = (t, s, joints) => {
    const b = s.body;
    const j = b.jump;
    const walking = b.v > 0.05;
    const v = s.view;
    const opening = ACT[v] ? s.open[v] : 0;
    const NAME = {eyes: 'FACE OPEN', leg: 'LEG APART', chest: 'CHEST OPEN', head: 'HELMET OPEN'};
    let status = 'STANDING';
    const jumpState = j.air ? 'AIRBORNE' : (t > J1.t0 && t < J1.tl) || (t > J2.t0 && t < J2.tl) ? 'CROUCH' : (t > J1.ta && t < J1.ta + 0.45) || (t > J2.ta && t < J2.ta + 0.45) ? 'LANDING' : null;
    if (walking && !jumpState) status = t < 3 ? 'WALK-IN' : 'WALK';
    if (ACT[v] && opening > 0.05) status = NAME[v];
    if (v === 'leg' && b.kl > 0.05 && opening <= 0.05) status = 'KNEE UP';
    if (v === 'exploded') status = t < T_ASM ? 'TEARDOWN' : s.explode > 0.04 ? 'REASSEMBLY' : 'STANDING';
    if (jumpState) status = jumpState;
    // the six leg servos: load from how far each joint is bent, crouch and stance; free while exploded
    const crouch = Math.max(0, -j.dy) / CROUCH;
    const servos = joints.map((q, i) => (s.explode > 0.04 ? 0 : Math.max(0.04, Math.min(1, 0.22 + 0.9 * Math.abs(q) + 0.4 * crouch - 0.15 * j.air + 0.03 * Math.sin(t * 6 + i)))));
    return {
      freq: rateAt(t) * (1 - j.air),
      walking,
      lift: 0.18 + 0.45 * Math.min(1, b.v / WALK.vmax) + 0.4 * crouch + 0.35 * j.air + 0.15 * activity(t),
      status,
      servos,
      labelSet: labelAt(t, s),
    };
  };

  return {SCRIPT, DURATION, stateAt, telemetry, camAt, pathAt, J1, J2};
}
