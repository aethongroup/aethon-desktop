import { mark } from './icons.js';

/* One-time first-open screen for each app.
   Kept by app id (not by build), so updates never bring it back. */
const KEY = 'omni.intro';
const OF = {
  calc: 'calc', notes: 'note', timer: 'clock', convert: 'spark', todo: 'task', clock: 'clock',
  about: 'library', browser: 'web', 'cloud-sync': 'clip', creator: 'workshop', 'developer-accounts': 'office',
  developer: 'workshop', files: 'folder', home: 'campus', identity: 'office', iptv: 'stage',
  market: 'gallery', marketplace: 'gallery', network: 'web', packages: 'clip', runtime: 'lab',
  search: 'lab', settings: 'workshop', store: 'store', tvhome: 'stage', world: 'arena',
  // The four that had no entry and fell back to 'app' - the four-squares glyph - so four unrelated
  // programs opened on the same picture: TV, System Control Center, Developer Accounts and Cloud
  // Identity. Keyed by the ids the app table actually uses (tv, system, accounts, cloud), not by the
  // older names (iptv, tvhome, developer-accounts, cloud-sync) that nothing answers to any more.
  tv: 'tv', system: 'system', accounts: 'accounts', cloud: 'cloud',
  plaza: 'campus', campus: 'campus', souk: 'gallery',
};
export function markOf(id) { return OF[id] || 'app'; }

/* Each app's own line, in its own voice, for the first-open screen.
   A language gets its own line only when it is hand-written (en, ar, es, pt, fr, de, it, ru, ja so far);
   every other language falls back to the app's translated description, so nothing
   ever shows a machine-flattened line. */
