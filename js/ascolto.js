/* 5/12 · LE PAROLE CHE FANNO PARTIRE I SUONI, in Bard (Maurizio: «in Bard implementiamo che posso attivare una funzione dove
   parlo: quando si triggera una parola chiave parte in automatico il sonoro. Dovremmo già averla in DMaster»).
   Portato da DMaster (src/lib/serata/ascolto.js e orecchio.js, riordino-46…109), con le stesse regole:
   - si confronta PAROLA PER PAROLA, mai un pezzo di parola («porta» non scatta dentro «importante»);
   - accenti e punteggiatura via (il riconoscimento vocale li scrive come gli pare);
   - un innesco può essere una frase («la porta si apre»); se comincia con un articolo vale anche senza;
   - una parola si giudica solo quando è chiusa (n'è arrivata un'altra, o la frase è finita): «tuo» può diventare «tuono»;
   - su ogni parola scatta UNA cosa sola, la più specifica (formula del D20 Sound Master: frase 200 + lunghezza);
   - dopo essere partita, una cosa resta zitta 20 s (le parole si ripetono: «il tuono… il tuono viene da nord»);
   - il microfono si riarma da solo quando il browser chiude la sessione, e per 200 ms dopo il riarmo si accetta la
     parola senza la prima lettera (mangiata dal riarmo).
   Qui c'è solo il conto e l'orecchio; cosa far partire lo decide telecomando/app.js (Ascolto). */
const ASCOLTO_ATTESA = 20000, ASCOLTO_RECUPERO = 200, ASCOLTO_FINESTRA = 20;
const ASCOLTO_ARTICOLI = new Set(['il','lo','la','i','gli','le','un','uno','una','del','dello','della','dei','degli','delle',
  'al','allo','alla','ai','agli','alle','dal','dallo','dalla','nel','nello','nella','nei','negli','nelle','sul','sulla']);

/* da un testo alle sue parole, ripulite */
function ascoltoParole(testo){
  return String(testo || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/gi, ' ').split(' ').filter(Boolean);
}
/* «tuono, la folgore cade» → [['tuono'], ['la','folgore','cade'], ['folgore','cade']] */
function ascoltoInneschi(scritte){
  const fuori = [], visti = new Set();
  for (const pezzo of String(scritte || '').split(/[,;\n]+/)){
    const seq = ascoltoParole(pezzo); if (!seq.length || (seq.length === 1 && seq[0].length < 2)) continue;
    for (const s of seq.length > 1 && ASCOLTO_ARTICOLI.has(seq[0]) ? [seq, seq.slice(1)] : [seq]){
      const k = s.join(' '); if (!visti.has(k)){ visti.add(k); fuori.push(s); }
    }
  }
  return fuori;
}
/* l'indice: prima parola → [{id, seq}] (voci: [{id, parole}]) */
function ascoltoIndice(voci){
  const m = new Map();
  for (const v of voci || []) for (const seq of ascoltoInneschi(v.parole)){
    if (!m.has(seq[0])) m.set(seq[0], []);
    m.get(seq[0]).push({id: v.id, seq});
  }
  return m;
}
const ascoltoVale = seq => (seq.length > 1 ? 200 : 0) + seq.join(' ').length;
/* cosa scatta se la frase finisce qui (le parole dette, l'ultima è quella appena chiusa) */
function ascoltoScatta(dette, indice, tolleranza, dopo){
  if (!indice || !indice.size || !dette.length) return null;
  let meglio = null;
  const prova = (inizio, seqs, monca) => {
    for (const {id, seq} of seqs){
      if (inizio + seq.length !== dette.length) continue;   /* la chiave dev'essere l'ultima cosa detta */
      let ok = true;
      for (let k = 0; k < seq.length; k++){
        const d = dette[inizio + k];
        if (d === seq[k]) continue;
        if (monca && k === 0 && seq[0].length > 3 && d === seq[0].slice(1)) continue;
        ok = false; break;
      }
      if (ok){ const p = ascoltoVale(seq); if (!meglio || p > meglio.punti) meglio = {id, seq, punti: p}; }
    }
  };
  const max = Math.min(dette.length, 8);
  for (let n = 1; n <= max; n++){ const i = dette.length - n, c = indice.get(dette[i]); if (c) prova(i, c, false); }
  if (tolleranza && !meglio) for (const [testa, c] of indice){
    if (testa.length <= 3) continue;
    for (let n = 1; n <= max; n++){ const i = dette.length - n; if (dette[i] === testa.slice(1)) prova(i, c, true); }
  }
  /* 6/12 · se la parola dopo continua una chiave più lunga («taverna» → «taverna deserta»), non scatta la corta: tocca alla
     lunga, al giro dopo. In DMaster la corta partiva lo stesso, perché quando si giudica «taverna» la frase non è finita */
  if (meglio && dopo){
    const lunghe = indice.get(meglio.seq[0]) || [];
    if (lunghe.some(e => e.seq.length > meglio.seq.length && meglio.seq.every((w, k) => e.seq[k] === w) && e.seq[meglio.seq.length] === dopo)) return null;
  }
  return meglio;
}

