// Boss tuning on the strategy bots (Nov 28, owner: "an itch copy that has balanced out the Gloom and boss"). Bots only; no human has played these numbers.
// Pooled over houses 5, 3, 0 and SEEDS seeds each (ring 5, fresh save, CONFIG.tough off there: ring 5 has none):
//   hardest: per strategy and aim, the boss night's win % against the same night without the boss (! = the boss night is not at least GAP points harder, unless both are <= FLOOR %)
//   paws: at average aim for traps and gunner, win % without and with hunting the paws per house; expert paws broken per night
// Env (measuring only): B = JSON merged into CONFIG.boss (e.g. {"summon":{"add":1,"max":5}} merges into summon), SEEDS (default 32), GAP (5), FLOOR (8)
import { CONFIG } from '../src/config.js'; import { wallNight } from './wallbot.mjs'; import { STRATS } from './strategysuite.mjs';
const SEEDS = +(process.env.SEEDS || 32), GAP = +(process.env.GAP || 5), FLOOR = +(process.env.FLOOR || 8), EK = ['DEV', 'SPOT', 'PLACE', 'BOSS', 'SKILL', 'TPOS', 'BUILD', 'CLOSE', 'COVERHIT', 'FORT'];
export function bossCfg(over = {}) { const b = { ...CONFIG.boss }; for (const [k, v] of Object.entries(over)) b[k] = v && typeof v === 'object' && !Array.isArray(v) ? { ...b[k], ...v } : v; return { ...CONFIG, boss: b }; }
export function one(cfg, st, sk, mode, h, seeds = SEEDS) { for (const k of EK) delete process.env[k]; Object.assign(process.env, STRATS[st], { SKILL: sk, BOSS: mode });
  let w = 0, hit = 0, paws = 0; for (let i = 1; i <= seeds; i++) { const x = wallNight(cfg, cfg.boss.ring, h, i * 97 + h); if (x.win) w++; if (x.dmg > 0) hit++; paws += x.paws; }
  for (const k of EK) delete process.env[k]; return { w, hit, paws, n: seeds }; }
export function hardest(cfg, skills = ['average', 'expert'], strats = Object.keys(STRATS), houses = [5, 3, 0], seeds = SEEDS) {
  const NB = { ...cfg, boss: { ...cfg.boss, on: false } }, out = [];
  for (const sk of skills) for (const st of strats) { let bw = 0, pw = 0, bh = 0, ph = 0, n = 0;
    for (const h of houses) { const b = one(cfg, st, sk, 'no', h, seeds), p = one(NB, st, sk, 'no', h, seeds); bw += b.w; pw += p.w; bh += b.hit; ph += p.hit; n += b.n; }
    const B = Math.round(100 * bw / n), P = Math.round(100 * pw / n), ok = B <= P - GAP || (B <= FLOOR && P <= FLOOR); out.push({ sk, st, B, P, bh: Math.round(100 * bh / n), ph: Math.round(100 * ph / n), ok }); }
  return out; }
export function paws(cfg, houses = [5, 3, 0], seeds = SEEDS) { const out = [];
  for (const st of ['traps', 'gunner']) { let tn = 0, th = 0, ge = true; const cells = [];
    for (const h of houses) { const a = one(cfg, st, 'average', 'no', h, seeds), b = one(cfg, st, 'average', 'hunt', h, seeds), e = one(cfg, st, 'expert', 'hunt', h, seeds); tn += a.w; th += b.w; if (b.w < a.w) ge = false;
      cells.push({ h, no: Math.round(100 * a.w / a.n), hunt: Math.round(100 * b.w / b.n), ePaws: e.paws / e.n }); }
    out.push({ st, ok: ge && th > tn, cells }); }
  return out; }
if (import.meta.url === 'file://' + process.argv[1]) {
  const cfg = bossCfg(JSON.parse(process.env.B || '{}'));
  console.log(`boss ${process.env.B || 'as built'} | ${SEEDS} seeds x houses 5,3,0`);
  for (const r of hardest(cfg)) console.log(`  ${r.sk.padEnd(8)} ${r.st.padEnd(7)} boss ${String(r.B).padStart(3)}% (hit ${r.bh}) vs plain ${String(r.P).padStart(3)}% (hit ${r.ph})${r.ok ? '' : '  !'}`);
  for (const r of paws(cfg)) console.log(`  paws ${r.st.padEnd(7)} ${r.ok ? 'PAYS' : 'NO  '} ` + r.cells.map((c) => `h${c.h} ${c.no}->${c.hunt}% (expert ${c.ePaws.toFixed(1)} paws)`).join(' | '));
}
