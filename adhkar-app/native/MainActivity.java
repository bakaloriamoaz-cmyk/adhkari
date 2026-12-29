package com.adhkari.app;

import android.webkit.ValueCallback;
import android.webkit.WebView;

import com.getcapacitor.BridgeActivity;

/**
 * زر الرجوع في التلفون:
 * بنسأل الويب أولًا (window.handleNativeBack) وهو اللي يقرر:
 *  - "handled" → التطبيق اتصرّف (قفل الدرج / رجوع لشاشة الذكر / إلغاء ملء الشاشة / رسالة تانية)
 *  - "exit"    → نقفل التطبيق
 *
 * ملاحظة: onBackPressed اتعملها deprecate في API 33 (predictive back)، لكنها لسه
 * شغالة على كل الإصدارات الحالية وبتتستخدم هنا لأن التطبيق بيستهدف WebView.
 * الملف ده هو المصدر الحقيقي — build.sh بينسخه لمشروع الأندرويد المولَّد.
 */
public class MainActivity extends BridgeActivity {

    private static final String BACK_JS =
            "(function(){try{if(typeof window.handleNativeBack==='function'){return window.handleNativeBack();}}catch(e){}return 'exit';})()";

    @Override
    public void onBackPressed() {
        WebView webView = (getBridge() != null) ? getBridge().getWebView() : null;
        if (webView == null) {
            super.onBackPressed();
            return;
        }
        try {
            webView.evaluateJavascript(BACK_JS, new ValueCallback<String>() {
                @Override
                public void onReceiveValue(String value) {
                    if (value == null || value.contains("exit")) {
                        runOnUiThread(new Runnable() {
                            @Override
                            public void run() {
                                finish();
                            }
                        });
                    }
                }
            });
        } catch (Exception e) {
            super.onBackPressed();
        }
    }
}
