/* ═══════════════════════════════════════════════════════════════════════════
   libreria.js — i paesaggi della casa.
   Stanno nel deposito di DMaster su Supabase (bucket pubblico «dmaster-media»), nella
   cartella finestre/<cartella>/, ricavata dalla chiave della casa ma che non la rivela.
   Non c'è un elenco a parte: tutto sta nel nome dei file, così la libreria si ricostruisce
   da qualsiasi telefono (e un domani da DMaster):

     <id>_<tipo>_<nome>@<parole.chiave>_<parte>.<est>   (Supabase non accetta «~» nei nomi)
       tipo   painterly | inked | classic_oil (dipinti AI) · foto · video (YouTube)
       parte  giorno | alba | tramonto | notte        (.jpg)  le luci del giorno
              profondita                               (.png)  la mappa di profondità
              anim-giorno | anim-notte …               (.mp4)  il breve video in loop
              yt-<id in esadecimale>                   (.jpg)  segnaposto di un video YouTube
              mini-giorno | est-mini-giorno …          (.jpg)  copia piccola (1280 px) per il telefono
              mini-fermo-giorno …                      (.jpg)  copia piccola del fermo (la fa il cucitore, 13/11)
              scuri | est-scuri | mini-scuri           (.jpg)  21/11: la taverna deserta con gli scuri chiusi (uguale a ogni ora)
   ═══════════════════════════════════════════════════════════════════════════ */
const DEPOSITO = 'dmaster-media';
const ORE_IMMAGINI = ['giorno', 'alba', 'tramonto', 'notte'];
const TIPI = {painterly:'Pittorico', inked:'A china', classic_oil:'Olio classico', foto:'Foto', video:'Video'};

async function cartellaDi(casa){
  const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode('finestre:' + casa));
  return Array.from(new Uint8Array(b)).slice(0, 12).map(x => x.toString(16).padStart(2, '0')).join('');
}
let _deposito = null;
/* la casa privata (js/accesso.js): quando il telefono ha collegato la casa al suo account e copiato i file,
   la libreria legge e scrive nel deposito privato «atmosfera/<casa>/», con indirizzi firmati */
let CASA_PRIVATA = null;
function clientDeposito(){ return _deposito || (_deposito = supabase.createClient(SUPABASE_URL, SUPABASE_CHIAVE_PUBBLICA, {auth:{persistSession:false}})); }
function urlPubblico(percorso){ return SUPABASE_URL + '/storage/v1/object/public/' + DEPOSITO + '/' + percorso.split('/').map(encodeURIComponent).join('/'); }

function slug(testo, max = 48){
  return String(testo || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, max).replace(/-+$/, '');
}
const VUOTE = new Set('il lo la i gli le un uno una di a da in con su per tra fra e o ed che del della dei delle degli al alla ai alle nel nella nei nelle sul sulla sui sulle col coi come piu poco molto anche non si suo sua suoi sue sopra sotto dietro davanti verso fino lontano vicino the of and with a an in on at to from'.split(' '));
/* parole chiave da una descrizione: le parole che contano, senza articoli e preposizioni */
function paroleChiave(...testi){
  const visto = new Set(), fuori = [];
  for (const t of testi) for (const p of slug(t, 400).split('-')){
    if (p.length < 3 || VUOTE.has(p) || /^\d+$/.test(p) || visto.has(p)) continue;
    visto.add(p); fuori.push(p);
  }
  return fuori.slice(0, 10);
}
const ALFABETO = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
const ytInHex = id => [...id].map(c => ALFABETO.indexOf(c).toString(16).padStart(2, '0')).join('');
const hexInYt = h => h.match(/../g).map(x => ALFABETO[parseInt(x, 16)]).join('');

