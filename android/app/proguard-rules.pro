# LaciLoka ProGuard / R8 Rules (React Native 0.88 + Expo 58 + AGP 9 New Architecture)

# React Native Core, New Architecture, JNI, Hermes, SoLoader
-keep class com.facebook.jni.** { *; }
-keep class com.facebook.hermes.** { *; }
-keep class com.facebook.soloader.** { *; }
-keep class com.facebook.react.PackageList { *; }
-keep class com.facebook.react.ReactNativeApplicationEntryPoint { *; }
-keep class com.facebook.react.defaults.** { *; }
-keep class com.facebook.react.bridge.** { *; }
-keep class com.facebook.react.modules.** { *; }
-keep class com.facebook.react.uimanager.** { *; }
-keep class com.facebook.react.turbomodule.** { *; }
-keep class com.facebook.react.viewmanagers.** { *; }
-keep class com.swmansion.** { *; }

# Keep React Native bridge annotations (@ReactMethod, @ReactProp, @DoNotStrip)
-keep @com.facebook.proguard.annotations.DoNotStrip class * { *; }
-keep @com.facebook.proguard.annotations.DoNotStripAny class * { *; }
-keepclassmembers class * {
  @com.facebook.proguard.annotations.DoNotStrip *;
  @com.facebook.react.bridge.ReactMethod *;
  @com.facebook.react.uimanager.annotations.ReactProp *;
  @com.facebook.react.uimanager.annotations.ReactPropGroup *;
}

# App package (custom Kotlin modules: scanner, continuous camera view, Bluetooth filter)
-keep class com.laciloka.pos.** { *; }

# Expo Modules + Kotlin reflection metadata (required by ExpoReactHostFactory at startup)
-keep class expo.modules.** { *; }
-keep class kotlin.Metadata { *; }
-keep class kotlin.reflect.** { *; }

# ML Kit Bundled Barcode Scanning (100% offline) & CameraX
-keep class com.google.mlkit.vision.barcode.** { *; }
-keep class com.google.mlkit.vision.common.** { *; }
-keep class com.google.android.libraries.barhopper.** { *; }
-keep class com.google.android.gms.** { *; }
-keep class androidx.camera.** { *; }
-dontwarn com.google.mlkit.**

# VisionCamera v5 + NitroModules + NitroImage
-keep class com.mrousavy.camera.** { *; }
-keep class com.margelo.nitro.** { *; }
-keep class com.madebyevan.thumbhash.** { *; }

# Thermal Bluetooth Printer (ESC/POS + QR)
-keep class com.pinmi.react.printer.** { *; }
-keep class com.google.zxing.** { *; }

# Orientation Locker, File System, Sharing, Icons, ViewShot, SVG, Safe Area
-keep class org.wonday.orientation.** { *; }
-keep class com.rnfs.** { *; }
-keep class cl.json.** { *; }
-keep class com.oblador.vectoricons.** { *; }
-keep class fr.greweb.reactnativeviewshot.** { *; }
-keep class com.horcrux.svg.** { *; }
-keep class com.th3rdwave.safeareacontext.** { *; }

# Preserve reflection & JNI metadata
-keepattributes Signature,InnerClasses,EnclosingMethod,RuntimeVisibleAnnotations,RuntimeVisibleParameterAnnotations,*Annotation*
