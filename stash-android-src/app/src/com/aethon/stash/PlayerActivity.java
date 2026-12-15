package com.aethon.stash;

import android.app.Activity;
import android.content.Context;
import android.graphics.Color;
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
    private final Handler h = new Handler();
    private Runnable ticking;
    private boolean gone = false;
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
            // The app's own log says playback started, with the file and its duration: "the file opened and
            // played" is the row that decides whether a downloader works, and a screenshot of a video frame
            // cannot tell a playing file from a paused one or from a still of the first frame.
            vv.setOnPreparedListener(new android.media.MediaPlayer.OnPreparedListener() {
                public void onPrepared(android.media.MediaPlayer mp) {
                    android.util.Log.d("STASH", "player: started name=" + f.getName() + " durationMs=" + mp.getDuration());
                }
            });
            vv.setOnErrorListener(new android.media.MediaPlayer.OnErrorListener() {
                public boolean onError(android.media.MediaPlayer mp, int what, int extra) {
                    android.util.Log.d("STASH", "player: error name=" + f.getName() + " what=" + what + " extra=" + extra);
                    return false;
                }
            });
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
            // The sound is played by a service, so it carries on with the screen off or the app closed, with
            // controls in the notification. This screen only shows what the service is doing and steers it.
            final File playing = f;
            AudioService.play(this, f);
            android.util.Log.d("STASH", "player: started audio name=" + f.getName());
            play.setOnClickListener(new View.OnClickListener() {
                public void onClick(View v) {
                    AudioService s = AudioService.get();
                    if (s != null && playing.getAbsolutePath().equals(AudioService.currentPath())) s.toggle();
                    else AudioService.play(PlayerActivity.this, playing);
                }
            });
            seek.setOnSeekBarChangeListener(new SeekBar.OnSeekBarChangeListener() {
                public void onProgressChanged(SeekBar sb, int p, boolean fromUser) {
                    AudioService s = AudioService.get();
                    if (fromUser && s != null && playing.getAbsolutePath().equals(AudioService.currentPath())) s.seekTo(p);
                }
                public void onStartTrackingTouch(SeekBar sb) { }
                public void onStopTrackingTouch(SeekBar sb) { }
            });
            ticking = new Runnable() {
                public void run() {
                    AudioService s = AudioService.get();
                    if (s != null && playing.getAbsolutePath().equals(AudioService.currentPath())) {
                        int dur = s.duration();
                        if (dur > 0 && seek.getMax() != dur) seek.setMax(dur);
                        seek.setProgress(s.position());
                        time.setText(Fmt.duration(s.position() / 1000) + " / " + Fmt.duration(dur / 1000));
                        play.setImageResource(s.isPlaying() ? R.drawable.ic_pause : R.drawable.ic_play);
                    }
                    if (!gone) h.postDelayed(this, 500);
                }
            };
            h.postDelayed(ticking, 300);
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
        // The refresh loop must end with the screen. Audio is not stopped here on purpose: it belongs to the
        // service, and the notification has the control that closes it.
        gone = true;
        h.removeCallbacksAndMessages(null);
        super.onDestroy();
    }
}
