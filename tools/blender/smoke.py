"""Smoke test for headless Blender in cloud sessions.

Builds a small test object, exports it as GLB and renders a preview PNG.

    bash tools/blender/run.sh tools/blender/smoke.py --out /tmp/blender-smoke [--engine workbench|eevee|cycles]

Use it to confirm an environment works; copy its structure for real asset scripts.
"""

import argparse
import os
import sys
import time

import bpy

ENGINES = {"workbench": "BLENDER_WORKBENCH", "eevee": "BLENDER_EEVEE", "cycles": "CYCLES"}


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--out", required=True, help="output folder (created if missing)")
    parser.add_argument("--engine", choices=sorted(ENGINES), default="workbench")
    return parser.parse_args(sys.argv[1:])


def principled(material: bpy.types.Material) -> bpy.types.Node:
    if material.node_tree is None:  # older releases create materials without nodes
        material.use_nodes = True
    return material.node_tree.nodes["Principled BSDF"]


def main() -> None:
    args = parse_args()
    os.makedirs(args.out, exist_ok=True)
    print("blender", bpy.app.version_string, "background:", bpy.app.background)

    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene

    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=3, radius=1.0)
    obj = bpy.context.active_object
    obj.name = "smoke_sphere"
    material = bpy.data.materials.new("smoke_material")
    principled(material).inputs["Base Color"].default_value = (0.42, 0.33, 0.62, 1.0)
    obj.data.materials.append(material)

    glb = os.path.join(args.out, "smoke.glb")
    bpy.ops.export_scene.gltf(filepath=glb, export_format="GLB", use_selection=False)
    print("glb:", glb, os.path.getsize(glb), "bytes")

    camera = bpy.data.objects.new("camera", bpy.data.cameras.new("camera"))
    scene.collection.objects.link(camera)
    camera.location = (0.0, -4.0, 1.5)
    camera.rotation_euler = (1.25, 0.0, 0.0)
    scene.camera = camera
    sun = bpy.data.objects.new("sun", bpy.data.lights.new("sun", "SUN"))
    scene.collection.objects.link(sun)
    sun.rotation_euler = (0.8, 0.2, 0.5)

    scene.render.engine = ENGINES[args.engine]
    if args.engine == "cycles":
        scene.cycles.device = "CPU"
        scene.cycles.samples = 32
    scene.render.resolution_x = 640
    scene.render.resolution_y = 360
    scene.render.filepath = os.path.join(args.out, f"smoke_{args.engine}.png")

    started = time.time()
    bpy.ops.render.render(write_still=True)
    print("render:", scene.render.filepath, f"{time.time() - started:.1f} s")


if __name__ == "__main__":
    main()
