"""Snow gear cut from the body surface: shells, hems, collars, headwear and goggles."""
import numpy as np
from body import *


def normals(P, T):
    n = np.zeros_like(P)
    a, b, c = P[T[:, 0]], P[T[:, 1]], P[T[:, 2]]
    fn = np.cross(b - a, c - a)
    for k in range(3): np.add.at(n, T[:, k], fn)
    return n / np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-9)


def tri(F): return np.concatenate([F[:, [0, 1, 2]], F[:, [0, 2, 3]]])


def smooth(P, F, n, k=0.5, fixed=None):
    e = np.concatenate([F[:, [i, (i + 1) % 4]] for i in range(4)]); e = np.concatenate([e, e[:, ::-1]])
    deg = np.bincount(e[:, 0], minlength=len(P)).astype(float)[:, None]; deg[deg == 0] = 1
    for _ in range(n):
        s = np.zeros_like(P); np.add.at(s, e[:, 0], P[e[:, 1]])
        Q = np.where(deg > 0, P + k * (s / deg - P), P)
        if fixed is not None: Q[fixed] = P[fixed]
        P = Q
    return P


def loops(F):
    """Boundary loops of a quad patch, in face winding order."""
    seen = {}
    for f in F:
        for i in range(4):
            a, b = f[i], f[(i + 1) % 4]
            if a == b: continue
            if (b, a) in seen: del seen[(b, a)]
            else: seen[(a, b)] = 1
    nxt = {a: b for a, b in seen}
    out = []
    while nxt:
        a = next(iter(nxt)); loop = [a]; b = nxt.pop(a)
        while b != a and b in nxt: loop.append(b); b = nxt.pop(b)
        out.append(np.array(loop))
    return sorted(out, key=len, reverse=True)


class Mesh:
    """Triangles with their own uv per corner; vertices are split when written out."""
    def __init__(self): self.P, self.W, self.T, self.UV, self.N, self.count = [], [], [], [], [], 0
    def add(self, P, W_, T, UV, flip=False):
        """UV is per triangle corner: (t, 3, 2)."""
        T = np.asarray(T); UV = np.asarray(UV)
        if flip: T, UV = T[:, ::-1], UV[:, ::-1]
        self.P.append(P); self.W.append(W_); self.T.append(T + self.count); self.UV.append(UV); self.N.append(normals(P, T))
        self.count += len(P)
    def done(self):
        P, w, T, UV, N = (np.concatenate(x) for x in (self.P, self.W, self.T, self.UV, self.N))
        key = np.concatenate([T.reshape(-1, 1), np.round(UV.reshape(-1, 2) * 8192)], 1)
        u, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True)
        i = T.reshape(-1)[first]
        return P[i], N[i], UV.reshape(-1, 2)[first], w[i], inv.reshape(-1, 3)


def grid_tris(rows, cols, wrap):
    t = []
    for r in range(rows - 1):
        for c in range(cols if wrap else cols - 1):
            a, b = r * cols + c, r * cols + (c + 1) % cols
            t += [[a, b, a + cols], [b, b + cols, a + cols]]
    return np.array(t)


def grid_uv(rows, cols, wrap, box, vs=None):
    u0, v0, u1, v1 = box; out = []
    n = cols if wrap else cols - 1
    vs = np.linspace(0, 1, rows) if vs is None else vs
    f = lambda r, c: [u0 + (u1 - u0) * c / n, v0 + (v1 - v0) * vs[r]]
    for r in range(rows - 1):
        for c in range(n):
            a, b, d, e = f(r, c), f(r, c + 1), f(r + 1, c), f(r + 1, c + 1)
            out += [[a, b, d], [b, e, d]]
    return np.array(out)


