/* ============================================================
   STOCKOPS — SCRIPT.JS
   Gestion de stock et commandes — stockage localStorage
   ============================================================ */

'use strict';

// ============================================================
// ÉTAT GLOBAL
// ============================================================
let products = [];   // tableau des produits
let orderItems = {}; // { productId: quantity }

// ============================================================
// PERSISTANCE (localStorage)
// ============================================================
function saveData() {
  localStorage.setItem('stockops_products', JSON.stringify(products));
  localStorage.setItem('stockops_order', JSON.stringify(orderItems));
}

function loadData() {
  const p = localStorage.getItem('stockops_products');
  const o = localStorage.getItem('stockops_order');
  products   = p ? JSON.parse(p) : [];
  orderItems = o ? JSON.parse(o) : {};
}

// ============================================================
// DONNÉES D'EXEMPLE
// ============================================================
function loadSampleData() {
  const samples = [
    { id: uid(), name: 'Café moulu',   ref: 'CAF-001', category: 'Boissons', supplier: 'Metro Cash',   stock: 8,  threshold: 10, price: 12.50, comment: '',              updatedAt: today() },
    { id: uid(), name: 'Sucre',        ref: 'SUC-001', category: 'Épicerie',  supplier: 'Grossiste Est', stock: 25, threshold: 10, price: 1.80,  comment: '',              updatedAt: today() },
    { id: uid(), name: 'Gobelets',     ref: 'GOB-500', category: 'Emballages',supplier: 'PackPro',      stock: 3,  threshold: 20, price: 0.05,  comment: '500ml',          updatedAt: today() },
    { id: uid(), name: 'Lait entier',  ref: 'LAI-001', category: 'Boissons', supplier: 'Metro Cash',   stock: 6,  threshold: 8,  price: 1.20,  comment: 'Briques 1L',     updatedAt: today() },
    { id: uid(), name: 'Thé vert',     ref: 'THE-001', category: 'Boissons', supplier: 'TeaWorld',     stock: 15, threshold: 10, price: 8.00,  comment: '100 sachets',    updatedAt: today() },
  ];
  products = samples;
  saveData();
}

// ============================================================
// UTILITAIRES
// ============================================================
function uid() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
}

function today() {
  return new Date().toISOString().split('T')[0];
}

function fmt(n) {
  return Number(n).toFixed(2).replace('.', ',') + ' €';
}

function stockStatus(product) {
  const ratio = product.threshold > 0 ? product.stock / product.threshold : 1;
  if (product.stock <= product.threshold) return 'low';
  if (ratio < 1.5) return 'warn';
  return 'ok';
}

function badgeHTML(status) {
  const map = {
    ok:   { cls: 'badge-ok',   label: '● Stock OK'    },
    warn: { cls: 'badge-warn', label: '● Attention'   },
    low:  { cls: 'badge-low',  label: '● Stock faible'},
  };
  const b = map[status] || map.ok;
  return `<span class="badge ${b.cls}">${b.label}</span>`;
}

function recommendedQty(product) {
  return Math.max(1, product.threshold * 2 - product.stock);
}

function isLow(p) { return p.stock <= p.threshold; }

// ============================================================
// TOAST
// ============================================================
let toastTimer;
function showToast(msg, type = '') {
  const el = document.getElementById('toast');
  el.textContent = msg;
  el.className = 'toast show ' + type;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { el.className = 'toast'; }, 3000);
}

// ============================================================
// NAVIGATION
// ============================================================
let currentPage = 'dashboard';

function navigateTo(page) {
  document.querySelectorAll('.page').forEach(p => p.classList.remove('active'));
  document.querySelectorAll('.nav-item').forEach(a => a.classList.remove('active'));

  const pageEl = document.getElementById('page-' + page);
  if (pageEl) pageEl.classList.add('active');

  const navEl = document.querySelector(`.nav-item[data-page="${page}"]`);
  if (navEl) navEl.classList.add('active');

  const titles = { dashboard: 'Tableau de bord', products: 'Produits', order: 'Commande' };
  document.getElementById('pageTitle').textContent = titles[page] || page;

  currentPage = page;

  if (page === 'products') renderProducts();
  if (page === 'order')    renderOrder();
  if (page === 'dashboard') renderDashboard();

  // Fermer sidebar sur mobile
  document.getElementById('sidebar').classList.remove('open');
}

