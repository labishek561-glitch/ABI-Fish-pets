import {
  loadApprovedProducts, onAuthChange, signIn, signUp,
  signOutUser, placeOrder
} from './firebase.js';

const CART_KEY = 'abi_cart_v3';

const CATEGORIES = {
  freshwater: { label: 'Freshwater Fish',    sub: 'Goldfish, Betta, Guppy & more' },
  birds:  { label: 'Birds',              sub: 'Parrots, Budgies, Finches & more' },
  equipment:  { label: 'Aquarium Equipment', sub: 'Filters, Lights, Pumps & Tanks' },
  food:       { label: 'Food & Accessories', sub: 'Feeds, Conditioners & Decor' }
};
let cart = readLS(CART_KEY) || [];

const State = {
  products: [],
  special: [],
  view: 'home',
  currentCategory: null,
  user: null,
  pendingAfterAuth: null
};

/* ---------------- UTILS ---------------- */
const $  = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];

function readLS(k) {
  try { return JSON.parse(localStorage.getItem(k)) || null; }
  catch { return null; }
}
function writeLS(k, v) {
  try { localStorage.setItem(k, JSON.stringify(v)); } catch {}
}

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, c =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const npr = (n) => {
  const v = Number(n) || 0;
  return v.toLocaleString('en-IN', { maximumFractionDigits: 0 });
};

const PLACEHOLDER_IMG = 'data:image/svg+xml;utf8,' + encodeURIComponent(
  `<svg xmlns="http://www.w3.org/2000/svg" width="400" height="320" viewBox="0 0 400 320">
    <rect width="400" height="320" fill="#eef7fc"/>
    <text x="50%" y="50%" text-anchor="middle" fill="#8299ab" font-size="16" font-family="Arial">No Image</text>
  </svg>`
);

const imgOf = (p) => p.image || p.img || p.imageUrl || p.photo || p.imagePath || PLACEHOLDER_IMG;

/* FIX #2: handle string "0", "false", etc. properly */
const isInStock = (p) => {
  if (p.available === false) return false;
  if (p.stock === false) return false;
  if (p.stock === undefined || p.stock === null || p.stock === '') return true;

  const n = Number(p.stock);
  if (isFinite(n) && n <= 0) return false;

  if (typeof p.stock === 'string') {
    const lower = p.stock.toLowerCase().trim();
    if (lower === 'false' || lower === 'no' || lower === 'out' || lower === 'out of stock') return false;
  }
  return true;
};

const getPrice = (p) => {
  const v = Number(p.price);
  return isFinite(v) ? v : 0;
};

/* FIX #3: broader field detection for category */
function normaliseCategory(p) {
  const raw = String(
    p.category || p.type || p.cat || p.categoryName ||
    p.categoryId || p.group || p.section || ''
  ).toLowerCase().trim();

  if (!raw) return 'other';

  if (/fresh|goldfish|ranchu|oranda|betta|guppy|flowerhorn|angelfish|tetra|molly|platy|cichlid|gourami/.test(raw)) return 'freshwater';
  if (/bird|parrot|budgie|finch|cockatiel|lovebird|avian|pigeon|cockatoo/.test(raw)) return 'birds';
  if (/equip|filter|pump|light|heat|tank|aerator|air|thermo|skimmer|aquarium\s*equip/.test(raw)) return 'equipment';
  if (/food|feed|nutrition|condition|medic|decor|substrate|accessor|tool|supplement|plant/.test(raw)) return 'food';

  return 'other';
}

/* ---------------- TOAST ---------------- */
let toastTimer;
function toast(msg) {
  const el = $('#toast');
  if (!el) return;
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 2400);
}

/* ---------------- PRODUCT CARD ---------------- */
function productCard(p, opts = {}) {
  const id = p.id;
  const inStock = isInStock(p);
  const price = getPrice(p);
  const catKey = normaliseCategory(p);
  const catLabel = CATEGORIES[catKey]?.label || p.category || 'Aquarium';
  const isSpecial = opts.showSpecialBadge && p.special === true;

  let badgeHtml = '';
  if (isSpecial) {
    badgeHtml = `<span class="product-card__badge product-card__badge--special">Special</span>`;
  } else if (inStock) {
    badgeHtml = `<span class="product-card__badge">New</span>`;
  }
  const outBadge = !inStock
    ? `<span class="product-card__badge product-card__badge--out">Out of Stock</span>`
    : '';

  return `
    <article class="product-card" data-id="${esc(id)}">
      <div class="product-card__media" data-action="details" role="button" tabindex="0" aria-label="View ${esc(p.name || 'product')}">
        <img src="${esc(imgOf(p))}" alt="${esc(p.name || 'Product')}" loading="lazy" width="640" height="520">
        ${badgeHtml}
        ${outBadge}
      </div>

      <div class="product-card__info">
        <div class="product-card__cat">${esc(catLabel)}</div>
        <h3 class="product-card__name" data-action="details">${esc(p.name || 'Unnamed Product')}</h3>

        <div class="product-card__footer">
          <div class="product-card__price">Rs ${npr(price)}<small>NPR</small></div>
          <button class="product-card__pill-btn" data-action="buy" ${inStock ? '' : 'disabled'}
                  aria-label="Buy ${esc(p.name || 'product')}">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4">
              <circle cx="9" cy="21" r="1"/><circle cx="20" cy="21" r="1"/>
              <path d="M1 1h4l2.7 13.4a2 2 0 0 0 2 1.6h9.7a2 2 0 0 0 2-1.6L23 6H6"/>
            </svg>
            Buy
          </button>
        </div>

        <div class="product-card__sub-actions">
          <button class="mini-link" data-action="add" ${inStock ? '' : 'disabled'}>+ Add to Cart</button>
          <button class="mini-link" data-action="details">View Details</button>
        </div>
      </div>
    </article>`;
}

