/* === DIARIO CATTURE — js/diario.js === */
/* Gestisce catture, statistiche, export/import JSON.
   Salva in localStorage["diario_catture"]. */

const DIARIO_KEY = "diario_catture";
const FOTO_MAX_PX = 600;

/* ---------- helpers ---------- */
function diarioGetCatture() {
  try { return JSON.parse(localStorage.getItem(DIARIO_KEY)) || []; }
  catch (e) { return []; }
}
function diarioSetCatture(arr) { localStorage.setItem(DIARIO_KEY, JSON.stringify(arr)); }
function escapeHtml(s) {
  if (typeof s !== 'string') return String(s);
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}
function diarioSanizzaCattura(a) {
  return {
    id: a.id || diarioGetId(),
    dataOra: a.dataOra || new Date().toISOString(),
    specie: a.specie || "",
    peso: a.peso || "",
    lunghezza: a.lunghezza || "",
    esca: a.esca || "",
    spot: a.spot || "",
    note: a.note || "",
    foto: a.foto || null
  };
}
function diarioGetId() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }
function diarioFmtData(iso) {
  const d = new Date(iso); if (isNaN(d)) return iso;
  return d.toLocaleString(linguaAttuale === "fr" ? "fr-FR" : "it-IT", {
    day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit"
  });
}

/* ---------- foto compressa ---------- */
function diarioComprimiFoto(file, cb) {
  const reader = new FileReader();
  reader.onload = function (ev) {
    const img = new Image();
    img.onload = function () {
      const maxSide = FOTO_MAX_PX;
      let w = img.width, h = img.height;
      if (w > maxSide || h > maxSide) {
        if (w > h) { h = Math.round(h * maxSide / w); w = maxSide; }
        else { w = Math.round(w * maxSide / h); h = maxSide; }
      }
      const canvas = document.createElement("canvas");
      canvas.width = w; canvas.height = h;
      const ctx = canvas.getContext("2d");
      ctx.drawImage(img, 0, 0, w, h);
      cb(canvas.toDataURL("image/jpeg", 0.82));
    };
    img.src = ev.target.result;
  };
  reader.readAsDataURL(file);
}

/* ---------- statistiche ---------- */
function diarioCalcolaStatistiche(catture) {
  if (!catture.length) return { totale: 0, record: null, escaMigliore: null, pesoTotale: 0 };
  let record = catture[0];
  let pesoTotale = 0;
  const conteggioEsche = {};
  for (const c of catture) {
    if (c.peso && parseFloat(c.peso) > parseFloat(record.peso || 0)) record = c;
    if (c.peso) pesoTotale += parseFloat(c.peso) || 0;
    if (c.esca) conteggioEsche[c.esca] = (conteggioEsche[c.esca] || 0) + 1;
  }
  let escaMigliore = null, maxCount = 0;
  for (const [esca, cnt] of Object.entries(conteggioEsche)) {
    if (cnt > maxCount) { maxCount = cnt; escaMigliore = esca; }
  }
  return { totale: catture.length, record, escaMigliore, pesoTotale: pesoTotale.toFixed(2) };
}

