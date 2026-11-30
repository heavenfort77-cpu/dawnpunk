// XB-3 game model viewer: the approved still's studio (xbow-still/main.js) with the exported GLB loaded by GLTFLoader.
// Clips by time: t < 10 idle (at t), 10..20 walk in place (at t - 10), 20..30 break_apart (held at the end), 30..40 hero
// rest pose for the side-by-side. Views: t < 40 hero 3/4 (as the approved still), t >= 50 play size (whole body small).
import * as THREE from 'three';
import {EffectComposer} from 'three/addons/postprocessing/EffectComposer.js';
import {RenderPass} from 'three/addons/postprocessing/RenderPass.js';
import {UnrealBloomPass} from 'three/addons/postprocessing/UnrealBloomPass.js';
import {OutputPass} from 'three/addons/postprocessing/OutputPass.js';
import {RoomEnvironment} from 'three/addons/environments/RoomEnvironment.js';
import {runSim} from '../kit/runtime.js';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {MeshoptDecoder} from 'three/addons/libs/meshopt_decoder.module.js';
import {GLB, GLBS} from './glb_data.js';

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

runSim({duration: 80, fps: 60, hud: {enabled: false}, director: {enabled: false}}, async ({cfg, canvas}) => {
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

  // capture --config {"lods": true}: LOD0, LOD1, LOD2 side by side (left to right), all on the idle clip
  const load = async (b64) => new Promise((res, rej) => new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parse(Uint8Array.from(atob(b64), (c) => c.charCodeAt(0)).buffer, '', res, rej));
  const gltf = await load(GLB);
  const bot = gltf.scene;
  const extra = [];
  if (cfg?.lods) {
    bot.position.x = -1.3;
    for (const i of [1, 2]) {
      const g = await load(GLBS[i]);
      g.scene.position.x = -1.3 + 1.3 * i;
      scene.add(g.scene);
      const mx = new THREE.AnimationMixer(g.scene);
      const a = mx.clipAction(g.animations.find((c) => c.name === 'idle'));
      a.play();
      extra.push({g, mx, a});
    }
  }
  // applyExtras: the material settings glTF cannot carry (environment-reflection strength), from the material's extras
  const applyExtras = (o) => {
    if (!o.isMesh) return;
    o.castShadow = true;
    if (o.material.userData?.envMapIntensity !== undefined) o.material.envMapIntensity = o.material.userData.envMapIntensity;
  };
  bot.traverse(applyExtras);
  for (const e of extra) e.g.scene.traverse(applyExtras);
  scene.add(bot);
  const mixer = new THREE.AnimationMixer(bot);
  const act = Object.fromEntries(gltf.animations.map((c) => [c.name, mixer.clipAction(c)]));
  for (const a of Object.values(act)) {
    a.play();
    a.setEffectiveWeight(0);
  }
  const clipAt = (t) => {
    for (const a of Object.values(act)) a.setEffectiveWeight(0);
    let a;
    let x;
    if (t < 10) [a, x] = [act.idle, t % 6.4];
    else if (t < 20) [a, x] = [act.walk, (t - 10) % 1.15];
    else if (t < 30) [a, x] = [act.break_apart, Math.min(2, t - 20)];
    else [a, x] = [act.idle, 0];
    a.setEffectiveWeight(1);
    a.time = x;
    mixer.update(0);
    for (const e of extra) {
      e.a.time = t % 6.4;
      e.mx.update(0);
    }
  };

  const camera = new THREE.PerspectiveCamera(30, 16 / 9, 0.1, 40);
  const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(4, 4, {type: THREE.HalfFloatType, samples: 4}));
  composer.addPass(new RenderPass(scene, camera));
  const bloom = new UnrealBloomPass(new THREE.Vector2(4, 4), STUDIO.bloom.strength, STUDIO.bloom.radius, STUDIO.bloom.threshold);
  composer.addPass(bloom);
  composer.addPass(new OutputPass());

  const view = (t) => {
    // LOD comparison: close (t < 50) and far (t >= 50), all three in one frame
    if (cfg?.lods && t >= 50) return {az: 20, el: 18, dist: 22, fov: 30, y: 0.9};
    if (cfg?.lods) return {az: 14, el: 7, dist: 7.6, fov: 30, y: 0.92};
    if (t >= 50) return {az: 32, el: 22, dist: 16, fov: 30, y: 0.9};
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
      clipAt(t);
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
