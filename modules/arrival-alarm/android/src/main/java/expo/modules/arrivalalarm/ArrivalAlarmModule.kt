package expo.modules.arrivalalarm

import android.annotation.SuppressLint
import android.app.Activity
import android.app.NotificationChannel
import android.app.NotificationManager
import android.content.Context
import android.content.Intent
import android.location.Location
import android.location.LocationManager
import android.media.AudioAttributes
import android.media.AudioManager
import android.media.MediaPlayer
import android.media.RingtoneManager
import android.net.Uri
import android.os.Build
import android.os.PowerManager
import android.os.VibrationEffect
import android.os.Vibrator
import android.util.Log
import android.view.WindowManager
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import androidx.core.content.ContextCompat
import androidx.core.location.LocationManagerCompat
import androidx.core.os.bundleOf
import expo.modules.kotlin.Promise
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.util.concurrent.atomic.AtomicBoolean
import java.util.concurrent.atomic.AtomicInteger

/**
 * The Android side of a trip: following the location (see TripService), and ringing.
 *
 * It rings like an alarm clock rather than a notification: it plays on Android's alarm channel, so
 * it is heard in silent mode, and it loops until it is stopped.
 */
class ArrivalAlarmModule : Module() {
  private val context: Context
    get() = appContext.reactContext ?: throw Exceptions.ReactContextLost()

  override fun definition() = ModuleDefinition {
    Name("ArrivalAlarm")
    Events("onFix")

    OnCreate { TripService.onFix = { sendEvent("onFix", bundle(it)) } }
    OnDestroy { TripService.onFix = null }

    Function("follow") { title: String, body: String, channelName: String ->
      val intent = Intent(context, TripService::class.java)
        .putExtra(TripService.EXTRA_TITLE, title)
        .putExtra(TripService.EXTRA_BODY, body)
        .putExtra(TripService.EXTRA_CHANNEL, channelName)
      ContextCompat.startForegroundService(context, intent)
    }

    Function("unfollow") {
      context.stopService(Intent(context, TripService::class.java))
    }

    AsyncFunction("locate") { promise: Promise -> locate(promise) }

    Function("start") { title: String?, body: String?, channelName: String ->
      Ringer.start(context.applicationContext)
      if (title != null) {
        showOverLockScreen(true)
        notify(title, body ?: "", channelName)
      }
    }

    Function("stop") {
      Ringer.stop(context.applicationContext)
      NotificationManagerCompat.from(context).cancel(NOTIFICATION_ID)
      showOverLockScreen(false)
    }

    // The app may be opened by the alarm itself, after Android had closed its window.
    OnActivityEntersForeground {
      if (alarmShowing) showOverLockScreen(true)
    }
  }

  private fun bundle(location: Location) = bundleOf(
    "lat" to location.latitude,
    "lon" to location.longitude,
    "accuracy" to (if (location.hasAccuracy()) location.accuracy.toDouble() else 100.0),
    "time" to location.time.toDouble(),
  )

  /** Where the phone is now: a recent reading if there is one, otherwise the first new one. */
  @SuppressLint("MissingPermission")
  private fun locate(promise: Promise) {
    val locations = context.getSystemService(Context.LOCATION_SERVICE) as LocationManager
    val providers = TripService.providers(locations).filter { locations.isProviderEnabled(it) }
    try {
      val recent = providers.mapNotNull { locations.getLastKnownLocation(it) }.maxByOrNull { it.time }
      if (recent != null && System.currentTimeMillis() - recent.time < 2 * 60_000) {
        promise.resolve(bundle(recent))
        return
      }
      if (providers.isEmpty()) {
        promise.resolve(null)
        return
      }
      val answered = AtomicBoolean(false)
      val waiting = AtomicInteger(providers.size)
      for (provider in providers) {
        LocationManagerCompat.getCurrentLocation(
          locations, provider, null as android.os.CancellationSignal?, ContextCompat.getMainExecutor(context)
        ) { location: Location? ->
          val last = waiting.decrementAndGet() == 0
          if ((location != null || last) && answered.compareAndSet(false, true)) {
            promise.resolve((location ?: recent)?.let(::bundle))
          }
        }
      }
    } catch (e: SecurityException) {
      promise.reject("ERR_LOCATION_PERMISSION", "Location is not allowed", e)
    }
  }

