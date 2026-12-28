"""MakeHuman (CC0) body, shaped by targets, reduced to the rider's own bones."""
import json, re, os, functools
import numpy as np

ROOT = os.environ['MAKEHUMAN']            # makehumancommunity/makehuman checkout
ASSETS = os.environ['MAKEHUMAN_ASSETS']   # folder holding skins/, hair/, eyebrows/, eyelashes/, eyes/
DATA = f'{ROOT}/makehuman/data'
BONES = ['pelvis', 'spine', 'chest', 'neck', 'head',
         'uarmL', 'farmL', 'handL', 'thighL', 'shinL', 'footL',
         'uarmR', 'farmR', 'handR', 'thighR', 'shinR', 'footR']
B = {n: i for i, n in enumerate(BONES)}


def load_obj(path):
    v, vt, faces, group = [], [], [], None
    for line in open(path):
        p = line.split()
        if not p: continue
        if p[0] == 'v': v.append([float(x) for x in p[1:4]])
        elif p[0] == 'vt': vt.append([float(x) for x in p[1:3]])
        elif p[0] == 'g': group = p[1]
        elif p[0] == 'f':
            c = [[int(x) - 1 for x in q.split('/')[:2]] for q in p[1:]]
            faces.append((group, c))
    return np.array(v), np.array(vt), faces


@functools.lru_cache(None)
def target(name):
    i, d = [], []
    for line in open(f'{DATA}/targets/{name}.target'):
        if line[0] == '#' or not line.strip(): continue
        p = line.split(); i.append(int(p[0])); d.append([float(x) for x in p[1:4]])
    return np.array(i, int), np.array(d, float).reshape(-1, 3)


BASE_V, BASE_VT, _f = load_obj(f'{DATA}/3dobjs/base.obj')
BODY_F = [c for g, c in _f if g == 'body']
FV = np.array([[a[0] for a in c] if len(c) == 4 else [a[0] for a in c] + [c[2][0]] for c in BODY_F])
FT = np.array([[a[1] for a in c] if len(c) == 4 else [a[1] for a in c] + [c[2][1]] for c in BODY_F])
SKEL = json.load(open(f'{DATA}/rigs/default.mhskel'))
_w = json.load(open(f'{DATA}/rigs/default_weights.mhw'))['weights']


def simple(name):
    side = name[-1] if name[-2:] in ('.L', '.R') else ''
    n = name[:-2] if side else name
    if re.match(r'(root|pelvis)', n): return 'pelvis'
    if n in ('spine05', 'spine04'): return 'spine'
    if re.match(r'(spine|breast|clavicle|shoulder)', n): return 'chest'
    if n.startswith('neck'): return 'neck'
    if n.startswith('upperarm'): return 'uarm' + side
    if n.startswith('lowerarm'): return 'farm' + side
    if re.match(r'(wrist|finger|metacarpal)', n): return 'hand' + side
    if n.startswith('upperleg'): return 'thigh' + side
    if n.startswith('lowerleg'): return 'shin' + side
    if re.match(r'(foot|toe)', n): return 'foot' + side
    return 'head'


W = np.zeros((len(BASE_V), len(BONES)))
for b, pairs in _w.items():
    a = np.array(pairs); W[a[:, 0].astype(int), B[simple(b)]] += a[:, 1]
W /= np.maximum(W.sum(1, keepdims=True), 1e-6)


def joint(V, bone, end='head'):
    return V[SKEL['joints'][SKEL['bones'][bone][end]]].mean(0)


def rot(axis, a):
    x, y, z = axis / np.linalg.norm(axis); c, s = np.cos(a), np.sin(a); t = 1 - c
    return np.array([[t*x*x+c, t*x*y-s*z, t*x*z+s*y], [t*x*y+s*z, t*y*y+c, t*y*z-s*x], [t*x*z-s*y, t*y*z+s*x, t*z*z+c]])


