# tools/blender: headless Blender in cloud sessions

Owner: Agent 4. Agents run in Claude Code cloud sessions, so Blender runs there too: as a Python
module (`bpy`, published on PyPI by the Blender Foundation), with no window and no GPU. The
creative director's computer is only needed if an agent cannot do something here at all.

## Install

Environments set up with `tools/cloud/setup.sh --blender` (docs/project/LAUNCH.md) already have
it. Otherwise, in the session:

```bash
bash tools/blender/install.sh
```

It installs `bpy` (pinned in `install.sh`) into `/opt/btk-blender`, plus Mesa's software OpenGL
libraries. The pinned `bpy` needs that exact Python version: the container's `python3` if it
matches, otherwise `uv` fetches it. Download is about 430 MB the first time (1.1 GB installed).

## Run

```bash
bash tools/blender/run.sh tools/blender/smoke.py --out /tmp/blender-smoke --engine workbench
```

`smoke.py` builds a test object, exports `smoke.glb` and renders a 640×360 preview. Copy its
structure for asset scripts: parse arguments, start from `read_factory_settings(use_empty=True)`,
build, export GLB, optionally render a preview.

## What works without a GPU (measured on a 4-core cloud session)

| Engine      | 640×360 smoke render                  | Use for                                 |
| ----------- | ------------------------------------- | --------------------------------------- |
| Workbench   | 0.3 s                                 | Quick shape and silhouette checks       |
| Cycles, CPU | 2.8 s at 32 samples                   | Lit previews, texture and lighting bake |
| EEVEE       | 35–45 s (mostly shader compile, Mesa) | Only when the EEVEE look itself matters |

`EGL Error (0x3009): EGL_BAD_MATCH` lines during Workbench and EEVEE renders are harmless.
The glTF exporter's Draco and meshoptimizer bridges are missing from the PyPI build: export
plain GLB here and compress with the asset pipeline (`tools/asset-pipeline/`, glTF-Transform).

## Rules

- Every committed GLB has its generating script committed next to it (ART_DIRECTION.md).
- Rendered previews are for review, not for the repository: write them outside the checkout or
  to a git-ignored folder. The creative director reviews assets in the browser on the live site.
- Long renders or bakes: keep them small; a session can end at any time (AGENTS.md section 8).
