/* ═════════════════════════════════════════════════════════════════════════════
   prova-modelli.js — 27/12/2026 · LA PROVA DEI MODELLI (scheda «DMaster»)

   Maurizio: «Ti ricordi che volevamo fare la prova dei diversi modelli e caratteristiche per capire come fare
   paesaggi, mappe, oggetti e personaggi?» → «A · Due giri»: prima i modelli (8 soggetti × 4 modelli), poi qualità,
   risoluzione e stile solo sul vincitore di ogni tipo.

   · Gli stessi testi veri della storia, con ogni modello, a parità di prezzo.
   · Li fa il server (funzione «cantiere-immagini», campo «opzioni»): ogni riga chiede il suo modello e non ripiega su
     un altro. Le righe stanno a parte (campagna «prova:<storia>»), quindi non finiscono nella storia.
   · Si spende solo col doppio tocco; si può fare un tipo alla volta.
   · La scelta va in «scelte_immagini» (account × tipo): da lì in poi il server usa quel modello per quel tipo.
   ═════════════════════════════════════════════════════════════════════════════ */
/* 27/12, 20:14 · Maurizio: «Io farei a parità di prezzo. Se ci sono modelli che garantiscono migliore qualità a stesso
   prezzo, teniamo quella come barra». La barra è circa 11 centesimi a immagine: lì tre modelli su quattro fanno il 4K.
   Ognuno sta al meglio che dà a quel prezzo:
     · GPT Image 2.5 e 2.6: 4K a qualità alta (xhigh e max costano 1,8 e 4 volte tanto); la 2.6 ragiona già al massimo
     · Nano Banana 3: 4K col ragionamento alto (di suo sta sul medio)
     · Nano Banana Pro: 2K, 13 centesimi: meno di così non costa, quindi è lui a doversi guadagnare il prezzo in più
   Prezzi pubblicati, letti il 27/12/2026, per formato.
   Formati (Maurizio, 20:21): luoghi, mappe e personaggi in 16:9 (i personaggi ritagliati, larghi quanto la TV); gli
   oggetti quadrati e ritagliati, perché la stessa immagine va sul tavolo quando si trovano e poi nello zaino. */
