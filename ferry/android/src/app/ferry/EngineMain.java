package app.ferry;

import java.io.File;

/** Runs the Java engine on a plain JVM. This is how the Android engine is tested without a phone. */
public final class EngineMain {
    public static void main(String[] args) throws Exception {
        int port = 8081;
        File data = new File(System.getProperty("user.home"), ".ferry");
        File page = new File("page");
        for (int i = 0; i < args.length - 1; i++) {
            if (args[i].equals("--port")) port = Integer.parseInt(args[++i]);
            else if (args[i].equals("--data")) data = new File(args[++i]);
            else if (args[i].equals("--page")) page = new File(args[++i]);
        }
        String version = "v0";
        File vf = new File(page.getParentFile() == null ? new File(".") : page.getParentFile(), "VERSION");
        if (vf.isFile()) {
            byte[] b = new byte[(int) vf.length()];
            java.io.FileInputStream in = new java.io.FileInputStream(vf);
            in.read(b);
            in.close();
            version = new String(b, "UTF-8").trim();
        }
        FerryEngine engine = new FerryEngine(data, page, version, "jvm", port, new FerryEngine.Log() {
            public void line(String s) { System.out.println(s); }
        });
        engine.start();
        System.out.println("page dir: " + page.getAbsolutePath());
        Thread.sleep(Long.MAX_VALUE);
    }
}
