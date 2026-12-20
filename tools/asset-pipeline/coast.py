"""Import selected 1k Poly Haven photographs with the project's Blender Python."""
import hashlib
from pathlib import Path
import subprocess
import tempfile
import sys

import bpy
import numpy as np


def load(folder, name, category, digest):
    sky = category == 'HDRIs'
    ext = 'hdr' if sky else 'jpg'
    filename = name + ('_1k.hdr' if sky else '_diff_1k.jpg')
    path = folder / filename
    url = f'https://dl.polyhaven.org/file/ph-assets/{category}/{ext}/1k/'
    url += ('' if sky else name + '/') + filename
    subprocess.run(['curl', '-fsSL', url, '-o', str(path)], check=True)
    if hashlib.sha256(path.read_bytes()).hexdigest() != digest:
        raise ValueError(f'Unreviewed revision of {name}. Recheck licence and credit.')
    image = bpy.data.images.load(str(path))
    width, height = image.size
    pixels = np.empty(width * height * 4, dtype=np.float32)
    image.pixels.foreach_get(pixels)
    bpy.data.images.remove(image)
    return pixels.reshape(height, width, 4)[:, :, :3]


def save(folder, name, rgb):
    height, width = rgb.shape[:2]
    image = bpy.data.images.new(name, width=width, height=height, float_buffer=True)
    rgba = np.ones((height, width, 4), dtype=np.float32)
    rgba[:, :, :3] = np.clip(rgb, 0, 1)
    image.pixels.foreach_set(rgba.ravel())
    image.filepath_raw = str(folder / (name + '.png'))
    image.file_format = 'PNG'
    image.save()
    bpy.data.images.remove(image)


def surface(rgb, relief):
    # Retain mineral variation without baking a second palette over vertex tints.
    value = rgb.mean(axis=2, keepdims=True)
    return 0.76 + relief * (value / value.mean() - 1) + 0.24 * (rgb - value)


def coast(folder):
    sand = load(folder, 'coast_sand_01', 'Textures',
                '58af2e40100f7f405703a86d593af64379f822c4786850def23ecfc921450d54')
    stone = load(folder, 'rock_boulder_dry', 'Textures',
                 '20f653a42fb24f42aa40641663070d578678da49af18cc1049dbdd4ed8679f3c')
    leaf = load(folder, 'cheiridopsis_succulent', 'Models',
                'b58531b626a09af4e74e5c9763f5133cf92bed1ade2801936ebc901b54b4f245')
    sky = load(folder, 'kloofendal_48d_partly_cloudy_puresky', 'HDRIs',
               'fd94c84997b8a3c353b62c2125a9b44e19509956986a126e472684432a02d798')

    save(folder, 'coast-grain', surface(sand, 0.65))
    save(folder, 'coast-rock', surface(stone, 0.86))
    # One fleshy lobe from the atlas, base at bottom. Blender rows start at the bottom.
    save(folder, 'coast-vane', surface(leaf[440:696, 196:260], 1.25))
    # Isolate white cloud from blue sky in scene-linear light. Discard the lower
    # hemisphere and let the renderer supply the sole sun, horizon and sky colours.
    upper = sky[256:]
    white = upper[:, :, 0:1] / np.maximum(upper[:, :, 2:3], 0.001)
    save(folder, 'coast-cloud', (white - 0.36) * 1.7)


def cliff(folder):
    # Hold cracks dark while keeping clear headroom for the warm exposed caps.
    scan = load(folder, 'cliff_side', 'Textures',
                '5c6858541108fc34e5726ecf4d8d942d6301155c489e7341619260f2909570c5')
    value = scan.mean(axis=2, keepdims=True)
    strata = (value / value.mean()) ** 1.65
    save(folder, 'coast-cliff', 0.04 + 0.91 * strata / (0.56 + strata) ** 1.05
         + (scan - value) * 0.55 - 0.2 * np.maximum(1 - strata, 0))


def gravel(folder):
    scan = load(folder, 'rocky_trail', 'Textures',
                '7f20d83cd4a67f9c38abf72f39f5a3749a962e90bdc156998be027b1227a5bd6')
    save(folder, 'coast-gravel', surface(scan, 1.05))


with tempfile.TemporaryDirectory() as tmp:
    folder = Path(tmp)
    imports = {'coast': coast, 'cliff': cliff, 'gravel': gravel}
    for key in sys.argv[1:] or imports:
        imports[key](folder)
    subprocess.run(['node', '--import', 'tsx', 'tools/asset-pipeline/pipeline.ts',
                    *map(str, sorted(folder.glob('*.png')))], check=True)
