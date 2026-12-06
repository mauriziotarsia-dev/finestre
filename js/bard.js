/* ═══════════════════════════════════════════════════════════════════════════
   bard.js — il lettore di Bard (musiche e suoni della stanza), 1/11/2026.
   Suona dove è stato scelto: la pagina del TV sul G10 (di solito) o il telefono stesso.
   Quattro canali, ognuno col suo volume:
     tempo       pioggia, vento, neve, temporale che seguono la scena delle finestre; tuoni coi lampi;
                 se la registrazione non c'è (non ancora copiata da DMaster) un suono fatto qui, più semplice
     sottofondo  un ambiente in loop (taverna, foresta…), con dissolvenza quando cambia
     musica      una lista di brani, uno dopo l'altro (o a caso)
     effetti     colpi singoli a comando
   Lo stato arriva intero da chi comanda (telefono o DMaster), con gli indirizzi firmati dei file:
     {rev, dove, tempo:{acceso, volume}, registrazioni:{pioggia:url…}, sottofondo:{id,url,titolo}|null, volSottofondo,
      musica:{brani:[{id,url,titolo}], i, casuale, acceso}|null, volMusica, volEffetti}
   ═══════════════════════════════════════════════════════════════════════════ */
const BARD_PRED = {rev:0, dove:'stanza', audio:true, tempo:{acceso:true, volume:.6}, registrazioni:{}, sottofondo:null, volSottofondo:.6,
  musica:null, volMusica:.5, volEffetti:.8, vita:{acceso:true, volume:.55}, suoniVita:{}, sottofondoAuto:true, sottofondiAuto:{}, ambiente:true,
  musicaAuto:true, musicheAuto:{},
  /* 6/12 · le dissolvenze di DMaster (riordino-45, SonoroImpostazioni): per famiglia, in millisecondi. «sotto» = musica e
     sottofondo (salgono e scendono piano, e un brano nuovo sfuma nel vecchio); «effetti» = un colpo deve colpire, salita
     cortissima. Il ritardo: premi (o dici la parola) prima della battuta, e il suono cade lì */
  dissolvenze:{sotto:{entrata:1500, uscita:1500, ritardo:0}, effetti:{entrata:60, ritardo:0}}};
/* le famiglie che possono uscire da casse diverse (6/12) */
const BARD_RESPIRO_RIPOSO = 5 * 60000, BARD_RESPIRO_OGNI = 60000;
const BARD_FAMIGLIE_USCITA = {musica: ['musica'], ambiente: ['sottofondo', 'tempo', 'vita'], effetti: ['effetti']};
const bardDis = (st, f) => Object.assign({}, BARD_PRED.dissolvenze[f], ((st && st.dissolvenze) || {})[f] || {});
/* 3/12 · due interruttori nell'app (Maurizio: «accendere e spegnere sia BGM che SFX»): musica.acceso e ambiente (suoni del
   paesaggio, del tempo e sottofondo insieme). «audio» spegne tutto, anche gli effetti */
/* ⚠ 3/12 · IL SOTTOFONDO LO SCEGLIE IL PAESAGGIO (Maurizio, revisione dell'app: «B», le Scene). Con sottofondoAuto (di solito)
   il sottofondo viene dalle parole del paesaggio in onda: grotta, cripta, abbazia o castello al chiuso; mercato, porto o
   accampamento all'aperto. La taverna ha già la sua sala fra i suoni del paesaggio (se manca, il sottofondo «Taverna»);
   la deserta e la taverna di notte niente. Scelto a mano in Bard (sottofondoAuto:false) vale quello, finché si cambia paesaggio.
   sottofondiAuto: {id: voce} di tutti i sottofondi della stanza, li mette il telefono */
function bardSottofondoAuto(sc, ora, suoniVita){
  if (!sc || sc.acceso === false || sc.yt) return null;
  const p = bardParole(sc), dentro = /\binterno\b/.test(p);
  if (dentro){
    if (/\b(grotta|caverna|miniera)\b/.test(p)) return 'd-grotta';
    if (/\b(cripta|catacomb[ae]|tomba)\b/.test(p)) return 'd-cripta';
    if (/\b(abbazia|chiesa|cattedrale|monastero|cappella)\b/.test(p)) return 'd-abbazia';
    if (/\b(castello|salone|trono|reggia)\b/.test(p)) return 'd-castello';
    if (/\b(taverna|locanda|osteria)\b/.test(p)){
      if (/\bdeserta\b/.test(p) || ora === 'notte') return null;
      return suoniVita && suoniVita['taverna-sala'] && suoniVita['taverna-sala'].length ? null : 'd-taverna';
    }
    return null;
  }
  if (/\bmercato\b/.test(p)) return 'd-mercato';
  if (/\b(porto|molo|banchina)\b/.test(p)) return 'd-porto';
  if (/\baccampamento\b/.test(p)) return 'd-accampamento';
  return null;
}
/* ⚠ 5/12 · LA MUSICA DEL PAESAGGIO (Maurizio: «Un paesaggio da lontano non ha musica di default. Anche se è una città»;
   «Per la taverna animata, di giorno e tramonto metterei una musica non troppo forte di sottofondo, medievale fantasy tipica
   di una taverna, allegra»; cambiando paesaggio la musica «si ferma»). Con musicaAuto (dopo ogni cambio di paesaggio) la
   musica la decide il posto e l'ora: solo la taverna con le persone, di giorno e al tramonto, la «Taverna allegra», più
   bassa (BARD_MUSICA_AUTO_VOL); di notte e all'alba si ferma da sola. Scelta o spenta a mano in Bard (musicaAuto:false) vale
   quella, fino al prossimo cambio di paesaggio. musicheAuto: {id: voce} delle musiche della stanza, le mette il telefono */
function bardMusicaAuto(sc, ora){
  if (!sc || sc.acceso === false || sc.yt) return null;
  const p = bardParole(sc);
  if (/\binterno\b/.test(p) && /\b(taverna|locanda|osteria)\b/.test(p) && !/\bdeserta\b/.test(p) && (ora === 'giorno' || ora === 'tramonto')) return 'd-allegra';
  return null;
}
const BARD_MUSICA_AUTO_VOL = .55;
const bardSottofondoAdesso = (s, sc, ora) => s.sottofondoAuto === false ? s.sottofondo : ((s.sottofondiAuto || {})[bardSottofondoAuto(sc, ora, s.suoniVita)] || null);

/* ═══ 13/11 · I SUONI DEL PAESAGGIO (Maurizio: «abbiamo sviluppato pesantemente Illusionist, mentre Bard è primordiale»)
   Come la vita del paesaggio di Illusionist (js/vita.js), ma da sentire: partono da soli e seguono quello che si vede.
   · L'ORA: uccelli all'alba e di giorno, grilli al tramonto e di notte, la civetta e il lupo di notte;
   · IL TEMPO: con pioggia e temporale gli uccelli tacciono, con la neve resta quasi solo l'acqua; con la nebbia meno;
   · IL PAESAGGIO: le parole del suo nome (…@castello.valle.fiume.colline.boschi) dicono se c'è un fiume, il mare, una
     città, un'abbazia, un bosco; il fiume si sente solo dove c'è, le campane solo dove c'è un campanile;
   · due modi: «letto» = un tappeto in loop (22 s senza giunte, come i sottofondi); «colpo» = un verso ogni tanto, a
     intervalli casuali, ogni volta un po' a destra o a sinistra e un po' più acuto o più grave (così non si ripete uguale).
   Le registrazioni le fa l'AI una volta sola (ElevenLabs, «Prepara i suoni» nell'app): file «bard-vita__<id>__…» nella stanza.
   ogni: [minimo, massimo] secondi fra un colpo e l'altro. */
/* ⚠ 13/11 · VARIETÀ (Maurizio: «che non siano sempre uguali: cinguettii, ululati, campane»): ogni suono ha più
   registrazioni (n), fatte con richieste un po' diverse (varia); i versi pescano ogni volta una registrazione diversa
   dalla precedente, i tappeti cambiano registrazione ogni pochi minuti con una dissolvenza lunga. I file sono
   «bard-vita__<id>-v<k>__…». Al chiuso (paesaggi con la parola «interno», come la taverna) si sentono solo i suoni
   con interno:true; all'aperto solo gli altri. */
