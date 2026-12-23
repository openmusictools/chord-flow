package org.openmusictools.chordflow

import android.app.Activity
import android.app.AlertDialog
import android.content.Intent
import android.os.Bundle
import android.provider.Settings
import androidx.webkit.WebViewCompat

internal const val ROUTE="org.openmusictools.chordflow.NOTIFICATION"
internal fun flowTarget(ctx:android.content.Context,route:String,path:String="",name:String=""):android.app.PendingIntent{
    val intent=Intent(ctx,CheckWebView::class.java).apply{
        action=ROUTE
        putExtra("target",route)
        putExtra("path",path)
        putExtra("name",name)
    }
    return android.app.PendingIntent.getActivity(ctx,(route+"|"+path).hashCode(),intent,
        android.app.PendingIntent.FLAG_IMMUTABLE or android.app.PendingIntent.FLAG_UPDATE_CURRENT)
}

// Separate launcher so an absent provider can be reported before Tauri loads.
class CheckWebView : Activity() {
    override fun onCreate(state: Bundle?) {
        super.onCreate(state)
        val provider = runCatching { WebViewCompat.getCurrentWebViewPackage(this) }.getOrNull()
        val version = provider?.versionName.orEmpty()
        val major = version.substringBefore('.').toIntOrNull()
        // Chromium 100 introduced AbortSignal.throwIfAborted. Probe capabilities
        // in the client too, including on forks with nonstandard version strings.
        if (provider != null && (major == null || major >= 100)) {
            val incoming=intent
            val streams=when(incoming.action){
                Intent.ACTION_SEND_MULTIPLE -> incoming.getParcelableArrayListExtra<android.net.Uri>(Intent.EXTRA_STREAM).orEmpty()
                Intent.ACTION_SEND -> listOfNotNull(incoming.getParcelableExtra<android.net.Uri>(Intent.EXTRA_STREAM) ?: incoming.clipData?.getItemAt(0)?.uri)
                Intent.ACTION_VIEW -> listOfNotNull(incoming.data)
                else -> emptyList()
            }.filter{it.scheme=="content"}.distinct()
            startActivity(Intent(this, MainActivity::class.java).apply {
                if(incoming.action==ROUTE){
                    action=ROUTE
                    for(key in listOf("target","path","name"))putExtra(key,incoming.getStringExtra(key))
                }
                if(streams.isNotEmpty()){
                    action=Intent.ACTION_VIEW
                    setDataAndType(streams.first(),incoming.type)
                    clipData=android.content.ClipData.newRawUri("Audio",streams.first()).also{clip->
                        for(uri in streams.drop(1))clip.addItem(android.content.ClipData.Item(uri))
                    }
                    addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION or (incoming.flags and Intent.FLAG_GRANT_PERSISTABLE_URI_PERMISSION))
                }
                addFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP or Intent.FLAG_ACTIVITY_SINGLE_TOP)
            })
            finish()
            return
        }
        AlertDialog.Builder(this)
            .setTitle("יש לעדכן או להפעיל את Android System WebView")
            .setMessage("גרסה פעילה: " + version.ifBlank { "לא נמצאה" } +
                "\nמומלץ לעדכן לגרסה האחרונה הזמינה במכשיר ולפתוח שוב את האפליקציה.")
            .setPositiveButton("הגדרות") { _, _ ->
                runCatching { startActivity(Intent(Settings.ACTION_APPLICATION_SETTINGS)) }
                finish()
            }
            .setNegativeButton("סגירה") { _, _ -> finish() }
            .setOnCancelListener { finish() }
            .show()
    }
}