  private fun notify(title: String, body: String, channelName: String) {
    val manager = context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
      // Silent on purpose: the Ringer makes the noise.
      val channel = NotificationChannel(CHANNEL_ID, channelName, NotificationManager.IMPORTANCE_HIGH)
      channel.setSound(null, null)
      channel.enableVibration(false)
      channel.lockscreenVisibility = NotificationCompat.VISIBILITY_PUBLIC
      manager.createNotificationChannel(channel)
    }
    val tap = openApp(context) ?: return
    val notification = NotificationCompat.Builder(context, CHANNEL_ID)
      .setSmallIcon(notificationIcon(context))
      .setColor(SIGN_YELLOW)
      .setContentTitle(title)
      .setContentText(body)
      .setCategory(NotificationCompat.CATEGORY_ALARM)
      .setPriority(NotificationCompat.PRIORITY_MAX)
      .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
      .setOngoing(true)
      .setContentIntent(tap)
      .setFullScreenIntent(tap, true)
      .build()
    try {
      NotificationManagerCompat.from(context).notify(NOTIFICATION_ID, notification)
    } catch (e: SecurityException) {
      Log.w(TAG, "Notifications are not allowed; ringing without one")
    }
  }

  private fun showOverLockScreen(show: Boolean) {
    alarmShowing = show
    val activity: Activity = appContext.currentActivity ?: return
    activity.runOnUiThread {
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O_MR1) {
        activity.setShowWhenLocked(show)
        activity.setTurnScreenOn(show)
      } else {
        @Suppress("DEPRECATION")
        val flags = WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED or
          WindowManager.LayoutParams.FLAG_TURN_SCREEN_ON
        if (show) activity.window.addFlags(flags) else activity.window.clearFlags(flags)
      }
    }
  }

  companion object {
    const val TAG = "ArrivalAlarm"
    private const val CHANNEL_ID = "arrival-alarm"
    private const val NOTIFICATION_ID = 7101
    @Volatile private var alarmShowing = false
  }
}

/** Owns the sound and vibration. One per app, so it survives the screen being closed. */
private object Ringer {
  private const val MIN_VOLUME = 0.7
  private val pattern = longArrayOf(0, 800, 400)

  private var player: MediaPlayer? = null
  private var volumeBefore: Int? = null

  @Synchronized
  fun start(context: Context) {
    if (player != null) return
    // Vibrate first: it still works if the sound cannot be played.
    vibrator(context).vibrate(pattern)
    raiseVolume(context)
    val sound = context.resources.getIdentifier("arrival_alarm", "raw", context.packageName)
    val own = if (sound != 0) Uri.parse("android.resource://${context.packageName}/$sound") else null
    val system = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_ALARM)
    player = listOfNotNull(own, system).firstNotNullOfOrNull { play(context, it) }
  }

  @Synchronized
  fun stop(context: Context) {
    vibrator(context).cancel()
    player?.release()
    player = null
    volumeBefore?.let { audio(context).setStreamVolume(AudioManager.STREAM_ALARM, it, 0) }
    volumeBefore = null
  }

  private fun play(context: Context, uri: Uri): MediaPlayer? {
    val candidate = MediaPlayer()
    return try {
      candidate.setAudioAttributes(alarmAttributes)
      candidate.setWakeMode(context, PowerManager.PARTIAL_WAKE_LOCK)
      candidate.setDataSource(context, uri)
      candidate.isLooping = true
      candidate.prepare()
      candidate.start()
      candidate
    } catch (e: Exception) {
      Log.e(ArrivalAlarmModule.TAG, "Could not play $uri", e)
      candidate.release()
      null
    }
  }

  /** A muted alarm volume would mean sleeping past the stop. Put back as it was afterwards. */
  private fun raiseVolume(context: Context) {
    val audio = audio(context)
    val wanted = (audio.getStreamMaxVolume(AudioManager.STREAM_ALARM) * MIN_VOLUME).toInt()
    val current = audio.getStreamVolume(AudioManager.STREAM_ALARM)
    if (current >= wanted) return
    try {
      audio.setStreamVolume(AudioManager.STREAM_ALARM, wanted, 0)
      volumeBefore = current
    } catch (e: SecurityException) {
      Log.w(ArrivalAlarmModule.TAG, "Do Not Disturb blocked changing the volume")
    }
  }

  private val alarmAttributes = AudioAttributes.Builder()
    .setUsage(AudioAttributes.USAGE_ALARM)
    .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
    .build()

  private fun audio(context: Context) =
    context.getSystemService(Context.AUDIO_SERVICE) as AudioManager

  @Suppress("DEPRECATION")
  private fun vibrator(context: Context) =
    context.getSystemService(Context.VIBRATOR_SERVICE) as Vibrator

  @Suppress("DEPRECATION")
  private fun Vibrator.vibrate(pattern: LongArray) {
    // Marked as an alarm, or Android ignores vibration requests from the background.
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
      vibrate(VibrationEffect.createWaveform(pattern, 0), alarmAttributes)
    } else {
      vibrate(pattern, 0, alarmAttributes)
    }
  }
}