function nomeFile(p, parte, est = 'jpg'){
  /* l'inquadratura scelta viaggia come parola chiave speciale «fx37» (37% da sinistra) */
  const parole = (p.parole || []).filter(x => !/^fx\d+$/.test(x));
  if (p.fuoco && p.fuoco.x != null && Math.abs(p.fuoco.x - .5) > .005) parole.push('fx' + Math.round(p.fuoco.x * 100));
  const kw = parole.map(x => slug(x, 20)).filter(Boolean).join('.');
  return `${p.id}_${p.tipo}_${slug(p.nome) || 'paesaggio'}${kw ? '@' + kw : ''}_${parte}.${est}`;
}
const MODELLO_NOME = /^([a-z0-9]+)_(painterly|inked|classic_oil|foto|video|fiammingo|film|lume|fiaba)_([a-z0-9-]+)(?:@([a-z0-9.-]+))?_((?:est-)?(?:giorno|alba|tramonto|notte|scuri|profondita|cielo-(?:giorno|alba|tramonto|notte)|fermo-(?:giorno|alba|tramonto|notte)|maschera-(?:giorno|alba|tramonto|notte)|anim-(?:giorno|alba|tramonto|notte)|mini-(?:fermo-)?(?:giorno|alba|tramonto|notte|scuri)|comignoli|suoni)|yt-[0-9a-f]{22})\.(jpg|png|mp4|json)$/;
/* «est-…»: la vista per il TV (Maurizio, 29/10: TV verso est, orizzontale e in 4K, finestrelle verso nord; ogni paesaggio
   ha due soggetti, uno al centro di ciascuna vista; stessa ora e stesso tempo). est-giorno, est-alba…, est-profondita,
   est-anim-giorno, est-fermo-giorno… accanto a quelli della vista nord, nello stesso paesaggio */

/* l'elenco dei paesaggi, il più recente per primo:
   [{id, tipo, nome, parole[], immagini:{giorno, alba, tramonto, notte, profondita}, animati:{giorno…}, yt, file[]}] */
async function leggiLibreria(casa){
  const cartella = await cartellaDi(casa);
  let data, error, firmati = null;
  if (CASA_PRIVATA){
    data = (await Accesso.elenco(CASA_PRIVATA)).filter(f => MODELLO_NOME.test(f.name) || /-originale\.(jpg|png|mp4)$/.test(f.name));
    const buoni = data.filter(f => MODELLO_NOME.test(f.name));
    firmati = await Accesso.firma(CASA_PRIVATA, buoni.map(f => f.name), Object.fromEntries(buoni.map(f => [f.name, f.updated_at || ''])));
  } else {
    ({data, error} = await clientDeposito().storage.from(DEPOSITO).list('finestre/' + cartella, {limit:1000, sortBy:{column:'name', order:'desc'}}));
  }
  if (error) throw new Error('Lettura della libreria non riuscita: ' + error.message);
  const per = new Map();
  for (const f of data || []){
    /* «…_giorno-originale.jpg», «…_anim-giorno-originale.mp4»: la copia di sicurezza di quello che l'AI aveva fatto,
       prima che il mini PC lo ingrandisse o lo cucisse. Non si mostra, ma si sposta e si toglie col paesaggio */
    const compagno = f.name.match(/^(.*)-originale(\.(?:jpg|png|mp4))$/);
    const m = (compagno ? compagno[1] + compagno[2] : f.name).match(MODELLO_NOME); if (!m) continue;
    const [, id, tipo, s, kw, parte] = m;
    if (!per.has(id)){
      const tutte = kw ? kw.split('.') : [], fx = tutte.find(x => /^fx\d+$/.test(x));
      per.set(id, {id, tipo, nome: s.replace(/-/g, ' ').replace(/^./, c => c.toUpperCase()),
        parole: tutte.filter(x => x !== fx), fuoco: fx ? {x: Math.min(100, +fx.slice(2)) / 100} : null,
        immagini:{}, animati:{}, yt:null, file:[], creato: parseInt(id, 36) || 0});
    }
    const p = per.get(id), url = firmati ? firmati[f.name] : urlPubblico('finestre/' + cartella + '/' + f.name);
    p.file.push(f.name);
    if (compagno) continue;
    /* video e immagini possono essere riscritti col nome di prima (cucito o ingrandito dopo: pi/cuci-animazione.py)
       e restano un anno nella memoria del browser: l'indirizzo porta la loro data, così nessuno tiene il vecchio */
    const v = firmati ? '' : '?v=' + (Date.parse(f.updated_at || f.created_at || '') || 0).toString(36);   /* l'indirizzo firmato cambia già da sé */
    const vEst = parte.startsWith('est-') ? 'est-' : '', pp = parte.slice(vEst.length);
    if (pp.startsWith('anim-')) p.animati[vEst + pp.slice(5)] = url + v;
    else if (parte.startsWith('yt-')) p.yt = hexInYt(parte.slice(3));
    else p.immagini[parte] = url + v;
  }
  return [...per.values()].filter(p => p.immagini.giorno || p.yt).sort((a, b) => b.creato - a.creato);
}

