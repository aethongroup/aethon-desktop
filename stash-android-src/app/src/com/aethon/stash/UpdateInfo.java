package com.aethon.stash;

/** One published update, as the feed describes it. Pure data, so it can be tested off the phone. */
public final class UpdateInfo {
    public int versionCode;
    public String versionName = "";
    public String url = "";
    public String notes = "";
    public String sha256 = "";
    public long size;
}