const BARD_VITA = [
  {id:'uccelli-alba', nome:'Uccelli all\'alba', med:'uccello', modo:'letto', ore:['alba'], vol:.55, n:3,
   prompt:'Dawn chorus in a quiet European countryside: many songbirds singing together, blackbirds and robins, no wind, no people, no music',
   varia:['', 'with a song thrush and wrens close by', 'with chaffinches and a distant cuckoo']},
  {id:'uccelli-giorno', nome:'Uccelli di giorno', med:'uccello', modo:'letto', ore:['giorno'], vol:.3, n:3,
   prompt:'Sparse songbirds in a calm sunny meadow, occasional chirps and short songs far apart, gentle, no wind, no people, no music',
   varia:['', 'skylarks high above and sparrows far away', 'a few finches and a distant blackbird']},
  {id:'canto', nome:'Canto d\'uccello', med:'uccello', modo:'colpo', ore:['alba', 'giorno'], vol:.32, ogni:[14, 45], n:6,
   prompt:'One single songbird phrase heard from a nearby tree, clean, nothing else',
   varia:['a blackbird', 'a European robin', 'a chaffinch', 'a wren', 'a great tit', 'a song thrush']},
  {id:'picchio', nome:'Picchio', med:'uccello', modo:'colpo', ore:['alba', 'giorno'], vol:.28, ogni:[90, 260], n:3, parole:/bosc|forest|selv|querc|faggi|castagn|alber/,
   prompt:'A woodpecker drumming on a tree trunk in a quiet forest, a short burst, nothing else', varia:['', 'far away', 'two short bursts']},
  {id:'cuculo', nome:'Cuculo', med:'uccello', modo:'colpo', ore:['alba', 'giorno'], vol:.32, ogni:[100, 280], n:3, parole:/bosc|forest|collin|vall|selv|querc/,
   prompt:'A single distant cuckoo calling a few times in the woods, nothing else', varia:['', 'closer, from the edge of the forest', 'very far away, across the valley']},
  {id:'rapace', nome:'Rapace', med:'uccello', modo:'colpo', ore:['giorno'], vol:.3, ogni:[90, 260], n:3, parole:/vall|mont|castell|collin|rup|picch|torr/,
   prompt:'A single hawk cry echoing over a wide valley, nothing else', varia:['a buzzard', 'a kestrel, two short cries', 'an eagle, far away']},
  {id:'corvo', lontano:true, nome:'Corvi', med:'uccello', modo:'colpo', ore:['alba', 'giorno', 'tramonto'], vol:.26, ogni:[80, 240], n:3, parole:/castell|torr|campagn|coltiv|abbazi|citt/,
   prompt:'Crows cawing in the distance over fields, a few calls, nothing else', varia:['', 'a single raven croaking', 'jackdaws around an old tower']},
  {id:'grilli', nome:'Grilli', med:'grillo', modo:'letto', ore:['giorno', 'tramonto', 'notte'], kOre:{giorno:.5}, vol:.4, n:3,   /* 5/12 (Maurizio: «di giorno i grilli e gli uccellini»): anche di giorno, più piano */
   prompt:'Crickets chirping steadily on a calm warm night in the countryside, no other animals, no wind, no music',
   varia:['', 'a few crickets close by and many far away', 'field crickets and a bush cricket']},
  {id:'civetta', nome:'Civetta', med:'civetta', modo:'colpo', ore:['notte'], vol:.38, ogni:[45, 140], n:4,
   prompt:'An owl hooting in a distant forest at night, nothing else', varia:['a tawny owl, two hoots', 'a tawny owl answering from far away', 'a little owl calling', 'a long-eared owl, soft hoots']},
  {id:'lupo', nome:'Lupo', med:'ringhio', modo:'colpo', ore:['notte'], vol:.26, ogni:[300, 900], n:4, parole:/bosc|forest|mont|selv|nev|pin/,
   prompt:'A wolf howling very far away in the mountains at night, long echo, nothing else', varia:['a lone wolf', 'two wolves answering each other', 'a short howl, very distant', 'a pack howling far away']},
  {id:'rane', nome:'Rane', med:'onda', modo:'letto', ore:['tramonto', 'notte'], vol:.26, n:2, parole:/fium|lag|palud|stagn|torrent|canal|ruscell/,
   prompt:'Frogs croaking softly near a quiet river bank at night, steady, no music', varia:['', 'toads and frogs, sparse']},
  {id:'fiume', nome:'Fiume', med:'onda', modo:'letto', vol:.34, n:2, parole:/fium|torrent|ruscell|cascat/, ancheNeve:true,
   prompt:'A gentle river flowing over stones, steady water heard from a short distance, no birds, no wind, no music', varia:['', 'a wider calm river with soft ripples']},
  {id:'mare', nome:'Mare', med:'onda', modo:'letto', vol:.4, n:2, parole:/mare|cost|port|spiagg|scogl|golf|baia|isol/, ancheNeve:true,
   prompt:'Calm sea waves washing on a pebble shore heard from a distance, steady, no gulls, no music', varia:['', 'gentle waves on a sandy beach']},
  {id:'gabbiani', nome:'Gabbiani', med:'uccello', modo:'colpo', ore:['alba', 'giorno', 'tramonto'], vol:.28, ogni:[35, 110], n:3, parole:/mare|port|cost|spiagg|scogl|baia/,
   prompt:'A few seagulls calling in the distance over the sea, nothing else', varia:['', 'a single gull close by', 'a group of gulls far away']},
  {id:'fronde', nome:'Fronde al vento', med:'albero', modo:'letto', vol:.3, n:2, parole:/bosc|forest|alber|selv|querc|pin|cipress|oliv|faggi|castagn/, colVento:true,
   prompt:'Wind gently rustling the leaves of a large forest, soft and continuous, no birds, no music', varia:['', 'tall poplars and oaks in a soft breeze']},
  /* 3/12 (Maurizio: «si sentono rumori tipo martellare, devono essere rumori di campagna, siamo distanti km dalla città»): la città
     vista dalla campagna (o da lontano) non si sente; restano campane, cani, corvi, pecore */
  {id:'citta', nome:'Città lontana', med:'mercato', modo:'letto', ore:['giorno'], vol:.22, n:2, parole:/citt|borg|villagg|mercat|torri|paese|porto/, nonParole:/campagn|coltiv|collin|lontan|orizzont/,
   prompt:'Distant medieval town heard from far away outside the walls: faint voices, a blacksmith hammering, cart wheels, very soft and distant, no music', varia:['', 'a market day, a distant crowd and animals']},
  {id:'campane', lontano:true, nome:'Campane', med:'campana', modo:'colpo', ore:['alba', 'giorno', 'tramonto'], vol:.4, ogni:[240, 720], n:4, parole:/abbazi|monaster|chies|campanil|citt|borg|villagg|cattedral|convent|pieve/, ancheNeve:true,
   prompt:'A distant medieval church bell across a valley, natural reverb, nothing else', varia:['a single deep bell tolling slowly five times', 'two bells ringing a short peal', 'a small monastery bell ringing quickly', 'a large bell striking three times, very far away']},
  {id:'cani', lontano:true, nome:'Cani lontani', med:'ringhio', modo:'colpo', ore:['tramonto', 'notte'], vol:.24, ogni:[100, 320], n:3, parole:/citt|borg|villagg|fattori|campagn|cascin|paese/,
   prompt:'A dog barking far away in a village at night, nothing else', varia:['a few barks', 'two dogs answering each other', 'a single howl and a bark']},
  {id:'pecore', nome:'Pecore', med:'campana', modo:'colpo', ore:['giorno'], vol:.26, ogni:[70, 220], n:3, parole:/campagn|pascol|collin|prat|fattori|cascin|coltiv/,
   prompt:'Sheep far away in hilly pastures, nothing else', varia:['sheep bleating and a cowbell', 'a flock of sheep with small bells passing', 'a few goats bleating']},
  /* al chiuso: la taverna (13/11, Maurizio: «una finestra e due finestrelle dentro una taverna») */
  /* ⚠ 5/12 · LA TAVERNA PER ORA (Maurizio: «Nella taverna con le persone un po' di brusio, rumori di taverna, ma di notte ci sarà
     rumore di qualcuno che scopa per terra, di qualcuno che dorme in lontananza, basso crepitio del fuoco»). ore = quando si
     sente (al chiuso); le risate, i dadi, le voci vicine e i brindisi vengono dai gesti delle animazioni (modo «gesto», vedi
     bardGesti): si sentono quando ridono, lanciano i dadi, raccontano, brindano */
  {id:'taverna-sala', nome:'Sala della taverna', med:'boccale', modo:'letto', vol:.42, n:3, interno:true, parole:/tavern|locand|osteria/, ore:['giorno', 'tramonto'],
   prompt:'Medieval tavern common room heard from a small window in the next room: many people talking and murmuring, occasional laughter, cups and plates, no music, no clear words',
   varia:['', 'a quieter evening, fewer voices, a few low conversations', 'a lively crowd, louder, a few cheers']},
  {id:'camino', nome:'Camino', med:'fuoco', modo:'letto', vol:.3, n:2, interno:true,
   prompt:'A large stone fireplace with a crackling wood fire, steady, warm, nothing else', varia:['', 'logs popping and hissing now and then']},
  {id:'boccali', nome:'Boccali', med:'boccale', modo:'colpo', vol:.32, ogni:[18, 55], n:10, interno:true, parole:/tavern|locand|osteria/, ore:['giorno', 'tramonto'],
   prompt:'In a medieval tavern, nothing else', varia:['two pewter tankards clinking and a short cheer', 'a wooden tankard set down hard on a table', 'ale poured from a barrel tap into a mug', 'several mugs clinking at a table',
     'a wooden cup set down softly on a table', 'a clay mug put down and slid across the table', 'two cups clinking and a short laugh', 'a long gulp and a tankard thumped down', 'wine poured from a clay jug into a cup', 'cups knocking together in a quiet toast']},
  {id:'risata', nome:'Risate', med:'boccale', modo:'gesto', vol:.34, n:8, interno:true, parole:/tavern|locand|osteria/,
   prompt:'In a medieval tavern, a few seconds, no clear words, nothing else', varia:['a burst of hearty laughter from a group of men', 'a woman laughing and a man joining in', 'a table of drinkers laughing loudly', 'a short chuckle and applause',
     'an old man wheezing with laughter', 'two men laughing at a joke, then calming down', 'a young woman giggling', 'one loud guffaw and a hand slapping the table']},
  {id:'sedie', nome:'Sedie e tavoli', med:'porta', modo:'colpo', vol:.26, ogni:[45, 140], n:3, interno:true, parole:/tavern|locand|osteria/, ore:['giorno', 'tramonto'],
   prompt:'In a medieval tavern with a stone floor, nothing else', varia:['a heavy wooden chair dragged on the floor', 'a bench scraping and someone sitting down', 'a fist knocking twice on a wooden table']},
  {id:'impasto', nome:'Pane impastato', med:'fuoco', modo:'colpo', vol:.26, ogni:[25, 70], n:5, interno:true, parole:/tavern|locand|osteria/, ore:['alba'],
   prompt:'In a quiet medieval kitchen at dawn, a woman kneading bread dough on a floured wooden table, soft thumps, nothing else', varia:['', 'folding and slapping the dough twice', 'dusting flour and pressing the dough', 'kneading while softly humming', 'a ball of dough dropped into a wooden bowl']},
  {id:'stoviglie', nome:'Stoviglie', med:'boccale', modo:'colpo', vol:.22, ogni:[20, 60], n:6, interno:true, parole:/tavern|locand|osteria/, ore:['giorno'],
   prompt:'In a medieval tavern, nothing else', varia:['a wooden spoon scraping a clay bowl of soup', 'clay plates stacked on a wooden table', 'a ladle knocking on an iron pot', 'a spoon tapping the rim of a wooden bowl', 'a knife cutting bread on a wooden board', 'a wooden bowl set down on the table']},
  {id:'scopa', nome:'Scopa', med:'porta', modo:'colpo', vol:.2, ogni:[60, 180], n:5, interno:true, parole:/tavern|locand|osteria/, ore:['notte'],
   prompt:'A straw broom slowly sweeping a stone floor in an empty medieval tavern at night, heard from across the room, nothing else', varia:['', 'a few slow strokes and a pause', 'sweeping under a bench', 'the broom knocking against a bench leg', 'sweeping near the hearth, embers crackling softly']},
  {id:'russare', nome:'Uno che dorme', med:'civetta', modo:'colpo', vol:.16, ogni:[30, 90], n:5, interno:true, parole:/tavern|locand|osteria/, ore:['notte'],
   prompt:'A man snoring softly, asleep on a tavern table, heard from across a quiet room at night, nothing else', varia:['', 'a deep slow snore and a sigh', 'snoring and mumbling in his sleep', 'a light snore that stops and starts again', 'heavy sleeping breath and a shift on a wooden bench']},
  {id:'dadi', nome:'Dadi', med:'boccale', modo:'gesto', vol:.34, n:6, interno:true, parole:/tavern|locand|osteria/,
   prompt:'Bone dice rolled and tumbling on a wooden tavern table, nothing else', varia:['', 'dice shaken in a leather cup and thrown on the table', 'dice rolled and a short groan', 'dice clattering and a cheer for the winner', 'two dice bouncing off a tankard', 'dice scooped up and rolled again quickly']},
  {id:'voci', nome:'Voci al tavolo', med:'boccale', modo:'gesto', vol:.3, n:8, interno:true, parole:/tavern|locand|osteria/,
   prompt:'Two or three men talking in low voices at a medieval tavern table, close by, no clear words, a few seconds, no music', varia:['', 'a man telling a story and another answering', 'a friendly murmur and a short laugh',
     'an old man muttering and someone agreeing', 'two men whispering', 'a man raising his voice in a story, then lowering it', 'a man and a woman chatting', 'a brief friendly argument ending in a chuckle']},
  /* quando nelle finestre passa lo stormo (l'effetto di Illusionist) */
  {id:'stormo', nome:'Stormo', med:'stormo', modo:'effetto', vol:.55, n:3,
   prompt:'A flock of small birds flying past overhead, many wings flapping and chirping, passing by and fading away', varia:['', 'starlings, a large murmuration', 'pigeons taking off together']},
];
/* l'n-esima richiesta di un suono (per le registrazioni diverse dello stesso suono) */
const bardPromptVita = (v, k) => { const x = (v.varia || [])[(k - 1) % Math.max(1, (v.varia || []).length)] || ''; return x ? v.prompt + '. ' + x[0].toUpperCase() + x.slice(1) + '.' : v.prompt; };
const bardInterno = sc => /\binterno\b/.test(bardParole(sc));
const adessoMs = () => Date.now();
const BARD_VITA_ID = Object.fromEntries(BARD_VITA.map(v => [v.id, v]));
/* le parole di un paesaggio: dal nome del file della sua immagine (…_painterly_valle-col-castello@castello.valle.fiume_giorno.jpg) */
function bardParole(sc){
  const im = sc && sc.immagini; if (!im) return '';
  const u = im.giorno || im['est-giorno'] || Object.values(im).find(x => typeof x === 'string') || '';
  let n = ''; try { n = decodeURIComponent(String(u).split('?')[0].split('/').pop()); } catch(e) { n = String(u); }
  return n.toLowerCase().replace(/^[a-z0-9]+_(?:painterly|inked|classic_oil|foto|video|fiammingo|film|lume|fiaba)_/, '').replace(/_[a-z-]+\.(?:jpg|png)$/, '').replace(/[^a-z]+/g, ' ');
}
/* ⚠ 5/12 · IL PROFILO DEI SUONI DI UN PAESAGGIO: il file «…_suoni.json» del paesaggio (sc.immagini.suoni), {vicino, lontano}:
   parole di quello che c'è vicino a chi guarda (prato, bosco, ulivi, campagna…) e di quello che si vede lontano (città,
   castello, abbazia, campanile…). Lo scrive l'AI quando si crea il paesaggio (o Claude a mano); si legge una volta */
