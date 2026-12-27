/* ═════════════════════════════════════════════════════════════════════════════
   immagini-dmaster.js — 27/12/2026 · LA SCHEDA «DMASTER» DELL'APP: LE IMMAGINI DELLE STORIE

   Maurizio: «Sarebbe utile avere in atmosphere una sezione per creare immagini non per le finestre.
   Così le creiamo da lì» → «A · Quarta scheda «DMaster»».

   Non genera dal telefono: usa il cantiere delle immagini di DMaster Stage (riordino-300), sullo stesso
   account e sullo stesso progetto Supabase:
     · DMaster pubblica l'elenco delle immagini di ogni storia (tabella tale_elenchi, testi già completi);
     · qui si sceglie la storia, si vede che cosa è pronto, in coda, in corso o andato male;
     · «Genera» (sempre due tocchi, col costo) mette in coda con la funzione «cantiere-immagini»: le fa il
       server, due alla volta, anche a telefono chiuso; DMaster le trova da sola;
     · le chiavi AI di questo telefono si possono portare sul server con un tocco (Vault, cifrate).
   ═════════════════════════════════════════════════════════════════════════════ */
const DM = { elenchi: [], scelta: leggiDM('dm-storia', ''), righe: [], chiavi: null, armato: null, armT: null, occupato: '',
  filtro: 'tutte', errore: '', detto: '', caricato: false, giro: null, chiedendo: false, pagina: leggiDM('dm-pagina', 'storia') };
const DM_FUNZIONE = SUPABASE_URL + '/functions/v1/cantiere-immagini';
const DM_GRUPPI = [['mappa', 'Mappe del tavolo'], ['scena', 'Luoghi (la TV)'], ['personaggio', 'Personaggi'], ['oggetto', 'Oggetti'], ['scontro', 'Mappe degli scontri']];
const DM_PAROLA = { fatta: 'pronta', 'da-fare': 'da fare', coda: 'in coda', corso: 'la sto facendo', errore: 'non è riuscita' };

function leggiDM(k, d){ try { const v = localStorage.getItem(k); return v == null ? d : v; } catch(e){ return d; } }
function scriviDM(k, v){ try { localStorage.setItem(k, v); } catch(e){} }
/* il messaggio verde dopo un'azione resta 8 secondi, poi la scheda dice solo lo stato vero */
function dmDici(t){ DM.detto = t; clearTimeout(DM.dettoT); DM.dettoT = setTimeout(() => { DM.detto = ''; if (scheda === 'dmaster') disegnaDmaster(true); }, 8000); }
const dmSoldi = n => '$' + n.toFixed(2).replace('.', ',');

function dmCosto(){
  const k = DM.chiavi || {};
  if (k.openai) return { min: 0.04, max: 0.21, chi: 'OpenAI' };
  if (k.google) return { min: 0.134, max: 0.134, chi: 'Gemini' };
  return null;
}
function dmChiFa(p){
  const scelti = PM_GRUPPI.filter(g => PM.scelte[g.tipo] && pmModello(PM.scelte[g.tipo].modello));
  if (scelti.length) return '. ' + scelti.map(g => g.nome + ': ' + pmModello(PM.scelte[g.tipo].modello).nome).join(' · ') + (scelti.length < PM_GRUPPI.length ? ' · gli altri tipi: il modello di partenza' : '');
  return p ? ` · il modello non è ancora scelto: prima conviene la «Prova dei modelli»` : '';
}
/* il costo di queste voci: se per quel tipo c'è un vincitore della prova, il suo prezzo; se no la forbice di partenza */
function dmStima(voci){
  const p = dmCosto(); if (!p || !voci || !voci.length) return '';
  let min = 0, max = 0;
  for (const v of voci){ const sc = PM.scelte[v.tipo], m = sc && pmModello(sc.modello); min += m ? pmPrezzo(m, v) : p.min; max += m ? pmPrezzo(m, v) : p.max; }
  return max - min < .005 ? 'circa ' + dmSoldi(max) : 'tra ' + dmSoldi(min) + ' e ' + dmSoldi(max);
}

