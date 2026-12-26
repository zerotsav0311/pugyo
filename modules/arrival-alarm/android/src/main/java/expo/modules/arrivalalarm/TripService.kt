package expo.modules.arrivalalarm

import android.annotation.SuppressLint
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.location.Location
import android.location.LocationListener
import android.location.LocationManager
import android.os.Build
import android.os.IBinder
import android.os.Looper
import android.os.PowerManager
import android.util.Log
import androidx.core.app.NotificationCompat
import androidx.core.app.ServiceCompat

/**
 * Follows the trip while the phone is locked.
 *
 * It listens to Android's own location providers and keeps the processor awake, so every reading
 * reaches the app at once. Ready-made background location goes through Android's job scheduler,
 * which may hold readings back while the phone is idle: too risky for an alarm. It also means the
 * app works on phones without Google Play services.
 */
class TripService : Service() {
  private var wakeLock: PowerManager.WakeLock? = null
  private val locations by lazy { getSystemService(Context.LOCATION_SERVICE) as LocationManager }
  private val filter = FixFilter()

  private val listener = object : LocationListener {
    override fun onLocationChanged(location: Location) {
      if (filter.accept(location)) onFix?.invoke(location)
    }

    // Older Android versions crash if these are missing.
    override fun onProviderEnabled(provider: String) = Unit
    override fun onProviderDisabled(provider: String) = Unit

    @Deprecated("Needed below Android 10")
    override fun onStatusChanged(provider: String?, status: Int, extras: android.os.Bundle?) = Unit
  }

  override fun onBind(intent: Intent?): IBinder? = null

  override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
    try {
      ServiceCompat.startForeground(
        this,
        NOTIFICATION_ID,
        notice(intent),
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) ServiceInfo.FOREGROUND_SERVICE_TYPE_LOCATION else 0,
      )
      listen()
    } catch (e: RuntimeException) {
      Log.e(TAG, "Android did not allow the trip to be followed", e)
      stopSelf()
    }
    // If Android ever kills the app there is no trip logic left to feed, so do not restart alone.
    // The "location lost" warning, which Android keeps for us, covers that case.
    return START_NOT_STICKY
  }

  @SuppressLint("MissingPermission", "WakelockTimeout") // The app checks permission first; released in onDestroy.
  private fun listen() {
    if (wakeLock == null) {
      wakeLock = (getSystemService(Context.POWER_SERVICE) as PowerManager)
        .newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "pugyo:trip")
        .apply { acquire() }
    }
    locations.removeUpdates(listener)
    for (provider in providers(locations)) {
      locations.requestLocationUpdates(provider, INTERVAL_MS, 0f, listener, Looper.getMainLooper())
    }
  }

  override fun onDestroy() {
    locations.removeUpdates(listener)
    wakeLock?.release()
    wakeLock = null
    super.onDestroy()
  }

  private fun notice(intent: Intent?): Notification {
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
      val name = intent?.getStringExtra(EXTRA_CHANNEL) ?: "Trip"
      (getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager)
        .createNotificationChannel(NotificationChannel(CHANNEL_ID, name, NotificationManager.IMPORTANCE_LOW))
    }
    return NotificationCompat.Builder(this, CHANNEL_ID)
      .setSmallIcon(notificationIcon(this))
      .setColor(SIGN_YELLOW)
      .setContentTitle(intent?.getStringExtra(EXTRA_TITLE))
      .setContentText(intent?.getStringExtra(EXTRA_BODY))
      .setOngoing(true)
      .setContentIntent(openApp(this))
      .setForegroundServiceBehavior(NotificationCompat.FOREGROUND_SERVICE_IMMEDIATE)
      .build()
  }

  companion object {
    private const val TAG = "TripService"
    private const val CHANNEL_ID = "trip"
    private const val NOTIFICATION_ID = 7100
    private const val INTERVAL_MS = 5000L
    const val EXTRA_TITLE = "title"
    const val EXTRA_BODY = "body"
    const val EXTRA_CHANNEL = "channel"

    /** Where readings go. Set by the module for as long as the app's code is running. */
    @Volatile var onFix: ((Location) -> Unit)? = null

    /** GPS for precision, the others for when a bus roof or a tunnel blocks it. */
    fun providers(locations: LocationManager): List<String> {
      val wanted = mutableListOf(LocationManager.GPS_PROVIDER, LocationManager.NETWORK_PROVIDER)
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) wanted += LocationManager.FUSED_PROVIDER
      return wanted.filter { it in locations.allProviders }
    }
  }
}

/** Several providers report at once. Drops rough readings while precise ones are still coming in. */
private class FixFilter {
  private var lastPreciseAt = Long.MIN_VALUE / 2

  fun accept(location: Location): Boolean {
    val now = location.elapsedRealtimeNanos / 1_000_000
    val accuracy = if (location.hasAccuracy()) location.accuracy else 100f
    if (accuracy <= 50) {
      lastPreciseAt = maxOf(lastPreciseAt, now)
      return true
    }
    return now - lastPreciseAt > 30_000
  }
}

internal const val SIGN_YELLOW = 0xFFFFCD00.toInt()

internal fun notificationIcon(context: Context): Int {
  val own = context.resources.getIdentifier("notification_icon", "drawable", context.packageName)
  return if (own != 0) own else android.R.drawable.ic_lock_idle_alarm
}

internal fun openApp(context: Context): PendingIntent? =
  context.packageManager.getLaunchIntentForPackage(context.packageName)?.let {
    it.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP)
    PendingIntent.getActivity(
      context, 0, it, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
    )
  }
