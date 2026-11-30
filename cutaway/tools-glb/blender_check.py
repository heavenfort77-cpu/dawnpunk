# Imports a game GLB in headless Blender and reports: meshes, triangles, armature bones, vertices with no weight,
# vertices whose weights do not sum to 1, actions and their frame ranges. Usage: python blender_check.py <file.glb>
import sys, bpy
f = sys.argv[-1]
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=f)
# only meshes skinned to the armature (the importer adds its own unskinned icosphere as a bone display shape)
meshes = [o for o in bpy.data.objects if o.type == 'MESH' and any(m.type == 'ARMATURE' for m in o.modifiers)]
print(f"BLENDER other meshes (not skinned): {[o.name for o in bpy.data.objects if o.type == 'MESH' and o not in meshes]}")
arms = [o for o in bpy.data.objects if o.type == 'ARMATURE']
tris = unw = bad = verts = 0
for o in meshes:
    me = o.data
    me.calc_loop_triangles()
    tris += len(me.loop_triangles)
    for v in me.vertices:
        verts += 1
        s = sum(g.weight for g in v.groups)
        if not v.groups or s == 0: unw += 1
        elif abs(s - 1) > 1e-3: bad += 1
print(f"BLENDER {bpy.app.version_string}: meshes {len(meshes)}, triangles {tris}, armatures {len(arms)}, bones {len(arms[0].data.bones) if arms else 0}")
print(f"BLENDER weights: vertices {verts}, unweighted {unw}, sum!=1 {bad}")
for a in bpy.data.actions:
    print(f"BLENDER action {a.name}: frames {a.frame_range[0]:.0f}-{a.frame_range[1]:.0f}")
