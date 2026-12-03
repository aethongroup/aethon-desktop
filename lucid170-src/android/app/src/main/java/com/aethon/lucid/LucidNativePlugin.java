package com.aethon.lucid;

import android.Manifest;
import android.content.ContentValues;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.os.Environment;
import android.provider.MediaStore;
import android.provider.Settings;
import android.util.Base64;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;

import java.io.File;
import java.io.FileOutputStream;
import java.io.OutputStream;

/**
 * LUCID device layer.
 *  - checkPermissions / requestPermissions({permissions:['microphone']}) : real runtime prompt (built in to Capacitor)
 *  - openSettings()  : this app's system settings page (for "denied, don't ask again")
 *  - saveFile({name, mime, base64}) : writes to the public Downloads folder (MediaStore on Android 10+, no storage permission needed)
 */
@CapacitorPlugin(
    name = "LucidNative",
    permissions = {
        @Permission(alias = "microphone", strings = { Manifest.permission.RECORD_AUDIO })
    }
)
public class LucidNativePlugin extends Plugin {

    @PluginMethod
    public void openSettings(PluginCall call) {
        try {
            Intent i = new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:" + getContext().getPackageName()));
            i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            getContext().startActivity(i);
            call.resolve();
        } catch (Exception e) {
            call.reject("settings: " + e.getMessage());
        }
    }

