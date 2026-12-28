"""Bakes the tiling surfaces: python3 tools/land/surfaces.py <outdir>

Each surface is one grey picture, height on top and brightness below; the game works out the
bumps from the height. Also the pine bough, the building fronts and the powder clouds."""
import sys
import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter, map_coordinates, zoom
from scipy.spatial import cKDTree
OUT = sys.argv[1]
rng = np.random.default_rng(4)
blur = lambda a, s: gaussian_filter(a, s, mode='wrap')
norm = lambda a, lo=1, hi=99: np.clip((a - np.percentile(a, lo)) / (np.percentile(a, hi) - np.percentile(a, lo)), 0, 1)

def spectral(n, power, lo=1, hi=1e9, ax=1.0, ay=1.0, seed=0):
    """tileable noise with a power-law spectrum, stretched along an axis"""
    r = np.random.default_rng(seed)
    f = np.fft.fftfreq(n) * n
    k = np.hypot(f[None] * ax, f[:, None] * ay)
    with np.errstate(divide='ignore'):
        amp = np.where((k >= lo) & (k <= hi), k ** -power, 0)
    amp[0, 0] = 0
    a = np.fft.ifft2(np.fft.fft2(r.normal(size=(n, n))) * amp).real
    return a / a.std()

def cells(n, count, seed, jx=0, jy=0, sx=1.0):
    r = np.random.default_rng(seed)
    p = r.random((count, 2)) * n
    q = np.concatenate([p + [dx * n, dy * n] for dx in (-1, 0, 1) for dy in (-1, 0, 1)])
    y, x = np.mgrid[0:n, 0:n].astype(float)
    pts = np.stack([(x + jx).ravel() * sx, (y + jy).ravel()], 1)
    d, i = cKDTree(q * [sx, 1]).query(pts, k=2, workers=-1)
    return d[:, 0].reshape(n, n), d[:, 1].reshape(n, n), (i[:, 0] % count).reshape(n, n)

def save(name, height, tone, q=84):
    im = np.concatenate([norm(height, .2, 99.8), np.clip(tone, 0, 1)])
    Image.fromarray((im * 255).astype('uint8')).save(f'{OUT}/{name}.webp', quality=q, method=6)

def rock(n=1024):
    warp = lambda s, a: spectral(n, 1.9, 1, 60, seed=s) * a
    h = np.zeros((n, n))
    for count, amp, seed in ((26, 1.0, 1), (120, .42, 2), (620, .17, 3), (3600, .06, 9)):  # broken slabs, each tilted its own way
        k = n / np.sqrt(count)
        jx, jy = warp(seed + 20, k * .13), warp(seed + 30, k * .13)
        a, b, i = cells(n, count, seed, jx, jy)
        r = np.random.default_rng(seed); tilt = r.normal(size=(count, 3))
        y, x = np.mgrid[0:n, 0:n]
        p = np.random.default_rng(seed).random((count, 2)) * n
        dx = (x + jx - p[i, 0] + n / 2) % n - n / 2; dy = (y + jy - p[i, 1] + n / 2) % n - n / 2
        face = tilt[i, 0] * .35 + (tilt[i, 1] * dx + tilt[i, 2] * dy) / k * .55
        h += amp * (blur(face, .7) - .55 * np.exp(-(b - a) / (k * .035)))
    h += spectral(n, 1.55, 2, seed=5) * .10 + spectral(n, .8, 40, seed=6) * .022
    cav = h - blur(h, 9)
    tone = .52 + .20 * norm(cav, 2, 98) - .10 + .07 * spectral(n, 1.6, 1, 90, seed=7) + .035 * spectral(n, .6, 60, seed=8)
    lichen = np.clip(spectral(n, 1.7, 3, seed=11) - 1.3, 0, 1)
    save('rock', h, tone + lichen * .10, 80)

def snow(n=512):
    # wind crust: soft ripples across the slope, grains on top
    h = spectral(n, 1.9, 2, 60, 1, .45, 12) * .5 + np.abs(spectral(n, 1.7, 4, 70, .6, 1, 13)) * -.28 + spectral(n, .55, 45, seed=14) * .13
    save('snow', h, .80 + .06 * norm(h - blur(h, 5)) + .02 * spectral(n, 1.2, 2, seed=15) + .02 * spectral(n, .1, 90, seed=16), 80)

def ice(n=512):
    crack = np.zeros((n, n))
    for count, w, seed in ((11, 1.6, 21), (46, .9, 22)):
        a, b, _ = cells(n, count, seed, spectral(n, 1.9, 1, 40, seed=seed) * 14, spectral(n, 1.9, 1, 40, seed=seed + 5) * 14)
        m = norm(spectral(n, 1.8, 1, 12, seed=seed + 9)); crack += np.exp(-(b - a) / w) * m + .35 * np.exp(-(b - a) / (w * 9)) * m
    cloud = norm(spectral(n, 1.7, 1, seed=24)); _, _, _ = 0, 0, 0
    bub = np.clip(spectral(n, .2, 60, seed=25) - 3.0, 0, 1) * cloud
    h = spectral(n, 2.0, 1, 40, seed=26) * .5 - crack * .28 + spectral(n, 1.0, 20, seed=27) * .03
    save('ice', h, .36 + .28 * cloud + .42 * crack + .3 * blur(bub, .8), 82)

