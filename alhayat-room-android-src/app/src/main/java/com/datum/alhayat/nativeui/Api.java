package com.datum.alhayat.nativeui;

import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;

/* The same server the page talks to, called from the app: /account and /state today. Nothing here
   invents a second protocol - an account made in the app is the account the browser opens, because
   it is the same name, PIN and token. */
final class Api {
    private final String base;

    Api(String base) { this.base = base.endsWith("/") ? base.substring(0, base.length() - 1) : base; }

    JSONObject post(String path, JSONObject body) throws Exception {
        HttpURLConnection c = (HttpURLConnection) new URL(base + path).openConnection();
        c.setConnectTimeout(12000);
        c.setReadTimeout(20000);
        c.setRequestMethod("POST");
        c.setRequestProperty("content-type", "application/json; charset=utf-8");
        c.setDoOutput(true);
        byte[] out = body.toString().getBytes(StandardCharsets.UTF_8);
        try (OutputStream os = c.getOutputStream()) { os.write(out); }
        return read(c);
    }

    JSONObject get(String path) throws Exception {
        HttpURLConnection c = (HttpURLConnection) new URL(base + path).openConnection();
        c.setConnectTimeout(12000);
        c.setReadTimeout(20000);
        c.setRequestMethod("GET");
        return read(c);
    }

    private JSONObject read(HttpURLConnection c) throws Exception {
        int code = c.getResponseCode();
        InputStream in = code >= 400 ? c.getErrorStream() : c.getInputStream();
        String text = "";
        if (in != null) {
            ByteArrayOutputStream bo = new ByteArrayOutputStream();
            byte[] buf = new byte[8192];
            int n;
            while ((n = in.read(buf)) > 0) bo.write(buf, 0, n);
            in.close();
            text = bo.toString("UTF-8");
        }
        try { return new JSONObject(text); } catch (Exception e) {
            JSONObject o = new JSONObject();
            o.put("ok", false);
            o.put("error", code >= 400 ? "http_" + code : "not_json");
            return o;
        }
    }
}
