FROM node:22-slim

WORKDIR /app
ENV NODE_ENV=production

# L'app non ha dipendenze esterne: bastano i file sorgente.
# package.json viene incluso perché il server ne legge la versione per /api/health.
COPY index.html app.js data.js server.js migrations.js integrations.js access.js package.json manifest.json sw.js theme.js physio.js recipes.js channels.js invites.js diary.js extras.js extras-health.js extras-channels.js extras-recipes.js extras-invites.js ./
COPY mailer.js health.js blood.js attachments.js calendar.js comms.js secrets.js oauth.js ./
COPY extras-clinic.js extras-calendar.js extras-comms.js extras-connections.js extras-radar.js ./
COPY radar.js ./
COPY routes ./routes

# La sintassi dei moduli si controlla durante la build: un errore di battitura
# emerge qui con file e riga, invece di far morire il container senza spiegazione.
RUN for f in server.js access.js data.js migrations.js integrations.js recipes.js channels.js invites.js diary.js \
             theme.js physio.js app.js extras.js extras-health.js extras-channels.js extras-recipes.js extras-invites.js \
             mailer.js health.js blood.js attachments.js calendar.js comms.js secrets.js oauth.js radar.js \
             routes/health.js routes/planning.js routes/connections.js \
             extras-clinic.js extras-calendar.js extras-comms.js extras-connections.js extras-radar.js; do node --check "$f" || exit 1; done

# I dati vengono scritti in /app/data (vedi DATA_DIR in server.js).
EXPOSE 8080

CMD ["node", "server.js"]
