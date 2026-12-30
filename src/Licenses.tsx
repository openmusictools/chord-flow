import React,{useState} from 'react'

const groups={
 'Material UI · Emotion':['licenses/material.txt'],
 'ניתוח אקורדים · LV-Chordia':['lv/LICENSE','lv/THIRD_PARTY_NOTICES.md'],
 'ניתוח קצב · Beat This!':['beat/LICENSE','beat/LICENSE.infer','beat/THIRD_PARTY_NOTICES.md'],
 'עיבוד שמע · libsoxr':['lv/assets/DEPENDENCY.txt','lv/assets/LICENSE.wrapper','lv/LICENSE.soxr','lv/COPYING.LESSER','licenses/wasm-audio-resampler.txt'],
 'הרצת המודלים · ONNX Runtime':['licenses/onnxruntime.txt','licenses/onnxruntime-notices.txt','licenses/ort-rust-MIT.txt','licenses/ort-rust-Apache.txt'],
 'מילון אקורדים · Chord Lab, chords-db, Tonal':['chords-db-LICENSE.txt','lab/LICENSE','lab/js/vendor/TONAL-LICENSE.txt'],
 'ממשק · React ו־Tauri':['licenses/react.txt','licenses/react-dom.txt','licenses/scheduler.txt','licenses/tauri-api-MIT.txt','licenses/tauri-api-Apache.txt'],
 'גופנים · SIL OFL':['Heebo','Nunito','JetBrainsMono','Cormorant'].map(name=>'lab/assets/fonts/OFL-'+name+'.txt')
}

const terms={
 MIT:'ניתנת ללא תשלום לכל אדם המקבל עותק של התוכנה והתיעוד הנלווה רשות לפעול בהם ללא הגבלה, לרבות שימוש, העתקה, שינוי, מיזוג, פרסום, הפצה, הענקת רישיונות משנה ומכירת עותקים, ולהתיר זאת גם למי שהתוכנה נמסרה להם. יש לכלול את הודעת זכויות היוצרים ואת הודעת ההרשאה בכל עותק או חלק מהותי של התוכנה. התוכנה מסופקת כפי שהיא, ללא אחריות מפורשת או משתמעת, לרבות סחירות, התאמה למטרה מסוימת ואי־הפרה. המחברים ובעלי הזכויות לא יישאו באחריות לתביעה, נזק או חבות אחרת, בחוזה, בעוולה או בכל עילה אחרת, עקב התוכנה, השימוש בה או כל פעולה אחרת בה.',
 ISC:'מותר להשתמש בתוכנה, להעתיק אותה, לשנות אותה ולהפיץ אותה לכל מטרה, בתשלום או ללא תשלום, בתנאי שהודעת זכויות היוצרים והודעת הרשאה זו יופיעו בכל העותקים. התוכנה מסופקת כפי שהיא. המחבר מסיר כל אחריות, לרבות אחריות משתמעת לסחירות ולהתאמה. המחבר לא יישא באחריות לנזק מיוחד, ישיר, עקיף או תוצאתי, או לאובדן שימוש, נתונים או רווחים, עקב חוזה, רשלנות או עוולה אחרת הקשורים בשימוש בתוכנה או בביצועיה.',
 'SIL OFL 1.1':'מותר להשתמש בגופנים, ללמוד אותם, להעתיקם, לאחדם, להטמיעם, לשנותם ולהפיצם. אין למכור את הגופנים לבדם. מותר לצרפם לתוכנה בתנאי שנשמרים הודעות זכויות היוצרים והרישיון. שם שמור מחייב אישור בכתב לשימוש בגרסה שונה. אין להשתמש בשמות המחברים לקידום גרסה שונה ללא רשות מלבד מתן קרדיט. הגופנים והגרסאות ששונו נשארים ברישיון זה, אך מסמכים שנוצרו באמצעותם אינם כפופים לו. הפרת התנאים מבטלת את הרישיון. הגופנים מסופקים ללא אחריות.',
 'LGPL 2.1 ואילך':'ספריית SoX Resampler היא תוכנה חופשית. אפשר להפיץ אותה ולשנות אותה לפי הרישיון הציבורי הכללי המוקטן של GNU שפרסמה קרן התוכנה החופשית, גרסה 2.1 או כל גרסה מאוחרת יותר לבחירתכם. הספרייה מופצת בתקווה שתועיל אך ללא אחריות, לרבות אחריות משתמעת לסחירות או להתאמה למטרה מסוימת. תנאי ההפצה כוללים הוראות בדבר קוד מקור, שינויים ואפשרות להחליף את הספרייה או לקשר מחדש. ראו את הנוסח המלא המצורף.',
 'Apache 2.0':'הרישיון מעניק זכויות שימוש, העתקה, שינוי והפצה וכן רישיון פטנטים בתנאים המפורטים בו. בהפצה יש לצרף את הרישיון, לסמן קבצים ששונו, לשמר הודעות ייחוס רלוונטיות ולכלול את הודעות NOTICE הנדרשות. אין הרשאה כללית לשימוש בסימני מסחר. פתיחת הליך פטנטים מסוים יכולה להביא לסיום רישיון הפטנטים. היצירה מסופקת כפי שהיא, בכפוף להגבלות האחריות בנוסח המקורי.'
}
function Source({path}:{path:string}){
 const [text,set]=useState('')
 return <details onToggle={e=>{
  if(e.currentTarget.open&&!text)fetch('./'+path).then(r=>{if(!r.ok)throw Error();return r.text()}).then(set).catch(()=>set('לא זמין'))
 }}><summary dir="ltr">{path.split('/').pop()}</summary><pre dir="ltr">{text}</pre></details>
}
export function Licenses(){
 return <div className="songDetails">
 <p>התרגומים והתקצירים בעברית נועדו לעיון בלבד. הנוסח המקורי של כל רישיון הוא הקובע.</p>
 <h3>רכיבים ומסמכי מקור</h3>
 {Object.entries(groups).map(([label,paths])=><details key={label}><summary>{label}</summary>{paths.map(path=><Source path={path} key={path}/>)}</details>)}
 <h3>תנאי שימוש בעברית</h3>
 {Object.entries(terms).map(([key,value])=><details key={key}><summary>{key}</summary><p>{value}</p></details>)}
 </div>
}