function emptyState(title, msg) {
  return `
    <div class="empty-state">
      <svg width="46" height="46" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5">
        <circle cx="11" cy="11" r="7"/><path d="M21 21l-4.3-4.3"/>
      </svg>
      <h3>${esc(title)}</h3>
      <p>${esc(msg)}</p>
    </div>`;
}

/* ---------------- ROUTING ---------------- */
function parseHash() {
  const raw = location.hash.replace(/^#/, '') || '/';
  if (raw.startsWith('/category/')) {
    return { view: 'category', cat: raw.split('/')[2] || null };
  }
  return { view: 'home', cat: null };
}

function applyRoute() {
  const route = parseHash();
  const homeView = $('#viewHome');
  const catView  = $('#viewCategory');
  if (!homeView || !catView) return;

  if (route.view === 'category' && CATEGORIES[route.cat]) {
    State.view = 'category';
    State.currentCategory = route.cat;
    homeView.hidden = true;
    catView.hidden = false;
    renderCategory(route.cat);
    window.scrollTo({ top: 0, behavior: 'auto' });
  } else {
    State.view = 'home';
    State.currentCategory = null;
    homeView.hidden = false;
    catView.hidden = true;
    renderHome();
  }
}

/* ---------------- RENDER HOME ---------------- */
function renderHome() {
  const grid = $('#specialGrid');
  const section = $('#specialSection');
  if (!grid || !section) return;

  section.hidden = false;

  if (!State.special.length) {
    grid.innerHTML = emptyState(
      'No Special Products Yet',
      'Admin has not featured any special products right now. Browse our categories above to see all approved items.'
    );
    return;
  }

  grid.innerHTML = State.special
    .map(p => productCard(p, { showSpecialBadge: true }))
    .join('');
    
    initSpecialCarousel();
}
/* ---------------- SPECIAL PRODUCTS AUTO-SWIPE (5 sec) ---------------- */
let specialTimer = null;
let specialIndex = 0;

function initSpecialCarousel() {
  const grid = $('#specialGrid');
  const dotsEl = $('#specialDots');
  if (!grid || !dotsEl) return;

  clearInterval(specialTimer);
  specialIndex = 0;

  const cards = [...grid.querySelectorAll('.product-card')];
  if (cards.length <= 1) {
    dotsEl.innerHTML = '';
    return;
  }

  dotsEl.innerHTML = cards.map((_, i) =>
    `<span class="${i === 0 ? 'active' : ''}" data-sindex="${i}"></span>`
  ).join('');

  const dots = [...dotsEl.querySelectorAll('span')];

  function updateDots(idx) {
    dots.forEach((d, i) => d.classList.toggle('active', i === idx));
  }

  function scrollToCard(idx) {
    specialIndex = (idx + cards.length) % cards.length;
    const card = cards[specialIndex];
    const gridWidth = grid.clientWidth;
    const cardWidth = card.offsetWidth;

    grid.scrollTo({
      left: card.offsetLeft - (gridWidth - cardWidth) / 2,
      behavior: 'smooth'
    });
    updateDots(specialIndex);
  }

  dots.forEach((dot, i) => {
    dot.addEventListener('click', () => {
      scrollToCard(i);
      resetTimer();
    });
  });

  let scrollTimeout;
  grid.addEventListener('scroll', () => {
    clearTimeout(scrollTimeout);
    scrollTimeout = setTimeout(() => {
      let closest = 0;
      let minDist = Infinity;
      cards.forEach((c, i) => {
        const dist = Math.abs(c.offsetLeft - grid.scrollLeft - (grid.clientWidth - c.offsetWidth) / 2);
        if (dist < minDist) { minDist = dist; closest = i; }
      });
      specialIndex = closest;
      updateDots(specialIndex);
    }, 120);
  }, { passive: true });

  grid.addEventListener('touchstart', () => clearInterval(specialTimer), { passive: true });
  grid.addEventListener('touchend', () => resetTimer(), { passive: true });

  function resetTimer() {
    clearInterval(specialTimer);
    specialTimer = setInterval(() => {
      scrollToCard(specialIndex + 1);
    }, 5000);
  }

  resetTimer();
}
/* ---------------- RENDER CATEGORY ---------------- */
function renderCategory(slug) {
  const meta = CATEGORIES[slug];
  if (!meta) return;

  const titleEl = $('#catViewTitle');
  const countEl = $('#catViewCount');
  const grid    = $('#categoryGrid');
  if (!titleEl || !grid) return;

  titleEl.textContent = meta.label;

  const items = State.products.filter(p => normaliseCategory(p) === slug);

  if (countEl) {
    countEl.textContent = items.length
      ? `${items.length} approved product${items.length === 1 ? '' : 's'} available`
      : '';
  }

  if (!items.length) {
    grid.innerHTML = emptyState(
      'No Products in this Category',
      `${meta.sub}. No approved products are listed here yet.`
    );
    return;
  }

  grid.innerHTML = items.map(p => productCard(p)).join('');
}

/* ---------------- CART ---------------- */
function updateCartBadge() {
  const count = cart.reduce((s, i) => s + (Number(i.qty) || 0), 0);
  const badge = $('#cartBadge');
  if (badge) {
    badge.textContent = count;
    badge.dataset.count = count;
  }
}

function addToCart(id, qty = 1) {
  const p = State.products.find(x => String(x.id) === String(id));
  if (!p) return false;
  if (!isInStock(p)) { toast('This product is out of stock'); return false; }

  const existing = cart.find(i => String(i.id) === String(id));
  if (existing) existing.qty = (Number(existing.qty) || 0) + qty;
  else cart.push({ id, qty });

  writeLS(CART_KEY, cart);
  updateCartBadge();
  renderCart();
  toast('Added to cart');
  return true;
}

function updateCartQty(id, qty) {
  qty = Math.max(0, Number(qty) || 0);
  if (qty === 0) return removeFromCart(id);
  const item = cart.find(i => String(i.id) === String(id));
  if (item) {
    item.qty = qty;
    writeLS(CART_KEY, cart);
    renderCart();
    updateCartBadge();
  }
}

function removeFromCart(id) {
  cart = cart.filter(i => String(i.id) !== String(id));
  writeLS(CART_KEY, cart);
  renderCart();
  updateCartBadge();
}

function clearCart() {
  cart = [];
  writeLS(CART_KEY, cart);
  renderCart();
  updateCartBadge();
}

function cartTotal() {
  return cart.reduce((sum, i) => {
    const p = State.products.find(x => String(x.id) === String(i.id));
    if (!p) return sum;
    return sum + getPrice(p) * (Number(i.qty) || 0);
  }, 0);
}

function renderCart() {
  const body = $('#cartBody');
  const foot = $('#cartFoot');
  if (!body || !foot) return;

  if (!cart.length) {
    body.innerHTML = `
      <div class="empty-state" style="padding:36px 16px;border:none;background:transparent">
        <h3>Your Cart is Empty</h3>
        <p>Browse our categories and add products to your cart.</p>
      </div>`;
    foot.innerHTML = '';
    return;
  }

  body.innerHTML = cart.map(item => {
    const p = State.products.find(x => String(x.id) === String(item.id));
    if (!p) return '';
    return `
      <div class="cart-line" data-id="${esc(p.id)}">
        <img src="${esc(imgOf(p))}" alt="${esc(p.name || '')}">
        <div>
          <div class="cart-line__name">${esc(p.name || 'Product')}</div>
          <div class="cart-line__price">Rs ${npr(getPrice(p))} × ${item.qty}</div>
          <button class="cart-line__remove" data-action="remove">Remove</button>
        </div>
        <div class="qty-stepper">
          <button data-action="qty-minus" aria-label="Decrease">−</button>
          <input type="number" value="${item.qty}" min="1" aria-label="Quantity">
          <button data-action="qty-plus" aria-label="Increase">+</button>
        </div>
      </div>`;
  }).join('');

  const subtotal = cartTotal();
  foot.innerHTML = `
    <div class="cart-summary">
      <div class="cart-summary__row"><span>Subtotal</span><span>Rs ${npr(subtotal)}</span></div>
      <div class="cart-summary__row cart-summary__row--total"><span>Total</span><span>Rs ${npr(subtotal)}</span></div>
    </div>
    <button class="btn btn-primary btn-block btn-lg" id="checkoutBtn">Proceed to Checkout</button>
  `;
}

/* ---------------- PRODUCT DETAIL MODAL ---------------- */
function openProductModal(id) {
  const p = State.products.find(x => String(x.id) === String(id));
  if (!p) return;

  const inStock = isInStock(p);
  const price = getPrice(p);
  const catKey = normaliseCategory(p);

  const specs = [
    ['Category', CATEGORIES[catKey]?.label || catKey],
    ['Breed / Type', p.breed],
    ['Size', p.size],
    ['Temperament', p.temperament],
    ['Water Requirements', p.water || p.waterParams],
    ['Care Level', p.careLevel || p.care],
    ['Availability', inStock ? 'In Stock' : 'Out of Stock']
  ].filter(([, v]) => v != null && v !== '');

  const titleEl = $('#productModalTitle');
  const bodyEl  = $('#productModalBody');
  const modal   = $('#productModal');
  if (!titleEl || !bodyEl || !modal) return;

  titleEl.textContent = p.name || 'Product Details';

  bodyEl.innerHTML = `
    <div class="pd-layout">
      <div class="pd-gallery">
        <img src="${esc(imgOf(p))}" alt="${esc(p.name || 'Product')}" width="800" height="640">
      </div>
      <div class="pd-info">
        <div class="product-card__cat">${esc(CATEGORIES[catKey]?.label || p.category || 'Aquarium')}</div>
        <h2 class="pd-name">${esc(p.name || 'Product')}</h2>
        <div class="pd-price">Rs ${npr(price)}<small>NPR</small></div>
        <p class="pd-desc">${esc(p.description || p.desc || 'No description provided.')}</p>

        ${specs.length ? `<dl class="pd-spec">${specs.map(([k, v]) =>
          `<dt>${esc(k)}</dt><dd>${esc(String(v))}</dd>`).join('')}</dl>` : ''}

        <div class="pd-actions">
          <div class="qty-stepper" role="group" aria-label="Quantity">
            <button type="button" data-qty="-1" aria-label="Decrease">−</button>
            <input id="pdQty" type="number" value="1" min="1" aria-label="Quantity">
            <button type="button" data-qty="1" aria-label="Increase">+</button>
          </div>
          <button class="btn btn-primary" id="pdBuy" ${inStock ? '' : 'disabled'}>
            ${inStock ? 'Buy Now' : 'Out of Stock'}
          </button>
          <button class="btn btn-outline" id="pdAdd" ${inStock ? '' : 'disabled'}>
            Add to Cart
          </button>
        </div>
      </div>
    </div>`;

  modal.classList.add('open');
  modal.setAttribute('aria-hidden', 'false');

  $$('[data-qty]', modal).forEach(btn => {
    btn.addEventListener('click', () => {
      const inp = $('#pdQty', modal);
      if (inp) inp.value = Math.max(1, (Number(inp.value) || 1) + Number(btn.dataset.qty));
    });
  });

  const qtyVal = () => Math.max(1, Number($('#pdQty', modal)?.value) || 1);

  $('#pdAdd', modal)?.addEventListener('click', () => {
    addToCart(p.id, qtyVal());
  });
  $('#pdBuy', modal)?.addEventListener('click', () => {
    closeModal(modal);
    handleBuyNow(p.id, qtyVal());
  });
}

/* ---------------- BUY NOW (LOGIN REQUIRED) ---------------- */
function handleBuyNow(productId, qty = 1) {
  const p = State.products.find(x => String(x.id) === String(productId));
  if (!p) return;
  if (!isInStock(p)) { toast('This product is out of stock'); return; }

  if (State.user) {
    addToCart(productId, qty);
    closeDrawer();
    openCheckout();
    return;
  }

  State.pendingAfterAuth = { type: 'buy', productId, qty };
  openAuthModal('Sign In Required to Buy');
  toast('Please sign in or register to continue');
}

/* ---------------- AUTH MODAL ---------------- */
let authMode = 'login';

function openAuthModal(title) {
  authMode = 'login';
  const titleEl = $('#authTitle');
  const modal   = $('#authModal');
  if (!titleEl || !modal) return;

  titleEl.textContent = title || 'Sign In';
  renderAuthForm();
  modal.classList.add('open');
  modal.setAttribute('aria-hidden', 'false');
}

function renderAuthForm() {
  const titleEl = $('#authTitle');
  const bodyEl  = $('#authBody');
  if (!titleEl || !bodyEl) return;

if (State.user) {
  const email = State.user.email || '';
  const displayName = State.user.displayName || email;
  const firstLetter = (displayName.trim().charAt(0) || 'U').toUpperCase();

  // Email/name anusar different premium color (optional tara ramro dekhincha)
  const colors = [
    ['#0369a1', '#06b6d4'],
    ['#0f766e', '#14b8a6'],
    ['#4338ca', '#6366f1'],
    ['#be185d', '#ec4899'],
    ['#b45309', '#f59e0b']
  ];
  const charCode = firstLetter.charCodeAt(0) || 65;
  const [c1, c2] = colors[charCode % colors.length];

  $('#authTitle').textContent = 'Your Account';
  $('#authBody').innerHTML = `
    <div style="text-align:center;padding:10px 0">
      <div style="
        width:78px;height:78px;border-radius:50%;
        margin:0 auto 14px;
        display:grid;place-items:center;
        background:linear-gradient(135deg, ${c1}, ${c2});
        color:#fff;
        font-family:var(--font-display,'Outfit',sans-serif);
        font-size:2rem;font-weight:800;
        box-shadow:0 10px 24px rgba(6,42,69,0.22);
        border:3px solid #fff;
      ">${esc(firstLetter)}</div>

      <p style="color:var(--text-2);font-size:0.86rem;margin-bottom:4px">Signed in as</p>
      <p style="font-weight:800;font-size:0.98rem;color:var(--ocean-deep);margin-bottom:18px">${esc(email)}</p>
      <button class="btn btn-outline btn-block" id="signOutBtn">Sign Out</button>
    </div>`;
  $('#signOutBtn')?.addEventListener('click', async () => {
    await signOutUser();
    closeModal($('#authModal'));
    toast('Signed out');
  });
  return;
}
  bodyEl.innerHTML = `
    <div class="auth-tabs" role="tablist">
      <button class="auth-tab ${authMode === 'login' ? 'active' : ''}" data-mode="login" role="tab">Sign In</button>
      <button class="auth-tab ${authMode === 'signup' ? 'active' : ''}" data-mode="signup" role="tab">Register</button>
    </div>
    <form class="checkout-form" id="authForm" novalidate>
      <div id="authError" class="auth-error" hidden></div>
      <label>Email Address
        <input type="email" name="email" required autocomplete="email" placeholder="you@example.com">
      </label>
      <label>Password
        <input type="password" name="password" required minlength="6"
               autocomplete="${authMode === 'login' ? 'current-password' : 'new-password'}"
               placeholder="At least 6 characters">
      </label>
      <button type="submit" class="btn btn-primary btn-block btn-lg" id="authSubmit">
        ${authMode === 'login' ? 'Sign In' : 'Create Account'}
      </button>
    </form>
    <p style="font-size:0.78rem;color:var(--text-muted);text-align:center;margin-top:10px">
      ${authMode === 'login'
        ? 'New customer? Switch to Register tab above.'
        : 'Already registered? Switch to Sign In tab above.'}
    </p>`;

  $$('.auth-tab', bodyEl).forEach(tab => {
    tab.addEventListener('click', () => {
      authMode = tab.dataset.mode;
      renderAuthForm();
    });
  });

  $('#authForm')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const data = Object.fromEntries(new FormData(e.target));
    const submitBtn = $('#authSubmit');
    const errEl = $('#authError');
    if (!submitBtn || !errEl) return;

    errEl.hidden = true;

    if (!data.email?.trim() || !data.password) {
      errEl.textContent = 'Please enter your email and password.';
      errEl.hidden = false;
      return;
    }
    if (data.password.length < 6) {
      errEl.textContent = 'Password must be at least 6 characters.';
      errEl.hidden = false;
      return;
    }

    submitBtn.disabled = true;
    submitBtn.textContent = authMode === 'login' ? 'Signing In…' : 'Creating Account…';

    try {
      if (authMode === 'login') await signIn(data.email.trim(), data.password);
      else await signUp(data.email.trim(), data.password);

      closeModal($('#authModal'));
      toast(authMode === 'login' ? 'Signed in successfully' : 'Account created');
    } catch (err) {
      console.error('[ABI] auth error:', err);
      const code = err?.code || '';
      let msg = 'Authentication failed. Please try again.';
      if (code === 'auth/invalid-credential' || code === 'auth/wrong-password') msg = 'Invalid email or password.';
      else if (code === 'auth/user-not-found') msg = 'No account found with that email.';
      else if (code === 'auth/email-already-in-use') msg = 'This email is already registered. Try Sign In.';
      else if (code === 'auth/weak-password') msg = 'Password is too weak (minimum 6 characters).';
      else if (code === 'auth/invalid-email') msg = 'Please enter a valid email address.';
      else if (code === 'auth/network-request-failed') msg = 'Network error. Check your internet connection.';

      errEl.textContent = msg;
      errEl.hidden = false;
      submitBtn.disabled = false;
      submitBtn.textContent = authMode === 'login' ? 'Sign In' : 'Create Account';
    }
  });
}

