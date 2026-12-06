package com.laciloka.pos

import android.annotation.SuppressLint
import android.bluetooth.BluetoothAdapter
import android.bluetooth.BluetoothClass
import android.bluetooth.BluetoothDevice
import android.bluetooth.BluetoothManager
import android.bluetooth.BluetoothSocket
import android.content.Context
import android.os.Build
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import java.io.IOException
import java.util.Locale
import java.util.UUID
import java.util.concurrent.ExecutorService
import java.util.concurrent.Executors

class BluetoothPrinterFilterModule(
  reactContext: ReactApplicationContext
) : ReactContextBaseJavaModule(reactContext) {

  companion object {
    const val MODULE_NAME = "LaciLokaBluetoothPrinter"

    private const val SPP_UUID_STR = "00001101-0000-1000-8000-00805f9b34fb"
    private val SPP_UUID: UUID = UUID.fromString(SPP_UUID_STR)

    private val REJECTED_MAJOR_CLASSES = setOf(
      BluetoothClass.Device.Major.AUDIO_VIDEO,
      BluetoothClass.Device.Major.PHONE,
      BluetoothClass.Device.Major.WEARABLE,
      BluetoothClass.Device.Major.HEALTH,
      BluetoothClass.Device.Major.TOY,
      BluetoothClass.Device.Major.COMPUTER,
      BluetoothClass.Device.Major.NETWORKING,
      BluetoothClass.Device.Major.PERIPHERAL
    )

    private val REJECTED_AUDIO_UUID_PREFIXES = listOf(
      "0000110b", // A2DP Audio Sink
      "0000111e", // Hands-Free Profile (HFP)
      "00001108", // Headset Profile (HSP)
      "0000110e", // AVRCP Remote Control
      "0000110a"  // A2DP Audio Source
    )

    private val REJECTED_AUDIO_NAME_KEYWORDS = listOf(
      "tws",
      "airpods",
      "airpod",
      "earpod",
      "buds",
      "earbuds",
      "headset",
      "headphone",
      "earphone",
      "speaker",
      "jbl",
      "sony wh",
      "sony wf",
      "bose",
      "mi band",
      "miband",
      "watch",
      "audio",
      "soundbar",
      "lenovo lp",
      "baseus",
      "anker",
      "soundcore",
      "qcy",
      "haylou",
      "redmi buds",
      "galaxy buds",
      "encok"
    )

    private val REJECTED_SHORT_WORD_REGEX = Regex("\\b(car|band|pod)s?\\b")

    private val PRINTER_NAME_KEYWORDS = listOf(
      "printer",
      "rpp",
      "mpt",
      "pos",
      "thermal",
      "epson",
      "xprinter",
      "panda",
      "eppos",
      "vsc",
      "kassen",
      "blueprint",
      "zywell",
      "gprinter",
      "bixolon",
      "star",
      "sunmi",
      "pt-",
      "tp-",
      "mt-",
      "bt-",
      "58mm",
      "80mm",
      "innerprinter",
      "bluebamboo",
      "rongta",
      "hoin",
      "zj-",
      "goojprt",
      "peripage",
      "phomemo",
      "niimbot",
      "munbyn"
    )
  }

  private val ioExecutor: ExecutorService = Executors.newSingleThreadExecutor()

  override fun getName(): String = MODULE_NAME

  private fun getBluetoothAdapter(): BluetoothAdapter? {
    return if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
      val manager = reactApplicationContext.getSystemService(Context.BLUETOOTH_SERVICE) as? BluetoothManager
      manager?.adapter
    } else {
      @Suppress("DEPRECATION")
      BluetoothAdapter.getDefaultAdapter()
    }
  }

  @SuppressLint("MissingPermission")
  private fun safeDeviceName(device: BluetoothDevice): String {
    return try {
      device.name?.trim().orEmpty()
    } catch (_: SecurityException) {
      ""
    }
  }

  @SuppressLint("MissingPermission")
  private fun isThermalPrinterDevice(device: BluetoothDevice): Boolean {
    val btClass = try {
      device.bluetoothClass
    } catch (_: SecurityException) {
      null
    }
    val majorClass = btClass?.majorDeviceClass ?: BluetoothClass.Device.Major.UNCATEGORIZED

    // 1. Immediately reject known non-printer major device classes
    if (majorClass in REJECTED_MAJOR_CLASSES) {
      return false
    }

    // 2. Immediately reject devices advertising Bluetooth audio profiles
    val parcelUuids = try {
      device.uuids
    } catch (_: SecurityException) {
      null
    }
    var hasSppUuid = false
    if (parcelUuids != null) {
      for (parcelUuid in parcelUuids) {
        val uuidLower = parcelUuid.uuid.toString().lowercase(Locale.ROOT)
        if (REJECTED_AUDIO_UUID_PREFIXES.any { prefix -> uuidLower.startsWith(prefix) }) {
          return false
        }
        if (uuidLower == SPP_UUID_STR) {
          hasSppUuid = true
        }
      }
    }

    // 3. Immediately reject known audio / TWS / wearable / headset keywords
    val nameLower = safeDeviceName(device).lowercase(Locale.ROOT)
    if (nameLower.isNotEmpty()) {
      if (REJECTED_AUDIO_NAME_KEYWORDS.any { keyword -> nameLower.contains(keyword) }) {
        return false
      }
      if (REJECTED_SHORT_WORD_REGEX.containsMatchIn(nameLower)) {
        return false
      }
    }

    // 4. Accept standard IMAGING class (0x0600, including minor printer bit 0x0080)
    if (majorClass == BluetoothClass.Device.Major.IMAGING) {
      return true
    }

    // 5. Accept UNCATEGORIZED (0x1F00) only if SPP UUID or thermal printer keyword matches
    if (majorClass == BluetoothClass.Device.Major.UNCATEGORIZED) {
      val matchesPrinterName = nameLower.isNotEmpty() &&
        PRINTER_NAME_KEYWORDS.any { keyword -> nameLower.contains(keyword) }
      return hasSppUuid || matchesPrinterName
    }

    return false
  }

  @SuppressLint("MissingPermission")
  @ReactMethod
  fun getPrinterDevices(promise: Promise) {
    val adapter = getBluetoothAdapter()
    if (adapter == null) {
      promise.reject("BLUETOOTH_UNAVAILABLE", "Perangkat ini tidak mendukung Bluetooth.")
      return
    }
    if (!adapter.isEnabled) {
      promise.reject("BLUETOOTH_DISABLED", "Bluetooth belum aktif. Silakan aktifkan Bluetooth terlebih dahulu.")
      return
    }

    val bondedDevices = try {
      adapter.bondedDevices
    } catch (_: SecurityException) {
      promise.reject("PERMISSION_DENIED", "Izin Bluetooth diperlukan untuk memindai printer thermal.")
      return
    }

    val results = Arguments.createArray()
    if (bondedDevices != null) {
      for (device in bondedDevices) {
        if (!isThermalPrinterDevice(device)) continue

        val address = device.address ?: continue
        val name = safeDeviceName(device).ifEmpty { "Printer Thermal" }
        val majorClass = try {
          device.bluetoothClass?.majorDeviceClass ?: BluetoothClass.Device.Major.UNCATEGORIZED
        } catch (_: SecurityException) {
          BluetoothClass.Device.Major.UNCATEGORIZED
        }

        val map = Arguments.createMap().apply {
          putString("device_name", name)
          putString("inner_mac_address", address)
          putInt("major_class", majorClass)
        }
        results.pushMap(map)
      }
    }
    promise.resolve(results)
  }

  @SuppressLint("MissingPermission")
  @ReactMethod
  fun validatePrinterDevice(macAddress: String, promise: Promise) {
    val targetMac = macAddress.trim()
    if (targetMac.isEmpty()) {
      promise.reject("INVALID_MAC", "Alamat MAC printer tidak valid.")
      return
    }

    ioExecutor.execute {
      val adapter = getBluetoothAdapter()
      if (adapter == null) {
        promise.reject("BLUETOOTH_UNAVAILABLE", "Perangkat ini tidak mendukung Bluetooth.")
        return@execute
      }
      if (!adapter.isEnabled) {
        promise.reject("BLUETOOTH_DISABLED", "Bluetooth belum aktif. Silakan aktifkan Bluetooth terlebih dahulu.")
        return@execute
      }

      val bondedDevices = try {
        adapter.bondedDevices
      } catch (_: SecurityException) {
        promise.reject("PERMISSION_DENIED", "Izin Bluetooth diperlukan untuk menghubungkan printer thermal.")
        return@execute
      }

      val device = bondedDevices?.firstOrNull { it.address.equals(targetMac, ignoreCase = true) }
      if (device == null) {
        promise.reject(
          "DEVICE_NOT_FOUND",
          "Printer tidak ditemukan di daftar perangkat Bluetooth terpasang. Pastikan printer sudah dipasangkan di Pengaturan Bluetooth Android."
        )
        return@execute
      }

      if (!isThermalPrinterDevice(device)) {
        promise.reject(
          "NOT_A_PRINTER",
          "Perangkat ini bukan printer thermal (terdeteksi perangkat audio/TWS atau non-printer)."
        )
        return@execute
      }

      try {
        if (adapter.isDiscovering) {
          adapter.cancelDiscovery()
        }
      } catch (_: SecurityException) {
      }

      val connected = verifySppConnection(device)
      if (!connected) {
        promise.reject(
          "PRINTER_UNREACHABLE",
          "Printer tidak merespons. Pastikan printer thermal menyala dan berada dalam jangkauan."
        )
        return@execute
      }

      val majorClass = try {
        device.bluetoothClass?.majorDeviceClass ?: BluetoothClass.Device.Major.UNCATEGORIZED
      } catch (_: SecurityException) {
        BluetoothClass.Device.Major.UNCATEGORIZED
      }

      val result = Arguments.createMap().apply {
        putBoolean("valid", true)
        putString("device_name", safeDeviceName(device).ifEmpty { "Printer Thermal" })
        putString("inner_mac_address", device.address)
        putInt("major_class", majorClass)
      }
      promise.resolve(result)
    }
  }

  @SuppressLint("MissingPermission")
  private fun verifySppConnection(device: BluetoothDevice): Boolean {
    if (tryConnectSppSocket(device, insecure = false)) {
      return true
    }
    return tryConnectSppSocket(device, insecure = true)
  }

  @SuppressLint("MissingPermission")
  private fun tryConnectSppSocket(device: BluetoothDevice, insecure: Boolean): Boolean {
    var socket: BluetoothSocket? = null
    return try {
      socket = if (insecure) {
        device.createInsecureRfcommSocketToServiceRecord(SPP_UUID)
      } else {
        device.createRfcommSocketToServiceRecord(SPP_UUID)
      }
      socket.connect()
      val isConnected = socket.isConnected
      isConnected
    } catch (_: IOException) {
      false
    } catch (_: SecurityException) {
      false
    } finally {
      try {
        socket?.close()
      } catch (_: IOException) {
      }
      // Give the thermal printer BT controller a brief moment to release the RFCOMM channel
      try {
        Thread.sleep(120)
      } catch (_: InterruptedException) {
        Thread.currentThread().interrupt()
      }
    }
  }

  override fun invalidate() {
    try {
      ioExecutor.shutdownNow()
    } catch (_: Exception) {
    }
    super.invalidate()
  }
}
