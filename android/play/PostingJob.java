package rs.monetra.personal;

import android.app.job.*;
import android.content.*;
import android.net.Uri;
import android.os.Handler;
import android.os.Looper;
import android.webkit.*;
import java.io.*;
import java.util.*;
import org.json.*;

/** Full-only. A transient, non-displayed client of the same origin and IndexedDB as MainActivity. */
public final class PostingJob extends JobService {
    private static final int NOW=26041, WATCH=26042;
    private static final String HOME="https://appassets.androidplatform.net/index.html";
    private final Handler main=new Handler(Looper.getMainLooper());
    private JobParameters current;
    private WebView view;
    private volatile Session session;
    private final Runnable timeout=()->complete(false);

    static void recover(Context c){
        synchronized(PlayCapture.class){
            try{if(PostingQueue.pending(c))schedule(c);}
            catch(RuntimeException e){PostingQueue.failure(c);}
        }
    }
    // Never replace a running job or reset its OS backoff. The periodic guard
    // catches enqueue/finish races and retires itself after the queue drains.
    static void schedule(Context c){
        JobScheduler jobs=c.getSystemService(JobScheduler.class);
        for(int id:new int[]{WATCH,NOW}){
            try{
                if(jobs.getPendingJob(id)!=null)continue;
                JobInfo.Builder b=new JobInfo.Builder(id,new ComponentName(c,PostingJob.class)).setPersisted(true);
                if(id==WATCH)b.setPeriodic(15*60000L);
                else b.setMinimumLatency(0).setOverrideDeadline(30000L)
                    .setBackoffCriteria(30000L,JobInfo.BACKOFF_POLICY_EXPONENTIAL);
                if(jobs.schedule(b.build())!=JobScheduler.RESULT_SUCCESS)PostingQueue.failure(c);
            }catch(RuntimeException e){PostingQueue.failure(c);}
        }
    }
    @Override public boolean onStartJob(JobParameters params){
        if(current!=null)return false;
        current=params;
        Session run=session=new Session();
        main.postDelayed(timeout,120000L);
        // Avoid waiting on SQLite or a capture callback on the JobService thread.
        new Thread(()->{
            try{
                final boolean needed;
                synchronized(PlayCapture.class){needed=PostingQueue.pending(this);}
                main.post(()->{
                    if(session!=run)return;
                    if(needed)start(run);
                    else complete(true);
                });
            }catch(RuntimeException e){main.post(()->{if(session==run)complete(false);});}
        },"monetra-queue").start();
        return true;
    }
    private void start(Session run){
        try{
            WebView.setWebContentsDebuggingEnabled(false);
            view=new WebView(this);
            WebSettings settings=view.getSettings();
            settings.setAllowFileAccess(false);
            settings.setAllowContentAccess(false);
            settings.setAllowFileAccessFromFileURLs(false);
            settings.setAllowUniversalAccessFromFileURLs(false);
            settings.setJavaScriptCanOpenWindowsAutomatically(false);
            settings.setSupportMultipleWindows(false);
            settings.setBlockNetworkLoads(true);
            settings.setCacheMode(WebSettings.LOAD_NO_CACHE);
            settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
            settings.setDomStorageEnabled(true);
            settings.setJavaScriptEnabled(true);
            view.setWebViewClient(new Bundled());
            view.addJavascriptInterface(new PostingVault(),"LedgerVault");
            view.addJavascriptInterface(run,"MonetraPosting");
            view.loadUrl(HOME);
        }catch(RuntimeException|LinkageError e){complete(false);}
    }
    private final class Bundled extends WebViewClient {
        @Override public boolean shouldOverrideUrlLoading(WebView v,WebResourceRequest req){return true;}
        private WebResourceResponse blocked(){
            return new WebResourceResponse("text/plain","UTF-8",403,"Forbidden",Collections.emptyMap(),
                new ByteArrayInputStream(new byte[0]));
        }
        @Override public WebResourceResponse shouldInterceptRequest(WebView v,WebResourceRequest req){
            Uri url=req.getUrl();
            String path=url.getEncodedPath();
            if(!"GET".equals(req.getMethod())||!"https".equals(url.getScheme())
                ||!"appassets.androidplatform.net".equals(url.getEncodedAuthority())
                ||path==null||url.getQuery()!=null||url.getFragment()!=null
                ||!(req.isForMainFrame()?HOME.equals(url.toString()):path.matches("/assets/[A-Za-z0-9_-]+[.](js|css)")))
                return blocked();
            String type=req.isForMainFrame()?"text/html":path.endsWith(".js")?"application/javascript":"text/css";
            try{
                Map<String,String> headers=new HashMap<>();
                headers.put("Content-Security-Policy","default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'none'; frame-src 'none'; worker-src 'none'; base-uri 'none'; form-action 'none'");
                headers.put("Cache-Control","no-store");
                headers.put("X-Content-Type-Options","nosniff");
                return new WebResourceResponse(type,"UTF-8",200,"OK",headers,getAssets().open(path.substring(1)));
            }catch(IOException e){return blocked();}
        }
        @Override public void onReceivedError(WebView v,WebResourceRequest req,WebResourceError error){
            if(v==view&&req.isForMainFrame())complete(false);
        }
        @Override public boolean onRenderProcessGone(WebView v,RenderProcessGoneDetail detail){
            if(v==view)complete(false);
            return true;
        }
    }

