FROM node:22-slim

WORKDIR /app
ENV NODE_ENV=production

# L'app non ha dipendenze esterne: bastano i file sorgente.
COPY index.html app.js data.js server.js migrations.js integrations.js ./

# I dati vengono scritti in /app/data (vedi DATA_DIR in server.js).
EXPOSE 8080

CMD ["node", "server.js"]
