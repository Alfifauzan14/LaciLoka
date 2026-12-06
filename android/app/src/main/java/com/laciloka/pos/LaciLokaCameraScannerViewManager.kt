package com.laciloka.pos

import android.Manifest
import android.content.pm.PackageManager
import android.media.AudioManager
import android.media.ToneGenerator
import android.os.SystemClock
import android.view.HapticFeedbackConstants
import android.view.ViewGroup
import android.widget.FrameLayout
import androidx.annotation.OptIn
import androidx.camera.core.Camera
import androidx.camera.core.CameraSelector
import androidx.camera.core.ExperimentalGetImage
import androidx.camera.core.ImageAnalysis
import androidx.camera.core.ImageProxy
import androidx.camera.core.Preview
import androidx.camera.lifecycle.ProcessCameraProvider
import androidx.camera.view.PreviewView
import androidx.core.content.ContextCompat
import androidx.lifecycle.LifecycleOwner
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.ReactContext
import com.facebook.react.common.MapBuilder
import com.facebook.react.uimanager.SimpleViewManager
import com.facebook.react.uimanager.ThemedReactContext
import com.facebook.react.uimanager.annotations.ReactProp
import com.facebook.react.uimanager.events.RCTEventEmitter
import com.google.mlkit.vision.barcode.BarcodeScanner
import com.google.mlkit.vision.barcode.BarcodeScannerOptions
import com.google.mlkit.vision.barcode.BarcodeScanning
import com.google.mlkit.vision.barcode.common.Barcode
import com.google.mlkit.vision.common.InputImage
import java.util.concurrent.ExecutorService
import java.util.concurrent.Executors