const BARD_PROFILI = {};
let bardProfiloArrivato = null;
function bardProfilo(sc){
  const u = sc && sc.immagini && sc.immagini.suoni; if (!u) return null;
  if (u in BARD_PROFILI) return BARD_PROFILI[u];
  BARD_PROFILI[u] = null;
  fetch(u).then(r => r.ok ? r.json() : null).then(j => { if (j){ BARD_PROFILI[u] = j; if (bardProfiloArrivato) bardProfiloArrivato(); } }).catch(() => {});
  return null;
}
/* quanto si sente ogni suono del paesaggio adesso (0 = niente) */
function bardVitaAdesso(sc, ora){
  const out = {}; if (!sc || sc.acceso === false || sc.yt) return out;
  const m = sc.meteo || 'sereno', k = sc.intensita == null ? .75 : sc.intensita, parole = bardParole(sc), interno = /\binterno\b/.test(parole);
  const vento = sc.vento == null ? (BARD_VENTO[m] || .15) : sc.vento;
  /* 5/12 · vicino e lontano (vedi bardProfilo): senza profilo, le parole del nome come prima */
  const prof = bardProfilo(sc), pv = prof ? String(prof.vicino || '') : parole, pl = prof ? String(prof.lontano || '') : '';
  for (const v of BARD_VITA){
    if (v.modo === 'effetto' || v.modo === 'gesto') continue;
    if (!!v.interno !== interno) continue;
    if (interno){   /* al chiuso il tempo non conta; l'ora sì: all'alba la taverna è quasi vuota, la sera piena */
      if (v.parole && !v.parole.test(parole)) continue;
      /* 2/12 sera · la taverna deserta («deserta» nel nome): niente voci, risate, boccali e sedie; il camino segue
         l'interruttore dei camini (spenti: resta lo scoppiettio basso della brace) */
      const deserta = /\bdeserta\b/.test(parole);
      if (deserta && v.id !== 'camino') continue;
      /* 5/12 (Maurizio: «Nella taverna deserta il crepitio aumenta o diminuisce con le torce accese o spente, in proporzione con
         quante lo sono»): le tre luci (camini, torce a muro, lampadario) contano uguali; tutto spento resta la brace bassa */
      const lu = Object.assign({c: 1, t: 1, l: 1}, sc.luci || {});
      const cam = v.id === 'camino' && deserta ? .15 + .85 * ((+!!lu.c) + (+!!lu.t) + (+!!lu.l)) / 3 : 1;
      if (!deserta && v.ore && !v.ore.includes(ora)) continue;
      /* la taverna con le persone: all'alba quasi vuota, il giorno tranquillo, la sera piena; di notte il fuoco basso */
      const kOra = deserta ? 1 : v.id === 'camino' ? ({alba: .7, giorno: .8, tramonto: 1, notte: .55}[ora] || 1) : ({alba: .6, giorno: .7, tramonto: 1, notte: 1}[ora] || 1);
      out[v.id] = v.vol * kOra * cam;
      continue;
    }
    if (v.ore && !v.ore.includes(ora)) continue;
    /* ⚠ 5/12 (Maurizio: «Un paesaggio da lontano… non ha suoni di città se c'è una città sullo sfondo. Ci sono rumori e suoni
       di ciò che è più vicino»): un suono legato a qualcosa si sente se quella cosa è vicina; da lontano arrivano solo
       quelli che arrivano davvero (lontano:true: campane, cani, corvi), più piano */
    let f = 1;
    if (v.parole && !v.parole.test(pv)){ if (v.lontano && v.parole.test(pl)) f = .7; else continue; }
    if (v.nonParole && v.nonParole.test(pv)) continue;
    const animale = !['fiume', 'mare', 'fronde', 'citta', 'campane'].includes(v.id);
    if (m === 'pioggia') f = animale ? (v.id === 'rane' ? .8 : 0) : .7;
    else if (m === 'temporale') f = animale ? 0 : .5;
    else if (m === 'neve') f = v.ancheNeve ? .6 : 0;
    else if (m === 'nebbia') f = animale ? .6 * (1 - .4 * k) : .8;
    else if (m === 'nuvoloso') f = animale ? .8 : 1;
    if (v.colVento) f *= Math.min(1.6, .35 + 1.3 * vento);
    if (v.kOre && v.kOre[ora] != null) f *= v.kOre[ora];
    if (f > .02) out[v.id] = v.vol * f;
  }
  return out;
}
/* ⚠ 4/11 · I LAMPI DEL TEMPORALE (Maurizio: «devono essere più casuali, non ogni X secondi sempre»).
   Un temporale vero ha fasi: minuti agitati con lampi ravvicinati (a volte due o tre di fila), poi pause
   lunghe; lampi lontani e deboli col tuono tardi e basso, lampi vicini forti col tuono quasi subito.
   La sequenza è pseudo-casuale ma dipende solo dall'orologio: TV, finestrelle e telefono calcolano gli
   stessi lampi negli stessi istanti, senza parlarsi (così il tuono suona una volta sola, giusto). */
