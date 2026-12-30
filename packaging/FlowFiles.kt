package org.openmusictools.chordflow

import android.app.*
import android.content.*
import android.net.Uri
import android.os.Build
import android.os.BatteryManager
import android.provider.OpenableColumns
import android.provider.Settings
import android.webkit.WebView
import androidx.webkit.*
import org.json.JSONObject
import org.json.JSONArray
import java.util.concurrent.Executors

class FlowFiles(private val host: MainActivity) {
    private val cr = host.contentResolver
    private val slots=java.util.concurrent.Semaphore(4)
    private val pool = Executors.newSingleThreadExecutor()
    private val pending = mutableListOf<String>()
    private val grants = mutableSetOf<String>()
    private var picker: ((JSONArray)->Unit)? = null
    private var web: WebView? = null
    private val channels = mapOf("item" to "ניתוח קובץ", "queue" to "סיום התור","playing" to "נגינה")
    private fun info(uri: Uri): JSONObject {
        require(uri.scheme == "content")
        val path=uri.toString()
        runCatching {cr.takePersistableUriPermission(uri,Intent.FLAG_GRANT_READ_URI_PERMISSION)}
        grants.add(path)
        val title=runCatching {cr.query(uri,arrayOf(OpenableColumns.DISPLAY_NAME),null,null,null)?.use {if(it.moveToFirst()) it.getString(0) else null}}.getOrNull()
        return JSONObject().put("path",path).put("name",title?:"audio")
    }
    private var target:JSONObject?=null
    fun back(){
        val view=web ?: return run { host.moveTaskToBack(true); Unit }
        view.evaluateJavascript("!window.dispatchEvent(new Event('flow-back',{cancelable:true}))"){
            if(it=="false"&&!host.isFinishing)host.moveTaskToBack(true)
        }
    }
    fun receive(intent: Intent?) {
        if(intent?.action==ROUTE){
            val route=intent.getStringExtra("target")?:return
            if(route !in listOf("queue","failed","saved","player","song"))return
            // Do not grant URI access here. The normal read operation enforces
            // existing grants, including when launched by an external intent.
            target=JSONObject().put("route",route).put("path",intent.getStringExtra("path").orEmpty())
                .put("name",intent.getStringExtra("name").orEmpty())
            intent.action=null
            web?.evaluateJavascript("window.dispatchEvent(new Event('flow-open'))",null)
            return
        }
        val uri=intent?.data ?: return
        if(intent.action!=Intent.ACTION_VIEW || uri.scheme!="content")return
        val clip=intent.clipData
        if(clip!=null && clip.itemCount>1){
            for(i in 0 until clip.itemCount)clip.getItemAt(i).uri?.let{if(it.scheme=="content")pending.add(it.toString())}
        }else pending.add(uri.toString())
        intent.clipData=null
        intent.data=null
        web?.evaluateJavascript("window.dispatchEvent(new Event('flow-open'))",null)
    }
    private var sharePDF=false
    private var saving: Pair<String,(Any)->Unit>? = null
    fun saved(uri: Uri?) {
        val (text,reply)=saving ?: return
        saving=null
        val share=sharePDF
        sharePDF=false
        if(uri==null){reply("cancelled");return}
        pool.execute {
            val result:Any=try {
                require(uri.scheme=="content")
                cr.openOutputStream(uri,"wt")!!.bufferedWriter(Charsets.UTF_8).use {it.write(text)}
                "saved"
            }catch(e:Exception){false}
            host.runOnUiThread {
                if(share&&result=="saved")runCatching{
                    val send=Intent(Intent.ACTION_SEND).apply{
                        type="application/pdf"
                        putExtra(Intent.EXTRA_STREAM,uri)
                        clipData=ClipData.newRawUri("PDF",uri)
                        addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
                    }
                    host.startActivity(Intent.createChooser(send,"שיתוף PDF"))
                }
                reply(result)
            }
        }
    }
    fun picked(data: Intent?){
        val list=JSONArray()
        data?.data?.let { if(it.scheme=="content") list.put(info(it)) }
        data?.clipData?.let { clip -> for(i in 0 until clip.itemCount) {
            val uri=clip.getItemAt(i).uri
            if(uri?.scheme=="content")list.put(info(uri))
        }}
        picker?.invoke(list)
        picker=null
    }
    private var playback:PlaybackService?=null
    private val connection=object:ServiceConnection{
        override fun onServiceConnected(name:ComponentName,binder:android.os.IBinder){
            playback=(binder as PlaybackService.Local).service
            playback?.changed={state->web?.evaluateJavascript("window.dispatchEvent(new CustomEvent('flow-player',{detail:$state}))",null)}
        }
        override fun onServiceDisconnected(name:ComponentName){playback=null}
    }
    private val powerEvents=object:BroadcastReceiver(){
        override fun onReceive(context:Context,intent:Intent){
            if(intent.action==Intent.ACTION_POWER_CONNECTED){
                host.window.decorView.postDelayed({AnalysisService.signal?.invoke("flow-power")},1000)
            }else AnalysisService.signal?.invoke("flow-power")
        }
    }
    fun close(){
        playback?.changed=null
        runCatching{host.unbindService(connection)}
        runCatching{host.unregisterReceiver(powerEvents)}
        host.stopService(Intent(host,AnalysisService::class.java))
        NightService.signal=null
        AnalysisService.signal=null
        pool.shutdown();web=null
    }
    private val nm by lazy {host.getSystemService(NotificationManager::class.java)}
    private val mediaPermission get()=if(Build.VERSION.SDK_INT>=33)"android.permission.READ_MEDIA_AUDIO" else "android.permission.READ_EXTERNAL_STORAGE"
    private fun statuses():JSONObject {
        if(Build.VERSION.SDK_INT>=26)for((id,name) in channels)
            nm.createNotificationChannel(NotificationChannel(id,name,NotificationManager.IMPORTANCE_LOW))
        val result=JSONObject()
        result.put("media",host.checkSelfPermission(mediaPermission)==0)
        result.put("battery",host.getSystemService(android.os.PowerManager::class.java).isIgnoringBatteryOptimizations(host.packageName))
        result.put("restricted",android.os.Build.VERSION.SDK_INT>=28&&host.getSystemService(android.app.ActivityManager::class.java).isBackgroundRestricted)
        result.put("notifications",nm.areNotificationsEnabled())
        for(id in channels.keys)result.put(id,nm.areNotificationsEnabled()&&(Build.VERSION.SDK_INT<26||nm.getNotificationChannel(id).importance>0))
        return result
    }
    private var analyzing=false
    fun keepProcessing(){
        if(analyzing)web?.let{it.onResume();it.resumeTimers()}
    }
    fun refreshPermissions(){web?.evaluateJavascript("window.dispatchEvent(new Event('flow-permissions'))",null)}
    private fun notify(kind:String, text:String){
        val name=channels.getValue(kind)
        if(!statuses().getBoolean(kind))return
        val b=if(Build.VERSION.SDK_INT>=26) Notification.Builder(host,kind) else Notification.Builder(host)
        val open=flowTarget(host,if(kind=="queue")"saved" else "player")
        val id=if(kind=="item")100+(android.os.SystemClock.elapsedRealtime()%100000000).toInt() else 2
        nm.notify(id,b.setSmallIcon(android.R.drawable.ic_media_play).setContentIntent(open)
            .setContentTitle(name).setContentText(text).setAutoCancel(true).build())
    }
    private fun printPDF(name:String,text:String){
        require(text.startsWith("%PDF-"))
        val manager=host.getSystemService(Context.PRINT_SERVICE) as android.print.PrintManager
        manager.print(name,object:android.print.PrintDocumentAdapter(){
            override fun onLayout(old:android.print.PrintAttributes?,newAttrs:android.print.PrintAttributes,
                cancel:android.os.CancellationSignal,callback:LayoutResultCallback,extras:android.os.Bundle?){
                if(cancel.isCanceled)callback.onLayoutCancelled()
                else callback.onLayoutFinished(android.print.PrintDocumentInfo.Builder(name)
                    .setContentType(android.print.PrintDocumentInfo.CONTENT_TYPE_DOCUMENT).build(),old!=newAttrs)
            }
            override fun onWrite(ranges:Array<out android.print.PageRange>,fd:android.os.ParcelFileDescriptor,
                cancel:android.os.CancellationSignal,callback:WriteResultCallback){
                pool.execute{
                    try{
                        android.os.ParcelFileDescriptor.AutoCloseOutputStream(fd).use{it.write(text.toByteArray(Charsets.US_ASCII))}
                        if(cancel.isCanceled)callback.onWriteCancelled()
                        else callback.onWriteFinished(arrayOf(android.print.PageRange.ALL_PAGES))
                    }catch(e:Exception){callback.onWriteFailed("ההדפסה נכשלה")}
                }
            }
        },null)
    }
    fun attach(view:WebView){
        web=view
        host.bindService(Intent(host,PlaybackService::class.java),connection,Context.BIND_AUTO_CREATE)
        NightService.signal={
            host.runOnUiThread {web?.evaluateJavascript("window.dispatchEvent(new Event('flow-night'))",null)}
        }
        AnalysisService.signal={name->view.evaluateJavascript("window.dispatchEvent(new Event('$name'))",null)}
        host.registerReceiver(powerEvents,IntentFilter().apply{
            addAction(Intent.ACTION_POWER_CONNECTED)
            addAction(Intent.ACTION_POWER_DISCONNECTED)
        })
        WebViewCompat.addWebMessageListener(view,"FlowFiles",setOf("https://tauri.localhost")) { _,m,_,main,r ->
            if(!main)return@addWebMessageListener
            val q=JSONObject(m.data?:"{}")
            val id=q.getInt("id")
            fun reply(value:Any){r.postMessage(JSONObject().put("id",id).put("value",value).toString())}
            try{
                when(q.getString("op")){
                    "nightStart","nightAppend","nightPlan" -> {
                        val items=q.getJSONArray("items")
                        val stored=cr.persistedUriPermissions.filter{it.isReadPermission}.map{it.uri.toString()}.toSet()
                        for(i in 0 until items.length()){
                            val item=items.getJSONObject(i)
                            val path=item.getString("path")
                            if(item.getString("state")=="ממתין"&&path !in grants&&path !in stored)item.put("state","נדרשת בחירה מחדש")
                        }
                        if(q.getString("op")=="nightPlan")NightService.plan(host,items,q.optBoolean("enabled"),q.optBoolean("hidden"))
                        else if(q.getString("op")=="nightAppend")NightService.append(host,items)
                        else NightService.start(host,items,q.optBoolean("automatic"),q.optBoolean("hidden"),q.optBoolean("single"))
                        reply(true)
                    }
                    "nightPause" -> {NightService.pause(host,q.optBoolean("interrupt"));reply(true)}
                    "nightNoResume" -> {NightService.resumeQueue=false;reply(true)}
                    "nightStatus" -> reply(NightService.snapshot(host))
                    "nightResult" -> {
                        val hash=q.getString("hash")
                        require(hash.matches(Regex("[a-f0-9]{64}")))
                        pool.execute{
                            val value=runCatching{JSONObject(java.io.File(host.filesDir,"night/$hash.json").readText())}.getOrNull()
                            host.runOnUiThread{reply(value?:JSONObject.NULL)}
                        }
                    }
                    "nightFrame" -> {
                        val hash=q.getString("hash")
                        require(hash.matches(Regex("[a-f0-9]{64}")))
                        pool.execute{
                            val scores=runCatching{
                                val result=JSONObject()
                                for((suffix,widths) in listOf("lv" to listOf(73,13,4,4,3,3),"bt" to listOf(1,1))){
                                    val file=java.io.File(host.filesDir,"night/$hash.$suffix")
                                    if(!file.exists())continue
                                    java.io.RandomAccessFile(file,"r").use{data->
                                        val total=data.length()/4/widths.sum()
                                        val frame=q.getInt(suffix).toLong().coerceIn(0L,total-1)
                                        var base=0L
                                        val heads=JSONArray()
                                        for(width in widths){
                                            data.seek((base+frame*width)*4)
                                            val values=JSONArray()
                                            val count=if(suffix=="lv")minOf(q.optInt("count",1).coerceIn(1,32),(total-frame).toInt()) else 1
                                            val bytes=ByteArray(count*width*4)
                                            data.readFully(bytes)
                                            val floats=java.nio.ByteBuffer.wrap(bytes).order(java.nio.ByteOrder.LITTLE_ENDIAN).asFloatBuffer()
                                            repeat(count*width){values.put(floats.get().toDouble())}
                                            heads.put(values);base+=total*width
                                        }
                                        result.put(suffix,heads)
                                    }
                                }
                                result
                            }.getOrNull()
                            host.runOnUiThread{reply(scores?:false)}
                        }
                    }
                    "nightClear" -> {
                        require(!NightService.running)
                        java.io.File(host.filesDir,"night").listFiles()?.forEach{it.delete()}
                        NightService.prefs(host).edit().clear().apply()
                        reply(true)
                    }
                    "player" -> {
                        if(q.getString("cmd")=="load"){
                            val path=q.getString("path")
                            require(path in grants || cr.persistedUriPermissions.any{it.uri.toString()==path&&it.isReadPermission})
                        }
                        checkNotNull(playback).command(q)
                        reply(true)
                    }
                    "save" -> {
                        check(saving==null)
                        val name=q.getString("name")
                        if(q.optString("pdfAction")=="print"){
                            printPDF(name,q.getString("text"))
                            reply(true)
                            return@addWebMessageListener
                        }
                        sharePDF=q.optString("pdfAction")=="share"&&name.endsWith(".pdf")
                        saving=q.getString("text") to ::reply
                        try {
                            host.startActivityForResult(Intent(Intent.ACTION_CREATE_DOCUMENT).apply {
                                addCategory(Intent.CATEGORY_OPENABLE)
                                type=when(name.substringAfterLast('.')){
                                    "json"->"application/json"
                                    "pdf"->"application/pdf"
                                    "csv"->"text/csv"
                                    "txt"->"text/plain"
                                    else->"application/octet-stream"
                                }
                                putExtra(Intent.EXTRA_TITLE,name)
                            },814)
                        }catch(e:Exception){saving=null;reply(false)}
                    }
                    "background" -> {
                        val service=Intent(host,AnalysisService::class.java)
                        analyzing=q.getBoolean("active")
                        if(analyzing){
                            keepProcessing()
                            if(Build.VERSION.SDK_INT>=26) host.startForegroundService(service) else host.startService(service)
                        }else host.stopService(service)
                        reply(true)
                    }
                    "pick" -> {
                        check(picker==null)
                        picker={ reply(it) }
                        host.startActivityForResult(Intent(Intent.ACTION_OPEN_DOCUMENT).apply {
                            addCategory(Intent.CATEGORY_OPENABLE)
                            type="audio/*"
                            putExtra(Intent.EXTRA_ALLOW_MULTIPLE,q.optBoolean("multiple"))
                        },811)
                    }
                    "open" -> {
                        val list=JSONArray()
                        for(path in pending)list.put(info(Uri.parse(path)))
                        pending.clear()
                        target?.let{list.put(it)}
                        target=null
                        reply(list)
                    }
                    "read" -> {
                        val path=q.getString("path")
                        val uri=Uri.parse(path)
                        require(path in grants || cr.persistedUriPermissions.any{it.uri==uri&&it.isReadPermission})
                        val metadataOnly=q.optBoolean("metadataOnly")
                        pool.execute{
                            try {
                                val digest=java.security.MessageDigest.getInstance("SHA-256")
                                var size=0L
                                cr.openInputStream(uri)!!.use { stream ->
                                    val buf=ByteArray(196608)
                                    while(true){
                                        val len=stream.read(buf)
                                        if(len<0)break
                                        size+=len
                                        require(size<=536870912)
                                        digest.update(buf,0,len)
                                        if(metadataOnly)continue
                                        val payload=java.nio.ByteBuffer.allocate(4+len).order(java.nio.ByteOrder.LITTLE_ENDIAN).putInt(id).put(buf,0,len).array()
                                        // Keep at most four buffers waiting for the UI thread.
                                        slots.acquire()
                                        host.runOnUiThread {try{r.postMessage(payload)}finally{slots.release()}}
                                    }
                                }
                                val hex=digest.digest().joinToString(""){"%02x".format(it.toInt() and 255)}
                                require(size>0L)
                                host.runOnUiThread {reply(hex)}
                            }catch(e:Exception){host.runOnUiThread {reply(false)}}
                        }
                    }
                    "hot" -> reply(Build.VERSION.SDK_INT>=29 && host.getSystemService(android.os.PowerManager::class.java).currentThermalStatus>=android.os.PowerManager.THERMAL_STATUS_SEVERE)
                    "screen" -> {
                        val active=q.optBoolean("active")
                        host.runOnUiThread { host.window.decorView.keepScreenOn=active }
                        reply(true)
                    }
                    "charging" -> reply(NightService.plugged(host))
                    "notify" -> { android.util.Log.i("FlowAnalysis","completed "+q.getString("kind")); notify(q.getString("kind"),q.getString("text")); reply(true) }
                    "statuses" -> reply(statuses())
                    "settings" -> {
                        host.startActivity(Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS,Uri.parse("package:"+host.packageName)))
                        reply(true)
                    }
                    "media" -> {
                        host.requestPermissions(arrayOf(mediaPermission),812)
                        reply(true)
                    }
                    "battery" -> {host.startActivity(Intent(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS)); reply(true)}
                    "notifications" -> {
                        if(Build.VERSION.SDK_INT>=33&&host.checkSelfPermission("android.permission.POST_NOTIFICATIONS")!=0)
                            host.requestPermissions(arrayOf("android.permission.POST_NOTIFICATIONS"),813)
                        else if(Build.VERSION.SDK_INT>=26)
                            host.startActivity(Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS).putExtra(Settings.EXTRA_APP_PACKAGE,host.packageName))
                        else host.startActivity(Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS,Uri.parse("package:"+host.packageName)))
                        reply(true)
                    }
                    else -> reply(false)
                }
            } catch(e:Exception){reply(false)}
        }
    }
}
