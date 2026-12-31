'use strict';

/* Misura della memoria per la prova dell'istanza: separa ciò che il servizio
   trattiene davvero (heap usato dopo GC, memoria esterna/Buffer, memoria nativa
   del processo) dalla capacità che il motore V8 si riserva (heapTotal) e dal
   rumore dell'allocatore. Le soglie restano al 5% sul valore iniziale per ogni
   componente viva; il solo RSS non è più una soglia al 5% perché include la
   capacità heapTotal, che V8 può espandere senza trattenere oggetti.
   Logica pura: nessuna lettura del disco, nessun processo, nessuna rete. */

const MB = 1048576;
const FIELDS = ['rss', 'heapTotal', 'heapUsed', 'external', 'arrayBuffers'];

const LIMITS = Object.freeze({
  /* Stessa soglia del 5% della prova originale, applicata allo heap usato
     dopo GC (oggetti JS vivi) invece che al solo RSS. */
  heapUsedGrowth: 0.05,
  /* La memoria esterna (Buffer, TypedArray, oggetti C++ legati a JS) parte da
     pochi MB: il 5% del valore iniziale sarebbe sotto la risoluzione pratica
     della misura, quindi vale il maggiore fra il 5% e 0,5 MB. */
  externalGrowth: 0.05,
  externalMinMb: 0.5,
  /* Memoria nativa/allocatore (RSS meno heapTotal ed external): stessa regola
     del 5% con un minimo di 1 MB; la tolleranza cresce se heapTotal si riduce,
     perché quella memoria resta nel processo finché l'allocatore non la rende. */
  nativeGrowth: 0.05,
  nativeMinMb: 1,
  /* Limite dichiarato dell'applicazione (/opsz e pannello Sistema): non è una
     soglia di crescita, ma il tetto oltre il quale l'istanza avvisa. */
  rssThresholdMb: 256
});

function isObject(value) {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}

function byteValue(value) {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? n : 0;
}

function mbText(bytes) {
  return (Number(bytes) / MB).toFixed(2);
}

/* Traduce i byte in MB con due decimali, per i messaggi e i registri. */
function toMb(bytes) {
  return Math.round((Number(bytes) || 0) / MB * 100) / 100;
}

function normalizeSample(usage) {
  if (!isObject(usage)) throw new Error('campione di memoria non valido');
  const rss = byteValue(usage.rss);
  const heapTotal = byteValue(usage.heapTotal);
  const heapUsed = byteValue(usage.heapUsed);
  const external = byteValue(usage.external);
  const arrayBuffers = byteValue(usage.arrayBuffers);
  if (!rss || !heapTotal || !heapUsed) throw new Error('campione di memoria incompleto');
  return {
    rss: rss,
    heapTotal: heapTotal,
    heapUsed: heapUsed,
    external: external,
    arrayBuffers: arrayBuffers,
    /* Stima della memoria che non è né heap V8 né memoria esterna tracciata:
       include binario, stack, librerie condivise e arene dell'allocatore. */
    native: Math.max(0, rss - heapTotal - external)
  };
}

function median(values) {
  const sorted = values.slice().sort(function (a, b) { return a - b; });
  const middle = Math.floor(sorted.length / 2);
  if (sorted.length % 2 === 1) return sorted[middle];
  return Math.round((sorted[middle - 1] + sorted[middle]) / 2);
}

/* Riassume più campioni con la mediana: un singolo picco dell'allocatore o un
   giro di GC più lento non sposta il valore usato dal verdetto. Minimo,
   massimo e dispersione restano nel referto per capire la variabilità. */
