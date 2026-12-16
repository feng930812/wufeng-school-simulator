import bpy, sys
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=sys.argv[-1])
arm=[o for o in bpy.context.scene.objects if o.type=='ARMATURE'][0]
print("UAL bones", len(arm.data.bones), [b.name for b in arm.data.bones][:70])
print("UAL actions", len(bpy.data.actions), sorted(a.name for a in bpy.data.actions))
print("UAL meshes", [(o.name, len(o.data.polygons)) for o in bpy.context.scene.objects if o.type=='MESH'])