const PM_MODELLI = [
  { id: 'gpt-image-2.5-sunburst', chi: 'openai', nome: 'GPT Image 2.5', come: '4K · qualità alta', prezzo: { '16:9': .10, '1:1': .107 }, op: { qualita: 'high', misura: '4K' },
    /* 27/12, 22:05 · Maurizio: «A · La nuova»: in 4K il terreno visto dall'alto prende una trama a maglia; stesso prezzo, meno pixel, trama quasi sparita */
    per: { scontro: { come: '2560×1440 · qualità più alta', op: { qualita: 'xhigh', misura: '2.5K' } } } },
  { id: 'gpt-image-2.6-sunburst', chi: 'openai', nome: 'GPT Image 2.6', come: '4K · ragionamento alto', prezzo: { '16:9': .10, '1:1': .107 }, op: { qualita: 'high', misura: '4K' } },
  { id: 'gemini-nano-banana-3', chi: 'google', nome: 'Nano Banana 3', come: '4K · ragionamento alto', prezzo: .113, op: { misura: '4K', pensiero: 'alto' } },
  { id: 'gemini-3-pro-image', chi: 'google', nome: 'Nano Banana Pro', come: '2K · ragiona sempre', prezzo: .134, op: { misura: '2K' } },
];
/* come lavora un modello su un tipo d'immagine: di solito uguale per tutti, salvo dove la prova ha detto altro */
const pmCome = (m, tipo) => ((m.per && m.per[tipo]) || m).come, pmOp = (m, tipo) => ((m.per && m.per[tipo]) || m).op;
const pmPrezzo = (m, voce) => typeof m.prezzo === 'number' ? m.prezzo : m.prezzo[(voce && voce.aspect) || '16:9'] || m.prezzo['16:9'];
/* le 4K pesano decine di MB: in pagina va una copia ridotta fatta dal server, l'originale si apre a parte */
const pmMini = (url, w, q = 85, originale = false) => /\/storage\/v1\/object\/public\//.test(url || '') ? url.replace('/storage/v1/object/public/', '/storage/v1/render/image/public/') + `?width=${w}&quality=${q}&resize=contain${originale ? '&format=origin' : ''}` : url;
const PM_GRUPPI = [
  { tipo: 'scena', nome: 'Luoghi', per: 'per i luoghi', soggetti: [['s06', 'veduta ampia, tante case piccole'], ['l02', 'interno: luce del camino e persone']] },
  { tipo: 'mappa', nome: 'Mappe del tavolo', per: 'per le mappe del tavolo', soggetti: [['mappa:costa', 'ridipinta dal tuo schizzo: guarda se i luoghi restano al loro posto']] },
  { tipo: 'scontro', nome: 'Mappe degli scontri', per: 'per le mappe degli scontri', soggetti: [['mappa:bm-segheria', 'dall\'alto, senza persone: ci vanno sopra le miniature']] },
  { tipo: 'personaggio', nome: 'Personaggi', per: 'per i personaggi', soggetti: [['personaggio:marchirosso', 'volto, gesto e mantello rosso'], ['personaggio:garaele', 'capelli lunghi: guarda il bordo del ritaglio']] },
  { tipo: 'oggetto', nome: 'Oggetti', per: 'per gli oggetti', soggetti: [['oggetto:pugnale', 'metallo e rune, visto dall\'alto'], ['oggetto:lanterna', 'luce verde dentro la pietra']] },
];
const PM = { righe: [], scelte: {}, caricato: false, errore: '', occupato: '', ritagli: new Map(), giro: null };
const pmCampagna = () => { const st = dmStoria(); return st ? 'prova:' + st.campaign_id : null; };
const pmChiave = (soggetto, modello) => soggetto + '|' + modello;
const pmModello = id => PM_MODELLI.find(m => m.id === id) || null;
const pmVoce = k => { const st = dmStoria(); return st ? (st.voci || []).find(v => v.chiave === k) || null : null; };
const pmHa = m => !!(DM.chiavi && DM.chiavi[m.chi]);

async function pmCarica(){
  const cid = pmCampagna(); if (!cid) { PM.caricato = true; return; }
  try {
    const sb = Accesso.sb;
    const [r, s] = await Promise.all([
      sb.from('tale_immagini').select('chiave, stato, errore, url, modello, serve_scontorno, preso_at, fatta_at').eq('campaign_id', cid),
      sb.from('scelte_immagini').select('tipo, opzioni')]);
    if (r.error) throw new Error(r.error.message);
    if (s.error) throw new Error(s.error.message);
    PM.righe = r.data || []; PM.scelte = {};
    for (const x of s.data || []) PM.scelte[x.tipo] = x.opzioni;
    PM.errore = '';
  } catch(e){ PM.errore = String((e && e.message) || e); }
  PM.caricato = true;
}

/** Le caselle di un gruppo (o di tutti): soggetto × modello, con lo stato. */
function pmCaselle(gruppo){
  const per = new Map(PM.righe.map(r => [r.chiave, r])), out = [];
  for (const g of PM_GRUPPI){
    if (gruppo && g.tipo !== gruppo) continue;
    for (const [k, perche] of g.soggetti){
      const v = pmVoce(k); if (!v) continue;
      for (const m of PM_MODELLI){
        const r = per.get(pmChiave(k, m.id));
        const stato = !r || r.stato === 'annullata' ? (r && r.url ? 'fatta' : 'da-fare') : r.stato === 'in_coda' ? 'coda' : r.stato === 'in_corso' ? 'corso' : r.stato === 'errore' ? 'errore' : 'fatta';
        const sec = r && r.preso_at && r.fatta_at ? Math.round((new Date(r.fatta_at) - new Date(r.preso_at)) / 1000) : 0;
        out.push({ gruppo: g, soggetto: k, perche, voce: v, m, stato, url: r && r.url, errore: r && r.errore, ritaglio: !!(r && r.serve_scontorno), sec: sec > 0 && sec < 900 ? sec : 0 });
      }
    }
  }
  return out;
}
const pmDaFare = gruppo => pmCaselle(gruppo).filter(c => (c.stato === 'da-fare' || c.stato === 'errore') && pmHa(c.m));
const pmTotale = cs => cs.reduce((a, c) => a + pmPrezzo(c.m, c.voce), 0);

