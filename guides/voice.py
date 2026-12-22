import base64,json,os,urllib.request,wave
from pathlib import Path
for device in ['phone','desktop']:
    words = ('בטלפון, נוגעים' if device=='phone' else 'במחשב, לוחצים') + ''' על פתיחת שיר ובוחרים קובץ שמע. אחרי הניתוח נלחץ על כפתור הנגינה ונעקוב אחרי האקורדים. אפשר לחזור לכל מעבר בלחיצה על אקורד. בפרטי השיר נמצא את הסולם המשוער, הקצב ומשך האקורדים. כדי לייצא, בוחרים פורמט ולוחצים על ייצוא. בתפריט אפשר להחליף את שמות התווים לדו רה מי, ולחזור לניתוחים ששמרנו.'''
    payload={'contents':[{'parts':[{'text':'קרא בעברית ישראלית ברורה וחברותית, בקצב נינוח. אמור רק את הטקסט הבא. '+words}]}],'generationConfig':{'responseModalities':['AUDIO'],'speechConfig':{'voiceConfig':{'prebuiltVoiceConfig':{'voiceName':'Kore'}}}}}
    request=urllib.request.Request('https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-preview-tts:generateContent',json.dumps(payload).encode(),{'Content-Type':'application/json','x-goog-api-key':os.environ['GEMINI'].strip()})
    with urllib.request.urlopen(request,timeout=120) as result:
        audio=json.load(result)['candidates'][0]['content']['parts'][0]['inlineData']['data']
    with wave.open(device+'.wav','wb') as f:
        f.setparams((1,2,24000,0,'NONE','NONE'))
        f.writeframes(base64.b64decode(audio))
