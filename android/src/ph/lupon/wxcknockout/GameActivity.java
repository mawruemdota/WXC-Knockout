package ph.lupon.wxcknockout;

import android.app.Activity;
import android.os.Bundle;
import android.net.Uri;
import android.graphics.Color;
import android.graphics.Typeface;
import android.content.SharedPreferences;
import android.view.*;
import android.widget.*;
import android.webkit.*;
import java.io.*;
import java.net.*;
import java.util.concurrent.*;
import java.nio.charset.StandardCharsets;
import java.nio.file.*;
import javax.net.ssl.HttpsURLConnection;

public final class GameActivity extends Activity {
    private static final String GAME = "https://mawruemdota.github.io/WXC-Knockout/";
    private static final int MAX_BYTES = 48 * 1024 * 1024;
    private static final ExecutorService downloads = Executors.newSingleThreadExecutor();
    private File game;
    private WebView web;
    private FrameLayout frame;
    private LinearLayout splash;
    private TextView status;
    private Button play;
    private String startUrl;
    private boolean started, useSaved;
    private void startGame(){
        if(started || isFinishing() || isDestroyed())return;
        started=true;
        useSaved=game.isFile();
        play.setVisibility(View.GONE);
        status.setText("Loading fighters…");
        web.loadUrl(startUrl);
    }

    private static boolean ownPage(Uri uri) {
        return uri != null && "https".equals(uri.getScheme())
            && "mawruemdota.github.io".equals(uri.getEncodedAuthority())
            && "/WXC-Knockout/".equals(uri.getEncodedPath()) && uri.getQuery()==null;
    }

    private void immersive() {
        getWindow().getDecorView().setSystemUiVisibility(
            View.SYSTEM_UI_FLAG_FULLSCREEN | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION |
            View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN |
            View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION | View.SYSTEM_UI_FLAG_LAYOUT_STABLE);
    }

