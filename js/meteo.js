/* 5/12 · IL TEMPO DI FUORI (Maurizio: «potremmo anche impostare che il meteo dei paesaggi prenda quello fuori, tipo orario?»).
   Con «Come fuori» nel Tempo dell'app la scena ha meteoVero: true; ogni schermo (e l'app per sé) chiede il tempo di adesso
   a Open-Meteo (gratis, senza chiave) per la casa (meteoDove, di base Roma) al più ogni 10 minuti, e lo mette nella scena:
   meteo, intensità e vento. Tutti chiedono lo stesso servizio per lo stesso posto, quindi TV, finestrelle e telefono
   vanno insieme. Senza rete resta l'ultimo tempo saputo (anche dopo una ricarica: è salvato nel browser). */
const METEO_DOVE_PRED = {lat: 41.915, lon: 12.42, nome: 'Roma'};
let meteoFuoriArrivato = null;            /* chi vuole sapere quando arriva un tempo nuovo */
let _meteoFuori = null, _meteoChiesto = 0;
try { _meteoFuori = JSON.parse(localStorage.getItem('meteo-fuori') || 'null'); } catch(e) {}

/* dal codice WMO di Open-Meteo al tempo dei paesaggi: [meteo, intensità] */
function meteoDaCodice(c){
  const T = {0: ['sereno', .75], 1: ['sereno', .75], 2: ['nuvoloso', .45], 3: ['nuvoloso', .9],
    45: ['nebbia', .6], 48: ['nebbia', .75],
    51: ['pioggia', .25], 53: ['pioggia', .35], 55: ['pioggia', .45], 56: ['pioggia', .35], 57: ['pioggia', .5],
    61: ['pioggia', .45], 63: ['pioggia', .7], 65: ['pioggia', .95], 66: ['pioggia', .5], 67: ['pioggia', .8],
    71: ['neve', .45], 73: ['neve', .7], 75: ['neve', .95], 77: ['neve', .35],
    80: ['pioggia', .5], 81: ['pioggia', .75], 82: ['pioggia', 1], 85: ['neve', .6], 86: ['neve', .9],
    95: ['temporale', .75], 96: ['temporale', .85], 99: ['temporale', 1]};
  return T[c] || (c > 90 ? ['temporale', .8] : c > 70 ? ['neve', .6] : c > 50 ? ['pioggia', .6] : ['nuvoloso', .6]);
}
const NOME_TEMPO = {sereno: 'sereno', nuvoloso: 'nuvoloso', nebbia: 'nebbia', pioggia: 'pioggia', temporale: 'temporale', neve: 'neve'};

/* il tempo di fuori saputo adesso (o null), e se è vecchio lo richiede */
function meteoFuori(dove){
  const d = dove && dove.lat != null ? dove : METEO_DOVE_PRED, ora = Date.now();
  const altroPosto = _meteoFuori && (Math.abs(_meteoFuori.lat - d.lat) > .05 || Math.abs(_meteoFuori.lon - d.lon) > .05);
  if ((!_meteoFuori || altroPosto || ora - _meteoFuori.quando > 600000) && ora - _meteoChiesto > 60000){
    _meteoChiesto = ora;
    fetch('https://api.open-meteo.com/v1/forecast?latitude=' + d.lat + '&longitude=' + d.lon + '&current=weather_code,wind_speed_10m,wind_gusts_10m,temperature_2m&wind_speed_unit=kmh&timezone=auto')
      .then(r => r.ok ? r.json() : null).then(j => {
        const c = j && j.current; if (!c || c.weather_code == null) return;
        const [meteo, intensita] = meteoDaCodice(c.weather_code), kmh = Math.max(+c.wind_speed_10m || 0, (+c.wind_gusts_10m || 0) * .6);
        _meteoFuori = {meteo, intensita, vento: Math.round(Math.min(1, .06 + kmh / 45) * 100) / 100, codice: c.weather_code, kmh: Math.round(kmh), gradi: c.temperature_2m, lat: d.lat, lon: d.lon, quando: Date.now()};
        try { localStorage.setItem('meteo-fuori', JSON.stringify(_meteoFuori)); } catch(e) {}
        if (meteoFuoriArrivato) try { meteoFuoriArrivato(_meteoFuori); } catch(e) {}
      }).catch(() => {});
  }
  return altroPosto ? null : _meteoFuori;
}

/* se la scena segue il tempo di fuori, ci mette meteo, intensità e vento di adesso; true se è cambiato qualcosa */
function conMeteoFuori(sc){
  if (!sc || !sc.meteoVero) return false;
  const m = meteoFuori(sc.meteoDove); if (!m) return false;
  let cambiato = false;
  for (const k of ['meteo', 'intensita', 'vento']) if (sc[k] !== m[k]){ sc[k] = m[k]; cambiato = true; }
  return cambiato;
}
