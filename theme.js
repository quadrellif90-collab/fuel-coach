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

  /* La tavolozza Pedale Bellariese: il fondo carta freddo, il blu cyano
     dell'accento (--cyano-dark di Pedale) e il nero della scritta. Il turchese
     e il verde del club restano i due accenti di marca. */
  var DEFAULT_PALETTE = { cream: '#EEF3F5', red: '#0066B3', charcoal: '#001319' };
  /* Le tavolozze di casa di prima si leggono come la tavolozza nuova. */
  var PREVIOUS_PALETTES = [
    { cream: '#F2E8D5', red: '#4C6427', charcoal: '#13253A' },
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

  /* Variabili CSS (senza il prefisso --) della tavolozza Pedale Bellariese. */
  function tokens(base) {
    var p = normalizePalette(base);
    /* Fondo carta freddo e carta chiara per le superfici. */
    var cream = p.cream;
    var card = mix(cream, WHITE, 0.9);
    var darkBg = luminance(cream) < 0.5;
    var inkColor = ensureContrast(p.charcoal, cream, 7, darkBg ? WHITE : BLACK);
    var accent = ensureContrast(p.red, cream, 4.5, darkBg ? WHITE : BLACK);
    /* Avvisi e pericolo: ambra di Pedale per gli avvisi, rosso del club. */
    var gold = '#92400E';
    var ok = '#00695C';
    var danger = '#A62C21';
    /* Il blu cyano dei collegamenti e dei riferimenti. */
    var navy = '#0066B3';
    /* Pannello nero della scritta: la superficie scura di Pedale. */
    var panel = p.charcoal;
    /* I due accenti di marca di Pedale: turchese e verde. */
    var cyan = '#1DBECF';
    var verde = '#00FABC';
    var t = {};

    t['bg'] = cream;
    t['card'] = card;
    t['ink'] = inkColor;
    t['muted'] = ensureContrast(mix(inkColor, cream, 0.32), cream, 4.5, darkBg ? WHITE : inkColor);
    t['line'] = mix(cream, p.charcoal, 0.12);
    t['line-strong'] = mix(cream, p.charcoal, 0.22);
    t['accent'] = accent;
    t['accent-dark'] = mix(accent, BLACK, 0.22);
    t['accent-soft'] = mix(cream, p.red, 0.10);
    t['accent-ink'] = readableOn(accent);
    t['hi'] = mix(p.red, WHITE, 0.45);
    t['cyan'] = cyan;
    t['verde'] = verde;
    t['hover'] = mix(cream, p.charcoal, 0.05);
    t['strong'] = mix(cream, p.charcoal, 0.22);
    t['tag-bg'] = mix(cream, p.charcoal, 0.08);
    t['seg'] = mix(cream, p.charcoal, 0.07);
    t['field'] = mix(cream, WHITE, 0.5);
    t['alt-bg'] = mix(cream, p.red, 0.05);
    t['alt-line'] = mix(cream, p.red, 0.22);
    t['notice-bg'] = mix(cream, p.charcoal, 0.04);
    t['notice-line'] = mix(cream, p.charcoal, 0.16);
    t['notice-ink'] = mix(inkColor, cream, 0.18);
    t['notice-strong'] = mix(accent, BLACK, 0.22);
    t['panel'] = panel;
    t['panel-2'] = mix(panel, WHITE, 0.08);
    t['panel-line'] = mix(panel, WHITE, 0.16);
    t['panel-ink'] = mix(cream, WHITE, 0.72);
    t['panel-muted'] = ensureContrast(mix(cream, p.charcoal, 0.45), panel, 4.5, WHITE);
    t['panel-accent'] = ensureContrast(accent, panel, 4.5, WHITE);
    /* Vetro: superfici traslucide bianche, filo scuro tenue, luce in alto. */
    t['glass'] = 'rgba(255,255,255,.55)';
    t['glass-strong'] = 'rgba(255,255,255,.78)';
    t['glass-panel'] = 'rgba(' + rgb(panel).join(',') + ',.88)';
    t['glass-line'] = 'rgba(' + rgb(p.charcoal).join(',') + ',.10)';
    t['glass-hi'] = 'rgba(255,255,255,.72)';
    t['glow'] = 'rgba(' + rgb(cyan).join(',') + ',.14)';
    t['glow-2'] = 'rgba(' + rgb(verde).join(',') + ',.09)';
    /* Ombre della tavolozza: il nero della scritta, non un blu fisso. */
    var inkRgb = rgb(inkColor).join(',');
    t['shadow'] = '0 1px 2px rgba(' + inkRgb + ',.06), 0 18px 40px -24px rgba(' + inkRgb + ',.35)';
    t['shadow-lg'] = '0 24px 48px -24px rgba(' + inkRgb + ',.55)';
    t['gold'] = gold;
    t['gold-soft'] = mix(cream, gold, 0.16);
    t['ok'] = ok;
    t['ok-soft'] = mix(cream, ok, 0.14);
    t['danger'] = danger;
    t['danger-soft'] = mix(cream, danger, 0.12);
    t['navy'] = ensureContrast(navy, cream, 4.5, BLACK);
    return t;
  }

  /* Avvisi di leggibilità per chi sceglie i colori (non bloccanti). */
  function warnings(base) {
    var p = normalizePalette(base);
    var out = [];
    if (contrast(p.charcoal, p.cream) < 4.5) out.push('Il nero della scritta è poco leggibile sul fondo: il testo verrà scurito automaticamente.');
    if (contrast(p.red, p.cream) < 3) out.push('Il blu dell’accento ha poco contrasto con il fondo: i pulsanti verranno scuriti automaticamente.');
    if (luminance(p.cream) < 0.5) out.push('Il fondo è molto scuro: scegli una tinta più chiara per lo sfondo.');
    if (luminance(p.charcoal) > 0.25) out.push('Il nero della scritta è piuttosto chiaro: il menu laterale potrebbe risultare poco contrastato.');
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

  function boot() {
    try {
      applyFont(readFont(), false);
      refresh();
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
    fontPicker: fontPicker,
    applyFont: applyFont,
    readFont: readFont
  };
});
