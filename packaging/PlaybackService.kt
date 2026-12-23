package org.openmusictools.chordflow

import android.app.*
import android.content.*
import android.media.*
import android.media.session.*
import android.net.Uri
import android.os.*
import org.json.JSONObject
import java.util.concurrent.Executors

// Bound while the UI exists. Only actual playback promotes this to a foreground service.
class PlaybackService:Service(),AudioManager.OnAudioFocusChangeListener {
    inner class Local:Binder(){val service get()=this@PlaybackService}
    override fun onBind(i:Intent)=Local()
    private lateinit var session:MediaSession
    private val manager by lazy {getSystemService(AudioManager::class.java)}
    private val handler=Handler(Looper.getMainLooper())
    private val reader=Executors.newSingleThreadExecutor()
    private var player:MediaPlayer?=null
    private var ready=false
    private var requested=false
    private var resume=false
    private var ended=false
    private var privateTitle=false
    private var cover:android.graphics.Bitmap?=null
    private val icon by lazy {android.graphics.BitmapFactory.decodeResource(resources,R.mipmap.ic_launcher_foreground)}
    private var path=""
    private var title=""
    private var artist=""
    private var album=""
    private var token=0
    private var a=-1
    private var b=-1
    private var pitchApplied=false
    private var pitch=1f
    private var muted=false
    var changed:((JSONObject)->Unit)?=null
    private val unplug=object:BroadcastReceiver(){
        override fun onReceive(c:Context,i:Intent){pause()}
    }
    override fun onCreate(){
        super.onCreate()
        session=MediaSession(this,"Chord Flow")
        session.setCallback(object:MediaSession.Callback(){
            override fun onPlay(){play()}
            override fun onPause(){pause()}
            override fun onStop(){stopPlayback()}
            override fun onSeekTo(pos:Long){seek(pos.toInt())}
        })
        registerReceiver(unplug,IntentFilter(AudioManager.ACTION_AUDIO_BECOMING_NOISY))
        if(Build.VERSION.SDK_INT>=26)getSystemService(NotificationManager::class.java)
            .createNotificationChannel(NotificationChannel("playing","נגינה",NotificationManager.IMPORTANCE_LOW))
    }
    private fun publish(starting:Boolean=false){
        val p=player ?: return
        if(!ready)return
        val name=if(privateTitle)"Chord Flow" else title
        session.setMetadata(MediaMetadata.Builder().putBitmap(MediaMetadata.METADATA_KEY_ALBUM_ART,if(privateTitle)icon else cover?:icon).putString(MediaMetadata.METADATA_KEY_TITLE,name)
            .putString(MediaMetadata.METADATA_KEY_ARTIST,if(privateTitle)"" else artist)
            .putString(MediaMetadata.METADATA_KEY_ALBUM,if(privateTitle)"" else album)
            .putLong(MediaMetadata.METADATA_KEY_DURATION,p.duration.toLong()).build())
        val playing=p.isPlaying
        session.setPlaybackState(PlaybackState.Builder()
            .setActions(PlaybackState.ACTION_PLAY or PlaybackState.ACTION_PAUSE or PlaybackState.ACTION_PLAY_PAUSE or PlaybackState.ACTION_STOP or PlaybackState.ACTION_SEEK_TO)
            .setState(if(playing) PlaybackState.STATE_PLAYING else PlaybackState.STATE_PAUSED,p.currentPosition.toLong(),if(playing)1f else 0f).build())
        if(session.isActive){
            val open=flowTarget(this,"player",path,title)
            val toggle=PendingIntent.getService(this,1,Intent(this,PlaybackService::class.java).setAction(if(playing)"pause" else "play"),PendingIntent.FLAG_IMMUTABLE)
            val stop=PendingIntent.getService(this,2,Intent(this,PlaybackService::class.java).setAction("stop"),PendingIntent.FLAG_IMMUTABLE)
            session.setSessionActivity(open)
            val note=if(Build.VERSION.SDK_INT>=26)Notification.Builder(this,"playing") else Notification.Builder(this)
            val notification=note.setSmallIcon(android.R.drawable.ic_media_play).setContentTitle(name)
                .setContentText(if(privateTitle)"Chord Flow" else artist.ifBlank{"Chord Flow"})
                .setLargeIcon(if(privateTitle)icon else cover?:icon)
                .setOnlyAlertOnce(true).setShowWhen(false).setOngoing(playing)
                .setDeleteIntent(stop).setVisibility(if(privateTitle)Notification.VISIBILITY_PRIVATE else Notification.VISIBILITY_PUBLIC)
                .setContentIntent(open).setStyle(Notification.MediaStyle().setMediaSession(session.sessionToken).setShowActionsInCompactView(0))
                .addAction(if(playing)android.R.drawable.ic_media_pause else android.R.drawable.ic_media_play,if(playing)"השהיה" else "המשך",toggle)
                .addAction(android.R.drawable.ic_menu_close_clear_cancel,"עצירה",stop).build()
            if(playing||starting)startForeground(42,notification)
            else{
                stopForeground(STOP_FOREGROUND_DETACH)
                getSystemService(NotificationManager::class.java).notify(42,notification)
            }
        }
        send()
    }
    override fun onStartCommand(i:Intent?,flags:Int,id:Int):Int{
        when(i?.action){
            "pause"->pause()
            "play"->if(ready)play() else stopSelf()
            "stop"->stopPlayback()
        }
        return START_NOT_STICKY
    }
    private fun send(event:String="state"){
        val p=player
        changed?.invoke(JSONObject().put("token",token).put("event",event).put("artist",artist).put("album",album).put("title",title)
            .put("playing",ready&&p?.isPlaying==true).put("ended",ended)
            .put("position",if(ready)p!!.currentPosition else 0).put("duration",if(ready)p!!.duration else 0))
    }
    private val tick=object:Runnable{
        override fun run(){
            val p=player ?: return
            if(!ready||!p.isPlaying)return
            if(a>=0&&b>a&&p.currentPosition>=b){seek(a);return}
            send()
            handler.postDelayed(this,if(b>0)(b-p.currentPosition).coerceIn(20,400).toLong() else 400L)
        }
    }
    private fun seek(ms:Int){
        val p=player ?: return
        if(!ready)return
        if(a>=0&&b>a&&ms !in a until b){a=-1;b=-1;send("unloop")}
        ended=false
        if(Build.VERSION.SDK_INT>=26)p.seekTo(ms.toLong(),MediaPlayer.SEEK_CLOSEST) else p.seekTo(ms)
    }
    private fun applyPitch(p:MediaPlayer){
        try{
            p.playbackParams=PlaybackParams().allowDefaults().setSpeed(1f).setPitch(pitch)
            pitchApplied=pitch!=1f
        }catch(e:Exception){
            pitch=1f
            send("pitchError")
        }
    }
    private fun play(){
        requested=true
        val p=player ?: return
        if(!ready)return
        try{
            // Android 15 can deny focus when resuming from the lock screen
            // unless the media playback service is already in the foreground.
            val intent=Intent(this,PlaybackService::class.java)
            if(Build.VERSION.SDK_INT>=26)startForegroundService(intent) else startService(intent)
            session.isActive=true
            publish(true)
            val focus=manager.requestAudioFocus(this,AudioManager.STREAM_MUSIC,AudioManager.AUDIOFOCUS_GAIN)
            if(focus!=AudioManager.AUDIOFOCUS_REQUEST_GRANTED){
                pause()
                send("error")
                return
            }
            ended=false
            p.start()
            if(pitch!=1f||pitchApplied)applyPitch(p)
            publish()
            handler.removeCallbacks(tick);handler.post(tick)
        }catch(e:Exception){
            stopPlayback()
            send("error")
        }
    }
    private fun pause(transient:Boolean=false){
        resume=transient&&requested
        requested=false
        handler.removeCallbacks(tick)
        if(ready){if(player?.isPlaying==true)player?.pause();publish()}
        if(!transient)manager.abandonAudioFocus(this)
        stopSelf()
    }
    private fun stopPlayback(){
        session.isActive=false
        pause()
        seek(0)
        session.setMetadata(null)
        stopForeground(STOP_FOREGROUND_REMOVE)
        getSystemService(NotificationManager::class.java).cancel(42)
    }
    override fun onAudioFocusChange(change:Int){
        if(change==AudioManager.AUDIOFOCUS_GAIN){if(resume){resume=false;play()}}
        else pause(change!=AudioManager.AUDIOFOCUS_LOSS)
    }
    private fun load(q:JSONObject){
        stopPlayback()
        cover=null
        player?.release()
        pitchApplied=false;pitch=1f;ready=false;ended=false;a=-1;b=-1;muted=false
        token=q.getInt("token")
        title=q.getString("name").substringBeforeLast('.');artist="";album=""
        privateTitle=q.optBoolean("hidden")
        path=q.getString("path")
        val uri=Uri.parse(path)
        val p=MediaPlayer()
        player=p
        p.setAudioAttributes(AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_MEDIA).setContentType(AudioAttributes.CONTENT_TYPE_MUSIC).build())
        p.setWakeMode(this,PowerManager.PARTIAL_WAKE_LOCK)
        p.setOnPreparedListener{if(player===it){ready=true;publish();if(requested)play()}}
        p.setOnSeekCompleteListener{if(player===it){if(session.isActive)publish();send("seeked");handler.removeCallbacks(tick);handler.post(tick)}}
        p.setOnCompletionListener{if(player===it){if(a>=0&&b>a){seek(a);play()}else{ended=true;pause()}}}
        p.setOnErrorListener{_,_,_->ready=false;stopPlayback();send("error");true}
        p.setDataSource(this,uri);p.prepareAsync()
        reader.execute{
            val r=MediaMetadataRetriever()
            try{
                r.setDataSource(this,uri)
                val t=r.extractMetadata(MediaMetadataRetriever.METADATA_KEY_TITLE)
                val ar=r.extractMetadata(MediaMetadataRetriever.METADATA_KEY_ARTIST)
                val al=r.extractMetadata(MediaMetadataRetriever.METADATA_KEY_ALBUM)
                val picture=runCatching{
                    val data=r.embeddedPicture ?: return@runCatching null
                    if(data.size>5_000_000)return@runCatching null
                    val options=android.graphics.BitmapFactory.Options().apply{inJustDecodeBounds=true}
                    android.graphics.BitmapFactory.decodeByteArray(data,0,data.size,options)
                    while(maxOf(options.outWidth,options.outHeight)/options.inSampleSize>384)options.inSampleSize*=2
                    options.inJustDecodeBounds=false
                    android.graphics.BitmapFactory.decodeByteArray(data,0,data.size,options)
                }.getOrNull()
                handler.post{if(player===p){cover=picture;title=t?:title;artist=ar.orEmpty();album=al.orEmpty();publish()}}
            }catch(_:Exception){}finally{r.release()}
        }
    }
    fun command(q:JSONObject){
        if(q.getString("cmd")=="load"){load(q);return}
        if(q.getInt("token")!=token)return
        when(q.getString("cmd")){
            "play"->play()
            "pause"->pause()
            "seek"->seek(q.getInt("ms"))
            "loop"->{a=q.optInt("a",-1);b=q.optInt("b",-1)}
            "mute"->{muted=q.getBoolean("value");val v=if(muted)0f else 1f;player?.setVolume(v,v)}
            "pitch"->{
                pitch=Math.pow(2.0,q.getInt("steps").coerceIn(-12,12)/12.0).toFloat()
                if(ready&&player?.isPlaying==true)applyPitch(player!!)
            }
            "privacy"->{privateTitle=q.getBoolean("value");publish()}
            "state"->send()
        }
    }
    override fun onDestroy(){
        handler.removeCallbacksAndMessages(null)
        manager.abandonAudioFocus(this)
        unregisterReceiver(unplug)
        player?.release();player=null;reader.shutdown()
        getSystemService(NotificationManager::class.java).cancel(42)
        session.release()
        super.onDestroy()
    }
}