/* ── il ritaglio dal fondo verde (Nano Banana Pro non fa la trasparenza): lo stesso metodo di scontorno.js di
      DMaster, qui solo per mostrare la figura com'è davvero nell'app ── */
function pmScontorna(data, w, h, soglia = 70, morbido = 40){
  const dist = (i, k) => Math.hypot(data[i] - k[0], data[i + 1] - k[1], data[i + 2] - k[2]);
  const bordi = [];
  for (let x = 0; x < w; x++) bordi.push(x, (h - 1) * w + x);
  for (let y = 1; y < h - 1; y++) bordi.push(y * w, y * w + w - 1);
  if (bordi.filter(p => data[p * 4 + 3] < 16).length / bordi.length > .6) return false;
  const med = c => { const v = bordi.map(p => data[p * 4 + c]).sort((a, b) => a - b); return v[v.length >> 1]; };
  const chiave = [med(0), med(1), med(2)];
  if (bordi.filter(p => dist(p * 4, chiave) < soglia).length / bordi.length < .7) return false;
  const fondo = new Uint8Array(w * h), pila = [];
  const prova = q => { if (!fondo[q] && dist(q * 4, chiave) < soglia){ fondo[q] = 1; pila.push(q); } };
  bordi.forEach(prova);
  while (pila.length){ const p = pila.pop(), x = p % w; if (x > 0) prova(p - 1); if (x < w - 1) prova(p + 1); if (p >= w) prova(p - w); if (p < w * (h - 1)) prova(p + w); }
  for (let p = 0; p < w * h; p++){
    const i = p * 4, x = p % w; if (fondo[p]){ data[i + 3] = 0; continue; }
    let vicino = false, accanto = false;
    for (let k = 1; k <= 3 && !vicino; k++) if ((x >= k && fondo[p - k]) || (x < w - k && fondo[p + k]) || (p >= w * k && fondo[p - w * k]) || (p < w * (h - k) && fondo[p + w * k])){ vicino = true; accanto = k === 1; }
    if (accanto) data[i + 3] = Math.round(data[i + 3] * (.35 + .65 * Math.max(0, Math.min(1, (dist(i, chiave) - soglia) / morbido))));
    if (vicino){ const m = Math.max(data[i], data[i + 2]); if (data[i + 1] > m) data[i + 1] = Math.round(m + (data[i + 1] - m) * .15); }
  }
  return true;
}
async function pmRitaglia(url){
  if (PM.ritagli.has(url)) return PM.ritagli.get(url);
  PM.ritagli.set(url, null);
  try {
    const bmp = await createImageBitmap(await (await fetch(pmMini(url, 1100, 95, true))).blob());
    const k = Math.min(1, 1400 / Math.max(bmp.width, bmp.height)), cv = document.createElement('canvas');
    cv.width = Math.round(bmp.width * k); cv.height = Math.round(bmp.height * k);
    const cx = cv.getContext('2d', { willReadFrequently: true }); cx.drawImage(bmp, 0, 0, cv.width, cv.height);
    const img = cx.getImageData(0, 0, cv.width, cv.height);
    if (pmScontorna(img.data, cv.width, cv.height)){ cx.putImageData(img, 0, 0); PM.ritagli.set(url, URL.createObjectURL(await new Promise(ok => cv.toBlob(ok, 'image/png')))); }
    else PM.ritagli.set(url, url);
  } catch(e){ PM.ritagli.set(url, url); }
  document.querySelectorAll('img[data-ritaglio]').forEach(i => { if (i.dataset.ritaglio === url) i.src = PM.ritagli.get(url); });
  return PM.ritagli.get(url);
}
const pmImg = (c, extra = '', w = 640) => c.ritaglio
  ? `<img alt="" ${extra} data-ritaglio="${esc(c.url)}" src="${esc(PM.ritagli.get(c.url) || pmMini(c.url, w))}">`
  : `<img alt="" ${extra} src="${esc(pmMini(c.url, w, w > 1000 ? 92 : 85))}">`;

