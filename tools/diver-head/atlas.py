"""Eyes, lashes and hair beside the skin in one picture, and all pieces in one mesh."""

from paint import *

# ---- atlas
from PIL import ImageDraw

GAP = round(
    SIZE / 85
)  # nothing of the skin may run into the hair in the small copies of the picture
TW, TH = SIZE, int(SIZE * 1.0)
SK = int(SIZE * 13 / 16)
ST = TH - SK  # skin above, a strip of other things below
to8 = lambda c: (
    np.clip(
        np.where(c < 0.0031308, c * 12.92, 1.055 * np.clip(c, 1e-9, None) ** (1 / 2.4) - 0.055),
        0,
        1,
    )
    * 255
    + 0.5
).astype(np.uint8)
skinim = Image.fromarray(to8(C)).resize((TW, SK), Image.LANCZOS)
at = Image.new("RGBA", (TW, TH), (0, 0, 0, 255))
at.paste(skinim, (0, 0))
# eye
E = ST * 2
gy2, gx2 = np.mgrid[0:E, 0:E]
ex = (gx2 + 0.5) / E * 2 - 1
ey = 1 - (gy2 + 0.5) / E * 2
er = np.hypot(ex, ey)
ea = np.arctan2(ey, ex)
REACH = 1.0
ang = er * REACH
IR, PU = 0.425, 0.150
r = np.random.default_rng(3)


def fib(n, seed):
    r = np.random.default_rng(seed)
    w = np.zeros_like(ea)
    for k in range(n):
        f = r.integers(18, 70)
        w += np.sin(ea * f + r.uniform(0, 6.3) + 3 * r.uniform(-1, 1) * ang)
    return w / np.sqrt(n / 2)


rr = (ang - PU) / (IR - PU)
ic = np.ones(er.shape + (3,)) * srgb(0x5F7F95)
ic = mix(ic, srgb(0x94ADB9), np.clip(0.35 + 0.28 * fib(9, 1), 0, 1) * bump(rr - 0.45, 0.4))
ic = mix(ic, srgb(0x9A8A6A), 0.55 * bump(rr - 0.05, 0.20) * np.clip(0.7 + 0.3 * fib(7, 2), 0, 1))
ic = mix(ic, srgb(0x22323F), 0.85 * ss(rr, 0.72, 1.0))
ic *= (1 + 0.16 * fib(9, 5) * (1 - ss(rr, 0.8, 1)))[..., None]
wh = np.ones_like(ic) * srgb(0xB8ACA3)
wh = mix(wh, srgb(0xB98F84), 0.45 * ss(np.abs(ex) * REACH, 0.55, 1.0))
ec = mix(wh, ic, 1 - ss(ang, IR - 0.012, IR + 0.028))
ec = mix(ec, srgb(0x050608), 1 - ss(ang, PU - 0.012, PU + 0.012))
ec = ec * (1 - 0.62 * ss(ey * REACH, -0.02, 0.34))[..., None]
at.paste(Image.fromarray(to8(ec)).resize((ST, ST), Image.LANCZOS), (0, SK))
# hair: four kinds of lock, roots at the top of the strip
HW = TW - 2 * ST
S = 4
col = Image.new("RGB", (HW * S, ST * S), (18, 13, 11))
al = Image.new("L", (HW * S, ST * S), 0)
dc = ImageDraw.Draw(col)
da = ImageDraw.Draw(al)
for kd in range(4):
    w = HW * S / 4
    x0 = kd * w
    for pas in range(2):
        for k in range(130 if pas == 0 else 230):
            a = r.uniform(0.03, 0.97)
            bnd = 0.5 + (a - 0.5) * r.uniform(0.25, 0.95) + r.normal(0, 0.03)
            e = (
                r.uniform(0.72, 1.0)
                if pas
                else r.uniform(0.9, 1.0) if abs(a - 0.5) < 0.35 else r.uniform(0.6, 0.9)
            )
            s0 = r.uniform(0, 0.13) ** 1.0
            pt = [
                (
                    x0
                    + w * np.clip(a + (bnd - a) * (s**1.6) + 0.012 * np.sin(s * 5 + k), 0.02, 0.98),
                    ST * S * (s0 + (e - s0) * s),
                )
                for s in np.linspace(0, 1, 12)
            ]
            b_ = (
                r.uniform(0.55, 1.0)
                if pas == 0
                else r.choice([0.7, 1.1, 1.6, 2.3], p=[0.35, 0.35, 0.2, 0.1]) * r.uniform(0.8, 1.2)
            )
            c_ = tuple(int(min(255, z_ * b_)) for z_ in (31, 23, 19))
            wd = int(r.integers(3, 7) if pas == 0 else r.integers(1, 4))
            for s in range(11):
                ww = max(1, round(wd * (1 - 0.6 * s / 11)))
                dc.line(pt[s] + pt[s + 1], fill=c_, width=ww)
                da.line(pt[s] + pt[s + 1], fill=255, width=ww)
