"""Run with numpy, onnxruntime 1.23.2, node and g++ from repository root."""
import os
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
def compare(pattern,seconds=12):
 t=np.arange(seconds*22050)/22050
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
 def windows(m,beat,native):
  length=len(m)
  pad=6 if beat else 0
  data=np.pad(m,((pad,pad),(0,0)))
  bases=list(range(0,length,1488)) if beat else [0]
  if beat and length>1488:bases[-1]=length-1488
  outputs=[]
  written=0
  for base in bases:
   chunk=data[base:base+1500] if beat else data
   core=1200 if beat else 1024
   step=core if native and len(chunk)>core+256 else len(chunk)
   for start in range(0,len(chunk),step):
    left=max(0,start-128)
    block=chunk[left:start+step+128]
    begin=max(written,base+start-pad,base)
    end=min(length,base+start+step-pad,base+len(chunk)-2*pad)
    if begin>=end:continue
    assert begin==written
    out=bt.run(None,{'spect':block[None]}) if beat else ch.run(None,{'cqt':block})
    if not outputs:outputs=[[] for _ in out]
    offset=base+left-pad
    for dest,v in zip(outputs,out):
     dest.append(v.reshape(len(block),-1)[begin-offset:end-offset].copy())
    written=end
  assert written==length
  return [np.concatenate(v).ravel() for v in outputs]
 ref=np.fromfile(d/'cqt','f').reshape(spec.shape);rm=np.fromfile(d/'mel','f').reshape(mel.shape)
 print('rms',np.sqrt(np.mean((ref-spec)**2)),np.sqrt(np.mean((rm-mel)**2)),flush=True)
 for i,z in enumerate(windows(ref,False,False)):z.tofile(d/str(i))
 for name,z in zip(['beat','downbeat'],windows(rm,True,False)):z.tofile(d/name)
 sp.check_call(['node','tests/night-reference.mjs',str(d),'decode'])
 expected=json.loads((d/'out.json').read_text())
 names=json.loads((d/'names.json').read_text())
 raw=np.concatenate([z.ravel() for z in windows(spec,False,True)])
 ids=np.zeros(frames,'i')
 call('chords',raw,frames,np.fromfile(d/'dict.bin','i'),len(names),ids)
 actual=np.array(names)[ids];labels=[]
 for a,b,label in expected['raw']:labels.extend([label]*round((b-a)*22050/512))
 hits=np.zeros(beats,'i')
 call('rhythm',np.concatenate(windows(mel,True,True)),beats,hits)
 match=np.mean(actual==labels)
 print('chord frame agreement',match,'beats',np.count_nonzero(hits),flush=True)
 for key,mask in [('beats',hits>0),('downbeats',hits==2)]:
  detected=np.flatnonzero(mask)/50
  reference=np.asarray(expected['beat'][key])
  print(key,'counts',len(detected),len(reference),flush=True)
  # The reference sees whole windows. For sliced model calls also report
  # differences on the native 50 Hz time grid, without dropping any events.
  assert len(detected)==len(reference)
  deltas=np.abs(np.rint(detected*50)-np.rint(reference*50))
  print('shifted events',np.count_nonzero(deltas),'max frames',deltas.max(initial=0),flush=True)
  sliced=seconds*22050//512>1280
  tolerance=1 if sliced and not os.getenv('FLOW_EXACT') else 0
  assert deltas.max(initial=0)<=tolerance
 assert match>=.99
compare([[261.63,329.63,392],[220,261.63,329.63],[174.61,220,261.63]])
compare([[196,246.94,293.66],[146.83,184.99,220],[164.81,196,246.94]])
if os.getenv('FLOW_LONG_TEST'):
 compare([[261.63,329.63,392],[196,246.94,293.66],[220,261.63,329.63],[174.61,220,261.63]],265)
