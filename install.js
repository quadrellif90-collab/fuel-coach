'use strict';

/* Installazione sul telefono. La decisione è «si resta PWA» (M15-02), quindi
   l'app deve dire **come** si installa invece di sperare che il browser lo
   proponga: senza questa schermata la promessa «installabile» del README è vera
   solo per chi conosce il menù del browser.
   Android e desktop offrono l'evento `beforeinstallprompt`: il piano mostra il
   pulsante **solo** quando l'evento c'è davvero. Su iPhone e iPad Safari non ha
   quell'evento: il piano scrive i due passi veri (Condividi → Aggiungi a Home)
   invece di un pulsante che non farebbe niente. Già installata (icona sulla
   schermata Home) non si chiede più niente, e «Non ora» vale trenta giorni.
   Logica pura: nessun accesso al browser, così `test/install.test.js` la prova. */

(function (root, factory) {
  if (typeof module !== 'undefined' && module.exports) module.exports = factory();
  else root.FCInstall = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const DISMISS_DAYS = 30;
  const DAY_MS = 86400000;

  function num(value) {
    const n = Number(value);
    return Number.isFinite(n) ? n : NaN;
  }

  /** Piattaforma dal testo del browser: «iphone», «ipad», «android», «desktop» o «altro».
   * @param {string} value user agent o piattaforma dichiarata dal browser
   * @returns {string} una delle quattro famiglie (iPad prima di iPhone)
   */
  function normalizePlatform(value) {
    const text = String(value || '').toLowerCase();
    if (/ipad|ipod/.test(text)) return 'ipad';
    if (/iphone|ios/.test(text)) return 'iphone';
    if (/android/.test(text)) return 'android';
    if (/macintosh|mac os|windows|linux|cros/.test(text)) return 'desktop';
    return 'altro';
  }

  /* Il pulsante dell'installazione lo offre il browser: senza evento non si
     finge un pulsante. Su iOS il menù di Safari è l'unica via, e va scritto. */
  const IOS_STEPS = [
    'Apri questa pagina in Safari',
    'Tocca Condividi (il quadrato con la freccia in su)',
    'Scegli «Aggiungi a Home»',
    'Tocca «Aggiungi»'
  ];

  /** Piano di installazione: cosa mostrare in Profilo e cosa scrivere.
   * @param {object} input `{ standalone, prompt, platform, touch, dismissedAt, now }`
   * @returns {object} `{ show, kind, title, label, steps, note }`
   */
  function plan(input) {
    const o = input && typeof input === 'object' ? input : {};
    if (o.standalone === true) {
      return { show: false, kind: 'installata', title: 'App installata', label: '', steps: [], note: 'L’app è già sulla schermata Home: si apre da lì.' };
    }
    const now = num(o.now);
    const dismissedAt = num(o.dismissedAt);
    if (Number.isFinite(now) && Number.isFinite(dismissedAt) && dismissedAt > 0 && now - dismissedAt < DISMISS_DAYS * DAY_MS) {
      return { show: false, kind: 'rimandata', title: 'Installa l’app', label: '', steps: [], note: 'Puoi installarla quando vuoi da Profilo.' };
    }
    if (o.prompt === true) {
      return {
        show: true, kind: 'pulsante', title: 'Installa l’app', label: 'Installa l’app', steps: [],
        note: 'Un’icona sulla schermata Home: l’app si apre da lì, senza cercarla nel browser.'
      };
    }
    let platform = normalizePlatform(o.platform);
    /* iPadOS 13 e successivi si presentano come un Mac: con più di un punto di
       tocco è un iPad, e senza evento il menù di Safari resta l'unica via. */
    if (platform === 'desktop' && Number(o.touch) > 1) platform = 'ipad';
    if (platform === 'iphone' || platform === 'ipad') {
      return {
        show: true, kind: 'istruzioni', title: 'Installa l’app', label: '', steps: IOS_STEPS,
        note: platform === 'ipad'
          ? 'Su iPad solo Safari installa un sito: in un’altra app il menù non c’è.'
          : 'Su iPhone solo Safari installa un sito: in un’altra app il menù non c’è.'
      };
    }
    if (platform === 'android' || platform === 'desktop') {
      /* Il browser non offre la scelta (Firefox, per esempio): il riquadro dice
         quale browser la offre, invece di sparire con una nota che nessuno legge. */
      return {
        show: true, kind: 'browser', title: 'Installa l’app', label: '', steps: [],
        note: platform === 'android'
          ? 'Questo browser non offre l’installazione: apri l’app in Chrome, tocca il menù ⋮ e scegli «Installa app».'
          : 'Questo browser non offre l’installazione: apri l’app in Chrome o Edge e usa «Installa» dalla barra degli indirizzi.'
      };
    }
    return {
      show: false, kind: 'nessuna', title: 'Installa l’app', label: '', steps: [],
      note: 'Questo browser non offre l’installazione: usa Chrome, Edge o Safari.'
    };
  }

  return {
    DISMISS_DAYS: DISMISS_DAYS,
    IOS_STEPS: IOS_STEPS,
    normalizePlatform: normalizePlatform,
    plan: plan
  };
});
