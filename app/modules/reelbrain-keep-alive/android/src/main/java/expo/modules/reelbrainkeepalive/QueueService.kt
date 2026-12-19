package expo.modules.reelbrainkeepalive

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.os.Build
import android.os.PowerManager
import androidx.core.app.NotificationCompat
import com.facebook.react.HeadlessJsTaskService
import com.facebook.react.bridge.Arguments
import com.facebook.react.jstasks.HeadlessJsTaskConfig

/**
 * Keeps the summarizing queue alive after the person leaves the app.
 * Android freezes a hidden app within seconds. A foreground service with a
 * visible notification is the allowed way to keep working. The headless task
 * also keeps JavaScript timers running while the screen shows another app.
 */
class QueueService : HeadlessJsTaskService() {
  private var wakeLock: PowerManager.WakeLock? = null

  override fun getTaskConfig(intent: Intent?): HeadlessJsTaskConfig? =
    HeadlessJsTaskConfig(TASK, Arguments.createMap(), 0, true)

  override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
    val text = intent?.getStringExtra(EXTRA_TEXT) ?: "Summarizing your videos"
    try {
      val note = progressNotification(this, text)
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
        startForeground(PROGRESS_ID, note, ServiceInfo.FOREGROUND_SERVICE_TYPE_DATA_SYNC)
      } else {
        startForeground(PROGRESS_ID, note)
      }
    } catch (e: Exception) {
      // Android refuses a start from the background. The queue then waits for the next app open.
      stopSelf()
      return START_NOT_STICKY
    }
    running = true
    if (wakeLock == null) {
      val pm = getSystemService(Context.POWER_SERVICE) as PowerManager
      wakeLock = pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "reelbrain:queue").apply {
        setReferenceCounted(false)
        acquire(20 * 60 * 1000L)
      }
    }
    super.onStartCommand(intent, flags, startId)
    // Not sticky: a restart without the app's screen has no queue to run.
    return START_NOT_STICKY
  }

  // Android 15 calls this when the daily limit for this kind of service is used up.
  override fun onTimeout(startId: Int, fgsType: Int) {
    stopSelf()
  }

  override fun onDestroy() {
    running = false
    try {
      wakeLock?.let { if (it.isHeld) it.release() }
    } catch (e: Exception) {
    }
    wakeLock = null
    super.onDestroy()
  }

  companion object {
    const val TASK = "ReelbrainQueue"
    const val EXTRA_TEXT = "text"
    const val PROGRESS_ID = 4201
    const val DONE_ID = 4202
    private const val PROGRESS_CHANNEL = "queue"
    private const val DONE_CHANNEL = "done"

    @Volatile
    var running = false

    private fun openApp(context: Context): PendingIntent? {
      val launch = context.packageManager.getLaunchIntentForPackage(context.packageName) ?: return null
      return PendingIntent.getActivity(
        context, 0, launch, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
      )
    }

    private fun channel(context: Context, id: String, name: String, importance: Int) {
      if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return
      val manager = context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
      if (manager.getNotificationChannel(id) == null) {
        manager.createNotificationChannel(NotificationChannel(id, name, importance).apply { setShowBadge(false) })
      }
    }

    fun progressNotification(context: Context, text: String): Notification {
      channel(context, PROGRESS_CHANNEL, "Summarizing", NotificationManager.IMPORTANCE_LOW)
      return NotificationCompat.Builder(context, PROGRESS_CHANNEL)
        .setSmallIcon(android.R.drawable.stat_notify_sync)
        .setContentTitle("Reelbrain")
        .setContentText(text)
        .setOngoing(true)
        .setOnlyAlertOnce(true)
        .setProgress(0, 0, true)
        .setContentIntent(openApp(context))
        .build()
    }

    fun doneNotification(context: Context, title: String, text: String): Notification {
      channel(context, DONE_CHANNEL, "Summaries ready", NotificationManager.IMPORTANCE_DEFAULT)
      return NotificationCompat.Builder(context, DONE_CHANNEL)
        .setSmallIcon(android.R.drawable.stat_notify_sync_noanim)
        .setContentTitle(title)
        .setContentText(text)
        .setAutoCancel(true)
        .setContentIntent(openApp(context))
        .build()
    }
  }
}
