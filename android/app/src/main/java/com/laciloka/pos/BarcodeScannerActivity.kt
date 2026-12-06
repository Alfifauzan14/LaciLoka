package com.laciloka.pos

import android.Manifest
import android.app.Activity
import android.content.Intent
import android.content.pm.ActivityInfo
import android.content.pm.PackageManager
import android.graphics.Color
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.os.Bundle
import android.util.TypedValue
import android.view.Gravity
import android.view.View
import android.view.ViewGroup
import android.widget.FrameLayout
import android.widget.LinearLayout
import android.widget.TextView
import androidx.annotation.OptIn
import androidx.appcompat.app.AppCompatActivity
import androidx.camera.core.Camera
import androidx.camera.core.CameraSelector
import androidx.camera.core.ExperimentalGetImage
import androidx.camera.core.ImageAnalysis
import androidx.camera.core.ImageProxy
import androidx.camera.core.Preview
import androidx.camera.lifecycle.ProcessCameraProvider
import androidx.camera.view.PreviewView
import androidx.core.content.ContextCompat
import androidx.core.view.ViewCompat
import androidx.core.view.WindowInsetsCompat
import com.google.mlkit.vision.barcode.BarcodeScanner
import com.google.mlkit.vision.barcode.BarcodeScannerOptions
import com.google.mlkit.vision.barcode.BarcodeScanning
import com.google.mlkit.vision.barcode.common.Barcode
import com.google.mlkit.vision.common.InputImage
import java.util.concurrent.ExecutorService
import java.util.concurrent.Executors
import java.util.concurrent.atomic.AtomicBoolean

class BarcodeScannerActivity : AppCompatActivity() {

  companion object {
    const val EXTRA_BARCODE_VALUE = "barcode_value"
    const val RESULT_MANUAL_INPUT = Activity.RESULT_FIRST_USER

    private val CONTROL_CHARS_REGEX = Regex("[\\r\\n\\t\\u0000-\\u001F\\u007F]")
  }

  private lateinit var previewView: PreviewView
  private lateinit var torchButton: TextView
  private lateinit var topBar: LinearLayout
  private lateinit var bottomBar: LinearLayout

  private var cameraProvider: ProcessCameraProvider? = null
  private var camera: Camera? = null
  private var imageAnalysis: ImageAnalysis? = null
  private var cameraExecutor: ExecutorService? = null
  private var barcodeScanner: BarcodeScanner? = null
  private var torchEnabled: Boolean = false
  private val hasCompleted = AtomicBoolean(false)

  override fun onCreate(savedInstanceState: Bundle?) {
    super.onCreate(savedInstanceState)
    requestedOrientation = ActivityInfo.SCREEN_ORIENTATION_PORTRAIT

    if (ContextCompat.checkSelfPermission(this, Manifest.permission.CAMERA)
      != PackageManager.PERMISSION_GRANTED
    ) {
      finishWithResult(RESULT_MANUAL_INPUT)
      return
    }

    setContentView(buildScannerLayout())

    cameraExecutor = Executors.newSingleThreadExecutor()
    val scannerOptions = BarcodeScannerOptions.Builder()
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
        Barcode.FORMAT_QR_CODE,
        Barcode.FORMAT_PDF417,
        Barcode.FORMAT_AZTEC,
        Barcode.FORMAT_DATA_MATRIX
      )
      .build()
    barcodeScanner = BarcodeScanning.getClient(scannerOptions)

