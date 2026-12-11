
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
d = json.load(open('public/i18n/nl.json'))
M = {
"Geef uw ruimte een naam":"Geef je ruimte een naam",
"Dit is een vroege webbuild (PWA). Het draait volledig op uw apparaat: geen serveraccounts, geen cloudsynchronisatie, geen betalingen. Alles gemarkeerd met DEMO of LOCAL is geen live netwerkdienst.":
"Dit is een vroege webbuild (PWA). Hij draait volledig op je apparaat: geen serveraccounts, geen cloudsynchronisatie, geen betalingen. Alles gemarkeerd met DEMO of LOCAL is geen live netwerkdienst.",
"Een privéruimte voor uw team.":"Een privéruimte voor je team.",
"Deze vroege build draait volledig op uw apparaat. Cloudsynchronisatie is nog niet verbonden.":
"Deze vroege build draait volledig op je apparaat. Cloudsynchronisatie is nog niet verbonden.",
"Tik op een gereedschap en tik vervolgens op het raster om het te plaatsen. Het verschijnt in de 3D-scène van uw ruimte. Opgeslagen op dit apparaat.":
"Tik op een gereedschap en tik dan op het raster om het te plaatsen. Het verschijnt in de 3D-scène van je ruimte. Opgeslagen op dit apparaat.",
"Identiteiten zijn lokaal in deze build; alleen uw eigen adres komt hier voor.":
"Identiteiten zijn lokaal in deze build; alleen je eigen adres komt hier voor.",
"Uw ruimte is verwijderd uit de gedeelde map.":"Je ruimte is verwijderd uit de gedeelde map.",
"u geleden":"uur geleden",
"Uw browser kan CORTEX op het startscherm installeren.":"Je browser kan CORTEX op het startscherm installeren.",
"De bureaubladmodus heeft beweegbare vensters, een Start-menu en sneltoetsen. De telefoonmodus heeft apps op volledig scherm en een app-switcher. CORTEX is een webbesturingssysteem in uw browser, geen native besturingssysteem.":
"De bureaubladmodus heeft beweegbare vensters, een Start-menu en sneltoetsen. De telefoonmodus heeft apps op volledig scherm en een app-switcher. CORTEX is een webbesturingssysteem in je browser, geen native besturingssysteem.",
"CORTEX is een webbesturingssysteem dat in uw browser draait, en niet in een native besturingssysteem.":
"CORTEX is een webbesturingssysteem dat in je browser draait, niet in een native besturingssysteem.",
"Telefoon-apps verschijnen hier wanneer CORTEX als Android-app draait en is ingesteld als uw thuis-app.":
"Telefoon-apps verschijnen hier wanneer CORTEX als Android-app draait en als je thuis-app is ingesteld.",
"Opent de Android-instellingen, zodat u CORTEX als thuisapp kunt kiezen.":
"Opent de Android-instellingen, zodat je CORTEX als thuisapp kunt kiezen.",
"Om door uw telefoonopslag te bladeren, heeft CORTEX de Android-machtiging voor toegang tot alle bestanden nodig. U verleent het in de Android-instellingen en u kunt het daar op elk gewenst moment verwijderen.":
"Om door je telefoonopslag te bladeren, heeft CORTEX de Android-machtiging voor toegang tot alle bestanden nodig. Je verleent die in de Android-instellingen en je kunt die daar op elk moment intrekken.",
"Toon hier uw telefoonmeldingen door toegang tot meldingen toe te staan.":
"Toon hier je telefoonmeldingen door toegang tot meldingen toe te staan.",
"Het uiterlijk van het paneel dat verschijnt wanneer u het volume wijzigt. Het volgt de stijl van het startscherm.":
"Het uiterlijk van het paneel dat verschijnt wanneer je het volume wijzigt. Het volgt de stijl van het startscherm.",
"Apps die u opent, verschijnen hier.":"Apps die je opent, verschijnen hier.",
"Kies hoe uw telefoonapps op het startscherm zijn gerangschikt.":"Kies hoe je telefoonapps op het startscherm zijn gerangschikt.",
"Voeg uw kanalen toe":"Voeg je kanalen toe",
"Blader door uw ramen":"Blader door je vensters",
"Kies een app om uw eerste kaart uit te delen":"Kies een app om je eerste kaart uit te delen",
"Vastgezette sites verschijnen als pictogrammen op uw startscherm. CORTEX kan de pinnen of bladwijzers in Chrome, Firefox of andere browsers niet lezen. Exporteer uw bladwijzers vanuit die browser en importeer het bestand hier, plak koppelingen of voeg een site toe op adres.":
"Vastgezette sites verschijnen als pictogrammen op je startscherm. CORTEX kan de pins of bladwijzers in Chrome, Firefox of andere browsers niet lezen. Exporteer je bladwijzers uit die browser en importeer het bestand hier, plak koppelingen of voeg een site toe via het adres.",
"Blader door uw apps omhoog en omlaag, of veeg zijwaarts tussen pagina's.":
"Blader omhoog en omlaag door je apps, of veeg zijwaarts tussen pagina's.",
"Vastgezet op uw startscherm":"Vastgezet op je startscherm",
"Kies foto's uit uw telefoongalerij. Ze blijven op dit apparaat. Tik op een foto om deze aan te passen en kies waar u deze wilt gebruiken.":
"Kies foto's uit je telefoongalerij. Ze blijven op dit apparaat. Tik op een foto om die aan te passen en kies waar je die wilt gebruiken.",
"Deze pagina bevindt zich buiten CORTEX. Voor uw veiligheid wordt deze in uw browser geopend, niet in de app.":
"Deze pagina ligt buiten CORTEX. Voor je veiligheid opent die in je browser, niet in de app.",
"In uw notities en taken":"In je notities en taken",
"Lees uw telefoonmeldingen in het CORTEX-meldingenpaneel.":"Lees je telefoonmeldingen in het CORTEX-meldingenpaneel.",
"De browserbestandskiezer vraagt ​​dit telkens wanneer u een bestand of foto kiest. Er is geen permanente toestemming nodig.":
"De browserbestandskiezer vraagt dit elke keer wanneer je een bestand of foto kiest. Er is geen permanente toestemming nodig.",
"Gebruik CORTEX als het startscherm van uw telefoon.":"Gebruik CORTEX als het startscherm van je telefoon.",
"Opent uw berichten-app.":"Opent je berichten-app.",
"Kies mensen uit uw contacten.":"Kies mensen uit je contacten.",
"Meld u aan bij uw DATUM-account.":"Meld je aan bij je DATUM-account.",
"Gebruik uw locatie voor kaarten en weer.":"Gebruik je locatie voor kaarten en weer.",
"Uw werk wordt op dit apparaat opgeslagen.":"Je werk wordt op dit apparaat opgeslagen.",
"Creëer uw CORTEX-identiteit":"Maak je CORTEX-identiteit",
"Handvat (uw cortex:// adres)":"Handle (je cortex://-adres)",
"Installeer ingebouwde apps op uw huis. Vrij; alles draait op dit apparaat.":
"Installeer ingebouwde apps op je Home. Gratis; alles draait op dit apparaat.",
"TV speelt uw eigen afspeellijst af (M3U, M3U8 of JSON). CORTEX biedt geen kanalen aan. Importeer een bestand, plak een link of plak de tekst van de afspeellijst.":
"TV speelt je eigen afspeellijst af (M3U, M3U8 of JSON). CORTEX biedt geen kanalen aan. Importeer een bestand, plak een link of plak de tekst van de afspeellijst.",
"Deze vroege build draait op uw apparaat; gepubliceerde ruimtes verschijnen ook in de gedeelde netwerkmap.":
"Deze vroege build draait op je apparaat; gepubliceerde ruimtes verschijnen ook in de gedeelde netwerkmap.",
"Dit is een vroege webbuild (PWA). Het draait op uw apparaat; ruimtes die u publiceert, worden ook gesynchroniseerd met de vroege netwerkmap. Geen betalingen. Alles gemarkeerd met DEMO of LOCAL is geen live netwerkdienst.":
"Dit is een vroege webbuild (PWA). Hij draait op je apparaat; ruimtes die je publiceert, worden ook gesynchroniseerd met de vroege netwerkmap. Geen betalingen. Alles gemarkeerd met DEMO of LOCAL is geen live netwerkdienst.",
"Uw handle is geregistreerd in de vroege netwerkmap. Inloggen op verschillende apparaten komt later.":
"Je handle is geregistreerd in de vroege netwerkmap. Inloggen op verschillende apparaten komt later.",
"Uw handvat is nu opgelost op het netwerk.":"Je handle wordt nu gevonden op het netwerk.",
"Uw identiteit en gepubliceerde ruimtes worden vermeld in de vroege netwerkmap. De sleutel waarmee ze worden bestuurd, blijft op dit apparaat; volledige aanmelding op verschillende apparaten komt later.":
"Je identiteit en gepubliceerde ruimtes staan in de vroege netwerkmap. De sleutel waarmee ze worden beheerd, blijft op dit apparaat; volledig inloggen op verschillende apparaten komt later.",
"Uw ruimte wordt vermeld in de gedeelde netwerkmap.":"Je ruimte staat in de gedeelde netwerkmap.",
"Voeg dit geheim toe aan uw authenticator-app:":"Voeg dit geheim toe aan je authenticator-app:",
"Nieuw apparaat gedetecteerd en geregistreerd. Bekijk uw actieve sessies.":
"Nieuw apparaat gedetecteerd en geregistreerd. Bekijk je actieve sessies.",
"Bescherm het inloggen met een op tijd gebaseerde code van een authenticator-app. Configureer het werknemersgeheim MFA_ENCRYPTION_KEY voordat u deze functie inschakelt.":
"Bescherm het inloggen met een op tijd gebaseerde code uit een authenticator-app. Stel het werkergeheim MFA_ENCRYPTION_KEY in voordat je deze functie inschakelt.",
"Registreer deze browserinstallatie, ververs de laatst geziene tijd en trek apparaten in uw account in.":
"Registreer deze browserinstallatie, ververs de laatst geziene tijd en trek apparaten in je account in.",
"Meld u aan om het accountbeveiligingsbeleid te beheren.":"Meld je aan om het beveiligingsbeleid van je account te beheren.",
"Meld u aan om beveiligingsgoedkeuringen te beheren.":"Meld je aan om beveiligingsgoedkeuringen te beheren.",
"Meld u aan om tweefactorauthenticatie te beheren.":"Meld je aan om tweefactorauthenticatie te beheren.",
"Meld u aan om de accountbeveiliging te bekijken.":"Meld je aan om de beveiliging van je account te bekijken.",
"Meld u aan om responssimulaties te bekijken.":"Meld je aan om responssimulaties te bekijken.",
"Meld u aan om beveiligingsactiviteiten te bekijken.":"Meld je aan om beveiligingsactiviteit te bekijken.",
"Meld u aan om beveiligingswaarschuwingen te bekijken.":"Meld je aan om beveiligingswaarschuwingen te bekijken.",
"Meld u af":"Log uit",
"Gebruik uw huidige wachtwoord en kies een nieuw wachtwoord van minimaal 12 tekens. Andere actieve sessies worden ingetrokken.":
"Gebruik je huidige wachtwoord en kies een nieuw wachtwoord van minstens 12 tekens. Andere actieve sessies worden afgemeld.",
"Controleer de cryptografische keten op nieuwe auditgebeurtenissen en exporteer uw accountgerichte auditrecords.":
"Controleer de cryptografische keten op nieuwe auditgebeurtenissen en exporteer je accountgebonden auditrecords.",
"Opgeslagen in deze browser. Meld u aan vanuit de Cloud-app om dit apparaat te synchroniseren met uw eigen CORTEX-server.":
"Opgeslagen in deze browser. Meld je aan vanuit de Cloud-app om dit apparaat te synchroniseren met je eigen CORTEX-server.",
"Open Instellingen en kies uw taal":"Open Instellingen en kies je taal",
"Dit bestand is door CORTEX gemaakt als voorbeeld. U kunt het bewerken, hernoemen of verwijderen.":
"Dit bestand is door CORTEX als voorbeeld gemaakt. Je kunt het bewerken, hernoemen of verwijderen.",
"Apps die u kunt installeren":"Apps die je kunt installeren",
"Speel uw eigen M3U- of JSON-afspeellijsten.":"Speel je eigen M3U- of JSON-afspeellijsten.",
"Uw cortex:// identiteit en profiel.":"Je cortex://-identiteit en profiel.",
"Uw bestanden, bewaard op dit apparaat.":"Je bestanden, bewaard op dit apparaat.",
"Gefilterd op uw zoekopdracht":"Gefilterd op je zoekopdracht",
"Download de APK van de DATUM-releasepagina. Android kan u de eerste keer vragen om installaties vanaf deze bron toe te staan.":
"Download de APK van de DATUM-releasepagina. Android kan je de eerste keer vragen om installaties uit deze bron toe te staan.",
}
n = 0
for k, v in list(d.items()):
    s = v.strip()
    if s in M:
        d[k] = M.pop(s) + v[len(v.rstrip()):]
        n += 1
open('public/i18n/nl.json', 'w').write(json.dumps(d, ensure_ascii=False, separators=(',', ':')).replace('","', '",\n"'))
print('nl converted', n, 'unmatched', len(M))
for k in M: print('  leftover:', k[:70])