const VOICE = {
  calc:        { en: 'Nothing leaves this screen. Not the numbers, not the history.', ar: 'لا شيء يخرج من هذه الشاشة. لا الأرقام ولا السجل.', es: 'Nada sale de esta pantalla. Ni los números ni el historial.', pt: 'Nada sai desta tela. Nem os números, nem o histórico.', fr: "Rien ne sort de cet écran. Ni les nombres, ni l'historique.", de: "Nichts verlässt diesen Bildschirm. Weder die Zahlen noch der Verlauf.", it: "Niente esce da questa schermata. Né i numeri, né la cronologia.", ru: "Ничего не покидает этот экран. Ни числа, ни история.", ja: "この画面から何も出ていきません。数字も履歴も。" },
  notes:       { en: 'A page that never asks you to sign in.', ar: 'صفحة لا تطلب منك تسجيل دخول أبدًا.', es: 'Una página que nunca te pide iniciar sesión.', pt: 'Uma página que nunca pede para você entrar.', fr: "Une page qui ne vous demande jamais de vous connecter.", de: "Eine Seite, die nie nach einer Anmeldung fragt.", it: "Una pagina che non ti chiede mai di accedere.", ru: "Страница, которая никогда не просит войти.", ja: "サインインを一度も求めないページ。" },
  timer:       { en: 'Counts while you look away.', ar: 'يعدّ وأنت مشغول بشيء آخر.', es: 'Cuenta mientras miras a otro lado.', pt: 'Conta enquanto você olha para outro lado.', fr: "Il compte pendant que vous regardez ailleurs.", de: "Zählt, während du woanders hinsiehst.", it: "Conta mentre guardi altrove.", ru: "Считает, пока вы смотрите в сторону.", ja: "目を離している間も数えています。" },
  convert:     { en: 'Every unit in one field, no menus.', ar: 'كل الوحدات في خانة واحدة، بدون قوائم.', es: 'Todas las unidades en un campo, sin menús.', pt: 'Todas as unidades em um campo, sem menus.', fr: "Toutes les unités dans un champ, sans menus.", de: "Alle Einheiten in einem Feld, ohne Menüs.", it: "Tutte le unità in un campo, senza menu.", ru: "Все единицы в одном поле, без меню.", ja: "すべての単位をひとつの欄で。メニューなし。" },
  todo:        { en: 'A small list that stays on this device.', ar: 'قائمة صغيرة تبقى على هذا الجهاز.', es: 'Una lista pequeña que se queda en este dispositivo.', pt: 'Uma lista pequena que fica neste aparelho.', fr: "Une petite liste qui reste sur cet appareil.", de: "Eine kleine Liste, die auf diesem Gerät bleibt.", it: "Una piccola lista che resta su questo dispositivo.", ru: "Небольшой список, который остаётся на этом устройстве.", ja: "この端末に残る小さなリスト。" },
  clock:       { en: 'Five cities, one glance.', ar: 'خمس مدن في نظرة واحدة.', es: 'Cinco ciudades de un vistazo.', pt: 'Cinco cidades de uma vez.', fr: "Cinq villes d'un seul coup d'œil.", de: "Fünf Städte auf einen Blick.", it: "Cinque città, un'occhiata sola.", ru: "Пять городов одним взглядом.", ja: "五つの都市をひと目で。" },
  about:       { en: 'What is built and what is next, said plainly.', ar: 'ما تم بناؤه وما هو قادم، بصراحة.', es: 'Lo que está hecho y lo que viene, dicho sin rodeos.', pt: 'O que está pronto e o que vem, sem rodeios.', fr: "Ce qui est prêt et ce qui vient, dit simplement.", de: "Was fertig ist und was kommt, klar gesagt.", it: "Cosa è pronto e cosa viene dopo, detto chiaro.", ru: "Что готово и что дальше, сказано прямо.", ja: "できたことと次に来ることを、そのまま書いています。" },
  browser:     { en: 'Pages open inside CORTEX, not beside it.', ar: 'الصفحات تفتح داخل CORTEX لا بجانبه.', es: 'Las páginas se abren dentro de CORTEX, no al lado.', pt: 'As páginas abrem dentro do CORTEX, não ao lado.', fr: "Les pages s'ouvrent dans CORTEX, pas à côté.", de: "Seiten öffnen in CORTEX, nicht daneben.", it: "Le pagine si aprono dentro CORTEX, non accanto.", ru: "Страницы открываются внутри CORTEX, а не рядом.", ja: "ページは CORTEX の中で開きます。横ではなく。" },
  'cloud-sync':{ en: 'Off until you give it a server.', ar: 'مغلق حتى تعطيه خادمًا.', es: 'Apagado hasta que le des un servidor.', pt: 'Desligado até você dar um servidor.', fr: "Éteint tant que vous ne lui donnez pas de serveur.", de: "Aus, bis du ihm einen Server gibst.", it: "Spento finché non gli dai un server.", ru: "Выключено, пока вы не дадите ему сервер.", ja: "サーバーを渡すまではオフです。" },
  creator:     { en: 'Build a space, take its address.', ar: 'ابنِ مساحة وخُذ عنوانها.', es: 'Crea un espacio y quédate con su dirección.', pt: 'Crie um espaço e fique com o endereço dele.', fr: "Créez un espace, gardez son adresse.", de: "Baue einen Raum und behalte seine Adresse.", it: "Crea uno spazio e tieniti il suo indirizzo.", ru: "Соберите пространство и заберите его адрес.", ja: "スペースを作って、そのアドレスを持っていく。" },
  'developer-accounts': { en: 'One account for each thing you build.', ar: 'حساب واحد لكل شيء تبنيه.', es: 'Una cuenta por cada cosa que construyas.', pt: 'Uma conta para cada coisa que você criar.', fr: "Un compte pour chaque chose que vous construisez.", de: "Ein Konto für jedes Ding, das du baust.", it: "Un account per ogni cosa che costruisci.", ru: "Один аккаунт для каждой вещи, которую вы создаёте.", ja: "作るものごとにひとつのアカウント。" },
  developer:   { en: 'The keys to the workshop, kept here.', ar: 'مفاتيح الورشة محفوظة هنا.', es: 'Las llaves del taller, guardadas aquí.', pt: 'As chaves da oficina, guardadas aqui.', fr: "Les clés de l'atelier, gardées ici.", de: "Die Schlüssel zur Werkstatt, hier aufbewahrt.", it: "Le chiavi dell'officina, custodite qui.", ru: "Ключи от мастерской хранятся здесь.", ja: "工房の鍵はここに。" },
  files:       { en: 'Your files, in folders you can see.', ar: 'ملفاتك في مجلدات تراها بعينك.', es: 'Tus archivos, en carpetas que puedes ver.', pt: 'Seus arquivos, em pastas que você enxerga.', fr: "Vos fichiers, dans des dossiers que vous voyez.", de: "Deine Dateien, in Ordnern, die du siehst.", it: "I tuoi file, in cartelle che vedi.", ru: "Ваши файлы в папках, которые видно.", ja: "フォルダごと見えるあなたのファイル。" },
  home:        { en: 'Everything you use, one screen deep.', ar: 'كل ما تستخدمه على شاشة واحدة.', es: 'Todo lo que usas, a una pantalla.', pt: 'Tudo o que você usa, a uma tela.', fr: "Tout ce que vous utilisez, à un écran.", de: "Alles, was du nutzt, einen Bildschirm tief.", it: "Tutto quello che usi, a una schermata.", ru: "Всё, чем вы пользуетесь, на одном экране.", ja: "使うものすべてが、ひとつの画面に。" },
  identity:    { en: 'A name you own, a key only you hold.', ar: 'اسم تملكه، ومفتاح لا يمسكه غيرك.', es: 'Un nombre que es tuyo, una llave que solo tú tienes.', pt: 'Um nome que é seu, uma chave que só você tem.', fr: "Un nom qui est à vous, une clé que vous seul tenez.", de: "Ein Name, der dir gehört, ein Schlüssel, den nur du hast.", it: "Un nome tuo, una chiave che tieni solo tu.", ru: "Имя, которое ваше, и ключ, который держите только вы.", ja: "あなたの名前と、あなただけが持つ鍵。" },
  iptv:        { en: 'Channels from links you bring yourself.', ar: 'قنوات من روابط تجلبها بنفسك.', es: 'Canales desde enlaces que traes tú.', pt: 'Canais a partir de links que você traz.', fr: "Des chaînes à partir de liens que vous apportez.", de: "Sender aus Links, die du selbst bringst.", it: "Canali da link che porti tu.", ru: "Каналы из ссылок, которые приносите вы.", ja: "自分で持ち込んだリンクからのチャンネル。" },
  market:      { en: 'Stalls of other makers. Nothing is sold yet.', ar: 'دكاكين صُنّاع آخرين. لا بيع بعد.', es: 'Puestos de otros creadores. Todavía no se vende nada.', pt: 'Bancas de outros criadores. Nada é vendido ainda.', fr: "Les étals d'autres créateurs. Rien n'est encore vendu.", de: "Stände anderer Macher. Noch wird nichts verkauft.", it: "Le bancarelle di altri creatori. Non si vende ancora niente.", ru: "Прилавки других мастеров. Пока ничего не продаётся.", ja: "他の作り手の屋台。まだ何も売っていません。" },
  marketplace: { en: 'Listings you submit and review.', ar: 'قوائم ترسلها وتراجعها.', es: 'Anuncios que envías y revisas.', pt: 'Anúncios que você envia e revisa.', fr: "Des annonces que vous envoyez et révisez.", de: "Einträge, die du einreichst und prüfst.", it: "Annunci che invii e rivedi.", ru: "Объявления, которые вы подаёте и проверяете.", ja: "あなたが出して見直す出品。" },
  network:     { en: 'The directory of addresses, live and small.', ar: 'دليل العناوين، حي وصغير.', es: 'El directorio de direcciones, vivo y pequeño.', pt: 'O diretório de endereços, vivo e pequeno.', fr: "L'annuaire des adresses, vivant et petit.", de: "Das Verzeichnis der Adressen, lebendig und klein.", it: "L'elenco degli indirizzi, vivo e piccolo.", ru: "Справочник адресов, живой и небольшой.", ja: "アドレスの名簿。生きていて、小さい。" },
  packages:    { en: 'What is installed, and what it can reach.', ar: 'ما هو مثبّت، وما يمكنه الوصول إليه.', es: 'Lo que está instalado y a qué puede llegar.', pt: 'O que está instalado e aonde pode chegar.', fr: "Ce qui est installé, et jusqu'où il peut aller.", de: "Was installiert ist und wohin es reichen kann.", it: "Cosa è installato e dove può arrivare.", ru: "Что установлено и куда оно может дотянуться.", ja: "何が入っていて、どこまで届くか。" },
  runtime:     { en: 'Other people’s code, in a box it cannot leave.', ar: 'كود الآخرين داخل صندوق لا يخرج منه.', es: 'El código de otros, en una caja de la que no sale.', pt: 'O código dos outros, numa caixa de onde não sai.', fr: "Le code des autres, dans une boîte dont il ne sort pas.", de: "Der Code anderer, in einer Kiste, die er nicht verlässt.", it: "Il codice degli altri, in una scatola da cui non esce.", ru: "Чужой код в коробке, из которой не выйти.", ja: "他人のコードを、出られない箱の中に。" },
  search:      { en: 'One box for every file, note and app.', ar: 'خانة واحدة لكل ملف وملاحظة وتطبيق.', es: 'Un solo campo para cada archivo, nota y app.', pt: 'Um campo para cada arquivo, nota e app.', fr: "Un seul champ pour chaque fichier, note et app.", de: "Ein Feld für jede Datei, Notiz und App.", it: "Un solo campo per ogni file, nota e app.", ru: "Одно поле для каждого файла, заметки и приложения.", ja: "ファイルもメモもアプリも、ひとつの欄で。" },
  settings:    { en: 'The switches behind everything else.', ar: 'المفاتيح التي تتحكم في كل شيء.', es: 'Los interruptores que hay detrás de todo lo demás.', pt: 'Os interruptores por trás de tudo o mais.', fr: "Les interrupteurs derrière tout le reste.", de: "Die Schalter hinter allem anderen.", it: "Gli interruttori dietro tutto il resto.", ru: "Переключатели, на которых держится всё остальное.", ja: "すべての裏側にあるスイッチ。" },
  store:       { en: 'Install from here. Nothing to pay.', ar: 'ثبّت من هنا. لا شيء تدفعه.', es: 'Instala desde aquí. Sin pagar nada.', pt: 'Instale daqui. Sem pagar nada.', fr: "Installez d'ici. Rien à payer.", de: "Installiere von hier. Nichts zu zahlen.", it: "Installa da qui. Niente da pagare.", ru: "Устанавливайте отсюда. Платить нечего.", ja: "ここからインストール。払うものはありません。" },
  tvhome:      { en: 'A screen for watching, not browsing.', ar: 'شاشة للمشاهدة، لا للتصفح.', es: 'Una pantalla para ver, no para navegar.', pt: 'Uma tela para assistir, não para navegar.', fr: "Un écran pour regarder, pas pour naviguer.", de: "Ein Bildschirm zum Schauen, nicht zum Blättern.", it: "Uno schermo per guardare, non per navigare.", ru: "Экран для просмотра, а не для блуждания.", ja: "見るための画面。巡るためではなく。" },
  world:       { en: 'Walk the maps before you build on them.', ar: 'امشِ في الخرائط قبل أن تبني عليها.', es: 'Recorre los mapas antes de construir sobre ellos.', pt: 'Ande pelos mapas antes de construir neles.', fr: "Parcourez les cartes avant d'y construire.", de: "Geh die Karten ab, bevor du darauf baust.", it: "Cammina le mappe prima di costruirci sopra.", ru: "Пройдите карты, прежде чем строить на них.", ja: "地図の上に建てる前に、歩いてみる。" },
  plaza:       { en: 'The first square. Everyone starts here.', ar: 'أول ساحة. الكل يبدأ من هنا.', es: 'La primera plaza. Todos empiezan aquí.', pt: 'A primeira praça. Todo mundo começa aqui.', fr: "La première place. Tout le monde commence ici.", de: "Der erste Platz. Alle fangen hier an.", it: "La prima piazza. Tutti partono da qui.", ru: "Первая площадь. Все начинают здесь.", ja: "最初の広場。みんなここから始まります。" },
  campus:      { en: 'Halls and labs, still being built.', ar: 'قاعات ومعامل، ما زالت تُبنى.', es: 'Salas y laboratorios, todavía en obras.', pt: 'Salões e laboratórios, ainda em obras.', fr: "Des salles et des labos, encore en travaux.", de: "Säle und Labore, noch im Bau.", it: "Aule e laboratori, ancora in costruzione.", ru: "Залы и лаборатории, ещё строятся.", ja: "ホールと実験室、まだ建設中。" },
  souk:        { en: 'Stalls of the market to come.', ar: 'دكاكين سوق لم يأتِ بعد.', es: 'Los puestos del mercado que vendrá.', pt: 'As bancas do mercado que vem aí.', fr: "Les étals du marché à venir.", de: "Die Stände des Marktes, der kommt.", it: "Le bancarelle del mercato che verrà.", ru: "Прилавки рынка, который ещё впереди.", ja: "これから来る市場の屋台。" },
};
function voiceOf(appId, desc) {
  const lang = (document.documentElement.lang || 'en').slice(0, 2).toLowerCase();
  const v = VOICE[appId];
  if (!v) return desc || '';
  return v[lang] || desc || v.en || '';
}


