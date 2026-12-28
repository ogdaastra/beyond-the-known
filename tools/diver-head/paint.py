"""The picture of his skin, painted in space and not on the flat, so that it has no seams."""

from hair import *

# ---- light that gets there, from above mostly
from trimesh.ray.ray_pyembree import RayMeshIntersector

ballm = [trimesh.creation.uv_sphere(ER, count=[24, 24]) for _ in (0, 1)]
for m, s in zip(ballm, (1, -1)):
    m.apply_translation(EC * np.array([s, 1, 1]))
allm = trimesh.util.concatenate([skin, hair] + ballm)
ray = RayMeshIntersector(allm)


def light(pt, nn, rays=96, reach=4.0, up=0.55):
    k = np.arange(rays) + 0.5
    ph = k * 2.39996
    cz = np.sqrt(1 - k / rays)
    a = np.where(np.abs(nn[:, 1:2]) < 0.9, np.array([[0, 1.0, 0]]), np.array([[1.0, 0, 0]]))
    tx = np.cross(a, nn)
    tx /= np.linalg.norm(tx, axis=1, keepdims=True)
    ty = np.cross(nn, tx)
    hit = np.zeros(len(pt))
    tot = np.zeros(len(pt))
    for j in range(rays):
        r = np.sqrt(1 - cz[j] ** 2)
        d = tx * r * np.cos(ph[j]) + ty * r * np.sin(ph[j]) + nn * cz[j]
        w = 1 - up + up * 2 * ss(d[:, 1], -0.6, 0.8)
        tot += w
        hit += w * ~ray.intersects_any(pt + nn * 0.006, d)
    return hit / tot


ao = light(V2, N2)
# texels
# one uv for every corner; seams only split points
key = np.stack([Q2.ravel(), T2.ravel()], 1)
key = np.unique(key, axis=0)
cu = U2[key[:, 1]]
cv = key[:, 0]
gx, gy = np.meshgrid((np.arange(SIZE) + 0.5) / SIZE, 1 - (np.arange(SIZE) + 0.5) / SIZE)
data = np.concatenate([V2[cv], N2[cv], ao[cv][:, None]], 1)
lip = np.zeros(len(P))
brow = np.zeros(len(P))
for k in ("lower", "upper"):
    nme = f"targets/mouth/mouth-{k}lip-volume-incr"
    i = Z[nme + ".index"].astype(int)
    m = np.linalg.norm(Z[nme + ".vector"], axis=1)
    lip[i] = np.maximum(lip[i], m / m.max())
lip = lip[ids]


def up2(a):
    a = a[:, None]
    a1, _ = cc(a, Pq, False)
    a2, _ = cc(a1, Q1, False)
    return a2[:, 0]


data = np.concatenate([data, up2(lip)[cv][:, None]], 1)
_, ui = np.unique(np.round(cu, 7), axis=0, return_index=True)
F = LinearNDInterpolator(cu[ui], data[ui])(np.stack([gx, gy], -1))
bad = np.isnan(F[..., 0])
from scipy.ndimage import distance_transform_edt

j = distance_transform_edt(bad, return_distances=False, return_indices=True)
F = F[j[0], j[1]]
p = F[..., :3]
nn = F[..., 3:6]
nn /= np.linalg.norm(nn, axis=2, keepdims=True) + 1e-9
occ = F[..., 6]
lipw = F[..., 7]
X, Y, Zz = p[..., 0], p[..., 1], p[..., 2]
aX = np.abs(X)


def srgb(h):
    c = np.array([(h >> 16 & 255), (h >> 8 & 255), h & 255]) / 255
    return np.where(c < 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)


def noise(scale, seed, oct=4):
    # value noise in space, so that it has no seams
    r = np.random.default_rng(seed)
    o = np.zeros(X.shape)
    a = 1
    t0 = 0
    from scipy.ndimage import map_coordinates

    for k in range(oct):
        g = r.normal(size=(32, 32, 32))
        f = 2**k / scale
        o += a * map_coordinates(
            g, [(X * f) % 32, (Y * f) % 32, (Zz * f) % 32], order=1, mode="grid-wrap"
        )
        t0 += a * a
        a *= 0.55
    return o / np.sqrt(t0)


def mix(c, to, w):
    return c * (1 - w[..., None]) + to * w[..., None]


