import base64,json,os,urllib.request,wave
from pathlib import Path
for device in ['phone','desktop']:
    words = ('בטלפון, נוגעים' if device=='phone' else 'במחשב, לוחצים') + ''' על פתיחת שיר ובוחרים קובץ שמע מהמכשיר. הניתוח מתבצע אצלכם, והשיר נשאר פרטי. בהתחלה מופיעים האקורדים לפי הסדר. כשהקצב מוכן, כל פעימה מקבלת משבצת משלה. קוראים את הטבלה משמאל לימין. הרווחים מפרידים בין תיבות, וקו אלכסוני מסמן שממשיכים לנגן את האקורד הקודם. בכל שורה חדשה שם האקורד חוזר כדי שיהיה קל להתמצא. עכשיו נתחיל לנגן ונעקוב אחרי ההדגשה. כדי לחזור למעבר מסוים, נלחץ על המשבצת שלו. רוצים יותר מקום לטבלה? אפשר להסתיר את האקורד המתנגן ולהחזיר אותו בכל רגע. בתפריט נוכל להפעיל תצוגת דרגות. הספרות הרומיות מראות את מיקום השורש בסולם המשוער, גם אם סוג האקורד משתנה. אפשר גם לעבור לשמות דו רה מי. בפרטי השיר נבדוק את נתוני הניתוח. כדי לשמור אותם בקובץ, נבחר את הפורמט הרצוי ונלחץ על ייצוא. לניתוח נוסף של שיר שכבר שמרנו אין צורך להמתין. נפתח את התפריט ונבחר בניתוחים שמורים. שם נמצא גם אפשרויות לגיבוי ולייבוא של הספרייה. הגיבוי מכיל את תוצאות הניתוח, לכן חשוב לשמור בנפרד גם את קובצי השמע המקוריים.'''
    parts=[]
    import re,time
    for section in re.split(r'(?=עכשיו נתחיל|בתפריט נוכל|בפרטי השיר)',words):
        cache=Path('/tmp',str(hash(section))+'.pcm')
        if not cache.exists():
            for attempt in range(3):
                try:
                    payload={'contents':[{'parts':[{'text':'קרא בעברית ישראלית ברורה וחברותית, בקצב נינוח. אמור רק את הטקסט הבא. '+section}]}],'generationConfig':{'responseModalities':['AUDIO'],'speechConfig':{'voiceConfig':{'prebuiltVoiceConfig':{'voiceName':'Kore'}}}}}
                    request=urllib.request.Request('https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-preview-tts:generateContent',json.dumps(payload).encode(),{'Content-Type':'application/json','x-goog-api-key':os.environ['GEMINI'].strip()})
                    with urllib.request.urlopen(request,timeout=120) as result:
                        audio=json.load(result)['candidates'][0]['content']['parts'][0]['inlineData']['data']
                    cache.write_bytes(base64.b64decode(audio))
                    break
                except Exception:
                    if attempt==2:raise
                    time.sleep(6)
        parts.append(cache.read_bytes())
    with wave.open(device+'.wav','wb') as f:
        f.setparams((1,2,24000,0,'NONE','NONE'))
        f.writeframes(b''.join(parts))
