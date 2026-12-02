# Ore prima e dopo dalla piattaforma: piano

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** le partite create o collegate dal giro prendono le ore prima e dopo della piattaforma; ritrovo e fine si calcolano da quelle, con l'override a mano del supervisore che vince sempre.

**Architecture:** due campi nuovi sulla partita (`primaPiattaforma`, `dopoPiattaforma`) scritti dal giro (`app/partite-piattaforma.js`) e letti dal calcolo centrale (`app/regole.js`: `convocazione`, `fine`). La dashboard legge le ore delle competizioni della piattaforma insieme ai nomi (nessuna lettura in più) e la finestra della partita dice da dove vengono le ore. Nella piattaforma cambia solo un testo.

**Tech Stack:** JavaScript senza build (GitHub Pages), prove con `node --test`; piattaforma React + TS (Vite, Vitest) solo per il testo.

**Spec:** `docs/superpowers/specs/2026-12-02-ore-dalla-piattaforma-design.md` (approvata da Fulvio il 2026-12-02, commit 81548d3).

## Global Constraints

- Worktree: `/Users/fulvioisg/Documents/Claude/Code/DisponibilitàOps/.claude/worktrees/ore-piattaforma`, ramo `ore-piattaforma`. Task 5 in un worktree nuovo di UnionePiattaforme.
- Prove: `node --test test/*.test.js` dalla radice del worktree. `test/importazione.test.js` legge la piattaforma da `.claude/worktrees/UnionePiattaforme` della cartella principale: se dal worktree fallisce solo per il percorso, si lancia dalla cartella principale dopo l'unione (come per la fase 5).
- Testi di Disponibilità in italiano; testo della piattaforma in inglese britannico; codice, commenti e commit in italiano.
- Commit con la riga finale `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- Ore della piattaforma: numero ≥ 0, sopra 12 diventa 12; qualsiasi altro valore → `null`.
- Ordine di ritrovo e fine per una partita (non per i turni Remote TL / Remote Support): valore a mano → ore della piattaforma sulla partita → ore della competizione di Disponibilità → ore generali.
- Competizioni della piattaforma rimandate al passaggio, esatte: `BEACH ELITE`, `WOMEN CLUB WORLD CHAMP`, `MEN CLUB WORLD CHAMP` (confronto normalizzato con `DO.building.normalizza`).
- Regole di Firebase, script (`backend/`), ponte, backup e ripristino: non si toccano.
- Niente push, merge o pubblicazione senza l'OK di Fulvio.

## Review Focus

1. Ritrovo con le ore della piattaforma che passa la mezzanotte (KO 01:00, prima 4 → ritrovo 21:00 del giorno prima): giorno del ritrovo, intervallo e avvisi di sovrapposizione come per le ore di Disponibilità. Prova nel Task 1.
2. Ore con decimali non da un quarto d'ora (2.1 h): ritrovo arrotondato al minuto, mai «18:39.0000001». Prova nel Task 1.
3. Partita inviata con ritrovo scritto a mano e ore della piattaforma cambiate: i campi si aggiornano ma la convocazione non torna da rimandare. Prova nel Task 2.
4. Partita bloccata dal passaggio (inviata, collegata prima, senza campi) con KO cambiato nello stesso giro: torna da rimandare con le ore della piattaforma. Prova nel Task 2.
5. Competizione e evento della piattaforma senza ore: campi `null`, valgono le ore di Disponibilità, e una partita non inviata senza campi li riceve `null` (una volta) senza che cambi il ritrovo. Prova nel Task 2.

---

### Task 1: Calcolo di ritrovo e fine con le ore della piattaforma

**Files:**
- Modify: `app/regole.js` (`convocazione`, `fine`, `notaRitrovo`; nuova `notaFine`; export in `DO.regole`)
- Test: `test/regole.test.js`

**Interfaces:**
- Produces: `R.convocazione(e, regole)` e `R.fine(e, regole)` che leggono `e.primaPiattaforma` / `e.dopoPiattaforma` (numero o `null`/assente) per le partite; `R.notaRitrovo(orario, auto, manuale, piattaforma = false)`; `R.notaFine(auto, piattaforma = false) → string`.

- [ ] **Step 1: Scrivi le prove che falliscono** in `test/regole.test.js`, con `REGOLE` che ha `Serie A` a `prima: 4, dopo: 2`:

```js
test('ore della piattaforma: ritrovo e fine dalla partita, prima di quelle della competizione', () => {
  const p = { tipo: 'partita', competizione: 'Serie A', data: '2026-12-20', orario: '20:45', convocazione: '', fine: '' };
  assert.equal(R.convocazione(Object.assign({}, p, { primaPiattaforma: 3, dopoPiattaforma: 2.5 }), REGOLE), '17:45');
  assert.equal(R.fine(Object.assign({}, p, { primaPiattaforma: 3, dopoPiattaforma: 2.5 }), REGOLE), '23:15');
  // null o assente: ore della competizione
  assert.equal(R.convocazione(Object.assign({}, p, { primaPiattaforma: null, dopoPiattaforma: null }), REGOLE), '16:45');
  assert.equal(R.fine(p, REGOLE), '22:45');
  // a mano vince sempre
  assert.equal(R.convocazione(Object.assign({}, p, { primaPiattaforma: 3, convocazione: '15:00' }), REGOLE), '15:00');
  assert.equal(R.fine(Object.assign({}, p, { dopoPiattaforma: 2.5, fine: '23:59' }), REGOLE), '23:59');
});

