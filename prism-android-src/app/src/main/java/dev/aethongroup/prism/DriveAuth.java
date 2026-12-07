package dev.aethongroup.prism;

import android.app.Activity;
import android.content.Intent;
import android.net.Uri;
import android.util.Log;
import android.webkit.WebView;

import java.io.BufferedReader;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.InetAddress;
import java.net.ServerSocket;
import java.net.Socket;
import java.net.URL;
import java.util.concurrent.TimeUnit;

/**
 * Google Drive consent for the shell, because Google refuses OAuth inside an embedded WebView.
 *
 * The page cannot run Google's token client here: it is a WebView, and Google answers a WebView
 * authorize request with "disallowed_useragent". So the shell does what a desktop app does - opens the
 * real browser, listens on loopback for the return, exchanges the code itself, and hands the page an
 * access token. The page keeps owning everything after that: the folder, the resumable upload, the
 * reconnect state.
 *
 * This uses the project's Desktop OAuth client, which is the installed-app type: it takes a loopback
 * redirect on any port and needs no client secret. PKCE (S256) is used because a public client that
 * skips it is handing the code to anyone who can read the redirect.
 *
 * Everything here that is not Android - the PKCE pair, the authorize URL, the request parsing, the state
 * check, the failure names, the token body - lives in DriveAuthCore, where a plain JVM test proves it.
 * What is left in this class is the part that needs a device: opening the browser, and accepting the
 * redirect that Android delivers back.
 */
final class DriveAuth {

    private static final String TAG = "PRISMDRIVE";
    private static final String CLIENT_ID = DriveAuthCore.CLIENT_ID;
    private static final String SCOPE = DriveAuthCore.SCOPE;
    private static final String AUTH = "https://accounts.google.com/o/oauth2/v2/auth";
    private static final String TOKEN = "https://oauth2.googleapis.com/token";
    private static volatile boolean running;

    private DriveAuth() {
    }

    static boolean isRunning() {
        return running;
    }

    /**
     * Opens the browser and returns the token to the page as __DRIVE._setToken(token, expiresInMs).
     * Every failure path ends in __DRIVE._shellFail(message) so the panel shows a real state rather
     * than a button that did nothing.
     */
    static void start(final Activity act, final WebView web) {
        if (act == null || act.isFinishing()) return;
        if (running) {
            fail(web, "already-running");
            return;
        }
        running = true;
        new Thread(new Runnable() {
            @Override
            public void run() {
                ServerSocket server = null;
                try {
                    final String verifier = DriveAuthCore.randomB64(48);
                    final String challenge = DriveAuthCore.challengeFor(verifier);
                    final String state = DriveAuthCore.randomB64(16);
                    server = new ServerSocket(0, 1, InetAddress.getByName("127.0.0.1"));
                    server.setSoTimeout((int) TimeUnit.MINUTES.toMillis(5));
                    final int port = server.getLocalPort();
                    final String redirect = "http://127.0.0.1:" + port + "/";
                    String url = DriveAuthCore.authUrl(AUTH, CLIENT_ID, SCOPE, redirect, challenge, state);
                    Log.i(TAG, "opening the browser for Drive consent on port " + port);
                    Intent i = new Intent(Intent.ACTION_VIEW, Uri.parse(url));
                    i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                    act.startActivity(i);

                    DriveAuthCore.Loopback lb = null;
                    Socket s = server.accept();
                    try {
                        BufferedReader r = new BufferedReader(new InputStreamReader(s.getInputStream(), "UTF-8"));
                        lb = DriveAuthCore.parseRequestLine(r.readLine());
                        String why = DriveAuthCore.failureReason(lb, state);
                        String body = "<!doctype html><meta name=viewport content=\"width=device-width,initial-scale=1\">"
                                + "<body style=\"font-family:system-ui;background:#100c12;color:#f4eef8;text-align:center;padding:48px 20px\">"
                                + "<h2 style=\"font-size:18px\">" + (why == null ? "PRISM is connected" : "PRISM was not connected")
                                + "</h2><p style=\"color:#a89bb8;font-size:14px\">You can close this tab and go back to PRISM.</p>";
                        OutputStream o = s.getOutputStream();
                        o.write(("HTTP/1.1 200 OK\r\nContent-Type: text/html; charset=utf-8\r\nContent-Length: "
                                + body.getBytes("UTF-8").length + "\r\nConnection: close\r\n\r\n").getBytes("UTF-8"));
                        o.write(body.getBytes("UTF-8"));
                        o.flush();
                    } finally {
                        s.close();
                    }
                    String why = DriveAuthCore.failureReason(lb, state);
                    if (why != null) {
                        fail(web, why);
                        return;
                    }
                    String raw = post(TOKEN, DriveAuthCore.tokenPayload(lb.code, CLIENT_ID, verifier, redirect));
                    String access = DriveAuthCore.accessToken(raw);
                    if (access == null || access.length() == 0) {
                        fail(web, "token-exchange-failed");
                        return;
                    }
                    final long ms = DriveAuthCore.expiresMs(raw);
                    Log.i(TAG, "token received, expires in " + (ms / 1000) + " s");
                    web.post(new Runnable() {
                        @Override
                        public void run() {
                            web.evaluateJavascript(
                                    "window.__DRIVE&&__DRIVE._setToken(" + quote(access) + "," + ms + ")", null);
                        }
                    });
                } catch (Throwable t) {
                    Log.i(TAG, "Drive consent failed: " + t);
                    fail(web, String.valueOf(t.getMessage() == null ? t.toString() : t.getMessage()));
                } finally {
                    running = false;
                    try {
                        if (server != null) server.close();
                    } catch (Throwable ignored) {
                    }
                }
            }
        }, "prism-drive-auth").start();
    }