// ============================================================
// DASHBOARD
// ============================================================
function renderDashboard() {
  const lowProds = products.filter(isLow);
  const totalVal = products.reduce((s, p) => s + p.stock * (p.price || 0), 0);
  const orderVal = Object.entries(orderItems).reduce((s, [id, qty]) => {
    const p = products.find(x => x.id === id);
    return s + (p ? qty * (p.price || 0) : 0);
  }, 0);

  document.getElementById('statTotal').textContent = products.length;
  document.getElementById('statLow').textContent   = lowProds.length;
  document.getElementById('statValue').textContent = fmt(totalVal);
  document.getElementById('statOrder').textContent = fmt(orderVal);

  const ul = document.getElementById('urgentList');
  if (lowProds.length === 0) {
    ul.innerHTML = '<p class="empty-state">✓ Tous les stocks sont suffisants.</p>';
    return;
  }

  ul.innerHTML = lowProds.map(p => {
    const rec = recommendedQty(p);
    const inOrder = orderItems[p.id] ? true : false;
    return `
      <div class="urgent-card">
        <div>
          <div class="urgent-name">${p.name} <span class="mono" style="color:var(--muted);font-size:.8rem">${p.ref || ''}</span></div>
          <div class="urgent-meta">Stock actuel&nbsp;: <span>${p.stock}</span> / Seuil&nbsp;: ${p.threshold} — Cmd. recommandée&nbsp;: <strong style="color:var(--warn)">${rec} unités</strong></div>
        </div>
        <button class="btn btn-outline" onclick="toggleOrder('${p.id}')" id="urgBtn-${p.id}">
          ${inOrder ? '✓ Dans la commande' : '+ Ajouter à la commande'}
        </button>
      </div>`;
  }).join('');
}

// ============================================================
// RENDER PRODUCTS TABLE
// ============================================================
function getCategories() {
  return [...new Set(products.map(p => p.category).filter(Boolean))].sort();
}

function renderCategoryOptions() {
  const sel = document.getElementById('filterCategory');
  const curr = sel.value;
  const cats = getCategories();
  sel.innerHTML = '<option value="">Toutes les catégories</option>' +
    cats.map(c => `<option value="${c}" ${c === curr ? 'selected' : ''}>${c}</option>`).join('');

  const dl = document.getElementById('categoryList');
  dl.innerHTML = cats.map(c => `<option value="${c}">`).join('');
}

function getFilteredProducts() {
  const search  = document.getElementById('searchInput').value.toLowerCase().trim();
  const catF    = document.getElementById('filterCategory').value;
  const statusF = document.getElementById('filterStatus').value;

  return products.filter(p => {
    const matchSearch = !search || [p.name, p.ref, p.category, p.supplier]
      .some(f => (f || '').toLowerCase().includes(search));
    const matchCat = !catF || p.category === catF;
    const matchStatus = !statusF || (statusF === 'low' ? isLow(p) : !isLow(p));
    return matchSearch && matchCat && matchStatus;
  });
}

function renderProducts() {
  renderCategoryOptions();
  const list = getFilteredProducts();
  const tbody = document.getElementById('productsBody');

  if (list.length === 0) {
    tbody.innerHTML = '<tr><td colspan="9" class="empty-state">Aucun produit trouvé.</td></tr>';
    return;
  }

  tbody.innerHTML = list.map(p => {
    const status = stockStatus(p);
    const inOrder = orderItems[p.id] ? true : false;
    return `
      <tr class="${status === 'low' ? 'row-low' : ''}">
        <td><strong>${p.name}</strong>${p.comment ? `<br><span style="color:var(--muted);font-size:.78rem">${p.comment}</span>` : ''}</td>
        <td class="mono">${p.ref || '—'}</td>
        <td>${p.category || '—'}</td>
        <td>${p.supplier || '—'}</td>
        <td class="num mono">${p.stock}</td>
        <td class="num mono">${p.threshold}</td>
        <td class="num mono">${p.price ? fmt(p.price) : '—'}</td>
        <td>${badgeHTML(status)}</td>
        <td>
          <div class="action-row">
            <button class="btn-icon" title="Modifier" onclick="openEdit('${p.id}')">✎</button>
            <button class="btn-icon danger" title="Supprimer" onclick="deleteProduct('${p.id}')">✕</button>
            ${status === 'low' ? `<button class="btn-icon add-order" title="${inOrder ? 'Retirer de la commande' : 'Ajouter à la commande'}" onclick="toggleOrder('${p.id}')">${inOrder ? '✓' : '+'}</button>` : ''}
          </div>
        </td>
      </tr>`;
  }).join('');
}

