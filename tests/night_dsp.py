"""Run with numpy, onnxruntime 1.23.2, node and g++ from repository root."""
import numpy as np, onnxruntime as ort, subprocess as sp, tempfile, ctypes as c,json
from pathlib import Path
tmp=tempfile.TemporaryDirectory()
d=Path(tmp.name)
sp.check_call(['node','packaging/night/plans.mjs',str(d)])
sp.check_call(['g++','-std=c++17','-O3','-ffp-contract=off','-shared','-fPIC','packaging/night/engine.cpp','-o',str(d/'engine.so')])
lib=c.CDLL(str(d/'engine.so'))
def call(name,*args):
 return getattr(lib,name)(*[c.c_void_p(x.ctypes.data) if isinstance(x,np.ndarray) else x for x in args])
def session(path):
 opts=ort.SessionOptions()
 opts.intra_op_num_threads=1
 return ort.InferenceSession(path,opts,providers=['CPUExecutionProvider'])
ch=session('public/lv/lv_chordia.onnx')
bt=session('public/beat/small.onnx')
def compare(pattern):
 t=np.arange(12*22050)/22050
 notes=np.array(pattern)[np.arange(len(t))//(22050*2)%len(pattern)]
 x=sum(.16*np.sin(2*np.pi*f*t) for f in notes.T)*np.exp(-3*(t%.5))
 pcm=(x+.23*np.sin((t%.5)*500)*np.exp(-40*(t%.5))).astype('f')
 pcm.tofile(d/'pcm')
 sp.check_call(['node','tests/night-reference.mjs',str(d),'input'])
 n=len(pcm);frames=1+n//512;beats=1+n//441
 tune=call('tuning',pcm,n)
 assert tune==int((d/'tune').read_text()),tune
 spec=np.empty((frames,288),'f');mel=np.empty((beats,128),'f')
 call('cqt',pcm,n,np.fromfile(d/f'p{tune}.bin','B'),np.fromfile(d/'half.bin','f'),spec)
 call('mel',pcm,n,mel)
 def inference(m):
  return [v.ravel()[6:-6] for v in bt.run(None,{'spect':np.pad(m,((6,6),(0,0)))[None]})]
 ref=np.fromfile(d/'cqt','f').reshape(spec.shape);rm=np.fromfile(d/'mel','f').reshape(mel.shape)
 print('rms',np.sqrt(np.mean((ref-spec)**2)),np.sqrt(np.mean((rm-mel)**2)),flush=True)
 for i,z in enumerate(ch.run(None,{'cqt':ref})):z.tofile(d/str(i))
 for name,z in zip(['beat','downbeat'],inference(rm)):z.tofile(d/name)
 sp.check_call(['node','tests/night-reference.mjs',str(d),'decode'])
 expected=json.loads((d/'out.json').read_text())
 names=json.loads((d/'names.json').read_text())
 raw=np.concatenate([z.ravel() for z in ch.run(None,{'cqt':spec})])
 ids=np.zeros(frames,'i')
 call('chords',raw,frames,np.fromfile(d/'dict.bin','i'),len(names),ids)
 actual=np.array(names)[ids];labels=[]
 for a,b,label in expected['raw']:labels.extend([label]*round((b-a)*22050/512))
 hits=np.zeros(beats,'i')
 call('rhythm',np.concatenate(inference(mel)),beats,hits)
 match=np.mean(actual==labels)
 print('chord frame agreement',match,'beats',np.count_nonzero(hits),flush=True)
 assert match>=.99 and list(np.where(hits>0)[0]/50)==expected['beat']['beats']
 assert list(np.where(hits==2)[0]/50)==expected['beat']['downbeats']
compare([[261.63,329.63,392],[220,261.63,329.63],[174.61,220,261.63]])
compare([[196,246.94,293.66],[146.83,184.99,220],[164.81,196,246.94]])