function runPendingAfterAuth() {
  const pending = State.pendingAfterAuth;
  State.pendingAfterAuth = null;
  if (!pending) return;

  if (pending.type === 'buy') {
    addToCart(pending.productId,pending.qty);
    openCheckout();
  } else if (pending.type === 'checkout') {
    openCheckout();
  }
}

/* ---------------- CHECKOUT ---------------- */
function openCheckout() {
  if (!cart.length) { toast('Your cart is empty'); return; }

  if (!State.user) {
    State.pendingAfterAuth = { type: 'checkout' };
    openAuthModal('Sign In Required to Checkout');
    return;
  }

  const bodyEl = $('#checkoutBody');
  const modal  = $('#checkoutModal');
  if (!bodyEl || !modal) return;

  const total = cartTotal();
  bodyEl.innerHTML = `
    <form class="checkout-form" id="checkoutForm" novalidate>
      <div class="order-summary">
        <div class="order-summary__row"><span>Items in Cart</span><span>${cart.length}</span></div>
        <div class="order-summary__row order-summary__row--total"><span>Total</span><span>Rs ${npr(total)}</span></div>
      </div>

      <label>Full Name *
        <input type="text" name="name" required autocomplete="name" placeholder="Your full name">
      </label>
      <label>Phone Number *
        <input type="tel" name="phone" required autocomplete="tel" placeholder="98XXXXXXXX" inputmode="tel">
      </label>
      <label>Delivery Address *
        <textarea name="address" required placeholder="Street, area, landmark"></textarea>
      </label>
      <label>City *
        <input type="text" name="city" required placeholder="Kathmandu / Pokhara / ...">
      </label>
      <label>Order Notes (optional)
        <textarea name="notes" placeholder="Anything we should know?"></textarea>
      </label>

      <div>
        <p style="font-size:0.82rem;font-weight:700;color:var(--ocean-deep);margin-bottom:6px">Payment Method</p>
        <div class="pay-method">
          <label><input type="radio" name="payment" value="cod" checked><span>Cash on Delivery</span></label>
          <label><input type="radio" name="payment" value="qr"><span>QR Payment</span></label>
        </div>
        <p id="qrNote" hidden style="font-size:0.78rem;color:var(--text-muted);margin-top:8px">
          After placing your order, our team will contact you with a QR code. Your order is confirmed once payment is verified.
        </p>
      </div>

      <button type="submit" class="btn btn-primary btn-block btn-lg" id="placeOrderBtn">Place Order</button>
    </form>`;

  const form = $('#checkoutForm');
  if (!form) return;

  $$('input[name="payment"]', form).forEach(r => {
    r.addEventListener('change', () => {
      const note = $('#qrNote');
      if (note) note.hidden = !(r.value === 'qr' && r.checked);
    });
  });

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = $('#placeOrderBtn');
    const data = Object.fromEntries(new FormData(form));
    if (!btn) return;

    if (!data.name?.trim() || !data.phone?.trim() || !data.address?.trim() || !data.city?.trim()) {
      toast('Please fill all required fields');
      return;
    }
    if (!/^[0-9+\-\s]{7,15}$/.test(data.phone.trim())) {
      toast('Please enter a valid phone number');
      return;
    }

    const items = cart.map(item => {
      const p = State.products.find(x => String(x.id) === String(item.id));
      return p ? {
        productId: p.id,
        name: p.name,
        price: getPrice(p),
        qty: Number(item.qty) || 0
      } : null;
    }).filter(Boolean);

    if (!items.length) { toast('Cart is empty'); return; }

    btn.disabled = true;
    btn.textContent = 'Placing Order…';

    try {
      const orderId = await placeOrder({
        customer: {
          name: data.name.trim(),
          phone: data.phone.trim(),
          address: data.address.trim(),
          city: data.city.trim(),
          notes: (data.notes || '').trim()
        },
        items,
        subtotal: cartTotal(),
        total: cartTotal(),
        paymentMethod: data.payment === 'qr' ? 'qr' : 'cod',
        userId: State.user?.uid || null,
        userEmail: State.user?.email || null
      });

      clearCart();
      closeDrawer();
      showOrderSuccess(orderId, data.payment === 'qr');
    } catch (err) {
      console.error('[ABI] placeOrder failed:', err);
      toast('Order failed. Please try again.');
      btn.disabled = false;
      btn.textContent = 'Place Order';
    }
  });

  modal.classList.add('open');
  modal.setAttribute('aria-hidden', 'false');
}

