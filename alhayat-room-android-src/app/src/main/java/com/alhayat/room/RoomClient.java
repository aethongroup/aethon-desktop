package com.alhayat.room;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.BufferedReader;
import java.io.InputStreamReader;
import java.net.HttpURLConnection;
import java.net.URL;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;

/** The room's live connection: the page's own /events stream, read here line by line.
 *
 *  The server sends Server-Sent Events - "event: name" then "data: {json}" - so the client is a reader
 *  that stays open, not a poll. One row per device: a reconnect replaces the old row, which is why the
 *  device id is stable and comes from the store. */
final class RoomClient {

    interface Listener {
        void onState(boolean connected, String why);
        void onHello(JSONArray people, JSONArray history);
        void onPresence(JSONArray people);
        void onMessage(JSONObject message);
    }

    private final String base;
    private final String device;
    private final String name;
    private final String token;
    private final Listener listener;
    private volatile boolean running;
    private Thread thread;

    RoomClient(String base, String device, String name, String token, Listener listener) {
        this.base = base;
        this.device = device;
        this.name = name;
        this.token = token;
        this.listener = listener;
    }

    void start() {
        if (running) return;
        running = true;
        thread = new Thread(this::loop, "room-events");
        thread.setDaemon(true);
        thread.start();
    }

    void stop() {
        running = false;
        if (thread != null) thread.interrupt();
        thread = null;
    }

    private void loop() {
        int backoffMs = 2000;
        while (running) {
            HttpURLConnection c = null;
            try {
                String url = base + "/events?device=" + enc(device) + "&name=" + enc(name)
                        + (token == null || token.isEmpty() ? "" : "&token=" + enc(token));
                c = (HttpURLConnection) new URL(url).openConnection();
                c.setConnectTimeout(Api.TIMEOUT_MS);
                c.setReadTimeout(0);              // the stream is meant to stay open
                c.setRequestProperty("accept", "text/event-stream");
                int code = c.getResponseCode();
                if (code != 200) throw new IllegalStateException("HTTP " + code);
                listener.onState(true, "");
                backoffMs = 2000;
                BufferedReader r = new BufferedReader(new InputStreamReader(c.getInputStream(), StandardCharsets.UTF_8));
                String event = "";
                String line;
                while (running && (line = r.readLine()) != null) {
                    if (line.startsWith("event:")) {
                        event = line.substring(6).trim();
                    } else if (line.startsWith("data:")) {
                        handle(event, line.substring(5).trim());
                    }
                }
            } catch (Exception e) {
                if (!running) return;
                listener.onState(false, e.getMessage() == null ? e.toString() : e.getMessage());
            } finally {
                if (c != null) c.disconnect();
            }
            if (!running) return;
            try {
                Thread.sleep(backoffMs);
            } catch (InterruptedException e) {
                return;
            }
            backoffMs = Math.min(backoffMs * 2, 30000);
        }
    }

    private void handle(String event, String data) {
        try {
            if ("hello".equals(event)) {
                JSONObject o = new JSONObject(data);
                listener.onHello(o.optJSONArray("people"), o.optJSONArray("history"));
            } else if ("presence".equals(event)) {
                listener.onPresence(new JSONObject(data).optJSONArray("people"));
            } else if ("message".equals(event)) {
                listener.onMessage(new JSONObject(data));
            }
        } catch (Exception ignored) {
            /* one malformed frame is not the connection failing */
        }
    }

    /** A message from him: the page's /send, with the same body. */
    static JSONObject send(String base, String device, String name, String token, String text) throws Exception {
        JSONObject body = new JSONObject();
        body.put("text", text);
        body.put("name", name);
        body.put("device", device);
        if (token != null && !token.isEmpty()) body.put("token", token);
        return Api.post(base + "/send", body);
    }

    static void ping(String base, String device) {
        try {
            JSONObject body = new JSONObject();
            body.put("device", device);
            Api.post(base + "/ping", body);
        } catch (Exception ignored) {
            /* the stream's own reconnect is the real liveness signal */
        }
    }

    private static String enc(String s) {
        try {
            return URLEncoder.encode(s == null ? "" : s, "UTF-8");
        } catch (Exception e) {
            return "";
        }
    }
}
