package com.laciloka.pos

import android.app.Activity
import android.content.Intent
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.BaseActivityEventListener
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod

class BarcodeScannerModule(
  reactContext: ReactApplicationContext
) : ReactContextBaseJavaModule(reactContext) {

  companion object {
    const val MODULE_NAME = "LaciLokaBarcodeScanner"
    private const val REQUEST_CODE_SCAN = 26041
  }

  private val lock = Any()
  private var pendingPromise: Promise? = null

  private val activityEventListener = object : BaseActivityEventListener() {
    override fun onActivityResult(
      activity: Activity,
      requestCode: Int,
      resultCode: Int,
      data: Intent?
    ) {
      if (requestCode != REQUEST_CODE_SCAN) return

      val promise = synchronized(lock) {
        val current = pendingPromise
        pendingPromise = null
        current
      } ?: return

      val payload = Arguments.createMap()
      when (resultCode) {
        Activity.RESULT_OK -> {
          val scannedValue = data?.getStringExtra(BarcodeScannerActivity.EXTRA_BARCODE_VALUE)
          if (!scannedValue.isNullOrBlank()) {
            payload.putString("status", "scanned")
            payload.putString("value", scannedValue)
          } else {
            payload.putString("status", "cancelled")
          }
        }
        BarcodeScannerActivity.RESULT_MANUAL_INPUT -> {
          payload.putString("status", "manual")
        }
        else -> {
          payload.putString("status", "cancelled")
        }
      }
      promise.resolve(payload)
    }
  }

  init {
    reactContext.addActivityEventListener(activityEventListener)
  }

  override fun getName(): String = MODULE_NAME

  @ReactMethod
  fun scanBarcode(promise: Promise) {
    val currentActivity = reactApplicationContext.currentActivity
    if (currentActivity == null) {
      promise.reject("NO_ACTIVITY", "Aktivitas aplikasi tidak tersedia untuk membuka kamera.")
      return
    }

    val previousPromise = synchronized(lock) {
      val prev = pendingPromise
      pendingPromise = promise
      prev
    }
    if (previousPromise != null) {
      val cancelled = Arguments.createMap().apply {
        putString("status", "cancelled")
      }
      previousPromise.resolve(cancelled)
    }

    try {
      val intent = Intent(currentActivity, BarcodeScannerActivity::class.java)
      currentActivity.startActivityForResult(intent, REQUEST_CODE_SCAN)
    } catch (err: Exception) {
      val failedPromise = synchronized(lock) {
        val current = pendingPromise
        pendingPromise = null
        current
      }
      failedPromise?.reject(
        "SCANNER_LAUNCH_FAILED",
        err.message ?: "Gagal membuka pemindai barcode kamera."
      )
    }
  }

  override fun invalidate() {
    val orphanedPromise = synchronized(lock) {
      val current = pendingPromise
      pendingPromise = null
      current
    }
    if (orphanedPromise != null) {
      val cancelled = Arguments.createMap().apply {
        putString("status", "cancelled")
      }
      orphanedPromise.resolve(cancelled)
    }
    reactApplicationContext.removeActivityEventListener(activityEventListener)
    super.invalidate()
  }
}
