package com.aethon.omniverse;

import android.app.Notification;
import android.content.pm.PackageManager;
import android.os.Bundle;
import android.service.notification.NotificationListenerService;
import android.service.notification.StatusBarNotification;
import android.util.Log;
import org.json.JSONArray;
import org.json.JSONObject;

public class OmniNotifications extends NotificationListenerService {
    static OmniNotifications inst;
    static MainActivity ui;

    @Override // android.service.notification.NotificationListenerService
    public void onListenerConnected() {
        inst = this;
        fire("connected", "");
    }

    @Override // android.service.notification.NotificationListenerService
    public void onListenerDisconnected() {
        inst = null;
    }

    @Override // android.service.notification.NotificationListenerService
    public void onNotificationPosted(StatusBarNotification statusBarNotification) {
        /* One line per arrival, so the gate can read receipt from adb instead of inferring it from pixels.
           A listener that binds, receives and drops looks exactly like a working one from the outside. */
        Log.i("OMNINOTIF", "received " + statusBarNotification.getKey());
        fire("posted", statusBarNotification.getKey());
    }

    @Override // android.service.notification.NotificationListenerService
    public void onNotificationRemoved(StatusBarNotification statusBarNotification) {
        fire("removed", statusBarNotification.getKey());
    }

    static void fire(String str, String str2) {
        final MainActivity mainActivity = ui;
        if (mainActivity == null || mainActivity.web == null) {
            /* The other silent drop: the listener is bound and the page is not there to take it. */
            Log.i("OMNINOTIF", "dropped " + str + " " + str2 + ": no web view attached");
            return;
        }
        final String str3 = "window.dispatchEvent(new CustomEvent(\u0027omni-notifications\u0027,{detail:{action:\u0027" + str + "\u0027,key:" + JSONObject.quote(str2) + "}}))";
        mainActivity.web.post(new Runnable() {
            @Override // java.lang.Runnable
            public void run() {
                mainActivity.web.evaluateJavascript(str3, null);
            }
        });
    }

    static String list(PackageManager packageManager, String str) {
        JSONArray jSONArray = new JSONArray();
        try {
            OmniNotifications omniNotifications = inst;
            StatusBarNotification[] activeNotifications;
            if (omniNotifications != null && (activeNotifications = omniNotifications.getActiveNotifications()) != null) {
                for (StatusBarNotification statusBarNotification : activeNotifications) {
                    if (statusBarNotification.getPackageName().equals(str)) {
                        continue;
                    }
                    Notification notification = statusBarNotification.getNotification();
                    Bundle bundle = notification.extras;
                    JSONObject jSONObject = new JSONObject();
                    jSONObject.put("key", statusBarNotification.getKey());
                    jSONObject.put("package", statusBarNotification.getPackageName());
                    String packageName = statusBarNotification.getPackageName();
                    try {
                        packageName = String.valueOf(packageManager.getApplicationLabel(packageManager.getApplicationInfo(statusBarNotification.getPackageName(), 0)));
                    } catch (Exception e2) {
                    }
                    jSONObject.put("app", packageName);
                    CharSequence charSequence = bundle.getCharSequence("android.title");
                    CharSequence charSequence2 = bundle.getCharSequence("android.bigText");
                    if (charSequence2 == null) {
                        charSequence2 = bundle.getCharSequence("android.text");
                    }
                    String str2 = "";
                    jSONObject.put("title", charSequence == null ? "" : charSequence.toString());
                    if (charSequence2 != null) {
                        str2 = charSequence2.toString();
                    }
                    jSONObject.put("text", str2);
                    jSONObject.put("time", statusBarNotification.getPostTime());
                    jSONObject.put("ongoing", statusBarNotification.isOngoing());
                    jSONObject.put("clearable", statusBarNotification.isClearable());
                    jSONObject.put("hasIntent", notification.contentIntent != null);
                    jSONArray.put(jSONObject);
                }
            }
        } catch (Exception e) {
        }
        return jSONArray.toString();
    }

    static boolean open(String str) {
        try {
            OmniNotifications omniNotifications = inst;
            if (omniNotifications == null) {
                return false;
            }
            for (StatusBarNotification statusBarNotification : omniNotifications.getActiveNotifications()) {
                if (statusBarNotification.getKey().equals(str) && statusBarNotification.getNotification().contentIntent != null) {
                    statusBarNotification.getNotification().contentIntent.send();
                    if ((statusBarNotification.getNotification().flags & 16) != 0) {
                        inst.cancelNotification(str);
                        return true;
                    }
                    return true;
                }
            }
            return false;
        } catch (Exception e) {
            return false;
        }
    }

    static boolean dismiss(String str) {
        try {
            OmniNotifications omniNotifications = inst;
            if (omniNotifications == null) {
                return false;
            }
            omniNotifications.cancelNotification(str);
            return true;
        } catch (Exception e) {
            return false;
        }
    }

    static boolean dismissAll() {
        try {
            OmniNotifications omniNotifications = inst;
            if (omniNotifications == null) {
                return false;
            }
            omniNotifications.cancelAllNotifications();
            return true;
        } catch (Exception e) {
            return false;
        }
    }
}
