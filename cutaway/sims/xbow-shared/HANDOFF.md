# XB-3 robot crossbowman — handoff

Goal: cutaway (Nyxera0x/cutaway) of a robot version of the owner's crossbowman turnaround. Stop at the still for
approval; nothing filmed until the owner says yes.

## State (2026-11-29, round 2 shown to owner)
- Repo cloned at /home/claude/cutaway. Chromium: CHROMIUM=/opt/pw-browsers/chromium-1243/chrome-linux64/chrome
  (playwright's download is blocked). Software GPU (llvmpipe): stills and counts only, no fps.
- Files: xbow-shared/xbow.js (body, CFG block), xbow-still/main.js (studio + views: t<40 hero, t>=50 front, t>=60 3/4),
  xbow-shared/CHECKLIST.md, xbow-shared/count.mjs (mesh/part/triangle count), /home/claude/tools/grade.py (stack + dark share).
- Backup: xbow-shared/xbow_before_r2.js.
- Palette kept from the reference (bronze, lacquer red, gold) with green lines only; NOT cutaway's white-shell look. Owner to confirm.

## Owner decisions
- 2026-11-29: the dark shape on the face is the mask's open mouth, not a moustache. Face = full bronze mask.

## Round 2 numbers
- Dark share 0.167 vs ref 0.233 = 0.72 (need 0.80): FAIL.
- Front view: head 0.20 (ref 0.20), pauldron span 0.53 (0.54), hem 0.275 (0.27); belt-row width 0.42 (0.55), leg span 0.25 (0.39).
- 177 meshes, 1431 small parts, 531,152 triangles (over the 0.5M budget).

## Round 3 numbers (shown 2026-11-29)
- Face rebuilt as a full bronze mask (eye band + green slit, nose, downturned mouth with vent bars, neck guard lames).
- Dark share 0.245 vs 0.233 = 1.05: PASS. Head 0.189 (0.20), hem 0.270 (0.27), belt row 0.580 (0.55),
  legs 0.384 (0.39), pauldron span 0.571 (0.54).
- 190 meshes, 1749 small parts, 177,704 triangles: PASS (<0.5M).
- Still partial: coat reads as bricks; upper arms read as stacked discs; crossbow small at hero size.
- Backups: xbow_before_r2.js, xbow_before_r3.js. Stills: cutaway-out/xb-r3-{1,51,71}.png, xb-r3-stack.png.

## Round 4 (2026-11-29): coat and crossbow only (owner flagged these two; face, shape, sleeves taken as approved)
- Coat: brown plates (#36201a) in straight columns, 7 chest rows / 4 skirt rows, maroon cord per row + 2 stitches per plate, maroon belt cords.
- Crossbow: repeating crossbow sized off the sheet: thick stock, grey magazine with slots, lever, gear facing camera, heavy prod, stirrup.
- Dark share 0.219 vs 0.233 = 0.94 PASS. Belt row 0.559 (0.55), legs 0.384 (0.39), pauldron span 0.571 (0.54).
- 196 meshes, 1540 small parts, 202,988 triangles PASS.
- 8 green specks under 6 px: broken ends of the visor slit, elbow rings and string where something covers them, not dots on shells.
- Backup: xbow_before_r4.js. Stills: cutaway-out/xb-r4-1.png, xb-r4-coat.png, xb-r4-stack.png.

## Film (2026-11-29, owner approved the round-4 still; said use movement-2d-3d if the tarantula's gait is short)
- Entry sims/xbow-film (main.js + timeline.json = tarantula times, abdomen -> chest). Code: xbow-shared/sim_xb.js (page,
  LOOK config: env 0.95, AO 0.6, exposure 1.12 for the bronze), tour_xb.js (tour), xbow.js (body + rig + pose(state)),
  score.py (tarantula score retimed: footfalls 0.575 s, chest act).
- Body: hips -> upper (attach) + legs as hip/knee/ankle chains, 2-bone IK (legIK); explode list X; acts: face (helmet up
  90 mm, visor up 60 / out 240 / down 160 mm, lens eyes), right leg (knee up, cop/greaves/boot off), chest (front panel
  out 240 mm, rows fan, coil + 5 gears), helmet (4 plates splay, crown up, guard lames drop).
- Walk: planted feet, cycle 1.15 s, stance 60 %: GUESS, not checked against a Muybridge plate (PDF not attached).
- Rest pose vs approved still: 0.515 % pixels changed > 60 (edges only).
- cam_track: face az 10-15 el 2-4 d 1.6-1.9; leg az -64..-72 el 10-12 d 3.4; chest el 29-30 d 3.4-4.1; helmet az 133-143
  d 2.1-2.3; teardown orbit d 7.4; hero/jump az 3-20 d 4.4-6.2.
- Score: cutaway-out/xbow-score.wav 24.8 s, -14.0 LUFS, TP -3.4 dBFS.
- Preview: cutaway-out/xbow-film-preview.mp4 (800x450, 30 fps, {"preview": true}: no MSAA/AO, shadow 512), 263 s render.
- Final 1080p60 full quality measured 3.9 s/frame here (15 frames, 58 s) -> 1488 frames ~97 min. Route: owner to choose.
- Chromium: CHROMIUM=/opt/pw-browsers/chromium-1243/chrome-linux64/chrome (software GPU, llvmpipe).
- Not built yet: the 10 s short version (its own script).
- 2026-11-30 owner: render on GitHub CI, repo aiart (private), parallel Linux jobs. Pushed branch xbow-render
  (commit 6b44a1c, vendatta77 noreply; aiart was empty, so xbow-render is now its default branch) with cutaway/ and
  .github/workflows/xbow-render.yml (render.json proof|film; results to branch ci-out/xbow/<run>/).
- Run 46281957430 FAILED before any job ran: GitHub annotation "recent account payments have failed or your spending
  limit needs to be increased" (Billing & plans). No render route proven yet. Waiting on owner.
- 2026-11-30 owner: "use public" -> dawnpunk (public), orphan branch xbow-render (dawnpunk's own workflows do not run on
  it), results on branch xbow-ci-out/xbow/<run>/ (dawnpunk's ci-out untouched). Backups not pushed (public repo).
- Run 1 (46283747349) proof: route proven; SwiftShader rendered metals black (12.7 % px differ > 30 vs session).
- Run 2 (46284422413) proof with ANGLE_FEATURE_OVERRIDES_ENABLED etc.: 1.343 % px > 30, look matches; 9.25 s/frame.
- Run 3 (46285026262) FILM: 20 segments, 1488/1488 frames, 1920x1080 60 fps, 24.8 s, score -14.0 LUFS, 14.7 MB,
  ~20 min wall. Delivered as xbow-film-1080p60.mp4. NOTE: any push to dawnpunk/xbow-render re-runs the render
  (render.json is in film mode).
- aiart: branch xbow-render (default, stale, its run never started: billing). Owner may delete it.

## Game model (2026-11-30; owner: whole robot, 15k + LODs, show LOD0 beside the approved still first)
- Route: three.js export (tools-glb/export_xb3.mjs): buildXbow(M, {game: true}) (coat plates as single quads, flat cord
  bands, no stitches; film build unchanged, 212,416 tris), meshopt simplify to ONE absolute error searched to the
  budget (LOD0: 4.18 mm), creased normals (57 deg), rigid skin 1 bone per moving part (58 bones), merged per material
  (15 skinned meshes at scene root), clips baked from pose(): idle 6.4 s loop, walk 1.15 s loop in place (move root at
  0.85 m/s; timing GUESS), break_apart 2.0 s (timeScale -1 reassembles). envMapIntensity in material extras (apply on load).
- LOD0: tools-glb/out/xb3_lod0.glb, 14,991 tris, 1.64 MB uncompressed. check_glb.mjs 12 of 12 PASS (validator 0/0,
  0 unweighted, max 1 influence, loop seams 7e-18); Blender 5.3 import: 15 meshes, 14,991 tris, 58 bones, 0 unweighted.
- vs approved round-4 still (viewer sims/xb3-viewer, same studio and camera): size 364x630 vs 365x631, dark share
  0.190 vs 0.220 (gate 0.186 PASS), 1.71 % px differ > 90.
- Waiting on owner approval before LOD1/LOD2, meshopt compression, commit ([skip ci]).

## Round 2 list (done in round 3)
1. Torso ellipse wider (a 0.25 -> ~0.32), pauldrons/arms out; legs thicker, feet wider apart.
2. Lamellar as laced horizontal bands (less tilt, dark lace band per row), not bricks.
3. Broader face; bigger mustache vent.
4. Scales on 1-segment boxes to cut triangles under 0.5M.
5. Darker lacquer/mechanism until dark share >= 0.80 of the reference.
6. Film: no close body among the 3 examples (biped); nearest is the tarantula (walking). Flagged.
