# Keep MainActivity & WebView lifecycle hooks
-keep class com.eaccountant.app.MainActivity { *; }

# Keep WebView JavaScript interfaces (if enabled)
-keepattributes JavascriptInterface
-keepattributes *Annotation*
-keepclassmembers class * {
    @android.webkit.JavascriptInterface <methods>;
}

# Keep AndroidX WebKit asset loader classes
-keep class androidx.webkit.** { *; }

# Keep Capacitor bridge, plugins, and Cordova compatibility layer safely intact under R8
-keep class com.getcapacitor.** { *; }
-keep @com.getcapacitor.annotation.CapacitorPlugin class * { *; }
-keepclassmembers class * {
    @com.getcapacitor.PluginMethod <methods>;
}
-keep class org.apache.cordova.** { *; }
-dontwarn com.getcapacitor.**
-dontwarn org.apache.cordova.**
