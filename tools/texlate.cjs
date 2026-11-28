// Late texture uploads (Nov 28): which textures reach the GPU after the base has settled (the premortem tier_change / perfcheck memory count swung 98-130 between
// fresh loads of one build). For each step: open ?quality=TIER&film=0, enter the base by the hook, wait for the sharp pictures (quality().hi), then sample for SECS s.
// Prints the count over time and every texture first uploaded after the settle: its name or image source and the objects that use it. Not a check (no PASS/FAIL).
// Usage: node tools/texlate.cjs [dist] [tier] [secs]
const path = require('path'), fs = require('fs'), http = require('http'), { chromium } = require('playwright');
const DIST = path.resolve(process.argv[2] || 'dist'), TIER = process.argv[3] || 'medium', SECS = +(process.argv[4] || 60);
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.jpg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp', '.ktx2': 'application/octet-stream', '.wasm': 'application/wasm', '.glb': 'model/gltf-binary', '.mp3': 'audio/mpeg' };
const srv = http.createServer((q, r) => { let f; try { f = path.join(DIST, decodeURIComponent(q.url.split('?')[0])); } catch (e) { r.writeHead(400); r.end(); return; }
  if (!f.startsWith(DIST) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); r.end(); return; }
  r.writeHead(200, { 'Content-Type': TYPES[path.extname(f).toLowerCase()] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r); });
// in the page: every texture reachable from the scene, with the objects that use it, and whether three.js has uploaded it
const LIST = () => { const g = window.__game, R = typeof g.renderer === 'function' ? g.renderer() : g.renderer, S = g.scene, seen = new Map();
  S.traverseVisible((o) => { const ms = o.material ? (Array.isArray(o.material) ? o.material : [o.material]) : []; for (const m of ms) for (const k in m) { const t = m[k]; if (t && t.isTexture) {
    const nm = t.name || (t.image && (t.image.currentSrc || t.image.src) ? String(t.image.currentSrc || t.image.src).split('/').pop().slice(0, 50) : '') || t.uuid.slice(0, 8);
    let e = seen.get(t.uuid); if (!e) { e = { nm: nm + ' (' + k + ')', up: !!R.properties.get(t).__webglInit, users: new Set() }; seen.set(t.uuid, e); }
    let p = o, chain = []; while (p && chain.length < 4) { chain.push(p.name || p.type); p = p.parent; } e.users.add(chain.join('<')); } } });
  return { count: R.info.memory.textures, list: [...seen.entries()].map(([id, e]) => ({ id, nm: e.nm, up: e.up, users: [...e.users].slice(0, 3) })) }; };
