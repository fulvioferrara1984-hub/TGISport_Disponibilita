# Ore prima e dopo dalla piattaforma

Data: 2026-12-02. Modifica media: descrizione completa.

## Perché

Nella piattaforma TGI Sport le ore prima e dopo il KO si impostano su ogni competizione (Settings → Competitions) e, se serve, sul singolo evento (Hours before KO / Hours after KO). Disponibilità Ops ha le sue ore per competizione in Impostazioni → Competizioni e sport, da cui calcola il ritrovo (KO meno le ore prima) e la fine turno (KO più le ore dopo). Oggi i due valori vivono separati e vanno tenuti allineati a mano.

Fulvio vuole che la fonte sia la piattaforma: le ore impostate lì arrivano da sole sulle partite di Disponibilità, e i supervisori possono cambiarle sulla singola partita.

## Obiettivi

- Ogni partita creata o collegata dal giro delle partite remote prende le ore del suo evento nella piattaforma: quelle dell'evento se impostate, altrimenti quelle della sua competizione nella piattaforma.
- Il ritrovo e la fine turno di quella partita si calcolano da quelle ore.
- Override del supervisore sulla singola partita: ritrovo e fine scritti a mano nella finestra della partita, come oggi. Vincono sempre; cancellandoli la partita torna alle ore della piattaforma.
- Se le ore cambiano nella piattaforma, il giro successivo aggiorna le partite collegate da oggi in poi. Se ritrovo o fine che vede l'operatore cambiano davvero, una partita già inviata torna «da rimandare», come oggi per un cambio di KO.

## Non obiettivi

- Le ore per competizione di Disponibilità (Impostazioni) restano: valgono per le partite non collegate alla piattaforma (create a mano, importate dal file della stagione) e quando la piattaforma non ha ore.
- Turni Remote TL e Remote Support: invariati.
- Nessun cambio a regole di Firebase, script, ponte, backup e ripristino.
- Nessun cambio ai compensi: dalle partite del 1° dicembre 2026 il notturno conta sull'orario della partita (spec `2026-12-02-notturno-orario-partita-design.md`), quindi le ore di ritrovo non muovono più il gettone, e il giro tocca solo partite da oggi in poi.

## Anti-obiettivi

- Un'ondata di convocazioni «da rimandare» al primo giro della nuova versione.
- Un ritrovo scritto a mano da un supervisore sovrascritto dal giro.
- Una partita il cui ritrovo cambia senza che l'operatore lo sappia: se cambia ciò che ha già ricevuto, la convocazione torna da rimandare.

## Approcci considerati

1. **Ore sulla partita (scelto da Fulvio).** Il giro scrive sulla partita le ore prese dalla piattaforma; il calcolo di ritrovo e fine le usa dopo i valori scritti a mano e prima di quelle della competizione. L'override resta il campo a mano di oggi; un cambio di KO sposta ritrovo e fine da solo; la finestra può dire da dove vengono le ore. Costo: si tocca il calcolo centrale (`regole.js`), da provare bene.
2. **Ritrovo scritto dal giro.** Il giro scrive ritrovo e fine nei campi «a mano» e ricorda cosa ha scritto, per riconoscere l'override. Non tocca il calcolo, ma confonde l'override vero con il valore del giro e obbliga il giro a ricalcolare il ritrovo a ogni cambio di KO. Scartato.
3. **Lettura dalla piattaforma a ogni apertura.** Costa letture (piano Spark) e gli operatori non leggono le regole: ritrovo e fine devono restare già calcolati sulla partita. Scartato.

Fulvio ha scelto anche dove si fa l'override: sulla singola partita, non sulla competizione.

## Come funziona

### Le ore della partita

Due campi nuovi sulla partita (collezione `eventi`, tipo `partita`): `primaPiattaforma` e `dopoPiattaforma`, numeri in ore oppure `null`.

- **Assenti:** partita mai toccata dal giro dopo questa versione (vecchia, creata a mano, importata).
- **`null`:** la piattaforma non ha un valore per quell'evento; vale l'ora della competizione di Disponibilità.
- **Numero:** l'ora della piattaforma.

