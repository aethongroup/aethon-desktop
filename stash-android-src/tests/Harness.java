import com.aethon.stash.*;
import java.io.*;
import java.net.*;

public class Harness {
    static String get(String u) throws Exception {
        HttpURLConnection h = (HttpURLConnection) new URL(u).openConnection();
        h.setConnectTimeout(15000); h.setReadTimeout(20000);
        h.setRequestProperty("Accept", "application/vnd.github+json");
        h.setRequestProperty("User-Agent", "STASH-harness");
        int c = h.getResponseCode();
        if (c != 200) return null;
        BufferedReader r = new BufferedReader(new InputStreamReader(h.getInputStream(), "UTF-8"));
        StringBuilder sb = new StringBuilder(); String l;
        while ((l = r.readLine()) != null) sb.append(l).append('\n');
        r.close(); h.disconnect();
        return sb.toString();
    }
    static void copy(InputStream in, OutputStream out, long limit) throws Exception {
        byte[] b = new byte[64 * 1024]; int n; long done = 0;
        while ((n = in.read(b)) > 0) {
            if (limit > 0 && done + n > limit) { out.write(b, 0, (int) (limit - done)); done = limit; break; }
            out.write(b, 0, n); done += n;
        }
    }
    public static void main(String[] a) throws Exception {
        String api = "https://api.github.com/repos/aethongroup/aethon-desktop/releases";
        System.out.println("pointer tag stash-channel: " + (get(api + "/tags/stash-channel") == null ? "404 (not created yet)" : "present"));
        String rel = get(api + "/tags/stash-android-v1.0.2");
        System.out.println("live release JSON fetched: " + (rel != null));
        System.out.println("pointer guard, release without update.json: " + Feed.jsonAssetUrl(rel));
        org.json.JSONObject r = new org.json.JSONObject(rel);
        org.json.JSONObject as = r.getJSONArray("assets").getJSONObject(0);
        long size = as.getLong("size");
        String digest = as.getString("digest").substring("sha256:".length());
        String url = as.getString("browser_download_url");
        System.out.println("api says: " + as.getString("name") + " size " + size + " sha256 " + digest);
        String flat = "{\"versionCode\":3,\"versionName\":\"1.0.2\",\"url\":\"" + url + "\",\"sha256\":\"" + digest + "\",\"size\":" + size + "}";
        System.out.println("flat feed, installed 1.0.0 code 1 -> " + (Feed.pick(flat, "stash-android-v", "1.0.0", 1) != null ? "OFFERED" : "null"));
        System.out.println("flat feed, installed 1.0.2 code 3 -> " + (Feed.pick(flat, "stash-android-v", "1.0.2", 3) != null ? "OFFERED" : "null (up to date)"));
        File part = new File("/tmp/harness.part"); part.delete();
        long firstStop = 5L * 1024 * 1024;
        HttpURLConnection h = (HttpURLConnection) new URL(url).openConnection();
        h.setRequestProperty("User-Agent", "STASH-harness");
        h.setRequestProperty("Range", "bytes=0-" + (firstStop - 1));
        int c1 = h.getResponseCode();
        InputStream in = h.getInputStream(); FileOutputStream fo = new FileOutputStream(part);
        copy(in, fo, firstStop); in.close(); fo.close(); h.disconnect();
        System.out.println("slice 1: http " + c1 + ", on disk " + part.length());
        long have = part.length();
        h = (HttpURLConnection) new URL(url).openConnection();
        h.setRequestProperty("User-Agent", "STASH-harness");
        h.setRequestProperty("Range", "bytes=" + have + "-");
        int c2 = h.getResponseCode();
        in = h.getInputStream(); fo = new FileOutputStream(part, c2 == 206);
        copy(in, fo, -1); in.close(); fo.close(); h.disconnect();
        System.out.println("resume: http " + c2 + ", on disk " + part.length() + " of " + size);
        System.out.println("size matches: " + (part.length() == size));
        System.out.println("Verify.matches (size + sha256): " + Verify.matches(part, size, digest));
    }
}