const ascoltoDisponibile = () => !!(window.SpeechRecognition || window.webkitSpeechRecognition);
/* l'orecchio: riconoscimento continuo in italiano che si riarma da solo; onTesto(testoIntero, {finale, riarmato}) */
function ascoltoApri({lang = 'it-IT', onTesto, onGuaio}){
  const Cls = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!Cls){ onGuaio && onGuaio('non-disponibile'); return {ferma(){}}; }
  let rec = null, chiuso = false, riarmatoA = 0, nuova = null, riarmi = 0;
  function avvia(){
    if (chiuso) return;
    try {
      rec = new Cls(); rec.lang = lang; rec.continuous = true; rec.interimResults = true; rec.maxAlternatives = 1;
      rec.onresult = ev => {
        let tutto = ''; try { for (let i = 0; i < ev.results.length; i++) tutto += ' ' + ((ev.results[i][0] || {}).transcript || '');   /* lo spazio: su Android i pezzi arrivano attaccati */ } catch(e) {}
        let finale = false; try { finale = !!ev.results[ev.results.length - 1].isFinal; } catch(e) {}
        onTesto && onTesto(tutto, {finale, riarmato: Date.now() - riarmatoA <= ASCOLTO_RECUPERO, nuova: nuova !== rec ? (nuova = rec, true) : false});
      };
      rec.onerror = ev => {
        const e = (ev && ev.error) || 'unknown';
        if (e === 'no-speech' || e === 'aborted' || e === 'no-match') return;   /* pause normali, non errori */
        onGuaio && onGuaio(e);
        if (e === 'not-allowed' || e === 'audio-capture' || e === 'service-not-allowed') ferma();
      };
      rec.onend = () => { rec = null; if (chiuso) return; riarmatoA = Date.now(); riarmi++; setTimeout(avvia, 50); };
      rec.start();
    } catch(e) { if (!chiuso) setTimeout(avvia, 700); }
  }
  function ferma(){ if (chiuso) return; chiuso = true; try { rec && rec.stop(); } catch(e) {} try { rec && rec.abort(); } catch(e) {} rec = null; }
  avvia();
  return {ferma, riarmi: () => riarmi};
}
/* quali parole giudicare adesso: quelle chiuse e non ancora viste */
function ascoltoConfini(dette, fatte, finale){
  const n = dette.length; let da = Math.max(0, Math.min(fatte, n));
  const a = finale ? n : Math.max(0, n - 1);
  return {da: Math.min(da, a), a};
}
const ascoltoCoda = (dette, i) => dette.slice(Math.max(0, i - (ASCOLTO_FINESTRA - 1)), i + 1);
