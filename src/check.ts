export function missing(){
 const APIs=['Worker','OfflineAudioContext','WebAssembly','structuredClone','AbortController']
 const absent=APIs.filter(k=>!(k in globalThis))
 if(!globalThis.crypto?.subtle)absent.push('Web Crypto (HTTPS)')
 if(!globalThis.AbortSignal?.prototype.throwIfAborted)absent.push('AbortSignal.throwIfAborted')
 if(import.meta.env.VITE_FLOW_NATIVE!=='1'&&globalThis.WebAssembly&&!WebAssembly.validate(new Uint8Array([0,97,115,109,1,0,0,0,1,5,1,96,0,1,123,3,2,1,0,10,10,1,8,0,65,0,253,15,253,98,11])))absent.push('WASM SIMD')
 return absent
}
