package dev.aethongroup.prism;

import java.net.URLEncoder;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.util.Base64;

/**
 * The parts of Drive consent that are not Android: PKCE, the authorize URL, the loopback request
 * parsing, the state comparison, the failure mapping and the token body.
 *
 * They live here, apart from DriveAuth, for one reason: everything except the OS handoff can be run on a
 * plain JVM. A test can prove the PKCE pair, the state check, every failure reason and the token handoff
 * without a phone, which leaves exactly one unproven step - whether Android delivers the redirect back to
 * the app - and that one needs a real device.
 *
 * No android.* imports. java.util.Base64 needs API 26, so DriveAuth keeps its own base64 for minSdk 23;
 * this class is used by the test and by anything that runs off-device.
 */
final class DriveAuthCore {

    static final String CLIENT_ID =
            "821265096039-hi27jrlqjlosmq0jrebe0b4g1phiec7g.apps.googleusercontent.com";
    static final String SCOPE = "https://www.googleapis.com/auth/drive.file";

    private DriveAuthCore() {
    }

    /** A url-safe random string with no padding, as PKCE and the state parameter both need. */
    static String randomB64(int bytes) {
        byte[] b = new byte[bytes];
        new SecureRandom().nextBytes(b);
        return b64url(b);
    }

    /** S256: the code challenge is the url-safe SHA-256 of the verifier, no padding. */
    static String challengeFor(String verifier) {
        try {
            MessageDigest md = MessageDigest.getInstance("SHA-256");
            return b64url(md.digest(verifier.getBytes("UTF-8")));
        } catch (Exception e) {
            throw new IllegalStateException("SHA-256 unavailable", e);
        }
    }

    static String authUrl(String authEndpoint, String clientId, String scope, String redirect,
                          String challenge, String state) {
        return authEndpoint
                + "?client_id=" + enc(clientId)
                + "&redirect_uri=" + enc(redirect)
                + "&response_type=code"
                + "&scope=" + enc(scope)
                + "&code_challenge=" + enc(challenge)
                + "&code_challenge_method=S256"
                + "&state=" + enc(state)
                + "&prompt=consent";
    }

    /** The three values the loopback request carries, in the order code, error, state. */
    static final class Loopback {
        final String code;
        final String error;
        final String state;

        Loopback(String code, String error, String state) {
            this.code = code;
            this.error = error;
            this.state = state;
        }
    }

    /**
     * Reads the first line of an HTTP request as the browser sends it - "GET /?code=..&state=.. HTTP/1.1" -
     * and pulls out what the redirect carries. Anything unparseable yields nulls, which the caller turns
     * into "no-code" rather than an exception.
     */
    static Loopback parseRequestLine(String firstLine) {
        if (firstLine == null || !firstLine.startsWith("GET ")) return new Loopback(null, null, null);
        int end = firstLine.indexOf(" HTTP/");
        if (end < 0) return new Loopback(null, null, null);
        String target = firstLine.substring(4, end);
        return parseTarget(target);
    }

    static Loopback parseTarget(String target) {
        int q = target == null ? -1 : target.indexOf('?');
        if (q < 0) return new Loopback(null, null, null);
        String code = null;
        String error = null;
        String state = null;
        for (String pair : target.substring(q + 1).split("&")) {
            int eq = pair.indexOf('=');
            if (eq <= 0) continue;
            String k = pair.substring(0, eq);
            String v = dec(pair.substring(eq + 1));
            if ("code".equals(k)) code = v;
            else if ("error".equals(k)) error = v;
            else if ("state".equals(k)) state = v;
        }
        return new Loopback(code, error, state);
    }

    /**
     * The reason a redirect is not usable, or null when it is. The strings are the ones the page logs:
     * google-said-<error>, no-code, state-mismatch.
     */
    static String failureReason(Loopback lb, String expectedState) {
        if (lb == null) return "no-code";
        if (lb.error != null) return "google-said-" + lb.error;
        if (lb.code == null) return "no-code";
        if (lb.state == null || !lb.state.equals(expectedState)) return "state-mismatch";
        return null;
    }

    static String tokenPayload(String code, String clientId, String verifier, String redirect) {
        return "code=" + enc(code)
                + "&client_id=" + enc(clientId)
                + "&code_verifier=" + enc(verifier)
                + "&grant_type=authorization_code"
                + "&redirect_uri=" + enc(redirect);
    }

    /** The access token in a token-endpoint body, or null when the body has none. */
    static String accessToken(String json) {
        return stringField(json, "access_token");
    }

    /** expires_in in milliseconds, defaulting to an hour the way the shell does. */
    static long expiresMs(String json) {
        String v = numberField(json, "expires_in");
        if (v == null) return 3600L * 1000L;
        try {
            return Long.parseLong(v) * 1000L;
        } catch (NumberFormatException e) {
            return 3600L * 1000L;
        }
    }

    static String b64url(byte[] b) {
        return Base64.getUrlEncoder().withoutPadding().encodeToString(b);
    }

    static String enc(String s) {
        try {
            return URLEncoder.encode(s, "UTF-8");
        } catch (Exception e) {
            return s;
        }
    }

    static String dec(String s) {
        try {
            return java.net.URLDecoder.decode(s, "UTF-8");
        } catch (Exception e) {
            return s;
        }
    }

    private static String stringField(String json, String key) {
        if (json == null) return null;
        int i = json.indexOf("\"" + key + "\"");
        if (i < 0) return null;
        int colon = json.indexOf(':', i);
        if (colon < 0) return null;
        int q = json.indexOf('"', colon);
        if (q < 0) return null;
        StringBuilder sb = new StringBuilder();
        for (int j = q + 1; j < json.length(); j++) {
            char c = json.charAt(j);
            if (c == '\\' && j + 1 < json.length()) { sb.append(json.charAt(++j)); continue; }
            if (c == '"') break;
            sb.append(c);
        }
        return sb.toString();
    }

    private static String numberField(String json, String key) {
        if (json == null) return null;
        int i = json.indexOf("\"" + key + "\"");
        if (i < 0) return null;
        int colon = json.indexOf(':', i);
        if (colon < 0) return null;
        int j = colon + 1;
        while (j < json.length() && (json.charAt(j) == ' ' || json.charAt(j) == '"')) j++;
        StringBuilder sb = new StringBuilder();
        while (j < json.length() && Character.isDigit(json.charAt(j))) sb.append(json.charAt(j++));
        return sb.length() == 0 ? null : sb.toString();
    }
}
