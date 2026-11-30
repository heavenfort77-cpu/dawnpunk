// Compresses a game GLB for shipping: dedup, prune, resample (drops keyframes a straight line already gives), and
// EXT_meshopt_compression (quantised, reordered). Loading needs a meshopt decoder: three.js
// GLTFLoader.setMeshoptDecoder(MeshoptDecoder) from three/addons/libs/meshopt_decoder.module.js.
// Usage: node compress_glb.mjs <in.glb> <out.glb>
import {NodeIO} from '@gltf-transform/core';
import {ALL_EXTENSIONS} from '@gltf-transform/extensions';
import {dedup, prune, resample, meshopt} from '@gltf-transform/functions';
import {MeshoptEncoder, MeshoptDecoder} from 'meshoptimizer';
await Promise.all([MeshoptEncoder.ready, MeshoptDecoder.ready]);
const [src, out] = process.argv.slice(2);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder});
const doc = await io.read(src);
await doc.transform(dedup(), prune({keepAttributes: true}), resample(), meshopt({encoder: MeshoptEncoder, level: 'medium'}));
await io.write(out, doc);
console.log(out);
