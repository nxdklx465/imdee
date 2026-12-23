package th.imdee.preview;

import android.app.Activity;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.view.View;
import android.view.WindowInsets;
import android.webkit.CookieManager;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;

import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.io.InputStream;

public final class MainActivity extends Activity {
    private static final String HOST = "appassets.androidplatform.net";
    private WebView browser;

    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        getWindow().addFlags(android.view.WindowManager.LayoutParams.FLAG_SECURE);
        FrameLayout root = new FrameLayout(this);
        root.setBackgroundColor(0xfff7faf8);
        if (Build.VERSION.SDK_INT >= 30) {
            getWindow().setDecorFitsSystemWindows(false);
            root.setOnApplyWindowInsetsListener((view, insets) -> {
                android.graphics.Insets fit = insets.getInsets(WindowInsets.Type.systemBars()
                        | WindowInsets.Type.ime() | WindowInsets.Type.displayCutout());
                view.setPadding(fit.left, fit.top, fit.right, fit.bottom);
                return WindowInsets.CONSUMED;
            });
            root.post(() -> {
                android.view.WindowInsetsController controller = root.getWindowInsetsController();
                int light = android.view.WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS
                        | android.view.WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS;
                if (controller != null) controller.setSystemBarsAppearance(light, light);
            });
        } else {
            getWindow().getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR
                    | View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR);
        }

        browser = new WebView(this);
        browser.setBackgroundColor(0xff055943);
        root.addView(browser);
        setContentView(root);
        WebSettings settings = browser.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setAllowContentAccess(false);
        settings.setAllowFileAccess(false);
        settings.setAllowFileAccessFromFileURLs(false);
        settings.setAllowUniversalAccessFromFileURLs(false);
        settings.setBlockNetworkLoads(true);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        settings.setCacheMode(WebSettings.LOAD_NO_CACHE);
        CookieManager.getInstance().setAcceptCookie(false);
        WebView.setWebContentsDebuggingEnabled(false);
        browser.setWebViewClient(new LocalContent());
        if (Build.VERSION.SDK_INT >= 33) {
            getOnBackInvokedDispatcher().registerOnBackInvokedCallback(
                    android.window.OnBackInvokedDispatcher.PRIORITY_DEFAULT, this::back);
        }
        browser.loadUrl("https://" + HOST + "/index.html");
    }

    private void back() {
        browser.evaluateJavascript("(() => { const d=document.querySelector('dialog[open]');"
            + "if(d){d.close();return true}return false })()", handled -> {
            if ("true".equals(handled) || browser == null) return;
            if (browser.canGoBack()) browser.goBack();
            else finish();
        });
    }
    @Override public void onBackPressed() { back(); }

    @Override protected void onDestroy() {
        if (browser != null) {
            browser.destroy();
            browser = null;
        }
        super.onDestroy();
    }

    private static boolean local(Uri uri) {
        return "https".equals(uri.getScheme()) && HOST.equals(uri.getEncodedAuthority())
                && uri.getEncodedQuery() == null;
    }
    private static WebResourceResponse blocked() {
        return new WebResourceResponse("text/plain", "UTF-8", 403, "Forbidden", null,
                new ByteArrayInputStream(new byte[0]));
    }

    // Only APK assets are served. No file://, bridge, remote scripts or fallback network.
    private final class LocalContent extends WebViewClient {
        @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest req) {
            Uri uri = req.getUrl();
            return !local(uri) || !"/index.html".equals(uri.getEncodedPath());
        }
        @Override public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest req) {
            Uri uri = req.getUrl();
            if (!local(uri) || !"GET".equals(req.getMethod())) return blocked();
            String path = uri.getEncodedPath();
            String mime;
            if ("/index.html".equals(path)) mime = "text/html";
            else if ("/imdee.wasm".equals(path)) mime = "application/wasm";
            else if ("/app.js".equals(path)) mime = "application/javascript";
            else if ("/app.css".equals(path)) mime = "text/css";
            else if ("/bag.svg".equals(path)) mime = "image/svg+xml";
            else if (path != null && path.matches("/images/[1-4][.]jpg")) mime = "image/jpeg";
            else if (path != null && path.matches("/noto-sans-thai-thai-[467]00-normal[.]woff2")) mime = "font/woff2";
            else return blocked();
            try {
                InputStream asset = getAssets().open(path.substring(1));
                return new WebResourceResponse(mime, mime.equals("application/wasm") || mime.equals("image/jpeg") || mime.equals("font/woff2")
                        ? null : "UTF-8", asset);
            } catch (IOException e) {
                return blocked();
            }
        }
    }
}
