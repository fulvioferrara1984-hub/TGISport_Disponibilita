# Disponibilità Ops · TGI Sport

Disponibilità e convocazioni dei freelance TGI Sport: prende il posto del file Excel delle convocazioni (fogli Convocazioni, Riepilogo, Consultivo, Impostazioni, Assenze). La piattaforma è solo operativa: niente fatture.

- **`index.html` – operatori**: ognuno entra con il proprio codice personale, indica giorno per giorno se è *Disponibile*, *Parziale* (con gli orari) o *Non disponibile* e preme **Invia ai supervisori**. In alto trova **Le tue convocazioni** e le conferma (o dice che non può) con un tasto; quelle confermate e i deployment on-site si aggiungono al calendario del telefono con **📅 Aggiungi al calendario** (Google Calendar o file .ics per iPhone, Outlook e altri; il calendario non si aggiorna da solo: se l'orario cambia, l'evento vecchio si elimina e si aggiunge di nuovo). Su ogni convocazione e deployment on-site c'è **💬 Scrivi ai supervisori** per fare una domanda o mandare un messaggio; le risposte compaiono lì (*Nuovo messaggio*) e arrivano per email. Non vede compensi né note interne.
- **`admin.html` – supervisori**, servita dalla piattaforma TGI Sport all'indirizzo `https://tgi-availability.web.app/availability/` (vedi [*Dashboard sotto la piattaforma*](#dashboard-sotto-la-piattaforma)):
  - **Convocazioni**: partite e turni Remote TL e Remote Support della settimana; per ogni evento si sceglie l'operatore da un menu che mostra chi è disponibile, parziale, non disponibile o già impegnato; avviso di **doppio turno**; stati *da assegnare → da inviare → in attesa → confermato / rifiutato*, più *da sostituire* e *annullato*; **Annulla evento** su una convocazione inviata, in attesa o confermata e non ancora iniziata manda all'operatore un'email di annullamento (la conferma lo dice e un avviso riporta l'esito), e **Ripristina evento** la riporta **da inviare**, da mandare di nuovo (dalla versione 51); **Invia convocazioni** le rende visibili agli operatori e manda le email.
  - **Disponibilità**: griglia settimanale del team in tempo reale (passando su una casella si leggono nota e impegni del giorno), pannello per ogni giorno, **Richiedi disponibilità** per un periodo.
  - **Aggiornamenti**: invii delle disponibilità, conferme e rifiuti delle convocazioni, messaggi degli operatori (con **Rispondi**), stato delle richieste.
  - **Riepilogo**: eventi coperti (solo i **confermati**) e compensi netti per operatore, competizione e mese; ogni evento usa le regole e il contratto del suo giorno (se qualcosa cambia nel periodo, una nota sopra le tabelle lo dice; un on-site a cavallo di un cambio di contratto si divide per giorni); a parte *In attesa di conferma* con il costo previsto (e quanti sono già passati); esportazione in Excel. Una convocazione confermata a voce o per messaggio si segna dalla finestra dell'evento con **Segna come confermata**.
  - **Operatori** (ruolo Remote OP / Remote Support / Remote TL, on-site TL/OP, contratto P.IVA/Coop, codici; cambiando il contratto si sceglie da quando vale; un operatore con eventi o deployment non si elimina, si disattiva) e **Impostazioni** (tariffe, competizioni, importazione dal file Excel, email, password).

## Regole

