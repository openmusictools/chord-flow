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
writeFileSync(strings,readFileSync(strings,'utf8').replace(/(name="app_name">)[^<]*/, '$1Chord Flow'))

copyFileSync('packaging/MainActivity.kt',kotlin+'/MainActivity.kt')
const gradle=dir+'/../../build.gradle.kts'
const original=readFileSync(gradle,'utf8')
if(!original.includes('onnxruntime-android')){
 const updated=original.replace('applicationId = "org.openmusictools.chordflow"','applicationId = "org.openmusictools.chordflow.native03"')
  .replace(/versionCode = .*/, 'versionCode = 201099')
  .replace(/versionName = .*/, 'versionName = "2.1.1-beta.1"')
  .replace('dependencies {','dependencies {\n    implementation("com.microsoft.onnxruntime:onnxruntime-android:1.23.2")\n    implementation("androidx.webkit:webkit:1.12.1")')
 if(!updated.includes('chordflow.native03"'))throw Error('Unexpected Gradle app ID')
 writeFileSync(gradle,updated)
}
writeFileSync(dir+'/../../flow.pro','-keep class ai.onnxruntime.** { *; }\n')
mkdirSync(dir+'/res/raw',{recursive:true})
copyFileSync('public/beat/small.onnx',dir+'/res/raw/flow_beat.onnx')
copyFileSync('public/lv/lv_chordia.onnx',dir+'/res/raw/flow_chords.onnx')
copyFileSync('packaging/FlowFiles.kt',kotlin+'/FlowFiles.kt')
if(!xml.includes('android.permission.READ_MEDIA_AUDIO')){
 xml=xml.replace('<application',`<uses-permission android:name="android.permission.READ_MEDIA_AUDIO"/>
 <uses-permission android:name="android.permission.READ_EXTERNAL_STORAGE" android:maxSdkVersion="32"/>
 <uses-permission android:name="android.permission.POST_NOTIFICATIONS"/>
 <application`).replace('android:name=".CheckWebView" android:exported="true">',`android:name=".CheckWebView" android:exported="true">
 <intent-filter><action android:name="android.intent.action.VIEW"/>
 <category android:name="android.intent.category.DEFAULT"/>
 <data android:scheme="content" android:mimeType="audio/*"/></intent-filter>`)
 writeFileSync(manifest,xml)
}
copyFileSync('packaging/AnalysisService.kt',kotlin+'/AnalysisService.kt')
if(!xml.includes('.AnalysisService')){
 xml=xml.replace('<application',`<uses-permission android:name="android.permission.WAKE_LOCK"/>
 <uses-permission android:name="android.permission.FOREGROUND_SERVICE"/>
 <uses-permission android:name="android.permission.FOREGROUND_SERVICE_DATA_SYNC"/>
 <application`).replace('</application>',`<service android:name=".AnalysisService" android:exported="false" android:stopWithTask="true" android:foregroundServiceType="dataSync"/></application>`)
 writeFileSync(manifest,xml)
}
copyFileSync('packaging/PlaybackService.kt',kotlin+'/PlaybackService.kt')
if(!xml.includes('.PlaybackService')){
 xml=xml.replace('<application','<uses-permission android:name="android.permission.FOREGROUND_SERVICE_MEDIA_PLAYBACK"/><application')
 .replace('</application>','<service android:name=".PlaybackService" android:exported="false" android:foregroundServiceType="mediaPlayback"/></application>')
 writeFileSync(manifest,xml)
}
if(!xml.includes('android.intent.action.SEND')){
 xml=xml.replace('android:name=".CheckWebView" android:exported="true">',`android:name=".CheckWebView" android:exported="true">
 <intent-filter>
  <action android:name="android.intent.action.SEND"/>
  <action android:name="android.intent.action.SEND_MULTIPLE"/>
  <category android:name="android.intent.category.DEFAULT"/>
  <data android:mimeType="audio/*"/>
 </intent-filter>`)
 writeFileSync(manifest,xml)
}

// Night jobs have no dependency on WebView assets, JS or network.
import {execFileSync} from 'node:child_process'
for(const file of ['NightAnalysis','NightAudio','NightService'])
 copyFileSync('packaging/night/'+file+'.kt',kotlin+'/'+file+'.kt')
execFileSync(process.execPath,['packaging/night/plans.mjs',dir+'/assets/night'],{stdio:'inherit'})
const abi=dir+'/jniLibs/arm64-v8a'
mkdirSync(abi,{recursive:true})
const host=process.platform==='darwin'?'darwin-x86_64':process.platform==='win32'?'windows-x86_64':'linux-x86_64'
const clang=process.env.NDK_HOME+'/toolchains/llvm/prebuilt/'+host+'/bin/clang++'+(process.platform==='win32'?'.exe':'')
execFileSync(clang,['--target=aarch64-linux-android24','-std=c++17','-O3','-ffp-contract=off','-fPIC','-shared','-static-libstdc++','-Wl,-z,max-page-size=16384','-Wl,-soname,libflownight.so','-s','packaging/night/engine.cpp','-o',abi+'/libflownight.so'],{stdio:'inherit'})
if(!xml.includes('.NightService')){
 xml=xml.replace('</application>','<service android:name=".NightService" android:exported="false" android:permission="android.permission.BIND_JOB_SERVICE" android:foregroundServiceType="dataSync"/></application>')
 writeFileSync(manifest,xml)
}
writeFileSync(dir+'/../../flow.pro','-keep class org.openmusictools.chordflow.NightDSP { *; }\n',{flag:'a'})
