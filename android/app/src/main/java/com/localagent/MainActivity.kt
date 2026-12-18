package com.localagent

import android.os.Bundle
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.appcompat.app.AppCompatActivity

// 原生 WebView 容器：加载 PC 中控托管的网页，不重写原生 UI。
class MainActivity : AppCompatActivity() {

    private lateinit var webView: WebView

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        webView = WebView(this)
        webView.settings.javaScriptEnabled = true
        webView.settings.domStorageEnabled = true
        webView.webViewClient = WebViewClient()

        val prefs = getSharedPreferences("agent", MODE_PRIVATE)
        val url = prefs.getString("base_url", "http://192.168.11.7:8787/")
        webView.loadUrl(url ?: "http://192.168.11.7:8787/")

        setContentView(webView)
    }

    @Deprecated("Deprecated in Java")
    override fun onBackPressed() {
        if (webView.canGoBack()) {
            webView.goBack()
        } else {
            super.onBackPressed()
        }
    }
}