    // Use the existing Keystore implementation. The worker cannot read a
    // screen credential, the conversation with a household, or a projection.
    public static final class PostingVault {
        private final Vault vault=new Vault();
        private boolean permitted(String label){
            return label!=null&&label.matches("ledger|v1|before-vault|before-restore");
        }
        @JavascriptInterface public String seal(String label,String value){
            return permitted(label)?vault.seal(label,value):null;
        }
        @JavascriptInterface public String open(String label,String value){
            return permitted(label)?vault.open(label,value):null;
        }
    }
    public final class Session {
        private final Set<String> issued=new HashSet<>();
        @JavascriptInterface public String batch(){
            synchronized(PlayCapture.class){
                if(this!=session||!issued.isEmpty())return null;
                try{
                    JSONArray rows=PostingQueue.batch(PostingJob.this);
                    for(int i=0;i<rows.length();i++)issued.add(rows.getJSONObject(i).getString("id"));
                    return rows.toString();
                }catch(Exception e){return null;}
            }
        }
        @JavascriptInterface public boolean valid(){
            synchronized(PlayCapture.class){
                try{return this==session&&PostingQueue.valid(PostingJob.this,issued);}
                catch(Exception e){return false;}
            }
        }
        @JavascriptInterface public boolean ack(String id,String state,String notice,boolean allowPreview){
            synchronized(PlayCapture.class){
                if(this!=session||!issued.contains(id))return false;
                try{
                    PostingQueue.acknowledge(PostingJob.this,id,state,notice,allowPreview);
                    return issued.remove(id);
                }catch(Exception e){return false;}
            }
        }
        @JavascriptInterface public void finish(boolean ok){
            main.post(()->{if(this==session)complete(ok);});
        }
    }
    private void release(){
        main.removeCallbacks(timeout);
        session=null;
        if(view!=null){
            WebView old=view;
            view=null;
            old.destroy();
        }
        current=null;
    }
    private void complete(boolean success){
        if(current==null)return;
        JobParameters params=current;
        Session run=session;
        release();
        boolean retry=true;
        synchronized(PlayCapture.class){
            try{
                retry=PostingQueue.pending(this);
                if(!retry){
                    PostingQueue.recovered(this);
                    getSystemService(JobScheduler.class).cancel(WATCH);
                }else if(!success||!run.issued.isEmpty()){
                    PostingQueue.failure(this);
                    PostingQueue.defer(this,run.issued);
                }
            }catch(RuntimeException e){PostingQueue.failure(this);}
        }
        jobFinished(params,retry&&params.getJobId()==NOW);
    }
    @Override public boolean onStopJob(JobParameters params){
        if(current!=null&&params.getJobId()==current.getJobId())release();
        return params.getJobId()==NOW;
    }
    @Override public void onDestroy(){release();super.onDestroy();}
}
