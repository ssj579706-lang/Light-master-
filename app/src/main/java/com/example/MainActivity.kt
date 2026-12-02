package com.example

import android.annotation.SuppressLint
import android.graphics.Color as AndroidColor
import android.os.Build
import android.os.Bundle
import android.view.View
import android.view.ViewGroup
import android.webkit.ConsoleMessage
import android.webkit.JavascriptInterface
import android.webkit.RenderProcessGoneDetail
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.activity.ComponentActivity
import androidx.activity.SystemBarStyle
import androidx.activity.compose.BackHandler
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.viewinterop.AndroidView
import androidx.core.view.ViewCompat
import androidx.core.view.WindowInsetsCompat
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.LifecycleEventObserver
import androidx.lifecycle.compose.LocalLifecycleOwner

class MainActivity : ComponentActivity() {
  override fun onCreate(savedInstanceState: Bundle?) {
    super.onCreate(savedInstanceState)
    enableEdgeToEdge(
      statusBarStyle = SystemBarStyle.dark(AndroidColor.TRANSPARENT),
      navigationBarStyle = SystemBarStyle.dark(AndroidColor.TRANSPARENT),
    )

    setContent {
      LightMasterWebContainer(
        onExitApp = { finish() },
      )
    }
  }
}

private class LightMasterBridge(
  private val onExit: () -> Unit,
) {
  @JavascriptInterface
  fun exitApp() {
    onExit()
  }
}

@SuppressLint("SetJavaScriptEnabled")
@Composable
fun LightMasterWebContainer(
  onExitApp: () -> Unit,
) {
  val webViewHolder = remember { arrayOfNulls<WebView>(1) }
  var renderGeneration by remember { mutableIntStateOf(0) }
  val lifecycleOwner = LocalLifecycleOwner.current

  DisposableEffect(lifecycleOwner) {
    val observer = LifecycleEventObserver { _, event ->
      val webView = webViewHolder[0] ?: return@LifecycleEventObserver
      when (event) {
        Lifecycle.Event.ON_RESUME -> webView.onResume()
        Lifecycle.Event.ON_PAUSE -> webView.onPause()
        else -> Unit
      }
    }
    lifecycleOwner.lifecycle.addObserver(observer)
    onDispose {
      lifecycleOwner.lifecycle.removeObserver(observer)
    }
  }

  BackHandler {
    val webView = webViewHolder[0]
    if (webView != null) {
      webView.evaluateJavascript(
        "(function(){ return window.lightMasterApp ? window.lightMasterApp.handleBack() : 'exit'; })();"
      ) { result ->
        if (result == "\"exit\"" || result == "null") {
          onExitApp()
        }
      }
    } else {
      onExitApp()
    }
  }

  Box(
    modifier = Modifier
      .fillMaxSize()
      .background(Color(0xFF030816)),
  ) {
    androidx.compose.runtime.key(renderGeneration) {
      AndroidView(
        modifier = Modifier.fillMaxSize(),
        factory = { context ->
          var latestTopPx = 0f
          var latestBottomPx = 0f
          var latestLeftPx = 0f
          var latestRightPx = 0f

          fun pushSafeAreaInsets(view: WebView) {
            val density = view.resources.displayMetrics.density.coerceAtLeast(1f)
            val top = latestTopPx / density
            val bottom = latestBottomPx / density
            val left = latestLeftPx / density
            val right = latestRightPx / density
            val js =
              "document.documentElement.style.setProperty('--safe-top','${top}px');" +
                "document.documentElement.style.setProperty('--safe-bottom','${bottom}px');" +
                "document.documentElement.style.setProperty('--safe-left','${left}px');" +
                "document.documentElement.style.setProperty('--safe-right','${right}px');"
            view.evaluateJavascript(js, null)
          }

          WebView.setWebContentsDebuggingEnabled(BuildConfig.DEBUG)

          WebView(context).apply {
            layoutParams = ViewGroup.LayoutParams(
              ViewGroup.LayoutParams.MATCH_PARENT,
              ViewGroup.LayoutParams.MATCH_PARENT,
            )
            setBackgroundColor(AndroidColor.parseColor("#030816"))
            overScrollMode = View.OVER_SCROLL_NEVER
            isVerticalScrollBarEnabled = false
            isHorizontalScrollBarEnabled = false
            isHapticFeedbackEnabled = true

            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
              setRendererPriorityPolicy(WebView.RENDERER_PRIORITY_IMPORTANT, false)
            }

            settings.apply {
              javaScriptEnabled = true
              domStorageEnabled = true
              allowFileAccess = false
              allowContentAccess = false
              setGeolocationEnabled(false)
              javaScriptCanOpenWindowsAutomatically = false
              setSupportMultipleWindows(false)
              useWideViewPort = true
              loadWithOverviewMode = true
              setSupportZoom(false)
              builtInZoomControls = false
              displayZoomControls = false
              textZoom = 100
              cacheMode = WebSettings.LOAD_DEFAULT
            }

            addJavascriptInterface(
              LightMasterBridge(onExit = { post { onExitApp() } }),
              "AndroidBridge",
            )

            ViewCompat.setOnApplyWindowInsetsListener(this) { v, insets ->
              val bars = insets.getInsets(
                WindowInsetsCompat.Type.systemBars() or WindowInsetsCompat.Type.displayCutout()
              )
              latestTopPx = bars.top.toFloat()
              latestBottomPx = bars.bottom.toFloat()
              latestLeftPx = bars.left.toFloat()
              latestRightPx = bars.right.toFloat()
              if (v is WebView) {
                pushSafeAreaInsets(v)
              }
              insets
            }

            webViewClient = object : WebViewClient() {
              override fun shouldOverrideUrlLoading(
                view: WebView?,
                request: WebResourceRequest?,
              ): Boolean {
                val url = request?.url?.toString() ?: return true
                return !url.startsWith("file:///android_asset/")
              }

              override fun onPageFinished(view: WebView?, url: String?) {
                super.onPageFinished(view, url)
                view?.let { pushSafeAreaInsets(it) }
              }

              override fun onRenderProcessGone(
                view: WebView?,
                detail: RenderProcessGoneDetail?,
              ): Boolean {
                webViewHolder[0] = null
                post { renderGeneration += 1 }
                return true
              }
            }

            webChromeClient = object : WebChromeClient() {
              override fun onConsoleMessage(consoleMessage: ConsoleMessage?): Boolean {
                return if (BuildConfig.DEBUG) {
                  super.onConsoleMessage(consoleMessage)
                } else {
                  true
                }
              }
            }

            loadUrl("file:///android_asset/index.html")
            webViewHolder[0] = this
          }
        },
        onRelease = { webView ->
          if (webViewHolder[0] === webView) {
            webViewHolder[0] = null
          }
          webView.stopLoading()
          webView.destroy()
        },
      )
    }
  }
}
