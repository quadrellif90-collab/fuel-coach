/* Fuel Coach — meteo e vento di un’attività con traccia GPS.
   Una fonte pubblica (Open-Meteo, senza chiave) interrogata con le sole
   coordinate arrotondate a due decimali, la data e l’ora di inizio: nessun dato
   di salute, nome o identificativo dell’atleta esce nella richiesta. Se mancano
   la traccia GPS o la data/ora si dice cosa manca e non si inventa nulla.
   Funzioni pure condivise fra server e browser (l’interfaccia mostra e spiega,
   il server chiama la fonte e mette in cache). */
(function (root, factory) {
  if (typeof module !== 'undefined' && module.exports) module.exports = factory();
  else root.FCActivityWeather = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var SOURCE = 'Open-Meteo';
  var SOURCE_URL = 'https://open-meteo.com/';
  var FORECAST_URL = 'https://api.open-meteo.com/v1/forecast';
  var ARCHIVE_URL = 'https://archive-api.open-meteo.com/v1/archive';
  var ARCHIVE_AFTER_DAYS = 92;
  var HOURLY = 'temperature_2m,weather_code,wind_speed_10m,wind_direction_10m';

  var WEATHER_CODES = {
    0: 'sereno',
    1: 'quasi sereno',
    2: 'parzialmente nuvoloso',
    3: 'coperto',
    45: 'nebbia',
    48: 'nebbia con brina',
    51: 'pioviggine debole',
    53: 'pioviggine moderata',
    55: 'pioviggine fitta',
    56: 'pioviggine gelata debole',
    57: 'pioviggine gelata fitta',
    61: 'pioggia debole',
    63: 'pioggia moderata',
    65: 'pioggia forte',
    66: 'pioggia gelata debole',
    67: 'pioggia gelata forte',
    71: 'neve debole',
    73: 'neve moderata',
    75: 'neve forte',
    77: 'granelli di neve',
    80: 'rovesci di pioggia deboli',
    81: 'rovesci di pioggia moderati',
    82: 'rovesci di pioggia forti',
    85: 'rovesci di neve deboli',
    86: 'rovesci di neve forti',
    95: 'temporale',
    96: 'temporale con grandine debole',
    99: 'temporale con grandine forte'
  };
  var DIRECTIONS = ['N', 'NE', 'E', 'SE', 'S', 'SO', 'O', 'NO'];

  function round2(value) {
    return Math.round(Number(value) * 100) / 100;
  }

  function isoDate(value) {
    var raw = String(value || '').slice(0, 10);
    return /^\d{4}-\d{2}-\d{2}$/.test(raw) ? raw : '';
  }

  function startedDate(activity) {
    var raw = activity && (activity.startedAt || activity.startTime);
    if (!raw) return null;
    var date = new Date(String(raw));
    return isNaN(date.getTime()) ? null : date;
  }

  /* Coordinate valide per la richiesta meteo: latitudine e longitudine finite
     nei limiti, arrotondate a due decimali (circa un chilometro, la risoluzione
     dei modelli meteo) e l’ora UTC di inizio. Se manca qualcosa, il motivo è
     esplicito e nessun valore si inventa. */
  function target(activity) {
    var act = activity && typeof activity === 'object' ? activity : {};
    var gps = act.gps && typeof act.gps === 'object' ? act.gps : null;
    var lat = gps ? Number(gps.lat) : NaN;
    var lon = gps ? Number(gps.lon) : NaN;
    if (!Number.isFinite(lat) || !Number.isFinite(lon) || lat < -90 || lat > 90 || lon < -180 || lon > 180) {
      return {
        ok: false,
        code: 'no-gps',
        message: 'Manca la traccia GPS dell’attività: il meteo e il vento non si possono mostrare.'
      };
    }
    var started = startedDate(act);
    if (!started) {
      return {
        ok: false,
        code: isoDate(act.date) ? 'no-time' : 'no-date',
        message: isoDate(act.date)
          ? 'Manca l’ora di inizio dell’attività: senza non si sa a che ora chiedere il meteo.'
          : 'Manca la data dell’attività: il meteo e il vento non si possono mostrare.'
      };
    }
    var iso = started.toISOString();
    var roundedLat = round2(lat);
    var roundedLon = round2(lon);
    var date = iso.slice(0, 10);
    var hour = iso.slice(0, 13);
    return {
      ok: true,
      lat: roundedLat,
      lon: roundedLon,
      date: date,
      hour: hour,
      hourLabel: iso.slice(11, 13) + ':00',
      startedAt: iso,
      key: roundedLat + '|' + roundedLon + '|' + hour
    };
  }

  /* L’archivio storico copre le date oltre 92 giorni; le più recenti usano la
     previsione (che comprende anche i giorni passati). La richiesta porta solo
     coordinate, date e grandezze meteo: nessun dato di salute. */
  function buildUrl(t, options) {
    if (!t || t.ok !== true) return '';
    var opts = options && typeof options === 'object' ? options : {};
    var today = isoDate(opts.today) || new Date().toISOString().slice(0, 10);
    var cutoff = new Date(today + 'T00:00:00Z');
    cutoff.setUTCDate(cutoff.getUTCDate() - ARCHIVE_AFTER_DAYS);
    var base = t.date < cutoff.toISOString().slice(0, 10) ? ARCHIVE_URL : FORECAST_URL;
    var params = new URLSearchParams();
    params.set('latitude', String(round2(t.lat)));
    params.set('longitude', String(round2(t.lon)));
    params.set('start_date', t.date);
    params.set('end_date', t.date);
    params.set('hourly', HOURLY);
    params.set('timezone', 'UTC');
    params.set('wind_speed_unit', 'kmh');
    params.set('temperature_unit', 'celsius');
    return base + '?' + params.toString();
  }

  function codeLabel(code) {
    if (code === null || code === undefined || code === '') return null;
    var key = Number(code);
    if (!Number.isFinite(key)) return null;
    return WEATHER_CODES[Math.round(key)] || ('codice WMO ' + Math.round(key));
  }

  function directionLabel(degrees) {
    if (degrees === null || degrees === undefined || degrees === '') return null;
    var value = Number(degrees);
    if (!Number.isFinite(value)) return null;
    var normalized = ((value % 360) + 360) % 360;
    return DIRECTIONS[Math.round(normalized / 45) % 8];
  }

  function hourlyNumber(hourly, key, index) {
    var list = hourly && Array.isArray(hourly[key]) ? hourly[key] : null;
    if (!list) return null;
    var raw = list[index];
    if (raw === null || raw === undefined || raw === '') return null;
    var value = Number(raw);
    return Number.isFinite(value) ? value : null;
  }

  /* Legge la risposta oraria di Open-Meteo all’ora esatta dell’attività. I
     valori assenti restano null: l’interfaccia li mostra come non disponibili
     invece di riempirli. */
  function parse(data, t) {
    var hourly = data && data.hourly;
    if (!hourly || !Array.isArray(hourly.time)) {
      return { error: 'la fonte meteo non ha restituito i dati orari' };
    }
    var wanted = String(t && t.hour || '').slice(0, 13);
    if (!wanted) return { error: 'manca l’ora dell’attività per leggere il meteo' };
    var index = -1;
    for (var i = 0; i < hourly.time.length; i += 1) {
      if (String(hourly.time[i] || '').slice(0, 13) === wanted) { index = i; break; }
    }
    if (index < 0) return { error: 'la fonte meteo non riporta l’ora dell’attività' };
    var temperature = hourlyNumber(hourly, 'temperature_2m', index);
    var code = hourlyNumber(hourly, 'weather_code', index);
    var wind = hourlyNumber(hourly, 'wind_speed_10m', index);
    var windDeg = hourlyNumber(hourly, 'wind_direction_10m', index);
    var weatherCode = code == null ? null : Math.round(code);
    var windDirectionDeg = windDeg == null ? null : ((Math.round(windDeg) % 360) + 360) % 360;
    return {
      value: {
        hour: wanted + ':00',
        temperatureC: temperature == null ? null : Math.round(temperature * 10) / 10,
        weatherCode: weatherCode,
        weather: weatherCode == null ? null : codeLabel(weatherCode),
        windKmh: wind == null ? null : Math.round(wind * 10) / 10,
        windDirectionDeg: windDirectionDeg,
        windDirection: windDirectionDeg == null ? null : directionLabel(windDirectionDeg)
      }
    };
  }

  return {
    SOURCE: SOURCE,
    SOURCE_URL: SOURCE_URL,
    FORECAST_URL: FORECAST_URL,
    ARCHIVE_URL: ARCHIVE_URL,
    ARCHIVE_AFTER_DAYS: ARCHIVE_AFTER_DAYS,
    WEATHER_CODES: WEATHER_CODES,
    target: target,
    buildUrl: buildUrl,
    codeLabel: codeLabel,
    directionLabel: directionLabel,
    parse: parse
  };
});
