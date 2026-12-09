'use strict';
/* La seduta pronta per i servizi dell'atleta: il file ZWO e le segnalazioni in
   calendario. Sono due cose diverse dello stesso dato — durata e carico — e la
   prova guarda i numeri del file, i rifiuti e le segnalazioni. */

const test = require('node:test');
const assert = require('node:assert');
const workout = require('../workout.js');

const session = (extra) => Object.assign({
  id: 'ev_1', type: 'allenamento', title: 'Lungo in bici',
  startDate: '2026-12-03', minutes: 60, load: 'moderato', athleteIds: ['a1']
}, extra);

test('il file ZWO dice durata, potenza e carico della seduta', function () {
  const file = workout.zwo(session());
  assert.equal(file.error, undefined);
  assert.equal(file.minutes, 60);
  assert.equal(file.load, 'moderato');
  assert.equal(file.power, 0.75, 'il carico moderato sta al 75% della FTP');
  assert.match(file.xml, /<workout_file>/);
  assert.match(file.xml, /<name>Lungo in bici<\/name>/);
  assert.match(file.xml, /<sportType>bike<\/sportType>/);
  assert.match(file.xml, /<description>Carico moderato · 60 minuti · 2026-12-03<\/description>/);
  assert.equal(file.name, '2026-12-03-lungo-in-bici.zwo');
});

test('scalda e raffredda per un quinto, mai più di dieci minuti', function () {
  const half = workout.zwo(session({ minutes: 30 }));
  assert.match(half.xml, /<Warmup Duration="360" PowerLow="0.4" PowerHigh="0.75"\/>/);
  assert.match(half.xml, /<SteadyState Duration="1080" Power="0.75"\/>/);
  assert.match(half.xml, /<Cooldown Duration="360" PowerLow="0.75" PowerHigh="0.4"\/>/);

  /* Una seduta lunga non scalda per diciotto minuti: dieci bastano, e la
     tenuta prende il resto. */
  const long = workout.zwo(session({ minutes: 90 }));
  assert.match(long.xml, /<Warmup Duration="600" PowerLow="0.4" PowerHigh="0.75"\/>/);
  assert.match(long.xml, /<SteadyState Duration="4200" Power="0.75"\/>/);
  assert.match(long.xml, /<Cooldown Duration="600" PowerLow="0.75" PowerHigh="0.4"\/>/);
});

test('una seduta corta resta corta, con un minuto di caldo e di fresco', function () {
  const file = workout.zwo(session({ minutes: 5 }));
  assert.match(file.xml, /<Warmup Duration="60" PowerLow="0.4" PowerHigh="0.75"\/>/);
  assert.match(file.xml, /<SteadyState Duration="180" Power="0.75"\/>/);
  assert.match(file.xml, /<Cooldown Duration="60" PowerLow="0.75" PowerHigh="0.4"\/>/);
});

test('la potenza segue il carico, e un carico ignoto resta moderato', function () {
  assert.equal(workout.powerOf('riposo'), 0.4);
  assert.equal(workout.powerOf('gara'), 1.05);
  assert.equal(workout.powerOf('maratona'), 0.75);
  assert.equal(workout.powerOf(''), 0.75);
  assert.deepEqual(workout.LOADS, ['riposo', 'leggero', 'moderato', 'intenso', 'molto', 'gara']);
});

test('un titolo con caratteri del file resta testo e non rompe l’XML', function () {
  const file = workout.zwo(session({ title: 'Bici <forte> & "veloce"' }));
  assert.match(file.xml, /<name>Bici &lt;forte&gt; &amp; &quot;veloce&quot;<\/name>/);
  assert.equal(file.xml.indexOf('<forte>'), -1);
});

test('senza durata o senza carico non c’è un file', function () {
  assert.equal(workout.zwo(session({ type: 'gara' })).error, 'il file ZWO esiste per una seduta di allenamento');
  assert.ok(workout.zwo(null).error);
  assert.ok(workout.zwo(session({ minutes: 0 })).error);
  assert.ok(workout.zwo(session({ minutes: 4 })).error);
  assert.ok(workout.zwo(session({ minutes: 601 })).error);
  assert.ok(workout.zwo(session({ minutes: 'molti' })).error);
  assert.ok(workout.zwo(session({ load: '' })).error);
  assert.ok(workout.zwo(session({ load: 'maratona' })).error);
});

test('la seduta dice cosa le manca, da dove arriva e se va rivista', function () {
  const codes = (event, today) => workout.sessionFlags(event, today).map(flag => flag.code);
  assert.deepEqual(codes(session()), [], 'una seduta completa non ha segnalazioni');
  assert.deepEqual(codes(session({ athleteIds: [] })), ['no-athlete']);
  assert.deepEqual(codes(session({ minutes: 0 })), ['no-minutes']);
  assert.deepEqual(codes(session({ load: '' })), ['no-load']);
  assert.deepEqual(codes(session({ source: 'ai' })), ['from-ai']);
  assert.deepEqual(
    codes(session({ startDate: '2026-12-01' }), '2026-12-03'),
    ['to-review'], 'la seduta è passata e non è stata rivista'
  );
  assert.deepEqual(codes(session({ startDate: '2026-12-01', reviewedAt: 10 }), '2026-12-03'), []);
  assert.deepEqual(codes(session({ startDate: '2026-12-05' }), '2026-12-03'), [], 'una seduta futura non si rivede');
  assert.deepEqual(codes(session({ type: 'gara', minutes: 0 })), [], 'le segnalazioni sono della seduta');
  assert.deepEqual(codes(null), []);
});

test('il riassunto delle segnalazioni è una riga sola', function () {
  const flags = workout.sessionFlags(session({ minutes: 0, load: '' }));
  assert.deepEqual(flags.map(flag => flag.level), ['warn', 'warn']);
  assert.equal(workout.flagsText(flags), 'manca la durata · manca il carico');
  assert.equal(workout.flagsText([]), '');
  assert.equal(workout.flagsText(null), '');
});


test('la seduta per Intervals.icu porta il file e la stessa identità', function () {
  const plan = workout.intervalsEvent(session());
  assert.equal(plan.error, undefined);
  assert.equal(plan.uid, 'fuel-coach-ev_1');
  assert.equal(plan.body.category, 'WORKOUT');
  assert.equal(plan.body.type, 'Ride');
  assert.equal(plan.body.start_date_local, '2026-12-03T00:00:00');
  assert.equal(plan.body.uid, 'fuel-coach-ev_1', 'lo stesso uid fa aggiornare la seduta invece di copiarla');
  assert.equal(plan.body.external_id, 'fuel-coach-ev_1');
  assert.match(plan.body.description, /carico moderato · 60 minuti/);
  assert.match(plan.body.file_contents, /<workout_file>/, 'il file viaggia come contenuto dell’evento');
  assert.match(plan.body.file_contents, /<SteadyState Duration="2400" Power="0.75"\/>/, 'dieci minuti di caldo e di fresco, il resto tiene');
});

test('una gara o una seduta senza durata non va su Intervals.icu', function () {
  assert.ok(workout.intervalsEvent(session({ type: 'gara' })).error);
  assert.ok(workout.intervalsEvent(session({ startDate: 'ieri' })).error);
  assert.ok(workout.intervalsEvent(session({ minutes: 0 })).error);
  assert.ok(workout.intervalsEvent(null).error);
});
