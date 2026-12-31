"""Build-time only. Fetch pinned inference assets and validate each digest."""
from pathlib import Path
import re, json, hashlib, subprocess, concurrent.futures, sys, shutil
lv,lab=map(Path,sys.argv[1:])
for folder,ref in [(lv,'91f77c5f829cf5839b7a28af84728153eebd7a53'),(lab,'a4aa74b2ecc830a6caa88b6f61efaa3e64145be7')]:
    assert subprocess.check_output(['git','-C',folder,'rev-parse','HEAD']).decode().strip()==ref
# Keep the printable diagrams in sync with the pinned interactive dictionary.
for name in ['voicing.js', 'shapes.json']:
    if (lab/'src'/name).read_bytes() != (Path('src')/name).read_bytes():
        raise ValueError(f'Chord Lab diagram mismatch: {name}')
out=Path('public/lv')
(out/'dsp').mkdir(exist_ok=True,parents=True)
for path in [*lv.glob('js/*.js'),lv/'LICENSE',lv/'js/THIRD_PARTY_NOTICES.md',lv/'js/COPYING.LESSER',lv/'js/LICENSE.soxr']:
    shutil.copy(path,out)
for name in ['css','assets','js']:
    shutil.copytree(lab/name,Path('public/lab')/name,dirs_exist_ok=True)
for name in ['index.html','LICENSE','seo.css','favicon.svg']:
    shutil.copy(lab/name,'public/lab')
meta=(out/'artifacts.js').read_text()
rev=re.search("REVISION = '([a-f0-9]+)'",meta)[1]
def get(name,digest):
    path=out/name
    if not path.exists() or hashlib.sha256(path.read_bytes()).hexdigest()!=digest:
        subprocess.run(['curl','--retry','2','-fsSL',f'https://huggingface.co/openmirlab/lv-chordia-onnx/resolve/{rev}/{name}','-o',path],check=True)
    if hashlib.sha256(path.read_bytes()).hexdigest()!=digest: raise ValueError(name)
    return path
def plan(e):
    data=json.loads(get('dsp/'+e['file'],e['metadataSha256']).read_bytes())
    get('dsp/'+data['dataFile'],e['sha256'])
with concurrent.futures.ThreadPoolExecutor(8) as pool:
    files=[pool.submit(get,*pair) for pair in re.findall("asset\\('([^']+)', '([^']+)'",meta)]
    list(pool.map(plan,json.loads(files[1].result().read_bytes())['entries']))
    for f in files: f.result()
ort=Path('node_modules/onnxruntime-web/dist')
Path('public/ort').mkdir(exist_ok=True)
for file in [ort/'ort.min.mjs',*ort.glob('ort-wasm-simd-threaded*.mjs'),*ort.glob('ort-wasm-simd-threaded*.wasm')]:
    shutil.copy(file,'public/ort')
subprocess.run(['node',lv/'js/tools/prepare-assets.mjs','--package','node_modules/wasm-audio-resampler','--output',out/'assets'],check=True)
subprocess.run([sys.executable,'offline_lab.py'],check=True)
