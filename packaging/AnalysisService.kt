package org.openmusictools.chordflow

import android.app.*
import android.content.*
import android.os.*

class AnalysisService: Service() {
    companion object { var signal: ((String)->Unit)?=null }
    private var wake: PowerManager.WakeLock?=null
    private val handler=Handler(Looper.getMainLooper())
    private val expire=Runnable { finishWork() }
    private fun finishWork(){
        signal?.invoke("flow-stop")
        stopSelf()
    }
    override fun onBind(intent: Intent?) = null
    override fun onStartCommand(intent: Intent?, flags:Int, id:Int):Int {
        if(intent?.action=="stop"){finishWork();return START_NOT_STICKY}
        val channel="analysis"
        val manager=getSystemService(NotificationManager::class.java)
        if(Build.VERSION.SDK_INT>=26)manager.createNotificationChannel(
            NotificationChannel(channel,"ניתוח פעיל",NotificationManager.IMPORTANCE_LOW))
        val stop=PendingIntent.getService(this,0,Intent(this,AnalysisService::class.java).setAction("stop"),PendingIntent.FLAG_IMMUTABLE)
        val open=PendingIntent.getActivity(this,0,Intent(this,CheckWebView::class.java),PendingIntent.FLAG_IMMUTABLE)
        val b=if(Build.VERSION.SDK_INT>=26)Notification.Builder(this,channel) else Notification.Builder(this)
        startForeground(41,b.setSmallIcon(android.R.drawable.ic_media_play)
            .setContentTitle("Chord Flow · ניתוח ברקע").setContentText("אפשר לכבות את המסך")
            .setContentIntent(open).setOngoing(true).addAction(android.R.drawable.ic_media_pause,"עצירה",stop).build())
        val limit=6*60*60*1000L
        if(wake==null){
            wake=getSystemService(PowerManager::class.java).newWakeLock(PowerManager.PARTIAL_WAKE_LOCK,"ChordFlow:analysis").apply{acquire(limit)}
            handler.postDelayed(expire,limit-5000)
        }
        android.util.Log.i("FlowAnalysis","service started")
        return START_NOT_STICKY
    }
    override fun onTimeout(startId:Int,fgsType:Int){finishWork()}
    override fun onDestroy(){
        handler.removeCallbacks(expire)
        wake?.let{if(it.isHeld)it.release()}
        android.util.Log.i("FlowAnalysis","service released")
        super.onDestroy()
    }
}