function showOrderSuccess(orderId, isQR) {
  const bodyEl = $('#checkoutBody');
  const modal  = $('#checkoutModal');
  if (!bodyEl || !modal) return;

  bodyEl.innerHTML = `
    <div class="success-screen">
      <div class="success-icon">✓</div>
      <h3>Order Placed Successfully</h3>
      <p>${isQR
        ? 'Our team will send you a QR code on your phone number shortly. Your order will be confirmed once payment is verified.'
        : 'We will contact you shortly to confirm delivery. Please keep the exact amount ready for Cash on Delivery.'
      }</p>
      <div class="order-id">Order #${esc(String(orderId).slice(0, 8).toUpperCase())}</div>
      <button class="btn btn-primary btn-block" data-close-modal>Done</button>
    </div>`;
  modal.classList.add('open');
  modal.setAttribute('aria-hidden', 'false');
}

/* ---------------- OVERLAYS ---------------- */
function openDrawer(id) {
  const d = document.getElementById(id);
  if (!d) return;
  if (id === 'cartDrawer') renderCart();
  d.classList.add('open');
  d.setAttribute('aria-hidden', 'false');
  document.body.style.overflow = 'hidden';
}

function closeDrawer() {
  $$('.drawer.open').forEach(d => {
    d.classList.remove('open');
    d.setAttribute('aria-hidden', 'true');
  });
  document.body.style.overflow = '';
}