export function overture(body, appId, name, desc, opts) {
  // Never in front of someone already on their way: a deep link, a notification tap or a
  // resume from the background all mean the person picked a destination, not a first look.
  if (opts && (opts.params || opts.via === 'resume' || opts.via === 'notification')) return;
  if (!body || !appId) return;
  let seen;
  try { seen = JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch (e) { seen = {}; }
  if (seen[appId]) return;
  try { seen[appId] = 1; localStorage.setItem(KEY, JSON.stringify(seen)); } catch (e) { /* storage off: still show once this session */ }
  const el = document.createElement('div');
  el.className = 'overture';
  el.setAttribute('aria-hidden', 'true');
  const line = voiceOf(appId, desc);
  el.innerHTML = '<div class="ov-in"><span class="ov-mk">' + mark(markOf(appId)) + '</span>'
    + '<b class="ov-name">' + (name || '') + '</b><span class="ov-rule"></span>'
    + (line ? '<span class="ov-desc">' + line + '</span>' : '') + '</div>';
  body.appendChild(el);
  let tm = 0;
  const kill = () => {
    el.classList.add('out');
    setTimeout(() => { if (el.parentNode) el.parentNode.removeChild(el); }, 420);
    clearTimeout(tm);
    document.removeEventListener('pointerdown', kill, true);
    document.removeEventListener('keydown', kill, true);
  };
  tm = setTimeout(kill, 1400);
  setTimeout(() => {
    if (!el.parentNode || el.classList.contains('out')) return;
    document.addEventListener('pointerdown', kill, true);
    document.addEventListener('keydown', kill, true);
  }, 140);
}