def curl(V, amount):
    """Close the fingers a little: a flat open hand looks like a mannequin's."""
    out = V.copy()
    for side in 'LR':
        n = np.cross(joint(V, f'finger5-1.{side}') - joint(V, f'finger2-1.{side}'),
                     joint(V, f'finger3-3.{side}', 'tail') - joint(V, f'finger3-1.{side}'))
        across = joint(V, f'finger2-1.{side}') - joint(V, f'finger5-1.{side}')
        n = n * (1 if n[1] < 0 else -1)  # palm side: down, in the rest pose
        for f in range(1, 6):
            M = np.eye(4)
            for k in range(1, 4):
                bone = f'finger{f}-{k}.{side}'
                p, q = joint(V, bone), joint(V, bone, 'tail')
                axis = np.cross(q - p, n) if f > 1 else np.cross(q - p, n + across * 0.6)
                ang = amount * (0.35 if f == 1 else 1) * (0.7 if k == 1 else 1)
                R = np.eye(4); R[:3, :3] = rot(axis, ang); R[:3, 3] = p - R[:3, :3] @ p
                M = M @ R
                pr = np.array([[a, b] for a, b in _w[bone]]); i = pr[:, 0].astype(int)
                out[i] += pr[:, 1:2] * ((V[i] @ M[:3, :3].T + M[:3, 3]) - V[i])
    return out


def shape(spec):
    """Vertices in metres, soles on y = 0, facing +z."""
    V = BASE_V.copy()
    g = spec['sex']
    def add(name, k):
        if k:
            i, d = target(name); V[i] += d * k
    old = spec.get('old', 0)
    for race, k in spec['race'].items():
        add(f'macrodetails/{race}-{g}-young', k * (1 - old)); add(f'macrodetails/{race}-{g}-old', k * old)
    m, w = spec.get('muscle', 0), spec.get('weight', 0)
    mus = [('averagemuscle', 1 - abs(m)), ('maxmuscle' if m > 0 else 'minmuscle', abs(m))]
    wei = [('averageweight', 1 - abs(w)), ('maxweight' if w > 0 else 'minweight', abs(w))]
    for a, ka in mus:
        for b, kb in wei:
            for age, kc in (('young', 1 - old), ('old', old)):
                add(f'macrodetails/universal-{g}-{age}-{a}-{b}', ka * kb * kc)
                add(f'macrodetails/proportions/{g}-{age}-{a}-{b}-idealproportions', ka * kb * kc * 0.6)
    for name, k in spec.get('face', {}).items():
        for n in ([name.replace('*', s) for s in 'lr'] if '*' in name else [name]): add(n, k)
    V = curl(V, 0.42)
    body = np.unique(FV)
    # everyone is brought to their stated height
    lo, hi = V[body, 1].min(), V[body, 1].max()
    k = spec['height'] / (hi - lo)
    V = (V - [0, lo, 0]) * k
    V[:, 2] -= joint(V, 'spine05')[2]
    return V


def fit(path, V):
    """Bind a MakeHuman .mhclo asset (hair, brows, lashes, eyes) to a shaped body."""
    folder = os.path.dirname(path)
    rows, scale, on, obj = [], np.ones(3), False, None
    for line in open(path):
        p = line.split()
        if not p or p[0] == '#': continue
        if p[0] == 'obj_file': obj = p[1]
        elif p[0] in ('x_scale', 'y_scale', 'z_scale'):
            ax = 'xyz'.index(p[0][0]); scale[ax] = abs(V[int(p[1])][ax] - V[int(p[2])][ax]) / float(p[3])
        elif p[0] == 'verts': on = True
        elif on:
            try: nums = [float(x) for x in p]
            except ValueError:
                if rows: on = False
                continue
            if len(nums) == 1: rows.append([nums[0]] * 3 + [1, 0, 0, 0, 0, 0])
            elif len(nums) >= 9: rows.append(nums[:9])
            else: on = False
    r = np.array(rows); i = r[:, :3].astype(int)
    P = (V[i] * r[:, 3:6, None]).sum(1) + r[:, 6:9] * scale
    w = (W[i] * r[:, 3:6, None]).sum(1).clip(0); w /= w.sum(1, keepdims=True)
    v0, vt, f = load_obj(f'{folder}/{obj}')
    assert len(v0) == len(P), (path, len(v0), len(P))
    tris = []
    for _, c in f:
        for k in range(1, len(c) - 1): tris.append([c[0], c[k], c[k + 1]])
    t = np.array(tris)
    return P, vt, t[:, :, 0], t[:, :, 1], w
