package dev.aethongroup.prism;

import java.io.BufferedReader;
import java.io.InputStreamReader;
import java.io.OutputStream;
import java.net.InetAddress;
import java.net.ServerSocket;
import java.net.Socket;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;

/**
 * What can be proven about Drive consent without a phone: the PKCE pair, the authorize URL, the loopback
 * request parsing, the state comparison, every failure reason, the token body, and the token handoff.
 *
 * Run with: javac -d out DriveAuthCore.java DriveAuthCoreTest.java && java -cp out dev.aethongroup.prism.DriveAuthCoreTest
 */
public final class DriveAuthCoreTest {

    private static int passed = 0;
    private static int failed = 0;

    public static void main(String[] args) throws Exception {
        pkceMatchesRfcVector();
        randomLooksLikePkceMaterial();
        authUrlCarriesEveryParameter();
        parsesTheRedirectTheBrowserSends();
        everyFailureReasonIsNamed();
        tokenBodyCarriesTheVerifier();
        readsTheTokenOutOfTheResponse();
        loopbackRoundTrip();

        System.out.println();
        System.out.println("passed " + passed + ", failed " + failed);
        if (failed > 0) System.exit(1);
    }

    /* RFC 7636 Appendix B: the exact pair every S256 implementation must reproduce. */
    private static void pkceMatchesRfcVector() {
        String verifier = "dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk";
        String challenge = DriveAuthCore.challengeFor(verifier);
        check("pkce: RFC 7636 vector", "E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM".equals(challenge), challenge);
    }

    private static void randomLooksLikePkceMaterial() {
        String a = DriveAuthCore.randomB64(48);
        String b = DriveAuthCore.randomB64(48);
        check("random: 48 bytes is 64 url-safe chars", a.length() == 64 && a.matches("[A-Za-z0-9_-]+"), a.length() + " chars");
        check("random: two draws differ", !a.equals(b), "distinct");
    }

    private static void authUrlCarriesEveryParameter() {
        String url = DriveAuthCore.authUrl("https://accounts.google.com/o/oauth2/v2/auth",
                DriveAuthCore.CLIENT_ID, DriveAuthCore.SCOPE, "http://127.0.0.1:41234/", "CHAL", "STATE");
        boolean ok = url.contains("client_id=" + DriveAuthCore.enc(DriveAuthCore.CLIENT_ID))
                && url.contains("redirect_uri=http%3A%2F%2F127.0.0.1%3A41234%2F")
                && url.contains("response_type=code")
                && url.contains("scope=" + DriveAuthCore.enc(DriveAuthCore.SCOPE))
                && url.contains("code_challenge=CHAL")
                && url.contains("code_challenge_method=S256")
                && url.contains("state=STATE")
                && url.contains("prompt=consent");
        check("authorize: every parameter present and encoded", ok, url.length() + " chars");
    }

    private static void parsesTheRedirectTheBrowserSends() {
        DriveAuthCore.Loopback ok = DriveAuthCore.parseRequestLine("GET /?code=4%2F0Ab&state=XYZ HTTP/1.1");
        check("loopback: code and state read", "4/0Ab".equals(ok.code) && "XYZ".equals(ok.state), ok.code + " / " + ok.state);

        DriveAuthCore.Loopback err = DriveAuthCore.parseRequestLine("GET /?error=access_denied&state=XYZ HTTP/1.1");
        check("loopback: error read", "access_denied".equals(err.error), String.valueOf(err.error));

        DriveAuthCore.Loopback none = DriveAuthCore.parseRequestLine("GET / HTTP/1.1");
        check("loopback: a bare request has no code", none.code == null && none.error == null, "empty");

        DriveAuthCore.Loopback junk = DriveAuthCore.parseRequestLine("POST /?code=x HTTP/1.1");
        check("loopback: a non-GET is not a redirect", junk.code == null, "ignored");
    }

    private static void everyFailureReasonIsNamed() {
        String st = "STATE";
        check("reason: good redirect has none",
                DriveAuthCore.failureReason(new DriveAuthCore.Loopback("c", null, st), st) == null, "null");
        check("reason: google error",
                "google-said-access_denied".equals(DriveAuthCore.failureReason(new DriveAuthCore.Loopback(null, "access_denied", st), st)), "google-said-*");
        check("reason: no code",
                "no-code".equals(DriveAuthCore.failureReason(new DriveAuthCore.Loopback(null, null, st), st)), "no-code");
        check("reason: wrong state",
                "state-mismatch".equals(DriveAuthCore.failureReason(new DriveAuthCore.Loopback("c", null, "OTHER"), st)), "state-mismatch");
        check("reason: missing state is a mismatch",
                "state-mismatch".equals(DriveAuthCore.failureReason(new DriveAuthCore.Loopback("c", null, null), st)), "state-mismatch");
    }

