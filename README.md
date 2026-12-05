# New Contest DJ — votazioni

Sito statico (Vercel) + Google Sheet come database tramite Google Apps Script.

- `/vota` — pagina del pubblico (QR sullo schermo)
- `/schermo` — da proiettare: nomi dei DJ, QR, contatore voti
- `/regia` — admin con PIN: apri/chiudi votazione, voti giuria, risultati

## Setup
1. Nel Google Sheet: Estensioni → Apps Script, incolla `apps-script/Code.gs`, salva.
2. Esegui il deploy: Pubblica → Nuovo deployment → tipo "App web", Esegui come: Me, Chi ha accesso: Chiunque. Copia l'URL che finisce con `/exec`.
3. Metti l'URL in `public/config.js`.
4. Su Vercel importa il repository (nessun build, nessuna variabile).

Il PIN della regia e i pesi stanno nella scheda `Config` del foglio.
