/* ============================================================
   js/spot-selector.js — Pannello compatto bilingue IT/FR
   - Tre pulsanti paese che aggiornano nazioneAttiva e ricaricano i filtri
     nel "Quando Pescare" (senza aprire la schermata Previsioni).
   - Filtro ricerca istantanea + regione/Provincia (IT) / Regione/Governatorato (FR/TN).
   - Al cambio di Regione la lista si aggiorna subito (con conteggio) e le
     maree si calcolano sul primo spot di quella regione.
   - Sigla provincia (XX) aggiunta automaticamente agli spot italiani.
   - Aggiunta esplicita di Regione o Governatorato per FR/TN.
   - La lista spot resta chiusa all'apertura e al cambio Regione; si apre
     a tendina solo su focus/digitazione in "Cerca spot".
   - Alla selezione di uno spot: tendina chiusa, nome nella casella (con
     pulsante ✕ per svuotare) e chiamata a renderQuandoPescare(lat,lon),
     con la selezione conservata dopo l'eventuale re-render del pannello.
   ============================================================ */
(function () {
  "use strict";

  const DEFAULTS = {
    it: [41.9028, 12.4964],
    fr: [48.8566, 2.3522],
    tn: [36.8065, 10.1815]
  };

  window.SpotSelector = {
    // Stato tendina/selezione: la lista nasce chiusa e resta chiusa
    // all'apertura e al cambio Regione/Nazione.
    _tendinaAperta: false,
    _spotSelezionato: null,
    _ultimeVoci: [],

    init: function () {
      this.aggiornaPannelloSelezione();
    },

    cambiaNazione: function (nazione) {
      nazioneAttiva = nazione;
      // Reset filtri del paese precedente e ricostruzione di tendina Regioni,
      // ricerca e lista spot per il nuovo paese (aggiornaListaSpot(false):
      // nessun calcolo maree da qui, ci pensa il blocco qui sotto).
      this._regione = 'all';
      this._ricerca = '';
      this._spotSelezionato = null;
      this._tendinaAperta = false;
      this.aggiornaPannelloSelezione();
      if (typeof renderQuandoPescare !== 'function') return;
      // Primo spot costiero valido del paese: maree reali subito (niente capitali interne)
      let pool = [];
      if (nazione === 'fr') pool = (typeof spotsFranceExternal !== 'undefined') ? spotsFranceExternal : [];
      else if (nazione === 'tn') pool = (typeof spotsTunisiaExternal !== 'undefined') ? spotsTunisiaExternal : [];
      else pool = (typeof spotsItalia !== 'undefined') ? spotsItalia : [];
      for (const s of pool || []) {
        const lat = s.lat ?? (Array.isArray(s.coords) ? s.coords[0] : undefined);
        const lon = s.lon ?? (Array.isArray(s.coords) ? s.coords[1] : undefined);
        if (Number.isFinite(lat) && Number.isFinite(lon)) {
          renderQuandoPescare(lat, lon);
          return;
        }
      }
      // Fallback: coordinate di DEFAULTS (capitale) se nessun spot è disponibile
      const d = DEFAULTS[nazione] || DEFAULTS.it;
      renderQuandoPescare(d[0], d[1]);
    },

    aggiornaPannelloSelezione: function () {
      const container = document.getElementById('spotSelectorPanel');
      if (!container) return;

      const lingua = linguaAttuale || 'it';
      const n = nazioneAttiva || 'it';

      // 1) Pulsanti paese (sempre visibili, lingua IT e FR)
      const paeseHTML = `
        <div style="display:flex; gap:8px; justify-content:center; margin-bottom:12px;">
          <button onclick="SpotSelector.cambiaNazione('it')" style="flex:1; padding:10px; background:${n === 'it' ? '#0077b6' : '#6c757d'}; color:white; border-radius:12px; font-weight:bold; border:none; cursor:pointer; font-size:14px;"><span style="font-size:18px;line-height:1;"><svg width="18" height="13" viewBox="0 0 3 2" style="vertical-align:middle;border-radius:2px;box-shadow:0 0 1px rgba(0,0,0,0.4)"><rect width="1" height="2" x="0" fill="#009246"/><rect width="1" height="2" x="1" fill="#fff"/><rect width="1" height="2" x="2" fill="#ce2b37"/></svg></span> Italia</button>
          <button onclick="SpotSelector.cambiaNazione('fr')" style="flex:1; padding:10px; background:${n === 'fr' ? '#0077b6' : '#6c757d'}; color:white; border-radius:12px; font-weight:bold; border:none; cursor:pointer; font-size:14px;"><span style="font-size:18px;line-height:1;"><svg width="18" height="13" viewBox="0 0 3 2" style="vertical-align:middle;border-radius:2px;box-shadow:0 0 1px rgba(0,0,0,0.4)"><rect width="1" height="2" x="0" fill="#002395"/><rect width="1" height="2" x="1" fill="#fff"/><rect width="1" height="2" x="2" fill="#ed2939"/></svg></span> France</button>
          <button onclick="SpotSelector.cambiaNazione('tn')" style="flex:1; padding:10px; background:${n === 'tn' ? '#0077b6' : '#6c757d'}; color:white; border-radius:12px; font-weight:bold; border:none; cursor:pointer; font-size:14px;"><span style="font-size:18px;line-height:1;"><svg width="18" height="13" viewBox="0 0 30 20" style="vertical-align:middle;border-radius:2px;box-shadow:0 0 1px rgba(0,0,0,0.4)"><rect width="30" height="20" fill="#e70013"/><circle cx="15" cy="10" r="5" fill="#fff"/><circle cx="15" cy="10" r="3.8" fill="#e70013"/><circle cx="16.2" cy="10" r="3" fill="#fff"/><polygon points="16.8,8.5 17.3,9.7 18.6,9.7 17.6,10.5 18,11.7 16.8,11 15.6,11.7 16,10.5 15,9.7 16.3,9.7" fill="#e70013"/></svg></span> Tunisie</button>
        </div>`;

      // Ogni (ri)costruzione del pannello riparte a tendina chiusa.
      this._tendinaAperta = false;

      // 2) Filtro ricerca istantanea + regione/Provincia.
      // Casella con pulsante ✕ (visibile solo con uno spot selezionato) e
      // lista a tendina in overlay: chiusa (display:none) finche' l'utente
      // non fa focus/digita nella casella "Cerca spot".
      const opzioniRegione = this.opzioniRegioni(n);
      const ricercaHTML = `
        <div style="position:relative; margin-bottom:12px;">
          <div style="display:flex; gap:8px;">
            <div style="position:relative; flex:1;">
              <input type="text" id="filtroSpot" placeholder="${lingua === 'fr' ? 'Cliquez ici pour choisir un spot de la région sélectionnée...' : 'Clicca qui per cercare uno spot della regione scelta...'}" style="width:100%; box-sizing:border-box; padding:8px 30px 8px 12px; border-radius:8px; border:1px solid rgba(10,42,67,0.3); font-size:13px;" />
              <button type="button" id="clearSpot" title="${lingua === 'fr' ? 'Effacer' : 'Svuota'}" style="display:none; position:absolute; right:8px; top:6px !important; margin:0 !important; width:22px; height:22px; min-height:22px; line-height:1; padding:0; border:none; border-radius:50%; align-items:center; justify-content:center; background:rgba(10,42,67,0.12); color:rgba(10,42,67,0.8); font-size:12px; cursor:pointer;">✕</button>
            </div>
            <select id="regFiltro" style="padding:8px 12px; border-radius:8px; border:1px solid rgba(10,42,67,0.3); font-size:13px; min-width:160px;">
              <option value="all">${lingua === 'fr' ? 'Toutes les régions' : 'Tutte le regioni'}</option>
              ${opzioniRegione}
            </select>
          </div>
          <ul id="spotList" style="display:none; position:absolute; left:0; right:0; top:calc(100% + 4px); z-index:1000; box-sizing:border-box; list-style:none; padding:4px; margin:0; max-height:260px; overflow-y:auto; background:#fff; border:1px solid rgba(10,42,67,0.25); border-radius:8px; box-shadow:0 8px 24px rgba(0,0,0,0.18);"></ul>
        </div>`;

      // 3) Conteggio spot (es. "Spot in Sicilia (24)"); la lista e' la
      // tendina dentro ricercaHTML (chiusa di default).
      const conteggioHTML = `<div id="spotCount" style="padding:0 2px 6px; font-size:13px; font-weight:bold; color:rgba(10,42,67,0.85);"></div>`;
      const listaHTML = '';

      container.innerHTML = paeseHTML + ricercaHTML + conteggioHTML + listaHTML;

      // Ripristino filtri allo stato precedente (se validi per questo paese)
      const regFiltro = document.getElementById('regFiltro');
      if (regFiltro && this._regione && this._regione !== 'all') {
        const valida = Array.prototype.some.call(regFiltro.options, function (o) { return o.value === this._regione; }, this);
        regFiltro.value = valida ? this._regione : 'all';
      }

      // Listener Regione/Governatorato: aggiorna subito lista + conteggio
      // e calcola le maree sul primo spot della regione selezionata.
      // La tendina resta chiusa e la casella riparte vuota (selezione azzerata).
      if (regFiltro) {
        regFiltro.addEventListener('change', function () {
          this._regione = regFiltro.value || 'all';
          this._spotSelezionato = null;
          this._ricerca = '';
          this._tendinaAperta = false;
          const inp = document.getElementById('filtroSpot');
          if (inp) inp.value = '';
          this.aggiornaPulsanteClear();
          this.aggiornaListaSpot(true);
          this._nascondiTendina();
        }.bind(this));
      }

      // Casella "Cerca spot": valore ripristinato dallo stato — nome dello
      // spot scelto se presente (anche dopo un re-render del pannello),
      // altrimenti ultimo testo digitato.
      const input = document.getElementById('filtroSpot');
      if (input) {
        if (this._spotSelezionato) input.value = this._spotSelezionato.nome;
        else if (this._ricerca) input.value = this._ricerca;

        // Apertura a tendina al focus (con lo spot gia' selezionato il
        // testo viene selezionato: digitando si sostituisce il nome).
        input.addEventListener('focus', function () {
          this._tendinaAperta = true;
          this.aggiornaListaSpot(false);
          this._mostraTendina();
          if (this._spotSelezionato) {
            try { input.select(); } catch (e) { /* noop */ }
          }
        }.bind(this));

        // Digitazione: apre la tendina e filtra (testo/sigla) senza
        // ricalcolare le maree a ogni tasto (autoSelect = false).
        // Un testo diverso dal nome selezionato annulla la selezione.
        input.addEventListener('input', function () {
          if (this._spotSelezionato &&
              this.normalizzaTesto(input.value) !== this.normalizzaTesto(this._spotSelezionato.nome)) {
            this._spotSelezionato = null;
          }
          this._ricerca = input.value;
          this._tendinaAperta = true;
          this.aggiornaPulsanteClear();
          this.aggiornaListaSpot(false);
          this._mostraTendina();
        }.bind(this));
      }

      // Pulsante ✕: svuota la casella/selezione e riapre la ricerca.
      const clearBtn = document.getElementById('clearSpot');
      if (clearBtn) {
        clearBtn.addEventListener('click', function (ev) {
          if (ev) { ev.preventDefault(); ev.stopPropagation(); }
          this._spotSelezionato = null;
          this._ricerca = '';
          this._tendinaAperta = true;
          const inp = document.getElementById('filtroSpot');
          if (inp) inp.value = '';
          this.aggiornaPulsanteClear();
          this.aggiornaListaSpot(false);
          this._mostraTendina();
          if (inp) inp.focus();
        }.bind(this));
      }
      this.aggiornaPulsanteClear();

      // Click fuori dal pannello: chiude la tendina (registrato una sola volta).
      if (!this._clickOutsideHandler) {
        this._clickOutsideHandler = function (ev) {
          if (!this._tendinaAperta) return;
          const panel = document.getElementById('spotSelectorPanel');
          if (panel && ev && panel.contains(ev.target)) return;
          this._tendinaAperta = false;
          this._nascondiTendina();
        }.bind(this);
        document.addEventListener('click', this._clickOutsideHandler);
      }

      // Lista popolata subito ma nascosta: si vedra' solo aprendo la tendina.
      this.aggiornaListaSpot(false);
      this._nascondiTendina();
    },

    opzioniRegioni: function (n) {
      let opzioni = '';
      if (n === 'it') {
        opzioni += '<option value="Liguria">Liguria</option>';
        opzioni += '<option value="Toscana">Toscana</option>';
        opzioni += '<option value="Lazio">Lazio</option>';
        opzioni += '<option value="Campania">Campania</option>';
        opzioni += '<option value="Calabria">Calabria</option>';
        opzioni += '<option value="Puglia">Puglia</option>';
        opzioni += '<option value="Sicilia">Sicilia</option>';
        opzioni += '<option value="Sardegna">Sardegna</option>';
      } else if (n === 'fr') {
        opzioni += `<option value="PACA / Côte d'Azur">PACA / Côte d'Azur</option>`;
        opzioni += '<option value="Bretagne">Bretagne</option>';
        opzioni += '<option value="Occitanie">Occitanie</option>';
        opzioni += '<option value="Nouvelle-Aquitaine">Nouvelle-Aquitaine</option>';
        opzioni += '<option value="Normandie">Normandie</option>';
        opzioni += '<option value="Corse">Corse</option>';
      } else if (n === 'tn') {
        opzioni += '<option value="Biserta">Biserta</option>';
        opzioni += '<option value="Cap Bon">Cap Bon</option>';
        opzioni += '<option value="Tunisi">Tunisi</option>';
        opzioni += '<option value="Sousse / Sahel">Sousse / Sahel</option>';
        opzioni += '<option value="Mahdia">Mahdia</option>';
        opzioni += '<option value="Sfax">Sfax</option>';
        opzioni += '<option value="Gabès">Gabès</option>';
        opzioni += '<option value="Djerba">Djerba</option>';
        opzioni += '<option value="Medenine">Medenine</option>';
      }
      return opzioni;
    },

    // Minuscole senza accenti: "Gabès" == "gabes", "ME" == "me"
    normalizzaTesto: function (testo) {
      return String(testo || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').trim();
    },

    _mostraTendina: function () {
      const lista = document.getElementById('spotList');
      if (lista) lista.style.display = 'block';
    },

    _nascondiTendina: function () {
      const lista = document.getElementById('spotList');
      if (lista) lista.style.display = 'none';
    },

    // ✕ visibile solo quando c'e' uno spot selezionato da cancellare.
    aggiornaPulsanteClear: function () {
      const btn = document.getElementById('clearSpot');
      if (btn) btn.style.display = this._spotSelezionato ? 'flex' : 'none';
    },

    // Click su uno spot della tendina (indice nelle ultime voci renderizzate:
    // niente lat/lon o nomi con apici dentro stringhe inline).
    selezionaSpotByIndex: function (idx) {
      const v = (this._ultimeVoci || [])[Number(idx)];
      if (v) this.selezionaSpot(v);
    },

    // Selezione spot: tendina chiusa subito, nome dello spot nella casella
    // (con ✕), poi renderQuandoPescare(lat, lon) per le maree reali.
    // Lo stato salvato prima della chiamata fa sopravvivere la selezione a
    // un eventuale re-render del pannello dentro renderQuandoPescare:
    // aggiornaPannelloSelezione() lo ripristina da _spotSelezionato e qui
    // lo riaffermiamo dopo la chiamata (senza richiamare il render).
    selezionaSpot: function (v) {
      if (!v || !Number.isFinite(v.lat) || !Number.isFinite(v.lon)) return;
      const nome = v.nome || v.testo || '';
      this._spotSelezionato = { nome: nome, testo: v.testo || nome, lat: v.lat, lon: v.lon };
      this._ricerca = nome;
      this._tendinaAperta = false;

      const inp = document.getElementById('filtroSpot');
      if (inp) inp.value = nome;
      this.aggiornaPulsanteClear();
      this._nascondiTendina();

      if (typeof renderQuandoPescare === 'function') {
        renderQuandoPescare(v.lat, v.lon);
      }

      const ripristina = function () {
        const inp2 = document.getElementById('filtroSpot');
        if (inp2 && this._spotSelezionato) inp2.value = this._spotSelezionato.nome;
        this._tendinaAperta = false;
        this.aggiornaPulsanteClear();
        this._nascondiTendina();
      }.bind(this);
      ripristina();
      if (typeof requestAnimationFrame === 'function') requestAnimationFrame(ripristina);
    },

    // autoSelect=true (cambio Regione): maree anche sul primo spot filtrato.
    // autoSelect=false (ricerca testuale / apertura pannello): solo lista+conteggio.
    aggiornaListaSpot: function (autoSelect) {
      const lista = document.getElementById('spotList');
      if (!lista) return;

      const n = nazioneAttiva || 'it';
      let spots;
      if (n === 'it') spots = (typeof spotsItalia !== 'undefined') ? spotsItalia : [];
      else if (n === 'fr') spots = (typeof spotsFranceExternal !== 'undefined') ? spotsFranceExternal : [];
      else if (n === 'tn') spots = (typeof spotsTunisiaExternal !== 'undefined') ? spotsTunisiaExternal : [];
      else spots = [];

      const regSel = document.getElementById('regFiltro');
      const qInput = document.getElementById('filtroSpot');
      const regioneSelezionata = regSel ? (regSel.value || 'all') : 'all';
      const queryGrezza = qInput ? qInput.value : '';
      let query = this.normalizzaTesto(queryGrezza);
      // Casella col nome dello spot scelto: quel testo non e' un filtro,
      // altrimenti riaprendo la tendina si vedrebbe solo quello spot.
      if (this._spotSelezionato && query &&
          query === this.normalizzaTesto(this._spotSelezionato.nome)) {
        query = '';
      }
      this._regione = regioneSelezionata;
      this._ricerca = queryGrezza;

      const voci = [];
      let totaleRegione = 0;

      (spots || []).forEach(s => {
        const regSpot = String(s.reg || s.region || s.regione || s.area || '');

        // Filtro Regione/Governatorato: match in entrambe le direzioni
        // (il valore dello spot puo' essere piu' lungo/corto dell'opzione)
        if (regioneSelezionata !== 'all') {
          const regNorm = this.normalizzaTesto(regSpot);
          const selNorm = this.normalizzaTesto(regioneSelezionata);
          if (!(regNorm && (regNorm.includes(selNorm) || selNorm.includes(regNorm)))) return;
        }
        totaleRegione++;

        let nome = s.nome || s.name || (s.nome_fr || 'Spot');

        // Sigla provincia: campo diretto se presente, altrimenti mappa
        // esistente; nome completo calcolato PRIMA del filtro testuale
        // cosi' la ricerca trova anche "ME", "(ME)" e la regione.
        let sigla = String(s.sigla || s.siglaProvincia || s.provincia || s.prov || '').trim();
        if (n === 'it' && !/\(\w{2}\)\s*$/.test(nome)) {
          if (!sigla) sigla = this.siglaProvinciaDaRegione(regSpot) || this.siglaProvinciaDaRegione(nome) || '';
          if (sigla && !nome.includes(sigla)) nome = nome + ' (' + sigla + ')';
        } else if (!sigla) {
          const m = String(nome).match(/\((\w{2})\)\s*$/);
          if (m) sigla = m[1];
        }

        // Filtro testuale aggiuntivo: nome completo, sigla e regione
        if (query) {
          const haystack = this.normalizzaTesto(nome + ' ' + sigla + ' ' + regSpot + ' ' + (s.region || '') + ' ' + (s.regione || ''));
          if (!haystack.includes(query)) return;
        }

        let lat = s.lat ?? (Array.isArray(s.coords) ? s.coords[0] : undefined);
        let lon = s.lon ?? (Array.isArray(s.coords) ? s.coords[1] : undefined);
        if (!Number.isFinite(lat) || !Number.isFinite(lon)) return;

        let regione = '';
        if (n === 'fr' && s.region) regione = ' — ' + s.region;
        if (n === 'tn' && s.region) regione = ' — ' + s.region;

        voci.push({ nome: nome, testo: nome + regione, lat: lat, lon: lon });
      });

      this._ultimeVoci = voci;

      let html = '';
      let primo = null;
      voci.forEach((v, i) => {
        if (!primo) primo = v;
        html += `<li style="padding:6px 8px; margin:3px 0; background:rgba(255,255,255,0.3); border-radius:8px; cursor:pointer;" onclick="SpotSelector.selezionaSpotByIndex(${i})">${v.testo}</li>`;
      });

      lista.innerHTML = html || '<li style="padding:12px; color:rgba(0,0,0,0.5);">Nessuno spot trovato</li>';
      // Visibilita' secondo lo stato: chiusa all'apertura/cambio Regione,
      // aperta solo da focus/digitazione nella casella "Cerca spot".
      lista.style.display = this._tendinaAperta ? 'block' : 'none';

      // Conteggio: "Spot in Sicilia (24)" / "Spot in Sicilia (3 su 24)"
      const conteggio = document.getElementById('spotCount');
      if (conteggio) {
        const lingua = (typeof linguaAttuale !== 'undefined' && linguaAttuale) ? linguaAttuale : 'it';
        let base;
        if (regioneSelezionata !== 'all') {
          const label = this.etichettaRegione(regioneSelezionata);
          base = (lingua === 'fr') ? ('Spots en ' + label) : ('Spot in ' + label);
        } else {
          base = (lingua === 'fr') ? 'Tous les spots' : 'Tutti gli spot';
        }
        conteggio.textContent = (query && regioneSelezionata !== 'all')
          ? base + ' (' + voci.length + ' su ' + totaleRegione + ')'
          : base + ' (' + voci.length + ')';
      }

      // Maree automatiche sul primo spot della regione (solo da tendina
      // Regioni), a tendina chiusa prima e dopo l'eventuale re-render.
      if (autoSelect && primo && typeof renderQuandoPescare === 'function') {
        this._tendinaAperta = false;
        this._nascondiTendina();
        renderQuandoPescare(primo.lat, primo.lon);
        this._tendinaAperta = false;
        this.aggiornaPulsanteClear();
        this._nascondiTendina();
        if (typeof requestAnimationFrame === 'function') {
          const self = this;
          requestAnimationFrame(function () { self._nascondiTendina(); });
        }
      }
    },

    etichettaRegione: function (reg) {
      if (linguaAttuale !== 'fr') return reg;
      const labels = {
        'Liguria': 'Ligurie', 'Toscana': 'Toscane', 'Lazio': 'Latium',
        'Campania': 'Campanie', 'Calabria': 'Calabre', 'Puglia': 'Pouilles',
        'Sicilia': 'Sicile', 'Sardegna': 'Sardaigne', 'Emilia-Romagna': 'Émilie-Romagne',
        'Veneto': 'Vénétie', 'Friuli-VG': 'Frioul-Vénétie Julienne',
        'Occitanie': 'Occitanie', 'Nouvelle-Aquitaine': 'Nouvelle-Aquitaine',
        'Normandie': 'Normandie', 'Corse': 'Corse', 'Biserta': 'Bizerte',
        'Cap Bon': 'Cap Bon', 'Tunis': 'Tunis', 'Sousse / Sahel': 'Sousse / Sahel',
        'Mahdia': 'Mahdia', 'Sfax': 'Sfax', 'Gabès': 'Gabès', 'Djerba': 'Djerba',
        'Medenine': 'Médenine'
      };
      return labels[reg] || reg;
    },

    // Sigle provincia italiane (per aggiungere (XX) agli spot senza sigla)
    siglaProvinciaDaRegione: function (reg) {
      // Mappa città/regione -> sigla
      const mappa = {
        'messina': 'ME', 'catania': 'CT', 'palermo': 'PA', 'cagliari': 'CA',
        'taranto': 'TA', 'bari': 'BA', 'napoli': 'NA', 'salerno': 'SA',
        'genova': 'GE', 'livorno': 'LI', 'la spezia': 'SP', 'monza': 'MB',
        'milano': 'MI', 'bologna': 'BO', 'firenze': 'FI', 'roma': 'RM',
        'venezia': 'VE', 'verona': 'VR', 'padova': 'PD', 'treviso': 'TV',
        'vicenza': 'VI', 'ancona': 'AN', 'catanzaro': 'CZ', 'reggio': 'RC'
      };
      const testo = String(reg || '').toLowerCase();
      if (!testo) return null;
      if (mappa[testo]) return mappa[testo];
      // Fallback per sottostringa: "Sicilia - Messina" / nome spot -> ME
      for (const chiave in mappa) {
        if (testo.includes(chiave)) return mappa[chiave];
      }
      return null;
    },

    filtraSpot: function () { this.aggiornaListaSpot(); },
    showHome: function () { /* non usata */ },
    init: function () { this.aggiornaPannelloSelezione(); }
  };

  // Avvio: se #spotSelectorPanel esiste, inizializza
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', function () { window.SpotSelector.init(); });
  } else {
    window.SpotSelector.init();
  }
})();
