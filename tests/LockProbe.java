package rs.monetra.personal.postingtest;

import android.app.*;
import android.content.Intent;
import android.os.*;
import android.view.*;
import android.webkit.WebView;
import java.util.concurrent.ArrayBlockingQueue;
import java.util.concurrent.TimeUnit;

/** Runs only in the separately signed CI instrumentation APK on an empty AVD. */
public final class LockProbe extends Instrumentation {
    private String phase;
    private WebView web;
    private String stage="startup";
    @Override public void onCreate(Bundle args) {
        super.onCreate(args);
        phase=args.getString("phase");
        start();
    }
    private WebView find(View view) {
        if (view instanceof WebView) return (WebView)view;
        if (view instanceof ViewGroup) {
            ViewGroup g=(ViewGroup)view;
            for(int i=0;i<g.getChildCount();i++) {
                WebView w=find(g.getChildAt(i));
                if(w!=null)return w;
            }
        }
        return null;
    }
    private String js(String script) throws Exception {
        ArrayBlockingQueue<String> result=new ArrayBlockingQueue<>(1);
        runOnMainSync(new Runnable() {
            @Override public void run() {
                web.evaluateJavascript(script,new android.webkit.ValueCallback<String>() {
                    @Override public void onReceiveValue(String s) {
                        result.offer(s==null?"null":s);
                    }
                });
            }
        });
        return result.poll(5,TimeUnit.SECONDS);
    }
    private void expect(String label,String check) throws Exception {
        stage=label;
        for(int i=0;i<60;i++){
            if("true".equals(js("!!("+check+")")))return;
            SystemClock.sleep(250);
        }
        throw new AssertionError(label);
    }
    private void press(int key) throws Exception {
        long start=SystemClock.uptimeMillis();
        for(int action:new int[]{KeyEvent.ACTION_DOWN,KeyEvent.ACTION_UP}){
            KeyEvent event=new KeyEvent(start,SystemClock.uptimeMillis(),action,key,0,0,
                KeyCharacterMap.VIRTUAL_KEYBOARD,0,KeyEvent.FLAG_FROM_SYSTEM,InputDevice.SOURCE_KEYBOARD);
            if(!getUiAutomation().injectInputEvent(event,true))throw new AssertionError("key delivery");
        }
        SystemClock.sleep(120);
    }
    private void requestCredential() throws Exception {
        expect("gate ready","MonetraNative.canPrompt() && document.querySelector('.unlockDevice:not(:disabled)')");
        js("document.querySelector('.unlockDevice').click()");
        expect("Android prompt","window.monetraAuth && !MonetraNative.canPrompt() && !document.querySelector('[data-ledger]')");
        SystemClock.sleep(1200);
    }
    @Override public void onStart() {
        Bundle result=new Bundle();
        try {
            Intent intent=new Intent().setClassName(getTargetContext(),"rs.monetra.personal.MainActivity")
                .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TASK);
            Activity a=startActivitySync(intent);
            runOnMainSync(new Runnable() {
                @Override public void run() { web=find(a.getWindow().getDecorView()); }
            });
            expect("webview ready","typeof MonetraNative!=='undefined' && MonetraNative.canPrompt() && document.querySelector('nav,.lockPanel,.stepButtons')");
            js("window.q=s=>document.querySelector(s); window.k='finance:screen:'+location.pathname");
            if("before".equals(phase)) {
                js("location.hash='settings'");
                expect("old preferences","q('#notice-protection [name=again]')");
                js("q('#notice-protection [name=pin]').value=q('#notice-protection [name=again]').value='614285';"+
                   "q('#notice-protection button[value=disable]').click()");
                expect("sealed PIN","localStorage[k]?.startsWith('sealed:') && localStorage[k+':delay']==='30'");
                js("localStorage.lockProbe=LedgerVault.seal('ledger','qa-10016')");
                expect("ledger seal","LedgerVault.open('ledger',localStorage.lockProbe)==='qa-10016'");
            } else if("after".equals(phase)) {
                expect("upgrade gate","q('.lockPin input') && !q('[data-ledger]') && !q('.unlockDevice') && localStorage[k+':delay']==='30'");
                js("q('.lockPin input').value='000000';q('.lockPanel form button').click()");
                expect("reject incorrect PIN","q('.lockPanel [role=alert]') && !q('[data-ledger]')");
                js("q('.lockPin input').value='614285';q('.lockPanel form button').click()");
                expect("old PIN and encrypted value","q('nav') && LedgerVault.open('ledger',localStorage.lockProbe)==='qa-10016'");
                js("location.hash='settings'");
                expect("protected preferences","q('#notice-protection[data-mode=pin]')");
                js("q('#notice-protection [name=pin]').value='614285';"+
                    "Array.from(q('#notice-protection form').querySelectorAll('button')).find(b=>/Isključi PIN|Disable PIN/.test(b.innerText)).click()");
                expect("authenticated removal","!localStorage[k] && q('#notice-protection[data-mode=off]')");
            } else if("recover".equals(phase)) {
                // Fixture for a previously enabled biometric lock whose sensor is no longer enrolled.
                expect("no biometrics","!MonetraNative.available() && !localStorage[k]");
                js("localStorage[k+':bio']='1';location.reload()");
                expect("biometric gate","document.querySelector('.unlockDevice') && !document.querySelector('input,[data-ledger]')");
                requestCredential();
                stage="cancel";
                press(KeyEvent.KEYCODE_BACK);
                SystemClock.sleep(1200);
                // Android may consume the first Back to dismiss only the IME.
                if("true".equals(js("!!window.monetraAuth && !MonetraNative.canPrompt()")))
                    press(KeyEvent.KEYCODE_BACK);
                expect("cancel stays locked","document.querySelector('.unlockDevice') && !document.querySelector('[data-ledger]') && MonetraNative.canPrompt()");
                requestCredential();
                // The only target is the temporary emulator's system credential prompt.
                stage="Android credential";
                if (a.hasWindowFocus()) throw new AssertionError("no system dialog");
                for(int n:new int[]{6,8,3,9,2,7}) press(KeyEvent.KEYCODE_0+n);
                press(KeyEvent.KEYCODE_ENTER);
                expect("device recovery","document.querySelector('[data-ledger]:not([inert]) .stepButtons') && !document.querySelector('.lockPanel')");
            } else throw new AssertionError();
            SystemClock.sleep(900);
            result.putString("lock","PASS lock "+phase);
            finish(Activity.RESULT_OK,result);
        } catch(Throwable e) {
            try {
                result.putString("gate",js("JSON.stringify({focus:MonetraNative.canPrompt(),pending:!!window.monetraAuth,gate:!!document.querySelector('.lockPanel'),ledger:!!document.querySelector('[data-ledger]'),hidden:document.hidden})"));
            } catch(Throwable ignored){}
            result.putString("lock","FAIL lock "+phase+" at "+stage+" "+e.getClass().getSimpleName());
            finish(Activity.RESULT_CANCELED,result);
        }
    }
}
