# Notturno sull'orario della partita — piano

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** dalle partite del 1° dicembre 2026 il gettone notturno scatta sull'orario della partita, non più sul ritrovo; le partite fino al 30/11/2026 restano calcolate come oggi.

**Architecture:** una sola funzione per sito decide il notturno: `notturno(e, regole)` in `app/regole.js` (Disponibilità) e `notturno(c, r)` in `src/logica/compensi.ts` (piattaforma, copia con le stesse prove). Guarda il giorno della partita e sceglie su quale ora contare la fascia. Gettone, Riepilogo, export e la scritta «notturno» in Convocazioni la usano già, quindi non cambiano.

**Tech Stack:** JavaScript senza librerie (IIFE su `window.DO`), prove con `node --test`; piattaforma TypeScript con `vitest` e `tsc --noEmit`.

**Spec:** `docs/superpowers/specs/2026-12-02-notturno-orario-partita-design.md`

## Global Constraints

- Data del cambio: `'2026-12-01'`, confrontata con il giorno della partita (`data`, «aaaa-mm-gg»), mai con il giorno del ritrovo. Una costante sola per file: `NOTTE_SU_ORARIO_DAL`.
- Regola: si conta sul **ritrovo** (`convocazione(e, r)` / `ritrovo(c, r)`, come oggi) se il turno è Remote TL o Remote Support, oppure se `data` non è vuota e viene prima del `'2026-12-01'`. In tutti gli altri casi si conta sull'**orario della partita** (`orario`), anche con data vuota. Senza l'ora scelta: mai notturno.
- La fascia resta `notteDa`–`notteA` delle regole del giorno (predefinita 22:00–06:00, passa la mezzanotte se `notteDa > notteA`).
- Ordine del gettone invariato: maggiorato → dimezzato → notturno (competizione o fascia) → diurno.
- Dati salvati, regole di Firebase, `backend/Codice.gs` e colonne del backup non cambiano.
- Versione 46 su ogni `?v=` di `index.html` e `admin.html`.
- Testi in italiano; ogni commit finisce con `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- Prove Disponibilità: `node --test test/*.test.js` (388 verdi all'inizio del ramo).

## Review Focus

1. Partita del 1/12 tra le 00:00 e le 01:59 con il ritrovo il 30/11 sera: decide il giorno della partita, quindi regola nuova (prova nel Task 1, orario 01:59).
2. Turni Remote TL e Support (`orario: ''`, inizio salvato come ritrovo): restano notturni se iniziano di notte, prima e dopo il 1/12 (prove nei Task 1 e 3).
3. Partita con data vuota: segue la regola nuova, come segue le regole in vigore (prove nei Task 1 e 3).
4. Novembre nel Riepilogo resta com'era: una partita del 30/11 alle 08:00 resta notturna e una alle 23:30 resta diurna (prove nel Task 1 e 3, tramite `gettone`).
5. Nessun altro posto calcola il notturno dal ritrovo: la scritta «notturno» in Convocazioni passa ancora da `R.notturno` (prova nel Task 2).

---

### Task 1: la regola nuova in Disponibilità

**Files:**
- Modify: `app/regole.js` (`notturno`, circa riga 181; commenti alle righe 16–19 e 455)
- Modify: `app/impostazioni.js:121` (solo il commento «se il ritrovo è di notte» → «se la partita è di notte»)
- Test: `test/regole.test.js`

**Interfaces:**
- Consumes: `convocazione(e, regole)`, `minuti(hhmm)`, `complete(regole)`, `DO.turnoRemoto(tipo)` (già esistenti).
- Produces: `R.notturno(e, regole) -> boolean` con la stessa firma di oggi; `R.gettone` invariato nella firma.

- [ ] **Step 1: Prove che falliscono.** In `test/regole.test.js` togli la prova `'il notturno resta calcolato sul ritrovo'` e metti al suo posto (con `regole` del file: Serie A ha 4 ore prima):

```js
const notte = (campi) => R.notturno(Object.assign({ tipo: 'partita', competizione: 'Serie A', data: '2026-12-01', orario: '', convocazione: '' }, campi), regole);
test('notturno dal 1/12/2026: conta l\'orario della partita', () => {
  assert.deepEqual(['21:59', '22:00', '23:30', '01:59', '05:59', '06:00', '08:00'].map((orario) => notte({ orario })),
    [false, true, true, true, true, false, false]);
});
test('notturno fino al 30/11/2026: conta ancora il ritrovo', () => {
  assert.deepEqual(['23:30', '02:00', '08:00'].map((orario) => notte({ data: '2026-11-30', orario })), [false, true, true]);
});
test('notturno dal 1/12/2026: il ritrovo scritto a mano non conta, senza orario mai notturno', () => {
  assert.equal(notte({ data: '2026-12-05', orario: '23:30', convocazione: '19:30' }), true);
  assert.equal(notte({ data: '2026-12-05', orario: '20:45', convocazione: '23:00' }), false);
  assert.equal(notte({ data: '2026-12-05', orario: '', convocazione: '23:00' }), false);
  assert.equal(notte({ data: '2026-11-28', orario: '', convocazione: '23:00' }), true);
});
test('notturno: data vuota segue la regola nuova', () => {
  assert.equal(notte({ data: '', orario: '23:30' }), true);
});
test('notturno: Remote TL e Support contano dall\'inizio del turno, prima e dopo il 1/12', () => {
  const t = (tipo, data, inizio) => notte({ tipo, competizione: '', data, orario: '', convocazione: inizio });
  assert.deepEqual([t('supervisione', '2026-12-05', '22:00'), t('support', '2026-12-05', '10:00'), t('supervisione', '2026-11-20', '23:00')], [true, false, true]);
});
test('gettone: dal 1/12/2026 il notturno segue l\'orario della partita, novembre resta com\'era', () => {
  const g = (data, orario) => { const x = R.gettone({ tipo: 'partita', competizione: 'Serie A', data, orario, convocazione: '' }, { contratto: 'P.IVA' }, regole); return [x.tipo, x.importo]; };
  assert.deepEqual([g('2026-12-01', '23:30'), g('2026-12-01', '08:00'), g('2026-11-30', '23:30'), g('2026-11-30', '08:00')],
    [['notturno', 210], ['diurno', 140], ['diurno', 140], ['notturno', 210]]);
});
```

- [ ] **Step 2: Falliscono per il motivo giusto.**
Run: `node --test test/regole.test.js`
Expected: FAIL in «dal 1/12/2026: conta l'orario della partita» (23:30 e 01:59 danno `false`, 08:00 dà `true`), «il ritrovo scritto a mano non conta», «data vuota» e «gettone». «Fino al 30/11/2026» e «Remote TL e Support» passano già: fissano il comportamento di oggi.

- [ ] **Step 3: La regola.** In `app/regole.js`, sopra `notturno`, la costante `const NOTTE_SU_ORARIO_DAL = '2026-12-01';` con un commento di una riga («dalle partite di questo giorno il notturno guarda l'orario della partita; prima, e per i turni remoti, il ritrovo»). In `notturno(e, regole)` l'ora da confrontare con la fascia è `convocazione(e, r)` se `DO.turnoRemoto(e.tipo) || (e.data && e.data < NOTTE_SU_ORARIO_DAL)`, altrimenti `e.orario`; il resto (fascia, `null` → `false`) resta com'è. Aggiorna i commenti delle righe 16–17 («partite da quest'ora… a quest'ora sono notturne»), 19 e 455 («se la partita è di notte») e quello di `app/impostazioni.js:121`.

- [ ] **Step 4: Passano.**
Run: `node --test test/regole.test.js`
Expected: PASS, nessuna prova rossa.

- [ ] **Step 5: Commit.**

```bash
git add app/regole.js app/impostazioni.js test/regole.test.js
git commit -m "Notturno: dalle partite del 1/12/2026 conta l'orario della partita, prima il ritrovo"
```

### Task 2: Impostazioni, README e versione 46

**Files:**
- Modify: `admin.html:265` (etichetta) e una nota subito dopo il `<div class="due-campi">` della fascia; ogni `?v=45` → `?v=46`
- Modify: `index.html` (ogni `?v=45` → `?v=46`)
- Modify: `README.md:21` e `README.md:23`
- Create: `test/notturno-pagine.test.js`
- Modify: `test/ritrovo-pagine.test.js:47-52` (la prova della versione passa a 46)

**Interfaces:**
- Consumes: niente dai task precedenti (solo testi).
- Produces: niente.

- [ ] **Step 1: Prove che falliscono.** Nuovo `test/notturno-pagine.test.js`, con lo stesso inizio di `test/ritrovo-pagine.test.js` (`leggi(f)`):

```js
test('Impostazioni: la fascia notturna è della partita, con la nota per novembre e i turni remoti', () => {
  const html = leggi('admin.html');
  assert.match(html, /<span>Notturno: partita dalle<\/span>/);
  assert.doesNotMatch(html, /Notturno: ritrovo dalle/);
  assert.match(html, /Conta l'orario della partita; per i turni Remote TL e Remote Support l'inizio del turno\. Fino al 30\/11\/2026 contava il ritrovo\./);
});
test('README: notturno sull\'orario della partita', () => {
  const md = leggi('README.md');
  assert.match(md, /\| Notturno \| partita dalle 22:00 alle 6:00 /);
  assert.match(md, /Diurno \(notturno se la partita è di notte\)/);
  assert.doesNotMatch(md, /se il ritrovo è di notte/);
});
test('Convocazioni: la scritta «notturno» viene dalla stessa regola del gettone', () => {
  assert.match(leggi('app/convocazioni.js'), /notte = R\.notturno\(e, A\.regole\)/);
});
```

E in `test/ritrovo-pagine.test.js` la prova della versione diventa `'versione 46 su tutte e due le pagine'`, con `doesNotMatch(/\?v=45/)` e `match(/\?v=46/)`.

- [ ] **Step 2: Falliscono.**
Run: `node --test test/notturno-pagine.test.js test/ritrovo-pagine.test.js`
Expected: FAIL nelle prove di Impostazioni, README e versione; quella di Convocazioni passa già (fissa il collegamento).

- [ ] **Step 3: I testi.**
  - `admin.html`: `<span>Notturno: ritrovo dalle</span>` → `<span>Notturno: partita dalle</span>`; subito dopo la chiusura del `<div class="due-campi">` della fascia: `<p class="nota" style="margin: -4px 0 12px;">Conta l'orario della partita; per i turni Remote TL e Remote Support l'inizio del turno. Fino al 30/11/2026 contava il ritrovo.</p>`.
  - `README.md` riga 21: `| Notturno | partita dalle 22:00 alle 6:00 (l'orario d'inizio; turni Remote TL e Support: l'inizio del turno); per le partite fino al 30/11/2026 contava il ritrovo |`. Riga 23: `Diurno (notturno se il ritrovo è di notte)` → `Diurno (notturno se la partita è di notte)`.
  - `?v=45` → `?v=46` in `index.html` (11) e `admin.html` (20).

- [ ] **Step 4: Passano, e tutta la suite.**
Run: `node --test test/*.test.js`
Expected: tutte verdi (388 − 1 tolta + 6 del Task 1 + 3 nuove = 396).

- [ ] **Step 5: Commit.**

```bash
git add admin.html index.html README.md test/notturno-pagine.test.js test/ritrovo-pagine.test.js
git commit -m "Notturno sull'orario della partita: Impostazioni e README; versione 46"
```

### Task 3: la stessa regola nella piattaforma

**Files (nel repo `UnionePiattaforme`, in un worktree nuovo sotto lo scratchpad, ramo `notturno-orario` da `origin/main`; mai nella cartella principale):**
- Modify: `src/logica/compensi.ts` (`notturno`, circa riga 150)
- Test: `test/logica/compensi.test.ts`

**Interfaces:**
- Consumes: `ritrovo(c, r)`, `MANSIONI`, `minuti` (già nel file).
- Produces: `notturno(c: Pick<ConvCompenso, 'tipo' | 'competizione' | 'data' | 'orario' | 'convocazione'>, r: RegoleCompensi): boolean` (aggiunge `'data'` al `Pick`); `gettone` invariato.

- [ ] **Step 1: Il worktree.**

```bash
git -C /Users/fulvioisg/Documents/Claude/Code/UnionePiattaforme fetch origin
git -C /Users/fulvioisg/Documents/Claude/Code/UnionePiattaforme worktree add <scratchpad>/piattaforma-notturno -b notturno-orario origin/main
ln -s /Users/fulvioisg/Documents/Claude/Code/UnionePiattaforme/node_modules <scratchpad>/piattaforma-notturno/node_modules
```

- [ ] **Step 2: Prove che falliscono.** In `test/logica/compensi.test.ts`, nel `describe('ritrovo e notturno')`, la prova `'fascia notturna dalle 22:00 alle 06:00'` diventa:

```ts
it('fascia notturna dalle 22:00 alle 06:00: sull\'orario della partita dal 1/12/2026, sul ritrovo prima', () => {
  const r = regoleComplete(null), ore = ['21:59', '22:00', '05:59', '06:00'];
  expect(ore.map((o) => notturno(conv('Serie A', o, { data: '2026-12-01' }), r))).toEqual([false, true, true, false]);
  expect(ore.map((c) => notturno(conv('Serie A', '', { data: '2026-11-30', convocazione: c }), r))).toEqual([false, true, true, false]);
});
```

e si aggiungono, con `const r4 = regoleComplete({ competizioni: [{ nome: 'Serie A', prima: 4 }] })`:

```ts
it('dal 1/12/2026 conta l\'orario della partita, novembre resta com\'era', () => {
  expect([g(r4, conv('Serie A', '23:30', { data: '2026-12-01' })), g(r4, conv('Serie A', '08:00', { data: '2026-12-01' })),
    g(r4, conv('Serie A', '23:30', { data: '2026-11-30' })), g(r4, conv('Serie A', '08:00', { data: '2026-11-30' }))])
    .toEqual([['notturno', 210], ['diurno', 140], ['diurno', 140], ['notturno', 210]]);
});
it('dal 1/12/2026 il ritrovo scritto a mano non conta; data vuota segue la regola nuova', () => {
  expect(notturno(conv('Serie A', '20:45', { data: '2026-12-05', convocazione: '23:00' }), r4)).toBe(false);
  expect(notturno(conv('Serie A', '', { data: '2026-12-05', convocazione: '23:00' }), r4)).toBe(false);
  expect(notturno(conv('Serie A', '23:30'), r4)).toBe(true);
});
it('Remote TL e Support contano dall\'inizio del turno, prima e dopo il 1/12', () => {
  const t = (tipo: string, data: string, inizio: string) => notturno(conv('', '', { tipo, data, convocazione: inizio }), r4);
  expect([t('supervisione', '2026-12-05', '22:00'), t('support', '2026-12-05', '10:00'), t('supervisione', '2026-11-20', '23:00')]).toEqual([true, false, true]);
});
```

- [ ] **Step 3: Falliscono.**
Run (dal worktree): `npx vitest run test/logica/compensi.test.ts`
Expected: FAIL nella prima riga della fascia (orario con ritrovo vuoto), in «dal 1/12/2026 conta l'orario» e in «il ritrovo scritto a mano non conta»; «Remote TL e Support» passa già.

- [ ] **Step 4: La regola.** In `src/logica/compensi.ts`: `const NOTTE_SU_ORARIO_DAL = '2026-12-01';` con lo stesso commento di Disponibilità; in `notturno` l'ora è `ritrovo(c, r)` se `MANSIONI[c.tipo] || (c.data && c.data < NOTTE_SU_ORARIO_DAL)`, altrimenti `c.orario`; `'data'` nel `Pick` della firma.

- [ ] **Step 5: Passano, con tipi e suite intera.**
Run: `npx vitest run && npx tsc --noEmit`
Expected: tutte verdi, nessun errore di tipo.

- [ ] **Step 6: Commit e pulizia del link.**

```bash
rm <scratchpad>/piattaforma-notturno/node_modules
git -C <scratchpad>/piattaforma-notturno add src/logica/compensi.ts test/logica/compensi.test.ts
git -C <scratchpad>/piattaforma-notturno commit -m "Costi operatori: notturno sull'orario della partita dalle partite del 1/12/2026, come Disponibilità Ops"
```

Push, PR e unione solo dopo «unisci e pubblica» di Fulvio (prima Disponibilità, poi la piattaforma; nessuno script o regola da pubblicare).