test('ore della piattaforma: mezzanotte e decimali', () => {
  const p = { tipo: 'partita', competizione: 'Serie A', data: '2026-12-20', orario: '01:00', convocazione: '', fine: '', primaPiattaforma: 4, dopoPiattaforma: 2 };
  assert.equal(R.convocazione(p, REGOLE), '21:00');
  assert.equal(R.intervallo(p, REGOLE).inizio, 21 * 60 - 1440);
  assert.equal(R.convocazione(Object.assign({}, p, { orario: '20:45', primaPiattaforma: 2.1 }), REGOLE), '18:39');
});

test('ore della piattaforma: i turni remoti le ignorano', () => {
  const t = { tipo: 'turno-tl', data: '2026-12-20', orario: '', convocazione: '10:00', fine: '', primaPiattaforma: 1, dopoPiattaforma: 1 };
  assert.equal(R.fine(t, REGOLE), R.fine(Object.assign({}, t, { primaPiattaforma: undefined, dopoPiattaforma: undefined }), REGOLE));
});

test('notaRitrovo e notaFine dicono se le ore vengono dalla piattaforma', () => {
  assert.equal(R.notaRitrovo('20:45', '17:45', '', true), '(automatico 17:45, ore dalla piattaforma)');
  assert.equal(R.notaRitrovo('02:00', '22:00', '', true), '(automatico 22:00 del giorno prima, ore dalla piattaforma)');
  assert.equal(R.notaRitrovo('20:45', '16:45', ''), '(automatico 16:45)');
  assert.equal(R.notaFine('23:15', true), '(automatica 23:15, ore dalla piattaforma)');
  assert.equal(R.notaFine('22:45'), '(automatica 22:45)');
  assert.equal(R.notaFine(''), '');
});
```

Il tipo del turno usato nella terza prova deve essere uno di quelli per cui `DO.turnoRemoto` è vero: controlla in `app/comune.js` il valore esatto e usalo.

- [ ] **Step 2: Lancia le prove e guardale fallire**

Run: `node --test test/regole.test.js`
Expected: FAIL sulle quattro prove nuove (ritrovo 16:45 invece di 17:45; `R.notaFine is not a function`).

- [ ] **Step 3: Implementa in `app/regole.js`**
  - `convocazione`: per le partite (non `DO.turnoRemoto(e.tipo)`), se `ore(e.primaPiattaforma) !== null` il ritrovo è `hhmm(Math.round(m - e.primaPiattaforma * 60))`; altrimenti il percorso di oggi.
  - `fine`: lo stesso con `dopoPiattaforma` e `+`.
  - `notaRitrovo(orario, auto, manuale, piattaforma = false)`: dentro la parentesi, dopo l'orario e l'eventuale « del giorno prima», aggiunge «, ore dalla piattaforma» se `piattaforma`.
  - `notaFine(auto, piattaforma = false)`: `''` senza `auto`, altrimenti `'(automatica ' + auto + (piattaforma ? ', ore dalla piattaforma' : '') + ')'`.
  - Commenti di `convocazione` e `fine` aggiornati con il nuovo ordine; `notaFine` nell'export.

- [ ] **Step 4: Lancia le prove e guardale passare**

Run: `node --test test/regole.test.js`
Expected: PASS, nessuna prova vecchia rotta.

- [ ] **Step 5: Commit**

```bash
git add app/regole.js test/regole.test.js
git commit -m "Ore dalla piattaforma: ritrovo e fine dalla partita prima delle ore della competizione"
```

---

### Task 2: Il giro scrive e aggiorna le ore della piattaforma

**Files:**
- Modify: `app/partite-piattaforma.js`
- Test: `test/partite-piattaforma.test.js`

**Interfaces:**
- Consumes: Task 1 (`R.convocazione`, `R.fine`, `R.ricalcoloInvio` leggono i campi della partita).
- Produces:
  - `P.orePiattaforma(evento, competizioniPiattaforma) → { prima: number|null, dopo: number|null }`: valore dell'evento (`orePrima`/`oreDopo`), altrimenti quello della competizione della piattaforma con lo stesso nome normalizzato (come in `nomeCompetizione`), altrimenti `null`; sopra 12 → 12.
  - `P.partitaDa(evento, nome, regole, ore = { prima: null, dopo: null })`: la partita ha sempre `primaPiattaforma` e `dopoPiattaforma` (anche `null`), messi prima di calcolare `convocazioneCalcolata` e `fineCalcolata`.
  - `P.allineamento(partita, evento, regole, oggi, opz)` con `opz = { ore, collegamento }`: senza `opz.ore` le ore non si guardano (come oggi).
  - `P.collegamento(partita, evento, regole, oggi, ore)`: chiama `allineamento` con `{ ore, collegamento: true }`.
  - `P.atteso(p)` porta anche `convocazione: p.convocazione || ''` e `fine: p.fine || ''`.
  - `P.giro(...)` calcola `P.orePiattaforma(e, competizioniPiattaforma)` per ogni evento e lo passa a `partitaDa`, `collegamento`, `allineamento` (allineamento e ripristino).

Regole di `allineamento` per le ore (dalla spec, «Il giro» e «Il passaggio alla nuova versione»):
- Differenza: `partita.primaPiattaforma !== ore.prima || partita.dopoPiattaforma !== ore.dopo` (un campo assente è diverso anche da `null`).
- Bloccata: `!opz.collegamento && partita.inviata && partita.primaPiattaforma === undefined` e competizione dell'evento non tra le tre del passaggio.
- Non bloccata con differenza: i due campi entrano nei `campi` e nella nota.
- Bloccata con differenza: le ore entrano solo se le altre differenze (KO, data, squadre, round) la rimettono già da rimandare; in quel caso si ricalcola `R.ricalcoloInvio` con le ore dentro.
- Nessuna differenza da scrivere → `null` come oggi.
- Nota: dopo KO, data, squadre e round, `cambio('ore prima', vecchio, nuovo)` e `cambio('ore dopo', …)`, solo per il campo cambiato; numero con la virgola (`2,5`), `null` come `Disponibilità`, vecchio assente come `''`. Esempi: «ore prima 4 → 3», «ore prima 3», «ore dopo Disponibilità».

- [ ] **Step 1: Prepara le prove.** Nelle fixture `pa` del file metti `primaPiattaforma: null, dopoPiattaforma: null` (una partita «dopo il rilascio»): le prove di oggi devono continuare a passare senza azioni in più. Le partite «di prima del rilascio» nelle prove nuove si fanno togliendo i due campi.

- [ ] **Step 2: Scrivi le prove che falliscono** (nomi e asserzioni; `COMP = [{ nome: 'SERIE A', nomeDisponibilita: '', orePrima: 3, oreDopo: 2.5 }]`):

```js
test('orePiattaforma: evento, poi competizione, poi null; tetto 12', () => {
  assert.deepEqual(P.orePiattaforma(ev({ orePrima: 5, oreDopo: null }), COMP), { prima: 5, dopo: 2.5 });
  assert.deepEqual(P.orePiattaforma(ev(), COMP), { prima: 3, dopo: 2.5 });
  assert.deepEqual(P.orePiattaforma(ev(), []), { prima: null, dopo: null });
  assert.deepEqual(P.orePiattaforma(ev({ orePrima: 20, oreDopo: '4' }), []), { prima: 12, dopo: null });
});

