"""The shape of his head, where each part of it lies in the picture, and his lids."""

from shape import *
import trimesh, sys
from scipy.interpolate import LinearNDInterpolator
from scipy.ndimage import gaussian_filter, zoom
from PIL import Image

SIZE = 1024
rng = np.random.default_rng(11)
v = shape(W)
eyes = v[14598:14742]
mid = eyes.mean(0)
P = v - mid
eyeball = [(P[14598:14670].min(0) + P[14598:14670].max(0)) / 2]
EC = eyeball[0]
EC[2] -= 0.008
EC[1] -= 0.022
ER = 0.139
q = b["q"]
t = b["t"]
u = b["uv"]
isl = (
    (q.max(1) < 13380)
    & (P[q][:, :, 1].min(1) > -2.6)
    & (u[t][:, :, 0].min(1) > 0.63)
    & (u[t][:, :, 1].min(1) > 0.14)
    & (u[t][:, :, 1].max(1) < 0.83)
)
top_ = (
    (q.max(1) < 13380)
    & (P[q][:, :, 1].min(1) > -2.05)
    & (u[t][:, :, 1].min(1) > 0.80)
    & (u[t][:, :, 0].min(1) > 0.18)
    & (u[t][:, :, 0].max(1) < 0.60)
    & (np.hypot(P[q][:, :, 0], P[q][:, :, 2] + 0.95).max(1) < 1.7)
)
print("neck", top_.sum())
print("faces", isl.sum(), "lowest", P[q[isl]][:, :, 1].min())


def ss(x, a, b):
    x = np.clip((x - a) / (b - a), 0, 1)
    return x * x * (3 - 2 * x)


def bump(x, w):
    return np.exp(-((x / w) ** 2))


# A character of his own: a nose once broken, and nothing quite the same on both sides.
x, y, z = P.T
P[:, 0] += 0.012 * bump(y + 0.12, 0.13) * ss(z, 0.2, 0.33)
P[:, 0] += -0.012 * ss(-y, 0.55, 1.1) * ss(z, -0.3, 0.2)
P[:, 1] += 0.010 * ss(x, 0, 0.25) * bump(y - 0.16, 0.12) * ss(z, 0, 0.15)
shut = np.zeros_like(P)
wide = np.zeros_like(P)
slit = np.zeros_like(P)
for s in ("left", "right"):
    for k, d, w in (("closure", shut, 1.0), ("opened-up", wide, 1.0), ("slit", slit, 1.0)):
        n = f"targets/expression/units/caucasian/eye-{s}-{k}"
        d[Z[n + ".index"].astype(int)] += w * Z[n + ".vector"] * 1e-3
P = P + 0.02 * wide + 0.16 * slit * (np.arange(len(P)) < 13380)[:, None]
shut = shut - 0.02 * wide - 0.16 * slit
wide = 0.98 * wide - 0.16 * slit
both_ = isl | top_
Pv, Pq, ids = compact(P, q[both_])
Uv, Uq, uid = compact(u, t[both_])
nk = np.zeros(len(Uv), bool)
nk[Uq[top_[both_]].ravel()] = 1
assert not nk[Uq[~top_[both_]]].any()
Sh, Wd = shut[ids], wide[ids]
k_ = ss(-Pv[:, 1], 1.15, 1.5)
a_ = np.array([0, 0, -1.0])
d_ = (Pv - a_) * np.array([1, 0, 1])
r_ = np.linalg.norm(d_, axis=1)
r2 = np.where(r_ > 0.5, 0.5 + 0.13 * np.tanh((r_ - 0.5) / 0.13), r_)
Pv = Pv + d_ * ((r2 / np.maximum(r_, 1e-6) - 1) * k_)[:, None]
# warp of the texture: more of it for the face
FC = np.array([0.873, 0.484])


def warp(U):
    d = (U - FC) * np.array([1, 1])
    k = np.array([5.5, 5.0])
    s = np.arcsinh(d * k * 1.0)
    return s


Ww = warp(Uv[~nk])
lo, hi = Ww.min(0), Ww.max(0)


def place(U):
    w = (warp(U) - lo) / (hi - lo)
    return np.stack([w[:, 1], 1 - w[:, 0]], 1) * 0.994 + 0.003  # u: his right to left, v: up


NS = 0.13
Uw = place(Uv)
Uw[:, 1] = NS + Uw[:, 1] * (1 - NS)
nl, nh = Uv[nk].min(0), Uv[nk].max(0)
z_ = (Uv[nk] - nl) / (nh - nl)
print("neck uv", nl, nh)
Uw[nk] = np.stack([0.004 + 0.992 * z_[:, 0], 0.004 + (NS - 0.012) * (z_[:, 1])], 1)
# smooth surface
V1, Q1 = cc(Pv, Pq)
U1, T1 = cc(Uw, Uq, False)
V2, Q2 = cc(V1, Q1)
U2, T2 = cc(U1, T1, False)
N2 = normals(V2, Q2)
tri = lambda Q: np.concatenate([Q[:, [0, 1, 2]], Q[:, [0, 2, 3]]])
skin = trimesh.Trimesh(V2, tri(Q2), process=False)


def cap(a):
    a1, _ = cc(a, Pq)
    a2, _ = cc(a1, Q1)
    return a2


Sh2, Wd2 = cap(Sh), cap(Wd)
from trimesh.ray.ray_pyembree import RayMeshIntersector
from scipy.spatial import cKDTree


def rims():
    """where the lids end, as seen from in front"""
    ra = RayMeshIntersector(skin)
    out = []
    for s in (1, -1):
        xs = np.linspace(0.185, 0.432, 26)
        ys = np.linspace(-0.13, 0.09, 221)
        g = np.array([(s * a, b_, 1.0) for a in xs for b_ in ys])
        loc, ir, _ = ra.intersects_location(
            g, np.tile([0, 0, -1.0], (len(g), 1)), multiple_hits=False
        )
        zz = np.full(len(g), -9.0)
        zz[ir] = loc[:, 2]
        zz = zz.reshape(26, -1)
        up_, lo_ = [], []
        for i, a in enumerate(xs):
            rr2 = ER**2 - (a - EC[0]) ** 2 - (ys - EC[1]) ** 2
            ball = EC[2] + np.sqrt(np.maximum(rr2, 0))
            op = (zz[i] < ball - 0.0) | (zz[i] < 0.02)
            if op.sum() < 4:
                continue
            j = np.where(op)[0]
            hi_ = min(j.max() + 1, 220)
            lw_ = max(j.min() - 1, 0)
            up_.append((s * a, ys[hi_], zz[i][hi_]))
            lo_.append((s * a, ys[lw_], zz[i][lw_]))
        out.append((np.array(up_), np.array(lo_)))
    return out


RIM = rims()
print("rims", [(len(a), a[:, 1].max().round(3), b_[:, 1].min().round(3)) for a, b_ in RIM])
