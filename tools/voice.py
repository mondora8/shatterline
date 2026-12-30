# Makes the countdown voice in src/voice/: python3 tools/voice.py <model dir> <out dir>
# Needs numpy, sherpa-onnx and ffmpeg. The model is Kokoro v0.19 (Apache 2.0), voice "bella":
# github.com/k2-fsa/sherpa-onnx/releases/download/tts-models/kokoro-int8-en-v0_19.tar.bz2
import glob, os, subprocess, sys, tempfile
import numpy as np, sherpa_onnx as so
m, out = sys.argv[1].rstrip('/') + '/', sys.argv[2]
WORDS = {'three': 'θ ɹ ˈ i ː', 'two': 't ˈ u ː', 'one': 'w ˈ ʌ n', 'go': 'ɡ ˈ o ʊ'}
SPEED = 0.6
lex = os.path.join(tempfile.mkdtemp(), 'words.txt')
open(lex, 'w').write(''.join(f'{w} {p}\n' for w, p in WORDS.items()))
tts = so.OfflineTts(so.OfflineTtsConfig(model=so.OfflineTtsModelConfig(num_threads=4, kokoro=so.OfflineTtsKokoroModelConfig(
    model=glob.glob(m + 'model*.onnx')[0], voices=m + 'voices.bin', tokens=m + 'tokens.txt', data_dir=m + 'espeak-ng-data', lexicon=lex))))
for w in WORDS:
    a = tts.generate(w.capitalize() + ('!' if w == 'go' else '.'), sid=1, speed=SPEED)
    x = np.array(a.samples); e = np.abs(x); on = np.flatnonzero(e > 0.03 * e.max())
    x = x[max(0, on[0] - 240):on[-1] + 1200]
    # the same loudness for every word, with soft edges
    win = np.sqrt(np.convolve(x ** 2, np.ones(4800) / 4800, 'same')).max(); x = np.tanh(x / win * 0.24) * 0.95
    x[:120] *= np.linspace(0, 1, 120); x[-1200:] *= np.linspace(1, 0, 1200)
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(a.sample_rate), '-ac', '1', '-i', '-', '-b:a', '64k', f'{out}/{w}.mp3'], input=x.astype('<f4').tobytes(), check=True)
    print(w, round(len(x) / a.sample_rate, 2), 's')
