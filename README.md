# New Contest DJ — votazioni

Sito statico (Vercel) + Google Sheet come database tramite Google Apps Script.

- `/vota` — pubblico: un voto per telefono e per sfida (QR sullo schermo)
- `/schermo` — ledwall: attesa, sfida, QR, proclamazioni; risoluzione impostabile dalla regia
- `/giuria` — giurati (nome + PIN giuria), 4 criteri da 1 a 10
- `/regia` — admin con PIN: sfide attive (max 4), votazioni, proclamazione, decisione manuale, schermo, giuria, risultati, foto DJ

Specifiche complete, regole e procedura di pubblicazione: **[SPECIFICHE.md](SPECIFICHE.md)**. Test: cartella `tests/`.

## Setup da zero
1. Nel Google Sheet: Estensioni → Apps Script, incolla `apps-script/Code.gs`, salva.
2. Deploy: Esegui il deployment → Nuovo deployment → "App web", Esegui come: Me, Chi ha accesso: Chiunque. Copia l'URL `/exec`.
3. Metti l'URL in `public/config.js`.
4. Su Vercel importa il repository (nessun build, nessuna variabile).

PIN (regia e giuria) e peso giuria stanno nella scheda `Config` del foglio.
