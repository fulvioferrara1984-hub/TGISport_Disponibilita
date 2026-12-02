# Notturno sull'orario della partita

Data: 2026-12-02. Modifica piccola: descrizione breve.

## Perché

Oggi il gettone notturno scatta quando il **ritrovo** cade nella fascia di notte di Impostazioni (22:00–06:00). Il ritrovo però cambia con il tipo di evento (ore prima di ogni competizione, anticipo generale): la stessa partita alle 23:30 è diurna con 4 ore di anticipo e notturna con 1. Fulvio vuole che conti l'**orario della partita**, che è sempre lo stesso e più preciso.

## Obiettivi

- Partite dal **1° dicembre 2026** (giorno della partita, `e.data >= '2026-12-01'`): notturno se l'orario della partita cade nella fascia notte.
- Partite fino al **30 novembre 2026**: restano calcolate sul ritrovo, come oggi. I mesi passati del Riepilogo non cambiano.
- Lo stesso calcolo, con la stessa data, nella copia della piattaforma (costi operatori), così i due totali tornano uguali.
- In Impostazioni → Tariffe e regole la scritta diventa «Notturno: partita dalle … alle …», con una nota breve «fino al 30/11/2026 contava il ritrovo».

## Cosa cambia in pratica (con 4 ore di anticipo)

- Partite che iniziano tra le 22:00 e le 01:59 (es. 23:30, ritrovo 19:30): diventano notturne.
- Partite che iniziano tra le 06:00 e le 09:59 (es. 08:00, ritrovo 04:00): non sono più notturne.
- Fulvio l'ha visto e conferma.

## Regole decise

- Il giorno che decide è quello della partita: una partita di martedì 1/12 alle 02:00 con ritrovo lunedì 30/11 alle 22:00 segue già la regola nuova.
- **Turni Remote TL e Remote Support:** non hanno un orario di partita (`orario: ''`), solo l'inizio del turno (salvato come ritrovo). Per loro conta l'inizio del turno, prima e dopo il 1/12: non cambia nulla.
- **Partita senza orario** dal 1/12: mai notturna, anche se ha un ritrovo scritto a mano.
- Competizioni con compenso Notturno, Maggiorato o Dimezzato: invariate (il tipo della competizione vale prima della fascia, come oggi).

## Approcci considerati

1. **Data fissa nel sito (scelto).** Il calcolo guarda il giorno della partita e sceglie ritrovo o orario. Niente da fare in Impostazioni; la data si cambia solo con una nuova versione del sito.
2. **Nuova scelta nelle regole con data** («Notturno calcolato su: partita / ritrovo»). Visibile in Regole precedenti, ma costa Impostazioni, backup, ripristino e piattaforma, più un passo per Fulvio, per una scelta che non cambierà più. Scartato.

## Fuori dal lavoro

- Dati salvati, regole di Firebase e script (backup ed email) non cambiano: le colonne «Notturno dalle / alle» del backup restano quelle.
- La fascia (22:00–06:00) resta quella di Impostazioni e delle regole datate.
- Il cambio dell'anticipo continua a chiedere «da quando valgono»: serve ancora per le partite fino al 30/11.

## Dove

- `app/regole.js`: `notturno(e, regole)` (usato da `gettone` e dalla scritta «notturno» in Convocazioni); commenti che dicono «se il ritrovo è di notte».
- `admin.html`: etichetta «Notturno: ritrovo dalle» e la nota.
- `README.md`: righe Notturno e Compenso per competizione.
- Versione dei file `?v=46` su index.html e admin.html.
- Piattaforma (`UnionePiattaforme`, `src/logica/compensi.ts`): `notturno` con la stessa regola e le stesse prove; PR a parte.

## Lasciato a chi costruisce

- Nome e posto della data (una costante sola per file, es. `NOTTE_SU_ORARIO_DAL = '2026-12-01'`).
- Partita con data vuota: segue le regole in vigore, quindi la regola nuova.
