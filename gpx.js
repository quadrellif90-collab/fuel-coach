'use strict';

/* Import di una traccia GPX per il piano di rifornimento gara: durata, distanza
   e dislivello positivo alimentano il calcolo carboidrati/liquidi. Il file lo
   sceglie il coach o l'atleta; la traccia non si conserva, si leggono solo
   questi tre numeri. Un GPX senza tempi non ha durata: si dice, invece di
   inventare un'intensità. Logica pura: nessun accesso all'archivio, così
   `test/gpx.test.js` la prova. */
(function (root, factory) {
  if (typeof module !== 'undefined' && module.exports) module.exports = factory();
  else root.FCGpx = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const MAX_POINTS = 20000;
  const EARTH_KM = 6371;

  function num(value) {
    const n = Number(value);
    return Number.isFinite(n) ? n : NaN;
  }

  function radians(degrees) {
    return (Number(degrees) || 0) * Math.PI / 180;
  }

  /** Distanza in km fra due punti (formula dell'emisenoverso).
   * @param {number} lat1 latitudine del primo punto
   * @param {number} lon1 longitudine del primo punto
   * @param {number} lat2 latitudine del secondo punto
   * @param {number} lon2 longitudine del secondo punto
   * @returns {number} distanza in chilometri
   */
  function distanceKm(lat1, lon1, lat2, lon2) {
    const dLat = radians(lat2 - lat1);
    const dLon = radians(lon2 - lon1);
    const a = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos(radians(lat1)) * Math.cos(radians(lat2)) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
    return 2 * EARTH_KM * Math.atan2(Math.sqrt(a), Math.sqrt(Math.max(0, 1 - a)));
  }

  /** Legge i punti di una traccia GPX.
   * @param {string} text contenuto del file GPX
   * @returns {{points: Array, points_: Array}|{error: string}} punti e tracce, o errore
   */
  function parse(text) {
    const source = String(text || '');
    if (!source.trim()) return { error: 'il file GPX è vuoto' };
    if (!/<gpx[\s>]/i.test(source)) return { error: 'non è un file GPX: manca il nodo <gpx>' };
    const points = [];
    const pattern = /<trkpt\b[^>]*\blat=["'](-?[0-9.]+)["'][^>]*\blon=["'](-?[0-9.]+)["'][^>]*>([\s\S]*?)<\/trkpt>/gi;
    let match;
    while ((match = pattern.exec(source)) && points.length < MAX_POINTS) {
      const lat = num(match[1]);
      const lon = num(match[2]);
      if (!Number.isFinite(lat) || !Number.isFinite(lon)) continue;
      const body = match[3] || '';
      const time = (/<time>([^<]+)<\/time>/i.exec(body) || [])[1] || '';
      const ele = num((/<ele>([^<]+)<\/ele>/i.exec(body) || [])[1]);
      points.push({ lat: lat, lon: lon, time: time.trim(), ele: Number.isFinite(ele) ? ele : null });
    }
    if (!points.length) return { error: 'la traccia non ha punti <trkpt>: niente da calcolare' };
    return { points: points };
  }

  /** Riassunto di una traccia: durata, distanza e dislivello positivo.
   * @param {string} text contenuto del file GPX
   * @returns {object} `{ok, durationMin, distanceKm, ascentM, points, intensity}` o `{error}`
   */
  function summary(text) {
    const parsed = parse(text);
    if (!parsed.points) return { error: parsed.error };

    const points = parsed.points;
    let meters = 0;
    let ascent = 0;
    let lastEle = null;
    let firstAt = NaN;
    let lastAt = NaN;
    for (let i = 0; i < points.length; i += 1) {
      const point = points[i];
      if (i > 0) meters += distanceKm(points[i - 1].lat, points[i - 1].lon, point.lat, point.lon);
      /* Un punto senza quota non interrompe la salita: si confronta con l'ultima
         quota nota, così un tratto vuoto non fa perdere il dislivello. */
      if (Number.isFinite(point.ele)) {
        if (Number.isFinite(lastEle) && point.ele > lastEle) ascent += point.ele - lastEle;
        lastEle = point.ele;
      }
      /* Il primo e l'ultimo istante con un tempo: un punto senza tempo in
         mezzo non interrompe la durata. */
      const at = Date.parse(point.time);
      if (!Number.isFinite(at)) continue;
      if (!Number.isFinite(firstAt)) firstAt = at;
      lastAt = at;
    }

    if (!Number.isFinite(firstAt) || !Number.isFinite(lastAt) || lastAt <= firstAt) {
      return { error: 'la traccia non ha i tempi: senza durata non si calcola il rifornimento. Esporta il GPX con i tempi' };
    }

    const durationMin = Math.round((lastAt - firstAt) / 60000);
    if (!(durationMin >= 10 && durationMin <= 24 * 60)) {
      return { error: 'la durata della traccia non è plausibile (' + durationMin + ' minuti)' };
    }
    const distance = Math.round(meters * 100) / 100;

    /* Intensità dalla velocità media: sotto i 15 km/h è leggero, sopra i 30 è
       gara. Serve solo a scegliere il primo valore: il coach può cambiarlo. */
    const speed = distance / (durationMin / 60);
    let intensity = 'moderato';
    if (speed < 15) intensity = 'leggero';
    else if (speed >= 30) intensity = 'gara';
    else if (speed >= 24) intensity = 'intenso';

    return {
      ok: true,
      points: points.length,
      durationMin: durationMin,
      distanceKm: distance,
      ascentM: Math.round(ascent),
      speedKmh: Math.round(speed * 10) / 10,
      intensity: intensity
    };
  }

  return { MAX_POINTS, distanceKm, parse, summary };
});