SKIN = srgb(0xAE8069)
C = np.ones(X.shape + (3,)) * SKIN
front = ss(Zz, -0.5, 0.0)
red = (
    0.55 * bump(Y + 0.42, 0.16) * bump(aX, 0.16) * front
    + 0.5 * bump(Y + 0.36, 0.2) * bump(aX - 0.38, 0.18) * front
    + 0.35 * bump(Y - 0.62, 0.25) * front * bump(aX, 0.5)
    + 0.6 * ss(aX, 0.72, 0.8) * bump(Y + 0.1, 0.45)
)
C = mix(C, srgb(0xA8604A), np.clip(red, 0, 0.7))
C = mix(C, srgb(0xC79A78), 0.35 * bump(Y - 0.45, 0.25) * front)  # the sun on his forehead
C = mix(
    C, srgb(0x8A5A4C), 0.5 * bump(Y + 0.17, 0.05) * bump(aX - 0.29, 0.17) * front
)  # under the eyes
C = mix(C, srgb(0x9C6A55), 0.45 * bump(Y - 0.10, 0.05) * bump(aX - 0.31, 0.17) * front)
blot = noise(0.12, 3)
C *= (1 + 0.05 * blot)[..., None]
C[..., 0] *= 1 + 0.03 * noise(0.05, 4)
fr = noise(0.022, 8, 2)
sun = front * ss(Y, -0.6, -0.1)
C = mix(C, srgb(0x84553C), 0.34 * ss(fr, 1.25, 2.0) * sun)
pore = noise(0.0085, 9, 2)
C *= (1 + 0.06 * pore * front + 0.03 * noise(0.03, 19, 2) * front)[..., None]
# lips
lw = ss(lipw, 0.30, 0.62) * ss(Zz, 0.05, 0.14)
lc = mix(np.ones_like(C) * srgb(0x96594D), srgb(0x82483F), ss(Y, -0.74, -0.68))
C = mix(C, lc, np.clip(0.60 * lw * (1 + 0.14 * noise(0.02, 17, 2)), 0, 1))
C *= (1 - 0.10 * lw * ss(np.abs(np.sin(aX * 95 + 3 * noise(0.1, 5, 1))), 0.8, 1))[..., None]


# lines of the weather
def crease(pts, w, depth):
    global C
    pts = np.array(pts, float)
    d = np.full(X.shape, 9.0)
    for s in range(len(pts) - 1):
        a, bb = pts[s], pts[s + 1]
        k = np.clip(
            ((aX - a[0]) * (bb[0] - a[0]) + (Y - a[1]) * (bb[1] - a[1])) / ((bb - a) ** 2).sum(),
            0,
            1,
        )
        d = np.minimum(d, np.hypot(aX - a[0] - k * (bb[0] - a[0]), Y - a[1] - k * (bb[1] - a[1])))
    e = (
        ss(aX, pts[:, 0].min() - 0.02, pts[:, 0].min() + 0.05)
        * (1 - ss(aX, pts[:, 0].max() - 0.05, pts[:, 0].max() + 0.02))
        if pts[:, 0].max() - pts[:, 0].min() > 0.12
        else 1
    )
    C *= (1 - depth * bump(d, w) * front * e)[..., None]


crease([(0.47, 0.02), (0.54, 0.05), (0.60, 0.09)], 0.010, 0.22)
crease([(0.48, -0.02), (0.56, -0.02), (0.62, -0.01)], 0.010, 0.22)
crease([(0.46, -0.06), (0.53, -0.09), (0.59, -0.12)], 0.010, 0.2)
for yy, dd in ((0.47, 0.12), (0.56, 0.14), (0.66, 0.08)):
    crease([(0, yy), (0.12, yy + 0.012), (0.25, yy + 0.02), (0.38, yy + 0.0)], 0.012, dd)
