FROM node:22-slim

WORKDIR /app
ENV NODE_ENV=production

# L'app non ha dipendenze esterne: bastano i file sorgente.
# package.json viene incluso perché il server ne legge la versione per /api/health.
COPY index.html app.js data.js server.js migrations.js integrations.js access.js package.json manifest.json sw.js ./

# I dati vengono scritti in /app/data (vedi DATA_DIR in server.js).
EXPOSE 8080

CMD ["node", "server.js"]
