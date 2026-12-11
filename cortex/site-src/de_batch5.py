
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
"Ziehen Sie, um sich umzusehen. Benutze die Pfeile oder WASD, um zu gehen. Betreten Sie ein Portal, um seine Welt zu öffnen.":
"Zieh, um dich umzusehen. Benutze die Pfeile oder WASD, um zu gehen. Betritt ein Portal, um seine Welt zu öffnen.",
"Dies ist ein früher Web-Build (PWA). Es läuft vollständig auf Ihrem Gerät: keine Serverkonten, keine Cloud-Synchronisierung, keine Zahlungen. Alles, was mit DEMO oder LOCAL gekennzeichnet ist, ist kein Live-Netzwerkdienst.":
"Dies ist ein früher Web-Build (PWA). Er läuft vollständig auf deinem Gerät: keine Serverkonten, keine Cloud-Synchronisierung, keine Zahlungen. Alles, was mit DEMO oder LOCAL gekennzeichnet ist, ist kein Live-Netzwerkdienst.",
"Öffne Apps über das linke Dock. Sie teilen den Bildschirm automatisch. Doppelklicke auf einen Titel, um ihn zur Hauptkachel zu machen.":
"Öffne Apps über das linke Dock. Die Fenster teilen den Bildschirm automatisch. Doppelklicke auf einen Titel, um ihn zur Hauptkachel zu machen.",
"Wähle Fotos aus der Galerie des Telefons. Sie bleiben auf diesem Gerät. Tippe auf ein Foto, um es anzupassen und den Ort der Verwendung zu wählen.":
"Wähle Fotos aus der Galerie des Telefons. Die Bilder bleiben auf diesem Gerät. Tippe auf ein Foto, um es anzupassen und den Ort der Verwendung zu wählen.",
"Diese Apps wurden vom Startbildschirm entfernt. Sie sind immer noch in der App-Liste und in der Suche.":
"Diese Apps wurden vom Startbildschirm entfernt. Sie stehen weiterhin in der App-Liste und in der Suche.",
"Erstellen Sie zunächst ein Projekt im Developer Studio.":"Erstelle zuerst ein Projekt im Developer Studio.",
"Erstellen und verwalten Sie CORTEX-App-Manifeste und Starterprojekte. Die Projektquelle wird von diesem Build nicht ausgeführt.":
"Erstelle und verwalte CORTEX-App-Manifeste und Starterprojekte. Der Projektquelltext wird von diesem Build nicht ausgeführt.",
"Verwalten Sie Paketdatensätze, Versionen und Rollback-Verlauf":"Verwalte Paketdatensätze, Versionen und Rollback-Verlauf",
"Wiederholen Sie Aufgaben in der Warteschlange":"Wiederhole Aufgaben in der Warteschlange",
"Führen Sie Entwickler-HTML in einem isolierten Iframe mit undurchsichtigem Ursprung aus. Skripte werden durch CSP eingeschränkt; Der Hostzugriff ist auf die CORTEX-Brücke beschränkt.":
"Führe Entwickler-HTML in einem isolierten Iframe mit undurchsichtigem Ursprung aus. Skripte sind durch CSP eingeschränkt; der Hostzugriff ist auf die CORTEX-Brücke beschränkt.",
"Fügen Sie dieses Geheimnis Ihrer Authentifizierungs-App hinzu:":"Füge dieses Geheimnis deiner Authenticator-App hinzu:",
"Zwischenablage nicht verfügbar; Wählen Sie das Token manuell aus und kopieren Sie es.":
"Zwischenablage nicht verfügbar; wähle das Token manuell aus und kopiere es.",
"Stellen Sie eine Verbindung zu einer separat bereitgestellten CORTEX-kompatiblen API her. Im Lieferumfang dieses Clients ist kein Cloud-Server enthalten.":
"Verbinde dich mit einer separat bereitgestellten CORTEX-kompatiblen API. In diesem Client ist kein Cloud-Server enthalten.",
"Erstellen Sie eine Freigabe, um ein einmaliges Token zu generieren.":"Erstelle eine Freigabe, um ein einmaliges Token zu erzeugen.",
"Erstellen Sie eine zeitlich begrenzte, schreibgeschützte Freigabe eines verifizierten signierten Berichts. Der Auditor öffnet sich":
"Erstelle eine zeitlich begrenzte, schreibgeschützte Freigabe eines verifizierten signierten Berichts. Der Auditor öffnet",
"Anmeldeinformationen werden nicht gespeichert. Verwenden Sie HTTPS in der Produktion. Ausnahmen für lokale Endpunkte sind auf die Localhost-Entwicklung beschränkt.":
"Anmeldedaten werden nicht gespeichert. Nutze HTTPS in der Produktion. Ausnahmen für lokale Endpunkte gelten nur für die Localhost-Entwicklung.",
"Erstellen Sie einen signierten Prüfbericht":"Erstelle einen signierten Prüfbericht",
"Laden Sie die Kontorichtlinie, um zu beginnen.":"Lade die Kontorichtlinie, um zu beginnen.",
"Neues Gerät erkannt und registriert. Überprüfen Sie Ihre aktiven Sitzungen.":
"Neues Gerät erkannt und registriert. Prüfe deine aktiven Sitzungen.",
"Schützen Sie die Anmeldung mit einem zeitbasierten Code einer Authentifizierungs-App. Konfigurieren Sie das Worker-Geheimnis MFA_ENCRYPTION_KEY, bevor Sie diese Funktion aktivieren.":
"Schütze die Anmeldung mit einem zeitbasierten Code aus einer Authenticator-App. Konfiguriere das Worker-Geheimnis MFA_ENCRYPTION_KEY, bevor du diese Funktion aktivierst.",
"Stellen Sie eine Beispielmetadatenänderung in die Warteschlange, um die Integration zu validieren, und synchronisieren Sie dann akzeptierte Änderungen.":
"Stelle eine Beispiel-Metadatenänderung in die Warteschlange, um die Integration zu prüfen, und synchronisiere dann akzeptierte Änderungen.",
"Registrieren Sie diese Browserinstallation, aktualisieren Sie die zuletzt angezeigte Zeit und widerrufen Sie Geräte in Ihrem Konto.":
"Registriere diese Browserinstallation, aktualisiere die zuletzt gesehene Zeit und widerrufe Geräte in deinem Konto.",
"Überprüfen Sie angemeldete Sitzungen und entziehen Sie den Zugriff für eine bestimmte Sitzung.":
"Prüfe angemeldete Sitzungen und entziehe den Zugriff für eine bestimmte Sitzung.",
"Melden Sie sich an, um die Sicherheitsrichtlinien für Ihr Konto zu verwalten.":
"Melde dich an, um die Sicherheitsrichtlinie für dein Konto zu verwalten.",
"Melden Sie sich an, um Sicherheitsgenehmigungen zu verwalten.":"Melde dich an, um Sicherheitsfreigaben zu verwalten.",
"Melden Sie sich an, um die Zwei-Faktor-Authentifizierung zu verwalten.":
"Melde dich an, um die Zwei-Faktor-Authentifizierung zu verwalten.",
"Melden Sie sich an, um die Kontosicherheit anzuzeigen.":"Melde dich an, um die Kontosicherheit zu sehen.",
"Melden Sie sich an, um registrierte Geräte anzuzeigen.":"Melde dich an, um registrierte Geräte zu sehen.",
"Melden Sie sich an, um Reaktionssimulationen anzuzeigen.":"Melde dich an, um Reaktionssimulationen zu sehen.",
"Melden Sie sich an, um Sicherheitsaktivitäten anzuzeigen.":"Melde dich an, um Sicherheitsaktivitäten zu sehen.",
"Melden Sie sich an, um Sicherheitswarnungen anzuzeigen.":"Melde dich an, um Sicherheitswarnungen zu sehen.",
"Verwenden Sie Ihr aktuelles Passwort und wählen Sie ein neues Passwort mit mindestens 12 Zeichen. Andere aktive Sitzungen werden widerrufen.":
"Gib dein aktuelles Passwort ein und wähle ein neues mit mindestens 12 Zeichen. Andere aktive Sitzungen werden abgemeldet.",
"Überprüfen Sie die kryptografische Kette auf neue Prüfereignisse und exportieren Sie Ihre kontobezogenen Prüfdatensätze.":
"Prüfe die kryptografische Kette auf neue Prüfereignisse und exportiere deine kontobezogenen Prüfdatensätze.",
"In diesem Browser gespeichert. Melden Sie sich über die Cloud-App an, um dieses Gerät mit Ihrem eigenen CORTEX-Server zu synchronisieren.":
"In diesem Browser gespeichert. Melde dich über die Cloud-App an, um dieses Gerät mit deinem eigenen CORTEX-Server zu synchronisieren.",
"; Senden Sie den geheimen Token separat über einen sicheren Kanal.":"; sende den geheimen Token separat über einen sicheren Kanal.",
"Konfigurieren Sie kontobezogene Erkennungsregeln. Der Erzwingungsmodus ist für zukünftige Reaktionsaktionen reserviert. Die aktuellen Regeln überwachen und alarmieren nur.":
"Konfiguriere kontobezogene Erkennungsregeln. Der Erzwingungsmodus ist für künftige Reaktionsaktionen reserviert. Die aktuellen Regeln überwachen nur und melden.",
"Freigabe erstellt. Kopieren Sie dieses Token jetzt; es wird nicht mehr angezeigt.":
"Freigabe erstellt. Kopiere dieses Token jetzt; es wird nicht mehr angezeigt.",
"Fügen Sie über den Browser eine Site zum Startbildschirm hinzu":"Füge über den Browser eine Seite zum Startbildschirm hinzu",
"Erstellen Sie einen Bereich anhand einer Vorlage und erhalten Sie eine gemeinsam nutzbare Adresse.":
"Erstelle einen Bereich aus einer Vorlage und erhalte eine teilbare Adresse.",
"Führen Sie Entwickler-HTML in einer isolierten Sandbox aus und verwalten Sie Sitzungen.":
"Führe Entwickler-HTML in einer isolierten Sandbox aus und verwalte Sitzungen.",
"Diese werden mit CORTEX geliefert und bleiben auf dem Gerät. Sie können nicht entfernt werden.":
"Diese Apps kommen mit CORTEX und bleiben auf dem Gerät. Sie lassen sich nicht entfernen.",
"MFA aktiviert. Speichern Sie jetzt diese 10 einmaligen Wiederherstellungscodes. Sie werden nicht erneut angezeigt:":
"MFA aktiviert. Speichere jetzt diese 10 einmaligen Wiederherstellungscodes. Sie werden nicht erneut angezeigt:",
"Neue Wiederherstellungscodes. Alle bisherigen Codes sind nun ungültig; Speichern Sie diese Codes, da sie nicht erneut angezeigt werden:":
"Neue Wiederherstellungscodes. Alle bisherigen Codes sind jetzt ungültig; speichere diese Codes, denn sie werden nicht erneut angezeigt:",
"Gefiltert nach Ihrer Suche":"Gefiltert nach deiner Suche",
"Laden Sie die APK von der DATUM-Release-Seite herunter. Android fordert Sie möglicherweise beim ersten Mal auf, Installationen von dieser Quelle zuzulassen.":
"Lade die APK von der DATUM-Release-Seite herunter. Android fragt dich beim ersten Mal, ob Installationen aus dieser Quelle erlaubt werden sollen.",
"Derselbe CORTEX auf Ihrem Telefon wie eine installierte App. Signierter Release-Build, auf einem Emulator überprüft; Es wird über ältere CORTEX-Android-Builds installiert, da die Paket-ID und der Signaturschlüssel gleich bleiben.":
"Derselbe CORTEX auf deinem Telefon, als installierte App. Signierter Release-Build, auf einem Emulator geprüft; er installiert sich über ältere CORTEX-Android-Builds, weil Paket-ID und Signaturschlüssel gleich bleiben.",
"Dieser Bildschirm gehört Ihnen. Alles, was Sie öffnen, bleibt auf diesem Gerät.":
"Dieser Bildschirm gehört dir. Alles, was du öffnest, bleibt auf diesem Gerät.",
}
n = 0
for k, v in list(d.items()):
    s = v.strip()
    if s in M:
        trail = v[len(v.rstrip()):]
        d[k] = M.pop(s) + trail
        n += 1
open('public/i18n/de.json', 'w').write(json.dumps(d, ensure_ascii=False, separators=(',', ':')).replace('","', '",\n"'))
print('batch 5 converted', n, 'unmatched', len(M))
for k in M: print('  leftover:', k[:70])
