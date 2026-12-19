package expo.modules.reelbrainkeepalive

import android.app.NotificationManager
import android.content.Context
import android.content.Intent
import androidx.core.content.ContextCompat
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

class ReelbrainKeepAliveModule : Module() {
  private val context: Context?
    get() = appContext.reactContext

  override fun definition() = ModuleDefinition {
    Name("ReelbrainKeepAlive")

    // Starts the service, or updates its notification text when it already runs.
    Function("start") { text: String ->
      val ctx = context ?: return@Function false
      try {
        if (QueueService.running) {
          val manager = ctx.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
          manager.notify(QueueService.PROGRESS_ID, QueueService.progressNotification(ctx, text))
        } else {
          val intent = Intent(ctx, QueueService::class.java).putExtra(QueueService.EXTRA_TEXT, text)
          ContextCompat.startForegroundService(ctx, intent)
        }
        true
      } catch (e: Exception) {
        false
      }
    }

    Function("stop") {
      try {
        context?.let { it.stopService(Intent(it, QueueService::class.java)) }
      } catch (e: Exception) {
      }
      null
    }

    // A normal notification, shown when the queue finishes while the app is hidden.
    Function("notifyDone") { title: String, text: String ->
      val ctx = context ?: return@Function
      try {
        val manager = ctx.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
        manager.notify(QueueService.DONE_ID, QueueService.doneNotification(ctx, title, text))
      } catch (e: Exception) {
        // No notification permission. The summaries wait in the inbox.
      }
    }

    Function("clearDone") {
      context?.let {
        (it.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager).cancel(QueueService.DONE_ID)
      }
      null
    }
  }
}