function dmStoria(){ return DM.elenchi.find(e => e.campaign_id === DM.scelta) || DM.elenchi[0] || null; }

/** Le voci della storia scelta, con lo stato dal cantiere. */
function dmVoci(){
  const st = dmStoria(); if (!st) return [];
  const per = new Map(DM.righe.map(r => [r.chiave, r]));
  return (st.voci || []).map(v => {
    const r = per.get(v.chiave);
    let stato = (r && r.url) || v.pronta ? 'fatta' : 'da-fare';
    if (r && r.stato === 'in_coda') stato = 'coda';
    else if (r && r.stato === 'in_corso') stato = 'corso';
    else if (r && r.stato === 'errore' && stato !== 'fatta') stato = 'errore';
    return Object.assign({}, v, { stato, url: (r && r.url) || v.anteprima || null, errore: r && r.errore, modello: r && r.modello });
  });
}
function dmConto(voci){
  const c = { tutte: voci.length, fatte: 0, daFare: 0, coda: 0, corso: 0, errori: 0 };
  for (const v of voci){ if (v.stato === 'fatta') c.fatte++; else if (v.stato === 'coda') c.coda++; else if (v.stato === 'corso') c.corso++; else { c.daFare++; if (v.stato === 'errore') c.errori++; } }
  return c;
}

async function dmCarica(){
  if (DM.chiedendo) return; DM.chiedendo = true;
  try {
    const u = await Accesso.conAccount();
    if (!u){ DM.caricato = true; return; }
    const sb = Accesso.sb;
    const [el, k] = await Promise.all([
      sb.from('tale_elenchi').select('campaign_id, titolo, voci, updated_at').order('updated_at', { ascending: false }),
      sb.rpc('chiavi_ai_presenti')]);
    if (el.error) throw new Error(el.error.message);
    DM.elenchi = el.data || []; DM.chiavi = k.data || { openai: false, google: false };
    const st = dmStoria();
    if (st){
      DM.scelta = st.campaign_id;
      const r = await sb.from('tale_immagini').select('chiave, stato, errore, url, modello, fatta_at').eq('campaign_id', st.campaign_id);
      if (r.error) throw new Error(r.error.message);
      DM.righe = r.data || [];
    }
    await pmCarica();
    DM.errore = ''; DM.caricato = true;
  } catch(e){ DM.errore = String((e && e.message) || e); DM.caricato = true; }
  finally { DM.chiedendo = false; }
}

