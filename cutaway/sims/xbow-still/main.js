// XB-3 robot crossbowman: the still loop scene (round 1). Studio, lights, the body, and the views the grading uses:
// t < 40 hero front 3/4 (frame 0), t >= 50 straight front on a long lens (proportions), t >= 60 the reference's 3/4,
// t >= 70 the face close up.
import * as THREE from 'three';
import {EffectComposer} from 'three/addons/postprocessing/EffectComposer.js';
import {RenderPass} from 'three/addons/postprocessing/RenderPass.js';
import {UnrealBloomPass} from 'three/addons/postprocessing/UnrealBloomPass.js';
import {OutputPass} from 'three/addons/postprocessing/OutputPass.js';
import {RoomEnvironment} from 'three/addons/environments/RoomEnvironment.js';
import {runSim} from '../kit/runtime.js';
import {buildXbow, makeMats, pose} from '../xbow-shared/xbow.js';

// ------------------------------------------------------------ CONFIG: studio
const STUDIO = {
  // near-white paper backdrop
  paper: '#f2f0ec',
  // floor shadow strength 0..1
  shadow: 0.32,
  // key light intensity
  key: 2.6,
  // bloom: only the glow lines pass the threshold
  bloom: {strength: 0.55, radius: 0.4, threshold: 0.92},
  // exposure
  exposure: 1.0,
};

runSim({duration: 80, fps: 60, hud: {enabled: false}, director: {enabled: false}}, async ({canvas}) => {
  const renderer = new THREE.WebGLRenderer({canvas, antialias: false, preserveDrawingBuffer: true});
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = STUDIO.exposure;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(STUDIO.paper);
  const pm = new THREE.PMREMGenerator(renderer);
  scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.9;

  scene.add(new THREE.HemisphereLight('#ffffff', '#d8d2c8', 0.6));
  const key = new THREE.DirectionalLight('#fff6ea', STUDIO.key);
  key.position.set(2.2, 4.2, 3.2);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  const sc = key.shadow.camera;
  sc.left = -1.2; sc.right = 1.2; sc.top = 2.2; sc.bottom = -0.4; sc.near = 1; sc.far = 9;
  key.shadow.bias = -0.0004;
  key.shadow.normalBias = 0.02;
  key.shadow.radius = 4;
  scene.add(key);
  const rim = new THREE.DirectionalLight('#e8f0ff', 1.2);
  rim.position.set(-3, 2.5, -2.5);
  scene.add(rim);

  const floor = new THREE.Mesh(new THREE.PlaneGeometry(14, 14).rotateX(-Math.PI / 2), new THREE.ShadowMaterial({opacity: STUDIO.shadow}));
  floor.receiveShadow = true;
  scene.add(floor);

  const M = makeMats();
  const bot = buildXbow(M);
  scene.add(bot);
  let calls = 0;
  bot.traverse((o) => { if (o.isMesh) calls++; });
  console.log('xb3 meshes', calls, 'small parts', bot.userData.small);

  const camera = new THREE.PerspectiveCamera(30, 16 / 9, 0.1, 40);
  const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(4, 4, {type: THREE.HalfFloatType, samples: 4}));
  composer.addPass(new RenderPass(scene, camera));
  const bloom = new UnrealBloomPass(new THREE.Vector2(4, 4), STUDIO.bloom.strength, STUDIO.bloom.radius, STUDIO.bloom.threshold);
  composer.addPass(bloom);
  composer.addPass(new OutputPass());

  const view = (t) => {
    if (t >= 70) return {az: 22, el: 4, dist: 1.5, fov: 30, y: 1.53};
    if (t >= 60) return {az: -28, el: 6, dist: 5.6, fov: 30, y: 0.9};
    if (t >= 50) return {az: 0, el: 2, dist: 14, fov: 12, y: 0.9};
    return {az: 32, el: 9, dist: 5.0, fov: 30, y: 0.92};
  };

  const resize = () => {
    const w = canvas.clientWidth || innerWidth;
    const h = canvas.clientHeight || innerHeight;
    renderer.setPixelRatio(1);
    renderer.setSize(w, h, false);
    composer.setSize(w, h);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  };
  resize();

  return {
    resize,
    render(t) {
      pose(bot, {t});
      const v = view(t);
      const az = THREE.MathUtils.degToRad(v.az);
      const el = THREE.MathUtils.degToRad(v.el);
      camera.fov = v.fov;
      camera.position.set(Math.sin(az) * Math.cos(el) * v.dist, v.y + Math.sin(el) * v.dist, Math.cos(az) * Math.cos(el) * v.dist);
      camera.lookAt(0, v.y, 0);
      camera.updateProjectionMatrix();
      composer.render();
      return {};
    },
  };
});
