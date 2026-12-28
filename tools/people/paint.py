"""Bakes each rider's skin, outfit and hair textures from where the texels sit on the body."""
import glob
import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter
from wear import *

SIZE = 1024
srgb = lambda h: np.array([(h >> 16) & 255, (h >> 8) & 255, h & 255]) / 255
mix = lambda a, b, k: a + (b - a) * (k[..., None] if np.ndim(k) else k)
def step(x, a, b): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def line(x, at, half, soft=0.0012): return 1 - step(np.abs(x - at), half, half + soft)


def noise(p, f, seed=0):
    """Value noise over 3D points."""
    q = p * f; i = np.floor(q).astype(np.int64); t = q - i; t = t * t * (3 - 2 * t); out = 0
    for dx in (0, 1):
        for dy in (0, 1):
            for dz in (0, 1):
                h = (i[..., 0] + dx) * 374761393 + (i[..., 1] + dy) * 668265263 + (i[..., 2] + dz) * 2147483647 + seed * 974711
                h = (h ^ (h >> 13)) * 1274126177; h = ((h ^ (h >> 16)) & 0xffff) / 65535.0
                out = out + h * np.where(dx, t[..., 0], 1 - t[..., 0]) * np.where(dy, t[..., 1], 1 - t[..., 1]) * np.where(dz, t[..., 2], 1 - t[..., 2])
    return out