/* cerca: tutte le parole devono comparire nel nome, nelle parole chiave o nel tipo (senza accenti) */
function filtraLibreria(elenco, testo, tipo){
  const parole = slug(testo, 200).split('-').filter(Boolean);
  return elenco.filter(p => {
    if (tipo === 'dipinti' && !['painterly','inked','classic_oil'].includes(p.tipo)) return false;
    if (tipo === 'foto' && p.tipo !== 'foto') return false;
    if (tipo === 'video' && p.tipo !== 'video') return false;
    if (tipo === 'animati' && !Object.keys(p.animati).length) return false;
    if (!parole.length) return true;
    const dove = slug([p.nome, ...(p.parole || []), TIPI[p.tipo] || ''].join(' '), 600);
    return parole.every(w => dove.includes(w));
  });
}

/* ⚠ 14/11 sera · LA SPINTA AL CUCITORE (Maurizio: «Il cucitore non serve così frequentemente. Facciamolo push»). Il
   cucitore non chiede più di continuo a Supabase se c'è lavoro (da due computer erano 1,7 GB al giorno di traffico: il
   piano gratuito ne dà 5 al mese): glielo dice chi carica. Pochi secondi dopo l'ultimo video o immagine caricati in
   libreria parte l'evento «cuci» sul canale «cucitore-<casa>», e il cucitore (pi/cuci-animazione.py), che lo ascolta, si
   sveglia. La pagina mette in mandaAlCucitore la funzione che manda l'evento (telecomando/app.js). */
let mandaAlCucitore = null, _avvisoCucitore = 0;
function avvisaCucitore(nome){
  if (!/\.(mp4|jpg)$/.test(nome || '') || /_(est-)?mini-/.test(nome)) return;   /* solo quello che il cucitore lavora: video e immagini grandi */
  clearTimeout(_avvisoCucitore);
  _avvisoCucitore = setTimeout(() => { try { if (mandaAlCucitore) mandaAlCucitore(); } catch(e) {} }, 5000);
}
async function carica(casa, p, parte, blob, est){
  const cartella = await cartellaDi(casa);
  /* (il deposito accetta solo immagini e video: il piccolo elenco dei comignoli viaggia come «image/png»; chi lo legge
     usa fetch().json(), che il tipo non lo guarda) */
  const tipo = est === 'png' || est === 'json' ? 'image/png' : est === 'mp4' ? 'video/mp4' : 'image/jpeg';
  const nome = nomeFile(p, parte, est);
  if (CASA_PRIVATA){
    await Accesso.carica(CASA_PRIVATA, nome, blob, tipo);
    { const fl = p.file || (p.file = []); if (!fl.includes(nome)) fl.push(nome); }
    Accesso._firme.delete(CASA_PRIVATA + '/' + nome);
    avvisaCucitore(nome);
    return (await Accesso.firma(CASA_PRIVATA, [nome]))[nome];
  }
  const {error} = await clientDeposito().storage.from(DEPOSITO)
    .upload('finestre/' + cartella + '/' + nome, blob, {upsert:true, contentType:tipo, cacheControl:'31536000'});
  if (error) throw new Error('Caricamento non riuscito: ' + error.message);
  { const fl = p.file || (p.file = []); if (!fl.includes(nome)) fl.push(nome); }
  avvisaCucitore(nome);
  return urlPubblico('finestre/' + cartella + '/' + nome);
}
/* 11/11 · ogni luce ha anche una copia piccola (lato lungo 1280 px, ~150 KB) per il telefono: le carte della libreria,
   l'anteprima e l'immagine ferma sotto l'anteprima. Prima il telefono scaricava le immagini a 4K del TV (2,7 MB l'una)
   e la vista del TV si disegnava a strisce per secondi (Maurizio: «Valle col castello ci ha messo diversi secondi») */
