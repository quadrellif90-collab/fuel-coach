const { defineConfig } = require('@playwright/test');
module.exports = defineConfig({ testDir: './ci', workers: 1, timeout: 60000, use: { baseURL: 'http://127.0.0.1:3000', serviceWorkers: 'block' }, projects: [{name:'chromium',use:{browserName:'chromium'}},{name:'webkit',use:{browserName:'webkit'}}], reporter: 'list' });
