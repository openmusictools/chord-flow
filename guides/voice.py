import base64,json,os,urllib.request,wave
from pathlib import Path
for device in ['phone','desktop']:
    words = ('בטלפון, נוגעים' if device=='phone' else 'במחשב, לוחצים') + ''' על פתיחת שיר ובוחרים קובץ שמע. האקורדים מופיעים תחילה, ואחריהם הפעימות. מתחילים לנגן ועוקבים אחרי האקורד שבמרכז. רוצים לתרגל מעבר מסוים? בוחרים אקורד כדי לחזור אליו. בתפריט אפשר להחליף בין שמות התווים באותיות לבין דו רה מי, ולמצוא את הניתוחים השמורים.'''
    payload={'contents':[{'parts':[{'text':'קרא בעברית ישראלית ברורה וחברותית, בקצב נינוח. אמור רק את הטקסט הבא. '+words}]}],'generationConfig':{'responseModalities':['AUDIO'],'speechConfig':{'voiceConfig':{'prebuiltVoiceConfig':{'voiceName':'Kore'}}}}}
    request=urllib.request.Request('https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-preview-tts:generateContent',json.dumps(payload).encode(),{'Content-Type':'application/json','x-goog-api-key':os.environ['GEMINI'].strip()})
    with urllib.request.urlopen(request,timeout=120) as result:
        audio=json.load(result)['candidates'][0]['content']['parts'][0]['inlineData']['data']
    with wave.open(device+'.wav','wb') as f:
        f.setparams((1,2,24000,0,'NONE','NONE'))
        f.writeframes(base64.b64decode(audio))
