# Restyling della dashboard: come la piattaforma · design

Data: 2026-12-30. Stato: chiesto da Fulvio («Passa alla dashboard di Disponibilità Ops») dopo il restyling della piattaforma, di cui segue le decisioni: `UnionePiattaforme/docs/superpowers/specs/2026-12-30-restyling-grafica-design.md`.

## Scopo e limiti

La dashboard con la stessa cura della piattaforma. Non cambiano colori della tavolozza, logo, Hanken Grotesk e Barlow Condensed, testi, calcoli, dati, letture e regole. Il foglio di stile è uno solo anche per la pagina degli operatori: lì cambiano pulsanti, campi e finestre, non la disposizione.

## Decisioni

1. **Gerarchia.** Titolo di pagina 32 px (28 sul telefono), titoli dei riquadri 20 px. Etichette del menu senza maiuscole. Cifre incolonnate. Pesi: 600 ciò che conta, 500 i comandi, 400 il testo.
2. **Spazi.** Scala a passi di 4 px, 24 px ai lati della pagina, 20 px fra le sezioni e dentro i riquadri (16 sul telefono). Raggi: 14 riquadri, 8 comandi, 6 segni.
3. **Comandi.** Una sola altezza, 36 px (44 sul telefono), invece di sei fra 30 e 40. Hover, pressione e anello del focus uguali ovunque.
4. **Convocazioni.** Pulsanti in due gruppi: ciò che aggiunge a sinistra; mese, calendario e *Invia convocazioni* (l'unico pieno) a destra.
5. **Riepilogo.** *Per operatore* sta nel suo spazio a 1440 px (oggi 1264 in 1150). Nei riquadri il numero sta sopra e l'etichetta sotto, così i numeri sono tutti sulla stessa riga.
6. **Menu e finestre.** Voce attiva con fondo e icona in accento, senza riga a lato; via la striscia in cima; finestre con entrata breve, spenta da `prefers-reduced-motion`.
7. **Telefono.** Calendario e invio su una riga, ciò che aggiunge su un'altra che scorre (gli stessi tasti sono in ogni giorno); contatori in colonne uguali; nella finestra della partita *Chiudi* e *Salva* su una riga loro. Comandi da 44 px.
8. **Griglia della disponibilità.** Sta tutta nel riquadro anche a 1024 px e con il pannello del giorno aperto a 1440 px.
9. **Segni.** Via la sveglia da «a ridosso»: bastano colore e testo. Gli altri simboli restano, perché stanno nelle voci dei menu a tendina o nei messaggi.

## Prove

`node --test test/*.test.js`; in modalità demo (senza Firebase né email) tutte le viste nei due temi a 1440 e 375 px, con misure; la pagina degli operatori; poi la dashboard copiata nella build della piattaforma.

## Pubblicazione

Nuova versione (`?v=58`). Push su `main` aggiorna subito la pagina degli operatori su GitHub Pages; la dashboard va online ripubblicando il sito della piattaforma. Tutte e due solo con il sì di Fulvio.