    startCamera()
  }

  private fun buildScannerLayout(): View {
    val root = FrameLayout(this).apply {
      layoutParams = ViewGroup.LayoutParams(
        ViewGroup.LayoutParams.MATCH_PARENT,
        ViewGroup.LayoutParams.MATCH_PARENT
      )
      setBackgroundColor(Color.parseColor("#090C10"))
    }

    previewView = PreviewView(this).apply {
      layoutParams = FrameLayout.LayoutParams(
        ViewGroup.LayoutParams.MATCH_PARENT,
        ViewGroup.LayoutParams.MATCH_PARENT
      )
      scaleType = PreviewView.ScaleType.FILL_CENTER
    }
    root.addView(previewView)

    // Center viewfinder + hint
    val centerOverlay = LinearLayout(this).apply {
      orientation = LinearLayout.VERTICAL
      gravity = Gravity.CENTER_HORIZONTAL
      layoutParams = FrameLayout.LayoutParams(
        ViewGroup.LayoutParams.WRAP_CONTENT,
        ViewGroup.LayoutParams.WRAP_CONTENT,
        Gravity.CENTER
      )
    }

    val metrics = resources.displayMetrics
    val frameWidth = minOf(dp(260), (metrics.widthPixels * 0.68f).toInt())
    val frameHeight = minOf(dp(140), (metrics.heightPixels * 0.38f).toInt())

    val viewfinderBox = View(this).apply {
      layoutParams = LinearLayout.LayoutParams(frameWidth, frameHeight)
      background = GradientDrawable().apply {
        setColor(Color.parseColor("#1A090C10"))
        setStroke(dp(3), Color.parseColor("#F59E0B"))
        cornerRadius = dp(14).toFloat()
      }
    }
    centerOverlay.addView(viewfinderBox)

    val hintText = TextView(this).apply {
      text = "Arahkan kamera ke barcode produk"
      setTextColor(Color.WHITE)
      setTextSize(TypedValue.COMPLEX_UNIT_SP, 13f)
      setTypeface(Typeface.DEFAULT, Typeface.BOLD)
      gravity = Gravity.CENTER
      setPadding(dp(14), dp(8), dp(14), dp(8))
      background = GradientDrawable().apply {
        setColor(Color.parseColor("#CC090C10"))
        cornerRadius = dp(8).toFloat()
      }
      layoutParams = LinearLayout.LayoutParams(
        ViewGroup.LayoutParams.WRAP_CONTENT,
        ViewGroup.LayoutParams.WRAP_CONTENT
      ).apply {
        topMargin = dp(12)
      }
    }
    centerOverlay.addView(hintText)
    root.addView(centerOverlay)

    // Top bar: Close ("Tutup") + Torch ("Senter")
    topBar = LinearLayout(this).apply {
      orientation = LinearLayout.HORIZONTAL
      gravity = Gravity.CENTER_VERTICAL
      setBackgroundColor(Color.parseColor("#80090C10"))
      setPadding(dp(16), dp(14), dp(16), dp(14))
      layoutParams = FrameLayout.LayoutParams(
        ViewGroup.LayoutParams.MATCH_PARENT,
        ViewGroup.LayoutParams.WRAP_CONTENT,
        Gravity.TOP
      )
    }

    val closeButton = createPillButton(
      label = "Tutup",
      bgColor = Color.parseColor("#CC1E293B"),
      textColor = Color.WHITE,
      borderColor = Color.parseColor("#4DFFFFFF")
    ).apply {
      contentDescription = "Tutup pemindai barcode"
      setOnClickListener { finishWithResult(Activity.RESULT_CANCELED) }
    }
    topBar.addView(closeButton)

    val spacer = View(this).apply {
      layoutParams = LinearLayout.LayoutParams(0, dp(1), 1f)
    }
    topBar.addView(spacer)

    torchButton = createPillButton(
      label = "Senter",
      bgColor = Color.parseColor("#CC1E293B"),
      textColor = Color.WHITE,
      borderColor = Color.parseColor("#4DFFFFFF")
    ).apply {
      contentDescription = "Nyalakan atau matikan senter"
      visibility = View.INVISIBLE
      setOnClickListener { toggleTorch() }
    }
    topBar.addView(torchButton)
    root.addView(topBar)

    // Bottom bar: Manual input button ("Ketik Manual")
    bottomBar = LinearLayout(this).apply {
      orientation = LinearLayout.HORIZONTAL
      gravity = Gravity.CENTER
      setBackgroundColor(Color.parseColor("#80090C10"))
      setPadding(dp(16), dp(14), dp(16), dp(18))
      layoutParams = FrameLayout.LayoutParams(
        ViewGroup.LayoutParams.MATCH_PARENT,
        ViewGroup.LayoutParams.WRAP_CONTENT,
        Gravity.BOTTOM
      )
    }

    val manualButton = createPillButton(
      label = "Ketik Manual",
      bgColor = Color.parseColor("#0D7377"),
      textColor = Color.WHITE,
      borderColor = Color.parseColor("#4DFFFFFF"),
      minHeightDp = 48,
      horizontalPaddingDp = 24
    ).apply {
      contentDescription = "Ketik kode barcode secara manual"
      setOnClickListener { finishWithResult(RESULT_MANUAL_INPUT) }
    }
    bottomBar.addView(manualButton)
    root.addView(bottomBar)

    ViewCompat.setOnApplyWindowInsetsListener(root) { _, insets ->
      val systemBars = insets.getInsets(WindowInsetsCompat.Type.systemBars())
      topBar.setPadding(
        dp(16) + systemBars.left,
        dp(12) + systemBars.top,
        dp(16) + systemBars.right,
        dp(12)
      )
      bottomBar.setPadding(
        dp(16) + systemBars.left,
        dp(12),
        dp(16) + systemBars.right,
        dp(16) + systemBars.bottom
      )
      insets
    }

    return root
  }

  private fun createPillButton(
    label: String,
    bgColor: Int,
    textColor: Int,
    borderColor: Int,
    minHeightDp: Int = 44,
    horizontalPaddingDp: Int = 18
  ): TextView {
    return TextView(this).apply {
      text = label
      setTextColor(textColor)
      setTextSize(TypedValue.COMPLEX_UNIT_SP, 14f)
      setTypeface(Typeface.DEFAULT, Typeface.BOLD)
      gravity = Gravity.CENTER
      minHeight = dp(minHeightDp)
      setPadding(dp(horizontalPaddingDp), dp(8), dp(horizontalPaddingDp), dp(8))
      background = GradientDrawable().apply {
        setColor(bgColor)
        setStroke(dp(1), borderColor)
        cornerRadius = dp(10).toFloat()
      }
      isClickable = true
      isFocusable = true
    }
  }

  private fun startCamera() {
    val providerFuture = ProcessCameraProvider.getInstance(this)
    providerFuture.addListener(
      {
        if (isFinishing || isDestroyed || hasCompleted.get()) {
          return@addListener
        }
        try {
          val provider = providerFuture.get()
          cameraProvider = provider
          bindCameraUseCases(provider)
        } catch (_: Exception) {
          finishWithResult(RESULT_MANUAL_INPUT)
        }
      },
      ContextCompat.getMainExecutor(this)
    )
  }

  private fun bindCameraUseCases(provider: ProcessCameraProvider) {
    val executor = cameraExecutor ?: return

    val preview = Preview.Builder().build().also {
      it.surfaceProvider = previewView.surfaceProvider
    }

    val analysis = ImageAnalysis.Builder()
      .setBackpressureStrategy(ImageAnalysis.STRATEGY_KEEP_ONLY_LATEST)
      .build()
      .also { useCase ->
        useCase.setAnalyzer(executor) { imageProxy ->
          processImageProxy(imageProxy)
        }
      }
    imageAnalysis = analysis

    val selector = when {
      provider.hasCamera(CameraSelector.DEFAULT_BACK_CAMERA) -> CameraSelector.DEFAULT_BACK_CAMERA
      provider.hasCamera(CameraSelector.DEFAULT_FRONT_CAMERA) -> CameraSelector.DEFAULT_FRONT_CAMERA
      else -> {
        finishWithResult(RESULT_MANUAL_INPUT)
        return
      }
    }

    try {
      provider.unbindAll()
      val boundCamera = provider.bindToLifecycle(this, selector, preview, analysis)
      camera = boundCamera
      val hasFlash = boundCamera.cameraInfo.hasFlashUnit()
      torchButton.visibility = if (hasFlash) View.VISIBLE else View.INVISIBLE
      updateTorchButtonStyle()
    } catch (_: Exception) {
      finishWithResult(RESULT_MANUAL_INPUT)
    }
  }

  @OptIn(ExperimentalGetImage::class)
  private fun processImageProxy(imageProxy: ImageProxy) {
    if (hasCompleted.get()) {
      imageProxy.close()
      return
    }

    val mediaImage = imageProxy.image
    val scanner = barcodeScanner
    if (mediaImage == null || scanner == null) {
      imageProxy.close()
      return
    }

    try {
      val inputImage = InputImage.fromMediaImage(mediaImage, imageProxy.imageInfo.rotationDegrees)
      scanner.process(inputImage)
        .addOnSuccessListener { barcodes ->
          if (hasCompleted.get()) return@addOnSuccessListener
          for (barcode in barcodes) {
            val rawValue = barcode.rawValue ?: continue
            val cleaned = CONTROL_CHARS_REGEX.replace(rawValue, "").trim()
            if (cleaned.length in 2..64 && hasCompleted.compareAndSet(false, true)) {
              runOnUiThread {
                val data = Intent().apply {
                  putExtra(EXTRA_BARCODE_VALUE, cleaned)
                }
                releaseCameraResources()
                setResult(Activity.RESULT_OK, data)
                finish()
              }
              return@addOnSuccessListener
            }
          }
        }
        .addOnCompleteListener {
          imageProxy.close()
        }
    } catch (_: Exception) {
      imageProxy.close()
    }
  }

  private fun toggleTorch() {
    val activeCamera = camera ?: return
    if (!activeCamera.cameraInfo.hasFlashUnit()) return
    torchEnabled = !torchEnabled
    try {
      activeCamera.cameraControl.enableTorch(torchEnabled)
      updateTorchButtonStyle()
    } catch (_: Exception) {
      torchEnabled = false
      updateTorchButtonStyle()
    }
  }

  private fun updateTorchButtonStyle() {
    torchButton.text = if (torchEnabled) "Senter: Nyala" else "Senter"
    torchButton.setTextColor(if (torchEnabled) Color.parseColor("#090C10") else Color.WHITE)
    torchButton.background = GradientDrawable().apply {
      setColor(if (torchEnabled) Color.parseColor("#F59E0B") else Color.parseColor("#CC1E293B"))
      setStroke(dp(1), Color.parseColor("#4DFFFFFF"))
      cornerRadius = dp(10).toFloat()
    }
  }

  private fun finishWithResult(resultCode: Int) {
    if (!hasCompleted.compareAndSet(false, true)) return
    releaseCameraResources()
    setResult(resultCode)
    finish()
  }

  private fun releaseCameraResources() {
    try {
      if (torchEnabled) {
        camera?.cameraControl?.enableTorch(false)
        torchEnabled = false
      }
    } catch (_: Exception) {
    }
    try {
      imageAnalysis?.clearAnalyzer()
    } catch (_: Exception) {
    }
    try {
      cameraProvider?.unbindAll()
    } catch (_: Exception) {
    }
    imageAnalysis = null
    camera = null
    cameraProvider = null
  }

  override fun onDestroy() {
    hasCompleted.set(true)
    releaseCameraResources()
    try {
      barcodeScanner?.close()
    } catch (_: Exception) {
    }
    barcodeScanner = null
    try {
      cameraExecutor?.shutdownNow()
    } catch (_: Exception) {
    }
    cameraExecutor = null
    super.onDestroy()
  }

  private fun dp(value: Int): Int {
    return TypedValue.applyDimension(
      TypedValue.COMPLEX_UNIT_DIP,
      value.toFloat(),
      resources.displayMetrics
    ).toInt()
  }
}