def bake(UV, T, attrs, w, h):
    """Rasterise per-vertex attributes into uv space, then bleed past the edges."""
    out = np.zeros((h, w, attrs.shape[1])); hit = np.zeros((h, w), bool)
    px = UV * [w, h] - 0.5
    for t in T:
        a, b, c = px[t]; lo = np.floor(np.minimum(np.minimum(a, b), c)).astype(int); hi = np.ceil(np.maximum(np.maximum(a, b), c)).astype(int)
        x0, y0 = max(lo[0], 0), max(lo[1], 0); x1, y1 = min(hi[0], w - 1), min(hi[1], h - 1)
        if x1 < x0 or y1 < y0: continue
        d = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1])
        if abs(d) < 1e-9: continue
        X, Y = np.meshgrid(np.arange(x0, x1 + 1), np.arange(y0, y1 + 1))
        u = ((X - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (Y - a[1])) / d
        v = ((b[0] - a[0]) * (Y - a[1]) - (X - a[0]) * (b[1] - a[1])) / d
        m = (u >= -0.02) & (v >= -0.02) & (u + v <= 1.02)
        A = attrs[t]
        out[Y[m], X[m]] = A[0] + (A[1] - A[0]) * u[m][:, None] + (A[2] - A[0]) * v[m][:, None]; hit[Y[m], X[m]] = True
    return out, hit


def bleed(img, hit, n=10):
    img = img.copy(); hit = hit.copy()
    for _ in range(n):
        acc = np.zeros_like(img); cnt = np.zeros(hit.shape)
        for dy, dx in ((0, 1), (0, -1), (1, 0), (-1, 0)):
            s = np.roll(hit, (dy, dx), (0, 1)); acc += np.roll(img, (dy, dx), (0, 1)) * s[..., None]; cnt += s
        new = ~hit & (cnt > 0); img[new] = acc[new] / cnt[new][:, None]; hit |= new
    img[~hit] = img[hit].mean(0)
    return img


def wrinkles(p, s, y_hip, y_knee, y_ankle):
    """Cloth folds: tight across the elbows, knees, waist and ankles, long and loose elsewhere."""
    q = p + 0.03 * np.stack([noise(p, 9, k) - 0.5 for k in range(3)], -1)
    arm = s > 0.05
    along = np.where(arm, s * 0.29, p[..., 1])
    round_ = np.where(arm, p[..., 2] * 1.0, p[..., 0] + p[..., 2] * 0.6)
    ridge = lambda f, sl, k: 1 - np.abs(2 * noise(np.stack([round_ * f * 0.28, (along + round_ * sl) * f, 0 * along + k + 0.03 * f * q[..., 2]], -1), 1.0, k) - 1)
    folds = ridge(34, 0.45, 3) ** 3 * 0.6 + ridge(21, -0.6, 5) ** 3 * 0.8
    amt = np.where(arm, 0.35 + np.exp(-((s - 1) / 0.28) ** 2) + 0.8 * np.exp(-((s - 1.95) / 0.22) ** 2),
                   0.28 + 0.5 * np.exp(-((p[..., 1] - y_hip - 0.12) / 0.09) ** 2) + 0.9 * np.exp(-((p[..., 1] - y_knee) / 0.09) ** 2) + 0.9 * np.exp(-((p[..., 1] - y_ankle - 0.07) / 0.08) ** 2))
    return folds * amt + 0.25 * noise(p, 14, 8)


def outfit(r, UV, T, P, N, w):
    sp = r.spec; W_, H_ = SIZE, SIZE
    J = r.J
    Sarm = np.full(len(P), 0.0)
    for S in 'LR':
        a, b, c = r.arm[S]; k = w[:, [B['uarm' + S], B['farm' + S], B['hand' + S]]].sum(1)
        t1 = (P - a) @ (b - a) / ((b - a) @ (b - a)); t2 = (P - b) @ (c - b) / ((c - b) @ (c - b))
        t = np.where(t1 < 1, t1, 1 + np.maximum(t2, 0)); Sarm = np.where(k > 0.5, np.maximum(t, 0), Sarm)
    hand = w[:, B['handL']] + w[:, B['handR']]; foot = w[:, B['footL']] + w[:, B['footR']]
    A, hit = bake(UV, T, np.concatenate([P, N, Sarm[:, None], hand[:, None], foot[:, None], w[:, [B['neck']]]], 1), W_, H_)
    p, n, s, hand, foot, neck = A[..., :3], A[..., 3:6], A[..., 6], A[..., 7], A[..., 8], A[..., 9]
    x, y, z = p[..., 0], p[..., 1], p[..., 2]
    vv, uu = np.mgrid[0:H_, 0:W_]; uu = (uu + .5) / W_; vv = (vv + .5) / H_
    box = lambda b: ((uu >= b[0] - .004) & (uu < b[2] + .004) & (vv >= b[1] - .004) & (vv < b[3] + .004), (uu - b[0]) / (b[2] - b[0]), (vv - b[1]) / (b[3] - b[1]))
    hip, knee, ankle, chest = J['upperleg01.L'][1], J['lowerleg01.L'][1], J['foot.L'][1], J['spine01'][1]
    body = vv < BODY_BOX
    # the arm chart joins the torso chart, so split at the shoulder by position along the arm
    jacket = body & (y > hip + 0.03) & (hand < 0.5) | box(HEM)[0] | box(HOOD)[0]
    # islands: hands and feet have their own places in the sheet
    hands = body & ((s > 1.97) | (hand > 0.5)); jacket &= ~hands
    boots = box(BOOT)[0]
    pants = body & ~jacket & ~hands & ~boots
    col = np.zeros((H_, W_, 3)); height = np.zeros((H_, W_))
    jk, pt = sp['jacket'], sp['pants']
    main, second, accent = (srgb(jk[k]) for k in ('main', 'second', 'accent'))
    arm = s > 0.10
    front = z > J['spine01'][2] - 0.0

    # ---- jacket
    c = np.broadcast_to(main, col.shape).copy()
    style = jk['style']
    seams = np.zeros((H_, W_))
    if style == 'yoke':                                    # contrast shoulders and sleeves' outer half
        k = step(y + 0.10 * np.abs(x), chest + 0.045, chest + 0.048) * ~arm + (arm & (s < 0.55)) * 1.0
        c = mix(c, second, np.clip(k, 0, 1)); seams = np.maximum(seams, line(y + 0.10 * np.abs(x), chest + 0.0465, 0.002) * ~arm)
        seams = np.maximum(seams, line(s, 0.55, 0.008, 0.004) * arm)
        c = mix(c, accent, line(y + 0.10 * np.abs(x), chest + 0.034, 0.005) * ~arm); c = mix(c, accent, line(s, 0.62, 0.03, 0.004) * arm)
    elif style == 'retro':                                 # chest bands, seventies ski wear
        for i, cc in enumerate((second, accent, srgb(jk.get('fourth', 0xffffff)))):
            at = chest + 0.075 - i * 0.040
            c = mix(c, cc, line(y, at, 0.0185) * ~arm); c = mix(c, cc, line(s, 0.42 + i * 0.135, 0.062, 0.004) * arm)
    elif style == 'plaid':
        a_ = np.where(arm, s * 0.29, y); b_ = np.where(arm, z + y * 0.4, np.where(np.abs(n[..., 0]) > 0.75, z, x))
        g = lambda q, per, wd: ((q / per) % 1 < wd).astype(float)
        k = 0.5 * g(a_, 0.075, 0.48) + 0.5 * g(b_, 0.075, 0.48); c = mix(main, second, k)
        c = mix(c, accent, 0.75 * np.maximum(g(a_ + 0.03, 0.075, 0.06), g(b_ + 0.03, 0.075, 0.06)))
    elif style == 'diagonal':
        d = y - 0.65 * x + (z < 0) * 0.0
        k = step(np.where(z > -0.02, d, y + 0.65 * x), chest - 0.05, chest - 0.047) * ~arm
        c = mix(c, second, np.where(arm, (x < 0) * 1.0, k)); c = mix(c, accent, line(np.where(z > -0.02, d, y + 0.65 * x), chest - 0.062, 0.010) * ~arm)
        c = mix(c, accent, line(s, 1.35, 0.05, 0.004) * arm)
    elif style == 'camo':
        k1, k2 = noise(p, 15, 2) + 0.4 * noise(p, 34, 4), noise(p, 17, 7) + 0.4 * noise(p, 38, 9)
        c = mix(c, second, step(k1, .74, .76)); c = mix(c, accent, step(k2, .86, .88))
        c = mix(c, srgb(jk['trim']), line(s, 0.5, 0.055, 0.004) * arm)
    elif style == 'panel':                                 # dark side panels and under the arms
        k = step(np.abs(n[..., 0]), 0.62, 0.70) * (y < chest + 0.10) * ~arm
        c = mix(c, second, k); c = mix(c, second, arm * step(-n[..., 1], 0.05, 0.13)); c = mix(c, second, line(s, 1.72, 0.2, 0.004) * arm)
        c = mix(c, accent, line(y, chest + 0.055, 0.0045) * ~arm * (np.abs(n[..., 0]) < 0.8))
    if style != 'plaid':                                   # shoulder seam
        seams = np.maximum(seams, line(s, 0.14, 0.008, 0.004) * (s > 0.02))
    hx, hu, hv = box(HEM); c[hx] = mix(c, second if jk.get('hemband') else c, 1.0 * (hv > .58))[hx]
    seams = np.maximum(seams, hx * line(hv, .58, 0.02, 0.02))
    hd, du, dv = box(HOOD); c[hd] = (second if style in ('yoke', 'panel', 'diagonal') else main)
    lining = hd * step(np.sin(dv * 2 * np.pi + 2.2), 0.55, 0.65); c = mix(c, srgb(jk.get('lining', 0x20242e)), lining)
    col = np.where(jacket[..., None], c, col)
    zipped = jacket & body & front & ~arm
    zipper = line(x, 0, 0.0045, 0.001) * zipped; placket = line(x, 0, 0.017, 0.001) * zipped
    col = mix(col, col * 0.86, placket * 0.8); seams = np.maximum(seams, line(np.abs(x), 0.017, 0.0008) * zipped)
    col = mix(col, srgb(jk.get('zip', 0x15171d)), zipper)
    teeth = zipper * (((y / 0.004) % 1) < 0.5); col = mix(col, col + 0.22, teeth)
    # angled hand pockets and a chest pocket
    pk = (np.abs(np.abs(x) - 0.095 - (y - hip - 0.14) * -0.25) < 0.0035) & (np.abs(y - hip - 0.14) < 0.065) & zipped
    cp = (np.abs(y - chest - 0.02 - 0.0) < 0.003) & (np.abs(x - 0.085) < 0.042) & zipped if style not in ('plaid', 'retro') else pk
    col = np.where((pk | cp)[..., None], srgb(jk.get('zip', 0x15171d)) * 1.0 + .04, col)
    if style == 'plaid':
        for sx in (-1, 1):
            q = (np.abs(x - sx * 0.085) < 0.046) & (np.abs(y - chest + 0.01) < 0.052) & zipped
            edge = q & ~((np.abs(x - sx * 0.085) < 0.0445) & (np.abs(y - chest + 0.01) < 0.0505)); flap = q & (np.abs(y - chest - 0.017) < 0.0012)
            seams = np.maximum(seams, (edge | flap) * 1.0)
    badge = zipped & (np.hypot(x + 0.085, y - chest - 0.02) < 0.013); col = np.where(badge[..., None], srgb(jk.get('badge', 0xffffff)), col)
    col = np.where((badge & (np.abs(y - chest - 0.02 + np.abs(x + 0.085) * 1.2 - 0.004) < 0.003))[..., None], srgb(0x14161c), col)
    collar_in = jacket & body & (neck > 0.45); col = mix(col, second * 0.9 if style in ('yoke', 'panel') else col * 0.92, collar_in * 0.8)
    cuff = body & jacket & (s > 1.84); col = mix(col, srgb(jk.get('cuff', 0x1b1e26)), cuff * 1.0)

    # ---- pants
    c = np.broadcast_to(srgb(pt['main']), col.shape).copy(); two = srgb(pt.get('second', pt['main']))
    out_ = np.abs(n[..., 0]) * (np.abs(x) > 0.11)
    ps = pt.get('style', 'plain')
    if ps == 'stripe': c = mix(c, two, step(out_, 0.86, 0.89) * 1.0)
    if ps in ('cargo', 'plain'):
        q = (out_ > 0.55) & (np.abs(y - (hip + knee) / 2 + 0.02) < 0.085)
        e = q & ~((out_ > 0.59) & (np.abs(y - (hip + knee) / 2 + 0.02) < 0.082)); f = q & (np.abs(y - (hip + knee) / 2 - 0.03) < 0.0016)
        if ps == 'cargo': seams = np.maximum(seams, (e | f) * 1.0); c = mix(c, c * 0.93, q * 1.0)
    if ps == 'knee': c = mix(c, two, step(n[..., 2], 0.05, 0.1) * step(y, knee - 0.13, knee - .128) * (1 - step(y, knee + 0.13, knee + .132)))
    if ps == 'camo':
        k1, k2 = noise(p, 15, 2) + 0.4 * noise(p, 34, 4), noise(p, 17, 7) + 0.4 * noise(p, 38, 9)
        c = mix(c, two, step(k1, .74, .76)); c = mix(c, srgb(pt['third']), step(k2, .86, .88))
    gait = y < ankle + 0.17; c = mix(c, c * 0.62, gait * 0.9)
    col = np.where(pants[..., None], c, col)
    seams = np.maximum(seams, pants * line(x * np.sign(x), 0.0, 0.0012) * (y > hip - 0.06))
    seams = np.maximum(seams, pants * line(y, ankle + 0.17, 0.0015))
    seams = np.maximum(seams, pants * line(n[..., 2], 0.0, 0.03, 0.03) * (np.abs(n[..., 0]) > .6) * 0.8)

    # ---- gloves and boots
    gl = srgb(sp['gloves']); c = mix(gl, gl * 0.55 + 0.02, step(-n[..., 1], -0.05, 0.1)); c = mix(c, accent, line(s, 2.06, 0.05, 0.01) * (s < 2.2))
    col = np.where(hands[..., None], c, col)
    bt = srgb(sp['boots']['main']); b2 = srgb(sp['boots']['second']); bx, a, v = box(BOOT); mid = np.abs(a - .5)
    c = np.broadcast_to(bt, col.shape).copy()
    c = mix(c, b2, (1 - step(mid, 0.115, 0.118)) * step(0.055 - y, 0, 0.002) * 1.0)                    # toe cap
    c = mix(c, b2, step(mid, 0.40, 0.403) * (y < 0.10)); c = mix(c, b2, step(y, 0.150, 0.152))          # heel, cuff
    c = mix(c, bt * 0.7 + 0.05, line(mid, 0.235, 0.012, 0.004) * (y > 0.03)); tongue = (mid < 0.075) & (y > 0.058); c = mix(c, bt * 0.6 + 0.03, tongue * 1.0)
    lace = tongue & (mid < 0.062) & (np.abs(((y + mid * 0.05) / 0.0135) % 1 - 0.5) < 0.17) & (y < 0.21); c = np.where(lace[..., None], srgb(0xd9dde6), c)
    c = np.where((y < 0.011)[..., None], srgb(sp['boots'].get('sole', 0xe8e8ea)), c); c = np.where(((y < 0.004) & (((a * 40) % 1) < .35))[..., None], c * .6, c)
    bootseam = bx * np.maximum(line(mid, 0.1165, 0.002, 0.002) * (y < .055), line(y, 0.151, 0.0012) + line(y, 0.0115, 0.001)); seams = np.maximum(seams, bootseam)
    col = np.where(bx[..., None], c, col)

    # ---- headwear
    ht, a, v = box(HAT); hc = sp.get('hatcol', (0x222222, 0x444444, 0x666666)); h0, h1, h2 = map(srgb, hc); kind = sp['hat']
    c = np.broadcast_to(h0, col.shape).copy(); hh = np.zeros_like(height)
    if kind == 'helmet':
        vents = (np.abs(((a * 6) % 1) - 0.5) < 0.13) & (v > 0.32) & (v < 0.56); c = np.where(vents[..., None], srgb(0x0c0d12), c)
        c = mix(c, h1, line(a, 0.5, 0.035, 0.003) * (v < 0.72) ); c = mix(c, h1, line((a + .5) % 1, 0.5, 0.035, 0.003) * (v < 0.8))
        c = mix(c, h2, step(v, 0.90, 0.905)); hh = vents * -1.0
    else:
        band = v > 0.72
        c = mix(c, h1, band * 1.0); c = mix(c, h2, line(v, 0.52, 0.045, 0.004)); c = mix(c, h1, line(v, 0.40, 0.02, 0.004))
        if hc[0] != hc[2]:
            zz = np.abs(((a * 18) % 1) - .5); c = mix(c, h2, line(v + zz * 0.10, 0.66, 0.018, 0.004))
        rib = np.abs(np.sin(a * np.pi * (72 if True else 1))); hh = rib * 1.0 + 0.5 * np.abs(np.sin(v * 90)); c = c * (0.74 + 0.26 * rib)[..., None]
    col = np.where(ht[..., None], c, col)
    g = sp['goggles']; st, a, v = box(STRAP); gc = srgb(g['strap']); c = mix(gc, srgb(g['frame']), line(v, .5, .12, .02)); c = mix(c, srgb(0xffffff), (np.abs(a - .0) < 0) * 1.0)
    col = np.where(st[..., None], c, col)
    ln, a, v = box(LENS); e = np.maximum(np.abs(a * 2 - 1) ** 3, np.abs(v * 2 - 1) ** 3); la, lb = srgb(g['lens'][0]), srgb(g['lens'][1])
    lens = mix(la, lb, np.clip(v * 0.8 + a * 0.35, 0, 1))
    sky = step(np.sin(a * 7 + v * 3.2), .35, .9) * (v < .55) * .45; lens = np.clip(lens + sky[..., None] * .7, 0, 1); lens = mix(lens, lens * .45, step(v + 0.05 * np.sin(a * 21) + .03 * np.sin(a * 47), .62, .65))
    c = np.where((e > 0.42)[..., None], srgb(g['frame']), lens); col = np.where(ln[..., None], c, col)
    tn = box(TURN)[0]; col = np.where(tn[..., None], srgb(pt['main']) * .5, col)
    fl = box(FLAT)[0]; col = np.where(fl[..., None], (h1 if kind == 'pom' else main * 0.9), col)

    # ---- cloth: folds, weave, seams and the soft dirt of shade
    cloth = (jacket | pants) & hit
    f = wrinkles(p, s, hip, knee, ankle); puff = jk.get('puff', 0)
    if puff:
        k = np.where(s > 0.12, s * 0.30, y); w_ = np.abs(np.sin(np.pi * k / 0.075))
        f = np.where(jacket & (neck < .5), f * 0.45 + 1.3 * w_ ** 0.5, f); seams = np.maximum(seams, jacket * body * (1 - step(w_, 0.05, 0.14)) * 0.9 * (neck < .5))
    height = np.where(cloth, f, 0) + hh * 0.5 * ht + np.where(hands | boots, 0.5 * noise(p, 60, 4) + 0.35 * noise(p, 22, 6), 0) - seams * 0.9
    shade = np.where(cloth, 0.80 + 0.26 * np.clip(f / 1.3, 0, 1), 1)
    under = np.where(hit & (body), 0.86 + 0.14 * step(n[..., 1], -0.7, 0.2), 1)
    pit = np.where(jacket & body, 1 - 0.30 * np.exp(-(s / 0.22) ** 2) * step(-n[..., 1], -0.2, 0.6) * (s > 0.0), 1)
    crotch = np.where(pants, 1 - 0.35 * np.exp(-(x / 0.03) ** 2) * (y < hip), 1)
    weave = 1 + (np.random.default_rng(1).random((H_, W_)) - .5) * 0.07
    col = col * (shade * under * pit * crotch * weave)[..., None] * (1 - seams * 0.42)[..., None]
    col = bleed(np.clip(col, 0, 1), hit)
    return col, bleed(height[..., None], hit)[..., 0], hit


def normal_map(h, k=2.2):
    h = gaussian_filter(h, 1.1)
    gx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * k; gy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * k
    n = np.stack([-gx, gy, np.ones_like(h)], -1); n /= np.linalg.norm(n, axis=-1, keepdims=True)
    return n * 0.5 + 0.5


def skin(r, UV, T, P, N):
    sp = r.spec; H_ = SIZE; W_ = SIZE
    img = Image.open(sorted(glob.glob(f'{ASSETS}/skins/{sp["skin"]}/*_diffuse*.png'))[0]).convert('RGB')
    x, y, w, h = (np.array(Rider.CROP) * img.size[0]).astype(int)
    im = img.crop((x, y, x + w, y + h)).resize((round(W_ * 0.5525), H_), Image.LANCZOS)
    out = np.zeros((H_, W_, 3)); out[:, :im.size[0]] = np.asarray(im) / 255; out[:, im.size[0]:] = np.asarray(im)[600, 300] / 255
    A, hit = bake(UV, T, np.concatenate([P, N], 1), W_, H_); p, n = A[..., :3], A[..., 3:]
    J = r.J; tone = np.array(sp.get('tone', (1, 1, 1))); face = hit & (np.arange(W_)[None] < W_ * 0.5525)
    out[:, :im.size[0]] = np.clip(out[:, :im.size[0]] ** sp.get('gamma', 1) * tone, 0, 1)
    X, Y, Z = p[..., 0], p[..., 1], p[..., 2]
    # hair roots shade the scalp under the hairdo
    hp = r.hairP; hc = srgb(sp['haircol']) * 0.75
    lo = p[face]; keep = np.zeros(len(lo)); g = 0.012
    cells = {tuple(c) for c in np.floor(hp / g).astype(int)}
    near = set()
    for c in cells:
        for dx in (-1, 0, 1):
            for dy in (-1, 0, 1):
                for dz in (-1, 0, 1): near.add((c[0] + dx, c[1] + dy, c[2] + dz))
    idx = np.floor(lo / g).astype(int); keep = np.array([tuple(i) in near for i in idx], float)
    m = np.zeros((H_, W_)); m[face] = keep
    eye = J['eye.L']; back = step(-(Z - J['head'][2]), -0.055, -0.02); up = step(Y, eye[1] + 0.05, eye[1] + 0.066)
    m = gaussian_filter(m.astype(float), 5) * np.maximum(back * step(Y, eye[1] - .05, eye[1] - 0.02), up)
    grain = np.random.default_rng(5).random((H_, W_))
    out = mix(out, hc, np.clip(m * 0.9, 0, 1) * face * (0.75 + 0.25 * grain))
    # beard
    bd = sp.get('beard', 0)
    if bd:
        mouth = (J['oris05'] + J['oris01']) / 2 if 'oris05' in J else J['jaw']
        mz = P[np.argmax(P[:, 2])]; mouth = np.array([0, eye[1] - 0.068, 0])
        lip = np.hypot(X / 0.030, (Y - mouth[1]) / 0.0125) < 1
        jaw = step(-(Y), -(eye[1] - 0.045 - np.abs(X) * 0.05), -(eye[1] - 0.060 - np.abs(X) * 0.05)) * step(Y, eye[1] - 0.150, eye[1] - 0.128) * step(Z, J['head'][2] - 0.005, J['head'][2] + 0.012)
        jaw = np.maximum(jaw, step(Z, J['head'][2] + .0, J['head'][2] + 0.02) * step(-Z, -(J['head'][2] + 0.042), -(J['head'][2] + 0.026)) * step(-Y, -(eye[1] + 0.01), -(eye[1] - 0.015)) * step(Y, eye[1] - .15, eye[1] - .13))
        k = jaw * ~lip; k = gaussian_filter(k.astype(float), 4)
        hairs = 0.45 + 0.55 * (gaussian_filter(grain.astype(float), 0.8) > 0.5)
        out = mix(out, srgb(sp.get('beardcol', sp['haircol'])) * 0.7, k * hairs * bd * face)
    # cold cheeks, a little colour on the lips
    ck = np.exp(-(((np.abs(X) - 0.040) / 0.018) ** 2 + ((Y - eye[1] + 0.036) / 0.016) ** 2)) * step(Z, J['head'][2] + .03, J['head'][2] + .06)
    out = mix(out, out * [1.05, 0.86, 0.84], ck * sp.get('flush', 0.6) * face)
    if sp.get('lips'):
        lipm = np.exp(-((X / 0.026) ** 4 + ((Y - eye[1] + 0.069) / 0.0095) ** 4)) * step(Z, J['head'][2] + .05, J['head'][2] + .07)
        red = np.clip((out[..., 0] - out[..., 1]) * 6 - 1.1, 0, 1); out = mix(out, srgb(sp['lips']), lipm * red * 0.35 * face)
    out = bleed(out, face | (np.zeros_like(face)), 8) * (np.arange(W_)[None, :, None] < W_ * 0.5525) + out * (np.arange(W_)[None, :, None] >= W_ * 0.5525)
    nape = face & (Y < eye[1] - 0.10) & (Y > eye[1] - 0.16); out[H_ // 2:, round(W_ * .57):] = np.median(out[nape], 0)
    # eye, in the free corner of the sheet
    e = Image.open(f'{ASSETS}/eyes/materials/{sp["eyes"]}_eye.png').convert('RGB').resize((round(.425 * W_),) * 2, Image.LANCZOS)
    x0, y0 = round(.565 * W_), round(.01 * H_); out[y0:y0 + e.size[1], x0:x0 + e.size[0]] = np.asarray(e) / 255
    return np.clip(out, 0, 1)


def hair(r):
    sp = r.spec; W_, H_ = 768, 960
    out = np.zeros((H_, W_, 4))
    src = [f for f in glob.glob(f'{ASSETS}/hair/{sp["hair"]}/*.png') if 'normal' not in f and 'bump' not in f and 'spec' not in f][0]
    def tint(im, c, contrast=1.0):
        a = np.asarray(im) / 255.; l = a[..., :3] @ [.3, .55, .15]; m = a[..., 3] > .5; mean = l[m].mean() if m.any() else .3
        k = np.clip(1 + (l / max(mean, .02) - 1) * contrast, 0.15, 2.6); rgb = np.clip(srgb(c) * k[..., None], 0, 1); return np.dstack([rgb, a[..., 3]])
    im = Image.open(src).convert('RGBA').resize((W_, 768), Image.LANCZOS)
    out[:768] = tint(im, sp['haircol'], sp.get('haircontrast', 0.8))
    for name, folder, x in ((sp['brows'], 'eyebrows', 0), (sp.get('lashes', 'eyelashes02'), 'eyelashes', 384)):
        im = Image.open(glob.glob(f'{ASSETS}/{folder}/{name}/*.png')[0]).convert('RGBA').resize((384, 192), Image.LANCZOS)
        t = tint(im, sp.get('browcol', sp['haircol']) if x == 0 else 0x120d0c, .3); t[..., :3] *= .8; t[..., 3] = np.clip(t[..., 3] * (1.5 if x == 0 else 1.2), 0, 1); out[768:, x:x + 384] = t
    # colour runs on under the transparent parts, so edges never show a light rim
    m = out[..., 3] > .35; rgb = bleed(out[..., :3], m, 12); return np.dstack([rgb, out[..., 3]])
