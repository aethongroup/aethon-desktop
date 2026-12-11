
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
 'Quick Builder: pick a template and get a shareable cortex:// address. Saved on this device in this build.':
   'Quick Builder: Wähle eine Vorlage und erhalte eine teilbare cortex://-Adresse. In diesem Build auf diesem Gerät gespeichert.',
 'This file was created by CORTEX as a sample. You can edit it, rename it, or delete it.':
   'Diese Datei wurde von CORTEX als Beispiel erstellt. Du kannst sie bearbeiten, umbenennen oder löschen.',
 'Type at least two letters to search apps, worlds, files, notes and tasks.':
   'Tippe mindestens zwei Buchstaben ein, um nach Apps, Welten, Dateien, Notizen und Aufgaben zu suchen.',
 'Read your phone notifications in the CORTEX notification panel.':
   'Lies deine Telefonbenachrichtigungen im CORTEX-Benachrichtigungsfeld.',
 'Add this secret to your authenticator app:':
   'Füge dieses Geheimnis deiner Authenticator-App hinzu:',
 'Turn on CORTEX in the Notification access screen, then come back.':
   'Aktiviere CORTEX im Bildschirm für Benachrichtigungszugriff und komm dann zurück.',
 'Search apps, windows, worlds, or type a cortex:// address':
   'Durchsuche Apps, Fenster, Welten oder gib eine cortex://-Adresse ein',
 'This page is outside CORTEX. For your safety it opens in your browser, not inside the app.':
   'Diese Seite liegt außerhalb von CORTEX. Zu deiner Sicherheit öffnet sie sich in deinem Browser, nicht in der App.',
 'Welcome to CORTEX. This is a sample note: tap Edit to change it, Pin to keep it on top, or Delete to remove it.':
   'Willkommen bei CORTEX. Dies ist eine Beispielnotiz: Tippe auf „Bearbeiten“, um sie zu ändern, auf „Anheften“, um sie oben zu halten, oder auf „Löschen“, um sie zu entfernen.',
 'Tap the box to finish this sample task':
   'Tippe auf das Kästchen, um diese Beispielaufgabe abzuschließen',
}
done = 0
miss = []
for k, v in NEW.items():
    if k in d:
        d[k] = v
        done += 1
    else:
        miss.append(k[:40])
open('public/i18n/de.json', 'w').write(json.dumps(d, ensure_ascii=False, separators=(',', ':')).replace('","', '",\n"'))
print('batch 3 converted', done, 'missing', miss)
