# Keep WebView JavascriptInterface bridge methods
-keepclassmembers class com.example.LightMasterBridge {
    @android.webkit.JavascriptInterface <methods>;
}
