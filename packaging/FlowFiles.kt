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
    private val pool = Executors.newSingleThreadExecutor()
    private val pending = mutableListOf<String>()
    private val grants = mutableSetOf<String>()
    private var picker: ((JSONArray)->Unit)? = null
    private var web: WebView? = null
    private val channels = mapOf("item" to "ניתוח קובץ", "queue" to "סיום התור")
    private fun info(uri: Uri): JSONObject {
        require(uri.scheme == "content")
        val path=uri.toString()
        runCatching {cr.takePersistableUriPermission(uri,Intent.FLAG_GRANT_READ_URI_PERMISSION)}
        grants.add(path)
        val title=runCatching {cr.query(uri,arrayOf(OpenableColumns.DISPLAY_NAME),null,null,null)?.use {if(it.moveToFirst()) it.getString(0) else null}}.getOrNull()
        return JSONObject().put("path",path).put("name",title?:"audio")
    }
    fun receive(intent: Intent?) {
        val uri=intent?.data ?: return
        if(intent.action!=Intent.ACTION_VIEW || uri.scheme!="content")return
        pending.add(uri.toString())
        intent.data=null
        web?.evaluateJavascript("window.dispatchEvent(new Event('flow-open'))",null)
    }
    private var saving: Pair<String,(Any)->Unit>? = null
    fun saved(uri: Uri?) {
        val (text,reply)=saving ?: return
        saving=null
        if(uri==null){reply("cancelled");return}
        pool.execute {
            val result:Any=try {
                require(uri.scheme=="content")
                cr.openOutputStream(uri,"wt")!!.bufferedWriter(Charsets.UTF_8).use {it.write(text)}
                "saved"
            }catch(e:Exception){false}
            host.runOnUiThread {reply(result)}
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
            AnalysisService.signal?.invoke("flow-power")
        }
    }
    fun close(){
        playback?.changed=null
        runCatching{host.unbindService(connection)}
        runCatching{host.unregisterReceiver(powerEvents)}
        host.stopService(Intent(host,AnalysisService::class.java))
        AnalysisService.signal=null
        pool.shutdown();web=null
    }
    private fun notify(kind:String, text:String){
        val nm=host.getSystemService(NotificationManager::class.java)
        val name=channels.getValue(kind)
        if(Build.VERSION.SDK_INT>=26)nm.createNotificationChannel(NotificationChannel(kind,name,NotificationManager.IMPORTANCE_LOW))
        val b=if(Build.VERSION.SDK_INT>=26) Notification.Builder(host,kind) else Notification.Builder(host)
        nm.notify(if(kind=="item") 1 else 2,b.setSmallIcon(android.R.drawable.ic_media_play)
            .setContentTitle(name).setContentText(text).setAutoCancel(true).build())
    }
    fun attach(view:WebView){
        web=view
        host.bindService(Intent(host,PlaybackService::class.java),connection,Context.BIND_AUTO_CREATE)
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
                        saving=q.getString("text") to ::reply
                        try {
                            host.startActivityForResult(Intent(Intent.ACTION_CREATE_DOCUMENT).apply {
                                addCategory(Intent.CATEGORY_OPENABLE)
                                type=when(name.substringAfterLast('.')){
                                    "json"->"application/json"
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
                        if(q.getBoolean("active")){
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
                        reply(list)
                    }
                    "read" -> {
                        val path=q.getString("path")
                        val uri=Uri.parse(path)
                        require(path in grants || cr.persistedUriPermissions.any{it.uri==uri&&it.isReadPermission})
                        pool.execute{
                            try {
                                cr.openInputStream(uri)!!.use { stream ->
                                    val buf=ByteArray(196608)
                                    var size=0L
                                    while(true){
                                        val len=stream.read(buf)
                                        if(len<0)break
                                        size+=len
                                        require(size<=536870912)
                                        val payload=java.nio.ByteBuffer.allocate(4+len).order(java.nio.ByteOrder.LITTLE_ENDIAN).putInt(id).put(buf,0,len).array()
                                        view.post {r.postMessage(payload)}
                                    }
                                }
                                view.post {reply(true)}
                            }catch(e:Exception){view.post {reply(false)}}
                        }
                    }
                    "hot" -> reply(Build.VERSION.SDK_INT>=29 && host.getSystemService(android.os.PowerManager::class.java).currentThermalStatus>=android.os.PowerManager.THERMAL_STATUS_SEVERE)
                    "charging" -> reply(host.getSystemService(BatteryManager::class.java).isCharging)
                    "notify" -> { notify(q.getString("kind"),q.getString("text")); reply(true) }
                    "media" -> {
                        if(Build.VERSION.SDK_INT>=33)host.requestPermissions(arrayOf("android.permission.READ_MEDIA_AUDIO"),812)
                        else host.requestPermissions(arrayOf("android.permission.READ_EXTERNAL_STORAGE"),812)
                        reply(true)
                    }
                    "battery" -> {host.startActivity(Intent(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS)); reply(true)}
                    "notifications" -> {
                        if(Build.VERSION.SDK_INT>=33)host.requestPermissions(arrayOf("android.permission.POST_NOTIFICATIONS"),813)
                        else host.startActivity(Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS,Uri.parse("package:"+host.packageName)))
                        reply(true)
                    }
                    else -> reply(false)
                }
            } catch(e:Exception){reply(false)}
        }
    }
}
