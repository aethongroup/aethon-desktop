package com.aethon.stash;

/** One published update, as the feed describes it. Pure data, so it can be tested off the phone. */
public final class UpdateInfo {
    public int versionCode;
    public String versionName = "";
    public String url = "";
    public String notes = "";
    public String sha256 = "";
    public long size;
    /** Set when the release is newer but none of its assets can install on this device. Not an update. */
    public String refusal = "";
}
