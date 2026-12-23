'use strict';

/* F-074: il pulsante offline del percorso prodotto si riconosce dal nome
   intero e non dalla sottostringa. «Attiva» sta anche dentro «Disattiva
   offline», e il tocco spegneva la coda già accesa: la prova cadeva su
   Chromium e su WebKit. */

const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const assert = require('node:assert/strict');

const flow = fs.readFileSync(path.join(__dirname, 'browser', 'product-flow.js'), 'utf8');

test('F-074: il pulsante offline si sceglie per nome intero', function () {
  assert.ok(flow.includes('hasText:/^Attiva offline$/'), 'il pulsante «Attiva offline» si cerca ancora per sottostringa');
  assert.ok(flow.includes('hasText:/^Disattiva offline$/'), 'l’attesa di «Disattiva offline» si cerca ancora per sottostringa');
  assert.ok(!flow.includes("hasText:'Attiva'"), 'resta il filtro ambiguo «Attiva»');
  assert.ok(!flow.includes("hasText:'Disattiva'"), 'resta il filtro ambiguo «Disattiva»');
});
