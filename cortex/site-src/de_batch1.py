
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
 'Create a space': 'Raum erstellen',
 'Create another': 'Noch einen erstellen',
 'Enter the 3D World': '3D-Welt betreten',
 'Name your space': 'Benenne deinen Raum',
 'Search everything on this device': 'Durchsuche alles auf diesem Gerät',
 'Write here': 'Hier schreiben',
 'Your spaces': 'Deine Räume',
 'Open apps': 'Apps öffnen',
 'Open CORTEX ID': 'CORTEX ID öffnen',
 'Search the web for': 'Im Netz suchen nach',
 'Switch to': 'Wechseln zu',
 'Check updates': 'Updates prüfen',
 'Clear event history': 'Ereignisverlauf löschen',
 'Apply filters': 'Filter anwenden',
 'Rate 5 ★': 'Mit 5 ★ bewerten',
 'Register this device': 'Dieses Gerät registrieren',
 'Stop current app': 'Aktuelle App stoppen',
 'Prune old processes': 'Alte Prozesse bereinigen',
 'Start here': 'Hier starten',
 'Enter CORTEX': 'CORTEX betreten',
 'Update CORTEX': 'CORTEX aktualisieren',
 'Add your channels': 'Füge deine Kanäle hinzu',
 'Paste the playlist text': 'Füge den Text der Wiedergabeliste ein',
 'Pick from gallery': 'Aus der Galerie wählen',
 'Your work is saved on this device.': 'Deine Arbeit wird auf diesem Gerät gespeichert.',
 'Your files, kept on this device.': 'Deine Dateien, auf diesem Gerät gespeichert.',
 'Your cortex:// identity and profile.': 'Deine cortex://-Identität und dein Profil.',
 'Your browser can install CORTEX to the home screen.': 'Dein Browser kann CORTEX auf dem Startbildschirm installieren.',
 'Your handle now resolves on the Network.': 'Dein Handle wird jetzt im Netzwerk aufgelöst.',
 'Your space was removed from the shared directory.': 'Dein Space wurde aus dem freigegebenen Verzeichnis entfernt.',
 'Your space is listed in the shared Network directory.': 'Dein Space steht im freigegebenen Netzwerkverzeichnis.',
 'Create your CORTEX identity': 'Erstelle deine CORTEX-Identität',
 'Handle (your cortex:// address)': 'Handle (deine cortex://-Adresse)',
 'Apps you open appear here.': 'Apps, die du öffnest, erscheinen hier.',
 'Apps you can install': 'Apps, die du installieren kannst',
 'No cities. Tap Add city.': 'Keine Städte. Tippe auf Stadt hinzufügen.',
 'Tap the box to finish this sample task': 'Tippe auf das Kästchen, um diese Beispielaufgabe abzuschließen',
 'Open Settings and pick your language': 'Öffne die Einstellungen und wähle deine Sprache',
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
print('converted', done, 'missing keys', miss)
