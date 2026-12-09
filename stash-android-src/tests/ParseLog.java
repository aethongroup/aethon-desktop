import com.aethon.stash.Progress;
import java.io.*;
public class ParseLog {
    public static void main(String[] a) throws Exception {
        BufferedReader r = new BufferedReader(new FileReader(a[0]));
        String line; int n = 0, withPct = 0; String lastDest = null; float lastPct = -1;
        while ((line = r.readLine()) != null) {
            if (!line.startsWith("[download]")) continue;
            n++;
            float p = Progress.percent(line);
            if (p >= 0) { withPct++; lastPct = p;
                long tot = Progress.totalBytes(line), sp = Progress.speedBytes(line), eta = Progress.etaSeconds(line);
                System.out.println(String.format("pct=%.1f total=%s speed=%s eta=%s", p,
                    tot > 0 ? (tot / 1024) + "KB" : "-", sp > 0 ? (sp / 1024) + "KB/s" : "-", eta >= 0 ? eta + "s" : "-"));
            }
            String d = Progress.destination(line);
            if (d != null) { lastDest = d; System.out.println("destination=" + d); }
        }
        r.close();
        System.out.println("lines=" + n + " parsedPct=" + withPct + " lastPct=" + lastPct + " dest=" + lastDest);
    }
}