crease([(0.055, 0.17), (0.06, 0.23), (0.05, 0.29)], 0.018, 0.09)
crease([(0.19, -0.42), (0.25, -0.52), (0.29, -0.64), (0.29, -0.72)], 0.022, 0.16)
# beard: a shadow and its hairs
jaw = np.interp(
    aX,
    [0, 0.12, 0.25, 0.32, 0.42, 0.6, 0.72, 0.8],
    [-0.50, -0.50, -0.56, -0.62, -0.52, -0.33, -0.12, 0.0],
)
be = (
    ss(jaw - Y, -0.05, 0.17)
    * (1 - ss(-Y, 1.28, 1.62))
    * ss(Zz, -1.05, -0.62)
    * (1 - 0.97 * ss(lipw, 0.12, 0.4) * ss(Zz, 0.05, 0.14))
)
be *= 1 - 0.75 * bump(Y + 0.875, 0.035) * ss(aX, 0.07, 0.13) * (
    1 - ss(aX, 0.13, 0.3)
)  # beside the tuft under the lip
be *= 1 - 0.6 * bump(aX, 0.02) * bump(Y + 0.54, 0.05)
be = np.clip(be * (1 + 0.10 * noise(0.15, 12, 2)), 0, 1)
ear = ss(aX, 0.70, 0.74) * bump(Y + 0.2, 0.55) * (Zz < -0.45)
be *= 1 - ear
C = mix(C, srgb(0x4A3A34), 0.40 * be * (1 + 0.35 * bump(aX, 0.28) * bump(Y + 1.0, 0.2)) / 1.2)
hairs = np.zeros(X.shape)
UV2 = np.stack([gx, gy], -1)


def strokes(den, many, long, dirf, a=1.0, w=0.55, seed=1):
    """short hairs, drawn in the texture along a direction in space"""
    from PIL import ImageDraw

    r = np.random.default_rng(seed)
    S = 2
    im = Image.new("L", (SIZE * S, SIZE * S))
    d = ImageDraw.Draw(im)
    area = np.linalg.norm(np.cross(np.gradient(p, axis=0), np.gradient(p, axis=1)), axis=2)
    area[bad] = 0
    pr = (den * area).ravel()
    pr /= pr.sum()
    ii = r.choice(pr.size, many, p=pr)
    yy, xx = np.unravel_index(ii, X.shape)
    gyv = np.gradient(p, axis=0)
    gxv = np.gradient(p, axis=1)
    dv = dirf(p[yy, xx], r)
    a11 = (gxv[yy, xx] ** 2).sum(1)
    a22 = (gyv[yy, xx] ** 2).sum(1)
    a12 = (gxv[yy, xx] * gyv[yy, xx]).sum(1)
    b1 = (gxv[yy, xx] * dv).sum(1)
    b2 = (gyv[yy, xx] * dv).sum(1)
    det = a11 * a22 - a12**2 + 1e-12
    dx = (a22 * b1 - a12 * b2) / det
    dy = (a11 * b2 - a12 * b1) / det
    l = long * r.uniform(0.6, 1.3, many)
    sc = np.minimum(1, SIZE * 0.05 / (np.hypot(dx, dy) * l + 1e-9))
    l = l * sc
    for k in range(many):
        x0, y0 = (xx[k] + r.random()) * S, (yy[k] + r.random()) * S
        x1, y1 = x0 + dx[k] * l[k] * S, y0 + dy[k] * l[k] * S
        d.line(
            (x0, y0, x1, y1),
            fill=int(255 * a * r.uniform(0.6, 1)),
            width=max(1, round(w * S * SIZE / 1024)),
        )
    return np.asarray(im.resize((SIZE, SIZE), Image.BOX), float) / 255


def down(p, r):
    d = np.zeros_like(p)
    d[:, 1] = -1
    d[:, 0] = 0.35 * np.sign(p[:, 0]) * ss(np.abs(p[:, 0]), 0.0, 0.2) * -1
    d[:, 2] = 0.25
    return d + r.normal(0, 0.25, p.shape)


st = strokes(
    be**1.6 * (1 + 0.8 * bump(aX, 0.3) * ss(Y, -1.2, -1.05)), 30000, 0.015, down, 1.0, 0.6, 21
)
C = mix(C, srgb(0x2A1E1A), 0.70 * st * (1 - lw))
grey = strokes(be**2 * bump(Y + 1.05, 0.25), 500, 0.022, down, 1.0, 0.8, 22)
C = mix(C, srgb(0x9B948C), 0.5 * grey * (1 - lw))
# brows
bx = np.array([0.085, 0.16, 0.26, 0.38, 0.48, 0.56])
byy = np.array([0.150, 0.168, 0.192, 0.208, 0.188, 0.130])
bw = np.array([0.034, 0.042, 0.041, 0.034, 0.024, 0.010])
off = np.where(X > 0, 0.010, 0)
mb = np.interp(aX, bx, byy) + off
hb = np.interp(aX, bx, bw)
bd = (
    (1 - ss(np.abs(Y - mb) / hb, 0.45, 1.25))
    * ss(aX, 0.075, 0.22)
    * 1
    * (1 - ss(aX, 0.52, 0.585))
    * front
)
scar = 1 - 0.95 * bump((X + 0.40) - (Y - 0.19) * 0.35, 0.014)  # an old cut through the right one
bd *= scar
C = mix(C, srgb(0x2B1E18), 0.62 * bd)


