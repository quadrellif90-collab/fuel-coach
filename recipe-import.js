'use strict';

/* Importazione di una ricetta da un link.
   Il server legge una pagina pubblica (solo HTTPS, host risolto in indirizzi
   pubblici, niente redirect verso reti private, tetto di tempo e di peso) e ne
   estrae i dati strutturati schema.org: prima ld+json, poi microdata. Restituisce
   una bozza da controllare: i campi che la pagina non dichiara restano vuoti e
   gli allergeni sono soltanto una segnalazione automatica, mai una dichiarazione
   che la ricetta sia sicura. Nessun file viene scritto da questo modulo. */

const dns = require('node:dns');
const net = require('node:net');
const recipes = require('./recipes.js');
const product = require('./product.js');

const PAGE_MAX_BYTES = 2 * 1024 * 1024;
const IMAGE_MAX_BYTES = 512 * 1024;
const FETCH_TIMEOUT_MS = 10000;
const ALLOWED_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/avif'];

function makeError(message, code, status) {
  const error = new Error(message);
  error.code = code;
  error.status = status;
  return error;
}

/* ---------------- testi e HTML ---------------- */

const NAMED_ENTITIES = {
  nbsp: ' ', amp: '&', quot: '"', apos: "'", lt: '<', gt: '>',
  hellip: '…', ndash: '–', mdash: '—', deg: '°',
  agrave: 'à', egrave: 'è', eacute: 'é', igrave: 'ì', ograve: 'ò', ugrave: 'ù',
  ccedil: 'ç', frac12: '½', frac14: '¼', frac34: '¾'
};

function decodeEntities(value) {
  return String(value == null ? '' : value)
    .replace(/&#x([0-9a-f]+);/gi, function (match, hex) {
      const code = parseInt(hex, 16);
      return code > 0 && code < 0x110000 ? String.fromCodePoint(code) : match;
    })
    .replace(/&#(\d+);/g, function (match, digits) {
      const code = Number(digits);
      return code > 0 && code < 0x110000 ? String.fromCodePoint(code) : match;
    })
    .replace(/&([a-z][a-z0-9]+);/gi, function (match, name) {
      const decoded = NAMED_ENTITIES[name.toLowerCase()];
      return decoded == null ? match : decoded;
    });
}

function stripMarkup(value) {
  return decodeEntities(String(value == null ? '' : value)
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(?:p|div|li|ul|ol|h[1-6]|section|article|tr|td|th)\s*>/gi, '\n')
    .replace(/<[^>]*>/g, ' '))
    .replace(/\u00a0/g, ' ');
}

function cleanText(value) {
  return stripMarkup(value).replace(/\s+/g, ' ').trim();
}

function cleanLines(value) {
  return stripMarkup(value)
    .split('\n')
    .map(function (line) { return line.replace(/\s+/g, ' ').trim(); })
    .filter(Boolean);
}

/* ---------------- schema.org: campi comuni ---------------- */

function toArray(value) {
  if (value == null) return [];
  return Array.isArray(value) ? value : [value];
}

function tokensOf(value) {
  return String(value == null ? '' : value).toLowerCase().split(/\s+/).filter(Boolean);
}