function closeModal(modal) {
  if (!modal) return;
  modal.classList.remove('open');
  modal.setAttribute('aria-hidden', 'true');
  document.body.style.overflow = '';
}

function openMobileMenu() {
  $('#mobileMenu')?.classList.add('open');
  $('#mobileMenu')?.setAttribute('aria-hidden', 'false');
  document.body.style.overflow = 'hidden';
}

function closeMobileMenu() {
  $('#mobileMenu')?.classList.remove('open');
  $('#mobileMenu')?.setAttribute('aria-hidden', 'true');
  document.body.style.overflow = '';
}

/* ---------------- HERO BANNER AUTO-SWIPE ---------------- */
function setupHeroCarousel() {
  const heroSlides = $$('#heroSlides .banner__slide');
  const dots = $$('#heroBanner .banner-dots span');
  let heroIndex = 0;
  let heroTimer = null;

  function goHero(idx) {
    if (!heroSlides.length) return;
    heroIndex = (idx + heroSlides.length) % heroSlides.length;
    heroSlides.forEach((s, i) => s.classList.toggle('active', i === heroIndex));
    dots.forEach((d, i) => d.classList.toggle('active', i === heroIndex));
  }

  function startHeroAuto() {
    clearInterval(heroTimer);
    heroTimer = setInterval(() => goHero(heroIndex + 1), 3500);
  }

  // Click on dots
  dots.forEach((dot, i) => {
    dot.addEventListener('click', () => {
      goHero(i);
      startHeroAuto();
    });
  });

  // Touch swipe support on hero banner
  const hero = $('#heroBanner');
  if (hero) {
    let touchStartX = 0;
    hero.addEventListener('touchstart', (e) => {
      touchStartX = e.changedTouches[0].screenX;
    }, { passive: true });

    hero.addEventListener('touchend', (e) => {
      const dx = e.changedTouches[0].screenX - touchStartX;
      if (Math.abs(dx) > 45) {
        goHero(heroIndex + (dx < 0 ? 1 : -1));
        startHeroAuto();
      }
    }, { passive: true });
  }

  startHeroAuto();

 // "Why ABI Fish Pets?" video auto-slide
const splitSlides = $$('#splitVisual .split-slide');
if (splitSlides.length > 1) {
  let splitIndex = 0;

  const showSplit = (idx) => {
    splitIndex = (idx + splitSlides.length) % splitSlides.length;
    splitSlides.forEach((slide, i) => {
      const active = i === splitIndex;
      slide.classList.toggle('active', active);

      const vid = slide.querySelector('video');
      if (vid) {
        if (active) {
          vid.currentTime = 0;
          vid.play().catch(() => {});
        } else {
          vid.pause();
        }
      }
    });
  };

  // 5 second pachi arko video ma switch
  setInterval(() => showSplit(splitIndex + 1), 5000);
}
}
/* ---------------- WELCOME POPUP ---------------- */
function setupWelcomePopup() {
  const popup = $('#welcomePopup');
  if (!popup) return;

  // Ek patak matra dekhAune (per tab session).
  // Sadhai page load huda dekhAunu chha bhane tala ko `if` line hataunu.
  if (sessionStorage.getItem('abi_welcome_seen')) return;

  const closeWelcome = () => {
    closeModal(popup);
    sessionStorage.setItem('abi_welcome_seen', '1');
  };

  setTimeout(() => {
    popup.classList.add('open');
    popup.setAttribute('aria-hidden', 'false');
  }, 1200); // 1.2 second pachi popup khulcha

  $('#welcomeCloseBtn')?.addEventListener('click', closeWelcome);
  $('#welcomeLaterBtn')?.addEventListener('click', closeWelcome);

  $('#welcomeShopBtn')?.addEventListener('click', () => {
    closeWelcome();
    location.hash = '#/';
    document.getElementById('categories')?.scrollIntoView({ behavior: 'smooth' });
  });

  // Backdrop (bahira) click garda pani close hune
  popup.addEventListener('click', (e) => {
    if (e.target === popup) closeWelcome();
  });

  // ESC thichda pani seen mark hune
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && popup.classList.contains('open')) {
      sessionStorage.setItem('abi_welcome_seen', '1');
    }
  });
}

