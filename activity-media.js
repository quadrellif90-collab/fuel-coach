/* Fuel Coach — foto e video allegati a un'attività.
   Logica pura condivisa server/browser: formati ammessi, posizione GPS letta
   dal file (EXIF nelle foto JPEG, metadati ISO 6709 con «xyz» nei video),
   proiezione della traccia e dei punti sulla mappa schematica. I file restano
   allegati protetti: qui passano solo i metadati pubblici, senza riferimenti
   allo storage. Non tocca il piano alimentare. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.FCActivityMedia = factory();
})(typeof window !== 'undefined' ? window : this, function () {
  'use strict';

  var MEDIA_TYPES = {
    'image/jpeg': { kind: 'photo', label: 'Foto', ext: 'jpg' },
    'image/png': { kind: 'photo', label: 'Foto', ext: 'png' },
    'image/heic': { kind: 'photo', label: 'Foto', ext: 'heic' },
    'video/mp4': { kind: 'video', label: 'Video', ext: 'mp4' },
    'video/quicktime': { kind: 'video', label: 'Video', ext: 'mov' },
    'video/webm': { kind: 'video', label: 'Video', ext: 'webm' }
  };
  var EXT_MIME = {
    jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', heic: 'image/heic', heif: 'image/heic',
    mp4: 'video/mp4', m4v: 'video/mp4', mov: 'video/quicktime', webm: 'video/webm'
  };
  var MAX_MEDIA_BYTES = 6 * 1024 * 1024;
  var MAX_ATTACHMENTS = 200;

  function esc(value) {
    return String(value == null ? '' : value).replace(/[&<>"']/g, function (c) {
      return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c];
    });
  }
  function round6(value) {
    return Math.round(Number(value) * 1000000) / 1000000;
  }
  function typeOf(mime) {
    return MEDIA_TYPES[String(mime || '').toLowerCase()] || null;
  }
  function mediaKindOf(mime) {
    var type = typeOf(mime);
    return type ? type.kind : '';
  }
  function mimeForFile(name, type) {
    var mime = String(type || '').toLowerCase().split(';')[0].trim();
    if (typeOf(mime)) return mime;
    var ext = String(name || '').toLowerCase().split('.').pop();
    return EXT_MIME[ext] || '';
  }
  function cleanPoint(latValue, lonValue) {
    var lat = Number(latValue);
    var lon = Number(lonValue);
    if (latValue === null || latValue === '' || latValue === undefined) return null;
    if (lonValue === null || lonValue === '' || lonValue === undefined) return null;
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null;
    if (lat < -90 || lat > 90 || lon < -180 || lon > 180) return null;
    return { lat: round6(lat), lon: round6(lon) };
  }
  function pointOf(raw) {
    var input = raw && typeof raw === 'object' ? raw : {};
    var hasLat = input.lat !== undefined && input.lat !== null && input.lat !== '';
    var hasLon = input.lon !== undefined && input.lon !== null && input.lon !== '';
    if (!hasLat && !hasLon) return { point: null };
    if (hasLat !== hasLon) return { error: 'posizione non valida: servono latitudine e longitudine' };
    var point = cleanPoint(input.lat, input.lon);
    if (!point) return { error: 'posizione non valida: latitudine fra -90 e 90, longitudine fra -180 e 180' };
    return { point: point };
  }
  function safeName(name, mime) {
    var type = typeOf(mime);
    var ext = type ? type.ext : 'jpg';
    var raw = String(name || 'media').replace(/\.[A-Za-z0-9]{2,5}$/, '');
    var base = raw.replace(/[^A-Za-z0-9 _-]+/g, '_').replace(/\s+/g, ' ').trim().slice(0, 90) || 'media';
    return base + '.' + ext;
  }
  function cleanUpload(input) {
    var raw = input && typeof input === 'object' && !Array.isArray(input) ? input : {};
    var activityId = String(raw.activityId || '').trim().slice(0, 80);
    if (!activityId) return { error: 'attività mancante' };
    var mime = mimeForFile(raw.name, raw.mime);
    if (!mime) return { error: 'formato non ammesso: servono foto JPG, PNG o HEIC oppure video MP4, MOV o WEBM' };
    var point = pointOf(raw);
    if (point.error) return { error: point.error };
    var type = typeOf(mime);
    return {
      media: {
        activityId: activityId,
        name: safeName(raw.name, mime),
        mime: mime,
        mediaKind: type.kind,
        lat: point.point ? point.point.lat : null,
        lon: point.point ? point.point.lon : null
      }
    };
  }
  function publicMeta(meta) {
    if (!meta || typeof meta !== 'object' || meta.kind !== 'activity-media' || !meta.id) return null;
    var point = pointOf({ lat: meta.lat, lon: meta.lon });
    var p = point.point || null;
    var type = typeOf(meta.mime);
    return {
      id: meta.id,
      name: String(meta.name || 'File'),
      mime: String(meta.mime || ''),
      bytes: Number(meta.bytes) || 0,
      kind: 'activity-media',
      mediaKind: type ? type.kind : 'photo',
      activityId: String(meta.activityId || ''),
      lat: p ? p.lat : null,
      lon: p ? p.lon : null,
      createdAt: Number(meta.createdAt) || 0
    };
  }
  function listFor(athlete, activityId) {
    var wanted = String(activityId || '');
    return (athlete && Array.isArray(athlete.attachments) ? athlete.attachments : [])
      .filter(function (meta) {
        return meta && meta.kind === 'activity-media' && String(meta.activityId || '') === wanted;
      })
      .map(publicMeta).filter(Boolean)
      .sort(function (a, b) { return (a.createdAt || 0) - (b.createdAt || 0); });
  }
  function pointLabel(lat, lon) {
    var p = cleanPoint(lat, lon);
    if (!p) return '';
    return p.lat.toFixed(4) + ', ' + p.lon.toFixed(4);
  }

  /* ---------------- lettura della posizione dal file ---------------- */
  function toBytes(input) {
    if (!input) return null;
    if (typeof Buffer !== 'undefined' && Buffer.isBuffer(input)) return new Uint8Array(input.buffer, input.byteOffset, input.byteLength);
    if (input instanceof Uint8Array) return input;
    if (input instanceof ArrayBuffer) return new Uint8Array(input);
    if (input.buffer instanceof ArrayBuffer) return new Uint8Array(input.buffer, input.byteOffset || 0, input.byteLength || input.length || 0);
    return null;
  }
  function parseExifGps(input) {
    var view = toBytes(input);
    if (!view || view.length < 4 || view[0] !== 0xFF || view[1] !== 0xD8) return null;
    var tiff = -1;
    var pos = 2;
    while (pos + 4 <= view.length) {
      if (view[pos] !== 0xFF) { pos += 1; continue; }
      var marker = view[pos + 1];
      if (marker === 0xD8 || marker === 0x01 || (marker >= 0xD0 && marker <= 0xD7)) { pos += 2; continue; }
      if (marker === 0xD9 || marker === 0xDA) break;
      var size = (view[pos + 2] << 8) | view[pos + 3];
      if (size < 2) break;
      if (marker === 0xE1 && size >= 8 && pos + 2 + size <= view.length) {
        var start = pos + 4;
        if (view[start] === 0x45 && view[start + 1] === 0x78 && view[start + 2] === 0x69 &&
            view[start + 3] === 0x66 && view[start + 4] === 0 && view[start + 5] === 0) {
          tiff = start + 6;
          break;
        }
      }
      pos += 2 + size;
    }
    if (tiff < 0 || tiff + 8 > view.length) return null;
    var little = view[tiff] === 0x49 && view[tiff + 1] === 0x49;
    var big = view[tiff] === 0x4D && view[tiff + 1] === 0x4D;
    if (!little && !big) return null;
    function u16(off) {
      if (off < 0 || off + 2 > view.length) return null;
      return little ? (view[off] | (view[off + 1] << 8)) : ((view[off] << 8) | view[off + 1]);
    }
    function u32(off) {
      if (off < 0 || off + 4 > view.length) return null;
      if (little) return (view[off] | (view[off + 1] << 8) | (view[off + 2] << 16) | (view[off + 3] << 24)) >>> 0;
      return ((view[off] << 24) | (view[off + 1] << 16) | (view[off + 2] << 8) | view[off + 3]) >>> 0;
    }
    if (u16(tiff + 2) !== 42) return null;
    var ifd0 = u32(tiff + 4);
    if (ifd0 == null) return null;
    function findTag(ifdOffset, wanted) {
      var count = u16(tiff + ifdOffset);
      if (count == null || count > 512) return null;
      for (var i = 0; i < count; i += 1) {
        var entry = tiff + ifdOffset + 2 + i * 12;
        if (entry + 12 > view.length) return null;
        if (u16(entry) === wanted) return entry;
      }
      return null;
    }
    function asciiAt(entry) {
      var count = u32(entry + 4);
      if (count == null || count < 1 || count > 16) return '';
      var base = 0;
      if (count <= 4) base = entry + 8;
      else {
        var off = u32(entry + 8);
        if (off == null) return '';
        base = tiff + off;
      }
      var text = '';
      for (var i = 0; i < count; i += 1) {
        var index = base + i;
        if (index < 0 || index >= view.length) break;
        if (view[index] === 0) break;
        text += String.fromCharCode(view[index]);
      }
      return text;
    }
    function rationals(entry) {
      if (u32(entry + 4) !== 3) return null;
      var off = u32(entry + 8);
      if (off == null) return null;
      var base = tiff + off;
      var out = [];
      for (var i = 0; i < 3; i += 1) {
        var num = u32(base + i * 8);
        var den = u32(base + i * 8 + 4);
        if (num == null || den == null || !den) return null;
        out.push(num / den);
      }
      return out;
    }
    var gpsEntry = findTag(ifd0, 0x8825);
    if (!gpsEntry) return null;
    var gpsOffset = u32(gpsEntry + 8);
    if (gpsOffset == null) return null;
    var latEntry = findTag(gpsOffset, 2);
    var latRefEntry = findTag(gpsOffset, 1);
    var lonEntry = findTag(gpsOffset, 4);
    var lonRefEntry = findTag(gpsOffset, 3);
    if (!latEntry || !latRefEntry || !lonEntry || !lonRefEntry) return null;
    var latVals = rationals(latEntry);
    var lonVals = rationals(lonEntry);
    if (!latVals || !lonVals) return null;
    var lat = latVals[0] + latVals[1] / 60 + latVals[2] / 3600;
    var lon = lonVals[0] + lonVals[1] / 60 + lonVals[2] / 3600;
    var latRef = asciiAt(latRefEntry).toUpperCase();
    var lonRef = asciiAt(lonRefEntry).toUpperCase();
    if (latRef === 'S') lat = -lat;
    else if (latRef !== 'N') return null;
    if (lonRef === 'W') lon = -lon;
    else if (lonRef !== 'E') return null;
    return cleanPoint(lat, lon);
  }
  function latin1Of(bytes) {
    var view = toBytes(bytes);
    if (!view) return '';
    try {
      if (typeof TextDecoder !== 'undefined') return new TextDecoder('latin1').decode(view);
    } catch (e) { /* ripiego sotto */ }
    var chunks = [];
    for (var i = 0; i < view.length; i += 32768) {
      var end = Math.min(view.length, i + 32768);
      var part = '';
      for (var j = i; j < end; j += 1) part += String.fromCharCode(view[j]);
      chunks.push(part);
    }
    return chunks.join('');
  }
  function parseVideoGps(input) {
    var text = latin1Of(input);
    if (!text) return null;
    var at = text.indexOf('xyz');
    while (at >= 0) {
      var windowText = text.slice(at, at + 120);
      var match = /([+-]\d{1,2}\.\d+)([+-]\d{1,3}\.\d+)\//.exec(windowText);
      if (match) {
        var point = cleanPoint(Number(match[1]), Number(match[2]));
        if (point) return point;
      }
      at = text.indexOf('xyz', at + 3);
    }
    return null;
  }
  function gpsFromBytes(mime, bytes) {
    var type = typeOf(mime);
    if (!type) return null;
    if (type.kind === 'photo') return parseExifGps(bytes);
    return parseVideoGps(bytes);
  }

  /* ---------------- mappa schematica (senza servizi esterni) ---------------- */
  function sampleTrack(activity) {
    var raw = activity && activity.samples;
    if (!raw || !Array.isArray(raw.lat) || !Array.isArray(raw.lon)) return [];
    var length = Math.min(raw.lat.length, raw.lon.length);
    if (Array.isArray(raw.t)) length = Math.min(length, raw.t.length);
    var out = [];
    for (var i = 0; i < length; i += 1) {
      var point = cleanPoint(raw.lat[i], raw.lon[i]);
      if (point) out.push(point);
    }
    return out.length >= 2 ? out : [];
  }
  function activityPoint(activity) {
    var gps = activity && activity.gps;
    if (!gps || typeof gps !== 'object') return null;
    return cleanPoint(gps.lat, gps.lon);
  }
  function mapModel(activity, media) {
    var track = sampleTrack(activity);
    var start = activityPoint(activity);
    if (!track.length && start) track = [start];
    var mediaList = Array.isArray(media) ? media : [];
    var markers = [];
    mediaList.forEach(function (row, index) {
      if (!row) return;
      var point = cleanPoint(row.lat, row.lon);
      if (!point) return;
      markers.push({
        id: String(row.id || ''),
        number: index + 1,
        mediaKind: row.mediaKind || 'photo',
        name: String(row.name || 'File'),
        lat: point.lat,
        lon: point.lon
      });
    });
    var all = track.concat(markers);
    if (!all.length) {
      return { available: false, reason: 'no-position', message: 'Nessuna posizione GPS disponibile per questa attività.' };
    }
    var latMin = Infinity, latMax = -Infinity, lonMin = Infinity, lonMax = -Infinity;
    all.forEach(function (point) {
      if (point.lat < latMin) latMin = point.lat;
      if (point.lat > latMax) latMax = point.lat;
      if (point.lon < lonMin) lonMin = point.lon;
      if (point.lon > lonMax) lonMax = point.lon;
    });
    var latMid = (latMin + latMax) / 2;
    var lonMid = (lonMin + lonMax) / 2;
    var cosLat = Math.max(0.1, Math.cos(latMid * Math.PI / 180));
    function rawXY(point) {
      return { x: (point.lon - lonMid) * cosLat, y: point.lat - latMid };
    }
    var maxX = 0, maxY = 0;
    all.forEach(function (point) {
      var r = rawXY(point);
      if (Math.abs(r.x) > maxX) maxX = Math.abs(r.x);
      if (Math.abs(r.y) > maxY) maxY = Math.abs(r.y);
    });
    var scale = 42 / Math.max(maxX, maxY, 0.00001);
    function project(point) {
      var r = rawXY(point);
      return {
        x: Math.round((50 + r.x * scale) * 100) / 100,
        y: Math.round((50 - r.y * scale) * 100) / 100
      };
    }
    return {
      available: true,
      hasTrack: track.length >= 2,
      hasActivityPoint: !!start,
      track: track.map(function (point) { return project(point); }),
      markers: markers.map(function (marker) {
        var pos = project(marker);
        return Object.assign({}, marker, pos);
      })
    };
  }
  function activityMapHtml(activity, media, options) {
    var model = mapModel(activity, media);
    if (!model.available) return '';
    var opts = options && typeof options === 'object' ? options : {};
    var label = String(opts.label || 'Mappa dell’attività');
    var grid = '<path class="activity-map-grid" d="M25 0V100 M50 0V100 M75 0V100 M0 25H100 M0 50H100 M0 75H100"/>';
    var track = model.track.length >= 2
      ? '<polyline class="activity-map-track" points="' + model.track.map(function (point) { return point.x + ',' + point.y; }).join(' ') + '"/>'
      : '';
    var start = model.track.length
      ? '<circle class="activity-map-start" cx="' + model.track[0].x + '" cy="' + model.track[0].y + '" r="2.4"/>'
      : '';
    var markers = model.markers.map(function (marker) {
      return '<g class="activity-map-marker" data-x-media-open="' + esc(marker.id) + '">' +
        '<circle cx="' + marker.x + '" cy="' + marker.y + '" r="4.2"/>' +
        '<text class="activity-map-marker-label" x="' + marker.x + '" y="' + (marker.y + 1.5) + '">' + esc(marker.number) + '</text></g>';
    }).join('');
    var notes = [];
    if (!model.hasTrack) notes.push('Traccia GPS dell’attività non disponibile: la mappa mostra i punti noti.');
    if (!model.markers.length) notes.push('Nessun file con posizione sulla mappa.');
    return '<div class="activity-map" role="group" aria-label="' + esc(label) + '">' +
      '<svg class="activity-map-svg" viewBox="0 0 100 100" preserveAspectRatio="xMidYMid meet" role="img" aria-label="' + esc(label) + '">' +
        grid + track + start + markers +
      '</svg>' +
      (notes.length ? '<p class="hint activity-map-hint">' + esc(notes.join(' ')) + '</p>' : '') +
    '</div>';
  }

  return {
    MEDIA_TYPES: MEDIA_TYPES,
    MAX_MEDIA_BYTES: MAX_MEDIA_BYTES,
    MAX_ATTACHMENTS: MAX_ATTACHMENTS,
    typeOf: typeOf,
    mediaKindOf: mediaKindOf,
    mimeForFile: mimeForFile,
    cleanPoint: cleanPoint,
    pointOf: pointOf,
    safeName: safeName,
    cleanUpload: cleanUpload,
    publicMeta: publicMeta,
    listFor: listFor,
    pointLabel: pointLabel,
    parseExifGps: parseExifGps,
    parseVideoGps: parseVideoGps,
    gpsFromBytes: gpsFromBytes,
    sampleTrack: sampleTrack,
    activityPoint: activityPoint,
    mapModel: mapModel,
    activityMapHtml: activityMapHtml
  };
});
