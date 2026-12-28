"""The base body of MakeHuman (CC0), its targets, and smooth surfaces from its squares."""

import numpy as np, json, os

# Where the two packages were unpacked (see README.md), and where what is made on the way is kept.
SOURCE = os.environ.get("MAKEHUMAN", "/tmp/makehuman")
WORK = os.environ.get("WORK", "/tmp/diver-head")
os.makedirs(WORK, exist_ok=True)
c = WORK + "/base.npz"
if not os.path.exists(c):
    d = json.load(open(SOURCE + "/npm/package/public/data/models/human_full_size.json"))
    v = np.array(d["vertices"], float).reshape(-1, 3)
    uv = np.array(d["uvs"][0]).reshape(-1, 2)
    f = d["faces"]
    i = 0
    Q = []
    T = []
    M = []
    while i < len(f):
        t = f[i]
        i += 1
        n = 4 if t & 1 else 3
        q = f[i : i + n]
        i += n
        m = -1
        if t & 2:
            m = f[i]
            i += 1
        if t & 4:
            i += 1
        if t & 8:
            tt = f[i : i + n]
            i += n
        if t & 16:
            i += 1
        if t & 32:
            i += n
        if t & 64:
            i += 1
        if t & 128:
            i += n
        if n == 3:
            q = q + [q[2]]
            tt = tt + [tt[2]]
        Q.append(q)
        T.append(tt)
        M.append(m)
    np.savez(c, v=v, uv=uv, q=Q, t=T, m=M, names=[m["DbgName"] for m in d["materials"]])
b = np.load(c)
Z = np.load(SOURCE + "/pypi/makehuman/data/targets.npz")


def shape(ws):
    v = b["v"].copy()
    for k, w in ws.items():
        v[Z["targets/" + k + ".index"].astype(int)] += w * Z["targets/" + k + ".vector"] * 1e-3
    return v


def both(k, w):
    return {k.replace("/", "/l-", 1): w, k.replace("/", "/r-", 1): w}


def edges(q):
    n = len(q)
    e = np.stack([q, np.roll(q, -1, 1)], 2).reshape(-1, 2)
    e.sort(1)
    ee, inv = np.unique(e, axis=0, return_inverse=True)
    return ee, inv.reshape(n, 4)


def cc(v, q, smooth=True):
    """one step of Catmull-Clark on quads; smooth=False only splits (for uv)"""
    fp = v[q].mean(1)
    e, fe = edges(q)
    mid = v[e].mean(1)
    cnt = np.bincount(fe.ravel(), minlength=len(e))
    N = len(v)
    d = v.shape[1]
    if smooth:
        s = np.zeros((len(e), d))
        np.add.at(s, fe.ravel(), np.repeat(fp, 4, 0))
        ep = np.where((cnt == 2)[:, None], (v[e].sum(1) + s) / 4, mid)
        val = np.bincount(q.ravel(), minlength=N).astype(float)
        F = np.zeros((N, d))
        np.add.at(F, q.ravel(), np.repeat(fp, 4, 0))
        ev = np.bincount(e.ravel(), minlength=N).astype(float)
        R = np.zeros((N, d))
        np.add.at(R, e.ravel(), np.repeat(mid, 2, 0))
        val1 = np.maximum(val, 1)[:, None]
        ev1 = np.maximum(ev, 1)[:, None]
        vp = (F / val1 + 2 * R / ev1 + (ev1 - 3) * v) / ev1
        be = e[cnt == 1]
        bd = np.zeros(N, bool)
        bd[be.ravel()] = 1
        B = np.zeros((N, d))
        np.add.at(B, be.ravel(), v[be[:, ::-1]].reshape(-1, d))
        vp[bd] = (6 * v[bd] + B[bd]) / 8
        vp[val == 0] = v[val == 0]
    else:
        ep = mid
        vp = v
    a = len(v)
    c = a + len(e)
    nq = []
    for k in range(4):
        nq.append(np.stack([q[:, k], a + fe[:, k], c + np.arange(len(q)), a + fe[:, k - 1]], 1))
    return np.concatenate([vp, ep, fp]), np.stack(nq, 1).reshape(-1, 4)


def normals(v, q):
    n = np.cross(v[q[:, 2]] - v[q[:, 0]], v[q[:, 3]] - v[q[:, 1]])
    o = np.zeros_like(v)
    for k in range(4):
        np.add.at(o, q[:, k], n)
    return o / np.maximum(np.linalg.norm(o, axis=1, keepdims=True), 1e-12)


def compact(v, q):
    u, i = np.unique(q, return_inverse=True)
    return v[u], i.reshape(q.shape), u