function bardRng(seme){ let s = seme >>> 0; return () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ t >>> 15, t | 1); t ^= t + Math.imul(t ^ t >>> 7, t | 61); return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const BARD_FINESTRA_LAMPI = 600000;   /* la sequenza si calcola a blocchi di 10 minuti */
const _bardLampi = new Map();
function bardLampi(blocco){
  if (_bardLampi.has(blocco)) return _bardLampi.get(blocco);
  const r = bardRng(blocco * 2654435761 + 97), inizio = blocco * BARD_FINESTRA_LAMPI, fine = inizio + BARD_FINESTRA_LAMPI, ev = [];
  let t = inizio + r() * 6000, fase = 0, attivita = r();
  while (t < fine){
    if (t > fase){ attivita = Math.pow(r(), .8); fase = t + 50000 + r() * 130000; }      /* ogni 1-3 minuti il temporale cambia umore */
    const media = 45000 - 37000 * attivita;                                                  /* da un lampo ogni 45 s a uno ogni 8 s, in media */
    t += Math.max(1500, -Math.log(1 - r()) * media);                                         /* intervalli esponenziali: niente ritmo */
    if (t >= fine) break;
    const lontano = r() < .35, forza = lontano ? .25 + r() * .3 : .7 + r() * .5;
    const lampo = {t: Math.round(t), forza, x: .08 + r() * .84, impulsi: 1 + Math.floor(r() * (lontano ? 2 : 4)), seme: Math.floor(r() * 1e9),
      tuono: lontano ? 4 + r() * 6 : .4 + r() * 2.6, volTuono: lontano ? .3 + r() * .25 : .7 + r() * .3};
    ev.push(lampo);
    if (!lontano && r() < .3){ const t2 = t + 400 + r() * 2200; ev.push(Object.assign({}, lampo, {t: Math.round(t2), forza: forza * (.6 + r() * .5), x: Math.min(.92, Math.max(.08, lampo.x + (r() - .5) * .3)), seme: Math.floor(r() * 1e9), tuono: lampo.tuono + .3, volTuono: lampo.volTuono * .8})); t = t2; }
  }
  if (_bardLampi.size > 6) _bardLampi.delete(_bardLampi.keys().next().value);
  _bardLampi.set(blocco, ev);
  return ev;
}
/** i lampi fra `da` e `a` (ms dell'orologio), con l'intensità del temporale (0..1): meno intenso = se ne saltano un po' */
function bardLampiFra(da, a, intensita = .75){
  const out = [];
  for (let b = Math.floor(da / BARD_FINESTRA_LAMPI); b <= Math.floor(a / BARD_FINESTRA_LAMPI); b++)
    for (const l of bardLampi(b)) if (l.t > da && l.t <= a && (l.seme % 1000) / 1000 < .45 + .55 * intensita) out.push(l);
  return out;
}

/* ⚠ 4/11 · LE REGISTRAZIONI DEL TEMPO, PER TUTTI. Le registrazioni AI di DMaster (ElevenLabs, 22 s in loop per i
   fondi) stanno anche nel deposito pubblico delle finestre: le usa chiunque, anche senza la stanza privata
   (le registrazioni della stanza, se ci sono, vengono prima). Il deposito pubblico accetta solo immagini e video:
   i file sono mp3 caricati come «video/mp4», ma si leggono con decodeAudioData, che guarda il contenuto. */
const BARD_PUBBLICO = 'https://olcfvghjfzyazogfsjbk.supabase.co/storage/v1/object/public/dmaster-media/finestre/suoni/tempo-';
const bardRegistrazione = (reg, id) => (reg && reg[id]) || (BARD_TEMPO_IDS.includes(id) ? BARD_PUBBLICO + id + '.mp3' : null);
const BARD_TEMPO_IDS = ['pioggia', 'temporale', 'vento', 'neve', 'tuono1', 'tuono2', 'tuono3', 'raffica'];
/* le registrazioni hanno volumi molto diversi (il temporale è 15 dB più forte della pioggia): si pareggiano qui */
const BARD_GUADAGNO = {pioggia:1.4, temporale:.3, vento:.5, neve:1.4, tuono1:.55, tuono2:.55, tuono3:.8, raffica:1.3};

/* quanto vento c'è con ogni tempo, se il telefono lo lascia «auto» */
const BARD_VENTO = {sereno:.12, nuvoloso:.28, nebbia:.08, pioggia:.32, temporale:.8, neve:.38};