def browd(p, r):
    s = np.sign(p[:, 0])
    k = ss(np.abs(p[:, 0]), 0.1, 0.3)
    d = np.zeros_like(p)
    d[:, 0] = s * (0.35 + 0.65 * k)
    d[:, 1] = 0.75 * (1 - k) - 0.22 * k
    d[:, 2] = -0.3 * k
    d *= (0.55 + 0.45 * k)[:, None]
    return d + r.normal(0, 0.14, p.shape)


st = strokes(bd, 2400, 0.062, browd, 1.0, 0.9, 31)
C = mix(C, srgb(0x1C120E), 0.85 * st * np.clip(0.25 + scar, 0, 1))
C = mix(
    C,
    srgb(0xC9A48E),
    0.4 * bump((X + 0.40) - (Y - 0.19) * 0.35, 0.011) * bump(Y - 0.21, 0.11) * front,
)
# hair where it grows out of the skin
gr = grown(p, 0.13)
gr *= 1 - ss(aX, 0.70, 0.76) * (above(p) < 0.02)
C = mix(C, srgb(0x2A1D17), 0.90 * gr)


def hd(p, r):
    d = np.zeros_like(p)
    d[:, 2] = -1
    d[:, 1] = 0.5 * ss(p[:, 1], 0.5, 0.7) - 1.5 * ss(-p[:, 1], 0.3, 0.5)
    return d + r.normal(0, 0.2, p.shape)


st = strokes(
    np.clip(grown(p, 0.16), 0, 1) * (1 - ss(-Zz, 0.9, 1.1) * ss(-Y, 0.80, 0.90)) * (1 - gr * 0.7)
    + 0.0,
    9000,
    0.10,
    hd,
    1.0,
    0.9,
    41,
)
C = mix(C, srgb(0x1F1511), 0.75 * st)
# the lids: a dark line where the lashes are, wet and red inside

dens = []
isup = []
for a_, b_ in RIM:
    for r_, u_ in ((a_, 1), (b_, 0)):
        for k in np.linspace(0, 1, 7):
            dens.append(r_[:-1] + (r_[1:] - r_[:-1]) * k)
            isup.append(np.full(len(r_) - 1, u_))
dens = np.concatenate(dens)
isup = np.concatenate(isup)
dl, il = cKDTree(dens).query(p.reshape(-1, 3), distance_upper_bound=0.2)
dl = dl.reshape(X.shape)
upl = np.append(isup, 0)[il].reshape(X.shape)
C = mix(
    C,
    srgb(0x1B110E),
    np.clip(
        0.95 * (1 - ss(dl, 0.006, 0.022)) * upl + 0.35 * (1 - ss(dl, 0.002, 0.014)) * (1 - upl),
        0,
        1,
    ),
)
C = mix(C, srgb(0x9C5F52), 0.4 * bump(dl - 0.012, 0.01) * (1 - upl))
e0, ei = edges(Pq)
mb_ = e0[np.bincount(ei.ravel()) == 1]
mp = V2[mb_].mean(1)
mb_ = mb_[(np.abs(mp[:, 0]) < 0.3) & (np.abs(mp[:, 1] + 0.72) < 0.1) & (mp[:, 2] > -0.1)]
print("mouth", len(mb_))
dm, _ = cKDTree(V2[mb_].reshape(-1, 3)).query(p.reshape(-1, 3), distance_upper_bound=0.3)
C = mix(C, srgb(0x2A1512), 0.9 * (1 - ss(dm.reshape(X.shape), 0.012, 0.045)))
# what stays in the shade
o = np.clip(occ, 0, 1)
hollow = ss(o, 0.04, 0.88)
tone = 0.10 + 0.90 * hollow
C = C * np.stack([tone**0.82, tone, tone**1.08], -1)