test('partitaDa: ore della piattaforma sulla partita e nel ritrovo calcolato', () => {
  const p = P.partitaDa(ev(), 'Serie A', REGOLE, { prima: 3, dopo: 2.5 });
  assert.deepEqual([p.primaPiattaforma, p.dopoPiattaforma, p.convocazioneCalcolata, p.fineCalcolata], [3, 2.5, '17:45', '23:15']);
  const n = P.partitaDa(ev(), 'Serie A', REGOLE);
  assert.deepEqual([n.primaPiattaforma, n.dopoPiattaforma, n.convocazioneCalcolata], [null, null, '16:45']);
});

test('allineamento: ore cambiate su partita inviata → da rimandare con la nota', () => {
  const a = P.allineamento(pa({ inviata: true, stato: 'confermato', primaPiattaforma: 4, dopoPiattaforma: 2 }), ev(), REGOLE, OGGI, { ore: { prima: 3, dopo: 2 } });
  assert.equal(a.campi.primaPiattaforma, 3);
  assert.equal(a.campi.convocazioneCalcolata, '17:45');
  assert.equal(a.rimanda, true);
  assert.match(a.nota, /ore prima 4 → 3: convocazione da rimandare$/);
});

test('allineamento: ore cambiate con ritrovo e fine a mano → campi aggiornati, niente da rimandare', () => {
  const a = P.allineamento(pa({ inviata: true, stato: 'confermato', convocazione: '15:00', fine: '23:00', primaPiattaforma: 4, dopoPiattaforma: 2 }), ev(), REGOLE, OGGI, { ore: { prima: 3, dopo: 1 } });
  assert.deepEqual([a.campi.primaPiattaforma, a.campi.dopoPiattaforma, a.rimanda], [3, 1, false]);
});