function summarize(samples) {
  if (!Array.isArray(samples) || samples.length === 0) {
    throw new Error('servono almeno un campione di memoria');
  }
  const normalized = samples.map(normalizeSample);
  const fields = {};
  FIELDS.concat(['native']).forEach(function (key) {
    const values = normalized.map(function (sample) { return sample[key]; });
    const sorted = values.slice().sort(function (a, b) { return a - b; });
    fields[key] = {
      median: median(values),
      min: sorted[0],
      max: sorted[sorted.length - 1],
      spread: sorted[sorted.length - 1] - sorted[0]
    };
  });
  let maxSpread = 0;
  Object.keys(fields).forEach(function (key) {
    if (fields[key].spread > maxSpread) maxSpread = fields[key].spread;
  });
  return { count: normalized.length, fields: fields, maxSpread: maxSpread };
}

function growthOf(base, after) {
  if (base > 0) return (after - base) / base;
  return after > 0 ? Infinity : 0;
}

function percentText(value) {
  if (!Number.isFinite(value)) return 'n/d';
  const sign = value > 0 ? '+' : '';
  return sign + (value * 100).toFixed(2) + '%';
}

function describeGrowth(check) {
  const label = check.key === 'heapUsed' ? 'heapUsed'
    : check.key === 'external' ? 'external'
      : check.key === 'native' ? 'nativo' : check.key;
  const allowance = check.key === 'heapUsed'
    ? 'limite 5%'
    : check.key === 'external'
      ? 'limite 5% o 0,50 MB'
      : 'limite 5% o 1,00 MB' + (check.heapShrinkCompensation > 0 ? ' + compensazione heapTotal' : '');
  return label + ' ' + mbText(check.base) + '→' + mbText(check.after) + ' MB (' +
    percentText(check.growth) + ', ' + (check.ok ? 'OK' : 'FALLITO') + '; ' + allowance +
    ', ammesso +' + mbText(check.allowance) + ' MB)';
}

/* Valuta la serie di campioni dopo la raccolta dei rifiuti. I controlli sono:
   - heapUsed: crescita ≤ 5% del valore iniziale (oggetti JS trattenuti);
   - external: crescita ≤ 5% o 0,5 MB (Buffer e memoria esterna);
   - nativo: crescita ≤ 5% o 1 MB, con compensazione se heapTotal si riduce;
   - RSS: resta sotto la soglia dichiarata di 256 MB.
   Il RSS viene riportato con la sua crescita e con quella di heapTotal, così
   un aumento dovuto alla capacità V8 non viene scambiato per una perdita. */