/* ---------------- EVENT WIRING ---------------- */
function setupEvents() {
  $('#cartBtn')?.addEventListener('click', () => openDrawer('cartDrawer'));
  $('#accountBtn')?.addEventListener('click', () => openAuthModal());
  $('#floatingMenuBtn')?.addEventListener('click', openMobileMenu);
  $('#mobileClose')?.addEventListener('click', closeMobileMenu);
  $('#mobileMenu')?.addEventListener('click', (e) => {
    if (e.target === $('#mobileMenu')) closeMobileMenu();
  });

  $$('.mobile-menu__link').forEach(link => {
    link.addEventListener('click', closeMobileMenu);
  });

  $('#backBtn')?.addEventListener('click', () => {
    location.hash = '#/';
  });

  const topBtn = $('#floatingTopBtn');
  window.addEventListener('scroll', () => {
    if (!topBtn) return;
    topBtn.classList.toggle('show', window.scrollY > 320);
  }, { passive: true });
  topBtn?.addEventListener('click', () => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  });

  // Main card click handler
  document.addEventListener('click', (e) => {
    const actionEl = e.target.closest('[data-action]');
    if (!actionEl) return;

    const card = actionEl.closest('.product-card, .cart-line');
    const id = card?.dataset.id;
    const action = actionEl.dataset.action;

    if (action === 'details') {
      if (actionEl.classList.contains('product-card__media')) return;
      if (id) openProductModal(id);
      return;
    }
    if (!id) return;

    if (action === 'add') { e.stopPropagation(); addToCart(id, 1); return; }
    if (action === 'buy') { e.stopPropagation(); handleBuyNow(id, 1); return; }
    if (action === 'remove') { removeFromCart(id); return; }
    if (action === 'qty-minus') {
      const inp = actionEl.closest('.cart-line')?.querySelector('input');
      if (inp) updateCartQty(id, Number(inp.value) - 1);
      return;
    }
    if (action === 'qty-plus') {
      const inp = actionEl.closest('.cart-line')?.querySelector('input');
      if (inp) updateCartQty(id, Number(inp.value) + 1);
      return;
    }
  });

