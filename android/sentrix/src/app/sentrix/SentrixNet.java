package app.sentrix;

import android.webkit.JavascriptInterface;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import org.json.JSONObject;

/**
 * Runs the console's API calls against the live site.
 *
 * The app serves its page from its own assets, so a relative /api/... has no server behind it: the shell
 * answered every one of those with an empty body and a 200, and the console drew with no data. The page's
 * fetch is pointed here by the shim injected into index.html, and the response the site gives is what the
 * page gets back, so the phone reads the same data the web page does.
 */
public class SentrixNet {

  public static final String SITE = "https://sentrix.aethongroup.workers.dev";

  @JavascriptInterface
  public String request(String method, String path, String headersJson, String body) {
    HttpURLConnection c = null;
    try {
      String url = (path != null && path.startsWith("http")) ? path : SITE + path;
      c = (HttpURLConnection) new URL(url).openConnection();
      c.setRequestMethod(method == null || method.isEmpty() ? "GET" : method.toUpperCase());
      c.setConnectTimeout(15000);
      c.setReadTimeout(30000);
      c.setInstanceFollowRedirects(true);
      JSONObject h = new JSONObject(headersJson == null || headersJson.isEmpty() ? "{}" : headersJson);
      java.util.Iterator<String> keys = h.keys();
      while (keys.hasNext()) {
        String k = keys.next();
        String lk = k.toLowerCase();
        if (lk.equals("host") || lk.equals("connection") || lk.equals("content-length")
            || lk.equals("accept-encoding") || lk.equals("origin") || lk.equals("referer")) {
          continue;
        }
        c.setRequestProperty(k, h.optString(k));
      }
      boolean sendsBody = body != null && !"GET".equals(c.getRequestMethod())
          && !"HEAD".equals(c.getRequestMethod());
      if (sendsBody) {
        c.setDoOutput(true);
        byte[] bytes = body.getBytes("utf-8");
        c.setFixedLengthStreamingMode(bytes.length);
        OutputStream out = c.getOutputStream();
        out.write(bytes);
        out.close();
      }
      int status = c.getResponseCode();
      InputStream in = status >= 400 ? c.getErrorStream() : c.getInputStream();
      String text = in == null ? "" : read(in);
      JSONObject result = new JSONObject();
      result.put("status", status);
      result.put("body", text);
      String type = c.getContentType();
      result.put("type", type == null ? "application/json" : type);
      return result.toString();
    } catch (Exception e) {
      try {
        JSONObject result = new JSONObject();
        result.put("status", 0);
        result.put("body", "");
        result.put("error", String.valueOf(e));
        return result.toString();
      } catch (Exception ignored) {
        return "{\"status\":0,\"body\":\"\"}";
      }
    } finally {
      if (c != null) {
        c.disconnect();
      }
    }
  }

  private static String read(InputStream in) throws IOException {
    ByteArrayOutputStream buf = new ByteArrayOutputStream();
    byte[] chunk = new byte[8192];
    int n;
    while ((n = in.read(chunk)) > 0) {
      buf.write(chunk, 0, n);
    }
    in.close();
    return new String(buf.toByteArray(), "utf-8");
  }
}