    @Override public void onWindowFocusChanged(boolean focused) {
        super.onWindowFocusChanged(focused);
        if (focused) immersive();
    }
    @Override protected void onCreate(Bundle state) {
        super.onCreate(state);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        immersive();
        game = new File(getFilesDir(), "game.html");
        startUrl = GAME;
        Uri uri = getIntent().getData();
        if (ownPage(uri) && uri.getFragment()!=null &&
            uri.getFragment().matches("(room|watch)/[A-HJ-NP-Z2-9]{6}|fighters/[a-z]{1,30}"))
            startUrl += "#" + uri.getFragment();

        frame = new FrameLayout(this);
        frame.setBackgroundColor(0xff061728);
        web = new WebView(this);
        web.setBackgroundColor(0xff061728);
        WebSettings prefs = web.getSettings();
        prefs.setJavaScriptEnabled(true);
        prefs.setDomStorageEnabled(true);
        prefs.setAllowContentAccess(false);
        prefs.setAllowFileAccess(false);
        prefs.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        prefs.setSupportMultipleWindows(false);
        prefs.setUserAgentString(prefs.getUserAgentString()+" WXCKnockout/1.0");
        web.setWebChromeClient(new WebChromeClient());
        web.setWebViewClient(new WebViewClient(){
            @Override public boolean shouldOverrideUrlLoading(WebView v,WebResourceRequest req) {
                return !req.isForMainFrame() || !ownPage(req.getUrl());
            }
            @Override public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest req) {
                if(req.isForMainFrame() && ownPage(req.getUrl())) {
                    try { return new WebResourceResponse("text/html","UTF-8",useSaved ? new FileInputStream(game) : getAssets().open("index.html")); }
                    catch (IOException ex) { return null; }
                }
                return null;
            }
            @Override public void onPageFinished(WebView v,String url) {
                if(ownPage(Uri.parse(url))) splash.setVisibility(View.GONE);
            }
        });
        frame.addView(web);
        splash = new LinearLayout(this);
        splash.setOrientation(LinearLayout.VERTICAL);
        splash.setGravity(Gravity.CENTER);
        splash.setBackgroundColor(0xff061728);
        TextView title=new TextView(this);
        title.setText("WXC  KNOCKOUT");
        title.setTypeface(Typeface.create("sans-serif-condensed",Typeface.BOLD_ITALIC));
        title.setTextSize(36);
        title.setGravity(Gravity.CENTER);
        title.setTextColor(0xff51fbdc);
        splash.addView(title);
        status=new TextView(this);
        status.setTextSize(16);
        status.setGravity(Gravity.CENTER);
        status.setTextColor(Color.WHITE);
        status.setPadding(32,24,32,24);
        splash.addView(status);
        play=new Button(this);
        play.setText("Play now");
        play.setVisibility(View.GONE);
        play.setOnClickListener(new View.OnClickListener(){
            @Override public void onClick(View v){startGame();}
        });
        splash.addView(play,new LinearLayout.LayoutParams(-2,-2));
        frame.addView(splash);
        setContentView(frame);
        load();
    }

    // Use a private, atomically replaced file. Apply a new build only on launch.
    private void update() throws IOException {
        SharedPreferences info=getSharedPreferences("releases",MODE_PRIVATE);
        File temp=new File(getFilesDir(),"download.tmp");
        HttpsURLConnection c=(HttpsURLConnection)new URL(GAME).openConnection();
        c.setInstanceFollowRedirects(false);
        c.setUseCaches(false);
        c.setRequestProperty("Cache-Control","no-cache");
        c.setConnectTimeout(game.exists()?3500:12000);
        c.setReadTimeout(game.exists()?5000:20000);
        String tag=info.getString("etag",null);
        if(game.isFile()&&tag!=null)c.setRequestProperty("If-None-Match",tag);
        try {
            int code=c.getResponseCode();
            if(code==304&&game.isFile())return;
            if(code!=200||c.getContentLengthLong()>MAX_BYTES)throw new IOException("Game response "+code);
            try(InputStream in=c.getInputStream();FileOutputStream out=new FileOutputStream(temp)){
                byte[] buffer=new byte[65536];
                int n,total=0;
                while((n=in.read(buffer))!=-1){
                    total+=n;
                    if(total>MAX_BYTES)throw new IOException();
                    out.write(buffer,0,n);
                }
                out.getFD().sync();
            }
            try(RandomAccessFile check=new RandomAccessFile(temp,"r")){
                if(check.length()<4096)throw new IOException();
                byte[] data=new byte[2048];
                check.readFully(data);
                String head=new String(data,StandardCharsets.UTF_8);
                check.seek(check.length()-2048);
                check.readFully(data);
                if(!head.contains("<title>WXC Knockout</title>")||
                   !new String(data,StandardCharsets.UTF_8).contains("</html>"))throw new IOException();
            }
            Files.move(temp.toPath(),game.toPath(),StandardCopyOption.ATOMIC_MOVE,StandardCopyOption.REPLACE_EXISTING);
            info.edit().putString("etag",c.getHeaderField("ETag")).apply();
        } finally { c.disconnect();temp.delete(); }
    }
    private void load(){
        status.setText("Checking for updates…");
        play.postDelayed(new Runnable(){public void run(){ if(!started)play.setVisibility(View.VISIBLE); }},1200);
        // A slow check may finish in the background. Never restart an active match.
        final Runnable begin=new Runnable(){public void run(){startGame();}};
        play.postDelayed(begin,4500);
        downloads.execute(new Runnable(){public void run(){
            try { update(); android.util.Log.i("WXC","Game checked and ready"); }
            catch(IOException | RuntimeException e){ android.util.Log.w("WXC","Using local game",e); }
            runOnUiThread(begin);
        }});
    }
    @Override public void onBackPressed(){
        if(splash.getVisibility()==View.VISIBLE){finish();return;}
        web.evaluateJavascript("window.wxcBack ? window.wxcBack() : false",new ValueCallback<String>(){
            @Override public void onReceiveValue(String v){if(!"true".equals(v))finish();}
        });
    }
    @Override protected void onPause(){ if(web!=null)web.onPause();super.onPause(); }
    @Override protected void onResume(){ super.onResume();if(web!=null)web.onResume(); }
    @Override protected void onDestroy(){
        if(web!=null){frame.removeView(web);web.destroy();web=null;}
        super.onDestroy();
    }
}