function evaluate(baselineSamples, afterSamples, options) {
  const custom = isObject(options) ? options : {};
  const limits = Object.assign({}, LIMITS, custom);
  const baseline = summarize(baselineSamples);
  const after = summarize(afterSamples);
  const base = baseline.fields;
  const current = after.fields;
  const delta = {};
  const growth = {};
  FIELDS.concat(['native']).forEach(function (key) {
    delta[key] = current[key].median - base[key].median;
    growth[key] = growthOf(base[key].median, current[key].median);
  });
  const heapAllowance = base.heapUsed.median * limits.heapUsedGrowth;
  const externalAllowance = Math.max(base.external.median * limits.externalGrowth, limits.externalMinMb * MB);
  const heapShrink = Math.max(0, -delta.heapTotal);
  const nativeAllowance = Math.max(base.native.median * limits.nativeGrowth, limits.nativeMinMb * MB) + heapShrink;
  const rssLimit = limits.rssThresholdMb * MB;
  const checks = [
    {
      key: 'heapUsed', kind: 'growth',
      base: base.heapUsed.median, after: current.heapUsed.median,
      delta: delta.heapUsed, growth: growth.heapUsed,
      allowance: heapAllowance, ok: delta.heapUsed <= heapAllowance + 1
    },
    {
      key: 'external', kind: 'growth',
      base: base.external.median, after: current.external.median,
      delta: delta.external, growth: growth.external,
      allowance: externalAllowance, ok: delta.external <= externalAllowance + 1
    },
    {
      key: 'native', kind: 'growth',
      base: base.native.median, after: base.native.median + delta.native,
      delta: delta.native, growth: growthOf(base.native.median, base.native.median + delta.native),
      allowance: nativeAllowance, heapShrinkCompensation: heapShrink,
      ok: delta.native <= nativeAllowance + 1
    },
    {
      key: 'rssThreshold', kind: 'limit',
      base: current.rss.median, after: current.rss.median, delta: 0, growth: 0,
      allowance: rssLimit, ok: current.rss.median <= rssLimit + 1
    }
  ];
  const failed = checks.filter(function (check) { return !check.ok; });
  let explanation;
  if (failed.length) {
    explanation = 'superato: ' + failed.map(function (check) { return check.key; }).join(', ');
  } else if (delta.rss > 0) {
    if (delta.heapTotal > 0 && delta.heapTotal >= delta.rss) {
      explanation = 'crescita RSS spiegata dalla capacità heapTotal (V8): +' + mbText(delta.heapTotal) +
        ' MB di heapTotal a fronte di +' + mbText(delta.rss) + ' MB di RSS';
    } else if (delta.heapTotal > 0 && delta.heapTotal >= delta.rss * 0.5) {
      explanation = 'crescita RSS in gran parte spiegata da heapTotal (+' + mbText(delta.heapTotal) +
        ' MB) e in parte da memoria nativa/allocatore entro i limiti';
    } else {
      explanation = 'crescita RSS (+' + mbText(delta.rss) + ' MB) entro i limiti, heapTotal +' +
        mbText(Math.max(0, delta.heapTotal)) + ' MB';
    }
  } else {
    explanation = delta.rss < 0 ? 'RSS in calo' : 'memoria stabile';
  }
  return {
    ok: failed.length === 0,
    checks: checks,
    failed: failed.map(function (check) { return check.key; }),
    baseline: baseline,
    after: after,
    delta: delta,
    growth: growth,
    limits: limits,
    explanation: explanation
  };
}

/* Referto compatto ma completo su una riga: finisce nel messaggio
   dell'asserzione, quindi anche nel log della CI senza dover rileggere il TAP. */
function formatVerdict(verdict) {
  if (!isObject(verdict) || !Array.isArray(verdict.checks)) return 'referto memoria non disponibile';
  const base = verdict.baseline.fields;
  const after = verdict.after.fields;
  const growthChecks = verdict.checks.filter(function (check) { return check.kind === 'growth'; });
  const rssCheck = verdict.checks.filter(function (check) { return check.key === 'rssThreshold'; })[0];
  const parts = growthChecks.map(describeGrowth);
  parts.push('RSS ' + mbText(base.rss.median) + '→' + mbText(after.rss.median) + ' MB (' +
    percentText(verdict.growth.rss) + '; heapTotal ' + mbText(base.heapTotal.median) + '→' +
    mbText(after.heapTotal.median) + ' MB, Δ ' + (verdict.delta.heapTotal >= 0 ? '+' : '') +
    mbText(verdict.delta.heapTotal) + ' MB; arrayBuffers ' + mbText(base.arrayBuffers.median) + '→' +
    mbText(after.arrayBuffers.median) + ' MB)');
  if (rssCheck) {
    parts.push('soglia RSS ' + mbText(rssCheck.allowance) + ' MB ' + (rssCheck.ok ? 'OK' : 'FALLITO'));
  }
  parts.push('campioni ' + verdict.baseline.count + '+' + verdict.after.count +
    ', dispersione massima ' + mbText(Math.max(verdict.baseline.maxSpread, verdict.after.maxSpread)) + ' MB');
  parts.push('esito ' + (verdict.ok ? 'OK' : 'FALLITO') + ' — ' + verdict.explanation);
  return parts.join(' · ');
}

module.exports = {
  MB: MB,
  LIMITS: LIMITS,
  FIELDS: FIELDS,
  normalizeSample: normalizeSample,
  summarize: summarize,
  evaluate: evaluate,
  formatVerdict: formatVerdict,
  toMb: toMb
};