test('passaggio: inviata senza campi resta com\'è; non inviata li riceve', () => {
  const vecchia = pa({ inviata: true, stato: 'confermato' }); delete vecchia.primaPiattaforma; delete vecchia.dopoPiattaforma;
  assert.equal(P.allineamento(vecchia, ev(), REGOLE, OGGI, { ore: { prima: 3, dopo: 2.5 } }), null);
  const libera = pa(); delete libera.primaPiattaforma; delete libera.dopoPiattaforma;
  const a = P.allineamento(libera, ev(), REGOLE, OGGI, { ore: { prima: null, dopo: null } });
  assert.deepEqual([a.campi.primaPiattaforma, a.campi.dopoPiattaforma, a.rimanda], [null, null, false]);
  assert.equal(a.campi.convocazioneCalcolata, '16:45');
});

test('passaggio: le tre competizioni rimandate prendono le ore anche se inviate', () => {
  for (const nome of ['BEACH ELITE', 'Women Club World Champ', 'MEN CLUB WORLD CHAMP']) {
    const p = pa({ inviata: true, stato: 'confermato' }); delete p.primaPiattaforma; delete p.dopoPiattaforma;
    const a = P.allineamento(p, ev({ competizione: nome }), REGOLE, OGGI, { ore: { prima: 3, dopo: 2.5 } });
    assert.equal(a.rimanda, true, nome);
    assert.equal(a.campi.primaPiattaforma, 3, nome);
  }
});

