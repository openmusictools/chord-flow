// Android-only build. The models are checked at packaging and loaded from
// signed Android resources. Keep the original feature extractors and decoders.
import {readFileSync,writeFileSync,rmSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {ARTIFACTS} from '../public/lv/artifacts.js'
import {MODELS} from '../public/beat/models.js'
function replace(file,from,to){
 const path='dist/'+file
 const source=readFileSync(path,'utf8')
 const next=source.replace(from,to)
 if(next===source)throw Error('Unexpected upstream source: '+path)
 writeFileSync(path,next)
}
for(const [file,hash] of [['lv/lv_chordia.onnx',ARTIFACTS.model.sha256],['beat/small.onnx',MODELS.small0.sha256]]){
 if(createHash('sha256').update(readFileSync('dist/'+file)).digest('hex')!==hash)throw Error(file)
 rmSync('dist/'+file)
}
replace('lv/index.js','Object.values(sources).map(asset=>verifiedBytes(asset,fetchAsset,signal))',
 'Object.values(sources).map(asset=>asset===sources.model?new ArrayBuffer(0):verifiedBytes(asset,fetchAsset,signal))')
replace('beat/index.js','await verifiedDownload(modelUrl ?? selected.url, expected, send, signal, report)','null')
for(const worker of ['worker.js','rhythm-worker.js']){
 replace(worker,/^import \{runtime\}[^\n]+\nimport \* as ort[^\n]+/,"import {nativeRuntime} from './native-ort.js'")
 replace(worker,/ort\.env\.wasm\.numThreads=1\nort\.env\.wasm\.wasmPaths=[^\n]+/,'')
 replace(worker,'runtime(ort,data.compact)','nativeRuntime('+(worker==='rhythm-worker.js')+',data.compact)')
}
rmSync('dist/ort',{recursive:true})
// A suspended WebView can throttle zero-delay timers for minutes. These
// modules already run off the UI thread and cancellation terminates the worker.
for(const module of ['lv/index.js','beat/index.js'])
 replace(module,/const nextTask\s*=.*?;/,'const nextTask=()=>Promise.resolve();')
