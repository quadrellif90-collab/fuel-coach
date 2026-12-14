/* La suite browser usa un solo indirizzo base, in un posto solo.
   Gli scenari avviano un server vero e navigano con indirizzi relativi; la
   porta vive in `ci/port.js` (`FC_QA_PORT`, 3000 di norma) così la suite può
   girare anche dove la 3000 è già occupata da un altro servizio.

   `FC_CHROMIUM_PATH` serve dove la revisione di Chromium pretesa da
   `@playwright/test` non è scaricabile (rete filtrata, disco pieno) ma un
   Chromium completo è già installato: si indica il suo eseguibile e la suite
   gira lo stesso. Senza la variabile vale il browser che Playwright gestisce,
   che è la strada normale di build e CI. */
const { defineConfig } = require('@playwright/test');
const { base } = require('./ci/port.js');

const chromiumPath = process.env.FC_CHROMIUM_PATH || '';
const chromium = chromiumPath ? { launchOptions: { executablePath: chromiumPath } } : {};

module.exports = defineConfig({
  testDir: './ci',
  workers: 1,
  timeout: 60000,
  use: { baseURL: base, serviceWorkers: 'block' },
  projects: [
    { name: 'chromium', use: { browserName: 'chromium', ...chromium } },
    { name: 'webkit', use: { browserName: 'webkit' } }
  ],
  reporter: 'list'
});
