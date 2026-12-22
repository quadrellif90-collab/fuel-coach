/* Fuel Coach — tavolozza del sito.
   Tre colori di base (panna, rosso, blu notte) configurabili dall'amministratore:
   da questi si ricavano tutte le variabili CSS del tema chiaro e di quello scuro,
   garantendo un contrasto leggibile tra testo e sfondo. Lo stesso file serve al
   browser (window.FCTheme) e ai test (require). */
(function (root, factory) {
  if (typeof module !== 'undefined' && module.exports) module.exports = factory();
  else {
    root.FCTheme = factory();
    /* Nel browser il tema si applica subito, prima che il resto del documento si
       disegni: prima lo faceva uno script inline in `index.html`, ma la CSP non
       può permettere gli script inline senza aprire la porta all'XSS. La chiamata
       sta qui, nel file che è già servito da `/theme.js`. Sotto `require` (i test)
       non gira: lì non c'è nessun documento da colorare. */
    if (root.FCTheme && root.FCTheme.boot) root.FCTheme.boot();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  /* Panna, rosso e blu-notte: la tavolozza di casa (Hermès e Roma antica).
     Il blu sta nel terzo colore, così i tre colori dell'amministratore
     bastano e il pannello laterale resta blu notte. */
  var DEFAULT_PALETTE = { cream: '#E8F0F6', red: '#00675F', charcoal: '#13253A' };
  var PREVIOUS_PALETTE = { cream: '#F2E8D5', red: '#A3261E', charcoal: '#1A2331' };
  var HEX = /^#[0-9a-f]{6}$/i;
  var WHITE = '#FFFFFF';
  var BLACK = '#000000';
  var STORAGE_KEY = 'fc_palette';

  var WORKSPACE_KEY = 'fc_workspace';
  var WORKSPACES = {
    classic: { label: 'Classico' },
    desk: { label: 'Scrivania', description: 'Coda atleti, priorità e riepilogo di oggi.', palette: { cream: '#F6F1E8', red: '#A73D18', charcoal: '#35291F' } },
    calendar: { label: 'Agenda', description: 'Allenamenti e piani alimentari sulla stessa settimana.', palette: { cream: '#F2EBF9', red: '#5533A9', charcoal: '#251841' } },
    athlete: { label: 'Performance', description: 'Scheda atleta con energia, pasti e carico di allenamento.', palette: { cream: '#EEF1E5', red: '#4C6427', charcoal: '#1C251A' } },
    review: { label: 'Confronto', description: 'Coda di revisione e piani affiancati.', palette: { cream: '#EDF2FF', red: '#2247BE', charcoal: '#172550' } },
    race: { label: 'Endurance', description: 'Piano gara, rifornimenti e copia offline.', palette: { cream: '#F7EEDB', red: '#245A46', charcoal: '#102F27' } },
    settings: { label: 'Console', description: 'Account, sicurezza e servizi collegati.', palette: { cream: '#F8EBF0', red: '#82304E', charcoal: '#3A1D2D' } }
  };
  var selectedWorkspace = 'classic';
  var currentSitePalette = null;

  function workspaceId(value) {
    return Object.prototype.hasOwnProperty.call(WORKSPACES, value) ? value : 'classic';
  }

  function readWorkspace() {
    try { return workspaceId(localStorage.getItem(WORKSPACE_KEY)); }
    catch (e) { return 'classic'; }
  }

  function workspace() { return selectedWorkspace; }
  function workspaceInfo(id) { return WORKSPACES[workspaceId(id)]; }

  function workspacePalette(base) {
    return WORKSPACES[selectedWorkspace].palette || base;
  }

  function workspaceOptions(selected) {
    return Object.keys(WORKSPACES).filter(function (id) { return id !== 'classic'; }).map(function (id) {
        return '<option value="' + id + '"' + (id === selected ? ' selected' : '') + '>' +
          WORKSPACES[id].label + '</option>';
    }).join('');
  }

  function workspacePicker() {
    return '<label class="theme-choice workspace-choice"><span>Tema</span>' +
      '<select class="input" data-workspace-preference>' +
        (selectedWorkspace === 'classic' ? '<option value="classic" disabled selected>Scegli un tema</option>' : '') +
        workspaceOptions(selectedWorkspace) + '</select></label>';
  }

  /* Dimensione del testo (mockup Impostazioni, UIX-06): la scelta si ricorda
     per dispositivo e vale su tutta l’app; «normale» non tocca il foglio. */
  var FONT_KEY = 'fc_font';
  var FONT_SIZES = { normale: '', grande: '112.5%', molto: '125%' };
  function fontId(value) {
    return Object.prototype.hasOwnProperty.call(FONT_SIZES, value) ? value : 'normale';
  }
  function readFont() {
    try { return fontId(localStorage.getItem(FONT_KEY)); }
    catch (e) { return 'normale'; }
  }
  function applyFont(value, remember) {
    var id = fontId(value);
    if (remember !== false) {
      try { localStorage.setItem(FONT_KEY, id); } catch (e) { /* navigazione privata */ }
    }
    if (document.documentElement) document.documentElement.style.fontSize = FONT_SIZES[id];
    Array.prototype.forEach.call(document.querySelectorAll('[data-font-preference]'), function (select) {
      select.value = id;
    });
    return id;
  }
  function fontPicker() {
    var current = readFont();
    return '<label class="theme-choice workspace-choice"><span>Dimensione testo</span>' +
      '<select class="input" data-font-preference>' +
        Object.keys(FONT_SIZES).map(function (id) {
          return '<option value="' + id + '"' + (id === current ? ' selected' : '') + '>' +
            (id === 'normale' ? 'Normale' : id === 'grande' ? 'Grande' : 'Molto grande') + '</option>';
        }).join('') + '</select></label>';
  }

  function setWorkspace(value, remember) {
    var previous = selectedWorkspace;
    selectedWorkspace = workspaceId(value);
    if (remember !== false) {
      try { localStorage.setItem(WORKSPACE_KEY, selectedWorkspace); } catch (e) { /* navigazione privata */ }
    }
    document.documentElement.setAttribute('data-workspace', selectedWorkspace);
    Array.prototype.forEach.call(document.querySelectorAll('[data-workspace-preference]'), function (select) {
      select.value = selectedWorkspace;
    });
    setMode(preference(), false);
    if (previous !== selectedWorkspace) document.dispatchEvent(new Event('fc-workspace-change'));
    return selectedWorkspace;
  }

  function isHex(value) { return typeof value === 'string' && HEX.test(value.trim()); }

  function normalizePalette(input) {
    var out = {};
    ['cream', 'red', 'charcoal'].forEach(function (key) {
      var value = input && typeof input[key] === 'string' ? input[key].trim() : '';
      out[key] = HEX.test(value) ? value.toUpperCase() : DEFAULT_PALETTE[key];
    });
    return ['cream', 'red', 'charcoal'].every(function (key) { return out[key] === PREVIOUS_PALETTE[key]; })
      ? Object.assign({}, DEFAULT_PALETTE) : out;
  }

  function rgb(hex) {
    var n = parseInt(hex.slice(1), 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }

  function toHex(channels) {
    return '#' + channels.map(function (v) {
      var c = Math.max(0, Math.min(255, Math.round(v)));
      return (c < 16 ? '0' : '') + c.toString(16);
    }).join('').toUpperCase();
  }

  /* mix(a, b, t): t = 0 restituisce a, t = 1 restituisce b */
  function mix(a, b, t) {
    var x = rgb(a);
    var y = rgb(b);
    return toHex([0, 1, 2].map(function (i) { return x[i] * (1 - t) + y[i] * t; }));
  }

  function luminance(hex) {
    var c = rgb(hex).map(function (v) {
      var s = v / 255;
      return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
    });
    return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
  }

  function contrast(a, b) {
    var l1 = luminance(a);
    var l2 = luminance(b);
    return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
  }

  /* Sposta fg verso `target` finché il contrasto con bg raggiunge il minimo. */
  function ensureContrast(fg, bg, min, target) {
    var out = fg;
    var t = 0;
    while (contrast(out, bg) < min && t < 1) {
      t += 0.05;
      out = mix(fg, target, t);
    }
    return out;
  }

  /* Testo sopra un colore pieno: si sceglie la tinta più leggibile e, se
     nessuna delle due raggiunge il contrasto minimo, quella migliore. */
  function readableOn(bg) {
    var dark = '#121212';
    var onDark = contrast(bg, dark);
    var onWhite = contrast(bg, WHITE);
    if (onDark >= 4.5) return dark;
    if (onWhite >= 4.5) return WHITE;
    return onDark >= onWhite ? dark : WHITE;
  }

  /* Variabili CSS (senza il prefisso --) per il tema richiesto. */
  function tokens(base, mode) {
    var p = normalizePalette(base);
    var cream = p.cream;
    var red = p.red;
    var ch = p.charcoal;
    /* Oro scuro abbastanza da restare leggibile (≥4,5:1) anche sul suo
       sfondo tenue, dove stanno le pillole di avviso. */
    var gold = '#855200';
    var ok = '#2F6F4A';
    var danger = '#9B1C1C';
    /* Il blu di Roma: i collegamenti e i titoli lo usano, le azioni restano
       rosse. È l'unico colore in più della tavolozza, come oro, verde e rosso
       degli esiti: non è un quarto colore di base configurabile. */
    var navy = '#1E3A5F';
    var t = {};

    if (mode === 'dark') {
      var bg = mix(ch, BLACK, 0.62);
      var card = mix(ch, BLACK, 0.22);
      var ink = mix(cream, WHITE, 0.25);
      var accent = ensureContrast(mix(red, WHITE, 0.3), bg, 4.5, WHITE);
      t['bg'] = bg;
      t['bg-deep'] = mix(ch, BLACK, 0.66);
      t['card'] = card;
      t['ink'] = ink;
      t['muted'] = ensureContrast(mix(ink, bg, 0.42), bg, 4.5, WHITE);
      t['line'] = mix(card, cream, 0.12);
      t['line-strong'] = mix(card, cream, 0.22);
      t['accent'] = accent;
      t['accent-dark'] = mix(accent, WHITE, 0.22);
      t['accent-lift'] = mix(accent, WHITE, 0.1);
      t['accent-soft'] = mix(card, red, 0.34);
      t['accent-ink'] = readableOn(accent);
      t['hi'] = mix(red, WHITE, 0.38);
      t['hover'] = mix(card, cream, 0.07);
      t['strong'] = mix(card, cream, 0.22);
      t['tag-bg'] = mix(card, cream, 0.1);
      t['seg'] = mix(bg, cream, 0.07);
      t['field'] = mix(card, cream, 0.06);
      t['alt-bg'] = mix(card, red, 0.12);
      t['alt-line'] = mix(card, red, 0.38);
      t['notice-bg'] = mix(card, red, 0.14);
      t['notice-line'] = mix(card, red, 0.34);
      t['notice-ink'] = mix(cream, WHITE, 0.1);
      t['notice-strong'] = mix(red, WHITE, 0.55);
      t['panel'] = mix(ch, BLACK, 0.34);
      t['panel-2'] = mix(ch, BLACK, 0.1);
      t['panel-line'] = mix(ch, cream, 0.1);
      t['panel-ink'] = mix(cream, WHITE, 0.35);
      t['panel-muted'] = ensureContrast(mix(cream, ch, 0.45), mix(ch, BLACK, 0.34), 4.5, WHITE);
      t['glass'] = 'rgba(' + rgb(card).join(',') + ',.92)';
      t['avatar-bg'] = mix(card, red, 0.3);
      t['glow'] = 'rgba(' + rgb(red).join(',') + ',.07)';
      t['glow-2'] = 'rgba(' + rgb(red).join(',') + ',.1)';
      t['gold'] = '#E0A75C';
      t['gold-soft'] = mix(card, '#E0A75C', 0.16);
      t['ok'] = '#6FCB97';
      t['ok-soft'] = mix(card, '#6FCB97', 0.16);
      t['danger'] = '#FF8E86';
      t['danger-soft'] = mix(card, '#FF8E86', 0.16);
      t['navy'] = ensureContrast(mix(navy, WHITE, 0.3), bg, 4.5, WHITE);
      t['navy-soft'] = mix(card, navy, 0.3);
      t['navy-line'] = mix(card, navy, 0.5);
      t['roman-line'] = 'rgba(' + rgb(navy).join(',') + ',.05)';
      t['roman-glow'] = 'rgba(' + rgb(navy).join(',') + ',.08)';
    } else {
      cream = mix(cream, WHITE, 0.82);
      var card2 = mix(cream, WHITE, 0.9);
      var inkColor = ensureContrast(ch, cream, 7, BLACK);
      var accent2 = ensureContrast(red, cream, 4.5, BLACK);
      t['bg'] = cream;
      t['bg-deep'] = mix(cream, ch, 0.04);
      t['card'] = card2;
      t['ink'] = inkColor;
      t['muted'] = ensureContrast(mix(inkColor, cream, 0.32), cream, 4.5, inkColor);
      t['line'] = mix(cream, ch, 0.12);
      t['line-strong'] = mix(cream, ch, 0.22);
      t['accent'] = accent2;
      t['accent-dark'] = mix(accent2, BLACK, 0.22);
      t['accent-lift'] = mix(accent2, WHITE, 0.12);
      t['accent-soft'] = mix(cream, red, 0.14);
      t['accent-ink'] = readableOn(accent2);
      t['hi'] = mix(red, WHITE, 0.4);
      t['hover'] = mix(cream, ch, 0.05);
      t['strong'] = mix(cream, ch, 0.22);
      t['tag-bg'] = mix(cream, ch, 0.08);
      t['seg'] = mix(cream, ch, 0.07);
      t['field'] = mix(cream, WHITE, 0.5);
      t['alt-bg'] = mix(cream, red, 0.06);
      t['alt-line'] = mix(cream, red, 0.28);
      t['notice-bg'] = mix(cream, red, 0.07);
      t['notice-line'] = mix(cream, red, 0.22);
      t['notice-ink'] = mix(inkColor, cream, 0.18);
      t['notice-strong'] = mix(accent2, BLACK, 0.22);
      t['panel'] = card2;
      t['panel-2'] = mix(cream, ch, 0.04);
      t['panel-line'] = mix(cream, ch, 0.1);
      t['panel-ink'] = inkColor;
      t['panel-muted'] = t['muted'];
      t['glass'] = 'rgba(' + rgb(card2).join(',') + ',.9)';
      t['avatar-bg'] = mix(cream, red, 0.2);
      t['glow'] = mix(cream, red, 0.1);
      t['glow-2'] = mix(cream, red, 0.08);
      t['gold'] = gold;
      t['gold-soft'] = mix(cream, gold, 0.16);
      t['ok'] = ok;
      t['ok-soft'] = mix(cream, ok, 0.14);
      t['danger'] = danger;
      t['danger-soft'] = mix(cream, danger, 0.12);
      t['navy'] = ensureContrast(navy, cream, 4.5, BLACK);
      t['navy-soft'] = mix(cream, navy, 0.1);
      t['navy-line'] = mix(cream, navy, 0.22);
      t['roman-line'] = 'rgba(' + rgb(navy).join(',') + ',.05)';
      t['roman-glow'] = 'rgba(' + rgb(navy).join(',') + ',.045)';
    }
    /* alias usati dal foglio di stile storico */
    t['lime'] = t['hi'];
    t['lime-soft'] = t['accent-soft'];
    return t;
  }

  /* Avvisi di leggibilità per chi sceglie i colori (non bloccanti). */
  function warnings(base) {
    var p = normalizePalette(base);
    var out = [];
    if (contrast(p.charcoal, p.cream) < 4.5) out.push('Il blu notte è poco leggibile sulla panna: il testo verrà scurito automaticamente.');
    if (contrast(p.red, p.cream) < 3) out.push('Il rosso ha poco contrasto con la panna: i pulsanti verranno scuriti automaticamente.');
    if (luminance(p.cream) < 0.5) out.push('La panna è molto scura: scegli una tinta più chiara per lo sfondo.');
    if (luminance(p.charcoal) > 0.25) out.push('Il blu notte è piuttosto chiaro: il menu laterale potrebbe risultare poco contrastato.');
    /* Anche i token derivati e i colori di avviso, in entrambi i temi: il
       testo piccolo deve restare sopra 4,5:1 sul suo sfondo. */
    var pairs = [
      ['ink', 'bg', 'il testo sullo sfondo'],
      ['muted', 'bg', 'il testo secondario sullo sfondo'],
      ['gold', 'gold-soft', 'gli avvisi oro sul loro sfondo'],
      ['danger', 'danger-soft', 'gli avvisi rossi sul loro sfondo'],
      ['ok', 'ok-soft', 'gli esiti verdi sul loro sfondo'],
      ['accent-ink', 'accent', 'il testo dei pulsanti principali'],
      ['panel-muted', 'panel', 'il testo secondario del menu']
    ];
    ['light', 'dark'].forEach(function (mode) {
      var derived = tokens(p, mode);
      pairs.forEach(function (pair) {
        if (contrast(derived[pair[0]], derived[pair[1]]) < 4.5) {
          out.push('Contrasto basso nel tema ' + (mode === 'dark' ? 'scuro' : 'chiaro') +
            ': ' + pair[2] + ' scende sotto 4,5:1.');
        }
      });
    });
    return out;
  }

  function apply(base, mode, doc) {
    var d = doc || (typeof document !== 'undefined' ? document : null);
    if (!d) return null;
    var el = d.documentElement;
    var current = tokens(base, mode === 'dark' ? 'dark' : 'light');
    Object.keys(current).forEach(function (key) { el.style.setProperty('--' + key, current[key]); });
    var metas = d.querySelectorAll('meta[name="theme-color"]');
    Array.prototype.forEach.call(metas, function (meta) {
      meta.setAttribute('content', current['bg']);
    });
    return current;
  }

  function stored() {
    try {
      var raw = localStorage.getItem(STORAGE_KEY);
      return raw ? normalizePalette(JSON.parse(raw)) : normalizePalette(null);
    } catch (e) { return normalizePalette(null); }
  }

  function currentMode() {
    return (document.documentElement.getAttribute('data-theme') === 'dark') ? 'dark' : 'light';
  }

  var systemMedia = null;
  var watching = false;

  function preference() {
    try {
      var value = localStorage.getItem('fc_theme');
      return value === 'light' || value === 'dark' ? value : 'system';
    } catch (e) { return 'system'; }
  }

  function setMode(value, remember) {
    var pref = value === 'light' || value === 'dark' ? value : 'system';
    if (remember !== false) {
      try { localStorage.setItem('fc_theme', pref); } catch (e) { /* archivio non disponibile */ }
    }
    var media = typeof window !== 'undefined' && window.matchMedia ? window.matchMedia('(prefers-color-scheme: dark)') : null;
    var mode = selectedWorkspace === 'classic'
      ? pref === 'system' ? (media && media.matches ? 'dark' : 'light') : pref
      : selectedWorkspace === 'athlete' ? 'dark' : 'light';
    document.documentElement.setAttribute('data-theme', mode);
    document.documentElement.style.colorScheme = mode;
    apply(workspacePalette(currentSitePalette || stored()), mode);
    return mode;
  }

  /* ---------------- versione desktop richiesta dal telefono ----------------
     Una sola regola, verificabile senza browser: se la persona ha chiesto la
     versione desktop (scelta esplicita, `?layout=desktop` oppure lo user-agent
     «Macintosh» che iOS manda con «Sito desktop» su un dispositivo a tocco),
     la pagina si disegna a 1180 px. Su un Mac vero `maxTouchPoints` è 0, quindi
     nulla cambia; su un iPad normale lo user-agent contiene «Mobile/», quindi
     resta la versione mobile. */
  var LAYOUT_KEY = 'fc_layout';
  var DESKTOP_WIDTH = 1180;

  function decideLayout(input) {
    var source = input && typeof input === 'object' ? input : {};
    var choice = String(source.choice || 'auto');
    if (choice === 'desktop') return 'desktop';
    if (choice === 'mobile') return 'mobile';
    var ua = String(source.userAgent || '');
    var touch = Number(source.touchPoints || 0);
    var macLike = /Macintosh|Mac OS X/i.test(ua) && !/iPhone|iPad|iPod|Android|Mobile\//i.test(ua);
    return macLike && touch > 1 ? 'desktop' : 'mobile';
  }

  function storedLayout() {
    try {
      var value = String(localStorage.getItem(LAYOUT_KEY) || 'auto');
      return ['auto', 'desktop', 'mobile'].indexOf(value) >= 0 ? value : 'auto';
    } catch (e) { return 'auto'; }
  }

  function urlLayout() {
    try {
      var found = /[?&]layout=(desktop|mobile|auto)(?:&|$)/.exec(String(location.search || ''));
      return found ? found[1] : '';
    } catch (e) { return ''; }
  }

  function layoutChoice() { return urlLayout() || storedLayout(); }

  /* Il tag del viewport si cerca in modo difensivo: in un documento minimo (le
     prove) `querySelector` può non esserci, e un'eccezione qui fermerebbe anche
     l'applicazione del tema, che parte dallo stesso `boot`. */
  function viewportMeta() {
    if (typeof document === 'undefined') return null;
    try {
      if (typeof document.querySelector === 'function') {
        var found = document.querySelector('meta[name="viewport"]');
        if (found) return found;
      }
    } catch (e) { /* documento senza querySelector utile */ }
    try {
      var all = typeof document.querySelectorAll === 'function' ? document.querySelectorAll('meta[name="viewport"]') : null;
      return all && all.length ? all[0] : null;
    } catch (e) { return null; }
  }

  function applyLayout(choice) {
    if (typeof document === 'undefined') return 'mobile';
    var nav = typeof navigator !== 'undefined' && navigator ? navigator : {};
    var layout = decideLayout({ choice: choice, userAgent: nav.userAgent, touchPoints: nav.maxTouchPoints });
    document.documentElement.setAttribute('data-layout', layout);
    var meta = viewportMeta();
    if (meta && meta.setAttribute) {
      meta.setAttribute('content', layout === 'desktop'
        ? 'width=' + DESKTOP_WIDTH + 'px'
        : 'width=device-width, initial-scale=1, viewport-fit=cover');
    }
    /* Le etichette dei comandi che cambiano versione dicono cosa fanno: senza
       questo, dopo il passaggio alla versione desktop il pulsante continuerebbe
       a proporre «Passa alla versione desktop». */
    try {
      var labels = typeof document.querySelectorAll === 'function' ? document.querySelectorAll('[data-layout-label]') : null;
      if (labels) {
        for (var i = 0; i < labels.length; i += 1) {
          if (labels[i] && typeof labels[i].textContent === 'string') {
            labels[i].textContent = layout === 'desktop' ? 'Passa alla versione mobile' : 'Passa alla versione desktop';
          }
        }
      }
    } catch (e) { /* nessuna etichetta da aggiornare */ }
    return layout;
  }

  function setLayout(value) {
    try { localStorage.setItem(LAYOUT_KEY, String(value)); } catch (e) { /* navigazione privata */ }
    return applyLayout(value);
  }

  function isDesktop() {
    return typeof document !== 'undefined' && document.documentElement.getAttribute('data-layout') === 'desktop';
  }

  function boot() {
    try {
      setWorkspace(readWorkspace(), false);
      setMode(preference(), false);
      applyFont(readFont(), false);
      /* «Sito desktop» su iPhone e iPad: iOS cambia **solo** lo user-agent e
         tiene il viewport del telefono, quindi i punti di rottura del foglio di
         stile non scattavano e la pagina restava mobile. Qui la scelta si legge
         dallo user-agent (Macintosh senza «Mobile/») e il viewport si fissa a
         1180 px: la struttura torna quella del computer, con lo zoom per
         leggerla. La preferenza esplicita (`fc_layout`, o `?layout=`) vince. */
      applyLayout(layoutChoice());
      if (!watching && typeof window !== 'undefined') {
        watching = true;
        systemMedia = window.matchMedia ? window.matchMedia('(prefers-color-scheme: dark)') : null;
        if (systemMedia && systemMedia.addEventListener) systemMedia.addEventListener('change', function () {
          if (preference() === 'system') setMode('system', false);
        });
        window.addEventListener('storage', function (event) {
          if (event.key === STORAGE_KEY || event.key === null) currentSitePalette = null;
          if (event.key === WORKSPACE_KEY || event.key === null) setWorkspace(readWorkspace(), false);
          if (event.key === FONT_KEY || event.key === null) applyFont(readFont(), false);
          if (event.key === 'fc_theme' || event.key === STORAGE_KEY || event.key === null) setMode(preference(), false);
        });
        document.addEventListener('change', function (event) {
          if (event.target.matches('[data-workspace-preference]')) setWorkspace(event.target.value);
          if (event.target.matches('[data-font-preference]')) applyFont(event.target.value);
        });
      }
    } catch (e) { /* si resta sui valori del foglio di stile */ }
  }

  /* Imposta e ricorda la tavolozza (salvata nell'archivio dall'amministratore). */
  function setPalette(base) {
    var p = normalizePalette(base);
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(p)); } catch (e) { /* navigazione privata */ }
    currentSitePalette = p;
    refreshMode();
    return p;
  }

  function refreshMode() { apply(workspacePalette(currentSitePalette || stored()), currentMode()); }

  return {
    DEFAULT_PALETTE: DEFAULT_PALETTE,
    isHex: isHex,
    normalizePalette: normalizePalette,
    mix: mix,
    contrast: contrast,
    luminance: luminance,
    tokens: tokens,
    warnings: warnings,
    apply: apply,
    boot: boot,
    preference: preference,
    setMode: setMode,
    setPalette: setPalette,
    refreshMode: refreshMode,
    stored: stored,
    workspace: workspace,
    workspaceId: workspaceId,
    workspaceInfo: workspaceInfo,
    setWorkspace: setWorkspace,
    workspacePicker: workspacePicker,
    workspaceOptions: workspaceOptions,
    fontPicker: fontPicker,
    applyFont: applyFont,
    readFont: readFont,
    DESKTOP_WIDTH: DESKTOP_WIDTH,
    decideLayout: decideLayout,
    layoutChoice: layoutChoice,
    applyLayout: applyLayout,
    setLayout: setLayout,
    isDesktop: isDesktop
  };
});