class LettoreBard {
  constructor({quandoCambia, tuoniDaSoli = false} = {}){
    this.tuoniDaSoli = tuoniDaSoli;   /* sul telefono non ci sono i lampi della finestra: col temporale i tuoni vengono da soli */
    this.stato = Object.assign({}, BARD_PRED);
    this.scena = null;
    this.qui = false;          /* questo apparecchio deve suonare? (lo decide la pagina) */
    this.muto = false;         /* la Serata di DMaster comanda: Bard tace */
    this.ctx = null; this.buffer = new Map(); this.strati = {}; this.quandoCambia = quandoCambia || (() => {});
    this.mp = []; this.mpOra = 0; this.branoOra = null; this.prossimoTuono = 0; this.prossimaRaffica = 0;
    this.sintetico = false;   /* true: solo i suoni fatti qui (per le prove) */
    setInterval(() => this._ogniTanto(), 1000);
  }
  /* ── l'audio ─────────────────────────────────────────────────────────────── */
  _ctx(){
    if (!this.ctx){
      const C = window.AudioContext || window.webkitAudioContext; if (!C) return null;
      const x = this.ctx = new C();
      this.master = x.createGain(); this.master.connect(x.destination);
      this.canali = {};
      for (const k of ['tempo', 'sottofondo', 'musica', 'effetti', 'vita']){ const g = x.createGain(); g.gain.value = 0; g.connect(this.master); this.canali[k] = g; }
      /* al chiuso (la taverna) la pioggia e il vento si sentono da fuori: attutiti (13/11) */
      try { const f = this.filtroTempo = x.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 20000; this.canali.tempo.disconnect(); this.canali.tempo.connect(f); f.connect(this.master); } catch(e) {}
    }
    if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
    return this.ctx;
  }
  /* 6/12 · IL RESPIRO (Maurizio: «per non far disconnettere le casse dopo un po' di inattività avevamo messo funzione che ogni
     X minuti mandava un segnale impercettibile alle casse»). È quello di D20 Sound Master 2.0, portato in DMaster
     (src/lib/serata/respiro.js, riordino-110): dopo un po' di silenzio una cassa Bluetooth (e Windows) si addormenta, e il
     suono dopo arriva tagliato o in ritardo. Un soffio di rumore a 1e-4 (≈ -80 dB, inudibile) di due decimi di secondo,
     una volta al minuto, su ogni uscita che tace da più di BARD_RESPIRO_RIPOSO. Uscita per uscita: con l'uscita divisa
     (musica sulla cassa, effetti sul TV) la cassa degli effetti tace anche quando il TV suona.
     Più corto che in DMaster (5 minuti invece di 15): certe casse dormono già dopo 10, e il soffio non costa niente */
  _respiro(){
    const ora = Date.now();
    if (ora - (this._respiroIl || 0) < BARD_RESPIRO_OGNI) return;
    this._respiroIl = ora;
    const vive = this._uv || (this._uv = {musica: ora, ambiente: ora, effetti: ora});
    const p = this.mp[this.mpOra];
    if (p && !p.el.paused) vive.musica = ora;
    if (['sottofondo', 'tempo', 'vita'].some(k => this.canali[k] && this.canali[k].gain.value > .001) && Object.keys(this.strati).length) vive.ambiente = ora;
    if (ora - (this._ultimoEffetto || 0) < 15000) vive.effetti = ora;
    /* le famiglie raccolte per uscita: un'uscita respira se tutte le sue famiglie tacciono da troppo */
    const uscite = new Map();
    for (const f of Object.keys(BARD_FAMIGLIE_USCITA)){
      const u = this.usc && this.usc[f], dest = u && u.attiva ? u.msd : this.master;
      uscite.set(dest, Math.max(uscite.get(dest) || 0, vive[f]));
    }
    for (const [dest, ultimo] of uscite) if (ora - ultimo > BARD_RESPIRO_RIPOSO) this._soffia(dest);
  }
  _soffia(dest){
    try {
      const x = this.ctx, n = Math.floor(x.sampleRate * .2), b = x.createBuffer(1, n, x.sampleRate), d = b.getChannelData(0);
      for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * 1e-4;
      const s = x.createBufferSource(); s.buffer = b; s.connect(dest); s.start();
      this.respiri = (this.respiri || 0) + 1;
    } catch(e) {}
  }
  /** l'uscita audio (le casse del TV, una JBL…): l'id del browser; se non c'è più, l'uscita predefinita del sistema */
  async uscita(id){ return this.uscite(Object.assign({}, this.usciteOra || {}, {tutto: id || ''})); }
  /* 6/12 · L'USCITA DIVISA PER FAMIGLIA (Maurizio: «anche uscita audio possiamo dividerla… ho anche casse esterne bluetooth
     da abbinare»; in DMaster è in SonoroImpostazioni, riordino-45). {tutto, musica, ambiente, effetti}: id delle casse del
     browser, '' = come «tutto». Una famiglia che va altrove esce dal contesto audio in un MediaStream suonato da un <audio>
     con setSinkId (Chromium; su Safari e Firefox non c'è). Le dissolvenze e i volumi restano quelli: si sposta solo dove esce */
  async uscite(m = {}){
    const x = this._ctx(); if (!x) return false;
    this.usciteOra = Object.assign({}, m);
    let ok = true;
    this.idUscita = m.tutto || '';
    try { if (x.setSinkId && (x.sinkId || '') !== this.idUscita) await x.setSinkId(this.idUscita); }
    catch(e) { ok = false; console.warn('[bard] uscita', e.message); this.idUscita = ''; try { if (x.setSinkId) await x.setSinkId(''); } catch(e2) {} }
    this.usc = this.usc || {};
    for (const [f, ks] of Object.entries(BARD_FAMIGLIE_USCITA)){
      const id = m[f] && m[f] !== this.idUscita ? m[f] : '';
      let dest = this.master, u = this.usc[f];
      if (id){
        try {
          if (!u){ const msd = x.createMediaStreamDestination(), el = new Audio(); el.srcObject = msd.stream; el.autoplay = true; u = this.usc[f] = {msd, el, id: ''}; }
          if (u.id !== id){ await u.el.setSinkId(id); u.id = id; }
          u.el.play().catch(() => {}); dest = u.msd;
        } catch(e) { ok = false; console.warn('[bard] uscita', f, e.message); dest = this.master; }
      } else if (u){ try { u.el.pause(); } catch(e) {} }
      if (u) u.attiva = dest !== this.master;
      for (const k of ks){
        const n = k === 'tempo' && this.filtroTempo ? this.filtroTempo : this.canali[k];
        if (n._dest === dest) continue;
        try { n.disconnect(); } catch(e) {} n.connect(dest); n._dest = dest;
      }
    }
    return ok;
  }
  /** da chiamare a un tocco (sul telefono il browser non fa suonare prima) */
  get el(){ const p = this.mp && this.mp[this.mpOra]; return p ? p.el : null; }
  sblocca(){ for (const u of Object.values(this.usc || {})) if (u.attiva) u.el.play().catch(() => {}); const x = this._ctx(); if (x && this.el) this.el.play && this.qui && !this.muto && this.stato.musica && this.stato.musica.acceso && this.el.play().catch(() => {}); return x ? x.state : 'nessuno'; }
  get attivo(){ return this.qui && !this.muto && this.stato.audio !== false; }   /* 2/12: «audio» = il tasto Suoni di Illusionist */
  async _carica(chiave, url){
    if (this.buffer.has(chiave)) return this.buffer.get(chiave);
    const p = (async () => {
      const r = await fetch(url); if (!r.ok) throw new Error('suono non scaricato (' + r.status + ')');
      const ab = await r.arrayBuffer();
      const b = await new Promise((ok, no) => this._ctx().decodeAudioData(ab, ok, no));
      /* 13/11 · volumi pareggiati: le registrazioni dell'AI escono una forte e una piano. Si misura quanto è forte la parte
         che suona (non i silenzi prima e dopo un verso) e si porta verso lo stesso livello, senza esagerare */
      try {
        const d = b.getChannelData(0), passo = Math.max(1, Math.floor(d.length / 60000)); let somma = 0, n = 0;
        for (let i = 0; i < d.length; i += passo){ const v = d[i]; if (Math.abs(v) > .004){ somma += v * v; n++; } }
        const rms = n ? Math.sqrt(somma / n) : 0; b._norm = rms > 0 ? Math.max(.4, Math.min(2.5, .16 / rms)) : 1;
      } catch(e) { b._norm = 1; }
      return b;
    })();
    this.buffer.set(chiave, p);
    p.catch(() => this.buffer.delete(chiave));
    return p;
  }
  _rampa(g, v, s = 1.2){ const x = this.ctx; if (!x) return; const t = x.currentTime; g.gain.cancelScheduledValues(t); g.gain.setValueAtTime(g.gain.value, t); g.gain.linearRampToValueAtTime(v, t + s); }
  /* un suono in loop su un canale: se la chiave è la stessa cambia solo il volume, se no dissolve il vecchio nel nuovo */
  async _loop(posto, canale, chiave, url, volume, sintetico, sintetico0 = null){
    const x = this._ctx(); if (!x) return;
    const ora = this.strati[posto], d = posto === 'sottofondo' ? bardDis(this.stato, 'sotto') : null;
    const sale = d ? Math.max(.05, d.entrata / 1000) : 2.5, scende = d ? Math.max(.05, d.uscita / 1000) : 2.5;
    if (ora && ora.chiave === chiave){ this._rampa(ora.g, volume, 1.5); return; }
    if (ora){ this._rampa(ora.g, 0, scende); const s = ora.src; setTimeout(() => { try { s.stop(); } catch(e) {} }, scende * 1000 + 200); delete this.strati[posto]; }
    if (!chiave || volume <= 0 && !url && !sintetico) return;
    const voce = {chiave, g: x.createGain(), src: null};
    voce.g.gain.value = 0; voce.g.connect(this.canali[canale]);
    this.strati[posto] = voce;
    try {
      if (url){
        const b = await this._carica(chiave, url);
        if (this.strati[posto] !== voce) return;
        const s = x.createBufferSource(); s.buffer = b; s.loop = true;
        if (/^[vf]:/.test(chiave) && b._norm){ const gn = x.createGain(); gn.gain.value = b._norm; s.connect(gn); gn.connect(voce.g); } else s.connect(voce.g);
        s.start(0, Math.random() * Math.max(0, b.duration - 1)); voce.src = s;
      } else if (sintetico){ voce.src = sintetico(x, voce.g); }
      this._rampa(voce.g, volume, sale);
    } catch(e) {
      console.warn('[bard]', chiave, e.message);
      /* registrazione non scaricata (rete?): il suono fatto qui, intanto */
      if (this.strati[posto] === voce && url && sintetico0){ try { voce.src = sintetico0(x, voce.g); voce.chiave = chiave + ':sint'; this._rampa(voce.g, volume, 2.5); return; } catch(e2) {} }
      if (this.strati[posto] === voce) delete this.strati[posto];
    }
  }
  _ferma(posto){ const ora = this.strati[posto]; if (!ora) return; this._rampa(ora.g, 0, 2); const s = ora.src; setTimeout(() => { try { s && s.stop(); } catch(e) {} }, 2200); delete this.strati[posto]; }
  async _colpo(chiave, url, volume = 1, canale = 'effetti', dopo = 0, sintetico, pan = 0, rate = 1, sale = 0){
    const x = this._ctx(); if (!x) return;
    try {
      const g = x.createGain(); g.gain.value = volume;
      if (pan && x.createStereoPanner){ const p = x.createStereoPanner(); p.pan.value = pan; g.connect(p); p.connect(this.canali[canale]); } else g.connect(this.canali[canale]);
      if (url){ const b = await this._carica(chiave, url); const s = x.createBufferSource(); s.buffer = b; s.playbackRate.value = rate;
        if (/^[ve]:/.test(chiave) && b._norm) g.gain.value = volume * b._norm;
        if (sale > 0){ const v = g.gain.value, t0 = x.currentTime + dopo; g.gain.setValueAtTime(0, x.currentTime); g.gain.setValueAtTime(0, t0); g.gain.linearRampToValueAtTime(v, t0 + sale); }
        s.connect(g); s.start(x.currentTime + dopo); }
      else if (sintetico) sintetico(x, g, x.currentTime + dopo);
    } catch(e) { console.warn('[bard] effetto', chiave, e.message); }
  }

