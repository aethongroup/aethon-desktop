package dev.aethongroup.prism;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.DialogInterface;
import android.util.Log;
import android.webkit.WebView;
import android.widget.Toast;

import org.json.JSONObject;

import java.util.HashMap;
import java.util.Map;

/**
 * The shell's dialogs and toasts, raised by the page.
 *
 * The shell used to raise its own AlertDialog and Toast. That is a second, separately translated surface:
 * it ignores the app's palette, its type scale and its language switch, and it cannot be styled at all. The
 * page already carries one dictionary for the whole product, so the words belong there. This class sends the
 * page a dictionary KEY, not a sentence, and the page answers in whatever language it is in.
 *
 * The fallback is deliberate and it is the point of this class. An update prompt that silently never appears
 * is worse than an ugly one, so if the page cannot answer - no document yet, an exception, or an older cached
 * build without the dialog layer - the native dialog is raised instead. The choice is reported back through
 * PrismNative.uiResult(id, which), where which is 1 for the positive button and 0 for anything else.
 */
final class Ui {

    interface Pick {
        void onPick(boolean positive);
    }

    private static final String TAG = "PRISMUI";
    private static WebView web;
    private static int seq;
    private static final Map<String, Pick> pending = new HashMap<>();

    private Ui() {
    }

    /** Build the substitution arguments a dialog or toast needs, without a checked exception at each call. */
    static JSONObject args(String... kv) {
        JSONObject o = new JSONObject();
        try {
            for (int i = 0; i + 1 < kv.length; i += 2) o.put(kv[i], kv[i + 1]);
        } catch (Throwable t) {
            Log.i(TAG, "could not build the dialog arguments: " + t);
        }
        return o;
    }

    /** Called once, after the WebView exists and before anything can ask for a dialog. */
    static void attach(WebView view) {
        web = view;
    }

    /** A short message. Falls back to a native toast when the page is not there to draw one. */
    static void toast(final Activity act, final String key, final JSONObject args) {
        if (act == null || act.isFinishing()) return;
        if (web == null) {
            nativeToast(act, key);
            return;
        }
        final String js = "(function(){try{if(!(window.__NUI&&window.__NUI.toast))return 'no';"
                + "__NUI.toast(" + JSONObject.quote(key) + "," + (args == null ? "{}" : args.toString()) + ");"
                + "return 'ok';}catch(e){return 'err';}})()";
        web.post(new Runnable() {
            @Override
            public void run() {
                try {
                    web.evaluateJavascript(js, value -> {
                        if (value == null || !value.contains("ok")) nativeToast(act, key);
                    });
                } catch (Throwable t) {
                    Log.i(TAG, "web toast failed, using the native one: " + t);
                    nativeToast(act, key);
                }
            }
        });
    }

    /**
     * A question with a positive and a negative answer. The page draws it; the native dialog is the
     * fallback and it is the same question, so behaviour does not change when the page cannot answer.
     */
    static void dialog(final Activity act, final String titleKey, final String msgKey, final JSONObject args,
                       final String posKey, final String negKey, final Pick pick) {
        if (act == null || act.isFinishing()) return;
        final String id = "nd" + (++seq);
        if (web == null) {
            nativeDialog(act, titleKey, msgKey, args, posKey, negKey, pick);
            return;
        }
        synchronized (pending) { pending.put(id, pick); }
        final String js = "(function(){try{if(!(window.__NUI&&window.__NUI.dialog))return 'no';"
                + "__NUI.dialog({id:" + JSONObject.quote(id)
                + ",title:" + JSONObject.quote(titleKey)
                + ",msg:" + JSONObject.quote(msgKey)
                + ",args:" + (args == null ? "{}" : args.toString())
                + ",pos:" + JSONObject.quote(posKey)
                + ",neg:" + JSONObject.quote(negKey) + "});"
                + "return 'ok';}catch(e){return 'err';}})()";
        web.post(new Runnable() {
            @Override
            public void run() {
                try {
                    web.evaluateJavascript(js, value -> {
                        if (value == null || !value.contains("ok")) {
                            pending.remove(id);
                            nativeDialog(act, titleKey, msgKey, args, posKey, negKey, pick);
                        }
                    });
                } catch (Throwable t) {
                    Log.i(TAG, "web dialog failed, using the native one: " + t);
                    pending.remove(id);
                    nativeDialog(act, titleKey, msgKey, args, posKey, negKey, pick);
                }
            }
        });
    }

    /** From PrismNative.uiResult: the page reports which button was pressed. */
    static void result(String id, int which) {
        Pick p;
        synchronized (pending) {
            p = pending.remove(id);
        }
        if (p != null) p.onPick(which == 1);
    }

    private static void nativeToast(Activity act, String key) {
        int res = res(key);
        if (res != 0) Toast.makeText(act, res, Toast.LENGTH_LONG).show();
    }

    private static void nativeDialog(final Activity act, String titleKey, String msgKey, JSONObject args,
                                     String posKey, String negKey, final Pick pick) {
        int title = res(titleKey);
        int msg = res(msgKey);
        int pos = res(posKey);
        int neg = res(negKey);
        if (title == 0 || msg == 0) return;
        String body;
        try {
            body = act.getString(msg, arg(args, "v"), arg(args, "cur"));
        } catch (Throwable t) {
            body = act.getString(msg);
        }
        AlertDialog.Builder b = new AlertDialog.Builder(act).setTitle(title).setMessage(body);
        if (pos != 0) {
            b.setPositiveButton(pos, new DialogInterface.OnClickListener() {
                @Override
                public void onClick(DialogInterface d, int w) {
                    if (pick != null) pick.onPick(true);
                }
            });
        }
        if (neg != 0) {
            b.setNegativeButton(neg, new DialogInterface.OnClickListener() {
                @Override
                public void onClick(DialogInterface d, int w) {
                    if (pick != null) pick.onPick(false);
                }
            });
        }
        b.show();
    }

    private static String arg(JSONObject args, String key) {
        if (args == null) return "";
        try {
            return args.getString(key);
        } catch (Throwable t) {
            return "";
        }
    }

    /** Dictionary key to the string resource of the same meaning, for the fallback only. */
    private static int res(String key) {
        if (key == null) return 0;
        switch (key) {
            case "ndUpdChecking": return R.string.update_checking;
            case "ndUpdUnreachable": return R.string.update_unreachable;
            case "ndUpdRefused": return R.string.update_refused;
            case "ndUpdCurrent": return R.string.update_current;
            case "ndUpdBadSum": return R.string.update_bad_checksum;
            case "ndUpdVerified": return R.string.update_verified;
            case "ndUpdTitle": return R.string.update_title;
            case "ndUpdMessage": return R.string.update_message;
            case "ndUpdNow": return R.string.update_now;
            case "ndUpdLater": return R.string.update_later;
            case "ndInstTitle": return R.string.install_title;
            case "ndInstExplain": return R.string.install_explain;
            case "ndInstSettings": return R.string.install_open_settings;
            default: return 0;
        }
    }
}