async function dmChiama(azione, corpo){
  const { data } = await Accesso.sb.auth.getSession();
  const s = data && data.session;
  if (!s || s.user.is_anonymous) throw new Error('Entra con il tuo account (Impostazioni → Account).');
  const r = await fetch(DM_FUNZIONE, { method: 'POST',
    headers: { 'Content-Type': 'application/json', apikey: SUPABASE_CHIAVE_PUBBLICA, Authorization: 'Bearer ' + s.access_token },
    body: JSON.stringify(Object.assign({ azione }, corpo)) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.errore ? j.errore[0].toUpperCase() + j.errore.slice(1) : 'Il server ha risposto ' + r.status);
  return j;
}

/* il giro di aggiornamento: ogni 5 s mentre il server lavora, se no ogni 30; solo con la scheda aperta */
/* ogni ridisegno chiama dmGira: un controllo già fissato e più vicino non va rimandato */
function dmGira(){
  if (scheda !== 'dmaster'){ clearTimeout(DM.giro); DM.giroQuando = 0; return; }
  const c = dmConto(dmVoci());
  const quando = Date.now() + (c.coda + c.corso || (DM.pagina === 'prova' && pmAttiva()) ? 5000 : 30000);
  if (DM.giroQuando && DM.giroQuando <= quando) return;
  clearTimeout(DM.giro); DM.giroQuando = quando;
  DM.giro = setTimeout(async () => { DM.giroQuando = 0; if (scheda !== 'dmaster') return; await dmCarica(); if (scheda === 'dmaster') disegnaDmaster(true); }, quando - Date.now());
}

function dmArma(chi){
  if (DM.armato === chi) return true;
  DM.armato = chi; clearTimeout(DM.armT);
  DM.armT = setTimeout(() => { DM.armato = null; if (scheda === 'dmaster') disegnaDmaster(true); }, 4500);
  disegnaDmaster(true); return false;
}

function disegnaDmaster(soloRidisegna){
  const s = $('#s-dmaster'); if (!s) return;
  if (!soloRidisegna && !DM.chiedendo){ dmCarica().then(() => { if (scheda === 'dmaster') disegnaDmaster(true); }); }
  const intesta = testa('quadro', 'DMaster', 'Le immagini delle storie', false);
  if (!account){
    s.innerHTML = intesta + `<div class="sezione pannello"><p style="margin:0 0 10px">Per creare le immagini di DMaster entra con il tuo account, lo stesso di DMaster Stage.</p>
      <button class="btn oro piena" data-fai="apriScheda" data-v="impostazioni">${icona('persona', 18)}Entra (Impostazioni → Account)</button></div>`;
    return;
  }
  if (!DM.caricato){ s.innerHTML = intesta + '<p class="nota">Guardo le storie di DMaster…</p>'; return; }
  const st = dmStoria();
  const voci = dmVoci(), c = dmConto(voci), p = dmCosto();
  const haChiavi = !!(DM.chiavi && (DM.chiavi.openai || DM.chiavi.google));
  const telHa = !!(imp.chiavi.openai || imp.chiavi.google);
  const daFare = voci.filter(v => v.stato === 'da-fare' || v.stato === 'errore');
  const attivo = c.coda + c.corso > 0;

  const chiavi = haChiavi
    ? `<p class="nota" style="margin:0">Chiavi sul server: ${[DM.chiavi.openai && 'OpenAI', DM.chiavi.google && 'Gemini'].filter(Boolean).join(' e ')}${dmChiFa(p)}.</p>`
    : telHa
      ? `<p style="margin:0 0 10px">Sul server non ci sono ancora le chiavi AI. Questo telefono le ha: portale sul server una volta. Viaggiano cifrate e nessuno le rilegge.</p>
         <button class="btn oro piena" data-fai="dmChiavi" ${DM.occupato ? 'disabled' : ''}>${icona('chiave', 18)}${DM.occupato === 'chiavi' ? 'Le porto…' : 'Porta le chiavi sul server'}</button>`
      : `<p style="margin:0">Sul server non ci sono le chiavi AI e nemmeno su questo telefono: mettile in Impostazioni → AI e chiavi, poi torna qui.</p>`;

  const storie = DM.elenchi.length > 1
    ? `<div class="pillole" style="margin-top:10px">${DM.elenchi.map(e => `<button class="pillola" data-fai="dmScegli" data-v="${esc(e.campaign_id)}" aria-pressed="${st && e.campaign_id === st.campaign_id}">${esc(e.titolo || e.campaign_id)}</button>`).join('')}</div>` : '';

  const gruppi = DM_GRUPPI.map(([tipo, nome]) => {
    const qui = voci.filter(v => v.tipo === tipo).filter(v => DM.filtro === 'tutte' ? true : DM.filtro === 'da-fare' ? (v.stato === 'da-fare' || v.stato === 'errore') : DM.filtro === 'fatte' ? v.stato === 'fatta' : (v.stato === 'coda' || v.stato === 'corso'))
      .sort((a, b) => (b.schizzo ? 1 : 0) - (a.schizzo ? 1 : 0));
    if (!qui.length) return '';
    return `<div class="sezione">${titolo('quadro', nome, String(qui.length))}<div class="dm-griglia">${qui.map(v => `
      <div class="dm-voce dm-${v.stato}" data-chiave="${esc(v.chiave)}">
        <button class="dm-foto" data-fai="dmGrande" data-v="${esc(v.chiave)}" ${v.url ? '' : 'disabled'} aria-label="${esc(v.nome)}">${v.url ? `<img alt="" loading="lazy" src="${esc(v.url)}">` : `<span>${v.stato === 'corso' ? '…' : icona('quadro', 26)}</span>`}</button>
        <div class="dm-dati"><b>${esc(v.nome)}</b><small class="dm-stato">${DM_PAROLA[v.stato]}</small>
          ${v.stato === 'errore' && v.errore ? `<small class="dm-err">${esc(v.errore)}</small>` : ''}
          ${haChiavi && v.stato !== 'coda' && v.stato !== 'corso' ? `<button class="btn piccolo${DM.armato === v.chiave ? ' pericolo' : ''}" data-fai="dmUna" data-v="${esc(v.chiave)}" ${DM.occupato ? 'disabled' : ''}>${DM.occupato === v.chiave ? '…' : DM.armato === v.chiave ? 'Tocca ancora (' + (dmStima([v]) || 'costa') + ')' : v.stato === 'fatta' ? 'Rigenera' : 'Genera'}</button>` : ''}
        </div></div>`).join('')}</div></div>`;
  }).join('');

  const pagine = st ? `<div class="pillole dm-pagine">${[['storia', 'Le immagini'], ['prova', 'Prova dei modelli']].map(([k, n]) => `<button class="pillola" data-fai="dmPagina" data-v="${k}" aria-pressed="${DM.pagina === k}">${n}</button>`).join('')}</div>` : '';
  if (st && DM.pagina === 'prova'){
    s.innerHTML = intesta + pagine + (haChiavi ? '' : `<div class="sezione pannello">${chiavi}</div>`) + pmPannello();
    pmDopo(); dmGira(); return;
  }
  s.innerHTML = intesta + pagine + `
    <div class="sezione pannello">${chiavi}</div>
    ${!st ? `<div class="sezione pannello"><p style="margin:0">Non vedo ancora storie di DMaster su questo account. Apri una volta la Regia della storia in DMaster Stage (entrato con lo stesso account): l'elenco delle immagini arriva qui da solo.</p></div>` : `
    <div class="sezione pannello">
      <p style="margin:0 0 6px"><b>${esc(st.titolo || st.campaign_id)}</b></p>
      <p class="dm-numeri"><span><b>${c.fatte}</b> pronte</span><span><b>${c.daFare}</b> da fare</span>${c.coda ? `<span><b>${c.coda}</b> in coda</span>` : ''}${c.corso ? `<span class="dm-vivo"><b>${c.corso}</b> in corso</span>` : ''}${c.errori ? `<span class="dm-male"><b>${c.errori}</b> non riuscite</span>` : ''}</p>
      <div class="barra-av"><i style="width:${Math.round(100 * c.fatte / Math.max(1, c.tutte))}%"></i></div>
      ${daFare.length && haChiavi ? `<button class="btn ${DM.armato === 'tutte' ? 'pericolo' : 'oro'} piena" style="margin-top:12px" data-fai="dmTutte" ${DM.occupato ? 'disabled' : ''}>${icona('scintilla', 18)}${DM.occupato === 'tutte' ? 'Metto in coda…' : DM.armato === 'tutte' ? 'Tocca ancora: ' + daFare.length + ' immagini, ' + dmStima(daFare) : 'Genera le ' + daFare.length + ' che mancano'}</button>` : ''}
      ${attivo ? `<button class="btn piena" style="margin-top:8px" data-fai="dmFerma" ${DM.occupato ? 'disabled' : ''}>Ferma la coda</button><p class="nota">Le fa il server, due alla volta: puoi chiudere l'app. DMaster le trova da sola.</p>` : ''}
      ${DM.detto ? `<p class="nota" style="color:var(--ok)">${esc(DM.detto)}</p>` : ''}
      ${DM.errore ? `<p class="nota" style="color:var(--no)">${esc(DM.errore)}</p>` : ''}
      ${storie}
    </div>
    <div class="pillole" style="margin-top:14px">${[['tutte', 'Tutte'], ['da-fare', 'Da fare'], ['coda', 'In coda'], ['fatte', 'Pronte']].map(([k, n]) => `<button class="pillola" data-fai="dmFiltro" data-v="${k}" aria-pressed="${DM.filtro === k}">${n}</button>`).join('')}</div>
    ${gruppi}`}`;
  dmGira();
}

async function dmMettiInCoda(chiavi, chi){
  const st = dmStoria(); if (!st) return;
  DM.occupato = chi; DM.detto = ''; DM.errore = ''; disegnaDmaster(true);
  try {
    const voci = (st.voci || []).filter(v => chiavi.includes(v.chiave)).map(v => ({ chiave: v.chiave, nome: v.nome, tipo: v.tipo, prompt: v.prompt, kind: v.kind, aspect: v.aspect, trasparente: v.trasparente, schizzo: v.schizzo }));
    const r = await dmChiama('accoda', { campaign_id: st.campaign_id, voci });
    dmDici(r.accodate === 1 ? 'Messa in coda.' : r.accodate + ' messe in coda.');
    await dmCarica();
  } catch(e){ DM.errore = String((e && e.message) || e); }
  finally { DM.occupato = ''; if (scheda === 'dmaster') disegnaDmaster(true); }
}

const AZIONI_DM = {
  dmTutte: () => { if (!dmArma('tutte')) return; DM.armato = null; dmMettiInCoda(dmVoci().filter(v => v.stato === 'da-fare' || v.stato === 'errore').map(v => v.chiave), 'tutte'); },
  dmUna: v => { if (!dmArma(v)) return; DM.armato = null; dmMettiInCoda([v], v); },
  dmFerma: async () => {
    const st = dmStoria(); if (!st) return;
    DM.occupato = 'ferma'; disegnaDmaster(true);
    try { const r = await dmChiama('ferma', { campaign_id: st.campaign_id }); dmDici(r.fermate ? 'Tolte dalla coda: ' + r.fermate + '. Quelle già cominciate finiscono.' : 'Niente da togliere: quelle in corso finiscono.'); await dmCarica(); }
    catch(e){ DM.errore = String((e && e.message) || e); }
    finally { DM.occupato = ''; disegnaDmaster(true); }
  },
  dmChiavi: async () => {
    DM.occupato = 'chiavi'; DM.errore = ''; disegnaDmaster(true);
    try {
      const { data, error } = await Accesso.sb.rpc('salva_chiavi_ai', { p_openai: imp.chiavi.openai || null, p_google: imp.chiavi.google || null });
      if (error) throw new Error(error.message);
      DM.chiavi = data; dmDici('Chiavi sul server. Da adesso le immagini le fa il server.'); avviso('Chiavi sul server');
    } catch(e){ DM.errore = String((e && e.message) || e); }
    finally { DM.occupato = ''; disegnaDmaster(true); }
  },
  dmScegli: v => { DM.scelta = v; scriviDM('dm-storia', v); DM.righe = []; dmCarica().then(() => disegnaDmaster(true)); },
  dmFiltro: v => { DM.filtro = v; disegnaDmaster(true); },
  dmGrande: v => { const x = dmVoci().find(y => y.chiave === v); if (x && x.url) apriFoglio(`<img alt="" src="${esc(x.url)}" style="width:100%;border-radius:8px;display:block"><p class="nota" style="text-align:center">${esc(x.nome)}${x.modello ? ' · ' + esc(x.modello) : ''}</p>`); },
};
