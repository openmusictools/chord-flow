"""Pass local recordings as arguments for private testing. CI uses isolated exercises."""
import sys, os, io, wave, http.server, threading, time, json, subprocess, shutil
import numpy as np
from playwright.sync_api import sync_playwright

class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self,*args): pass
files=[os.path.abspath(f) for f in sys.argv[1:]]
os.chdir(os.getenv("FLOW_DIST","web-dist"))
srv=http.server.ThreadingHTTPServer(("127.0.0.1",0),Quiet)
threading.Thread(target=srv.serve_forever,daemon=True).start()
base="http://127.0.0.1:"+str(srv.server_port)
results=[]
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=shutil.which("chromium") or shutil.which("google-chrome"))
    for idx in range(len(files) or 4):
        x=np.arange(16*22050)/22050
        y=sum(np.sin(2*np.pi*220*2**((idx+(0,3+idx%2,7)[j])/12)*x*h)/h for j in range(3) for h in range(1,5))
        buf=io.BytesIO()
        with wave.open(buf,"wb") as wav:
            wav.setparams((1,2,22050,0,"NONE","NONE"))
            wav.writeframes((y*(.08-.04*((x%2)>.48))*np.exp(-3*(x%.5))*32767).astype("<i2").tobytes())
        result={}
        for quick in [bool(idx%2),not bool(idx%2)]:
            page=browser.new_page()
            page.set_default_timeout(600000)
            page.goto(base)
            page.get_by_text("גיטרה",exact=True).click()
            page.evaluate("v=>localStorage.flowPreferences=JSON.stringify({...JSON.parse(localStorage.flowPreferences),quick:v})",quick)
            page.reload()
            page.evaluate("""()=>{window.early=null;new MutationObserver(()=>{
             const draft=document.querySelector('.draft2')
             if(draft&&!window.early)window.early={key:draft.querySelector('bdi').textContent,chords:Array.from(draft.querySelectorAll('button'),b=>b.textContent)}
            }).observe(document.body,{subtree:true,childList:true})}""")
            start=time.monotonic()
            page.locator("input[type=file]").first.set_input_files(files[idx] if files else dict(name="exercise.wav",mimeType="audio/wav",buffer=buf.getvalue()))
            page.wait_for_selector('.rhythm')
            page.wait_for_selector('[role=status][aria-busy=false]',state='attached')
            result['preview' if quick else 'baseline']=time.monotonic()-start
            if quick:
                early=page.evaluate("window.early") or dict(key=None,chords=[])
                result['key_match']=early['key']==page.locator('nav.options b').first.text_content()
                rows=page.evaluate("""()=>new Promise(resolve=>{
                 const db=indexedDB.open('chord-flow')
                 db.onsuccess=()=>{const req=db.result.transaction('analysis').objectStore('analysis').getAll()
                 req.onsuccess=()=>{const d=req.result.find(v=>v.type==='chords')
                 resolve(Array.from(d.ids,(id,i)=>[d.ends[i]-(d.ends[i-1]||0),d.dictionary[id]]))}}
                })""")
                script="""import {label} from '../src/music.ts'; const totals={};for(const [s,c] of JSON.parse(process.argv[1]))if(c!=='N'){const n=label(c,0,true);totals[n]=(totals[n]||0)+s};console.log(JSON.stringify(Object.keys(totals).sort((a,b)=>totals[b]-totals[a]).slice(0,6)))"""
                full=set(json.loads(subprocess.check_output(['node','--input-type=module','-e',script,json.dumps(rows)])))
                draft=set(early['chords'])
                result['chord_overlap']=len(full&draft)/max(1,len(full|draft))
            page.close()
        print(result,flush=True)
        results.append(result)
def avg(k):return sum(r[k] for r in results)/len(results)
summary=("Local recordings." if files else "Isolated exercises only.")+f" Total overhead {avg('preview')/avg('baseline')-1:.2%}, key {avg('key_match'):.2%}, chord Jaccard {avg('chord_overlap'):.2%}"
print(summary)
if os.getenv("GITHUB_STEP_SUMMARY"):
    with open(os.environ["GITHUB_STEP_SUMMARY"],"a") as out:print(summary,file=out)