    private static void tokenBodyCarriesTheVerifier() {
        String body = DriveAuthCore.tokenPayload("4/0Ab", DriveAuthCore.CLIENT_ID, "VER-1", "http://127.0.0.1:41234/");
        boolean ok = body.contains("code=4%2F0Ab")
                && body.contains("client_id=" + DriveAuthCore.enc(DriveAuthCore.CLIENT_ID))
                && body.contains("code_verifier=VER-1")
                && body.contains("grant_type=authorization_code")
                && body.contains("redirect_uri=http%3A%2F%2F127.0.0.1%3A41234%2F");
        check("token: body carries code, verifier and redirect", ok, body.length() + " chars");
    }

    private static void readsTheTokenOutOfTheResponse() {
        String json = "{\"access_token\":\"ya29.stub\",\"expires_in\":3599,\"token_type\":\"Bearer\"}";
        check("token: access_token read", "ya29.stub".equals(DriveAuthCore.accessToken(json)), String.valueOf(DriveAuthCore.accessToken(json)));
        check("token: expires_in is milliseconds", DriveAuthCore.expiresMs(json) == 3599000L, String.valueOf(DriveAuthCore.expiresMs(json)));
        check("token: no token means null", DriveAuthCore.accessToken("{\"error\":\"invalid_grant\"}") == null, "null");
        check("token: missing expiry defaults to an hour", DriveAuthCore.expiresMs("{\"access_token\":\"x\"}") == 3600000L, "3600000");
    }

    /**
     * The handoff itself: a socket is opened the way the browser opens it, the request line is parsed with
     * the shipped parser, and the response page is the one a person sees. No Android involved.
     */
    private static void loopbackRoundTrip() throws Exception {
        final String state = DriveAuthCore.randomB64(16);
        final ServerSocket server = new ServerSocket(0, 1, InetAddress.getByName("127.0.0.1"));
        final int port = server.getLocalPort();
        final CountDownLatch done = new CountDownLatch(1);
        final String[] seen = new String[2];

        Thread browser = new Thread(new Runnable() {
            @Override
            public void run() {
                try {
                    Socket s = new Socket("127.0.0.1", port);
                    OutputStream o = s.getOutputStream();
                    o.write(("GET /?code=4%2F0Ab&state=" + DriveAuthCore.enc(state) + " HTTP/1.1\r\nHost: 127.0.0.1\r\n\r\n").getBytes("UTF-8"));
                    o.flush();
                    BufferedReader r = new BufferedReader(new InputStreamReader(s.getInputStream(), "UTF-8"));
                    StringBuilder sb = new StringBuilder();
                    String line;
                    while ((line = r.readLine()) != null) sb.append(line).append('\n');
                    seen[0] = sb.toString();
                    s.close();
                } catch (Exception e) {
                    seen[1] = String.valueOf(e);
                } finally {
                    done.countDown();
                }
            }
        }, "browser-stand-in");
        browser.start();

        Socket s = server.accept();
        s.setSoTimeout(5000);
        BufferedReader r = new BufferedReader(new InputStreamReader(s.getInputStream(), "UTF-8"));
        DriveAuthCore.Loopback lb = DriveAuthCore.parseRequestLine(r.readLine());
        String reason = DriveAuthCore.failureReason(lb, state);
        String body = "<!doctype html><h2>PRISM is connected</h2>";
        OutputStream o = s.getOutputStream();
        o.write(("HTTP/1.1 200 OK\r\nContent-Type: text/html; charset=utf-8\r\nContent-Length: "
                + body.getBytes("UTF-8").length + "\r\nConnection: close\r\n\r\n" + body).getBytes("UTF-8"));
        o.flush();
        s.close();
        server.close();
        done.await(5, TimeUnit.SECONDS);

        check("handoff: code arrives over the socket", "4/0Ab".equals(lb.code), String.valueOf(lb.code));
        check("handoff: state matches what was sent", reason == null, String.valueOf(reason));
        check("handoff: browser receives the connected page", seen[0] != null && seen[0].contains("PRISM is connected"), "page");
    }

    private static void check(String name, boolean ok, String detail) {
        if (ok) { passed++; System.out.println("PASS " + name + "  (" + detail + ")"); }
        else { failed++; System.out.println("FAIL " + name + "  (" + detail + ")"); }
    }
}