function typeIsRecipe(value) {
  return toArray(value).some(function (type) {
    const text = typeof type === 'string' ? type : (type && (type['@id'] || type.name)) || '';
    return /(?:^|[/:#])recipe$/i.test(String(text).trim());
  });
}

function parseServings(value) {
  if (Array.isArray(value)) {
    for (let i = 0; i < value.length; i += 1) {
      const parsed = parseServings(value[i]);
      if (parsed != null) return parsed;
    }
    return null;
  }
  if (typeof value === 'number') {
    if (!Number.isFinite(value) || value < 1) return null;
    return Math.max(1, Math.min(20, Math.round(value)));
  }
  if (value && typeof value === 'object') {
    return parseServings(value.value != null ? value.value : value.name);
  }
  const text = cleanText(value);
  if (!text) return null;
  const found = /(\d+(?:[.,]\d+)?)/.exec(text);
  if (!found) return null;
  const number = Number(found[1].replace(',', '.'));
  if (!Number.isFinite(number) || number < 1) return null;
  return Math.max(1, Math.min(20, Math.round(number)));
}

function resolveHttpsUrl(value, baseUrl) {
  const raw = String(value == null ? '' : value).trim();
  if (!raw) return '';
  let url;
  try { url = new URL(raw, baseUrl || undefined); } catch (e) { return ''; }
  if (url.protocol !== 'https:' || url.username || url.password) return '';
  return url.href.slice(0, 500);
}

function imageUrlFrom(value, baseUrl) {
  const list = toArray(value);
  for (let i = 0; i < list.length; i += 1) {
    const item = list[i];
    if (typeof item === 'string') {
      const resolved = resolveHttpsUrl(item, baseUrl);
      if (resolved) return resolved;
    } else if (item && typeof item === 'object') {
      const nested = item.url || item.contentUrl || item['@id'];
      const resolved = resolveHttpsUrl(nested, baseUrl);
      if (resolved) return resolved;
    }
  }
  return '';
}

function firstText(value) {
  const list = toArray(value);
  for (let i = 0; i < list.length; i += 1) {
    const item = list[i];
    if (typeof item === 'string' || typeof item === 'number') {
      const text = cleanText(item);
      if (text) return text;
    } else if (item && typeof item === 'object' && item['@value'] != null) {
      const text = cleanText(item['@value']);
      if (text) return text;
    }
  }
  return '';
}

function ingredientTexts(value) {
  const out = [];
  toArray(value).forEach(function (item) {
    if (item == null) return;
    if (typeof item === 'string' || typeof item === 'number') {
      const text = cleanText(item);
      if (text) out.push(text);
    } else if (typeof item === 'object') {
      const text = cleanText(item.name || item.text || item['@value'] || '');
      if (text) out.push(text);
    }
  });
  return out;
}

/* ---------------- schema.org: instructions ---------------- */

function instructionLines(value, into) {
  const out = into || [];
  toArray(value).forEach(function (item) {
    if (item == null) return;
    if (typeof item === 'string' || typeof item === 'number') {
      cleanLines(item).forEach(function (line) { out.push(line); });
      return;
    }
    if (Array.isArray(item)) {
      instructionLines(item, out);
      return;
    }
    if (typeof item !== 'object') return;
    if (item.itemListElement != null) {
      instructionLines(item.itemListElement, out);
      return;
    }
    const text = cleanText(item.text || '');
    if (text) {
      out.push(text);
      return;
    }
    const name = cleanText(item.name || '');
    if (name) out.push(name);
  });
  return out;
}

/* ---------------- schema.org: ld+json ---------------- */

function collectRecipeNodes(node, out, depth, seen) {
  if (node == null || depth > 12) return;
  if (Array.isArray(node)) {
    node.forEach(function (item) { collectRecipeNodes(item, out, depth + 1, seen); });
    return;
  }
  if (typeof node !== 'object') return;
  if (seen.indexOf(node) >= 0) return;
  seen.push(node);
  if (typeIsRecipe(node['@type'])) out.push(node);
  Object.keys(node).forEach(function (key) {
    const value = node[key];
    if (value && typeof value === 'object') collectRecipeNodes(value, out, depth + 1, seen);
  });
}

function fromJsonLdNode(node, baseUrl) {
  const instructions = instructionLines(node.recipeInstructions).join('\n').slice(0, 4000);
  return {
    name: firstText(node.name).slice(0, 160),
    servings: parseServings(node.recipeYield != null ? node.recipeYield : node.yield),
    ingredients: ingredientTexts(node.recipeIngredient != null ? node.recipeIngredient : node.ingredients).slice(0, 60),
    instructions: instructions,
    image: imageUrlFrom(node.image || node.thumbnailUrl, baseUrl)
  };
}

function extractFromJsonLd(html, baseUrl) {
  const out = [];
  const blocks = String(html || '').match(/<script\b[^>]*>[\s\S]*?<\/script\s*>/gi) || [];
  blocks.forEach(function (tag) {
    const open = /^<script\b([^>]*)>/i.exec(tag);
    if (!open || !/type\s*=\s*["']?application\/ld\+json/i.test(open[1])) return;
    let body = tag.replace(/^<script\b[^>]*>/i, '').replace(/<\/script\s*>$/i, '');
    body = body.replace(/^\s*<!--/, '').replace(/-->\s*$/, '')
      .replace(/^\s*<!\[CDATA\[/, '').replace(/\]\]>\s*$/, '').trim();
    if (!body) return;
    let parsed;
    try { parsed = JSON.parse(body); } catch (e) { return; }
    const nodes = [];
    collectRecipeNodes(parsed, nodes, 0, []);
    nodes.forEach(function (node) {
      const candidate = fromJsonLdNode(node, baseUrl);
      if (candidate.name || candidate.ingredients.length || candidate.instructions || candidate.image) out.push(candidate);
    });
  });
  return out;
}

/* ---------------- microdata ---------------- */

const VOID_TAGS = {
  area: 1, base: 1, br: 1, col: 1, embed: 1, hr: 1, img: 1, input: 1,
  link: 1, meta: 1, param: 1, source: 1, track: 1, wbr: 1
};
const BLOCK_TAGS = {
  p: 1, div: 1, li: 1, ul: 1, ol: 1, h1: 1, h2: 1, h3: 1, h4: 1, h5: 1, h6: 1,
  section: 1, article: 1, tr: 1, td: 1, th: 1, blockquote: 1, figure: 1, figcaption: 1
};

function parseAttrs(raw) {
  const attrs = {};
  const re = /([^\s"'>\/=]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g;
  let match;
  while ((match = re.exec(raw))) {
    const name = match[1].toLowerCase();
    if (name === '/') continue;
    const value = match[2] != null ? match[2] : (match[3] != null ? match[3] : (match[4] != null ? match[4] : ''));
    if (!(name in attrs)) attrs[name] = decodeEntities(value);
  }
  return attrs;
}

function parseHtmlTree(html) {
  let text = String(html || '');
  text = text.replace(/<!--[\s\S]*?-->/g, ' ');
  text = text.replace(/<script\b[^>]*>[\s\S]*?<\/script\s*>/gi, '<script></script>');
  text = text.replace(/<style\b[^>]*>[\s\S]*?<\/style\s*>/gi, '<style></style>');
  const root = { tag: '#root', attrs: {}, children: [] };
  const stack = [root];
  const pattern = /<!\[CDATA\[[\s\S]*?\]\]>|<!doctype[^>]*>|<\/([a-zA-Z][\w:-]*)\s*>|<([a-zA-Z][\w:-]*)((?:"[^"]*"|'[^']*'|[^>"'])*)>|([^<]+)/gi;
  let count = 0;
  let match;
  while ((match = pattern.exec(text)) && count < 40000) {
    if (match[1]) {
      const closing = match[1].toLowerCase();
      for (let i = stack.length - 1; i > 0; i -= 1) {
        if (stack[i].tag === closing) { stack.length = i; break; }
      }
      continue;
    }
    if (match[2]) {
      const tag = match[2].toLowerCase();
      const rawAttrs = match[3] || '';
      const node = { tag: tag, attrs: parseAttrs(rawAttrs), children: [] };
      const parent = stack[stack.length - 1];
      if (parent) parent.children.push(node);
      count += 1;
      const selfClosing = /\/\s*$/.test(rawAttrs) || VOID_TAGS[tag];
      if (!selfClosing) stack.push(node);
      continue;
    }
    if (match[4]) {
      const parent = stack[stack.length - 1];
      if (parent) parent.children.push(match[4]);
    }
  }
  return root;
}

function textOfNode(node) {
  if (node == null) return '';
  if (typeof node === 'string') return node;
  if (node.tag === 'br') return '\n';
  let out = '';
  (node.children || []).forEach(function (child) {
    out += textOfNode(child);
    if (typeof child !== 'string' && BLOCK_TAGS[child.tag]) out += '\n';
  });
  return out;
}

function linesOfNode(node) {
  return stripMarkup(textOfNode(node))
    .split('\n')
    .map(function (line) { return line.replace(/\s+/g, ' ').trim(); })
    .filter(Boolean);
}

function simpleValue(node) {
  if (!node || typeof node === 'string') return cleanText(node);
  const attrs = node.attrs || {};
  if (node.tag === 'meta' && attrs.content != null) return cleanText(attrs.content);
  if (node.tag === 'img') return cleanText(attrs.alt || '');
  if (node.tag === 'a' && attrs.href) return cleanText(attrs.href);
  return cleanText(textOfNode(node));
}

function instructionStepsFromNode(node) {
  const steps = [];
  (function walk(current) {
    (current.children || []).forEach(function (child) {
      if (typeof child === 'string') return;
      const props = tokensOf((child.attrs || {}).itemprop);
      if (props.indexOf('text') >= 0) {
        const value = simpleValue(child);
        if (value) steps.push(value);
        return;
      }
      if (props.indexOf('itemlistelement') >= 0) {
        instructionStepsFromNode(child).forEach(function (step) { steps.push(step); });
        return;
      }
      if (props.indexOf('recipeinstructions') >= 0) {
        instructionStepsFromNode(child).forEach(function (step) { steps.push(step); });
        return;
      }
      walk(child);
    });
  })(node);
  if (steps.length) return steps;
  const attrs = node.attrs || {};
  if (attrs.content) {
    const fromContent = cleanLines(attrs.content);
    if (fromContent.length) return fromContent;
  }
  return linesOfNode(node);
}

function microdataRecipeOf(scope, baseUrl) {
  const found = { name: '', servings: null, ingredients: [], instructions: [], image: '' };
  function collect(node) {
    (node.children || []).forEach(function (child) {
      if (typeof child === 'string') return;
      const attrs = child.attrs || {};
      const props = tokensOf(attrs.itemprop);
      if (props.length) {
        const known = props.filter(function (prop) {
          return ['name', 'recipeyield', 'yield', 'recipeingredient', 'ingredients', 'recipeinstructions', 'image', 'photo', 'contenturl', 'thumbnailurl'].indexOf(prop) >= 0;
        });
        if (!known.length) return;
        known.forEach(function (prop) {
          if (prop === 'name' && !found.name) found.name = simpleValue(child).slice(0, 160);
          else if ((prop === 'recipeyield' || prop === 'yield') && found.servings == null) found.servings = parseServings(simpleValue(child));
          else if (prop === 'recipeingredient' || prop === 'ingredients') {
            const text = simpleValue(child);
            if (text) found.ingredients.push(text);
          } else if (prop === 'recipeinstructions') {
            instructionStepsFromNode(child).forEach(function (step) { found.instructions.push(step); });
          } else if ((prop === 'image' || prop === 'photo' || prop === 'contenturl' || prop === 'thumbnailurl') && !found.image) {
            let raw = '';
            if (child.tag === 'img') raw = attrs.src || attrs['data-src'] || '';
            else if (child.tag === 'meta') raw = attrs.content || '';
            else if (child.tag === 'link') raw = attrs.href || '';
            else raw = simpleValue(child);
            const resolved = resolveHttpsUrl(raw, baseUrl);
            if (resolved) found.image = resolved;
          }
        });
        /* Una proprietà che non è nostra (autore, editore…) porta con sé un
           altro itemscope: non si scende dentro, o il suo nome diventerebbe
           quello della ricetta. */
        return;
      }
      if ('itemscope' in attrs) return;
      collect(child);
    });
  }
  collect(scope);
  return {
    name: found.name,
    servings: found.servings,
    ingredients: found.ingredients.slice(0, 60),
    instructions: found.instructions.join('\n').slice(0, 4000),
    image: found.image
  };
}

function isRecipeItemtype(value) {
  return String(value == null ? '' : value).split(/\s+/).some(function (token) {
    return /(?:^|[/:#])recipe\/?$/i.test(token);
  });
}

function extractFromMicrodata(html, baseUrl) {
  const tree = parseHtmlTree(html);
  const out = [];
  (function walk(node) {
    if (!node || typeof node === 'string') return;
    const attrs = node.attrs || {};
    if ('itemscope' in attrs && isRecipeItemtype(attrs.itemtype)) {
      const candidate = microdataRecipeOf(node, baseUrl);
      if (candidate.name || candidate.ingredients.length || candidate.instructions || candidate.image) out.push(candidate);
    }
    (node.children || []).forEach(walk);
  })(tree);
  return out;
}

/* ---------------- estrazione e bozza ---------------- */

function scoreCandidate(candidate) {
  return (candidate.name ? 2 : 0) + (candidate.ingredients.length ? 2 : 0) +
    (candidate.instructions ? 2 : 0) + (candidate.image ? 1 : 0) + (candidate.servings != null ? 1 : 0);
}

function extractRecipe(html, baseUrl) {
  const candidates = [];
  extractFromJsonLd(html, baseUrl).forEach(function (candidate) { candidates.push(candidate); });
  extractFromMicrodata(html, baseUrl).forEach(function (candidate) { candidates.push(candidate); });
  const usable = candidates.filter(function (candidate) {
    return candidate && (candidate.name || candidate.ingredients.length || candidate.instructions || candidate.image);
  });
  if (!usable.length) return null;
  usable.sort(function (a, b) { return scoreCandidate(b) - scoreCandidate(a); });
  const best = usable[0];
  usable.slice(1).forEach(function (other) {
    if (!best.name && other.name) best.name = other.name;
    if (best.servings == null && other.servings != null) best.servings = other.servings;
    if (!best.ingredients.length && other.ingredients.length) best.ingredients = other.ingredients;
    if (!best.instructions && other.instructions) best.instructions = other.instructions;
    if (!best.image && other.image) best.image = other.image;
  });
  return best;
}

/* ---------------- ingredienti: grammature stimate ---------------- */

const UNIT_FACTORS = {
  g: 1, gr: 1, grammo: 1, grammi: 1,
  kg: 1000, chilo: 1000, chili: 1000, chilogrammo: 1000, chilogrammi: 1000,
  ml: 1, millilitro: 1, millilitri: 1, cl: 10, l: 1000, litro: 1000, litri: 1000,
  cucchiaio: 15, cucchiai: 15, cucchiaino: 5, cucchiaini: 5, tbsp: 15, tsp: 5,
  tazza: 200, tazze: 200, cup: 200, cups: 200,
  pizzico: 1, pizzichi: 1
};
const UNIT_PATTERN = /^(g|gr|gramm[oi]|kg|chilogramm[oi]|chil[oi]|ml|millilitr[oi]|cl|l|litr[oi]|litro|cucchia(?:io|i)|cucchiain(?:o|i)|tbsp|tsp|tazz(?:a|e)|cups?|pizzic(?:o|hi))\.?(?![a-zà-ù])\s*(?:di\s+|d[’']\s*)?(.*)$/i;
const QUANTITY_PATTERN = /^(½|¼|¾|⅓|⅔|\d+\s*\/\s*\d+|\d+(?:[.,]\d+)?(?:\s*[½¼¾])?)\s*(.*)$/;

function parseQuantity(text) {
  const raw = String(text || '').trim().replace(',', '.');
  if (!raw) return null;
  if (raw === '½') return 0.5;
  if (raw === '¼') return 0.25;
  if (raw === '¾') return 0.75;
  if (raw === '⅓') return 1 / 3;
  if (raw === '⅔') return 2 / 3;
  if (raw.indexOf('/') >= 0) {
    const parts = raw.split('/');
    const top = parseFloat(parts[0]);
    const bottom = parseFloat(parts[1]);
    if (isFinite(top) && isFinite(bottom) && bottom > 0) return top / bottom;
    return null;
  }
  const mixed = /^(\d+(?:\.\d+)?)\s*([½¼¾])$/.exec(raw);
  if (mixed) {
    const base = parseFloat(mixed[1]);
    const fraction = mixed[2] === '½' ? 0.5 : (mixed[2] === '¼' ? 0.25 : 0.75);
    return base + fraction;
  }
  const value = parseFloat(raw);
  return isFinite(value) && value > 0 ? value : null;
}

function clampGrams(grams) {
  const value = recipes.roundGrams(Number(grams) || 0);
  return Math.max(1, Math.min(3000, value));
}

/* Una riga di ingrediente diventa { name, grams }. Le unità note si
   convertono; un numero senza unità si legge come pezzi da circa 100 g e una
   riga senza quantità resta a 100 g: sono stime dichiarate, che l'utente
   corregge nella schermata di controllo. */
function parseIngredient(raw) {
  const line = cleanText(raw).slice(0, 200);
  if (!line) return null;
  const trailing = /^(.+?)[\s,]+(\d+(?:[.,]\d+)?)\s*(g|gr|grammi|grammo)?\.?$/i.exec(line);
  if (trailing) {
    const name = trailing[1].replace(/\s+/g, ' ').trim();
    const grams = Number(trailing[2].replace(',', '.'));
    if (name && isFinite(grams) && grams > 0) {
      return { name: name, grams: clampGrams(grams) };
    }
  }
  const leading = QUANTITY_PATTERN.exec(line);
  if (leading) {
    const quantity = parseQuantity(leading[1]);
    const rest = leading[2].trim();
    if (quantity && rest) {
      const unit = UNIT_PATTERN.exec(rest);
      if (unit) {
        const unitName = unit[1].toLowerCase().replace(/\.$/, '');
        const factor = UNIT_FACTORS[unitName];
        const name = (unit[2] || '').replace(/^di\s+/i, '').trim();
        if (factor && name) return { name: name, grams: clampGrams(quantity * factor) };
      }
      if (/^(q\.?\s*b\.?|quanto basta|a piacere|to taste)\b/i.test(rest)) {
        return { name: rest, grams: 1 };
      }
      const nameOnly = rest.replace(/^di\s+/i, '').trim();
      if (nameOnly) return { name: nameOnly, grams: clampGrams(quantity * 100) };
    }
  }
  if (/q\.?\s*b\.?|quanto basta|a piacere|to taste/i.test(line)) return { name: line, grams: 1 };
  return { name: line, grams: 100 };
}

/* ---------------- allergeni: solo segnalazione ---------------- */

const ALLERGEN_KEYWORDS = {
  'glutine': ['glutine', 'gluten', 'grano', 'frumento', 'farina', 'farine', 'pasta', 'pane', 'semola', 'orzo', 'farro', 'segale', 'avena', 'pangrattato', 'couscous', 'pizza', 'focaccia', 'biscotto', 'biscotti', 'seitan', 'spaghetti', 'penne', 'rigatoni', 'tagliatelle', 'lasagne', 'gnocchi'],
  'lattosio': ['lattosio', 'latte', 'burro', 'panna', 'formaggio', 'formaggi', 'parmigiano', 'grana', 'pecorino', 'ricotta', 'mozzarella', 'yogurt', 'mascarpone', 'gelato', 'milk', 'cheese', 'butter', 'cream', 'dairy'],
  'uova': ['uova', 'uovo', 'albume', 'albumi', 'tuorlo', 'tuorli', 'egg', 'eggs', 'maionese'],
  'pesce': ['pesce', 'salmone', 'tonno', 'merluzzo', 'orata', 'branzino', 'spigola', 'sgombro', 'alici', 'acciughe', 'sardine', 'sarde', 'baccala', 'stoccafisso', 'trota', 'pesce spada', 'fish', 'salmon', 'tuna', 'cod', 'anchovy', 'anchovies'],
  'crostacei': ['crostacei', 'gamberi', 'gamberetti', 'gambero', 'scampi', 'astice', 'aragosta', 'granchio', 'crustaceans', 'shrimp', 'prawn', 'lobster', 'crab'],
  'frutta a guscio': ['frutta a guscio', 'frutta secca', 'mandorle', 'mandorla', 'noci', 'noce', 'nocciole', 'nocciola', 'pistacchi', 'pistacchio', 'anacardi', 'anacardio', 'arachidi', 'arachide', 'pinoli', 'nuts', 'almond', 'almonds', 'walnut', 'walnuts', 'hazelnut', 'hazelnuts', 'peanut', 'peanuts', 'pistachio', 'cashew'],
  'soia': ['soia', 'soy', 'soya', 'tofu', 'edamame', 'tamari', 'miso'],
  'sedano': ['sedano', 'celery'],
  'senape': ['senape', 'mustard'],
  'sesamo': ['sesamo', 'sesame', 'tahini', 'tahina']
};

function searchable(text) {
  return String(text == null ? '' : text)
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

function keywordInText(text, keyword) {
  const hay = searchable(text);
  const needle = searchable(keyword);
  if (!needle) return false;
  const escaped = needle.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  /* Confine di parola per non leggere «uovo» dentro «nuovo». */
  return new RegExp('(^|[^a-z])' + escaped + '($|[^a-z])').test(hay);
}

function detectAllergens(ingredients) {
  const lines = (Array.isArray(ingredients) ? ingredients : []).map(function (ing) {
    if (ing && typeof ing === 'object') return String(ing.name || '');
    return String(ing == null ? '' : ing);
  }).filter(Boolean);
  const out = [];
  (product.FOOD_ALLERGENS || []).forEach(function (allergen) {
    const keywords = ALLERGEN_KEYWORDS[allergen] || [allergen];
    const matched = [];
    lines.forEach(function (line) {
      if (matched.length >= 6) return;
      const hit = keywords.some(function (keyword) { return keywordInText(line, keyword); });
      if (hit) {
        const short = line.slice(0, 80);
        if (matched.indexOf(short) < 0) matched.push(short);
      }
    });
    if (matched.length) out.push({ allergen: allergen, ingredients: matched });
  });
  return out;
}

function allergenNotice(allergens) {
  const list = Array.isArray(allergens) ? allergens : [];
  if (list.length) {
    return 'Segnalazione automatica dai nomi degli ingredienti: non è una dichiarazione di sicurezza — verifica etichette, contaminazioni e fonte.';
  }
  return 'Nessun allergene riconosciuto automaticamente nei nomi degli ingredienti: l’assenza di segnalazioni non dichiara la ricetta sicura — verifica etichette, contaminazioni e fonte.';
}

function buildDraft(extracted, options) {
  const opts = options || {};
  const sourceUrl = String(opts.sourceUrl || '');
  const name = cleanText(extracted && extracted.name).slice(0, 120);
  if (name.length < 2) return { error: 'la pagina non dichiara il nome della ricetta' };
  const ingredients = [];
  toArray(extracted.ingredients).forEach(function (line) {
    if (ingredients.length >= 40) return;
    const parsed = parseIngredient(line);
    if (!parsed) return;
    const duplicate = ingredients.some(function (existing) {
      return existing.name.toLowerCase() === parsed.name.toLowerCase() && existing.grams === parsed.grams;
    });
    if (!duplicate) ingredients.push(parsed);
  });
  const instructions = String(extracted.instructions || '').slice(0, 4000);
  const image = resolveHttpsUrl(extracted.image, sourceUrl);
  const allergens = detectAllergens(toArray(extracted.ingredients));
  let label = '';
  try { label = new URL(sourceUrl).hostname.replace(/^www\./i, ''); } catch (e) { label = ''; }
  return {
    name: name,
    servings: extracted.servings == null ? null : parseServings(extracted.servings),
    ingredients: ingredients,
    instructions: instructions,
    image: image,
    source: { type: 'link', label: label, url: sourceUrl.slice(0, 500) },
    allergens: allergens,
    allergenNotice: allergenNotice(allergens)
  };
}

/* ---------------- indirizzi pubblici (niente reti private) ---------------- */

function normalizeUrl(raw) {
  let text = String(raw == null ? '' : raw).trim();
  if (!text) return { error: 'incolla l’indirizzo di una ricetta' };
  if (text.length > 1000) return { error: 'indirizzo troppo lungo' };
  if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(text)) text = 'https://' + text;
  let url;
  try { url = new URL(text); } catch (e) { return { error: 'indirizzo non valido' }; }
  if (url.protocol !== 'https:') return { error: 'serve un indirizzo https://' };
  if (url.username || url.password) return { error: 'indirizzo non valido' };
  const host = url.hostname.toLowerCase().replace(/\.$/, '');
  if (!host || host.length > 253) return { error: 'indirizzo non valido' };
  if (net.isIP(host.replace(/^\[|\]$/g, ''))) return { error: 'scrivi il nome del sito, non un indirizzo IP' };
  if (host === 'localhost' || host.indexOf('.') < 0 || /\.(?:local|localhost|internal|lan|home\.arpa)$/i.test(host)) {
    return { error: 'l’indirizzo non è un sito pubblico' };
  }
  return { url: url };
}

function isPrivateAddress(address) {
  const ip = String(address == null ? '' : address).trim().toLowerCase();
  if (net.isIPv6(ip)) {
    const bare = ip.replace(/%.*$/, '');
    if (bare === '::' || bare === '::1') return true;
    if (/^f[cd]/.test(bare)) return true;
    if (/^fe[89ab]/.test(bare)) return true;
    if (/^ff/.test(bare)) return true;
    const mapped = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/.exec(bare);
    if (mapped) return isPrivateAddress(mapped[1]);
    const mappedHex = /^::ffff:([0-9a-f]{1,4}):([0-9a-f]{1,4})$/.exec(bare);
    if (mappedHex) {
      const high = parseInt(mappedHex[1], 16);
      const low = parseInt(mappedHex[2], 16);
      const asIpv4 = [(high >> 8) & 255, high & 255, (low >> 8) & 255, low & 255].join('.');
      return isPrivateAddress(asIpv4);
    }
    return false;
  }
  if (!net.isIPv4(ip)) return true;
  const parts = ip.split('.').map(Number);
  if (parts.length !== 4 || parts.some(function (n) { return !Number.isFinite(n) || n < 0 || n > 255; })) return true;
  if (parts[0] === 0 || parts[0] === 10 || parts[0] === 127) return true;
  if (parts[0] === 100 && parts[1] >= 64 && parts[1] <= 127) return true;
  if (parts[0] === 169 && parts[1] === 254) return true;
  if (parts[0] === 172 && parts[1] >= 16 && parts[1] <= 31) return true;
  if (parts[0] === 192 && parts[1] === 168) return true;
  if (parts[0] === 192 && parts[1] === 0 && (parts[2] === 0 || parts[2] === 2)) return true;
  if (parts[0] === 198 && (parts[1] === 18 || parts[1] === 19)) return true;
  if (parts[0] === 198 && parts[1] === 51 && parts[2] === 100) return true;
  if (parts[0] === 203 && parts[1] === 0 && parts[2] === 113) return true;
  if (parts[0] >= 224) return true;
  return false;
}

function defaultResolver(hostname) {
  return dns.promises.lookup(hostname, { all: true });
}

async function assertPublicHost(hostname, resolver) {
  const lookup = typeof resolver === 'function' ? resolver : defaultResolver;
  let rows;
  try { rows = await lookup(hostname); } catch (e) { throw makeError('sito non trovato', 'recipe-url', 400); }
  const list = Array.isArray(rows) ? rows : (rows ? [rows] : []);
  const addresses = list.map(function (row) { return typeof row === 'string' ? row : (row && row.address); }).filter(Boolean);
  if (!addresses.length) throw makeError('sito non trovato', 'recipe-url', 400);
  for (let i = 0; i < addresses.length; i += 1) {
    if (isPrivateAddress(addresses[i])) throw makeError('l’indirizzo punta a una rete privata', 'recipe-url', 400);
  }
}

async function readBytesLimited(response, maxBytes) {
  const limit = Number(maxBytes) > 0 ? Number(maxBytes) : PAGE_MAX_BYTES;
  if (response && response.body && typeof response.body.getReader === 'function') {
    const reader = response.body.getReader();
    const chunks = [];
    let total = 0;
    for (;;) {
      const step = await reader.read();
      if (step.done) break;
      if (!step.value) continue;
      const chunk = Buffer.from(step.value);
      total += chunk.length;
      if (total > limit) {
        try { await reader.cancel(); } catch (e) { /* già chiuso */ }
        throw makeError('contenuto troppo grande (oltre ' + Math.round(limit / 1024) + ' KB)', 'recipe-too-large', 413);
      }
      chunks.push(chunk);
    }
    return Buffer.concat(chunks);
  }
  const buffer = Buffer.from(await response.arrayBuffer());
  if (buffer.length > limit) throw makeError('contenuto troppo grande (oltre ' + Math.round(limit / 1024) + ' KB)', 'recipe-too-large', 413);
  return buffer;
}

async function fetchPublic(startUrl, options) {
  const opts = options || {};
  const fetcher = typeof opts.fetcher === 'function' ? opts.fetcher : globalThis.fetch;
  const timeoutMs = Number(opts.timeoutMs) > 0 ? Number(opts.timeoutMs) : FETCH_TIMEOUT_MS;
  const maxRedirects = opts.maxRedirects == null ? 3 : Number(opts.maxRedirects);
  let url = startUrl;
  for (let hop = 0; hop <= maxRedirects; hop += 1) {
    if (!url || url.protocol !== 'https:') throw makeError('serve un indirizzo https://', 'recipe-url', 400);
    await assertPublicHost(url.hostname.toLowerCase().replace(/\.$/, ''), opts.resolver);
    let response;
    try {
      response = await fetcher(url.href, {
        method: 'GET',
        redirect: 'manual',
        signal: AbortSignal.timeout(timeoutMs),
        headers: Object.assign({ Accept: opts.accept || 'text/html,application/xhtml+xml;q=0.9,*/*;q=0.5' }, opts.headers || {})
      });
    } catch (error) {
      const timedOut = error && (error.name === 'TimeoutError' || error.name === 'AbortError');
      throw makeError(timedOut ? 'la pagina non risponde in tempo' : 'pagina non raggiungibile', 'recipe-fetch', 502);
    }
    if (response && [301, 302, 303, 307, 308].indexOf(response.status) >= 0) {
      let location = '';
      try { location = response.headers && response.headers.get ? String(response.headers.get('location') || '') : ''; } catch (e) { location = ''; }
      if (!location) throw makeError('redirect senza destinazione', 'recipe-fetch', 502);
      if (hop === maxRedirects) throw makeError('troppi redirect', 'recipe-fetch', 502);
      let next;
      try { next = new URL(location, url); } catch (e) { throw makeError('redirect non valido', 'recipe-url', 400); }
      if (next.protocol !== 'https:' || next.username || next.password) throw makeError('redirect non valido', 'recipe-url', 400);
      const checked = normalizeUrl(next.href);
      if (checked.error) throw makeError(checked.error, 'recipe-url', 400);
      url = checked.url;
      continue;
    }
    return { response: response, url: url };
  }
  throw makeError('troppi redirect', 'recipe-fetch', 502);
}

async function imagePreview(imageUrl, options) {
  const opts = options || {};
  const normalized = normalizeUrl(imageUrl);
  if (normalized.error) return '';
  const fetched = await fetchPublic(normalized.url, {
    fetcher: opts.fetcher,
    resolver: opts.resolver,
    timeoutMs: opts.imageTimeoutMs || 8000,
    maxRedirects: 2,
    accept: 'image/*'
  });
  const response = fetched.response;
  if (!response || !response.ok) return '';
  let type = '';
  try { type = String(response.headers && response.headers.get ? response.headers.get('content-type') || '' : '').split(';')[0].trim().toLowerCase(); } catch (e) { type = ''; }
  if (ALLOWED_IMAGE_TYPES.indexOf(type) < 0) return '';
  let bytes;
  try { bytes = await readBytesLimited(response, opts.maxImageBytes || IMAGE_MAX_BYTES); } catch (e) { return ''; }
  if (!bytes || !bytes.length) return '';
  return 'data:' + type + ';base64,' + bytes.toString('base64');
}

async function fetchRecipePage(rawUrl, options) {
  const opts = options || {};
  const normalized = normalizeUrl(rawUrl);
  if (normalized.error) throw makeError(normalized.error, 'recipe-url', 400);
  const fetched = await fetchPublic(normalized.url, {
    fetcher: opts.fetcher,
    resolver: opts.resolver,
    timeoutMs: opts.timeoutMs,
    maxRedirects: opts.maxRedirects,
    accept: 'text/html,application/xhtml+xml;q=0.9,*/*;q=0.5'
  });
  const response = fetched.response;
  if (!response) throw makeError('pagina non raggiungibile', 'recipe-fetch', 502);
  if (!response.ok) throw makeError('la pagina ha risposto ' + response.status, 'recipe-fetch', 502);
  let contentType = '';
  try { contentType = String(response.headers && response.headers.get ? response.headers.get('content-type') || '' : '').toLowerCase(); } catch (e) { contentType = ''; }
  if (contentType && contentType.indexOf('html') < 0 && contentType.indexOf('xml') < 0) {
    throw makeError('la pagina non è HTML', 'recipe-not-html', 422);
  }
  const bytes = await readBytesLimited(response, opts.maxBytes || PAGE_MAX_BYTES);
  const extracted = extractRecipe(bytes.toString('utf8'), fetched.url.href);
  if (!extracted) {
    throw makeError('nessuna ricetta strutturata (schema.org ld+json o microdata) trovata nella pagina', 'recipe-not-found', 422);
  }
  const draft = buildDraft(extracted, { sourceUrl: fetched.url.href });
  if (draft.error) throw makeError(draft.error, 'recipe-not-found', 422);
  if (draft.image) {
    let preview = '';
    try { preview = await imagePreview(draft.image, opts); } catch (e) { preview = ''; }
    if (preview) draft.imagePreview = preview;
  }
  return draft;
}

module.exports = {
  extractRecipe: extractRecipe,
  buildDraft: buildDraft,
  parseIngredient: parseIngredient,
  parseServings: parseServings,
  detectAllergens: detectAllergens,
  allergenNotice: allergenNotice,
  normalizeUrl: normalizeUrl,
  isPrivateAddress: isPrivateAddress,
  fetchRecipePage: fetchRecipePage
};
