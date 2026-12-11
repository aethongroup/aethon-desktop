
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

NEW = {
 'Allow access to all files': 'Zugriff auf alle Dateien erlauben',
 'Tidy up home': 'Home aufräumen',
 'Flip through your windows': 'Blättere durch deine Fenster',
 'Pick an app to deal your first card': 'Wähle eine App, um deine erste Karte auszugeben',
 'Pick people from your contacts.': 'Wähle Personen aus deinen Kontakten.',
 'Convert length, mass, volume, speed, data and temperature.': 'Länge, Masse, Volumen, Geschwindigkeit, Daten und Temperatur umrechnen.',
 'In your notes and tasks': 'In deinen Notizen und Aufgaben',
 'Use a full https link to an image.': 'Nutze einen vollständigen https-Link zu einem Bild.',
 'Keep CORTEX running in the background.': 'Lass CORTEX im Hintergrund laufen.',
 'Browse phone storage in Files.': 'Durchsuche den Telefonspeicher in „Dateien“.',
 'Use CORTEX as your phone home screen.': 'Nutze CORTEX als Startbildschirm deines Telefons.',
 'Read your phone notifications in the CORTEX notification pan': 'Lies deine Telefonbenachrichtigungen im CORTEX-Benachrichtigungsfeld.',
 'Choose CORTEX in the Home app screen, then come back.': 'Wähle CORTEX im Home-App-Bildschirm und komm dann zurück.',
 'Opens your messages app.': 'Öffnet deine Nachrichten-App.',
 'Add this secret to your authenticator app:  ': 'Füge dieses Geheimnis deiner Authenticator-App hinzu:  ',
 'No preview for this file type. You can download it.': 'Für diesen Dateityp gibt es keine Vorschau. Du kannst sie herunterladen.',
 'No bookmarks yet. Tap the bookmark button on any page.': 'Noch keine Lesezeichen. Tippe auf einer beliebigen Seite auf die Schaltfläche „Lesezeichen“.',
 'Play your own M3U or JSON playlists.': 'Spiele deine eigenen M3U- oder JSON-Playlists ab.',
 'Pinned to your home screen': 'An deinen Startbildschirm angeheftet',
 'Turn on CORTEX in the Notification access screen, then come ': 'Aktiviere CORTEX im Benachrichtigungszugriff und komm dann zurück.',
 'Create publisher profile': 'Erstelle ein Publisher-Profil',
 'Create read-only access': 'Schreibgeschützten Zugriff erstellen',
 'Create external anchor': 'Externen Anker erstellen',
 'Disable MFA': 'MFA deaktivieren',
 'Verify audit chain': 'Audit-Kette prüfen',
 'Sign in to view sessions.': 'Melde dich an, um Sitzungen zu sehen.',
 'Search apps, worlds, files, notes and tasks.': 'Durchsuche Apps, Welten, Dateien, Notizen und Aufgaben.',
 'Search this device and the Network': 'Durchsuche dieses Gerät und das Netzwerk',
 'Search apps, windows, worlds, or type a cortex:// address ': 'Durchsuche Apps, Fenster, Welten oder gib eine cortex://-Adresse ein',
 'This page is outside CORTEX. For your safety it opens in you': 'Diese Seite liegt außerhalb von CORTEX. Zu deiner Sicherheit wird sie in deinem Browser geöffnet, nicht in der App.',
}
done = 0
miss = []
for k, v in NEW.items():
    if k in d:
        d[k] = v
        done += 1
    else:
        miss.append(k)
open('public/i18n/de.json', 'w').write(json.dumps(d, ensure_ascii=False, separators=(',', ':')).replace('","', '",\n"'))
print('batch 2 converted', done, 'missing keys', miss)
