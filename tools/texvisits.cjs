// tools/texvisits.cjs (Nov 29, probe, not a check): perfcheck's three base visits (ring 1 night, reBase, 4 frames) with the uploaded textures named per visit and
// diffed, to find what makes its 'GPU memory back in the base' count differ between visits. Based on texlate.cjs.
// (texlate header follows) Late texture uploads (Nov 28): which textures reach the GPU after the base has settled (the premortem tier_change / perfcheck memory count swung 98-130 between
// fresh loads of one build). For each step: open ?quality=TIER&film=0, enter the base by the hook, wait for the sharp pictures (quality().hi), then sample for SECS s.
// Prints the count over time and every texture first uploaded after the settle: its name or image source and the objects that use it. Not a check (no PASS/FAIL).
// Usage: node tools/texlate.cjs [dist] [tier] [secs]
const path = require('path'), fs = require('fs'), http = require('http'), { chromium } = require('playwright');
const DIST = path.resolve(process.argv[2] || 'dist'), TIER = process.argv[3] || 'medium', SECS = +(process.argv[4] || 60);
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.jpg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp', '.ktx2': 'application/octet-stream', '.wasm': 'application/wasm', '.glb': 'model/gltf-binary', '.mp3': 'audio/mpeg' };
const srv = http.createServer((q, r) => { let f; try { f = path.join(DIST, decodeURIComponent(q.url.split('?')[0])); } catch (e) { r.writeHead(400); r.end(); return; }
  if (!f.startsWith(DIST) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); r.end(); return; }
  r.writeHead(200, { 'Content-Type': TYPES[path.extname(f).toLowerCase()] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r); });

const LABS = () => { const g = window.__game, R = typeof g.renderer === 'function' ? g.renderer() : g.renderer, P = R.properties, out = [];
  for (const [t, st] of window.__texSeen || []) { if (!P.has(t) || !P.get(t).__webglInit) continue; const im = t.image || {}; let u = 'not in scene';
    g.scene.traverse((o) => { if (u !== 'not in scene' || !o.material) return; for (const m of Array.isArray(o.material) ? o.material : [o.material]) for (const k in m) if (m[k] === t) { let q = o, c = []; while (q && c.length < 4) { c.push(q.name || q.type); q = q.parent; } u = c.join('<') + (o.visible ? '' : ' (hidden)'); } });
    out.push((t.name || (im.currentSrc || im.src ? String(im.currentSrc || im.src).split('/').pop().slice(0, 40) : (t.isDataTexture ? 'data' : t.isCanvasTexture ? 'canvas' : 'tex'))) + ' ' + (im.width || 0) + 'x' + (im.height || 0) + ' @' + st + ' <- ' + u); }
  return { count: R.info.memory.textures, out }; };
(async () => {
  await new Promise((ok) => srv.listen(0, '127.0.0.1', ok)); const url = 'http://127.0.0.1:' + srv.address().port + '/index.html?quality=' + TIER + '&film=0&texlog=1';
  const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
  const ctx = await b.newContext({ viewport: { width: 1280, height: 720 } }), p = await ctx.newPage();
  await p.addInitScript(() => { try { localStorage.clear(); localStorage.setItem('dawnpunk.drill', '{"skip":true}'); } catch (e) { } window.__fakeLock = true; });
  await p.goto(url); await p.waitForFunction(() => !!(window.__game && window.__game.enterBase), null, { timeout: 120000 });
  await p.evaluate(() => window.__game.enterBase()); await p.waitForFunction(() => window.__game.state === 'base', null, { timeout: 90000 });
  await p.waitForFunction(() => { const q = window.__game.quality(); return q.hi.ok + q.hi.failed >= q.hi.asked && !(q.glbLoading > 0); }, null, { timeout: 120000, polling: 500 }).catch(() => console.log('INFO not settled'));
  await p.waitForTimeout(SECS * 1000);
  const raf = () => p.evaluate(() => new Promise((r) => requestAnimationFrame(r)));
  const V = []; for (let k = 0; k < 3; k++) {
    await p.evaluate(() => { const g = window.__game; document.getElementById('selRing').value = '1'; g.startRun(); g.enterHouse(0); g.nightfall(); const s = g.sim; for (let i = 0; i < 400 && !s.gloom.length; i++) s.step(0.05); });
    for (let f = 0; f < 4; f++) await raf(); await p.evaluate(() => window.__game.reBase()); for (let f = 0; f < 4; f++) await raf();
    const r = await p.evaluate(LABS); V.push(r); console.log(`visit ${k + 1}: three.js count ${r.count}, labelled ${r.out.length}`); }
  const cnt = (a) => a.reduce((m, x) => m.set(x, (m.get(x) || 0) + 1), new Map());
  for (const [i, j] of [[0, 1], [1, 2]]) { const A = cnt(V[i].out), B = cnt(V[j].out); console.log(`DIFF visit ${i + 1} -> ${j + 1}`);
    for (const k of new Set([...A.keys(), ...B.keys()])) { const d = (B.get(k) || 0) - (A.get(k) || 0); if (d) console.log(`  ${d > 0 ? '+' : '-'}${Math.abs(d)} ${k}`); } }
  await b.close(); srv.close();
})().catch((e) => { console.log('ERROR ' + String(e && e.message || e).slice(0, 300)); process.exit(1); });
