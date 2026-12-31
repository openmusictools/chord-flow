import base64,json,os,urllib.request,wave
from pathlib import Path
for line in Path('guides/sections.txt').read_text().splitlines():
    device,words=line.split('|',1)
    print(device,flush=True)
    if Path(device+'.wav').exists(): continue
    time_delay=21 if any(Path('.').glob('*.wav')) else 0
    parts=[]
    import re,time
    time.sleep(time_delay)
    for section in [words]:
        cache=Path('/tmp',str(hash(section))+'.pcm')
        if not cache.exists():
            for attempt in range(1):
                try:
                    payload={'contents':[{'parts':[{'text':'קרא בעברית ישראלית ברורה וחברותית, בקצב נינוח. אמור רק את הטקסט הבא. '+section}]}],'generationConfig':{'responseModalities':['AUDIO'],'speechConfig':{'voiceConfig':{'prebuiltVoiceConfig':{'voiceName':'Kore'}}}}}
                    request=urllib.request.Request('https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-preview-tts:generateContent',json.dumps(payload).encode(),{'Content-Type':'application/json','x-goog-api-key':os.environ['GEMINI'].strip()})
                    with urllib.request.urlopen(request,timeout=120) as result:
                        audio=json.load(result)['candidates'][0]['content']['parts'][0]['inlineData']['data']
                    cache.write_bytes(base64.b64decode(audio))
                    break
                except urllib.error.HTTPError as error:
                    print(error.code, error.reason,flush=True)
                    raise
        parts.append(cache.read_bytes())
    with wave.open(device+'.wav','wb') as f:
        f.setparams((1,2,24000,0,'NONE','NONE'))
        f.writeframes(b''.join(parts))
