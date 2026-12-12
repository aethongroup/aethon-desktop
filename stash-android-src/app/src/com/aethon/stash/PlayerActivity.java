package com.aethon.stash;

import android.app.Activity;
import android.content.Context;
import android.graphics.Color;
import android.media.MediaPlayer;
import android.os.Bundle;
import android.os.Handler;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.widget.FrameLayout;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.MediaController;
import android.widget.SeekBar;
import android.widget.TextView;
import android.widget.VideoView;

import java.io.File;

public class PlayerActivity extends Activity {
    private MediaPlayer mp;
    private boolean playing = false;
    private final Handler h = new Handler();
    private SeekBar seek;
    private TextView time;

    @Override protected void attachBaseContext(Context base) {
        super.attachBaseContext(L10n.wrap(base));
    }

    @Override protected void onCreate(Bundle b) {
        super.onCreate(b);
        Theme.init(this);
        L10n.init(this);
        String path = getIntent().getStringExtra("path");
        File f = path == null ? null : new File(path);
        FrameLayout root = new FrameLayout(this);
        root.setBackgroundColor(Theme.backdrop());
        setContentView(root);
        if (f == null || !f.exists()) { finish(); return; }

        if (Library.isVideo(f)) {
            VideoView vv = new VideoView(this);
            MediaController mc = new MediaController(this);
            mc.setAnchorView(vv);
            vv.setMediaController(mc);
            vv.setVideoPath(f.getAbsolutePath());
            root.addView(vv, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
            vv.start();
        } else {
            root.setBackground(Theme.window());
            LinearLayout col = UI.col(this);
            col.setGravity(Gravity.CENTER);
            col.setPadding(UI.dp(24), UI.dp(40), UI.dp(24), UI.dp(40));
            root.addView(col, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
            ImageView art = UI.icon(this, R.drawable.ic_music, Theme.accent(), 64);
            LinearLayout.LayoutParams ap = new LinearLayout.LayoutParams(UI.dp(64), UI.dp(64));
            ap.gravity = Gravity.CENTER_HORIZONTAL;
            art.setLayoutParams(ap);
            col.addView(art);
            col.addView(UI.spacer(this, 18));
            TextView title = UI.text(this, f.getName(), 16, Theme.text(), true);
            title.setGravity(Gravity.CENTER);
            col.addView(title);
            col.addView(UI.spacer(this, 18));
            seek = new SeekBar(this);
            col.addView(seek, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT));
            time = UI.text(this, "0:00 / 0:00", 12, Theme.dim(), false);
            time.setGravity(Gravity.CENTER);
            col.addView(time);
            col.addView(UI.spacer(this, 12));
            final ImageView play = UI.icon(this, R.drawable.ic_play, Theme.accent(), 56);
            LinearLayout.LayoutParams pp = new LinearLayout.LayoutParams(UI.dp(56), UI.dp(56));
            pp.gravity = Gravity.CENTER_HORIZONTAL;
            play.setLayoutParams(pp);
            col.addView(play);
            mp = new MediaPlayer();
            try {
                mp.setDataSource(f.getAbsolutePath());
                mp.prepare();
            } catch (Exception e) { finish(); return; }
            seek.setMax(mp.getDuration());
            play.setOnClickListener(new View.OnClickListener() {
                public void onClick(View v) {
                    if (mp == null) return;
                    if (mp.isPlaying()) { mp.pause(); play.setImageResource(R.drawable.ic_play); }
                    else { mp.start(); play.setImageResource(R.drawable.ic_pause); }
                }
            });
            seek.setOnSeekBarChangeListener(new SeekBar.OnSeekBarChangeListener() {
                public void onProgressChanged(SeekBar s, int p, boolean fromUser) {
                    if (fromUser && mp != null) mp.seekTo(p);
                }
                public void onStartTrackingTouch(SeekBar s) { }
                public void onStopTrackingTouch(SeekBar s) { }
            });
            mp.start();
            play.setImageResource(R.drawable.ic_pause);
            h.postDelayed(new Runnable() {
                public void run() {
                    if (mp != null) {
                        try {
                            seek.setProgress(mp.getCurrentPosition());
                            time.setText(Fmt.duration(mp.getCurrentPosition() / 1000) + " / " + Fmt.duration(mp.getDuration() / 1000));
                        } catch (Exception e) { }
                    }
                    h.postDelayed(this, 500);
                }
            }, 500);
        }

        ImageView close = UI.icon(this, R.drawable.ic_close, Theme.onBackdrop(), 20);
        close.setBackground(Theme.solid(Theme.scrim(), 18));
        close.setPadding(UI.dp(8), UI.dp(8), UI.dp(8), UI.dp(8));
        FrameLayout.LayoutParams clp = new FrameLayout.LayoutParams(UI.dp(36), UI.dp(36));
        clp.gravity = Gravity.TOP | Gravity.END;
        clp.setMargins(0, UI.dp(36), UI.dp(16), 0);
        close.setLayoutParams(clp);
        close.setOnClickListener(new View.OnClickListener() {
            public void onClick(View v) { finish(); }
        });
        root.addView(close);
    }

    @Override protected void onDestroy() {
        super.onDestroy();
        if (mp != null) {
            try { mp.stop(); mp.release(); } catch (Exception e) { }
            mp = null;
        }
    }
}
