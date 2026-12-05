# New Contest DJ — specifiche

Portale di voto per il contest DJ al Club 85 – Life Club Bolzano: pubblico da telefono tramite QR, giuria da telefono con PIN, regia che controlla tutto, schermo per il ledwall.

## Architettura

- **Sito statico** su Vercel (`contest-dj.vercel.app`), cartella `public/`, nessun build. Ogni push su `main` va online in circa 30 secondi.
- **Backend**: Google Apps Script (`apps-script/Code.gs`) pubblicato come App web sul Google Sheet "contest". L'URL `/exec` sta in `public/config.js`.
- **Comunicazione**: GET per le letture; POST con corpo JSON in `text/plain`, per evitare il preflight CORS.
- **Orologio**: i client allineano l'ora con quella del server (`CDJ.syncClock`), così i timer coincidono su tutti i dispositivi.
- **Librerie da cdnjs**: GSAP 3.12.5 per le animazioni e qrcode-generator 1.4.4.
- **Font**: Permanent Marker e Montserrat.

### Schede del foglio

| Scheda | Contenuto |
|---|---|
| `Config` | chiave/valore: `pin` (regia), `pin_giuria`, `peso_giuria`, `sfida_corrente`, `durata_voto`, `schermo_w`, `schermo_h`, `mostra_voti`, `mostra_esito`, `attesa` (tasto «Sfida sullo schermo» spento), `attesa_riga1`, `attesa_riga2`, `proclamazione` (`fine`/`sfida`), `rivela` |
| `Sfide` | `id, nome, dj1, dj2, stato, ordine, chiude_alle, vincitore, esito, foto_dj1, foto_dj2, attiva` |
| `Voti` | registro dei voti del pubblico (riscritto alla chiusura, al verdetto e all'azzeramento) |
| `Giuria` | un voto per giurato e per sfida: 4 criteri × 2 DJ |
| `Foto` | foto caricate dalla regia: `chiave, nome, aggiornata, parte1…parte5` (base64 diviso in celle da 45.000 caratteri) |

I PIN stanno solo nel foglio, mai nel codice.

## Pagine

### `/vota`: pubblico
- Si apre dal QR sullo schermo. Ogni persona sceglie un DJ della sfida in corso; non c'è la domanda "per chi sei venuto".
- **Un voto per telefono e per sfida.** Il telefono riceve un codice anonimo conservato nel browser. Sul server la chiave `V|sfida|giro|codice` esiste una volta sola.
- Limite onesto: chi usa la navigazione in incognito o un altro browser può votare di nuovo. Per escluderlo servirebbero codici monouso su braccialetti o biglietti.
- Timer visibile. Il voto è accettato fino a 2,5 secondi dopo lo scadere, per i telefoni lenti.
- Se il server risponde "occupato", il telefono ritenta una volta da solo.
- Dopo il verdetto:
  - in modalità "alla fine" il telefono mostra "I vincitori saranno annunciati…";
  - quando la regia rivela i vincitori, il telefono li elenca.

### `/giuria`: giurati
- Nome e PIN giuria, ricordati dal telefono. Scelta della sfida tra quelle attive; quella in corso è segnata.
- Criteri da 1 a 10 per ogni DJ:
  - Presenza scenica;
  - Tecnica e creatività nel mixaggio;
  - Metrica e messa a tempo;
  - Scelta musicale.
- Il giurato può correggere il suo voto fino alla proclamazione della sfida. Dopo il voto è bloccato.

### `/schermo`: ledwall
- **Formato**: si adatta alla risoluzione impostata in regia (per esempio 5760×1080 per 3 TV affiancate, 48:9).
- **Layout**: a 3 colonne allineate alle cornici dei TV, con il QR sempre al centro.
- **Viste**:
  1. **Attesa**: titolo, righe di testo personalizzabili e il tabellone delle sfide attive, in due colonne ai lati del titolo. Con una sola sfida, i due DJ vanno ai due lati.
  2. **Sfida**: i due DJ con foto e il nome della sfida.
  3. **Votazione aperta**: QR grande al centro, timer e, se acceso, il conteggio dei voti.
  4. **Votazione chiusa**.
  5. **Proclamazione di una sfida**: animazione, vincitore e, se accese, le statistiche giuria/pubblico/finale.
  6. **Proclamazione finale**: un'unica schermata. Prima il rullo di tamburi ("E i vincitori sono…"), poi tutti i vincitori insieme con corona e coriandoli.
- Le scritte lunghe si riducono da sole per stare nella loro colonna.
- Aggiornamento ogni 1,5 secondi: timer, "+30 secondi" e interruttori arrivano in tempo reale.
- `?w=…&h=…` serve all'anteprima in regia.

### `/regia`: admin (PIN regia)
Sezioni, nell'ordine:
1. **Testi della schermata d'attesa**: le due righe della pagina principale dello schermo.
2. **Sfida in corso**:
   - tasto a pressione **Sfida sullo schermo**:
     - premuto (luce rossa): la sfida in corso è sul ledwall;
     - non premuto: il ledwall mostra la schermata d'attesa, che è la pagina principale;
     - sotto c'è sempre scritto cosa c'è sullo schermo in quel momento;
   - scelta tra le sfide attive, con stato, tempo, voti e ripartizione;
   - durata e i comandi del voto:
     - **Apri votazione**: preme da solo il tasto e porta lo schermo dalla presentazione della sfida al QR;
     - **+30 secondi**;
     - **Chiudi votazione**;
     - **Annulla votazione**: cancella i voti del pubblico di quel giro e riporta lo schermo sulla sfida, pronta a ripartire. I voti della giuria restano;
     - **Azzera voti e verdetto**.
   - **In console** (facoltativo): tre tasti «Nessuno», «DJ 1» e «DJ 2» con i nomi veri, per indicare chi sta suonando:
     - sul ledwall il DJ che suona si ingrandisce, ha un bagliore pulsante, l'etichetta rossa **ON AIR** e un equalizzatore animato sulla foto; l'altro si scurisce e rimpicciolisce;
     - sui telefoni compare «Ora suona …»;
     - funziona solo durante la presentazione della sfida, e se lo schermo era sull'attesa porta la sfida sullo schermo;
     - si spegne da solo quando apri la votazione, annulli, azzeri, proclami o cambi sfida.
   - Mentre la votazione è aperta non si può cambiare sfida né tornare alla schermata d'attesa: prima si chiude o si annulla.
   - I tasti hanno un effetto 3D: si abbassano quando li premi. Gli errori compaiono in un avviso in basso.
3. **Proclamazione**:
   - modalità **alla fine delle sfide** (predefinita) o **dopo ogni sfida**;
   - "Decidi: vince …" sul punteggio calcolato;
   - **Decisione manuale**, che salta la votazione: il vincitore lo sceglie la regia e nei risultati compare "decisa a mano";
   - "Mostra i vincitori sullo schermo (n/N)" per la rivelazione finale.
   - Le azioni importanti chiedono conferma con un secondo clic entro 6 secondi.
4. **Peso giuria/pubblico**: cursore 0–100 (predefinito 70/30).
5. **Schermo (ledwall)**:
   - risoluzione con preset e anteprima in scala;
   - "Mostra il numero dei voti" e "Mostra le statistiche finali", entrambi spenti di default.
6. **Giuria**:
   - QR piccolo verso `/giuria` con il PIN dei giurati;
   - tabella dei voti per la sfida;
   - inserimento o correzione di un voto dalla regia.
7. **Risultati**: giuria, pubblico, voti e finale per ogni sfida attiva.
8. **Sfide**:
   - spunta **Stasera** per le sfide attive, **massimo 4**;
   - nome, DJ e foto per ogni sfida, Salva ed Elimina, aggiunta di nuove sfide;
   - **Foto dei DJ**: caricamento delle foto dei nuovi concorrenti.

## Regole di funzionamento

### Sfide attive stasera
- Al massimo 4 sfide attive. Le sfide nuove nascono attive finché c'è posto.
- Solo le sfide attive compaiono su schermo, telefoni, pagina giuria, menu "Sfida in corso", risultati e proclamazione finale.
- Una sfida non attiva non si può selezionare, aprire né votare dalla giuria.
- Non si spegne una sfida mentre la sua votazione è aperta.
- Se si spegne la sfida corrente, diventa corrente la prima attiva. Se non c'era una sfida corrente valida, quella che si accende diventa corrente.
- I voti di una sfida spenta restano nel foglio.

### Punteggi (in decimi)
- **Giuria**: media dei 4 criteri di tutti i giurati.
- **Pubblico**: quota dei voti ricevuti; il 60% dei voti vale 6,00.
- **Finale**: `giuria × peso + pubblico × (100 − peso)`. Se manca una delle due parti si usa l'altra.

### Cosa mostra lo schermo
- Il tasto «Sfida sullo schermo» corrisponde alla chiave `attesa` in `Config` (1 = tasto spento, schermata d'attesa). Se la chiave manca, si parte dalla schermata d'attesa.
- Con il tasto premuto, lo schermo mostra la sfida in corso:
  - presentazione DJ contro DJ;
  - poi votazione con il QR;
  - poi votazione chiusa;
  - poi proclamazione, se la modalità è «dopo ogni sfida».
- La rivelazione finale dei vincitori copre tutto, finché la regia non la spegne.
- DJ in console: chiave `suona` in `Config`, salvata come `idSfida|lato`. Vale solo se la sfida è quella in corso ed è in presentazione.
- Passaggi animati:
  - **dall'attesa alla sfida**: lampo, i DJ entrano dai lati ruotando, il logo cade, il nome della sfida si srotola, il «VS» sbatte al centro e lo schermo dà una scossa;
  - **dalla sfida all'attesa**: lampo e tabellone che rientra.
- Il tasto si preme da solo quando:
  - si apre una votazione;
  - si danno +30 secondi;
  - si annulla una votazione;
  - si proclama un vincitore in modalità «dopo ogni sfida».
- Il tasto si spegne da solo se la sfida in corso viene tolta da stasera o eliminata.
- Con la votazione aperta, il server rifiuta lo spegnimento del tasto e il cambio di sfida, con l'errore `aperta`. La votazione conta come aperta anche nei 2,5 secondi di tolleranza dopo lo scadere.

### Votazione del pubblico
- Aprire una votazione chiude le altre, porta la sfida sullo schermo e spegne la rivelazione.
- "+30 secondi" funziona su una votazione aperta con timer o già chiusa (la riapre).
- L'azzeramento cancella voti e verdetto e avvia un nuovo "giro", così i telefoni possono votare di nuovo.
- **Prestazioni**: i voti sono salvati in modo che 60 voti contemporanei passino senza errori. L'elenco delle sfide è tenuto pronto in memoria per 60 secondi.

### Foto
- In regia l'immagine è ritagliata quadrata 640×640 e compressa in WebP (JPEG se il browser non lo supporta) sotto i 225.000 caratteri.
- Formati accettati: PNG, JPEG, WebP. Meglio un PNG già scontornato con il viso al centro; lo scontorno automatico non è incluso.
- La chiave viene dal nome (per esempio "Luca Rossi" → `luca-rossi`). Ricaricare con lo stesso nome sostituisce la foto.
- Il server accetta solo `data:image/(webp|png|jpeg);base64,…` e rifiuta le chiavi delle foto già incluse: `a`–`d`, `diana`, `seba`, `morell`, `alexis`.
- Le foto restano in memoria sul server per 6 ore, così i telefoni non rileggono il foglio.
- Sullo schermo e sui telefoni si vede la sagoma finché la foto non arriva. Se la rete fallisce, il telefono ritenta ogni 5 secondi.
- Una foto usata in una sfida non si può eliminare dalla regia.

### Sicurezza dei dati
- Le operazioni di regia richiedono il PIN regia. La giuria richiede il PIN giuria, oppure il PIN regia.
- I testi scritti nel foglio che iniziano con `= + - @` vengono neutralizzati, così non diventano formule.

## Pubblicare una modifica

- **Sito**: commit e push su `main`.
- **Apps Script**:
  1. Incolla `apps-script/Code.gs` nell'editor del progetto e salva.
  2. Vai in Esegui il deployment → Gestisci deployment → Modifica → Versione: **Nuova versione** → Esegui il deployment.
  3. L'URL `/exec` resta lo stesso. La nuova versione risponde dopo 10–20 secondi.

## Test (`tests/`)

```
cd tests && npm install
node test.js        # backend in un foglio simulato (171 prove)
node score.js       # calcolo dei punteggi (11 prove)
node server.js &    # sito locale con backend simulato su :8788
python3 e2e.py          # browser: votazioni, regia, schermo (33 prove)
python3 e2e_serata.py   # browser: sfide attive, QR giuria, foto (23 prove)
python3 e2e_regia_live.py  # browser: tasto sfida sullo schermo, annulla votazione, tasti 3D, animazione di ingresso, ON AIR (36 prove)
```

I test nel browser usano Playwright per Python (`pip install playwright && playwright install chromium`) e Pillow per l'immagine di prova.