const LATO_MINI = 1280;
async function miniatura(blob){
  let img; try { img = await createImageBitmap(blob); }
  catch(e) { const u = URL.createObjectURL(blob); img = new Image(); img.src = u; await img.decode(); URL.revokeObjectURL(u); }
  const w = img.width || img.naturalWidth, h = img.height || img.naturalHeight, k = Math.min(1, LATO_MINI / Math.max(w, h));
  const c = document.createElement('canvas'); c.width = Math.round(w * k); c.height = Math.round(h * k);
  const g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(img, 0, 0, c.width, c.height);
  return await new Promise((ok, no) => c.toBlob(b => b ? ok(b) : no(new Error('miniatura non riuscita')), 'image/jpeg', .82));
}
async function caricaMini(casa, p, parte, blob){
  const m = parte.match(/^(est-)?(giorno|alba|tramonto|notte)$/); if (!m) return;
  const k = (m[1] || '') + 'mini-' + m[2];
  try { const u = await carica(casa, p, k, await miniatura(blob), 'jpg');
    if (p.immagini) p.immagini[k] = u + (u.includes('?') ? '' : '?v=' + Date.now().toString(36)); }
  catch(e) { console.warn('copia piccola non fatta', parte, e); }
}
/* la copia piccola se c'è, sennò l'immagine piena */
const miniDi = (im, parte) => !im ? '' : im[parte.replace(/^(est-)?/, '$1mini-')] || im[parte] || '';
const caricaLuce = async (casa, p, ora, blob) => { const u = await carica(casa, p, ora, blob, 'jpg'); await caricaMini(casa, p, ora, blob); return u; };
const caricaProfondita = (casa, p, blob) => carica(casa, p, 'profondita', blob, 'png');
/* il cielo panoramico che scorre dietro il paesaggio (uno per luce): immagini['cielo-giorno'] … */
const caricaCielo = (casa, p, ora, blob) => carica(casa, p, 'cielo-' + ora, blob, 'jpg');
/* fermo e maschera di un'animazione appena fatta (js/fermo.js): li toglie il Raspberry quando l'ha cucita */
const caricaFermo = (casa, p, ora, blob) => carica(casa, p, 'fermo-' + ora, blob, 'jpg');
const caricaMaschera = (casa, p, ora, blob) => carica(casa, p, 'maschera-' + ora, blob, 'png');
const caricaAnimazione = (casa, p, ora, blob) => carica(casa, p, 'anim-' + ora, blob, 'mp4');
/* l'animazione della vista del TV (4/11): …_est-anim-giorno.mp4, …_est-fermo-giorno.jpg, …_est-maschera-giorno.png */
/* 4/11 · dove sale il fumo: …_comignoli.json (vista nord) e …_est-comignoli.json (TV), {v:1, punti:[{x, y, w}]} in
   frazioni dell'immagine. Il fumo lo disegna la finestra (js/vista.js) */
/* 9/11: con i fuochi lontani, {v:1, punti, fuochi:[{x, y, w}]} (js/vita.js) */
/* 5/12 · il profilo dei suoni (…_suoni.json, {vicino, lontano}: vedi js/bard.js bardProfilo) */
const caricaSuoni = (casa, p, prof) => carica(casa, p, 'suoni', new Blob([JSON.stringify({v:1, vicino: prof.vicino || '', lontano: prof.lontano || ''})], {type:'image/png'}), 'json');
const caricaComignoli = (casa, p, est, punti, fuochi = punti && punti.fuochi || []) => carica(casa, p, (est ? 'est-' : '') + 'comignoli', new Blob([JSON.stringify({v:1, punti: Array.from(punti || []), fuochi})], {type:'image/png'}), 'json');
const caricaEstAnimazione = (casa, p, ora, blob) => carica(casa, p, 'est-anim-' + ora, blob, 'mp4');
const caricaEstFermo = (casa, p, ora, blob) => carica(casa, p, 'est-fermo-' + ora, blob, 'jpg');
const caricaEstMaschera = (casa, p, ora, blob) => carica(casa, p, 'est-maschera-' + ora, blob, 'png');
/* la vista per il TV: caricaEst(casa, p, 'giorno' | 'alba' | … | 'profondita', blob) → …_est-giorno.jpg */
const caricaEst = async (casa, p, parte, blob) => { const u = await carica(casa, p, 'est-' + parte, blob, parte === 'profondita' ? 'png' : 'jpg'); await caricaMini(casa, p, 'est-' + parte, blob); return u; };