// Card media click → open details
  document.addEventListener('click', (e) => {
    const media = e.target.closest('.product-card__media');
    if (!media) return;
    const card = media.closest('.product-card');
    const id = card?.dataset.id;
    if (id) openProductModal(id);
  });

  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' && e.key !== ' ') return;
    const media = e.target.closest('.product-card__media');
    if (!media) return;
    e.preventDefault();
    const card = media.closest('.product-card');
    if (card?.dataset.id) openProductModal(card.dataset.id);
  });

  document.addEventListener('change', (e) => {
    if (e.target.matches('.cart-line input[type="number"]')) {
      const line = e.target.closest('.cart-line');
      const id = line?.dataset.id;
      if (id) updateCartQty(id, Number(e.target.value));
    }
  });

  $('#cartFoot')?.addEventListener('click', (e) => {
    if (e.target.id === 'checkoutBtn') {
      closeDrawer();
      openCheckout();
    }
  });

  document.addEventListener('click', (e) => {
    if (e.target.closest('[data-close-drawer]')) closeDrawer();
    if (e.target.closest('[data-close-modal]')) {
      const modal = e.target.closest('.modal');
      if (modal?.id === 'authModal' && State.pendingAfterAuth) {
        State.pendingAfterAuth = null;
      }
      closeModal(modal);
    }
    if (e.target.classList.contains('drawer')) closeDrawer();
    if (e.target.classList.contains('modal')) {
      if (e.target.id === 'authModal' && State.pendingAfterAuth) {
        State.pendingAfterAuth = null;
      }
      closeModal(e.target);
    }
  });

  /* FIX #1: ESC now also clears pendingAfterAuth if auth modal is open */
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      const authModal = $('#authModal');
      if (authModal?.classList.contains('open') && State.pendingAfterAuth) {
        State.pendingAfterAuth = null;
      }
      closeDrawer();
      $$('.modal.open').forEach(closeModal);
      closeMobileMenu();
    }
  });

  window.addEventListener('hashchange', applyRoute);
  setupHeroCarousel();
}

