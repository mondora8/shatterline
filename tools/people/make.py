"""python3 tools/people/make.py <outdir> [ids]   (see README, "Riders")"""
import sys, json, os
from concurrent.futures import ProcessPoolExecutor
sys.path.insert(0, os.path.dirname(__file__))
from paint import *
from cast import CAST


def one(spec):
    out = sys.argv[1]; r = Rider(spec).dress(); head = dict(id=spec['id'], rig=r.rig(), parts={}); blob = b''
    for n in ('outfit', 'skin', 'hair'):
        P, N, UV, w, T = getattr(r, n).done()
        head['parts'][n] = dict(v=len(P), t=len(T))
        blob += np.concatenate([P, N, UV, w], 1).astype('<f4').tobytes() + T.astype('<u4').tobytes()
        if n == 'outfit': col, h, _ = outfit(r, UV, T, P, N, w)
        if n == 'skin': sk = skin(r, UV, T, P, N)
    def save(a, name, q, size=None):
        im = Image.fromarray(np.uint8(np.clip(a, 0, 1) * 255 + .5))
        if size: im = im.resize(size, Image.LANCZOS)
        im.save(f'{out}/{spec["id"]}-{name}.webp', quality=q, method=6)
    save(col, 'outfit', 80); save(normal_map(h), 'folds', 72, (768, 768)); save(sk, 'skin', 82); save(hair(r), 'hair', 70, (640, 800))
    open(f'{out}/{spec["id"]}.bin', 'wb').write(blob); json.dump(head, open(f'{out}/{spec["id"]}.json', 'w'))
    return spec['id'], {k: v['t'] for k, v in head['parts'].items()}


if __name__ == '__main__':
    os.makedirs(sys.argv[1], exist_ok=True); ids = sys.argv[2:]
    with ProcessPoolExecutor(4) as ex:
        for x in ex.map(one, [c for c in CAST if not ids or c['id'] in ids]): print(*x)
