package app.shatterline;

import android.app.Activity;
import android.os.Bundle;
import android.view.View;
import android.view.WindowManager;
import android.webkit.ValueCallback;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import java.io.ByteArrayInputStream;
import java.io.IOException;

/** The whole game is one web page, shipped inside the app and shown full screen. */
public class MainActivity extends Activity {
    // A made-up https address, answered from the app itself, so the page gets
    // saved games and the secure context it would have on the website.
    private static final String HOST = "shatterline.invalid";
    private WebView web;

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        web = new WebView(this);
        web.setBackgroundColor(0xff000000);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setTextZoom(100);
        web.setWebViewClient(new WebViewClient() {
            @Override
            public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest req) {
                if (!HOST.equals(req.getUrl().getHost())) return null; // fonts, online play
                boolean page = "/".equals(req.getUrl().getPath());
                if (page || "/menu.mp3".equals(req.getUrl().getPath())) {
                    try {
                        return page ? new WebResourceResponse("text/html", "utf-8", getAssets().open("index.html"))
                                : new WebResourceResponse("audio/mpeg", null, getAssets().open("menu.mp3"));
                    } catch (IOException e) {
                        throw new RuntimeException(e);
                    }
                }
                return new WebResourceResponse("text/plain", "utf-8", new ByteArrayInputStream(new byte[0]));
            }

            @Override
            @SuppressWarnings("deprecation") // the newer form is not in the API 23 jar
            public boolean shouldOverrideUrlLoading(WebView view, String url) {
                return !url.startsWith("https://" + HOST + "/"); // never leave the game
            }

            @Override
            public void onPageFinished(WebView view, String url) {
                // the app is already full screen
                view.evaluateJavascript("document.getElementById('bFull').style.display='none'", null);
            }
        });
        setContentView(web);
        web.loadUrl("https://" + HOST + "/");
    }

    @Override
    public void onWindowFocusChanged(boolean focused) {
        super.onWindowFocusChanged(focused);
        if (focused) {
            getWindow().getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
                    | View.SYSTEM_UI_FLAG_FULLSCREEN | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
                    | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION
                    | View.SYSTEM_UI_FLAG_LAYOUT_STABLE);
        }
    }

    // Back does what Escape does in the game; from the title screen it leaves.
    @Override
    public void onBackPressed() {
        web.evaluateJavascript("(function(){var t=document.getElementById('title');"
                + "if(t&&t.getClientRects().length&&getComputedStyle(t).visibility!=='hidden')return true;"
                + "window.dispatchEvent(new KeyboardEvent('keydown',{code:'Escape',key:'Escape'}));"
                + "window.dispatchEvent(new KeyboardEvent('keyup',{code:'Escape',key:'Escape'}));return false})()",
                new ValueCallback<String>() { // no lambdas: the dexer predates them
                    @Override
                    public void onReceiveValue(String atTitle) {
                        if ("true".equals(atTitle)) finish();
                    }
                });
    }

    @Override
    protected void onPause() {
        web.onPause();
        web.pauseTimers();
        super.onPause();
    }

    @Override
    protected void onResume() {
        super.onResume();
        web.resumeTimers();
        web.onResume();
    }

    @Override
    protected void onDestroy() {
        web.destroy();
        super.onDestroy();
    }
}
