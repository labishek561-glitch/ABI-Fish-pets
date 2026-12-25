(function () {
  const CANONICAL = [
    { value: 'freshwater', label: 'Freshwater Fish' },
    { value: 'birds',  label: 'birds' },
    { value: 'equipment',  label: 'Aquarium Equipment' },
    { value: 'food',       label: 'Food & Accessories' }
  ];

  function isCategorySelect(sel) {
    if (!sel || sel.tagName !== 'SELECT') return false;
    if (sel.dataset.abiFixed) return false;
    const id = (sel.id || '').toLowerCase();
    const name = (sel.name || '').toLowerCase();
    if (id.includes('category') || name.includes('category')) return true;
    const opts = [...sel.options].map(o => o.value.toLowerCase()).join(' ');
    return /fresh|salt|equip|food|fish|aquarium/.test(opts);
  }

  function fixSelect(sel) {
    const prev = sel.value;
    sel.innerHTML = CANONICAL
      .map(c => `<option value="${c.value}">${c.label}</option>`)
      .join('');
    if (CANONICAL.some(c => c.value === prev)) {
      sel.value = prev;
    } else if (prev) {
      const p = prev.toLowerCase();
      if (/fresh|betta|guppy|gold/.test(p)) sel.value = 'freshwater';
      else if (/salt|marine|clown|reef/.test(p)) sel.value = 'saltwater';
      else if (/equip|filter|pump|light|tank/.test(p)) sel.value = 'equipment';
      else if (/food|feed|accessor|decor|medic/.test(p)) sel.value = 'food';
    }
    sel.dataset.abiFixed = '1';
  }

  function run() {
    document.querySelectorAll('select').forEach(sel => {
      if (isCategorySelect(sel)) fixSelect(sel);
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', run);
  } else {
    run();
  }
  new MutationObserver(run).observe(document.body, { childList: true, subtree: true });
})();