/* un video di YouTube nella libreria: un segnaposto minuscolo col nome giusto */
async function salvaVideoYT(casa, {id, nome, parole}){
  const p = {id: Date.now().toString(36), tipo:'video', nome, parole: parole || paroleChiave(nome), file:[]};
  const c = document.createElement('canvas'); c.width = c.height = 2;
  const blob = await new Promise(r => c.toBlob(r, 'image/jpeg', .5));
  await carica(casa, p, 'yt-' + ytInHex(id), blob, 'jpg');
  p.yt = id; p.immagini = {}; p.animati = {};
  return p;
}

/* rinomina (nome e parole chiave): sposta tutti i file del paesaggio */
async function rinominaPaesaggio(casa, p, nome, parole, fuoco = p.fuoco){
  const cartella = await cartellaDi(casa), dep = clientDeposito().storage.from(DEPOSITO);
  const nuovo = Object.assign({}, p, {nome, parole, fuoco});
  const nuoviFile = [];
  for (const f of p.file){
    const compagno = /-originale\.(jpg|png|mp4)$/.test(f);
    const m = (compagno ? f.replace(/-originale(\.\w+)$/, '$1') : f).match(MODELLO_NOME); if (!m) continue;
    const dest = nomeFile(nuovo, m[5], m[6]).replace(/(\.\w+)$/, compagno ? '-originale$1' : '$1');
    nuoviFile.push(dest);
    if (dest === f) continue;
    const {error} = CASA_PRIVATA ? await Accesso.deposito().move(CASA_PRIVATA + '/' + f, CASA_PRIVATA + '/' + dest)
      : await dep.move('finestre/' + cartella + '/' + f, 'finestre/' + cartella + '/' + dest);
    if (error) throw new Error('Non sono riuscito a rinominarlo: ' + error.message);
  }
  /* aggiorna il paesaggio in memoria: nomi dei file e indirizzi */
  Object.assign(p, {nome, parole, fuoco, file: nuoviFile});
  const firmati = CASA_PRIVATA ? await Accesso.firma(CASA_PRIVATA, nuoviFile.filter(n => MODELLO_NOME.test(n))) : null;
  const url = n => firmati ? firmati[n] : urlPubblico('finestre/' + cartella + '/' + n);
  p.immagini = {}; p.animati = {};
  for (const n of nuoviFile){ const m = n.match(MODELLO_NOME); if (!m) continue; const parte = m[5];
    const vEst = parte.startsWith('est-') ? 'est-' : '', pp = parte.slice(vEst.length);
    if (pp.startsWith('anim-')) p.animati[vEst + pp.slice(5)] = url(n); else if (!parte.startsWith('yt-')) p.immagini[parte] = url(n); }
  return p;
}

async function togliPaesaggio(casa, p){
  const cartella = await cartellaDi(casa);
  if (CASA_PRIVATA) return Accesso.togli(CASA_PRIVATA, p.file);
  const {error} = await clientDeposito().storage.from(DEPOSITO).remove(p.file.map(f => 'finestre/' + cartella + '/' + f));
  if (error) throw new Error('Non sono riuscito a toglierlo: ' + error.message);
}

/* 5/11 · togliere solo alcuni file di un paesaggio (es. le animazioni delle finestrelle quando si rifà il panorama) */
async function togliFile(casa, p, nomi){
  if (!nomi.length) return;
  const cartella = await cartellaDi(casa);
  if (CASA_PRIVATA) await Accesso.togli(CASA_PRIVATA, nomi);
  else { const {error} = await clientDeposito().storage.from(DEPOSITO).remove(nomi.map(f => 'finestre/' + cartella + '/' + f));
    if (error) throw new Error('Non sono riuscito a toglierli: ' + error.message); }
  p.file = p.file.filter(f => !nomi.includes(f));
}

/* la scena che serve alle finestre per mostrare un paesaggio */
function scenaDi(p){
  if (p.yt) return {yt:p.yt, t:0, immagini:null, animati:null, paesaggio:p.id, fuoco:null};
  /* le copie piccole servono solo al telefono: agli schermi non si mandano */
  const im = Object.fromEntries(Object.entries(p.immagini).filter(([k]) => !/^(?:est-)?mini-/.test(k)));
  return {yt:'', immagini:im, animati:Object.keys(p.animati).length ? Object.assign({}, p.animati) : null, paesaggio:p.id, fuoco:p.fuoco || null};
}
