/* Accessibilità del documento, senza dipendenze esterne e senza server: si legge
   la pagina come arriva al browser e si controllano le regole che riguardano la
   struttura. Non sostituisce un controllo di contrasto: dice se un campo non ha
   etichetta, se un pulsante non ha nome, se un'immagine non ha descrizione —
   gli errori che rendono l'app inutilizzabile con VoiceOver. */
const { test, expect } = require('@playwright/test');
const path = require('node:path');

const pageUrl = 'file://' + path.resolve(__dirname, '../../..', 'index.html');

async function load(page) {
  await page.goto(pageUrl);
  /* tema.js parte da qui e non serve al controllo: si aspetta solo il DOM. */
  await page.locator('body').waitFor();
}

test('lingua, ingrandimento e titolo sono dichiarati', async ({ page }) => {
  await load(page);
  expect(await page.getAttribute('html', 'lang')).toBe('it');
  const viewport = await page.getAttribute('meta[name="viewport"]', 'content');
  expect(viewport).toContain('width=device-width');
  expect(viewport).not.toContain('user-scalable=no');
  expect(viewport).not.toContain('maximum-scale');
  expect((await page.title()).length).toBeGreaterThan(5);
});

test('ogni campo ha un’etichetta scritta', async ({ page }) => {
  await load(page);
  const unlabeled = await page.evaluate(() => {
    const fields = Array.from(document.querySelectorAll('input, select, textarea'));
    return fields.filter((el) => {
      if (el.type === 'hidden' || el.type === 'submit' || el.type === 'button') return false;
      if (el.getAttribute('aria-label') || el.getAttribute('aria-labelledby')) return false;
      if (el.id && document.querySelector('label[for="' + el.id + '"]')) return false;
      /* L'etichetta che avvolge il campo vale come etichetta. */
      return !el.closest('label');
    }).map((el) => el.id || el.getAttribute('name') || el.tagName);
  });
  expect(unlabeled, 'campi senza etichetta: ' + unlabeled.join(', ')).toEqual([]);
});

test('ogni pulsante e ogni collegamento ha un nome leggibile', async ({ page }) => {
  await load(page);
  const nameless = await page.evaluate(() => {
    const nodes = Array.from(document.querySelectorAll('button, a[href]'));
    return nodes.filter((el) => {
      const text = (el.textContent || '').trim();
      const label = (el.getAttribute('aria-label') || '').trim();
      const title = (el.getAttribute('title') || '').trim();
      return !text && !label && !title;
    }).map((el) => el.tagName + (el.id ? '#' + el.id : ''));
  });
  expect(nameless, 'elementi senza nome: ' + nameless.join(', ')).toEqual([]);
});

test('i simboli decorativi sono nascosti ai lettori di schermo', async ({ page }) => {
  await load(page);
  const exposed = await page.evaluate(() => {
    const svgs = Array.from(document.querySelectorAll('svg'));
    /* Un simbolo è decorativo se lo dice lui **o un suo contenitore**: nel
       documento il `span.mark` ha `aria-hidden="true"` e dentro ci sta l'icona. */
    const hidden = (el) => {
      for (let node = el; node && node.nodeType === 1; node = node.parentElement) {
        if (node.getAttribute && node.getAttribute('aria-hidden') === 'true') return true;
      }
      return false;
    };
    return svgs.filter((el) => !hidden(el) && !el.getAttribute('aria-label') && !el.querySelector('title'))
      .map((el) => el.parentElement ? el.parentElement.className : 'svg');
  });
  expect(exposed, 'simboli senza descrizione: ' + exposed.join(', ')).toEqual([]);
});

test('l’ordine di tabulazione segue il documento', async ({ page }) => {
  await load(page);
  /* tabindex positivo è l'unico modo di rompere l'ordine naturale: il resto lo
     decide il browser. */
  const positive = await page.evaluate(() => Array.from(document.querySelectorAll('[tabindex]'))
    .filter((el) => Number(el.getAttribute('tabindex')) > 0)
    .map((el) => el.tagName + ':' + el.getAttribute('tabindex')));
  expect(positive, 'tabindex positivo: ' + positive.join(', ')).toEqual([]);
});

test('la regione principale e le zone della pagina sono dichiarate', async ({ page }) => {
  await load(page);
  const regions = await page.evaluate(() => ({
    main: document.querySelectorAll('main').length,
    nav: document.querySelectorAll('nav').length,
    aside: document.querySelectorAll('aside').length,
    headings: Array.from(document.querySelectorAll('h1, h2, h3')).map((el) => el.tagName)
  }));
  expect(regions.main).toBe(1);
  expect(regions.nav).toBeGreaterThanOrEqual(1);
  expect(regions.aside).toBeGreaterThanOrEqual(1);
  expect(regions.headings.length).toBeGreaterThan(0);
  expect(regions.headings[0]).toBe('H1');
});

test('F-075: il campo password si chiama solo «Password» prima e dopo «Mostra»', async ({ page }) => {
  await load(page);
  /* L’accessibile name del campo è quello dello span del nome: il comando
     «Mostra» sta dentro il <label> e senza aria-labelledby entrerebbe nel nome. */
  await expect(page.locator('#loginPass')).toHaveAccessibleName('Password');
  const show = page.getByRole('button', { name: 'Mostra la password', exact: true });
  await expect(show).toHaveAttribute('aria-pressed', 'false');
  await show.click();
  await expect(page.locator('#loginPass')).toHaveAccessibleName('Password');
  await expect(page.locator('#loginShow')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('#loginShow')).toHaveAccessibleName('Nascondi la password');
  await page.locator('#loginShow').click();
  await expect(page.locator('#loginPass')).toHaveAccessibleName('Password');
  await expect(page.locator('#loginShow')).toHaveAttribute('aria-pressed', 'false');
  await expect(page.locator('#loginShow')).toHaveAccessibleName('Mostra la password');

  /* La configurazione: stessi nomi, campo per campo, e il comando conserva
     nome e stato premuto. */
  await page.evaluate(() => {
    document.getElementById('loginForm').style.display = 'none';
    /* Il foglio di stile nasconde `.login-setup-form` all'avvio (niente lampo
       del modulo di configurazione): come `showSetup()`, si accende con
       `block`, non svuotando lo stile in linea. */
    document.getElementById('setupForm').style.display = 'block';
  });
  await expect(page.locator('#setupPass1')).toHaveAccessibleName('Nuova password');
  await expect(page.locator('#setupPass2')).toHaveAccessibleName('Ripeti la password');
  await expect(page.locator('#setupShow1')).toHaveAttribute('aria-pressed', 'false');
  await expect(page.locator('#setupShow2')).toHaveAttribute('aria-pressed', 'false');
  await expect(page.locator('#setupShow1')).toHaveAccessibleName('Mostra la password');
  await page.locator('#setupShow2').click();
  await expect(page.locator('#setupPass2')).toHaveAccessibleName('Ripeti la password');
  await expect(page.locator('#setupShow2')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('#setupShow2')).toHaveAccessibleName('Nascondi la password');
  await page.locator('#setupShow2').click();
  await expect(page.locator('#setupShow2')).toHaveAttribute('aria-pressed', 'false');
});