function pmPannello(){
  const st = dmStoria(); if (!st) return '';
  if (!PM.caricato) return '<p class="nota">Guardo la prova…</p>';
  const tutte = pmCaselle(), n = s => tutte.filter(c => c.stato === s).length;
  const mancano = pmDaFare(), attivo = n('coda') + n('corso') > 0, scelti = PM_GRUPPI.filter(g => PM.scelte[g.tipo]).length;
  const senza = [...new Set(PM_MODELLI.filter(m => !pmHa(m)).map(m => m.chi === 'openai' ? 'OpenAI' : 'Google'))];
  const tasto = (id, cs, testo) => cs.length ? `<button class="btn ${DM.armato === id ? 'pericolo' : id === 'pm:tutto' ? 'oro' : ''} piena" style="margin-top:10px" data-fai="pmGenera" data-v="${esc(id)}" ${PM.occupato ? 'disabled' : ''}>${icona('scintilla', 18)}${PM.occupato === id ? 'Metto in coda…' : DM.armato === id ? `Tocca ancora: ${cs.length} immagini, circa ${dmSoldi(pmTotale(cs))}` : testo}</button>` : '';

  const gruppi = PM_GRUPPI.map(g => {
    const cs = pmCaselle(g.tipo); if (!cs.length) return '';
    const sc = PM.scelte[g.tipo] && pmModello(PM.scelte[g.tipo].modello), manca = pmDaFare(g.tipo);
    const pronti = PM_MODELLI.filter(m => cs.some(c => c.m.id === m.id && c.stato === 'fatta'));
    const soggetti = g.soggetti.map(([k, perche]) => {
      const qui = cs.filter(c => c.soggetto === k); if (!qui.length) return '';
      return `<div class="pm-soggetto"><p><b>${esc(qui[0].voce.nome)}</b><small>${esc(perche)}</small></p>
        <div class="pm-quattro pm-${g.tipo}">${qui.map(c => `<button class="pm-casella pm-st-${c.stato}${sc && sc.id === c.m.id ? ' vince' : ''}" data-fai="pmGrande" data-v="${esc(pmChiave(c.soggetto, c.m.id))}" ${c.url ? '' : 'disabled'}>
          <span class="pm-foto">${c.url ? pmImg(c, 'loading="lazy"') : c.stato === 'corso' ? '<i>la sta facendo…</i>' : c.stato === 'coda' ? '<i>in coda</i>' : c.stato === 'errore' ? '<i class="male">non riuscita</i>' : pmHa(c.m) ? '<i>da fare</i>' : '<i>manca la chiave</i>'}</span>
          <span class="pm-nome"><b>${esc(c.m.nome)}</b><small>${esc(pmCome(c.m, c.gruppo.tipo))}</small><small>${dmSoldi(pmPrezzo(c.m, c.voce))}${c.sec ? ' · ' + c.sec + ' s' : ''}</small></span></button>`).join('')}</div>
        ${qui.filter(c => c.stato === 'errore' && c.errore).map(c => `<p class="dm-err">${esc(c.m.nome)}: ${esc(c.errore)}</p>`).join('')}</div>`;
    }).join('');
    return `<div class="sezione pannello pm-gruppo" data-tipo="${g.tipo}">${titolo('quadro', g.nome, sc ? 'vince ' + sc.nome : '')}
      ${soggetti}
      ${manca.length ? tasto('pm:' + g.tipo, manca, manca.length === cs.length ? `Prova solo ${g.nome.toLowerCase()}` : `Fai le ${manca.length} che mancano`) : ''}
      ${pronti.length ? `<p class="pm-chi">Chi vince ${esc(g.per)}?</p><div class="pm-scelte">${pronti.map(m => `<button class="pillola" data-fai="pmVince" data-v="${esc(g.tipo + '|' + m.id)}" aria-pressed="${!!(sc && sc.id === m.id)}">${esc(m.nome)}</button>`).join('')}</div>` : ''}</div>`;
  }).join('');

  return `<div class="sezione pannello">
      <p style="margin:0 0 8px"><b>Le stesse immagini, quattro modelli, stesso prezzo</b></p>
      <p class="nota" style="margin:0 0 8px">Circa 11 centesimi a immagine, e ogni modello al meglio che dà a quel prezzo. Nano Banana Pro costa un po' di più e si ferma al 2K: vince solo se è chiaramente più bello. Tocca un'immagine per vederla grande e scorri fra i modelli, poi scegli chi vince per ogni tipo: diventa la barra, e il server usa quello.</p>
      <p class="dm-numeri"><span><b>${n('fatta')}</b> pronte</span>${mancano.length ? `<span><b>${mancano.length}</b> da fare</span>` : ''}${n('coda') ? `<span><b>${n('coda')}</b> in coda</span>` : ''}${n('corso') ? `<span class="dm-vivo"><b>${n('corso')}</b> in corso</span>` : ''}${n('errore') ? `<span class="dm-male"><b>${n('errore')}</b> non riuscite</span>` : ''}</p>
      <div class="barra-av"><i style="width:${Math.round(100 * n('fatta') / Math.max(1, tutte.length))}%"></i></div>
      ${tasto('pm:tutto', mancano, mancano.length === tutte.length ? `Fai tutta la prova: ${mancano.length} immagini` : `Fai le ${mancano.length} che mancano`)}
      ${attivo ? `<button class="btn piena" style="margin-top:8px" data-fai="pmFerma" ${PM.occupato ? 'disabled' : ''}>Ferma la prova</button><p class="nota">Le fa il server: puoi chiudere l'app.</p>` : ''}
      ${senza.length ? `<p class="nota" style="color:var(--no)">Sul server manca la chiave ${senza.join(' e ')}: i suoi modelli restano fuori.</p>` : ''}
      ${DM.detto ? `<p class="nota" style="color:var(--ok)">${esc(DM.detto)}</p>` : ''}
      ${PM.errore ? `<p class="nota" style="color:var(--no)">${esc(PM.errore)}</p>` : ''}
    </div>${gruppi}
    <div class="sezione pannello"><p class="nota" style="margin:0">${scelti === PM_GRUPPI.length ? 'Hai scelto per tutti e cinque i tipi. Sono la barra: il secondo giro (stile, e qualità più alta dove può valere la spesa) si misura contro questi.' : `Scelti ${scelti} tipi su ${PM_GRUPPI.length}. Dopo viene il secondo giro: stile, e qualità più alta dove può valere la spesa, contro i vincitori.`}</p></div>`;
}
/* dopo ogni disegno: i ritagli dal verde */
function pmDopo(){ document.querySelectorAll('#s-dmaster img[data-ritaglio], #pmVista img[data-ritaglio]').forEach(i => { if (!PM.ritagli.has(i.dataset.ritaglio)) pmRitaglia(i.dataset.ritaglio); }); }
const pmAttiva = () => pmCaselle().some(c => c.stato === 'coda' || c.stato === 'corso');

/* ── la vista grande: si scorre fra i quattro modelli dello stesso soggetto ── */
function pmApri(k){
  pmChiudi();
  const tutte = pmCaselle(), qui = tutte.find(c => pmChiave(c.soggetto, c.m.id) === k); if (!qui) return;
  const cs = tutte.filter(c => c.soggetto === qui.soggetto && c.url), sc = PM.scelte[qui.gruppo.tipo];
  const d = document.createElement('div'); d.id = 'pmVista'; d.setAttribute('role', 'dialog'); d.setAttribute('aria-label', 'Confronto: ' + qui.voce.nome);
  d.innerHTML = `<header><b>${esc(qui.voce.nome)}</b><button data-fai="pmChiudi" aria-label="Chiudi">${icona('chiudi', 20)}</button></header>
    <div class="pm-nastro">${cs.map((c, i) => `<figure class="pm-${c.gruppo.tipo}"><div>${pmImg(c, '', 1600)}</div><figcaption><b>${esc(c.m.nome)}</b><small>${i + 1} di ${cs.length} · ${esc(pmCome(c.m, c.gruppo.tipo))} · ${dmSoldi(pmPrezzo(c.m, c.voce))}${c.sec ? ' · ' + c.sec + ' s' : ''}</small>
      <span><button class="btn piccolo${sc && sc.modello === c.m.id ? ' oro' : ''}" data-fai="pmVince" data-v="${esc(c.gruppo.tipo + '|' + c.m.id)}">${sc && sc.modello === c.m.id ? 'Vince ' : 'Fai vincere '}${esc(c.gruppo.per)}</button><a class="btn piccolo" href="${esc(c.url)}" target="_blank" rel="noopener">A grandezza piena</a></span></figcaption></figure>`).join('')}</div>`;
  document.body.appendChild(d); pmDopo();
  const nastro = d.querySelector('.pm-nastro'), i = cs.findIndex(c => c.m.id === qui.m.id);
  nastro.scrollLeft = i * nastro.clientWidth;
}
function pmChiudi(){ const v = document.getElementById('pmVista'); if (v) v.remove(); }

const AZIONI_PM = {
  dmPagina: v => { DM.pagina = v; scriviDM('dm-pagina', v); disegnaDmaster(true); if (v === 'prova') pmCarica().then(() => disegnaDmaster(true)); },
  pmGenera: async id => {
    if (!dmArma(id)) return;
    DM.armato = null;
    const cs = pmDaFare(id === 'pm:tutto' ? null : id.slice(3)); if (!cs.length) return;
    PM.occupato = id; PM.errore = ''; disegnaDmaster(true);
    try {
      const voci = cs.map(c => ({ chiave: pmChiave(c.soggetto, c.m.id), nome: c.voce.nome + ' · ' + c.m.nome, tipo: c.voce.tipo, prompt: c.voce.prompt, kind: c.voce.kind, aspect: c.voce.aspect, trasparente: c.voce.trasparente, schizzo: c.voce.schizzo, opzioni: Object.assign({ modello: c.m.id }, pmOp(c.m, c.gruppo.tipo)) }));
      const r = await dmChiama('accoda', { campaign_id: pmCampagna(), voci });
      dmDici(r.accodate + ' messe in coda.'); await pmCarica();
    } catch(e){ PM.errore = String((e && e.message) || e); }
    finally { PM.occupato = ''; disegnaDmaster(true); }
  },
  pmFerma: async () => {
    PM.occupato = 'ferma'; disegnaDmaster(true);
    try { const r = await dmChiama('ferma', { campaign_id: pmCampagna() }); dmDici(r.fermate ? 'Tolte dalla coda: ' + r.fermate + '. Quelle già cominciate finiscono.' : 'Niente da togliere: quelle in corso finiscono.'); await pmCarica(); }
    catch(e){ PM.errore = String((e && e.message) || e); }
    finally { PM.occupato = ''; disegnaDmaster(true); }
  },
  pmVince: async v => {
    const [tipo, modello] = v.split('|'), prima = PM.scelte[tipo], m = pmModello(modello), op = Object.assign({ modello }, m ? pmOp(m, tipo) : {});
    PM.scelte[tipo] = op; pmChiudi(); disegnaDmaster(true);
    try { const { error } = await Accesso.sb.from('scelte_immagini').upsert({ tipo, opzioni: op, updated_at: new Date().toISOString() }, { onConflict: 'owner,tipo' }); if (error) throw new Error(error.message); }
    catch(e){ if (prima) PM.scelte[tipo] = prima; else delete PM.scelte[tipo]; PM.errore = 'Scelta non salvata: ' + String((e && e.message) || e); disegnaDmaster(true); }
  },
  pmGrande: k => pmApri(k),
  pmChiudi: () => pmChiudi(),
};
