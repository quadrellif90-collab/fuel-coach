'use strict';

/* Test del sudore: peso prima, peso dopo, liquidi bevuti, durata. Da qui si
   ricava **quanto** si suda e quanto bere all'ora. Il **sodio** non si ricava:
   senza un test con il cerotto (o un'analisi del sudore) non si conosce la
   concentrazione, e inventarla sarebbe il tipo di numero che in gara fa danni.
   Logica pura: nessun accesso all'archivio, così `test/sweat.test.js` la prova. */

function num(value) {
  const n = Number(value);
  return Number.isFinite(n) ? n : NaN;
}

/* Restituisce il tasso in ml/h, la perdita totale e la disidratazione in
   percentuale del peso, più una indicazione pratica: quanto bere all'ora
   (l'80% del tasso, perché bere tutto quello che si perde è raro e sgradevole). */
function calc(input) {
  const b = input && typeof input === 'object' ? input : {};
  const before = num(b.weightBeforeKg);
  const after = num(b.weightAfterKg);
  const fluid = num(b.fluidMl);
  const duration = num(b.durationMin);
  const urine = num(b.urineMl);
  if (!(before > 20 && before < 250)) return { error: 'scrivi il peso prima della sessione (kg)' };
  if (!(after > 20 && after < 250)) return { error: 'scrivi il peso dopo la sessione (kg)' };
  if (!(duration >= 20 && duration <= 720)) return { error: 'la durata va da 20 a 720 minuti' };
  if (!(fluid >= 0 && fluid <= 20000)) return { error: 'i liquidi bevuti non sono validi' };
  if (Number.isFinite(urine) && (urine < 0 || urine > 5000)) return { error: 'l’urina non è valida' };
  const lossG = (before - after) * 1000 + fluid - (Number.isFinite(urine) ? urine : 0);
  /* Zero o meno non è una misura: o il peso è aumentato, o i liquidi bevuti
     coprono il calo. Un tasso di 0 ml/h sarebbe un numero inventato. */
  if (!(lossG > 0)) {
    return {
      error: lossG < 0
        ? 'hai bevuto più di quanto hai perso: controlla i pesi, oppure serve più durata'
        : 'nessuna perdita: il peso è aumentato o i liquidi coprono il calo, controlla i pesi'
    };
  }
  const rate = Math.round((lossG / duration) * 60);
  const percent = Math.round(((before - after) / before) * 1000) / 10;
  const refill = Math.max(200, Math.min(1500, Math.round((rate * 0.8) / 50) * 50));
  let guidance;
  if (rate < 500) guidance = 'Sudorazione bassa: bere a intervalli regolari basta.';
  else if (rate > 1500) guidance = 'Sudorazione alta: conviene bere a intervalli fissi e controllare il sodio con un test dedicato.';
  else guidance = 'Sudorazione nella norma: il tasso qui sotto è il punto di partenza.';
  return {
    ok: true,
    sweatRateMlPerHour: rate,
    sweatLossMl: Math.round(lossG),
    dehydrationPercent: percent,
    refillPerHourMl: refill,
    guidance: guidance,
    note: 'Il sodio non è calcolato: senza un test del sudore con cerotto non si conosce la concentrazione, e una stima inventata in gara fa più danni di un dato mancante.'
  };
}

module.exports = { calc: calc };
