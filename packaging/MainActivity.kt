package org.openmusictools.chordflow

import ai.onnxruntime.OnnxTensor
import ai.onnxruntime.OrtEnvironment
import ai.onnxruntime.OrtSession
import android.webkit.WebView
import androidx.activity.enableEdgeToEdge
import androidx.webkit.WebViewCompat
import androidx.webkit.WebViewFeature
import java.nio.ByteBuffer
import java.nio.ByteOrder
import java.util.concurrent.Executors

class MainActivity : TauriActivity() {
    private val filesApi by lazy { FlowFiles(this) }
    override fun onPause(){super.onPause();filesApi.keepProcessing()}
    override fun onStop(){super.onStop();filesApi.keepProcessing()}
    override fun onResume(){super.onResume();filesApi.refreshPermissions()}
    override fun onNewIntent(intent: android.content.Intent) {super.onNewIntent(intent); filesApi.receive(intent)}
    override fun onActivityResult(requestCode:Int, resultCode:Int, data: android.content.Intent?) {
        if(requestCode==814) filesApi.saved(if(resultCode==RESULT_OK)data?.data else null) else if(requestCode==811) filesApi.picked(data) else super.onActivityResult(requestCode,resultCode,data)
    }
    override fun onCreate(state: android.os.Bundle?) {
        enableEdgeToEdge()
        super.onCreate(state)
        filesApi.receive(intent)
        onBackPressedDispatcher.addCallback(this,object:androidx.activity.OnBackPressedCallback(true){
            override fun handleOnBackPressed(){filesApi.back()}
        })
    }
    private val executor = Executors.newSingleThreadExecutor()
    private var session: OrtSession? = null
    private var owner = 0
    private var model = 0

    override fun onWebViewCreate(webView: WebView) {
        super.onWebViewCreate(webView)
        if (!WebViewFeature.isFeatureSupported(WebViewFeature.WEB_MESSAGE_LISTENER) ||
            !WebViewFeature.isFeatureSupported(WebViewFeature.WEB_MESSAGE_ARRAY_BUFFER)) return
        filesApi.attach(webView)
        WebViewCompat.addWebMessageListener(webView, "FlowORT", setOf("https://tauri.localhost")) {
            _, message, _, mainFrame, reply ->
            if (!mainFrame || message.type != androidx.webkit.WebMessageCompat.TYPE_ARRAY_BUFFER) return@addWebMessageListener
            val bytes = message.arrayBuffer ?: return@addWebMessageListener
            if (bytes.size !in 8..(8 + 1536 * 288 * 4)) return@addWebMessageListener
            val buffer = ByteBuffer.wrap(bytes).order(ByteOrder.LITTLE_ENDIAN)
            val job = buffer.int
            val kind = buffer.int
            executor.execute {
                if (kind == 0) {
                    if (job == owner) release()
                    return@execute
                }
                try {
                    android.util.Log.i("FlowAnalysis","inference start $kind")
                    val output = infer(job, kind, buffer)
                    android.util.Log.i("FlowAnalysis","inference complete $kind")
                    runOnUiThread { runCatching { reply.postMessage(output) } }
                } catch (error: Throwable) {
                    release()
                    val failure = "$job:" + error.toString().take(450)
                    webView.post { runCatching { reply.postMessage(failure) } }
                }
            }
        }
    }

    private fun release() {
        val old = session
        session = null
        old?.close()
    }

    // Binary layout: job id, model id, then little-endian float32 features.
    // Only one request is outstanding. A model is reused until the job ends.
    private fun infer(job: Int, kind: Int, input: ByteBuffer): ByteArray {
        require(kind == 1 || kind == 2)
        val rhythm = kind == 2
        val width = if (rhythm) 128 else 288
        val rows = input.remaining() / (4 * width)
        require(rows in 1..1536 && input.remaining() == rows * width * 4)
        val env = OrtEnvironment.getEnvironment()
        if (session == null || job != owner || model != kind) {
            release()
            val res = if (rhythm) R.raw.flow_beat else R.raw.flow_chords
            val weights = resources.openRawResource(res).use { it.readBytes() }
            session = OrtSession.SessionOptions().use { options ->
                options.setIntraOpNumThreads(1)
                options.setInterOpNumThreads(1)
                options.setCPUArenaAllocator(false)
                options.setMemoryPatternOptimization(false)
                env.createSession(weights, options)
            }
            owner = job
            model = kind
        }
        val shape = if (rhythm) longArrayOf(1, rows.toLong(), 128) else longArrayOf(rows.toLong(), 288)
        val names = if (rhythm) listOf("beat","downbeat") else
            listOf("triad","bass","seventh","ninth","eleventh","thirteenth")
        val key = if (rhythm) "spect" else "cqt"
        val out = ByteBuffer.allocate(4 + rows * (if (rhythm) 2 else 100) * 4).order(ByteOrder.LITTLE_ENDIAN)
        out.putInt(job)
        val floats = out.asFloatBuffer()
        OnnxTensor.createTensor(env, input.slice().order(ByteOrder.LITTLE_ENDIAN).asFloatBuffer(), shape).use { tensor ->
            session!!.run(mapOf(key to tensor)).use { result ->
                for (name in names) {
                    val value = result.get(name).get() as OnnxTensor
                    floats.put(value.floatBuffer)
                }
            }
        }
        check(!floats.hasRemaining())
        return out.array()
    }

    override fun onDestroy() {
        filesApi.close()
        executor.execute { release() }
        executor.shutdown()
        super.onDestroy()
    }
}
