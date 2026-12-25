import { initializeApp, getApps, getApp }
  from 'https://www.gstatic.com/firebasejs/10.12.0/firebase-app.js';
import {
  getFirestore, collection, query, where, getDocs, doc, updateDoc
} from 'https://www.gstatic.com/firebasejs/10.12.0/firebase-firestore.js';
import { firebaseConfig } from './firebase-config.js';

const app = getApps().length ? getApp() : initializeApp(firebaseConfig);
const db = getFirestore(app);

const btn = document.createElement('button');
btn.innerHTML = '★ Manage Special Products';
btn.style.cssText = `
  position:fixed;bottom:20px;right:20px;z-index:99999;
  padding:12px 20px;border-radius:999px;
  background:linear-gradient(135deg,#facc15,#f59e0b);
  color:#2a1a00;font-weight:800;font-size:14px;border:none;
  cursor:pointer;box-shadow:0 8px 24px rgba(245,158,11,.45);
  font-family:system-ui,-apple-system,sans-serif;
`;
document.body.appendChild(btn);

const panel = document.createElement('div');
panel.style.cssText = `
  position:fixed;inset:0;z-index:99998;background:rgba(6,42,69,.55);
  backdrop-filter:blur(4px);display:none;align-items:center;justify-content:center;
  padding:16px;font-family:system-ui,-apple-system,sans-serif;
`;
panel.innerHTML = `
  <div style="background:#fff;border-radius:20px;width:100%;max-width:700px;
              max-height:88vh;display:flex;flex-direction:column;
              box-shadow:0 20px 60px rgba(6,42,69,.35);color:#0b253a;">
    <div style="padding:18px 22px;border-bottom:1px solid #dceaf3;
                display:flex;justify-content:space-between;align-items:center;">
      <div>
        <div style="font-size:17px;font-weight:800;">★ Special Products Manager</div>
        <div style="font-size:12px;color:#4a657a;margin-top:2px;">
          Toggle ★ to show or hide a product in the homepage Special Products section.
        </div>
      </div>
      <button id="abiSpClose" style="width:36px;height:36px;border-radius:10px;
              background:#eef7fc;color:#0369a1;font-size:18px;border:none;cursor:pointer;">✕</button>
    </div>
    <div id="abiSpList" style="flex:1;overflow-y:auto;padding:16px 22px;">
      <div style="text-align:center;padding:36px;color:#8299ab;">Loading approved products…</div>
    </div>
  </div>`;
document.body.appendChild(panel);

let products = [];
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, c =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

async function load() {
  try {
    const q = query(collection(db, 'products'), where('approved', '==', true));
    const snap = await getDocs(q);
    products = snap.docs.map(d => ({ id: d.id, ...d.data() }));
    render();
  } catch (err) {
    console.error('[ABI admin-special]', err);
    document.getElementById('abiSpList').innerHTML =
      `<div style="text-align:center;padding:36px;color:#e11d48;">Failed to load products.</div>`;
  }
}

function render() {
  const list = document.getElementById('abiSpList');
  if (!products.length) {
    list.innerHTML = `<div style="text-align:center;padding:36px;color:#8299ab;">
      No approved products found.
    </div>`;
    return;
  }
  list.innerHTML = products.map(p => {
    const img = p.image || p.img || p.imageUrl || '';
    const isSpecial = p.special === true;
    const price = Number(p.price) || 0;
    return `
      <div style="display:flex;gap:12px;align-items:center;padding:12px;
                  border:1px solid #dceaf3;border-radius:14px;margin-bottom:10px;
                  background:${isSpecial ? '#fffbeb' : '#fff'};">
        <div style="width:58px;height:58px;border-radius:10px;background:#eef7fc;overflow:hidden;flex-shrink:0;">
          ${img ? `<img src="${esc(img)}" style="width:100%;height:100%;object-fit:cover;">` : ''}
        </div>
        <div style="flex:1;min-width:0;">
          <div style="font-weight:700;font-size:14px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">
            ${esc(p.name || 'Unnamed')}
          </div>
          <div style="font-size:12px;color:#4a657a;margin-top:2px;">
            Rs ${price.toLocaleString('en-IN')} · ${esc(p.category || 'No category')}
          </div>
        </div>
        <button data-id="${esc(p.id)}" data-sp="${isSpecial}"
                style="padding:8px 14px;border-radius:999px;font-weight:800;font-size:12px;
                       border:none;cursor:pointer;min-width:96px;
                       background:${isSpecial ? '#facc15' : '#eef7fc'};
                       color:${isSpecial ? '#2a1a00' : '#0369a1'};">
          ${isSpecial ? '★ Special' : '☆ Regular'}
        </button>
      </div>`;
  }).join('');

  list.querySelectorAll('button[data-id]').forEach(b => {
    b.addEventListener('click', async () => {
      const id = b.dataset.id;
      const cur = b.dataset.sp === 'true';
      try {
        await updateDoc(doc(db, 'products', id), { special: !cur });
        const p = products.find(x => x.id === id);
        if (p) p.special = !cur;
        render();
      } catch (err) {
        console.error('[ABI admin-special] toggle failed:', err);
        alert('Failed to update. Check console.');
      }
    });
  });
}

btn.addEventListener('click', () => {
  panel.style.display = 'flex';
  load();
});
document.getElementById('abiSpClose').addEventListener('click', () => {
  panel.style.display = 'none';
});
panel.addEventListener('click', (e) => {
  if (e.target === panel) panel.style.display = 'none';
});