// ============================================================
// RENDER ORDER
// ============================================================
function renderOrder() {
  const tbody = document.getElementById('orderBody');
  const entries = Object.entries(orderItems);

  if (entries.length === 0) {
    tbody.innerHTML = '<tr><td colspan="9" class="empty-state">Aucun produit dans la commande.</td></tr>';
    document.getElementById('orderTotal').textContent = '0,00 €';
    return;
  }

  let total = 0;
  tbody.innerHTML = entries.map(([id, qty]) => {
    const p = products.find(x => x.id === id);
    if (!p) return '';
    const lineTotal = qty * (p.price || 0);
    total += lineTotal;
    return `
      <tr>
        <td><strong>${p.name}</strong></td>
        <td class="mono">${p.ref || '—'}</td>
        <td>${p.supplier || '—'}</td>
        <td class="num mono">${p.stock}</td>
        <td class="num mono">${p.threshold}</td>
        <td class="num">
          <input type="number" class="qty-input" value="${qty}" min="1"
            onchange="updateOrderQty('${id}', this.value)" />
        </td>
        <td class="num mono">${p.price ? fmt(p.price) : '—'}</td>
        <td class="num mono">${fmt(lineTotal)}</td>
        <td><button class="btn-icon danger" onclick="removeFromOrder('${id}')">✕</button></td>
      </tr>`;
  }).join('');

  document.getElementById('orderTotal').textContent = total.toFixed(2).replace('.', ',') + ' €';
}

function updateOrderBadge() {
  const count = Object.keys(orderItems).length;
  const badge = document.getElementById('orderBadge');
  badge.textContent = count;
  badge.classList.toggle('visible', count > 0);
}

// ============================================================
// COMMANDE — ACTIONS
// ============================================================
function toggleOrder(id) {
  const p = products.find(x => x.id === id);
  if (!p) return;

  if (orderItems[id]) {
    delete orderItems[id];
    showToast(`${p.name} retiré de la commande`);
  } else {
    const rec = recommendedQty(p);
    if (rec < 1) { showToast('Quantité recommandée invalide.', 'error'); return; }
    orderItems[id] = rec;
    showToast(`${p.name} ajouté à la commande (qté : ${rec})`, 'success');
  }

  saveData();
  updateOrderBadge();

  if (currentPage === 'dashboard') renderDashboard();
  if (currentPage === 'products')  renderProducts();
  if (currentPage === 'order')     renderOrder();
}

function removeFromOrder(id) {
  const p = products.find(x => x.id === id);
  delete orderItems[id];
  saveData();
  updateOrderBadge();
  renderOrder();
  if (p) showToast(`${p.name} retiré de la commande`);
}

function updateOrderQty(id, val) {
  const qty = parseInt(val, 10);
  if (isNaN(qty) || qty < 1) return;
  orderItems[id] = qty;
  saveData();
  renderOrder();
}

// Ajouter TOUS les produits en stock faible à la commande
document.getElementById('addAllToOrder').addEventListener('click', () => {
  const lowProds = products.filter(isLow);
  if (lowProds.length === 0) { showToast('Aucun produit en stock faible.'); return; }
  lowProds.forEach(p => {
    if (!orderItems[p.id]) {
      const rec = recommendedQty(p);
      if (rec >= 1) orderItems[p.id] = rec;
    }
  });
  saveData();
  updateOrderBadge();
  renderDashboard();
  showToast(`${lowProds.length} produit(s) ajouté(s) à la commande`, 'success');
});

// Valider la commande
document.getElementById('validateOrder').addEventListener('click', () => {
  if (Object.keys(orderItems).length === 0) {
    showToast('La commande est vide.', 'error');
    return;
  }
  // Mise à jour des stocks
  Object.entries(orderItems).forEach(([id, qty]) => {
    const p = products.find(x => x.id === id);
    if (p) {
      p.stock += qty;
      p.updatedAt = today();
    }
  });
  orderItems = {};
  saveData();
  updateOrderBadge();
  renderOrder();
  renderDashboard();
  showToast('✓ Commande validée ! Stocks mis à jour.', 'success');
});

// Export CSV
document.getElementById('exportCSV').addEventListener('click', () => {
  const entries = Object.entries(orderItems);
  if (entries.length === 0) { showToast('La commande est vide.', 'error'); return; }

  const header = ['Produit','Référence','Fournisseur','Stock actuel','Seuil min.','Qté à commander','Prix unitaire (€)','Total (€)'];
  const rows = entries.map(([id, qty]) => {
    const p = products.find(x => x.id === id);
    if (!p) return null;
    const lineTotal = qty * (p.price || 0);
    return [
      p.name, p.ref || '', p.supplier || '',
      p.stock, p.threshold, qty,
      (p.price || 0).toFixed(2), lineTotal.toFixed(2)
    ].join(';');
  }).filter(Boolean);

  const csv = '\uFEFF' + [header.join(';'), ...rows].join('\n'); // BOM pour Excel
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url  = URL.createObjectURL(blob);
  const a    = document.createElement('a');
  a.href = url;
  a.download = `commande_${today()}.csv`;
  a.click();
  URL.revokeObjectURL(url);
  showToast('CSV exporté avec succès', 'success');
});

// ============================================================
// MODAL — AJOUTER / MODIFIER
// ============================================================
function openModal(title) {
  document.getElementById('modalTitle').textContent = title;
  document.getElementById('modalOverlay').classList.add('open');
  document.getElementById('fName').focus();
}

