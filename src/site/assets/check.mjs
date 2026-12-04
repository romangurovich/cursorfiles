// Hashes files in the browser and matches them against the published index.
// Nothing is uploaded. All advisory text is inserted with textContent, never as HTML.
import { normalizeBytes, SHA256_PATTERN } from './normalize.mjs';

const indexUrl = new URL('../api/v1/index.json', import.meta.url);
const pageUrl = (id) => new URL(`../advisories/${encodeURIComponent(id)}/`, import.meta.url).href;

let indexPromise;
function loadIndex() {
  indexPromise ??= fetch(indexUrl, { cache: 'no-cache' }).then((r) => {
    if (!r.ok) throw new Error(`Could not load the advisory list (HTTP ${r.status}).`);
    return r.json();
  });
  return indexPromise;
}

async function sha256Hex(bytes) {
  const digest = await crypto.subtle.digest('SHA-256', normalizeBytes(bytes));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

function el(tag, attrs = {}, ...children) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === 'class') node.className = v;
    else node.setAttribute(k, v);
  }
  for (const c of children) node.append(c);
  return node;
}

function lookup(index, hash) {
  const live = index.advisories.filter((a) => !a.withdrawn);
  return {
    affected: live.filter((a) => a.sha256.includes(hash)),
    fixed: live.filter((a) => a.fixed_sha256.includes(hash)),
  };
}

function resultCard(name, hash, { affected, fixed }) {
  const card = el('div', { class: `card result ${affected.length ? 'result-hit' : 'result-clear'}` });
  card.append(el('h3', {}, name));
  card.append(el('p', { class: 'muted small' }, 'SHA-256 ', el('code', { class: 'hash' }, hash)));
  if (affected.length) {
    const n = affected.length;
    card.append(el('p', {}, el('strong', {}, `${n} ${n === 1 ? 'advisory covers' : 'advisories cover'} this exact file.`)));
    const list = el('ul');
    for (const a of affected) {
      const sevLabel = a.severity.charAt(0).toUpperCase() + a.severity.slice(1);
      const sev = el('span', { class: `badge badge-severity badge-severity-${a.severity}` }, sevLabel);
      list.append(el('li', {}, sev, ' ', el('a', { href: pageUrl(a.id) }, a.id), `: ${a.summary}`));
    }
    card.append(list);
  } else if (fixed.length) {
    card.append(el('p', {}, 'No open advisories. This is the fixed version named in ', el('a', { href: pageUrl(fixed[0].id) }, fixed[0].id), '.'));
  } else {
    card.append(el('p', {}, 'No advisories for this file. That means no known issue, not that the file is safe.'));
  }
  return card;
}

const results = document.getElementById('results');

function showError(message) {
  results.replaceChildren(el('div', { class: 'notice notice-withdrawn' }, message));
}

async function checkFiles(files) {
  if (!files.length) return;
  try {
    const index = await loadIndex();
    const cards = [];
    for (const file of files) {
      const hash = await sha256Hex(new Uint8Array(await file.arrayBuffer()));
      cards.push(resultCard(file.name, hash, lookup(index, hash)));
    }
    results.replaceChildren(...cards);
  } catch (e) {
    showError(e.message);
  }
}

async function checkHash(raw) {
  const hash = raw.trim().toLowerCase();
  if (!SHA256_PATTERN.test(hash)) return showError('A SHA-256 hash is 64 characters, 0-9 and a-f.');
  try {
    const index = await loadIndex();
    results.replaceChildren(resultCard('Pasted hash', hash, lookup(index, hash)));
  } catch (e) {
    showError(e.message);
  }
}

const fileInput = document.getElementById('file');
const drop = document.querySelector('.file-drop');
const hashInput = document.getElementById('hash');

fileInput.addEventListener('change', () => checkFiles([...fileInput.files]));
document.getElementById('hash-check').addEventListener('click', () => checkHash(hashInput.value));
hashInput.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') checkHash(hashInput.value);
});
for (const type of ['dragenter', 'dragover']) {
  drop.addEventListener(type, (e) => {
    e.preventDefault();
    drop.classList.add('dragging');
  });
}
for (const type of ['dragleave', 'drop']) {
  drop.addEventListener(type, () => drop.classList.remove('dragging'));
}
drop.addEventListener('drop', (e) => {
  e.preventDefault();
  checkFiles([...e.dataTransfer.files]);
});