  /* ── lo stato ────────────────────────────────────────────────────────────── */
  applica(stato){ this.stato = Object.assign({}, BARD_PRED, stato || {}); this._aggiorna(); }
  suScena(scena){ this.scena = scena; this.vitaAdesso = null; bardProfiloArrivato = () => { this.vitaAdesso = null; this._aggiorna(); }; this._aggiorna(); }
  imposta({qui, muto}){ if (qui != null) this.qui = !!qui; if (muto != null) this.muto = !!muto; this._aggiorna(); }
  _aggiorna(){
    const s = this.stato, on = this.attivo;
    if (on) this._ctx();
    if (!this.ctx) return;
    const dentro = bardInterno(this.scena);
    const amb = s.ambiente !== false;
    this._rampa(this.canali.tempo, on && amb && s.tempo && s.tempo.acceso ? s.tempo.volume * (dentro ? .45 : 1) : 0);
    if (this.filtroTempo){ const t = this.ctx.currentTime; this.filtroTempo.frequency.cancelScheduledValues(t); this.filtroTempo.frequency.setTargetAtTime(dentro ? 700 : 20000, t, .6); }
    this._rampa(this.canali.sottofondo, on && amb ? s.volSottofondo : 0);
    this._rampa(this.canali.musica, on ? s.volMusica * (s.musicaAuto ? BARD_MUSICA_AUTO_VOL : 1) : 0);
    this._rampa(this.canali.effetti, on ? s.volEffetti : 0, .2);
    this._rampa(this.canali.vita, on && amb && s.vita && s.vita.acceso ? (s.vita.volume == null ? .55 : s.vita.volume) : 0);
    /* spento (o non tocca a lui): i loop si fermano dopo la dissolvenza, così non consumano */
    if (!on){ setTimeout(() => { if (!this.attivo){ Object.keys(this.strati).forEach(k => this._ferma(k)); for (const p of this.mp) if (p) p.el.pause(); } }, 1800); return; }
    this._tempo();
    this._vita();
    this._sottofondo();
    this._musica();
  }
  /* il tempo segue le finestre: quello che si vede si sente */
  _tempo(){
    const sc = this.scena || {}, s = this.stato, reg = s.registrazioni || {};
    const acceso = s.tempo && s.tempo.acceso && sc.acceso !== false;
    const m = sc.meteo || 'sereno', k = sc.intensita == null ? .75 : sc.intensita;
    const pioggia = !acceso ? 0 : m === 'pioggia' ? .25 + .75 * k : m === 'temporale' ? Math.max(.8, k) : 0;
    const neve = !acceso ? 0 : m === 'neve' ? .3 + .5 * k : 0;
    /* il vento cresce piano: «Calmo» quasi non si sente, «Forte» si sente bene (4/11: prima era lineare e troppo alto) */
    /* (col temporale la registrazione ha già le sue raffiche: il vento a parte si tiene più basso) */
    const vento = !acceso ? 0 : Math.pow((sc.vento == null ? (BARD_VENTO[m] || .15) : sc.vento) * (m === 'nebbia' ? .6 : 1), 1.7) * .7 * (m === 'temporale' ? .5 : 1);
    const strato = (id, v, sint) => {
      const url = this.sintetico ? null : bardRegistrazione(reg, id);
      return v > .02 ? this._loop('t-' + id, 'tempo', 't:' + id + (url ? '' : ':sint'), url, url ? v * (BARD_GUADAGNO[id] || 1) : v, url ? null : sint, sint) : this._ferma('t-' + id);
    };
    strato(m === 'temporale' ? 'temporale' : 'pioggia', pioggia, sintPioggia);
    this._ferma('t-' + (m === 'temporale' ? 'pioggia' : 'temporale'));
    strato('neve', neve, sintVento);
    strato('vento', vento, sintVento);
    /* col temporale i tuoni si scaricano prima, così arrivano in tempo dopo il lampo */
    if (acceso && m === 'temporale' && !this.sintetico && this.ctx) for (const t of ['tuono1', 'tuono2', 'tuono3']){ const u = bardRegistrazione(reg, t); if (u) this._carica('t:' + t, u).catch(() => {}); }
  }
  /** un lampo (dalle finestre o dal telefono): il tuono arriva dopo, più o meno lontano */
  tuono(ritardo, volume){
    if (!this.attivo || this.stato.ambiente === false || !(this.stato.tempo && this.stato.tempo.acceso)) return;
    const reg = this.stato.registrazioni || {};
    const dopo = ritardo != null ? ritardo : 1 + Math.random() * 1.8;
    /* lontano: più basso e più cupo (i bassi arrivano, gli schiocchi no); vicino: lo schiocco o il rombo */
    const vol = volume != null ? volume : .7 + Math.random() * .3;
    const t = vol < .6 ? 'tuono3' : (dopo < 1.2 && Math.random() < .6 ? 'tuono1' : 'tuono2');
    const url = this.sintetico ? null : bardRegistrazione(reg, t);
    this._colpo('t:' + (url ? t : 'tuono:sint'), url, url ? vol * BARD_GUADAGNO[t] : vol, 'tempo', dopo, url ? null : (x, g, q) => sintTuono(x, g, q, vol < .6));
  }
  /** 8/11 · effetto «raffica di vento» dal telefono: la registrazione se c'è (se no niente: il soffio sintetico basta) */
  raffica(){
    if (!this.attivo || this.stato.ambiente === false || !(this.stato.tempo && this.stato.tempo.acceso)) return;
    const url = this.sintetico ? null : bardRegistrazione(this.stato.registrazioni || {}, 'raffica');
    if (url) this._colpo('t:raffica', url, .8 * BARD_GUADAGNO.raffica, 'tempo');
  }
  /* ── i suoni del paesaggio ───────────────────────────────────────────────── */
  _oraScena(){ const o = (this.scena || {}).ora; return !o || o === 'vera' ? (typeof oraVera === 'function' ? oraVera() : 'giorno') : o; }
  /* le registrazioni di un suono (una o più) */
  _lista(x){ return Array.isArray(x) ? x.filter(Boolean) : x ? [x] : []; }
  /* quale registrazione suona un tappeto adesso: ne cambia ogni pochi minuti (mai la stessa di prima) */
  _scegli(chiave, n, minuti){
    const sc = this.scelte || (this.scelte = {}), ora = Date.now(), c = sc[chiave];
    if (c && c.n === n && ora < c.fino) return c.i;
    let i = Math.floor(Math.random() * n); if (c && n > 1 && i === c.i) i = (i + 1) % n;
    sc[chiave] = {i, n, fino: n > 1 ? ora + (minuti[0] + Math.random() * (minuti[1] - minuti[0])) * 60000 : Infinity};
    return i;
  }
  /* un verso: una registrazione a caso, mai quella dell'ultima volta */
  _aCaso(chiave, n){ const u = this.ultimi || (this.ultimi = {}); let i = Math.floor(Math.random() * n); if (n > 1 && i === u[chiave]) i = (i + 1 + Math.floor(Math.random() * (n - 1))) % n; u[chiave] = i; return i; }
  _vita(){
    const s = this.stato, reg = s.suoniVita || {}, acceso = s.vita && s.vita.acceso;
    const ora = this._oraScena();
    this.vitaAdesso = acceso ? bardVitaAdesso(this.scena, ora) : {};
    for (const v of BARD_VITA){
      if (v.modo !== 'letto') continue;
      const vol = this.vitaAdesso[v.id], urls = this._lista(reg[v.id]);
      if (vol && urls.length){ const i = this._scegli('v-' + v.id, urls.length, [3, 7]); this._loop('v-' + v.id, 'vita', 'v:' + v.id + ':' + i, urls[i], vol); }
      else { this._ferma('v-' + v.id); if (this.scelte) delete this.scelte['v-' + v.id]; }
    }
  }
  /** un verso del paesaggio, adesso (anche per lo stormo che passa nelle finestre) */
  colpoVita(id, volume, variante){
    const v = BARD_VITA_ID[id], urls = this._lista((this.stato.suoniVita || {})[id]);
    if (!this.attivo || this.stato.ambiente === false || !v || !urls.length || !(this.stato.vita && this.stato.vita.acceso)) return false;
    /* 5/12 · i gesti chiedono una registrazione precisa (il boccale posato, non il brindisi): la variante è la riga di
       «varia» (da 0); il file «…-v<k>__» ha k = riga + 1 (vedi bardPromptVita) */
    const nv = (v.varia || []).length || 1;
    const righe = variante == null ? null : [].concat(variante);   /* una riga o più (il boccale posato ha quattro modi) */
    const ok = !righe ? [] : urls.map((u, j) => { const m = /-v(\d+)__/.exec(decodeURIComponent(u)); return m && righe.includes((+m[1] - 1) % nv) ? j : -1; }).filter(j => j >= 0);
    /* fra quelle buone, mai la stessa di fila */
    const prima = (this.ultimaVita || {})[id], buone = ok.length > 1 ? ok.filter(j => j !== prima) : ok;
    const i = buone.length ? buone[Math.floor(Math.random() * buone.length)] : this._aCaso('v:' + id, urls.length);
    (this.ultimaVita = this.ultimaVita || {})[id] = i;
    this._colpo('v:' + id + ':' + i, urls[i], volume != null ? volume : v.vol, 'vita', 0, null, (Math.random() * 2 - 1) * .6, .94 + Math.random() * .12);
    return true;
  }
  _ogniTanto(){
    if (this.ctx && this.qui) this._respiro();   /* anche con i Suoni spenti: il primo suono dopo deve arrivare intero */
    if (!this.attivo || !this.ctx) return;
    /* i suoni del paesaggio: l'ora vera cambia da sola; i colpi arrivano a intervalli casuali */
    { const ora = this._oraScena();
      const scaduto = Object.values(this.scelte || {}).some(c => adessoMs() > c.fino);
      if (!this.vitaAdesso || this.vitaOra !== ora || scaduto){ this.vitaOra = ora; this._vita(); this._sottofondo(); }
      const adesso = Date.now(), prossimi = this.prossimiColpi || (this.prossimiColpi = {});
      for (const v of BARD_VITA){
        if (v.modo !== 'colpo') continue;
        const vol = this.vitaAdesso[v.id];
        if (!vol || !this._lista((this.stato.suoniVita || {})[v.id]).length){ delete prossimi[v.id]; continue; }
        const [a, b] = v.ogni || [60, 180];
        if (!prossimi[v.id]){ prossimi[v.id] = adesso + (a * .3 + Math.random() * (b - a * .3)) * 1000; continue; }
        if (adesso > prossimi[v.id]){ this.colpoVita(v.id, vol * (.7 + .5 * Math.random())); prossimi[v.id] = adesso + (a + Math.random() * (b - a)) * 1000; }
      }
    }
    const sc = this.scena || {}, ora = Date.now(), reg = this.stato.registrazioni || {};
    const vento = sc.vento == null ? (BARD_VENTO[sc.meteo] || 0) : sc.vento;
    /* sul telefono (senza finestre) i tuoni seguono gli stessi lampi delle finestre */
    if (this.tuoniDaSoli && sc.meteo === 'temporale' && sc.acceso !== false){
      const da = this.ultimoControllo || ora; this.ultimoControllo = ora;
      for (const l of bardLampiFra(da, ora, sc.intensita == null ? .75 : sc.intensita)) this.tuono(l.tuono, l.volTuono);
    } else this.ultimoControllo = 0;
    const raffica = this.sintetico ? null : bardRegistrazione(reg, 'raffica');
    if (this.stato.ambiente !== false && this.stato.tempo && this.stato.tempo.acceso && sc.acceso !== false && vento > .6 && raffica){
      if (!this.prossimaRaffica) this.prossimaRaffica = ora + 15e3 + Math.random() * 40e3;
      else if (ora > this.prossimaRaffica){ this._colpo('t:raffica', raffica, (.4 + .4 * Math.random()) * BARD_GUADAGNO.raffica, 'tempo'); this.prossimaRaffica = 0; }
    }
  }
  /* il sottofondo: con più registrazioni ne cambia una ogni 4-8 minuti, con la dissolvenza (13/11) */
  _sottofondo(){
    const so = bardSottofondoAdesso(this.stato, this.scena, this._oraScena());
    if (!this.attivo || !this.ctx) return;
    const urls = so ? this._lista(so.varianti && so.varianti.length ? so.varianti : so.url) : [];
    for (const k of Object.keys(this.scelte || {})) if (k.startsWith('f-') && (!so || k !== 'f-' + so.id)) delete this.scelte[k];
    if (!urls.length){ this._ferma('sottofondo'); return; }
    const i = this._scegli('f-' + so.id, urls.length, [4, 8]);
    this._loop('sottofondo', 'sottofondo', 'f:' + so.id + ':' + i, urls[i], 1);
  }
  /** un effetto a comando: una delle sue registrazioni, mai la stessa due volte di fila */
  effetto({id, url, varianti}){
    const urls = this._lista(varianti && varianti.length ? varianti : url);
    if (!this.attivo || !urls.length) return;
    const i = this._aCaso('e:' + id, urls.length), d = bardDis(this.stato, 'effetti');
    this._ultimoEffetto = Date.now();
    this._colpo('e:' + id + ':' + i, urls[i], 1, 'effetti', Math.max(0, d.ritardo) / 1000, null, 0, .97 + Math.random() * .06, Math.max(0, d.entrata) / 1000);
  }

