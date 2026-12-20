"""Bridge protocol integration using ONNX CPU on desktop, not an Android device.
Run npm run build:web and npm run build:native first.
"""
import functools, http.server, io, struct, threading, wave, json
from pathlib import Path
import numpy as np
import onnxruntime as ort
from playwright.sync_api import sync_playwright

def serve(root):
    handler=functools.partial(http.server.SimpleHTTPRequestHandler,directory=root)
    httpd=http.server.ThreadingHTTPServer(('127.0.0.1',0),handler)
    threading.Thread(target=httpd.serve_forever,daemon=True).start()
    return 'http://127.0.0.1:%d/' % httpd.server_port

calls=[]
sessions={}
def infer(route):
    data=route.request.post_data_buffer
    job,kind=struct.unpack_from('<ii',data)
    assert kind in (1,2)
    opt=ort.SessionOptions()
    opt.intra_op_num_threads=opt.inter_op_num_threads=1
    opt.enable_cpu_mem_arena=opt.enable_mem_pattern=False
    if kind not in sessions:
        sessions.clear()
        path=['','lv/lv_chordia.onnx','beat/small.onnx'][kind]
        sessions[kind]=ort.InferenceSession('public/'+path,opt,providers=['CPUExecutionProvider'])
    session=sessions[kind]
    features=np.frombuffer(data,dtype='<f4',offset=8)
    if kind==1:
        inputs={'cqt':features.reshape(-1,288)}
        names=['triad','bass','seventh','ninth','eleventh','thirteenth']
    else:
        inputs={'spect':features.reshape(1,-1,128)}
        names=['beat','downbeat']
    assert features.size <= 1536*(288 if kind==1 else 128)
    calls.append((kind,features.size))
    out=session.run(names,inputs)
    route.fulfill(body=data[:4]+b''.join(a.tobytes() for a in out),content_type='application/octet-stream')

def analyze(browser,native,seconds):
    page=browser.new_page()
    if native:
        page.route('**/infer',infer)
        page.add_init_script("""window.FlowORT={async postMessage(body){
            if(!new Int32Array(body,0,2)[1])return
            const data=await (await fetch('/infer',{method:'POST',body})).arrayBuffer()
            this.onmessage({data})
        }}""")
    page.goto(serve('dist' if native else 'web-dist'))
    t=np.arange(seconds*22050)/22050
    y=sum(np.sin(2*np.pi*np.where(t%8<4,a,b)*t*h)/h for a,b in [(261.63,220),(329.63,261.63),(392,329.63)] for h in range(1,6))
    audio=io.BytesIO()
    with wave.open(audio,'wb') as w:
        w.setparams((1,2,22050,0,'NONE','NONE'))
        w.writeframes((y*.085*np.exp(-3*(t%1))*32767).astype('<i2').tobytes())
    page.locator('input[type=file]').set_input_files(dict(name='test.wav',mimeType='audio/wav',buffer=audio.getvalue()))
    page.wait_for_function("()=>document.querySelector('.rhythm,pre')",timeout=180000)
    assert not page.locator('pre').count(),page.locator('pre').first.text_content()
    with page.expect_download() as d:
        page.get_by_text('ייצוא',exact=True).click()
    result=json.loads(Path(d.value.path()).read_text())
    page.close()
    return result

with sync_playwright() as p:
    browser=p.chromium.launch(executable_path='/usr/bin/chromium')
    for seconds in [8,32]:
        native=analyze(browser,True,seconds)
        web=analyze(browser,False,seconds)
        assert {c[0] for c in calls}=={1,2}
        print(seconds,calls,flush=True)
        for key in ['beats','bars','bpm','meter']:
            a,b=native['rhythm'][key],web['rhythm'][key]
            print(key,a==b,a,b,flush=True)
            if isinstance(a,list):
                assert len(a)==len(b) and np.allclose(a,b,atol=.05)
            else:
                assert a==b
        print('chords',native['rows']==web['rows'],native['rows'],web['rows'],flush=True)
        assert [r[2] for r in native['rows']]==[r[2] for r in web['rows']]
        assert np.allclose([r[0] for r in native['rows']],[r[0] for r in web['rows']],atol=.05)
        calls.clear()
    calls.clear()
    long=analyze(browser,True,265)
    assert long['rows'][-1][1]>264 and len(long['rhythm']['beats'])>200
    print('265 seconds',len(long['rows']),len(long['rhythm']['beats']),len(calls),max(c[1] for c in calls),flush=True)