class LaciLokaCameraScannerView(
  private val reactContext: ThemedReactContext
) : FrameLayout(reactContext) {

  companion object {
    private val CONTROL_CHARS_REGEX = Regex("[\\r\\n\\t\\u0000-\\u001F\\u007F]")
  }

  private val previewView = PreviewView(reactContext).apply {
    layoutParams = LayoutParams(
      ViewGroup.LayoutParams.MATCH_PARENT,
      ViewGroup.LayoutParams.MATCH_PARENT
    )
    implementationMode = PreviewView.ImplementationMode.COMPATIBLE
    scaleType = PreviewView.ScaleType.FILL_CENTER
  }

  private var cameraProvider: ProcessCameraProvider? = null
  private var camera: Camera? = null
  private var imageAnalysis: ImageAnalysis? = null
  private var cameraExecutor: ExecutorService? = null
  private var barcodeScanner: BarcodeScanner? = null
  private var toneGenerator: ToneGenerator? = null

  private var isActive: Boolean = false
  private var isTorchEnabled: Boolean = false
  private var cooldownMs: Long = 1000L
  private var lastScannedCode: String? = null
  private var lastScannedAtMs: Long = 0L

  // Required so CameraX PreviewView re-measures inside React Native flex layout.
  private val measureAndLayoutRunnable = Runnable {
    measure(
      MeasureSpec.makeMeasureSpec(width, MeasureSpec.EXACTLY),
      MeasureSpec.makeMeasureSpec(height, MeasureSpec.EXACTLY)
    )
    layout(left, top, right, bottom)
  }

  init {
    addView(previewView)
    try {
      toneGenerator = ToneGenerator(AudioManager.STREAM_MUSIC, 80)
    } catch (_: Exception) {
      toneGenerator = null
    }
  }

  override fun requestLayout() {
    super.requestLayout()
    post(measureAndLayoutRunnable)
  }

  fun setScannerActive(active: Boolean) {
    if (isActive == active) return
    isActive = active
    if (active) {
      startCamera()
    } else {
      stopCamera()
    }
  }

  fun setTorchEnabled(enabled: Boolean) {
    isTorchEnabled = enabled
    camera?.cameraControl?.enableTorch(enabled)
  }

  fun setCooldownMs(ms: Int) {
    cooldownMs = ms.coerceIn(300, 5000).toLong()
  }

  private fun startCamera() {
    if (ContextCompat.checkSelfPermission(reactContext, Manifest.permission.CAMERA)
      != PackageManager.PERMISSION_GRANTED
    ) {
      return
    }

    if (cameraExecutor == null || cameraExecutor?.isShutdown == true) {
      cameraExecutor = Executors.newSingleThreadExecutor()
    }
    if (barcodeScanner == null) {
      val options = BarcodeScannerOptions.Builder()
        .setBarcodeFormats(
          Barcode.FORMAT_EAN_13,
          Barcode.FORMAT_EAN_8,
          Barcode.FORMAT_UPC_A,
          Barcode.FORMAT_UPC_E,
          Barcode.FORMAT_CODE_128,
          Barcode.FORMAT_CODE_39,
          Barcode.FORMAT_CODE_93,
          Barcode.FORMAT_CODABAR,
          Barcode.FORMAT_ITF,
          Barcode.FORMAT_QR_CODE
        )
        .build()
      barcodeScanner = BarcodeScanning.getClient(options)
    }

    val providerFuture = ProcessCameraProvider.getInstance(reactContext)
    providerFuture.addListener({
      if (!isActive) return@addListener
      try {
        val provider = providerFuture.get()
        cameraProvider = provider
        val lifecycleOwner = reactContext.currentActivity as? LifecycleOwner ?: return@addListener

        val preview = Preview.Builder().build().also {
          it.surfaceProvider = previewView.surfaceProvider
        }

        val analysis = ImageAnalysis.Builder()
          .setBackpressureStrategy(ImageAnalysis.STRATEGY_KEEP_ONLY_LATEST)
          .build()

        val executor = cameraExecutor ?: return@addListener
        analysis.setAnalyzer(executor) { imageProxy ->
          processFrame(imageProxy)
        }
        imageAnalysis = analysis

        provider.unbindAll()
        camera = provider.bindToLifecycle(
          lifecycleOwner,
          CameraSelector.DEFAULT_BACK_CAMERA,
          preview,
          analysis
        )
        camera?.cameraControl?.enableTorch(isTorchEnabled)
        post(measureAndLayoutRunnable)
      } catch (_: Exception) {
        // Camera bind failure is non-fatal; user can close scanner cleanly.
      }
    }, ContextCompat.getMainExecutor(reactContext))
  }

  @OptIn(ExperimentalGetImage::class)
  private fun processFrame(imageProxy: ImageProxy) {
    val mediaImage = imageProxy.image
    val scanner = barcodeScanner
    if (!isActive || mediaImage == null || scanner == null) {
      imageProxy.close()
      return
    }

    val inputImage = InputImage.fromMediaImage(mediaImage, imageProxy.imageInfo.rotationDegrees)
    scanner.process(inputImage)
      .addOnSuccessListener { barcodes ->
        val raw = barcodes.firstOrNull { !it.rawValue.isNullOrBlank() }?.rawValue ?: return@addOnSuccessListener
        val normalized = raw.replace(CONTROL_CHARS_REGEX, "").trim()
        if (normalized.length < 2) return@addOnSuccessListener

        val now = SystemClock.elapsedRealtime()
        if (normalized == lastScannedCode && (now - lastScannedAtMs) < cooldownMs) {
          return@addOnSuccessListener
        }
        lastScannedCode = normalized
        lastScannedAtMs = now

        post {
          performHapticFeedback(HapticFeedbackConstants.VIRTUAL_KEY)
          try {
            toneGenerator?.startTone(ToneGenerator.TONE_PROP_BEEP, 90)
          } catch (_: Exception) {
            // Ignore audio feedback failure on muted/restricted devices.
          }
          emitBarcodeEvent(normalized)
        }
      }
      .addOnCompleteListener {
        imageProxy.close()
      }
  }

  @Suppress("DEPRECATION")
  private fun emitBarcodeEvent(code: String) {
    val event = Arguments.createMap().apply {
      putString("code", code)
    }
    val ctx: ReactContext = reactContext
    ctx.getJSModule(RCTEventEmitter::class.java)
      .receiveEvent(id, "onBarcodeScanned", event)
  }

  fun stopCamera() {
    imageAnalysis?.clearAnalyzer()
    imageAnalysis = null
    try {
      cameraProvider?.unbindAll()
    } catch (_: Exception) {
      // Ignore unbind errors on teardown.
    }
    camera = null
  }

  fun cleanup() {
    isActive = false
    stopCamera()
    try {
      barcodeScanner?.close()
    } catch (_: Exception) {
      // Ignore close errors.
    }
    barcodeScanner = null
    cameraExecutor?.shutdown()
    cameraExecutor = null
    toneGenerator?.release()
    toneGenerator = null
  }
}

class LaciLokaCameraScannerViewManager : SimpleViewManager<LaciLokaCameraScannerView>() {

  companion object {
    const val REACT_CLASS = "LaciLokaCameraScannerView"
  }

  override fun getName(): String = REACT_CLASS

  override fun createViewInstance(reactContext: ThemedReactContext): LaciLokaCameraScannerView {
    return LaciLokaCameraScannerView(reactContext)
  }

  @ReactProp(name = "active", defaultBoolean = false)
  fun setActive(view: LaciLokaCameraScannerView, active: Boolean) {
    view.setScannerActive(active)
  }

  @ReactProp(name = "torchEnabled", defaultBoolean = false)
  fun setTorchEnabled(view: LaciLokaCameraScannerView, enabled: Boolean) {
    view.setTorchEnabled(enabled)
  }

  @ReactProp(name = "cooldownMs", defaultInt = 1000)
  fun setCooldownMs(view: LaciLokaCameraScannerView, ms: Int) {
    view.setCooldownMs(ms)
  }

  override fun getExportedCustomDirectEventTypeConstants(): MutableMap<String, Any> {
    return MapBuilder.of(
      "onBarcodeScanned",
      MapBuilder.of("registrationName", "onBarcodeScanned")
    )
  }

  override fun onDropViewInstance(view: LaciLokaCameraScannerView) {
    view.cleanup()
    super.onDropViewInstance(view)
  }
}