  /* ── la musica: un brano alla volta, lo stream dal deposito ─────────────── */
  _musica(){
    let m = this.stato.musica;
    if (this.stato.musicaAuto){   /* 5/12: la musica del paesaggio (vedi bardMusicaAuto); si ricontrolla ogni minuto per l'ora che cambia */
      const id = bardMusicaAuto(this.scena, this._oraScena()), v = id && (this.stato.musicheAuto || {})[id];
      m = v ? {acceso: true, brani: [v], i: 0, casuale: false} : null;
      if (!this._tMusAuto) this._tMusAuto = setInterval(() => { if (this.attivo && this.stato.musicaAuto) this._musica(); }, 60000);
    }
    const d = bardDis(this.stato, 'sotto'), sale = Math.max(.05, d.entrata / 1000), scende = Math.max(.05, d.uscita / 1000);
    if (!m || !m.acceso || !m.brani || !m.brani.length){ this._sfumaVia(this.mpOra, scende); this.branoOra = null; return; }
    const x = this._ctx(); if (!x) return;
    const i = Math.max(0, Math.min(m.brani.length - 1, m.i || 0)), b = m.brani[i];
    if (!this.branoOra || this.branoOra.id !== b.id){
      /* 6/12 · come in DMaster: il brano nuovo sale mentre il vecchio scende (dissolvenza incrociata, non un buco) */
      const vecchio = this.mpOra, suonava = this.el && !this.el.paused;
      if (suonava){ this._sfumaVia(vecchio, scende); this.mpOra = 1 - vecchio; }
      const p = this._lettoreMusica(this.mpOra); if (!p) return;
      this.branoOra = {id: b.id, i};
      /* 5/12 · un brano ha più versioni (la taverna tre): ogni volta che riparte se ne prende un'altra, mai la stessa di fila */
      const vv = this._lista(b.varianti).length ? this._lista(b.varianti) : [b.url];
      clearTimeout(p.ferma); p.el.src = vv[this._aCaso('m:' + b.id, vv.length)]; p.el.currentTime = 0;
      p.g.gain.cancelScheduledValues(x.currentTime); p.g.gain.setValueAtTime(0, x.currentTime);
      const parti = () => { if (this.mp[this.mpOra] !== p) return; p.el.play().catch(e => console.warn('[bard] la musica non parte:', e.message)); this._rampa(p.g, 1, sale); };
      if (d.ritardo > 0 && !this.stato.musicaAuto) setTimeout(parti, d.ritardo); else parti();
      this.quandoCambia({musica: {i, id: b.id, titolo: b.titolo}});
      return;
    }
    const p = this.mp[this.mpOra];
    if (p && p.el.paused){ clearTimeout(p.ferma); p.el.play().catch(e => console.warn('[bard] la musica non parte:', e.message)); this._rampa(p.g, 1, sale); }
  }
  _lettoreMusica(k){
    if (this.mp[k]) return this.mp[k];
    const x = this._ctx(); if (!x) return null;
    const el = new Audio(); el.crossOrigin = 'anonymous'; el.preload = 'auto';
    if (this.idUscita && el.setSinkId) el.setSinkId(this.idUscita).catch(() => {});
    const g = x.createGain(); g.gain.value = 0; g.connect(this.canali.musica);
    try { x.createMediaElementSource(el).connect(g); } catch(e) { console.warn('[bard] musica', e); }
    const p = {el, g, ferma: 0};
    el.addEventListener('ended', () => { if (this.mp[this.mpOra] === p) this._avanti(); });
    el.addEventListener('error', () => { if (this.mp[this.mpOra] === p && el.src) setTimeout(() => this._avanti(), 1500); });
    return this.mp[k] = p;
  }
  /* un lettore che scende a zero e poi si ferma (non consuma) */
  _sfumaVia(k, sec){
    const p = this.mp[k]; if (!p || p.el.paused) return;
    this._rampa(p.g, 0, sec); clearTimeout(p.ferma);
    p.ferma = setTimeout(() => { try { p.el.pause(); } catch(e) {} }, sec * 1000 + 150);
  }
  _avanti(){
    if (this.stato.musicaAuto){ this.branoOra = null; this._musica(); return; }   /* la musica del paesaggio: ricomincia */
    const m = this.stato.musica; if (!m || !m.brani || !m.brani.length) return;
    const n = m.brani.length, ora = this.branoOra ? this.branoOra.i : -1;
    m.i = m.casuale && n > 1 ? (ora + 1 + Math.floor(Math.random() * (n - 1))) % n : (ora + 1) % n;
    this.branoOra = null; this._musica();
  }
}