Il valore per un evento si sceglie così, separatamente per prima e dopo:

1. il valore dell'evento della piattaforma (`orePrima` / `oreDopo` del documento in `progetti`), se è un numero;
2. altrimenti quello della sua competizione nella piattaforma (`orePrima` / `oreDopo` in `configurazione/eventi`, competizione cercata per nome dell'evento come fa già `nomeCompetizione`);
3. altrimenti `null`.

Un valore sopra 12 diventa 12: Disponibilità non accetta più di 12 ore né per il ritrovo (oltre si confonde con il giorno prima) né per la fine.

Il giro scrive sempre tutti e due i campi, anche quando valgono `null`: così una partita toccata dal giro dopo il rilascio non si confonde con una vecchia (campo assente). I due campi vanno anche in `pulisciEvento` (`dati-firebase.js`), che altrimenti li toglierebbe alla creazione.

### Il calcolo di ritrovo e fine

In `regole.js`, `convocazione(e, regole)` e `fine(e, regole)` per una partita (non per i turni) usano, in quest'ordine:

1. il valore scritto a mano (`convocazione` / `fine`), come oggi;
2. KO meno `primaPiattaforma` / KO più `dopoPiattaforma`, se è un numero;
3. le ore della competizione di Disponibilità, poi quelle generali, come oggi.

Tutto il resto (convocazioni, calendario, agenda, avvisi di sovrapposizione, ricalcolo all'invio, ricalcolo quando cambiano le regole) passa già da queste due funzioni e segue da solo.

### Il giro

- **Partita nuova** (`partitaDa`): riceve `primaPiattaforma` e `dopoPiattaforma` dall'evento, prima di calcolare `convocazioneCalcolata` e `fineCalcolata`.
- **Partita collegata** (`allineamento`, usato anche dal collegamento a mano): se le ore della piattaforma sono diverse da quelle salvate sulla partita, le scrive e lo dice nella nota della partita, nello stile di oggi (es. «Dalla piattaforma: ore prima 4 → 3»; da `null` o da assente si scrive solo il valore nuovo). Il ricalcolo dell'invio decide se la convocazione torna da rimandare: succede solo se cambia il ritrovo o la fine che l'operatore vede, quindi mai con un ritrovo scritto a mano.
- **Ripristino** di una partita annullata dal giro: come oggi, con i campi dell'allineamento.
- **Scollega**: la partita tiene le ore della piattaforma che aveva (ritrovo e fine non cambiano sotto gli occhi dell'operatore); da lì in poi il giro non la aggiorna più.
- La lettura delle competizioni della piattaforma (`leggiCompetizioniPiattaforma`) porta anche `orePrima` e `oreDopo` (numero o `null`). Nessuna lettura in più.
- La scrittura in transazione (`aggiornaDallaPiattaforma`) non scrive se nel frattempo sono cambiati anche ritrovo e fine scritti a mano (`convocazione`, `fine` in `atteso`): un supervisore che scrive l'override mentre gira il giro vince.

### Il passaggio alla nuova versione

Al primo giro della nuova versione le partite già inviate non devono tornare tutte da rimandare. Regola:

- **Partita già collegata, già inviata e senza i campi** (`primaPiattaforma` assente): nell'allineamento il giro non le aggiunge le ore della piattaforma; tiene ritrovo e fine che ha. Le altre differenze (KO, data, squadre, round) si allineano come oggi. Dopo il rilascio ogni partita collegata ha i campi, quindi questa condizione riguarda solo le partite collegate prima del rilascio.
- **Eccezione decisa da Fulvio:** le partite già inviate degli eventi delle competizioni della piattaforma **BEACH ELITE**, **WOMEN CLUB WORLD CHAMP** e **MEN CLUB WORLD CHAMP** (nome della competizione dell'evento, confrontato normalizzato) prendono le ore della piattaforma anche loro; tornano da rimandare solo quelle in cui ritrovo o fine cambiano davvero.
- **Partita non ancora inviata senza i campi:** prende le ore della piattaforma al primo giro.
- **Partita che lo stesso giro rimette da rimandare per un altro motivo** (es. cambio di KO): prende le ore della piattaforma nello stesso passaggio, perché «Invia convocazioni» fa un solo giro e poi invia subito.
- **Collegamento nuovo dopo il rilascio** (dal giro o con «Collega a…»), anche di una partita creata a mano e già inviata: prende sempre le ore della piattaforma, e torna da rimandare se ritrovo o fine cambiano, come oggi per un KO diverso al collegamento.

Le partite collegate prima del rilascio finiscono entro la finestra del giro (35 giorni): dopo, la regola e l'elenco delle tre competizioni non hanno più effetto e si possono togliere con una versione successiva.

### La finestra della partita

Il ritrovo e la fine automatici mostrati accanto ai campi («(automatico 16:30)», «(automatica 22:45)») usano anche le ore della piattaforma della partita. Quando vengono da lì lo dicono, ad esempio «(automatico 16:30, ore dalla piattaforma)». I testi di Disponibilità restano in italiano.

### La piattaforma

Solo testo: in Settings → Competitions la spiegazione «Hours before and after set the calendar block around the kick-off» aggiunge che le stesse ore danno ritrovo e fine turno degli operatori in Disponibilità Ops, che i supervisori possono cambiare sulla singola partita. In inglese britannico, PR a parte nella piattaforma.

## Dove

- `app/regole.js`: `convocazione`, `fine` (ed eventuale funzione che dice da dove vengono le ore, per la finestra).
- `app/partite-piattaforma.js`: valore delle ore per evento, `partitaDa`, `allineamento`, `atteso`, regola del passaggio, elenco delle tre competizioni.
- `app/partite-piattaforma-admin.js`: passa le competizioni della piattaforma dove servono.
- `app/dati-firebase.js`: `leggiCompetizioniPiattaforma` con le ore; `aggiornaDallaPiattaforma` con `convocazione` e `fine` nel confronto; `pulisciEvento` con i due campi.
- `app/convocazioni.js`: `ritrovoAuto` con le ore della partita e la scritta «ore dalla piattaforma».
- Prove con `node --test`: `test/partite-piattaforma.test.js`, prove delle regole, versione nelle pagine (`test/ritrovo-pagine.test.js`).
- `README.md`: partite remote dalla piattaforma e ritrovo.
- Versione dei file `?v=47` su `index.html` e `admin.html`.
- Piattaforma (`UnionePiattaforme`): testo di `src/impostazioni/Competizioni.tsx`.

## Pubblicazione

1. Disponibilità v47 (unione su main, GitHub Pages).
2. I supervisori ricaricano la dashboard; il primo giro fa il passaggio. Una scheda rimasta alla v46 calcolerebbe il ritrovo senza le ore della piattaforma: basta l'avviso «È uscita una nuova versione del sito» che c'è già, più il passo di ricaricare. Nessun controllo in più nel giro (scelta di Claude: il rischio dura solo fino al ricaricamento).
3. Sito della piattaforma con il testo nuovo (indipendente, può anche venire prima).

Regole, script e ponte non cambiano.

## Scelte di Claude (da controllare)

- Tetto di 12 ore per prima e dopo.
- Scollega: la partita tiene le ore che aveva.
- Collegamento nuovo dopo il rilascio: prende sempre le ore, anche se la partita era già inviata.
- Partita rimessa da rimandare dal giro per un altro motivo: prende le ore nello stesso passaggio.
- Nessun controllo contro le dashboard rimaste alla v46: basta l'avviso di nuova versione.
- Testo nella piattaforma in Settings → Competitions.

## Lasciato a chi costruisce

- Nomi esatti delle funzioni di supporto e della costante con le tre competizioni.
- Arrotondamento al minuto di ritrovo e fine calcolati da ore con decimali.
- Forma esatta delle note nella storia della partita, nello stile di quelle che ci sono.
- Testo esatto della spiegazione nella piattaforma.
