package org.openmusictools.chordflow

import android.app.Activity
import android.app.AlertDialog
import android.content.Intent
import android.os.Bundle
import android.provider.Settings
import androidx.webkit.WebViewCompat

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
            startActivity(Intent(this, MainActivity::class.java).apply {
                if (intent.action==Intent.ACTION_VIEW && intent.data?.scheme=="content") {
                    action=Intent.ACTION_VIEW
                    setDataAndType(intent.data,intent.type)
                    addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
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
