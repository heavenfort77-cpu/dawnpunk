# BASTION XB-3: game model

Robot crossbowman from the XB-3 cutaway film, as a rigged, animated game model in three levels of detail. All three
share one 58-bone skeleton and the same clips, so one AnimationMixer setup drives any of them.

| File | Triangles | Meshes (draw calls) | Size |
|---|---|---|---|
| `xb3_lod0.glb` | 14,991 | 15 | 368 KB |
| `xb3_lod1.glb` | 4,989 | 15 | 219 KB |
| `xb3_lod2.glb` | 1,498 | 14 | 156 KB |

`uncompressed/` holds the same three without meshopt compression (for Blender, which cannot read it).

## Loading (three.js)

```js
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {MeshoptDecoder} from 'three/addons/libs/meshopt_decoder.module.js';
const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
const gltf = await loader.loadAsync('xb3_lod0.glb');
// glTF cannot store environment-reflection strength: it rides in each material's extras
gltf.scene.traverse((o) => {
  if (o.isMesh && o.material.userData.envMapIntensity !== undefined) o.material.envMapIntensity = o.material.userData.envMapIntensity;
});
```

## Clips

- `idle`: 6.4 s, loops (two breaths, a slow head scan).
- `walk`: 1.15 s, loops in place. Move the character's root at 0.85 m/s and the feet stay planted. The timing is a
  guess (heavy armoured walk) until it is checked against a Muybridge plate.
- `break_apart`: 2.0 s. Every part flies out along its own line, the helmet plates splay, the visor drops away, the
  chest panel fans open. Play it with `timeScale = -1` from the end to put him back together.

Every bone that moves in any clip has a channel in every clip, so switching clips always resets it.

## Levels of detail

- LOD0: everything in the film's look: single coat plates, cords, rivets, mouth vent bars, lens eyes.
- LOD1: each coat row is one solid band; parts under 12 mm across (rivets, bars) left out.
- LOD2: as LOD1, coat cords and parts under 40 mm across left out.

Suggested switch points (a guess, not measured in a game yet): LOD0 while the character is over about 300 px tall,
LOD1 from about 300 to 120 px, LOD2 below.

## Rebuilding

`tools-glb/export_xb3.mjs <lod> <out.glb>` builds from `sims/xbow-shared/xbow.js` in game mode, simplifies with
meshoptimizer to one absolute error searched to the budget, skins each part rigidly to its bone, and bakes the clips
from the film's `pose()`. `compress_glb.mjs` compresses, `check_glb.mjs` checks (validator, skin weights, clips, loop
seams, triangles), `blender_check.py` cross-checks in headless Blender (`pip install bpy==5.3.0`).

## Credits

- Model, rig and animation: made in code for this project (sims/xbow-shared), after the owner's crossbowman sheet.
- Cutaway kit: Nyxera0x/cutaway, MIT.
- three.js (MIT), meshoptimizer (MIT), glTF-Transform (MIT), Khronos glTF Validator (Apache-2.0), Blender (GPL, the tool only).
