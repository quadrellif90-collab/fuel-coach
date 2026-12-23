/* Fuel Coach — tavolozza del sito.
   Una tavolozza sola, dai tre colori di base configurabili dall'amministratore
   (panna, verde e blu notte): il fondo panna del tema chiaro, il pannello blu
   notte del tema scuro, l'accento del tema atleta e l'oro del banco di lavoro.
   Da questi si ricavano tutte le variabili CSS, garantendo un contrasto leggibile
   tra testo e sfondo. Lo stesso file serve al browser (window.FCTheme) e ai test
   (require). */
(function (root, factory) {
  if (typeof module !== 'undefined' && module.exports) module.exports = factory();
  else {
    root.FCTheme = factory();
    /* Nel browser la tavolozza si applica subito, prima che il resto del documento
       si disegni: prima lo faceva uno script inline in `index.html`, ma la CSP non
       può permettere gli script inline senza aprire la porta all'XSS. La chiamata
       sta qui, nel file che è già servito da `/theme.js`. Sotto `require` (i test)
       non gira: lì non c'è nessun documento da colorare. */
    if (root.FCTheme && root.FCTheme.boot) root.FCTheme.boot();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  /* La tavolozza sola: il fondo panna del tema chiaro, l'accento del tema atleta
     (verde) e il pannello blu notte del tema scuro. L'oro resta quello del
     banco di lavoro. */
  var DEFAULT_PALETTE = { cream: '#F2E8D5', red: '#4C6427', charcoal: '#13253A' };
  /* Le tavolozze di casa di prima si leggono come la tavolozza sola. */
  var PREVIOUS_PALETTES = [
    { cream: '#F2E8D5', red: '#A3261E', charcoal: '#1A2331' },
    { cream: '#E8F0F6', red: '#00675F', charcoal: '#13253A' }
  ];
  var HEX = /^#[0-9a-f]{6}$/i;
  var WHITE = '#FFFFFF';
  var BLACK = '#000000';
  var STORAGE_KEY = 'fc_palette';

  function isHex(value) { return typeof value === 'string' && HEX.test(value.trim()); }

  function normalizePalette(input) {
    var out = {};
    ['cream', 'red', 'charcoal'].forEach(function (key) {
      var value = input && typeof input[key] === 'string' ? input[key].trim() : '';
      out[key] = HEX.test(value) ? value.toUpperCase() : DEFAULT_PALETTE[key];
    });
    var previous = PREVIOUS_PALETTES.some(function (palette) {
      return ['cream', 'red', 'charcoal'].every(function (key) { return out[key] === palette[key]; });
    });
    return previous ? Object.assign({}, DEFAULT_PALETTE) : out;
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

  /* Variabili CSS (senza il prefisso --) della tavolozza sola. */
  function tokens(base) {
    var p = normalizePalette(base);
    /* Fondo panna del tema chiaro. */
    var cream = mix(p.cream, WHITE, 0.82);
    var card = mix(cream, WHITE, 0.9);
    var inkColor = ensureContrast(p.charcoal, cream, 7, BLACK);
    var accent = ensureContrast(p.red, cream, 4.5, BLACK);
    /* Oro del banco di lavoro. */
    var gold = '#855200';
    var ok = '#2F6F4A';
    var danger = '#9B1C1C';
    /* Il blu di Roma: i collegamenti e i titoli lo usano, le azioni restano
       dell'accento. Non è un quarto colore di base configurabile. */
    var navy = '#1E3A5F';
    /* Pannello blu notte del tema scuro. */
    var panel = mix(p.charcoal, BLACK, 0.34);
    var t = {};

    t['bg'] = cream;
    t['bg-deep'] = mix(cream, p.charcoal, 0.04);
    t['card'] = card;
    t['ink'] = inkColor;
    t['muted'] = ensureContrast(mix(inkColor, cream, 0.32), cream, 4.5, inkColor);
    t['line'] = mix(cream, p.charcoal, 0.12);
    t['line-strong'] = mix(cream, p.charcoal, 0.22);
    t['accent'] = accent;
    t['accent-dark'] = mix(accent, BLACK, 0.22);
    t['accent-lift'] = mix(accent, WHITE, 0.12);
    t['accent-soft'] = mix(cream, p.red, 0.14);
    t['accent-ink'] = readableOn(accent);
    t['hi'] = mix(p.red, WHITE, 0.4);
    t['hover'] = mix(cream, p.charcoal, 0.05);
    t['strong'] = mix(cream, p.charcoal, 0.22);
    t['tag-bg'] = mix(cream, p.charcoal, 0.08);
    t['seg'] = mix(cream, p.charcoal, 0.07);
    t['field'] = mix(cream, WHITE, 0.5);
    t['alt-bg'] = mix(cream, p.red, 0.06);
    t['alt-line'] = mix(cream, p.red, 0.28);
    t['notice-bg'] = mix(cream, p.red, 0.07);
    t['notice-line'] = mix(cream, p.red, 0.22);
    t['notice-ink'] = mix(inkColor, cream, 0.18);
    t['notice-strong'] = mix(accent, BLACK, 0.22);
    t['panel'] = panel;
    t['panel-2'] = mix(p.charcoal, BLACK, 0.1);
    t['panel-line'] = mix(p.charcoal, cream, 0.1);
    t['panel-ink'] = mix(cream, WHITE, 0.35);
    t['panel-muted'] = ensureContrast(mix(cream, p.charcoal, 0.45), panel, 4.5, WHITE);
    t['panel-accent'] = ensureContrast(mix(accent, WHITE, 0.3), panel, 4.5, WHITE);
    /* Vetro: superfici traslucide ricavate dalla tavolozza sola. Le superfici
       grandi sfocano ciò che sta dietro; i comandi portano solo il velo. */
    t['glass'] = 'rgba(' + rgb(card).join(',') + ',.84)';
    t['glass-strong'] = 'rgba(' + rgb(card).join(',') + ',.95)';
    t['glass-panel'] = 'rgba(' + rgb(panel).join(',') + ',.94)';
    t['glass-line'] = 'rgba(' + rgb(p.charcoal).join(',') + ',.16)';
    t['glass-hi'] = 'rgba(' + rgb(WHITE).join(',') + ',.65)';
    t['avatar-bg'] = mix(cream, p.red, 0.2);
    t['glow'] = mix(cream, p.red, 0.1);
    t['glow-2'] = mix(cream, p.red, 0.08);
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
    if (contrast(p.red, p.cream) < 3) out.push('Il verde ha poco contrasto con la panna: i pulsanti verranno scuriti automaticamente.');
    if (luminance(p.cream) < 0.5) out.push('La panna è molto scura: scegli una tinta più chiara per lo sfondo.');
    if (luminance(p.charcoal) > 0.25) out.push('Il blu notte è piuttosto chiaro: il menu laterale potrebbe risultare poco contrastato.');
    /* Anche i token derivati e i colori di avviso: il testo piccolo deve
       restare sopra 4,5:1 sul suo sfondo. */
    var pairs = [
      ['ink', 'bg', 'il testo sullo sfondo'],
      ['muted', 'bg', 'il testo secondario sullo sfondo'],
      ['gold', 'gold-soft', 'gli avvisi oro sul loro sfondo'],
      ['danger', 'danger-soft', 'gli avvisi rossi sul loro sfondo'],
      ['ok', 'ok-soft', 'gli esiti verdi sul loro sfondo'],
      ['accent-ink', 'accent', 'il testo dei pulsanti principali'],
      ['panel-muted', 'panel', 'il testo secondario del menu'],
      ['panel-accent', 'panel', 'l’accento del menu sul pannello']
    ];
    var derived = tokens(p);
    pairs.forEach(function (pair) {
      if (contrast(derived[pair[0]], derived[pair[1]]) < 4.5) {
        out.push('Contrasto basso: ' + pair[2] + ' scende sotto 4,5:1.');
      }
    });
    return out;
  }

  function apply(base, doc) {
    var d = doc || (typeof document !== 'undefined' ? document : null);
    if (!d) return null;
    var el = d.documentElement;
    var current = tokens(base);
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

  var currentSitePalette = null;
  var watching = false;

  function refresh() { apply(currentSitePalette || stored()); }

  /* Imposta e ricorda la tavolozza (salvata nell'archivio dall'amministratore). */
  function setPalette(base) {
    var p = normalizePalette(base);
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(p)); } catch (e) { /* navigazione privata */ }
    currentSitePalette = p;
    refresh();
    return p;
  }

  /* La tavolozza è una sola: il vecchio nome resta per compatibilità. */
  function workspace() { return 'classic'; }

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
      applyFont(readFont(), false);
      refresh();
      /* «Sito desktop» su iPhone e iPad: iOS cambia **solo** lo user-agent e
         tiene il viewport del telefono, quindi i punti di rottura del foglio di
         stile non scattavano e la pagina restava mobile. Qui la scelta si legge
         dallo user-agent (Macintosh senza «Mobile/») e il viewport si fissa a
         1180 px: la struttura torna quella del computer, con lo zoom per
         leggerla. La preferenza esplicita (`fc_layout`, o `?layout=`) vince. */
      applyLayout(layoutChoice());
      if (!watching && typeof window !== 'undefined') {
        watching = true;
        window.addEventListener('storage', function (event) {
          if (event.key === STORAGE_KEY || event.key === null) { currentSitePalette = null; refresh(); }
          if (event.key === FONT_KEY || event.key === null) applyFont(readFont(), false);
        });
        document.addEventListener('change', function (event) {
          if (event.target.matches('[data-font-preference]')) applyFont(event.target.value);
        });
      }
    } catch (e) { /* si resta sui valori del foglio di stile */ }
  }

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
    setPalette: setPalette,
    refresh: refresh,
    stored: stored,
    workspace: workspace,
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
