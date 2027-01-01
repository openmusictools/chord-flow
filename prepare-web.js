import {readFileSync,rmSync,accessSync} from 'node:fs'
// The pinned ORT bundle loads the JSEP binary even with the CPU provider.
const ort='web-dist/ort/'
if(!readFileSync(ort+'ort.min.mjs','utf8').includes('ort-wasm-simd-threaded.jsep.mjs'))
  throw Error('Review ORT runtime files before packaging')
for(const ext of ['mjs','wasm']){
  accessSync(ort+'ort-wasm-simd-threaded.jsep.'+ext)
  for(const variant of ['','.asyncify'])
    rmSync(ort+'ort-wasm-simd-threaded'+variant+'.'+ext,{force:true})
}
for(const path of ['lab/index.html','lv/lv_chordia.onnx','lv/assets/soxr.wasm'])
  accessSync('web-dist/'+path)

import {createHash} from 'node:crypto'
import {statSync,readdirSync,writeFileSync} from 'node:fs'
const dir='web-dist/'
const manifest={
  name:'Chord Flow',short_name:'Chord Flow',lang:'he',dir:'rtl',
  file_handlers:[{action:'./',accept:{'audio/mpeg':['.mp3'],'audio/wav':['.wav'],'audio/flac':['.flac'],'audio/ogg':['.ogg','.opus'],'audio/mp4':['.m4a']}}],
  start_url:'./',scope:'./',display:'standalone',
  background_color:'#f5f7ff',theme_color:'#6554dc',
  icons:[192,512].map(n=>({src:'icons/'+n+'x'+n+'.png',sizes:n+'x'+n,type:'image/png'}))
}
for(const icon of manifest.icons)accessSync(dir+icon.src)
writeFileSync(dir+'flow.webmanifest',JSON.stringify(manifest))
const page=dir+'index.html'
writeFileSync(page,readFileSync(page,'utf8').replace('</head>','<link rel="manifest" href="./flow.webmanifest"></head>'))
const files=readdirSync(dir,{recursive:true,withFileTypes:true})
  .filter(entry=>entry.isFile()).map(entry=>entry.parentPath.replaceAll('\\','/').replace(/^web-dist\/?/,'')+'/'+entry.name)
  .map(path=>path.replace(/^\//,'')).sort()
// Count the actual offline manifest, including the size tag itself.
const placeholder='<meta name="offline-bytes" content="000000000000">'
const size=files.reduce((n,file)=>n+statSync(dir+file).size,Buffer.byteLength(placeholder))
writeFileSync(page,readFileSync(page,'utf8').replace('</head>',placeholder.replace('000000000000',String(size).padStart(12,'0'))+'</head>'))
const hash=createHash('sha256')
for(const file of files)hash.update(file).update(readFileSync(dir+file))
const worker=readFileSync('offline-worker.js','utf8')
const revision=hash.update(worker).digest('hex')
writeFileSync(dir+'sw.js','const revision="'+revision+'",files='+JSON.stringify(files)+';\n'+worker)
