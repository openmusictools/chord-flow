package org.openmusictools.chordflow

import android.content.Context
import android.net.Uri
import ai.onnxruntime.*
import org.json.*
import java.io.*
import java.nio.*
import kotlin.math.roundToInt
import java.security.MessageDigest

internal class NightAnalysis(val ctx:Context,val check:()->Unit,val stage:(String)->Unit){
    private fun asset(name:String):ByteBuffer{
        val bytes=ctx.assets.open("night/$name").use{it.readBytes()}
        return buffer(bytes.size).apply{put(bytes);rewind()}
    }
    private val dir=File(ctx.filesDir,"night").apply{mkdirs()}
    fun digest(uri:Uri):String{
        val hash=MessageDigest.getInstance("SHA-256")
        ctx.contentResolver.openInputStream(uri)!!.use{stream->
            val bytes=ByteArray(131072)
            while(true){
                check()
                val n=stream.read(bytes)
                if(n<0)break
                hash.update(bytes,0,n)
            }
        }
        return hash.digest().joinToString(""){"%02x".format(it.toInt() and 255)}
    }
    private fun infer(input:ByteBuffer,frames:Int,beat:Boolean):ByteBuffer{
        val width=if(beat)128 else 288
        val names=if(beat)listOf("beat","downbeat") else listOf("triad","bass","seventh","ninth","eleventh","thirteenth")
        val sizes=if(beat)intArrayOf(1,1) else intArrayOf(73,13,4,4,3,3)
        val output=buffer(4*frames*sizes.sum())
        val env=OrtEnvironment.getEnvironment()
        val resource=if(beat)R.raw.flow_beat else R.raw.flow_chords
        val weights=ctx.resources.openRawResource(resource).use{it.readBytes()}
        val session=OrtSession.SessionOptions().use{options->
            options.setIntraOpNumThreads(1);options.setInterOpNumThreads(1)
            options.setCPUArenaAllocator(false);options.setMemoryPatternOptimization(false)
            env.createSession(weights,options)
        }
        session.use{
            // Same padded 1500-frame rhythm chunks, same overlap and keep-first policy.
            val chunks=if(beat)(-6 until frames-6 step 1488).toMutableList() else mutableListOf(0)
            if(beat&&frames>1488)chunks[chunks.lastIndex]=frames-1494
            var written=0
            val core=if(beat)1200 else 1024
            val block=buffer(1536*width*4).asFloatBuffer()
            val dest=output.asFloatBuffer()
            for(base in chunks){
                val count=if(beat)minOf(1500,frames-base+6) else frames
                val step=if(count<=core+256)count else core
                for(start in 0 until count step step){
                    check()
                    val left=maxOf(0,start-128)
                    val right=minOf(count,start+step+128)
                    val rows=right-left
                    val from=base+left
                    block.clear()
                    repeat(maxOf(0,-from)*width){block.put(0f)}
                    val src=input.asFloatBuffer()
                    src.position(maxOf(0,from)*width)
                    src.limit(minOf(frames,base+right)*width)
                    block.put(src)
                    while(block.position()<rows*width)block.put(0f)
                    block.flip()
                    val shape=if(beat)longArrayOf(1,rows.toLong(),128) else longArrayOf(rows.toLong(),288)
                    val begin=maxOf(written,base+start,base+if(beat)6 else 0)
                    val end=minOf(frames,base+start+step,base+count-(if(beat)6 else 0))
                    if(begin>=end)continue
                    OnnxTensor.createTensor(env,block,shape).use{tensor->
                        val key=if(beat)"spect" else "cqt"
                        session.run(mapOf(key to tensor)).use{result->
                            var offset=0
                            for(i in names.indices){
                                val data=(result.get(names[i]).get() as OnnxTensor).floatBuffer
                                data.position((begin-from)*sizes[i]);data.limit((end-from)*sizes[i])
                                dest.position(offset+begin*sizes[i]);dest.put(data)
                                offset+=frames*sizes[i]
                            }
                        }
                    }
                    written=end
                }
            }
            require(written==frames)
        }
        return output
    }
    // Keep the same six spectral flux peaks per beat as public/beat/accents.js.
    private fun accents(pcm:ByteBuffer,features:ByteBuffer,frames:Int,beats:JSONArray):JSONArray {
        val samples=pcm.asFloatBuffer()
        val mel=features.asFloatBuffer()
        val flux=FloatArray(frames)
        for(t in 1 until frames){
            if(t%512==0)check()
            var sum=0f
            for(k in t*128 until (t+1)*128)sum+=maxOf(0f,mel.get(k)-mel.get(k-128))
            flux[t]=sum
        }
        val out=JSONArray()
        fun frame(i:Int)=(beats.getDouble(i)*50).roundToInt()
        for(i in 0 until beats.length()){
            val start=frame(i)
            val span=if(i+1<beats.length())frame(i+1)-start else start-frame(maxOf(0,i-1))
            val radius=((span-1)/12).coerceIn(0,2)
            for(j in 0..5){
                val at=start+(span*j+3)/6
                var peak=0f
                for(k in maxOf(1,at-radius)..minOf(frames-1,at+radius))peak=maxOf(peak,flux[k])
                val half=minOf(1102,span*441/12)
                var energy=0.0
                for(k in maxOf(0,at*441-half) until minOf(samples.limit(),at*441+half) step 4){
                    val sample=samples.get(k).toDouble()
                    energy+=sample*sample
                }
                out.put((kotlin.math.sqrt(peak*energy)*100).roundToInt())
            }
        }
        return out
    }
    private fun draft(pcm:ByteBuffer,n:Int,hash:String){
        val samples=pcm.asFloatBuffer()
        val count=minOf(64,n/4096)
        val frames=JSONArray()
        val x=DoubleArray(1024)
        val w=DoubleArray(1024){0.5-0.5*Math.cos(it*2.0*Math.PI/1023)}
        val cos=DoubleArray(48){2*Math.cos(2*Math.PI*110*Math.pow(2.0,it/12.0)/5512.5)}
        for(k in 0 until count){
            check()
            val pos=((n-4096)*(k+0.5)/count).toInt()
            for(i in x.indices){
                val j=pos+i*4
                x[i]=(samples.get(j)+samples.get(j+1)+samples.get(j+2)+samples.get(j+3))*w[i]
            }
            val bin=DoubleArray(12)
            for(m in cos.indices){
                val c=cos[m]
                var a=0.0
                var b=0.0
                for(v in x){val z=v+c*a-b;b=a;a=z}
                bin[(9+m)%12]+=Math.sqrt(maxOf(0.0,a*a+b*b-c*a*b))
            }
            frames.put(JSONArray(bin.toList()))
        }
        NightService.quick=JSONObject().put("hash",hash).put("frames",frames)
    }
    fun process(uri:Uri,hash:String,quick:Boolean=false):String{
        val file=File(dir,"$hash.json")
        val result=if(file.exists())JSONObject(file.readText()) else JSONObject()
        if(result.has("beats")&&result.has("frames")&&result.has("accents")&&result.optInt("rhythmVersion")==2)return "כבר נשמר"
        if(!result.has("frames")){result.remove("chords");result.remove("beats")}
        fun binary(name:String,data:ByteBuffer){
            val temp=File(dir,"$hash.$name.tmp")
            FileOutputStream(temp).use{out->
                val source=data.duplicate()
                source.rewind()
                while(source.hasRemaining())out.channel.write(source)
            }
            require(temp.renameTo(File(dir,"$hash.$name")))
        }
        stage("פענוח שמע")
        val pcm=NightAudio(ctx,check).decode(uri,ctx.cacheDir)
        val n=pcm.capacity()/4
        require(n>=2)
        if(quick&& !result.has("frames"))runCatching{draft(pcm,n,hash)}
        result.put("duration",n/22050.0)
        fun save(){
            check()
            val tmp=File(dir,"pending.tmp")
            tmp.writeText(result.toString())
            require(tmp.renameTo(file))
        }
        if(!result.has("chords")){
            stage("זיהוי אקורדים")
            val frames=1+n/512
            val bin=NightDSP.run(0,pcm,n,pcm,pcm,pcm,0)
            val features=buffer(frames*288*4)
            check()
            NightDSP.run(1,pcm,n,asset("p$bin.bin"),asset("half.bin"),features,0)
            val heads=infer(features,frames,false)
            val names=JSONArray(ctx.assets.open("night/names.json").bufferedReader().use{it.readText()})
            val ids=buffer(frames*4)
            NightDSP.run(3,heads,frames,asset("dict.bin"),pcm,ids,names.length())
            val chords=JSONArray()
            var start=0
            for(i in 1..frames){
                if(i<frames && ids.getInt(4*i)==ids.getInt(4*start))continue
                val end=minOf(n,i*512)
                if(end>start*512)chords.put(JSONArray().put(start*512/22050.0).put(end/22050.0).put(names.getString(ids.getInt(start*4))))
                start=i
            }
            binary("lv",heads)
            result.put("frames",frames)
            result.put("chords",chords).put("tuning",(bin-50)/100.0)
            save()
        }
        stage("ניתוח קצב")
        val frames=1+n/441
        val features=buffer(frames*128*4)
        NightDSP.run(2,pcm,n,pcm,pcm,features,0)
        val logits=infer(features,frames,true)
        val marks=buffer(4*frames)
        NightDSP.run(4,logits,frames,pcm,pcm,marks,0)
        val beats=JSONArray();val down=JSONArray()
        for(t in 0 until frames){
            val kind=marks.getInt(t*4)
            if(kind>0)beats.put(t/50.0)
            if(kind==2)down.put(t/50.0)
        }
        result.put("accents",accents(pcm,features,frames,beats)).put("rhythmVersion",2)
        binary("bt",logits)
        result.put("beatFrames",frames)
        result.put("beats",beats).put("downbeats",down)
        save()
        return "הושלם"
    }
}
