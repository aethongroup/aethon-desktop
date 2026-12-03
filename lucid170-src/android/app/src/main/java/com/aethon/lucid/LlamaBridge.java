package com.aethon.lucid;

/** Thin JNI front for the bundled llama.cpp engine (see cpp/lucid_llm.cpp). */
public class LlamaBridge {
    static { System.loadLibrary("lucid-llm"); }

    public static native void init(String nativeLibDir);
    public static native int load(String modelPath);
    public static native int prepare();
    public static native int processSystemPrompt(String systemPrompt);
    public static native int processUserPrompt(String userPrompt, int nPredict);
    /** Returns the next text chunk, or null at end of generation. */
    public static native String generateNextToken();
    public static native void unload();
    public static native void shutdown();
}
