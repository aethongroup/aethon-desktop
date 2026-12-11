package app.ferry;

import android.content.Context;

import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;

/** Unpacks the page out of the APK once, so the engine serves real files rather than assets. */
final class AssetUnpack {

    static void unpack(Context c, String assetDir, File dest) {
        File stamp = new File(dest, ".version");
        String want = FerryService.version(c);
        if (stamp.isFile() && want.equals(readAll(stamp).trim())) return;
        copyTree(c, assetDir, dest);
        try {
            FileOutputStream out = new FileOutputStream(stamp);
            out.write(want.getBytes("UTF-8"));
            out.close();
        } catch (IOException e) { /* the next start unpacks again, which is harmless */ }
    }

    private static void copyTree(Context c, String assetPath, File dest) {
        List<String> names;
        try {
            names = list(c, assetPath);
        } catch (IOException e) {
            return;
        }
        dest.mkdirs();
        for (String name : names) {
            String childAsset = assetPath + "/" + name;
            File childDest = new File(dest, name);
            if (isDir(c, childAsset)) {
                copyTree(c, childAsset, childDest);
            } else {
                try {
                    InputStream in = c.getAssets().open(childAsset);
                    FileOutputStream out = new FileOutputStream(childDest);
                    byte[] buf = new byte[65536];
                    int r;
                    while ((r = in.read(buf)) > 0) out.write(buf, 0, r);
                    in.close();
                    out.close();
                } catch (IOException e) { /* a missing asset is a page that will 404 loudly */ }
            }
        }
    }

    private static List<String> list(Context c, String path) throws IOException {
        String[] all = c.getAssets().list(path);
        List<String> out = new ArrayList<String>();
        if (all != null) Collections.addAll(out, all);
        return out;
    }

    private static boolean isDir(Context c, String path) {
        try {
            String[] kids = c.getAssets().list(path);
            return kids != null && kids.length > 0;
        } catch (IOException e) { return false; }
    }

    private static String readAll(File f) {
        try {
            java.io.FileInputStream in = new java.io.FileInputStream(f);
            byte[] b = new byte[(int) f.length()];
            in.read(b);
            in.close();
            return new String(b, "UTF-8");
        } catch (IOException e) { return ""; }
    }
}
