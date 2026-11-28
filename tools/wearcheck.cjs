// Lost parts draw nothing (Nov 28). Desktop Gloom are drawn as one skinned mesh per material with each part a bone (src/glbmerge.js); wear and tear (src/gloomkit.js
// wearAndTear) "loses" small parts and sometimes a forearm. Hiding a part did not hide its vertices in the merged mesh, so a lost forearm still showed under its stump.
// For N machines of each kind (random wear, fixed seeds): every part that is hidden (itself or an ancestor) and is a bone of a merged draw must have a world scale under
// 1e-3, i.e. its vertices collapse. Also counts how many lost parts were seen, so the check cannot pass on machines that lost nothing.
// Usage: node tools/wearcheck.cjs [N per kind, default 40] [dist]
const { chromium } = require('playwright'); const http = require('http'); const fs = require('fs'); const path = require('path');
const N = +(process.argv[2] || 40), DIST = path.resolve(process.argv[3] || path.join(__dirname, '..', 'dist'));
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.jpg': 'image/jpeg', '.png': 'image/png', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm', '.ktx2': 'image/ktx2', '.mp3': 'audio/mpeg', '.json': 'application/json' };
const srv = http.createServer((q, r) => { const f = path.join(DIST, decodeURIComponent(q.url.split('?')[0])); if (!f.startsWith(DIST) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); r.end(); return; }
  r.writeHead(200, { 'Content-Type': TYPES[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r); });
(async () => { await new Promise((r) => srv.listen(0, r));
  const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }), ctx = await b.newContext({ viewport: { width: 320, height: 180 } });
  const p = await ctx.newPage(); p.setDefaultTimeout(600000); const errs = []; p.on('pageerror', (e) => errs.push(String(e).slice(0, 200)));
  await p.goto('http://127.0.0.1:' + srv.address().port + '/index.html?quality=medium&seed=777&gm=0&film=0'); await p.waitForFunction(() => window.__game && window.__game.enterBase);
  await p.evaluate(() => window.__game.enterBase());
  await p.waitForFunction(() => { const G = window.__gloomGlb || {}; return Object.keys(G).length >= 7 && Object.values(G).every((v) => v !== 'loading'); }, null, { polling: 1000 });
  const kinds = ['walker', 'lurcher', 'hauler', 'stilt', 'lantern', 'ticks', 'warden']; let fails = 0, lostAll = 0, merged = 0;
  for (const kind of kinds) {
    const r = await p.evaluate(([kind, N]) => { const g = window.__game; let lost = 0, bad = 0, mergedMeshes = 0, worst = 0; const ex = [];
      for (let i = 0; i < N; i++) { let sd = 1000 + i * 7919; Math.random = () => { sd |= 0; sd = (sd + 0x6D2B79F5) | 0; let q = Math.imul(sd ^ (sd >>> 15), 1 | sd); q = (q + Math.imul(q ^ (q >>> 7), 61 | q)) ^ q; return ((q ^ (q >>> 14)) >>> 0) / 4294967296; };
        g.gloomSample(kind, 0, 0, 0.5, 1); const o = window.__lastSample; g.scene.remove(o); o.updateMatrixWorld(true);
        const hidden = (x) => { for (let y = x; y && y !== o; y = y.parent) if (!y.visible) return true; return false; };
        o.traverse((m) => { if (!m.isSkinnedMesh || !m.userData.mergedDraw) return; mergedMeshes++;
          for (const bn of m.skeleton.bones) { if (!hidden(bn)) continue; lost++; const e = bn.matrixWorld.elements, sc = Math.max(Math.hypot(e[0], e[1], e[2]), Math.hypot(e[4], e[5], e[6]), Math.hypot(e[8], e[9], e[10]));
            if (sc >= 1e-3) { bad++; worst = Math.max(worst, sc); if (ex.length < 3) ex.push((bn.name || bn.type) + ' <- ' + (bn.parent && bn.parent.name || '?') + ' scale ' + sc.toFixed(3)); } } });
        o.traverse((m) => { if (m.geometry && !m.geometry.userData.shared) m.geometry.dispose(); }); }
      return { lost, bad, mergedMeshes, worst, ex }; }, [kind, N]);
    lostAll += r.lost; merged += r.mergedMeshes; if (r.bad) fails++;
    console.log((r.bad ? 'FAIL ' : 'PASS ') + kind + ': ' + N + ' machines, ' + r.mergedMeshes + ' merged draws, ' + r.lost + ' hidden parts inside them, ' + r.bad + ' still drawn' + (r.bad ? ' (worst scale ' + r.worst.toFixed(3) + ': ' + r.ex.join(' | ') + ')' : '')); }
  if (!merged) { console.log('FAIL no merged draws found: the desktop models did not load as merged (CONFIG.lag.glbMerge)'); fails++; }
  if (!lostAll) { console.log('FAIL no lost parts seen in ' + N * kinds.length + ' machines: the check proved nothing'); fails++; } else console.log('PASS lost parts seen inside merged draws: ' + lostAll);
  console.log(errs.length ? 'FAIL page errors: ' + errs.slice(0, 3).join(' | ') : 'PASS no page errors'); await b.close(); srv.close(); process.exit(fails || errs.length ? 1 : 0);
})().catch((e) => { console.log('FAIL ' + String(e).slice(0, 300)); process.exit(1); });