# where each piece lives in the outfit texture (u right, v down, 0..1)
BODY_BOX = 0.75          # the body's own uv layout fills the top of the sheet
HEM = (0.005, 0.765, 0.495, 0.825)
HOOD = (0.505, 0.765, 0.745, 0.99)
HAT = (0.005, 0.835, 0.495, 0.99)
STRAP = (0.755, 0.765, 0.995, 0.805)
LENS = (0.755, 0.815, 0.995, 0.925)
FLAT = (0.755, 0.935, 0.87, 0.99)
TURN = (0.88, 0.935, 0.995, 0.99)
BOOT = (0.03, 0.655, 0.475, 0.747)
def body_uv(vt): return np.stack([vt[..., 0] / 0.77, (1 - vt[..., 1]) * BODY_BOX], -1)


class Rider:
    def __init__(self, spec):
        self.spec = spec
        V = self.V = shape(spec)
        self.N = normals(V, tri(FV))
        J = self.J = {n: joint(V, n) for n in SKEL['bones']}
        self.arm = {s: (J[f'upperarm01.{s}'], J[f'lowerarm01.{s}'], J[f'wrist.{s}']) for s in 'LR'}
        self.leg = {s: (J[f'upperleg01.{s}'], J[f'lowerleg01.{s}'], J[f'foot.{s}']) for s in 'LR'}
        self.outfit = Mesh(); self.skin = Mesh(); self.hair = Mesh()
        self.crotch = V[FV[np.where((np.abs(V[FV][:, :, 0]) < 0.01).all(1))[0]]][..., 1]
        # s runs 0 at the shoulder, 1 at the elbow, 2 at the wrist
        self.s = np.full(len(V), -1.0)
        for S in 'LR':
            a, b, c = self.arm[S]; w = W[:, [B['uarm' + S], B['farm' + S], B['hand' + S]]].sum(1)
            t1 = (V - a) @ (b - a) / ((b - a) @ (b - a)); t2 = (V - b) @ (c - b) / ((c - b) @ (c - b))
            t = np.where(t1 < 1, t1, 1 + np.maximum(t2, 0)); self.s = np.where(w > 0.5, t, self.s)
        self.handw = W[:, B['handL']] + W[:, B['handR']]
        self.armw = self.handw + sum(W[:, B[n]] for n in ('uarmL', 'farmL', 'uarmR', 'farmR'))
        self.neckw = W[:, B['neck']] + W[:, B['head']]

    def shell(self, pick, offset, iters, least, wsmooth=6, sag=0):
        """Offset body faces outwards and relax them into cloth. Returns the local patch."""
        F0 = np.where(pick[FV].all(1))[0]
        # the largest connected piece only
        ids, inv = np.unique(FV[F0], return_inverse=True); F = inv.reshape(-1, 4)
        P0 = self.V[ids]; N0 = self.N[ids]
        off = offset(ids) if callable(offset) else np.full(len(ids), offset)
        P = smooth(P0 + N0 * off[:, None], F, iters)
        for _ in range(3):
            need = np.maximum(least - ((P - P0) * N0).sum(1), 0)
            P = smooth(P + N0 * need[:, None], F, 1, 0.4)
        ring = loops(F)
        for L in ring:                                  # a cut edge is a clean curve
            q = P[L]
            for _ in range(24): q = 0.5 * q + 0.25 * (np.roll(q, 1, 0) + np.roll(q, -1, 0))
            P[L] = q
        w = smooth(W[ids].copy(), F, wsmooth)
        return dict(ids=ids, F=F, P=P, w=w, F0=F0, loops=ring)

    def put(self, sh):
        uv = body_uv(BASE_VT[FT[sh['F0']]])
        self.outfit.add(sh['P'], sh['w'], tri(sh['F']), np.concatenate([uv[:, [0, 1, 2]], uv[:, [0, 2, 3]]]))

    def extrude(self, sh, L, steps, box=None, rim=0.012, ramp=None):
        """Continue a patch edge along steps [(offset vector fn, ...)], then turn it inside."""
        P, w = sh['P'][L], sh['w'][L]
        c = P.mean(0); rows = [P]; ws = [w]
        for i, fn in enumerate(steps): rows.append(fn(P, c)); ws.append(ramp((i + 1) / len(steps)) if ramp else w)
        last = rows[-1]; inward = c - last; inward -= 0
        w = ws[-1]; rows.append(last + inward / np.linalg.norm(inward, axis=1, keepdims=True) * rim); ws.append(w)
        rows.append(rows[-1] + (P.mean(0) - last.mean(0)) * 0.6 + (P - last) * 0.0 + inward * 0.05); ws.append(w)
        n = len(L); R = np.concatenate(rows)
        t = grid_tris(len(rows), n, True)
        k = np.linspace(0, 1, len(rows))
        uv = grid_uv(len(rows), n, True, box or FLAT, k)
        a, b, d = R[t[0]]
        out = R[t].mean(1) - c
        flip = (np.cross(R[t[:, 1]] - R[t[:, 0]], R[t[:, 2]] - R[t[:, 0]])[:n * 2] * out[:n * 2]).sum() < 0
        self.outfit.add(R, np.concatenate(ws), t, uv, flip)
        return R

    # ---------------------------------------------------------------- the pieces
    def jacket(self):
        V, sp = self.V, self.spec['jacket']; J = self.J
        hip = J['upperleg01.L'][1]
        hem = hip + 0.035
        top = J['neck02'][1] + 0.012
        puff = sp.get('puff', 0)
        pick = (V[:, 1] > hem) & (self.handw < 0.6) & (self.s < 1.97) & ((V[:, 1] < top) | (self.armw > 0.3)) & (W[:, B['head']] < 0.55)
        base = sp.get('loose', 0.026)
        def off(i):
            o = np.full(len(i), base + puff * 0.022)
            o = np.where(self.s[i] > 0, base * 0.85 + puff * 0.02, o)
            o = np.where(self.s[i] > 1.7, 0.019 + puff * 0.008, o)
            o = np.where(self.neckw[i] > 0.5, 0.024, o)
            low = np.clip((hem + 0.2 - V[i, 1]) / 0.2, 0, 1) * (self.s[i] < 0)
            return o + low * 0.012
        sh = self.shell(pick, off, 14, 0.012)
        if puff:                                       # down baffles
            P0 = sh['P']; n = normals(P0, tri(sh['F'])); i = sh['ids']
            c = np.where(self.s[i] > 0.12, self.s[i] * 0.30, V[i, 1])
            wave = np.abs(np.sin(np.pi * c / 0.075)) ** 0.6
            sh['P'] = P0 + n * ((wave - 0.6) * 0.013 * puff * (self.neckw[i] < 0.4))[:, None]
        # the skirt of the jacket hangs clear of the hips
        P = sh['P']; around = V[(V[:, 1] > hem - 0.14) & (V[:, 1] < hem + 0.06) & (self.armw < 0.3)][:, [0, 2]]; mid = around.mean(0)
        d = P[:, [0, 2]] - mid; r = np.linalg.norm(d, axis=1); u = d / r[:, None]
        clear = np.array([((around - mid) @ q).max() for q in u]) + 0.036
        t = np.clip((hem + 0.36 - P[:, 1]) / 0.34, 0, 1); t = t ** 0.8 * (self.s[sh['ids']] < 0)
        P[:, [0, 2]] = mid + u * (r + np.maximum(clear - r, 0) * t)[:, None]
        for L in sh['loops']:
            c = P[L].mean(0)
            if abs(c[0]) < 0.05 and c[1] < hip + 0.2: P[L, 1] = hem - 0.004
        self.put(sh)
        length = sp.get('length', 0.1)
        for L in sh['loops']:
            c = sh['P'][L].mean(0)
            if len(L) < 12: continue
            if abs(c[0]) < 0.05 and c[1] < hip + 0.2:   # hem, hanging free of the legs
                q = sh['P'][L]; w0 = sh['w'][L]; side = 1 / (1 + np.exp(-q[:, 0] / 0.03)); front = 1 / (1 + np.exp(-(q[:, 2] - mid[1]) / 0.03))
                def ramp(k):                             # the front lifts with the thighs, the back stays with the hips
                    w = np.zeros((len(L), len(BONES))); g = (0.22 + 0.33 * front) * (0.4 + 0.6 * k)
                    w[:, B['thighL']] = g * side; w[:, B['thighR']] = g * (1 - side); w[:, B['pelvis']] = 1 - g
                    return w0 * (1 - min(1, k * 2)) + w * min(1, k * 2)
                flare = sp.get('flare', 0.10)
                def step(k): return lambda P, c: P + np.stack([(P[:, 0] - c[0]) * flare * k, np.full(len(P), -length * k), (P[:, 2] - c[2]) * flare * k], 1)
                self.extrude(sh, L, [step(k) for k in (0.25, 0.5, 0.75, 1)], HEM, 0.014, ramp)
            elif c[1] > J['neck01'][1] - 0.02 and abs(c[0]) < 0.05:
                self.collar = sh['P'][L]
                self.extrude(sh, L, [lambda P, c: P * [1, 0.5, 1] + [0, c[1] * 0.5 + 0.018, 0] + (P - c) * [0.03, 0, 0.03], lambda P, c: P * [1, 0.3, 1] + [0, c[1] * 0.7 + 0.036, 0] + (P - c) * [0.09, 0, 0.09]], None, 0.009)
            else:                                        # cuffs
                S = 'L' if c[0] > 0 else 'R'; d = self.arm[S][2] - self.arm[S][1]; d = d / np.linalg.norm(d)
                self.extrude(sh, L, [lambda P, c: P + d * 0.016], None, 0.010)
        if sp.get('hood', True): self.hood(sh)

    def hood(self, sh):
        """A hood lying folded on the shoulders behind the neck."""
        J = self.J; c = J['neck01'] + [0, 0.012, 0.0]
        R, r = 0.098, 0.05
        cols, rows = 25, 10; P = []
        for i in range(rows):
            b = 2 * np.pi * i / (rows - 1)
            for j in range(cols):
                a = np.pi * (1.06 * (j / (cols - 1)) - 0.03)              # left shoulder, round the back, right shoulder
                back = max(np.sin(a), 0); fat = r * (0.04 + 0.96 * back ** 0.75)
                rr = R + fat * 0.9 * np.cos(b) * (0.8 + 0.5 * back)
                P.append(c + [np.cos(a) * rr, 0.004 - back * 0.006 + fat * np.sin(b) * 1.05 + (0.012 * np.cos(b) * back), -back * rr * 1.02 - 0.002])
        P = np.array(P); w = np.zeros((len(P), len(BONES))); w[:, B['chest']] = 1
        t = grid_tris(rows, cols, False); uv = grid_uv(rows, cols, False, HOOD)
        n = np.cross(P[t[:, 1]] - P[t[:, 0]], P[t[:, 2]] - P[t[:, 0]]); mid = P[t].mean(1)
        ring = c + np.stack([(mid - c)[:, 0], 0 * mid[:, 0], (mid - c)[:, 2]], 1) / np.linalg.norm((mid - c)[:, [0, 2]], axis=1, keepdims=True) * R
        self.outfit.add(P, w, t, uv, (n * (mid - ring)).sum() < 0)

    def pants(self):
        V, J = self.V, self.J; sp = self.spec['pants']
        hip = J['upperleg01.L'][1]; ankle = J['foot.L'][1]
        pick = (V[:, 1] < hip + 0.10) & (V[:, 1] > ankle + 0.065) & (self.armw < 0.3)
        loose = sp.get('loose', 0.031)
        def off(i):
            y = V[i, 1]; knee = J['lowerleg01.L'][1]
            k = np.clip((hip - y) / (hip - ankle), 0, 1)
            return loose * (0.45 + 0.75 * np.clip(k * 3, 0, 1)) + np.clip((knee - y) / (knee - ankle), 0, 1) * sp.get('flare', 0.016)
        sh = self.shell(pick, off, 10, 0.011)
        P = sh['P']                                         # and fall over the boots
        for S in 'LR':
            m = (P[:, 0] > 0) == (S == 'L'); c = J[f'foot.{S}'][[0, 2]] + [0, 0.006]; d = P[:, [0, 2]] - c; r = np.linalg.norm(d, axis=1)
            t = np.clip((ankle + 0.27 - P[:, 1]) / 0.10, 0, 1) * m
            P[:, [0, 2]] += d / r[:, None] * (np.maximum(0.090 - r, 0) * t)[:, None]
        self.put(sh)
        for L in sh['loops']:
            c = sh['P'][L].mean(0)
            if c[1] < hip - 0.2 and len(L) > 8:
                self.extrude(sh, L, [lambda P, c: P * [1, 0, 1] + [0, ankle + 0.045, 0] + (P - c) * [0.04, 0, 0.04]], TURN, 0.012)

    def boots(self):
        """Lofted from flat slices: heel, instep, toe box and a stiff shaft."""
        J = self.J; self.sole = -0.016; ease = lambda x: (lambda t: t * t * (3 - 2 * t))(np.clip(x, 0, 1))
        for S in 'LR':
            o = J[f'foot.{S}'] * [1, 0, 1]; f = J[f'toe3-1.{S}'] * [1, 0, 1] - o; reach = np.linalg.norm(f) + 0.078; f = f / np.linalg.norm(f); x = np.cross([0, 1, 0], f)
            top = J[f'foot.{S}'][1] + 0.16; cols = 28; P, w = [], []
            ys = [self.sole, self.sole, 0.0, 0.010, 0.012, 0.030, 0.046, 0.060, 0.074, 0.088, 0.104, 0.124, 0.150, 0.185, top, top]
            for i, y in enumerate(ys):
                k = ease((y - 0.034) / 0.085)
                toe = reach * (1 - k) + 0.066 * k - 0.012 * ease((0.02 - y) / 0.03); heel = -0.080 + 0.016 * ease((y - 0.02) / 0.10)
                hw = 0.049 + 0.006 * (y < 0.011) + 0.006 * ease((y - 0.09) / 0.06)
                sc = 0.05 if i == 0 else 0.86 if i == len(ys) - 1 else 1.0
                for j in range(cols):
                    a = -np.pi + 2 * np.pi * j / cols; c, q = np.cos(a), np.sin(a); e = 2 / 2.7
                    lz, lx = np.sign(c) * abs(c) ** e, np.sign(q) * abs(q) ** e
                    mid = (toe + heel) / 2; z = mid + lz * (toe - heel) / 2 * sc; wide = 1 - 0.13 * ease(-lz) * (1 - k)
                    P.append(o + f * z + x * lx * hw * wide * sc + [0, y - (0.02 if i == len(ys) - 1 else 0), 0])
                    b = np.zeros(len(BONES)); t = ease((y - 0.09) / 0.09); b[B['foot' + S]] = 1 - t; b[B['shin' + S]] = t; w.append(b)
            P = np.array(P); t = grid_tris(len(ys), cols, True); n = np.cross(P[t[:, 1]] - P[t[:, 0]], P[t[:, 2]] - P[t[:, 0]]); m = (P[t].mean(1) - o - f * 0.03) * [1, 0, 1]
            self.outfit.add(P, np.array(w), t, grid_uv(len(ys), cols, True, BOOT), (n * m).sum() < 0)

    def gloves(self):
        V = self.V
        pick = (self.handw > 0.25) | (self.s > 1.8)
        sh = self.shell(pick, 0.0065, 3, 0.004, 2)
        self.put(sh)

    def head(self):
        """Face, ears and neck keep their real skin."""
        V, J = self.V, self.J
        uv = BASE_VT[FT]; img = 1 - uv[..., 1]
        isl = (uv[..., 0] > 0.638).all(1) & (img > 0.17).all(1) & (img < 0.87).all(1)
        isl &= (V[FV][..., 1] > J['neck01'][1] - 0.05).all(1)
        self.skin_f = np.where(isl)[0]
        ids, inv = np.unique(FV[isl], return_inverse=True); F = inv.reshape(-1, 4)
        u = self.skin_uv(uv[isl])
        self.skin.add(V[ids], W[ids], tri(F), np.concatenate([u[:, [0, 1, 2]], u[:, [0, 2, 3]]]))
        # the sides and back of the neck belong to the body's chart: plain skin tone
        nape = ~isl & (self.neckw[FV] > 0.25).all(1) & (V[FV][..., 1] > J['neck01'][1] - 0.05).all(1) & (V[FV][..., 1] < J['eye.L'][1]).all(1)
        ids, inv = np.unique(FV[nape], return_inverse=True); F = tri(inv.reshape(-1, 4))
        self.skin.add(V[ids], W[ids], F, np.full((len(F), 3, 2), [0.78, 0.72]) + np.array([[0, 0], [.004, 0], [0, .004]]))
        P, vt, T, TT, w = fit(f'{ASSETS}/eyes/low-poly/low-poly.mhclo', V)
        w = np.zeros((len(P), len(BONES))); w[:, B['head']] = 1
        e = vt[TT]
        self.skin.add(P, w, T, np.stack([0.565 + e[..., 0] * 0.425, 0.01 + (1 - e[..., 1]) * 0.425], -1))
        self.eye = P

    CROP = (1306 / 2048, 372 / 2048, 742 / 2048, 1376 / 2048)
    def skin_uv(self, uv):
        x, y, w, h = self.CROP
        return np.stack([(uv[..., 0] - x) / w * 0.5525, (1 - uv[..., 1] - y) / h], -1)

    # ---- things worn on the head share one radius field, so they always fit
    def skull(self, P):
        J = self.J; V = self.V
        self.c = np.array([0, J['eye.L'][1] + 0.022, J['head'][2] + 0.012])
        pts = P - self.c
        def R(d):
            q = pts @ d.T                                  # support in each direction
            return q.max(0)
        return R

    def cap(self, R, rim, gap, rows=15, cols=36, box=HAT, bump=None):
        """rim(az) -> height of the lower edge; az 0 is the front."""
        az = np.linspace(-np.pi, np.pi, cols, endpoint=False); P = []
        ths = np.linspace(0.02, 2.4, 160)
        rowsP = [[] for _ in range(rows + 2)]
        def tuck(p):                                   # below the brow it closes in on the head
            k = 1 - np.clip(self.c[1] + 0.02 - p[:, 1], 0, 0.1) * 1.5
            return self.c + (p - self.c) * np.stack([k, np.ones(len(p)), k], 1)
        for a in az:
            d = np.stack([np.sin(ths) * np.sin(a), np.cos(ths), np.sin(ths) * np.cos(a)], 1)
            p = tuck(self.c + d * (R(d) + gap)[:, None])
            stop = np.argmax(p[:, 1] < rim(a)) or len(ths) - 1
            for r in range(rows):
                t = np.interp(r / (rows - 1), [0, 1], [ths[0], ths[stop]])
                dd = np.array([[np.sin(t) * np.sin(a), np.cos(t), np.sin(t) * np.cos(a)]])
                g = gap + (bump(a, r / (rows - 1)) if bump else 0)
                rowsP[r].append(tuck(self.c + dd * (R(dd)[0] + g))[0])
            e = rowsP[rows - 1][-1]; inn = self.c - e; inn[1] = 0; inn /= np.linalg.norm(inn)
            rowsP[rows].append(e + inn * (gap * 0.8 + 0.004)); rowsP[rows + 1].append(e + inn * (gap * 0.8 + 0.006) + [0, 0.03, 0])
        P = np.array(sum(rowsP, [])); w = np.zeros((len(P), len(BONES))); w[:, B['head']] = 1
        t = grid_tris(rows + 2, cols, True)
        v = np.concatenate([np.linspace(0, 0.97, rows), [0.985, 1.0]])
        self.outfit.add(P, w, t, grid_uv(rows + 2, cols, True, box, v), self._out(P, t))
        return P[:rows * cols]

    def _out(self, P, t):
        n = np.cross(P[t[:, 1]] - P[t[:, 0]], P[t[:, 2]] - P[t[:, 0]])
        return (n * (P[t].mean(1) - self.c)).sum() < 0

    def ball(self, at, r, box=FLAT, rough=0.0):
        rows, cols = 9, 14; rng = np.random.default_rng(3); P = []
        for i in range(rows):
            for j in range(cols):
                a, b = np.pi * i / (rows - 1), 2 * np.pi * j / cols
                P.append(at + r * (1 + rough * rng.uniform(-1, 1)) * np.array([np.sin(a) * np.cos(b), np.cos(a), np.sin(a) * np.sin(b)]))
        P = np.array(P); w = np.zeros((len(P), len(BONES))); w[:, B['head']] = 1; t = grid_tris(rows, cols, True)
        n = np.cross(P[t[:, 1]] - P[t[:, 0]], P[t[:, 2]] - P[t[:, 0]])
        self.outfit.add(P, w, t, grid_uv(rows, cols, True, box), (n * (P[t].mean(1) - at)).sum() < 0)

    def goggles(self, R, y0, gap):
        """Pushed up above the brow, so the face stays visible."""
        def on(a, y, g):
            th = np.linspace(0.05, 2.2, 90); d = np.stack([np.sin(th) * np.sin(a), np.cos(th), np.sin(th) * np.cos(a)], 1)
            p = self.c + d * (R(d) + g)[:, None]; i = np.argmin(abs(p[:, 1] - y)); return p[i]
        head = np.zeros(len(BONES)); head[B['head']] = 1
        # strap
        cols = 40; rows = [(0.012, 0.001), (0.012, 0.004), (0.045, 0.004), (0.045, 0.001)]
        P = np.array([on(a, y0 + h - 0.010 * (1 - np.cos(a)) / 2, gap + g) for h, g in rows for a in np.linspace(-np.pi, np.pi, cols, endpoint=False)])
        t = grid_tris(4, cols, True); self.outfit.add(P, np.tile(head, (len(P), 1)), t, grid_uv(4, cols, True, STRAP), self._out(P, t))
        # frame and lens: one bulging visor
        cols, rows = 25, 9; P = []
        for i in range(rows):
            for j in range(cols):
                u, v = 2 * j / (cols - 1) - 1, 2 * i / (rows - 1) - 1
                edge = max(abs(u) ** 3, abs(v) ** 3)
                nose = 0.016 * np.exp(-(u / 0.16) ** 2) * (v > 0.3) * v
                y = y0 + 0.030 - v * 0.038 * (1 - 0.18 * abs(u) ** 3) + nose
                g = gap + (0.004 if edge > 0.99 else 0.022 if edge > 0.40 else 0.026) + 0.004 * (1 - u * u)
                P.append(on(u * 0.98, y, g))
        P = np.array(P); t = grid_tris(rows, cols, False)
        self.outfit.add(P, np.tile(head, (len(P), 1)), t, grid_uv(rows, cols, False, LENS), self._out(P, t))

    def hairdo(self):
        V, sp, J = self.V, self.spec, self.J
        P, vt, T, TT, w = fit(f'{ASSETS}/hair/{sp["hair"]}/{sp["hair"]}.mhclo', V)
        shoulder = J['neck01'][1]
        k = np.clip((P[:, 1] - shoulder + 0.02) / 0.10, 0, 1)[:, None]
        w = w * (1 - k); w[:, B['head']] += k[:, 0]; w /= w.sum(1, keepdims=True)
        return P, vt, T, TT, w

    def dress(self):
        sp = self.spec; J = self.J; V = self.V
        self.jacket(); self.pants(); self.boots(); self.gloves(); self.head()
        P, vt, T, TT, w = self.hairdo()
        if sp.get('volume'):
            c = np.array([0, J['eye.L'][1] + 0.02, J['head'][2] + 0.005]); d = P - c; k = np.clip((d[:, 1] - 0.4 * d[:, 2] + 0.05) / 0.07, 0, 1) * np.clip((0.085 - d[:, 2]) / 0.05, 0, 1)
            P = c + d * (1 + sp['volume'] * k)[:, None]
        scalp = V[np.unique(FV[self.skin_f])]; scalp = scalp[W[np.unique(FV[self.skin_f]), B['head']] > 0.9]
        brow, ear = J['eye.L'][1] + 0.052, J['eye.L'][1] - 0.02
        near = scalp[np.abs(scalp[:, 0]) < np.percentile(np.abs(scalp[:, 0]), 97)]
        kind = sp['hat']
        up = lambda q: q[(q[:, 1] > brow - 0.03) & (q[:, 2] > scalp[:, 2].min() - 0.012)]
        if kind == 'none':
            R = self.skull(near if sp.get('volume') else np.concatenate([near, up(P)[::3]])); self.goggles(R, brow - 0.002, 0.012 if sp.get('volume') else 0.002)
        elif kind == 'band':
            R = self.skull(near if sp.get('volume') else np.concatenate([near, up(P)[::3]])); self.goggles(R, brow - 0.002, 0.012 if sp.get('volume') else 0.002)
        else:
            helmet = kind == 'helmet'
            R = self.skull(near); gap = 0.024 if helmet else 0.013
            def rim(a):
                c = np.cos(a); k = abs(c) ** (0.7 if c > 0 else 1.0)
                return (ear - (0.022 if helmet else -0.030)) * (1 - k) + k * ((brow + (0.004 if helmet else -0.004)) if c > 0 else ear - (0.02 if helmet else 0.025))
            if helmet: bump = lambda a, v: 0.0035 * np.cos(a * 2) ** 2 + 0.004 * (v < 0.8) * (abs(np.sin(a * 3)) > 0.5)
            else: bump = lambda a, v: (0.006 * (v > 0.74)) + 0.010 * max(0, 0.35 - v) * 2
            self.cap(R, rim, gap, bump=bump)
            if kind == 'pom': self.ball(self.c + [0, R(np.array([[0, 1.0, 0]]))[0] + 0.045, -0.01], 0.036, rough=0.12)
            self.goggles(R, brow + (0.022 if helmet else 0.020), gap + 0.007)
            # hair under a hat lies flat inside it
            d = P - self.c; r = np.linalg.norm(d, axis=1); dn = d / r[:, None]; lim = np.concatenate([R(x) for x in np.array_split(dn, 20)]) + gap - 0.009
            az = np.arctan2(d[:, 0], d[:, 2]); over = P[:, 1] - np.array([rim(a) for a in az])
            k = np.clip((over + 0.035) / 0.035, 0, 1); cut = np.minimum(r, lim); P = self.c + dn * (r + (cut - r) * k)[:, None]
        self.hair.add(P, w, T, np.stack([vt[TT][..., 0], (1 - vt[TT][..., 1]) * 0.8], -1))
        self.hairP = P
        head = np.zeros(len(BONES)); head[B['head']] = 1
        for kind, name, box in (('eyebrows', sp['brows'], (0, 0.8, 0.5, 0.2)), ('eyelashes', sp.get('lashes', 'eyelashes02'), (0.5, 0.8, 0.5, 0.2))):
            Q, vt, T, TT, w = fit(f'{ASSETS}/{kind}/{name}/{name}.mhclo', V)
            u = vt[TT]
            self.hair.add(Q, np.tile(head, (len(Q), 1)), T, np.stack([box[0] + u[..., 0] * box[2], box[1] + (1 - u[..., 1]) * box[3]], -1))
        return self

    def rig(self):
        J = self.J; o = {}
        o['hips'] = (J['upperleg01.L'] + J['upperleg01.R']) / 2
        o['spine'] = J['spine04']; o['chest'] = J['spine02']; o['neck'] = J['neck01']; o['head'] = J['head']
        for S in 'LR':
            o['uarm' + S], o['farm' + S], o['hand' + S] = self.arm[S]
            o['thigh' + S], o['shin' + S], o['foot' + S] = self.leg[S]
            o['grip' + S] = J[f'finger3-1.{S}']; o['toe' + S] = J[f'toe3-1.{S}']
        o['collar'] = self.collar.mean(0); o['sole'] = np.array([0, self.sole, 0])
        return {k: [round(float(x), 5) for x in v] for k, v in o.items()}
