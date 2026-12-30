package org.openmusictools.chordflow

import android.app.*
import android.app.job.*
import android.content.*
import android.net.Uri
import android.os.*
import org.json.*
import java.io.File
import java.util.concurrent.*
import java.util.concurrent.atomic.AtomicInteger

// No Activity, browser, JS timers, or network are required to advance the queue.
class NightService:JobService(){
    companion object {
        private const val ID=414
        fun plugged(ctx:Context):Boolean{
            val battery=ctx.registerReceiver(null,IntentFilter(Intent.ACTION_BATTERY_CHANGED))
            return (battery?.getIntExtra(BatteryManager.EXTRA_PLUGGED,0)?:0)!=0||
                ctx.getSystemService(BatteryManager::class.java).isCharging
        }
        fun plan(ctx:Context,items:JSONArray,enabled:Boolean,hidden:Boolean){
            val scheduler=ctx.getSystemService(JobScheduler::class.java)
            val prefs=prefs(ctx)
            prefs.edit().putBoolean("automatic",enabled).putBoolean("private",hidden).apply()
            if(!enabled||items.length()==0){
                scheduler.cancel(ID)
                return
            }
            if(running&&!single)return
            synchronized(lock){prefs.edit().putString("jobs",items.toString()).apply()}
            val job=JobInfo.Builder(ID,ComponentName(ctx,NightService::class.java)).setRequiresCharging(true).build()
            check(scheduler.schedule(job)==JobScheduler.RESULT_SUCCESS)
        }
        private val generation=AtomicInteger()
        private val worker=Executors.newSingleThreadExecutor()
        @Volatile var running=false
        @Volatile var single=false
        @Volatile var progress=""
        @Volatile var quick:JSONObject?=null
        @Volatile var current=""
        @Volatile var signal:(()->Unit)?=null
        fun prefs(ctx:Context)=ctx.getSharedPreferences("night-v1",Context.MODE_PRIVATE)
        @Volatile var resumeQueue=false
        @Volatile var chargingOnly=false
        private val lock=Any()
        fun append(ctx:Context,items:JSONArray)=synchronized(lock){
            val queue=JSONArray(prefs(ctx).getString("jobs","[]")!!)
            val paths=(0 until queue.length()).map{queue.getJSONObject(it)}.filter{it.optString("state")=="ממתין"}.map{it.getString("path")}.toMutableSet()
            for(i in 0 until items.length()){
                val item=items.getJSONObject(i)
                if(paths.add(item.getString("path")))queue.put(item)
            }
            check(prefs(ctx).edit().putString("jobs",queue.toString()).commit())
        }
        fun pause(ctx:Context,interrupt:Boolean=false){
            if(!interrupt)ctx.getSystemService(JobScheduler::class.java).cancel(ID)
            resumeQueue=interrupt&&(resumeQueue||running&&!single)
            generation.incrementAndGet()
            running=false
            current="";progress=""
            ctx.stopService(Intent(ctx,NightService::class.java))
            signal?.invoke()
        }
        fun snapshot(ctx:Context)=JSONObject().put("automatic",chargingOnly&&!single&&running).put("running",running&&!single).put("progress",if(single)"" else progress)
            .put("quick",if(single&&running)quick else null)
            .put("singleActive",single&&running).put("singleStage",if(single)progress else "")
            .put("singleJobs",JSONArray(prefs(ctx).getString("song","[]")!!))
            .put("current",current).put("jobs",JSONArray(prefs(ctx).getString("jobs","[]")!!))
        fun start(ctx:Context,items:JSONArray,automatic:Boolean,hidden:Boolean,one:Boolean){
            quick=null
            val next=generation.incrementAndGet()
            if(!one){resumeQueue=false;chargingOnly=automatic}
            single=one
            current="";progress="מכין שמע לניתוח"
            synchronized(lock){check(prefs(ctx).edit().putString(if(one)"song" else "jobs",items.toString()).commit())}
            val intent=Intent(ctx,NightService::class.java).putExtra("auto",automatic)
                .putExtra("one",one).putExtra("private",hidden).putExtra("generation",next)
            if(Build.VERSION.SDK_INT>=26)ctx.startForegroundService(intent) else ctx.startService(intent)
            running=true
        }
    }
    private var wake:PowerManager.WakeLock?=null
    private var mine=0
    private val handler=Handler(Looper.getMainLooper())
    private val nm by lazy {getSystemService(NotificationManager::class.java)}
    private val power by lazy {getSystemService(PowerManager::class.java)}
    private fun note(channel:String,title:String,text:String,open:PendingIntent):Notification.Builder{
        if(Build.VERSION.SDK_INT>=26)nm.createNotificationChannel(NotificationChannel(channel,title,NotificationManager.IMPORTANCE_LOW))
        val b=if(Build.VERSION.SDK_INT>=26)Notification.Builder(this,channel) else Notification.Builder(this)
        return b.setSmallIcon(android.R.drawable.ic_media_play).setContentTitle(title).setContentText(text).setContentIntent(open).setOnlyAlertOnce(true)
    }
    private fun ongoing(text:String):Notification{
        val stop=PendingIntent.getService(this,4,Intent(this,NightService::class.java).setAction("pause"),PendingIntent.FLAG_IMMUTABLE)
        val item=if(single)JSONArray(prefs(this).getString("song","[]")!!).optJSONObject(0) else null
        val target=if(single)flowTarget(this,"player",item?.optString("path").orEmpty(),item?.optString("name").orEmpty()) else flowTarget(this,"queue")
        return note("analysis",if(single)"Chord Flow · ניתוח שיר" else "Chord Flow · תור ניתוח",text,target).setOngoing(true)
            .addAction(android.R.drawable.ic_media_pause,"השהיה",stop).build()
    }
    private var scheduled:JobParameters?=null
    override fun onStartJob(params:JobParameters):Boolean{
        if(!prefs(this).getBoolean("automatic",false))return false
        if(running){if(single){resumeQueue=true;chargingOnly=true};return false}
        val jobs=JSONArray(prefs(this).getString("jobs","[]")!!)
        if((0 until jobs.length()).none{jobs.getJSONObject(it).optString("state")=="ממתין"})return false
        scheduled=params
        val token=generation.incrementAndGet()
        mine=token
        running=true;single=false;chargingOnly=true
        progress="הופעל בחיבור למטען"
        signal?.invoke()
        runAnalysis(token,true,prefs(this).getBoolean("private",true),false,0,params)
        return true
    }
    override fun onStopJob(params:JobParameters):Boolean{
        if(scheduled==null)return false
        scheduled=null
        if(generation.compareAndSet(mine,mine+1)){
            running=false;current="";progress="התור מושהה"
            nm.cancel(43)
            signal?.invoke()
        }
        return prefs(this).getBoolean("automatic",false)
    }
    override fun onStartCommand(intent:Intent?,flags:Int,id:Int):Int{
        if(intent?.action=="pause"){pause(this);return START_NOT_STICKY}
        val token=intent?.getIntExtra("generation",-1)?:-1
        startForeground(43,ongoing(if(single)"מכין את השיר" else "מכין את התור"))
        if(generation.get()!=token){stopSelf(id);return START_NOT_STICKY}
        scheduled?.let{jobFinished(it,false)}
        scheduled=null
        mine=token
        val one=intent?.getBooleanExtra("one",false)==true
        val auto=intent?.getBooleanExtra("auto",false)==true
        val hidden=intent?.getBooleanExtra("private",false)==true
        if(wake==null){
            wake=power.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK,"ChordFlow:night").apply{acquire(21600000L)}
            handler.postDelayed({pause(this)},21590000L)
        }
        runAnalysis(token,auto,hidden,one,id,null)
        return START_NOT_STICKY
    }
    private fun runAnalysis(token:Int,auto:Boolean,hidden:Boolean,one:Boolean,id:Int,params:JobParameters?){
        worker.execute{
            var message=""
            try{
                process(token,auto,hidden,one)
                if(one&&resumeQueue&&generation.get()==token){
                    resumeQueue=false
                    single=false
                    progress="ממשיך בתור"
                    signal?.invoke()
                    process(token,chargingOnly,hidden,false)
                }
            }
            catch(_:CancellationException){message="התור מושהה"}
            catch(e:Throwable){message="העיבוד הופסק · בדקו הרשאות ומקום פנוי";android.util.Log.e("FlowNight",e.javaClass.simpleName)}
            finally{
                handler.post{
                    if(generation.get()==token){
                        running=false;current="";progress=message
                        signal?.invoke()
                        if(params!=null){
                            scheduled=null
                            nm.cancel(43)
                            jobFinished(params,message.isNotEmpty())
                        }else{
                            if(chargingOnly&&message.isNotEmpty()&&prefs(this).getBoolean("automatic",false))
                                plan(this,JSONArray(prefs(this).getString("jobs","[]")!!),true,hidden)
                            stopSelf(id)
                        }
                    }
                }
            }
        }
    }
    private fun process(token:Int,auto:Boolean,hidden:Boolean,one:Boolean){
        val battery=getSystemService(BatteryManager::class.java)
        var lastCheck=0L
        fun guard(){
            if(token!=generation.get())throw CancellationException()
            val now=SystemClock.elapsedRealtime()
            if(now-lastCheck>1500){
                lastCheck=now
                if(auto&&!plugged(this))throw CancellationException()
                if(Build.VERSION.SDK_INT>=29&&power.currentThermalStatus>=PowerManager.THERMAL_STATUS_SEVERE)throw CancellationException()
            }
        }
        val storage=if(one)"song" else "jobs"
        var queue=JSONArray(prefs(this).getString(storage,"[]")!!)
        var ok=0
        var next=0
        while(next<queue.length()){
            val i=next++
            guard()
            val item=queue.getJSONObject(i)
            if(item.optString("state")!="ממתין"){
                if(item.optString("state") in listOf("הושלם","כבר נשמר"))ok++
                continue
            }
            val path=item.getString("path")
            val uri=Uri.parse(path)
            val title=if(hidden)"Chord Flow" else item.getString("name")
            current=path
            val engine=NightAnalysis(this,::guard){stage->
                guard()
                progress=stage
                android.util.Log.i("FlowNight","item $i $stage")
                val remaining=(i until queue.length()).count{queue.getJSONObject(it).optString("state")=="ממתין"}
                val label=if(one)"$stage · $title" else "נותרו $remaining · $stage · $title"
                runCatching{nm.notify(43,ongoing(label))}
                signal?.invoke()
            }
            try{
                require(filesDir.usableSpace>64L*1024*1024)
                val hash=engine.digest(uri)
                if(one)require(item.getString("hash")==hash)
                item.put("hash",hash)
                item.put("state",engine.process(uri,hash,one&&item.optBoolean("quick")))
                ok++
            }catch(e:CancellationException){throw e}
             catch(e:Exception){
                if(filesDir.usableSpace<=64L*1024*1024)throw e
                android.util.Log.w("FlowNight",e.javaClass.simpleName)
                item.put("state",if(File(filesDir,"night/"+item.optString("hash")+".json").exists())"אקורדים בלבד" else "נכשל")
            }
            guard()
            synchronized(lock){
                guard()
                queue=JSONArray(prefs(this).getString(storage,"[]")!!)
                queue.put(i,item)
                check(prefs(this).edit().putString(storage,queue.toString()).commit())
            }
            android.util.Log.i("FlowNight","item $i "+item.optString("state"))
            if(item.optString("state")!="כבר נשמר")runCatching{
                val route=when{
                    item.optString("state")=="הושלם" -> flowTarget(this,"song",path,item.getString("name"))
                    one -> flowTarget(this,"player")
                    else -> flowTarget(this,"failed")
                }
                nm.notify(300+i,note("item","ניתוח קובץ",title+" · "+item.getString("state"),route).setAutoCancel(true).build())
            }
            signal?.invoke()
        }
        if(!one)runCatching{nm.notify(2,note("queue","סיום התור","הושלמו $ok מתוך "+queue.length(),flowTarget(this,if(ok<queue.length())"failed" else "saved")).setAutoCancel(true).build())}
    }
    override fun onTimeout(startId:Int,fgsType:Int){pause(this)}
    override fun onDestroy(){
        if(generation.compareAndSet(mine,mine+1))running=false
        handler.removeCallbacksAndMessages(null)
        wake?.let{if(it.isHeld)it.release()}
        super.onDestroy()
    }
}
