package app.sentrix;

/**
 * Which build this is. The checked-in value is the channel build, the one that updates itself.
 * build.sh generates its own copy of this class for the store build (STORE=1), where the updater
 * must not check, download or install: AppGallery review guidelines 3.9 require apps to update
 * through AppGallery's own components.
 */
public final class BuildFlags {
    public static final boolean STORE_BUILD = false;

    private BuildFlags() {}
}
