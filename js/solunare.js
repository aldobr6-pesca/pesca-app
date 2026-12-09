/* ============================================================
   js/solunare.js — Fase lunare + Indice attività pesci
   Modulo esterno: nessuna dipendenza da index.html se non
   le funzioni globali linguaAttuale / t() / nazioneAttiva.
   Espone window.Solunare.render({ meteo, marine, lat, lon, ora })
   ============================================================ */
(function (global) {
  "use strict";

  var CICLO_LUNA = 29.53059;
  var EPOCH_LUNA = Date.UTC(2000, 0, 6, 18, 14, 0); // 2000-01-06T18:14Z
  var LS_KEY = "solunare_pressure";

  /* ---------- FASE LUNA (calcolo matematico) ---------- */
  function calcolaFaseLuna(data) {
    var diffGiorni = (data.getTime() - EPOCH_LUNA) / 86400000;
    var eta = ((diffGiorni % CICLO_LUNA) + CICLO_LUNA) % CICLO_LUNA;
    var illum = Math.round(50 * (1 - Math.cos(2 * Math.PI * eta / CICLO_LUNA)));
    var isFr = (typeof linguaAttuale !== "undefined" && linguaAttuale === "fr");
    var fase, icona;
    if (eta < 1.85)        { fase = isFr ? "Nouvelle Lune" : "Luna Nuova";        icona = "🌑"; }
    else if (eta < 7.38)   { fase = isFr ? "Premier Croissant" : "Quarto Crescente"; icona = "🌒"; }
    else if (eta < 9.22)   { fase = isFr ? "Premier Quartier" : "Primo Quarto";    icona = "🌓"; }
    else if (eta < 14.77)  { fase = isFr ? "Gibbeuse Croissante" : "Gibbosa Crescente"; icona = "🌔"; }
    else if (eta < 16.61)  { fase = isFr ? "Pleine Lune" : "Luna Piena";          icona = "🌕"; }
    else if (eta < 22.15)  { fase = isFr ? "Gibbeuse Décroissante" : "Gibbosa Calante"; icona = "🌖"; }
    else if (eta < 23.99)  { fase = isFr ? "Dernier Quartier" : "Ultimo Quarto";   icona = "🌗"; }
    else if (eta < 29.53)  { fase = isFr ? "Dernier Croissant" : "Quarto Calante"; icona = "🌘"; }
    else                   { fase = isFr ? "Nouvelle Lune" : "Luna Nuova";        icona = "🌑"; }
    return { fase: fase, icona: icona, illuminazione: illum, eta: eta };
  }

  /* ---------- TENDENZA PRESSIONE ---------- */
  function leggiLocal() {
    try {
      var raw = localStorage.getItem(LS_KEY);
      if (!raw) return null;
      var o = JSON.parse(raw);
      if (o && typeof o.v === "number" && typeof o.t === "number") return o;
    } catch (e) {}
    return null;
  }
  function salvaLocal(v) {
    try { localStorage.setItem(LS_KEY, JSON.stringify({ v: v, t: Date.now() })); } catch (e) {}
  }

  /* Ritorna { delta, trend, source, current, past } */
  function getPressureTrend(meteo, ora) {
    var cur = null, past = null, source = "none";
    try {
      var times = (meteo && meteo.hourly && meteo.hourly.time) || [];
      var press = (meteo && meteo.hourly && meteo.hourly.pressure_msl) || [];
      if (times.length && press.length) {
        var key = ora.toISOString().slice(0, 13); // "YYYY-MM-DDTHH"
        var idx = -1;
        for (var i = 0; i < times.length; i++) {
          if (times[i] && times[i].slice(0, 13) === key) { idx = i; break; }
        }
        if (idx < 0) idx = 0;
        if (typeof press[idx] === "number") cur = press[idx];
        if (idx >= 3 && typeof press[idx - 3] === "number") past = press[idx - 3];
        if (cur !== null && past !== null) source = "hourly";
      }
    } catch (e) {}

    if (source !== "hourly") {
      var prev = leggiLocal();
      var nowVal = (typeof meteo.current?.pressure_msl === "number") ? meteo.current.pressure_msl : cur;
      if (nowVal !== null && nowVal !== undefined && prev) {
        cur = nowVal;
        past = prev.v;
        source = "local";
      } else if (nowVal !== null && nowVal !== undefined) {
        cur = nowVal;
        salvaLocal(nowVal);
      }
    } else if (cur !== null) {
      salvaLocal(cur); // aggiorna il fallback per la prossima volta
    }

    var delta = (cur !== null && past !== null) ? (cur - past) : null;
    var trend = "stabile";
    if (delta !== null) {
      if (delta <= -3) trend = "calo";
      else if (delta >= 2) trend = "aumento";
    }
    return { delta: delta, trend: trend, source: source, current: cur, past: past };
  }

  /* ---------- INDICE ATTIVITÀ PESCI ---------- */
  function getSunTimes(meteo) {
    var alba = null, tramonto = null;
    try {
      if (meteo && meteo.daily && meteo.daily.sunrise && meteo.daily.sunrise[0]) {
        alba = new Date(meteo.daily.sunrise[0]).getTime();
      }
      if (meteo && meteo.daily && meteo.daily.sunset && meteo.daily.sunset[0]) {
        tramonto = new Date(meteo.daily.sunset[0]).getTime();
      }
    } catch (e) {}
    return { alba: alba, tramonto: tramonto };
  }

  function calcIndice(luna, sun, pt) {
    var score = 50;
    var ill = luna.illuminazione;
    if (ill > 85 || ill < 10) score += 25;
    else if (ill > 65 || ill < 25) score += 12;
    else if (ill >= 45 && ill <= 55) score += 5;

    var now = Date.now();
    var nearSun = false;
    [sun.alba, sun.tramonto].forEach(function (t) {
      if (t === null) return;
      var d = Math.abs(now - t) / 60000; // minuti
      if (d <= 60) { score += 20; nearSun = true; }
      else if (d <= 120) { score += 10; nearSun = true; }
    });

    if (pt.trend === "calo") score += 20;
    else if (pt.trend === "stabile") score += 5;
    else if (pt.trend === "aumento") score -= 15;

    if (score < 0) score = 0;
    if (score > 100) score = 100;

    var livello;
    if (score >= 70) livello = "alta";
    else if (score >= 40) livello = "media";
    else livello = "bassa";

    return { score: score, livello: livello, nearSun: nearSun };
  }

  /* ---------- CONSIGLI PRATICI (IT / FR) ---------- */
  var CONSIGLI = {
    alta: {
      it: "Ottima giornata: i pesci sono molto attivi. Punta alle finestre di alba e tramonto, usa esche naturali e riduci il rumore in acqua. Cerca le zone con leggera corrente e frangenti: è il momento migliore per tentare i predatori.",
      fr: "Excellente journée : les poissons sont très actifs. Visez les créneaux de l'aube et du crépuscule, utilisez des appâts naturels et réduisez le bruit dans l'eau. Cherchez les zones avec un léger courant et des brisants : c'est le meilleur moment pour tenter les prédateurs."
    },
    media: {
      it: "Attività nella norma: concentra le catture nelle prime luci e nel tardo pomeriggio. Varia esca e profondità finché trovi la scuola e resta sul posto. Il trend barometrico è stabile o in lieve calo: non serve cambiare spot.",
      fr: "Activité normale : concentrez les captures aux premières lueurs et en fin d'après-midi. Variez l'appât et la profondeur jusqu'à trouver le banc et restez sur place. La tendance barométrique est stable ou en légère baisse : inutile de changer de spot."
    },
    bassa: {
      it: "Giornata difficile: i pesci sono apatici. Cerca zone ombreggiate, con corrente leggera o vicino alle strutture. Pesca lento e pazienta; punta al cambio di marea e alle ore centrali quando la pressione si stabilizza.",
      fr: "Journée difficile : les poissons sont apathiques. Cherchez les zones ombragées, avec un léger courant ou près des structures. Pêchez lentement et soyez patient ; visez le changement de marée et les heures centrales lorsque la pression se stabilise."
    }
  };

  var LABELS = {
    it: { alta: "Alta", media: "Media", bassa: "Bassa" },
    fr: { alta: "Haute", media: "Moyenne", bassa: "Faible" }
  };
  var TREND_TXT = {
    it: { calo: "in calo", stabile: "stabile", aumento: "in aumento" },
    fr: { calo: "en baisse", stabile: "stable", aumento: "en hausse" }
  };

  /* ---------- RENDER ---------- */
  function render(opts) {
    var box = document.getElementById("solunareBox");
    if (!box) {
      var content = document.getElementById("content");
      if (!content) return;
      box = document.createElement("div");
      box.id = "solunareBox";
      var mappa = content.querySelector(".mappa-card");
      if (mappa) content.insertBefore(box, mappa);
      else content.appendChild(box);
    }

    var ora = opts.ora || new Date();
    var isFr = (typeof linguaAttuale !== "undefined" && linguaAttuale === "fr");
    var lang = isFr ? "fr" : "it";
    var luna = calcolaFaseLuna(ora);
    var sun = getSunTimes(opts.meteo);
    var pt = getPressureTrend(opts.meteo, ora);
    var idx = calcIndice(luna, sun, pt);
    var advice = CONSIGLI[idx.livello][lang];
    var labelLiv = LABELS[lang][idx.livello];
    var trendTxt = TREND_TXT[lang][pt.trend] || TREND_TXT[lang].stabile;
    var deltaTxt = (pt.delta !== null)
      ? (pt.delta >= 0 ? "+" : "") + pt.delta.toFixed(1) + " hPa"
      : "—";

    var icoLiv = idx.livello === "alta" ? "🔥" : idx.livello === "media" ? "👍" : "😴";
    var titolo = isFr ? "🌙 Lune & Activité" : "🌙 Luna & Attività";
    var lblLuna = isFr ? "Phase" : "Fase";
    var lblIllum = isFr ? "Illumination" : "Illuminazione";
    var lblIndice = isFr ? "Indice activité" : "Indice attività";
    var lblPress = isFr ? "Pression" : "Pressione";
    var lblTrend = isFr ? "Tendance" : "Trend";

    box.innerHTML = ''
      + '<div class="consiglio-card">'
      +   '<h3>' + titolo + '</h3>'
      +   '<div class="consiglio-row"><span class="ico-big">' + luna.icona + '</span>'
      +     '<div class="testo"><div class="titolo">' + lblLuna + ': ' + luna.fase + '</div>'
      +     '<div class="valore">' + lblIllum + ': ' + luna.illuminazione + '%</div></div></div>'
      +   '<div class="consiglio-row"><span class="ico-big">' + icoLiv + '</span>'
      +     '<div class="testo"><div class="titolo">' + lblIndice + ': ' + labelLiv + ' (' + idx.score + '/100)</div>'
      +     '<div class="valore">' + lblPress + ': ' + deltaTxt + ' · ' + lblTrend + ': ' + trendTxt + '</div></div></div>'
      +   '<div class="consiglio-row"><span class="ico-big">💡</span>'
      +     '<div class="testo"><div class="titolo">' + (isFr ? "Conseil" : "Consiglio") + '</div>'
      +     '<div class="valore">' + advice + '</div></div></div>'
      + '</div>';
  }

  global.Solunare = {
    render: render,
    calcolaFaseLuna: calcolaFaseLuna,
    getPressureTrend: getPressureTrend,
    calcIndice: calcIndice
  };
})(typeof window !== "undefined" ? window : this);