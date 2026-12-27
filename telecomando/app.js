/* ═══════════════════════════════════════════════════════════════════════════
   DMaster Atmosphere — l'app sul telefono (powered by DMaster Stage).
   Cinque schede: Finestre (anteprima, ora e tempo) · Bard (musiche e suoni della stanza; in serata la console
   del master) · Paesaggi (libreria, + Aggiungi) · Crea (paesaggi dipinti dall'AI) · Impostazioni (gruppi apribili).
   Parla con le finestre sul canale della casa (js/canale.js); la libreria sta nel deposito (js/libreria.js).
   ═══════════════════════════════════════════════════════════════════════════ */
const $ = s => document.querySelector(s);
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const leggi = (k, d) => { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch(e) { return d; } };
const scrivi = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch(e) {} };
const euro = n => (n < .1 ? n.toFixed(3) : n.toFixed(2)).replace('.', ',') + ' $';
const VERSIONE = '7.25';
/* 8/11 · l'app si aggiorna da sola (Maurizio: «vedo ancora il quadrato con la doppia finestra»: sul telefono restava la
   versione vecchia anche dopo averla chiusa). Quando torna in primo piano, e ogni 10 minuti, chiede al server quale
   app.js c'è adesso; se è un'altra, ricarica (mai mentre un lavoro AI è in corso) */
(() => {
  const mia = ([...document.scripts].map(x => x.src).find(x => /telecomando\/app\.js/.test(x)) || '').split('v=')[1] || '';
  let ultimo = 0;
  const controlla = async () => {
    if (!mia || Date.now() - ultimo < 60000 || document.hidden) return; ultimo = Date.now();
    try {
      const t = await (await fetch('index.html?c=' + Date.now(), {cache: 'no-store'})).text();
      const nuova = (t.match(/app\.js\?v=([0-9.]+)/) || [])[1];
      if (nuova && nuova !== mia && !(typeof lavoro !== 'undefined' && lavoro && !lavoro.finito)) location.reload();
    } catch(e) {}
  };
  document.addEventListener('visibilitychange', controlla); addEventListener('focus', controlla); addEventListener('pageshow', controlla);
  setInterval(controlla, 10 * 60e3); setTimeout(controlla, 3000);
})();

/* ── la casa ──────────────────────────────────────────────────────────────── */
const UUID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i;
const q = new URLSearchParams(location.search);
/* la testata del marchio: DMaster Atmosphere, con le sue due parti; Bard arriva dopo */
const MARCHIO = `<div class="in-mano-avviso" id="inMano" hidden><b>In mano a DMaster</b> La Serata comanda finestre e atmosfera: qui le guardi soltanto. Quando chiudi DMaster tornano a questo telefono da sole.</div>`;
/* il vecchio link (?casa=…): resta finché il proprietario non lo chiude; una casa nuova non ce l'ha, si entra con l'email */
let casa = (String(q.get('casa') || '').match(UUID) || String(leggi('finestre-casa', '') || '').match(UUID) || [null])[0];
/* aperto dal QR di uno schermo («…/telecomando/?abbina=123456»): dopo l'accesso chiede di aggiungerlo */
let codiceArrivato = Accesso.codiceDa(location.href) || sessionStorage.getItem('atm-codice-arrivato') || null;
if (codiceArrivato) sessionStorage.setItem('atm-codice-arrivato', codiceArrivato);
/* aperto dal QR «Collega il telefono» di DMaster: il telefono entra nella stanza senza email */
let invitoArrivato = Accesso.invitoDa(location.href) || sessionStorage.getItem('atm-invito-arrivato') || null;
if (invitoArrivato) sessionStorage.setItem('atm-invito-arrivato', invitoArrivato);
/* aperto dal QR «Entra dal telefono» di DMaster: il telefono entra nello STESSO account, senza email */
let accessoArrivato = Accesso.accessoDa(location.href) || sessionStorage.getItem('atm-accesso-arrivato') || null;
if (accessoArrivato) sessionStorage.setItem('atm-accesso-arrivato', accessoArrivato);
const nomeTelefono = () => /iPhone/.test(navigator.userAgent) ? 'iPhone' : /iPad/.test(navigator.userAgent) ? 'iPad' : /Android/.test(navigator.userAgent) ? 'Telefono Android' : 'Telefono';
if (casa) scrivi('finestre-casa', casa);
/* il codice della casa resta nell'indirizzo (così «Aggiungi alla schermata Home» se lo porta dietro); quello dello schermo no */
/* «code» è del tasto «Entra» dell'email di accesso: lo legge l'accesso (js/accesso.js), poi sparisce anche lui */
history.replaceState(null, '', location.pathname + (casa || q.get('code') ? '?' + [casa ? 'casa=' + casa : '', q.get('code') ? 'code=' + encodeURIComponent(q.get('code')) : ''].filter(Boolean).join('&') : '') + location.hash);

/* ── impostazioni ─────────────────────────────────────────────────────────── */
const IMP_PRED = {modello:'openai:gpt-image-2', qualita:'alta', chiavi:{openai:'', google:'', pexels:'', elevenlabs:'', tuyaId:'', tuyaSegreto:''},
  video:{modello:'omni-1080p', secondi:8}, stile:'painterly', luci:{alba:true, tramonto:true, notte:true}, anima:false, elementi:['alberi','acqua'], cielo:true, tv:true, risparmio:true};
const imp = Object.assign({}, IMP_PRED, leggi('finestre-impostazioni', {}));
imp.elementi = (imp.elementi || []).filter(e => e !== 'fumo');   /* 5/11: il fumo lo disegna la finestra */
imp.chiavi = Object.assign({}, IMP_PRED.chiavi, imp.chiavi || {});
imp.video = Object.assign({}, IMP_PRED.video, imp.video || {});
if (!MODELLI_VIDEO.find(m => m.id === imp.video.modello)) imp.video.modello = 'omni-1080p';   /* 10/11: chi aveva il 720p passa al 1080p */
if (!imp.chiavi.openai && leggi('finestre-chiave-openai', '')) imp.chiavi.openai = leggi('finestre-chiave-openai', '');   /* dalla versione di prima */
if (!MODELLI_VIDEO.length) imp.anima = false;
/* 10/11 · MENO OPZIONI (Maurizio: «per animare e creare ci sono troppe opzioni, non sono chiare… anche le impostazioni sono
   troppe»). Quello che prima si sceglieva ora è una regola fissa:
   · si crea sempre tutto: 4 luci, vista per il TV, cielo che scorre, animazioni (Maurizio: «sì, sempre tutto»)
   · ⚠ 10/11 sera (Maurizio: «2 video, uno per il giorno e uno per il tramonto, il resto colorerei»): video per giorno e
     tramonto, finestrelle e TV (4 video); l'alba si ricolora dal tramonto, la notte dal giorno (finestra/index.html)
   · immagini sempre in qualità alta; video sempre 8 s, a 1080p; si muovono alberi e acqua (cielo e nebbia li fa la finestra)
   Il modello per le immagini resta una scelta (Maurizio: «lascia la scelta») */
Object.assign(imp, {qualita:'alta', tv:true, cielo:true, anima: !!MODELLI_VIDEO.length, risparmio:false, luci:{alba:true, tramonto:true, notte:true}, elementi:['alberi','acqua']});
/* 13/11 notte · Maurizio: «la durata dell'animazione video deve essere la più lunga possibile e con più animazioni possibili».
   Un video di Gemini Omni Flash arriva al massimo a 10 s; il giro si allunga mettendo in fila più video da 10 s («pezzi»),
   ognuno con un movimento diverso, che partono e finiscono tutti sulla stessa immagine: le giunte non si vedono.
   I pezzi li mette in fila il cucitore (pi/cuci-animazione.py); finché non l'ha fatto gira il primo.
   14/11 · «48 dollari troppi… non si possono fare di 15 secondi?»: si sceglie il giro (10, 15, 20, 40 s); 15 s = 2 pezzi da 8 s
   16/11 · «una via di mezzo, al posto di 40 qualcosa in meno»: anche 30 s = 3 pezzi da 10 s (il cucitore toglie a ogni pezzo
   il ritorno alla posa di partenza, circa 2,5 s: coi pezzi da 10 s se ne perde meno che con 4 da 8) */
imp.video.secondi = 10;
if (![10, 15, 20, 30, 40].includes(imp.video.giro)) imp.video.giro = 15;
const salvaImp = () => scrivi('finestre-impostazioni', imp);
/* 21/11 · LA ALLY FA I LAVORI AI (Maurizio: «non possiamo fare in maniera tale che non devo ogni volta tenere aperta la
   pagina dell'app»). Sulla Ally gira questa stessa app, senza schermo, come «lavoratore» (?lavoratore=1, la apre il
   cucitore): legge le richieste come il telefono e parte quando il telefono, al tocco di Avvia, le scrive
   finestre/banco/avvia-ally.json. Le chiavi arrivano dal telefono chiuse col lucchetto della Ally (vedi Ally più sotto). */
const LAVORATORE = q.get('lavoratore') === '1' || leggi('atm-lavoratore', false);
if (q.get('lavoratore') === '1') scrivi('atm-lavoratore', true);
if (imp.lavoriSu !== 'telefono') imp.lavoriSu = 'ally';
let richiestaUltima = null;   /* l'ultima richiesta di Claude letta dalla rete (per la Ally: la sua chiave) */

/* ── la scena e i fori ───────────────────────────────────────────────────── */
const SCENA_PRED = {acceso:true, yt:'', t:0, immagini:null, animati:null, paesaggio:'', fuoco:null, ora:'vera', meteo:'sereno',
  intensita:.75, vento:null, nebbiaSale:false, fps:60, prospettivaViva:false, movimento:true, luceGiorno:70, luceNotte:50, prospettiva:true, zoom:1, vx:0};
let scena = Object.assign({}, SCENA_PRED, leggi('finestre-scena', {}));
/* 17/11 (Maurizio: «togliamo il radar e risistema tutto senza; togli anche la possibilità di selezionarlo nelle impostazioni»):
   la prospettiva viva non c'è più; chi l'aveva accesa la ritrova spenta */
scena.prospettivaViva = false;
/* 9/11 (Maurizio: «farei come se la notte fosse leggermente più illuminata, altrimenti è troppo buio»): la luce dello
   schermo di notte passa dal 30% al 40%. Una volta sola: chi l'aveva lasciata al 30 di prima va al 40; un valore scelto
   a mano (diverso da 30) resta */
if (!leggi('luce-notte-40', false)){ if (scena.luceNotte === 30){ scena.luceNotte = 40; scena.quando = Date.now(); scrivi('finestre-scena', scena); } scrivi('luce-notte-40', true); }
/* 11/11 (Maurizio: «aumenterei la visibilità di notte del 10%, altrimenti diventa troppo scuro»): 40 → 50, una volta sola */
if (!leggi('luce-notte-50', false)){ if (scena.luceNotte === 40){ scena.luceNotte = 50; scena.quando = Date.now(); scrivi('finestre-scena', scena); } scrivi('luce-notte-50', true); }
/* le finestre della casa: una o due, ognuna sul suo schermo (sono a due metri l'una dall'altra) */
/* 4/11 · il trucco della prospettiva (Maurizio, bozza C): con due finestrelle e un paesaggio largo, ognuna ne mostra
   una striscia diversa, l'elemento cardine fra le due. fra = cm di panorama fra le due strisce viste di fronte:
   negativo = in comune (−5: l'abbazia entra quasi intera da vicino, dal centro della stanza resta nascosta) */
const fraCm = v => v == null || v === '' || isNaN(+v) ? -5 : Math.max(-15, Math.min(15, Math.round(+v)));
const testoFra = v => v < 0 ? -v + ' cm in comune' : v ? v + ' cm nascosti fra le due' : 'si toccano';
function normalizzaFori(a){
  if (a && a.finestre) return {n: a.n === 2 ? 2 : 1, finestre: Object.assign({}, a.finestre), staccato: Math.max(0, Math.min(30, +a.staccato || 0)), fra: fraCm(a.fra)};
  if (a && a.fori && a.fori.length === 1) return {n:1, finestre:{sinistra:a.fori[0]}};   /* formato di prima */
  return {n:1, finestre:{}};
}
let assetto = normalizzaFori(leggi('finestre-fori', null));
let schermi = leggi('finestre-schermi', {});
/* 20/11 · dove ogni schermo tiene video e dipinti (js/vista.js, «I FILE SALVATI SUL DISPOSITIVO»): lo dice lui nell'«eccomi» */
let memorie = leggi('atm-memorie', {});
const schermoDi = lato => schermi[lato] || schermi.sinistra || {w:1080, h:1920};
let schermo = schermoDi('sinistra');
let collegate = 0, mostraBordi = false, rimanda = false;
/* DMaster al comando: quando DMaster Stage è aperto manda un battito ogni 10 secondi; finché
   il battito c'è (30 secondi di tolleranza) le finestre ascoltano solo lui e qui i comandi sono fermi.
   Quando DMaster si chiude, o tace, il comando torna da solo a questo telefono. */
let dmasterFino = 0;
const comandaDM = () => Date.now() < dmasterFino;
function foroPredefinito(sch){ const H = .9, W = H * sch.h * 16 / 44 / sch.w;   /* 7/11: foro 16 × 44 cm */ return {x:(1 - W) / 2, y:(1 - H) / 2, w:W, h:H}; }
function assettoOPredefinito(){
  return {n: assetto.n === 2 ? 2 : 1, staccato: +assetto.staccato || 0, fra: fraCm(assetto.fra), finestre:{
    sinistra: assetto.finestre.sinistra || foroPredefinito(schermoDi('sinistra')),
    destra: assetto.finestre.destra || foroPredefinito(schermoDi('destra'))}};
}

/* ── canale con le finestre ──────────────────────────────────────────────── */
const gestoreCanale = {
  suMessaggio(evento, d){
    if (evento === 'dmaster'){ dmasterFino = d.attivo ? Date.now() + 30000 : 0; const prima = inSerata(); serataFino = d.attivo && d.serata ? Date.now() + 30000 : 0; lettore.imposta({muto: inSerata()}); aggiornaComando(); if (scheda === 'bard' && prima !== inSerata()) disegnaBard(); else if (scheda === 'bard') aggiornaBard(); return; }
    if (evento === 'tv'){ ultimoTv = d && (d.spento || (!d.immagine && !d.video)) ? null : d; postaAnteprima({tipo:'tv', tv: d}); return; }
    if (evento === 'bard'){ prendiBard(d); return; }
    if (evento === 'aggiornaVecchi'){ chiediAggiornaVecchi(d); return; }
    if (evento === 'rifaiAnim'){ chiediRifaiAnim(d); return; }
    if (evento === 'crea'){ chiediCrea(d); return; }
    /* 15/11 · «rifaiOre2»: lo capisce solo la 6.59 in su (le versioni di prima, rifacendo una vista, toglievano le animazioni anche dell'altra) */
    /* 16/11 · «rifaiOre3»: solo dalla 6.71 (porta le mosse su misura dell'animazione: una versione di prima le ignorerebbe e spenderebbe uguale) */
    /* 16/11 · «rifaiOre4»: solo dalla 6.72 (il giro di 30 s in tre pezzi: la 6.71 lo farebbe in quattro da 8 s) */
    /* 16/11 · «rifaiOre5»: solo dalla 6.73 (le pose: una versione di prima farebbe i pezzi dalla sola immagine) */
    /* 16/11 · «rifaiOre6»: solo dalla 6.74 («base» fra le pose) */
    /* 16/11 · «rifaiOre7»: solo dalla 6.75 (con «solo animazioni» rifà anche le ore che un'animazione l'hanno già: la 6.74 le saltava
       e finiva subito senza far niente) */
    /* 16/11 · «rifaiOre8»: solo dalla 6.77 (soloPezzi: rifà solo alcuni pezzi a tappe; una versione di prima li rifarebbe tutti) */
    if (evento === 'rifaiOre' || evento === 'rifaiOre2' || evento === 'rifaiOre3' || evento === 'rifaiOre4' || evento === 'rifaiOre5' || evento === 'rifaiOre6' || evento === 'rifaiOre7' || evento === 'rifaiOre8'){ chiediRifaiOre(d); return; }
    if (evento === 'bozze' || evento === 'bozze2'){ chiediBozze(d); return; }   /* bozze2: solo dalla 6.65 (varianti con baseNord/baseEst) */
    if (evento === 'console'){ suConsole(d); return; }
    if (evento === 'consoleScheda'){ suScheda(d); return; }
    if (evento === 'bardOra'){ if (!suonoQui()){ bardOra = d.musica || null; if (scheda === 'bard') aggiornaBard(); } return; }
    if (evento === 'luciVere'){ LuciVere.suEvento(d); return; }   /* 4/12: il modulo delle luci vere è cambiato */
    if (evento !== 'eccomi') return;
    collegate = Date.now();
    if (d.bard){ bardTvSuona = !!d.bard.suona; if (Array.isArray(d.bard.casse)){ bardCasse = d.bard.casse; bardUscitaTv = d.bard.uscita || ''; } if (d.bard.serata) serataFino = Math.max(serataFino, Date.now() + 25000); prendiBard(d.bard.stato); if (!suonoQui() && d.bard.ora) bardOra = d.bard.ora.musica || bardOra; if (scheda === 'bard') aggiornaBard(); }
    if (d.comando === 'dmaster') dmasterFino = Math.max(dmasterFino, Date.now() + 25000);
    if (comandaDM() && d.scena){   /* comanda DMaster: qui si guarda e basta, la scena è la sua */
      scena = Object.assign({}, SCENA_PRED, d.scena); delete scena.da; scrivi('finestre-scena', scena); postaAnteprima({tipo:'scena', scena}); lettore.suScena(scena);
      aggiornaComando(); aggiornaSpia(); impaginaAnteprima(); if (scheda === 'finestre') aggiornaFinestre(); return;
    }
    if (d.assetto && (d.assetto.finestre || d.assetto.fori)){ const a = normalizzaFori(d.assetto); if (d.assetto.finestre || !leggi('finestre-fori', null)){ assetto = a; scrivi('finestre-fori', assetto); } }
    if (d.memoria){ memorie[d.lato || 'sinistra'] = d.memoria; scrivi('atm-memorie', memorie); }
    if (d.schermo){ schermi[d.lato || 'sinistra'] = Object.assign({}, d.schermo, d.prestazioni ? {fps: d.prestazioni.fps, scala: d.prestazioni.scala} : {}); scrivi('finestre-schermi', schermi); schermo = schermoDi('sinistra'); }
    if (!leggi('finestre-scena', null) && d.scena){ scena = Object.assign({}, SCENA_PRED, d.scena); scrivi('finestre-scena', scena); postaAnteprima({tipo:'scena', scena}); lettore.suScena(scena); }   /* 8/11: anche all'anteprima (su un telefono nuovo restava nera) */
    else if (rimanda){ rimanda = false; canale.manda('scena', scena); canale.manda('fori', Object.assign({mostra: mostraBordi}, assettoOPredefinito())); }   /* dopo «Ricarica», la scena di questo telefono */
    else if (d.scena && diversa(d.scena, scena)){
      /* ⚠ 9/11 · prima valeva sempre il telefono: un telefono rimasto indietro di giorni, riaperto, rimetteva sugli schermi
         la sua scena vecchia (così stanotte TV e finestrelle sono finite sulla città eliminata il 5/11). Ora vince la più
         recente; a pari merito (scene vecchie, senza data) vincono gli schermi */
      if ((scena.quando || 0) > (d.scena.quando || 0) || (!d.scena.immagini && !d.scena.yt)) canale.manda('scena', scena);   /* uno schermo nuovo, ancora vuoto, non vince mai */
      else { scena = Object.assign({}, SCENA_PRED, d.scena); scrivi('finestre-scena', scena); postaAnteprima({tipo:'scena', scena}); lettore.suScena(scena); if (scheda === 'finestre') aggiornaFinestre(); }
    }
    aggiornaSpia(); impaginaAnteprima(); if (scheda === 'finestre') aggiornaFinestre(); if (scheda === 'impostazioni') disegnaScheda();
  },
  suStato(ok){ aggiornaSpia(); if (ok) canale.manda('chi'); }
};
/* due canali: quello del vecchio link (finché è aperto) e quello privato della casa «atm:<casa>» (js/accesso.js);
   i messaggi partono su tutti e due */
let vecchio = casa ? apriCanale(casa, gestoreCanale) : null, canalePrivato = null;
const canale = {
  manda(evento, dati){ const a = vecchio ? vecchio.manda(evento, dati) : false, b = canalePrivato ? canalePrivato.manda(evento, dati) : false; return a || b; },
  get pronto(){ return !!((vecchio && vecchio.pronto) || (canalePrivato && canalePrivato.pronto)); }
};
{ /* mentre comanda DMaster, verso le finestre parte solo la domanda «chi c'è?» */
  const mandaDavvero = canale.manda.bind(canale);
  canale.manda = (evento, dati) => { if (evento !== 'chi' && comandaDM() && !(/^bard/.test(evento) && !inSerata()) && !/^console/.test(evento)){ avvisoInMano(); return false; } return mandaDavvero(evento, dati); };
}
/* 14/11 sera · la spinta al cucitore (js/libreria.js, avvisaCucitore): l'evento «cuci» su un canale tutto suo,
   «cucitore-<casa>» (così il cucitore non riceve il resto del traffico della stanza), mandato per la via semplice (una
   richiesta, senza restare collegati). Se non parte, il cucitore se ne accorge da solo al suo giro di sicurezza (ogni
   10 minuti) */
mandaAlCucitore = (giro = 0) => { if (!casa) return;
  fetch(SUPABASE_URL + '/realtime/v1/api/broadcast', {method: 'POST', headers: {apikey: SUPABASE_CHIAVE_PUBBLICA, Authorization: 'Bearer ' + SUPABASE_CHIAVE_PUBBLICA, 'Content-Type': 'application/json'},
    body: JSON.stringify({messages: [{topic: 'cucitore-' + casa, event: 'cuci', payload: {da: 'telefono'}, private: false}]})})
    .then(r => { if (!r.ok) throw new Error(r.status); }).catch(() => { if (giro < 3) setTimeout(() => mandaAlCucitore(giro + 1), 8000); }); };
let ultimoAvvisoInMano = 0;
function avvisoInMano(){ if (Date.now() - ultimoAvvisoInMano > 2500){ ultimoAvvisoInMano = Date.now(); avviso('Le finestre sono in mano a DMaster', true); } }
function aggiornaComando(){
  const dm = comandaDM();
  document.body.classList.toggle('in-mano', dm);
  const f = document.getElementById('inMano');
  if (f){
    const serata = typeof inSerata === 'function' && inSerata();
    f.hidden = !dm || (serata && scheda === 'bard');
    f.innerHTML = serata ? '<b>Serata in corso</b> DMaster comanda finestre e suoni. Da qui li comandi con la console: scheda <b>Bard</b>.'
      : '<b>In mano a DMaster</b> DMaster comanda finestre e atmosfera: qui le guardi soltanto. Bard resta tuo. Quando chiudi DMaster tornano a questo telefono da sole.';
  }
}
setInterval(aggiornaComando, 4000);
setInterval(() => { if (canale.pronto) canale.manda('chi'); aggiornaSpia(); }, 20000);
document.addEventListener('visibilitychange', () => { if (!document.hidden && canale.pronto) canale.manda('chi'); });
/* la rete torna: si richiede subito lo stato (e la console, se c'è una serata) */
window.addEventListener('online', () => setTimeout(() => { if (canale.pronto){ canale.manda('chi'); if (typeof chiediConsole === 'function') chiediConsole(); } }, 2000));
function aggiornaSpia(){
  const viva = canale.pronto && Date.now() - collegate < 45000;
  document.querySelectorAll('.spia').forEach(s => { s.classList.toggle('viva', viva); s.querySelector('span').textContent = !canale.pronto ? 'collego…' : viva ? 'in onda' : 'non rispondono'; });
  if (typeof aggiornaIngresso === 'function') aggiornaIngresso();
}

let invio = null;
function mandaScena(subito = true){
  scena.quando = Date.now();   /* 9/11: per capire chi ha la scena più recente, il telefono o gli schermi */
  scrivi('finestre-scena', scena);
  lettore.suScena(scena);
  postaAnteprima({tipo:'scena', scena});
  clearTimeout(invio);
  if (subito) canale.manda('scena', scena); else invio = setTimeout(() => canale.manda('scena', scena), 110);
  LuciVere.segui();   /* 4/12: con la taverna deserta in onda le luci vere vanno come quelle della taverna */
}
function diversa(a, b){ return ['acceso', 'paesaggio', 'ora', 'meteo', 'yt', 'nebbiaSale'].some(k => (a[k] ?? '') !== (b[k] ?? '')); }
function cambia(parte, subito = true){ if (comandaDM()){ avvisoInMano(); return; } Object.assign(scena, parte); mandaScena(subito); if (scheda === 'finestre') aggiornaFinestre(); }
let invioFori = null;
function mandaFori(){
  scrivi('finestre-fori', assetto); impaginaAnteprima();
  clearTimeout(invioFori);
  invioFori = setTimeout(() => canale.manda('fori', Object.assign({mostra: mostraBordi}, assettoOPredefinito())), 90);
}

/* ── account e casa privata (js/accesso.js) ─────────────────────────────────
   Il telefono entra con l'email (codice di 6 cifre, una volta sola: poi resta); la casa del vecchio link
   diventa del suo account; schermi, DMaster e il computer che rifinisce si abbinano col codice che mostrano. */
let account = null, casaPrivata = null, stanze = [], membri = [], accessoStato = 'controllo', emailInAttesa = leggi('atm-email-attesa', '');
/* chi comanda da questo telefono: il proprietario (entrato con l'email) o un telefono collegato da DMaster col QR */
const sonoProprietario = () => !!account && (!casaPrivata || casaPrivata.mioRuolo !== 'comando');
async function avviaAccesso(){
  try {
    if (accessoArrivato){
      const t = accessoArrivato; accessoArrivato = null; sessionStorage.removeItem('atm-accesso-arrivato');
      try { const u = await Accesso.entraColQR(t); avviso('Sei entrato come ' + ((u.user_metadata && u.user_metadata.nome) || u.email)); } catch(e) { avviso(e.message, true); }
    }
    account = await Accesso.conAccount();
    if (q.get('code')) history.replaceState(null, '', location.pathname + (casa ? '?casa=' + casa : '') + location.hash);
    if (account){
      const case_ = await Accesso.mieCase();
      stanze = case_;
      /* la stanza scelta su questo telefono (31/10: un master può averne più d'una, coi paesaggi in comune) */
      const scelta = leggi('atm-stanza', '');
      casaPrivata = (scelta && case_.find(c => c.id === scelta)) || (casa && case_.find(c => c.chiave_vecchia === casa)) || (!casa ? case_[0] : null) || null;
      /* un account nuovo, senza vecchio link: la sua casa si crea da sola */
      if (!casaPrivata && !casa){ const id = await Accesso.nuovaCasa('Stanza'); casaPrivata = (await Accesso.mieCase()).find(c => c.id === id); }
    } else {
      if (invitoArrivato){
        const t = invitoArrivato; invitoArrivato = null; sessionStorage.removeItem('atm-invito-arrivato');
        try { await Accesso.usaInvito(t, nomeTelefono()); avviso('Telefono collegato alla stanza'); } catch(e) { avviso(e.message, true); }
      }
      casaPrivata = await Accesso.stanzaComandata();
    }
    if (casaPrivata){
      {
        if (casaPrivata.vecchio_chiuso) dimenticaVecchio();
        const n = casa ? (await Accesso.elenco(Accesso.libreria(casaPrivata))).length : 1;
        if (n && !CASA_PRIVATA){ CASA_PRIVATA = Accesso.libreria(casaPrivata); libreriaStato = 'da caricare'; if (scheda === 'paesaggi') disegnaPaesaggi(); else caricaLibreria(); }
        if (!canalePrivato) canalePrivato = Accesso.canale(casaPrivata.id, gestoreCanale);
        membri = await Accesso.membri(casaPrivata.id).catch(() => []);
      }
    }
    accessoStato = 'ok';
  } catch(e) { accessoStato = e.message; }
  if (scheda === 'impostazioni') disegnaImpostazioni();
  if (CASA_PRIVATA && bardLibStato !== 'ok'){ bardLibStato = 'da caricare'; if (scheda === 'bard' || scheda === 'impostazioni') disegnaBard(); else caricaBard(); }
  if (!account && !casaPrivata && (!casa || !leggi('atm-benvenuto-visto', false))) apriBenvenuto();
  else if (account && casa && !casaPrivata && !leggi('atm-benvenuto-visto', false)) apriBenvenuto();
  else if (casaPrivata && codiceArrivato){ const c = codiceArrivato; codiceArrivato = null; sessionStorage.removeItem('atm-codice-arrivato'); confermaAggiunta(c); }
}
/* il vecchio link è chiuso: niente più canale né chiave nell'indirizzo */
function dimenticaVecchio(){
  if (vecchio){ vecchio.chiudi && vecchio.chiudi(); vecchio = null; }
  casa = null; scrivi('finestre-casa', ''); history.replaceState(null, '', location.pathname + location.hash);
}

/* 27/12: aperta dall'icona della Home (iPhone), l'app ha un suo spazio: il link dell'email si apre in Safari o in
   Chrome e lì entra il browser, non l'app. Da qui si entra solo scrivendo il codice */
const dallaHome = () => !!(navigator.standalone || (window.matchMedia && matchMedia('(display-mode: standalone)').matches));

/* ── benvenuto: il percorso guidato (entra → la tua casa → aggiungi gli schermi) ── */
function apriBenvenuto(){
  const passi = ['Entra', 'La tua stanza', 'Gli schermi'], ora = !(account || casaPrivata) ? 0 : (casa && !casaPrivata) ? 1 : 2;
  const testaPassi = `<div class="passi-guida">${passi.map((t, i) => `<span class="${i < ora ? 'fatto' : i === ora ? 'ora' : ''}">${i < ora ? icona('spunta', 14) : i + 1} ${t}</span>`).join('')}</div>`;
  let corpo;
  /* 27/12, Maurizio: «Dovrei vedere già dove inserire il codice». Email e codice stanno nello stesso modulo, sempre
     visibili: chi ha già il codice (anche chiesto da un'altra parte) lo scrive senza chiedere un'altra email */
  if (ora === 0){
    const emailNota = leggi('atm-email', '') || emailInAttesa;
    corpo = `<h3>Benvenuto in DMaster Atmosphere</h3><p class="nota">Hai già fatto l'accesso in DMaster? Lì, in Impostazioni → Account, premi «Entra dal telefono» e inquadra il QR che compare: questo telefono entra nel tuo account, senza email.</p>
       <button class="btn oro piena" data-fai="inquadraInvito">${icona('qr', 18)}Inquadra il QR di DMaster</button>
       <details class="altra-via"${emailNota ? ' open' : ''}><summary>Non hai DMaster qui? Entra con l'email</summary>
         <p class="nota"><b>1.</b> Scrivi la tua email e premi «Mandami il codice». <b>2.</b> Ti arriva un'email con un codice: scrivilo qui sotto e premi «Entra». ${dallaHome() ? '<b>Non toccare il link dell\'email</b>: si apre in Safari o in Chrome, entra quello e quest\'app resta fuori.' : 'Se apri l\'email su questo telefono va bene anche il suo link.'} È lo stesso account di DMaster.</p>
         <label class="campo"><span>Email</span><input id="accEmail" type="email" autocomplete="email" inputmode="email" placeholder="nome@esempio.it" value="${esc(emailInAttesa || leggi('atm-email', ''))}"></label>
         <button class="btn piena" data-fai="accCodiceEmail">${icona('posta', 18)}Mandami il codice</button>
         ${emailInAttesa ? `<p class="nota" style="color:var(--ok)">Email mandata a <b>${esc(emailInAttesa)}</b>: guarda la posta e scrivi qui il codice.</p>` : ''}
         <label class="campo"><span>Codice dall'email</span><input id="accCodice" inputmode="numeric" autocomplete="one-time-code" maxlength="10" placeholder="123456"></label>
         <button class="btn oro piena" data-fai="accEntra">${icona('spunta', 18)}Entra</button></details>
       ${casa ? '<button class="btn piena" style="margin-top:8px" data-fai="benvenutoDopo">Più tardi</button>' : ''}`;
  }
  else if (ora === 1) corpo = `<h3>La tua stanza</h3><p class="nota">Le finestre di questa stanza usano ancora il vecchio link: chi ce l'ha le comanda e vede le immagini. Collegale al tuo account: copio le immagini nella parte privata (meglio col Wi-Fi), e da lì le vede solo chi aggiungi tu. Le finestre continuano a funzionare intanto.</p>
       <button class="btn oro piena" data-fai="accReclama">${icona('chiave', 18)}Collega la stanza al mio account</button><div id="lavoroFoglio"></div>`;
  else corpo = `<h3>Gli schermi della stanza</h3><p class="nota">Ogni schermo (finestre, TV) mostra un QR la prima volta che si accende. Inquadralo e conferma: una volta per schermo, poi resta.</p>
       <button class="btn oro piena" data-fai="aggiungiSchermo">${icona('qr', 18)}Aggiungi schermo</button>
       ${vecchio ? `<button class="btn piena" style="margin-top:8px" data-fai="accMostraCodici">${icona('schermo', 18)}Mostra il QR sugli schermi accesi</button>` : ''}
       <p class="nota">Nella stanza: ${membri.filter(m => m.ruolo !== 'proprietario').map(m => esc(m.nome || m.ruolo)).join(', ') || 'ancora nessuno schermo'}.</p>
       <button class="btn piena" data-fai="benvenutoFine">Fatto</button>`;
  apriFoglio(`<div class="benvenuto">${testaPassi}${corpo}</div>`);
  foglioAperto = 'benvenuto';
}

/* ── aggiungi uno schermo: inquadra il QR (fotocamera) o scrivi il codice ─────── */
let flussoCamera = null;
function fermaCamera(){ if (flussoCamera){ flussoCamera.getTracks().forEach(t => t.stop()); flussoCamera = null; } }
function caricaLettoreQR(){ return window.jsQR ? Promise.resolve() : new Promise((ok, no) => { const sc = document.createElement('script'); sc.src = '../js/jsqr.js?v=1'; sc.onload = ok; sc.onerror = () => no(new Error('lettore QR non caricato')); document.head.appendChild(sc); }); }
async function apriAggiungi(perInvito = false){
  if (!casaPrivata && !perInvito){ apriBenvenuto(); return; }
  apriFoglio(`<div class="benvenuto"><h3>${perInvito ? 'Inquadra il QR di DMaster' : 'Aggiungi schermo'}</h3>
    <div class="mirino"><video id="qrVideo" playsinline muted></video><i></i><span id="qrStato">Accendo la fotocamera…</span></div>
    ${perInvito ? '<p class="nota">In DMaster: Impostazioni → Account → «Entra dal telefono».</p>' : `<label class="campo" style="margin-top:12px"><span>Oppure scrivi le 6 cifre</span><input id="qrCodice" inputmode="numeric" maxlength="7" placeholder="302 680"></label>
    <button class="btn oro piena" data-fai="codiceScritto">${icona('freccia', 18)}Continua</button>`}</div>`);
  foglioAperto = 'aggiungi';
  try {
    await caricaLettoreQR();
    flussoCamera = await navigator.mediaDevices.getUserMedia({video:{facingMode:'environment', width:{ideal:1280}}, audio:false});
    const v = $('#qrVideo'); if (!v){ fermaCamera(); return; }
    v.srcObject = flussoCamera; await v.play();
    $('#qrStato').textContent = 'Inquadra il QR sullo schermo';
    const c = document.createElement('canvas'), x = c.getContext('2d', {willReadFrequently:true});
    const giro = () => {
      if (!flussoCamera || foglioAperto !== 'aggiungi') { fermaCamera(); return; }
      if (v.videoWidth){
        const k = Math.min(1, 640 / v.videoWidth); c.width = Math.round(v.videoWidth * k); c.height = Math.round(v.videoHeight * k);
        x.drawImage(v, 0, 0, c.width, c.height);
        const r = jsQR(x.getImageData(0, 0, c.width, c.height).data, c.width, c.height, {inversionAttempts:'dontInvert'});
        const acc = r && Accesso.accessoDa(r.data);
        if (acc){ fermaCamera(); navigator.vibrate && navigator.vibrate(40); entraColQROra(acc); return; }
        const inv = r && Accesso.invitoDa(r.data), cod = r && !inv && Accesso.codiceDa(r.data);
        if (inv){ fermaCamera(); navigator.vibrate && navigator.vibrate(40); usaInvitoOra(inv); return; }
        if (cod){ fermaCamera(); navigator.vibrate && navigator.vibrate(40); confermaAggiunta(cod); return; }
      }
      requestAnimationFrame(giro);
    };
    requestAnimationFrame(giro);
  } catch(e) {
    fermaCamera();
    const st = $('#qrStato'); if (st) st.textContent = 'Fotocamera non disponibile: scrivi le 6 cifre qui sotto.';
  }
}
/* il QR «Entra dal telefono» di DMaster: questo telefono entra nel tuo account (lo stesso dell'email) */
async function entraColQROra(token){
  try {
    const u = await Accesso.entraColQR(token);
    await avviaAccesso();
    apriFoglio(`<div class="benvenuto" style="text-align:center">${icona('spunta', 34)}<h3>Sei dentro${u.user_metadata && u.user_metadata.nome ? ', ' + esc(u.user_metadata.nome) : ''}</h3>
      <p class="nota">Questo telefono è entrato nel tuo account, come con l'email: comandi le finestre, crei i paesaggi, aggiungi gli schermi. Se lo perdi: in DMaster, Impostazioni → Account → «Esci da tutti i dispositivi».</p>
      <button class="btn oro piena" data-fai="aggiungiSchermo">${icona('qr', 18)}Aggiungi uno schermo</button>
      <button class="btn piena" style="margin-top:8px" data-fai="benvenutoFine">Fatto</button></div>`);
    foglioAperto = 'fatto';
  } catch(e) { avviso(e.message, true); apriBenvenuto(); }
}
/* il QR di DMaster: questo telefono entra nella stanza come «comando», senza email */
async function usaInvitoOra(token){
  try {
    await Accesso.usaInvito(token, nomeTelefono());
    await avviaAccesso();
    apriFoglio(`<div class="benvenuto" style="text-align:center">${icona('spunta', 34)}<h3>Telefono collegato</h3>
      <p class="nota">Da qui comandi le finestre e aggiungi gli schermi. Non serve altro: il telefono se lo ricorda.</p>
      <button class="btn oro piena" data-fai="aggiungiSchermo">${icona('qr', 18)}Aggiungi uno schermo</button>
      <button class="btn piena" style="margin-top:8px" data-fai="benvenutoFine">Fatto</button></div>`);
    foglioAperto = 'fatto';
  } catch(e) { avviso(e.message, true); apriBenvenuto(); }
}
async function confermaAggiunta(codice){
  if (!casaPrivata){ codiceArrivato = codice; sessionStorage.setItem('atm-codice-arrivato', codice); apriBenvenuto(); return; }
  let chi = null;
  try { chi = await Accesso.vediCodice(codice); } catch(e) { avviso(e.message, true); apriAggiungi(); return; }
  const nome = chi ? (chi.nome || (chi.ruolo === 'lavoratore' ? 'Computer della rifinitura' : 'Schermo')) : 'lo schermo con codice ' + codice.slice(0, 3) + ' ' + codice.slice(3);
  apriFoglio(`<div class="benvenuto" style="text-align:center">${icona(chi && chi.ruolo === 'lavoratore' ? 'schermo' : 'tv', 34)}
    <h3>Aggiungere «${esc(nome)}» alla tua stanza?</h3>
    <p class="nota">${chi && chi.ruolo === 'lavoratore' ? 'Potrà leggere e sistemare le animazioni della stanza.' : 'Vedrà i tuoi paesaggi e seguirà i comandi di questo telefono e di DMaster.'}</p>
    <button class="btn oro piena" data-fai="aggiungiOra" data-v="${esc(codice)}">${icona('spunta', 18)}Aggiungi</button>
    <button class="btn piena" style="margin-top:8px" data-fai="chiudiFoglio">Annulla</button></div>`);
  foglioAperto = 'conferma';
}
/* dal vecchio deposito pubblico al privato: copia quello che manca o che è stato riscritto (si può rifare) */
async function copiaNelPrivato(L){
  const cartella = await cartellaDi(casa);
  const {data: vecchi, error} = await clientDeposito().storage.from(DEPOSITO).list('finestre/' + cartella, {limit:1000});
  if (error) throw new Error('Vecchio deposito non letto: ' + error.message);
  const nuovi = Object.fromEntries((await Accesso.elenco(Accesso.libreria(casaPrivata))).map(f => [f.name, f]));
  const daCopiare = (vecchi || []).filter(f => !/^zz-|-incorso\.png$/.test(f.name) && (!nuovi[f.name] || Date.parse(f.updated_at || 0) > Date.parse(nuovi[f.name].updated_at || 0)));
  let fatti = 0;
  for (const f of daCopiare){
    passo('copia', 'ora', `Copio le immagini nel deposito privato: ${fatti + 1} di ${daCopiare.length}…`); L.av = fatti / daCopiare.length * 100;
    const r = await fetch(urlPubblico('finestre/' + cartella + '/' + f.name) + '?copia=' + Date.now());
    if (!r.ok) throw new Error('Non riesco a leggere ' + f.name + ' (' + r.status + ')');
    const blob = await r.blob();
    await Accesso.carica(Accesso.libreria(casaPrivata), f.name, blob, (f.metadata && f.metadata.mimetype) || blob.type || 'application/octet-stream');
    fatti++;
  }
  L.av = null;
  passo('copia', 'fatto', daCopiare.length ? `Copiati ${fatti} file nel deposito privato` : 'Il deposito privato era già aggiornato');
}

/* ── problemi di credito o di chiave: un avviso che resta finché non si risolve ── */
let problema = leggi('finestre-problema', null);
function segnala(e){
  if (e.tipo !== 'credito' && e.tipo !== 'chiave') return;
  problema = {tipo:e.tipo, chi:e.chi || '', testo:e.message, quando:Date.now()}; scrivi('finestre-problema', problema);
  avviso(e.message, true); mostraProblema();
}
function risolto(chi){ if (problema && (!chi || (problema.chi || '').startsWith(chi))){ problema = null; scrivi('finestre-problema', null); mostraProblema(); } }
function mostraProblema(){
  document.querySelectorAll('.problema:not(.fisso)').forEach(el => {
    el.hidden = !problema;
    if (!problema) return;
    const link = (problema.chi || '').startsWith('OpenAI') ? 'https://platform.openai.com/settings/organization/billing/overview' : (problema.chi || '').startsWith('ElevenLabs') ? 'https://elevenlabs.io/app/subscription' : 'https://aistudio.google.com/usage';
    el.innerHTML = `${icona('avviso', 20)}<div><b>${problema.tipo === 'credito' ? 'Credito esaurito' : 'Chiave da controllare'}</b><span>${esc(problema.testo)}</span>
      <div class="azioni" style="margin-top:8px"><a class="btn piccolo" href="${link}" target="_blank" rel="noopener">${icona('catena', 16)}${problema.tipo === 'credito' ? 'Ricarica' : 'Apri'}</a><button class="btn piccolo" data-fai="chiudiProblema">${icona('chiudi', 16)}Ho risolto</button></div></div>`;
  });
}

/* ── avvisi e foglio ─────────────────────────────────────────────────────── */
let avvisoT = null;
function avviso(testo, male = false){
  const a = $('#avviso'); a.className = 'avviso su' + (male ? ' male' : '');
  a.innerHTML = icona(male ? 'avviso' : 'spunta', 18) + '<span>' + esc(testo) + '</span>';
  clearTimeout(avvisoT); avvisoT = setTimeout(() => a.classList.remove('su'), male ? 5200 : Math.max(2600, testo.length * 55));   /* 9/11: i messaggi lunghi restano il tempo di leggerli */
}
function apriFoglio(html, dopo){ $('#foglioDentro').innerHTML = html; $('#foglio').classList.add('aperto'); $('#velo').classList.add('aperto'); dopo && dopo($('#foglioDentro')); }
function chiudiFoglio(){ $('#foglio').classList.remove('aperto'); $('#velo').classList.remove('aperto'); if (foglioAperto === 'benvenuto') scrivi('atm-benvenuto-visto', true); foglioAperto = null; fermaCamera(); }
let foglioAperto = null;
$('#velo').onclick = chiudiFoglio;
$('#chiudiFoglio').innerHTML = icona('chiudi', 18);

/* ── pezzi di interfaccia ────────────────────────────────────────────────── */
const testa = (ic, titolo, sotto, spia = true) => `<header class="testa"><button class="torna" data-fai="ingresso" aria-label="Indietro">${icona('indietro', 20)}</button><div><h1>${icona(ic, 22)}${esc(titolo)}</h1><p>${esc(sotto)}</p></div>${spia ? '<span class="spia"><i></i><span>…</span></span>' : ''}</header>`;
const titolo = (ic, testo, piccolo = '') => `<h2 class="titolo">${icona(ic, 16)}${esc(testo)}${piccolo ? '<small>' + esc(piccolo) + '</small>' : ''}</h2>`;
/* 2/11 · un pulsante dipinto (bozze B e D): il medaglione con il nome sotto, come nella console della serata */
const pad = (fai, v, med, testo, acceso, px = 42, tasto = '') => `<button class="pad" data-fai="${fai}" data-v="${esc(v)}" aria-pressed="${!!acceso}" title="${esc(testo)}">${tasto ? `<i class="tasto">${esc(tasto)}</i>` : ''}<span class="tondo">${medaglione(med, px)}</span><span>${esc(testo)}</span></button>`;
const scelta = (fai, v, ic, testo, acceso) => `<button class="scelta" data-fai="${fai}" data-v="${esc(v)}" aria-pressed="${!!acceso}">${icona(ic, 22)}<span>${esc(testo)}</span></button>`;
const cursore = (id, ic, testo, min, max, val, uscita, passo = 1) => `<div class="cursore">${icona(ic, 18)}<label for="${id}">${esc(testo)}</label><input type="range" id="${id}" min="${min}" max="${max}" step="${passo}" value="${val}"><output id="${id}-o">${esc(uscita)}</output></div>`;
const interruttore = (fai, ic, testo, sotto, acceso) => `<div class="interruttore" role="switch" tabindex="0" data-fai="${fai}" aria-checked="${!!acceso}">${icona(ic, 20)}<span><b>${esc(testo)}</b>${sotto ? '<small>' + esc(sotto) + '</small>' : ''}</span><i class="levetta"></i></div>`;
const aperti = new Set(leggi('atm-gruppi-aperti', ['stanza']));
/* gli appunti della scena in serata stanno aperti, finché non li chiudi tu */
const DI_SOLITO_APERTI = new Set(['con-scena']), chiusi = new Set(leggi('atm-gruppi-chiusi', []));
document.addEventListener('toggle', e => { const d = e.target; if (!d.matches || !d.matches('details[data-ricorda]')) return; const k = d.dataset.ricorda;
  if (d.open){ aperti.add(k); chiusi.delete(k); } else { aperti.delete(k); chiusi.add(k); } scrivi('atm-gruppi-aperti', [...aperti]); scrivi('atm-gruppi-chiusi', [...chiusi]); }, true);
const interruttoreMed = (fai, med, testo, sotto, acceso) => `<div class="interruttore" role="switch" tabindex="0" data-fai="${fai}" aria-checked="${!!acceso}"><span class="tondo" style="display:block;border-radius:999px;line-height:0">${medaglione(med, 40)}</span><span><b>${esc(testo)}</b>${sotto ? '<small>' + esc(sotto) + '</small>' : ''}</span><i class="levetta"></i></div>`;
const gruppo = (id, ic, testo, piccolo, corpo) => `<details class="gruppo" data-ricorda="${id}"${aperti.has(id) || (DI_SOLITO_APERTI.has(id) && !chiusi.has(id)) ? ' open' : ''}><summary>${icona(ic, 18)}<span>${esc(testo)}</span>${piccolo ? '<small>' + esc(piccolo) + '</small>' : ''}</summary><div class="dentro-gruppo">${corpo}</div></details>`;
function riempi(r){ const p = (r.value - r.min) / (r.max - r.min) * 100; r.style.setProperty('--p', p + '%'); }
function legaCursore(id, fn){ const r = document.getElementById(id); if (!r) return; riempi(r); r.oninput = () => { riempi(r); fn(+r.value, document.getElementById(id + '-o')); }; return r; }

/* ═════════════════════════════ SCHEDE ═════════════════════════════════════ */
/* 3/11 · la scheda delle finestre si chiama Illusionist (Maurizio: «finestre in inglese diventa windows, non possiamo»;
   Illusionist è il nome già deciso il 29/10 per finestre e paesaggi; Bard resta Bard) */
/* 8/11 · PIÙ SEMPLICE (Maurizio: «più semplice e intuitiva, con meno voci»; bozza A scelta): tre schede in basso,
   (poi, la sera stessa: Illusionist · Bard · Impostazioni). Si apre su Illusionist; Crea si apre da Paesaggi (Nuovo), le Impostazioni dall'ingranaggio
   in alto a destra. L'ingresso coi medaglioni resta nel codice ma non si apre più */
/* 8/11 sera (Maurizio: «al massimo Illusionist, Bard e Impostazioni»): i Paesaggi si aprono da Illusionist */
/* 27/12 · quarta scheda «DMaster» (Maurizio: «una sezione per creare immagini non per le finestre» → «A · Quarta scheda»):
   le immagini delle storie di DMaster, generate dal cantiere sul server (js/immagini-dmaster.js) */
const SCHEDE = [['finestre','bifora','Illusionist'], ['bard','liuto','Bard'], ['dmaster','quadro','DMaster'], ['impostazioni','manopole','Impostazioni']];
const ALTRE_SCHEDE = ['paesaggi', 'crea'];
let ultimaPrincipale = 'finestre';
/* 2/11 · l'app si apre sull'ingresso (bozza E): i cinque medaglioni grandi; da lì si entra nelle schede, la freccia in alto torna */
let scheda = (location.hash.slice(1) in {finestre:1, bard:1, dmaster:1, paesaggi:1, crea:1, impostazioni:1}) ? location.hash.slice(1) : 'finestre';
$('#barra').innerHTML = SCHEDE.map(([id, ic, nome]) => `<button data-scheda="${id}">${icona(ic, 22)}<span>${nome}</span></button>`).join('');
$('#barra').onclick = e => { const b = e.target.closest('[data-scheda]'); if (b) vai(b.dataset.scheda); };
const app = $('#app');
app.innerHTML = MARCHIO + '<section class="scheda" id="s-ingresso"></section>' + SCHEDE.map(([id]) => id).concat(ALTRE_SCHEDE).map(id => `<section class="scheda" id="s-${id}"></section>`).join('');
function vai(id){
  if (scheda === 'impostazioni' && id !== 'impostazioni' && mostraBordi){ mostraBordi = false; canale.manda('fori', Object.assign({mostra:false}, assettoOPredefinito())); }
  if (SCHEDE.some(x => x[0] === id)) ultimaPrincipale = id;
  scheda = id; history.replaceState(null, '', location.pathname + location.search + (id === 'ingresso' ? '' : '#' + id)); aggiornaComando();
  disegnaScheda(); scrollTo(0, 0);
}
function disegnaScheda(){
  document.querySelectorAll('.scheda').forEach(s => s.classList.toggle('attiva', s.id === 's-' + scheda));
  document.body.classList.toggle('su-ingresso', scheda === 'ingresso');
  document.body.classList.toggle('principale', SCHEDE.some(x => x[0] === scheda));
  const inBarra = scheda === 'crea' || scheda === 'paesaggi' ? 'finestre' : scheda;
  document.querySelectorAll('#barra button').forEach(b => b.setAttribute('aria-current', b.dataset.scheda === inBarra ? 'page' : 'false'));
  ({ingresso: disegnaIngresso, finestre: disegnaFinestre, bard: disegnaBard, dmaster: disegnaDmaster, paesaggi: disegnaPaesaggi, crea: disegnaCrea, impostazioni: disegnaImpostazioni})[scheda]();
  aggiornaSpia();
}

/* ═══════════ INGRESSO (bozza E, 2/11): quello che c'è in onda e le cinque sezioni coi medaglioni grandi ═══ */
function cartaInOnda(){
  const p = libreria.find(x => x.id === scena.paesaggio);
  const img = p ? (p.yt ? `https://i.ytimg.com/vi/${encodeURIComponent(p.yt)}/hqdefault.jpg` : miniDi(p.immagini, 'giorno')) : '';
  const viva = canale.pronto && Date.now() - collegate < 45000;
  const stato = !canale.pronto ? 'collego…' : !viva ? 'gli schermi non rispondono' : comandaDM() ? 'in mano a DMaster' : scena.acceso ? 'in onda' : 'spente';
  const so = sottofondoAdesso(), suoni = inSerata() ? 'serata in corso' : !suoniAccesi() ? 'musica e suoni spenti' : so ? so.titolo : (bardStato.musica && bardStato.musica.acceso ? 'musica' : '');
  const nome = p ? p.nome : scena.yt ? 'Video di YouTube' : scena.immagini ? 'Paesaggio' : 'Nessun paesaggio';
  const sotto = [NOME_ORA[scena.ora], ((METEO.find(m => m[0] === scena.meteo) || [,,''])[2]).toLowerCase(), suoni].filter(Boolean).join(' · ');
  return `${img ? `<img class="foto" alt="" src="${esc(img)}">` : `<span class="tondo" style="display:block;line-height:0">${medaglione('finestra', 58)}</span>`}
    <span class="cosa"><span class="stato${viva ? ' viva' : ''}"><i></i>${esc((casaPrivata && casaPrivata.nome) || 'La stanza')} · ${esc(stato)}</span><b>${esc(nome)}</b><small>${esc(sotto)}</small></span>`;
}
function disegnaIngresso(){
  if (libreriaStato === 'da caricare') caricaLibreria();
  const voci = [['finestre', 'finestra', 'Illusionist', 'TV e finestrelle: ora, tempo e luce'], ['bard', 'liuto', 'Bard', inSerata() ? 'Console della serata' : 'Musiche e suoni della stanza'],
['crea', 'pennello', 'Crea', "Un paesaggio dipinto dall'AI"], ['impostazioni', 'manopole', 'Impostazioni', 'Stanza, schermi e chiavi']];
  $('#s-ingresso').innerHTML = `<header class="ingresso-testa"><div class="fili"><i></i><h1>DMaster<br>Atmosphere</h1><i></i></div><p>powered by DMaster Stage</p></header>
    <button class="in-onda-ora" id="cartaInOnda" data-fai="apriScheda" data-v="finestre" style="width:100%;text-align:left;cursor:pointer;color:inherit">${cartaInOnda()}</button>
    <nav class="voci-ingresso" aria-label="Sezioni">${voci.map(([id, med, nome, dice]) => `<button class="voce-ingresso" data-fai="apriScheda" data-v="${id}">${medaglione(med, 62)}<span class="cosa"><b>${esc(nome)}</b><small>${esc(dice)}</small></span>${icona('freccia', 18)}</button>`).join('')}</nav>
    <p class="nota" style="text-align:center;margin-top:18px">DMaster Atmosphere ${VERSIONE}</p>`;
}
function aggiornaIngresso(){ const c = $('#cartaInOnda'); if (c && scheda === 'ingresso') c.innerHTML = cartaInOnda(); }

/* ═══════════ FINESTRE: anteprima dal vivo e comandi ═════════════════════ */
const ORE = [['vera','orologio','Come fuori'], ['alba','alba','Alba'], ['giorno','sole','Giorno'], ['tramonto','tramonto','Tramonto'], ['notte','luna','Notte']];
const METEO = [['sereno','sole','Sereno'], ['nuvoloso','nuvola','Nuvoloso'], ['nebbia','nebbia','Nebbia'], ['pioggia','pioggia','Pioggia'], ['temporale','fulmine','Temporale'], ['neve','fiocco','Neve']];
const FLUIDITA = [[60,'Massima'], [50,'A 50 Hz'], [30,'Silenziosa']];
const MED_METEO = {sereno: 'giorno', nuvoloso: 'nuvoloso', nebbia: 'nebbia', pioggia: 'pioggia', temporale: 'temporale', neve: 'neve'};
const NOME_ORA = {vera:'come fuori', alba:'alba', giorno:'giorno', tramonto:'tramonto', notte:'notte'};
/* 3/11 · due anteprime (Maurizio: «vedere sull'app cosa si vede in piccolo sulle due finestrelle e su quella principale»):
   il TV (la stessa pagina con vista=est: il suo soggetto, e quello che DMaster gli manda in serata) e le due finestrelle */
let anteprimaPronta = false, anteprimaFrame = null, anteprimaTvPronta = false, anteprimaTvFrame = null, ultimoTv = null;
/* 11/11 · l'anteprima nel telefono usa le copie piccole delle immagini (gli schermi quelle piene) */
function scenaAnteprima(sc){
  const lp = sc && sc.immagini && libreria.find(x => x.id === sc.paesaggio); if (!lp) return sc;
  const im = Object.assign({}, sc.immagini);
  for (const k of Object.keys(im)) if (/^(?:est-)?(?:fermo-)?(?:giorno|alba|tramonto|notte)$/.test(k) && (lp.immagini[k] || '').split('?')[0] === (im[k] || '').split('?')[0]) im[k] = miniDi(lp.immagini, k);
  return Object.assign({}, sc, {immagini: im});
}
function postaAnteprima(m){
  if (siFrame && siPronto && !(m.tipo === 'tv' && siChi !== 'tv') && m.tipo !== 'fori') siFrame.contentWindow.postMessage(m, '*');   /* a tutto schermo: le immagini piene */
  if (m.tipo === 'scena'){ fermiAnteprima(); m = Object.assign({}, m, {scena: scenaAnteprima(m.scena)}); }
  if (anteprimaFrame && anteprimaPronta && m.tipo !== 'tv') anteprimaFrame.contentWindow.postMessage(m, '*');
  if (anteprimaTvFrame && anteprimaTvPronta && m.tipo !== 'fori') anteprimaTvFrame.contentWindow.postMessage(m, '*');
}
/* 8/11 · finché l'anteprima carica (immagini, profondità, video) sotto c'è l'immagine ferma della luce giusta:
   prima per molti secondi si vedeva nero (Maurizio: «ci mette tantissimo, per tanti secondi si vede nero») */
const chiaveAnteprima = s => s.yt ? 'yt:' + s.yt + ':' + (s.t || 0) : s.immagini ? 'img:' + (s.paesaggio || s.immagini.giorno) : 'niente';
function fermoAnteprima(est){
  const s = scena; if (s.yt) return `https://i.ytimg.com/vi/${encodeURIComponent(s.yt)}/hqdefault.jpg`;
  const im = s.immagini; if (!im) return '';
  const o = s.ora === 'vera' ? oraVera() : s.ora, pre = est && im['est-giorno'] ? 'est-' : '';
  /* la copia piccola (11/11): l'immagine piena del TV è a 4K e si disegnava a strisce per secondi */
  const lp = libreria.find(x => x.id === s.paesaggio), pi = lp ? lp.immagini : im;
  const parte = im[pre + o] ? pre + o : im[pre + 'giorno'] ? pre + 'giorno' : 'giorno';
  return miniDi(pi, parte) || im[parte] || '';
}
let attesaAnteprima = null;
function fermiAnteprima(){
  const k = chiaveAnteprima(scena), nuovo = k !== attesaAnteprima;
  const metti = (id, url) => { const b = $(id); if (!b) return; b.querySelectorAll('.fermo').forEach(e => { e.style.backgroundImage = url && scena.acceso !== false ? `url("${url}")` : 'none'; }); };
  metti('#anteprima', fermoAnteprima(false)); metti('#anteprimaTv', fermoAnteprima(true));
  if (nuovo){ attesaAnteprima = k; [anteprimaFrame, anteprimaTvFrame].forEach(f => { if (f) f.style.opacity = 0; }); }
}
addEventListener('message', e => {
  const d = e.data || {};
  /* 18/11 sera · a tutto schermo l'iPhone tiene fermo il video (risparmio energetico): si dice di toccare */
  if (d.tipo === 'toccaPerVideo'){ if (siFrame && e.source === siFrame.contentWindow){ const h = $('#siTocca'); if (h) h.hidden = false; } return; }
  if (d.tipo !== 'pronta' || d.paesaggio !== attesaAnteprima) return;
  [anteprimaFrame, anteprimaTvFrame].forEach(f => { if (f && e.source === f.contentWindow) f.style.opacity = 1; });
});
function forieAnteprima(){
  /* l'anteprima mostra le finestre nella loro forma vera; se sono due, una accanto all'altra con un po' di muro in mezzo */
  const a = assettoOPredefinito(), f = a.finestre.sinistra, sch = schermoDi('sinistra');
  const asp = (f.w * sch.w) / (f.h * sch.h);
  /* 8/11 (Maurizio: «a destra solo una finestrella in un rettangolo, non due nel quadrato»): nell'angolo del TV ne basta una */
  if (a.n === 1 || document.querySelector('.eroe')) return {aspetto: asp, fori:[{x:0, y:0, w:1, h:1}], modo:'doppia'};
  const muro = asp * .45, tot = 2 * asp + muro;
  return {aspetto: tot, fori:[{x:0, y:0, w:asp / tot, h:1}, {x:(asp + muro) / tot, y:0, w:asp / tot, h:1}], modo:'doppia'};
}
/* 14/11 · Maurizio: «possiamo mettere la possibilità con un tasto di vedere full screen il paesaggio o le finestrelle
   sullo smartphone dall'app direttamente?». Lo stesso motore degli schermi a tutto schermo, con le immagini piene (non le
   copie piccole dell'anteprima): il TV o le due finestrelle con il muro in mezzo; segue la scena come l'anteprima
   (ora, tempo, lampi). Un tocco mostra o nasconde i comandi. */
let siFrame = null, siPronto = false, siChi = 'tv', siTimer = 0;
function foriSchermoIntero(){
  const a = assettoOPredefinito(), f = a.finestre.sinistra, sch = schermoDi('sinistra'), asp = (f.w * sch.w) / (f.h * sch.h);
  if (a.n === 1) return {aspetto: asp, fori: [{x: 0, y: 0, w: 1, h: 1}], modo: 'doppia'};
  const muro = asp * .45, tot = 2 * asp + muro;
  return {aspetto: tot, fori: [{x: 0, y: 0, w: asp / tot, h: 1}, {x: (asp + muro) / tot, y: 0, w: asp / tot, h: 1}], modo: 'doppia'};
}
function mostraComandiSi(){
  const o = $('#schermoIntero'); if (!o) return;
  o.classList.add('comandi'); clearTimeout(siTimer); siTimer = setTimeout(() => o.classList.remove('comandi'), 3500);
}
/* ⚠ 18/11 sera (Maurizio: «anche cliccando tutto schermo non va»): l'iframe non riceve tocchi (pointer-events:none, per i
   comandi), così il video che l'iPhone teneva fermo aspettava un tocco che non arrivava mai. Dentro il tocco vero di qui si
   chiama la pagina dentro (stessa origine): i suoi video partono (finestra/index.html, svegliaVideo) */
function svegliaSi(){
  try { const w = siFrame && siFrame.contentWindow; if (w && w.svegliaVideo) w.svegliaVideo(); } catch(e) {}
  const h = $('#siTocca'); if (h) h.hidden = true;
}
function apriSchermoIntero(chi){
  siChi = chi === 'finestrelle' ? 'finestrelle' : 'tv';
  let o = $('#schermoIntero');
  if (!o){
    o = document.createElement('div'); o.id = 'schermoIntero';
    o.innerHTML = `<div class="si-quadro"><iframe id="siFrame" title="A tutto schermo" allow="autoplay"></iframe></div>
      <div class="si-tocca" id="siTocca" hidden>Tocca lo schermo per far muovere le persone</div>
      <div class="si-barra">
        <button class="si-scelta" data-fai="schermoIntero" data-v="tv">${icona('tv', 18)}<span>TV</span></button>
        <button class="si-scelta" data-fai="schermoIntero" data-v="finestrelle">${icona('bifora', 18)}<span>Finestrelle</span></button>
        <button class="si-chiudi" data-fai="chiudiSchermoIntero" aria-label="Chiudi">${icona('chiudi', 20)}</button>
      </div>`;
    o.addEventListener('click', e => { svegliaSi(); if (!e.target.closest('[data-fai]')) mostraComandiSi(); });
    o.addEventListener('touchend', svegliaSi, {passive: true});
    document.body.appendChild(o);
  }
  o.querySelectorAll('.si-scelta').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.v === siChi)));
  const fa = siChi === 'tv' ? {aspetto: 16 / 9} : foriSchermoIntero();
  o.style.setProperty('--asp', String(fa.aspetto));
  siPronto = false; siFrame = o.querySelector('#siFrame'); { const h = o.querySelector('#siTocca'); if (h) h.hidden = true; }
  siFrame.onload = () => {
    siPronto = true;
    siFrame.contentWindow.postMessage({tipo: 'scena', scena}, '*');
    if (siChi === 'tv' && ultimoTv) siFrame.contentWindow.postMessage({tipo: 'tv', tv: ultimoTv}, '*');
    if (siChi !== 'tv') siFrame.contentWindow.postMessage({tipo: 'fori', fori: fa.fori, modo: fa.modo}, '*');
  };
  siFrame.src = '../finestra/?anteprima=1' + (siChi === 'tv' ? '&vista=est' : '') + '&t=' + Date.now().toString(36);
  o.classList.add('aperto'); document.body.classList.add('si-aperto'); mostraComandiSi();
  /* dove si può (Android, computer) davvero a tutto schermo, e il TV in orizzontale; sull'iPhone basta il riquadro */
  try { if (!document.fullscreenElement && o.requestFullscreen) o.requestFullscreen({navigationUI: 'hide'}).then(() => {
    try { if (siChi === 'tv') screen.orientation.lock('landscape').catch(() => {}); } catch(e) {} }).catch(() => {}); } catch(e) {}
}
function chiudiSchermoIntero(){
  const o = $('#schermoIntero'); if (!o) return;
  o.classList.remove('aperto'); document.body.classList.remove('si-aperto');
  if (siFrame){ siFrame.src = 'about:blank'; } siPronto = false;
  try { if (document.fullscreenElement) document.exitFullscreen().catch(() => {}); } catch(e) {}
  try { screen.orientation.unlock(); } catch(e) {}
}
function impaginaAnteprima(){
  const box = $('#anteprima'); if (!box) return;
  const fa = forieAnteprima();
  box.style.aspectRatio = String(fa.aspetto);
  box.style.flex = fa.aspetto + ' 1 0';   /* larghezze in proporzione alle forme: TV e finestrelle alti uguali */
  postaAnteprima({tipo:'fori', fori:fa.fori, modo:fa.modo});
  /* l'immagine ferma nelle stesse forme dei fori */
  box.querySelectorAll('.fermo').forEach(e => e.remove());
  const fr = $('#anteprimaFrame');
  fa.fori.forEach((f, i) => { const d = document.createElement('div'); d.className = 'fermo';
    Object.assign(d.style, {left: f.x * 100 + '%', top: f.y * 100 + '%', width: f.w * 100 + '%', height: f.h * 100 + '%',
      backgroundPosition: fa.fori.length > 1 ? (i ? '68% 50%' : '32% 50%') : '50% 50%'});
    box.insertBefore(d, fr); });
  fermiAnteprima();
}
const VENTI = [[null,'Auto'], [.1,'Calmo'], [.4,'Brezza'], [.8,'Forte']];
const ventoVicino = v => v == null ? null : VENTI.slice(1).reduce((m, x) => Math.abs(x[0] - v) < Math.abs(m[0] - v) ? x : m)[0];
function disegnaFinestre(){
  const s = $('#s-finestre');
  if (libreriaStato === 'da caricare') caricaLibreria();   /* 8/11: il nome del paesaggio in onda (prima la caricava l'ingresso) */
  if (!s.dataset.fatto){
    s.dataset.fatto = 1;
    s.innerHTML = testa('bifora', 'Illusionist', 'Quello che si vede adesso') + `
      <!-- 8/11 · Maurizio: «le finestrelle dentro la TV», il paesaggio in onda grande; toccandolo si cambia paesaggio -->
      <div class="eroe">
        <figure class="anteprima tv" id="anteprimaTv"><div class="fermo" style="inset:0"></div><iframe id="anteprimaTvFrame" title="Anteprima del TV" src="${LAVORATORE ? 'about:blank' : '../finestra/?anteprima=1&vista=est&senzavideo=1'}"></iframe></figure>
        <figure class="anteprima" id="anteprima"><iframe id="anteprimaFrame" title="Anteprima delle finestrelle" src="${LAVORATORE ? 'about:blank' : '../finestra/?anteprima=1&senzavideo=1'}"></iframe></figure>
        <div class="eroe-testo"><b id="nomeInOnda">—</b><small id="sottoInOnda"></small></div>
        <button class="eroe-intero" data-fai="schermoIntero" data-v="tv" aria-label="Guarda a tutto schermo">${icona('schermo', 16)}<span>Tutto schermo</span></button>
      </div>
      <!-- 3/12 · Maurizio: «Le scene le metterei in basso, invertendo coi paesaggi» -->
      <div class="sezione">${titolo('quadro', 'Paesaggi', 'ritocca quello in onda per i dettagli')}<div class="striscia-paesaggi" id="stripPaesaggi"></div></div>
      <div class="rapide in-riga">
        <button class="btn due-righe" data-fai="accendi" id="btnAccendi"></button>
        <button class="btn due-righe" data-fai="musicaOnOff" id="btnMusica"></button>
        <button class="btn due-righe" data-fai="suoniOnOff" id="btnSuoni"></button>
      </div>
      <div class="sezione">${titolo('orologio', 'Ora')}<div class="pads c5" id="sceltaOra">${ORE.map(([v, , t]) => pad('ora', v, v, t, false, 40)).join('')}</div></div>
      <div class="sezione" id="sezLuci" hidden>${titolo('fiamma', 'Luci della taverna')}<div class="pads c4" id="sceltaLuci">${LUCI_TAVERNA.map(([v, med, t]) => pad('luceTaverna', v, med, t, false, 38)).join('')}</div></div>
      <div class="sezione">${titolo('nuvola', 'Tempo')}<div class="pads c7" id="sceltaMeteo">${pad('meteo', 'vero', 'vera', 'Come fuori', false, 38)}${METEO.map(([v, , t]) => pad('meteo', v, MED_METEO[v], t, false, 38)).join('')}</div>
        <p class="nota" id="notaFuori" hidden style="margin:8px 2px 0"></p>
        <div class="pannello" id="pannelloTempo" style="margin-top:10px">
          <div id="rigaIntensita">${cursore('intensita', 'goccia', 'Intensità', 0, 100, Math.round(intensitaVista() * 100), Math.round(intensitaVista() * 100) + '%')}</div>
        </div></div>
      <div class="sezione">${titolo('scintilla', 'Effetti')}<div class="pads c6" id="sceltaEffetti">${pad('lampo', 'lampo', 'lampo', 'Lampo', false, 38)}${EFFETTI.map(([v, med, t]) => pad('effetto', v, med, v === 'nebbia' && scena.nebbiaSale ? 'Fai scendere la nebbia' : t, v === 'nebbia' && !!scena.nebbiaSale, 38)).join('')}</div></div>
      <!-- 3/12 · le Scene (Maurizio: «B»): immagine e suono insieme, un tocco; in fondo dal 3/12 sera -->
      <div class="sezione sez-scene"><h2 class="titolo">${icona('stella', 16)}Scene<small>immagine e suono insieme</small><button class="link-piccolo" data-fai="scenaGestisci">Togli</button></h2><div class="striscia-paesaggi" id="stripScene"></div></div>
      <!-- 3/12 · Maurizio: «Lavori AI mettilo in basso che lo toglieremo quando abbiamo finito» -->
      <button class="riga-lavori" data-fai="apriLavori" id="rigaLavori" hidden>${icona('pennello', 20)}<span><b>Lavori AI</b><small id="rigaLavoriDice">—</small></span>${icona('destra', 18)}</button>`;   /* 8/11: il vento va col tempo (calmo con sereno e nebbia, brezza con nuvoloso, pioggia e neve, forte col temporale); la luce sta in Impostazioni → Avanzate */
    anteprimaFrame = $('#anteprimaFrame');
    anteprimaFrame.onload = () => { anteprimaPronta = true; impaginaAnteprima(); postaAnteprima({tipo:'scena', scena}); };
    anteprimaTvFrame = $('#anteprimaTvFrame');
    anteprimaTvFrame.onload = () => { anteprimaTvPronta = true; anteprimaTvFrame.contentWindow.postMessage({tipo:'scena', scena: scenaAnteprima(scena)}, '*'); if (ultimoTv) anteprimaTvFrame.contentWindow.postMessage({tipo:'tv', tv: ultimoTv}, '*'); };
    legaCursore('intensita', (v, o) => { o.textContent = v + '%';
      /* mentre la nebbia sale il cursore la segue: se lo muovi tu, comandi tu (la nebbia che sale si ferma e torna giù) */
      cambia(salita() > 0 && scena.meteo === 'nebbia' ? {intensita: v / 100, nebbiaSale: false, nebbiaSaleDa: Date.now(), nebbiaSaleK0: 0, meteoVero: false} : {intensita: v / 100, meteoVero: false}, false); });

    impaginaAnteprima();
  }
  aggiornaFinestre();
}
/* 8/11 · sotto il Tempo (Maurizio: «A + C, con elenco dipinto per C»): i paesaggi da scorrere e gli effetti a comando */
/* 21/11 · gli interruttori della taverna deserta (Maurizio: «Bassa sono camini e torce da terra. Media sono solo le torce a muro.
   Alte sono solo i lampadari»), come la pulsantiera della stanza vera; più gli scuri delle finestre. Si vedono solo con un
   paesaggio che li ha (l'immagine «scuri», o la parola «interruttori») */
const LUCI_TAVERNA = [['c', 'fuoco', 'Basse'], ['t', 'candela', 'Medie'], ['l', 'accese', 'Alte'], ['scuri', 'finestra', 'Scuri chiusi']];
const haInterruttori = p => !!p && !p.yt && (!!(p.immagini && (p.immagini.scuri || p.immagini['est-scuri'])) || (p.parole || []).includes('interruttori'));
const EFFETTI = [['meteora', 'stella', 'Stella cadente'], ['stormo', 'stormo', 'Stormo'], ['raffica', 'raffica', 'Raffica'], ['tuono', 'tuono', 'Tuono lontano'], ['nebbia', 'nebbia', 'Nebbia che sale']];
let firmaStrip = '';
function disegnaStrip(){
  const el = $('#stripPaesaggi'); if (!el) return;
  const lista = libreria.slice().sort((a, b) => (b.id === scena.paesaggio) - (a.id === scena.paesaggio));
  const firma = lista.map(p => p.id).join(',') + '|' + scena.paesaggio + '|' + libreriaStato;
  if (firma === firmaStrip) return; firmaStrip = firma;
  el.innerHTML = (libreriaStato !== 'ok' && !lista.length ? `<p class="nota">${libreriaStato === 'carico' || libreriaStato === 'da caricare' ? 'Carico i paesaggi…' : esc(libreriaStato)}</p>` : '')
    + lista.map(p => { const img = p.yt ? `https://i.ytimg.com/vi/${encodeURIComponent(p.yt)}/hqdefault.jpg` : miniDi(p.immagini, 'giorno');
      return `<button class="mini-paes" data-fai="${p.id === scena.paesaggio ? 'apri' : 'mostra'}" data-v="${p.id}" aria-pressed="${p.id === scena.paesaggio}"><img alt="" loading="lazy" src="${esc(img)}"><span>${esc(p.nome)}</span></button>`; }).join('')
    + `<button class="mini-paes nuovo" data-fai="aggiungiPaesaggio">${icona('piu', 20)}<span>Nuovo</span></button>`;
}
/* ⚠ 9/11 (Maurizio: «facciamo salire e scendere il cursore della %»): con la nebbia che sale anche la percentuale
   della nebbia sale (fino al 70%, o resta dov'è se è già più su: più in alto l'abbazia spariva) e torna dov'era quando la fai scendere. Stessi
   tempi degli schermi: 25 s su, 30 s giù. Il valore scelto da te resta in scena.intensita */
const liscio = x => x * x * (3 - 2 * x);
function salita(){
  const k0 = scena.nebbiaSaleK0 ?? (scena.nebbiaSale ? 1 : 0), t = (Date.now() - (scena.nebbiaSaleDa || 0)) / 1000;
  return scena.nebbiaSale ? Math.min(1, k0 + t / 25) : Math.max(0, k0 - t / 30);
}
function intensitaVista(){ const b = scena.intensita ?? .75; if (scena.meteo !== 'nebbia') return b; return b + (Math.max(b, .7) - b) * liscio(salita()); }
function mostraIntensita(){
  const ri = $('#intensita'), iv = Math.round(intensitaVista() * 100);
  if (ri && document.activeElement !== ri && +ri.value !== iv){ ri.value = iv; riempi(ri); const o = $('#intensita-o'); if (o) o.textContent = iv + '%'; }
}
setInterval(() => { if (scheda === 'finestre' && !document.hidden) mostraIntensita(); }, 250);
const eNotte = () => (scena.ora === 'vera' ? oraVera() : scena.ora) === 'notte';
const luceAdesso = () => Math.round(eNotte() ? (scena.luceNotte ?? 50) : (scena.luceGiorno ?? 70));
function aggiornaFinestre(){
  const s = $('#s-finestre'); if (!s.dataset.fatto) return;
  s.querySelectorAll('[data-fai="ora"]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.v === scena.ora)));
  s.querySelectorAll('[data-fai="meteo"]').forEach(b => b.setAttribute('aria-pressed', String(scena.meteoVero ? b.dataset.v === 'vero' : b.dataset.v === scena.meteo)));
  { const nf = $('#notaFuori'), m = scena.meteoVero ? meteoFuori(scena.meteoDove) : null;
    if (nf){ nf.hidden = !scena.meteoVero; nf.textContent = !scena.meteoVero ? '' : m ? `Fuori adesso (${(scena.meteoDove || METEO_DOVE_PRED).nome}): ${NOME_TEMPO[m.meteo]}, ${Math.round(m.gradi)}°, vento ${m.kmh} km/h · aggiornato alle ${new Date(m.quando).toTimeString().slice(0, 5)}` : 'Chiedo il tempo di fuori…'; } }
  { const pI = libreria.find(x => x.id === scena.paesaggio), sl = $('#sezLuci'), lu = scena.luci || {};
    if (sl) sl.hidden = !haInterruttori(pI);
    s.querySelectorAll('[data-fai="luceTaverna"]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.v === 'scuri' ? !!scena.scuri : lu[b.dataset.v] !== 0))); }
  const vv = ventoVicino(scena.vento);
  s.querySelectorAll('[data-fai="vento"]').forEach(b => b.setAttribute('aria-pressed', String((b.dataset.v === '' ? null : +b.dataset.v) === vv)));
  disegnaStrip(); disegnaScene();
  $('#rigaIntensita').hidden = scena.meteo === 'sereno'; $('#pannelloTempo').hidden = scena.meteo === 'sereno';
  /* 9/11: l'intensità segue la scena anche quando la cambia un altro telefono o la riprendo dagli schermi */
  mostraIntensita();
  /* 9/11: le stelle cadenti si vedono solo di notte e a cielo sgombro, gli uccelli di notte dormono: il pulsante lo dice */
  const notte = eNotte(), coperto = ['nebbia', 'pioggia', 'temporale', 'neve'].includes(scena.meteo);
  const pn = s.querySelector('[data-fai="effetto"][data-v="nebbia"]');
  if (pn){ pn.setAttribute('aria-pressed', String(!!scena.nebbiaSale)); const t = pn.querySelector('span:last-child'); if (t) t.textContent = scena.nebbiaSale ? 'Fai scendere la nebbia' : 'Nebbia che sale'; pn.title = t ? t.textContent : ''; }
  s.querySelectorAll('[data-fai="effetto"]').forEach(b => b.classList.toggle('fuori-ora', b.dataset.v === 'meteora' ? !notte || coperto : b.dataset.v === 'stormo' ? notte : false));
  const rl = $('#luceOra'); if (rl && document.activeElement !== rl){ rl.value = luceAdesso(); riempi(rl); const o = $('#luceOra-o'); if (o) o.textContent = luceAdesso() + '%'; }
  tastiAudio();
  const p = libreria.find(x => x.id === scena.paesaggio);
  $('#nomeInOnda').textContent = p ? p.nome : scena.yt ? 'Video di YouTube' : scena.immagini ? (libreriaStato === 'ok' && scena.paesaggio ? 'Paesaggio eliminato: scegline un altro' : 'Paesaggio') : 'Nessun paesaggio';
  $('#sottoInOnda').textContent = [NOME_ORA[scena.ora], (METEO.find(m => m[0] === scena.meteo) || [,,''])[2].toLowerCase() + (scena.meteoVero ? ' (fuori)' : '')].filter(Boolean).join(' · ');
}

/* ═══════════ PAESAGGI: libreria, foto dal web, YouTube ══════════════════ */
let libreria = [], libreriaStato = 'da caricare', vistaPaesaggi = 'miei', filtroTesto = '', risultatiWeb = [], cercaWebTesto = '', cercaWebStato = '';
/* la profondità si calcola da sola, in sottofondo, per ogni paesaggio che non ce l'ha:
   uno alla volta, solo quando non c'è un altro lavoro in corso, una prova sola per sessione */
const provatiProfondita = new Set();
let profonditaInCorso = false;
async function profonditaInSottofondo(){
  if (profonditaInCorso) return;
  profonditaInCorso = true;
  try {
    for (;;){
      if (lavoro && !lavoro.finito){ setTimeout(() => { profonditaInCorso = false; profonditaInSottofondo(); }, 15000); return; }
      const p = libreria.find(x => !x.yt && x.immagini.giorno && !x.immagini.profondita && !provatiProfondita.has(x.id));
      if (!p) break;
      provatiProfondita.add(p.id);
      try {
        const foto = await (await fetch(p.immagini.giorno)).blob();
        const png = await calcolaProfondita(foto);
        p.immagini.profondita = await caricaProfondita(casa, p, png);
        aggiornaInLibreria(p);
        if (foglioAperto === p.id) apriPaesaggio(p);
      } catch(e) { console.warn('profondità non calcolata per', p.nome, e); }
    }
  } finally { profonditaInCorso = false; }
}

/* ⚠ 15/11 (Maurizio rimette il giorno della taverna dall'app e sul TV torna il video con il tremolio): l'app aveva
   letto la libreria prima che il cucitore finisse la vista del TV, e mandava agli schermi l'indirizzo del video vecchio
   (stesso nome, versione vecchia: il browser lo ridava dalla sua memoria). Ora, quando si torna all'app (o ogni 5
   minuti mentre è aperta) la libreria si rilegge; se i file del paesaggio in onda sono cambiati, gli schermi ricevono
   la scena con quelli nuovi. */
let libreriaLetta = 0;
async function rileggiLibreria(){
  if (document.hidden || !libreriaLetta || Date.now() - libreriaLetta < 60000 || libreriaStato === 'carico') return;
  const prima = scena.paesaggio ? JSON.stringify([scena.immagini, scena.animati]) : '';
  await caricaLibreria();
  if (!scena.paesaggio || !prima) return;
  const p = libreria.find(x => x.id === scena.paesaggio); if (!p) return;
  const nuova = scenaDi(p);
  if (JSON.stringify([nuova.immagini, nuova.animati]) !== prima){ scena.immagini = nuova.immagini; scena.animati = nuova.animati; mandaScena(); }
}
document.addEventListener('visibilitychange', () => { rileggiLibreria().catch(() => {}); });
setInterval(() => { rileggiLibreria().catch(() => {}); }, 5 * 60e3);
async function caricaLibreria(){
  if (!casa && !CASA_PRIVATA){ libreriaStato = 'Collega il telefono alla tua stanza (Impostazioni → Stanza e schermi) per vedere i tuoi paesaggi.'; if (scheda === 'paesaggi') disegnaPaesaggi(); return; }
  libreriaStato = 'carico';
  try { libreria = await leggiLibreria(casa); libreriaStato = 'ok'; libreriaLetta = Date.now(); setTimeout(profonditaInSottofondo, 1500); setTimeout(richiestaInRete, 2500); }
  catch(e) { libreriaStato = e.message; }
  if (scheda === 'paesaggi') disegnaPaesaggi(); if (scheda === 'finestre') aggiornaFinestre();
}
/* 5/11 · la data in cui è stato creato (l'id è l'istante di creazione in base 36): distingue i doppioni con lo stesso nome */
const dataPaesaggio = p => { const t = p.creato || parseInt(p.id, 36); if (!t || t < 1.6e12 || t > 2.2e12) return '';
  return new Date(t).toLocaleDateString('it-IT', {day:'numeric', month:'short'}) + ' ' + new Date(t).toLocaleTimeString('it-IT', {hour:'2-digit', minute:'2-digit'}); };
const cartaPaesaggio = p => {
  const inOnda = scena.paesaggio === p.id;
  const img = p.yt ? `https://i.ytimg.com/vi/${encodeURIComponent(p.yt)}/hqdefault.jpg` : miniDi(p.immagini, 'giorno');
  const pos = p.fuoco ? `object-position:${Math.round(p.fuoco.x * 100)}% 50%` : '';
  const segni = [p.yt ? icona('scena', 12) : '', p.immagini['est-giorno'] ? icona('tv', 12) : '', Object.keys(p.animati).length ? icona('anima', 12) : '', ['alba','tramonto','notte'].every(o => p.immagini[o]) ? icona('luna', 12) : ''].join('');
  return `<button class="carta" data-fai="apri" data-v="${p.id}" aria-pressed="${inOnda}">
    <img loading="lazy" alt="" src="${esc(img)}" style="${pos}">${inOnda ? '<span class="inonda"><i></i>IN ONDA</span>' : ''}
    <span class="su"><b>${esc(p.nome)}</b><small>${segni}${esc(dataPaesaggio(p) || TIPI[p.tipo] || '')}</small></span></button>`;
};
function disegnaPaesaggi(){
  if (libreriaStato === 'da caricare') caricaLibreria();
  const s = $('#s-paesaggi');
  const indietro = `<button class="btn piccolo" data-fai="apriScheda" data-v="finestre" style="margin-bottom:12px">${icona('indietro', 16)}Illusionist</button>`;
  let corpo = '';
  if (vistaPaesaggi === 'miei'){
    const elenco = filtraLibreria(libreria, filtroTesto, null);
    corpo = `<div class="riga-cerca"><div class="cerca">${icona('lente', 18)}<input id="cercaMiei" type="search" placeholder="Cerca…" value="${esc(filtroTesto)}" autocomplete="off"></div>
        <button class="btn oro" data-fai="aggiungiPaesaggio">${icona('piu', 18)}Nuovo</button></div>
      <div class="griglia" style="margin-top:14px">${libreriaStato === 'carico' && !libreria.length ? '<p class="vuoto">Carico la libreria…</p>'
        : libreriaStato !== 'ok' && libreriaStato !== 'carico' ? `<p class="vuoto">${esc(libreriaStato)}</p>`
        : elenco.length ? elenco.map(cartaPaesaggio).join('') : `<p class="vuoto">${libreria.length ? 'Nessun paesaggio con queste parole.' : 'Ancora nessun paesaggio: tocca «Aggiungi».'}</p>`}</div>`;
  } else if (vistaPaesaggi === 'web'){
    corpo = indietro + `<form id="formWeb" class="cerca">${icona('lente', 18)}<input id="cercaWeb" type="search" placeholder="Cerca foto vere: castello medievale, colline toscane…" value="${esc(cercaWebTesto)}" autocomplete="off"></form>
      <p class="nota">Foto libere da Wikimedia Commons${imp.chiavi.pexels ? ' e Pexels' : ''}. Le verticali vengono prima.</p>
      <div class="griglia" style="margin-top:12px">${cercaWebStato === 'cerco' ? '<p class="vuoto">Cerco…</p>' : cercaWebStato && cercaWebStato !== 'ok' ? `<p class="vuoto">${esc(cercaWebStato)}</p>`
        : risultatiWeb.map((f, i) => `<button class="carta" data-fai="apriWeb" data-v="${i}"><img loading="lazy" alt="" src="${esc(f.miniatura)}"><span class="su"><b>${esc(f.titolo.slice(0, 40))}</b><small>${esc(f.fonte)}${f.verticale ? '' : ' · orizzontale'}</small></span></button>`).join('')}</div>`;
  } else {
    corpo = indietro + `<div class="pannello">
      <label class="campo"><span>Link di YouTube</span><input id="ytLink" inputmode="url" placeholder="https://www.youtube.com/watch?v=…" autocomplete="off"></label>
      <label class="campo"><span>Nome</span><input id="ytNome" maxlength="40" placeholder="Es. Foresta sotto la pioggia"></label>
      <button class="btn oro piena" data-fai="salvaYT">${icona('piu', 18)}Aggiungi alla libreria</button>
      <p class="nota">Il video gira muto e in loop; pioggia, lampi e nebbia ci vanno sopra. Su YouTube cerca «window view 4K».</p></div>`;
  }
  s.innerHTML = testa('quadro', 'Paesaggi', vistaPaesaggi === 'web' ? 'Una foto vera dal web' : vistaPaesaggi === 'yt' ? 'Un video di YouTube' : 'Tocca per mostrarlo') + corpo;
  const cm = $('#cercaMiei');
  if (cm){ cm.oninput = () => { filtroTesto = cm.value; const g = s.querySelector('.griglia'); const el = filtraLibreria(libreria, filtroTesto, null);
    g.innerHTML = el.length ? el.map(cartaPaesaggio).join('') : '<p class="vuoto">Nessun paesaggio con queste parole.</p>'; }; }
  const fw = $('#formWeb');
  if (fw) fw.onsubmit = async e => { e.preventDefault(); cercaWebTesto = $('#cercaWeb').value.trim(); if (!cercaWebTesto) return; $('#cercaWeb').blur();
    cercaWebStato = 'cerco'; disegnaPaesaggi();
    try { risultatiWeb = await cercaFoto(cercaWebTesto, imp.chiavi.pexels); cercaWebStato = risultatiWeb.length ? 'ok' : 'Nessuna foto trovata: prova altre parole.'; }
    catch(e2) { cercaWebStato = e2.message; }
    disegnaPaesaggi(); };
  aggiornaSpia();
}
function apriAggiungiPaesaggio(){
  const riga = (fai, ic, t, sotto) => `<button class="scelta riga" data-fai="${fai}">${icona(ic, 22)}<span><b>${t}</b><small>${sotto}</small></span></button>`;
  apriFoglio(`<h3 class="foglio-titolo">Nuovo paesaggio</h3><div class="scelte">
    ${riga('vaiCrea', 'scintilla', 'Dipinto dall\'AI', 'Lo descrivi, lo dipinge con le luci del giorno e la vista per il TV')}
    ${riga('aggiungiWebVai', 'mondo', 'Foto vera dal web', 'Da Wikimedia Commons' + (imp.chiavi.pexels ? ' e Pexels' : ''))}
    ${riga('aggiungiYTVai', 'scena', 'Video di YouTube', 'Un video in loop, muto')}</div>`);
  foglioAperto = 'aggiungi-paesaggio';
}

/* che cosa manca a un paesaggio per essere completo come uno appena creato */
const cieliMancanti = p => imp.cielo === false ? [] : ['giorno','alba','tramonto','notte'].filter(o => p.immagini[o] && !p.immagini['cielo-' + o]);
function cosaManca(p){
  if (p.yt || !p.immagini.giorno) return [];
  const m = ['alba','tramonto','notte'].filter(o => !p.immagini[o]);
  if (!p.immagini['est-giorno']) m.push('tv');
  if (cieliMancanti(p).length) m.push('cielo');   /* 8/11: anche quando manca il cielo di una luce sola (di notte le nuvole erano ferme) */
  if (!p.immagini.comignoli || (p.immagini['est-giorno'] && !p.immagini['est-comignoli'])) m.push('fumo');
  /* 4/11 (Maurizio: «bisogna avere anche sul TV le animazioni come sulle finestrelle»): se le finestrelle sono
     animate, anche il TV */
  /* 4/11: se il paesaggio è animato, lo sono tutte le luci, finestrelle e TV («devo avere animazioni sui 4 momenti»).
     Contano anche le luci e la vista TV che Completa sta per fare */
  if (MODELLI_VIDEO.length && animiDaFare(p, m)) m.push('anim');   /* 10/11: ogni paesaggio è animato, tutte le luci */
  return m;
}
function animiDaFare(p, manca = cosaManca(p)){
  let n = 0;
  for (const ora of oreDaAnimare(p)){
    if ((p.immagini[ora] || manca.includes(ora)) && !p.animati[ora]) n++;
    const est = p.immagini['est-' + ora] || (manca.includes('tv') && (ora === 'giorno' || p.immagini[ora] || manca.includes(ora)));
    if (est && !p.animati['est-' + ora]) n++;
  }
  return n;
}
function costoCompleta(manca, p = null){
  const m = Ai.modello(imp.modello), c = m.costo[imp.qualita] || m.costo.alta, nLuci = manca.filter(o => NOME_ORA[o]).length;
  const mv = MODELLI_VIDEO.find(x => x.id === imp.video.modello) || MODELLI_VIDEO[0];
  return c * 1.15 * nLuci + (manca.includes('tv') ? c * 1.3 * (1 + 3 * 1.15) : 0) + (manca.includes('cielo') ? c * Math.max(1, p ? cieliMancanti(p).length : 4) : 0) + (manca.includes('fumo') ? .01 : 0) + (manca.includes('anim') && mv && p ? mv.euroSecondo * secondiGiro() * animiDaFare(p, manca.filter(x => x !== 'anim')) : 0);
}
/* Completa: le luci, la profondità, la vista per il TV, il cielo, il fumo e le animazioni che mancano */
async function completaPaesaggio(p, desc = ''){
  const m = Ai.modello(imp.modello);
  await conLavoro('completa', async L => {
    L.p = p; L.anteprime.giorno = {url:p.immagini.giorno};
    const manca = cosaManca(p), luci = ['alba','tramonto','notte'].filter(o => manca.includes(o));
    const foto = await (await fetch(p.immagini.giorno)).blob(), mis = await misuraDi(foto);
    /* come quando si crea: con la vista per il TV, all'alba il sole si vede solo nel TV (mai due soli) */
    if (luci.length){ await faiLuci(p, foto, luci, m.fornitore === 'openai' ? mis.openai : mis.largo ? 'tv' : null, {conTv: true}); aggiornaInLibreria(p); }
    if (!p.immagini.profondita){ await faiProfondita(p, foto); aggiornaInLibreria(p); }
    if (manca.includes('tv')){ try { await faiVistaEst(p, foto, desc, luci.includes('alba')); aggiornaInLibreria(p); } catch(e) { passo('est-giorno', 'errore', 'TV · vista verso est: ' + e.message); segnala(e); } }
    if (manca.includes('cielo')){ await faiCieli(p, true); aggiornaInLibreria(p); }
    if (manca.includes('fumo')){
      if (!p.immagini.comignoli){ await faiComignoli(p, foto); aggiornaInLibreria(p); }
      if (p.immagini['est-giorno'] && !p.immagini['est-comignoli']){ await faiComignoli(p, await (await fetch(p.immagini['est-giorno'])).blob(), true); aggiornaInLibreria(p); }
    }
    if (manca.includes('anim')) await animaTutto(p, animMancanti(p));
  });
}
/* 8/11 · «Migliora con l'AI»: quanto costa e che cosa fa (con stretta = il panorama va rifatto largo per le finestrelle) */
function costoMigliora(p, stretta){
  const manca = cosaManca(p);
  if (!stretta) return costoCompleta(manca, p);
  const mv = MODELLI_VIDEO.find(x => x.id === imp.video.modello) || MODELLI_VIDEO[0];
  /* le finestrelle, rifatte larghe, più quelle del TV che mancano */
  const nTv = p.immagini['est-giorno'] ? ['giorno','alba','tramonto','notte'].filter(o => p.immagini['est-' + o] && !p.animati['est-' + o]).length : 0;
  const video = MODELLI_VIDEO.length ? mv.euroSecondo * secondiGiro() * (4 + nTv) : 0;
  return costoRifaiLargo(p) + video + costoCompleta(manca.filter(x => !['anim','cielo','fumo'].includes(x)), p);
}
function cosaFaMigliora(p, stretta){
  const v = [];
  if (stretta) v.push('l\'immagine rifatta più larga per le due finestrelle (con luci, fumo e cielo)');
  for (const o of cosaManca(p)) if (!(stretta && ['cielo','fumo'].includes(o))) v.push(NOME_MANCA[o]);
  if (stretta && !v.some(x => /animazion/.test(x))) v.push('le animazioni delle finestrelle');
  return v.length ? 'Aggiunge da sé: ' + v.join(', ') + '.' : '';
}
const NOME_MANCA = {alba:'l\'alba', tramonto:'il tramonto', notte:'la notte', tv:'la vista per il TV', cielo:'il cielo che scorre', anim:'le animazioni che mancano', fumo:'il fumo dai comignoli'};

/* il dettaglio di un paesaggio */
function apriPaesaggio(p){
  foglioAperto = p.id;
  const ora = ['giorno','alba','tramonto','notte'];
  const manca = cosaManca(p);
  const fx = p.fuoco ? p.fuoco.x : .5;
  const img = p.yt ? `https://i.ytimg.com/vi/${encodeURIComponent(p.yt)}/hqdefault.jpg` : miniDi(p.immagini, 'giorno');
  const elencoManca = manca.map(o => NOME_MANCA[o]);
  apriFoglio(`
    <div class="dettaglio">
      <div class="grande"><img id="dettImg" alt="" src="${esc(img)}" style="object-position:${Math.round(fx * 100)}% 50%"></div>
      <div class="info">
        <h3>${esc(p.nome)}</h3>
        <p class="nota" style="margin:0">${esc(TIPI[p.tipo] || '')}${Object.keys(p.animati).length ? ' · animato' : ''}${dataPaesaggio(p) ? ' · creato il ' + esc(dataPaesaggio(p)) : ''}</p>
        ${p.yt ? '' : `<div class="luci">${ora.map(o => p.immagini[o] ? `<button data-fai="vediLuce" data-v="${o}" aria-pressed="${o === 'giorno'}"><img alt="" src="${esc(miniDi(p.immagini, o))}" style="object-position:${Math.round(fx * 100)}% 50%"><span>${NOME_ORA[o].toUpperCase()}</span></button>` : `<span class="manca" title="manca">${icona(o === 'notte' ? 'luna' : o === 'giorno' ? 'sole' : o, 16)}</span>`).join('')}</div>`}
        ${p.immagini['est-giorno'] ? `<button class="tv-mini" data-fai="vediLuce" data-v="est-giorno"><img alt="" src="${esc(miniDi(p.immagini, 'est-giorno'))}"><span>${icona('tv', 13)}TV</span></button>` : ''}
      </div>
    </div>
    <button class="btn oro piena" style="margin-top:14px" data-fai="mostra" data-v="${p.id}">${icona('play', 18)}Mostra alle finestre</button>
    ${''/* 10/11 (Maurizio: «togliamo il tasto completa»): i paesaggi nuovi nascono completi; i tre vecchi li completa
         Claude da lontano (aggiornaVecchi, sotto) */}
    <details class="gruppo" style="margin-top:12px"><summary>${icona('manopole', 18)}<span>Altro</span></summary><div class="dentro-gruppo">
      ${p.yt ? '' : `${cursore('inquadra', 'mirino', 'Inquadratura', 0, 100, Math.round(fx * 100), fx === .5 ? 'centro' : Math.round(fx * 100) + '%')}
        <p class="nota" style="margin:0 0 10px">Quale parte dell'immagine si vede nel foro, se è più larga.</p>
        <label class="campo"><span>Che cosa si vede nel TV (facoltativo)</span><input id="tvDesc" placeholder="Vuoto: lo sceglie l'AI"></label>`}
      <div class="azioni">
        ${p.yt || !MODELLI_VIDEO.length ? '' : `<button class="btn" data-fai="anima" data-v="${p.id}">${icona('anima', 18)}Animazioni</button>`}
        ${p.yt || !p.immagini['est-giorno'] ? '' : `<button class="btn" data-fai="vistaTv" data-v="${p.id}">${icona('tv', 18)}Rifai la vista del TV</button>`}
        ${p.yt || manca.includes('cielo') ? '' : `<button class="btn" data-fai="cieli" data-v="${p.id}">${icona('nuvola', 18)}Rifai il cielo</button>`}
        ${p.yt ? '' : `<button class="btn" data-fai="fumo" data-v="${p.id}">${icona('fiamma', 18)}Dove sale il fumo</button>`}
        <button class="btn" data-fai="modifica" data-v="${p.id}">${icona('matita', 18)}Rinomina</button>
      </div>
      <button class="btn pericolo piena" style="margin-top:12px" data-fai="elimina" data-v="${p.id}">${icona('cestino', 18)}Elimina questo paesaggio</button></div></details>
    <div id="lavoroFoglio"></div>`, el => {
      let tFuoco = null;
      if (!p.yt && p.immagini.giorno){ const prova = new Image(); prova.onload = () => { const stretta = prova.naturalWidth / prova.naturalHeight < 1.2;
        if (stretta && foglioAperto === p.id){ const b = $('#migliora'), n = $('#miglioraNota');
          if (b){ b.hidden = false; b.dataset.stretta = '1'; b.innerHTML = icona('scintilla', 18) + "Completa con l'AI · ≈ " + euro(costoMigliora(p, true)); }
          if (n){ n.hidden = false; n.textContent = cosaFaMigliora(p, true); } } }; prova.src = p.immagini.giorno; }
      legaCursore('inquadra', (v, o) => {
        o.textContent = v === 50 ? 'centro' : v + '%';
        el.querySelectorAll('.grande img, .luci img').forEach(i => i.style.objectPosition = v + '% 50%');
        p.fuoco = {x: v / 100};
        if (scena.paesaggio === p.id) cambia({fuoco: p.fuoco}, false);
        clearTimeout(tFuoco); tFuoco = setTimeout(() => rinominaPaesaggio(casa, p, p.nome, p.parole, p.fuoco).then(() => { if (scheda === 'paesaggi') disegnaPaesaggi(); }).catch(e => avviso(e.message, true)), 1600);
      });
    });
}

let editorFumo = null;
function disegnaEditorFumo(){
  const E = editorFumo; if (!E) return;
  const est = E.vista === 'est', img = E.p.immagini[est ? 'est-giorno' : 'giorno'], punti = E.punti[E.vista] || [];
  apriFoglio(`
    <h3 style="font:500 16px var(--display);letter-spacing:.12em;text-transform:uppercase;margin:4px 0 4px">Fumo dai comignoli</h3>
    <p class="nota" style="margin-top:0">Il fumo lo disegnano le finestre, dal vivo: sale dritto con la calma e si piega col vento. Tocca l'immagine per aggiungere un comignolo (sulla cima), tocca un punto per toglierlo.</p>
    ${E.p.immagini['est-giorno'] ? `<div class="segmenti" style="margin-bottom:10px"><button data-fai="fumoVista" data-v="nord" aria-pressed="${!est}">Finestrelle</button><button data-fai="fumoVista" data-v="est" aria-pressed="${est}">TV</button></div>` : ''}
    <div id="fumoImg" style="position:relative;border-radius:12px;overflow:hidden;touch-action:manipulation;${est ? '' : 'max-width:60%;margin:0 auto'}">
      <img alt="" src="${esc(img)}" style="display:block;width:100%">
      ${punti.map((q, i) => `<i data-i="${i}" style="position:absolute;left:${q.x * 100}%;top:${q.y * 100}%;width:22px;height:22px;margin:-11px 0 0 -11px;border-radius:50%;border:2px solid #fff;background:rgba(212,175,55,.65);box-shadow:0 0 0 2px rgba(0,0,0,.45)"></i>`).join('')}
    </div>
    <p class="nota">${punti.length ? punti.length + (punti.length === 1 ? ' comignolo' : ' comignoli') : (E.punti[E.vista] ? 'Nessun comignolo: niente fumo in questa vista.' : 'Non ancora cercati.')}</p>
    <div class="azioni"><button class="btn" id="fumoTrova" data-fai="fumoTrova">${icona('scintilla', 18)}Trova con l'AI · ≈ ${euro(.01)}</button>
      <button class="btn oro" data-fai="fumoSalva" ${Object.keys(E.cambiati).length ? '' : 'disabled'}>${icona('spunta', 18)}Salva</button></div>`, el => {
    const box = el.querySelector('#fumoImg');
    box.onclick = ev => {
      const r = box.getBoundingClientRect(), t = ev.target.closest('i[data-i]');
      const prima = E.punti[E.vista] || [], lista = E.punti[E.vista] = prima.slice(); lista.fuochi = prima.fuochi;   /* 9/11: i fuochi lontani restano */
      if (t) lista.splice(+t.dataset.i, 1);
      else if (lista.length < 6) lista.push({x: (ev.clientX - r.left) / r.width, y: (ev.clientY - r.top) / r.height, w: est ? .04 : .06});
      else { avviso('Al massimo 6 comignoli per vista.', true); return; }
      E.cambiati[E.vista] = true; disegnaEditorFumo();
    };
  });
  foglioAperto = E.p.id;
}
function mostraPaesaggio(p){
  const prima = scena.paesaggio;
  /* 4/12: si passa alla taverna deserta: le sue luci partono come quelle vere della stanza (non il contrario) */
  const lv = prima !== p.id && haInterruttori(p) ? LuciVere.gruppi() : null;
  cambia(Object.assign(scenaDi(p), {acceso:true}, lv ? {luci: lv} : {}));
  if (prima !== p.id){ ambienteSegue(); musicaSegue(); }
  avviso('In onda: ' + p.nome);
  if (scheda === 'paesaggi') disegnaPaesaggi();
}

/* foto dal web: dettaglio e aggiunta */
function apriWeb(f){
  apriFoglio(`
    <div class="dettaglio"><div class="grande"><img alt="" src="${esc(f.miniatura)}"></div>
      <div class="info"><h3>${esc(f.titolo.slice(0, 60))}</h3>
        <p class="nota" style="margin:0">${esc(f.fonte)} · ${f.w}×${f.h}${f.verticale ? '' : ' · orizzontale: la finestra ne mostra una striscia'}</p>
        <p class="credito">${esc(f.autore || '')}${f.licenza ? ' · ' + esc(f.licenza) : ''}</p>
        <label class="campo"><span>Nome</span><input id="webNome" maxlength="40" value="${esc(f.titolo.slice(0, 40))}"></label>
        <label class="campo"><span>Parole chiave</span><input id="webParole" value="${esc(paroleChiave(cercaWebTesto, f.titolo).join(', '))}"></label>
      </div></div>
    <button class="btn oro piena" style="margin-top:12px" data-fai="aggiungiWeb">${icona('importa', 18)}Aggiungi alla libreria</button>
    <p class="nota">La salvo nel deposito della stanza e calcolo la sua profondità sul telefono (la prima volta scarica il modello, ~25 MB). Le altre luci del giorno le puoi poi creare con l'AI.</p>
    <div id="lavoroFoglio"></div>`);
  foglioAperto = f;
}

/* ═══════════ CREA: paesaggi dipinti con l'AI ═════════════════════════════ */
const STILI = [
  {id:'painterly', nome:'Pittorico', nota:'Realismo cinematografico. Il più vicino a una finestra vera.',
   tela:'radial-gradient(60% 50% at 70% 30%,#ffd98a 0,#e8a04a 25%,transparent 60%),linear-gradient(180deg,#5d7fb0 0,#d89a5e 55%,#3c4a2a 56%,#1f2a17 100%)',
   prefisso:'Cinematic painterly fantasy art, photorealistic detail, warm palette with golden hour lighting, dramatic atmosphere, hyperrealistic textures, oil-painted highlights'},
  {id:'classic_oil', nome:'Olio classico', nota:'Pennellate visibili, ambra e oro. Si vede che è un dipinto.',
   tela:'repeating-linear-gradient(115deg,rgba(255,255,255,.05) 0 3px,transparent 3px 7px),linear-gradient(180deg,#8a6a3a 0,#e0b060 45%,#5a3d1e 58%,#2a1c0e 100%)',
   prefisso:'Classic oil painting on canvas, visible impasto brushstrokes, rich amber and gold palette, romantic landscape composition, evocative of Frank Frazetta and Caspar David Friedrich'},
  {id:'inked', nome:'A china', nota:'Xilografia gotica con accenti rossi. Per le serate a tema.',
   tela:'radial-gradient(18% 14% at 72% 30%,#b3261e 0,#b3261e 60%,transparent 62%),repeating-linear-gradient(45deg,#1a1a1a 0 1.5px,#e9e2d0 1.5px 4px)',
   prefisso:'Dark ink illustration in the style of woodcut engraving, dense crosshatching, monochrome with red accents, gothic etched line art, evocative of Berserk and Gustave Doré'},
  /* 13/11 · stili nuovi da provare con le bozze (Maurizio: «lo stile non mi piace, possiamo prima decidere lo stile visivo?»):
     le prime bozze della taverna erano scure, fangose, marroni. Tutti chiedono un'immagine luminosa e leggibile. */
  {id:'foto', nome:'Fotografia', nota:'Come una foto vera: il più credibile dietro una finestra.',
   tela:'linear-gradient(180deg,#9fb6c9 0,#d8c8a8 50%,#6b5a42 51%,#3a3024 100%)',
   prefisso:'Photorealistic photograph taken on a full-frame camera with a 35mm lens, natural available light, true-to-life colours, realistic materials and skin, deep focus, as if photographed inside a real, carefully reconstructed historical building, bright and clearly exposed'},
  {id:'fiammingo', nome:'Pittura fiamminga', nota:'Come i quadri olandesi del Seicento: luce morbida dalle finestre, dettaglio fine.',
   tela:'radial-gradient(40% 50% at 25% 35%,#f3e2b8 0,transparent 70%),linear-gradient(180deg,#4a3a28 0,#8a6a44 50%,#2e2418 100%)',
   prefisso:'Dutch Golden Age genre painting in the manner of Pieter de Hooch, Jan Steen and Adriaen van Ostade: luminous soft daylight from the windows, clear and readable interior, warm earthy palette with clean colours, fine realistic detail, calm natural realism, oil on canvas with smooth brushwork'},
  {id:'film', nome:'Film in costume', nota:'Come un fotogramma di un grande film storico, luce naturale.',
   tela:'linear-gradient(180deg,#2f3d46 0,#b88a52 48%,#5a4430 52%,#1f1a14 100%)',
   prefisso:'Still frame from a big-budget historical film, cinematic but bright and naturally exposed, realistic set dressing, practical light from fire and windows mixed with soft daylight, natural colour grading, sharp focus, no heavy darkness and no crushed blacks'},
  /* 13/11 sera · Maurizio, con quattro immagini di esempio: «proverei con taverne più scure, vedi questo stile, reso un po'
     più realistico» — interni raccolti a lume di candela, ombre profonde, bagliori ambra, oggetti nitidi */
  {id:'lume', nome:'Lume di candela', nota:'Buio e raccolto, candele e camino, ombre profonde: realistico.',
   tela:'radial-gradient(30% 30% at 35% 45%,#ffcf7a 0,#c8742a 35%,transparent 70%),linear-gradient(180deg,#1a120c 0,#2e2016 60%,#0e0a07 100%)',
   /* 13/11 notte · «si vede che è finto… aumentiamo dettagli, realismo, ombre, luci»: non più «render» ma una foto vera */
   prefisso:'An unretouched night photograph of a real, centuries-old medieval interior, shot on location with a full-frame camera and a 24 mm lens at f/2.8, ISO 3200, lit only by real flames (candles, wall torches, the hearth): dark and intimate, warm amber light with a fast natural falloff, deep true shadows that fall to near black in the corners, a soft glow around each flame and faint wood smoke in the air; every surface is a real, aged material in sharp fine detail: rough hand-cut stone with chipped edges and crumbling recessed mortar, lime plaster with hairline cracks, stains and soot, old wood with deep grain, scratches, worn edges and wax drips, dented pewter; nothing looks modelled, rendered or new: not CGI, not a 3D render, not a video game, no perfectly straight edges, no repeated textures, no plastic or uniform surfaces'},
  {id:'fiaba', nome:'Illustrazione fantasy', nota:'Calda, colorata e accogliente: si vede che è un\'illustrazione.',
   tela:'radial-gradient(50% 50% at 50% 40%,#ffd27a 0,#e07a3a 45%,transparent 70%),linear-gradient(180deg,#3a5a8a 0,#7a4a8a 100%)',
   prefisso:'Warm and cosy high-end fantasy illustration, like premium storybook or video game concept art: rich saturated colours, crisp clean shapes and detail, bright and inviting light, cheerful atmosphere'}
];
/* [nome, vista nord (le finestrelle), vista est (il TV): un altro soggetto della stessa terra] */
const IDEE = [
  ['Valle col castello', 'Una valle verde con un castello medievale su una collina, un fiume che serpeggia, colline e boschi fino all\'orizzonte', 'Un villaggio di case di pietra lungo lo stesso fiume, con un mulino ad acqua e un ponte di pietra ad arco'],
  ['Campagna romana', 'Campagna laziale con i resti di un acquedotto romano, pini marittimi, pecore lontane, colli all\'orizzonte', 'Le rovine di una villa romana tra gli ulivi, colonne spezzate e un piccolo tempio su un poggio'],
  ['Borgo sul lago', 'Un borgo medievale di pietra sulla riva di un lago tra le montagne, tetti di coppi, un campanile, fumo dai camini', 'Un castello su un isolotto dello stesso lago, legato alla riva da un lungo ponte di legno, barche di pescatori'],
  ['Foresta antica', 'Una foresta di querce e faggi secolari, un ruscello tra le rocce, luce che filtra tra i rami', 'Una radura nella stessa foresta con un antico cerchio di pietre e una cascata che scende da una rupe muschiosa'],
  ['Scogliera sul mare', 'Una costa rocciosa sul mare aperto, una torre di avvistamento sul promontorio, onde che si infrangono', 'Un porto di pescatori nella baia vicina, case di pietra, barche a vela latina e un faro sul molo'],
  ['Montagne innevate', 'Picchi innevati sopra una valle alpina, un villaggio di legno con il fumo dai camini, abeti', 'Un monastero arroccato su una rupe sopra la stessa valle, un ghiacciaio e un sentiero che sale tra gli abeti'],
  ['Abbazia nella nebbia', 'Un\'abbazia romanica su un colle, cipressi, colline che sfumano nella nebbia del mattino', 'Un borgo fortificato su un colle vicino, con le mura, una porta e una torre, vigneti sui pendii'],
  ['Città dalle torri', 'Una città medievale con molte torri di pietra su una collina, campagna coltivata intorno, strade bianche', 'Un castello con un lago ai suoi piedi e un mulino a vento sulla collina, campi di grano']
];
const LUCI = {
  giorno:'Time of day: clear daytime, soft natural daylight from a high sun.',
  alba:'Change only the time of day to dawn: the sun just rising at the horizon, warm pink and orange light, long soft shadows, light mist in the valleys.',
  tramonto:'Change only the time of day to sunset: low golden-orange sun near the horizon, warm glowing sky, long shadows, deepening blue on the opposite side.',
  notte:'Change only the time of day to night: a clear night lit by moonlight, deep blue tones, stars visible, very dark but readable shapes; if there are buildings, a few windows glow with warm candlelight.'
};
const ELEMENTI = [['nuvole','nuvola','Nuvole','clouds slowly drifting across the sky'], ['alberi','albero','Alberi','tree leaves and branches swaying softly in a light breeze'],
  ['acqua','onda','Acqua','the river and water flowing and glittering naturally'],
];
/* ⚠ 5/11 · il fumo non si chiede più all'AI (Maurizio: ok): lo disegna la finestra dai comignoli, mai in loop e
   piegato dal vento; nel video l'AI lo faceva uscire anche dal campanile e al giro saltava */
/* ⚠ 30/10: nebbia e uccelli non si chiedono più all'AI. Nel video la nebbia nasce a metà e al giro sparisce,
   e gli uccelli compaiono in mezzo al cielo dal nulla (Maurizio: «compaiono e scompaiono dal nulla»).
   Li disegna la finestra: gli uccelli entrano da un bordo ed escono dall'altro, la nebbia è quella del meteo. */
const ELEMENTI_FINESTRA = 'Uccelli e nebbia li disegna la finestra (gli uccelli col bel tempo, la nebbia dal meteo): così non compaiono e spariscono a ogni giro.';
function promptBase(descrizione, stile){
  const s = STILI.find(x => x.id === stile) || STILI[0];
  return `${s.prefisso}.
A very tall and narrow vertical view (portrait format, 2 wide by 5 high, like a slit window) of the landscape seen from a high window of a medieval house, looking out at: ${descrizione}.
The picture IS the view itself: no window frame, no walls, no curtains, no sill, nothing of the room in the foreground.
Compose for this narrow vertical frame: the main subject is fully visible and centered in the width, never cut by the left or right edge; a generous sky in the upper part, the landscape descending toward the viewer in the lower part; natural eye-level perspective, believable scale and deep atmospheric distance with several layers (near, middle, far).
No people in the foreground, no text, no signature, no watermark, no border, no vignette.
${LUCI.giorno}`;
}
/* 4/11 · IL TRUCCO DELLA PROSPETTIVA (Maurizio, bozza C): con due finestrelle la vista nord è un panorama largo 16:9,
   alto quanto lo schermo; ogni finestrella ne mostra una striscia, la sinistra a sinistra dell'elemento cardine, la destra
   a destra. Per questo l'elemento sta esattamente al centro ed è piccolo (un decimo della larghezza: davanti a una
   finestrella entra quasi intero, dal centro della stanza resta nascosto), e intorno c'è paesaggio bello da solo */
function promptLargo(descrizione, stile){
  const s = STILI.find(x => x.id === stile) || STILI[0];
  return `${s.prefisso}.
One wide panoramic landscape picture (16:9) of the land seen from a high window of a medieval house, looking out at: ${descrizione}.
The picture IS the view itself: no window frame, no walls, no curtains, no sill, nothing of the room in the foreground.
Composition: the main subject stands EXACTLY at the horizontal centre of the picture, compact and fairly small, about one tenth of the picture width, fully visible and seen from a distance. On both sides of it the land continues for a long way: hills, fields, woods, a river, roads, farmhouses, distant villages, rich and interesting to look at on its own, but with no other dominant landmark. A generous sky in the upper part, the land descending toward the viewer in the lower part; natural eye-level perspective, the horizon level, believable scale and deep atmospheric distance with several layers (near, middle, far).
No people in the foreground, no text, no signature, no watermark, no border, no vignette.
${LUCI.giorno}`;
}
const largoPerLeFinestrelle = () => assettoOPredefinito().n === 2;
/* 5/11 · RIFAI LARGO (Maurizio: «rifai per tutti i paesaggi», da zero). I paesaggi fatti prima del trucco hanno la vista
   nord stretta (2:5): si ridipinge il panorama largo guardando quello vecchio (stesso posto, stesso stile, stessi
   colori), col soggetto più piccolo ed esattamente al centro. Poi le altre luci, la profondità, il fumo e il cielo
   che scorre; le animazioni delle finestrelle si tolgono (erano dell'immagine vecchia). Il TV non si tocca. */
function promptRifaiLargo(p){
  const parole = (Array.isArray(p.parole) ? p.parole : []).filter(x => !/^fx\d+$/.test(x));
  return promptLargo(p.nome + (parole.length ? ' (' + parole.join(', ') + ')' : ''), p.tipo)
    + '\nThe attached picture shows this same place in a narrow vertical frame: use it only as a reference for the place, the main subject, the painting style and the colours, and repaint it as this wide panorama, with the main subject smaller and exactly at the horizontal centre.';
}
const costoRifaiLargo = p => { const m = Ai.modello(imp.modello), c = m.costo[imp.qualita] || m.costo.alta, nLuci = ['alba','tramonto','notte'].filter(o => p.immagini[o]).length;
  return c * (1 + 1.15 * nLuci) + (p.immagini['cielo-giorno'] ? c * (1 + nLuci) : 0) + .01; };
async function rifaiLargo(p){
  const m = Ai.modello(imp.modello);
  if (!imp.chiavi[m.fornitore]){ avviso('Serve la chiave ' + (m.fornitore === 'google' ? 'Google' : 'OpenAI') + ' nelle Impostazioni → AI e chiavi.', true); return; }
  await conLavoro('largo', async L => {
    L.p = p; L.anteprime.giorno = {url:p.immagini.giorno};
    passo('giorno', 'ora', 'Finestrelle · panorama largo: lo dipingo con ' + m.nome + '…');
    const ref = await (await fetch(p.immagini.giorno)).blob();
    const r = await Ai.modifica({modello:imp.modello, chiavi:imp.chiavi, qualita:imp.qualita, prompt:promptRifaiLargo(p), foto:ref, misura:'tv',
      bozza: b64 => { L.anteprime.giorno = {url:'data:image/png;base64,' + b64, bozza:true}; disegnaLavoro(); }});
    const jpg = await inJpeg(b64aBlob(r.b64, r.mime));
    /* le animazioni delle finestrelle erano dell'immagine stretta: via (quelle del TV restano) */
    const vecchi = p.file.filter(n => /_(?:anim|fermo|maschera)-(?:giorno|alba|tramonto|notte)(?:-originale)?\.\w+$/.test(n));
    try { await togliFile(casa, p, vecchi); } catch(e) { passo('via', 'errore', 'Animazioni vecchie non tolte: ' + e.message); }
    for (const k of Object.keys(p.animati)) if (!k.startsWith('est-')) delete p.animati[k];
    for (const k of Object.keys(p.immagini)) if (/^(?:fermo|maschera)-/.test(k)) delete p.immagini[k];
    p.immagini.giorno = await caricaLuce(casa, p, 'giorno', jpg);
    L.anteprime.giorno = {url:p.immagini.giorno}; passo('giorno', 'fatto', 'Finestrelle · panorama largo');
    /* ⚠ 11/11: il panorama largo ha il soggetto al centro; l'inquadratura scelta per l'immagine stretta (la Valle aveva
       «fx0», tutta a sinistra) non vale più: le due finestrelle guardavano il bordo sinistro e il castello non si vedeva */
    if (p.fuoco){ try { await rinominaPaesaggio(casa, p, p.nome, p.parole, null); } catch(e) { passo('fuoco', 'errore', 'Inquadratura non rimessa al centro: ' + e.message); } }
    /* ⚠ 10/11 (Maurizio: «se si interrompe a metà?»): le luci, la profondità e i comignoli dell'immagine stretta non
       valgono più per quella larga: si tolgono subito, PRIMA di rifarli. Se il lavoro si ferma a metà (crediti finiti,
       telefono spento) quello che manca risulta mancante davvero e la volta dopo si rifà; prima restavano quelli
       stretti, mescolati con il giorno largo, e nessuno li avrebbe più rifatti */
    const oreLarghe = ['alba','tramonto','notte'].filter(o => p.immagini[o]);
    const stretti = p.file.filter(n => /_(?:(?:mini-)?(?:alba|tramonto|notte)|profondita|comignoli)\.(?:jpg|png|json)$/.test(n));
    try { await togliFile(casa, p, stretti); for (const k of [...oreLarghe, ...oreLarghe.map(o => 'mini-' + o), 'profondita', 'comignoli']) delete p.immagini[k]; }
    catch(e) { passo('via2', 'errore', 'Immagini strette non tolte: ' + e.message); }
    aggiornaInLibreria(p);
    await faiLuci(p, jpg, oreLarghe, 'tv', {conTv: true}); aggiornaInLibreria(p);
    await faiProfondita(p, jpg); aggiornaInLibreria(p);
    await faiComignoli(p, jpg); aggiornaInLibreria(p);
    if (p.immagini['cielo-giorno'] && imp.cielo !== false){ await faiCieli(p); aggiornaInLibreria(p); }
  });
}
/* ⚠ 30/10 · DUE VISTE (Maurizio, 29/10: finestrelle verso nord, TV verso est, due soggetti diversi; «mai due soli né
   due lune: al massimo compaiono in una sola delle due viste»). Quando il paesaggio ha anche la vista per il TV, il sole
   sta dove starebbe davvero: all'alba sorge a est (nel TV; a nord se ne vede solo il chiarore, da destra), al tramonto
   cala a ovest (alle spalle del TV e a sinistra delle finestrelle: nessuna delle due lo vede); la luna resta a nord. */
const LUCI_NORD_TV = {
  alba:'Change only the time of day to dawn: the sun is rising out of frame to the right (east), so the sun disc itself is NOT visible; warm pink and orange light comes from the right, long soft shadows, light mist in the valleys.',
  tramonto:'Change only the time of day to sunset: the sun is setting out of frame to the left (west), so the sun disc itself is NOT visible; warm golden-orange light from the left, glowing sky on the left side, deepening blue on the right.'
};
const LUCI_EST = {
  giorno:'Clear daytime, soft natural daylight; the sun disc is not visible in this view.',
  alba:'Change only the time of day to dawn: the sun just rising at the horizon, slightly off-centre, warm pink and orange light, long soft shadows toward the viewer, light mist in the valleys.',
  albaSenzaSole:'Change only the time of day to dawn: a warm pink and orange glow at the horizon, long soft shadows, light mist in the valleys; the sun disc itself is not visible.',
  tramonto:'Change only the time of day to sunset: the sun is setting behind the viewer (west), so no sun disc is visible; the land and the buildings glow warm orange-pink in the last light, long shadows stretch away from the viewer toward the horizon, the sky above the horizon is pink and violet.',
  notte:'Change only the time of day to night: a clear night with soft moonlight coming from the left, but no moon disc visible in this view; deep blue tones, stars visible, very dark but readable shapes; if there are buildings, a few windows glow with warm candlelight.'
};
const promptLuce = (ora, conTv = false) => `Same exact view and composition as the input image: every hill, building, tree and river stays in the same place, same framing, same style. ${(conTv && LUCI_NORD_TV[ora]) || LUCI[ora]} Do not add a window frame, text or borders.`;
const promptLuceEst = (ora, conSole) => `Same exact view and composition as the input image: every hill, building, tree and river stays in the same place, same wide framing, same style. ${LUCI_EST[ora === 'alba' && !conSole ? 'albaSenzaSole' : ora]} Do not add a window frame, text or borders.`;
const promptEst = desc => `The input image is the view from a high window of a medieval house looking NORTH. Paint the view from the same house looking EAST, 90 degrees to the right of it, as one wide landscape picture (16:9, like a large window).
It is the same land seen in another direction: same region, same kind of terrain, vegetation and architecture, same weather, same time of day, same painting style, palette and level of detail, and the horizon at the same height. The main subject of the input image is NOT in this view (it stays far to the left, out of frame).
The main subject of this view, fully visible and centered in the width: ${desc || 'a different landmark that belongs to this same land (for example a village, a bridge on a river, a monastery or a distant castle), chosen to complement the input view'}.
A generous sky in the upper part, the land descending toward the viewer in the lower part, natural eye-level perspective, deep atmospheric distance with several layers (near, middle, far).
The picture IS the view itself: no window frame, no walls, no curtains, nothing of the room. No people in the foreground, no text, no signature, no watermark, no border, no vignette.
${LUCI_EST.giorno}`;
/* ═══ 13/11 · GLI INTERNI (Maurizio: «una finestra e due finestrelle dentro una taverna, per dare impressione che sia un
   affaccio dentro la taverna medievale»). Le finestre della stanza medievale non danno fuori ma su una sala: si guarda
   giù da una finestrella alta nel muro della stanza accanto. Un paesaggio interno ha la parola «interno»: niente cielo
   che scorre, niente comignoli; luci della sala al posto della luce del sole (dalle finestrelle della taverna di giorno,
   candele e camino di notte); nel video si muovono fuoco, candele, fumo e appena le persone. La finestra spegne
   pioggia, neve, nebbia, uccelli, pipistrelli e lucciole (js/vista.js, finestra/index.html); Bard fa sentire la sala. */
const eInterno = p => !!p && Array.isArray(p.parole) && p.parole.includes('interno');
const LUCI_INTERNO = {
  giorno:'Time of day: daytime. Plenty of soft daylight enters through the leaded windows of the room in slanting beams with a little floating dust, filling the room with bright, clean light; the hearth fire burns and a few candles are lit; a warm, bright, readable interior.',
  alba:'Change only the light to early morning: pale blue and pink dawn light through the small windows, the hearth fire low with glowing embers, most candles out, cool quiet light; everything else identical.',
  tramonto:'Change only the light to sunset: warm orange sunbeams slant low through the small windows across the room, the hearth fire and the candles glowing; everything else identical.',
  notte:'Change only the light to night: the windows are dark blue, the room is lit only by the hearth fire, candles and iron lanterns, warm golden pools of light and deep soft shadows; everything else identical.'
};
/* 13/11 notte · la taverna a lume di candela (stile «lume», scelta la bozza 4A): la base è la sera, le altre ore
   cambiano solo la luce delle finestrelle e quanto è acceso; la sala resta raccolta e buia anche di giorno */
const LUCI_LUME = {
  giorno:'Change only the light to daytime: soft, cool daylight comes in through the small gothic windows, making pale shafts with a little floating dust and lighting the stones and the floor near the windows; the torches, the fire and the candles are still lit and keep their warm pools of light; the room stays dim, intimate and atmospheric, darker in the corners, but everything is readable; everything else identical.',
  alba:'Change only the light to early dawn: pale blue and pink light through the small gothic windows, the hearth fire low with glowing embers, the torches lit, only a few candles still burning, cool quiet shadows; everything else identical.',
  tramonto:'Change only the light to sunset: warm orange sunbeams slant low through the small gothic windows across the stones and the floor, mixing with the torches, the hearth and the candles; everything else identical.',
  notte:'Change only the light to deep night: the small windows are dark night blue, the room is lit only by the torches, the hearth fire and the candles, warm amber pools of light and deep soft shadows; everything else identical.'
};
/* 13/11 notte · un paesaggio fatto da una bozza in 4K: luci e TV con lo stesso modello, lo stesso livello, il 4K e lo stesso testo
   di realismo della bozza (creaCon vale solo mentre si crea) */
let creaCon = {};
const giroVideo = () => creaCon.giro || imp.video.giro || 10;
const pezziDi = g => g <= 10 ? 1 : g <= 20 ? 2 : g <= 30 ? 3 : 4;
const pezziVideo = () => pezziDi(giroVideo());
const secondiPezzo = () => Math.min(10, Math.round(giroVideo() / pezziVideo()));
const secondiGiro = () => secondiPezzo() * pezziVideo();
const opzImm = () => ({modello: creaCon.modello || imp.modello, chiavi: imp.chiavi, qualita: creaCon.qualita || imp.qualita, grande: !!creaCon.grande});
const latoImm = () => creaCon.grande ? 3840 : 2400;
const conInPiu = t => creaCon.inPiu ? t + '\n\n' + creaCon.inPiu : t;
/* vista: da dove si guarda (13/11, le tre proposte: dall'alto, all'altezza degli occhi, dalla galleria del primo piano) */
const VISTA_INTERNO = 'seen through a small window high in the wall of the room next door: the viewer looks into the room from above, slightly downward, as if peeking from an upper floor';
/* 13/11 sera · CONTINUITÀ CON LA STANZA (Maurizio: «se hai le foto della mia stanza, utilizziamole per dare un senso di
   continuità»). Le foto della stanza medievale vanno all'AI come riferimento, non come immagine da modificare: la sala
   dietro le finestre è costruita come la stanza da cui si guarda (stessi conci di pietra, stesse torce di ferro, lo
   stesso camino con la cappa e il trofeo), con la stessa luce calda. */
const PROMPT_STANZA = `The input image is ONLY A REFERENCE: three photos of the real room where the viewer is standing. Do NOT edit, copy or show this room, and do not reproduce its framing. Paint a completely NEW picture as described below: the room next door, seen through an opening in the wall the two rooms share.
It is part of the same old building, so it is built and furnished in the same way: the same warm sandstone ashlar blocks (same honey-beige colour, same block size, same rough chiselled texture and pale mortar joints), the same carved pale stone gothic tracery details, the same black wrought-iron torch sconces with flames, the same heavy dark carved wood; where there is a fireplace it has a tall plastered hood like in the photos, decorated with a wrought-iron heraldic trophy of a shield, crossed swords and halberds. Match the warm amber colour temperature of the photos.

`;
/* 13/11 sera · «ancora più simili, quindi più povere di elementi: armatura simile, torce a parete, stesse pietre, stesse
   travi»: la versione fedele, che copia lo stile della stanza e lascia la sala spoglia come lei */
const PROMPT_STANZA_FEDELE = PROMPT_STANZA + `Be very faithful to the photos, as if both rooms were built by the same hands at the same time: the walls are the same sandstone ashlar, the ceiling is plastered in a warm ochre earth colour with only a few dark wooden beams crossing it (no wooden plank ceiling), the light comes from the same black wrought-iron torch sconces fixed to the walls, here with real burning flames, the fireplace has the same cream plastered hood above stone jambs with carved corbels and the same kind of wrought-iron trophy (a shield with crossed halberds, swords and a helmet), the windows have the same pale stone gothic tracery, the chairs are the same dark carved high-backed gothic chairs.
Keep it SPARSE like the photos: mostly bare stone walls, only a few pieces of furniture and a few objects, empty floor space, no clutter, no hanging hams or herbs, no shelves crowded with jugs, no piles of barrels.

`;
/* o: {luce (al posto della luce del giorno), persone ('' = nessuno), lati (com'è la sala ai lati del centro)} */
function promptInterno(descrizione, centro, stile, vista, o = {}){
  const s = STILI.find(x => x.id === stile) || STILI[0];
  const persone = o.persone != null ? o.persone : 'A few patrons sit at the tables in the middle distance, seen small, calm, dressed in medieval clothes; nobody looks at the viewer, nobody stands close.';
  return `${s.prefisso}.
One wide picture (16:9) of the inside of ${descrizione}, ${vista || VISTA_INTERNO}.
The picture IS the view itself: no window frame, no wall edge, no curtains, no sill, nothing of the viewer's room in the foreground.
Composition: ${centro} stands EXACTLY at the horizontal centre of the picture, compact, about one tenth of the picture width, fully visible. On both sides the room continues${o.lati ? ': ' + o.lati : ' and is rich and interesting on its own: tables and benches, barrels, shelves with jugs and plates, hanging herbs and hams, iron candle chandeliers, rough stone walls and heavy dark wooden beams'}. Believable scale, natural perspective, depth with several layers (near, middle, far).
${persone || 'Nobody is in the room: the place is ready and waiting, candles lit, food and drinks on the tables.'}
${o.luce ? 'Dark and intimate but never muddy or grey: clean deep shadows and warm, saturated pools of light; everything the light touches is crisp and detailed.' : 'Well lit and clearly readable everywhere: bright, natural exposure, visible details also in the corners, no murky darkness, no heavy brown haze, no dark vignetting.'}
No text, no signs with letters, no signature, no watermark, no border, no vignette.
${o.luce || LUCI_INTERNO.giorno}`;
}
const promptEstInterno = (desc, vista, stessaLuce) => conInPiu(`The input image shows the inside of a room seen from a window in one of its walls. Paint the SAME room seen from another window in the next wall, 90 degrees to the right, from the same height, as one wide picture (16:9, like a large window).
It is the same room: same walls, beams, floor, furniture style, same people's clothing, same light and time of day, same painting style, palette and level of detail. What is at the centre of the input image is NOT in this view (it stays far to the left, out of frame).
The main element of this view, fully visible and centered in the width: ${desc || 'the great stone hearth with a roaring fire, with long tables and patrons in front of it'}.
${vista ? 'Viewpoint: ' + vista + '.' : 'The viewer looks into the room from above, slightly downward.'} A few patrons at the tables, calm, nobody looks at the viewer.
The picture IS the view itself: no window frame, no wall edge, no curtains, nothing of the viewer's room. No text, no signs with letters, no signature, no watermark, no border, no vignette.
${stessaLuce ? 'Exactly the same light and time of day as the input image, with the same photographic realism, sharpness and fine detail.' : LUCI_INTERNO.giorno}`);
const promptLuceInterno = (ora, p) => conInPiu(`Same exact room, view and composition as the input image: every wall, beam, table, bench, barrel, object and person stays in the same place, same framing, same style${p && p.tipo === 'lume' ? ', same photographic realism, sharpness and fine detail' : ''}. ${(p && p.tipo === 'lume' ? LUCI_LUME : LUCI_INTERNO)[ora]} Do not add a window frame, text or borders.`);
/* 13/11 notte · più movimento («più animazioni possibili»), e diverso in ogni pezzo del giro lungo: tutti partono e
   finiscono sull'immagine, quindi chi si muove torna sempre nella posa di partenza */
const MOSSE_INTERNO = [
  'whoever is in the room keeps doing exactly what they are doing in the image, with natural small movements: someone eating takes a bite and chews, someone drinking lifts the mug and drinks, someone talking gestures while the others listen and nod, someone asleep breathes slowly and shifts a little, someone working keeps working',
  'whoever is in the room keeps doing what they are doing in the image, with slightly different gestures: a laugh, a nod, a hand on the table, a glance towards the fire, a sip from the mug; someone asleep sighs and settles again',
  'whoever is in the room keeps doing what they are doing in the image: someone pours from a jug, someone leans in to say something, someone turns their head for a moment and back; someone asleep stays asleep, breathing slowly',
  'a quieter moment: whoever is in the room keeps doing what they are doing in the image with calm, slow movements; someone asleep stays asleep, breathing slowly'
];
/* 16/11 · LE MOSSE SU MISURA. Le quattro qui sopra sono scritte per una sala con gli avventori (chi mangia, chi beve, chi ride)
   e il testo dice «no animals»: all'alba della taverna nuova ci sono solo la cuoca che impasta e il gatto, e ogni ora ha la
   sua storia (l'oste che asciuga i boccali, l'arrosto che gira, l'avventore che russa). Una richiesta di Claude può portare
   le mosse scritte per quella scena, pezzo per pezzo: d.mosse = {'est-alba': ['pezzo 1…', 'pezzo 2…'], 'notte': […]}.
   Senza mosse il testo resta, lettera per lettera, quello di prima */
/* 16/11 · «due»: il pezzo va da una posa all'altra (Image1 → Image2, le tappe dell'animazione lunga); senza, il testo resta quello di prima */
const promptAnimaInterno = (sec, ora, k = 0, mie = null, due = false, stessa = false) => { const su = Array.isArray(mie) && mie.length ? String(mie[k % mie.length]).trim() : '';
  return `[# Sources <FIRST_FRAME>@Image1 <LAST_FRAME>@Image${due ? 2 : 1}] A single continuous, unbroken shot of about ${sec} seconds, no scene cuts, of exactly this room, like real footage filmed on location. Locked-off static camera on a tripod: the camera does not move at all (no pan, no tilt, no zoom, no dolly, no shake). Lively but natural real-time motion everywhere it can be: the fire in the hearth flickers and dances, logs glow and crackle with sparks rising into the hood; every torch flame and every candle flame flickers on its own rhythm, and their warm light flickers softly on the stones, the beams, the faces and the tables; thin wisps of smoke curl up from the fire and the torches, dust motes drift slowly in the light${ora === 'giorno' || ora === 'tramonto' || ora === 'alba' ? ' of the windows' : ''}. ${su ? 'Who is in the room and what they do: ' + su : 'The people stay at their places and move naturally (if nobody is in the room, only the flames, the smoke and the light move): ' + MOSSE_INTERNO[k % MOSSE_INTERNO.length] + '; they breathe, blink and shift slightly.'} ${due && stessa ? 'The clip starts exactly on the first image and ends exactly on the second image, which is the same picture: the person keeps moving naturally during the clip and at the end is back exactly in that same pose, in a continuous, unhurried way, with no sudden jump at the end.' : due ? 'The clip starts exactly on the first image and ends exactly on the second image: the person goes from the first pose to the second one in a natural, continuous, unhurried way, with no sudden jump at the end.' : 'At the end of the clip everyone is back exactly in the pose of the first frame.'} Walls, beams, tables, benches, barrels and every object stay perfectly still and identical in every frame, with no shimmering. Nobody walks in or out, ${due && !stessa ? '' : 'nobody stands up, '}no new people, ${su ? 'no new animals' : 'no animals'}, no light change, same framing, light and colors as the image${due ? 's' : ''} for the whole clip. No text, no dialogue, no music. ${due ? 'Use the first image as the first frame and the second image as the last frame.' : 'Use this image as the first frame and the last frame.'}`; };

/* ⚠ 30/10 · CIELO CHE SCORRE. Maurizio: «le nuvole quando reinizia il loop si spostano pesantemente».
   Nuvole che vanno sempre da una parte non possono stare in un video breve che gira (alla fine sono altrove).
   Per questo il cielo è un'immagine panoramica a parte, che si ripete senza cuciture e la finestra fa scorrere
   all'infinito dietro torri e colline (anche da una trifora all'altra). Niente sole né luna: scorrerebbero. */
const promptCielo = `Paint ONLY the sky of this image, as one very wide panoramic strip of sky. Same painting style, same light, same colors and the same kind of clouds as the sky in the image. No ground, no hills, no mountains, no buildings, no trees, no horizon line, no sun, no moon, no stars, no birds, no text, no frame, no border. Clouds spread across the whole width, varied in size and shape, with open sky between them. The bottom of the strip is the pale, hazy sky just above the horizon, the same color as the image right above the hills; the top is the deeper color of the top of the image's sky. Even lighting across the whole width, so the strip can repeat side by side.`;
/* 11/11 · i video del tramonto venivano quasi fermi (3–5 volte meno movimento del giorno, Maurizio: «facciamolo»): con la
   luce bassa l'AI teneva tutto immobile. Al tramonto si chiede esplicitamente una brezza della sera ben visibile */
const ANIMA_ORA = {tramonto: ' It is a breezy evening: the motion must stay clearly visible for the whole clip, as lively as in full daylight, even in the low warm light. Tree crowns, branches, bushes and tall grass sway continuously in a steady breeze and their leaves flutter; the water ripples and the reflections of the sunset sky shimmer and glitter on it.'};
const promptAnima = (el, sec, ora) => `[# Sources <FIRST_FRAME>@Image1 <LAST_FRAME>@Image1] A single continuous, unbroken shot of about ${sec} seconds, no scene cuts, of exactly this landscape. Locked-off static camera on a tripod: the camera does not move at all (no pan, no tilt, no zoom, no dolly, no shake). Gentle, natural, real-time motion only: ${el.map(e => (ELEMENTI.find(x => x[0] === e) || [])[3]).filter(Boolean).join('; ')}.${ANIMA_ORA[ora] || ''} Buildings, towers, rocks, mountains, fields and the ground stay perfectly still and identical in every frame, with no shimmering. Everything that moves keeps the same slow speed and direction for the whole clip. No birds, no smoke from chimneys, towers or anywhere, no mist or fog appearing, growing or fading, no new clouds popping in, no light change. Same framing, light and colors as the image for the whole clip. No people, no animals, no text, no dialogue, no music. Use this image as the first frame and the last frame.`;

/* un lavoro lungo alla volta (creare, animare, aggiungere luci): i passi si vedono dove serve */
let lavoro = null;
function passo(id, cls, testo){
  if (!lavoro) return;
  const p = lavoro.passi.find(x => x.id === id);
  if (p){ p.cls = cls; p.testo = testo; } else lavoro.passi.push({id, cls, testo});
  disegnaLavoro();
  /* 22/11 · sulla Ally ogni passo va subito in rete (al più ogni 3 s): il telefono lo mostra mentre lavora */
  if (LAVORATORE && !passo._t){ passo._t = setTimeout(() => { passo._t = null; rapportoLavoro(); }, 3000); }
}
function disegnaLavoro(){
  const posti = [$('#lavoroCrea'), $('#lavoroFoglio')].filter(Boolean);
  /* ⚠ 10/11 (Maurizio: «ho cliccato su anima i video ma non si capisce se è partito… rischio di cliccare più volte»):
     appena parte, una fascia ben visibile dice che sta lavorando e che cosa, il pulsante che l'ha avviato si spegne e
     dice «In corso…», e la pagina scorre fin lì */
  const ora = lavoro && lavoro.passi.filter(p => p.cls === 'ora').pop();
  const html = !lavoro ? '' : `
    ${!lavoro.finito ? `<div class="in-corso">${icona('ricarica', 20)}<span><b>Sto lavorando</b><small>${esc(ora ? ora.testo : 'Parto…')}<br>Non chiudere l'app e non premere di nuovo: ti dico io quando ho finito.</small></span></div>`
      : lavoro.fatto && !lavoro.errore ? `<div class="in-corso fatto">${icona('spunta', 20)}<span><b>Finito</b></span></div>` : ''}
    ${lavoro.errore ? `<div class="errore-box">${esc(lavoro.errore)}</div>` : ''}
    ${problema && lavoro.finito ? '<div class="problema"></div>' : ''}
    <ul class="passi">${lavoro.passi.map(p => `<li class="${p.cls}">${icona(p.cls === 'fatto' ? 'spunta' : p.cls === 'errore' ? 'chiudi' : p.cls === 'ora' ? 'ricarica' : 'orologio', 16)}<span>${esc(p.testo)}</span></li>`).join('')}</ul>
    ${lavoro.av != null ? `<div class="barra-av"><i style="width:${Math.round(lavoro.av)}%"></i></div>` : ''}
    ${Object.keys(lavoro.anteprime).length ? `<div class="anteprime">${['giorno','alba','tramonto','notte'].filter(o => lavoro.anteprime[o]).map(o => `<figure><img alt="" src="${esc(lavoro.anteprime[o].url)}" style="opacity:${lavoro.anteprime[o].bozza ? .55 : 1}"><figcaption>${NOME_ORA[o]}</figcaption></figure>`).join('')}</div>` : ''}
    ${['giorno','alba','tramonto','notte'].some(o => lavoro.anteprime['est-' + o]) ? `<div class="anteprime tv">${['giorno','alba','tramonto','notte'].filter(o => lavoro.anteprime['est-' + o]).map(o => `<figure><img alt="" src="${esc(lavoro.anteprime['est-' + o].url)}" style="opacity:${lavoro.anteprime['est-' + o].bozza ? .55 : 1}"><figcaption>TV · ${NOME_ORA[o]}</figcaption></figure>`).join('')}</div>` : ''}
    ${lavoro.fatto && lavoro.p ? `<div class="azioni"><button class="btn oro" data-fai="mostra" data-v="${lavoro.p.id}">${icona('play', 18)}Mostra</button><button class="btn" data-fai="apri" data-v="${lavoro.p.id}">${icona('quadro', 18)}Apri</button></div>` : ''}`;
  posti.forEach(el => el.innerHTML = html);
  const occupato = !!(lavoro && !lavoro.finito);
  document.querySelectorAll('[data-fai="animaVia"],[data-fai="aggiornaVia"],[data-fai="crea"]').forEach(b => {
    if (occupato){ if (!b.dataset.testo) b.dataset.testo = b.innerHTML; b.disabled = true; b.innerHTML = icona('ricarica', 18) + 'In corso…'; }
    else if (b.dataset.testo){ b.innerHTML = b.dataset.testo; delete b.dataset.testo; b.disabled = false; if (b.id === 'animaVia') contaAnim(); }
  });
  if (problema) mostraProblema();
}
async function conLavoro(nome, fn){
  if (lavoro && !lavoro.finito){ avviso('C\'è già un lavoro in corso: aspetta che finisca.', true); return; }
  lavoro = {nome, passi:[], anteprime:{}, av:null, errore:null, fatto:false, finito:false, p:null, inizio: Date.now(),
    chiave: richiestaUltima ? richiestaUltima.chiave : null, titolo: richiestaUltima ? richiestaUltima.titolo || null : null};   /* 2/12: la richiesta di questo lavoro (non quella arrivata dopo) */
  disegnaLavoro();
  { const el = $('#lavoroFoglio') || $('#lavoroCrea'); if (el) setTimeout(() => el.scrollIntoView({behavior: 'smooth', block: 'center'}), 50); }
  let blocco = null; try { blocco = await navigator.wakeLock?.request('screen'); } catch(e) {}
  try { await fn(lavoro); lavoro.fatto = true; }
  catch(e) { lavoro.errore = e.message; segnala(e); }
  finally { lavoro.finito = true; lavoro.fine = Date.now(); lavoro.av = null; try { blocco && blocco.release(); } catch(e) {} disegnaLavoro(); rapportoLavoro(); setTimeout(profonditaInSottofondo, 3000); }
}
const misuraDi = async blob => { const b = await createImageBitmap(blob), largo = b.width / b.height > 1.2;
  return {w:b.width, h:b.height, largo, openai: largo ? 'tv' : Math.abs(b.width / b.height - .4) < .03 ? '832x2080' : '1024x1536'}; };

/* le altre luci: della vista nord (le finestrelle) o, con o.est, della vista est (il TV) */
async function faiLuci(p, foto, ore, misura, o = {}){
  let reti = 0;
  const pre = o.est ? 'est-' : '', eti = ora => (o.est ? 'TV · ' : '') + NOME_ORA[ora][0].toUpperCase() + NOME_ORA[ora].slice(1);
  for (const ora of ore){
    const k = pre + ora;
    passo(k, 'ora', eti(ora) + ': stessa vista, altra luce…');
    try {
      const r = await Ai.modifica({...opzImm(), prompt: eInterno(p) ? promptLuceInterno(ora, p) : o.est ? promptLuceEst(ora, o.conSole) : promptLuce(ora, o.conTv), foto, misura: o.est ? 'tv' : misura,
        bozza: b64 => { lavoro.anteprime[k] = {url:'data:image/png;base64,' + b64, bozza:true}; disegnaLavoro(); }});
      const jpg = await inJpeg(b64aBlob(r.b64, r.mime), latoImm());
      p.immagini[k] = o.est ? await caricaEst(casa, p, ora, jpg) : await caricaLuce(casa, p, ora, jpg);
      risolto(Ai.modello(opzImm().modello).fornitore === 'google' ? 'Google' : 'OpenAI');
      lavoro.anteprime[k] = {url:p.immagini[k]}; passo(k, 'fatto', eti(ora));
    } catch(e) {
      if (e.tipo === 'rete'){
        lavoro.errore = e.message; reti++;
        passo(k, 'errore', eti(ora) + ': connessione interrotta');
        if (reti >= 2){ ore.slice(ore.indexOf(ora) + 1).forEach(o2 => passo(pre + o2, '', eti(o2) + ': non provata')); break; }   /* la rete non regge: inutile insistere */
        continue;
      }
      passo(k, 'errore', eti(ora) + ': ' + e.message);
      if (e.tipo === 'credito' || e.tipo === 'chiave'){                 /* inutile provare le altre: si fermano qui */
        ore.slice(ore.indexOf(ora) + 1).forEach(o2 => passo(pre + o2, '', eti(o2) + ': non provata'));
        segnala(e); break;
      }
    }
  }
}
/* il cielo panoramico: uno per ogni luce che il paesaggio ha, dipinto guardando il cielo di quella luce,
   poi cucito ai lati (gli ultimi due decimi sfumano nei primi) perché ripetendosi non si veda la giunta */
async function cucitoAiLati(blob){
  const b = await createImageBitmap(blob), W = b.width, H = b.height, o = Math.round(W * .22), L = W - o;
  const c = document.createElement('canvas'); c.width = L; c.height = H; const x = c.getContext('2d');
  x.drawImage(b, 0, 0, L, H, 0, 0, L, H);                                   /* la parte centrale così com'è */
  const t = document.createElement('canvas'); t.width = o; t.height = H; const tx = t.getContext('2d');
  tx.drawImage(b, L, 0, o, H, 0, 0, o, H);                                  /* la coda… */
  const g = tx.createLinearGradient(0, 0, o, 0); g.addColorStop(0, 'rgba(0,0,0,1)'); g.addColorStop(1, 'rgba(0,0,0,0)');
  tx.globalCompositeOperation = 'destination-in'; tx.fillStyle = g; tx.fillRect(0, 0, o, H);
  x.drawImage(t, 0, 0);                                                      /* …sfuma nell'inizio */
  return await new Promise(r => c.toBlob(r, 'image/jpeg', .9));
}
async function faiCieli(p, soloMancanti = false){
  const ore = soloMancanti ? cieliMancanti(p) : ['giorno','alba','tramonto','notte'].filter(o => p.immagini[o]);
  for (const ora of ore){
    const k = 'cielo-' + ora, nomeOra = NOME_ORA[ora][0].toUpperCase() + NOME_ORA[ora].slice(1);
    passo(k, 'ora', `Cielo che scorre · ${nomeOra.toLowerCase()}: lo dipingo largo…`);
    try {
      const foto = await (await fetch(p.immagini[ora])).blob();
      const r = await Ai.modifica({modello:imp.modello, chiavi:imp.chiavi, qualita:imp.qualita, prompt:promptCielo, foto, misura:'orizzontale',
        bozza: b64 => { lavoro.anteprime[k] = {url:'data:image/png;base64,' + b64, bozza:true}; disegnaLavoro(); }});
      const jpg = await cucitoAiLati(b64aBlob(r.b64, r.mime));
      p.immagini[k] = await caricaCielo(casa, p, ora, jpg);
      lavoro.anteprime[k] = {url:p.immagini[k]}; passo(k, 'fatto', 'Cielo che scorre · ' + nomeOra.toLowerCase());
    } catch(e) {
      passo(k, 'errore', 'Cielo · ' + NOME_ORA[ora] + ': ' + e.message);
      if (e.tipo === 'credito' || e.tipo === 'chiave'){ segnala(e); break; }
    }
  }
}
async function faiProfondita(p, foto, est = false){
  const k = est ? 'est-prof' : 'prof', eti = est ? 'TV · profondità' : 'Profondità';
  passo(k, 'ora', eti + ': la calcolo sul telefono…');
  try {
    const png = await calcolaProfondita(foto, pc => passo(k, 'ora', eti + ': scarico il modello ' + pc + '%'));
    if (est) p.immagini['est-profondita'] = await caricaEst(casa, p, 'profondita', png);
    else p.immagini.profondita = await caricaProfondita(casa, p, png);
    passo(k, 'fatto', eti);
  } catch(e) { passo(k, 'errore', eti + ' non calcolata (la finestra fa da sé): ' + e.message); }
}
/* la vista per il TV (verso est): dipinta guardando quella nord, così è la stessa terra con la stessa luce e lo
   stesso stile; poi le stesse luci del giorno che ha la vista nord e la sua profondità. Il cielo che scorre è lo
   stesso delle finestrelle (è lo stesso cielo). Il mini PC la porta al 4K vero (pi/cuci-animazione.py) */
/* 13/11 · dalla bozza scelta all'immagine vera: stessa composizione, piena qualità */
/* 13/11 notte · «anche quella attuale la rifai, migliorandola»: la bozza scelta rifatta come foto, al livello più alto */
const PROMPT_RIFINISCI_FOTO = 'Recreate this exact photograph at the highest possible quality, as if it had been shot again from the same spot with a better camera and lens. Keep exactly the same composition, framing, viewpoint, room, furniture, objects and people (same faces, clothes, poses and places), the same lights and the same colours. Improve only the realism and the detail: every stone, crack, mortar joint, wood grain, plank, nail, fabric weave, hair, skin and drop of wax sharp and natural; the faces and hands of the patrons fully natural and correctly formed; the flames bright and alive with a soft glow; physically correct light from the flames, with soft shadows and contact shadows; the ochre plaster ceiling uneven and hand-made; the meeting of the stone walls and the ceiling built by hand and irregular, never a clean straight seam; deep clean blacks in the corners, without noise. No text, no signature, no border, no vignette.';
const PROMPT_RIFINISCI = 'Repaint this exact picture at full quality and full detail. Keep exactly the same composition, framing, viewpoint and layout: every wall, beam, object, piece of furniture and person stays in the same place with the same pose, same style, palette and light. Only improve the painting: sharper details, richer materials and textures, clean faces and hands, correct perspective. No text, no signature, no border, no vignette.';
async function faiVistaEst(p, fotoNord, descrizione, conSole, bozzaEst = null, oraBase = 'giorno', vista = null, estFinita = false){
  const k = 'est-' + oraBase;
  passo(k, 'ora', 'TV · vista verso est: ' + (estFinita && bozzaEst ? 'prendo la bozza scelta, già a piena qualità…' : bozzaEst ? 'rifinisco la bozza…' : 'la dipingo…'));
  const r = estFinita && bozzaEst ? null : await Ai.modifica({...opzImm(), prompt: bozzaEst ? PROMPT_RIFINISCI : eInterno(p) ? promptEstInterno(descrizione, vista, oraBase !== 'giorno' || p.tipo === 'lume') : promptEst(descrizione), foto: bozzaEst || fotoNord, misura:'tv',
    bozza: b64 => { lavoro.anteprime[k] = {url:'data:image/png;base64,' + b64, bozza:true}; disegnaLavoro(); }});
  const jpg = r ? await inJpeg(b64aBlob(r.b64, r.mime), latoImm()) : await inJpeg(bozzaEst, latoImm());
  p.immagini[k] = await caricaEst(casa, p, oraBase, jpg);
  lavoro.anteprime[k] = {url:p.immagini[k]}; passo(k, 'fatto', 'TV · vista verso est');
  aggiornaInLibreria(p);
  await faiLuci(p, jpg, ['giorno','alba','tramonto','notte'].filter(o => o !== oraBase && p.immagini[o]), null, {est:true, conSole});
  aggiornaInLibreria(p);
  await faiProfondita(p, jpg, true);
  if (!eInterno(p)) await faiComignoli(p, jpg, true);
  if (!eInterno(p)) await faiSuoni(p, jpg);
}
/* 4/11 · il fumo dei comignoli: l'AI guarda la luce del giorno e dice dove sale (js/ai.js trovaComignoli); il fumo
   lo disegna poi la finestra, dal vivo. Pochi centesimi; se non riesce il paesaggio va bene lo stesso */
async function faiComignoli(p, foto, est = false){
  const k = (est ? 'est-' : '') + 'fumo', eti = (est ? 'TV · ' : '') + 'Fumo dai comignoli';
  passo(k, 'ora', eti + ': cerco dove sale…');
  try {
    const punti = await Ai.trovaComignoli({chiavi: imp.chiavi, foto});
    p.immagini[(est ? 'est-' : '') + 'comignoli'] = await caricaComignoli(casa, p, est, punti) + '?v=' + Date.now().toString(36);
    passo(k, 'fatto', eti + ': ' + (punti.length ? punti.length + (punti.length === 1 ? ' comignolo' : ' comignoli') : 'nessuna casa da cui farlo salire'));
  } catch(e) { passo(k, 'errore', eti + ': ' + e.message); }
}
/* 5/12 · cosa si sente: l'AI guarda la vista del TV e dice cosa c'è vicino e cosa lontano (js/bard.js, bardProfilo) */
async function faiSuoni(p, foto){
  passo('suoni', 'ora', 'Suoni del paesaggio: guardo cosa c\'è vicino e cosa lontano…');
  try {
    const prof = await Ai.profiloSuoni({chiavi: imp.chiavi, foto});
    p.immagini.suoni = await caricaSuoni(casa, p, prof) + '?v=' + Date.now().toString(36);
    passo('suoni', 'fatto', 'Suoni del paesaggio: vicino ' + (prof.vicino || '—') + ' · lontano ' + (prof.lontano || '—'));
  } catch(e) { passo('suoni', 'errore', 'Suoni del paesaggio: ' + e.message); }
}
async function faiAnimazione(p, foto, ora, elementi, tv = false){
  const pre = tv ? 'est-' : '', eti = (tv ? 'TV · ' : '') + (ora !== 'giorno' ? NOME_ORA[ora][0].toUpperCase() + NOME_ORA[ora].slice(1) + ' · ' : ''), ka = pre + 'anim-' + ora, kf = pre + 'fermo-' + ora;
  const mv = (creaCon.video && MODELLI_VIDEO.find(m => m.id === creaCon.video)) || MODELLI_VIDEO.find(m => m.id === imp.video.modello) || MODELLI_VIDEO[0];
  passo(ka, 'ora', `${eti}Animazione con ${mv.nome}: in coda…`); lavoro.av = 0;
  /* la vista nord larga (il trucco della prospettiva) si anima intera, orizzontale come quella del TV */
  const largo = !tv && (await misuraDi(foto)).largo;
  /* ⚠ 16/11 · LE TAPPE (Maurizio: «più roba cuciamo e più si vedono i salti»; e il video, man mano che va avanti, perde
     dettaglio). Con le pose della richiesta ogni pezzo va da un'immagine dipinta in 4K a un'altra: immagine → posa 2 →
     posa 3 → immagine. Ogni giunta cade su un'immagine identica (niente pose «simili» da cercare) e nessun pezzo parte
     da un fotogramma sfocato. Il cucitore li mette in fila senza tagli (il segno «…-catena.png») */
  /* 16/11 · «base» fra le pose è l'immagine stessa: così i pezzi si fanno «a stella» attorno al dipinto (dipinto → dipinto,
     dipinto → sale, sale → dipinto, dipinto → pagnottina, pagnottina → dipinto) e gli schermi li possono alternare a caso */
  const tappe = Array.isArray(creaCon.pose && creaCon.pose[pre + ora]) && creaCon.pose[pre + ora].length ? [foto] : null;
  if (tappe){ const prese = {};
    for (const u of creaCon.pose[pre + ora]){ if (u === 'base'){ tappe.push(foto); continue; }
      if (!prese[u]){ let r; try { r = await fetch(u, {cache: 'no-store'}); } catch(e) { r = null; }
        if (!r || !r.ok) throw new Error('Non trovo una delle pose (' + (r ? r.status : 'rete') + ')'); prese[u] = await r.blob(); }
      tappe.push(prese[u]); }
    tappe.push(foto); }
  const n = tappe ? tappe.length - 1 : pezziVideo(), sec = tappe ? 10 : secondiPezzo(), pc = Array(n).fill(0);
  /* ⚠ 16/11 · UN PEZZO SOLO (Maurizio: «Ok» a rifare il solo pezzo 1 dell'alba, circa 1 $ invece di 5,20). soloPezzi
     {'est-alba': [1]}: si rifanno solo quei pezzi (contati da 1) e si mettono in «finestre/banco/pezzo-<chiave>-<n>.mp4»;
     il paesaggio non si tocca (video, fermo, segni restano): il video nuovo lo cuce Claude coi pezzi che ha */
  const solo = tappe && creaCon.soloPezzi && Array.isArray(creaCon.soloPezzi[pre + ora]) ? creaCon.soloPezzi[pre + ora].map(x => (x | 0) - 1).filter(k => k >= 0 && k < n) : null;
  const quali = solo && solo.length ? solo : [...Array(n).keys()], quanti = quali.length;
  /* 14/11 · se Google dice «troppe richieste insieme» si aspetta e si riprova solo quel pezzo (due animazioni su otto perse così) */
  let fallita = false;
  const unPezzo = async k => { for (let giro = 0; ; giro++){
    /* ⚠ 16/11 (alba della taverna): il pezzo dal dipinto al dipinto partiva con una sola immagine, e Google la fine non la
       vincola: la cuoca finiva più dritta, lontana dalla posa, e il cucitore doveva tagliarlo. Ora ogni pezzo a tappe ha la
       sua immagine di fine, anche quando è la stessa dell'inizio (se Google rifiuta due immagini uguali, si riprova con una) */
    const due = !!tappe, stessa = !!tappe && tappe[k] === tappe[k + 1];
    const mie = creaCon.mosse && creaCon.mosse[pre + ora];
    try { return await Ai.anima({chiave:imp.chiavi.google, modello:mv.id, foto: tappe ? tappe[k] : foto, fotoFine: due ? tappe[k + 1] : null, secondi: sec, fuoco:p.fuoco, tv: tv || largo,
      senzaFine: () => { unPezzo.senzaFine = true; },
      prompt: eInterno(p) ? promptAnimaInterno(sec, ora, k, mie, due, stessa) : promptAnima(elementi, sec, ora),
      promptSenzaFine: stessa && eInterno(p) ? promptAnimaInterno(sec, ora, k, mie, false) : null,
      progresso:(x, st) => { if (fallita) return; pc[k] = x; const m = pc.reduce((a, b) => a + b, 0) / quanti; lavoro.av = m;
        passo(ka, 'ora', `${eti}Animazione con ${mv.nome}${quanti > 1 ? ' (' + quanti + ' pezzi da ' + sec + ' s)' : solo ? ' (pezzo ' + (k + 1) + ', ' + sec + ' s)' : ''}: ${st === 'invio' ? 'la mando' : st === 'scarico' ? 'la scarico' : 'la sta girando'}… ${Math.round(m)}%`); }}); }
    catch(e) { if (e.tipo !== 'troppe' || giro >= 4) throw e;
      for (let s = 60 + 30 * giro; s > 0; s -= 5){ if (fallita) throw e; passo(ka, 'ora', eti + 'Animazione: Google chiede di rallentare, riprovo fra ' + s + ' s…'); await new Promise(ok => setTimeout(ok, 5000)); } } } };
  const pezzi = [];
  for (let j = 0; j < quanti && !fallita; j++){ const pr = unPezzo(quali[j]); pr.catch(() => { fallita = true; }); pezzi.push(pr); if (j < quanti - 1) await new Promise(ok => setTimeout(ok, 8000)); }   /* partenze sfalsate */
  await Promise.all(pezzi).then(v => v.forEach((x, i) => pezzi[i] = x));
  if (solo && solo.length){
    for (let j = 0; j < quanti; j++){
      const nome = 'pezzo-' + bardSlug(creaCon.chiave || 'animazione') + '-' + (quali[j] + 1) + '.mp4';
      const r = await fetch(SUPABASE_URL + '/storage/v1/object/dmaster-media/finestre/banco/' + nome, {method: 'POST',
        headers: {apikey: SUPABASE_CHIAVE_PUBBLICA, Authorization: 'Bearer ' + SUPABASE_CHIAVE_PUBBLICA, 'Content-Type': 'video/mp4', 'x-upsert': 'true'}, body: pezzi[j]});
      if (!r.ok) throw new Error('Pezzo non salvato (' + r.status + ')');
    }
    lavoro.av = null; passo(ka, 'fatto', eti + 'Rifatt' + (quanti > 1 ? 'i i pezzi ' : 'o il pezzo ') + quali.map(k => k + 1).join(', ') + ' (' + sec + ' s): Claude lo mette nel video');
    return;
  }
  const mp4 = pezzi[0];
  passo(ka, 'ora', eti + 'Animazione: la salvo…');
  /* prima i pezzi in più (…_anim-notte-pezzo2.mp4 …), poi il primo: quando il cucitore vede il video ci sono già tutti */
  /* fineVincolata: dalla 6.76 ogni pezzo a tappe ha la sua immagine di fine (il cucitore non deve cercare dove tagliarlo) */
  if (tappe) await carica(casa, p, pre + 'anim-' + ora + '-catena', new Blob([JSON.stringify({tappe: creaCon.pose[pre + ora], secondi: sec, fineVincolata: !unPezzo.senzaFine})], {type: 'image/png'}), 'png');
  for (let k = 1; k < n; k++) await carica(casa, p, pre + 'anim-' + ora + '-pezzo' + (k + 1), pezzi[k], 'mp4');
  p.animati[pre + ora] = tv ? await caricaEstAnimazione(casa, p, ora, mp4) : await caricaAnimazione(casa, p, ora, mp4);
  /* 11/11 · un video rifatto: via la copia «…-originale.mp4» di quello vecchio, che per il cucitore vuol dire «già cucito»
     (senza, il video nuovo restava com'era uscito dall'AI, col salto al giro) */
  { const vecchi = (p.file || []).filter(n => n.endsWith('_' + pre + 'anim-' + ora + '-originale.mp4') || (!tappe && n.endsWith('_' + pre + 'anim-' + ora + '-catena.png')));
    if (vecchi.length) try { await togliFile(casa, p, vecchi); } catch(e) { passo(ka, 'errore', eti + 'Animazione: la vecchia copia non si toglie, il cucitore non la rifarà (' + e.message + ')'); } }
  lavoro.av = null; passo(ka, 'fatto', eti + 'Animazione (' + (tappe ? n + ' pezzi da ' + sec + ' s a tappe, giro di ' + n * sec + ' s' : n > 1 ? n + ' pezzi da ' + sec + ' s, giro di ' + giroVideo() + ' s' : sec + ' s') + ', in loop)');
  /* subito: che cosa resta fermo e che cosa si muove (così le finestre non tremano mai); il video a piena
     qualità lo rifà poi il Raspberry, con calma */
  passo(kf, 'ora', eti + 'Animazione: separo quello che si muove da quello che sta fermo…');
  try {
    const r = await Fermo.analizza(mp4, pc => passo(kf, 'ora', `${eti}Animazione: separo quello che si muove da quello che sta fermo… ${Math.round(pc)}%`));
    p.immagini[pre + 'fermo-' + ora] = tv ? await caricaEstFermo(casa, p, ora, r.fermo) : await caricaFermo(casa, p, ora, r.fermo);
    p.immagini[pre + 'maschera-' + ora] = tv ? await caricaEstMaschera(casa, p, ora, r.maschera) : await caricaMaschera(casa, p, ora, r.maschera);
    passo(kf, 'fatto', eti + (r.parteViva > .01 ? 'Separato quello che si muove da quello che sta fermo' : 'Paesaggio fermo: si muove solo il cielo'));
  } catch(e) { passo(kf, 'errore', 'Separazione non riuscita (la farà il Raspberry): ' + e.message); }
}
/* 4/11 · le animazioni su tutte e quattro le luci (Maurizio: «devo avere animazioni sui 4 momenti, sia sulle finestrelle
   sia sul TV»). Ogni luce che ha la sua immagine ha il suo video; la finestra lo sceglie da sé (an[ora]) */
/* 8/11 · RISPARMIO (Maurizio: «9 dollari per animare, come risparmiamo?»): di norma si anima solo il giorno, finestrelle e
   TV; alba, tramonto e notte usano quel video ricolorato con la loro luce (js/vista.js). Un video per luce solo se lo si
   sceglie in Anima o se si spegne «Risparmio» nelle Impostazioni */
const ORE_ANIMATE = ['giorno','tramonto'];
/* 13/11 notte · negli interni fuoco, candele e persone si muovono a ogni ora («più animazioni possibili»): tutte e quattro */
const oreDaAnimare = p => p && eInterno(p) ? ['notte', 'giorno', 'tramonto', 'alba'] : ORE_ANIMATE;
const nVideoCrea = () => 4;   /* 10/11 sera: giorno e tramonto × finestrelle e TV */
function animMancanti(p, viste = [false, true], ore = oreDaAnimare(p)){
  const m = [];
  for (const tv of viste) for (const ora of ore){
    const pre = tv ? 'est-' : '';
    if (p.immagini[pre + ora] && !p.animati[pre + ora]) m.push({tv, ora});
  }
  return m;
}
async function animaTutto(p, quali){
  if (!imp.chiavi.google){ passo('anim', 'errore', 'Animazioni: serve la chiave Google (Gemini) nelle Impostazioni'); return; }
  for (const {tv, ora} of quali){
    const pre = tv ? 'est-' : '';
    try { await faiAnimazione(p, await (await fetch(p.immagini[pre + ora])).blob(), ora, imp.elementi, tv); aggiornaInLibreria(p); }
    catch(e) {
      passo(pre + 'anim-' + ora, 'errore', (tv ? 'TV · ' : '') + 'Animazione ' + NOME_ORA[ora] + ': ' + e.message); segnala(e);
      if (e.tipo === 'credito' || e.tipo === 'chiave') break;      /* inutile provare le altre */
    }
  }
}
/* il pulsante del foglio Animazioni: quanti video e quanto */
function contaAnim(mv = MODELLI_VIDEO.find(x => x.id === imp.video.modello) || MODELLI_VIDEO[0]){
  const b = $('#animaVia'); if (!b || !mv || (lavoro && !lavoro.finito)) return;
  const n = document.querySelectorAll('.anim-casella[aria-pressed="true"]').length;
  b.disabled = !n;
  b.innerHTML = icona('anima', 18) + (n ? `Anima ${n} video · ≈ ${euro(mv.euroSecondo * secondiGiro() * n)}` : 'Tocca un video da fare');
}
/* ═══ 10/11 · I PAESAGGI DELLE VERSIONI VECCHIE (Maurizio: «togliamo il tasto completa e ti chiedo di completarle da qui»;
   «come oggi: rifalli larghi»). Claude manda sul canale «aggiornaVecchi» {ids, chiave}; il telefono, che ha le chiavi
   dell'AI, mostra che cosa fa e quanto costa e parte al tocco di «Avvia» (spende soldi: senza conferma non parte mai).
   Ogni paesaggio diventa come uno creato oggi: immagine larga per le finestrelle, 4 luci, vista per il TV, cielo, fumo,
   8 animazioni. Come va lo scrive in finestre/banco/lavoro-telefono.json, così Claude lo segue da lontano */
let aggiornaFatti = new Set(leggi('atm-aggiorna-fatti', []));
async function strettaDi(p){ try { return !(await misuraDi(await (await fetch(p.immagini.giorno)).blob())).largo; } catch(e) { return false; } }
async function costoAggiorna(p, stretta){
  const m = Ai.modello(imp.modello), c = m.costo.alta, mv = MODELLI_VIDEO[0];
  const luci = ['alba','tramonto','notte'].filter(o => p.immagini[o]).length, nuoveLuci = 3 - luci;
  let e = stretta ? c * (1 + 1.15 * luci) + .01 : 0;                         /* l'immagine larga, con le luci che ha */
  e += c * 1.15 * nuoveLuci;                                                 /* le luci che mancano */
  if (!p.immagini['est-giorno']) e += c * 1.3 * (1 + 3 * 1.15);              /* la vista per il TV */
  e += c * 4;                                                                /* i cieli (rifatti, se l'immagine cambia) */
  const tvFatti = ORE_ANIMATE.filter(o => p.animati['est-' + o]).length;
  const finFatti = stretta ? 0 : ORE_ANIMATE.filter(o => p.animati[o]).length;
  if (mv) e += mv.euroSecondo * secondiGiro() * (2 * ORE_ANIMATE.length - tvFatti - finFatti);
  return e;
}
/* 2/12 · (Maurizio: «va sistemata questa cosa che il telefono poi mi ripropone richieste vecchie. Ed anche che da telefono non
   è chiaro dove siamo sui lavori dell'AI. Ci vorrebbe una sezioncina con aggiornamenti real time e che permangono»):
   · lavoro-telefono.json lo scrive solo chi lavora davvero (la Ally, o il telefono quando fa lui il lavoro): i messaggi del
     telefono fermo («in attesa di Fai le bozze») vanno in telefono-attesa.json e non coprono più quello che fa la Ally;
   · ogni lavoro vero finisce anche in lavori-storia.json (gli ultimi 40, con passi, costo, esito): la sezione «Lavori AI»
     del telefono lo legge e lo tiene aggiornato ogni 5 s, e resta anche dopo;
   · una richiesta di Claude già lavorata (la sua chiave è nella storia) il telefono non la ripropone più. */
const costiRichiesta = {};
function rapportoLavoro(extra = {}){
  /* 2/12 sera: chiave e titolo sono sempre quelli del lavoro descritto (inizio, passi, finito). Prima, due minuti dopo la
     fine, prendevano quelli della richiesta arrivata dopo: un lavoro finito sembrava la richiesta nuova già fatta. La
     richiesta che aspetta va in «inAttesa» */
  const L = lavoro || {};
  if (extra.costo != null && richiestaUltima && richiestaUltima.chiave) costiRichiesta[richiestaUltima.chiave] = extra.costo;
  const vero = !!(L.nome && (!L.finito || Date.now() - (L.fine || 0) < 120e3));
  const st = Object.assign({quando: new Date().toISOString(), chi: LAVORATORE ? 'ally' : 'telefono', chiave: L.nome ? L.chiave || null : richiestaUltima ? richiestaUltima.chiave : null, titolo: L.nome ? L.titolo || null : richiestaUltima ? richiestaUltima.titolo || null : null, inAttesa: richiestaUltima && richiestaUltima.chiave && richiestaUltima.chiave !== L.chiave ? {chiave: richiestaUltima.chiave, titolo: richiestaUltima.titolo || null} : null, inizio: L.inizio ? new Date(L.inizio).toISOString() : null, av: L.av != null ? Math.round(L.av) : null, lavoro: L.nome || null, paesaggio: L.p ? L.p.nome : null, finito: !!L.finito, errore: L.errore || null,
    passi: (L.passi || []).map(x => x.cls + ' · ' + x.testo)}, extra);
  const file = LAVORATORE || vero ? 'lavoro-telefono.json' : 'telefono-attesa.json';
  fetch(SUPABASE_URL + '/storage/v1/object/dmaster-media/finestre/banco/' + file, {method: 'POST',
    headers: {apikey: SUPABASE_CHIAVE_PUBBLICA, Authorization: 'Bearer ' + SUPABASE_CHIAVE_PUBBLICA, 'Content-Type': 'image/png', 'x-upsert': 'true'}, body: JSON.stringify(st)}).catch(() => {});
  if (vero && st.inizio) Storia.aggiorna(Object.assign({}, st, {chiave: L.chiave || st.chiave, titolo: L.titolo || st.titolo, costo: extra.costo != null ? extra.costo : costiRichiesta[L.chiave] != null ? costiRichiesta[L.chiave] : null}));
}
const Storia = (() => {
  const AUT = SUPABASE_URL + '/storage/v1/object/authenticated/dmaster-media/finestre/banco/', SCR = SUPABASE_URL + '/storage/v1/object/dmaster-media/finestre/banco/';
  const H = {apikey: SUPABASE_CHIAVE_PUBBLICA, Authorization: 'Bearer ' + SUPABASE_CHIAVE_PUBBLICA};
  const leggiF = async n => { try { const r = await fetch(AUT + n + '?t=' + Date.now(), {cache: 'no-store', headers: H}); return r.ok ? await r.json() : null; } catch(e) { return null; } };
  let attesa = null, timer = null, ultima = 0;
  function aggiorna(st){
    attesa = st; if (timer) return;
    timer = setTimeout(scrivi, st.finito ? 0 : Math.max(0, 8000 - (Date.now() - ultima)));
  }
  async function scrivi(){
    timer = null; const st = attesa; attesa = null; if (!st) return; ultima = Date.now();
    const j = await leggiF('lavori-storia.json'), L = j && Array.isArray(j.lavori) ? j.lavori : [];
    const id = st.chi + '|' + st.inizio;
    const v = {id, chi: st.chi, chiave: st.chiave || null, titolo: st.titolo || null, lavoro: st.lavoro, inizio: st.inizio, quando: st.quando, finito: !!st.finito,
      errore: st.errore || null, av: st.av, passi: (st.passi || []).slice(-60), messaggio: st.messaggio || null};
    if (st.costo != null) v.costo = st.costo;
    const k = L.findIndex(x => x && x.id === id); if (k >= 0) L[k] = Object.assign({}, L[k], v); else L.unshift(v);
    L.sort((a, b) => Date.parse(b.inizio) - Date.parse(a.inizio));
    try { await fetch(SCR + 'lavori-storia.json', {method: 'POST', headers: Object.assign({'Content-Type': 'image/png', 'x-upsert': 'true'}, H), body: JSON.stringify({lavori: L.slice(0, 40)})}); } catch(e) {}
    if (attesa && !timer) aggiorna(attesa);
  }
  async function leggi(){ const j = await leggiF('lavori-storia.json'); return j && Array.isArray(j.lavori) ? j.lavori : []; }
  /* una richiesta di Claude è già stata lavorata (o la si sta lavorando) se la sua chiave è nella storia */
  async function giaFatta(chiave){ if (!chiave) return false; return (await leggi()).some(x => x && x.chiave === chiave); }
  return {aggiorna, leggi, leggiF, giaFatta};
})();
/* la stessa richiesta si legge anche dalla rete all'apertura dell'app (se il telefono era chiuso quando Claude l'ha mandata) */
async function richiestaInRete(forza){
  try { const r = await fetch(SUPABASE_URL + '/storage/v1/object/public/dmaster-media/finestre/banco/richiesta-telefono.json?t=' + Date.now(), {cache: 'no-store'});
    if (!r.ok) return; const j = await r.json(); if (j) richiestaUltima = Object.values(j).find(x => x && x.chiave) || null; if (forza === true && j){ chiudiFoglio(); }
    else if (!j || foglioAperto === 'aggiorna' || foglioAperto === 'rifaiAnim' || foglioAperto === 'creaRichiesta' || foglioAperto === 'bozze' || foglioAperto === 'rifaiOre' || foglioAperto === 'lavori' || (lavoro && !lavoro.finito)) return;
    /* 2/12 · sul telefono, una richiesta già lavorata (sulla Ally o qui) non si ripropone: com'è andata si vede in «Lavori AI» */
    if (forza !== true && !LAVORATORE && richiestaUltima && await Storia.giaFatta(richiestaUltima.chiave)) return;
    if (j.bozze2 || j.bozze) chiediBozze(j.bozze2 || j.bozze); else if (j.crea) chiediCrea(j.crea); else if (j.rifaiOre8 || j.rifaiOre7 || j.rifaiOre6 || j.rifaiOre5 || j.rifaiOre4 || j.rifaiOre3 || j.rifaiOre2 || j.rifaiOre) chiediRifaiOre(j.rifaiOre8 || j.rifaiOre7 || j.rifaiOre6 || j.rifaiOre5 || j.rifaiOre4 || j.rifaiOre3 || j.rifaiOre2 || j.rifaiOre); else if (j.rifaiAnim) chiediRifaiAnim(j.rifaiAnim); else if (j.clip) chiediClip(j.clip); else if (j.aggiornaVecchi) chiediAggiornaVecchi(j.aggiornaVecchi); } catch(e) {}
}
/* 13/11 · un paesaggio nuovo chiesto da Claude (la taverna): il foglio col costo, e Avvia sul telefono */
let creaFatti = new Set(leggi('atm-crea-fatti', []));
function chiediCrea(d){
  if (!d || !d.chiave || !d.descrizione || creaFatti.has(d.chiave) || (lavoro && !lavoro.finito)) return;
  const m = Ai.modello(d.modello || imp.modello), mv = MODELLI_VIDEO.find(x => x.id === imp.video.modello) || MODELLI_VIDEO[0] || {euroSecondo: 0};
  const una = Ai.costoDi(m.id, d.qualita || imp.qualita, !!d.grande), nVideo = MODELLI_VIDEO.length ? (d.interno ? 8 : nVideoCrea()) : 0;
  const base = d.bozzaNord && d.rifinisci ? Ai.costoDi(m.id, d.qualitaBase || d.qualita || imp.qualita, !!d.grande) : 0;
  /* finestrelle: 4 luci (la bozza finita ne risparmia una); TV: 4 luci; il cielo solo fuori */
  const costo = base + una * ((d.bozzaNord ? 3 : 4) + 4) + (d.interno ? 0 : una * 1.3) + mv.euroSecondo * secondiGiro() * nVideo;
  apriFoglio(`<h3 style="font:500 16px var(--display);letter-spacing:.12em;text-transform:uppercase;margin:4px 0 4px">Creo «${esc(d.nome)}»</h3>
    <p class="nota" style="margin-top:0">${esc(d.perche || 'Claude ha preparato un paesaggio nuovo da creare.')}</p>
    <ul class="membri">
      <li><span><b>Finestrelle</b><small>${esc(d.centroIt || d.centro || '')}</small></span></li>
      <li><span><b>TV</b><small>${esc(d.descEstIt || d.descEst || '')}</small></span></li>
      <li><span><b>Le quattro luci</b><small>${d.interno ? 'giorno dalle finestrelle della sala, alba, tramonto, notte a lume di candela' : 'giorno, alba, tramonto, notte'}</small></span></li>
      ${nVideo ? `<li><span><b>${nVideo} animazioni · giro di ${giroVideo()} s</b><small>${d.interno ? 'tutte e quattro le luci, finestrelle e TV: fuoco, candele, torce, fumo, gli avventori che bevono, parlano, ridono' : 'giorno e tramonto, finestrelle e TV'}</small></span></li>` : ''}
    </ul>
    ${nVideo ? `<div class="blocco" style="margin-top:10px"><span>Quanto dura il giro delle animazioni</span><div class="scelte">${[10, 15, 20, 30, 40].map(g => { const n = pezziDi(g), sec = Math.min(10, Math.round(g / n)) * n; return `<button class="scelta" data-fai="giroVideo" data-v="${g}" aria-pressed="${giroVideo() === g}">${g} s<small>≈ ${euro(mv.euroSecondo * sec * nVideo)}</small></button>`; }).join('')}</div>
      <p class="nota" style="margin-top:6px">Un video arriva al massimo a 10 s: oltre, il giro è fatto di più video (15 s = 2 da 8 s), ognuno con un movimento diverso, che partono e finiscono sulla stessa immagine. Li mette in fila il mini PC; finché non l'ha fatto gira il primo.</p></div>` : ''}
    ${d.bozzaNord ? `<div class="bozza-nord" style="margin-top:10px"><img alt="La bozza scelta" src="${esc(d.bozzaNord)}"><span>La bozza scelta</span></div>` : ''}
    <button class="btn oro piena" style="margin-top:14px" data-fai="creaRichiestaVia" ${!imp.chiavi[m.fornitore] ? 'disabled' : ''}>${icona('scintilla', 18)}Avvia · ≈ ${euro(costo)}</button>
    ${!imp.chiavi[m.fornitore] ? `<p class="nota">Manca la chiave ${m.fornitore === 'google' ? 'Google' : 'OpenAI'} nelle Impostazioni.</p>` : ''}
    <p class="nota">Le immagini sono pronte in pochi minuti; le animazioni arrivano dopo, qualche minuto ciascuna. Tieni l'app aperta su questa pagina finché non ho finito.</p>
    <div id="lavoroFoglio"></div>`);
  foglioAperto = 'creaRichiesta'; chiediCrea.d = d;
  rapportoLavoro({messaggio: 'in attesa di «Avvia»', costo: Math.round(costo * 100) / 100, crea: d.nome});
}
/* ═══ 13/11 · LE BOZZE (Maurizio: «possiamo fare non animate 3 opzioni dall'app, facendole costare poco, giusto delle
   bozze così decido vedendo?»). Per ogni opzione due immagini a qualità bassa (pochi centesimi): la vista larga delle
   finestrelle e quella del TV. Si guardano in un foglio; «Scelgo questa» crea il paesaggio completo partendo proprio da
   quelle bozze (rifinite a piena qualità, stessa composizione), con luci, profondità e animazioni. Le bozze restano in
   finestre/banco/bozza-<chiave>-<opzione>-<vista>.jpg, così Claude le vede. */
let bozzeStato = leggi('atm-bozze', null);
const salvaBozze = () => scrivi('atm-bozze', bozzeStato);
/* 13/11 sera · ogni opzione può avere il suo modello, il suo livello e il 4K («grande»): così si confrontano anche i modelli */
const bozzaModello = (x, d) => x.modello || d.modello || imp.modello;
const bozzaQualita = (x, d) => x.qualitaBozza || x.qualita || d.qualita || 'bassa';   /* qualitaBozza: la bozza; qualita: il paesaggio che ne nasce */
const bozzaGrande = (x, d) => !!(x.grande != null ? x.grande : d.grande);
const costoBozze = (n, d = {}) => (d.opzioni || []).reduce((a, x) => a + (d.soloFinestrelle ? 1 : 2) * Ai.costoDi(bozzaModello(x, d), bozzaQualita(x, d), bozzaGrande(x, d)), 0) || n * (d.soloFinestrelle ? 1 : 2) * Ai.costoDi(imp.modello, d.qualita || 'bassa');
function costoDaBozza(interno, x = {}){
  const mv = MODELLI_VIDEO.find(v => v.id === imp.video.modello) || MODELLI_VIDEO[0] || {euroSecondo: 0};
  const una = Ai.costoDi(x.modello || imp.modello, x.qualita || imp.qualita, !!x.grande);
  const nVideo = MODELLI_VIDEO.length ? (interno ? 8 : nVideoCrea()) : 0, g = x.giro || giroVideo(), n = pezziDi(g), sec = Math.min(10, Math.round(g / n)) * n;
  return una * ((x.bozzaFinita ? 3 : 4) + 4) + (interno ? 0 : una * 1.3) + mv.euroSecondo * sec * nVideo;
}
function chiediBozze(d){
  if (!d || !d.chiave || !Array.isArray(d.opzioni) || !d.opzioni.length || (lavoro && !lavoro.finito)) return;
  if (bozzeStato && bozzeStato.chiave === d.chiave){
    if (bozzeStato.scelta) return;
    if (d.opzioni.every(x => (bozzeStato.fatte || {})[x.id])){ mostraBozze(d); return; }
  }
  const forn = [...new Set(d.opzioni.map(x => Ai.modello(bozzaModello(x, d)).fornitore))], manca = forn.filter(f => !imp.chiavi[f]);
  /* 14/11 · le opzioni già fatte (stessa richiesta, chiave uguale) non si rifanno e non si pagano */
  const giaFatte = bozzeStato && bozzeStato.chiave === d.chiave ? bozzeStato.fatte || {} : {};
  const m = {fornitore: manca[0] || forn[0]}, ok = manca.length < forn.length, costo = costoBozze(d.opzioni.length, Object.assign({}, d, {opzioni: d.opzioni.filter(x => !giaFatte[x.id])}));
  apriFoglio(`<h3 class="foglio-titolo">Bozze · ${esc(d.titolo || 'paesaggio nuovo')}</h3>
    <p class="nota" style="margin-top:0">${esc(d.spiega || d.opzioni.length + ' opzioni, ferme e a bassa qualità: per ognuna la vista delle finestrelle e quella del TV. Scegli guardandole; poi creo davvero solo quella che ti piace.')}</p>
    <ul class="membri">${d.opzioni.map(x => `<li><span><b>${esc(x.id)} · ${esc(x.nome)}${giaFatte[x.id] ? ' · già fatta' : ''}</b><small>${x.notaIt ? esc(x.notaIt) : 'Finestrelle: ' + esc(x.centroIt || '') + '<br>TV: ' + esc(x.descEstIt || '')}${x.modello || d.modello ? '<br>' + esc(Ai.modello(bozzaModello(x, d)).nome) + (bozzaGrande(x, d) ? ' · 4K' : '') + (imp.chiavi[Ai.modello(bozzaModello(x, d)).fornitore] ? '' : ' · manca la chiave') : ''}</small></span></li>`).join('')}</ul>
    <button class="btn oro piena" style="margin-top:14px" data-fai="bozzeVia"${ok ? '' : ' disabled'}>${icona('pennello', 18)}Fai le bozze · ≈ ${euro(costo)}</button>
    ${ok ? '' : `<p class="nota">Manca la chiave ${m.fornitore === 'google' ? 'Google' : 'OpenAI'} nelle Impostazioni.</p>`}
    <p class="nota">${d.grande || d.opzioni.some(x => x.grande) ? 'In 4K ci vogliono alcuni minuti: tieni l\'app aperta e lo schermo acceso.' : 'Ci vogliono uno o due minuti.'} Le bozze restano: le riapri da questo foglio finché non scegli.</p>
    <div id="lavoroFoglio"></div>`);
  foglioAperto = 'bozze'; chiediBozze.d = d;
  rapportoLavoro({messaggio: 'bozze in attesa di «Fai le bozze»', costo: Math.round(costo * 1000) / 1000});
}
async function caricaBozza(chiave, id, vista, blob){
  const nome = 'bozza-' + bardSlug(chiave) + '-' + bardSlug(id) + '-' + vista + '.jpg';
  const r = await fetch(SUPABASE_URL + '/storage/v1/object/dmaster-media/finestre/banco/' + nome, {method: 'POST',
    headers: {apikey: SUPABASE_CHIAVE_PUBBLICA, Authorization: 'Bearer ' + SUPABASE_CHIAVE_PUBBLICA, 'Content-Type': 'image/jpeg', 'x-upsert': 'true', 'cache-control': 'max-age=60'}, body: blob});
  if (!r.ok) throw new Error('Bozza non salvata (' + r.status + ')');
  return SUPABASE_URL + '/storage/v1/object/public/dmaster-media/finestre/banco/' + nome + '?v=' + Date.now().toString(36);
}
async function bozzeVia(){
  const d = chiediBozze.d; if (!d) return;
  const b = document.querySelector('[data-fai="bozzeVia"]'); if (b) b.hidden = true;
  if (!bozzeStato || bozzeStato.chiave !== d.chiave) bozzeStato = {chiave: d.chiave, richiesta: d, fatte: {}, scelta: null};
  bozzeStato.richiesta = d; salvaBozze();
  /* 15/11 sera · il resoconto ogni 20 s anche per le bozze: se il telefono si ferma a metà, Claude vede dove */
  const tic = setInterval(() => rapportoLavoro({messaggio: 'bozze in corso', bozze: bozzeStato.fatte}), 20000);
  rapportoLavoro({messaggio: 'bozze partite'});
  try {
    await conLavoro('bozze', async L => {
      /* la foto di riferimento (la stanza vera), scaricata una volta */
      let rif = null;
      if (d.riferimento){ try { const r = await fetch(d.riferimento, {cache: 'no-store'}); if (r.ok) rif = await r.blob(); } catch(e) {} if (!rif) throw new Error('Non riesco a scaricare la foto della stanza: riprova.'); }
      /* 15/11 sera · varianti di un paesaggio che c'è già: ogni vista parte dalla SUA immagine (baseNord, baseEst) con le foto
         della stanza vera come riferimento (riferimenti); il TV non si ricava più dalle finestrelle */
      const scaricaB = async u => { const r = await fetch(u, {cache: 'no-store'}); if (!r.ok) throw new Error('Non trovo un\'immagine di partenza (' + r.status + ')'); return await r.blob(); };
      const rifs = []; for (const u of d.riferimenti || []) rifs.push(await scaricaB(u));
      const basi = {}, baseB = async u => basi[u] || (basi[u] = await scaricaB(u));
      let primoErrore = null;
      /* 15/11 sera · cinque bozze tutte insieme (ognuna con tre foto da mandare) facevano cadere la connessione del telefono
         («La connessione con OpenAI si è interrotta»): ora due alla volta, e chi cade per la rete riprova una volta da sola */
      const coda = d.opzioni.slice();
      const operaio = async () => { for (let x; (x = coda.shift());){
        for (let prova = 0; prova < 2; prova++){
          try { await unaBozza(x); break; }
          catch(e) { if (prova === 0 && (e.tipo === 'rete' || /connessione|Load failed|network/i.test(e.message || ''))){ passo('b-' + x.id + '-n', 'ora', x.id + ' · la rete è caduta, riprovo…'); continue; }
            primoErrore = primoErrore || e; passo('b-' + x.id + '-n', 'errore', x.id + ' · ' + e.message); segnala(e); break; }
        } } };
      await Promise.all([operaio(), operaio()]);
      if (primoErrore && !d.opzioni.some(x => (bozzeStato.fatte || {})[x.id])) throw primoErrore;
      async function unaBozza(x){
        if ((bozzeStato.fatte || {})[x.id]) return;
        const kn = 'b-' + x.id + '-n', ke = 'b-' + x.id + '-e', stile = x.stile || d.stile || imp.stile;
        const qualita = bozzaQualita(x, d), modello = bozzaModello(x, d), grande = bozzaGrande(x, d), lato = grande ? 3840 : 1600, mm = Ai.modello(modello);
        if (!imp.chiavi[mm.fornitore]){ passo(kn, 'errore', x.id + ' · manca la chiave ' + (mm.fornitore === 'google' ? 'Google' : 'OpenAI')); return; }
        passo(kn, 'ora', x.id + ' · finestrelle' + (grande ? ' in 4K' : '') + '…');
        const testo = x.prompt ? x.prompt : x.interno ? promptInterno(x.descrizione, x.centro || 'the main counter', stile, x.vista, {luce: x.luce, persone: x.persone, lati: x.lati}) : promptLargo(x.descrizione, stile);
        const stato = (st, sec) => passo(kn, 'ora', x.id + ' · ' + st + ' da ' + Math.floor(sec / 60) + ':' + String(sec % 60).padStart(2, '0'));
        const bN = x.baseNord || d.baseNord, bE = x.baseEst || d.baseEst;
        /* 18/11 · i riferimenti anche per singola bozza (x.riferimenti): la gatta del tramonto va alle bozze della gatta, non al ritocco dell'avventore */
        const rx = x.riferimenti ? await Promise.all(x.riferimenti.map(baseB)) : rifs;
        const rn = bN
          ? await Ai.modifica({modello, chiavi: imp.chiavi, qualita, grande, stato, misura: 'tv', foto: await baseB(bN), riferimenti: rx, prompt: testo})
          : rif && x.prompt
          ? await Ai.modifica({modello, chiavi: imp.chiavi, qualita, grande, stato, misura: 'tv', foto: rif, prompt: testo + (d.stanzaInPiu ? '\n\n' + d.stanzaInPiu : '')})
          : rif && x.conStanza !== false
          ? await Ai.modifica({modello, chiavi: imp.chiavi, qualita, grande, misura: 'tv', foto: rif, prompt: (d.fedele ? PROMPT_STANZA_FEDELE : PROMPT_STANZA) + (d.stanzaInPiu ? d.stanzaInPiu + '\n\n' : '') + testo})
          : await Ai.crea({modello, chiavi: imp.chiavi, qualita, grande, misura: 'tv', prompt: testo});
        const nord = await inJpeg(b64aBlob(rn.b64, rn.mime), lato), chi = mm.nome + (rn.modello && !mm.id.endsWith(rn.modello) ? ' (fatta con ' + rn.modello + ')' : '');
        const urlNord = await caricaBozza(d.chiave, x.id, 'nord', nord);
        passo(kn, 'fatto', x.id + ' · finestrelle');
        if (d.soloFinestrelle){ bozzeStato.fatte[x.id] = {nord: urlNord, chi, grande}; salvaBozze(); rapportoLavoro({bozze: bozzeStato.fatte}); return; }
        passo(ke, 'ora', x.id + ' · TV…');
        const re = bE
          ? await Ai.modifica({modello, chiavi: imp.chiavi, qualita, grande, misura: 'tv', foto: await baseB(bE), riferimenti: rx, prompt: x.promptEst || testo})
          /* 15/11 sera · varianti libere: il TV nasce dalla bozza delle finestrelle (stessa locanda), col suo testo e le foto della stanza */
          : x.promptEst
          ? await Ai.modifica({modello, chiavi: imp.chiavi, qualita, grande, misura: 'tv', foto: nord, riferimenti: rx, prompt: x.promptEst})
          : await Ai.modifica({modello, chiavi: imp.chiavi, qualita, grande, misura: 'tv', foto: nord,
          prompt: x.interno ? promptEstInterno(x.descEst, x.vista) : promptEst(x.descEst || '')});
        const est = await inJpeg(b64aBlob(re.b64, re.mime), lato);
        const urlEst = await caricaBozza(d.chiave, x.id, 'est', est);
        passo(ke, 'fatto', x.id + ' · TV');
        bozzeStato.fatte[x.id] = {nord: urlNord, est: urlEst, chi, grande}; salvaBozze(); rapportoLavoro({bozze: bozzeStato.fatte});
      }
    });
  } finally { clearInterval(tic); rapportoLavoro({messaggio: lavoro && lavoro.errore ? 'bozze: errore ' + lavoro.errore : 'bozze pronte', bozze: bozzeStato.fatte}); }
  if (d.opzioni.some(x => bozzeStato.fatte[x.id])) mostraBozze(d);
}
/* 14/11 · «prima di partire con le animazioni facciamo 6 immagini (3 per tv e 3 per finestrelle) e poi decidiamo quale
   coppia prendere»: con d.coppia ogni opzione è per le finestrelle o per il TV (x.per), se ne sceglie una per parte */
const costoCoppia = d => { const f = d.opzioni.find(x => x.per !== 'tv') || {}, mv = MODELLI_VIDEO.find(v => v.id === imp.video.modello) || MODELLI_VIDEO[0] || {euroSecondo: 0};
  const una = Ai.costoDi(f.modello || imp.modello, f.qualita || imp.qualita, !!f.grande), g = d.giro || giroVideo(), n = pezziDi(g), sec = Math.min(10, Math.round(g / n)) * n;
  return una * 6 + (MODELLI_VIDEO.length ? mv.euroSecondo * sec * 8 : 0); };
function mostraBozze(d){
  const f = (bozzeStato && bozzeStato.fatte) || {}, costoDi = x => costoDaBozza(!!x.interno, x), coppia = (bozzeStato && bozzeStato.coppia) || {};
  apriFoglio(`<h3 class="foglio-titolo">Bozze · ${esc(d.titolo || 'paesaggio nuovo')}</h3>
    <p class="nota" style="margin-top:0">${d.scopo === 'stile' || d.spiega ? esc(d.spiega || '') : 'Sopra la vista larga delle finestrelle: i due riquadri dorati sono, all\'incirca, quello che si vede da ciascuna finestrella. Sotto il TV. Sono bozze: la versione vera ha più dettaglio e la stessa composizione.'} Tocca un'immagine per vederla a piena risoluzione e ingrandirla.</p>
    ${d.opzioni.map(x => { const b = f[x.id]; return `<div class="bozza">
      <b>${esc(x.id)} · ${esc(x.nome)}</b>
      ${x.notaIt ? `<p class="nota" style="margin:0 0 8px">${esc(x.notaIt)}</p>` : ''}
      ${b && b.chi ? `<p class="nota" style="margin:0 0 6px">${esc(b.chi)}${b.grande ? ' · 4K' : ''}</p>` : ''}
      ${b ? `<a class="${x.per === 'tv' ? 'bozza-est' : 'bozza-nord'}" href="${esc(b.nord)}" target="_blank" rel="noopener"><img alt="${x.per === 'tv' ? 'TV' : 'Finestrelle'} ${esc(x.id)}" src="${esc(b.nord)}">${d.scopo === 'stile' || x.per === 'tv' ? '' : '<i class="sx"></i><i class="dx"></i>'}<span>${d.scopo === 'stile' ? esc(x.nome) : x.per === 'tv' ? 'TV' : 'Finestrelle'}</span></a>
      ${b.est ? `<a class="bozza-est" href="${esc(b.est)}" target="_blank" rel="noopener"><img alt="TV ${esc(x.id)}" src="${esc(b.est)}"><span>TV</span></a>` : ''}
      ${d.coppia ? `<button class="btn ${coppia[x.per === 'tv' ? 't' : 'f'] === x.id ? 'oro' : ''} piena" data-fai="bozzaCoppia" data-v="${esc(x.id)}" aria-pressed="${coppia[x.per === 'tv' ? 't' : 'f'] === x.id}">${icona(x.per === 'tv' ? 'tv' : 'monofora', 18)}${coppia[x.per === 'tv' ? 't' : 'f'] === x.id ? 'Scelta per ' : 'Scelgo questa per '}${x.per === 'tv' ? 'il TV' : 'le finestrelle'}</button>`
        : d.scopo === 'stile' ? `<button class="btn oro piena" data-fai="bozzaStile" data-v="${esc(x.id)}">${icona('pennello', 18)}${esc(d.bottone || 'Uso questo stile')}</button>`
        /* 16/11 sera · «ritocco»: la bozza è solo da guardare; il pezzo che serve lo mette Claude nel dipinto (niente da creare qui) */
        : d.scopo === 'ritocco' ? `<p class="nota" style="margin:6px 0 0">${esc(d.bottone || 'Dimmi in chat se ti piace: il pezzo nuovo lo mette Claude nel dipinto.')}</p>`
        : `<button class="btn oro piena" data-fai="bozzaScelta" data-v="${esc(x.id)}">${icona('scintilla', 18)}Scelgo questa · ≈ ${euro(costoDi(x))}</button>`}` : '<p class="nota">Non riuscita: ' + esc((lavoro && lavoro.errore) || 'riprova') + '</p>'}
    </div>`; }).join('')}
    ${d.coppia ? `<div class="bozza"><b>La coppia</b><p class="nota" style="margin:0 0 8px">Finestrelle: ${esc(coppia.f || 'da scegliere')} · TV: ${esc(coppia.t || 'da scegliere')}. Da queste due faccio le altre luci (giorno, alba, tramonto) e le ${MODELLI_VIDEO.length ? 8 : 0} animazioni con il giro di ${d.giro || giroVideo()} s.</p>
      <button class="btn oro piena" data-fai="bozzaCoppiaVia"${coppia.f && coppia.t ? '' : ' disabled'}>${icona('scintilla', 18)}Creo la taverna con questa coppia · ≈ ${euro(costoCoppia(d))}</button></div>` : ''}
    <div id="lavoroFoglio"></div>`);
  foglioAperto = 'bozze';
}
function bozzaCoppia(id){
  const d = bozzeStato && bozzeStato.richiesta, x = d && d.opzioni.find(y => y.id === id); if (!x) return;
  const c = bozzeStato.coppia || (bozzeStato.coppia = {}); c[x.per === 'tv' ? 't' : 'f'] = id; salvaBozze();
  rapportoLavoro({messaggio: 'coppia: finestrelle ' + (c.f || '?') + ', TV ' + (c.t || '?'), coppia: c});
  const y = document.querySelector('.foglio') ? document.querySelector('.foglio').scrollTop : 0; mostraBozze(d);
  const fo = document.querySelector('.foglio'); if (fo) fo.scrollTop = y;
}
async function bozzaCoppiaVia(){
  const d = bozzeStato && bozzeStato.richiesta, c = (bozzeStato && bozzeStato.coppia) || {};
  const xf = d && d.opzioni.find(y => y.id === c.f), xt = d && d.opzioni.find(y => y.id === c.t);
  const bf = xf && bozzeStato.fatte[xf.id], bt = xt && bozzeStato.fatte[xt.id];
  if (!bf || !bt) return;
  document.querySelectorAll('[data-fai="bozzaCoppiaVia"],[data-fai="bozzaCoppia"]').forEach(e => e.hidden = true);
  bozzeStato.scelta = c.f + '+' + c.t; salvaBozze();
  const prendi = async u => { const r = await fetch(u, {cache: 'no-store'}); if (!r.ok) throw new Error('Bozza non trovata (' + r.status + ')'); return await r.blob(); };
  const t = setInterval(() => rapportoLavoro(), 20000);
  try {
    const nord = await prendi(bf.nord), est = await prendi(bt.nord);
    rapportoLavoro({messaggio: 'scelta la coppia ' + c.f + ' + ' + c.t + ': creo'});
    await creaPaesaggio(Object.assign({}, xf, {stile: xf.stile || d.stile, bozza: {nord, est}, bozzaFinita: true, estFinita: true, descEst: xt.descEst || xf.descEst, giro: d.giro || xf.giro}));
  } catch(e) { bozzeStato.scelta = null; salvaBozze(); avviso(e.message, true); }
  finally { clearInterval(t); rapportoLavoro({messaggio: lavoro && lavoro.errore ? 'errore: ' + lavoro.errore : 'finito (coppia ' + c.f + ' + ' + c.t + ')'}); }
}
async function bozzaScelta(id){
  const d = bozzeStato && bozzeStato.richiesta, x = d && d.opzioni.find(y => y.id === id), b = x && bozzeStato.fatte[id];
  if (!b) return;
  document.querySelectorAll('[data-fai="bozzaScelta"]').forEach(e => e.hidden = true);
  bozzeStato.scelta = id; salvaBozze();
  const prendi = async u => { const r = await fetch(u, {cache: 'no-store'}); if (!r.ok) throw new Error('Bozza non trovata (' + r.status + ')'); return await r.blob(); };
  const t = setInterval(() => rapportoLavoro(), 20000);
  try {
    const nord = await prendi(b.nord), est = b.est ? await prendi(b.est) : null;
    rapportoLavoro({messaggio: 'scelta la bozza ' + id + ': creo'});
    await creaPaesaggio(Object.assign({}, x, {stile: x.stile || d.stile, bozza: {nord, est}}));
  } catch(e) { bozzeStato.scelta = null; salvaBozze(); avviso(e.message, true); }
  finally { clearInterval(t); rapportoLavoro({messaggio: lavoro && lavoro.errore ? 'errore: ' + lavoro.errore : 'finito (bozza ' + id + ')'}); }
}
/* 14/11 notte · Maurizio: «sempre le stesse persone negli stessi posti… non avrebbe senso che cambi in base agli orari? la
   notte uno addormentato ubriaco sul tavolo, all'alba nessuno, al tramonto più persone, di giorno solo uno che mangia».
   rifaiOre: {chiave, id, nome?, parole?, modello, qualita, grande, inPiu, giro, oreIt:{ora: testo}, nord:{base, ore:{ora:{luce, persone}}}, est:{…}}
   Ogni ora rifatta dalla stessa immagine di partenza (la stanza resta identica, cambiano la luce e le persone); poi via le
   animazioni vecchie e si rifanno tutte. */
const promptOraPersone = o => conInPiu(`Same exact room, view, framing and composition as the input image, with the same photographic realism, sharpness and fine detail: every wall, beam, door, window, torch, tapestry, counter, barrel, table, chair and object stays exactly in the same place. Only two things change.
LIGHT: ${o.luce}
PEOPLE: ${o.persone}
People are seen small to medium, with natural poses and faces; nobody close to the camera. Do not add a window frame, text or borders.`);
/* 14/11 · fuori (paesaggi): si animano solo le ore di oreDaAnimare (giorno e tramonto); alba e notte ricolorano il giorno */
const oreDiRifai = d => [...new Set(['nord', 'est'].flatMap(v => Object.keys((d[v] && d[v].ore) || {})))];
const oreAnimRifai = d => { const p = libreria.find(x => x.id === d.id); return oreDiRifai(d).filter(o => !p || oreDaAnimare(p).includes(o)); };
/* 15/11 · le animazioni vista per vista: un'ora con «ferma» (es. la sala vuota all'alba) ha l'immagine ma non si anima */
const animRifai = d => { const oa = oreAnimRifai(d);
  return ['nord', 'est'].flatMap(v => Object.entries((d[v] && d[v].ore) || {}).filter(([o, x]) => oa.includes(o) && !(x && x.ferma)).map(([o]) => ({tv: v === 'est', ora: o}))); };
const contaRifai = d => { const ore = ['nord', 'est'].map(v => Object.keys((d[v] && d[v].ore) || {}));
  return {imm: ore.reduce((a, o) => a + o.length, 0), anim: animRifai(d).length}; };
const secondiRifai = d => { const g = d.giro || giroVideo(), pz = pezziDi(g); return Math.min(10, Math.round(g / pz)) * pz; };
/* 16/11 · con le pose: (pose + 1) pezzi da 10 s per ogni animazione che ne ha (le altre col giro) */
const costoAnimOre = d => { const mv = (d.video && MODELLI_VIDEO.find(v => v.id === d.video)) || MODELLI_VIDEO.find(v => v.id === imp.video.modello) || MODELLI_VIDEO[0] || {euroSecondo: 0};
  if (d.pose) return animRifai(d).reduce((a, x) => { const k = (x.tv ? 'est-' : '') + x.ora, t = d.pose[k], s = d.soloPezzi && Array.isArray(d.soloPezzi[k]) ? d.soloPezzi[k].length : 0;
    return a + mv.euroSecondo * (Array.isArray(t) && t.length ? 10 * (s || t.length + 1) : secondiRifai(d)); }, 0);
  return mv.euroSecondo * secondiRifai(d) * contaRifai(d).anim; };
const costoRifaiOre = d => { const una = Ai.costoDi(d.modello || imp.modello, d.qualita || imp.qualita, !!d.grande);
  return (d.soloAnimazioni ? 0 : una * contaRifai(d).imm) + (MODELLI_VIDEO.length && d.animazioni !== false ? costoAnimOre(d) : 0); };
/* 14/11 · Maurizio: «non possiamo fare sia abbazia che taverna insieme?». Più rifacimenti con un solo «Avvia», uno dopo
   l'altro (il telefono fa un lavoro alla volta): rifaiOre: {chiave, titolo?, perche?, coda: [d1, d2, …]}. Quello con le
   immagini da guardare va per ultimo: le sue anteprime e il tasto delle animazioni restano nel foglio */
function chiediCodaOre(q){
  if (!q.chiave || creaFatti.has(q.chiave) || (lavoro && !lavoro.finito)) return;
  const voci = q.coda.map(d => ({d, p: libreria.find(x => x.id === d.id)})).filter(x => x.p && x.d.chiave && !creaFatti.has(x.d.chiave));
  if (!voci.length){ rapportoLavoro({messaggio: 'rifaiOre: coda vuota (paesaggi non trovati o già fatti)'}); return; }
  const costo = voci.reduce((a, x) => a + costoRifaiOre(x.d), 0);
  const chiavi = voci.every(x => imp.chiavi[Ai.modello(x.d.modello || imp.modello).fornitore]) && imp.chiavi.google;
  apriFoglio(`<h3 class="foglio-titolo">${esc(q.titolo || 'Più lavori, uno dopo l\'altro')}</h3>
    <p class="nota" style="margin-top:0">${esc(q.perche || '')}</p>
    <ul class="membri">${voci.map((x, i) => `<li><span><b>${i + 1}. ${esc(x.d.nome || x.p.nome)} · ≈ ${euro(costoRifaiOre(x.d))}</b><small>${esc(x.d.perche || '')}</small></span></li>`).join('')}</ul>
    <button class="btn oro piena" style="margin-top:14px" data-fai="rifaiOreVia"${chiavi ? '' : ' disabled'}>${icona('scintilla', 18)}Avvia tutti · ≈ ${euro(costo)}</button>
    <p class="nota">Uno dopo l'altro, con un tocco solo. Se uno non riesce, si passa al successivo. Tieni l'app aperta su questa pagina.</p>
    <ul class="membri" id="codaFatti"></ul>
    <div id="lavoroFoglio"></div><div id="rifaiOreDopo"></div>`);
  foglioAperto = 'rifaiOre'; chiediRifaiOre.d = q;
  rapportoLavoro({messaggio: 'rifaiOre: coda di ' + voci.length + ', in attesa di «Avvia»', costo: Math.round(costo * 100) / 100});
}
async function rifaiCodaVia(q){
  const b = document.querySelector('[data-fai="rifaiOreVia"]'); if (b) b.hidden = true;
  creaFatti.add(q.chiave); scrivi('atm-crea-fatti', [...creaFatti]); rifaiCodaVia.attiva = true;
  const voci = q.coda.filter(d => libreria.some(x => x.id === d.id) && !creaFatti.has(d.chiave)), daAnimare = [];
  for (const [i, d] of voci.entries()){
    const nome = d.nome || (libreria.find(x => x.id === d.id) || {}).nome || d.id;
    try { await rifaiOreVia(d); } catch(e) { segnala(e); }
    const passi = (lavoro && lavoro.passi) || [], errori = passi.filter(x => x.cls === 'errore').length;
    const esito = lavoro && lavoro.errore ? 'non riuscito: ' + lavoro.errore : errori ? errori + (errori === 1 ? ' passo non riuscito' : ' passi non riusciti') : d.animazioni === false && !d.soloAnimazioni ? 'immagini fatte, le guardi qui sotto' : 'fatto';
    const el = document.getElementById('codaFatti');
    if (el) el.insertAdjacentHTML('beforeend', `<li><span><b>${i + 1}. ${esc(nome)}</b><small>${esc(esito)}</small></span></li>`);
    rapportoLavoro({messaggio: 'coda ' + (i + 1) + '/' + voci.length + ' · ' + d.chiave + ': ' + esito + (lavoro && lavoro.passi ? ' | ' + lavoro.passi.map(x => x.cls + ' · ' + x.testo).join(' ; ') : '')});
    const immOk = passi.filter(x => x.cls === 'fatto' && /^(Finestrelle|TV) · (?!profondit)/.test(x.testo)).length;
    if (d.animazioni === false && !d.soloAnimazioni && !d.maiAnimare && immOk && !(lavoro && lavoro.errore)) daAnimare.push(d);   /* maiAnimare: una sala vuota, non si anima */
  }
  /* il tasto «Faccio le N animazioni»: con un solo paesaggio da animare vale per quello (le sue immagini sono qui sopra);
     con più paesaggi, uno solo per tutti, di nuovo in coda (14/11: città e valle insieme) */
  rifaiCodaVia.attiva = false;
  if (!daAnimare.length){ chiediRifaiOre.d = voci[voci.length - 1] || q; return; }
  chiediRifaiOre.d = daAnimare.length === 1 ? daAnimare[0]
    : {chiave: q.chiave + '-anim', coda: daAnimare.map(d => Object.assign({}, d, {chiave: d.chiave + '-anim', soloAnimazioni: true, animazioni: true}))};
  const dopo = document.getElementById('rifaiOreDopo'), n = daAnimare.reduce((a, d) => a + contaRifai(d).anim, 0), costo = daAnimare.reduce((a, d) => a + costoAnimOre(d), 0);
  const nomi = daAnimare.map(d => d.nome || (libreria.find(x => x.id === d.id) || {}).nome || d.id);
  if (dopo && MODELLI_VIDEO.length) dopo.innerHTML = `<p class="nota" style="margin-top:12px">${daAnimare.length === 1 ? 'Guarda le immagini qui sopra (toccandole si ingrandiscono). Se vanno bene:' : 'Le immagini nuove sono già nei paesaggi (' + esc(nomi.join(', ')) + '): guardale sugli schermi o qui nell\'app. Se vanno bene:'}</p>
      <button class="btn oro piena" data-fai="rifaiOreAnima">${icona('anima', 18)}Faccio le ${n} animazioni · ≈ ${euro(costo)}</button>`;
}
function chiediRifaiOre(d){
  if (d && Array.isArray(d.coda)) return chiediCodaOre(d);
  if (!d || !d.chiave || creaFatti.has(d.chiave) || (lavoro && !lavoro.finito)) return;
  const p = libreria.find(x => x.id === d.id);
  if (!p){ rapportoLavoro({messaggio: 'rifaiOre: paesaggio ' + d.id + ' non trovato su questo telefono'}); return; }
  const m = Ai.modello(d.modello || imp.modello), costo = costoRifaiOre(d), oreIt = d.oreIt || {};
  apriFoglio(`<h3 class="foglio-titolo">Rifaccio «${esc(d.nome || p.nome)}»</h3>
    <p class="nota" style="margin-top:0">${esc(d.perche || '')}</p>
    <ul class="membri">${['notte', 'giorno', 'alba', 'tramonto'].filter(o => oreIt[o]).map(o => `<li><span><b>${esc(NOME_ORA[o][0].toUpperCase() + NOME_ORA[o].slice(1))}</b><small>${esc(oreIt[o])}</small></span></li>`).join('')}</ul>
    <button class="btn oro piena" style="margin-top:14px" data-fai="rifaiOreVia"${imp.chiavi[m.fornitore] && imp.chiavi.google ? '' : ' disabled'}>${icona('scintilla', 18)}Avvia · ≈ ${euro(costo)}</button>
    <p class="nota">${d.soloAnimazioni ? 'Solo le animazioni, una dopo l\'altra: qualche minuto ciascuna.' : d.animazioni === false ? (contaRifai(d).anim ? 'Prima solo le immagini (qualche minuto): le guardi e, se vanno bene, qui sotto compare il tasto per le animazioni.' : 'Solo ' + (contaRifai(d).imm === 1 ? 'un\'immagine' : 'le immagini') + ', da guardare: un paio di minuti. Nessuna animazione.') : 'Prima le immagini (qualche minuto), poi le animazioni, una dopo l\'altra: in tutto circa un\'ora.'} Tieni l'app aperta su questa pagina.</p>
    <div id="lavoroFoglio"></div><div id="rifaiOreDopo"></div>`);
  foglioAperto = 'rifaiOre'; chiediRifaiOre.d = d;
  rapportoLavoro({messaggio: 'rifaiOre: in attesa di «Avvia»', costo: Math.round(costo * 100) / 100});
}
async function rifaiOreVia(dd){
  const d = dd && dd.chiave ? dd : chiediRifaiOre.d; if (!d) return;
  if (Array.isArray(d.coda)) return rifaiCodaVia(d);
  const b = document.querySelector('[data-fai="rifaiOreVia"]'); if (b) b.hidden = true;
  const p = libreria.find(x => x.id === d.id); if (!p){ avviso('Non trovo il paesaggio.', true); return; }
  creaFatti.add(d.chiave); scrivi('atm-crea-fatti', [...creaFatti]);
  const t = setInterval(() => rapportoLavoro(), 20000);
  creaCon = {modello: d.modello, qualita: d.qualita, grande: !!d.grande, inPiu: d.inPiu || '', giro: d.giro || null, mosse: d.mosse || null, video: d.video || null, pose: d.pose || null, soloPezzi: d.soloPezzi || null, chiave: d.chiave};
  if (d.soloAnimazioni) rapportoLavoro({messaggio: 'rifaiOre: animazioni di ' + oreAnimRifai(d).join(', ')});
  try {
    await conLavoro('rifaiOre', async L => {
      L.p = p;
      /* le animazioni vecchie (e i loro pezzi, fermi, maschere) non vanno più con le immagini nuove */
      /* 15/11 · solo le viste che si rifanno: rifare le finestrelle all'alba non toglie più l'animazione dell'alba del TV
         (prima «_(est-)?…» prendeva tutte e due le viste) */
      const ore = oreDiRifai(d);
      const viste = ['nord', 'est'].map(v => ({pre: v === 'est' ? 'est-' : '', ore: Object.keys((d[v] && d[v].ore) || {})})).filter(v => v.ore.length);
      if (!d.soloAnimazioni){
      passo('via', 'ora', 'Tolgo le animazioni vecchie di ' + ore.map(o => NOME_ORA[o]).join(', ') + '…');
      let tolti = 0;
      for (const v of viste){
        const orRe = '(' + v.ore.join('|') + ')';
        const vecchi = (p.file || []).filter(n => new RegExp('_' + v.pre + '(anim|fermo|maschera|mini-fermo)-' + orRe + '(-originale)?\\.(mp4|jpg|png)$').test(n));
        const pezzi = (p.file || []).filter(n => new RegExp('_' + v.pre + 'anim-' + orRe + '\\.mp4$').test(n)).flatMap(n => [2, 3, 4].map(k => n.replace(/\.mp4$/, '-pezzo' + k + '.mp4')));
        await togliFile(casa, p, vecchi); tolti += vecchi.length;
        try { await togliFile(casa, p, pezzi); } catch(e) {}
        for (const k of Object.keys(p.animati || {})) if (new RegExp('^' + v.pre + orRe + '$').test(k)) delete p.animati[k];
        for (const k of Object.keys(p.immagini || {})) if (new RegExp('^' + v.pre + '(fermo|maschera|mini-fermo)-' + orRe + '$').test(k)) delete p.immagini[k];
      }
      passo('via', 'fatto', 'Animazioni vecchie tolte (' + tolti + ' file)');
      }
      if (!d.soloAnimazioni && ((d.nome && d.nome !== p.nome) || d.parole)){
        passo('nome', 'ora', 'Nome: «' + (d.nome || p.nome) + '»…');
        await rinominaPaesaggio(casa, p, d.nome || p.nome, d.parole || p.parole);
        passo('nome', 'fatto', 'Nome: ' + p.nome);
      }
      aggiornaInLibreria(p);
      const giorniNuovi = {}, albeNuove = {};
      /* 15/11 · d.riferimento: le foto della stanza vera (un indirizzo o più), mandate all'AI dopo l'immagine da modificare */
      const riferimenti = [];
      for (const u of [].concat(d.soloAnimazioni ? [] : d.riferimento || [])){
        const r0 = await fetch(u, {cache: 'no-store'}); if (!r0.ok) throw new Error('Non trovo le foto della stanza (' + r0.status + ')'); riferimenti.push(await r0.blob()); }
      for (const vista of (d.soloAnimazioni ? [] : ['nord', 'est'])){
        const v = d[vista]; if (!v || !v.ore) continue;
        /* 14/11 · base «attuale»: si ritocca l'immagine che il paesaggio ha già a quell'ora (o.prompt: il ritocco, per intero) */
        const prendi = async u => { const r0 = await fetch(u, {cache: 'no-store'}); if (!r0.ok) throw new Error('Non trovo l\'immagine di partenza (' + r0.status + ')'); return await r0.blob(); };
        /* 15/11 · base «ora:alba»: l'immagine che il paesaggio ha ADESSO a quell'ora (in coda: quella appena rifatta dal lavoro prima) */
        const fissa = v.base && v.base.startsWith('ora:') ? await prendi(p.immagini[(vista === 'est' ? 'est-' : '') + v.base.slice(4)])
          : v.base && v.base !== 'attuale' ? await prendi(v.base) : null;
        for (const ora of ['notte', 'giorno', 'alba', 'tramonto']){
          const o = v.ore[ora]; if (!o) continue;
          const k = (vista === 'est' ? 'est-' : '') + ora, eti = (vista === 'est' ? 'TV · ' : 'Finestrelle · ') + NOME_ORA[ora];
          passo(k, 'ora', eti + (o.prompt ? ': ritocco…' : ': luce e persone di quell\'ora…'));
          try {
            const base = fissa || await prendi(p.immagini[k]);
            const r = await Ai.modifica({...opzImm(), prompt: o.prompt ? conInPiu(o.prompt) : promptOraPersone(o), foto: base, riferimenti, misura: 'tv',
              stato: (st, sec) => passo(k, 'ora', eti + (o.prompt ? ': ritocco… ' : ': luce e persone… ') + st + ' da ' + Math.floor(sec / 60) + ':' + String(sec % 60).padStart(2, '0')),
              bozza: b64 => { L.anteprime[k] = {url: 'data:image/png;base64,' + b64, bozza: true}; disegnaLavoro(); }});
            const jpg = await inJpeg(b64aBlob(r.b64, r.mime), latoImm());
            const u = vista === 'est' ? await caricaEst(casa, p, ora, jpg) : await caricaLuce(casa, p, ora, jpg);
            p.immagini[k] = u + (u.includes('?') ? '' : '?v=' + Date.now().toString(36));
            L.anteprime[k] = {url: p.immagini[k]}; passo(k, 'fatto', eti);
            if (ora === 'giorno') giorniNuovi[vista] = jpg;
            if (ora === 'alba') albeNuove[vista] = jpg;
            /* la copia «…-originale.jpg» era dell'immagine vecchia (prima che il mini PC la ingrandisse): non va più */
            try { await togliFile(casa, p, (p.file || []).filter(n => n.endsWith('_' + k + '-originale.jpg'))); } catch(e) {}
          } catch(e) {
            passo(k, 'errore', eti + ': ' + e.message);
            if (e.tipo === 'credito' || e.tipo === 'chiave') throw e;
          }
          aggiornaInLibreria(p);
        }
      }
      /* 14/11 · fuori: la profondità (dov'è il cielo, la nebbia lontana) rifatta sul giorno nuovo, sul telefono, gratis */
      if (!d.soloAnimazioni && !eInterno(p)) for (const [vista, jpg] of Object.entries(giorniNuovi)) { await faiProfondita(p, jpg, vista === 'est'); aggiornaInLibreria(p); }
      /* 15/11 sera · dentro: la profondità serve alla prospettiva viva (col radar la sala scorre dietro la finestra: il lontano di più,
         il vicino di meno). Si rifà quando cambia la stanza, cioè sull'alba nuova (la sala vuota, da cui nascono le altre ore):
         prima restava quella della prima taverna, di un'altra stanza */
      if (!d.soloAnimazioni && eInterno(p)) for (const [vista, jpg] of Object.entries(albeNuove)) { await faiProfondita(p, jpg, vista === 'est'); aggiornaInLibreria(p); }
      /* 16/11 · «solo animazioni» è un rifacimento chiesto apposta: si rifà anche l'ora che un'animazione l'ha già (il video nuovo
         prende il posto del vecchio, faiAnimazione toglie la copia «-originale» così il cucitore lo cuce). Prima la 6.74 la
         saltava e il lavoro finiva in un secondo senza dire niente */
      if (d.animazioni !== false){
        const daFare = animRifai(d).filter(x => p.immagini[(x.tv ? 'est-' : '') + x.ora] && (d.soloAnimazioni || !p.animati[(x.tv ? 'est-' : '') + x.ora]));
        if (imp.anima && daFare.length) await animaTutto(p, daFare);
        else if (d.soloAnimazioni) passo('anim', 'errore', !imp.anima ? 'Animazioni spente nelle Impostazioni: nessun video fatto' : 'Niente da animare: il paesaggio non ha l\'immagine di quell\'ora');
      }
    });
  } finally { creaCon = {}; clearInterval(t); }
  /* 14/11 · prima solo le immagini: se vanno bene, le animazioni di quelle ore con un tocco (solo se almeno una è riuscita) */
  const riuscite = ((lavoro && lavoro.passi) || []).filter(x => x.cls === 'fatto' && /^(Finestrelle|TV) · (?!profondit)/.test(x.testo)).length;
  rapportoLavoro({messaggio: lavoro && lavoro.errore ? 'rifaiOre: errore ' + lavoro.errore : d.animazioni === false && !d.soloAnimazioni ? (riuscite ? 'rifaiOre: immagini fatte (' + riuscite + '), in attesa del sì per le animazioni' : 'rifaiOre: nessuna immagine riuscita') : 'rifaiOre: finito'});
  const dopo = document.getElementById('rifaiOreDopo');
  /* 15/11 sera · un'immagine di prova («ferma»: niente da animare) non mostra il tasto delle animazioni */
  if (dopo && !rifaiCodaVia.attiva && d.animazioni === false && !d.soloAnimazioni && riuscite && !(lavoro && lavoro.errore) && MODELLI_VIDEO.length && contaRifai(d).anim > 0)
    dopo.innerHTML = `<p class="nota" style="margin-top:12px">Guarda le immagini qui sopra (toccandole si ingrandiscono). Se vanno bene:</p>
      <button class="btn oro piena" data-fai="rifaiOreAnima">${icona('anima', 18)}Faccio le ${contaRifai(d).anim} animazioni · ≈ ${euro(costoAnimOre(d))}</button>`;
}
async function rifaiOreAnima(){
  const d = chiediRifaiOre.d; if (!d) return;
  const b = document.querySelector('[data-fai="rifaiOreAnima"]'); if (b) b.hidden = true;
  await rifaiOreVia.call(null, Object.assign({}, d, {soloAnimazioni: true, animazioni: true}));
}
async function creaRichiestaVia(){
  const d = chiediCrea.d; if (!d) return;
  const b = document.querySelector('[data-fai="creaRichiestaVia"]'); if (b) b.hidden = true;
  creaFatti.add(d.chiave); scrivi('atm-crea-fatti', [...creaFatti]);
  const t = setInterval(() => rapportoLavoro(), 20000);
  try {
    let o = d;
    if (d.bozzaNord){
      const r = await fetch(d.bozzaNord, {cache: 'no-store'}); if (!r.ok) throw new Error('Non trovo la bozza scelta (' + r.status + '): riprova.');
      o = Object.assign({}, d, {bozza: {nord: await r.blob()}, bozzaFinita: !d.rifinisci});
    }
    await creaPaesaggio(o);
  } catch(e) { avviso(e.message, true); }
  finally { clearInterval(t); rapportoLavoro({messaggio: lavoro && lavoro.errore ? 'errore: ' + lavoro.errore : 'finito'}); }
}
async function chiediAggiornaVecchi(d){
  if (!d || !Array.isArray(d.ids) || !d.chiave || aggiornaFatti.has(d.chiave)) return;
  const lista = d.ids.map(id => libreria.find(x => x.id === id)).filter(p => p && !p.yt && p.immagini.giorno);
  if (!lista.length){ rapportoLavoro({messaggio: 'nessuno dei paesaggi chiesti è su questo telefono'}); return; }
  const righe = [];
  for (const p of lista){ const st = await strettaDi(p); righe.push({p, st, costo: await costoAggiorna(p, st)}); }
  const tot = righe.reduce((a, r) => a + r.costo, 0);
  apriFoglio(`<h3 style="font:500 16px var(--display);letter-spacing:.12em;text-transform:uppercase;margin:4px 0 4px">Completo i paesaggi vecchi</h3>
    <p class="nota" style="margin-top:0">Claude li porta allo stesso livello di uno creato oggi: immagine larga per le finestrelle, le quattro luci, la vista per il TV, il cielo che scorre, il fumo e le animazioni di giorno e tramonto.</p>
    <ul class="membri">${righe.map(r => `<li><span><b>${esc(r.p.nome)}</b><small>${r.st ? 'immagine delle finestrelle rifatta larga, e tutto quello che manca' : 'tutto quello che manca'}</small></span><span class="prezzo">≈ ${euro(r.costo)}</span></li>`).join('')}</ul>
    <button class="btn oro piena" style="margin-top:14px" data-fai="aggiornaVia">${icona('scintilla', 18)}Avvia · ≈ ${euro(tot)}</button>
    <p class="nota">Ci vuole circa mezz'ora, quasi tutta per le animazioni: tieni il telefono acceso con l'app aperta su questa pagina finché non ha finito.</p>
    <div id="lavoroFoglio"></div>`);
  foglioAperto = 'aggiorna';
  chiediAggiornaVecchi.righe = righe; chiediAggiornaVecchi.chiave = d.chiave;
  rapportoLavoro({messaggio: 'in attesa di «Avvia»', costo: Math.round(tot * 100) / 100, paesaggi: righe.map(r => r.p.nome + (r.st ? ' (largo)' : ''))});
}
/* 11/11 · RIFARE ALCUNI VIDEO (Maurizio: «facciamolo», sui tramonti quasi fermi). Claude manda «rifaiAnim» {ids, ore, chiave}:
   il telefono mostra quali video rifà e quanto costa, e parte solo al tocco di «Avvia» */
let rifaiAnimFatti = new Set(leggi('atm-rifai-anim-fatti', []));
/* ⚠ 16/11 sera · «clip» (Maurizio: «dobbiamo far muovere di più il gatto, a costo di rifare animazioni»): un video corto da
   un'immagine qualsiasi preparata da Claude (un ritaglio del dipinto, il gatto in grande), che parte e torna sulla stessa
   immagine. Non tocca il paesaggio: va in «finestre/banco/clip-<chiave>-<n>.mp4» e Claude lo mette nel video.
   {chiave, titolo, perche, immagine (indirizzo), fine ('stessa' o indirizzo), secondi, pezzi: [{prompt, immagine?}]}
   (6.80: ogni pezzo può avere la sua immagine: i due camini, il gatto, nella stessa richiesta) */
let clipFatti = new Set(leggi('atm-clip-fatti', []));
/* 17/11 · un video corto già arrivato in banco (da un tentativo fermato a metà) non si rifà e non si paga di nuovo */
const nomeClip = (d, k) => 'clip-' + bardSlug(d.chiave) + '-' + (k + 1) + '.mp4';
async function clipGiaFatta(d, k){
  try { const r = await fetch(SUPABASE_URL + '/storage/v1/object/public/dmaster-media/finestre/banco/' + nomeClip(d, k) + '?t=' + Date.now(), {method: 'HEAD', cache: 'no-store'}); return r.ok; }
  catch(e) { return false; }
}
async function chiediClip(d){
  if (!d || !d.chiave || !Array.isArray(d.pezzi) || !d.pezzi.length || !(d.immagine || d.pezzi.every(x => x.immagine)) || clipFatti.has(d.chiave)) return;
  if (lavoro && !lavoro.finito) return;
  const mv = MODELLI_VIDEO.find(x => x.id === (d.modello || 'omni12-1080p')) || MODELLI_VIDEO.find(x => x.id === imp.video.modello) || MODELLI_VIDEO[0]; if (!mv) return;
  const gia = await Promise.all(d.pezzi.map((x, k) => clipGiaFatta(d, k)));
  if (gia.every(Boolean)){ clipFatti.add(d.chiave); scrivi('atm-clip-fatti', [...clipFatti]); return; }
  const sec = Math.max(4, Math.min(10, +d.secondi || 10)), tot = mv.euroSecondo * sec * gia.filter(g => !g).length;
  apriFoglio(`<h3 style="font:500 16px var(--display);letter-spacing:.12em;text-transform:uppercase;margin:4px 0 4px">${esc(d.titolo || 'Video corto')}</h3>
    <p class="nota" style="margin-top:0">${esc(d.perche || 'Claude ha chiesto un video corto.')}</p>
    <ul class="membri">${d.pezzi.map((x, k) => `<li><span><b>${k + 1} · ${esc(x.nome || 'video')}</b><small>${gia[k] ? 'già fatto: non si rifà' : esc(x.notaIt || '') + ' · ' + sec + ' s con ' + esc(mv.nome)}</small></span></li>`).join('')}</ul>
    <button class="btn oro piena" style="margin-top:14px" data-fai="clipVia">${icona('anima', 18)}Avvia · ≈ ${euro(tot)}</button>
    <p class="nota">Ogni video richiede qualche minuto: tieni il telefono acceso con l'app aperta su questa pagina finché non ha finito.</p>
    <div id="lavoroFoglio"></div>`);
  foglioAperto = 'clip'; chiediClip.d = d; chiediClip.mv = mv; chiediClip.sec = sec; chiediClip.gia = gia;
  rapportoLavoro({messaggio: 'clip: in attesa di «Avvia»', costo: Math.round(tot * 100) / 100});
}
async function clipVia(){
  const d = chiediClip.d, mv = chiediClip.mv, sec = chiediClip.sec; if (!d) return;
  if (!imp.chiavi.google){ avviso('Serve la chiave Google (Gemini) nelle Impostazioni.', true); rapportoLavoro({messaggio: 'manca la chiave Google'}); return; }
  const b = document.querySelector('[data-fai="clipVia"]'); if (b) b.hidden = true;
  const t = setInterval(() => rapportoLavoro(), 20000);
  try {
    await conLavoro('clip', async L => {
      const prendi = async u => { for (let g = 0; ; g++){ try { const r = await fetch(u, {cache: 'no-store'}); if (!r.ok) throw Object.assign(new Error('Non trovo l\'immagine di partenza (' + r.status + ')'), {http: 1}); return await r.blob(); }
        catch(e) { if (e.http || g >= 3) throw e.http ? e : new Error('Non riesco a prendere l\'immagine di partenza (rete): riprova con una rete più stabile.'); await new Promise(ok => setTimeout(ok, 4000 * (g + 1))); } } };
      const prese = {}, prendiUna = u => prese[u] || (prese[u] = prendi(u).catch(e => { delete prese[u]; throw e; }));   /* 17/11 sera: una sola volta anche se la chiedono insieme */
      const pc = d.pezzi.map(() => 0);
      let fila = Promise.resolve();                                 /* 17/11 · gli invii uno alla volta */
      const invia = f => { const p = fila.then(f); fila = p.catch(() => {}); return p; };
      let filaGiu = Promise.resolve();                              /* 17/11 sera · anche i trasferimenti grossi (video giù e su) */
      const scarica = f => { const p = filaGiu.then(f); filaGiu = p.catch(() => {}); return p; };
      /* 17/11 sera · l'id che Google dà a ogni video si tiene sul telefono finché il video non è in banco: se il telefono
         lo perde scaricandolo, al nuovo «Avvia» si riprende quello stesso video (già pagato) invece di farne un altro */
      const chiaveId = k => 'atm-clip-id-' + bardSlug(d.chiave) + '-' + (k + 1);
      const uno = async k => {
        const x = d.pezzi[k], kp = 'clip-' + (k + 1), eti = (d.titolo || 'Video') + ' · ' + (k + 1) + (x.nome ? ' ' + x.nome : '');
        if ((chiediClip.gia || [])[k] || await clipGiaFatta(d, k)){ passo(kp, 'fatto', eti + ': già fatto'); return; }
        const foto = await prendiUna(x.immagine || d.immagine), fF = x.fine || d.fine, fine = fF === 'stessa' ? foto : fF ? await prendiUna(fF) : null;
        passo(kp, 'ora', eti + ': in coda…');
        let senzaFine = false;
        for (let giro = 0; ; giro++){
          try {
            const ripresa = leggi(chiaveId(k), null);
            const mp4 = await Ai.anima({chiave: imp.chiavi.google, modello: mv.id, foto, fotoFine: fine, secondi: sec, tv: true, prompt: x.prompt, invia, scarica, ripresa,
              avviato: id => { scrivi(chiaveId(k), id); rapportoLavoro(); },
              promptSenzaFine: fine ? (x.promptSenzaFine || x.prompt) : null, senzaFine: () => { senzaFine = true; },
              progresso: (v, st) => { pc[k] = v; passo(kp, 'ora', eti + ': ' + (st === 'invio' ? 'lo mando' : st === 'riprovo' ? 'la rete è caduta, riprovo fra 10 s' : st === 'riprendo' ? 'riprendo quello di prima (già pagato)' : st === 'scarico' ? 'lo scarico' : st === 'riscarico' ? 'la rete è caduta, lo riscarico' : 'lo sta girando') + '… ' + Math.round(v) + '%'); }});
            const nome = nomeClip(d, k);
            for (let g = 0; ; g++){                                 /* 17/11 sera · il caricamento in banco si riprova */
              passo(kp, 'ora', eti + ': lo metto da parte per Claude…' + (g ? ' (di nuovo)' : ''));
              try {
                const r = await scarica(() => fetch(SUPABASE_URL + '/storage/v1/object/dmaster-media/finestre/banco/' + nome, {method: 'POST',
                  headers: {apikey: SUPABASE_CHIAVE_PUBBLICA, Authorization: 'Bearer ' + SUPABASE_CHIAVE_PUBBLICA, 'Content-Type': 'video/mp4', 'x-upsert': 'true'}, body: mp4}));
                if (!r.ok) throw new Error('Video non salvato (' + r.status + ')');
                break;
              } catch(e) { if (g >= 4) throw new Error('Il video è fatto ma non riesco a metterlo da parte (rete): premi di nuovo «Avvia», lo riprende senza rifarlo.'); await new Promise(ok => setTimeout(ok, 5000 * (g + 1))); }
            }
            try { localStorage.removeItem(chiaveId(k)); } catch(e) {}
            passo(kp, 'fatto', eti + (senzaFine ? ' (senza immagine di fine)' : '') + ': Claude lo mette nel video');
            return;
          } catch(e) {
            /* il video di prima non c'è più o Google non l'ha fatto: si dimentica l'id e se ne chiede uno nuovo (una volta) */
            if ((e.tipo === 'perso' || e.tipo === 'fallito') && leggi(chiaveId(k), null)){ try { localStorage.removeItem(chiaveId(k)); } catch(e2) {} if (e.tipo === 'perso' && giro < 1) continue; }
            if (e.tipo !== 'troppe' || giro >= 4) { passo(kp, 'errore', eti + ': ' + e.message); throw e; }
            for (let s2 = 60 + 30 * giro; s2 > 0; s2 -= 5){ passo(kp, 'ora', eti + ': Google chiede di rallentare, riprovo fra ' + s2 + ' s…'); await new Promise(ok => setTimeout(ok, 5000)); } }
        }
      };
      /* 17/11 · un pezzo che sbaglia non ferma gli altri (prima il lavoro si chiudeva e i cinque in volo restavano senza
         telefono acceso): si aspettano tutti, poi si dice quali mancano; al nuovo «Avvia» si rifanno solo quelli */
      const tutti = [];
      for (let k = 0; k < d.pezzi.length; k++){ tutti.push(uno(k)); if (k < d.pezzi.length - 1) await new Promise(ok => setTimeout(ok, 3000)); }
      const esiti = await Promise.allSettled(tutti), male = esiti.map((e, k) => e.status === 'rejected' ? k : -1).filter(k => k >= 0);
      if (male.length){
        const e0 = esiti[male[0]].reason, e = new Error((male.length === 1 ? 'Non è riuscito il video ' : 'Non sono riusciti i video ') + male.map(k => k + 1).join(', ') + ': ' + (e0 && e0.message || e0)
          + (male.length < d.pezzi.length ? ' Gli altri sono fatti: chiudi e riapri l\'app e premi di nuovo «Avvia», rifà solo quelli che mancano.' : ''));
        e.tipo = e0 && e0.tipo; throw e;
      }
    });
    if (lavoro && lavoro.fatto){ clipFatti.add(d.chiave); scrivi('atm-clip-fatti', [...clipFatti]); }
    rapportoLavoro({messaggio: lavoro && lavoro.fatto ? 'clip: finito' : 'clip: fermato: ' + (lavoro && lavoro.errore)});
  } finally { clearInterval(t); }
}
function chiediRifaiAnim(d){
  if (!d || !Array.isArray(d.ids) || !Array.isArray(d.ore) || !d.chiave || rifaiAnimFatti.has(d.chiave)) return;
  if (lavoro && !lavoro.finito) return;
  const mv = MODELLI_VIDEO.find(x => x.id === imp.video.modello) || MODELLI_VIDEO[0]; if (!mv) return;
  const video = [];
  for (const id of d.ids){ const p = libreria.find(x => x.id === id); if (!p || p.yt) continue;
    for (const tv of [false, true]) for (const ora of d.ore) if (p.immagini[(tv ? 'est-' : '') + ora]) video.push({p, tv, ora}); }
  if (!video.length){ rapportoLavoro({messaggio: 'nessuno dei video chiesti è su questo telefono'}); return; }
  const uno = mv.euroSecondo * secondiGiro(), tot = uno * video.length;
  const perP = [...new Set(video.map(v => v.p))];
  apriFoglio(`<h3 style="font:500 16px var(--display);letter-spacing:.12em;text-transform:uppercase;margin:4px 0 4px">Rifaccio ${video.length} video</h3>
    <p class="nota" style="margin-top:0">${esc(d.perche || 'Claude ha chiesto di rifare questi video.')}</p>
    <ul class="membri">${perP.map(p => { const n = video.filter(v => v.p === p); return `<li><span><b>${esc(p.nome)}</b><small>${[...new Set(n.map(v => NOME_ORA[v.ora]))].join(', ')} · finestrelle${n.some(v => v.tv) ? ' e TV' : ''}</small></span><span class="prezzo">≈ ${euro(uno * n.length)}</span></li>`; }).join('')}</ul>
    <button class="btn oro piena" style="margin-top:14px" data-fai="rifaiAnimVia">${icona('anima', 18)}Avvia · ≈ ${euro(tot)}</button>
    <p class="nota">Ogni video richiede qualche minuto: tieni il telefono acceso con l'app aperta su questa pagina finché non ha finito. Poi il cucitore li rende senza salto al giro.</p>
    <div id="lavoroFoglio"></div>`);
  foglioAperto = 'rifaiAnim'; chiediRifaiAnim.video = video; chiediRifaiAnim.chiave = d.chiave;
  rapportoLavoro({messaggio: 'in attesa di «Avvia»', costo: Math.round(tot * 100) / 100, video: video.map(v => v.p.nome + ' · ' + (v.tv ? 'TV ' : '') + v.ora)});
}
async function rifaiAnimVia(){
  const video = chiediRifaiAnim.video || [], chiave = chiediRifaiAnim.chiave; if (!video.length) return;
  if (!imp.chiavi.google){ avviso('Serve la chiave Google (Gemini) nelle Impostazioni.', true); rapportoLavoro({messaggio: 'manca la chiave Google'}); return; }
  const b = document.querySelector('[data-fai="rifaiAnimVia"]'); if (b) b.hidden = true;
  const t = setInterval(() => rapportoLavoro(), 20000);
  try {
    await conLavoro('rifaiAnim', async L => {
      for (const {p, tv, ora} of video){
        const pre = tv ? 'est-' : '', img = p.immagini[pre + ora]; L.p = p; L.anteprime[pre + ora] = {url: img};
        try { await faiAnimazione(p, await (await fetch(img)).blob(), ora, imp.elementi, tv); aggiornaInLibreria(p); rapportoLavoro(); }
        catch(e) { passo(pre + 'anim-' + ora, 'errore', p.nome + ' · ' + (tv ? 'TV · ' : '') + 'Animazione ' + NOME_ORA[ora] + ': ' + e.message); segnala(e); if (e.tipo === 'credito' || e.tipo === 'chiave') throw e; }
      }
    });
    if (lavoro && lavoro.fatto){ rifaiAnimFatti.add(chiave); scrivi('atm-rifai-anim-fatti', [...rifaiAnimFatti]); }
    rapportoLavoro({messaggio: lavoro && lavoro.fatto ? 'finito' : 'fermato: ' + (lavoro && lavoro.errore)});
  } finally { clearInterval(t); }
}
async function aggiornaVecchiVia(){
  const righe = chiediAggiornaVecchi.righe || [], chiave = chiediAggiornaVecchi.chiave; if (!righe.length) return;
  const b = document.querySelector('[data-fai="aggiornaVia"]'); if (b) b.hidden = true;
  const m = Ai.modello(imp.modello);
  if (!imp.chiavi[m.fornitore] || !imp.chiavi.google){ avviso('Servono le chiavi nelle Impostazioni → AI e chiavi.', true); rapportoLavoro({messaggio: 'mancano le chiavi'}); return; }
  const t = setInterval(() => rapportoLavoro(), 20000);
  try {
    for (const r of righe){
      if (r.st){ await rifaiLargo(r.p); rapportoLavoro(); }
      if (cosaManca(r.p).length){ await completaPaesaggio(r.p, ''); rapportoLavoro(); }
      if (scena.paesaggio === r.p.id){ Object.assign(scena, scenaDi(r.p)); mandaScena(); }
    }
    aggiornaFatti.add(chiave); scrivi('atm-aggiorna-fatti', [...aggiornaFatti]);
    rapportoLavoro({messaggio: 'finito', resta: righe.map(r => r.p.nome + ': ' + (cosaManca(r.p).join(', ') || 'completo'))});
  } finally { clearInterval(t); }
}
function aggiornaInLibreria(p){
  const i = libreria.findIndex(x => x.id === p.id);
  if (i >= 0) libreria[i] = p; else libreria.unshift(p);
  if (scena.paesaggio === p.id){ Object.assign(scena, scenaDi(p)); mandaScena(); }
}

async function crea(){
  const nome = ($('#creaNome').value.trim() || $('#creaDesc').value.trim().split(/[,.]/)[0].slice(0, 40) || 'Paesaggio');
  const descrizione = $('#creaDesc').value.trim();
  if (!descrizione){ avviso('Scrivi che cosa si vede, o tocca un\'idea.', true); return; }
  return creaPaesaggio({nome, descrizione, stile: imp.stile});
}
/* o: {nome, descrizione, stile, interno, centro (l'elemento al centro delle finestrelle), descEst (quello del TV), parole} */
/* 13/11 notte · o.bozzaFinita: la bozza scelta è già a piena qualità (4K) e diventa l'immagine vera, senza rifarla;
   o.oraBase: l'ora della bozza (la taverna: «notte»), le altre si ricavano da lei; o.modello/o.qualita/o.grande valgono per
   tutto il paesaggio; o.inPiu: il testo di realismo della bozza, aggiunto a luci e TV; o.vistaEst: da dove si guarda il TV */
async function creaPaesaggio(o){
  const {nome, descrizione} = o, stile = o.stile || imp.stile, interno = !!o.interno, oraBase = o.oraBase || 'giorno';
  const m = Ai.modello(o.modello || imp.modello);
  if (!imp.chiavi[m.fornitore]){ avviso('Serve la chiave ' + (m.fornitore === 'google' ? 'Google' : 'OpenAI') + ': mettila nelle Impostazioni.', true); return; }
  creaCon = {modello: o.modello, qualita: o.qualita, grande: !!o.grande, inPiu: o.inPiu || '', giro: o.giro || null};
  try { await conLavoro('crea', async L => {
    const parole = [...new Set([...(o.parole || []), ...paroleChiave(nome, descrizione), ...(interno ? ['interno'] : [])])].slice(0, 11);
    if (interno && !parole.includes('interno')) parole[parole.length - 1] = 'interno';
    const p = {id: Date.now().toString(36), tipo: stile, nome, parole, immagini:{}, animati:{}, file:[], fuoco:null, creato: Date.now()};
    const Ora = NOME_ORA[oraBase][0].toUpperCase() + NOME_ORA[oraBase].slice(1);
    passo(oraBase, 'ora', Ora + ': ' + (o.bozzaFinita ? 'prendo la bozza scelta, già a piena qualità' : o.bozza ? 'rifinisco la bozza scelta' + (o.qualitaBase === 'massima' ? ' al livello massimo' : '') : 'lo sto dipingendo') + (o.bozzaFinita ? '' : ' con ' + m.nome) + '…');
    const largo = interno || !!o.bozza || largoPerLeFinestrelle();
    const anteprima = b64 => { L.anteprime[oraBase] = {url:'data:image/png;base64,' + b64, bozza:true}; disegnaLavoro(); };
    const r = o.bozzaFinita ? null : o.bozza
      ? await Ai.modifica({...opzImm(), ...(o.qualitaBase ? {qualita: o.qualitaBase} : {}), prompt: stile === 'lume' ? conInPiu(PROMPT_RIFINISCI_FOTO) : PROMPT_RIFINISCI, foto: o.bozza.nord, misura:'tv', bozza: anteprima})
      : await Ai.crea({...opzImm(), prompt: interno ? promptInterno(descrizione, o.centro || 'the main counter', stile, o.vista, {luce: o.luce, persone: o.persone, lati: o.lati}) : largo ? promptLargo(descrizione, stile) : promptBase(descrizione, stile), misura: largo ? 'tv' : undefined, bozza: anteprima});
    const jpg = r ? await inJpeg(b64aBlob(r.b64, r.mime), latoImm()) : await inJpeg(o.bozza.nord, latoImm());
    p.immagini[oraBase] = await caricaLuce(casa, p, oraBase, jpg);
    L.anteprime[oraBase] = {url:p.immagini[oraBase]}; passo(oraBase, 'fatto', Ora); L.p = p;
    const misura = largo ? 'tv' : m.fornitore === 'openai' && r ? r.misura : null;
    const conTv = true, descEst = o.descEst || '';   /* 10/11: la vista del TV la sceglie l'AI (si rifà dal paesaggio, se non piace) */
    if (oraBase !== 'giorno'){
      await faiLuci(p, jpg, ['giorno'], misura, {conTv});
      if (!p.immagini.giorno) throw new Error('La luce del giorno non è riuscita: il paesaggio non è completo. Riprova.');
    }
    aggiornaInLibreria(p);
    await faiLuci(p, jpg, ['alba','tramonto','notte'].filter(x => x !== oraBase && (interno || imp.luci[x])), misura, {conTv});
    aggiornaInLibreria(p);
    await faiProfondita(p, jpg); aggiornaInLibreria(p);
    if (!interno){ await faiComignoli(p, jpg); aggiornaInLibreria(p); }
    if (conTv){ try { await faiVistaEst(p, jpg, descEst, true, o.bozza && o.bozza.est || null, oraBase, o.vistaEst || null, !!o.estFinita); aggiornaInLibreria(p); } catch(e) { passo('est-' + oraBase, 'errore', 'TV · vista verso est: ' + e.message); segnala(e); } }
    if (imp.cielo !== false && !interno){ await faiCieli(p); aggiornaInLibreria(p); }
    /* le animazioni: ogni luce, finestrelle e TV (4/11) */
    if (imp.anima) await animaTutto(p, animMancanti(p));
  }); } finally { creaCon = {}; }
}

function disegnaCrea(){
  /* 10/11: niente più «Più opzioni»: si crea sempre tutto (vedi le regole fisse in cima) */
  const s = $('#s-crea'); const m = Ai.modello(imp.modello), mv = MODELLI_VIDEO.find(x => x.id === imp.video.modello) || MODELLI_VIDEO[0] || {nome:'', euroSecondo:0};
  const unaVista = (m.costo[imp.qualita] || m.costo.alta) * (1 + 3 * 1.15);
  const nVideo = MODELLI_VIDEO.length ? nVideoCrea() : 0;
  const costo = unaVista * 2 + unaVista * 1.3 + mv.euroSecondo * secondiGiro() * nVideo;
  const desc = $('#creaDesc') ? $('#creaDesc').value : '', nome = $('#creaNome') ? $('#creaNome').value : '';
  const manca = !imp.chiavi[m.fornitore];
  s.innerHTML = testa('scintilla', 'Crea', 'Un paesaggio dipinto dall\'AI') + `<div class="problema" hidden></div>
    ${manca ? `<div class="problema fisso">${icona('chiave', 20)}<div><b>Manca la chiave ${m.fornitore === 'google' ? 'Google' : 'OpenAI'}</b><span>Mettila nelle Impostazioni → AI e chiavi.</span><div class="azioni" style="margin-top:8px"><button class="btn piccolo" data-fai="vaiImp">${icona('manopole', 16)}Impostazioni</button></div></div></div>` : ''}
    <div class="sezione">${titolo('occhio', 'Che cosa si vede')}
      <label class="campo"><textarea id="creaDesc" placeholder="Descrivi il paesaggio fuori dalla finestra, anche in poche parole. Oppure tocca un'idea qui sotto.">${esc(desc)}</textarea></label>
      <div class="pillole">${IDEE.map(([n], i) => `<button class="pillola" data-fai="idea" data-v="${i}">${esc(n)}</button>`).join('')}</div></div>
    <div class="sezione">${titolo('tavolozza', 'Stile')}
      <div class="stili">${STILI.map(st => `<button class="stile" data-fai="stile" data-v="${st.id}" aria-pressed="${imp.stile === st.id}"><div class="tela" style="background:${st.tela}"></div><b>${st.nome}</b><small>${st.nota}</small></button>`).join('')}</div></div>
    <div class="sezione"><label class="campo"><span>Nome (facoltativo)</span><input id="creaNome" maxlength="40" placeholder="Vuoto: lo prendo dalla descrizione" value="${esc(nome)}"></label></div>
    <div class="sezione">
      <button class="btn oro piena" data-fai="crea" ${lavoro && !lavoro.finito || manca ? 'disabled' : ''}>${icona('scintilla', 18)}Crea · ≈ ${euro(costo)}</button>
      <p class="nota">Fa tutto da sé: le quattro luci (giorno, alba, tramonto e notte), la vista per il TV, il cielo che scorre${nVideo ? ` e ${nVideo} animazioni (giorno e tramonto, finestrelle e TV; l'alba prende il movimento del tramonto, la notte quello del giorno)` : ''}.</p>
      <p class="nota">Le immagini sono pronte in pochi minuti e puoi già mostrarle.${nVideo ? ' Le animazioni arrivano dopo, una alla volta: qualche minuto ciascuna.' : ''} Tieni il telefono acceso su questa pagina finché non ha finito.</p>
      <div id="lavoroCrea"></div></div>`;
  disegnaLavoro(); aggiornaSpia(); mostraProblema();
}

/* ═══════════ BARD: musiche e suoni della stanza (1/11) ═══════════════════
   Il telefono comanda, suona il TV (G10) o, se scelto nelle Impostazioni, questo telefono.
   La libreria sta nella stanza (file «bard-…», js/bard.js): ce la copia DMaster, o la fa l'AI da qui.
   Durante una Serata di DMaster i suoni li fa il portatile del master e qui si guarda soltanto. */
const ID_TELEFONO = leggi('atm-tel-id', '') || (() => { const id = 'tel-' + Math.random().toString(36).slice(2, 10); scrivi('atm-tel-id', id); return id; })();
let bardStato = Object.assign({}, BARD_PRED, leggi('bard-stato', {}));
let bardLib = [], bardLibStato = 'da caricare', bardOra = null, serataFino = 0, bardTvSuona = null, bardNuovoTipo = 'effetto', bardMinuti = 2;
const inSerata = () => Date.now() < serataFino;
const suonoQui = () => bardStato.dove === ID_TELEFONO;
const lettore = new LettoreBard({tuoniDaSoli: true, quandoCambia: d => { if (d.musica && suonoQui()){ bardOra = d.musica; if (scheda === 'bard') aggiornaBard(); } }});
lettore.applica(bardStato); lettore.suScena(scena); lettore.imposta({qui: suonoQui()});
/* 5/12 · «Come fuori» nel Tempo (js/meteo.js): anche qui, per i suoni del telefono, le anteprime e le scritte */
meteoFuoriArrivato = () => { if (conMeteoFuori(scena)){ scrivi('finestre-scena', scena); lettore.suScena(scena); postaAnteprima({tipo:'scena', scena}); } if (scheda === 'finestre') aggiornaFinestre(); };
setInterval(meteoFuoriArrivato, 60000);
document.addEventListener('pointerdown', () => { if (suonoQui()) lettore.sblocca(); }, {passive: true});
setInterval(() => { lettore.imposta({muto: inSerata()}); if (scheda === 'bard') aggiornaBard(); }, 3000);
/* 13/11: la libreria di Bard si legge subito (non solo aprendo Bard), così il TV riceve i suoni del paesaggio */
setTimeout(() => { if (bardLibStato === 'da caricare' && (casa || CASA_PRIVATA)) caricaBard(); }, 2500);

/* 13/11: le registrazioni dello stesso suono («…-v1», «…-v2») stanno insieme: un suono, più varianti */
const bardDi = tipo => { const per = new Map();
  for (const x of bardLib){ if (x.tipo !== tipo) continue; const g = per.get(x.base);
    if (g){ g.varianti.push(x.url); g.files.push(x.file); } else per.set(x.base, Object.assign({}, x, {id: x.base, varianti: [x.url], files: [x.file]})); }
  return [...per.values()]; };
const voceBard = x => x ? {id: x.id, url: x.url, titolo: x.titolo, varianti: x.varianti || [x.url]} : null;
/* 13/11 · la libreria di Bard anche col link della stanza (prima solo con l'account: Maurizio vedeva «Collega il
   telefono…» e Bard restava vuoto). Col link i file stanno accanto ai paesaggi, nel deposito pubblico. */
async function bardElencoFile(){
  if (CASA_PRIVATA){
    const file = (await Accesso.elenco(CASA_PRIVATA)).filter(f => bardDaNome(f.name));
    const firme = await Accesso.firma(CASA_PRIVATA, file.map(f => f.name), Object.fromEntries(file.map(f => [f.name, f.updated_at || ''])));
    return file.map(f => ({nome: f.name, url: firme[f.name]}));
  }
  const cart = 'finestre/' + await cartellaDi(casa);
  const {data, error} = await clientDeposito().storage.from(DEPOSITO).list(cart, {limit: 1000, search: 'bard-'});
  if (error) throw new Error(error.message);
  return (data || []).filter(f => bardDaNome(f.name)).map(f => ({nome: f.name, url: urlPubblico(cart + '/' + f.name) + '?v=' + (Date.parse(f.updated_at || '') || 0).toString(36)}));
}
async function bardSalvaFile(nome, blob, mime){
  if (CASA_PRIVATA) return Accesso.carica(CASA_PRIVATA, nome, blob, mime);
  const {error} = await clientDeposito().storage.from(DEPOSITO).upload('finestre/' + await cartellaDi(casa) + '/' + nome, blob, {upsert: true, contentType: mime, cacheControl: '31536000'});
  if (error) throw new Error('Caricamento non riuscito: ' + error.message);
}
async function bardTogliFile(nomi){
  if (CASA_PRIVATA) return Accesso.togli(CASA_PRIVATA, nomi);
  const cart = 'finestre/' + await cartellaDi(casa);
  const {error} = await clientDeposito().storage.from(DEPOSITO).remove(nomi.map(n => cart + '/' + n));
  if (error) throw new Error(error.message);
}
async function caricaBard(){
  if (!CASA_PRIVATA && !casa){ bardLibStato = 'Collega il telefono alla tua stanza (Impostazioni → Stanza e schermi) per usare Bard.'; if (scheda === 'bard' || scheda === 'impostazioni') disegnaBard(); return; }
  bardLibStato = 'carico'; if (scheda === 'bard' || scheda === 'impostazioni') disegnaBard();
  try {
    bardLib = (await bardElencoFile()).map(f => Object.assign(bardDaNome(f.nome), {url: f.url})).filter(x => x.url).sort((a, b) => a.titolo.localeCompare(b.titolo, 'it'));
    bardLibStato = 'ok';
    /* gli indirizzi firmati cambiano: lo stato si rifà con quelli nuovi */
    if (bardStato.sottofondo) bardStato.sottofondo = voceBard(bardDi('sottofondo').find(x => x.id === bardStato.sottofondo.id));
    if (bardStato.musica) bardStato.musica.brani = bardDi('musica').map(voceBard);
    bardStato.registrazioni = Object.fromEntries(bardDi('tempo').map(x => [x.id, x.url]));
    const vitaPrima = JSON.stringify(bardStato.suoniVita || {});
    bardStato.suoniVita = Object.fromEntries(bardDi('vita').map(x => [x.id, x.varianti]));
    const autoPrima = JSON.stringify(Object.keys(bardStato.sottofondiAuto || {}).sort());
    bardStato.sottofondiAuto = Object.fromEntries(bardDi('sottofondo').map(x => [x.id, voceBard(x)]));
    lettore.applica(bardStato);
    /* suoni del paesaggio nuovi (appena preparati): anche il TV li deve avere */
    if ((JSON.stringify(bardStato.suoniVita) !== vitaPrima || JSON.stringify(Object.keys(bardStato.sottofondiAuto).sort()) !== autoPrima) && !inSerata()) mandaBard({}, true);
  } catch(e) { bardLibStato = e.message; }
  if (scheda === 'bard' || scheda === 'impostazioni') disegnaBard();
  if (scheda === 'finestre') aggiornaFinestre();   /* 2/12: il tasto Suoni */
}
let invioBard = null;
/* 3/12 · i tasti in due righe (Maurizio: «Muti/Suoni non si capisce»): che cosa comandano e com'è adesso */
const musicaAuto = () => bardStato.musicaAuto !== false && !!bardMusicaAuto(scena, !scena.ora || scena.ora === 'vera' ? oraVera() : scena.ora);   /* 5/12 */
const musicaAccesa = () => bardStato.audio !== false && (bardStato.musicaAuto !== false ? musicaAuto() : !!(bardStato.musica && bardStato.musica.acceso));
const ambienteAcceso = () => bardStato.audio !== false && bardStato.ambiente !== false;
const tastoDue = (el, ic, nome, stato, on) => { if (!el) return; const h = `<span class="riga1">${icona(ic, 18)}${nome}</span><small>${stato}</small>`; if (el.dataset.h !== h){ el.dataset.h = h; el.innerHTML = h; } el.classList.toggle('oro', !!on); };
function tastiAudio(){
  tastoDue($('#btnAccendi'), 'accensione', 'Schermi', scena.acceso ? 'accesi' : 'spenti', scena.acceso);
  for (const pre of ['', 'B']){
    tastoDue($('#btnMusica' + pre), 'nota', 'Musica', musicaAccesa() ? 'accesa' : 'spenta', musicaAccesa());
    tastoDue($('#btnSuoni' + pre), 'altoparlante', 'Suoni', ambienteAcceso() ? 'accesi' : 'spenti', ambienteAcceso()); }
}
const suoniAccesi = () => musicaAccesa() || ambienteAcceso();
function mandaBard(parte, piano = false){
  if (inSerata()){ avviso('Serata in corso: i suoni li comanda DMaster', true); return false; }
  Object.assign(bardStato, parte || {});
  bardStato.registrazioni = Object.fromEntries(bardDi('tempo').map(x => [x.id, x.url]));
  if (bardLibStato === 'ok') bardStato.suoniVita = Object.fromEntries(bardDi('vita').map(x => [x.id, x.varianti]));
  if (bardLibStato === 'ok') bardStato.sottofondiAuto = Object.fromEntries(bardDi('sottofondo').map(x => [x.id, voceBard(x)]));   /* 3/12: il sottofondo che sceglie il paesaggio */
  if (bardLibStato === 'ok') bardStato.musicheAuto = Object.fromEntries(bardDi('musica').map(x => [x.id, voceBard(x)]));   /* 5/12: la musica del paesaggio */
  bardStato.rev = Date.now();
  scrivi('bard-stato', bardStato);
  lettore.applica(bardStato); lettore.imposta({qui: suonoQui()});
  clearTimeout(invioBard);
  if (piano) invioBard = setTimeout(() => canale.manda('bard', bardStato), 160); else canale.manda('bard', bardStato);
  return true;
}
/* 3/12 · una volta sola: la vecchia scena «Mercato in città» aveva lasciato il sottofondo del mercato scelto a mano */
setTimeout(() => { if (leggi('fix-mercato-3-12', false) || inSerata()) return; scrivi('fix-mercato-3-12', true);
  if (bardStato.sottofondoAuto === false && bardStato.sottofondo && bardStato.sottofondo.id === 'd-mercato') mandaBard({sottofondoAuto: true, sottofondo: null}); }, 9000);
function prendiBard(st){
  if (!st || (st.rev || 0) <= (bardStato.rev || 0)) return;
  bardStato = Object.assign({}, BARD_PRED, st); scrivi('bard-stato', bardStato);
  lettore.applica(bardStato); lettore.imposta({qui: suonoQui()});
  if (scheda === 'bard' || scheda === 'impostazioni') disegnaBard();
}

/* ═══ 3/12 · LE SCENE (Maurizio, revisione dell'app: «B»). Una scena = paesaggio + ora + tempo + luci + musica (+ un sottofondo
   in più, se serve): un tocco in cima a Illusionist e cambiano immagine e suono insieme. Prendono il posto delle «atmosfere»
   di Bard (1/11) e stanno nello stesso posto (bardStato.atmosfere), così le vedono tutti i telefoni, DMaster e il TV.
   Le scene senza paesaggio («solo suoni»: grotta, cripta, battaglia…) non toccano le finestre.
   Campi: {id, nome, pid (id del paesaggio), parola (per trovarlo in un'altra stanza), finestre:{ora, meteo, intensita, luci,
   scuri}, sottofondo (id: scelto a mano; se manca lo sceglie il paesaggio), musica:{id, casuale}|null, vita, tempo, med} */
const SCENE_PRONTE = [
  {id:'s-taverna', nome:'Taverna di sera', pid:'mwfposy3', parola:'locanda', finestre:{ora:'tramonto', meteo:'sereno'}, musica:{id:'d-allegra'}},
  {id:'s-deserta', nome:'Taverna deserta', pid:'mwqwluq2', parola:'deserta', finestre:{ora:'notte', meteo:'sereno', luci:{c:1, t:1, l:1}, scuri:false}, musica:{id:'d-notte'}},
  {id:'s-abbazia', nome:'Abbazia all\'alba', pid:'mvuk9h6v', parola:'abbazia', finestre:{ora:'alba', meteo:'nebbia', intensita:.6}, musica:{id:'d-sacro'}},
  /* 3/12 (Maurizio: «Mercato in città: rumori di città ma la vista è lontanissima dalla città»): la città dalle torri si vede da
     lontano, dalla campagna: niente sottofondo del mercato (folla vicina); restano i suoni del paesaggio (campane e cani lontani) */
  {id:'s-citta', nome:'Città all\'orizzonte', pid:'mvuhpg8n', parola:'citta', finestre:{ora:'tramonto', meteo:'sereno'}, musica:{id:'d-malinconia'}},
  {id:'s-viaggio', nome:'In viaggio', pid:'mvsmam8v', parola:'valle', finestre:{ora:'giorno', meteo:'sereno'}, musica:{id:'d-viaggio'}},
  {id:'s-tempesta', nome:'Tempesta', pid:'mvsmam8v', parola:'castello', finestre:{ora:'notte', meteo:'temporale', intensita:.8}, musica:{id:'d-mistero'}},
  {id:'s-notte', nome:'Notte nella valle', pid:'mvsmam8v', parola:'valle', finestre:{ora:'notte', meteo:'nebbia', intensita:.5}, musica:{id:'d-notte'}},
  {id:'s-battaglia', nome:'Battaglia', med:'spade', musica:{id:'d-battaglia'}},
  {id:'s-grotta', nome:'Nella grotta', med:'grotta', sottofondo:'d-grotta', musica:{id:'d-esplorazione'}, vita:false, tempo:false},
  {id:'s-cripta', nome:'Cripta', med:'candela', sottofondo:'d-cripta', musica:{id:'d-orrore'}, vita:false, tempo:false},
  {id:'s-castello', nome:'Festa al castello', med:'castello', sottofondo:'d-castello', musica:{id:'d-festa'}, vita:false, tempo:false},
  /* 5/12 (Maurizio: «collega tutto»): le musiche nuove, ognuna con la sua scena di soli suoni (le finestre non cambiano) */
  {id:'s-scontro', nome:'Scontro finale', med:'grido', musica:{id:'d-boss'}},
  {id:'s-tensione', nome:'Tensione', med:'ringhio', musica:{id:'d-tensione'}},
  {id:'s-vittoria', nome:'Vittoria', med:'scudo', musica:{id:'d-vittoria'}},
  {id:'s-trono', nome:'Sala del trono', med:'castello', sottofondo:'d-castello', musica:{id:'d-corte'}, vita:false, tempo:false},
  {id:'s-bosco', nome:'Bosco incantato', med:'albero', sottofondo:'d-bosco', musica:{id:'d-bosco'}, vita:false, tempo:false},
  {id:'s-porto', nome:'Al porto', med:'onda', sottofondo:'d-porto', musica:{id:'d-porto'}, vita:false, tempo:false},
  {id:'s-mercato', nome:'Al mercato', med:'mercato', sottofondo:'d-mercato', musica:{id:'d-mercato'}, vita:false, tempo:false},
];
/* il paesaggio di una scena: il suo id; se in questa stanza non c'è, il primo con la sua parola (all'aperto o al chiuso come lui);
   le atmosfere di prima avevano solo la parola («taverna») */
function paesaggioDiScena(a){
  if (!a) return null;
  const perId = a.pid && libreria.find(x => x.id === a.pid); if (perId) return perId;
  if (a.parola) return libreria.find(x => !x.yt && (x.parole || []).includes(a.parola)) || null;
  if (a.paesaggio) return libreria.find(x => eInterno(x) && (x.parole || []).includes(a.paesaggio)) || null;
  return null;
}
const sceneMie = () => (bardStato.atmosfere || []);
const sceneTutte = () => { const mie = sceneMie(), via = new Set(bardStato.sceneTolte || []);
  return [...mie, ...SCENE_PRONTE.filter(a => !via.has(a.id) && !mie.some(x => x.id === a.id) && (!a.pid || paesaggioDiScena(a)))]; };
const sceneDi = id => sceneTutte().find(x => x.id === id) || SCENE_PRONTE.find(x => x.id === id) || sceneMie().find(x => x.id === id);
const nomeBrano = id => { const d = BARD_DOTAZIONE.musica.find(x => x.id === id), b = bardDi('musica').find(x => x.id === id); return (b && b.titolo) || (d && d.nome) || ''; };
/* la riga sotto il nome: «notte · Taverna allegra» (o «solo suoni») */
function sottoScena(a){
  const p = paesaggioDiScena(a), f = a.finestre || {};
  const parti = p ? [NOME_ORA[f.ora] || 'come fuori', f.meteo === 'vero' ? 'tempo come fuori' : f.meteo && f.meteo !== 'sereno' ? ((METEO.find(m => m[0] === f.meteo) || [,,''])[2]).toLowerCase() : ''] : ['solo suoni'];
  if (a.musica && a.musica.id) parti.push(nomeBrano(a.musica.id).toLowerCase());
  return parti.filter(Boolean).join(' · ');
}
/* è la scena in onda? (paesaggio, ora e tempo uguali) */
function scenaInOnda(a){
  const p = paesaggioDiScena(a), f = a.finestre || {};
  if (!p) return false;
  return scena.paesaggio === p.id && (scena.ora || 'vera') === (f.ora || 'vera') && (f.meteo === 'vero' ? !!scena.meteoVero : !scena.meteoVero && (scena.meteo || 'sereno') === (f.meteo || 'sereno'));
}
function cartaScena(a){
  const p = paesaggioDiScena(a), f = a.finestre || {}, o = !f.ora || f.ora === 'vera' ? 'giorno' : f.ora;
  const img = p && !p.yt ? (miniDi(p.immagini, o) || miniDi(p.immagini, 'giorno')) : p && p.yt ? `https://i.ytimg.com/vi/${encodeURIComponent(p.yt)}/hqdefault.jpg` : '';
  return `<button class="mini-paes carta-scena${img ? '' : ' solo'}" data-fai="scena" data-v="${esc(a.id)}" aria-pressed="${scenaInOnda(a)}">${img ? `<img alt="" loading="lazy" src="${esc(img)}">` : `<span class="tondo">${medaglione(a.med || medaglioneDaNome(a.nome, 'sottofondo'), 46)}</span>`}<span>${esc(a.nome)}<small>${esc(sottoScena(a))}</small></span></button>`;
}
let firmaScene = '';
function disegnaScene(){
  const el = $('#stripScene'); if (!el) return;
  const tutte = sceneTutte();
  const firma = JSON.stringify([tutte.map(a => [a.id, a.nome, sottoScena(a), scenaInOnda(a)]), libreriaStato, bardLibStato]);
  if (firma === firmaScene) return; firmaScene = firma;
  el.innerHTML = tutte.map(cartaScena).join('') + `<button class="mini-paes carta-scena nuovo" data-fai="scenaNuova">${icona('piu', 20)}<span>Salva questa scena</span></button>`;
}
function applicaScena(a){
  const p = paesaggioDiScena(a), f = a.finestre || null, inOnda = libreria.find(x => x.id === scena.paesaggio);
  /* le finestre: il paesaggio della scena con la sua ora, il suo tempo e le sue luci; una scena «solo suoni» non le tocca
     (le atmosfere di prima senza paesaggio cambiano ora e tempo solo all'aperto: nella taverna non piove) */
  const fin = f ? Object.fromEntries(Object.entries({ora: f.ora || 'vera', meteo: f.meteo || 'sereno', intensita: f.intensita, luci: f.luci, scuri: f.scuri}).filter(([, v]) => v != null)) : null;
  if (fin) Object.assign(fin, {nebbiaSale: false, nebbiaSaleK0: 0, meteoVero: fin.meteo === 'vero'});
  if (fin && fin.meteo === 'vero'){ fin.meteoDove = scena.meteoDove || METEO_DOVE_PRED; delete fin.meteo; delete fin.intensita; fin.vento = null; conMeteoFuori(fin); }
  if (comandaDM()) { if (p || fin) avviso('Le finestre sono in mano a DMaster: cambio solo i suoni', true); }
  else if (p) cambia(Object.assign(scenaDi(p), {acceso: true}, fin || {}));
  else if (fin && !eInterno(inOnda)) cambia(Object.assign({acceso: true}, fin));
  /* i suoni: l'ambiente segue l'immagine; il sottofondo della scena, se ne ha uno, vale al posto di quello del paesaggio */
  const brani = bardDi('musica').map(voceBard), sott = a.sottofondo && bardDi('sottofondo').find(x => x.id === a.sottofondo);
  const i = a.musica ? brani.findIndex(b => b.id === a.musica.id) : -1;
  const ok = mandaBard({audio: true, ambiente: true, sottofondoAuto: !sott, sottofondo: voceBard(sott) || null, musicaAuto: false,
    vita: Object.assign({volume: .55}, bardStato.vita, {acceso: a.vita !== false}),
    tempo: Object.assign({volume: .6}, bardStato.tempo, {acceso: a.tempo !== false}),
    musica: i >= 0 ? {acceso: true, casuale: !!(a.musica && a.musica.casuale), i, brani} : Object.assign({}, bardStato.musica || {}, {acceso: false, brani})});
  if (ok && i >= 0) bardOra = {i, id: brani[i].id};
  const manca = [a.sottofondo && !sott ? 'il sottofondo' : '', a.musica && a.musica.id && i < 0 ? 'la musica' : ''].filter(Boolean);
  if (manca.length && ok) avviso('Scena: ' + a.nome + ' · manca ' + manca.join(' e ') + ' (Impostazioni → Suoni della stanza)', true);
  else if (ok || p || fin) avviso('Scena: ' + a.nome);
  firmaScene = ''; disegnaScene();
  if (scheda === 'bard' || scheda === 'impostazioni') disegnaBard();
}
/* la scena di adesso, per «Salva questa scena» */
function scenaDiAdesso(nome, soloSuoni){
  const m = bardStato.musica || {}, brani = bardDi('musica'), ora = bardOra && brani.find(b => b.id === bardOra.id);
  const p = !soloSuoni && libreria.find(x => x.id === scena.paesaggio);
  const a = {id: 'm' + Date.now().toString(36), nome: String(nome).trim().slice(0, 30),
    sottofondo: bardStato.sottofondoAuto === false && bardStato.sottofondo ? bardStato.sottofondo.id : null,
    musica: m.acceso ? {id: ora ? ora.id : (m.brani && m.brani[m.i || 0] ? m.brani[m.i || 0].id : null), casuale: !!m.casuale} : null,
    tempo: !!(bardStato.tempo && bardStato.tempo.acceso), vita: vitaOn(), finestre: null};
  if (p){ a.pid = p.id; a.parola = (p.parole || [])[0] || null;
    a.finestre = {ora: scena.ora || 'vera', meteo: scena.meteoVero ? 'vero' : scena.meteo || 'sereno', intensita: scena.intensita ?? .75};
    if (haInterruttori(p)){ a.finestre.luci = Object.assign({t: 1, l: 1, c: 1}, scena.luci || {}); a.finestre.scuri = !!scena.scuri; } }
  else a.med = medaglioneDaNome(a.nome, 'sottofondo');
  return a;
}
function apriSalvaScena(){
  const p = libreria.find(x => x.id === scena.paesaggio), m = bardStato.musica || {};
  const brano = m.acceso && bardOra ? nomeBrano(bardOra.id) : '';
  const cosa = [p ? p.nome : '', NOME_ORA[scena.ora] || 'come fuori', ((METEO.find(x => x[0] === scena.meteo) || [,,'sereno'])[2]).toLowerCase(), brano ? 'musica «' + brano + '»' : 'senza musica'].filter(Boolean).join(' · ');
  apriFoglio(`<h3 class="foglio-titolo">Salva questa scena</h3>
    <p class="nota" style="margin-top:0">Come è adesso: ${esc(cosa)}${bardStato.sottofondoAuto === false && bardStato.sottofondo ? ' · sottofondo «' + esc(bardStato.sottofondo.titolo) + '»' : ''}. Con un tocco la ritrovi, immagine e suono insieme.</p>
    <label class="campo"><span>Nome</span><input id="scenaNome" maxlength="30" placeholder="es. Arrivo alla locanda, Notte di tempesta"></label>
    <div class="pannello" style="padding:2px 14px">${interruttore('scenaSolo', 'altoparlante', 'Solo i suoni', 'Non cambia il paesaggio: per grotte, cripte, battaglie', !p)}</div>
    <button class="btn oro piena" style="margin-top:12px" data-fai="scenaSalva">${icona('spunta', 18)}Salva</button>`);
  foglioAperto = 'scena-salva';
}
function apriGestisciScene(){
  const mie = sceneMie(), via = new Set(bardStato.sceneTolte || []);
  apriFoglio(`<h3 class="foglio-titolo">Le scene</h3>
    <ul class="membri">${sceneTutte().map(a => `<li><span><b>${esc(a.nome)}</b><small>${esc(sottoScena(a))}${mie.some(x => x.id === a.id) ? ' · tua' : ''}</small></span><button class="btn piccolo pericolo" data-fai="scenaTogli" data-v="${esc(a.id)}">Togli</button></li>`).join('')}</ul>
    ${via.size ? `<button class="btn piena" style="margin-top:10px" data-fai="sceneRimetti">${icona('ricarica', 18)}Rimetti le scene pronte (${via.size})</button>` : ''}
    <p class="nota">Per cambiare una scena: mettila in onda, sistema immagine e suoni, poi «Salva questa scena» con lo stesso nome.</p>`);
  foglioAperto = 'scene';
}
/* il sottofondo che suona adesso (quello del paesaggio, o quello scelto a mano) */
const sottofondoAdesso = () => bardSottofondoAdesso(bardStato, scena, !scena.ora || scena.ora === 'vera' ? oraVera() : scena.ora);
function apriSceltaSottofondo(){
  const auto = bardStato.sottofondoAuto !== false, so = bardStato.sottofondo, adesso = sottofondoAdesso();
  apriFoglio(`<h3 class="foglio-titolo">Sottofondo</h3>
    <p class="nota" style="margin-top:0">Di solito lo sceglie il paesaggio (grotta, cripta, mercato, porto…). Qui puoi metterne uno a mano: vale finché cambi paesaggio.</p>
    <div class="pannello" style="padding:2px 14px">${interruttore('bardSottAuto', 'quadro', 'Lo sceglie il paesaggio', auto ? (adesso ? 'Adesso: ' + adesso.titolo : 'Adesso nessuno: il paesaggio ha già i suoi suoni') : 'Tocca per tornare automatico', auto)}</div>
    <div class="pads c5" style="margin-top:12px">${bardDi('sottofondo').map(x => pad('bardSott', x.id, medDi(x), x.titolo, !auto && !!(so && so.id === x.id), 40)).join('')}
      ${pad('bardSott', '', 'spente', 'Nessuno', !auto && !so, 40)}</div>`);
  foglioAperto = 'sottofondo';
}
/* 3/12 · cambiare paesaggio a mano rimette l'ambiente a seguire l'immagine (suoni del paesaggio, del tempo e il suo sottofondo) */
/* 5/12 · la musica e il paesaggio (Maurizio: cambiando paesaggio «si ferma»; nella taverna animata, di giorno e al
   tramonto, una musica allegra di taverna non troppo forte): torna la musica del paesaggio (js/bard.js, bardMusicaAuto) */
function musicaSegue(){
  if (inSerata() || comandaDM()) return;
  mandaBard({musicaAuto: true, musica: Object.assign({}, bardStato.musica || {}, {acceso: false})});
}
function ambienteSegue(){
  if (inSerata() || comandaDM()) return;
  const t = bardStato.tempo || {};
  if (bardStato.sottofondoAuto === false || !vitaOn() || !t.acceso)
    mandaBard({sottofondoAuto: true, sottofondo: null, vita: Object.assign({volume: .55}, bardStato.vita, {acceso: true}), tempo: Object.assign({volume: .6}, t, {acceso: true})}, true);
}

/* ── la console della serata (riordino-259 di DMaster): in serata Bard diventa la tastiera dei suoni del master.
   DMaster manda lo stato («console»), il telefono manda i comandi («consoleComando»); il suono esce dal portatile. */
let consoleStato = null, consoleIl = 0, consoleFirma = '', bardCasse = [], bardUscitaTv = '';
const ORE_CONSOLE = [['vera', 'orologio', 'Come fuori'], ['alba', 'alba', 'Alba'], ['giorno', 'sole', 'Giorno'], ['tramonto', 'tramonto', 'Tramonto'], ['notte', 'luna', 'Notte']];
function chiediConsole(){ if (inSerata()) canale.manda('consoleChiedi', {}); }
setInterval(() => { if (scheda === 'bard' && inSerata()) chiediConsole(); }, 20000);
function suConsole(d){
  if (d.chiusa){ consoleStato = null; consoleIl = 0; }
  else { consoleStato = Object.assign({}, consoleStato || {}, d, d.paesaggi ? {} : {paesaggi: (consoleStato && consoleStato.paesaggi) || []}); consoleIl = Date.now(); }
  if (scheda === 'bard' || scheda === 'impostazioni') disegnaBard();
}
function comando(c){
  if (!canale.manda('consoleComando', c)) { avviso('DMaster non è collegato', true); return; }
  navigator.vibrate && navigator.vibrate(15);
}
function disegnaConsole(s){
  const c = consoleStato, vivo = c && Date.now() - consoleIl < 15000;
  const sc = c && c.scontro;
  const firma = c ? JSON.stringify([c.scena ? [c.scena.id, c.scena.titolo, (c.scena.appunti || '').length, (c.scena.leggi || '').length] : null, sc ? [sc.turno, sc.round, sc.attivo, sc.voci.map(v => [v.id, v.pf, v.aTerra])] : null, c.tempo && c.tempo.map(t => t.id), (c.qui || []).map(x => x.id), (c.sempre || []).map(x => x.id), (c.adesso || []).map(x => x.id), !!c.finestre, (c.paesaggi || []).map(p => p.id), vivo]) : 'vuota';
  if (s.dataset.console === firma && s.innerHTML){ aggiornaConsole(s); return; }
  s.dataset.console = firma;
  const effetto = x => pad('conEffetto', x.id, x.med || medaglioneDaNome(x.nome), x.nome, false, 46, x.tasto);
  s.innerHTML = testa('liuto', 'Bard', 'Console della serata') + `
    <div class="dove-suona">${icona('altoparlante', 18)}<span>${vivo ? 'Suona dal <b>portatile di DMaster</b>: qui comandi tu' : 'Aspetto DMaster… (la Serata deve essere aperta sul portatile)'}</span></div>
    ${!c ? '' : `
    <button class="btn pericolo piena" data-fai="conFerma" style="margin-top:6px">${icona('chiudi', 18)}Ferma tutto</button>
    ${sc ? `<div class="sezione">${titolo('fulmine', 'Scontro', 'round ' + sc.round + (sc.attivo ? '' : ' · fermo'))}
      <div class="ordine">${sc.voci.map(v => { const k = v.pfMax ? Math.max(0, Math.min(100, Math.round((v.pf ?? 0) / v.pfMax * 100))) : 0;
        return `<button class="riga-scontro${sc.turno === v.id ? ' turno' : ''}${v.aTerra ? ' aterra' : ''}${v.pg ? ' pg' : ''}" data-fai="conNemico" data-v="${esc(v.id)}">
          <span class="ini">${v.iniziativa ?? '–'}</span><span class="nome">${sc.turno === v.id ? '▶ ' : ''}${esc(v.nome)}${v.aTerra ? ' · a terra' : ''}</span>
          <span class="pf">${v.pf != null ? v.pf + (v.pfMax ? '/' + v.pfMax : '') : '—'}${v.ca != null ? ' · CA ' + v.ca : ''}</span>
          ${v.pfMax ? `<i class="barra"><b style="width:${k}%"></b></i>` : ''}</button>`; }).join('')}</div>
      <div class="azioni"><button class="btn" data-fai="conTurno" data-v="indietro">${icona('indietro', 18)}Indietro</button><button class="btn oro" data-fai="conTurno" data-v="avanti">Prossimo${icona('freccia', 18)}</button></div>
      <p class="nota">Tocca un nemico per togliergli o ridargli punti ferita, o metterlo a terra: finisce nel diario. I PF dei personaggi li tengono i giocatori.</p></div>` : ''}
    ${c.scena && (c.scena.leggi || c.scena.appunti) ? gruppo('con-scena', 'quadro', c.scena.titolo || 'La scena', 'sul leggio', `
      ${c.scena.appunti ? `<div class="blocco"><span>I tuoi appunti</span><p class="appunti">${esc(c.scena.appunti)}</p></div>` : ''}
      ${c.scena.leggi ? `<div class="blocco"><span>Da leggere al tavolo</span><p class="da-leggere">${esc(c.scena.leggi)}</p></div>` : ''}`) : ''}
    <div class="sezione">${titolo('nuvola', 'Tempo', 'finestre e suono insieme')}
      <div class="pads c5">${(c.tempo || []).map(t => pad('conTempo', t.id, MEDAGLIONI[t.id] ? t.id : 'pioggia', t.nome, !!t.acceso, 46)).join('')}</div>
      <div class="pannello" style="margin-top:10px;padding:2px 14px">
        ${cursore('conVolTempo', 'altoparlante', 'Volume', 0, 100, Math.round((c.volTempo ?? .6) * 100), Math.round((c.volTempo ?? .6) * 100) + '%')}
        ${interruttore('conChiuso', 'porta', 'Al chiuso', 'Il tempo si sente da fuori, attutito', !!c.attutito)}</div></div>
    ${(c.qui || []).length ? `<div class="sezione">${titolo('onda', c.nomeLuogo ? 'Qui · ' + c.nomeLuogo : 'Qui')}
      <div class="suoni">${c.qui.map(x => `<button class="suono con-med" data-fai="conQui" data-v="${esc(x.id)}" aria-pressed="${!!x.acceso}">${medaglione(x.musica ? 'liuto' : medaglioneDaNome(x.nome, 'sottofondo'), 28)}${x.principale ? '★ ' : ''}${esc(x.nome)}</button>`).join('')}</div></div>` : ''}
    <div class="sezione">${titolo('fulmine', 'Effetti', 'sempre')}<div class="pads c5">${(c.sempre || []).map(effetto).join('')}</div>
      ${(c.adesso || []).length ? `<h2 class="titolo" style="margin-top:14px">${icona('stella', 16)}Adesso<small>${esc(c.perche || '')}</small></h2><div class="pads c5">${c.adesso.map(effetto).join('')}</div>` : ''}
      <div class="pannello" style="margin-top:10px">${cursore('conVolEff', 'altoparlante', 'Volume', 0, 100, Math.round((c.volEffetti ?? .8) * 100), Math.round((c.volEffetti ?? .8) * 100) + '%')}</div></div>
    ${c.finestre ? `<div class="sezione">${titolo('bifora', 'Illusionist')}
      <button class="btn piena${c.finestre.acceso ? ' oro' : ''}" data-fai="conAccese" style="margin-bottom:8px">${icona('accensione', 18)}<span>${c.finestre.acceso ? 'Accese · tocca per spegnere' : 'Spente · tocca per accendere'}</span></button>
      <div class="pads c5">
        ${ORE_CONSOLE.map(([v, , t]) => pad('conOra', v, v, t, c.finestre.ora === v, 46)).join('')}</div>
      ${(c.paesaggi || []).length ? `<div class="griglia" style="margin-top:12px;grid-template-columns:repeat(auto-fill,minmax(78px,1fr))">${c.paesaggi.map(p => `<button class="carta" data-fai="conPaesaggio" data-v="${esc(p.id)}" aria-pressed="${c.finestre.paesaggio === p.id}"><img loading="lazy" alt="" src="${esc(p.img)}"><span class="su"><b>${esc(p.nome)}</b></span></button>`).join('')}</div>` : ''}</div>` : ''}
    <p class="nota">Gli stessi comandi della console di DMaster (tasto R): il portatile resta libero per la storia.</p>`}`;
  let tv = null, te = null;
  legaCursore('conVolTempo', (v, o) => { o.textContent = v + '%'; clearTimeout(tv); tv = setTimeout(() => comando({azione: 'volTempo', valore: v / 100}), 150); });
  legaCursore('conVolEff', (v, o) => { o.textContent = v + '%'; clearTimeout(te); te = setTimeout(() => comando({azione: 'volEffetti', valore: v / 100}), 150); });
  aggiornaSpia();
}
let nemicoModo = 'togli';
const schede = {};
function suScheda(d){ if (!d || !d.id) return; schede[d.id] = d; if (foglioAperto && foglioAperto.nemico === d.id) apriNemico(d.id, true); }
function htmlScheda(sch){
  if (!sch) return '<p class="nota">Carico la scheda…</p>';
  const num = [['CA', sch.ca], ['PF', sch.pf != null ? sch.pf + (sch.pfMax ? '/' + sch.pfMax : '') : null], ['Per colpire', sch.attacco != null ? (String(sch.attacco).startsWith('-') || String(sch.attacco).startsWith('+') ? sch.attacco : '+' + sch.attacco) : null], ['Danni', sch.danni], ['Attacchi', sch.attacchi]].filter(x => x[1] != null && x[1] !== '');
  return `<div class="scheda-tel">${sch.sotto ? `<p class="nota" style="margin:0 0 8px">${esc(sch.sotto)}</p>` : ''}
    ${num.length ? `<div class="numeri">${num.map(([k, v]) => `<span><small>${k}</small><b>${esc(v)}</b></span>`).join('')}</div>` : ''}
    ${sch.descrizione ? `<p class="descr">${esc(sch.descrizione)}</p>` : ''}</div>`;
}
function apriNemico(id, soloAggiorna){
  const v = consoleStato && consoleStato.scontro && consoleStato.scontro.voci.find(x => x.id === id); if (!v) return;
  if (!soloAggiorna && !schede[id]) comando({azione: 'scheda', id});
  if (v.pg){
    apriFoglio(`<h3 class="foglio-titolo">${esc(v.nome)}</h3><p class="nota" style="margin-top:0">I punti ferita li tiene il giocatore sul suo telefono.</p>${htmlScheda(schede[id])}`);
    foglioAperto = {nemico: id}; return;
  }
  apriFoglio(`<h3 class="foglio-titolo">${esc(v.nome)}</h3>
    <p class="nota" style="margin-top:0">${v.pf != null ? 'Punti ferita ' + v.pf + (v.pfMax ? ' su ' + v.pfMax : '') : 'Punti ferita non segnati'}${v.ca != null ? ' · CA ' + v.ca : ''}${v.aTerra ? ' · a terra' : ''}</p>
    <div class="segmenti" style="margin-bottom:10px">${[['togli', 'Togli PF'], ['ridai', 'Ridai PF']].map(([m, t]) => `<button data-fai="conModo" data-v="${m}" aria-pressed="${nemicoModo === m}">${t}</button>`).join('')}</div>
    <div class="scelte c4">${[1, 2, 3, 4, 5, 6, 8, 10, 12, 15, 20, 25].map(n => `<button class="scelta" data-fai="conDanno" data-v="${n}"><b style="font:600 18px var(--display)">${nemicoModo === 'ridai' ? '+' : '−'}${n}</b></button>`).join('')}</div>
    <div class="riga-cerca" style="margin-top:10px"><label class="campo" style="flex:1;margin:0"><input id="danniScritti" type="number" inputmode="numeric" min="1" placeholder="altri punti"></label><button class="btn oro" data-fai="conDanno" data-v="">${nemicoModo === 'ridai' ? 'Ridai' : 'Togli'}</button></div>
    <button class="btn piena" style="margin-top:12px" data-fai="conATerra" data-v="${v.aTerra ? '0' : '1'}">${v.aTerra ? 'Rialzalo' : 'Mettilo a terra'}</button>
    <h2 class="titolo" style="margin-top:18px">${icona('quadro', 16)}Scheda</h2>${htmlScheda(schede[id])}`);
  foglioAperto = {nemico: id};
}
function aggiornaConsole(s){
  const c = consoleStato; if (!c) return;
  const per = (fai, lista) => { const m = new Map((lista || []).map(x => [String(x.id), x])); s.querySelectorAll(`[data-fai="${fai}"]`).forEach(b => { const x = m.get(b.dataset.v); if (x) b.setAttribute('aria-pressed', String(!!x.acceso)); }); };
  per('conTempo', c.tempo); per('conQui', c.qui);
  const ch = s.querySelector('[data-fai="conChiuso"]'); if (ch) ch.setAttribute('aria-checked', String(!!c.attutito));
  if (c.finestre){
    const a = s.querySelector('[data-fai="conAccese"]'); if (a){ a.classList.toggle('oro', !!c.finestre.acceso); a.querySelector('span').textContent = c.finestre.acceso ? 'Accese · tocca per spegnere' : 'Spente · tocca per accendere'; }
    s.querySelectorAll('[data-fai="conOra"]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.v === c.finestre.ora)));
    s.querySelectorAll('[data-fai="conPaesaggio"]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.v === c.finestre.paesaggio)));
  }
  for (const [id, v] of [['conVolTempo', c.volTempo], ['conVolEff', c.volEffetti]]){
    const r = document.getElementById(id); if (!r || v == null || document.activeElement === r) continue;
    r.value = Math.round(v * 100); riempi(r); const o = document.getElementById(id + '-o'); if (o) o.textContent = r.value + '%';
  }
}

/* ═══ 13/11 · BARD COME ILLUSIONIST (Maurizio: «Bard è primordiale, va sviluppato anche quello»; scelte: suoni del
   paesaggio, libreria pronta con l'AI, Bard dipinto, atmosfere con un tocco).
   Una schermata: in alto quello che si sente adesso (come il paesaggio in onda di Illusionist), tre tasti rapidi
   (paesaggio · tempo · silenzio), poi atmosfere, sottofondi, musica ed effetti coi medaglioni dipinti; i volumi in un
   gruppo che si apre. «Prepara i suoni» fa con l'AI (ElevenLabs) quello che manca, una volta sola. */
const BARD_DOTAZIONE = {
  sottofondo: [
    {id:'d-taverna', nome:'Taverna', med:'boccale', prompt:'Busy medieval tavern ambience: murmuring voices, laughter, clinking tankards, crackling fireplace, no music'},
    {id:'d-bosco', nome:'Bosco di giorno', med:'albero', prompt:'Deep forest ambience by day: leaves rustling, distant birds, a woodpecker far away, no music'},
    {id:'d-bosco-notte', nome:'Bosco di notte', med:'civetta', prompt:'Dark forest at night: crickets, an owl far away, branches creaking softly, eerie calm, no music'},
    {id:'d-castello', nome:'Sala del castello', med:'castello', prompt:'Great hall of a stone castle: crackling hearth, distant footsteps and voices echoing, no music'},
    {id:'d-mercato', nome:'Mercato', med:'mercato', prompt:'Medieval market square: crowd chatter, merchants calling, chickens, cart wheels on cobblestones, no music'},
    {id:'d-grotta', nome:'Grotta', med:'grotta', prompt:'Damp cave interior: water dripping, low rumble, distant echoes, wind moaning in tunnels, no music'},
    {id:'d-porto', nome:'Porto', med:'onda', prompt:'Small medieval harbor: water lapping on wooden hulls, ropes creaking, seagulls, distant sailors, no music'},
    {id:'d-accampamento', nome:'Accampamento', med:'fuoco', prompt:'Night camp in the wilderness: campfire crackling, horses snorting, soft wind, crickets, no music'},
    {id:'d-cripta', nome:'Cripta', med:'candela', prompt:'Ancient crypt: deep silence, faint dripping water, distant stone grinding, low ominous drone, no music'},
    {id:'d-abbazia', nome:'Abbazia', med:'campana', prompt:'Inside a medieval stone abbey: distant monks chanting softly, long reverb, a bell far away'},
  ],
  musica: [
    /* 5/12 (Maurizio: «non servono troppe musiche simili, solo per la taverna magari 3; per le altre 1 per tipo; aumentiamo le
       differenti situazioni»): la taverna, che suona da sola di giorno e al tramonto, ha tre versioni suonate a giro (js/bard.js,
       _musica); le altre una, e ci sono più situazioni (in fondo) */
    {id:'d-allegra', nome:'Taverna allegra', n:3, prompt:'Lively medieval tavern folk tune, lute, fiddle and hand drum, cheerful dance rhythm, instrumental',
     varia:['', 'A jig led by a fiddle with a frame drum, a little faster', 'A stomping dance on bagpipe and hurdy-gurdy']},
    {id:'d-viaggio', nome:'In viaggio', prompt:'Adventurous medieval fantasy travel music, lute, recorder and strings, steady walking tempo, hopeful, instrumental'},
    {id:'d-mistero', nome:'Mistero', prompt:'Mysterious dark fantasy music, low strings, harp, subtle percussion, slow and tense, instrumental'},
    {id:'d-battaglia', nome:'Battaglia', prompt:'Epic medieval battle music, war drums, horns and strings, fast and intense, instrumental'},
    {id:'d-notte', nome:'Notte quieta', prompt:'Calm nocturnal medieval music, solo lute and soft wooden flute, gentle and slow, instrumental'},
    {id:'d-festa', nome:'Festa al castello', prompt:'Festive medieval court music, recorders, lute, tambourine and bagpipe, joyful, instrumental'},
    {id:'d-malinconia', nome:'Malinconia', prompt:'Melancholic medieval ballad, hurdy-gurdy and lute, slow and sad, instrumental'},
    {id:'d-sacro', nome:'Sacro', prompt:'Sacred medieval music, slow organ drone, distant bells and soft strings, reverent and calm, instrumental'},
    {id:'d-esplorazione', nome:'Esplorazione', prompt:'Fantasy dungeon exploration music, low drones, sparse plucked harp, distant echoing percussion, curious and cautious, instrumental'},
    {id:'d-tensione', nome:'Tensione', prompt:'Suspenseful fantasy music before danger, pulsing low strings, ticking percussion, rising tension without release, instrumental'},
    {id:'d-boss', nome:'Scontro finale', prompt:'Epic dark fantasy boss battle music, choir-like pads, heavy drums, brass and fast strings, dramatic and relentless, instrumental'},
    {id:'d-vittoria', nome:'Vittoria', prompt:'Triumphant medieval fantasy victory music, bright horns, drums and strings, heroic and uplifting, instrumental'},
    {id:'d-corte', nome:'Corte reale', prompt:'Regal medieval court music for a throne room, harpsichord-like plucked strings, recorders and soft brass, stately and noble, instrumental'},
    {id:'d-bosco', nome:'Bosco incantato', prompt:'Enchanted fairy forest music, celesta-like bells, harp and airy flutes, magical and gentle, instrumental'},
    {id:'d-porto', nome:'Porto e mare', prompt:'Medieval sea shanty style tune, accordion-like reed organ, fiddle and stomping rhythm, salty and rousing, instrumental'},
    {id:'d-orrore', nome:'Orrore', prompt:'Dark horror fantasy music for undead and haunted crypts, dissonant strings, low rumbling, eerie whispers of wind, unsettling, instrumental'},
    {id:'d-mercato', nome:'Città e mercato', prompt:'Busy medieval town music, lively lute and shawm, tambourine, bustling and colorful, instrumental'},
  ],
  effetto: [
    {id:'d-porta', nome:'Porta', prompt:'Heavy wooden medieval door slamming shut with iron latch, short reverb'},
    {id:'d-passi', nome:'Passi', prompt:'Slow heavy footsteps on a stone floor approaching, medieval boots'},
    {id:'d-magia', nome:'Magia', prompt:'Magical spell casting, shimmering whoosh with a crystalline chime'},
    {id:'d-fuoco', nome:'Fuoco', prompt:'Fire bursting into flames with a roaring whoosh and crackling'},
    {id:'d-ringhio', nome:'Ringhio', prompt:'Deep menacing beast growl in the dark, close and threatening'},
    {id:'d-scrigno', nome:'Scrigno', prompt:'Old wooden treasure chest unlocking and creaking open, coins shifting'},
    {id:'d-spade', nome:'Spade', prompt:'Two steel swords clashing twice, sharp metallic ring'},
    {id:'d-frecce', nome:'Frecce', prompt:'A volley of arrows whistling through the air and thudding into wood'},
    {id:'d-scudo', nome:'Scudo', prompt:'A heavy blow striking a wooden and iron shield, loud thud'},
    {id:'d-grido', nome:'Grido', prompt:'A group of warriors shouting a battle cry, medieval, outdoors'},
    {id:'d-meccanismo', nome:'Meccanismo', prompt:'Ancient stone and bronze mechanism grinding and clicking into place'},
    {id:'d-pietra', nome:'Pietra', prompt:'A heavy stone block sliding slowly across a stone floor'},
    {id:'d-clic', nome:'Clic', prompt:'A metal key turning in an old lock, a single clean click'},
    {id:'d-giusto', nome:'Giusto', prompt:'Short magical success chime, warm and bright, fantasy'},
    {id:'d-sbagliato', nome:'Sbagliato', prompt:'Short low dull failure tone, a stone thud with a faint echo'},
  ],
};
/* prezzi dell'API di ElevenLabs (novembre 2026): un suono ≈ 0,12 $, la musica ≈ 0,30 $ al minuto */
const BARD_PREZZO = {suono: .12, minutoMusica: .30}, BARD_MIN_DOTAZIONE = 3;
const BARD_GRUPPI = [['vita', 'albero', 'Suoni del paesaggio', 'uccelli, grilli, fiume, campane… seguono quello che si vede'],
  ['sottofondo', 'onda', 'Sottofondi', 'taverna, bosco, castello, mercato, grotta…'], ['musica', 'liuto', 'Musiche', 'diciassette situazioni (la taverna in tre versioni), 3 minuti l\'uno'],
  ['effetto', 'fulmine', 'Effetti', 'porta, passi, spade, magia, scrigno…']];
const dotazioneDi = g => g === 'vita' ? BARD_VITA : BARD_DOTAZIONE[g];
/* quante registrazioni per suono: quelle del paesaggio le dice il catalogo, i sottofondi 2, gli effetti 3, la musica 1 */
const BARD_N = {sottofondo: 2, effetto: 3, musica: 1};
const quanteDi = (g, x) => g === 'vita' ? (x.n || 1) : (x.n || BARD_N[g]);
/* le registrazioni che mancano: [{x, k}] */
const mancaDi = g => dotazioneDi(g).flatMap(x => Array.from({length: quanteDi(g, x)}, (_, i) => ({x, k: i + 1})))
  .filter(({x, k}) => !bardLib.some(y => y.tipo === g && y.base === x.id && y.k === k));
const tutteDi = g => dotazioneDi(g).flatMap(x => Array.from({length: quanteDi(g, x)}, (_, i) => ({x, k: i + 1})));
const prezzoDi = (g, n) => n * (g === 'musica' ? BARD_PREZZO.minutoMusica * BARD_MIN_DOTAZIONE : BARD_PREZZO.suono);
/* le atmosfere pronte: si accendono con un tocco quando i loro suoni ci sono */
/* le altre registrazioni dello stesso sottofondo o effetto: stessa richiesta, con un'indicazione per cambiare un po' */
const VARIA_GEN = ['', '. A different take: other details, different timing and character.', '. Another distinct take: change the rhythm and the small details.'];
const medDi = x => { const d = [...BARD_DOTAZIONE.sottofondo, ...BARD_DOTAZIONE.effetto].find(y => y.id === x.id); return (d && d.med) || medaglioneDaNome(x.titolo, x.tipo === 'sottofondo' ? 'sottofondo' : x.tipo === 'musica' ? 'liuto' : 'effetto'); };
const vitaOn = () => !!(bardStato.vita ? bardStato.vita.acceso : true);
/* che cosa si sente adesso del paesaggio: quelli che ci sono in libreria */
function vitaInOnda(){
  const ora = !scena.ora || scena.ora === 'vera' ? oraVera() : scena.ora;
  const su = bardVitaAdesso(scena, ora), lib = new Set(bardDi('vita').map(x => x.id));
  return BARD_VITA.filter(v => su[v.id] && lib.has(v.id)).map(v => v.nome);
}
function nomePaesaggioInOnda(){ const p = libreria.find(x => x.id === scena.paesaggio); return p ? p.nome : ''; }
/* ⚠ 3/12 · BARD COME MIXER (Maurizio: «la parte audio è confusionaria», scelta B). Prima: quattro strati con interruttori
   propri (Paesaggio, Tempo, Silenzio), atmosfere, dieci sottofondi, cinque volumi chiusi in fondo e la manutenzione in mezzo.
   Adesso: «In onda» (ambiente e musica), un tasto solo per zittire (lo stesso «Suoni» di Illusionist), tre volumi sempre a
   vista (Ambiente = suoni del paesaggio + tempo + sottofondo, che seguono l'immagine; Musica; Effetti), la musica e gli
   effetti. Le atmosfere sono diventate le Scene di Illusionist; prepara, aggiungi e togli sono in Impostazioni. */
/* ═══ 5/12 · L'ASCOLTO: parli, e alle parole chiave parte il suono (Maurizio: «in Bard implementiamo che posso attivare una
   funzione dove parlo, quando si triggera una parola chiave parte in automatico il sonoro. Dovremmo già averla in DMaster»).
   Il conto e l'orecchio sono quelli di DMaster, portati in js/ascolto.js. Qui: cosa ascoltare e cosa far partire.
   - Effetti: lampo e tuono, raffica, e gli effetti di Bard (porta, passi, spade…), con le parole di DMaster
     (rumori-azioni.js, PAROLE_EFFETTI); «giusto» e «sbagliato» senza parole, perché al tavolo si dicono di continuo.
   - Tempo: pioggia, temporale, neve, nebbia, sereno, vento: cambia il tempo delle finestre (e il suono del tempo).
   - Musica: le situazioni («battaglia», «tirate iniziativa», «scontro finale», «sala del trono»…); se suona già, niente.
   Le parole si cambiano per ognuno (foglio «Parole», salvate su questo telefono); vuoto = quella cosa non ascolta.
   Ascolta il telefono (Chrome o Safari); lo schermo resta acceso finché ascolta. In serata ascolta DMaster, non qui. */
const ASCOLTO_PAROLE = {
  lampo: 'lampo, fulmine, saetta, folgore, tuono', raffica: 'raffica, folata',
  'd-porta': 'porta, portone', 'd-passi': 'passi', 'd-magia': 'magia, incantesimo', 'd-fuoco': 'fuoco, fiammata', 'd-ringhio': 'ringhio, ringhia',
  'd-scrigno': 'scrigno, forziere', 'd-spade': 'spade, spada', 'd-frecce': 'frecce, freccia', 'd-scudo': 'scudo', 'd-grido': 'grido di battaglia, urlo',
  'd-meccanismo': 'meccanismo, ingranaggi', 'd-pietra': 'pietra, macigno', 'd-clic': 'clic, serratura', 'd-giusto': '', 'd-sbagliato': '',
  'meteo:pioggia': 'pioggia, piove, piovere', 'meteo:temporale': 'temporale, tempesta', 'meteo:neve': 'neve, nevica, nevicare', 'meteo:nebbia': 'nebbia',
  'meteo:sereno': 'sereno, smette di piovere, spiove', vento: 'vento',
  'm:d-allegra': 'taverna, locanda, osteria', 'm:d-viaggio': 'in viaggio, in cammino, si parte', 'm:d-mistero': 'mistero, misterioso, misteriosa',
  'm:d-battaglia': 'battaglia, combattimento, tirate iniziativa', 'm:d-notte': 'notte quieta, cala la notte', 'm:d-festa': 'festa, banchetto',
  'm:d-malinconia': 'malinconia, lutto', 'm:d-sacro': 'chiesa, abbazia, tempio, monastero', 'm:d-esplorazione': 'esplorate, esplorazione, sotterranei, dungeon',
  'm:d-tensione': 'tensione, qualcosa si muove', 'm:d-boss': 'scontro finale, nemico finale', 'm:d-vittoria': 'vittoria, avete vinto',
  'm:d-corte': 'sala del trono, corte reale, il re, la regina', 'm:d-bosco': 'bosco incantato, foresta incantata, fata, fate',
  'm:d-porto': 'porto, molo, nave', 'm:d-orrore': 'non morti, scheletri, zombi, cripta, orrore', 'm:d-mercato': 'mercato, piazza del mercato',
};
/* 6/12 (Maurizio: «hai importato tutte le migliorie che avevamo raggiunto con SoundMaster prima e DMaster poi? Tipo le
   sfumature, priorità di frasi su parole, due tasti per SFX e BGM»). Da DMaster (usaAscolto.js, tasti.js, riordino-47/108/110):
   - I TASTI SONO PIÙ D'UNO, IL MICROFONO UNO. Effetti (E) li vuoi tutta la sera; Musica e tempo (M) quasi mai, perché
     «taverna» la dici venti volte mentre racconti una taverna; Luoghi (L) cambia il paesaggio delle finestre per nome.
     Sono filtri sullo stesso ascolto: l'indice contiene solo i canali accesi (il filtro va dove si decide, non dove si
     suona: sennò una parola detta a canale spento consumerebbe i suoi 20 secondi).
   - PREMI E RIPREMI, oppure TIENI PREMUTO (solo la frase che stai per dire). Anche coi tasti di una tastiera o di un
     tastierino Bluetooth (event.code, il tasto fisico); X ferma tutto. Mentre scrivi in un campo i tasti sono lettere.
   - LA SPIA: cosa ha sentito, quale chiave è scattata e dopo quanto, quante cose sono in ascolto, quanti riarmi.
   - Dopo 40 guai di fila si smette e lo si dice.
   - Le dissolvenze (musica che sfuma nella nuova, salita corta degli effetti, ritardo) stanno in js/bard.js
     (bardDis) e si regolano in Impostazioni → Suoni della stanza. */
const ASCOLTO_CANALI = [
  {id: 'effetti', ic: 'fulmine', nome: 'Effetti', sotto: 'porta, spade, tuono…', tasto: 'KeyE'},
  {id: 'sotto', ic: 'nota', nome: 'Musica e tempo', sotto: 'battaglia, pioggia…', tasto: 'KeyM'},
  {id: 'luoghi', ic: 'bifora', nome: 'Luoghi', sotto: 'i paesaggi per nome', tasto: 'KeyL'}];
const ASCOLTO_STOP = 'KeyX', ASCOLTO_RESE = 40;
const ASCOLTO_GRUPPI = [['effetti', 'fulmine', 'Effetti', 'effetti'], ['tempo', 'pioggia', 'Tempo', 'sotto'], ['musica', 'nota', 'Musica', 'sotto'],
  ['sottofondo', 'onda', 'Sottofondi', 'sotto'], ['luoghi', 'bifora', 'Luoghi', 'luoghi']];
const nomeTasto = c => !c ? '—' : /^Key[A-Z]$/.test(c) ? c.slice(3) : /^Digit\d$/.test(c) ? c.slice(5) : c.replace(/^Numpad/, 'Num ').replace('Escape', 'Esc');
const Ascolto = (() => {
  let orecchio = null, fatte = 0, prima = [], indice = null, voci = [], sentito = '', ultima = null, guaio = '', blocco = null;
  let vive = {effetti: false, sotto: false, luoghi: false}, partiti = 0, dettoA = 0, guai = 0, inAscolto = 0, tastoDaPrendere = null;
  const orologio = new Map();
  const gruppi = () => Object.assign({effetti: true, tempo: true, musica: true, sottofondo: true, luoghi: true}, imp.ascoltoGruppi || {});
  const paroleDi = v => { const m = imp.paroleAscolto || {}; return m[v.id] != null ? m[v.id] : v.pred; };
  const modo = () => imp.ascoltoModo === 'tieni' ? 'tieni' : 'premi';
  const tasti = () => Object.assign(Object.fromEntries(ASCOLTO_CANALI.map(c => [c.id, c.tasto])), {stop: ASCOLTO_STOP}, imp.ascoltoTasti || {});
  const qualcuno = () => Object.values(vive).some(Boolean);
  function suonaEffetto(x){
    if (suonoQui()) lettore.effetto(x); else if (!canale.manda('bardEffetto', {id: x.id, url: x.url, varianti: x.varianti})) return false;
    return true;
  }
  function suonaBrano(id){
    const mus = bardDi('musica'), i = mus.findIndex(x => x.id === id); if (i < 0) return false;
    if (bardOra && bardOra.id === id && (bardStato.musica || {}).acceso) return false;   /* suona già */
    AZIONI.bardBrano(String(i)); return true;
  }
  function tutte(){
    const v = [{id: 'lampo', g: 'effetti', nome: 'Lampo e tuono', fai: () => { AZIONI.lampo(); return true; }},
      {id: 'raffica', g: 'effetti', nome: 'Raffica', fai: () => { AZIONI.effetto('raffica'); return true; }}];
    for (const x of bardDi('effetto')) v.push({id: x.id, g: 'effetti', nome: x.titolo, fai: () => suonaEffetto(x)});
    for (const m of ['pioggia', 'temporale', 'neve', 'nebbia', 'sereno'])
      v.push({id: 'meteo:' + m, g: 'tempo', nome: (METEO.find(y => y[0] === m) || [,,m])[2], fai: () => { if (scena.meteo === m && !scena.meteoVero) return false; AZIONI.meteo(m); return true; }});
    v.push({id: 'vento', g: 'tempo', nome: 'Vento forte', fai: () => { cambia({vento: .8, meteoVero: false}); return true; }});
    /* la musica prima dei sottofondi: a parità di parola vince lei */
    for (const x of bardDi('musica')) v.push({id: 'm:' + x.id, g: 'musica', nome: x.titolo, fai: () => suonaBrano(x.id)});
    for (const x of bardDi('sottofondo')) v.push({id: 's:' + x.id, g: 'sottofondo', nome: x.titolo, pred: String(x.titolo || '').split(/[,;.(]/)[0].toLowerCase().trim(),
      fai: () => { if ((bardStato.sottofondo || {}).id === x.id && bardStato.sottofondoAuto === false) return false; mandaBard({sottofondo: voceBard(x), sottofondoAuto: false}); return true; }});
    for (const p of libreria) v.push({id: 'l:' + p.id, g: 'luoghi', nome: p.nome, pred: String(p.nome || '').toLowerCase(),
      fai: () => { if (scena.paesaggio === p.id) return false; mostraPaesaggio(p); return true; }});
    for (const x of v) if (x.pred == null) x.pred = ASCOLTO_PAROLE[x.id] != null ? ASCOLTO_PAROLE[x.id] : String(x.nome || '').toLowerCase();
    return v;
  }
  const canaleDi = g => (ASCOLTO_GRUPPI.find(x => x[0] === g) || [])[3];
  function rifai(){
    const g = gruppi(); voci = tutte();
    const vale = voci.filter(v => g[v.g] && vive[canaleDi(v.g)] && String(paroleDi(v)).trim());
    inAscolto = vale.length;
    indice = ascoltoIndice(vale.map(v => ({id: v.id, parole: paroleDi(v)})));
  }
  function guarda(testo, info){
    if (info.nuova) fatte = 0;   /* sessione nuova del riconoscimento: il testo ricomincia */
    const dette = ascoltoParole(testo);
    /* se il riconoscimento ha riscritto l'inizio (o è ripartito da capo, come fa Android), si riguarda da dove cambia */
    let comune = 0; while (comune < fatte && comune < dette.length && dette[comune] === prima[comune]) comune++;
    fatte = Math.min(fatte, comune); prima = dette;
    const {da, a} = ascoltoConfini(dette, fatte, info.finale);
    fatte = Math.max(fatte, a);
    for (let i = da; i < a; i++){
      const t = ascoltoScatta(ascoltoCoda(dette, i), indice, info.riarmato, dette[i + 1]); if (!t) continue;
      const gia = orologio.get(t.id); if (gia && Date.now() - gia < ASCOLTO_ATTESA) continue;
      orologio.set(t.id, Date.now());
      const v = voci.find(x => x.id === t.id); let ok = false;
      try { ok = !!v && v.fai() !== false; } catch(e) {}
      if (ok){ partiti++; ultima = {parola: t.seq.join(' '), nome: v.nome, ms: dettoA ? Math.round(performance.now() - dettoA) : null}; }
    }
  }
  async function tieniAcceso(){ try { if (navigator.wakeLock && !blocco) blocco = await navigator.wakeLock.request('screen'); } catch(e) {} }
  function apri(){
    if (orecchio) return;
    fatte = 0; prima = []; guai = 0; dettoA = 0;
    orecchio = ascoltoApri({lang: 'it-IT',
      onTesto: (testo, info) => {
        if (!dettoA) dettoA = performance.now();
        guai = 0; sentito = testo.trim().slice(-90); guarda(testo, info);
        if (info.finale) dettoA = 0;
        mostra();
      },
      onGuaio: e => {
        if (e === 'not-allowed' || e === 'service-not-allowed') return fermaTutto('Il microfono non ha il permesso: consentilo per questa pagina');
        if (e === 'audio-capture') return fermaTutto('Il microfono non è disponibile');
        if (++guai >= ASCOLTO_RESE) return fermaTutto('Il riconoscimento vocale continua a fallire' + (e === 'network' ? ' (rete)' : '') + ': riprova più tardi');
        mostra();
      }});
    tieniAcceso();
  }
  function fermaTutto(g = ''){
    vive = {effetti: false, sotto: false, luoghi: false};
    try { orecchio && orecchio.ferma(); } catch(e) {} orecchio = null; fatte = 0; prima = [];
    try { blocco && blocco.release(); } catch(e) {} blocco = null;
    guaio = g; mostra();
  }
  function accendi(c){
    if (vive[c]) return;
    if (inSerata()) return avviso('Serata in corso: ascolta DMaster dal portatile', true);
    if (!ascoltoDisponibile()) return avviso('Questo browser non sa ascoltare: funziona su Chrome (Android) e Safari', true);
    vive = Object.assign({}, vive, {[c]: true}); guaio = '';
    if (!orecchio){ sentito = ''; ultima = null; partiti = 0; }
    rifai(); apri(); mostra();
  }
  function spegni(c){
    if (!vive[c]) return;
    vive = Object.assign({}, vive, {[c]: false}); rifai();
    /* l'ultimo che si spegne chiude il microfono: la spia non deve mai dire spento con la stanza ancora ascoltata */
    if (!qualcuno()) fermaTutto(); else mostra();
  }
  const commuta = c => vive[c] ? spegni(c) : accendi(c);
  function mostra(){
    for (const c of ASCOLTO_CANALI){
      const b = $('#btnAscolto-' + c.id); if (!b) continue;
      tastoDue(b, c.ic, c.nome, vive[c.id] ? (modo() === 'tieni' ? 'ti ascolto' : 'ti ascolto · tocca per smettere') : modo() === 'tieni' ? 'tieni premuto e parla' : c.sotto, vive[c.id]);
      b.setAttribute('aria-pressed', String(!!vive[c.id]));
    }
    const d = $('#ascoltoDice');
    if (d){ d.hidden = !orecchio && !guaio;
      d.innerHTML = guaio ? esc(guaio) : (ultima ? `Ultima: «${esc(ultima.parola)}» → <b>${esc(ultima.nome)}</b>${ultima.ms != null ? ' · ' + (ultima.ms / 1000).toFixed(1).replace('.', ',') + ' s' : ''}<br>` : '')
        + (sentito ? `Sento: «…${esc(sentito)}»` : 'Parla pure: dici «la porta», «tuono», «tirate iniziativa»…')
        + `<br><small>${inAscolto} suoni in ascolto · partiti ${partiti}${orecchio && orecchio.riarmi ? ' · riarmi ' + orecchio.riarmi() : ''}</small>`; }
  }
  /* i tasti fisici (tastiera o tastierino Bluetooth): premi e ripremi, oppure tieni premuto; X ferma tutto */
  const quale = e => {
    if (e.metaKey || e.ctrlKey || e.altKey) return null;
    const dove = document.activeElement, tag = dove && dove.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || (dove && dove.isContentEditable)) return null;
    const t = tasti(); return Object.keys(t).find(k => t[k] && t[k] === e.code) || null;
  };
  window.addEventListener('keydown', e => {
    if (tastoDaPrendere){ e.preventDefault(); const k = tastoDaPrendere; tastoDaPrendere = null;
      if (e.code !== 'Escape'){ imp.ascoltoTasti = Object.assign({}, imp.ascoltoTasti || {}); for (const [x, c] of Object.entries(tasti())) if (c === e.code && x !== k) imp.ascoltoTasti[x] = null; imp.ascoltoTasti[k] = e.code; salvaImp(); }
      apriParoleAscolto(); return; }
    const c = quale(e); if (!c) return;
    e.preventDefault(); if (e.repeat) return;
    if (c === 'stop'){ fermaSuoni(); return; }
    if (modo() === 'tieni') accendi(c); else commuta(c);
  });
  window.addEventListener('keyup', e => { if (modo() !== 'tieni') return; const c = quale(e); if (c && c !== 'stop') spegni(c); });
  document.addEventListener('visibilitychange', () => { if (!document.hidden && orecchio){ blocco = null; tieniAcceso(); } });
  /* i tasti sullo schermo, in «tieni premuto» */
  function lega(){
    for (const c of ASCOLTO_CANALI){
      const b = $('#btnAscolto-' + c.id); if (!b || b.dataset.legato) continue; b.dataset.legato = '1';
      b.addEventListener('pointerdown', e => { if (modo() !== 'tieni') return; e.preventDefault(); try { b.setPointerCapture(e.pointerId); } catch(x) {} accendi(c.id); });
      const su = () => { if (modo() === 'tieni') spegni(c.id); };
      b.addEventListener('pointerup', su); b.addEventListener('pointercancel', su);
      b.addEventListener('contextmenu', e => { if (modo() === 'tieni') e.preventDefault(); });
    }
    mostra();
  }
  return {accendi, spegni, commuta, mostra, lega, rifai, fermaTutto, gruppi, paroleDi, tutte, modo, tasti,
    prendiTasto: k => { tastoDaPrendere = k; }, acceso: c => c ? !!vive[c] : qualcuno()};
})();
/* «ferma tutto» (tasto X): zittisce la stanza, come il tasto Suoni di Illusionist */
function fermaSuoni(){ if (bardStato.audio !== false) AZIONI.suoniOnOff(); avviso('Tutto zitto: riaccendi da «Suoni»'); }
function apriParoleAscolto(){
  const g = Ascolto.gruppi(), v = Ascolto.tutte(), t = Ascolto.tasti();
  apriFoglio(`<h2>Le parole che ascolto</h2>
    <p class="nota" style="margin-top:0">Quando dici una di queste parole (o frasi), parte quel suono. Separale con la virgola; una frase («la porta si apre») scatta solo detta così, in ordine, e vince sulla parola sola. Vuoto: quella cosa non ascolta. Ogni suono, dopo essere partito, aspetta 20 secondi.</p>
    <div class="sezione">${titolo('microfono', 'Come si accende')}
      <div class="segmenti">${[['premi', 'Premi e ripremi'], ['tieni', 'Tieni premuto']].map(([k, n]) => `<button data-fai="ascoltoModo" data-v="${k}" aria-pressed="${Ascolto.modo() === k}">${n}</button>`).join('')}</div>
      <p class="nota">Tasti (anche da un tastierino Bluetooth): ${ASCOLTO_CANALI.map(c => `${esc(c.nome)} <button class="btn piccolo" data-fai="ascoltoTasto" data-v="${c.id}">${esc(nomeTasto(t[c.id]))}</button>`).join(' · ')} · Ferma tutto <button class="btn piccolo" data-fai="ascoltoTasto" data-v="stop">${esc(nomeTasto(t.stop))}</button>. Tocca un tasto qui e premi quello nuovo (Esc annulla).</p></div>
    ${ASCOLTO_GRUPPI.map(([k, ic, nome, c]) => `<div class="sezione">${interruttore('ascoltoGruppo', ic, nome, 'col tasto ' + (ASCOLTO_CANALI.find(x => x.id === c) || {}).nome, g[k]).replace('data-fai="ascoltoGruppo"', 'data-fai="ascoltoGruppo" data-v="' + k + '"')}
      ${v.filter(x => x.g === k).map(x => `<label class="campo"><span>${esc(x.nome)}</span><input data-parole="${esc(x.id)}" value="${esc(Ascolto.paroleDi(x))}" placeholder="nessuna parola" autocapitalize="none" autocomplete="off"></label>`).join('')}</div>`).join('')}
    <button class="btn" data-fai="ascoltoRipristina" style="margin-top:8px">Rimetti le parole di partenza</button>`, f => {
    f.querySelectorAll('[data-parole]').forEach(i => i.addEventListener('change', () => {
      imp.paroleAscolto = Object.assign({}, imp.paroleAscolto || {}); const pred = (v.find(x => x.id === i.dataset.parole) || {}).pred;
      if (i.value.trim() === String(pred || '').trim()) delete imp.paroleAscolto[i.dataset.parole]; else imp.paroleAscolto[i.dataset.parole] = i.value.trim();
      salvaImp(); Ascolto.rifai(); }));
  });
}
function disegnaBard(){
  const s = $('#s-bard');
  if (scheda === 'impostazioni' && !($('#s-impostazioni').contains(document.activeElement) && /INPUT|SELECT|TEXTAREA/.test(document.activeElement.tagName))) disegnaImpostazioni();
  if (inSerata()){ if (!consoleStato || Date.now() - consoleIl > 15000) chiediConsole(); disegnaConsole(s); return; }
  s.dataset.console = '';
  if (bardLibStato === 'da caricare') caricaBard();
  const mus = bardDi('musica'), eff = bardDi('effetto');
  const m = bardStato.musica || {}, vi = Object.assign({acceso: true, volume: .55}, bardStato.vita || {});
  const pronto = bardLibStato === 'ok';
  const mancano = pronto ? BARD_GRUPPI.reduce((n, [g]) => n + mancaDi(g).length, 0) : 0;
  const amb = Math.round((bardStato.volAmbiente ?? vi.volume ?? .55) * 100);
  s.innerHTML = testa('liuto', 'Bard', 'Quello che si sente adesso') + `<div class="problema" hidden></div>
    <div class="in-mano-avviso" id="bardSerata" hidden><b>Serata in corso</b> I suoni della stanza li fa DMaster dal portatile. Quando chiudi la serata Bard torna qui da solo.</div>
    <div class="bard-onda">
      <div class="bard-onda-testa"><span class="tondo">${medaglione('liuto', 44)}</span><div><b>${esc(nomePaesaggioInOnda() || 'La stanza')}</b><small id="bardDove"></small></div><button class="btn piccolo bard-dove" data-fai="bardDoveScambia" id="btnDove"></button></div>
      <ul class="bard-righe" id="bardRighe"></ul>
    </div>
    <div class="rapide in-riga due"><button class="btn due-righe" data-fai="musicaOnOff" id="btnMusicaB"></button><button class="btn due-righe" data-fai="suoniOnOff" id="btnSuoniB"></button></div>
    <div class="sezione" style="margin-top:6px">${titolo('microfono', 'Ascolta', 'parli e i suoni partono')}
      <div class="rapide in-riga ascolto">${ASCOLTO_CANALI.map(c => `<button class="btn due-righe" data-fai="ascoltoOnOff" data-v="${c.id}" id="btnAscolto-${c.id}"></button>`).join('')}</div>
      <div class="rapide in-riga due" style="margin-top:6px"><button class="btn" data-fai="ascoltoParole">${icona('etichetta', 16)}Parole e tasti</button><button class="btn" data-fai="ascoltoFerma">${icona('pausa', 16)}Ferma tutto</button></div></div>
    <p class="nota" id="ascoltoDice" hidden style="margin:6px 2px 0"></p>
    ${!pronto ? `<p class="vuoto">${bardLibStato === 'carico' ? 'Carico i suoni della stanza…' : esc(bardLibStato)}</p>` : ''}
    ${pronto && mancano ? `<button class="bard-prepara" data-fai="bardPrepara">${medaglione('pennello', 40)}<span><b>Prepara i suoni con l'AI</b><small>${mancano} suoni da fare una volta sola: paesaggio, sottofondi, musiche, effetti</small></span>${icona('freccia', 18)}</button>` : ''}
    ${gruppo('bardVolumi', 'manopole', 'Volumi', '', `
      ${cursore('volAmb', 'altoparlante', 'Suoni', 0, 100, amb, amb + '%')}
      ${cursore('volMusica', 'nota', 'Musica', 0, 100, Math.round(bardStato.volMusica * 100), Math.round(bardStato.volMusica * 100) + '%')}
      ${cursore('volEff', 'fulmine', 'Effetti', 0, 100, Math.round(bardStato.volEffetti * 100), Math.round(bardStato.volEffetti * 100) + '%')}
      <p class="nota" style="margin:0 0 4px">Suoni: quelli del paesaggio, del tempo e il sottofondo; seguono da soli quello che si vede. Effetti: quelli che suoni tu qui sotto.</p>`)}<!-- 3/12 · Maurizio: «Il tab volumi deve essere collassabile»; si ricorda aperto o chiuso -->
    ${pronto && mus.length ? `<div class="sezione">${titolo('nota', 'Musica')}
      <div class="comandi-musica">
          <button class="btn" data-fai="bardAvanti">${icona('avanti', 18)}Avanti</button>
          <button class="pillola" data-fai="bardCaso" aria-pressed="${!!m.casuale}">${icona('caso', 16)}A caso</button></div>
        <div class="brani pillole">${mus.map((x, i) => `<button class="brano" data-fai="bardBrano" data-v="${i}" data-id="${esc(x.id)}">${esc(x.titolo)}</button>`).join('')}</div></div>` : ''}
    ${pronto && eff.length ? `<div class="sezione">${titolo('fulmine', 'Effetti', 'tocca per suonare')}
      <div class="pads c5">${eff.map(x => pad('bardEffetto', x.id, medDi(x), x.titolo, false, 40)).join('')}</div></div>` : ''}
    <div class="sezione bard-fondo">
      <button class="riga-lavori" data-fai="bardSottScegli">${icona('onda', 20)}<span><b>Sottofondo</b><small id="bardSottDice">—</small></span>${icona('destra', 18)}</button>
      <button class="riga-lavori" data-fai="vaiImpBard">${icona('manopole', 20)}<span><b>Gestisci i suoni</b><small>Dove suona, prepara con l'AI, aggiungi o togli</small></span>${icona('destra', 18)}</button>
    </div>`;
  const lega = (id, fn) => legaCursore(id, (v, o) => { o.textContent = v + '%'; fn(v / 100); });
  lega('volAmb', v => mandaBard({volAmbiente: v, volSottofondo: v, vita: Object.assign({acceso: true}, bardStato.vita, {volume: v}), tempo: Object.assign({acceso: true}, bardStato.tempo, {volume: v})}, true));
  lega('volMusica', v => mandaBard({volMusica: v}, true));
  lega('volEff', v => mandaBard({volEffetti: v}, true));
  aggiornaBard(); aggiornaSpia(); mostraProblema(); Ascolto.lega();
}
function aggiornaBard(){
  const s = $('#s-bard'); if (!s || !s.innerHTML) return;
  if (inSerata() !== !!s.dataset.console){ disegnaBard(); return; }
  if (inSerata()) return;
  const dm = inSerata(), f = $('#bardSerata'); if (f) f.hidden = !dm;
  s.classList.toggle('in-serata', dm);
  const d = $('#bardDove');
  if (d) d.innerHTML = suonoQui() ? 'Suona da <b>questo telefono</b>' + (lettore.ctx && lettore.ctx.state !== 'running' ? ' · tocca lo schermo per sbloccare l\'audio' : '')
    : 'Suona dal <b>TV della stanza</b>' + (bardTvSuona === false ? ' · il TV non risponde' : '');
  /* 3/12 · Maurizio: l'altoparlante portava a Impostazioni, «non ha senso»: ora un tocco sposta il suono fra TV e telefono */
  const bd = $('#btnDove');
  if (bd){ const qui = suonoQui(); bd.innerHTML = icona(qui ? 'telefono' : 'tv', 16) + '<span>' + (qui ? 'Telefono' : 'TV') + '</span>';
    bd.setAttribute('aria-label', qui ? 'Suona dal telefono: tocca per farlo suonare dal TV' : 'Suona dal TV: tocca per farlo suonare dal telefono'); }
  const m = bardStato.musica || {}, ora = bardOra && m.acceso ? bardOra.id : null;
  s.querySelectorAll('.brano').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.id === ora)));
  const muto = bardStato.audio === false, so = sottofondoAdesso();
  /* quello che si sente adesso: l'ambiente (paesaggio, tempo, sottofondo) e la musica; con i suoni spenti lo dice */
  const r = $('#bardRighe');
  if (r){
    const t = bardStato.tempo || {}, met = scena.meteo || 'sereno', brano = ora && bardDi('musica').find(x => x.id === ora);
    const parti = [...(vitaOn() ? vitaInOnda() : []),
      t.acceso ? (met === 'sereno' ? (scena.vento > .3 ? 'vento' : '') : ((METEO.find(x => x[0] === met) || [,,met])[2]).toLowerCase()) : '',
      so ? so.titolo : ''].filter(Boolean);
    const ambiente = muto || bardStato.ambiente === false ? 'spenti' : !vitaOn() && !t.acceso && !so ? 'spento' : parti.length ? parti.join(' · ') : bardDi('vita').length ? 'quiete, a quest\'ora e con questo tempo' : 'da preparare';
    const righe = [
      ['albero', 'Suoni', ambiente, ambienteAcceso() && parti.length > 0],
      ['liuto', 'Musica', muto ? 'spenta' : m.acceso ? (brano ? brano.titolo : 'in arrivo…') : 'ferma', !muto && !!m.acceso]];
    const html = righe.map(([med, k, v, su]) => `<li class="${su ? 'su' : ''}"><span class="tondo">${medaglione(med, 26)}</span><b>${k}</b><span>${esc(v)}</span></li>`).join('');
    if (r.dataset.html !== html){ r.dataset.html = html; r.innerHTML = html; }
  }
  tastiAudio();
  const sd = $('#bardSottDice');
  if (sd) sd.textContent = bardStato.sottofondoAuto !== false ? 'Lo sceglie il paesaggio' + (so ? ': ' + so.titolo : ': adesso nessuno') : so ? 'Scelto a mano: ' + so.titolo : 'Nessuno, scelto a mano';
}
/* «Prepara i suoni con l'AI»: i gruppi da fare, con il costo, e Avvia */
let bardScelti = null;
function apriPrepara(){
  if (!bardScelti) bardScelti = new Set(BARD_GRUPPI.map(g => g[0]).filter(g => mancaDi(g).length));
  const righe = BARD_GRUPPI.map(([g, med, nome, sotto]) => { const n = mancaDi(g).length, tutti = tutteDi(g).length;
    return {g, med, nome, sotto, n: n || tutti, rifai: !n}; });
  crediti11().then(c => { const el = $('#crediti11'); if (el) el.textContent = c ? `Crediti ElevenLabs rimasti: ${c.resto.toLocaleString('it-IT')} di ${c.limite.toLocaleString('it-IT')}${c.rinnovo ? ' · si rinnovano il ' + c.rinnovo.toLocaleDateString('it-IT') : ''}` : ''; });
  const tot = righe.filter(x => bardScelti.has(x.g)).reduce((a, x) => a + prezzoDi(x.g, x.n), 0);
  apriFoglio(`<h3 class="foglio-titolo">Prepara i suoni</h3>
    <p class="nota" style="margin-top:0">Li genera l'AI una volta sola con la tua chiave ElevenLabs e restano nella stanza: li sentono il TV, i telefoni e DMaster.</p>
    <p class="nota" id="crediti11" style="margin-top:0"></p>
    <div class="pannello" style="padding:2px 14px">${righe.map(x => `<div class="interruttore" role="switch" tabindex="0" data-fai="bardSceglie" data-v="${x.g}" aria-checked="${bardScelti.has(x.g)}"><span class="tondo" style="display:block;border-radius:999px;line-height:0">${medaglione(x.med, 40)}</span><span><b>${esc(x.nome)} · ${x.n} registrazioni${x.rifai ? ' (le rifaccio tutte: prendono il posto di quelle di adesso)' : ''}</b><small>${esc(x.sotto)} · ≈ ${euro(prezzoDi(x.g, x.n))}</small></span><i class="levetta"></i></div>`).join('')}</div>
    ${imp.chiavi.elevenlabs ? `<button class="btn oro piena" style="margin-top:14px" data-fai="bardPreparaVia"${tot ? '' : ' disabled'}>${icona('scintilla', 18)}Avvia · ≈ ${euro(tot)}</button>`
      : `<div class="problema fisso" style="margin-top:14px">${icona('chiave', 20)}<div><b>Manca la chiave ElevenLabs</b><span>Mettila in Impostazioni → AI e chiavi, poi torna qui.</span></div></div>`}
    <p class="nota">Prezzi dell'API di ElevenLabs: con un abbonamento si scalano i crediti del piano. Una musica richiede circa un minuto, un suono pochi secondi: tieni l'app aperta finché non ho finito.</p>
    <div id="lavoroFoglio"></div>`);
  foglioAperto = 'bard-prepara';
}
async function preparaVia(){
  const gruppi = BARD_GRUPPI.map(g => g[0]).filter(g => bardScelti && bardScelti.has(g));
  const lista = gruppi.flatMap(g => { const m = mancaDi(g); return (m.length ? m : tutteDi(g)).map(({x, k}) => ({g, x, k})); });
  if (!lista.length) return;
  const b = document.querySelector('[data-fai="bardPreparaVia"]'); if (b) b.hidden = true;
  const t = setInterval(() => rapportoLavoro(), 20000);
  try {
    await conLavoro('bardPrepara', async L => {
      let fatti = 0, fermo = null;
      { const c = await crediti11(); passo('crediti', 'fatto', c ? `ElevenLabs: ${c.resto.toLocaleString('it-IT')} crediti rimasti di ${c.limite.toLocaleString('it-IT')}${c.rinnovo ? ' (si rinnovano il ' + c.rinnovo.toLocaleDateString('it-IT') + ')' : ''} · da fare ${lista.length}` : `Da fare ${lista.length} (crediti ElevenLabs non letti)`); }
      const uno = async ({g, x, k: nv}) => {
        if (fermo) return;
        const tot = quanteDi(g, x), k = g + ':' + x.id + ':' + nv, nome = x.nome + (tot > 1 ? ' · ' + nv + ' di ' + tot : '');
        passo(k, 'ora', nome + '…');
        try {
          const tipo = g === 'vita' ? (x.modo === 'letto' ? 'sottofondo' : 'effetto') : g;
          const prompt = g === 'vita' ? bardPromptVita(x, nv) : x.varia && x.varia[nv - 1] ? x.prompt + '. ' + x.varia[nv - 1] : x.prompt + (VARIA_GEN[nv - 1] || '');
          const blob = await generaBuono(tipo, prompt, g === 'musica' ? {minuti: BARD_MIN_DOTAZIONE} : {});
          await bardSalvaFile(bardNomeFile(g, x.id + '-v' + nv, x.nome, 'mp3'), blob, 'audio/mpeg');
          risolto('ElevenLabs'); fatti++; L.av = fatti / lista.length * 100;
          passo(k, 'fatto', nome);
        } catch(e) {
          passo(k, 'errore', nome + ': ' + e.message);
          if (e.tipo === 'credito' || e.tipo === 'chiave'){ fermo = e; segnala(e); }
        }
      };
      /* i suoni due alla volta (ElevenLabs ne accetta pochi insieme), le musiche una alla volta */
      const suoni = lista.filter(y => y.g !== 'musica'), musiche = lista.filter(y => y.g === 'musica');
      for (let i = 0; i < suoni.length; i += 2) await Promise.all(suoni.slice(i, i + 2).map(uno));
      for (const y of musiche) await uno(y);
      passo('fine', 'ora', 'Rileggo la libreria…');
      await caricaBard(); mandaBard({}, false);
      passo('fine', fermo ? 'errore' : 'fatto', fermo ? `Fatti ${fatti} su ${lista.length}: ${fermo.message}${fermo.tipo === 'credito' ? '. Ricarica i crediti su elevenlabs.io e premi di nuovo Avvia: faccio solo quelli che mancano' : ''}` : `Fatti ${fatti} su ${lista.length}: sono nella stanza`);
      if (fermo) throw fermo;
    });
  } finally { clearInterval(t); rapportoLavoro(); bardScelti = null; if (scheda === 'bard' || scheda === 'impostazioni') disegnaBard(); }
}

/* ── generare con l'AI (ElevenLabs, con la chiave messa nelle Impostazioni) ── */
/* ⚠ 5/12 (Maurizio, «Prepara i suoni» fermo a 30 su 118 con «chiave non valida»): ElevenLabs, a crediti finiti, risponde 401
   come per una chiave sbagliata, con «quota_exceeded» nel testo. Prima si guarda il testo */
function erroreAI(chi, status, testo){
  const credito = status === 402 || /quota|credit|insufficient|exceed/i.test(testo), chiave = !credito && status === 401;
  const e = new Error(`${chi}: ${credito ? 'crediti finiti' : chiave ? 'chiave non valida' : testo.slice(0, 160) || 'errore ' + status}`);
  e.tipo = credito ? 'credito' : chiave ? 'chiave' : ''; e.chi = chi; return e;
}
/* 5/12 · i crediti ElevenLabs rimasti (null se non si sa) */
async function crediti11(){
  try {
    const r = await fetch('https://api.elevenlabs.io/v1/user/subscription', {headers: {'xi-api-key': imp.chiavi.elevenlabs}});
    if (!r.ok) return null; const j = await r.json();
    return {resto: Math.max(0, (j.character_limit || 0) - (j.character_count || 0)), limite: j.character_limit || 0, rinnovo: j.next_character_count_reset_unix ? new Date(j.next_character_count_reset_unix * 1000) : null};
  } catch(e) { return null; }
}
async function inInglese(testo, tipo){
  if (!imp.chiavi.openai) return testo;
  try {
    const r = await fetch('https://api.openai.com/v1/chat/completions', {method: 'POST', headers: {'Authorization': 'Bearer ' + imp.chiavi.openai, 'Content-Type': 'application/json'},
      body: JSON.stringify({model: 'gpt-4o-mini', max_tokens: 120, messages: [
        {role: 'system', content: `Rewrite the user's Italian description as one concise English prompt for an AI ${tipo === 'musica' ? 'instrumental music generator (genre, instruments, mood, tempo; medieval fantasy tabletop game)' : tipo === 'sottofondo' ? 'ambience sound generator (a seamless background loop, no music, no speech)' : 'sound effect generator (one short effect, no music, no speech)'}. Reply with the prompt only.`},
        {role: 'user', content: testo}]})});
    if (!r.ok) return testo;
    const j = await r.json(); return (j.choices && j.choices[0] && j.choices[0].message.content || testo).trim();
  } catch(e) { return testo; }
}
/* ⚠ 13/11 · QUALITÀ (Maurizio: «assicuriamoci che la qualità dei suoni sia alta»): mp3 a 192 kbit (se il piano non lo
   permette si ripiega su 128), richiesta seguita più fedelmente (prompt_influence .65), tappeti di 30 secondi (il massimo,
   così il giro si sente meno) che si ripetono senza giunte */
let elevenFormato = leggi('bard-formato', 'mp3_44100_192'), elevenModello = leggi('bard-modello-sfx', 'eleven_text_to_sound_v3');
async function generaSuono(tipo, prompt, o = {}){
  const chiave = imp.chiavi.elevenlabs, h = {'xi-api-key': chiave, 'Content-Type': 'application/json', 'Accept': 'audio/mpeg'};
  const chiedi = fmt => tipo === 'musica'
    /* la musica col modello più recente (music_v2_5, mp3 a 48 kHz / 192 kbit da solo) */
    ? fetch('https://api.elevenlabs.io/v1/music/stream', {method: 'POST', headers: h, body: JSON.stringify({prompt, music_length_ms: (o.minuti || bardMinuti) * 60000, model_id: 'music_v2_5', force_instrumental: true})})
    : fetch('https://api.elevenlabs.io/v1/sound-generation?output_format=' + fmt, {method: 'POST', headers: h,
        body: JSON.stringify(Object.assign({text: prompt, prompt_influence: .55, model_id: elevenModello}, tipo === 'sottofondo' ? {loop: true, duration_seconds: 30} : {}))});
  let r = await chiedi(elevenFormato);
  /* il modello v3 degli effetti non c'è (o non fa i loop) sul tuo account: si torna al v2 */
  if (!r.ok && tipo !== 'musica' && elevenModello !== 'eleven_text_to_sound_v2' && [400, 403, 422].includes(r.status)){
    const t = await r.clone().text().catch(() => '');
    if (/model|loop|v3/i.test(t)){ elevenModello = 'eleven_text_to_sound_v2'; scrivi('bard-modello-sfx', elevenModello); r = await chiedi(elevenFormato); }
  }
  if (!r.ok && elevenFormato !== 'mp3_44100_128' && [400, 403, 422].includes(r.status)){
    const t = await r.text().catch(() => '');
    if (/format|tier|subscription|plan|192/i.test(t)){ elevenFormato = 'mp3_44100_128'; scrivi('bard-formato', elevenFormato); r = await chiedi(elevenFormato); }
    else throw erroreAI('ElevenLabs', r.status, t);
  }
  if (!r.ok) throw erroreAI('ElevenLabs', r.status, await r.text().catch(() => ''));
  const b = await r.blob(); if (b.size < 800) throw new Error('ElevenLabs: risposta vuota, riprova.');
  return b;
}
/* il controllo prima di tenerla: niente registrazioni mute, troppo corte o saturate (si rifà una volta) */
async function controllaSuono(blob, tipo){
  try {
    const C = window.OfflineAudioContext || window.webkitOfflineAudioContext; if (!C) return '';
    const x = new C(1, 44100, 44100), b = await x.decodeAudioData(await blob.arrayBuffer());
    const d = b.getChannelData(0); let picco = 0, sat = 0, somma = 0;
    for (let i = 0; i < d.length; i += 4){ const v = Math.abs(d[i]); if (v > picco) picco = v; if (v > .985) sat++; somma += v * v; }
    const rms = Math.sqrt(somma / (d.length / 4));
    if (b.duration < (tipo === 'musica' ? 30 : tipo === 'sottofondo' ? 10 : .6)) return 'troppo corta';
    if (picco < .03 || rms < .003) return 'quasi muta';
    if (sat / (d.length / 4) > .002) return 'saturata';
    return '';
  } catch(e) { return ''; }
}
async function generaBuono(tipo, prompt, o = {}){
  let b = await generaSuono(tipo, prompt, o), difetto = await controllaSuono(b, tipo);
  if (difetto){ const b2 = await generaSuono(tipo, prompt, o); if (!(await controllaSuono(b2, tipo))) b = b2; }
  return b;
}
function apriBardAggiungi(){
  const desc = $('#bardDesc') ? $('#bardDesc').value : '', nome = $('#bardNome') ? $('#bardNome').value : '';
  const esempi = {effetto: 'es. una porta di legno pesante che cigola e si chiude', sottofondo: 'es. taverna affollata, voci lontane, boccali, fuoco nel camino', musica: 'es. liuto e flauto, allegra, festa di paese'};
  apriFoglio(`<h3 class="foglio-titolo">Aggiungi un suono</h3>
    <div class="segmenti">${[['effetto', 'Effetto'], ['sottofondo', 'Sottofondo'], ['musica', 'Musica']].map(([v, t]) => `<button data-fai="bardTipo" data-v="${v}" aria-pressed="${bardNuovoTipo === v}">${t}</button>`).join('')}</div>
    <label class="campo"><span>Che cosa si sente</span><textarea id="bardDesc" placeholder="${esempi[bardNuovoTipo]}">${esc(desc)}</textarea></label>
    <label class="campo"><span>Nome</span><input id="bardNome" maxlength="40" placeholder="Vuoto: lo prendo dalla descrizione" value="${esc(nome)}"></label>
    ${bardNuovoTipo === 'musica' ? `<div class="segmenti" style="margin-bottom:10px">${[1, 2, 3].map(v => `<button data-fai="bardMinuti" data-v="${v}" aria-pressed="${bardMinuti === v}">${v} minut${v === 1 ? 'o' : 'i'}</button>`).join('')}</div>` : ''}
    ${imp.chiavi.elevenlabs ? `<button class="btn oro piena" data-fai="bardGenera">${icona('scintilla', 18)}Genera con l'AI</button>`
      : `<div class="problema fisso">${icona('chiave', 20)}<div><b>Manca la chiave ElevenLabs</b><span>Mettila in Impostazioni → AI e chiavi.</span></div></div>`}
    <button class="btn piena" style="margin-top:8px" data-fai="bardFileScegli">${icona('importa', 18)}Carica un file audio</button>
    <input type="file" id="bardFile" accept="audio/*" hidden>
    <p class="nota">${bardNuovoTipo === 'sottofondo' ? '30 secondi che si ripetono senza giunte.' : bardNuovoTipo === 'musica' ? 'Solo strumentale.' : 'La durata la sceglie l\'AI.'} Usa i crediti del tuo ElevenLabs. Il suono va nella stanza: lo sentono tutti i telefoni e DMaster.</p>
    <div id="lavoroFoglio"></div>`, el => {
      const inp = el.querySelector('#bardFile');
      inp.onchange = () => { const f = inp.files && inp.files[0]; inp.value = ''; if (f) caricaFileBard(f); };
    });
  foglioAperto = 'bard-aggiungi';
}
async function salvaNellaStanza(tipo, titolo, blob, est){
  const nome = bardNomeFile(tipo, Date.now().toString(36), titolo, est);
  await bardSalvaFile(nome, blob, BARD_MIME[est] || blob.type || 'audio/mpeg');
  await caricaBard();
  return bardLib.find(x => x.file === nome);
}
async function caricaFileBard(f){
  const est = (f.name.match(/\.([a-z0-9]+)$/i) || [, 'mp3'])[1].toLowerCase();
  if (!BARD_MIME[est]){ avviso('Formato non adatto: mp3, m4a, ogg, wav o flac.', true); return; }
  if (f.size > 50e6){ avviso('Il file è più grande di 50 MB.', true); return; }
  const titolo = ($('#bardNome') || {}).value || f.name.replace(/\.[^.]+$/, '');
  await conLavoro('bard', async L => {
    passo('carico', 'ora', 'Lo metto nella stanza…');
    const x = await salvaNellaStanza(bardNuovoTipo, titolo, f, est);
    passo('carico', 'fatto', '«' + (x ? x.titolo : titolo) + '» è nella stanza');
  });
}
async function generaBard(){
  const desc = ($('#bardDesc') || {}).value.trim();
  if (!desc){ avviso('Scrivi che cosa si sente.', true); return; }
  const tipo = bardNuovoTipo, titolo = ($('#bardNome') || {}).value.trim() || desc.split(/[,.]/)[0].slice(0, 40);
  await conLavoro('bard', async L => {
    passo('prompt', 'ora', 'Lo scrivo per il generatore…');
    const prompt = await inInglese(desc, tipo);
    passo('prompt', 'fatto', 'Richiesta: «' + prompt.slice(0, 90) + (prompt.length > 90 ? '…' : '') + '»');
    passo('genera', 'ora', tipo === 'musica' ? `La musica (${bardMinuti} min): ci vuole un po'…` : 'Lo genero…');
    const blob = await generaBuono(tipo, prompt);
    risolto('ElevenLabs');
    passo('genera', 'fatto', 'Generato');
    passo('carico', 'ora', 'Lo metto nella stanza…');
    const x = await salvaNellaStanza(tipo, titolo, blob, 'mp3');
    passo('carico', 'fatto', '«' + (x ? x.titolo : titolo) + '» è nella stanza');
    if (x && tipo === 'effetto' && suonoQui()) lettore.effetto(x);
    else if (x && tipo === 'effetto') canale.manda('bardEffetto', {id: x.id, url: x.url});
  });
}

/* ═══════════ IMPOSTAZIONI ════════════════════════════════════════════════ */
function campoChiave(id, nome, segnaposto, valore, nota){
  return `<label class="campo"><span>${esc(nome)}</span><div class="chiave"><input id="${id}" type="password" autocomplete="off" spellcheck="false" placeholder="${esc(segnaposto)}" value="${esc(valore)}"><button type="button" data-fai="vediChiave" data-v="${id}" aria-label="Mostra">${icona('occhio', 18)}</button></div></label>${nota ? '<p class="nota" style="margin-top:-4px">' + nota + '</p>' : ''}`;
}
/* 6/12 · l'uscita divisa per famiglia (Maurizio: «anche uscita audio possiamo dividerla… ho anche casse esterne bluetooth»):
   musica, ambiente (sottofondo, tempo, paesaggio) ed effetti possono uscire da casse diverse del TV; vuoto = come sopra */
const FAMIGLIE_USCITA = [['musica', 'nota', 'Musica'], ['ambiente', 'onda', 'Ambiente (sottofondo, tempo, paesaggio)'], ['effetti', 'fulmine', 'Effetti']];
function usciteDivise(){
  const us = bardStato.usciteTv || {}, divise = FAMIGLIE_USCITA.some(([f]) => us[f]);
  return `<details class="pannello" style="margin-top:4px"${divise ? ' open' : ''}><summary class="nota" style="margin:0;cursor:pointer"><b>Dividi per famiglia</b>${divise ? '' : ' · tutto dalla stessa'}</summary>
    ${FAMIGLIE_USCITA.map(([f, , nome]) => `<label class="campo" style="margin-top:10px"><span>${esc(nome)}</span><select data-cambia="bardUscitaFam" data-v="${f}">
      <option value="">Come sopra</option>${bardCasse.map(c => `<option value="${esc(c.id)}"${us[f] && us[f].id === c.id ? ' selected' : ''}>${esc(c.nome)}</option>`).join('')}</select></label>`).join('')}
    <p class="nota" style="margin:4px 0 0">Una cassa Bluetooth arriva un po' in ritardo (un quarto di secondo circa): va benissimo per musica e ambiente, per gli effetti meglio le casse del TV.</p></details>`;
}
/* 6/12 · le dissolvenze di DMaster (SonoroImpostazioni, riordino-45), per famiglia: si decidono una volta, non durante la serata */
const msDis = v => v ? (v / 1000).toFixed(v < 1000 ? 2 : 1).replace('.', ',') + ' s' : 'subito';
function pannelloDissolvenze(){
  const ds = bardDis(bardStato, 'sotto'), de = bardDis(bardStato, 'effetti');
  return `<div class="pannello" style="margin-top:12px"><p class="nota" style="margin:0 0 6px"><b>Dissolvenze</b> · musica e sottofondo salgono e scendono piano, e un brano nuovo sfuma in quello di prima; un effetto invece deve colpire.</p>
    ${cursore('disSE', 'play', 'Musica: salita', 0, 4000, ds.entrata, msDis(ds.entrata), 100)}
    ${cursore('disSU', 'pausa', 'Musica: discesa', 0, 4000, ds.uscita, msDis(ds.uscita), 100)}
    ${cursore('disSR', 'orologio', 'Musica: ritardo', 0, 5000, ds.ritardo, msDis(ds.ritardo), 100)}
    ${cursore('disEE', 'fulmine', 'Effetti: salita', 0, 1000, de.entrata, msDis(de.entrata), 10)}
    ${cursore('disER', 'orologio', 'Effetti: ritardo', 0, 5000, de.ritardo, msDis(de.ritardo), 100)}
    <p class="nota" style="margin:4px 0 0">Il ritardo: premi (o dici la parola) prima della battuta, e il suono cade lì. La musica che parte da sola col paesaggio non aspetta.</p></div>`;
}
function legaDissolvenze(){
  const lega = (id, f, k) => legaCursore(id, (v, o) => { o.textContent = msDis(v);
    const d = Object.assign({}, BARD_PRED.dissolvenze, bardStato.dissolvenze || {}); d[f] = Object.assign({}, bardDis(bardStato, f), {[k]: v}); mandaBard({dissolvenze: d}, true); });
  lega('disSE', 'sotto', 'entrata'); lega('disSU', 'sotto', 'uscita'); lega('disSR', 'sotto', 'ritardo'); lega('disEE', 'effetti', 'entrata'); lega('disER', 'effetti', 'ritardo');
}
function disegnaImpostazioni(){
  const s = $('#s-impostazioni'), a = assettoOPredefinito();
  const nomi = a.n === 2 ? ['sinistra', 'destra'] : ['sinistra'];
  const fori = nomi.map(nm => { const f = a.finestre[nm], sc = schermoDi(nm), t = a.n === 2 ? 'Finestra ' + nm : 'La finestra';
    return `<div class="pannello" style="margin-top:10px"><div class="titolo" style="margin-bottom:4px">${icona('monofora', 15)}${t}<small>schermo ${sc.w}×${sc.h}${sc.fps ? ' · ' + sc.fps + ' img/s' + (sc.scala < 1 ? ' · disegno al ' + Math.round(sc.scala * 100) + '%' : '') : ''}</small></div>
      ${cursore('fx' + nm, 'destra', 'Da sinistra', 0, 100, (f.x * 100).toFixed(1), (f.x * 100).toFixed(1) + '%', .1)}
      ${cursore('fy' + nm, 'giu', 'Dall\'alto', 0, 100, (f.y * 100).toFixed(1), (f.y * 100).toFixed(1) + '%', .1)}
      ${cursore('fw' + nm, 'mirino', 'Larghezza', 2, 100, (f.w * 100).toFixed(1), (f.w * 100).toFixed(1) + '%', .1)}
      ${cursore('fh' + nm, 'mirino', 'Altezza', 2, 100, (f.h * 100).toFixed(1), (f.h * 100).toFixed(1) + '%', .1)}</div>`; }).join('');
  const linkPi = new URL('../finestra/' + (casa ? '?casa=' + casa : ''), location.href).href, linkTel = location.origin + location.pathname + (casa ? '?casa=' + casa : '');
  const ruoli = {proprietario:'Proprietario', comando:'Telefono o tablet', schermo:'Schermo', lavoratore:'Rifinitura dei video'};
  const corpoAccount = `${accessoStato === 'controllo' ? '<p class="nota" style="margin:0">Controllo l\'accesso…</p>'
      : !account && !casaPrivata ? `<p class="nota" style="margin-top:0">Collega questo telefono alla tua stanza: inquadra il QR che DMaster mostra in «Collega il telefono» (o entra con la tua email).</p>
          <button class="btn oro piena" data-fai="apriBenvenuto">${icona('qr', 18)}Collega il telefono</button>`
      : account && !casaPrivata ? `<p class="nota" style="margin-top:0">Questa stanza usa ancora il vecchio link.</p><button class="btn oro piena" data-fai="apriBenvenuto">${icona('chiave', 18)}Collega la stanza al mio account</button>`
      : `${account && stanze.length ? `<div class="stanze"><label class="campo"><span>Stanza</span><select data-cambia="accStanza">${stanze.map(c => `<option value="${esc(c.id)}"${c.id === casaPrivata.id ? ' selected' : ''}>${esc(c.nome || 'Stanza')}</option>`).join('')}</select></label>
          <div class="azioni"><button class="btn piccolo" data-fai="accRinominaStanza">Rinomina</button><button class="btn piccolo" data-fai="accNuovaStanza">+ Nuova stanza</button></div>
          ${stanze.length > 1 ? '<p class="nota">I paesaggi sono gli stessi in tutte le stanze; gli schermi sono di una stanza sola.</p>' : ''}</div>` : ''}
        <ul class="membri">${membri.map(m => `<li><span><b>${esc(m.ruolo === 'proprietario' ? ((account && account.email) || 'Proprietario') : (m.nome || ruoli[m.ruolo] || m.ruolo))}</b><small>${esc(ruoli[m.ruolo] || m.ruolo)}</small></span>${m.ruolo === 'proprietario' || !sonoProprietario() ? '' : `<span class="azioni-riga"><button class="btn piccolo" data-fai="accRinomina" data-v="${esc(m.utente)}">Rinomina</button><button class="btn piccolo pericolo" data-fai="accTogli" data-v="${esc(m.utente)}">Togli</button></span>`}</li>`).join('')}</ul>
          <button class="btn oro piena" style="margin-top:12px" data-fai="aggiungiSchermo">${icona('qr', 18)}Aggiungi schermo</button>
          ${vecchio && sonoProprietario() ? `<div class="azioni"><button class="btn" data-fai="accMostraCodici">${icona('schermo', 18)}Mostra il QR sugli schermi accesi</button><button class="btn" data-fai="accCopia">${icona('ricarica', 18)}Ricopia le immagini</button></div>
          <div class="vecchio-link"><b>${icona('avviso', 16)}Vecchio link ancora aperto</b><span>Chi ha il vecchio link comanda le finestre e vede le immagini. Quando tutti gli schermi (e DMaster) sono nella stanza, chiudilo.</span>
            <button class="btn piccolo pericolo" data-fai="accChiudiVecchio">Chiudi il vecchio link</button></div>` : '<p class="nota">Stanza privata: la vedono solo i membri qui sopra.</p>'}`}
      ${account ? `<button class="btn piena" style="margin-top:12px" data-fai="accCodiceComputer">${icona('chiave', 18)}Entra da un computer</button>
        <div class="azioni"><button class="btn piccolo" data-fai="accEsci">Esci da questo telefono</button><button class="btn piccolo" data-fai="accEsciOvunque">Esci da tutti i dispositivi</button></div>`
        : casaPrivata ? `<p class="nota">Telefono collegato da DMaster.</p><div class="azioni"><button class="btn piccolo" data-fai="accEsci">Scollega questo telefono</button></div>` : ''}
      <div id="lavoroFoglio"></div>`;
  const chi = account ? (account.email || '') : casaPrivata ? 'telefono collegato' : 'non collegato';
  const conChiave = !!imp.chiavi[Ai.modello(imp.modello).fornitore];
  s.innerHTML = testa('manopole', 'Impostazioni', 'Si sistemano una volta') + `<div class="problema" hidden></div>
    ${gruppo('stanza', 'persona', 'Account e stanza', chi, corpoAccount)}
    ${gruppo('ai', 'scintilla', 'AI e chiavi', conChiave ? Ai.modello(imp.modello).nome : 'manca la chiave', `
      <div class="blocco"><span>Chi dipinge le immagini</span><div class="scelte">${MODELLI_IMMAGINE.map(m => `<button class="scelta riga" data-fai="modello" data-v="${m.id}" aria-pressed="${imp.modello === m.id}">${icona(m.fornitore === 'google' ? 'mondo' : 'scintilla', 22)}<span><b>${esc(m.nome)}</b><small>${esc(m.note)}</small></span><span class="prezzo">≈ ${euro(m.costo[imp.qualita] || m.costo.alta)}</span></button>`).join('')}</div></div>
      ${MODELLI_VIDEO.length ? `<p class="nota" style="margin:10px 0 0">Le animazioni le fa sempre ${esc((MODELLI_VIDEO.find(x => x.id === imp.video.modello) || MODELLI_VIDEO[0]).nome)}: ${imp.video.secondi} secondi in loop, ≈ ${euro((MODELLI_VIDEO.find(x => x.id === imp.video.modello) || MODELLI_VIDEO[0]).euroSecondo * imp.video.secondi)} l'una.</p>` : ''}
      <div style="margin-top:14px">
        ${campoChiave('kOpenai', 'Chiave OpenAI', 'sk-…', imp.chiavi.openai, 'La stessa di DMaster.')}
        ${campoChiave('kGoogle', 'Chiave Google (Gemini)', 'AIza…', imp.chiavi.google, 'Per Nano Banana e le animazioni. Gratis su <a href="https://aistudio.google.com/apikey" target="_blank" rel="noopener">aistudio.google.com</a>.')}
        ${campoChiave('kEleven', 'Chiave ElevenLabs', 'sk_…', imp.chiavi.elevenlabs, 'Per i suoni e le musiche di Bard. La stessa di DMaster.')}
        ${campoChiave('kPexels', 'Chiave Pexels (facoltativa)', 'chiave Pexels', imp.chiavi.pexels, 'Più foto vere e verticali. Gratis su <a href="https://www.pexels.com/api/" target="_blank" rel="noopener">pexels.com/api</a>.')}
        <p class="nota" style="margin-top:0">Le chiavi restano su questo telefono.</p>
        <div class="blocco" style="margin-top:12px"><span>Chi fa i lavori dell'AI</span>
          <div class="segmenti">${[['ally', 'tv', 'La Ally'], ['telefono', 'telefono', 'Questo telefono']].map(([v, ic, t]) => `<button data-fai="lavoriSu" data-v="${v}" aria-pressed="${imp.lavoriSu === v}">${icona(ic, 18)}${t}</button>`).join('')}</div>
          <p class="nota" style="margin-top:6px">${imp.lavoriSu === 'ally' ? 'Tocchi Avvia qui e poi puoi chiudere l\'app: immagini e video li fa la Ally, accesa vicino al TV. Se non risponde, lo fa questo telefono.' : 'Immagini e video li fa questo telefono: tieni l\'app aperta su quella pagina fino alla fine.'}</p>
          <button class="btn piccolo" data-fai="mandaChiaviAlly" style="margin-top:8px">${icona('scintilla', 16)}Manda le chiavi alla Ally</button>
          <p class="nota" id="allyChiaviStato" style="margin-top:6px">Le chiavi partono chiuse con un lucchetto che solo la Ally sa aprire: in rete passa solo il pacchetto chiuso.</p></div></div>`)}
    ${LuciVere.gruppo()}
    ${gruppo('bard', 'liuto', 'Suoni della stanza', (suonoQui() ? 'dal telefono' : 'dal TV') + (bardLibStato === 'ok' ? ' · ' + BARD_TIPI.reduce((n, t) => n + bardDi(t).length, 0) + ' suoni' : ''), `
      <div class="segmenti">${[['stanza', 'tv', 'Il TV'], [ID_TELEFONO, 'telefono', 'Questo telefono']].map(([v, ic, t]) => `<button data-fai="bardDove" data-v="${v}" aria-pressed="${bardStato.dove === v}">${icona(ic, 18)}${t}</button>`).join('')}</div>
      ${suonoQui() ? '' : `<label class="campo" style="margin-top:12px"><span>Uscita del TV</span><select data-cambia="bardUscita">
        <option value="">Quella di Windows (di solito le casse del TV)</option>
        ${bardCasse.map(c => `<option value="${esc(c.id)}"${(bardStato.uscitaTv && bardStato.uscitaTv.id === c.id) ? ' selected' : ''}>${esc(c.nome)}</option>`).join('')}</select></label>
        ${bardCasse.length ? usciteDivise() : '<p class="nota" style="margin-top:-4px">Il TV non ha ancora detto quali casse vede: riaccendi la pagina del TV (Ricarica gli schermi) dopo aver abbinato la cassa.</p>'}`}
      <p class="nota">${suonoQui() ? 'Suona da qui: dall\'altoparlante o da una cassa collegata al telefono. Tieni l\'app aperta e lo schermo acceso, se no il telefono smette di suonare.' : 'Suona il TV (la Ally): dalle casse del TV o da una cassa Bluetooth abbinata alla Ally (Impostazioni di Windows → Bluetooth e dispositivi → Aggiungi dispositivo). Puoi bloccare il telefono.'} Durante una serata i suoni li fa DMaster dal portatile.</p>
      ${pannelloDissolvenze()}
      ${suoniDellaStanza()}`)}
    ${gruppoMemoria()}
    ${gruppo('schermo', 'sole', 'Luce degli schermi', 'giorno ' + scena.luceGiorno + '% · notte ' + scena.luceNotte + '%', `
      ${cursore('luceGiorno', 'sole', 'Di giorno', 5, 100, scena.luceGiorno, scena.luceGiorno + '%')}${cursore('luceNotte', 'luna', 'Di notte', 2, 100, scena.luceNotte, scena.luceNotte + '%')}
      <p class="nota">Quanto sono luminosi gli schermi. Se qualcosa si è bloccato: <button class="btn piccolo" data-fai="ricaricaFinestre">${icona('ricarica', 16)}Ricarica gli schermi</button></p>`)}
    ${gruppo('montaggio', 'mirino', 'Montaggio', 'solo quando monti gli schermi', `
      <p class="nota" style="margin-top:0">Serve una volta, quando monti o sposti gli schermi dietro le finestre.</p>
      <div class="segmenti">${[1, 2].map(n => `<button data-fai="nFinestre" data-v="${n}" aria-pressed="${a.n === n}">${icona(n === 1 ? 'monofora' : 'bifora', 18)}${n === 1 ? 'Una finestra' : 'Due finestre'}</button>`).join('')}</div>
      ${interruttore('bordi', 'mirino', 'Mostra i bordi sulle finestre', 'Una cornice tratteggiata per allineare ogni foro al traforo', mostraBordi)}
      <div class="pannello" style="margin-top:10px">
        ${cursore('staccato', 'livelli', 'Schermo staccato dal muro', 0, 10, a.staccato || 0, a.staccato ? a.staccato + ' cm' : 'appoggiato')}
        <p class="nota" style="margin:0 0 6px">Quanti centimetri ci sono fra la fine del muro e lo schermo. Staccato, spostandoti scopri un po' di paesaggio oltre i bordi, come da una finestra vera.</p></div>
      ${a.n === 2 ? `<div class="pannello" style="margin-top:10px">
        ${cursore('fra', 'bifora', 'Fra le due finestrelle', -15, 15, a.fra, testoFra(a.fra))}
        <p class="nota" style="margin:0 0 6px">Quanto paesaggio hanno in comune le due finestrelle viste di fronte (consigliato: 5 cm).</p></div>` : ''}
      ${fori}
      <div class="pannello" style="margin-top:10px">
        ${cursore('zoom', 'lente', 'Ingrandisci', 100, 200, Math.round(scena.zoom * 100), Math.round(scena.zoom * 100) + '%')}
        ${cursore('vx', 'destra', 'Sposta', -30, 30, Math.round(scena.vx * 100), Math.round(scena.vx * 100))}</div>
      ${a.n === 2 && !schermi.destra ? '<p class="nota">La finestra destra non ha ancora risposto: si collega quando c\'è il secondo schermo.</p>' : ''}`)}
    <p class="nota" style="text-align:center;margin-top:18px">DMaster Atmosphere ${VERSIONE} · powered by DMaster Stage</p>`;
  LuciVere.lega();
  for (const [id, k] of [['kOpenai','openai'], ['kGoogle','google'], ['kEleven','elevenlabs'], ['kPexels','pexels']]){ const el = document.getElementById(id); el.oninput = () => { imp.chiavi[k] = el.value.trim(); salvaImp(); if (problema && problema.tipo === 'chiave') risolto(); }; }
  nomi.forEach(nm => {
    const lega = (id, chiave) => legaCursore(id + nm, (v, o) => { o.textContent = v.toFixed(1) + '%'; assetto = assettoOPredefinito(); assetto.finestre[nm][chiave] = v / 100; mandaFori(); });
    lega('fx', 'x'); lega('fy', 'y'); lega('fw', 'w'); lega('fh', 'h');
  });
  legaCursore('luceGiorno', (v, o) => { o.textContent = v + '%'; cambia({luceGiorno: v}, false); });
  legaCursore('luceNotte', (v, o) => { o.textContent = v + '%'; cambia({luceNotte: v}, false); });
  legaDissolvenze();
  legaCursore('staccato', (v, o) => { o.textContent = v ? v + ' cm' : 'appoggiato'; assetto = assettoOPredefinito(); assetto.staccato = v; mandaFori(); });
  if (a.n === 2) legaCursore('fra', (v, o) => { o.textContent = testoFra(v); assetto = assettoOPredefinito(); assetto.fra = v; mandaFori(); });
  legaCursore('zoom', (v, o) => { o.textContent = v + '%'; cambia({zoom: v / 100}, false); });
  legaCursore('vx', (v, o) => { o.textContent = v; cambia({vx: v / 100}, false); });
  aggiornaSpia(); mostraProblema();
}

/* ═══════════ AZIONI (un solo ascoltatore per tutto) ══════════════════════ */
const BLOCCATE_DA_DM = new Set(['ora', 'meteo', 'fps', 'accendi', 'lampo', 'vento', 'movimento', 'prospettiva', 'prospettivaViva', 'mostra', 'nFinestre', 'bordi', 'ricaricaFinestre']);
/* ⚠ 20/11 (Maurizio: «diamo anche la possibilità di scegliere se salvare su una cartella o salvare nella cache del browser,
   mettiamolo nell'app»). Per ogni schermo: nella cartella del computer (la tiene il programma del cucitore, resta anche se si
   cancellano i dati del browser), nella memoria del browser (di serie: va su ogni apparecchio), oppure niente (si scarica
   ogni volta). Il telefono lo manda allo schermo («prova» {salvaLocale}); lo schermo lo ricorda e lo ridice nell'«eccomi» */
const NOME_SCHERMO = l => l === 'tv' ? 'TV' : l === 'sinistra' ? 'Finestra sinistra' : l === 'destra' ? 'Finestra destra' : l;
const MODI_MEMORIA = [['cartella', 'Cartella'], ['browser', 'Browser'], ['', 'Non salvare']];
/* 3/12 · la manutenzione dei suoni (prima in fondo a Bard, in mezzo ai comandi della serata): prepara con l'AI, aggiungi, togli */
function suoniDellaStanza(){
  if (bardLibStato === 'da caricare') caricaBard();
  if (bardLibStato !== 'ok') return `<p class="nota">${bardLibStato === 'carico' ? 'Carico i suoni della stanza…' : esc(bardLibStato)}</p>`;
  const mancano = BARD_GRUPPI.reduce((n, [g]) => n + mancaDi(g).length, 0), tutti = BARD_TIPI.flatMap(t => bardDi(t));
  return `<div class="blocco" style="margin-top:14px"><span>I suoni</span></div>
    ${mancano ? `<button class="bard-prepara" data-fai="bardPrepara">${medaglione('pennello', 40)}<span><b>Prepara i suoni con l'AI</b><small>${mancano} suoni da fare una volta sola</small></span>${icona('freccia', 18)}</button>` : ''}
    <button class="btn oro piena" data-fai="bardAggiungi">${icona('piu', 18)}Aggiungi un suono</button>
    ${mancano ? '' : `<button class="btn piena" style="margin-top:8px" data-fai="bardPrepara">${icona('scintilla', 18)}Rifai i suoni pronti</button>`}
    <details class="elenco-suoni"><summary>Elenco dei suoni (${tutti.length} · ${bardLib.length} registrazioni)</summary>
      <ul class="membri">${tutti.map(x => `<li><span><b>${esc(x.titolo)}</b><small>${{tempo: 'tempo', sottofondo: 'sottofondo', musica: 'musica', effetto: 'effetto', vita: 'paesaggio'}[x.tipo]}${x.files.length > 1 ? ' · ' + x.files.length + ' varianti' : ''}</small></span><button class="btn piccolo pericolo" data-fai="bardTogli" data-v="${esc(x.files.join('|'))}">Togli</button></li>`).join('') || '<li><span class="nota">Nessun suono.</span></li>'}</ul></details>
    <button class="btn piena" style="margin-top:8px" data-fai="bardRicarica">${icona('ricarica', 18)}Rileggi la libreria</button>`;
}
function gruppoMemoria(){
  const lati = Object.keys(schermi).sort((a, b) => (a === 'tv' ? -1 : b === 'tv' ? 1 : a.localeCompare(b)));
  if (!lati.length) return '';
  const riga = l => { const m = memorie[l] || {}, modo = m.modo === undefined ? 'browser' : (m.modo || '');
    const stato = modo === 'cartella' ? (m.cartella === 'ok' && m.inCartella ? `nella cartella ${m.inCartella.mb} MB, ${m.inCartella.file} file` : m.cartella && m.cartella !== 'ok' ? 'il programma del computer non risponde: per ora usa la memoria del browser' : 'cartella del computer')
      : modo === 'browser' ? (m.usatiMB != null ? `nel browser ${m.usatiMB} MB${m.file != null ? ', ' + m.file + ' file' : ''}` : 'memoria del browser') : 'scarica ogni volta';
    return `<div class="blocco"><span>${esc(NOME_SCHERMO(l))}</span><div class="segmenti">${MODI_MEMORIA.map(([v, t]) => `<button data-fai="memoriaSchermo" data-v="${esc(l + '|' + v)}" aria-pressed="${modo === v}">${t}</button>`).join('')}</div><p class="nota" style="margin:6px 0 0">${esc(stato)}</p></div>`; };
  const riass = lati.map(l => { const m = memorie[l] || {}, modo = m.modo === undefined ? 'browser' : m.modo; return NOME_SCHERMO(l) + ' ' + (modo === 'cartella' ? 'cartella' : modo ? 'browser' : 'no'); }).join(' · ');
  return gruppo('memoria', 'schermo', 'Video sugli schermi', riass, `
    <p class="nota" style="margin-top:0">Dove ogni schermo tiene video e dipinti, così non li riscarica a ogni accensione e a ogni cambio di scena: meno traffico, cambi di scena subito fluidi, e funziona anche se cade internet.</p>
    ${lati.map(riga).join('')}
    <p class="nota"><b>Cartella</b>: una cartella vera del computer (Illusionist\\file), tenuta dal programma del cucitore: resta anche se si cancellano i dati del browser. La prima volta il browser dello schermo chiede il permesso di parlare con il computer: va accettato. <b>Browser</b>: la memoria del browser, va su qualsiasi apparecchio. <b>Non salvare</b>: per apparecchi senza spazio, scarica ogni volta.</p>`);
}
const AZIONI = {
  memoriaSchermo: v => { const [l, modo] = v.split('|'); if (!canale.manda('prova', {chi: l, salvaLocale: modo || false})){ avviso('Lo schermo non è collegato', true); return; }
    memorie[l] = Object.assign({}, memorie[l] || {}, {modo: modo || false, cartella: null, inCartella: null}); scrivi('atm-memorie', memorie);
    avviso(NOME_SCHERMO(l) + ': ' + (modo === 'cartella' ? 'video nella cartella del computer' : modo === 'browser' ? 'video nella memoria del browser' : 'scarica ogni volta'));
    disegnaImpostazioni(); setTimeout(() => { if (canale.pronto) canale.manda('chi'); }, 4000); },
  chiudiProblema: () => risolto(),
  apriLavori: () => LavoriAI.apri(), apriRichiesta: () => richiestaInRete(true), lavoroPassi: v => LavoriAI.passi(v),
  bardSott: v => { const x = v && bardDi('sottofondo').find(y => y.id === v); if (mandaBard({sottofondoAuto: false, sottofondo: voceBard(x) || null})){ apriSceltaSottofondo(); aggiornaBard(); avviso(x ? 'Sottofondo: ' + x.titolo : 'Nessun sottofondo'); } },
  bardPlay: () => AZIONI.musicaOnOff(),
  bardBrano: v => { const m = Object.assign({casuale: false}, bardStato.musica || {}, {acceso: true, i: +v, brani: bardDi('musica').map(voceBard)}); if (mandaBard(Object.assign({musica: m, musicaAuto: false, audio: true}, bardStato.audio === false ? {ambiente: false} : {}))){ bardOra = {i: +v, id: m.brani[+v].id}; disegnaBard(); } },
  bardAvanti: () => { const brani = bardDi('musica').map(voceBard), n = brani.length; if (!n) return; const m = Object.assign({casuale: false}, bardStato.musica || {});
    const ora = bardOra ? brani.findIndex(b => b.id === bardOra.id) : (m.i || 0);
    const i = m.casuale && n > 1 ? (ora + 1 + Math.floor(Math.random() * (n - 1))) % n : (ora + 1) % n;
    if (mandaBard({musicaAuto: false, musica: Object.assign(m, {acceso: true, i, brani})})){ bardOra = {i, id: brani[i].id}; disegnaBard(); } },
  bardCaso: () => { const m = Object.assign({acceso: false, i: 0}, bardStato.musica || {}); m.casuale = !m.casuale; m.brani = bardDi('musica').map(voceBard); if (mandaBard({musica: m})) disegnaBard(); },
  bardEffetto: (v, b) => { if (inSerata()){ avviso('Serata in corso: i suoni li comanda DMaster', true); return; } const x = bardDi('effetto').find(y => y.id === v); if (!x) return;
    if (suonoQui()) lettore.effetto(x); else if (!canale.manda('bardEffetto', {id: x.id, url: x.url, varianti: x.varianti})) avviso('Il TV non è collegato', true);
    b.classList.add('suona'); setTimeout(() => b.classList.remove('suona'), 500); },
  conFerma: () => comando({azione: 'fermaTutto'}),
  conTempo: v => comando({azione: 'tempo', id: v}),
  conQui: v => comando({azione: 'qui', id: v}),
  conEffetto: (v, b) => { comando({azione: 'effetto', id: v}); b.classList.add('suona'); setTimeout(() => b.classList.remove('suona'), 500); },
  conChiuso: (v, b) => { const su = b.getAttribute('aria-checked') !== 'true'; b.setAttribute('aria-checked', String(su)); comando({azione: 'attutito', valore: su}); },
  conAccese: () => comando({azione: 'finestre', acceso: !(consoleStato && consoleStato.finestre && consoleStato.finestre.acceso)}),
  conOra: v => comando({azione: 'finestre', ora: v}),
  conPaesaggio: v => comando({azione: 'paesaggio', id: v}),
  conTurno: v => comando({azione: 'turno', verso: v}),
  conNemico: v => apriNemico(v),
  conDanno: v => { const n = +v || +(($('#danniScritti') || {}).value || 0); if (!(n > 0)){ avviso('Quanti punti?', true); return; }
    const cura = nemicoModo === 'ridai'; comando({azione: cura ? 'cura' : 'danno', id: foglioAperto && foglioAperto.nemico, valore: n}); chiudiFoglio(); nemicoModo = 'togli'; avviso((cura ? '+' : '−') + n + ' PF'); },
  conModo: v => { nemicoModo = v; const id = foglioAperto && foglioAperto.nemico; if (id) apriNemico(id); },
  conATerra: v => { comando({azione: 'aTerra', id: foglioAperto && foglioAperto.nemico, giu: v === '1'}); chiudiFoglio(); },
  bardPrepara: () => { bardScelti = null; apriPrepara(); },
  bardSceglie: v => { if (!bardScelti) bardScelti = new Set(); bardScelti.has(v) ? bardScelti.delete(v) : bardScelti.add(v); apriPrepara(); },
  bardPreparaVia: v => { if (v && LAVORATORE) bardScelti = new Set(String(v).split(',').filter(Boolean)); return preparaVia(); },
  /* 3/12 · le scene */
  scena: v => { const a = sceneDi(v); if (a) applicaScena(a); },
  scenaNuova: () => apriSalvaScena(),
  scenaGestisci: () => apriGestisciScene(),
  scenaSolo: (v, b) => b.setAttribute('aria-checked', String(b.getAttribute('aria-checked') !== 'true')),
  scenaSalva: () => { const nome = ($('#scenaNome') || {}).value || ''; if (!nome.trim()){ avviso('Dagli un nome.', true); return; }
    const a = scenaDiAdesso(nome, ($('[data-fai="scenaSolo"]') || {getAttribute: () => 'false'}).getAttribute('aria-checked') === 'true');
    const n = a.nome.toLowerCase(), pronta = SCENE_PRONTE.find(x => x.nome.toLowerCase() === n);
    const tolte = pronta ? [...new Set([...(bardStato.sceneTolte || []), pronta.id])] : bardStato.sceneTolte;
    if (mandaBard({atmosfere: [...sceneMie().filter(x => x.nome.toLowerCase() !== n), a], sceneTolte: tolte})){ chiudiFoglio(); avviso('Scena salvata: ' + a.nome); firmaScene = ''; disegnaScene(); } },
  scenaTogli: (v, b) => { if (b.dataset.conferma !== '1'){ b.dataset.conferma = '1'; b.textContent = 'Sicuro?'; return; }
    const mia = sceneMie().some(x => x.id === v);
    if (mandaBard(mia ? {atmosfere: sceneMie().filter(x => x.id !== v)} : {sceneTolte: [...new Set([...(bardStato.sceneTolte || []), v])]})){ firmaScene = ''; disegnaScene(); apriGestisciScene(); } },
  sceneRimetti: () => { if (mandaBard({sceneTolte: []})){ firmaScene = ''; disegnaScene(); apriGestisciScene(); } },
  bardSottScegli: () => { if (bardLibStato === 'ok') apriSceltaSottofondo(); else avviso('Carico i suoni della stanza…'); },
  bardSottAuto: () => { if (mandaBard(bardStato.sottofondoAuto === false ? {sottofondoAuto: true, sottofondo: null} : {sottofondoAuto: false, sottofondo: null})){ apriSceltaSottofondo(); aggiornaBard(); } },
  bardAggiungi: () => apriBardAggiungi(),
  bardTipo: v => { bardNuovoTipo = v; apriBardAggiungi(); },
  bardMinuti: v => { bardMinuti = +v; apriBardAggiungi(); },
  bardGenera: () => generaBard(),
  bardFileScegli: () => { const i = $('#bardFile'); i && i.click(); },
  bardTogli: async (v, b) => { if (b.dataset.conferma !== '1'){ b.dataset.conferma = '1'; b.textContent = 'Sicuro?'; return; }
    try { await bardTogliFile(String(v).split('|')); await caricaBard(); avviso('Tolto dalla stanza'); } catch(e) { avviso(e.message, true); } },
  bardRicarica: () => caricaBard(),
  bardDoveScambia: () => { const v = suonoQui() ? 'stanza' : ID_TELEFONO; mandaBard({dove: v}); if (v === ID_TELEFONO) lettore.sblocca(); aggiornaBard(); avviso(v === ID_TELEFONO ? 'Il suono ora esce da questo telefono' : 'Il suono ora esce dal TV della stanza'); },
  bardDove: v => { mandaBard({dove: v}); if (v === ID_TELEFONO) lettore.sblocca(); disegnaImpostazioni(); },
  ingresso: () => vai(scheda === 'crea' || scheda === 'paesaggi' ? 'finestre' : ultimaPrincipale), apriScheda: v => vai(v),
  ascoltoOnOff: v => { if (Ascolto.modo() !== 'tieni') Ascolto.commuta(v); },   /* in «tieni premuto» comandano pointerdown/up */
  ascoltoFerma: () => { Ascolto.fermaTutto(); fermaSuoni(); },
  ascoltoModo: v => { imp.ascoltoModo = v; salvaImp(); Ascolto.fermaTutto(); apriParoleAscolto(); },
  ascoltoTasto: (v, b) => { Ascolto.prendiTasto(v); b.textContent = 'premi un tasto…'; },
  ascoltoParole: () => apriParoleAscolto(),
  ascoltoGruppo: (v, b) => { imp.ascoltoGruppi = Object.assign({}, Ascolto.gruppi(), {[v]: !Ascolto.gruppi()[v]}); salvaImp(); b.setAttribute('aria-checked', String(Ascolto.gruppi()[v])); Ascolto.rifai(); },
  ascoltoRipristina: () => { imp.paroleAscolto = {}; salvaImp(); Ascolto.rifai(); apriParoleAscolto(); },
  vaiImpBard: () => { aperti.add('bard'); scrivi('atm-gruppi-aperti', [...aperti]); vai('impostazioni'); },
  chiudiFoglio: () => chiudiFoglio(),
  ora: v => cambia({ora:v}),
  luceTaverna: v => { if (v === 'scuri') return cambia({scuri: !scena.scuri}); const l = Object.assign({t: 1, l: 1, c: 1}, scena.luci || {}); l[v] = l[v] ? 0 : 1; cambia({luci: l}); },
  meteo: v => {   /* 8/11: il vento lo decide il tempo · 5/12: «Come fuori» = il tempo di adesso a casa (js/meteo.js) */
    if (v !== 'vero') return cambia({meteo: v, vento: null, meteoVero: false});
    const s = {meteoVero: true, meteoDove: scena.meteoDove || METEO_DOVE_PRED, nebbiaSale: false};
    const m = meteoFuori(s.meteoDove); if (m) Object.assign(s, {meteo: m.meteo, intensita: m.intensita, vento: m.vento});
    else avviso('Chiedo il tempo di fuori: arriva fra qualche secondo');
    cambia(s);
  },
  fps: (v, b) => { cambia({fps:+v}); b.parentNode.querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', String(x === b))); },
  accendi: () => cambia({acceso: !scena.acceso}),
  /* 2/12 (Maurizio: «su Illusionist serve pulsante per accendere o spegnere audio, suoni ambientali e musica»): spento = Bard
     tace tutto (le scelte restano); acceso = suoni del paesaggio e del tempo accesi, e la musica se c'è una lista */
  /* 3/12 · Musica e Suoni, ognuno per conto suo. Se prima era tutto spento («audio» falso), riaccendendo uno l'altro resta spento */
  musicaOnOff: () => { const m = Object.assign({i: 0, casuale: false}, bardStato.musica || {}), brani = bardDi('musica').map(voceBard);
    if (musicaAccesa()){ if (mandaBard({musicaAuto: false, musica: Object.assign(m, {acceso: false})})) avviso('Musica spenta'); }
    else { if (!brani.length && !(m.brani || []).length) return avviso('Non ci sono musiche: preparale in Impostazioni → Suoni della stanza', true);
      if (mandaBard(Object.assign({audio: true, musicaAuto: false, musica: Object.assign(m, {acceso: true, brani: brani.length ? brani : m.brani})}, bardStato.audio === false ? {ambiente: false} : {}))) avviso('Musica accesa'); }
    tastiAudio(); aggiornaBard(); },
  suoniOnOff: () => {
    if (ambienteAcceso()){ if (mandaBard({ambiente: false})) avviso('Suoni spenti'); }
    else { const t = bardStato.tempo || {};
      if (mandaBard(Object.assign({audio: true, ambiente: true, vita: Object.assign({volume: .55}, bardStato.vita, {acceso: true}), tempo: Object.assign({volume: .6}, t, {acceso: true})},
        bardStato.audio === false ? {musica: Object.assign({}, bardStato.musica || {}, {acceso: false})} : {}))) avviso('Suoni accesi'); }
    tastiAudio(); aggiornaBard(); },

  effetto: v => {
    /* ⚠ 9/11 (Maurizio: «la nebbia che sale non deve poi scendere da sola, non si capisce; al massimo un tasto per farla
       scendere»): non è più un effetto che passa ma uno stato della scena. Un tocco: sale e resta; un altro: scende */
    { const pq = libreria.find(x => x.id === scena.paesaggio);
      if (eInterno(pq) && v !== 'tuono') return avviso('Siamo dentro ' + (pq.nome || 'la sala') + ': il cielo non si vede. Il tuono lontano invece si sente.'); }
    if (v === 'nebbia'){ const su = !scena.nebbiaSale; cambia({nebbiaSale: su, nebbiaSaleDa: Date.now(), nebbiaSaleK0: salita()});
      avviso(su ? 'La nebbia sale dalle valli e resta. Tocca di nuovo per farla scendere' : 'La nebbia scende nelle valli'); return; }
    if (v === 'meteora' && !eNotte()) return avviso('Le stelle cadenti si vedono solo di notte');
    if (v === 'meteora' && ['nebbia', 'pioggia', 'temporale', 'neve'].includes(scena.meteo)) return avviso('Col cielo coperto la stella cadente non si vedrebbe');
    if (v === 'stormo' && eNotte()) return avviso('Di notte gli uccelli dormono');
    const d = {tipo: v, seme: Math.floor(Math.random() * 1e9)};
    if (canale.manda('effetto', d)) avviso(v === 'nebbia' ? 'La nebbia sale dalle valli: in mezzo minuto arriva sotto l\'abbazia, resta un minuto e poi se ne va' : (EFFETTI.find(e => e[0] === v) || [, , 'Effetto'])[2]);   /* 9/11: «non ho capito come funziona» */
    postaAnteprima({tipo: 'effetto', effetto: d});
    if (suonoQui()){ if (v === 'tuono') lettore.tuono(6, .4); if (v === 'raffica' && lettore.raffica) lettore.raffica(); if (v === 'stormo') lettore.colpoVita('stormo'); }
  },
  schermoIntero: (v) => apriSchermoIntero(v),
  chiudiSchermoIntero: () => chiudiSchermoIntero(),
  lampo: () => { if (canale.manda('lampo')) avviso('Lampo!'); postaAnteprima({tipo:'lampo'}); if (suonoQui()) lettore.tuono(); },
  vaiPaesaggi: () => vai('paesaggi'), vaiCrea: () => { chiudiFoglio(); vai('crea'); }, vaiImp: () => vai('impostazioni'),
  aggiungiPaesaggio: () => apriAggiungiPaesaggio(),
  aggiungiWebVai: () => { chiudiFoglio(); vistaPaesaggi = 'web'; vai('paesaggi'); setTimeout(() => { const i = $('#cercaWeb'); i && i.focus(); }, 50); },
  aggiungiYTVai: () => { chiudiFoglio(); vistaPaesaggi = 'yt'; vai('paesaggi'); },
  vento: v => cambia({vento: v === '' ? null : +v, meteoVero: false}),
  movimento: (v, b) => { cambia({movimento: scena.movimento === false}); b.setAttribute('aria-checked', String(scena.movimento !== false)); },
  prospettiva: (v, b) => { cambia({prospettiva: scena.prospettiva === false}); b.setAttribute('aria-checked', String(scena.prospettiva !== false)); },
  vistaP: v => { vistaPaesaggi = v; disegnaPaesaggi(); },
  apri: v => { const p = libreria.find(x => x.id === v); if (p) apriPaesaggio(p); },
  apriWeb: v => apriWeb(risultatiWeb[+v]),
  mostra: v => { const p = libreria.find(x => x.id === v); if (p){ mostraPaesaggio(p); chiudiFoglio(); } },
  vediLuce: (v, b) => { const p = libreria.find(x => x.id === foglioAperto); if (!p) return; const tv = v.startsWith('est-');
    $('#dettImg').src = miniDi(p.immagini, v); $('#dettImg').style.objectFit = tv ? 'contain' : 'cover';
    document.querySelectorAll('#foglioDentro [data-fai="vediLuce"]').forEach(x => x.setAttribute('aria-pressed', String(x === b)));
    if (!tv && scena.paesaggio === p.id && !comandaDM()) cambia({ora: v}); },
  modifica: v => {
    const p = libreria.find(x => x.id === v); if (!p) return;
    apriFoglio(`<h3 style="font:500 16px var(--display);letter-spacing:.12em;text-transform:uppercase;margin:4px 0 8px">Modifica</h3>
      <label class="campo"><span>Nome</span><input id="modNome" maxlength="40" value="${esc(p.nome)}"></label>
      <label class="campo"><span>Parole chiave</span><input id="modParole" value="${esc((p.parole || []).join(', '))}"></label>
      <button class="btn oro piena" data-fai="salvaModifica" data-v="${p.id}">${icona('spunta', 18)}Salva</button>`);
  },
  salvaModifica: async v => {
    const p = libreria.find(x => x.id === v); if (!p) return;
    const nome = $('#modNome').value.trim() || p.nome, parole = paroleChiave($('#modParole').value);
    try { await rinominaPaesaggio(casa, p, nome, parole); aggiornaInLibreria(p); chiudiFoglio(); disegnaPaesaggi(); avviso('Salvato'); }
    catch(e) { avviso(e.message, true); }
  },
  elimina: async (v, b) => {
    const p = libreria.find(x => x.id === v); if (!p) return;
    if (b.dataset.conferma !== '1'){ b.dataset.conferma = '1'; b.innerHTML = icona('avviso', 18) + 'Non si recupera più: tocca ancora per eliminarlo';
      setTimeout(() => { if (b.isConnected && b.dataset.conferma === '1'){ b.dataset.conferma = ''; b.innerHTML = icona('cestino', 18) + 'Elimina questo paesaggio'; } }, 5000); return; }
    b.disabled = true; b.innerHTML = icona('cestino', 18) + 'Elimino…';
    try { await togliPaesaggio(casa, p); libreria = libreria.filter(x => x.id !== p.id); chiudiFoglio(); disegnaPaesaggi(); avviso('Eliminato');
      if (scena.paesaggio === p.id && libreria[0]) mostraPaesaggio(libreria[0]); }   /* 9/11: se era in onda, va in onda un altro (prima gli schermi restavano su file che non c'erano più) */
    catch(e) { b.disabled = false; b.dataset.conferma = ''; b.innerHTML = icona('cestino', 18) + 'Elimina questo paesaggio'; avviso(e.message, true); }
  },
  rifaiLargo: async (v, b) => {
    const p = libreria.find(x => x.id === v); if (!p) return;
    if (b.dataset.conferma !== '1'){ b.dataset.conferma = '1'; b.innerHTML = icona('avviso', 18) + 'Le animazioni delle finestrelle si perdono: tocca ancora';
      setTimeout(() => { if (b.isConnected && b.dataset.conferma === '1'){ b.dataset.conferma = ''; b.innerHTML = icona('scintilla', 18) + 'Rifai largo per le finestrelle · ≈ ' + euro(costoRifaiLargo(p)); } }, 5000); return; }
    b.hidden = true; await rifaiLargo(p);
    if (scena.paesaggio === p.id){ Object.assign(scena, scenaDi(p)); mandaScena(); }
  },
  completa: async v => {
    const p = libreria.find(x => x.id === v); if (!p) return;
    const m = Ai.modello(imp.modello); if (!imp.chiavi[m.fornitore]){ avviso('Serve la chiave nelle Impostazioni → AI e chiavi.', true); return; }
    await completaPaesaggio(p, (($('#tvDesc') || {}).value || '').trim());
  },
  /* 8/11 · un solo pulsante AI nella scheda: panorama largo se serve, poi quello che manca */
  migliora: async (v, b) => {
    const p = libreria.find(x => x.id === v); if (!p) return;
    const m = Ai.modello(imp.modello); if (!imp.chiavi[m.fornitore]){ avviso('Serve la chiave nelle Impostazioni → AI e chiavi.', true); return; }
    const stretta = b.dataset.stretta === '1', desc = (($('#tvDesc') || {}).value || '').trim();
    if (stretta && Object.keys(p.animati).some(k => !k.startsWith('est-')) && b.dataset.conferma !== '1'){
      b.dataset.conferma = '1'; b.innerHTML = icona('avviso', 18) + 'Le animazioni delle finestrelle si rifanno: tocca ancora';
      setTimeout(() => { if (b.isConnected && b.dataset.conferma === '1'){ b.dataset.conferma = ''; b.innerHTML = icona('scintilla', 18) + "Completa con l'AI · ≈ " + euro(costoMigliora(p, stretta)); } }, 5000); return; }
    b.hidden = true; const n = $('#miglioraNota'); if (n) n.hidden = true;
    if (stretta) await rifaiLargo(p);
    if (cosaManca(p).length) await completaPaesaggio(p, desc);
    if (scena.paesaggio === p.id){ Object.assign(scena, scenaDi(p)); mandaScena(); }
  },
  cieli: async v => {
    const p = libreria.find(x => x.id === v); if (!p) return;
    const m = Ai.modello(imp.modello); if (!imp.chiavi[m.fornitore]){ avviso('Serve la chiave nelle Impostazioni.', true); return; }
    await conLavoro('cieli', async L => {
      L.p = p; L.anteprime.giorno = {url:p.immagini.giorno};
      if (!p.immagini.profondita){ const foto = await (await fetch(p.immagini.giorno)).blob(); await faiProfondita(p, foto); }   /* serve a sapere dov'è il cielo */
      await faiCieli(p); aggiornaInLibreria(p);
    });
  },
  /* 10/11 · ANIMAZIONI, una sola scelta (Maurizio: «troppe opzioni, non sono chiare»): una casella per video, 4 luci ×
     finestrelle e TV. Già segnate quelle che mancano; tocchi una già fatta per rifarla. Che cosa si muove, durata e
     modello sono fissi */
  anima: v => {
    const p = libreria.find(x => x.id === v); if (!p) return;
    const mv = MODELLI_VIDEO.find(x => x.id === imp.video.modello) || MODELLI_VIDEO[0];
    const viste = [[false, 'Finestrelle'], ...(p.immagini['est-giorno'] ? [[true, 'TV']] : [])];
    const ORE = ['giorno','alba','tramonto','notte'];
    const casella = (tv, o) => { const pre = tv ? 'est-' : '', c = pre + o;
      if (!p.immagini[c]) return `<span class="anim-casella vuota"><span>${NOME_ORA[o]}</span><small>manca l'immagine</small></span>`;
      const fatto = !!p.animati[c], serve = ORE_ANIMATE.includes(o);
      return `<button class="anim-casella" data-fai="animSegna" data-v="${c}" aria-pressed="${!fatto && serve}"><img alt="" src="${esc(p.immagini[c])}"><span>${NOME_ORA[o]}</span><small>${fatto ? 'fatta · tocca per rifarla' : serve ? 'da fare' : 'dal ' + (o === 'alba' ? 'tramonto' : 'giorno') + ' · tocca per animarla'}</small></button>`; };
    apriFoglio(`<h3 style="font:500 16px var(--display);letter-spacing:.12em;text-transform:uppercase;margin:4px 0 4px">Animazioni «${esc(p.nome)}»</h3>
      <p class="nota" style="margin-top:0">Giorno e tramonto hanno il loro video, sulle finestrelle e sul TV; l'alba prende il movimento del tramonto e la notte quello del giorno. In oro quelli da fare.</p>
      ${viste.map(([tv, t]) => `<div class="sezione">${titolo(tv ? 'tv' : 'monofora', t)}<div class="anim-griglia">${ORE.map(o => casella(tv, o)).join('')}</div></div>`).join('')}
      <button class="btn oro piena" style="margin-top:14px" id="animaVia" data-fai="animaVia" data-v="${p.id}"></button>
      <p class="nota">Ogni video richiede qualche minuto: tieni il telefono acceso su questa pagina.</p>
      <div id="lavoroFoglio"></div>`);
    foglioAperto = p.id; contaAnim(mv);
  },
  animSegna: (v, b) => { b.setAttribute('aria-pressed', String(b.getAttribute('aria-pressed') !== 'true'));
    const sm = b.querySelector('small'), p = libreria.find(x => x.id === foglioAperto);
    const o = v.replace('est-', ''), on = b.getAttribute('aria-pressed') === 'true';
    if (sm && p) sm.textContent = p.animati[v] ? (on ? 'da rifare' : 'fatta · tocca per rifarla') : ORE_ANIMATE.includes(o) ? (on ? 'da fare' : 'non la faccio') : (on ? 'da fare' : 'dal ' + (o === 'alba' ? 'tramonto' : 'giorno') + ' · tocca per animarla');
    contaAnim(); },
  /* 4/11 · dove sale il fumo: tocca l'immagine per aggiungere un comignolo, tocca un punto per toglierlo */
  fumo: async v => {
    const p = libreria.find(x => x.id === v); if (!p) return;
    const leggiPunti = async u => { if (!u) return null; try { const j = await (await fetch(u, {cache:'no-cache'})).json(); const v = j.punti || []; v.fuochi = j.fuochi || []; return v; } catch(e) { return null; } };   /* 9/11: i fuochi lontani restano */
    editorFumo = {p, vista: 'nord', punti: {nord: await leggiPunti(p.immagini.comignoli), est: await leggiPunti(p.immagini['est-comignoli'])}, cambiati: {}};
    disegnaEditorFumo();
  },
  fumoVista: v => { if (!editorFumo) return; editorFumo.vista = v; disegnaEditorFumo(); },
  fumoTrova: async () => {
    const E = editorFumo; if (!E) return;
    const est = E.vista === 'est', img = E.p.immagini[est ? 'est-giorno' : 'giorno'];
    const b = $('#fumoTrova'); if (b){ b.disabled = true; b.textContent = 'Cerco…'; }
    try { E.punti[E.vista] = await Ai.trovaComignoli({chiavi: imp.chiavi, foto: await (await fetch(img)).blob()}); E.cambiati[E.vista] = true; }
    catch(e) { avviso(e.message, true); }
    disegnaEditorFumo();
  },
  fumoSalva: async () => {
    const E = editorFumo; if (!E) return;
    try {
      for (const vv of Object.keys(E.cambiati)){ const est = vv === 'est';
        const pv = E.punti[vv] || [], fu = pv.fuochi || (E.fuochi && E.fuochi[vv]) || [];
        E.p.immagini[(est ? 'est-' : '') + 'comignoli'] = await caricaComignoli(casa, E.p, est, pv, fu) + '?v=' + Date.now().toString(36); }
      aggiornaInLibreria(E.p); avviso('Comignoli salvati'); E.cambiati = {}; apriPaesaggio(E.p); editorFumo = null;
    } catch(e) { avviso(e.message, true); }
  },
  aggiornaVia: () => aggiornaVecchiVia(),
  rifaiAnimVia: () => rifaiAnimVia(),
  clipVia: () => clipVia(),
  animaVia: async v => {
    const p = libreria.find(x => x.id === v); if (!p) return;
    if (!imp.chiavi.google){ avviso('Serve la chiave Google (Gemini) nelle Impostazioni.', true); return; }
    const quali = [...document.querySelectorAll('.anim-casella[aria-pressed="true"]')].map(b => b.dataset.v)
      .map(c => ({tv: c.startsWith('est-'), ora: c.replace('est-', '')}));
    if (!quali.length) return;
    await conLavoro('anima', async L => {
      L.p = p;
      for (const {tv, ora} of quali){
        const pre = tv ? 'est-' : '', img = p.immagini[pre + ora];
        L.anteprime[pre + ora] = {url: img};
        try { await faiAnimazione(p, await (await fetch(img)).blob(), ora, imp.elementi, tv); aggiornaInLibreria(p); }
        catch(e) { passo(pre + 'anim-' + ora, 'errore', (tv ? 'TV · ' : '') + 'Animazione ' + NOME_ORA[ora] + ': ' + e.message); segnala(e); if (e.tipo === 'credito' || e.tipo === 'chiave') break; }
      }
    });
  },
  elemento: (v, b) => { const i = imp.elementi.indexOf(v); if (i >= 0) imp.elementi.splice(i, 1); else imp.elementi.push(v); salvaImp(); b.setAttribute('aria-pressed', String(i < 0)); },
  aggiungiWeb: async () => {
    const f = foglioAperto; if (!f || !f.grande) return;
    const nome = $('#webNome').value.trim() || 'Foto', parole = paroleChiave($('#webParole').value);
    await conLavoro('web', async L => {
      passo('scarico', 'ora', 'Scarico la foto…');
      const r = await fetch(f.grande); if (!r.ok) throw new Error('Non riesco a scaricare la foto (' + r.status + ').');
      const jpg = await inJpeg(await r.blob());
      const p = {id: Date.now().toString(36), tipo:'foto', nome, parole, immagini:{}, animati:{}, file:[], fuoco:null, creato:Date.now()};
      p.immagini.giorno = await caricaLuce(casa, p, 'giorno', jpg); L.p = p; L.anteprime.giorno = {url:p.immagini.giorno};
      passo('scarico', 'fatto', 'Foto salvata nella libreria'); aggiornaInLibreria(p);
      await faiProfondita(p, jpg); aggiornaInLibreria(p);
    });
  },
  salvaYT: async () => {
    const link = $('#ytLink').value.trim();
    const id = (link.match(/(?:youtu\.be\/|v=|\/embed\/|\/shorts\/|\/live\/)([\w-]{11})/) || link.match(/^([\w-]{11})$/) || [])[1];
    if (!id){ avviso('Link di YouTube non riconosciuto.', true); return; }
    const nome = $('#ytNome').value.trim() || 'Video', parole = paroleChiave(nome);
    try { const p = await salvaVideoYT(casa, {id, nome, parole}); libreria.unshift(p); vai('finestre'); avviso('Aggiunto: ' + nome); }
    catch(e) { avviso(e.message, true); }
  },
  stile: v => { imp.stile = v; salvaImp(); disegnaCrea(); },
  idea: v => { const [n, d, e] = IDEE[+v]; $('#creaNome').value = n; $('#creaDesc').value = d; if ($('#creaEst')) $('#creaEst').value = e || ''; },
  tvToggle: () => { imp.tv = imp.tv === false; salvaImp(); disegnaCrea(); },
  vistaTv: async v => {
    const p = libreria.find(x => x.id === v); if (!p) return;
    const m = Ai.modello(imp.modello); if (!imp.chiavi[m.fornitore]){ avviso('Serve la chiave nelle Impostazioni.', true); return; }
    const desc = ($('#tvDesc') || {}).value || '';
    await conLavoro('tv', async L => {
      L.p = p; L.anteprime.giorno = {url:p.immagini.giorno};
      const foto = await (await fetch(p.immagini.giorno)).blob();
      /* le luci della vista nord ci sono già, magari col sole: qui all'alba se ne vede solo il chiarore (mai due soli) */
      await faiVistaEst(p, foto, desc.trim(), false); aggiornaInLibreria(p);
    });
  },
  luce: v => { imp.luci[v] = !imp.luci[v]; salvaImp(); disegnaCrea(); },
  animaToggle: () => { imp.anima = !imp.anima; salvaImp(); disegnaCrea(); },
  risparmioToggle: () => { imp.risparmio = imp.risparmio === false; salvaImp(); disegnaImpostazioni(); },
  cieloToggle: () => { imp.cielo = imp.cielo === false; salvaImp(); disegnaCrea(); },
  crea: () => crea(),
  creaRichiestaVia: () => creaRichiestaVia(),
  bozzeVia: () => bozzeVia(),
  bozzaScelta: v => bozzaScelta(v),
  rifaiOreVia: () => rifaiOreVia(),
  rifaiOreAnima: () => rifaiOreAnima(),
  bozzaCoppia: v => bozzaCoppia(v),
  bozzaCoppiaVia: () => bozzaCoppiaVia(),
  /* le bozze degli stili: la scelta la legge Claude (lavoro-telefono.json) e rifà le bozze della taverna in quello stile */
  bozzaStile: v => { const d = bozzeStato && bozzeStato.richiesta, x = d && d.opzioni.find(y => y.id === v); if (!x) return;
    bozzeStato.scelta = v; salvaBozze(); rapportoLavoro({messaggio: 'scelta la bozza ' + v + ' · ' + x.nome, stileScelto: x.stile || v, sceltaBozza: v, chiave: d.chiave});
    chiudiFoglio(); avviso(d.bottone ? 'Scelta: ' + x.nome + '. Claude prepara il resto così.' : 'Stile scelto: ' + x.nome + '. Claude rifà le bozze in questo stile.'); },
  bozzeRivedi: () => { const d = leggi('atm-bozze', null); if (d && d.richiesta) mostraBozze(d.richiesta); },
  modello: v => { imp.modello = v; salvaImp(); disegnaImpostazioni(); },
  qualita: v => { imp.qualita = v; salvaImp(); disegnaImpostazioni(); },
  secondi: v => { imp.video.secondi = +v; salvaImp(); disegnaImpostazioni(); },
  giroVideo: v => { imp.video.giro = +v; salvaImp(); if (foglioAperto === 'creaRichiesta' && chiediCrea.d) chiediCrea(chiediCrea.d); },
  vediChiave: v => { const el = document.getElementById(v); el.type = el.type === 'password' ? 'text' : 'password'; },
  nFinestre: v => { assetto = assettoOPredefinito(); assetto.n = +v; mandaFori(); disegnaImpostazioni(); if (scheda === 'finestre') aggiornaFinestre(); },
  bordi: () => { mostraBordi = !mostraBordi; canale.manda('fori', Object.assign({mostra: mostraBordi}, assettoOPredefinito())); disegnaImpostazioni(); },
  copia: v => { navigator.clipboard?.writeText(v).then(() => avviso('Link copiato')).catch(() => avviso(v)); },
  accCodiceEmail: async () => {
    const email = ($('#accEmail') || {}).value || '';
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email.trim())){ avviso('Scrivi un\'email valida.', true); return; }
    try { await Accesso.chiediCodiceEmail(email); scrivi('atm-email', email.trim()); emailInAttesa = email.trim(); scrivi('atm-email-attesa', emailInAttesa); /* nel foglio la riga verde basta: l'avviso in basso copriva il campo del codice */ if (foglioAperto === 'benvenuto'){ apriBenvenuto(); setTimeout(() => { const c = $('#accCodice'); if (c) c.focus(); }, 50); } else { disegnaImpostazioni(); avviso('Codice mandato: guarda la posta'); } }
    catch(e) { avviso(e.message, true); }
  },
  accEntra: async () => {
    const cod = ($('#accCodice') || {}).value || '', email = ((($('#accEmail') || {}).value) || emailInAttesa || '').trim();
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)){ avviso('Scrivi prima la tua email, quella a cui è arrivato il codice.', true); return; }
    if (String(cod).replace(/\D/g, '').length < 6){ avviso('Scrivi il codice che c\'è nell\'email.', true); return; }
    try { await Accesso.verificaCodiceEmail(email, cod); scrivi('atm-email', email); emailInAttesa = ''; scrivi('atm-email-attesa', ''); avviso('Sei dentro'); chiudiFoglio(); scrivi('atm-benvenuto-visto', false); await avviaAccesso(); if (account && casaPrivata && foglioAperto !== 'conferma') apriBenvenuto(); }
    catch(e) { avviso(e.message, true); }
  },
  accAltra: () => { emailInAttesa = ''; scrivi('atm-email-attesa', ''); if (foglioAperto === 'benvenuto') apriBenvenuto(); else disegnaImpostazioni(); },
  apriBenvenuto: () => apriBenvenuto(),
  benvenutoDopo: () => { scrivi('atm-benvenuto-visto', true); chiudiFoglio(); },
  benvenutoFine: () => { scrivi('atm-benvenuto-visto', true); chiudiFoglio(); if (scheda === 'impostazioni') disegnaImpostazioni(); },
  chiudiFoglio: () => chiudiFoglio(),
  aggiungiSchermo: () => apriAggiungi(),
  inquadraInvito: () => apriAggiungi(true),
  codiceScritto: () => { const c = Accesso.codiceDa(($('#qrCodice') || {}).value); if (!c){ avviso('Il codice ha 6 cifre.', true); return; } fermaCamera(); confermaAggiunta(c); },
  aggiungiOra: async v => {
    try {
      const r = await Accesso.abbina(v, casaPrivata.id);
      canale.manda('abbinato', {});
      membri = await Accesso.membri(casaPrivata.id);
      apriFoglio(`<div class="benvenuto" style="text-align:center">${icona('spunta', 34)}<h3>«${esc(r.nome || 'Schermo')}» è nella tua stanza</h3>
        <p class="nota">Fra qualche secondo mostra il paesaggio. Puoi rinominarlo nelle Impostazioni.</p>
        <button class="btn oro piena" data-fai="aggiungiSchermo">${icona('qr', 18)}Aggiungi un altro schermo</button>
        <button class="btn piena" style="margin-top:8px" data-fai="chiudiFoglio">Fatto</button></div>`);
      foglioAperto = 'fatto';
      if (scheda === 'impostazioni') disegnaImpostazioni();
    } catch(e) { avviso(e.message, true); }
  },
  accRinomina: async v => {
    const m = membri.find(x => x.utente === v); const nome = prompt('Nome di questo membro della stanza', m ? m.nome : '');
    if (nome == null || !nome.trim()) return;
    try { await Accesso.rinomina(casaPrivata.id, v, nome.trim()); membri = await Accesso.membri(casaPrivata.id); disegnaImpostazioni(); }
    catch(e) { avviso('Nome non cambiato: ' + e.message, true); }
  },
  accEsciOvunque: async (v, b) => {
    if (b.dataset.conferma !== '1'){ b.dataset.conferma = '1'; b.textContent = 'Sicuro? Tocca ancora'; return; }
    await Accesso.esci(true); location.reload();
  },
  accChiudiVecchio: async (v, b) => {
    const fuori = membri.filter(m => m.ruolo === 'schermo').length;
    if (b.dataset.conferma !== '1'){ b.dataset.conferma = '1'; b.textContent = `Sicuro? Restano solo i ${fuori} schermi nella stanza`; return; }
    await conLavoro('chiudi', async L => {
      passo('chiudi', 'ora', 'Chiudo il vecchio link…');
      await Accesso.chiudiVecchio(casaPrivata.id);
      canale.manda('vecchioChiuso', {});
      const cartella = await cartellaDi(casa), dep = clientDeposito().storage.from(DEPOSITO);
      const {data} = await dep.list('finestre/' + cartella, {limit:1000});
      const nomi = (data || []).map(f => 'finestre/' + cartella + '/' + f.name);
      for (let i = 0; i < nomi.length; i += 100) await dep.remove(nomi.slice(i, i + 100));
      passo('chiudi', 'fatto', `Vecchio link chiuso, ${nomi.length} immagini tolte dal deposito pubblico`);
      dimenticaVecchio();
    });
    disegnaImpostazioni();
  },
  accEsci: async () => { await Accesso.esci(); location.reload(); },
  accNuovaStanza: async () => {
    const nome = prompt('Come si chiama la nuova stanza? (per esempio «Club» o «Casa di Luca»)', '');
    if (!nome || !nome.trim()) return;
    try { const id = await Accesso.nuovaCasa(nome.trim()); scrivi('atm-stanza', id); location.reload(); } catch(e) { avviso(e.message, true); }
  },
  accRinominaStanza: async () => {
    const nome = prompt('Nuovo nome della stanza', casaPrivata && casaPrivata.nome || '');
    if (!nome || !nome.trim()) return;
    try { await Accesso.rinominaStanza(casaPrivata.id, nome); casaPrivata.nome = nome.trim(); stanze = await Accesso.mieCase(); disegnaImpostazioni(); } catch(e) { avviso(e.message, true); }
  },
  /* un codice da scrivere in DMaster sul computer, al posto dell'email (31/10) */
  accCodiceComputer: async () => {
    let c;
    try { c = await Accesso.creaCodiceComputer(); } catch(e) { avviso(e.message, true); return; }
    const leggibile = c.slice(0, 4) + ' ' + c.slice(4);
    apriFoglio(`<div class="benvenuto" style="text-align:center">${icona('chiave', 30)}<h3>Entra da un computer</h3>
      <p class="nota">In DMaster sul computer: «Entra» → «Hai l'app sul telefono? Scrivi il codice», e scrivi:</p>
      <div class="codice-grande" style="font-family:ui-monospace,Menlo,monospace;font-size:min(34px,8vw);letter-spacing:.12em;margin:14px 0;white-space:nowrap;color:var(--oro-chiaro,#f0cb5b)">${esc(leggibile)}</div>
      <p class="nota" id="statoCodice">Vale 5 minuti, una volta sola. Non dirlo a chi non deve entrare nel tuo account.</p>
      <button class="btn piena" data-fai="chiudiFoglio">Chiudi</button></div>`);
    foglioAperto = 'codice-computer';
    const giro = setInterval(async () => {
      if (foglioAperto !== 'codice-computer'){ clearInterval(giro); return; }
      const st = await Accesso.statoAccesso(c).catch(() => 'attesa');
      const el = $('#statoCodice'); if (!el) { clearInterval(giro); return; }
      if (st === 'usato'){ clearInterval(giro); el.innerHTML = '<b>Fatto: il computer è entrato.</b>'; navigator.vibrate && navigator.vibrate(40); }
      else if (st === 'scaduto'){ clearInterval(giro); el.textContent = 'Il codice è scaduto: chiudi e chiedine un altro.'; }
    }, 2500);
  },
  accReclama: async () => {
    await conLavoro('reclama', async L => {
      passo('reclama', 'ora', 'Collego la stanza al tuo account…');
      const id = await Accesso.reclama(casa, 'Stanza');
      casaPrivata = (await Accesso.mieCase()).find(c => c.id === id);
      passo('reclama', 'fatto', 'La stanza è tua');
      await copiaNelPrivato(L);
      CASA_PRIVATA = Accesso.libreria(casaPrivata); libreriaStato = 'da caricare';
      if (!canalePrivato) canalePrivato = Accesso.canale(casaPrivata.id, gestoreCanale);
      membri = await Accesso.membri(casaPrivata.id);
      await caricaLibreria();
      if (scena.paesaggio){ const p = libreria.find(x => x.id === scena.paesaggio); if (p){ Object.assign(scena, scenaDi(p)); mandaScena(); } }
    });
    disegnaImpostazioni();
    if (casaPrivata) apriBenvenuto();
  },
  accCopia: async () => {
    await conLavoro('copia', async L => { await copiaNelPrivato(L); CASA_PRIVATA = Accesso.libreria(casaPrivata); libreriaStato = 'da caricare'; await caricaLibreria(); });
    disegnaImpostazioni();
  },
  accMostraCodici: () => { if (canale.manda('mostraCodice', {})) avviso('Gli schermi accesi mostrano il loro QR per 10 minuti'); else avviso('Nessuno schermo collegato', true); },
  accTogli: async (v, b) => {
    if (b.dataset.conferma !== '1'){ b.dataset.conferma = '1'; b.textContent = 'Sicuro?'; return; }
    try { await Accesso.togliMembro(casaPrivata.id, v); membri = await Accesso.membri(casaPrivata.id); disegnaImpostazioni(); avviso('Tolto dalla stanza'); }
    catch(e) { avviso(e.message, true); }
  },
  lavoriSu: v => { imp.lavoriSu = v === 'telefono' ? 'telefono' : 'ally'; salvaImp(); disegnaImpostazioni(); },
  mandaChiaviAlly: () => Ally.mandaChiavi(),
  luciChiavi: () => LuciVere.mandaChiavi(),
  luciProva: v => LuciVere.prova(v),
  ricaricaFinestre: () => { if (canale.manda('ricarica')){ rimanda = true; avviso('Le finestre si ricaricano'); } else avviso('Non collegato', true); },
};
Object.assign(AZIONI, AZIONI_DM, AZIONI_PM);   /* 27/12 · la scheda DMaster */
document.addEventListener('click', e => {
  const b = e.target.closest('[data-fai]'); if (!b || b.disabled) return;
  if (comandaDM() && BLOCCATE_DA_DM.has(b.dataset.fai)){ e.preventDefault(); avvisoInMano(); return; }
  if (!LAVORATORE && imp.lavoriSu === 'ally' && Ally.FA.has(b.dataset.fai)){ e.preventDefault(); Ally.avvia(b.dataset.fai, b.dataset.v, b); return; }
  const f = AZIONI[b.dataset.fai]; if (f){ e.preventDefault(); f(b.dataset.v, b); }
});
/* la stanza di questo telefono (31/10): si cambia e si riparte da lì */
document.addEventListener('change', e => {
  if (e.target.matches('[data-cambia="bardUscita"]')){ const c = bardCasse.find(x => x.id === e.target.value); mandaBard({uscitaTv: c ? {id: c.id, nome: c.nome} : null}); avviso(c ? 'Il TV suona da: ' + c.nome : 'Il TV suona dall\'uscita di Windows'); return; }
  if (e.target.matches('[data-cambia="bardUscitaFam"]')){ const f = e.target.dataset.v, c = bardCasse.find(x => x.id === e.target.value);
    const us = Object.assign({}, bardStato.usciteTv || {}); if (c) us[f] = {id: c.id, nome: c.nome}; else delete us[f];
    mandaBard({usciteTv: us}); avviso((FAMIGLIE_USCITA.find(x => x[0] === f) || [,,f])[2] + ': ' + (c ? c.nome : 'come sopra')); return; }
  if (e.target.matches('[data-cambia="luciMappa"]')){ LuciVere.cambiaMappa(e.target.dataset.g, e.target.value); return; }
  if (e.target.matches('[data-cambia="accStanza"]') && e.target.value && (!casaPrivata || e.target.value !== casaPrivata.id)){ scrivi('atm-stanza', e.target.value); location.reload(); }
});
document.addEventListener('keydown', e => { if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('[role="switch"]')){ e.preventDefault(); e.target.click(); } });

/* ═══ 21/11 · ALLY: il lavoratore e il suo lucchetto ═══════════════════════════════════════════════════════════
   Lavoratore (sulla Ally, ?lavoratore=1): ogni minuto scrive finestre/banco/ally-lavoratore.json (vivo, quali chiavi ha,
   la metà pubblica del suo lucchetto); ogni 5 s guarda ally-chiavi.json (chiavi chiuse dal telefono) e avvia-ally.json
   (il tocco di Avvia sul telefono). Telefono: al tocco di Avvia scrive avvia-ally.json se la Ally è viva, se no fa da sé.
   Il lucchetto è una coppia RSA-OAEP fatta dalla Ally e tenuta nel suo IndexedDB (la metà privata non si può esportare):
   il telefono chiude le chiavi con una chiave AES-GCM nuova e chiude questa con la metà pubblica. */
const Ally = (() => {
  const BANCO = SUPABASE_URL + '/storage/v1/object/dmaster-media/finestre/banco/';
  const BANCO_PUB = SUPABASE_URL + '/storage/v1/object/public/dmaster-media/finestre/banco/';
  const FA = new Set(['bozzeVia', 'clipVia', 'rifaiOreVia', 'creaRichiestaVia', 'rifaiAnimVia', 'aggiornaVia', 'bozzaCoppiaVia', 'bardPreparaVia']);   /* 5/12: anche i suoni (Maurizio: «sposta il completamento su Ally») */
  const b64 = buf => btoa(String.fromCharCode(...new Uint8Array(buf)));
  const da64 = t => Uint8Array.from(atob(t), c => c.charCodeAt(0));
  const scriviB = (nome, obj) => fetch(BANCO + nome, {method: 'POST', headers: {apikey: SUPABASE_CHIAVE_PUBBLICA, Authorization: 'Bearer ' + SUPABASE_CHIAVE_PUBBLICA, 'Content-Type': 'image/png', 'x-upsert': 'true'}, body: JSON.stringify(obj)});
  const leggiB = async nome => { try { const r = await fetch(BANCO_PUB + nome + '?t=' + Date.now(), {cache: 'no-store'}); return r.ok ? await r.json() : null; } catch(e) { return null; } };
  const viva = s => s && Date.now() - Date.parse(s.quando) < 3 * 60e3;
  /* IndexedDB: la coppia del lucchetto */
  const db = () => new Promise((ok, ko) => { const r = indexedDB.open('atm-ally', 1); r.onupgradeneeded = () => r.result.createObjectStore('k'); r.onsuccess = () => ok(r.result); r.onerror = () => ko(r.error); });
  async function coppia(){
    const d = await db();
    const leggiK = () => new Promise(ok => { const t = d.transaction('k').objectStore('k').get('coppia'); t.onsuccess = () => ok(t.result || null); t.onerror = () => ok(null); });
    let c = await leggiK();
    if (!c){
      c = await crypto.subtle.generateKey({name: 'RSA-OAEP', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256'}, false, ['encrypt', 'decrypt']);
      await new Promise(ok => { const t = d.transaction('k', 'readwrite'); t.objectStore('k').put(c, 'coppia'); t.oncomplete = ok; t.onerror = ok; });
    }
    return c;
  }
  /* ── il lavoratore ── */
  let gestiti = new Set(leggi('atm-ally-gestiti', [])), ultimaChiave = leggi('atm-ally-chiavi-lette', ''), pubblica = null;
  async function battito(extra = {}){
    try {
      if (!pubblica) pubblica = await crypto.subtle.exportKey('jwk', (await coppia()).publicKey);
      await scriviB('ally-lavoratore.json', Object.assign({quando: new Date().toISOString(), versione: VERSIONE,
        chiavi: {openai: !!imp.chiavi.openai, google: !!imp.chiavi.google, elevenlabs: !!imp.chiavi.elevenlabs},
        lavoro: lavoro ? {nome: lavoro.nome, finito: !!lavoro.finito, errore: lavoro.errore || null} : null, pubblica}, extra));
    } catch(e) { console.warn('battito', e); }
  }
  async function guardaChiavi(){
    const j = await leggiB('ally-chiavi.json'); if (!j || !j.dati || j.quando === ultimaChiave) return;
    ultimaChiave = j.quando; scrivi('atm-ally-chiavi-lette', ultimaChiave);
    try {
      const c = await coppia();
      const grezza = await crypto.subtle.decrypt({name: 'RSA-OAEP'}, c.privateKey, da64(j.chiave));
      const aes = await crypto.subtle.importKey('raw', grezza, 'AES-GCM', false, ['decrypt']);
      const k = JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({name: 'AES-GCM', iv: da64(j.iv)}, aes, da64(j.dati))));
      for (const n of ['openai', 'google', 'elevenlabs', 'pexels']) if (k[n]) imp.chiavi[n] = String(k[n]).trim();
      salvaImp();
      await scriviB('ally-chiavi.json', {letto: j.quando, quando: new Date().toISOString()});
      await battito({chiaviArrivate: j.quando});
    } catch(e) { await battito({chiaviErrore: String(e && e.message || e)}); }
  }
  async function guardaAvvio(){
    const a = await leggiB('avvia-ally.json'); if (!a || !a.id || gestiti.has(a.id)) return;
    gestiti.add(a.id); scrivi('atm-ally-gestiti', [...gestiti].slice(-50));
    if (Date.now() - Date.parse(a.quando) > 30 * 60e3) return;                 /* un tocco vecchio (Ally spenta allora): non si spende */
    if (lavoro && !lavoro.finito){ rapportoLavoro({messaggio: 'la Ally sta già lavorando: tocco ignorato'}); return; }
    if (foglioAperto) chiudiFoglio();
    await richiestaInRete();
    if (a.fai === 'bardPreparaVia') await caricaBard();   /* i suoni: la libreria di adesso, per fare solo quelli che mancano */
    if (a.chiave && (!richiestaUltima || richiestaUltima.chiave !== a.chiave)){ rapportoLavoro({messaggio: 'la richiesta è cambiata: tocco ignorato', voluta: a.chiave}); return; }
    const f = AZIONI[a.fai]; if (!f || !FA.has(a.fai)){ rapportoLavoro({messaggio: 'azione sconosciuta: ' + a.fai}); return; }
    rapportoLavoro({messaggio: 'avviato sulla Ally'}); battito();
    try { await f(a.v, document.querySelector(`[data-fai="${a.fai}"]`) || document.createElement('button')); } catch(e) { rapportoLavoro({messaggio: 'errore: ' + (e && e.message || e)}); }
    battito();
  }
  function lavora(){
    document.title = 'Illusionist · lavoratore';
    battito(); setInterval(battito, 60e3);
    setInterval(() => { guardaChiavi(); guardaAvvio(); }, 5000);
    setInterval(() => { if (!(lavoro && !lavoro.finito)){ if (foglioAperto) chiudiFoglio(); richiestaInRete(); } }, 60e3);
  }
  /* ── il telefono ── */
  async function avvia(fai, v, b){
    const s = await leggiB('ally-lavoratore.json'), suoni = fai === 'bardPreparaVia';
    if (suoni) v = [...(bardScelti || [])].join(',');   /* i gruppi scelti nel foglio */
    const fallo = () => { const f = AZIONI[fai]; if (f) f(v, b); };
    if (!viva(s)){ avviso('La Ally non risponde: lo faccio qui sul telefono (tieni l\'app aperta)', true); return fallo(); }
    if (!s.chiavi || !(suoni ? s.chiavi.elevenlabs : s.chiavi.openai || s.chiavi.google)){ avviso('Alla Ally mancano le chiavi: Impostazioni → AI e chiavi → Manda le chiavi alla Ally', true); return; }
    const r = suoni ? null : await leggiB('richiesta-telefono.json'), d = r ? Object.values(r).find(x => x && x.chiave) : null;
    const st = await leggiB('lavoro-telefono.json');
    if (st && st.chi === 'ally' && st.lavoro && !st.finito && viva(st) && (suoni || (d && st.chiave === d.chiave))){ avviso('La Ally ci sta già lavorando'); return; }
    try {
      const id = (crypto.randomUUID ? crypto.randomUUID() : String(Date.now()) + Math.random());
      const ok = await scriviB('avvia-ally.json', {id, fai, v: v || null, chiave: d ? d.chiave : null, quando: new Date().toISOString(), da: nomeTelefono()});
      if (!ok.ok) throw new Error('rete ' + ok.status);
      if (b) b.hidden = true;
      const lf = document.querySelector('#lavoroFoglio');
      if (lf) lf.innerHTML = `<p class="nota" style="margin-top:12px"><b>Avviato sulla Ally.</b> Puoi chiudere l'app: quando hai finito lo vedi riaprendola, o te lo dice Claude.</p><button class="btn piena" style="margin-top:10px" data-fai="apriLavori">${icona('pennello', 18)}Segui l'avanzamento</button>`;
      avviso('Avviato sulla Ally: puoi chiudere l\'app');
    } catch(e) { avviso('Non riesco a scrivere alla Ally: lo faccio qui sul telefono', true); fallo(); }
  }
  async function mandaChiavi(){
    const st = document.querySelector('#allyChiaviStato'), dici = t => { if (st) st.textContent = t; };
    const s = await leggiB('ally-lavoratore.json');
    if (!viva(s) || !s.pubblica){ avviso('La Ally non risponde: dev\'essere accesa', true); dici('La Ally non risponde: dev\'essere accesa, col programma Illusionist aggiornato.'); return; }
    const k = {openai: imp.chiavi.openai, google: imp.chiavi.google, elevenlabs: imp.chiavi.elevenlabs, pexels: imp.chiavi.pexels};
    if (!k.openai && !k.google){ avviso('Su questo telefono non ci sono chiavi da mandare', true); return; }
    try {
      dici('Chiudo le chiavi col lucchetto della Ally…');
      const pub = await crypto.subtle.importKey('jwk', s.pubblica, {name: 'RSA-OAEP', hash: 'SHA-256'}, false, ['encrypt']);
      const aes = await crypto.subtle.generateKey({name: 'AES-GCM', length: 256}, true, ['encrypt']);
      const iv = crypto.getRandomValues(new Uint8Array(12));
      const dati = await crypto.subtle.encrypt({name: 'AES-GCM', iv}, aes, new TextEncoder().encode(JSON.stringify(k)));
      const chiave = await crypto.subtle.encrypt({name: 'RSA-OAEP'}, pub, await crypto.subtle.exportKey('raw', aes));
      const quando = new Date().toISOString();
      const r = await scriviB('ally-chiavi.json', {quando, chiave: b64(chiave), iv: b64(iv), dati: b64(dati)});
      if (!r.ok) throw new Error('rete ' + r.status);
      dici('Mandate: aspetto che la Ally le apra…');
      for (let i = 0; i < 24; i++){
        await new Promise(ok => setTimeout(ok, 5000));
        const t = await leggiB('ally-lavoratore.json');
        if (t && t.chiaviArrivate === quando){ dici('La Ally ha le chiavi: ' + ['openai', 'google', 'elevenlabs'].filter(n => t.chiavi[n]).map(n => ({openai: 'OpenAI', google: 'Google', elevenlabs: 'ElevenLabs'})[n]).join(', ') + ' ✓'); avviso('La Ally ha le chiavi'); return; }
        if (t && t.chiaviErrore){ dici('La Ally non è riuscita ad aprirle: ' + t.chiaviErrore); avviso('La Ally non le ha aperte', true); return; }
      }
      dici('La Ally non ha ancora risposto: riprova fra qualche minuto.');
    } catch(e) { avviso('Non riesco a mandarle: ' + (e && e.message || e), true); dici('Non riuscito: ' + (e && e.message || e)); }
  }
  return {FA, avvia, mandaChiavi, lavora};
})();
if (LAVORATORE) Ally.lavora();

/* ═══ 4/12 · LE LUCI VERE (Maurizio: «facciamo quella cosa per collegare luci sull'app alle luci reali ed alla
   pulsantiera»). Il modulo MHCOZY a 4 canali della stanza lo comanda la Ally (pi/cuci-animazione.py, «LE LUCI VERE»).
   Qui: le chiavi Tuya (chiuse col lucchetto delle luci della Ally: la metà privata sta solo sulla Ally), quale canale è
   quale gruppo, la prova. Con la taverna deserta in onda le luci della taverna e quelle vere vanno insieme: un tocco qui
   le accende davvero (mandaScena → segui), il telecomando le accende anche nella taverna (evento «luciVere»).
   Con gli altri paesaggi il telecomando comanda solo le luci vere (Maurizio: «Restano separate»). */
const LuciVere = (() => {
  const BANCO = SUPABASE_URL + '/storage/v1/object/dmaster-media/finestre/banco/';
  const BANCO_PUB = SUPABASE_URL + '/storage/v1/object/public/dmaster-media/finestre/banco/';
  const G = ['c', 't', 'l'], NOMI = {c: 'Basse', t: 'Medie', l: 'Alte'}, SOTTO = {c: 'camini e torce da terra', t: 'torce a muro', l: 'lampadario'};
  const b64 = buf => btoa(String.fromCharCode(...new Uint8Array(buf)));
  const leggiB = async nome => { try { const r = await fetch(BANCO_PUB + nome + '?t=' + Date.now(), {cache: 'no-store'}); return r.ok ? await r.json() : null; } catch(e) { return null; } };
  const scriviB = (nome, obj) => fetch(BANCO + nome, {method: 'POST', headers: {apikey: SUPABASE_CHIAVE_PUBBLICA, Authorization: 'Bearer ' + SUPABASE_CHIAVE_PUBBLICA, 'Content-Type': 'image/png', 'x-upsert': 'true'}, body: JSON.stringify(obj)});
  let stato = null, quando = 0;
  const pronte = () => !!(stato && stato.stato === 'pronto' && stato.gruppi && Date.now() - quando < 15 * 60e3);
  const gruppi = () => pronte() ? {c: +!!stato.gruppi.c, t: +!!stato.gruppi.t, l: +!!stato.gruppi.l} : null;
  const taverna = () => { const p = libreria.find(x => x.id === scena.paesaggio); return haInterruttori(p); };
  function testoStato(){
    if (!stato) return 'La Ally non ha ancora detto niente delle luci: dev\'essere accesa, col programma Illusionist aggiornato.';
    if (stato.stato === 'pronto'){ const c = stato.canali || {};
      return 'Collegate al modulo' + (stato.nome ? ' «' + stato.nome + '»' : '') + ': ' + [1, 2, 3, 4].map(n => 'canale ' + n + (c[n] ? ' acceso' : ' spento')).join(' · '); }
    if (stato.stato === 'errore') return 'Problema: ' + (stato.errore || 'sconosciuto') + '. La Ally riprova da sola.';
    return 'La Ally: ' + stato.stato + '.';
  }
  function aggiornaVista(){
    const t = document.querySelector('#luciVereStato'); if (t) t.textContent = testoStato();
    if (scheda === 'impostazioni' && document.querySelector('[data-ricorda="luciVere"]') && (document.querySelector('[data-ricorda="luciVere"]').dataset.pronte === 'si') !== pronte()) disegnaImpostazioni();
    document.querySelectorAll('[data-fai="luciProva"]').forEach(b => { const n = (stato && stato.mappa || {})[b.dataset.v]; b.setAttribute('aria-pressed', String(!!(stato && stato.canali && stato.canali[n]))); });
  }
  /* il modulo è cambiato (telecomando, Smart Life, un tocco qui): con la taverna deserta in onda la taverna lo segue */
  function suEvento(d){
    if (!d || !d.gruppi) return;
    stato = Object.assign({}, stato || {}, d, {stato: 'pronto'}); quando = Date.now(); aggiornaVista();
    if (comandaDM() || !taverna()) return;
    const l = Object.assign({t: 1, l: 1, c: 1}, scena.luci || {}), g = gruppi();
    if (G.some(k => +!!l[k] !== g[k])){ scena.luci = g; scrivi('finestre-scena', scena); postaAnteprima({tipo: 'scena', scena}); if (scheda === 'finestre') aggiornaFinestre(); }
  }
  /* un tocco qui sulle luci della taverna (o una scena): le luci vere vanno uguali */
  function segui(){
    if (comandaDM() || !pronte() || !taverna()) return;
    const l = Object.assign({t: 1, l: 1, c: 1}, scena.luci || {}), g = gruppi(), vuoi = {c: +!!l.c, t: +!!l.t, l: +!!l.l};
    if (G.some(k => vuoi[k] !== g[k])){ canale.manda('luciVereImposta', {gruppi: vuoi}); stato.gruppi = vuoi; }
  }
  async function rileggi(){ const j = await leggiB('luci-vere.json'); if (j){ stato = j; quando = Date.parse(j.quando) || Date.now(); } aggiornaVista(); return j; }
  function chiedi(){ canale.manda('luciVereChiedi', {}); }
  function gruppo_(){
    const ok = pronte(), m = (stato && stato.mappa) || {c: 1, t: 2, l: 3};
    const riass = ok ? 'collegate' : stato && stato.stato === 'errore' ? 'problema' : 'da collegare';
    const mappa = ok ? `<div class="pannello" style="margin-top:10px;padding:2px 14px 10px">
      ${G.map(g => `<div class="riga-luce" style="display:flex;align-items:center;gap:10px;margin-top:10px">
        <span style="flex:1;min-width:0"><b style="display:block">${NOMI[g]}</b><small class="nota" style="margin:0">${SOTTO[g]}</small></span>
        <select data-cambia="luciMappa" data-g="${g}" aria-label="Canale delle luci ${NOMI[g].toLowerCase()}">${[1, 2, 3, 4].map(n => `<option value="${n}"${+m[g] === n ? ' selected' : ''}>Canale ${n}</option>`).join('')}</select>
        <button class="btn piccolo" data-fai="luciProva" data-v="${g}" aria-pressed="false">${icona('luce', 16)}Prova</button></div>`).join('')}
      <p class="nota" style="margin:10px 0 0">«Prova» accende o spegne il canale scelto: guarda quale luce cambia nella stanza e, se non è quella giusta, cambia il canale.</p></div>` : '';
    const chiavi = `
      ${campoChiave('kTuyaId', 'Tuya Access ID', 'Access ID del progetto', imp.chiavi.tuyaId || '', 'Dal sito <a href="https://platform.tuya.com" target="_blank" rel="noopener">platform.tuya.com</a>: Cloud → il tuo progetto → Overview.')}
      ${campoChiave('kTuyaSeg', 'Tuya Access Secret', 'Access Secret del progetto', imp.chiavi.tuyaSegreto || '', '')}
      <button class="btn piccolo" data-fai="luciChiavi" style="margin-top:4px">${icona('chiave', 16)}Manda le chiavi alla Ally</button>
      <p class="nota" id="luciChiaviStato" style="margin-top:6px">Partono chiuse con un lucchetto che solo la Ally sa aprire, e restano solo lì. Servono una volta: la Ally prende dal cloud la chiave del modulo e poi gli parla in casa.</p>`;
    return gruppo('luciVere', 'luce', 'Luci vere della stanza', riass, `
      <p class="nota" style="margin-top:0">Con la taverna deserta in onda, il telecomando e gli interruttori dell'app accendono insieme le luci vere e quelle della taverna. Con gli altri paesaggi il telecomando comanda solo le luci vere.</p>
      <p class="nota" id="luciVereStato" style="margin-top:6px">${esc(testoStato())}</p>
      ${mappa}
      ${ok ? `<details class="altra-via" style="margin-top:10px"><summary>Chiavi Tuya</summary>${chiavi}</details>` : chiavi}`).replace('<details class="gruppo"', `<details class="gruppo" data-pronte="${ok ? 'si' : 'no'}"`);
  }
  function lega(){
    for (const [id, k] of [['kTuyaId', 'tuyaId'], ['kTuyaSeg', 'tuyaSegreto']]){ const el = document.getElementById(id); if (el) el.oninput = () => { imp.chiavi[k] = el.value.trim(); salvaImp(); }; }
  }
  function prova(g){
    if (!pronte()) return avviso('Le luci non sono ancora collegate', true);
    const n = +stato.mappa[g], acceso = !(stato.canali || {})[n];
    canale.manda('luciVereImposta', {canale: n, acceso});
    avviso('Canale ' + n + (acceso ? ' acceso' : ' spento') + ': quale luce è cambiata?');
  }
  function cambiaMappa(g, n){
    const m = Object.assign({c: 1, t: 2, l: 3}, stato && stato.mappa || {}); m[g] = +n;
    if (new Set(G.map(k => m[k])).size < 3) avviso('Attenzione: due gruppi sullo stesso canale', true);
    canale.manda('luciVereMappa', {mappa: m}); if (stato) stato.mappa = m;
    avviso(NOMI[g] + ' = canale ' + n);
  }
  async function mandaChiavi(){
    const st = document.querySelector('#luciChiaviStato'), dici = t => { if (st) st.textContent = t; };
    const id = (imp.chiavi.tuyaId || '').trim(), segreto = (imp.chiavi.tuyaSegreto || '').trim();
    if (!id || !segreto){ avviso('Scrivi Access ID e Access Secret', true); return; }
    const s = await rileggi();
    if (!s || !s.pubblica){ avviso('La Ally non risponde: dev\'essere accesa', true); dici('La Ally non ha ancora pubblicato il suo lucchetto delle luci: dev\'essere accesa, col programma Illusionist aggiornato (si aggiorna da solo entro 10 minuti).'); return; }
    try {
      dici('Chiudo le chiavi col lucchetto della Ally…');
      const pub = await crypto.subtle.importKey('jwk', s.pubblica, {name: 'RSA-OAEP', hash: 'SHA-256'}, false, ['encrypt']);
      const aes = await crypto.subtle.generateKey({name: 'AES-GCM', length: 256}, true, ['encrypt']);
      const iv = crypto.getRandomValues(new Uint8Array(12));
      const dati = await crypto.subtle.encrypt({name: 'AES-GCM', iv}, aes, new TextEncoder().encode(JSON.stringify({id, segreto, regione: 'eu'})));
      const chiave = await crypto.subtle.encrypt({name: 'RSA-OAEP'}, pub, await crypto.subtle.exportKey('raw', aes));
      const q = new Date().toISOString();
      const r = await scriviB('ally-tuya.json', {quando: q, chiave: b64(chiave), iv: b64(iv), dati: b64(dati)});
      if (!r.ok) throw new Error('rete ' + r.status);
      canale.manda('luciVereChiavi', {});
      dici('Mandate: aspetto che la Ally le apra e trovi il modulo…');
      for (let i = 0; i < 40; i++){
        await new Promise(ok => setTimeout(ok, 5000));
        const t = await leggiB('ally-tuya.json');
        if (t && t.letto === q && t.esito !== 'ok'){ dici('La Ally non è riuscita ad aprirle: ' + t.esito); avviso('Chiavi non aperte', true); return; }
        const v = await rileggi();
        if (t && t.letto === q && v && v.stato === 'pronto'){ dici('Fatto: la Ally parla col modulo ✓'); avviso('Luci vere collegate'); disegnaImpostazioni(); return; }
        if (t && t.letto === q && v) dici('Chiavi aperte ✓ · la Ally: ' + (v.stato === 'errore' ? 'problema: ' + v.errore : v.stato));
      }
      dici('La Ally non ha ancora finito: guarda qui fra qualche minuto.');
    } catch(e) { avviso('Non riesco a mandarle: ' + (e && e.message || e), true); dici('Non riuscito: ' + (e && e.message || e)); }
  }
  return {suEvento, segui, rileggi, chiedi, gruppo: gruppo_, lega, prova, cambiaMappa, mandaChiavi, gruppi};
})();
setTimeout(() => { LuciVere.rileggi(); LuciVere.chiedi(); }, 4000);

/* ═══ 22/11 · A CHE PUNTO È LA ALLY (Maurizio: «sarebbe utile su app su phone monitorare andamento, non ho idea se stia
   girando o se ci siano problemi e dove siamo»). Sul telefono, una fascia in alto: mentre la Ally lavora (o ha finito da
   poco) dice che cosa fa, da quanto, il passo di adesso e la barra; un tocco apre tutti i passi. Legge ogni 5 s
   lavoro-telefono.json (scritto dalla Ally a ogni passo) e ally-lavoratore.json (il battito, ogni minuto): se la Ally tace
   da più di 3 minuti con un lavoro aperto, lo dice. Un tocco sulla × la nasconde fino al lavoro dopo. */
const MonitorAlly = (() => {
  const PUB = SUPABASE_URL + '/storage/v1/object/public/dmaster-media/finestre/banco/';
  const leggiP = async n => { try { const r = await fetch(PUB + n + '?t=' + Date.now(), {cache: 'no-store'}); return r.ok ? await r.json() : null; } catch(e) { return null; } };
  let el = null, aperto = false, nascosto = leggi('atm-ally-nascosto', ''), ultimo = null;
  const min = ms => { const m = Math.round(ms / 60e3); return m < 1 ? 'meno di un minuto' : m === 1 ? '1 minuto' : m < 60 ? m + ' minuti' : Math.floor(m / 60) + ' h ' + (m % 60) + ' min'; };
  function disegna(st, s){
    if (!el){ el = document.createElement('div'); el.id = 'statoAlly'; el.setAttribute('role', 'status');
      el.style.cssText = 'position:fixed;left:max(10px,env(safe-area-inset-left));right:max(10px,env(safe-area-inset-right));top:calc(env(safe-area-inset-top) + 8px);z-index:60;border-radius:12px;box-shadow:0 6px 24px rgba(0,0,0,.45);max-height:60vh;overflow:auto;cursor:pointer';
      el.addEventListener('click', e => { if (e.target.closest('[data-chiudi-ally]')){ nascosto = ultimo || ''; scrivi('atm-ally-nascosto', nascosto); el.hidden = true; return; } el.hidden = true; LavoriAI.apri(); });   /* 2/12: un tocco apre «Lavori AI» */
      document.body.appendChild(el); }
    const id = st ? (st.chiave || '') + '|' + (st.inizio || st.lavoro || '') : '';
    const recente = st && st.chi === 'ally' && st.lavoro && (!st.finito || Date.now() - Date.parse(st.quando) < 2 * 3600e3);
    if (!recente || id === nascosto || foglioAperto === 'lavori'){ el.hidden = true; return; }
    ultimo = id; el.hidden = false;
    /* il battito della Ally sa se il lavoro è finito anche quando l'ultimo rapporto non l'ha detto */
    if (!st.finito && s && s.lavoro && s.lavoro.nome === st.lavoro && s.lavoro.finito && Date.parse(s.quando) >= Date.parse(st.quando)){ st = Object.assign({}, st, {finito: true, errore: st.errore || s.lavoro.errore, quando: s.quando}); }
    const vivo = s && Date.now() - Date.parse(s.quando) < 3 * 60e3, tace = Date.now() - Date.parse(st.quando);
    const passi = st.passi || [], ora = passi.filter(p => p.startsWith('ora ')).pop(), errori = passi.filter(p => p.startsWith('errore '));
    const t = x => esc(String(x).replace(/^\w+ · /, ''));
    const durata = st.inizio ? min((st.finito ? Date.parse(st.quando) : Date.now()) - Date.parse(st.inizio)) : null;
    let stato, cls = 'in-corso';
    if (st.errore){ stato = 'Errore'; cls = 'in-corso fatto'; }
    else if (st.finito){ stato = 'Finito' + (errori.length ? ' (con ' + errori.length + ' passi non riusciti)' : ''); cls = 'in-corso fatto'; }
    else if (!vivo || tace > 4 * 60e3){ stato = 'La Ally non risponde da ' + min(Math.max(tace, s ? Date.now() - Date.parse(s.quando) : tace)); cls = 'in-corso fatto'; }
    else stato = 'La Ally sta lavorando';
    el.innerHTML = `<div class="${cls}" style="margin:0;background:var(--fondo,#15110c)">${icona(st.errore ? 'chiudi' : st.finito ? 'spunta' : 'ricarica', 20)}<span style="flex:1;min-width:0">
      <b>${esc(stato)}</b><small>${esc(st.titolo || st.lavoro || '')}${durata ? ' · ' + (st.finito ? 'in ' : 'da ') + durata : ''}</small>
      ${st.errore ? `<small style="color:var(--rosso,#e07a6a)">${esc(st.errore)}</small>` : !st.finito && ora ? `<small>Adesso: ${t(ora)}</small>` : ''}
      ${!st.finito && st.av != null ? `<div class="barra-av" style="margin-top:8px"><i style="width:${st.av}%"></i></div>` : ''}
      ${false ? `<ul class="passi" style="margin-top:8px">${passi.map(p => { const c = p.split(' · ')[0]; return `<li class="${esc(c)}">${icona(c === 'fatto' ? 'spunta' : c === 'errore' ? 'chiudi' : c === 'ora' ? 'ricarica' : 'orologio', 16)}<span>${t(p)}</span></li>`; }).join('')}</ul>` : `<small style="opacity:.7">Tocca per vedere tutti i lavori AI</small>`}
      </span><button class="btn" data-chiudi-ally aria-label="Nascondi" style="flex:none;padding:4px 8px;min-height:0">${icona('chiudi', 16)}</button></div>`;
  }
  async function giro(){ const [st, s] = await Promise.all([leggiP('lavoro-telefono.json'), leggiP('ally-lavoratore.json')]); disegna(st, s); }
  function parti(){ if (LAVORATORE) return; giro(); setInterval(() => { if (!document.hidden) giro(); }, 5000); document.addEventListener('visibilitychange', () => { if (!document.hidden) giro(); }); }
  return {parti, giro};
})();
MonitorAlly.parti();

/* ═══ 2/12 · LAVORI AI (Maurizio: «da telefono non è chiaro dove siamo sui lavori dell'AI. Ci vorrebbe una sezioncina con
   aggiornamenti real time e che permangono»). Una riga in Illusionist apre il foglio: la richiesta di Claude che aspetta il tuo
   tocco, e poi tutti i lavori (gli ultimi 40) dalla storia, ognuno con stato, chi lo fa, quando, quanto è durato, quanto è
   costato, il passo di adesso e, toccandolo, tutti i passi. Mentre il foglio è aperto si aggiorna ogni 5 s; la riga ogni 30 s. */
const LavoriAI = (() => {
  let timer = null, aperti = new Set(), ultimi = null;
  const quando = iso => { const d = new Date(iso), oggi = new Date(); const h = d.toLocaleTimeString('it-IT', {hour: '2-digit', minute: '2-digit'});
    return d.toDateString() === oggi.toDateString() ? 'oggi ' + h : d.toLocaleDateString('it-IT', {day: 'numeric', month: 'short'}) + ' ' + h; };
  const durata = ms => { const m = Math.round(ms / 60e3); return m < 1 ? 'meno di un minuto' : m < 60 ? m + ' min' : Math.floor(m / 60) + ' h ' + (m % 60) + ' min'; };
  const NOMI = {bozze: 'Bozze', crea: 'Paesaggio nuovo', rifaiOre: 'Rifaccio delle ore', clip: 'Animazioni', anima: 'Animazioni', aggiorna: 'Aggiorno i paesaggi'};
  async function dati(){
    const [L, st, s, rq] = await Promise.all([Storia.leggi(), Storia.leggiF('lavoro-telefono.json'), Storia.leggiF('ally-lavoratore.json'), Storia.leggiF('richiesta-telefono.json')]);
    /* il rapporto di adesso è più fresco della storia (che si scrive ogni 8 s) */
    if (st && st.lavoro && st.inizio){ const id = st.chi + '|' + st.inizio, k = L.findIndex(x => x.id === id);
      const v = {id, chi: st.chi, chiave: st.chiave, titolo: st.titolo, lavoro: st.lavoro, inizio: st.inizio, quando: st.quando, finito: !!st.finito, errore: st.errore, av: st.av, passi: st.passi || []};
      if (k < 0) L.unshift(v); else if (Date.parse(st.quando) > Date.parse(L[k].quando || 0)) L[k] = Object.assign({}, L[k], v); }
    /* il battito della Ally sa se il lavoro è finito anche quando l'ultimo rapporto non l'ha detto */
    const v0 = L.find(x => x.chi === 'ally' && !x.finito);
    if (v0 && s && s.lavoro && s.lavoro.nome === v0.lavoro && s.lavoro.finito && Date.parse(s.quando) >= Date.parse(v0.quando)) Object.assign(v0, {finito: true, errore: v0.errore || s.lavoro.errore, quando: s.quando});
    const r = rq ? Object.values(rq).find(x => x && x.chiave) : null;
    const attesa = r && !L.some(x => x.chiave === r.chiave) ? r : null;
    return {L, s, attesa};
  }
  function riga(x, s){
    const vivo = s && Date.now() - Date.parse(s.quando) < 3 * 60e3, tace = Date.now() - Date.parse(x.quando || x.inizio);
    const passi = x.passi || [], ora = passi.filter(p => p.startsWith('ora ')).pop(), errori = passi.filter(p => p.startsWith('errore '));
    const fermo = !x.finito && (x.chi === 'ally' ? !vivo || tace > 4 * 60e3 : tace > 4 * 60e3);
    const [stato, ic, col] = x.errore ? ['Errore', 'chiudi', 'var(--no)'] : x.finito ? [errori.length ? 'Finito, con ' + errori.length + ' passi non riusciti' : 'Finito', 'spunta', 'var(--ok)']
      : fermo ? ['Fermo: nessuna notizia da ' + durata(tace), 'orologio', 'var(--no)'] : ['In corso', 'ricarica', 'var(--oro)'];
    const t = p => esc(String(p).replace(/^\w+ · /, ''));
    const fine = x.finito ? Date.parse(x.quando) : Date.now();
    const sotto = [x.chi === 'ally' ? 'sulla Ally' : 'sul telefono', 'partito ' + quando(x.inizio), (x.finito ? 'durato ' : 'da ') + durata(fine - Date.parse(x.inizio)), x.costo != null ? '≈ ' + euro(x.costo) : ''].filter(Boolean).join(' · ');
    const ultimo = !x.finito && ora ? 'Adesso: ' + t(ora) : x.errore ? x.errore : passi.length ? t(passi[passi.length - 1]) : '';
    const apri = aperti.has(x.id);
    return `<li style="display:block;padding:10px 0;border-bottom:1px solid var(--bordo)">
      <button data-fai="lavoroPassi" data-v="${esc(x.id)}" style="all:unset;display:flex;gap:10px;align-items:flex-start;width:100%;cursor:pointer">
        <span style="color:${col};flex:none;margin-top:2px">${icona(ic, 20)}</span>
        <span style="display:flex;flex-direction:column;min-width:0;flex:1"><b>${esc(x.titolo || NOMI[x.lavoro] || x.lavoro || 'Lavoro')}</b>
          <small style="color:${col}">${esc(stato)}</small><small>${esc(sotto)}</small>${ultimo ? `<small style="opacity:.8">${ultimo}</small>` : ''}
          ${!x.finito && !fermo && x.av != null ? `<div class="barra-av" style="margin-top:6px"><i style="width:${x.av}%"></i></div>` : ''}</span>
        <span style="flex:none;opacity:.6">${icona(apri ? 'giu' : 'destra', 16)}</span></button>
      ${apri ? `<ul class="passi" style="margin:8px 0 0 30px">${passi.length ? passi.map(p => { const c = p.split(' · ')[0]; return `<li class="${esc(c)}">${icona(c === 'fatto' ? 'spunta' : c === 'errore' ? 'chiudi' : c === 'ora' ? 'ricarica' : 'orologio', 16)}<span>${t(p)}</span></li>`; }).join('') : '<li>Nessun passo registrato</li>'}</ul>` : ''}
    </li>`;
  }
  function html(d){
    const {L, s, attesa} = d, vivo = s && Date.now() - Date.parse(s.quando) < 3 * 60e3;
    return `<h3 class="foglio-titolo">Lavori AI</h3>
      <p class="nota" style="margin-top:0">${vivo ? 'La Ally è accesa e pronta' + (s.lavoro && !s.lavoro.finito ? ', sta lavorando' : '') : 'La Ally non risponde' + (s ? ' da ' + durata(Date.now() - Date.parse(s.quando)) : '')}. Questa pagina si aggiorna da sola e i lavori restano qui anche dopo.</p>
      ${attesa ? `<div class="in-corso">${icona('orologio', 20)}<span style="flex:1"><b>Aspetta il tuo tocco</b><small>${esc(attesa.titolo || 'Richiesta di Claude')}</small>
        <button class="btn oro" data-fai="apriRichiesta" style="margin-top:8px">${icona('destra', 18)}Apri</button></span></div>` : ''}
      ${L.length ? `<ul style="list-style:none;margin:0;padding:0">${L.map(x => riga(x, s)).join('')}</ul>` : '<p class="nota">Nessun lavoro ancora.</p>'}`;
  }
  async function giro(){
    if (foglioAperto !== 'lavori'){ clearInterval(timer); timer = null; return; }
    const d = await dati(); ultimi = d; if (foglioAperto !== 'lavori') return;
    const el = $('#foglioDentro'), y = el.scrollTop; el.innerHTML = html(d); el.scrollTop = y; aggiornaRiga(d);
  }
  async function apri(){
    apriFoglio('<h3 class="foglio-titolo">Lavori AI</h3><p class="nota">Leggo…</p>'); foglioAperto = 'lavori';
    await giro(); clearInterval(timer); timer = setInterval(() => { if (!document.hidden) giro(); }, 5000);
  }
  function passi(id){ aperti.has(id) ? aperti.delete(id) : aperti.add(id); if (ultimi && foglioAperto === 'lavori'){ const el = $('#foglioDentro'), y = el.scrollTop; el.innerHTML = html(ultimi); el.scrollTop = y; } }
  function aggiornaRiga(d){
    const b = $('#rigaLavori'), t = $('#rigaLavoriDice'); if (!b || !t) return;
    b.hidden = false;
    const x = d.L[0];
    t.textContent = d.attesa ? 'Da avviare: ' + (d.attesa.titolo || 'richiesta di Claude')
      : !x ? 'Nessun lavoro ancora' : (x.titolo || NOMI[x.lavoro] || x.lavoro) + ' · ' + (x.errore ? 'errore' : x.finito ? 'finito ' + quando(x.quando) : 'in corso');
  }
  async function riga0(){ if (LAVORATORE) return; try { const d = await dati(); ultimi = d; aggiornaRiga(d); } catch(e) {} }
  if (!LAVORATORE){ setTimeout(riga0, 2000); setInterval(() => { if (!document.hidden && foglioAperto !== 'lavori') riga0(); }, 30e3); document.addEventListener('visibilitychange', () => { if (!document.hidden) riga0(); }); }
  return {apri, passi, giro};
})();

/* via */
avviaAccesso().finally(() => { if (libreriaStato === 'da caricare') caricaLibreria(); });
disegnaScheda();