/* ---------- export / import ---------- */
function diarioExportJSON() {
  const data = diarioGetCatture();
  if (!data.length) {
    alert(linguaAttuale === "fr" ? "Aucune capture à exporter." : "Nessuna cattura da esportare.");
    return;
  }
  const blob = new Blob([JSON.stringify({ diario: data, esportato: new Date().toISOString() }, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = "diario_catture_" + new Date().toISOString().slice(0, 10) + ".json";
  a.click();
  URL.revokeObjectURL(url);
}
function diarioImportJSON(file) {
  const reader = new FileReader();
  reader.onload = function (ev) {
    try {
      const parsed = JSON.parse(ev.target.result);
      const arr = Array.isArray(parsed) ? parsed : (parsed.diario || []);
      if (!Array.isArray(arr)) throw new Error("Formato non valido");
      const esistenti = diarioGetCatture();
      const nuovi = arr.filter(a => !esistenti.some(e => e.id === a.id)).map(diarioSanizzaCattura);
      diarioSetCatture([...esistenti, ...nuovi]);
      if (typeof showDiario === "function") showDiario();
      else alert(linguaAttuale === "fr" ? "Importation terminée." : "Importazione completata.");
    } catch (e) {
      alert(linguaAttuale === "fr" ? "Fichier non valide." : "File non valido.");
    }
  };
  reader.readAsText(file);
}

/* ---------- salva/elimina cattura ---------- */
function diarioSalvaCattura(ev) {
  ev.preventDefault();
  const dataOra = document.getElementById("cattDataOra").value;
  const specie = document.getElementById("cattSpecie").value.trim();
  const peso = document.getElementById("cattPeso").value;
  const lunghezza = document.getElementById("cattLunghezza").value;
  const esca = document.getElementById("cattEsca").value.trim();
  const spot = document.getElementById("cattSpot").value.trim();
  const note = document.getElementById("cattNote").value.trim();
  const fileInput = document.getElementById("cattFoto");

  function salva(foto) {
    const catt = { id: diarioGetId(), dataOra: dataOra || new Date().toISOString(), specie, peso, lunghezza, esca, spot, note, foto: foto || null };
    const arr = diarioGetCatture(); arr.push(catt); diarioSetCatture(arr); showDiario();
  }
  if (fileInput.files.length > 0) diarioComprimiFoto(fileInput.files[0], salva);
  else salva(null);
}
function diarioEliminaCattura(id) {
  if (!confirm(linguaAttuale === "fr" ? "Supprimer cette capture ?" : "Eliminare questa cattura?")) return;
  const arr = diarioGetCatture().filter(c => c.id !== id); diarioSetCatture(arr); showDiario();
}
function diarioMostraFoto(src) {
  const overlay = document.createElement("div"); overlay.className = "fullscreen-overlay";
  overlay.onclick = () => overlay.remove();
  overlay.innerHTML = `<img src="${src}" class="fullscreen-img loaded" style="cursor:zoom-out;">`;
  document.body.appendChild(overlay);
}
function diarioAggiornaFotoBtn() {
  const input = document.getElementById("cattFoto");
  const nameEl = document.getElementById("cattFotoName");
  if (!input || !nameEl) return;
  if (input.files && input.files.length > 0) {
    nameEl.textContent = "✅ " + input.files[0].name;
    nameEl.style.color = "#059669";
    nameEl.style.fontWeight = "700";
  } else {
    nameEl.textContent = linguaAttuale === "fr" ? "Aucune photo sélectionnée" : "Nessuna foto selezionata";
    nameEl.style.color = "#555";
    nameEl.style.fontWeight = "";
  }
}

/* ---------- rendering ---------- */
function renderDiario() {
  const catture = diarioGetCatture(); const stats = diarioCalcolaStatistiche(catture);
  const t = (it, fr) => linguaAttuale === "fr" ? fr : it;

  const statsHtml = `
    <div style="display:grid;grid-template-columns:repeat(2,1fr);gap:10px;margin-bottom:14px;">
      <div class="card" style="cursor:default;padding:14px 10px;"><div style="font-size:24px;">📊</div>
        <div style="font-size:13px;font-weight:700;margin-top:4px;">${t("Totale catture","Total des captures")}</div>
        <div style="font-size:22px;font-weight:900;color:#0077b6;">${stats.totale}</div></div>
      <div class="card" style="cursor:default;padding:14px 10px;"><div style="font-size:24px;">🏆</div>
        <div style="font-size:13px;font-weight:700;margin-top:4px;">${t("Cattura record","Record de capture")}</div>
        <div style="font-size:15px;font-weight:800;color:#e67e22;">${stats.record ? escapeHtml(stats.record.specie) + " • " + stats.record.peso + " kg" : "—"}</div></div>
      <div class="card" style="cursor:default;padding:14px 10px;"><div style="font-size:24px;">🪱</div>
        <div style="font-size:13px;font-weight:700;margin-top:4px;">${t("Esca migliore","Meilleur appât")}</div>
        <div style="font-size:15px;font-weight:800;color:#059669;">${stats.escaMigliore ? escapeHtml(stats.escaMigliore) : "—"}</div></div>
      <div class="card" style="cursor:default;padding:14px 10px;"><div style="font-size:24px;">⚖️</div>
        <div style="font-size:13px;font-weight:700;margin-top:4px;">${t("Peso totale","Poids total")}</div>
        <div style="font-size:22px;font-weight:900;color:#0a2a43;">${stats.pesoTotale} kg</div></div>
    </div>`;

  const formHtml = `
    <div class="card" style="cursor:default;margin-bottom:14px;">
      <h3 style="margin:0 0 12px;">📝 ${t("Nuova cattura","Nouvelle capture")}</h3>
      <form id="formCattura" onsubmit="diarioSalvaCattura(event)">
        <input class="modal-input" type="datetime-local" id="cattDataOra" required
          style="width:100%;padding:10px 12px;border-radius:10px;border:1px solid #d0d7de;font-size:13px;margin-bottom:10px;background:white;color:#0a2a43;">
        <input class="modal-input" type="text" id="cattSpecie" placeholder="${t("Specie (es. Orata)","Espèce (ex. Dorade)")}" required
          style="width:100%;padding:10px 12px;border-radius:10px;border:1px solid #d0d7de;font-size:13px;margin-bottom:10px;background:white;color:#0a2a43;">
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-bottom:10px;">
          <input class="modal-input" type="number" step="0.01" id="cattPeso" placeholder="${t("Peso (kg)","Poids (kg)")}"
            style="width:100%;padding:10px 12px;border-radius:10px;border:1px solid #d0d7de;font-size:13px;background:white;color:#0a2a43;">
          <input class="modal-input" type="number" step="0.1" id="cattLunghezza" placeholder="${t("Lunghezza (cm)","Longueur (cm)")}"
            style="width:100%;padding:10px 12px;border-radius:10px;border:1px solid #d0d7de;font-size:13px;background:white;color:#0a2a43;">
        </div>
        <input class="modal-input" type="text" id="cattEsca" placeholder="${t("Esca (es. Americano)","Appât (ex. Américain)")}" required
          style="width:100%;padding:10px 12px;border-radius:10px;border:1px solid #d0d7de;font-size:13px;margin-bottom:10px;background:white;color:#0a2a43;">
        <input class="modal-input" type="text" id="cattSpot" placeholder="${t("Spot (es. Scoglio grande)","Spot (ex. Grand rocher)")}"
          style="width:100%;padding:10px 12px;border-radius:10px;border:1px solid #d0d7de;font-size:13px;margin-bottom:10px;background:white;color:#0a2a43;">
        <textarea class="modal-input" id="cattNote" placeholder="${t("Note (profondità, condizioni...)","Notes (profondeur, conditions...)")}" rows="2"
          style="width:100%;padding:10px 12px;border-radius:10px;border:1px solid #d0d7de;font-size:13px;margin-bottom:10px;resize:vertical;background:white;color:#0a2a43;"></textarea>
        <label style="display:block;font-size:12px;font-weight:600;margin-bottom:4px;color:#555;">📷 ${t("Foto (max 600px)","Photo (max 600px)")}</label>
        <input type="file" id="cattFoto" accept="image/*" style="display:none;" onchange="diarioAggiornaFotoBtn()">
        <div onclick="document.getElementById('cattFoto').click()" style="display:flex;align-items:center;gap:8px;width:100%;padding:10px 12px;border-radius:10px;border:1px dashed #0077b6;font-size:13px;margin-bottom:4px;background:#f1f6fa;color:#0a2a43;cursor:pointer;box-sizing:border-box;">
          <span style="font-size:16px;">📷</span>
          <span style="font-weight:700;color:#0077b6;">${t("Scegli foto","Choisir une photo")}</span>
        </div>
        <div id="cattFotoName" style="font-size:11px;color:#555;margin-bottom:10px;padding-left:4px;">${t("Nessuna foto selezionata","Aucune photo sélectionnée")}</div>
        <button type="submit" class="btn-salva-spot"
          style="width:100%;background:linear-gradient(90deg,#059669,#10b981);color:white;border:none;padding:12px;border-radius:12px;font-size:14px;font-weight:700;cursor:pointer;">
          💾 ${t("Salva cattura","Enregistrer la capture")}
        </button>
      </form>
    </div>`;

  const listaHtml = catture.length
    ? `<div style="margin-bottom:14px;"><h3 style="margin:0 0 10px;">📋 ${t("Catture registrate","Captures enregistrées")}</h3>`
      + catture.slice().reverse().map(c => `
        <div class="card" style="cursor:default;margin-bottom:8px;padding:12px;">
          <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px;">
            <div style="flex:1;min-width:0;">
              <div style="font-weight:800;font-size:14px;">${escapeHtml(c.specie || "—")} ${c.peso ? "• " + c.peso + " kg" : ""}</div>
              <div style="font-size:11px;opacity:0.65;margin-top:2px;">${diarioFmtData(c.dataOra)}${c.lunghezza ? " • " + c.lunghezza + " cm" : ""}</div>
              <div style="font-size:12px;margin-top:4px;">🪱 ${escapeHtml(c.esca || "—")}${c.spot ? " &nbsp; 📍 " + escapeHtml(c.spot) : ""}</div>
              ${c.note ? `<div style="font-size:11px;opacity:0.7;margin-top:4px;">${escapeHtml(c.note)}</div>` : ""}
              ${c.foto ? `<img src="${c.foto}" style="width:100%;max-width:260px;height:160px;object-fit:cover;border-radius:10px;margin-top:8px;display:block;cursor:zoom-in;" onclick="diarioMostraFoto(this.src)">` : ""}
            </div>
            <button onclick="diarioEliminaCattura('${c.id}')" style="background:none;border:none;color:#e74c3c;font-size:20px;cursor:pointer;padding:4px;flex-shrink:0;">🗑️</button>
          </div>
        </div>`).join("") + `</div>`
    : `<div class="card" style="cursor:default;text-align:center;padding:30px 16px;margin-bottom:14px;opacity:0.6;">
        <div style="font-size:36px;margin-bottom:8px;">🎣</div>
        <p style="margin:0;font-size:13px;">${t("Nessuna cattura registrata. Aggiungi la prima!","Aucune capture enregistrée. Ajoutez la première !")}</p>
      </div>`;

  const ioHtml = `
    <div class="card" style="cursor:default;padding:14px;"><h3 style="margin:0 0 10px;">💾 ${t("Backup","Sauvegarde")}</h3>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;">
        <button onclick="diarioExportJSON()" class="btn-esporta"
          style="background:linear-gradient(90deg,#059669,#10b981);color:white;border:none;padding:11px;border-radius:12px;font-size:13px;font-weight:700;cursor:pointer;">
          ⬇️ ${t("Esporta JSON","Exporter JSON")}
        </button>
        <label class="btn-importa"
          style="background:linear-gradient(90deg,#7c3aed,#a78bfa);color:white;border:none;padding:11px;border-radius:12px;font-size:13px;font-weight:700;cursor:pointer;text-align:center;">
          ⬆️ ${t("Importa JSON","Importer JSON")}
          <input type="file" accept="application/json,.json" style="display:none;" onchange="diarioImportJSON(this.files[0]);this.value='';">
        </label>
      </div>
      <p style="font-size:11px;opacity:0.55;margin:8px 0 0;">
        ${t("Esporta una copia di backup e reimportala per recuperare le catture.","Exportez une copie de sauvegarde et réimportez-la pour récupérer les captures.")}
      </p>
    </div>`;

  const tornaHtml = `<button onclick="goTo(showHome)" style="width:100%;margin-top:6px;">${t("🏠 Torna alla Home","🏠 Retour à l'accueil")}</button>`;

  return `<h2 style="margin-top:0;">🎣 ${t("Diario Catture","Journal de Prises")}</h2>${statsHtml}${formHtml}${listaHtml}${ioHtml}${tornaHtml}`;
}

/* ---------- pagina dedicata ---------- */
function showDiario() {
  document.body.classList.remove("home-active");
  document.getElementById("content").innerHTML = renderDiario();
  const fileInput = document.getElementById("cattFoto"); if (fileInput) fileInput.value = "";
}

/* ---------- globale ---------- */
window.showDiario = showDiario;
window.diarioExportJSON = diarioExportJSON;
window.diarioImportJSON = diarioImportJSON;
window.diarioEliminaCattura = diarioEliminaCattura;
window.diarioMostraFoto = diarioMostraFoto;
window.diarioAggiornaFotoBtn = diarioAggiornaFotoBtn;