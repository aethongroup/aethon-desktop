package dev.aethongroup.forge;

import android.service.notification.NotificationListenerService;

/** Exists so the phone shows FORGE on the real "Notification access" screen and the user can flip it there. FORGE does not read notifications. */
public class NlsService extends NotificationListenerService { }