def bark(n=256):
    a, b, _ = cells(n, 70, 31, spectral(n, 1.8, 1, 30, seed=32) * 4, spectral(n, 1.8, 1, 30, seed=33) * 12, 3.4)
    h = np.clip((b - a) / 16, 0, 1) ** .6 + spectral(n, 1.3, 3, seed=34, ax=.5, ay=2) * .12
    save('bark', h, .25 + .5 * norm(h) + .05 * spectral(n, .5, 20, seed=35), 80)

def bough():
    """one flat pine bough hanging from the left edge, needles painted one by one; snow lies along it"""
    n = 512; ss = 2; N = n * ss; rgb = np.zeros((N, N, 3), 'f4'); al = np.zeros((N, N), 'f4')
    from PIL import ImageDraw
    im = Image.new('RGBA', (N, N), (20, 34, 26, 0)); d = ImageDraw.Draw(im); r = np.random.default_rng(3)
    def needles(x0, y0, x1, y1, size, thick):
        L = np.hypot(x1 - x0, y1 - y0); ang = np.arctan2(y1 - y0, x1 - x0)
        d.line((x0, y0, x1, y1), fill=(52, 38, 28, 255), width=int(thick))
        for t in np.linspace(0, 1, int(L / 1.7)):
            x, y = x0 + (x1 - x0) * t, y0 + (y1 - y0) * t
            for s in (-1, 1):
                a = ang + s * r.uniform(.45, 1.0); l = size * r.uniform(.7, 1.15) * (1 - .45 * t)
                g = r.uniform(.55, 1.25); c = np.array([26, 50, 34]) * g + (np.array([22, 14, 2]) * (r.random() > .85))
                d.line((x, y, x + np.cos(a) * l, y + np.sin(a) * l), fill=(*np.clip(c, 0, 255).astype(int), 255), width=int(r.integers(2, 5)))
    tw = []
    for i in range(17):
        t = .05 + .92 * i / 17; s = -1 if i % 2 else 1; ln = N * (.44 * np.sin(np.pi * min(1, .24 + t * .80)) + .03) * r.uniform(.85, 1.1)
        x, y = N * (.01 + .95 * t), N * .5; a = s * r.uniform(.72, .98) * (1 - .3 * t); tw.append((x, y, x + np.cos(a) * ln * .82, y + np.sin(a) * ln))
    for x0, y0, x1, y1 in tw:
        for k in range(1, 6):
            t = k / 6; xx, yy = x0 + (x1 - x0) * t, y0 + (y1 - y0) * t; a = np.arctan2(y1 - y0, x1 - x0) + (-.62 if k % 2 else .62); l = np.hypot(x1 - x0, y1 - y0) * .34 * (1.15 - t)
            needles(xx, yy, xx + np.cos(a) * l, yy + np.sin(a) * l, 25, 3)
        needles(x0, y0, x1, y1, 30, 5)
    needles(0, N * .5, N * .97, N * .5, 34, 9)
    a = np.asarray(im).astype('f4') / 255; alpha = a[..., 3]
    lump = norm(spectral(N, 1.6, 6, 90, seed=41)); cover = gaussian_filter(alpha, 11) * (.45 + .85 * lump); sn = np.clip((cover - .80) / .10, 0, 1)
    shade = .84 + .16 * norm(gaussian_filter(cover, 3) - np.roll(gaussian_filter(cover, 3), 6, 0)); col = a[..., :3] * (1 - sn[..., None]) + np.array([.80, .86, .94]) * shade[..., None] * sn[..., None]
    alpha = np.maximum(alpha, sn * (gaussian_filter(alpha, 4) > .25)); w = gaussian_filter(alpha, 6)[..., None] + 1e-4; fill = np.stack([gaussian_filter(col[..., i] * alpha, 6) for i in range(3)], -1) / w
    col = np.where(alpha[..., None] > .02, col, np.clip(fill, 0, 1)); o = np.concatenate([col, alpha[..., None]], -1)
    Image.fromarray((np.clip(o, 0, 1) * 255).astype('uint8')).resize((n, n), Image.LANCZOS).save(f'{OUT}/bough.webp', quality=78, alpha_quality=80, method=6, exact=True)

