"""Hair: locks that are laid over the skull from the hairline back."""

from head import *


def az(p):
    return np.arctan2(np.abs(p[..., 0]), p[..., 2] + 0.62)


A = np.array(
    [0, 0.25, 0.5, 0.72, 0.9, 1.02, 1.15, 1.27, 1.36, 1.50, 1.75, 1.95, 2.15, 2.4, 2.8, 3.2]
)
H = np.array(
    [
        0.63,
        0.635,
        0.68,
        0.655,
        0.50,
        0.31,
        0.13,
        -0.12,
        -0.24,
        -0.05,
        0.27,
        0.20,
        -0.35,
        -0.8,
        -0.98,
        -1.0,
    ]
)


def above(p, side=0):
    return p[..., 1] - np.interp(az(p), A, H)


def grown(p, soft=0.10):
    return ss(above(p), -soft * 0.4, soft)


base1 = trimesh.Trimesh(V1, tri(Q1), process=False)
prox = trimesh.proximity.ProximityQuery(base1)

vn1 = normals(V1, Q1)


def on(p):
    c, _, f = prox.on_surface(p)
    bc = trimesh.triangles.points_to_barycentric(base1.triangles[f], c)
    n = (vn1[base1.faces[f]] * bc[:, :, None]).sum(1)
    return c, n / np.linalg.norm(n, axis=1, keepdims=True)


def flow(p, n, part):
    a = az(p)
    top = ss(p[:, 1], 0.45, 0.85)
    s = np.sign(p[:, 0] + 1e-6)
    d = np.zeros_like(p)
    d[:, 2] = -1
    d[:, 1] = np.where(p[:, 2] > -0.62, (1 - top) * -0.35, (1 - top) * -1.0) * 1.0 - 0.5 * ss(
        -p[:, 2], 1.0, 1.6
    )
    d[:, 0] = s * 0.22 * top * ss(np.abs(p[:, 0]), 0, 0.25) + 0.10 * top
    b_ = (ss(-p[:, 1], -0.26, -0.12) * (a < 1.62))[:, None]
    d = d * (1 - b_) + b_ * np.array([0, -1, -0.45])
    d -= n * (d * n).sum(1, keepdims=True)
    return d / np.linalg.norm(d, axis=1, keepdims=True)


pts, _ = trimesh.sample.sample_surface(base1, 60000, seed=5)
pts = pts[
    (above(pts) > 0.015)
    & (pts[:, 1] > -0.62)
    & ~((az(pts) < 1.62) & (pts[:, 1] < -0.12))
    & ~((az(pts) < 1.62) & (pts[:, 1] < 0.20) & (above(pts) < 0.05))
    & ~((np.abs(pts[:, 0]) > 0.6) & (pts[:, 1] < 0.30) & (az(pts) < 1.95))
]


def poisson(pts, r):
    keep = []
    from scipy.spatial import cKDTree

    tr = cKDTree(pts)
    dead = np.zeros(len(pts), bool)
    for i in range(len(pts)):
        if dead[i]:
            continue
        keep.append(i)
        dead[tr.query_ball_point(pts[i], r)] = True
    return pts[keep]


roots = poisson(pts, 0.115)
edge = poisson(pts[(above(pts) < 0.09) & (pts[:, 1] > 0.3)], 0.055)
roots = np.concatenate([roots, edge])
topness = ss(roots[:, 1], 0.25, 0.75) * (1 - 0.4 * ss(-roots[:, 2], 0.9, 1.5))
SEG = 5
n = len(roots)
L = (0.34 + 0.80 * topness) * (1 - 0.35 * ss(-roots[:, 1], -0.1, 0.5)) * rng.uniform(0.8, 1.2, n)
wid = (0.085 + 0.05 * topness) * rng.uniform(0.75, 1.25, n)
burn = (roots[:, 1] < 0.22) & (az(roots) < 1.62)
L[burn] = 0.16
wid[burn] *= 0.6
near = 1 - ss(above(roots), 0.0, 0.25)
lift = (0.030 + 0.125 * topness + 0.05 * topness * ss(roots[:, 2], -0.35, 0.1)) * rng.uniform(
    0.8, 1.2, n
)
c = roots.copy()
C = []
NN = []
D = []
lift[burn] = 0.012
swirl = rng.normal(0, 0.10, n)
for i in range(SEG + 1):
    s = i / SEG
    c, nn = on(c)
    d = flow(c, nn, 0)
    side = np.cross(d, nn)
    d = d + side * (swirl * (1 - s * 0.5))[:, None]
    rise = lift * np.where(near > 0.3, ss(np.full(n, s), -0.25, 0.55), ss(np.full(n, s), -0.5, 0.4))
    rise = rise * (1 - 0.55 * s**2) + 0.012 * rng.uniform(0.6, 1.4, n) * min(1, s * 4)
    C.append(c + nn * rise[:, None])
    NN.append(nn)
    D.append(d)
    c = c + d * (L / SEG)[:, None]
C = np.array(C)
NN = np.array(NN)
T_ = np.gradient(C, axis=0)
T_ /= np.linalg.norm(T_, axis=2, keepdims=True)
Sd = np.cross(T_, NN)
Sd /= np.linalg.norm(Sd, axis=2, keepdims=True)
Up = np.cross(Sd, T_)
hv = []
hn = []
hu = []
hq = []
ht = []
prof = lambda s: np.minimum(1, 0.62 + 1.6 * s) * (1 - ss(np.array(s), 0.62, 1.0) * 0.55)
kind = rng.integers(0, 4, n)
for i in range(SEG + 1):
    s = i / SEG
    w = wid * prof(s) * 0.5
    for k in (-1, 0, 1):
        hv.append(C[i] + Sd[i] * (k * w)[:, None] + Up[i] * ((0 if k == 0 else -0.32) * w)[:, None])
        nn = Up[i] + Sd[i] * k * 0.55
        hn.append(nn / np.linalg.norm(nn, axis=1, keepdims=True))
        hu.append(np.stack([(kind + 0.5 + k * 0.46) / 4, np.full(n, s)], 1))
        ht.append(0.55 + 0.45 * ss(np.full(n, s), 0, 0.5))
hv = np.array(hv).transpose(1, 0, 2).reshape(-1, 3)
hn = np.array(hn).transpose(1, 0, 2).reshape(-1, 3)
hu = np.array(hu).transpose(1, 0, 2).reshape(-1, 2)
ht = np.array(ht).T.reshape(-1)
hq = []
R = (SEG + 1) * 3
for i in range(SEG):
    for k in (0, 1):
        hq.append([i * 3 + k, i * 3 + k + 1, i * 3 + k + 4, i * 3 + k + 3])
hq = (np.array(hq)[None] + np.arange(n)[:, None, None] * R).reshape(-1, 4)
hshade = (rng.uniform(0.75, 1.3, n)[:, None] * np.ones(R)).reshape(-1)
print("locks", n, "hair tris", len(hq) * 2)
hair = trimesh.Trimesh(hv, tri(hq), process=False)
