package com.aethon.nur;

/**
 * One rule for the hadith packs, because aapt will not keep their real name.
 *
 * aapt strips a ".gz" extension from an asset and stores the decompressed bytes under the
 * stem, so the package cannot carry data/hd/x.json.gz as it is: the loader would be handed
 * decompressed bytes under a name the page never asks for. The package therefore carries the
 * eight packs as data/hd/x.json.gz.bin, which aapt leaves alone, name and gzip bytes together.
 *
 * The rule, exactly: a request for an asset path that does not exist and ends in ".gz" is
 * served from that same path with ".bin" appended. No other transformation, and the ".gz" is
 * never stripped. A path that does exist is left alone, and so is one that does not end in
 * ".gz", so a file really on disk under its own name still wins and nothing else is renamed.
 */
public final class GzBinRule {
    private static final String SUFFIX = ".gz";
    private static final String BIN = ".bin";

    /**
     * The asset path to serve, or null when the rule does not apply and the request should go
     * to the normal asset handler untouched.
     *
     * @param requestPath     the asset path the page asked for, with or without a leading slash
     * @param realAssetExists whether the package holds that exact path
     */
    public static String assetToServe(String requestPath, boolean realAssetExists) {
        if (requestPath == null || realAssetExists) return null;
        String p = requestPath.startsWith("/") ? requestPath.substring(1) : requestPath;
        if (!p.endsWith(SUFFIX)) return null;
        return p + BIN;
    }

    private GzBinRule() {}
}
