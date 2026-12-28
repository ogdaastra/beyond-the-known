"""Runs everything, and writes assets/models/diver-head.glb."""

import io, struct
from pathlib import Path
from atlas import *

REACH, LID = 0.25, 0.02  # metres that a whole number stands for: a place, and how far a lid moves
OUT = Path(__file__).parents[2] / "assets/models/diver-head.glb"
z = np.load(WORK + "/head.npz")
fl = np.array([-1, 1, -1])
v = z["v"] * fl / 10
n = z["n"] * fl
n /= np.linalg.norm(n, axis=1, keepdims=True)
sh = z["shut"] * fl / 10
uv = z["uv"].copy()
uv[:, 1] = 1 - uv[:, 1]
i16 = lambda a: np.round(np.clip(a, -1, 1) * 32767).astype("<i2")


def pad4(a):
    return np.concatenate([a, np.zeros((len(a), 1), a.dtype)], 1)


print(abs(v).max(0), abs(sh).max(), z["tint"].max())
att = {
    "POSITION": (pad4(i16(v / REACH)), 5122, "VEC3"),
    "NORMAL": (pad4(np.round(n * 127).astype("i1")), 5120, "VEC3"),
    "TEXCOORD_0": (np.round(np.clip(uv, 0, 1) * 65535).astype("<u2"), 5123, "VEC2"),
    "_LOOK": (
        pad4(
            pad4(
                np.round(
                    np.clip(np.stack([z["tint"][:, 0] / 1.6, z["gloss"]], 1), 0, 1) * 255
                ).astype("u1")
            )
        ),
        5121,
        "VEC2",
    ),
    "_LID": (pad4(i16(sh / LID)), 5122, "VEC3"),
}
b = io.BytesIO()
views = []
acc = []


def put(raw, **k):
    while b.tell() % 4:
        b.write(b"\0")
    views.append(dict(buffer=0, byteOffset=b.tell(), byteLength=len(raw), **k))
    b.write(raw)
    return len(views) - 1


at = {}
for k, (a, t, ty) in att.items():
    m = dict(
        bufferView=put(a.tobytes(), byteStride=a.strides[0], target=34962),
        componentType=t,
        count=len(a),
        type=ty,
        normalized=True,
    )
    if k == "POSITION":
        m["min"], m["max"] = a[:, :3].min(0).tolist(), a[:, :3].max(0).tolist()
    at[k] = len(acc)
    acc.append(m)
ix = z["i"].astype("<u2")
acc.append(
    dict(
        bufferView=put(ix.tobytes(), target=34963), componentType=5123, count=ix.size, type="SCALAR"
    )
)
im = Image.open(WORK + "/head.png")
q = io.BytesIO()
im.save(q, "WEBP", quality=86, alpha_quality=90, method=6, exact=True)
iv = put(q.getvalue())
print("texture", len(q.getvalue()), "mesh", b.tell() - len(q.getvalue()))
while b.tell() % 4:
    b.write(b"\0")
g = dict(
    asset=dict(version="2.0", generator="tools/diver-head"),
    extensionsUsed=["KHR_mesh_quantization", "EXT_texture_webp"],
    extensionsRequired=["KHR_mesh_quantization", "EXT_texture_webp"],
    scene=0,
    scenes=[dict(nodes=[0])],
    nodes=[dict(mesh=0, name="diver-head", scale=[REACH] * 3)],
    meshes=[dict(primitives=[dict(attributes=at, indices=len(acc) - 1, material=0)])],
    materials=[
        dict(
            pbrMetallicRoughness=dict(
                baseColorTexture=dict(index=0), metallicFactor=0, roughnessFactor=0.6
            ),
            alphaMode="MASK",
            doubleSided=True,
        )
    ],
    textures=[dict(extensions=dict(EXT_texture_webp=dict(source=0)), sampler=0)],
    samplers=[dict(magFilter=9729, minFilter=9987, wrapS=33071, wrapT=33071)],
    images=[dict(bufferView=iv, mimeType="image/webp")],
    accessors=acc,
    bufferViews=views,
    buffers=[dict(byteLength=b.tell())],
)
j = json.dumps(g, separators=(",", ":")).encode()
j += b" " * (-len(j) % 4)
B = b.getvalue()
open(OUT, "wb").write(
    struct.pack("<4sIII4s", b"glTF", 2, 20 + len(j) + 8 + len(B), len(j), b"JSON")
    + j
    + struct.pack("<I4s", len(B), b"BIN\0")
    + B
)
