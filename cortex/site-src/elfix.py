# Greek: remove the English phrases left inside Greek strings.
# A cp1252 stdout raises UnicodeEncodeError on the Arabic paths and names these tools print, after the
# work is done and before the record is written. Importing the shared guard keeps the run alive and the
# log readable; tools/ci/lint-utf8-stdout.py fails a new tool that prints non-ASCII text without it.
import sys as _sys
for _stream in (_sys.stdout, _sys.stderr):
    try:
        _stream.reconfigure(encoding='utf-8', errors='backslashreplace')
    except Exception:
        pass
FIX = {
 'App': 'Εφαρμογή',
 'Aurora (default)': 'Αουρόρα (προεπιλογή)',
 'Aurora Glass': 'Γυαλί Αουρόρα',
 'Commerce world demo: storefronts and market stalls. Trading is not enabled.':
   'Επίδειξη κόσμου Commerce: βιτρίνες και πάγκοι αγοράς. Οι συναλλαγές δεν είναι ενεργοποιημένες.',
 'Identities are local in this build; only your own address resolves here.':
   'Οι ταυτότητες είναι τοπικές σε αυτή την έκδοση. Μόνο η δική σας διεύθυνση επιλύεται εδώ.',
 'Pasted playlist': 'Επικολλημένη λίστα αναπαραγωγής',
 'Crimson Arena': 'Βυσσινί Αρένα',
 'Cyber Yellow': 'Σάιμπερ κίτρινο',
 'Midnight Neon': 'Νέον μεσάνυχτα',
 'Squircle': 'Στρογγυλό τετράγωνο',
 'Synthwave': 'Συνθγουέιβ',
 'Handle (your cortex:// address)': 'Όνομα (η διεύθυνση cortex://)',
 'Quick Builder: pick a template and get a shareable cortex:// address. Saved on this device in this build.':
   'Γρήγορη κατασκευή: επιλέξτε ένα πρότυπο και αποκτήστε μια κοινή διεύθυνση cortex://. Αποθηκεύεται σε αυτή τη συσκευή σε αυτή την έκδοση.',
 'This is an early web build (PWA). It runs on your device; spaces you publish also sync to the early Network directory. No payments. Anything marked DEMO or LOCAL is not a live network service.':
   'Αυτή είναι μια πρώιμη διαδικτυακή έκδοση (PWA). Εκτελείται στη συσκευή σας. Οι χώροι που δημοσιεύετε συγχρονίζονται επίσης στον πρώιμο κατάλογο Network. Χωρίς πληρωμές. Ό,τι φέρει την ένδειξη DEMO ή LOCAL δεν είναι ζωντανή υπηρεσία δικτύου.',
 'CORTEX App Marketplace': 'Αγορά εφαρμογών CORTEX',
 'Update & Package Manager': 'Διαχείριση ενημερώσεων και πακέτων',
 'Email (optional)': 'Ηλ. ταχυδρομείο (προαιρετικό)',
 'No email': 'Χωρίς διεύθυνση ηλ. ταχυδρομείου',
 'Run in sandbox': 'Εκτέλεση σε απομόνωση',
 'Marketplace catalog': 'Κατάλογος αγοράς',
 'Email': 'Ηλ. ταχυδρομείο',
 'Run developer HTML in an isolated sandbox and manage sessions.':
   'Εκτελέστε HTML προγραμματιστή σε απομονωμένο περιβάλλον και διαχειριστείτε συνεδρίες.',
 'Genesis Plaza': 'Πλατεία Γένεσις',
}
import sys
import json
p='public/i18n/el.json'; d=json.load(open(p))
miss=[k for k in FIX if k not in d]
for k,v in FIX.items(): d[k]=v
open(p,'w').write(json.dumps(d,ensure_ascii=False,separators=(',',':')))
print('el strings fixed:', len(FIX), 'missing keys:', miss)
