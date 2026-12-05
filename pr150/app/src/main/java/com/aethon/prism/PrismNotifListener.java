package com.aethon.prism;

import android.service.notification.NotificationListenerService;

/** Declared so "Notification access" can be granted in system settings. PRISM does not read notifications. */
public class PrismNotifListener extends NotificationListenerService {}
