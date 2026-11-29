import {buildXbow, makeMats} from '/home/claude/cutaway/sims/xbow-shared/xbow.js';
const r = buildXbow(makeMats()); let meshes = 0, inst = 0, tris = 0;
r.traverse((o) => { if (o.isMesh) { meshes++; const g = o.geometry; const t = (g.index ? g.index.count : g.attributes.position.count) / 3; const n = o.isInstancedMesh ? o.count : 1; if (o.isInstancedMesh) inst += o.count; tris += t * n; } });
console.log('draw meshes', meshes, 'instanced parts', inst, 'small parts', r.userData.small, 'triangles', Math.round(tris));