test('passaggio: bloccata con KO cambiato prende le ore nello stesso giro', () => {
  const p = pa({ inviata: true, stato: 'confermato' }); delete p.primaPiattaforma; delete p.dopoPiattaforma;
  const a = P.allineamento(p, ev({ ko: '21:00' }), REGOLE, OGGI, { ore: { prima: 3, dopo: 2.5 } });
  assert.equal(a.rimanda, true);
  assert.deepEqual([a.campi.orario, a.campi.primaPiattaforma, a.campi.convocazioneCalcolata], ['21:00', 3, '18:00']);
});

test('collegamento dopo il rilascio: partita inviata senza campi prende le ore', () => {
  const p = pa({ progettoId: '', inviata: true, stato: 'confermato' }); delete p.primaPiattaforma; delete p.dopoPiattaforma;
  const c = P.collegamento(p, ev(), REGOLE, OGGI, { prima: 3, dopo: 2.5 });
  assert.equal(c.campi.primaPiattaforma, 3);
  assert.equal(c.rimanda, true);
});

test('giro: passa le ore della piattaforma a crea e allinea', () => {
  // una partita da creare e una collegata con le ore vecchie: crea con 3/2.5, allinea a 3/2.5
});

test('atteso: anche ritrovo e fine scritti a mano', () => {
  assert.deepEqual([P.atteso(pa({ convocazione: '15:00' })).convocazione, P.atteso(pa()).fine], ['15:00', '']);
});
```

Completa la prova «giro: passa le ore…» con un evento nuovo e una partita collegata con `primaPiattaforma: 4`, `competizioniPiattaforma: COMP`, e controlla `az.crea[0].campi.primaPiattaforma === 3` e `az.allinea[0].campi.primaPiattaforma === 3`. Aggiorna la prova `atteso` che c'è con i due campi nuovi.

- [ ] **Step 3: Lancia le prove e guardale fallire**

Run: `node --test test/partite-piattaforma.test.js`
Expected: FAIL sulle prove nuove (`P.orePiattaforma is not a function`, campi assenti), PASS sulle vecchie.

- [ ] **Step 4: Implementa in `app/partite-piattaforma.js`** le interfacce sopra: la costante delle tre competizioni (con un commento che dice che serve solo al passaggio della v47 e si può togliere da metà gennaio 2027), `orePiattaforma`, le ore in `partitaDa`, `allineamento`, `collegamento`, `atteso`, `giro`; `orePiattaforma` nell'export.

- [ ] **Step 5: Lancia le prove e guardale passare**

Run: `node --test test/partite-piattaforma.test.js`
Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add app/partite-piattaforma.js test/partite-piattaforma.test.js
git commit -m "Ore dalla piattaforma: il giro le scrive sulle partite, con la regola del passaggio"
```

---

### Task 3: Lettura, scrittura e finestra della partita

**Files:**
- Modify: `app/dati-firebase.js` (`leggiCompetizioniPiattaforma`, `pulisciEvento`, `aggiornaDallaPiattaforma`)
- Modify: `app/partite-piattaforma-admin.js` («Collega a…» e «Crea nuova» del riquadro)
- Modify: `app/convocazioni.js` (`ritrovoAuto`)
- Test: `test/firebase.test.js`, `test/partite-piattaforma-admin.test.js`, `test/ritrovo-pagine.test.js`

**Interfaces:**
- Consumes: `P.orePiattaforma`, `P.collegamento(…, ore)`, `P.partitaDa(…, ore)`, `P.atteso` (Task 2); `R.notaRitrovo(…, piattaforma)`, `R.notaFine` (Task 1).
- Produces: `D.leggiCompetizioniPiattaforma() → [{ nome, nomeDisponibilita, orePrima, oreDopo }]` (ore: numero o `null`).