hi_ = np.asarray(col.resize((HW, ST), Image.BOX))
ha = np.asarray(al.resize((HW, ST), Image.BOX))
at.paste((18, 13, 11, 0), (ST, SK, TW, TH))
at.paste(Image.fromarray(np.dstack([hi_, ha])).resize((HW, ST - GAP), Image.BOX), (ST, SK + GAP))
# lashes: a row that thins out to its tips
col = Image.new("L", (ST * S, ST * S), 0)
d = ImageDraw.Draw(col)
for k in range(80):
    a = r.uniform(0.02, 0.98)
    lean = (a - 0.45) * 0.22 + r.normal(0, 0.025)
    le = r.uniform(0.45, 1)
    pt = [(ST * S * (a + lean * s * s), ST * S * s * le) for s in np.linspace(0, 1, 8)]
    for s in range(7):
        d.line(pt[s] + pt[s + 1], fill=255, width=max(1, int(15 * (1 - s / 9))))
d.rectangle((0, 0, ST * S, ST * S * 0.05), fill=255)
al = np.asarray(col.resize((ST, ST), Image.BOX))
al = np.minimum(255, al.astype(int) * 5 // 4).astype(np.uint8)
at.paste(
    Image.fromarray(
        np.dstack([np.full_like(al, 14), np.full_like(al, 10), np.full_like(al, 9), al])
    ).resize((ST, ST - GAP), Image.BOX),
    (TW - ST, SK + GAP),
)
fs = SK / TH
uS = lambda U: np.stack([U[:, 0], 1 - (1 - U[:, 1]) * fs], 1)


def strip(px0, w, gap=0):
    return lambda U: np.stack(
        [
            (px0 + 0.5 + U[:, 0] * (w - 1)) / TW,
            1 - (SK + gap + 0.5 + U[:, 1] * (ST - gap - 1)) / TH,
        ],
        1,
    )


# ---- pieces: position, normal, uv, tint, lids, gloss, neck
parts = []


def add(v, n, uv, tint, q, shut=None, wide=None, gloss=0.0):
    z = np.zeros_like(v)
    parts.append(
        dict(
            v=v,
            n=n,
            uv=uv,
            tint=np.broadcast_to(
                (
                    np.asarray(tint, float).reshape(-1, 1)
                    if np.ndim(tint) == 1
                    else np.asarray(tint, float)
                ),
                v.shape,
            ),
            q=q,
            shut=z if shut is None else shut,
            wide=z if wide is None else wide,
            gloss=np.broadcast_to(np.asarray(gloss, float), (len(v),)),
        )
    )


N = len(Pv)
fv = V2[:N]
fn_ = N2[:N]


def sm(a):
    a1, _ = cc(a, Pq)
    a2, _ = cc(a1, Q1)
    return a2[:N]


Shs, Wds = sm(Sh), sm(Wd)
key = np.stack([Pq.ravel(), Uq.ravel()], 1)
kk, ki = np.unique(key, axis=0, return_inverse=True)
lipg = lip
add(
    fv[kk[:, 0]],
    fn_[kk[:, 0]],
    uS(Uw[kk[:, 1]]),
    1.0,
    ki.reshape(-1, 4),
    Shs[kk[:, 0]],
    Wds[kk[:, 0]],
    (0.30 + 0.35 * np.clip(lipg, 0, 1))[kk[:, 0]],
)
# eyes
ringa = np.array([0, 0.08, PU, 0.24, 0.33, IR, 0.52, 0.65, 0.82, 1.0, 1.25])
K = 20
for s in (1, -1):
    a = np.repeat(ringa, K)
    f = np.tile(np.arange(K) / K * 2 * np.pi, len(ringa))
    cor = 0.011 * (1 - ss(a, IR * 0.55, IR * 1.12))
    n_ = np.stack([np.sin(a) * np.cos(f), np.sin(a) * np.sin(f), np.cos(a)], 1)
    c0 = EC * np.array([s, 1, 1])
    vv = c0 + n_ * (ER + cor)[:, None]
    flat = (
        n_
        + np.stack([np.cos(f), np.sin(f), 0 * f], 1) * (0.18 * bump(a - IR * 0.85, 0.12))[:, None]
    )
    flat /= np.linalg.norm(flat, axis=1, keepdims=True)
    # shade of the lids: only the skin counts
    rs = RayMeshIntersector(trimesh.util.concatenate([skin, hair]))

    def lit(pt, nn, rays=128):
        hit = np.zeros(len(pt))
        tot = 0
        rg = np.random.default_rng(1)
        dd = rg.normal(size=(rays, 3))
        dd /= np.linalg.norm(dd, axis=1, keepdims=True)
        for d_ in dd:
            w = np.clip(nn @ d_, 0, 1) * (0.45 + 1.1 * ss(d_[1], -0.5, 0.9))
            tot = tot + w
            hit += w * ~rs.intersects_any(pt + nn * 0.01, np.tile(d_, (len(pt), 1)))
        return hit / np.maximum(tot, 1e-6)

    ligh = np.clip(lit(vv, n_), 0, 1)
    q_ = np.array(
        [
            [i * K + k, (i + 1) * K + k, (i + 1) * K + (k + 1) % K, i * K + (k + 1) % K]
            for i in range(len(ringa) - 1)
            for k in range(K)
        ]
    )
    uv = np.stack(
        [
            0.5 + np.cos(f) * np.minimum(a / REACH, 1) * 0.5,
            0.5 - np.sin(f) * np.minimum(a / REACH, 1) * 0.5,
        ],
        1,
    )
    add(vv, flat, strip(0, ST)(uv), 0.06 + 0.94 * ligh**1.1, q_, gloss=1.0)
# lashes along the edge of the lids
near_ = cKDTree(V2)
for s, (U_, L_) in zip((1, -1), RIM):
    for base, upper, long in ((U_, 1, 0.040),):
        lo_, hi_x = 0.19, 0.43
        t_ = (base[:, 0] * s - lo_) / (hi_x - lo_)
        m_ = len(base)
        prof_ = ss(t_, -0.05, 0.3) * (1 - 0.3 * ss(t_, 0.85, 1.02))
        out_ = np.stack(
            [s * (t_ - 0.35) * 0.6, np.full(m_, 0.25 if upper else -0.55), np.full(m_, 1.0)], 1
        )
        out_ /= np.linalg.norm(out_, axis=1, keepdims=True)
        b0 = base + np.array([0, 0.004 if upper else -0.004, 0.002])
        mid_ = b0 + out_ * (long * 0.5 * prof_)[:, None]
        tip = (
            b0
            + out_ * (long * prof_)[:, None]
            + np.array([0, 0.022 if upper else -0.004, 0]) * prof_[:, None]
        )
        vv = np.concatenate([b0, mid_, tip])
        q_ = np.array(
            [
                [i + j * m_, i + 1 + j * m_, i + 1 + (j + 1) * m_, i + (j + 1) * m_]
                for j in (0, 1)
                for i in range(m_ - 1)
            ]
        )
        uv = np.concatenate(
            [np.stack([np.clip(t_, 0, 1), np.full(m_, k)], 1) for k in (0.0, 0.5, 0.97)]
        )
        _, ni = near_.query(base)
        n_ = np.tile([0, 0.3, 0.95], (3 * m_, 1))
        sh_ = np.tile(Sh2[ni], (3, 1))
        if upper:
            sh_ = sh_ + np.concatenate(
                [
                    np.zeros((m_, 3)),
                    np.tile([0, -0.02, 0], (m_, 1)),
                    np.tile([0, -0.05, 0], (m_, 1)),
                ]
            )
        add(vv, n_, strip(TW - ST, ST, GAP)(uv), 1.0, q_, sh_, np.tile(Wd2[ni], (3, 1)))
# hair
hl = np.clip(light(hv, hn, 48, 4.0, 0.5), 0, 1)
add(
    hv, hn, strip(ST, HW, GAP)(hu), np.clip((0.25 + 0.9 * hl) * hshade * ht, 0, 1.6), hq, gloss=0.55
)
o = 0
out = {k: [] for k in "v n uv tint shut wide gloss".split()}
I = []
for p_ in parts:
    for k in out:
        out[k].append(p_[k])
    I.append(tri(p_["q"]) + o)
    o += len(p_["v"])
out = {k: np.concatenate(a) for k, a in out.items()}
I = np.concatenate(I)
I = I[(I[:, 0] != I[:, 1]) & (I[:, 1] != I[:, 2]) & (I[:, 0] != I[:, 2])]
print("verts", o, "tris", len(I))
np.savez(WORK + "/head.npz", i=I, **out)
at.save(WORK + "/head.png")
