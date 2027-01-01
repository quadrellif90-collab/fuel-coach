# ---------- prova: la suite gira nella build, non in un servizio di CI ----------
# Le prove della CI (Node 22) girano qui: un push che rompe qualcosa non arriva
# in produzione, senza GitHub Actions e senza una macchina di chi sviluppa. Il
# passaggio non entra nell'immagine finale (niente file di prova nel pacchetto).
# Se un controllo cade, il log della build dice quale e la produzione resta sulla
# versione precedente: nessun disservizio, nessun deploy a metà.
FROM node:22-slim AS prova
WORKDIR /app
COPY . .
# I controlli della build: sintassi, scansione dei segreti, suite con la soglia
# di copertura, prova di ripristino, registro del controllo a tappeto. La soglia
# esisteva solo nel workflow CI, che non parte da solo (fatturazione): un calo di
# copertura non fermava niente. Il numero ora sta in `scripts/coverage.js`: qui
# non si ripete.
# `audit-plan.js --check` non chiede che il controllo sia finito: chiede che il
# registro (`audit/PLAN.md`, `STATE.md`, `FINDINGS.md`) non racconti bugie —
# nessun fronte «verificato» senza prova, nessun difetto chiuso senza la sua.
# `audit-routes.js --check` fa lo stesso per la superficie: ogni famiglia di
# rotte del codice deve avere la sua riga in `audit/MATRIX.md`, con l'esito
# atteso per ciascuna delle otto persone. Una rotta nuova non entra in silenzio.
# `audit-unused.js --check` ferma la build su moduli, classi, id, token e
# funzioni che nessuno usa e sui residui del tema sparito.
# I tre controlli girano **prima** della suite: sono i più rapidi, e un
# registro incoerente va detto per intero, non nascosto dietro il primo test che
# cade (la suite ferma l'uscita con il proprio codice, non con il loro).
RUN npm run check && node scripts/secrets-check.js && node scripts/audit-plan.js --check && node scripts/audit-routes.js --check && node scripts/audit-unused.js --check && node scripts/verify-backup-restore.js && node scripts/coverage.js

# ---------- immagine pubblicata ----------
FROM node:22-slim

WORKDIR /app
ENV NODE_ENV=production
# Fuso del prodotto: le date dell'app sono comunque calcolate con Intl su
# Europe/Rome, ma TZ allinea anche ciò che usa l'orologio di sistema.
ENV TZ=Europe/Rome

# La build dipende dalla verifica: se una prova cade in questo stage, l'immagine
# non si costruisce. Il file copiato è solo il segnale di dipendenza, poi si rimuove.
COPY --from=prova /app/package.json /tmp/fuel-coach-verification-package.json
RUN rm /tmp/fuel-coach-verification-package.json

# L'app non ha dipendenze esterne: bastano i file sorgente.
# package.json viene incluso perché il server ne legge la versione per /api/health.
COPY index.html app.css app.js data.js server.js migrations.js integrations.js access.js package.json manifest.json sw.js robots.txt theme.js physio.js recipes.js shopping.js cooking.js recipe-import.js channels.js invites.js diary.js extras.js extras-health.js extras-channels.js extras-assistants.js extras-recipes.js extras-invites.js evidence.js LICENSE PRIVACY.md SECURITY.md ./
COPY oauth-login.js mcp-oauth.js idempotency.js openapi.json ./
COPY gpx.js restore-check.js expenditure.js mailer.js health.js equipment.js cycle.js blood.js attachments.js calendar.js activity-analysis.js best-efforts.js activity-fixes.js activity-weather.js activity-media.js segments.js backup-kit.js comms.js secrets.js oauth.js openhealthsync.js ./
COPY extras-clinic.js extras-calendar.js extras-comms.js extras-connections.js extras-radar.js ./
COPY workout.js challenges.js progress-share.js progress-share-page.js progress.html ./
COPY radar.js timeline.js statepatch.js extras-timeline.js coaching.js extras-coaching.js ics.js nutrition.js portions.js install.js push-prompt.js extras-nutrition.js ai.js outbound.js auto.js extras-ai.js share.js extras-share.js sweat.js ./
COPY readiness.js security.js securitytxt.js mfa.js device.js extras-security.js attachment-deletes.js client-errors.js ./
COPY activity-load.js operational-day.js fueling-plan.js carb-codes.js product.js offline.js extras-product.js extras-governance.js extras-admin.js restore-drill.js engagement.js privacy.js staff.js adaptation.js report.js repair.js status.js ingest.js assistant.js webauthn.js fieldcrypto.js push.js offsite.js admin-reset.js monitor.js support.js extras-support.js delivery-log.js ops-report.js delivery-checklist.js ./
COPY scripts ./scripts
COPY fonts ./fonts
COPY roadmap.js ./
COPY ops/Passaggio-Fuel-Coach.md ops/
COPY routes ./routes

# La sintassi si controlla durante la build: un errore di battitura emerge qui
# con file e riga, invece di far morire il container senza spiegazione.
# L'elenco dei file vive in package.json ("npm run check"), così non va
# aggiornato in tre posti diversi.
RUN npm run check

# I dati vengono scritti in /app/data (vedi DATA_DIR in server.js).
EXPOSE 8080

CMD ["node", "server.js"]