- [ ] **Step 1: Scrivi le prove che falliscono**
  - `test/firebase.test.js`, «competizioni della piattaforma»: con `{ nome: 'L1', nomeDisponibilita: 'Ligue 1', orePrima: 3, oreDopo: 2.5, x: 1 }` e `{ nome: 'Cup', orePrima: '4' }` il risultato è `[{ nome: 'L1', nomeDisponibilita: 'Ligue 1', orePrima: 3, oreDopo: 2.5 }, { nome: 'Cup', nomeDisponibilita: '', orePrima: null, oreDopo: null }]`.
  - `test/firebase.test.js`, nuova «partita dalla piattaforma: le ore restano sulla partita creata»: `creaPartitaPiattaforma('p1', { …campi, primaPiattaforma: 3, dopoPiattaforma: null }, 'Creata')` scrive `dati.primaPiattaforma === 3` e `dati.dopoPiattaforma === null`; con campi senza le due chiavi il documento non le ha (`!('primaPiattaforma' in dati)`).
  - `test/firebase.test.js`, «aggiornamento dalla piattaforma»: aggiungi a `visto` `convocazione: '', fine: ''` e a `cambi` `convocazione: { convocazione: '15:00' }` e `fine: { fine: '23:00' }` (niente scrittura); un documento senza i due campi conta come `''` (scrive).
  - `test/partite-piattaforma-admin.test.js`, nuova «riquadro: Collega e Crea nuova passano le ore della piattaforma»: con `leggiCompetizioniPiattaforma: async () => [{ nome: 'SERIE A', nomeDisponibilita: '', orePrima: 3, oreDopo: 2.5 }]`, dopo `esegui` un dubbio collegato a mano scrive `primaPiattaforma: 3`, e «Crea nuova» crea la partita con `primaPiattaforma: 3`. Costruisci il dubbio come nelle prove del riquadro che ci sono (due eventi sulla stessa partita libera, o nomi diversi).
  - In `test/partite-piattaforma-admin.test.js` la fixture `pa` prende `primaPiattaforma: null, dopoPiattaforma: null`, come nel Task 2, perché le prove di oggi non cambino conteggi; dove una prova confronta tutti i campi scritti di un collegamento, i due campi `null` entrano nell'atteso.
  - `test/ritrovo-pagine.test.js`, nuova «finestra della partita: ore dalla piattaforma nel ritrovo automatico»: `app/convocazioni.js` contiene `primaPiattaforma: inModifica.primaPiattaforma`, `dopoPiattaforma: inModifica.dopoPiattaforma` e `R.notaFine(`.

- [ ] **Step 2: Lancia le prove e guardale fallire**

Run: `node --test test/firebase.test.js test/partite-piattaforma-admin.test.js test/ritrovo-pagine.test.js`
Expected: FAIL sulle prove nuove o cambiate.

- [ ] **Step 3: Implementa**
  - `leggiCompetizioniPiattaforma`: aggiunge `orePrima` e `oreDopo`, numero finito ≥ 0 oppure `null`.
  - `pulisciEvento`: copia `primaPiattaforma` e `dopoPiattaforma` solo se la chiave c'è in `e` (`!== undefined`), come numero o `null`; assente resta assente.
  - `aggiornaDallaPiattaforma`: confronta anche `convocazione` e `fine`, con assente uguale a `''`.
  - `partite-piattaforma-admin.js`: `P.collegamento(c, d.evento, A.regole, DO.oggi(), P.orePiattaforma(d.evento, competizioni))` e `P.partitaDa(d.evento, nome, A.regole, P.orePiattaforma(d.evento, competizioni))`.
  - «Scollega»: controlla che la sua scrittura tolga solo il collegamento e non i due campi (la partita tiene le ore che aveva, spec «Il giro»); se li toglie, correggila e aggiungi la prova in `test/firebase.test.js`.
  - `convocazioni.js` `ritrovoAuto`: per le partite la bozza porta `primaPiattaforma: inModifica.primaPiattaforma, dopoPiattaforma: inModifica.dopoPiattaforma`; la nota del ritrovo passa `typeof bozza.primaPiattaforma === 'number'` a `R.notaRitrovo`; quella della fine usa `R.notaFine(fineAuto, typeof bozza.dopoPiattaforma === 'number')` (vuota in sola visualizzazione come oggi).

