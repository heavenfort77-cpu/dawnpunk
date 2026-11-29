// XB-3 on the green page: the tarantula film's wiring (tarantula-shared/sim_green.js) with this body and tour. The
// approved bronze and red stay as they are: no retint (the green look's retint would turn every warm colour green);
// green stays where it already is, as lines (visor slit, joint rings, string, the lit coil).
import * as THREE from 'three';
import {runSim} from '../kit/runtime.js';
import {createConsole} from '../green/console.js';
import {makeCursor, makeLabels, nice, PAPER_GREEN, SHIFT} from '../green/look.js';
import {createStage, PAPER} from '../tarantula-shared/stage.js';
import {buildXbow, makeMats, pose} from './xbow.js';
import {makeTour} from './tour_xb.js';

const D2R = Math.PI / 180;
// ------------------------------------------------------------ CONFIG: the studio for this body
const LOOK = {
  // environment reflections on the metals (studio default 0.62)
  env: 0.95,
  // ambient occlusion strength (studio default 1.0)
  ao: 0.6,
  // exposure (studio default 1.0)
  exposure: 1.12,
};
Object.assign(PAPER, PAPER_GREEN);

const ACTS = [['eyes', 'Face'], ['leg', 'Right leg'], ['chest', 'Chest'], ['head', 'Helmet'], ['exploded', 'Teardown'], ['hero', 'Release'], ['jump', 'Jump']];
const PAGE = {
  name: 'Bastion',
  code: 'XB-3',
  title: 'Robotic Crossbowman, Taken Apart',
  date: '2026-11-29',
  nav: [['overview', 'Overview'], ...ACTS],
  pills: ACTS,
  sub: {
    overview: ['2 legs · 6 leg joints', '1 repeating crossbow'],
    eyes: ['Helmet lifts, visor slides out', '2 lens eyes behind it'],
    leg: ['Knee up, cop off', 'Greaves open, boot drops'],
    chest: ['Front plates fan, 7 rows', 'Lit coil, 5 gears'],
    head: ['4 bowl plates splay', 'Neck guard: 3 lames'],
    exploded: ['Every part apart', 'Turntable 360°'],
    hero: ['Back together', 'Walks out'],
    jump: ['Jump at the lens', 'Knees tucked'],
  },
  cards: [{k: 'Gait', kind: 'wave', unit: 'Hz'}, {k: 'Body load', kind: 'bar', unit: '%'}, {k: 'Leg servos', kind: 'bars', n: 6}, {k: 'Battery', kind: 'bar', unit: '%'}],
};
const STATUS = {'WALK-IN': 'Walking in', WALK: 'Walking', STANDING: 'Standing', CROUCH: 'Crouching', AIRBORNE: 'Airborne', LANDING: 'Landing', TEARDOWN: 'Teardown', REASSEMBLY: 'Reassembly', 'FACE OPEN': 'Face open', 'LEG APART': 'Right leg apart', 'KNEE UP': 'Right knee up', 'CHEST OPEN': 'Chest open', 'HELMET OPEN': 'Helmet open'};

export function makeXbGreen(TL) {
  const FILM = TL.film ?? TL.duration;
  const SPEED = TL.duration / FILM;
  const T = makeTour(TL);
  return async ({cfg, canvas, capture}) => {
    const app = document.getElementById('app');
    const st = createStage({canvas, floorY: 0, guides: {centre: [0, 0.02, 0], scale: 1.1}});
    const M = makeMats();
    const root = buildXbow(M);
    root.rotation.order = 'YXZ';
    st.addBee({root, clear: [], M});
    // the studio was tuned for gloss-white plastic: give the bronze its approved reflections back and soften the AO on
    // the dark lamellar (values matched by eye to the approved still, round 4)
    st.scene.environmentIntensity = LOOK.env;
    st.gtao.blendIntensity = LOOK.ao;
    st.renderer.toneMappingExposure = LOOK.exposure;
    // preview renders only (capture --config with {"preview": true}): no MSAA, no AO, a small shadow map
    if (cfg?.preview) st.setQuality({samples: 0, ao: false, shadow: 512});
    const ui = createConsole(app, PAGE);
    const cursorAt = makeCursor(ui, T.SCRIPT);
    const labels = makeLabels(st, root.userData.anchors, {});
    const legs = root.userData.legs;
    const joints = [0, 0, 0, 0, 0, 0];
    const fit = () => (app.style.transform = `scale(${Math.min(innerWidth / 1600, innerHeight / 900)})`);
    const resize = () => {
      fit();
      st.resize(1600, 900, capture ? devicePixelRatio || 1 : Math.min(devicePixelRatio || 1, 2));
    };
    resize();
    window.SP = {st, root, T, THREE};
    return {
      resize,
      render(tf) {
        const t = tf * SPEED;
        const s = T.stateAt(t);
        const b = s.body;
        root.position.set(b.x, 0, b.z);
        root.rotation.set(0, b.yaw + s.turn * D2R, 0);
        pose(root, {t, hips: b.hips, upper: b.upper, feet: b.feet, toe: b.toe, open: s.open, explode: s.explode, spinT: s.spinT, spinA: s.spinA});
        root.updateMatrixWorld(true);
        const c = s.cam;
        st.frame({...c, az: c.az * D2R, el: c.el * D2R, sx: (c.sx ?? 0) + SHIFT[0], sy: (c.sy ?? 0) + SHIFT[1]}, {guides: s.guides});
        let n = 0;
        for (const k of ['legR', 'legL']) for (const j of ['thigh', 'knee', 'ankle']) joints[n++] = legs[k][j].rotation.x;
        const tel = T.telemetry(t, s, joints);
        const v = s.view;
        const amp = tel.walking ? 0.85 : 0.12;
        const wave = [];
        for (let i = 0; i <= 90; i++) wave.push(amp * Math.sin(2 * Math.PI * Math.max(0.6, tel.freq) * (t - 1.2 + (i / 90) * 1.2)));
        const lift = Math.min(1, tel.lift);
        const bat = 0.861 - 0.0022 * t;
        ui.update({
          time: tf,
          dur: FILM,
          status: STATUS[tel.status] ?? nice(tel.status),
          cards: [{v: tel.freq.toFixed(1), wave}, {v: Math.round(lift * 100), bar: lift}, {bars: tel.servos}, {v: Math.round(bat * 100), bar: bat}],
          apart: Math.round(Math.max(s.open?.[v] ?? 0, s.explode) * 100),
          view: v === 'intro' ? 'overview' : v,
          callouts: labels(tel.labelSet),
          cursor: cursorAt(t),
        });
        return {};
      },
    };
  };
}

export const runXbGreen = (TL, title = 'xbow-film') =>
  runSim({duration: TL.film ?? TL.duration, fps: 60, theme: 'light', hud: {enabled: false, title, subtitle: ''}, director: {enabled: false}, watermark: ''}, makeXbGreen(TL));