def puffs():
    """four powder clouds, lit from above: grey is light, alpha is thickness"""
    n = 256; out = np.zeros((n * 2, n * 2, 4), 'f4')
    for q in range(4):
        r = np.random.default_rng(50 + q); m = 96; z, y, x = np.mgrid[-1:1:m * 1j, -1:1:m * 1j, -1:1:m * 1j].astype('f4')
        den = np.full_like(x, -1)
        for _ in range(34):
            c = r.normal(size=3); c = c / np.linalg.norm(c) * r.random() ** .5 * .52; s = r.uniform(.16, .36); den = np.maximum(den, 1 - np.sqrt((x - c[0]) ** 2 + (y - c[1]) ** 2 + (z - c[2]) ** 2) / s)
        nz = sum(zoom(gaussian_filter(r.normal(size=(c,) * 3), 0), m / c, order=3)[:m, :m, :m] * a for c, a in ((8, .20), (16, .13), (32, .085), (48, .05)))
        den = np.clip((den + nz * 1.25 + .06) * 7, 0, 1) * np.clip((.96 - np.sqrt(x * x + y * y + z * z)) * 7, 0, 1)
        lit = np.exp(-np.cumsum(den, 1) / m * 9) * .72 + np.exp(-np.cumsum(den, 1) / m * 2.0) * .28; T = np.ones((m, m), 'f4'); L = np.zeros((m, m), 'f4')
        for k in range(m): a = 1 - np.exp(-den[k] / m * 42); L += T * a * lit[k]; T *= 1 - a
        A = zoom(1 - T, n / m, order=3).clip(0, 1); L = zoom(L / np.maximum(1 - T, 1e-3), n / m, order=1).clip(0, 1)
        yy, xx = (q // 2) * n, (q % 2) * n; out[yy:yy + n, xx:xx + n] = np.stack([L, L, L, A * (gaussian_filter(A, 5) * 1.2).clip(0, 1)], -1)
    Image.fromarray((out.clip(0, 1) * 255).astype('uint8')).save(f'{OUT}/puffs.webp', quality=74, alpha_quality=74, method=6, exact=True)

def fronts():
    """two building fronts, 8 by 8 windows: red is wall and glass tone, green is glass, blue is which windows are lit (a random level each)"""
    n = 512; out = np.zeros((n, n * 2, 3), 'f4'); r = np.random.default_rng(8)
    for v in range(2):
        g = n // 8; tone = .42 + .05 * spectral(n, 1.6, 1, seed=60 + v) + .02 * spectral(n, .4, 30, seed=62 + v); tone -= .10 * norm(spectral(n, 1.6, 1, 40, .15 * 9, .12, 64 + v)) ; glass = np.zeros((n, n)); lit = np.zeros((n, n))
        for j in range(8):
            tone[j * g:j * g + 4] += .16; tone[j * g + 4:j * g + 7] -= .16
            for i in range(8):
                x0, x1 = (9, 55) if v else (14, 50); y0, y1 = (12, 58) if v else (16, 54); sl = np.s_[j * g + y0:j * g + y1, i * g + x0:i * g + x1]; glass[sl] = 1; lv = r.random(); yy, xx = np.mgrid[0:y1 - y0, 0:x1 - x0]
                blind = yy < (y1 - y0) * r.choice([0, 0, .3, .55, .8]); inside = np.where(blind, .82 + .06 * np.sin(yy * 1.6), .62 + .38 * np.exp(-((yy - 6) / 14.) ** 2) - .35 * (gaussian_filter(r.random((y1 - y0, x1 - x0)), 4) > .505) * (yy > 18))
                lit[sl] = inside * (.35 + .65 * lv); tone[sl] = .20 + .10 * (yy / (y1 - y0))
                f = np.zeros((y1 - y0, x1 - x0), bool); f[:2] = f[-2:] = 1; f[:, :2] = f[:, -2:] = 1; f[:, (x1 - x0) // 2 - 1:(x1 - x0) // 2 + 1] = 1; tone[sl][f] = .30; glass[sl] = ~f; lit[sl] *= ~f; tone[j * g + y1:j * g + y1 + 3, i * g + x0 - 2:i * g + x1 + 2] = .74
        out[:, v * n:v * n + n] = np.stack([tone, glass, lit], -1)
    Image.fromarray((out.clip(0, 1) * 255).astype('uint8')).save(f'{OUT}/fronts.webp', quality=84, method=6)

def lava(n=512):
    a, b, i = cells(n, 90, 71, spectral(n, 1.9, 1, 40, seed=72) * 11, spectral(n, 1.9, 1, 40, seed=73) * 11); a2, b2, _ = cells(n, 700, 74, spectral(n, 1.9, 1, 60, seed=75) * 5, spectral(n, 1.9, 1, 60, seed=76) * 5)
    seam = np.exp(-(b - a) / 6.5) + .45 * np.exp(-(b2 - a2) / 2.4) * norm(spectral(n, 1.8, 1, 9, seed=77)); plate = np.random.default_rng(78).random(90)[i]
    save('lava', -seam + blur(plate, 2) * .3 + spectral(n, 1.2, 8, seed=79) * .06, np.clip(seam, 0, 1), 82)

import os
os.makedirs(OUT, exist_ok=True)
jobs = [rock, snow, ice, bark, bough, puffs, fronts, lava]
if len(sys.argv) > 2: jobs = [j for j in jobs if j.__name__ in sys.argv[2:]]
from multiprocessing import Pool
def go(j): j(); return j.__name__
if __name__ == '__main__':
    with Pool(4) as p: print(*p.map(go, jobs, 1))