- [ ] **Step 4: Lancia tutte le prove**

Run: `node --test test/*.test.js`
Expected: PASS (salvo `importazione.test.js` se fallisce solo per il percorso della piattaforma: vedi Global Constraints).

- [ ] **Step 5: Commit**

```bash
git add app/dati-firebase.js app/partite-piattaforma-admin.js app/convocazioni.js test/firebase.test.js test/partite-piattaforma-admin.test.js test/ritrovo-pagine.test.js
git commit -m "Ore dalla piattaforma: lettura delle ore, partite create e collegate a mano, finestra della partita"
```

---

### Task 4: Versione 47 e README

**Files:**
- Modify: `index.html`, `admin.html` (`?v=46` → `?v=47` su tutti i file)
- Modify: `README.md` (righe Ritrovo, Fine turno, Partite remote dalla piattaforma)
- Test: `test/ritrovo-pagine.test.js`

- [ ] **Step 1: Prova che fallisce.** `versione 46 su tutte e due le pagine` diventa `versione 47 su tutte e due le pagine`: nessun `?v=46`, presente `?v=47`.

- [ ] **Step 2: Lanciala e guardala fallire**

Run: `node --test test/ritrovo-pagine.test.js`
Expected: FAIL (le pagine hanno ancora `?v=46`).

- [ ] **Step 3: Versione e README.** Tutti i `?v=46` → `?v=47`. README:
  - Ritrovo: «per le partite collegate alla piattaforma, l'orario dell'evento meno le ore prima della piattaforma (quelle dell'evento, altrimenti della sua competizione); senza, le ore della competizione di Disponibilità».
  - Fine turno: lo stesso con le ore dopo.
  - Partite remote dalla piattaforma: il giro scrive e aggiorna le ore della piattaforma; ritrovo e fine scritti a mano restano; le partite già inviate e collegate prima della versione 47 tengono le loro ore, tranne BEACH ELITE, WOMEN CLUB WORLD CHAMP e MEN CLUB WORLD CHAMP (dalla versione 47).

- [ ] **Step 4: Tutte le prove**

Run: `node --test test/*.test.js`
Expected: PASS (con la stessa eccezione per `importazione.test.js`).

- [ ] **Step 5: Commit**

```bash
git add index.html admin.html README.md test/ritrovo-pagine.test.js
git commit -m "Ore dalla piattaforma: README e versione 47"
```

---

### Task 5: Testo nella piattaforma (UnionePiattaforme)

**Files:**
- Modify: `src/impostazioni/Competizioni.tsx:46`

Solo testo: nessuna prova nuova, si verificano prove e build.

- [ ] **Step 1: Worktree.** Da `/Users/fulvioisg/Documents/Claude/Code/UnionePiattaforme`: `git fetch origin && git worktree add -b claude/testo-ore-disponibilita .claude/worktrees/testo-ore-disponibilita origin/main`, poi `npm ci` nel worktree.

- [ ] **Step 2: Testo.** «Hours before and after set the calendar block around the kick-off.» diventa «Hours before and after set the calendar block around the kick-off, and the operators' call time and end of shift in Disponibilità Ops (supervisors can still change them on a single match).»

- [ ] **Step 3: Prove e build**

Run: `npm test && npm run build`
Expected: tutte verdi, build riuscita.

- [ ] **Step 4: Commit**

```bash
git add src/impostazioni/Competizioni.tsx
git commit -m "Competizioni: le ore prima e dopo valgono anche per ritrovo e fine turno in Disponibilità Ops"
```

---

## Dopo i task

Revisione finale del ramo `ore-piattaforma` (e del ramo della piattaforma), poi a Fulvio: PR di Disponibilità (v47) e PR della piattaforma. Pubblicazione solo con il suo OK: Disponibilità v47, ricarica delle dashboard dei supervisori, sito della piattaforma.