/* ---------------- BOOT ---------------- */
async function boot() {
  const y = $('#year');
  if (y) y.textContent = new Date().getFullYear();

  try {
    State.products = await loadApprovedProducts();
  } catch (err) {
    console.error('[ABI] product load failed:', err);
    State.products = [];
  }

  // Debug log — helpful if products aren't appearing
  if (!State.products.length) {
    console.warn('[ABI] No approved products loaded. Check:');
    console.warn('   1. firebase-config.js has real Firebase values (not placeholders)');
    console.warn('   2. Firestore products collection has documents with approved: true');
    console.warn('   3. Your field name is "approved" (change in firebase.js if not)');
  } else {
    const sample = State.products[0];
    console.info('[ABI] Loaded', State.products.length, 'approved products.');
    console.info('[ABI] Sample product fields:', Object.keys(sample || {}));
    console.info('[ABI] Sample category value:', sample?.category || sample?.type || '(none)');
    console.info('[ABI] Sample price value:', sample?.price);
    console.info('[ABI] Sample stock value:', sample?.stock);
  }

  State.special = State.products.filter(p => p.special === true);
  updateCartBadge();
  setupEvents();
  applyRoute();

  onAuthChange(user => {
    const wasSignedIn = !!State.user;
    State.user = user;

    if (user && !wasSignedIn) {
      const authModal = $('#authModal');
      if (authModal?.classList.contains('open')) {
        closeModal(authModal);
      }
      if (State.pendingAfterAuth) {
        setTimeout(runPendingAfterAuth, 180);
      }
    }

    const authModal = $('#authModal');
    if (authModal?.classList.contains('open')) {
      renderAuthForm();
    }
  });
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', boot);
} else {
  boot();
}
(function () {
  const modal = document.getElementById('authModal');
  if (!modal) return;

  function enhancePasswordInputs() {
    modal.querySelectorAll('input[type="password"]').forEach(input => {
      if (input.closest('.password-wrap')) return; // pahile nai bhayeko

      const wrap = document.createElement('div');
      wrap.className = 'password-wrap';
      input.parentNode.insertBefore(wrap, input);
      wrap.appendChild(input);

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'password-toggle';
      btn.textContent = '👁️';
      btn.setAttribute('aria-label', 'Show password');
      wrap.appendChild(btn);

      btn.addEventListener('click', () => {
        const hidden = input.type === 'password';
        input.type = hidden ? 'text' : 'password';
        btn.textContent = hidden ? '🙈' : '👁️';
        btn.setAttribute('aria-label', hidden ? 'Hide password' : 'Show password');
      });
    });
  }

  new MutationObserver(enhancePasswordInputs).observe(modal, {
    childList: true,
    subtree: true
  });
})();
setupWelcomePopup();
