import {cpSync, readFileSync,writeFileSync, copyFileSync,mkdirSync} from 'node:fs'
const dir='src-tauri/gen/android/app/src/main'
const kotlin=dir+'/java/org/openmusictools/chordflow'
cpSync('src-tauri/icons/android',dir+'/res',{recursive:true})
mkdirSync(kotlin,{recursive:true})
copyFileSync('packaging/CheckWebView.kt',kotlin+'/CheckWebView.kt')
const manifest=dir+'/AndroidManifest.xml'
let xml=readFileSync(manifest,'utf8')
if(!xml.includes('.CheckWebView')){
 const launcher=xml.match(/<intent-filter[^>]*>(?:(?!<\/intent-filter>)[\s\S])*?android.intent.category.LAUNCHER[\s\S]*?<\/intent-filter>/)?.[0]
 if(!launcher)throw Error('Launcher filter missing')
 xml=xml.replace(launcher,'').replace('</application>',
  '<activity android:name=".CheckWebView" android:exported="true">'+launcher+'</activity></application>')
 writeFileSync(manifest,xml)
}
// Give the side-by-side test build a distinct label.
const strings=dir+'/res/values/strings.xml'
writeFileSync(strings,readFileSync(strings,'utf8').replace(/(name="app_name">)[^<]*/, '$1Chord Flow Beta'))
