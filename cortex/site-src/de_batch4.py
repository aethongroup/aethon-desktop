
# A cp1252 stdout raises UnicodeEncodeError on the Arabic paths and names these tools print, after the
# work is done and before the record is written. Importing the shared guard keeps the run alive and the
# log readable; tools/ci/lint-utf8-stdout.py fails a new tool that prints non-ASCII text without it.
import sys as _sys
for _stream in (_sys.stdout, _sys.stderr):
    try:
        _stream.reconfigure(encoding='utf-8', errors='backslashreplace')
    except Exception:
        pass
import sys
import json
d = json.load(open('public/i18n/de.json'))
M = {
"Ziehen Sie, um sich umzusehen. Benutze die Pfeile oder WASD, um zu gehen. Betreten Sie ein Portal, um seine Welt zu öffnen. ":
"Zieh, um dich umzusehen. Benutze die Pfeile oder WASD, um zu gehen. Betritt ein Portal, um seine Welt zu öffnen. ",
"Dies ist ein früher Web-Build (PWA). Es läuft vollständig auf Ihrem Gerät: keine Serverkonten, keine Cloud-Synchronisierung, keine Zahlungen. Alles, was mit DEMO oder LOCAL gekennzeichnet ist, ist kein Live-Netzwerkdienst. ":
"Dies ist ein früher Web-Build (PWA). Er läuft vollständig auf deinem Gerät: keine Serverkonten, keine Cloud-Synchronisierung, keine Zahlungen. Alles, was mit DEMO oder LOCAL gekennzeichnet ist, ist kein Live-Netzwerkdienst. ",
"Ziehen Sie, um sich umzusehen. Benutze die Pfeile oder WASD, um zu gehen. Betreten Sie ein Portal, um zu reisen.":
"Zieh, um dich umzusehen. Benutze die Pfeile oder WASD, um zu gehen. Betritt ein Portal, um zu reisen.",
"Diese Seite liegt außerhalb von CORTEX. Einige Websites weigern sich, innerhalb eines Frames zu öffnen; Wenn die Seite unten leer bleibt, öffnen Sie sie extern.":
"Diese Seite liegt außerhalb von CORTEX. Einige Websites weigern sich, in einem Frame zu öffnen; wenn die Seite unten leer bleibt, öffne sie extern.",
"Ein privater Raum für Ihr Team.":"Ein privater Raum für dein Team.",
"Erstellen und verwalten Sie Räume, Geschäfte, Apps und Welten.":"Erstelle und verwalte Räume, Geschäfte, Apps und Welten.",
"Dieser frühe Build läuft vollständig auf Ihrem Gerät. Die Cloud-Synchronisierung ist noch nicht verbunden.":
"Dieser frühe Build läuft vollständig auf deinem Gerät. Die Cloud-Synchronisierung ist noch nicht verbunden.",
"Erstellen Sie es in Visual Studio":"Erstelle es in Visual Studio",
"Bearbeiten Sie in Visual Studio":"Bearbeite es in Visual Studio",
"Tippen Sie auf ein Werkzeug und dann auf das Raster, um es zu platzieren. Es wird in der 3D-Szene Ihres Raums angezeigt. Auf diesem Gerät gespeichert.":
"Tippe auf ein Werkzeug und dann auf das Raster, um es zu platzieren. Es erscheint in der 3D-Szene deines Raums. Auf diesem Gerät gespeichert.",
"Identitäten sind in diesem Build lokal; Hier wird nur Ihre eigene Adresse aufgelöst.":
"Identitäten sind in diesem Build lokal; hier wird nur deine eigene Adresse aufgelöst.",
"Noch keine veröffentlichten Welten. Schaffen Sie eine Identität und einen Raum, um der Erste zu sein.":
"Noch keine veröffentlichten Welten. Erstelle eine Identität und einen Raum, um der Erste zu sein.",
"Dieses Handle ist im Netzwerk registriert; Ihre Identität bleibt lokal.":
"Dieses Handle ist im Netzwerk registriert; deine Identität bleibt lokal.",
"CORTEX ist ein Web-Betriebssystem, das in Ihrem Browser ausgeführt wird, kein natives Betriebssystem.":
"CORTEX ist ein Web-Betriebssystem, das in deinem Browser läuft, kein natives Betriebssystem.",
"Telefon-Apps werden hier angezeigt, wenn CORTEX als Android-App ausgeführt wird und als Ihre Home-App festgelegt ist.":
"Telefon-Apps erscheinen hier, wenn CORTEX als Android-App läuft und als deine Home-App festgelegt ist.",
"Öffnet die Android-Einstellungen, sodass Sie CORTEX als Home-App auswählen können.":
"Öffnet die Android-Einstellungen, sodass du CORTEX als Home-App auswählen kannst.",
"Legen Sie CORTEX als Standard-Home-App fest":"Lege CORTEX als Standard-Home-App fest",
"Um Ihren Telefonspeicher zu durchsuchen, benötigt CORTEX die Android-Zugriffsberechtigung „Alle Dateien“. Sie gewähren es in den Android-Einstellungen und können es dort jederzeit entfernen.":
"Um deinen Telefonspeicher zu durchsuchen, braucht CORTEX die Android-Berechtigung „Alle Dateien“. Du erteilst sie in den Android-Einstellungen und kannst sie dort jederzeit entfernen.",
"Drücken Sie lange auf eine Telefon-App und wählen Sie „Zur Startseite hinzufügen“. Halten Sie es dann gedrückt und ziehen Sie, um es neu anzuordnen.":
"Drücke lange auf eine Telefon-App und wähle „Zur Startseite hinzufügen“. Halte sie dann gedrückt und zieh, um sie neu anzuordnen.",
"Wenn der Zugriff auf Android 13 oder neuer ausgegraut ist: Öffnen Sie die CORTEX-App-Info, tippen Sie auf die drei Punkte und dann auf Eingeschränkte Einstellungen zulassen.":
"Wenn der Zugriff auf Android 13 oder neuer ausgegraut ist: Öffne die CORTEX-App-Info, tippe auf die drei Punkte und dann auf Eingeschränkte Einstellungen zulassen.",
"Zeigen Sie hier Ihre Telefonbenachrichtigungen an, indem Sie den Benachrichtigungszugriff zulassen.":
"Zeige hier deine Telefonbenachrichtigungen an, indem du den Benachrichtigungszugriff zulässt.",
"Dieser Link konnte nicht geladen werden (blockiert oder offline). Importieren Sie stattdessen die Datei.":
"Dieser Link konnte nicht geladen werden (blockiert oder offline). Importiere stattdessen die Datei.",
"Der Stream ist fehlgeschlagen. Drücken Sie Weiter.":"Der Stream ist fehlgeschlagen. Drücke Weiter.",
"Ziehen Sie den Hintergrund zum Schwenken. Strg + Rad zoomt. Halten Sie die Kugel gedrückt und bewegen Sie sie in Richtung einer App.":
"Zieh den Hintergrund zum Schwenken. Strg + Rad zoomt. Halte die Kugel gedrückt und bewege sie in Richtung einer App.",
"Öffnen Sie eine App in der Leiste unten. Verwenden Sie Alt + Links und Rechts oder tippen Sie auf ein Seitenfenster, um es umzudrehen.":
"Öffne eine App in der Leiste unten. Nutze Alt + Links und Rechts oder tippe auf ein Seitenfenster, um zu wechseln.",
"Öffnen Sie Apps über das linke Dock. Sie teilen den Bildschirm automatisch. Doppelklicken Sie auf einen Titel, um ihn zur Hauptkachel zu machen.":
"Öffne Apps über das linke Dock. Sie teilen den Bildschirm automatisch. Doppelklicke auf einen Titel, um ihn zur Hauptkachel zu machen.",
"Dieser Link konnte nicht als Bild geladen werden. Laden Sie das Bild herunter und verwenden Sie stattdessen „Fotos hinzufügen“.":
"Dieser Link konnte nicht als Bild geladen werden. Lade das Bild herunter und nutze stattdessen „Fotos hinzufügen“.",
"Erlauben Sie den Zugriff, um alle Dateien für CORTEX zu verwalten, und kehren Sie dann zurück.":
"Erlaube den Zugriff, um alle Dateien für CORTEX zu verwalten, und komm dann zurück.",
"Blocked. Öffnen Sie die Website- oder App-Einstellungen und lassen Sie Benachrichtigungen zu. Tippen Sie dann auf „Wiederholen“.":
"Blockiert. Öffne die Website- oder App-Einstellungen und erlaube Benachrichtigungen. Tippe dann auf „Wiederholen“.",
"Blockiert. Öffnen Sie die Website- oder App-Einstellungen, lassen Sie es zu und tippen Sie dann auf „Wiederholen“.":
"Blockiert. Öffne die Website- oder App-Einstellungen, erlaube es und tippe dann auf „Wiederholen“.",
"Globale Identität und Präsenz erreichen Sie mit Network.":"Globale Identität und Präsenz bekommst du mit Network.",
"Installieren Sie integrierte Apps auf Ihrem Zuhause. Frei; Auf diesem Gerät läuft alles.":
"Installiere integrierte Apps auf deinem Home. Kostenlos; alles läuft auf diesem Gerät.",
"Der Fernseher spielt Ihre eigene Playlist (M3U, M3U8 oder JSON). CORTEX stellt keine Kanäle zur Verfügung. Importieren Sie eine Datei, fügen Sie einen Link ein oder fügen Sie den Text der Wiedergabeliste ein.":
"Der Fernseher spielt deine eigene Playlist (M3U, M3U8 oder JSON). CORTEX stellt keine Kanäle bereit. Importiere eine Datei, füge einen Link ein oder füge den Text der Wiedergabeliste ein.",
"Das cortex://-Netzwerk ist live: Welten, die Menschen veröffentlichen, erscheinen im freigegebenen Verzeichnis. Ihre Veröffentlichung erfolgt automatisch, sobald Sie eine Identität erstellt haben.":
"Das cortex://-Netzwerk ist live: Welten, die Menschen veröffentlichen, erscheinen im geteilten Verzeichnis. Deine Welt wird automatisch veröffentlicht, sobald du eine Identität erstellt hast.",
"Dieser frühe Build läuft auf Ihrem Gerät; published spaces also appear in the shared Network directory.":
"Dieser frühe Build läuft auf deinem Gerät; veröffentlichte Räume erscheinen auch im geteilten Network-Verzeichnis.",
"Dies ist ein früher Web-Build (PWA). Es läuft auf Ihrem Gerät; spaces you publish also sync to the early Network directory. Keine Zahlungen. Anything marked DEMO or LOCAL is not a live network service.":
"Dies ist ein früher Web-Build (PWA). Er läuft auf deinem Gerät; Räume, die du veröffentlichst, werden auch mit dem frühen Network-Verzeichnis synchronisiert. Keine Zahlungen. Alles, was mit DEMO oder LOCAL gekennzeichnet ist, ist kein Live-Netzwerkdienst.",
}
n = 0
miss = []
for k, v in list(d.items()):
    if v in M:
        d[k] = M.pop(v)
        n += 1
open('public/i18n/de.json', 'w').write(json.dumps(d, ensure_ascii=False, separators=(',', ':')).replace('","', '",\n"'))
print('batch 4 converted', n, 'unmatched', len(M))
for k in M: print('  leftover:', k[:60])
