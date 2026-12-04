// Filters the advisory table as you type. Works without JavaScript too: the full table is in the page.
const input = document.getElementById('filter');
const rows = [...document.querySelectorAll('#advisories tbody tr')];
const empty = document.getElementById('filter-empty');

input?.addEventListener('input', () => {
  const terms = input.value.toLowerCase().split(/\s+/).filter(Boolean);
  let shown = 0;
  for (const row of rows) {
    const match = terms.every((t) => row.dataset.search.includes(t));
    row.hidden = !match;
    if (match) shown++;
  }
  if (empty) empty.hidden = shown > 0;
});