function closeModal() {
  document.getElementById('modalOverlay').classList.remove('open');
  document.getElementById('productForm').reset();
  document.getElementById('productId').value = '';
  document.querySelectorAll('.form-group input, .form-group textarea').forEach(el => el.classList.remove('error'));
}

function openAdd() {
  document.getElementById('productId').value = '';
  openModal('Ajouter un produit');
}

function openEdit(id) {
  const p = products.find(x => x.id === id);
  if (!p) return;
  document.getElementById('productId').value  = p.id;
  document.getElementById('fName').value      = p.name;
  document.getElementById('fRef').value       = p.ref || '';
  document.getElementById('fCategory').value  = p.category || '';
  document.getElementById('fSupplier').value  = p.supplier || '';
  document.getElementById('fStock').value     = p.stock;
  document.getElementById('fThreshold').value = p.threshold;
  document.getElementById('fPrice').value     = p.price || '';
  document.getElementById('fComment').value   = p.comment || '';
  openModal('Modifier le produit');
}

document.getElementById('modalClose').addEventListener('click', closeModal);
document.getElementById('cancelBtn').addEventListener('click', closeModal);
document.getElementById('modalOverlay').addEventListener('click', e => {
  if (e.target === document.getElementById('modalOverlay')) closeModal();
});

// Submit du formulaire
document.getElementById('productForm').addEventListener('submit', e => {
  e.preventDefault();
  const name  = document.getElementById('fName').value.trim();
  const stock = parseInt(document.getElementById('fStock').value, 10);
  const thr   = parseInt(document.getElementById('fThreshold').value, 10);

  let valid = true;
  if (!name)     { document.getElementById('fName').classList.add('error');     valid = false; }
  if (isNaN(stock)) { document.getElementById('fStock').classList.add('error'); valid = false; }
  if (isNaN(thr))   { document.getElementById('fThreshold').classList.add('error'); valid = false; }
  if (!valid) { showToast('Veuillez remplir les champs obligatoires.', 'error'); return; }

  const id = document.getElementById('productId').value;

  const data = {
    id:        id || uid(),
    name,
    ref:       document.getElementById('fRef').value.trim(),
    category:  document.getElementById('fCategory').value.trim(),
    supplier:  document.getElementById('fSupplier').value.trim(),
    stock,
    threshold: thr,
    price:     parseFloat(document.getElementById('fPrice').value) || 0,
    comment:   document.getElementById('fComment').value.trim(),
    updatedAt: today(),
  };

  if (id) {
    const idx = products.findIndex(p => p.id === id);
    if (idx !== -1) products[idx] = data;
    showToast(`"${data.name}" mis à jour`, 'success');
  } else {
    products.push(data);
    showToast(`"${data.name}" ajouté`, 'success');
  }

  // Alerte stock bas + suggestion commande
  if (isLow(data) && !orderItems[data.id]) {
    const rec = recommendedQty(data);
    if (rec >= 1) {
      orderItems[data.id] = rec;
      showToast(`⚠ Stock faible — "${data.name}" ajouté automatiquement à la commande`, 'error');
    }
  }

  saveData();
  updateOrderBadge();
  closeModal();

  if (currentPage === 'products')  renderProducts();
  if (currentPage === 'dashboard') renderDashboard();
});

// ============================================================
// SUPPRIMER UN PRODUIT
// ============================================================
function deleteProduct(id) {
  const p = products.find(x => x.id === id);
  if (!p) return;
  if (!confirm(`Supprimer "${p.name}" définitivement ?`)) return;
  products = products.filter(x => x.id !== id);
  delete orderItems[id];
  saveData();
  updateOrderBadge();
  renderProducts();
  renderDashboard();
  showToast(`"${p.name}" supprimé`);
}

// ============================================================
// FILTRES
// ============================================================
document.getElementById('searchInput').addEventListener('input', renderProducts);
document.getElementById('filterCategory').addEventListener('change', renderProducts);
document.getElementById('filterStatus').addEventListener('change', renderProducts);

// ============================================================
// NAVIGATION — SIDEBAR + HAMBURGER
// ============================================================
document.querySelectorAll('.nav-item').forEach(link => {
  link.addEventListener('click', e => {
    e.preventDefault();
    navigateTo(link.dataset.page);
  });
});

document.getElementById('hamburger').addEventListener('click', () => {
  document.getElementById('sidebar').classList.toggle('open');
});

document.getElementById('sidebarToggle').addEventListener('click', () => {
  document.getElementById('sidebar').classList.remove('open');
});

document.getElementById('topAddBtn').addEventListener('click', openAdd);

// ============================================================
// INIT
// ============================================================
(function init() {
  loadData();

  // Charger les données d'exemple si aucun produit n'existe
  if (products.length === 0) {
    loadSampleData();
  }

  updateOrderBadge();
  renderDashboard();
})();