/* ── i suoni fatti qui, se la registrazione non c'è ancora ───────────────── */
function rumoreBianco(x, sec = 3){
  const b = x.createBuffer(1, x.sampleRate * sec, x.sampleRate), d = b.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  return b;
}
/* ⚠ 4/11: la pioggia fatta qui era rumore bianco filtrato: un soffio continuo che si scambiava per vento
   (Maurizio: «il rumore del vento anche al minimo è troppo forte»). Ora: tante gocce che cadono a caso, ognuna
   un piccolo «tic» smorzato con la sua nota, sopra un fruscio basso e morbido; e molto più piano */
function pioggiaGocce(x, sec = 8){
  const n = x.sampleRate * sec, b = x.createBuffer(2, n, x.sampleRate);
  for (let ch = 0; ch < 2; ch++){
    const d = b.getChannelData(ch);
    let v = 0, w = 0;
    for (let i = 0; i < n; i++){ v = v * .985 + (Math.random() * 2 - 1) * .02; w = w * .6 + v * .4; d[i] = (v - w) * 1.6; }   /* fruscio rosa-marrone, senza i bassi */
    const gocce = Math.round(sec * 900);
    for (let k = 0; k < gocce; k++){
      const i0 = Math.floor(Math.random() * n), amp = Math.pow(Math.random(), 3) * .5, f = 1500 + Math.random() * 5000, dec = .0006 + Math.random() * .0025;
      const len = Math.floor(dec * 5 * x.sampleRate), om = 2 * Math.PI * f / x.sampleRate;
      for (let j = 0; j < len; j++){ const ii = (i0 + j) % n; d[ii] += Math.sin(om * j) * amp * Math.exp(-j / (dec * x.sampleRate)); }
    }
    for (let i = 0; i < 2000; i++){ const k = i / 2000, j = n - 2000 + i; d[j] = d[j] * (1 - k) + d[i] * k; }
  }
  return b;
}
function sintPioggia(x, uscita){
  const s = x.createBufferSource(); s.buffer = pioggiaGocce(x); s.loop = true;
  const lp = x.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 6500;
  const g = x.createGain(); g.gain.value = .22;
  s.connect(lp); lp.connect(g); g.connect(uscita); s.start(0, Math.random() * 7); return s;
}
/* rumore «marrone» (ogni campione parte dal precedente): il soffio cupo dell'aria, non il fruscio di una radio */
function rumoreMarrone(x, sec = 6){
  const b = x.createBuffer(1, x.sampleRate * sec, x.sampleRate), d = b.getChannelData(0);
  let v = 0;
  for (let i = 0; i < d.length; i++){ v = (v + (Math.random() * 2 - 1) * .02) * .998; d[i] = v * 3.2; }
  /* il giro si chiude senza scatto: le ultime 2000 si sfumano nelle prime */
  for (let i = 0; i < 2000; i++){ const k = i / 2000, j = d.length - 2000 + i; d[j] = d[j] * (1 - k) + d[i] * k; }
  return b;
}
/* ⚠ 4/11 · IL VENTO (Maurizio: «anche al minimo è troppo forte e comunque poco realistico»). Prima: rumore bianco
   filtrato con un'onda lenta sempre uguale — un fruscio. Ora: un soffio cupo (rumore marrone) che sale e scende a
   raffiche irregolari, e solo nelle raffiche più forti un ululato leggero che cambia nota; molto più basso. */
function sintVento(x, uscita){
  const s = x.createBufferSource(); s.buffer = rumoreMarrone(x); s.loop = true;
  const lp = x.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 380; lp.Q.value = .5;
  const corpo = x.createGain(); corpo.gain.value = .25;
  const bp = x.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 520; bp.Q.value = 7;
  const ulu = x.createGain(); ulu.gain.value = 0;
  s.connect(lp); lp.connect(corpo); corpo.connect(uscita);
  s.connect(bp); bp.connect(ulu); ulu.connect(uscita);
  s.start(0, Math.random() * 5);
  /* le raffiche: ogni 1,5-5 s un nuovo «quanto soffia», raggiunto piano; ogni tanto una raffica vera */
  let raffica = .4;
  const giro = () => {
    const t = x.currentTime, r = Math.random();
    raffica = Math.max(.12, Math.min(1, raffica * .55 + (r < .12 ? .85 + Math.random() * .15 : Math.random() * .6) * .45 + .1));
    const dur = 1.5 + Math.random() * 3.5, tc = dur / 3;
    corpo.gain.setTargetAtTime(.1 + .3 * raffica, t, tc);
    lp.frequency.setTargetAtTime(220 + 420 * raffica, t, tc);
    ulu.gain.setTargetAtTime(raffica > .7 ? (raffica - .7) * .35 : 0, t, tc);
    bp.frequency.setTargetAtTime(380 + 520 * raffica + Math.random() * 120, t, tc * 1.4);
    voce.prossimo = setTimeout(giro, dur * 1000);
  };
  const voce = {prossimo: 0, stop(t){ clearTimeout(voce.prossimo); try { s.stop(t); } catch(e) {} }};
  giro();
  return voce;
}
function sintTuono(x, uscita, quando, lontano = false){
  const s = x.createBufferSource(); s.buffer = rumoreBianco(x, 7);
  const lp = x.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = lontano ? 90 : 170;
  const g = x.createGain(), dur = lontano ? 6.5 : 4.5;
  /* vicino: lo schiocco e poi il rotolare; lontano: solo un brontolio che sale piano */
  g.gain.setValueAtTime(0, quando); g.gain.linearRampToValueAtTime(lontano ? .7 : 1.4, quando + (lontano ? .9 : .08));
  g.gain.exponentialRampToValueAtTime(lontano ? .35 : .4, quando + (lontano ? 2.2 : .9)); g.gain.exponentialRampToValueAtTime(.001, quando + dur);
  s.connect(lp); lp.connect(g); g.connect(uscita); s.start(quando); s.stop(quando + dur + .5);
}

/* ── la libreria di Bard nel deposito della stanza: tutto nel nome del file ──
   bard-<tipo>__<id>__<titolo>.<est>    tipo (accanto ai paesaggi, nella cartella della libreria): tempo | sottofondo | musica | effetto
   per il tempo l'id è quello della registrazione (pioggia, temporale, vento, neve, tuono1-3, raffica) */
const BARD_TIPI = ['tempo', 'sottofondo', 'musica', 'effetto', 'vita'];
const BARD_TEMPO = {pioggia:'Pioggia', temporale:'Temporale', vento:'Vento', neve:'Neve', tuono1:'Tuono 1', tuono2:'Tuono 2', tuono3:'Tuono 3', raffica:'Raffica'};
const BARD_NOME = /^bard-(tempo|sottofondo|musica|effetto|vita)__([a-z0-9-]+)__([a-z0-9-]*)\.(mp3|m4a|aac|ogg|oga|webm|wav|flac)$/;
function bardSlug(t, max = 60){ return String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, max).replace(/-+$/, ''); }
function bardNomeFile(tipo, id, titolo, est = 'mp3'){ return `bard-${tipo}__${bardSlug(id, 40) || Date.now().toString(36)}__${bardSlug(titolo)}.${est}`; }
function bardDaNome(nome){
  const m = String(nome).match(BARD_NOME); if (!m) return null;
  const [, tipo, id, s] = m;
  /* 13/11: più registrazioni dello stesso suono: «<id>-v1», «<id>-v2»… (base = l'id del suono) */
  const mv = id.match(/^(.+)-v(\d+)$/), base = mv ? mv[1] : id, k = mv ? +mv[2] : 1;
  const titolo = tipo === 'tempo' && BARD_TEMPO[base] ? BARD_TEMPO[base] : tipo === 'vita' && BARD_VITA_ID[base] ? BARD_VITA_ID[base].nome : (s.replace(/-/g, ' ').replace(/^./, c => c.toUpperCase()) || 'Senza nome');
  return {tipo, id, base, k, titolo, file: nome};
}
const BARD_MIME = {mp3:'audio/mpeg', m4a:'audio/mp4', aac:'audio/aac', ogg:'audio/ogg', oga:'audio/ogg', webm:'audio/webm', wav:'audio/wav', flac:'audio/flac'};

if (typeof module !== 'undefined') module.exports = {LettoreBard, BARD_PRED, BARD_TEMPO, BARD_VITA, bardVitaAdesso, bardPromptVita, bardParole, bardNomeFile, bardDaNome, bardSlug, BARD_MIME};