    @PluginMethod
    public void saveFile(PluginCall call) {
        String name = call.getString("name", "lucid-file");
        String mime = call.getString("mime", "application/octet-stream");
        String b64 = call.getString("base64");
        if (b64 == null) { call.reject("no data"); return; }
        name = name.replaceAll("[\\\\/:*?\"<>|]", "_");
        try {
            byte[] data = Base64.decode(b64, Base64.DEFAULT);
            JSObject out = new JSObject();
            if (Build.VERSION.SDK_INT >= 29) {
                ContentValues v = new ContentValues();
                v.put(MediaStore.Downloads.DISPLAY_NAME, name);
                v.put(MediaStore.Downloads.MIME_TYPE, mime);
                v.put(MediaStore.Downloads.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS + "/LUCID");
                Uri uri = getContext().getContentResolver().insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, v);
                if (uri == null) { call.reject("insert failed"); return; }
                try (OutputStream os = getContext().getContentResolver().openOutputStream(uri)) { os.write(data); }
                out.put("path", "Downloads/LUCID/" + name);
                out.put("uri", uri.toString());
            } else {
                File dir = new File(getContext().getExternalFilesDir(null), "LUCID");
                dir.mkdirs();
                File f = new File(dir, name);
                try (FileOutputStream os = new FileOutputStream(f)) { os.write(data); }
                out.put("path", f.getAbsolutePath());
            }
            call.resolve(out);
        } catch (Exception e) {
            call.reject("save: " + e.getMessage());
        }
    }

    /* ---------------- on-device LLM (offline replies) ---------------- */

    private static final String[][] LLM_MODELS = {
        {"qwen3-1.7b", "Qwen3 1.7B", "https://huggingface.co/bartowski/Qwen_Qwen3-1.7B-GGUF/resolve/main/Qwen_Qwen3-1.7B-Q4_K_M.gguf", "1282439584", "72c5c3cb38fa32d5256e2fe30d03e7a64c6c79e668ad84057e3bd66e250b24fb"},
        {"qwen3-0.6b", "Qwen3 0.6B Lite", "https://huggingface.co/bartowski/Qwen_Qwen3-0.6B-GGUF/resolve/main/Qwen_Qwen3-0.6B-Q4_K_M.gguf", "484220320", "9acfc1e001311f34b4252001b626f2e466d592a42065f66571bff3790d4e1b14"}
    };
    private static final java.util.concurrent.ExecutorService LLM_EXEC = java.util.concurrent.Executors.newSingleThreadExecutor();
    private volatile boolean llmLoaded = false;
    private volatile String llmLoadedId = null;
    private volatile boolean llmCancel = false;
    private volatile boolean llmBusy = false;

    private File llmDir() { File d = new File(getContext().getFilesDir(), "llm"); d.mkdirs(); return d; }
    private File llmFile(String id) { return new File(llmDir(), id + ".gguf"); }

    @PluginMethod
    public void llmModels(PluginCall call) {
        try {
            com.getcapacitor.JSArray arr = new com.getcapacitor.JSArray();
            for (String[] m : LLM_MODELS) {
                JSObject o = new JSObject();
                o.put("id", m[0]); o.put("label", m[1]);
                o.put("sizeBytes", Long.parseLong(m[3]));
                o.put("downloaded", llmFile(m[0]).exists() && llmFile(m[0]).length() == Long.parseLong(m[3]));
                arr.put(o);
            }
            JSObject out = new JSObject(); out.put("models", arr);
            call.resolve(out);
        } catch (Exception e) { call.reject("models: " + e.getMessage()); }
    }

    @PluginMethod
    public void llmStatus(PluginCall call) {
        JSObject out = new JSObject();
        String id = call.getString("id", "qwen3-1.7b");
        File f = llmFile(id);
        long want = -1;
        for (String[] m : LLM_MODELS) if (m[0].equals(id)) want = Long.parseLong(m[3]);
        out.put("downloaded", f.exists() && (want < 0 || f.length() == want));
        out.put("sizeBytes", f.exists() ? f.length() : 0);
        out.put("loaded", llmLoaded && id.equals(llmLoadedId));
        out.put("busy", llmBusy);
        call.resolve(out);
    }

    @PluginMethod
    public void llmDownload(PluginCall call) {
        String id = call.getString("id");
        String[] model = null;
        for (String[] m : LLM_MODELS) if (m[0].equals(id)) model = m;
        if (model == null) { call.reject("unknown model"); return; }
        final String[] M = model;
        call.setKeepAlive(true);
        LLM_EXEC.submit(() -> {
            File part = new File(llmDir(), M[0] + ".part");
            File done = llmFile(M[0]);
            try {
                java.net.HttpURLConnection c = (java.net.HttpURLConnection) new java.net.URL(M[2]).openConnection();
                c.setInstanceFollowRedirects(true);
                c.setConnectTimeout(20000); c.setReadTimeout(30000);
                long total = Long.parseLong(M[3]);
                long have = part.exists() ? part.length() : 0;
                if (have > 0 && have < total) { c.disconnect(); c = (java.net.HttpURLConnection) new java.net.URL(M[2]).openConnection(); c.setRequestProperty("Range", "bytes=" + have + "-"); }
                else if (have >= total) { have = 0; part.delete(); }
                try (java.io.InputStream in = c.getInputStream();
                     java.io.OutputStream os = new java.io.FileOutputStream(part, have > 0)) {
                    byte[] buf = new byte[1024 * 256]; int n; long last = 0;
                    while ((n = in.read(buf)) >= 0) {
                        os.write(buf, 0, n); have += n;
                        if (have - last > 8 * 1024 * 1024) { last = have;
                            JSObject p = new JSObject(); p.put("id", M[0]); p.put("received", have); p.put("total", total);
                            notifyListeners("llmProgress", p);
                        }
                    }
                }
                if (have != total) throw new java.io.IOException("size " + have + " != " + total);
                java.security.MessageDigest md = java.security.MessageDigest.getInstance("SHA-256");
                try (java.io.InputStream in = new java.io.FileInputStream(part)) {
                    byte[] buf = new byte[1024 * 256]; int n;
                    while ((n = in.read(buf)) >= 0) md.update(buf, 0, n);
                }
                StringBuilder sb = new StringBuilder();
                for (byte b : md.digest()) sb.append(String.format("%02x", b));
                if (!sb.toString().equalsIgnoreCase(M[4])) { part.delete(); throw new java.io.IOException("sha256 mismatch"); }
                part.renameTo(done);
                JSObject p = new JSObject(); p.put("id", M[0]); p.put("received", total); p.put("total", total); p.put("done", true);
                notifyListeners("llmProgress", p);
                JSObject out = new JSObject(); out.put("ok", true); call.resolve(out);
            } catch (Exception e) {
                call.reject("download: " + e.getMessage());
            }
        });
    }

    @PluginMethod
    public void llmDelete(PluginCall call) {
        String id = call.getString("id", "qwen3-1.7b");
        if (llmLoaded && id.equals(llmLoadedId)) { try { LlamaBridge.unload(); } catch (Throwable t) {} llmLoaded = false; llmLoadedId = null; }
        File f = llmFile(id); if (f.exists()) f.delete();
        File p = new File(llmDir(), id + ".part"); if (p.exists()) p.delete();
        call.resolve();
    }

    @PluginMethod
    public void llmChat(PluginCall call) {
        String id = call.getString("id", "qwen3-1.7b");
        String system = call.getString("system", "You are Lucid, a helpful assistant. Answer briefly in the user's language.");
        String prompt = call.getString("prompt");
        final int maxTok = call.getInt("max", 400);
        if (prompt == null) { call.reject("no prompt"); return; }
        File f = llmFile(id);
        if (!f.exists()) { call.reject("model not downloaded"); return; }
        if (llmBusy) { call.reject("busy"); return; }
        llmBusy = true; llmCancel = false;
        call.setKeepAlive(true);
        final String fSystem = system, fPrompt = prompt, fId = id;
        LLM_EXEC.submit(() -> {
            StringBuilder sb = new StringBuilder();
            try {
                if (!llmLoaded || !fId.equals(llmLoadedId)) {
                    if (llmLoaded) { LlamaBridge.unload(); llmLoaded = false; llmLoadedId = null; }
                    LlamaBridge.init(getContext().getApplicationInfo().nativeLibraryDir);
                    if (LlamaBridge.load(f.getAbsolutePath()) != 0) throw new RuntimeException("load failed");
                    if (LlamaBridge.prepare() != 0) throw new RuntimeException("prepare failed");
                    llmLoaded = true; llmLoadedId = fId;
                }
                if (LlamaBridge.processSystemPrompt(fSystem) != 0) throw new RuntimeException("system prompt failed");
                if (LlamaBridge.processUserPrompt(fPrompt, maxTok) != 0) throw new RuntimeException("user prompt failed");
                int n = 0;
                while (n < maxTok && !llmCancel) {
                    String piece = LlamaBridge.generateNextToken();
                    if (piece == null) break;
                    n++;
                    if (!piece.isEmpty()) {
                        sb.append(piece);
                        JSObject tk = new JSObject(); tk.put("t", piece);
                        notifyListeners("llmToken", tk);
                    }
                }
                JSObject fin = new JSObject(); fin.put("eos", true);
                notifyListeners("llmToken", fin);
                JSObject out = new JSObject(); out.put("text", sb.toString());
                call.resolve(out);
            } catch (Throwable e) {
                JSObject fin = new JSObject(); fin.put("err", String.valueOf(e.getMessage()));
                notifyListeners("llmToken", fin);
                call.reject("llm: " + e.getMessage());
            } finally { llmBusy = false; }
        });
    }

    @PluginMethod
    public void llmCancel(PluginCall call) { llmCancel = true; call.resolve(); }
}
