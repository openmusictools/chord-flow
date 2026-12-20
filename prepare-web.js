import {readFileSync,unlinkSync,accessSync} from 'node:fs'
// The pinned ORT bundle loads the JSEP binary even with the CPU provider.
const ort='web-dist/ort/'
if(!readFileSync(ort+'ort.min.mjs','utf8').includes('ort-wasm-simd-threaded.jsep.mjs'))
  throw Error('Review ORT runtime files before packaging')
for(const ext of ['mjs','wasm']){
  accessSync(ort+'ort-wasm-simd-threaded.jsep.'+ext)
  for(const variant of ['','.asyncify'])
    unlinkSync(ort+'ort-wasm-simd-threaded'+variant+'.'+ext)
}
for(const path of ['lab/index.html','lv/lv_chordia.onnx','lv/assets/soxr.wasm'])
  accessSync('web-dist/'+path)