| | |
|---|---|
| Ritrovo | orario dell'evento meno le ore della competizione (una competizione nuova parte da 4); per le partite create o collegate dalla piattaforma, meno le ore prima della piattaforma (quelle dell'evento, altrimenti della sua competizione; senza, valgono quelle della competizione di Disponibilità; dalla versione 47; una partita scollegata tiene le ore che aveva); modificabile sul singolo evento, e il valore scritto a mano vince sempre; se cade la sera prima (partite notturne, es. alle 02:00 con ritrovo alle 22:00) si scrive con il suo giorno: *ven 20 alle 22:00* |
| Fine turno | orario dell'evento più le ore della competizione (una nuova parte da 2); per le partite create o collegate dalla piattaforma, più le ore dopo della piattaforma, come per il ritrovo; turni Remote TL e Remote Support: ritrovo + la durata della loro riga (6 ore); modificabile sul singolo evento |
| Doppio turno | stesso operatore due volte nello stesso giorno: avviso giallo se gli orari non si toccano, rosso "turni sovrapposti" se si sovrappongono; il rosso vale anche tra giorni vicini, per i turni a cavallo della mezzanotte (es. venerdì 21:00–23:30 e partita di sabato alle 02:00 con ritrovo venerdì alle 22:00) |
| Blocco | quando all'evento mancano N giorni o meno (generale: 3; evento lunedì → da venerdì) l'operatore non cambia più disponibilità né rinuncia: telefona al numero di reperibilità |
| Notturno | partita dalle 22:00 alle 6:00 (l'orario d'inizio; turni Remote TL e Support: l'inizio del turno); per le partite fino al 30/11/2026 contava il ritrovo |
| Gettoni netti | P.IVA: diurno 140, notturno 210, maggiorato 210 · Coop: diurno 175, notturno 262,50, maggiorato 262,50 |
| Compenso per competizione | Diurno (notturno se la partita è di notte), Notturno, Maggiorato o Dimezzato (metà del diurno); Champions, Europa e Conference League partono come Dimezzato |
| Maggiorato | si sceglie anche sul singolo evento e prevale su tutto |
| Ruoli | un ruolo per operatore, ognuno comprende quelli sotto: **Remote OP** (partite), **Remote Support** (partite e turni Remote Support), **Remote TL** (partite e tutti i turni) |
| Turni remoti | **Remote TL** (l'ex supervisione) e **Remote Support**: un turno per giorno, con ora di ritrovo; colore, compenso e durata dalla loro riga fissa in *Competizioni e sport* (i vecchi turni di supervisione contano come Remote TL anche nei riepiloghi dei mesi passati) |
| Annullati | non contano mai nei riepiloghi |
| On-site | richiesta con date, attività per giorno (Travel Day, MD-1, MD…), luogo, sport e posti TL/OP, solo agli operatori abilitati; chi accetta per primo occupa il posto, è on-site in quei giorni (non assegnabile al remoto) e non si ritira dal sito; compenso di trasferta = giorni × tariffa on-site (generale: 150 € al giorno), modificabile, visibile solo ai supervisori |
| On-site dalla piattaforma | gli eventi on-site della piattaforma TGI Sport con *Staffed by our operators* compaiono in cima a **Convocazioni**: *da richiedere* (con **Richiedi disponibilità**, che apre *+ On-site* già compilato con giorni, attività, partita, luogo e sport) o *da rivedere* con il motivo (giorni cambiati, evento annullato o eliminato, non più on-site, non più con i nostri operatori). Il deployment resta legato all'evento (`progettoId`) e ricorda i giorni che l'evento chiedeva (`giorniRichiesti`): *giorni cambiati* confronta l'evento con quelli, quindi un giorno tolto nel modulo non conta; se l'evento cambia dopo, **Segna come rivisto** chiude l'avviso (oppure si annulla e si rifà la richiesta). Le righe *da rivedere* per evento annullato, eliminato, non più on-site o non più con i nostri operatori hanno **Annulla e avvisa** (o **Annulla deployment** se nessuno ha accettato o è già iniziato); anche **Annulla deployment** nella scheda manda un'email a chi aveva accettato (dalla versione 51). Nel modulo i giorni precompilati cambiati a mano restano anche togliendo un giorno o cambiando le date. Se la lettura degli eventi non riesce il riquadro resta con l'ultimo elenco, dice che non è aggiornato e riprova dopo un minuto (dalla versione 38). La piattaforma ne mostra stato, persone e costo |
| Building | le partite remote prendono il building dall'evento della piattaforma con lo stesso giorno e le stesse squadre (non i turni Remote TL e Remote Support, non gli on-site): se gli eventi con quelle squadre hanno building diversi vale quello della stessa competizione, altrimenti la partita parte senza building (in rosso, *senza building*, ma si invia). Il building viene copiato sulla convocazione all'invio e compare sulla pagina dell'operatore, nel calendario (luogo del file .ics e di Google Calendar) e nell'email; se nella piattaforma cambia dopo l'invio, la convocazione torna **da inviare** con una voce nello storico e l'avviso, e va rimandata (l'operatore risponde di nuovo) |
| Partite remote dalla piattaforma | alla prima apertura di **Convocazioni**, a ogni apertura di **Invia convocazioni** (prima di calcolare le partite da inviare) e tornando su Convocazioni dopo più di 15 minuti, la dashboard legge una volta (mai in ascolto) gli eventi della piattaforma dei prossimi 60 giorni, oggi compreso (35 fino alla versione 47), e allinea le partite: crea quelle degli eventi REMOTE confermati con il KO (non le vigilie MD-1 e MD-2; senza orario non si può convocare, quindi l'evento aspetta fuori finché il KO non arriva, dalla versione 48), collega quelle con stessa data e stesse squadre, ne aggiorna KO, data, squadre e round (una convocazione già inviata torna **da inviare**), annulla quelle di eventi annullati o non più remoti se non ancora inviate e le ripristina se l'evento torna confermato. Scrive sulle partite anche le ore prima e dopo della piattaforma (quelle dell'evento, altrimenti della sua competizione, al massimo 12) e le aggiorna quando cambiano: una convocazione già inviata torna **da inviare** solo se cambiano ritrovo o fine che l'operatore vede, quindi mai se ritrovo e fine sono tutti e due scritti a mano (con il solo ritrovo a mano, un cambio delle ore dopo la rimanda); collegando una partita già inviata si confronta con ritrovo e fine che l'operatore ha ricevuto (dalla versione 53); le partite già inviate e collegate prima della versione 47 tengono le loro ore, tranne quelle di BEACH ELITE, WOMEN CLUB WORLD CHAMP e MEN CLUB WORLD CHAMP (dalla versione 47). Un solo avviso riepiloga («Dalla piattaforma: 3 partite create, 2 collegate…»). I casi dubbi stanno nel riquadro **Partite remote dalla piattaforma**: *da collegare* (**Collega a «…»**, che avvisa se la convocazione torna da rimandare, dalla versione 53, o **Crea nuova**), *competizione sconosciuta*, *da rivedere* (annullato, non più remoto o eliminato nella piattaforma dopo l'invio: **Apri evento**, **Scollega** o **Annulla e avvisa**, che annulla la partita con la nota «Annullato dal supervisore: …» e manda l'email all'operatore; *Annulla evento* se l'operatore aveva rifiutato o la partita è già iniziata, dalla versione 51). Scrivono solo i supervisori con i dati dal server, mai il collega in sola visualizzazione (che vede le righe senza pulsanti); se una lettura non riesce il giro non parte. Una partita collegata mostra «Dalla piattaforma · codice» nella finestra dell'evento, e *Elimina* avvisa che tornerà al prossimo controllo (dalla versione 39). Gli eventi con *No operator needed* nella piattaforma non passano: la partita non nasce, quella non inviata si annulla, quella inviata va *da rivedere* (motivo «operatore non richiesto») e torna se la spunta viene tolta, con la nota «operatore di nuovo richiesto» (dalla versione 44; la nota dalla 45). Prima del giro aggiunge alle Impostazioni le competizioni richieste dalla piattaforma (*Create it in Disponibilità Ops* in Settings → Competitions), con nome, sport, compenso e ore scelti lì: l'avviso lo dice («competizione … aggiunta») e le loro partite nascono nello stesso giro. Ogni richiesta si esegue una volta sola, anche se poi un supervisore toglie la competizione (le richieste eseguite stanno nel documento delle regole, `richiestePiattaforma`; dalla versione 50 si registra anche una richiesta trovata già qui, senza creare nulla); il ripristino da un backup non le ricorda. Salvare *Competizioni e sport* con la scheda aperta da prima non toglie quelle aggiunte nel frattempo (dalla versione 49) |
| Passo degli operatori sulla piattaforma | dalla versione 55, dopo ogni scrittura riuscita che può cambiare l'esito la pagina avvisa lo script unico con l'evento della piattaforma (`progettoId`): l'operatore quando conferma, rifiuta o accetta un on-site; il supervisore quando cambia stato, operatore, *Da sostituire*, data o collegamento di una partita (anche invio, eliminazione, giro dalla piattaforma e building cambiato), o crea un deployment, ne cambia i posti o lo stato, toglie un operatore, preme *Segna come rivisto*. Lo script rilegge i dati e segna il passo *Operators assigned* della partita *Done* o di nuovo *To do*. Gli avvisi ravvicinati dei supervisori fanno una chiamata sola. **Un errore non si vede**: la conferma è già salva, resta una riga nella console del browser e il giro del mattino dello script recupera. Le partite non collegate alla piattaforma e la demo non avvisano nessuno |
| Regole dei compensi con una data | in **Impostazioni** un cambio di tariffe, fascia notturna, anticipo o compenso e ore di una competizione chiede da quale giorno vale: le partite già giocate restano calcolate con le regole di quel giorno, in Convocazioni, Riepilogo ed export. Anche il contratto di un operatore ha una data (*Contratto dal*) e una storia. Una competizione rinominata tiene i **nomi precedenti** (alias), così le partite create col nome vecchio trovano ancora le regole, il giro della piattaforma le ritrova e backup e ripristino le riportano (dalla versione 40) |
| Disponibilità per evento | dal menu ⋯ di una partita o di un turno Remote TL / Remote Support ancora scoperto: gli operatori scelti rispondono Sì o No per quell'evento (anche dentro la finestra di blocco, fino al giorno stesso); il Sì è solo una segnalazione, l'assegnazione resta del supervisore; la richiesta si chiude da sola quando l'evento ha un operatore e si riapre se viene rifiutato o segnato da sostituire |
| Promemoria | ogni mattina tra le 8 e le 9 (nuovo tentativo alle 11 se il primo non riesce), per gli eventi remoti da oggi a X giorni dopo (generale: 3): agli operatori le convocazioni ancora da confermare, ai supervisori il riepilogo di ciò che non è coperto (da sostituire, senza operatore, da inviare, in attesa) |

Tutti i valori si cambiano da **Impostazioni → Tariffe e regole**, **Regole per gli operatori** (telefono di reperibilità, giorni di blocco), **Competizioni e sport** (ore prima/dopo, colore e menu *Compenso* per competizione) e **Notifiche email** (promemoria automatici, giorni e backup settimanale); la tariffa on-site è in **Tariffe e regole**; le regole di compenso hanno una data di validità («Da quando valgono queste regole?» a ogni cambio di tariffe, fascia notturna o compensi): il Riepilogo usa quelle del giorno di ogni evento, e le versioni vecchie si leggono in *Regole precedenti*; l'abilitazione on-site di ciascuno si imposta nella scheda dell'operatore.

**Esporta mese** (scheda Convocazioni) scarica un Excel con le convocazioni del mese e le presenze per operatore, senza compensi.

## Come funziona

```
Pagine su GitHub Pages ──► Firebase (Firestore + Authentication)   dati e accessi, in tempo reale
          │
          └──────────────► Google Apps Script                       solo l'invio delle email, in sottofondo
```

- **Firestore** contiene operatori, disponibilità, invii e richieste. Le **regole di sicurezza** (nel file unico della piattaforma TGI Sport, vedi [*Regole di Firestore*](#regole-di-firestore)) decidono chi vede cosa: un operatore legge e scrive solo i propri dati, i supervisori tutto.
- **Authentication**: i supervisori sono gli **admin e gli ops attivi della piattaforma** (*Settings → Users*) ed entrano con lo stesso account (email TGI Sport + password, indirizzo confermato via email); ogni codice operatore è un account a sé (nella console si vedono solo impronte, non i codici).
- **Apps Script** (lo script unico `UnionePiattaforme/backend/Codice.gs`, vedi [*Script delle email*](#script-delle-email)) spedisce le email ai supervisori e agli operatori. Nessuno lo aspetta: la pagina risponde subito e l'email parte dopo. Ogni mattina manda anche i **promemoria**: per farlo legge Firestore da solo, in sola lettura, con l'account Google che possiede lo script (Editor del progetto Firebase).

### Dashboard sotto la piattaforma

Dalla versione 56 la dashboard si apre dalla piattaforma (*Tools → Operator availability*) già dentro. Stesso codice, due indirizzi:

- **`https://tgi-availability.web.app/availability/`**: a ogni pubblicazione la piattaforma copia da `main` di questo repository `admin.html`, `app/` e `Logo/`. La pagina usa l'accesso della piattaforma (app Firebase predefinita dello stesso indirizzo) e ne tiene una copia solo in memoria (`updateCurrentUser`); *Esci* chiude l'accesso di tutte e due e passa da `/sign-out`, che cancella anche la copia dei dati della piattaforma e riporta qui. *Ricorda su questo computer* lì non c'è: l'accesso resta finché non si esce, come nella piattaforma. La copia dei dati sul computer è di una persona sola: se entra qualcun altro, o si esce, si cancella.
- **GitHub Pages**: dalla versione 57 `app/rimando.js`, primo script di `admin.html`, porta all'indirizzo nuovo con lo stesso `#`; prima cancella da quel browser la copia dei dati e l'accesso dei supervisori (non quelli degli operatori). **Per tornare al vecchio indirizzo** basta togliere quello script.

Lì vale anche la CSP della piattaforma (`firebase/firebase.json`, voce `/availability/**`): niente codice scritto dentro `admin.html`, e uno script o un servizio di un altro sito va aggiunto prima a quell'elenco.

La pagina degli operatori resta solo su GitHub Pages, e lì portano sempre i link delle email e dei messaggi (`SITO` in `app/config.js`, funzione `DO.indirizzi`). **Per questo, dopo un push qui, la dashboard sotto la piattaforma si aggiorna solo ripubblicando la piattaforma**: `gh workflow run pubblica.yml --repo fulvioferrara1984-hub/TGISport_Piattaforma`, oppure al suo prossimo push. Spec: `UnionePiattaforme/docs/superpowers/specs/2026-12-29-ingresso-unico-disponibilita-design.md`.

Nel repository pubblico non ci sono dati né password. La configurazione in `app/config.js` non è segreta: la protezione sta nelle regole.

## Regole di Firestore

Le regole di sicurezza del progetto `tgi-availability` sono **una sola**, condivisa con la piattaforma TGI Sport che usa lo stesso Firebase, e stanno nel suo repository: `~/Documents/Claude/Code/UnionePiattaforme/firebase/firestore.rules` (repository privato `TGISport_Piattaforma`, stesso percorso). Contengono anche tutte le regole di Disponibilità Ops, con le prove di non regressione in `test/regole/disponibilita.test.ts`.

- Una regola nuova o cambiata di Disponibilità Ops **si scrive in quel file** con la sua prova e **si pubblica da lì**: Firebase → Firestore Database → Regole → incolla quel file → **Pubblica**, oppure, dalla cartella della piattaforma, `npx firebase-tools deploy --only firestore:rules --config firebase/firebase.json --project tgi-availability`.
- [`firebase/firestore.rules`](firebase/firestore.rules) di questo repository contiene solo un rimando: **non va incollato** (non si compila). Il 2026-10-26 le regole di questo repository, pubblicate al posto di quelle uniche, hanno tolto i permessi a tutta la piattaforma per alcune ore.
- Gli emulatori in locale ([`firebase/firebase.json`](firebase/firebase.json)) leggono il file unico attraverso il collegamento `firebase/regole-uniche.rules`, che punta alla cartella `UnionePiattaforme` accanto a questa. Il collegamento non è nel repository (GitHub Pages non saprebbe dove portarlo): su un computer nuovo si crea una volta con `ln -s ../../UnionePiattaforme/firebase/firestore.rules firebase/regole-uniche.rules`.

## Script delle email

Anche lo script Google Apps Script è **uno solo**: un solo deployment, con lo stesso URL in `app/config.js` e nella piattaforma TGI Sport. Sta nel repository della piattaforma, con il suo manifest: `~/Documents/Claude/Code/UnionePiattaforme/backend/Codice.gs` e `backend/appsscript.json` (repository privato `TGISport_Piattaforma`, stesso percorso). Contiene tutte le email di Disponibilità Ops (disponibilità, convocazioni, promemoria, on-site, richieste per evento, messaggi, annullamenti, backup) e quelle della piattaforma, con le prove in `test/script/` della piattaforma.

- Un'email nuova o cambiata di Disponibilità Ops **si scrive in quel file** con la sua prova e **si pubblica da lì**: editor di Apps Script → incolla quel file → salva → **Gestisci deployment → ✏️ → Nuova versione**.
- [`backend/Codice.gs`](backend/Codice.gs) di questo repository contiene solo un rimando: **non va incollato** (ha apposta una riga che non si compila, così l'editor non lo salva). Fino al 2026-10-27 c'erano due copie dello script con lo stesso deployment: quella di Disponibilità aveva le email dei messaggi, quella della piattaforma i passi del workflow e i file su Dropbox, e ogni copia incollata toglieva le funzioni dell'altra.
- `test/importazione.test.js` controlla che il file di backup scritto dallo script si rilegga con l'importazione: legge lo script dalla cartella `UnionePiattaforme` accanto a questa.

## Costi

Tutto sul piano gratuito **Spark** di Firebase, senza carta di credito: 50.000 letture, 20.000 scritture al giorno e 1 GB di dati. Per qualche decina di operatori se ne usa una piccola parte (aprire la dashboard costa circa 150 letture, poi solo ciò che cambia; un invio di un operatore una decina di operazioni). Se un giorno il limite venisse superato, Firebase smette di rispondere fino al giorno dopo: non può addebitare nulla.

## Prova veloce (modalità demo)

Con `FIREBASE: null` in `app/config.js` il sito funziona con dati di prova salvati solo nel browser: password supervisori `demo`, codici operatori `DEMO-0001` … `DEMO-0008`.

## Messa in funzione

### 1. Progetto Firebase

1. Vai su [console.firebase.google.com](https://console.firebase.google.com) → **Crea un progetto** (es. *tgi-disponibilita*). Google Analytics non serve.
2. **Build → Firestore Database → Crea database** → località **europe-west8 (Milano)** → *modalità di produzione*.
3. **Firestore → Regole**: sostituisci tutto il testo con il file unico delle regole (vedi [*Regole di Firestore*](#regole-di-firestore)) e **Pubblica**. L'email dell'admin iniziale è già dentro; gli altri supervisori si aggiungono dalla piattaforma, *Settings → Users*.
4. **Build → Authentication → Inizia → Email/password** → abilita (solo la prima opzione) → Salva.
5. **Authentication → Impostazioni → Domini autorizzati**: aggiungi `fulvioferrara1984-hub.github.io`.
6. **Impostazioni progetto (⚙️) → Le tue app → `</>` (Web)**: registra l'app (*Disponibilità*, senza Hosting) e copia l'oggetto `firebaseConfig`.

Gli account dei supervisori non si creano in console: ognuno lo crea da sé al primo accesso (punto 5 qui sotto).

### 2. Configurazione del sito

In [`app/config.js`](app/config.js):

```js
window.DO_CONFIG = {
  FIREBASE: { apiKey: '…', authDomain: '…', projectId: '…', storageBucket: '…', messagingSenderId: '…', appId: '…' },
  ADMIN_INIZIALE: 'fferrara@tgisport.com',
  SITO: 'https://fulvioferrara1984-hub.github.io/TGISport_Disponibilita/',
  EMAIL_URL: 'https://script.google.com/macros/s/…/exec',
  EMULATORI: false,
};
```

### Aggiornamenti successivi

Quando cambiano le regole di Firestore (nel file unico, vedi [*Regole di Firestore*](#regole-di-firestore)) o lo script unico (`UnionePiattaforme/backend/Codice.gs`, vedi [*Script delle email*](#script-delle-email)), l'ordine è **sito → regole → script**:

1. **sito** (push su `main`): la pagina nuova funziona anche con le regole vecchie;
2. **regole**, quando il sito nuovo è online (GitHub Pages lo pubblica in un paio di minuti; i telefoni possono tenere la pagina vecchia fino a 10 minuti): pubblicarle prima disconnetterebbe chi ha ancora la pagina vecchia;
3. **script**: fino a quel momento le email partono con il testo precedente (per esempio senza la fine turno).

Dopo **ogni** pubblicazione del sito, **ricaricare la dashboard** su ogni computer dei supervisori (o chiudere e riaprire la scheda) prima di salvare impostazioni o esportare il Riepilogo: una scheda rimasta aperta da prima continua a usare la versione vecchia. Dalla versione 22 le pagine aperte (dashboard e pagina operatori) se ne accorgono da sole: in alto compare *È uscita una nuova versione del sito* con il tasto **Ricarica** (controllo quando si torna sulla scheda e ogni 15 minuti).

Come pubblicarli:

- **regole**: dal file unico della piattaforma, come in [*Regole di Firestore*](#regole-di-firestore) (mai il file di questo repository);
- **script**: incolla il codice nell'editor di Apps Script, salva, poi **Esegui il deployment → Gestisci deployment → ✏️ → Nuova versione** (l'URL resta lo stesso).

### 3. Script per le email

Nell'editor di Apps Script: sostituisci il codice con lo script unico (`UnionePiattaforme/backend/Codice.gs`, vedi [*Script delle email*](#script-delle-email)), metti l'ID del progetto Firebase in `FIREBASE_PROJECT_ID`, aggiorna il manifest con `UnionePiattaforme/backend/appsscript.json` (Impostazioni progetto → *Mostra il file manifest*). Poi **Esegui il deployment → Gestisci deployment → ✏️ → Versione: Nuova versione → Esegui il deployment** e accetta le nuove autorizzazioni. L'URL resta lo stesso.

L'app web va pubblicata con *Esegui come: Me* e *Chi ha accesso: Chiunque*: le richieste vengono comunque rifiutate se chi chiama non è un supervisore o un operatore attivo.

### Promemoria automatici

Da fare una volta, nell'ordine:

1. **Firebase**: l'account Google che possiede lo script deve poter leggere i dati. [Console Firebase](https://console.firebase.google.com/) → progetto **tgi-availability** → ⚙️ accanto a *Panoramica del progetto* → **Impostazioni progetto** → scheda **Utenti e autorizzazioni** → **Aggiungi membro** → email dell'account dello script → ruolo **Editor** → **Aggiungi membro**. Se script e Firebase sono dello stesso account, niente da fare.
2. **Script**: incolla lo script unico (`UnionePiattaforme/backend/Codice.gs`, vedi [*Script delle email*](#script-delle-email)) e il manifest `UnionePiattaforme/backend/appsscript.json`, salva, scegli **attivaPromemoria** nel menu delle funzioni accanto a *Debug* e premi **Esegui**; accetta le autorizzazioni nuove (dati di Firestore e attivatori). Nel registro devono comparire:
   - `Firebase: lettura riuscita.`
   - `Anteprima di oggi, nessuna email spedita: …` (chi riceverebbe un promemoria oggi)
   - `Invio giornaliero attivo tra le 8 e le 9 (nuovo tentativo alle 11) · promemoria accesi, 3 giorni prima …`

   Se invece compare *aggiungilo come Editor del progetto*, il passo 1 non è ancora attivo: aspetta qualche minuto e riesegui. Poi **Esegui il deployment → Gestisci deployment → ✏️ → Nuova versione**.
3. **Sito**: pubblicazione normale. Prima dell'aggiornamento dello script la dashboard scrive *Script delle email da aggiornare*.
4. **Dashboard**: **Impostazioni → Notifiche email** → *Promemoria automatici ogni mattina* e *Giorni prima dell'evento* → **Salva** (salva anche l'indirizzo usato per i link delle email). La riga sotto mostra l'ultimo promemoria partito.

Per sospenderli basta togliere la casella; per fermare del tutto l'invio giornaliero: editor di Apps Script → ⏰ **Attivatori** → elimina *inviaPromemoria*. `attivaPromemoria` si può rieseguire quando si vuole: non crea doppioni.

### Deployment on-site

Ordine come per ogni aggiornamento, **sito → regole → script**:

1. **Sito**: finché le regole nuove non sono pubblicate la pagina operatori non mostra le richieste on-site (senza errori) e la dashboard avvisa *On-site non disponibile: pubblica le nuove regole di Firestore*.
2. **Regole**: pubblica il file unico delle regole (vedi [*Regole di Firestore*](#regole-di-firestore)). Le regole controllano posti, ruolo on-site, richiesta aperta e primo giorno: due operatori non possono prendere lo stesso ultimo posto.
3. **Script**: nuova versione dello script unico (`UnionePiattaforme/backend/Codice.gs`, vedi [*Script delle email*](#script-delle-email)) (*Gestisci deployment → ✏️ → Nuova versione*). Prima, le email delle richieste on-site non partono e la dashboard lo segnala dopo l'invio.
4. **Dashboard**: in **Operatori → Modifica** imposta *On-site: TL / OP* per chi può andare in trasferta, e controlla la **Tariffa on-site** in Impostazioni.

### Backup settimanale

Ordine **sito → script**, nessuna regola di Firestore da cambiare e nessuna nuova autorizzazione:

1. **Sito**: pubblicazione normale; in **Impostazioni → Notifiche email** compaiono la casella *Backup settimanale*, la riga *Ultimo backup* e il tasto *Invia un backup adesso* (spenti finché lo script non è aggiornato).
2. **Script**: incolla lo script unico (`UnionePiattaforme/backend/Codice.gs`, vedi [*Script delle email*](#script-delle-email)), salva, poi **Esegui il deployment → Gestisci deployment → ✏️ → Nuova versione**.
3. **Attivazione** (una volta): nell'editor scegli **attivaPromemoria** e premi **Esegui**. Nel registro compare anche `Backup ogni venerdì tra le 18 e le 19 · backup acceso`.
4. **Prova**: in dashboard premi **Invia un backup adesso** e controlla che l'email arrivi con il file Excel allegato.

Dalla versione 27 del sito lo script (nuova versione da pubblicare come sopra, senza rieseguire *attivaPromemoria*) aggiunge al backup telefono di reperibilità, giorni di blocco e gli ID degli operatori, non rispedisce un backup chiesto di nuovo entro 2 minuti agli stessi indirizzi (la dashboard dice *Backup già inviato alle …*), fa un solo giro di promemoria alla volta e manda al massimo un'email on-site al minuto per operatore e deployment.

Dalla versione 28 il backup contiene anche le **disponibilità** degli operatori e i dati per **ripristinare gli on-site**, e una copia di ogni file resta su **Google Drive**:

1. **Sito**: pubblicazione normale.
2. **Script**: incolla lo script unico (`UnionePiattaforme/backend/Codice.gs`, vedi [*Script delle email*](#script-delle-email)) **e** `UnionePiattaforme/backend/appsscript.json` (Impostazioni del progetto → *Mostra il file manifest «appsscript.json»* nell'editor), salva.
3. **Servizio Drive** (una volta): nell'editor, accanto a **Servizi** premi **+**, scegli **Drive API** (versione v3) e **Aggiungi**: il progetto automatico dello script non si apre dalla console di Google, ma così il servizio si accende da solo (il manifest del repository lo tiene già acceso).
4. **Autorizzazione Drive** (una volta): nell'editor scegli **autorizzaDrive** e premi **Esegui**; Google chiede il permesso di vedere e gestire **solo i file creati dallo script** (non il resto del Drive). Nel registro compare `Cartella «Backup Disponibilità Ops» pronta su Drive: …` con il link. Fallo **subito dopo aver salvato il manifest**: finché il permesso non è dato, anche le esecuzioni automatiche dello script (promemoria compresi) possono fermarsi. Se il registro dice *Drive API has not been used in project … or it is disabled*, manca il passo 3: aggiungi **Drive API** dai Servizi e riesegui *autorizzaDrive* dopo un paio di minuti.
5. **Esegui il deployment → Gestisci deployment → ✏️ → Nuova versione**.
6. **Prova**: **Invia un backup adesso**; in Impostazioni la riga dice *… · copia su Drive* e il file compare nella cartella. Si tengono gli ultimi 52 backup, i più vecchi vanno nel cestino di Drive.

Rieseguire *attivaPromemoria* non serve; se lo si fa, gli attivatori già presenti restano come sono (prima venivano ricreati e, dentro la fascia delle 8, quel giorno il giro saltava).

### Accessi in sola visualizzazione

Ordine **sito → regole**, lo script delle email non cambia:

1. **Sito**: finché le regole nuove non sono pubblicate i colleghi non riescono a entrare e la dashboard avvisa *Accessi in sola visualizzazione non disponibili: pubblica le nuove regole di Firestore*.
2. **Regole**: pubblica il file unico delle regole (vedi [*Regole di Firestore*](#regole-di-firestore)).
3. **Dashboard**: ricaricala su ogni computer dei supervisori, poi aggiungi i colleghi da **Impostazioni → Accessi in sola visualizzazione** e manda a ciascuno l'invito con **Invia mail**.

### Richiesta di disponibilità per evento

Ordine come per ogni aggiornamento, **sito → regole → script**:

1. **Sito**: finché le regole nuove non sono pubblicate la pagina operatori non mostra le richieste per evento (senza errori), la dashboard avvisa *Richieste per evento non disponibili: pubblica le nuove regole di Firestore* e il tasto *Chiedi disponibilità* risponde *Pubblica le nuove regole di Firestore (vedi README).*
2. **Regole**: pubblica il file unico delle regole (vedi [*Regole di Firestore*](#regole-di-firestore)). Le regole lasciano a ciascun operatore solo la propria risposta, con la richiesta aperta e fino al giorno dell'evento.
3. **Indice** (una volta): Firebase → Firestore Database → **Indici** → *Composito* → **Crea indice**: raccolta `richiesteEvento`, campi `destinatari` *Array contains* ed `evento.data` *Crescente*, ambito *Raccolta* → **Crea** (pronto in pochi minuti). Senza l'indice la pagina operatori funziona lo stesso, ma legge anche le richieste passate.
4. **Script**: nuova versione dello script unico (`UnionePiattaforme/backend/Codice.gs`, vedi [*Script delle email*](#script-delle-email)) (*Gestisci deployment → ✏️ → Nuova versione*). Prima, le email delle richieste per evento non partono e la dashboard lo segnala dopo l'invio.
5. **Dashboard**: ricaricala su ogni computer dei supervisori.

### Turni Remote TL e Remote Support

Ordine **sito → script**, nessuna regola di Firestore da cambiare:

1. **Sito**: subito dopo la pubblicazione **ricarica (o chiudi) la dashboard su ogni computer dei supervisori**, anche le schede rimaste aperte in secondo piano: una dashboard della versione precedente toglierebbe il ruolo Remote Support a chi modifica e riscriverebbe le richieste per evento dei turni. Le pagine in primo piano mostrano anche *È uscita una nuova versione del sito*: premere **Ricarica**.
2. **Script**: nuova versione dello script unico (`UnionePiattaforme/backend/Codice.gs`, vedi [*Script delle email*](#script-delle-email)) (*Gestisci deployment → ✏️ → Nuova versione*). Prima, i promemoria ignorano i turni Remote Support e le email dei turni usano ancora i nomi vecchi.
3. **Dashboard**: in **Operatori → Modifica** scegli *Remote Support* per chi fa quei turni; in **Impostazioni → Competizioni e sport** controlla colore, compenso e durata delle righe *Remote TL* e *Remote Support*.

### Messaggi tra operatori e supervisori

Ordine **regole → sito → script**:

1. **Regole**: pubblica il file unico delle regole (vedi [*Regole di Firestore*](#regole-di-firestore)) (nuova raccolta `messaggi`: ogni operatore legge solo i suoi messaggi e scrive solo sulle sue convocazioni inviate e sui deployment mandati a lui). Prima del sito: senza le regole nuove i messaggi non si leggono né si scrivono.
2. **Sito** (versione 35), poi ricarica la dashboard su ogni computer dei supervisori.
3. **Script**: nuova versione dello script unico (`UnionePiattaforme/backend/Codice.gs`, vedi [*Script delle email*](#script-delle-email)) (*Gestisci deployment → ✏️ → Nuova versione*). Prima, i messaggi funzionano ma le email (ai supervisori per i messaggi degli operatori, all'operatore per le risposte) non partono.
4. **Prova**: un messaggio da un operatore di prova e la risposta di un supervisore, con le due email.

### Building nelle convocazioni

Ordine **sito → script**, regole di Firestore invariate (la dashboard legge gli eventi della piattaforma, che i supervisori già leggono; nessuna scrittura nelle raccolte della piattaforma):

1. **Sito** (versione 36): subito dopo la pubblicazione **ricarica la dashboard su ogni computer dei supervisori**, anche le schede rimaste aperte in secondo piano: una dashboard della versione precedente non conosce il campo `building` e invierebbe le convocazioni senza building. Alla prima apertura di **Convocazioni** le partite già inviate e ancora da giocare (da oggi in poi; quelle passate non lo ricevono) ricevono il building dall'evento della piattaforma **senza tornare da inviare** (nello storico: *Building dalla piattaforma*); da allora, se il building dell'evento cambia, la convocazione torna **da inviare**.
2. **Script**: nuova versione dello script unico (`UnionePiattaforme/backend/Codice.gs`, vedi [*Script delle email*](#script-delle-email)) (*Gestisci deployment → ✏️ → Nuova versione*). Prima, le email di convocazione e i promemoria non riportano il building (la pagina dell'operatore sì).
3. **Prova**: una partita assegnata con le stesse squadre di un evento della piattaforma mostra *building T1* in **Invia convocazioni**, e l'email e la pagina dell'operatore lo riportano.

### Email di annullamento agli operatori

Ordine **sito → script**, regole di Firestore invariate (lo script rilegge convocazione, deployment e operatori con il gettone del supervisore che annulla; nessun campo nuovo):

1. **Sito** (versione 51), poi ricarica la dashboard su ogni computer dei supervisori. Finché lo script non è aggiornato l'annullamento si salva ma l'email non parte, e la dashboard lo dice: «Evento annullato, ma l'email non è partita: Script delle email da aggiornare (vedi README). Avvisa tu l'operatore.»
2. **Script**: nuova versione dello script unico (`UnionePiattaforme/backend/Codice.gs`, azione `emailAnnullamento`, vedi [*Script delle email*](#script-delle-email)) (*Gestisci deployment → ✏️ → Nuova versione*).
3. **Prova**: annulla una convocazione inviata a te stesso (o a un operatore di prova) e non ancora iniziata: arriva «Annullata: …» e la dashboard mostra «Email di annullamento inviata a …». *Ripristina evento* la riporta **da inviare**.

Non partono email per gli annullamenti fatti dal giro della piattaforma (partite non ancora inviate), per chi aveva rifiutato, per le convocazioni già iniziate né per *Elimina*. Spec: `UnionePiattaforme/docs/superpowers/specs/2026-12-18-email-annullamento-operatori-design.md`.

### Passo degli operatori sulla piattaforma

Ordine **sito della piattaforma → script → Disponibilità Ops** (versione 55), regole di Firestore invariate. Dopo la pubblicazione **ricarica la dashboard su ogni computer dei supervisori**: una scheda della versione precedente salva come sempre ma non avvisa la piattaforma, e il passo si aggiorna solo la mattina dopo. La messa in funzione (spunta sulle serie e primo giro) è nel README della piattaforma, *Pubblicazione*. Spec: `UnionePiattaforme/docs/superpowers/specs/2026-12-29-passo-operatori-automatico-design.md`.

### Partite remote dalla piattaforma

Ordine **siti → regole → ponte**, lo script delle email non cambia. Prima di pubblicare conviene una prova a secco in sola lettura (script `ponte/prova-partite-remote.ts` di UnionePiattaforme, istruzioni in `ponte/LEGGIMI.md` di quel repository): al primo giro le partite già incollate a mano nei prossimi 35 giorni si collegano tutte insieme, e quelle inviate con un orario diverso dal KO della piattaforma tornano *da inviare*. Con le regole vecchie la lettura di `configurazione/eventi` è negata ai supervisori che non sono staff della piattaforma: per loro il giro non parte e la dashboard funziona come oggi.

1. **Sito** (versione 39), poi ricarica la dashboard su ogni computer dei supervisori. Alla prima apertura di **Convocazioni** il giro crea, collega e allinea le partite dei prossimi 35 giorni; le partite già inviate non tornano da inviare se non cambia ciò che vede l'operatore.
2. **Prova**: un evento REMOTE confermato della piattaforma compare come partita da assegnare; un'altra con le stesse squadre si collega da sola; un dubbio resta nel riquadro **Partite remote dalla piattaforma**.

### Ingresso unico con la piattaforma

Ordine **Disponibilità Ops (versione 56) → sito della piattaforma → regole**, lo script delle email non cambia. Dalla versione 56 chi è supervisore lo dice il ruolo nella piattaforma, sia nella pagina sia nelle regole. Le notifiche del browser e il nome mostrato agli operatori sono legati all'indirizzo: all'indirizzo nuovo ogni supervisore li reimposta una volta per computer.

### Outlook come app di posta

Il tasto **Invia mail** (codice personale di un operatore) apre una nuova email nell'app di posta predefinita del computer, già compilata. Perché sia Outlook:

- **Mac**: Outlook → **Impostazioni** (o **Preferenze**) → **Generali** → **Imposta come predefinita**; in alternativa app **Mail** → Impostazioni → Generali → *Lettore email predefinito* → Microsoft Outlook.
- **Windows 11**: Start → **Impostazioni → App → App predefinite** → nel campo in alto scrivi **MAILTO** → scegli **Outlook**.
- **Windows 10**: Start → **Impostazioni → App → App predefinite → Posta elettronica** → **Outlook**.

Prova: aprendo `mailto:prova@esempio.it` dal browser deve aprirsi una nuova email in Outlook.

### 4. GitHub Pages

Repository → **Settings → Pages** → *Deploy from a branch* → `main` / `(root)`.

- operatori: `https://fulvioferrara1984-hub.github.io/TGISport_Disponibilita/`
- supervisori: `https://tgi-availability.web.app/availability/` (il vecchio `https://fulvioferrara1984-hub.github.io/TGISport_Disponibilita/admin.html` rimanda lì)

### 5. Primo accesso dei supervisori

1. Un admin della piattaforma aggiunge il supervisore in *Settings → Users* con ruolo Ops o Admin. Chi non ha ancora un account apre la dashboard → **Primo accesso? Crea la tua password** → email TGI Sport e password scelta. Arriva un'email di Firebase con il link per confermare l'indirizzo (guardare anche nello spam); dopo il clic si entra con email e password.
2. **Impostazioni**: email dei supervisori che ricevono la notifica a ogni invio (possono essere anche solo alcuni).
3. **Operatori → + Nuovo operatore**: compare il **codice personale** con il **link d'invito** (*Copia messaggio d'invito* per WhatsApp). Il codice si vede una volta sola; se l'operatore lo perde, *Nuovo codice* (il vecchio smette subito di funzionare).

## Ripristinare da un backup

Ogni venerdì tra le 18 e le 19 i supervisori ricevono `Backup_TGI_Sport_<data>.xlsx` (fogli **Convocazioni**, **On-site**, **Operatori**, **Impostazioni**, **Disponibilità**), con tutti gli eventi della stagione, anche annullati e da assegnare; una copia resta nella cartella *Backup Disponibilità Ops* di Google Drive (per ripristinare da lì, scarica il file e importalo come sotto). Per ripristinare: **Impostazioni → Importa dal file Excel** → scegli il file. L'importazione riconosce il backup (colonna *ID evento*):

- gli eventi tornano con il loro ID, stato, tipo (partita, Remote TL, Remote Support), gettone maggiorato, «da sostituire», motivo del rifiuto e orari scritti a mano; le convocazioni già inviate tengono gli orari dati all'operatore; quelli già presenti tornano come nel backup (**le modifiche fatte dopo quella data si perdono**: lo storico resta, con *Ripristinato dal backup del …*), quelli che mancano si ricreano; quelli che non sono nel file non si toccano;
- le **partite collegate alla piattaforma** tornano libere: il backup non ha il collegamento né le ore prima e dopo della piattaforma, quindi fino al giro successivo la dashboard calcola ritrovo e fine con le ore di Disponibilità. Il giro le ricollega (stesso giorno e stesse squadre, altrimenti *da collegare*) e riprende le ore della piattaforma; una convocazione già inviata torna **da inviare** solo se ritrovo o fine sono diversi da quelli dati all'operatore (dalla versione 53);
- gli operatori si riconoscono per ID (colonna *ID* del foglio Operatori e *ID operatore* di Convocazioni, anche se nel frattempo hanno cambiato nome), poi per nome: dei presenti cambia solo ciò che è diverso nel backup (mai con un campo vuoto), e l'anteprima elenca ogni cambiamento, compreso un accesso riattivato; i nuovi tornano con il loro ID e arrivano senza codice;
- tariffe, notturno, sport, competizioni e mansioni, telefono di reperibilità e giorni di blocco tornano come nel file;
- le **disponibilità** tornano giorno per giorno come nel file; i giorni che non sono nel file restano come sono; le righe con un operatore che non c'è più (né nella piattaforma né nel foglio Operatori) si saltano e l'anteprima le conta;
- i **deployment on-site** presenti tornano come nel backup (giorni, posti, destinatari, chi ha accettato o rifiutato, stato, compenso), quelli che mancano si ricreano, gli altri non si toccano. Nei backup precedenti alla versione 28 il foglio On-site non ha gli ID: lì i deployment non si reimportano.

## Importare il file Excel della stagione

**Impostazioni → Importa dal file Excel** → scegli `Convocazioni_Operatori_2026-27.xlsx`. Il file viene letto solo nel browser; prima di importare compare un'anteprima.

- operatori (ruolo Remote TL a chi ha fatto turni *Supporto* o *Remote TL*, Remote Support a chi ha fatto turni *Remote Support*; il ruolo si alza soltanto; contratto dal foglio Impostazioni), tariffe, sport e competizioni;
- ogni riga del foglio Convocazioni diventa un evento: *Supporto* o *Remote TL* → turno Remote TL; *Remote Support* → turno Remote Support (per entrambi il ritrovo è 4 ore prima dell'orario della riga); *Deleted* → annullato (con lo storico di chi è stato tolto); *Cambiare …* → da sostituire; *Gettone maggiorato* → maggiorato; le partite di Europa e Conference League segnate come Champions passano alla loro competizione; con operatore e CONFERMA = SI → confermato, altrimenti in attesa di conferma;
- le assenze diventano giorni *Non disponibile* (senza toccare ciò che l'operatore ha già indicato).

Ripetere l'importazione aggiorna gli stessi eventi senza duplicarli. Gli operatori importati arrivano **senza codice**: crealo dalla scheda Operatori (*Crea codice*) quando li inviti.

## Uso quotidiano

- **Operatori**: aprono il link, scelgono lo stato per ogni giorno (scorciatoie *Tutta la settimana* e *Copia settimana precedente*), premono **Invia ai supervisori**. Con **Settimana | Mese** passano alla vista mensile: un tocco su un giorno apre il pannello con i tre stati, gli orari e *Cancella*; *Tutto il mese* vale per i giorni ancora modificabili; il telefono ricorda la vista scelta. Toccare di nuovo lo stato già scelto non lo toglie (per svuotare un giorno c'è *Cancella*); un *Parziale* senza orari chiede conferma prima dell'invio. Possono compilare fino a 12 settimane in avanti; i giorni passati non si modificano. Le modifiche non inviate restano salvate sul telefono.
- **Supervisori**: la dashboard si aggiorna da sola appena un operatore invia (badge su *Aggiornamenti*, avviso a schermo e, se attivate, notifiche del computer). Clic sull'intestazione di un giorno → pannello **Convocazione**; *Scrivi email ai selezionati* apre il programma di posta con tutti in Ccn.
- **Richiedi disponibilità**: periodo (scorciatoie per questa settimana, la prossima, le prossime 2 o 4), messaggio facoltativo e operatori (già selezionati quelli a cui mancano giorni). Ogni operatore vede la richiesta in cima alla sua pagina, con i giorni richiesti evidenziati, e riceve un'email con il link. In **Aggiornamenti** c'è l'avanzamento, *Sollecita chi manca*, il messaggio per WhatsApp e *Chiudi*.
- **Esporta CSV** scarica la settimana in vista (si apre con Excel).
- **Convocazioni**: la settimana va da martedì a lunedì (una giornata di campionato in una sola vista); ogni competizione ha il suo colore (automatico, modificabile in *Impostazioni → Competizioni e sport*), l'on-site è sempre viola. Ogni giorno ha *+ Remote TL*, *+ Remote Support* e *+ partite*; il menu dell'operatore mostra solo chi ha il ruolo adatto. *Invia convocazioni* elenca quelle pronte per operatore: si tolgono le spunte a quelle da tenere per dopo. **Calendario** apre il mese a schermo intero: verde confermato, blu in attesa di conferma, arancione senza operatore, rosso senza operatore a ridosso (finestra di blocco); passando col mouse (o toccando) si vedono i dettagli, un clic porta alla settimana o alla scheda on-site.
- **On-site**: *Convocazioni → + On-site* → primo e ultimo giorno (si può togliere un giorno), attività di ogni giorno con la partita per gli MD, luogo, sport, posti TL/OP, compenso proposto e destinatari (gli abilitati, con l'avviso se hanno convocazioni remote in quei giorni). Gli operatori rispondono *Accetto* / *Non posso* dalla loro pagina; chi ha convocazioni remote inviate negli stessi giorni deve prima chiamare. I giorni del deployment compaiono nel calendario: clic sulla riga → scheda con risposte, *Togli*, *Modifica*, *Chiudi richiesta* e *Annulla deployment*. Le presenze e i compensi on-site entrano nel Riepilogo e in *Esporta mese*.
- **Chiedi disponibilità** (per un solo evento): nella finestra dell'evento (⋯) di una partita o di un turno Remote TL / Remote Support ancora senza operatore (o rifiutato, o da sostituire) → elenco degli operatori che possono fare l'evento (secondo il ruolo) con disponibilità del giorno, altri turni e on-site; già spuntati i disponibili e parziali liberi non ancora interpellati → messaggio facoltativo → *Chiedi a N operatori*. Gli operatori trovano in cima alla loro pagina *Ti chiediamo se sei disponibile* e rispondono *Sì, sono disponibile* o *No* (anche via email con il link). Le risposte compaiono nella finestra dell'evento (*Sì: … · No: … · In attesa: N*, con *(prima della modifica)* se l'evento è cambiato dopo), in **Aggiornamenti** e, per i Sì, per email ai supervisori; nel menu di assegnazione chi ha detto sì sale in cima con *✓ ha detto sì*.
- **Promemoria**: ogni mattina, se ci sono convocazioni da sistemare nei prossimi giorni, arrivano le email (agli operatori solo le loro convocazioni da confermare, con il numero di reperibilità). Un operatore senza email o disattivato compare nel riepilogo dei supervisori con la nota *(senza email)* o *(disattivato)*.
- **Colleghi in sola visualizzazione**: **Impostazioni → Accessi in sola visualizzazione** → email → **Aggiungi**, poi **Invia mail** (apre Outlook con il link e le istruzioni). Il collega entra dalla dashboard con *Crea account* e quella email, conferma l'indirizzo e poi entra con la sua password: vede solo Convocazioni, Riepilogo (con gli importi e l'Excel) e Operatori, senza tasti di modifica. **Togli** gli toglie l'accesso subito; se ha la pagina aperta, esce appena la pagina riceve un aggiornamento dei dati (al più tardi quando la ricarica).
- **Messaggi**: l'operatore tocca **💬 Scrivi ai supervisori** su una convocazione (anche prima di confermare) o su un deployment on-site e scrive (massimo 500 caratteri); un messaggio non conferma e non rinuncia. I supervisori lo trovano in **Aggiornamenti** (*Rispondi*), per email e con 💬 sull'evento in Convocazioni, nel calendario e sugli on-site, finché qualcuno risponde o lo segna come letto. Si risponde anche dalla finestra dell'evento (*Messaggi con …*) e dalla scheda on-site (💬 accanto a ogni persona); il supervisore può scrivere per primo dopo l'invio della convocazione. Al primo messaggio la dashboard chiede il nome del supervisore (lo vedono gli operatori) e lo ricorda sul computer. Su convocazioni e deployment annullati la conversazione si legge soltanto; chi è in sola visualizzazione legge le conversazioni ma non scrive.
- **Password dimenticata**: nella schermata di accesso, scrivere l'email e premere *Password dimenticata?*: arriva un'email per sceglierne una nuova.
- **Aggiungere o togliere un supervisore**: dalla piattaforma, *Settings → Users*: ruolo Admin o Ops, attivo. Togliendo il ruolo o disattivando la persona l'accesso si chiude subito, anche con la dashboard aperta. Le email ai supervisori si scelgono a parte, in **Impostazioni**.

## Sicurezza

- Le regole di Firestore ricontrollano a ogni lettura e scrittura chi è l'utente: *Nuovo codice* e la disattivazione di un operatore hanno effetto immediato.
- Un supervisore entra solo dopo aver confermato il proprio indirizzo: chi si registrasse con la sua email non riceverebbe il link.
- Firebase blocca da solo i tentativi di accesso ripetuti.
- I colleghi in sola visualizzazione leggono solo i dati delle tre schede (non gli Aggiornamenti né le richieste per periodo) e non possono scrivere nulla: lo controllano le regole di Firestore, non solo la pagina.
- Uscendo (*Esci*) si cancella anche la copia dei dati salvata sul dispositivo; sotto la piattaforma si esce da tutte e due, da qualunque parte si esca.
- Le email partono dall'account Google che ha pubblicato lo script (limite di Google: 100 al giorno con Gmail, 1500 con Google Workspace); le notifiche ai supervisori sono al massimo una al minuto per operatore.
- Il compenso on-site sta in un archivio che leggono solo i supervisori (`onsiteRiservato`): agli operatori non arriva mai, nemmeno nelle email.
- Per i promemoria lo script legge Firestore con il proprio account, fuori dalle regole di sicurezza, nel giro del mattino. Con lo stesso account aggiorna il passo degli operatori sulla piattaforma (mai le raccolte di Disponibilità), dopo aver verificato chi lo chiede; le altre richieste che arrivano dalle pagine continuano a usare l'accesso di chi le manda.

## Prove in locale

Con l'emulatore di Firebase (serve Java): `npx firebase-tools emulators:start --config firebase/firebase.json --project demo-tgi` e `EMULATORI: true` in `app/config.js`. Le regole dell'emulatore sono quelle del file unico (collegamento `firebase/regole-uniche.rules` verso la cartella `UnionePiattaforme` accanto a questa). Con gli emulatori la pagina non chiama lo script per il passo degli operatori: nella console si legge il comando da lanciare nella cartella della piattaforma.

## File

| File | Contenuto |
|---|---|
| `index.html`, `app/operatore.js` | pagina operatori |
| `admin.html`, `app/admin.js` | dashboard supervisori |
| `app/dati-firebase.js` | accessi e dati su Firebase |
| `app/demo.js` | archivio di prova nel browser (senza Firebase) |
| `app/comune.js` | date, avvisi, accesso, email |
| `app/regole.js` | ritrovo, notturno, gettoni, stagione |
| `app/calendario.js` | calendario mensile a schermo intero delle Convocazioni |
| `app/richieste-evento.js` | richieste di disponibilità per un evento: allineamento con l'evento, stato per l'operatore, riepilogo delle risposte |
| `app/messaggi.js` | messaggi tra operatori e supervisori: conversazioni, segni 💬 e pannello della conversazione (entrambe le pagine) |
| `app/partite-piattaforma.js`, `app/partite-piattaforma-admin.js` | partite remote dalla piattaforma: il giro (funzioni pure) e, nella dashboard, le scritture in transazione e il riquadro dei casi dubbi |
| `app/building.js` | building delle convocazioni remote: abbinamento con gli eventi della piattaforma (funzioni pure: building di una partita, giorni da leggere, convocazioni da rimandare o da completare) |
| `app/passi-piattaforma.js` | passo degli operatori sulla piattaforma (dalla versione 55): quali campi contano e la coda che riunisce gli avvisi ravvicinati allo script (entrambe le pagine) |
| `app/annullamenti.js` | annullamenti con l'email all'operatore (dalla versione 51): chi avvisare, ripristino che torna «da inviare», testi di conferme e avvisi, chiamata allo script |
| `app/agenda.js` | «Aggiungi al calendario» della pagina operatori: file .ics e link di Google Calendar |
| `app/onsite.js`, `app/onsite-admin.js` | deployment on-site: calcoli (giorni, posti, presenze, compensi) e richiesta/scheda nella dashboard |
| `app/convocazioni.js`, `app/riepilogo.js`, `app/impostazioni.js` | schede Convocazioni, Riepilogo, regole e importazione |
| `app/config.js` | collegamento a Firebase e allo script delle email |
| `app/stile.css`, `Logo/`, favicon | grafica allineata alla piattaforma TGI Sport: tema scuro di partenza e tema chiaro sulle stesse variabili, con gli stessi valori della piattaforma (contrasto e colori provati da `test/stile.test.js`), Hanken Grotesk con cinque grandezze (12, 14, 16, 20, 28 px) uguali su computer e telefono; il logo bianco è copiato dalla piattaforma |
| `app/tema.js` | tema scuro o chiaro: la scelta resta nel browser (`localStorage`, chiave `do-tema`), mai su Firestore, e vale per quel dispositivo |
| `app/menu.js` | menu laterale dei supervisori: voce attiva, barra della pagina, chi è entrato e cassetto sotto i 1024 px |
| `app/font/` | carattere Hanken Grotesk e Barlow Condensed inclusi nel sito (nessuna richiesta a Google Fonts), licenza in `OFL.txt` |
| `firebase/` | configurazione dell'emulatore; `firestore.rules` è solo un rimando al file unico delle regole (vedi [*Regole di Firestore*](#regole-di-firestore)) |
| `backend/` | `Codice.gs` è solo un rimando allo script unico delle email e dei promemoria (vedi [*Script delle email*](#script-delle-email)) |
| `test/` | prove automatiche: `node --test test/*.test.js` (le prove dello script stanno nella piattaforma) |