    private static void fail(final WebView web, final String why) {
        if (web == null) return;
        web.post(new Runnable() {
            @Override
            public void run() {
                web.evaluateJavascript("window.__DRIVE&&__DRIVE._shellFail(" + quote(why) + ")", null);
            }
        });
    }

    /** The token endpoint's body as text, or null when it could not be reached. */
    private static String post(String url, String body) {
        HttpURLConnection c = null;
        try {
            c = (HttpURLConnection) new URL(url).openConnection();
            c.setRequestMethod("POST");
            c.setDoOutput(true);
            c.setConnectTimeout(20000);
            c.setReadTimeout(30000);
            c.setRequestProperty("Content-Type", "application/x-www-form-urlencoded");
            OutputStream o = c.getOutputStream();
            o.write(body.getBytes("UTF-8"));
            o.flush();
            o.close();
            int code = c.getResponseCode();
            InputStream in = code >= 400 ? c.getErrorStream() : c.getInputStream();
            StringBuilder sb = new StringBuilder();
            BufferedReader r = new BufferedReader(new InputStreamReader(in, "UTF-8"));
            String line;
            while ((line = r.readLine()) != null) sb.append(line);
            r.close();
            Log.i(TAG, "token endpoint " + code);
            return sb.toString();
        } catch (Throwable t) {
            Log.i(TAG, "token exchange threw: " + t);
            return null;
        } finally {
            if (c != null) c.disconnect();
        }
    }

    /** A JSON string literal, so a token can never break out of the evaluateJavascript call. */
    private static String quote(String s) {
        StringBuilder sb = new StringBuilder("\"");
        for (int i = 0; i < s.length(); i++) {
            char c = s.charAt(i);
            if (c == '"' || c == '\\') sb.append('\\').append(c);
            else if (c == '\n') sb.append("\\n");
            else if (c == '\r') sb.append("\\r");
            else if (c < 0x20) sb.append(String.format("\\u%04x", (int) c));
            else sb.append(c);
        }
        return sb.append('"').toString();
    }
}
