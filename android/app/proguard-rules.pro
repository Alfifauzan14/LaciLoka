# Add project specific ProGuard rules here.
# By default, the flags in this file are appended to flags specified
# in /usr/local/Cellar/android-sdk/24.3.3/tools/proguard/proguard-android.txt
# You can edit the include path and order by changing the proguardFiles
# directive in build.gradle.
#
# For more details, see
#   http://developer.android.com/guide/developing/tools/proguard.html

# React Native New Architecture & Reanimated / Screens
-keep class com.facebook.react.turbomodule.** { *; }
-keep class com.facebook.react.viewmanagers.** { *; }
-keep class com.swmansion.** { *; }

# App package
-keep class com.laciloka.pos.** { *; }

# ML Kit Bundled Barcode Scanning (100% offline)
-keep class com.google.mlkit.vision.barcode.** { *; }
-keep class com.google.mlkit.vision.common.** { *; }
-keep class com.google.android.libraries.barhopper.** { *; }
-dontwarn com.google.mlkit.**

# CameraX
-keep class androidx.camera.** { *; }

# Expo modules (expo-sqlite, expo-file-system, expo-sharing, expo-crypto, expo-image-picker, expo-document-picker, etc.)
-keep class expo.modules.** { *; }

# VisionCamera v5 + NitroModules + NitroImage
-keep class com.mrousavy.camera.** { *; }
-keep class com.margelo.nitro.** { *; }
-keep class com.madebyevan.thumbhash.** { *; }

# Thermal Bluetooth Printer (ESC/POS)
-keep class com.pinmi.react.printer.** { *; }

# Orientation Locker
-keep class org.wonday.orientation.** { *; }

# File System & Sharing
-keep class com.rnfs.** { *; }
-keep class cl.json.** { *; }

# Receipt ViewShot & Charts SVG & Safe Area
-keep class fr.greweb.reactnativeviewshot.** { *; }
-keep class com.horcrux.svg.** { *; }
-keep class com.th3rdwave.safeareacontext.** { *; }

# Preserve reflection & JNI metadata needed by native bridges and Expo Modules / Nitro under AGP 9 R8
-keepattributes Signature,InnerClasses,EnclosingMethod,RuntimeVisibleAnnotations,*Annotation*
-keep class kotlin.Metadata { *; }
-keep class com.facebook.jni.** { *; }
-keep class com.facebook.hermes.** { *; }
-keep class com.facebook.soloader.** { *; }
-keep class com.facebook.react.PackageList { *; }
-keep class com.facebook.react.ReactNativeApplicationEntryPoint { *; }
-keep class com.google.android.gms.** { *; }
-keep class com.oblador.vectoricons.** { *; }
