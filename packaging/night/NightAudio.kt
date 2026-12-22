package org.openmusictools.chordflow

import android.content.Context
import android.media.*
import android.net.Uri
import java.nio.*
import java.nio.channels.FileChannel
import java.io.*

internal fun buffer(bytes:Int):ByteBuffer=ByteBuffer.allocateDirect(bytes).order(ByteOrder.LITTLE_ENDIAN)
internal object NightDSP {
    init { System.loadLibrary("flownight") }
    external fun run(op:Int,input:ByteBuffer,n:Int,aux:ByteBuffer,extra:ByteBuffer,output:ByteBuffer,size:Int):Int
}

// Decode only the current URI. The intermediate mono stream is private and
// file-backed so Android can reclaim pages while the screen is off.
internal class NightAudio(val ctx:Context,val check:()->Unit){
    fun decode(uri:Uri,dir:File):ByteBuffer {
        val extractor=MediaExtractor()
        var codec:MediaCodec?=null
        val pcm=File(dir,"mono.tmp")
        try{
            extractor.setDataSource(ctx,uri,null)
            val track=(0 until extractor.trackCount).first{extractor.getTrackFormat(it).getString(MediaFormat.KEY_MIME)?.startsWith("audio/")==true}
            extractor.selectTrack(track)
            var format=extractor.getTrackFormat(track)
            val mime=format.getString(MediaFormat.KEY_MIME)!!
            if(format.containsKey(MediaFormat.KEY_DURATION))require(format.getLong(MediaFormat.KEY_DURATION)<=1800000000L)
            var rate=0
            var samples=0
            RandomAccessFile(pcm,"rw").use{ file->
                file.setLength(0)
                val mono=buffer(65536)
                fun flush(){
                    mono.flip()
                    while(mono.hasRemaining())file.channel.write(mono)
                    mono.clear()
                }
                fun consume(bytes:ByteBuffer){
                    val sr=format.getInteger(MediaFormat.KEY_SAMPLE_RATE)
                    require(sr in 8000..192000 && (rate==0||rate==sr));rate=sr
                    val channels=format.getInteger(MediaFormat.KEY_CHANNEL_COUNT)
                    require(channels in 1..32)
                    val encoding=if(format.containsKey(MediaFormat.KEY_PCM_ENCODING))format.getInteger(MediaFormat.KEY_PCM_ENCODING) else AudioFormat.ENCODING_PCM_16BIT
                    val stride=when(encoding){
                        AudioFormat.ENCODING_PCM_16BIT->2
                        AudioFormat.ENCODING_PCM_FLOAT->4
                        AudioFormat.ENCODING_PCM_8BIT->1
                        else->error("Unsupported PCM depth")
                    }
                    bytes.order(ByteOrder.LITTLE_ENDIAN)
                    while(bytes.remaining()>=channels*stride){
                        var v=0f
                        repeat(channels){
                            v+=when(stride){
                                4->bytes.float
                                2->bytes.short/32768f
                                else->((bytes.get().toInt() and 255)-128)/128f
                            }
                        }
                        if(mono.remaining()<4)flush()
                        mono.putFloat(v/channels)
                        samples++
                    }
                    require(samples<=rate*1800)
                }
                if(mime=="audio/raw"){
                    val chunk=buffer(1024*1024)
                    while(true){
                        check();chunk.clear()
                        val n=extractor.readSampleData(chunk,0)
                        if(n<0)break
                        chunk.position(0);chunk.limit(n);consume(chunk);extractor.advance()
                    }
                }else{
                    val decoder=MediaCodec.createDecoderByType(mime)
                    codec=decoder
                    decoder.configure(format,null,null,0);decoder.start()
                    var eos=false
                    val info=MediaCodec.BufferInfo()
                    var stalled=0
                    while(true){
                        check()
                        if(!eos){
                            val i=decoder.dequeueInputBuffer(10000)
                            if(i>=0){
                                val bytes=decoder.getInputBuffer(i)!!
                                val n=extractor.readSampleData(bytes,0)
                                if(n<0){
                                    decoder.queueInputBuffer(i,0,0,0,MediaCodec.BUFFER_FLAG_END_OF_STREAM);eos=true
                                }else{
                                    decoder.queueInputBuffer(i,0,n,extractor.sampleTime,0);extractor.advance()
                                }
                            }
                        }
                        val o=decoder.dequeueOutputBuffer(info,10000)
                        if(o==MediaCodec.INFO_OUTPUT_FORMAT_CHANGED)format=decoder.outputFormat
                        if(o>=0){
                            stalled=0
                            if(info.size>0)consume(decoder.getOutputBuffer(o)!!)
                            decoder.releaseOutputBuffer(o,false)
                            if((info.flags and MediaCodec.BUFFER_FLAG_END_OF_STREAM)!=0)break
                        }else require(++stalled<1500)
                    }
                }
                flush();require(samples>=2)
                val source=file.channel.map(FileChannel.MapMode.READ_ONLY,0,file.length()).order(ByteOrder.LITTLE_ENDIAN)
                if(rate==22050)return source
                val count=((samples.toLong()*22050+rate-1)/rate).toInt()
                val output=buffer(count*4)
                NightDSP.run(rate,source,samples,source,source,output,count)
                return output
            }
        }finally{
            codec?.release();extractor.release();pcm.delete()
        }
    }
}
