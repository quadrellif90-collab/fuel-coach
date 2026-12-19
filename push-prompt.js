'use strict';

/* Avviso per il permesso del Web Push. Il permesso del browser non si chiede
   all'ingresso: si propone dopo un avviso perso mentre l'app era chiusa, con
   una riga che spiega perché. Su iPhone il push arriva solo con l'app aggiunta
   alla schermata di avvio (iOS 16.4+): lo si dice lì. Logica pura: nessun
   accesso al browser, così `test/push.test.js` la prova. */

(function (root, factory) {
  if (typeof module !== 'undefined' && module.exports) module.exports = factory();
  else root.FCPushPrompt = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const IOS_NOTE = 'Su iPhone serve l’app aggiunta alla schermata di avvio (iOS 16.4).';

  /** Il testo viene da iPhone o iPad, compreso iPadOS che si presenta come Mac. */
  function isIosPlatform(platform, touch) {
    const text = String(platform || '').toLowerCase();
    if (/iphone|ipad|ipod|ios/.test(text)) return true;
    return /macintosh/.test(text) && Number(touch) > 1;
  }

  /** Un avviso perso: non letto, creato prima dell'apertura dell'app oppure
   *  durante una fascia in cui l'app non era in primo piano.
   * @param {object} notification riga `{ created, read }`
   * @param {object} context `{ openedAt, away: [{ from, to }] }`
   * @returns {boolean}
   */
  function isMissed(notification, context) {
    if (!notification || notification.read) return false;
    const at = Number(notification.created) || 0;
    if (!at) return false;
    const c = context && typeof context === 'object' ? context : {};
    const openedAt = Number(c.openedAt) || 0;
    if (openedAt && at <= openedAt) return true;
    const away = Array.isArray(c.away) ? c.away : [];
    return away.some(function (range) {
      if (!range || typeof range !== 'object') return false;
      return at >= Number(range.from) && at <= Number(range.to);
    });
  }

  function hasMissed(notifications, context) {
    return (Array.isArray(notifications) ? notifications : []).some(function (row) {
      return isMissed(row, context);
    });
  }

  /** Cosa mostrare dopo un avviso perso.
   * @param {object} input `{ missed, supported, permission, subscribed, platform, touch, standalone }`
   * @returns {object} `{ show, text, action, label }` — `action`: `ask`, `profile` o vuoto
   */
  function plan(input) {
    const o = input && typeof input === 'object' ? input : {};
    const empty = { show: false, text: '', action: '', label: '' };
    if (!o.missed) return empty;
    const ios = isIosPlatform(o.platform, o.touch);
    const standalone = o.standalone === true;
    if (!o.supported) {
      if (ios) {
        return {
          show: true,
          text: 'Hai perso un avviso mentre l’app era chiusa. Su iPhone il push arriva solo con l’app aggiunta alla schermata di avvio e iOS 16.4: installala da Profilo.',
          action: standalone ? '' : 'profile',
          label: standalone ? '' : 'Apri Profilo'
        };
      }
      return {
        show: true,
        text: 'Hai perso un avviso mentre l’app era chiusa. Questo browser non offre gli avvisi ad app chiusa: gli avvisi restano nell’app.',
        action: '', label: ''
      };
    }
    if (o.subscribed === true) return empty;
    if (o.permission === 'denied') {
      return {
        show: true,
        text: 'Hai perso un avviso mentre l’app era chiusa. Il browser ha bloccato gli avvisi sul telefono: riattivali dalle impostazioni del sito.',
        action: '', label: ''
      };
    }
    if (o.permission === 'granted' && o.subscribed !== false) return empty;
    return {
      show: true,
      text: 'Hai perso un avviso mentre l’app era chiusa: attiva gli avvisi sul telefono per riceverli anche ad app chiusa. Il browser chiederà il permesso. ' + IOS_NOTE,
      action: 'ask',
      label: 'Attiva avvisi'
    };
  }

  return {
    IOS_NOTE: IOS_NOTE,
    isIosPlatform: isIosPlatform,
    isMissed: isMissed,
    hasMissed: hasMissed,
    plan: plan
  };
});