(async () => {
  await new Promise((ok) => srv.listen(0, '127.0.0.1', ok)); const url = 'http://127.0.0.1:' + srv.address().port + '/index.html?quality=' + TIER + '&film=0&texlog=1';
  const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
  for (let step = 1; step <= 2; step++) { const ctx = await b.newContext({ viewport: { width: 1280, height: 720 } }), p = await ctx.newPage();
    await p.addInitScript(() => { try { localStorage.clear(); localStorage.setItem('dawnpunk.drill', '{"skip":true}'); } catch (e) { } window.__fakeLock = true; });
    await p.goto(url); await p.waitForFunction(() => !!(window.__game && window.__game.enterBase), null, { timeout: 120000 });
    await p.evaluate(() => window.__game.enterBase()); await p.waitForFunction(() => window.__game.state === 'base', null, { timeout: 90000 });
    await p.waitForFunction(() => { const q = window.__game.quality().hi; return q.ok + q.failed >= q.asked && !(window.__game.quality().glbLoading > 0); }, null, { timeout: 120000, polling: 500 }).catch(() => console.log('INFO sharp pictures not settled in 120 s'));
    const t0 = Date.now(), first = await p.evaluate(LIST), before = new Set(first.list.filter((x) => x.up).map((x) => x.id)), series = [first.count], late = new Map();
    console.log(`step ${step} ${TIER}: at settle ${first.count} uploaded (three.js count), ${first.list.length} textures in the scene, ${first.list.filter((x) => !x.up).length} of them not uploaded yet`);
    while (Date.now() - t0 < SECS * 1000) { await p.waitForTimeout(3000); const s = await p.evaluate(LIST); series.push(s.count);
      for (const x of s.list) if (x.up && !before.has(x.id) && !late.has(x.id)) late.set(x.id, { ...x, at: ((Date.now() - t0) / 1000).toFixed(0) }); }
    console.log(`  count every 3 s: ${series.join(' ')}`);
    for (const x of late.values()) console.log(`  LATE +${x.at} s: ${x.nm} <- ${x.users.join(' | ')}`);
    const still = (await p.evaluate(LIST)).list.filter((x) => !x.up); console.log(`  never uploaded in ${SECS} s: ${still.length}` + (still.length ? ' e.g. ' + still.slice(0, 6).map((x) => x.nm + ' <- ' + x.users[0]).join(' | ') : ''));
    const ex = await p.evaluate(() => { const g = window.__game, R = typeof g.renderer === 'function' ? g.renderer() : g.renderer, P = R.properties, inS = new Set(); g.scene.traverse((o) => { const ms = o.material ? (Array.isArray(o.material) ? o.material : [o.material]) : []; for (const m of ms) for (const k in m) if (m[k] && m[k].isTexture) inS.add(m[k]); });
      if (g.scene.background && g.scene.background.isTexture) inS.add(g.scene.background); if (g.scene.environment) inS.add(g.scene.environment);
      const out = []; for (const [t, st] of window.__texSeen || []) { if (inS.has(t) || !P.has(t) || !P.get(t).__webglInit) continue; const im = t.image || {}, kind = t.isRenderTargetTexture ? 'target' : t.isCompressedTexture ? 'ktx2' : t.isDataTexture ? 'data' : t.isCanvasTexture ? 'canvas' : 'image';
        out.push((t.name || (im.currentSrc || im.src ? String(im.currentSrc || im.src).split('/').pop().slice(0, 40) : t.uuid.slice(0, 8))) + ' [' + kind + ' ' + (im.width || 0) + 'x' + (im.height || 0) + ', first seen in ' + st + (Object.keys(t.userData).length ? ', ' + Object.keys(t.userData).join('/') : '') + ']'); }
      return { n: out.length, count: R.info.memory.textures, out }; });
    console.log(`  uploaded and NOT in the scene: ${ex.n} (three.js count ${ex.count})`); for (const x of ex.out) console.log('    ' + x);
    // every uploaded texture by label (name or file, kind, size, where first seen), kept per step and diffed after step 2
    const lab = await p.evaluate(() => { const g = window.__game, R = typeof g.renderer === 'function' ? g.renderer() : g.renderer, P = R.properties, out = [];
      for (const [t, st] of window.__texSeen || []) { if (!P.has(t) || !P.get(t).__webglInit) continue; const im = t.image || {}; const users = []; g.scene.traverse((o) => { if (users.length < 1 && o.material) for (const m of Array.isArray(o.material) ? o.material : [o.material]) for (const k in m) if (m[k] === t) { let q = o, c = []; while (q && c.length < 4) { c.push(q.name || q.type); q = q.parent; } users.push(c.join('<')); } });
        out.push((t.name || (im.currentSrc || im.src ? String(im.currentSrc || im.src).split('/').pop().slice(0, 40) : (t.isDataTexture ? 'data' : t.isCanvasTexture ? 'canvas' : 'tex'))) + ' ' + (im.width || 0) + 'x' + (im.height || 0) + ' @' + st + ' <- ' + (users[0] || 'not in scene')); }
      return out; });
    (global.LABS = global.LABS || []).push(lab);
    if (global.LABS.length === 2) { const cnt = (a) => a.reduce((m, x) => m.set(x, (m.get(x) || 0) + 1), new Map()), A = cnt(global.LABS[0]), B = cnt(global.LABS[1]);
      console.log(`DIFF uploaded textures step 1 ${global.LABS[0].length}, step 2 ${global.LABS[1].length}`);
      for (const k of new Set([...A.keys(), ...B.keys()])) { const d = (A.get(k) || 0) - (B.get(k) || 0); if (d) console.log(`  ${d > 0 ? 'only step 1' : 'only step 2'} x${Math.abs(d)}: ${k}`); } }
    await ctx.close(); }
  await b.close(); srv.close();
})().catch((e) => { console.log('ERROR ' + String(e && e.message || e).slice(0, 300)); process.exit(1); });
