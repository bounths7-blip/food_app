const API_BASE = '/api';
const POLL_MS = 1200;
const DRAFTS_KEY = 'foodDrafts';

const state = {
    menu: [],
    tables: [],
    orders: [],
    nextOrderId: 1,
    activeTab: 'tables',
    selectedCategory: '',
    notificationTimer: null,
    pollTimer: null,
    lastSnapshot: '',
    publicBaseUrl: '',
    drafts: loadDrafts()
};

const app = document.getElementById('app');
const notificationEl = document.getElementById('notification');

function loadDrafts() {
    try {
        return JSON.parse(sessionStorage.getItem(DRAFTS_KEY) || '{}');
    } catch {
        return {};
    }
}

function saveDrafts() {
    sessionStorage.setItem(DRAFTS_KEY, JSON.stringify(state.drafts));
}

function getDraftItems(tableId) {
    return state.drafts[String(tableId)] || [];
}

function setDraftItems(tableId, items) {
    if (items.length) state.drafts[String(tableId)] = items;
    else delete state.drafts[String(tableId)];
    saveDrafts();
}

function getMode() {
    const tableId = Number(new URLSearchParams(window.location.search).get('table'));
    return Number.isInteger(tableId) && tableId > 0 ? { view: 'customer', tableId } : { view: 'admin' };
}

function getCategories() {
    return [...new Set(state.menu.map((item) => item.category))];
}

function showNotification(message, type = 'success') {
    notificationEl.textContent = message;
    notificationEl.className = `notification ${type} show`;
    window.clearTimeout(state.notificationTimer);
    state.notificationTimer = window.setTimeout(() => {
        notificationEl.className = 'notification';
    }, 2600);
}

function formatCurrency(value) {
    return `${Number(value || 0).toLocaleString()} ກີບ`;
}

function todayRevenue() {
    const today = new Date().toDateString();
    return state.orders
        .filter((order) => order.status === 'paid' && new Date(order.createdAt).toDateString() === today)
        .reduce((sum, order) => sum + Number(order.total || 0), 0);
}

function getPendingOrders() {
    return state.orders
        .filter((order) => order.status === 'pending')
        .sort((left, right) => new Date(right.createdAt) - new Date(left.createdAt));
}

function getTable(tableId) {
    return state.tables.find((table) => table.id === tableId);
}

function getTablePendingOrders(tableId) {
    return getPendingOrders().filter((order) => order.tableId === tableId);
}

function escapeHtml(text) {
    return String(text)
        .replaceAll('&', '&amp;')
        .replaceAll('<', '&lt;')
        .replaceAll('>', '&gt;')
        .replaceAll('"', '&quot;')
        .replaceAll("'", '&#39;');
}

function getMenuBaseUrl() {
    if (state.publicBaseUrl) return state.publicBaseUrl;
    return window.location.href.split('?')[0];
}

function buildTableUrl(tableId) {
    return `${getMenuBaseUrl()}?table=${tableId}`;
}

async function apiGet(path) {
    const response = await fetch(`${API_BASE}${path}`);
    if (!response.ok) throw new Error(`GET ${path} failed`);
    return response.json();
}

async function apiPost(path, payload) {
    const response = await fetch(`${API_BASE}${path}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload || {})
    });
    if (!response.ok) throw new Error(`POST ${path} failed`);
    return response.json();
}

function applySnapshot(snapshot) {
    state.menu = snapshot.menu || [];
    state.tables = snapshot.tables || [];
    state.orders = snapshot.orders || [];
    state.nextOrderId = snapshot.nextOrderId || 1;

    const categories = getCategories();
    if (!state.selectedCategory || !categories.includes(state.selectedCategory)) {
        state.selectedCategory = categories[0] || '';
    }
}

function maybeRender(snapshot) {
    const next = JSON.stringify(snapshot);
    if (next === state.lastSnapshot) return;
    state.lastSnapshot = next;
    applySnapshot(snapshot);
    render();
}

async function refreshState() {
    try {
        const snapshot = await apiGet('/state');
        maybeRender(snapshot);
    } catch {
        showNotification('ບໍ່ສາມາດດຶງຂໍ້ມູນຈາກ server ໄດ້', 'error');
    }
}

async function refreshConfig() {
    try {
        const config = await apiGet('/config');
        state.publicBaseUrl = config.publicBaseUrl || window.location.href.split('?')[0];
    } catch {
        state.publicBaseUrl = window.location.href.split('?')[0];
    }
}

function startPolling() {
    if (state.pollTimer) return;
    state.pollTimer = window.setInterval(refreshState, POLL_MS);
}

function render() {
    const mode = getMode();
    if (mode.view === 'customer') renderCustomer(mode.tableId);
    else renderAdmin();
}

function renderAdmin() {
    const occupiedTables = state.tables.filter((table) => table.status === 'occupied').length;
    const pendingOrders = getPendingOrders();
    const newOrders = pendingOrders.filter((order) => order.isNew);

    app.innerHTML = `
        <main class="shell">
            <section class="hero">
                <h1>ລະບົບສັ່ງອາຫານແບບ Realtime</h1>
                <p>ລູກຄ້າສະແກນ QR ແລ້ວເຂົ້າເມນູຂອງໂຕະນັ້ນໄດ້ເລີຍ. ເວລາສັ່ງ ຝັ່ງ admin ແລະ staff ຈະເຫັນອໍເດີໃໝ່ທັນທີ.</p>
                <div class="stats">
                    <div class="stat-card"><strong>${state.orders.length}</strong><span>ອໍເດີທັງໝົດ</span></div>
                    <div class="stat-card"><strong>${occupiedTables}</strong><span>ໂຕະທີ່ກຳລັງໃຊ້</span></div>
                    <div class="stat-card"><strong>${formatCurrency(todayRevenue())}</strong><span>ລາຍຮັບມື້ນີ້</span></div>
                    <div class="stat-card"><strong>${pendingOrders.length}</strong><span>ອໍເດີລໍຖ້າ</span></div>
                </div>
            </section>
            ${newOrders.length ? `
                <section class="panel notice-panel">
                    <div class="notice-row">
                        <div>
                            <h3>ມີອໍເດີໃໝ່ ${newOrders.length} ລາຍການ</h3>
                            <p>ສາມາດເຂົ້າເບິ່ງໂຕະທີ່ມີປ້າຍ NEW ORDER ໄດ້ເລີຍ</p>
                        </div>
                        <button class="btn btn-primary" id="markSeenBtn">ມາກວ່າເຫັນແລ້ວ</button>
                    </div>
                </section>
            ` : ''}
            <nav class="tabs">
                <button class="tab-btn ${state.activeTab === 'tables' ? 'active' : ''}" data-tab="tables">ໂຕະ</button>
                <button class="tab-btn ${state.activeTab === 'qr' ? 'active' : ''}" data-tab="qr">QR Code</button>
                <button class="tab-btn ${state.activeTab === 'reports' ? 'active' : ''}" data-tab="reports">ລາຍງານ</button>
            </nav>
            <section class="panel" id="adminContent"></section>
        </main>
    `;

    app.querySelectorAll('[data-tab]').forEach((button) => {
        button.addEventListener('click', () => {
            state.activeTab = button.dataset.tab;
            renderAdmin();
        });
    });

    const seenBtn = document.getElementById('markSeenBtn');
    if (seenBtn) seenBtn.addEventListener('click', markOrdersSeen);

    const content = document.getElementById('adminContent');
    if (state.activeTab === 'tables') renderAdminTables(content);
    if (state.activeTab === 'qr') renderAdminQr(content);
    if (state.activeTab === 'reports') renderAdminReports(content);
}

function renderAdminTables(container) {
    container.innerHTML = `
        <h2>ສະຖານະໂຕະ</h2>
        <p>ແຕ່ລະໂຕະມີ QR ແຍກກັນ ແລະ ມີຍອດລວມຂອງໂຕະເອງ.</p>
        <div class="tables-grid">
            ${state.tables.map((table) => {
                const pending = getTablePendingOrders(table.id);
                const hasNew = pending.some((order) => order.isNew);
                return `
                    <article class="table-card">
                        <div class="table-head">
                            <div>
                                <div class="table-number">ໂຕະ ${table.number}</div>
                                ${hasNew ? '<span class="new-badge">NEW ORDER</span>' : ''}
                            </div>
                            <span class="status-badge ${table.status === 'occupied' ? 'status-occupied' : 'status-available'}">${table.status === 'occupied' ? 'ກຳລັງໃຊ້' : 'ວ່າງ'}</span>
                        </div>
                        <div class="table-body">
                            ${table.items.length ? `
                                <div class="order-list">
                                    ${table.items.map((item) => `
                                        <div class="order-row">
                                            <span>${item.name} x ${item.quantity}</span>
                                            <strong>${formatCurrency(item.price * item.quantity)}</strong>
                                        </div>
                                    `).join('')}
                                </div>
                                <div class="order-total">ລວມ ${formatCurrency(table.total)}</div>
                            ` : '<div class="empty">ຍັງບໍ່ມີລາຍການຢູ່ໂຕະນີ້</div>'}
                            <div class="subtle-meta">ອໍເດີລໍຖ້າ: ${pending.length}</div>
                            <div class="actions" style="margin-top:16px;">
                                <button class="btn btn-primary" data-open-table="${table.id}">ເປີດເມນູໂຕະ</button>
                                ${table.items.length ? `<button class="btn btn-success" data-pay-table="${table.id}">ຈ່າຍແລ້ວ clear</button>` : ''}
                            </div>
                        </div>
                    </article>
                `;
            }).join('')}
        </div>
    `;

    container.querySelectorAll('[data-open-table]').forEach((button) => {
        button.addEventListener('click', () => window.open(buildTableUrl(Number(button.dataset.openTable)), '_blank'));
    });

    container.querySelectorAll('[data-pay-table]').forEach((button) => {
        button.addEventListener('click', () => payTable(Number(button.dataset.payTable)));
    });
}

function renderAdminQr(container) {
    container.innerHTML = `
        <h2>QR Code ຂອງແຕ່ລະໂຕະ</h2>
        <p>ສະແກນແລ້ວຈະເຫັນແຕ່ເມນູ ແລະ ກົດສັ່ງໄດ້ເລີຍ.</p>
        <div class="config-box">
            <h3>Link ຂອງລະບົບ</h3>
            <p>${escapeHtml(getMenuBaseUrl())}</p>
        </div>
        <div class="qr-grid">
            ${state.tables.map((table) => {
                const qrUrl = buildTableUrl(table.id);
                return `
                    <article class="qr-card">
                        <div class="qr-body">
                            <h3>QR ໂຕະ ${table.number}</h3>
                            <div class="subtle-meta">${escapeHtml(`?table=${table.id}`)}</div>
                            <div class="qr-code-box" style="margin-top:14px;">
                                <img src="https://api.qrserver.com/v1/create-qr-code/?size=160x160&data=${encodeURIComponent(qrUrl)}" alt="QR table ${table.number}">
                            </div>
                            <div class="qr-actions" style="margin-top:14px;">
                                <button class="btn btn-primary" data-copy-url="${table.id}">ສຳເນົາ URL</button>
                                <button class="btn btn-secondary" data-open-url="${table.id}">ເປີດລິ້ງ</button>
                            </div>
                            <div class="qr-url">${qrUrl}</div>
                        </div>
                    </article>
                `;
            }).join('')}
        </div>
    `;

    container.querySelectorAll('[data-copy-url]').forEach((button) => {
        button.addEventListener('click', () => copyTableUrl(Number(button.dataset.copyUrl)));
    });
    container.querySelectorAll('[data-open-url]').forEach((button) => {
        button.addEventListener('click', () => window.open(buildTableUrl(Number(button.dataset.openUrl)), '_blank'));
    });
}

function renderAdminReports(container) {
    const pendingOrders = getPendingOrders();
    const todayOrders = state.orders.filter((order) => new Date(order.createdAt).toDateString() === new Date().toDateString());

    container.innerHTML = `
        <h2>ລາຍງານປະຈຳວັນ</h2>
        <p>ຕິດຕາມອໍເດີລໍຖ້າ ແລະ ຍອດຂາຍຂອງຮ້ານ.</p>
        <div class="report-grid" style="margin-top:18px;">
            <article class="report-card"><span>ອໍເດີມື້ນີ້</span><strong>${todayOrders.length}</strong></article>
            <article class="report-card"><span>ລາຍຮັບມື້ນີ້</span><strong>${formatCurrency(todayRevenue())}</strong></article>
            <article class="report-card"><span>ອໍເດີລໍຖ້າ</span><strong>${pendingOrders.length}</strong></article>
        </div>
        <div class="feed-panel" style="margin-top:20px;">
            <h3>Feed ອໍເດີເຂົ້າ</h3>
            ${pendingOrders.length ? pendingOrders.map((order) => `
                <div class="feed-item">
                    <div class="feed-title">ໂຕະ ${order.tableNumber} - ${formatCurrency(order.total)} ${order.isNew ? '<span class="new-badge small">NEW</span>' : ''}</div>
                    <div class="feed-meta">${new Date(order.createdAt).toLocaleString()}</div>
                    <div class="feed-lines">${order.items.map((item) => `${item.name} x ${item.quantity}`).join(' - ')}</div>
                </div>
            `).join('') : '<div class="empty">ຕອນນີ້ຍັງບໍ່ມີອໍເດີລໍຖ້າ</div>'}
        </div>
    `;
}

function renderCustomer(tableId) {
    const table = getTable(tableId);
    if (!table) {
        app.innerHTML = '<main class="customer-shell"><section class="panel"><h2>ບໍ່ພົບໂຕະ</h2><p>QR ນີ້ບໍ່ຖືກຕ້ອງ ຫຼື ໂຕະນີ້ບໍ່ມີຢູ່ແລ້ວ</p></section></main>';
        return;
    }

    const pendingOrders = getTablePendingOrders(tableId);
    const categories = getCategories();
    const currentItems = state.menu.filter((item) => item.category === state.selectedCategory);
    const draftItems = getDraftItems(tableId);
    const draftTotal = draftItems.reduce((sum, item) => sum + item.price * item.quantity, 0);

    app.innerHTML = `
        <main class="customer-shell">
            <section class="customer-hero">
                <h1>ເມນູຂອງໂຕະ ${table.number}</h1>
                <p>ເລືອກອາຫານ, ປັບຈຳນວນກ່ອນ, ແລ້ວຄ່ອຍກົດສົ່ງຫາ staff ຈາກກ່ອງດ້ານລຸ່ມ</p>
                <div class="table-pill">ໂຕະ ${table.number} - ລວມໃນໂຕະ ${formatCurrency(table.total)}</div>
            </section>
            <section class="customer-layout">
                <div>
                    <div class="category-bar">
                        ${categories.map((category) => `<button class="category-chip ${category === state.selectedCategory ? 'active' : ''}" data-category="${category}">${category}</button>`).join('')}
                    </div>
                    <div class="menu-grid">
                        ${currentItems.map((item) => `
                            <article class="menu-card">
                                <div class="menu-media">${item.icon}</div>
                                <div class="menu-body">
                                    <h3>${item.name}</h3>
                                    <div class="menu-desc">${item.description}</div>
                                    <div class="menu-price">${formatCurrency(item.price)}</div>
                                    <button class="btn btn-primary" data-add-item="${item.id}">ເລືອກອາຫານນີ້</button>
                                </div>
                            </article>
                        `).join('')}
                    </div>
                </div>
                <aside class="panel cart-panel">
                    <h3>ລາຍການໃນໂຕະ</h3>
                    <p class="cart-meta">ລາຍການນີ້ແມ່ນອາຫານທີ່ສັ່ງເຂົ້າໂຕະແລ້ວ</p>
                    ${pendingOrders.length ? `<div class="subtle-meta" style="margin-top:10px;">ອໍເດີທີ່ສົ່ງແລ້ວ: ${pendingOrders.length}</div>` : ''}
                    <div class="cart-list" style="margin-top:18px;">
                        ${table.items.length ? table.items.map((item) => `
                            <div class="cart-row">
                                <div>
                                    <strong>${item.name}</strong>
                                    <div class="cart-meta">${formatCurrency(item.price)} / 1 ຈານ</div>
                                </div>
                                <div><strong>${item.quantity}</strong></div>
                            </div>
                        `).join('') : '<div class="empty">ຍັງບໍ່ມີອາຫານຢູ່ໃນໂຕະນີ້</div>'}
                    </div>
                    <div class="cart-total">ລວມໃນໂຕະ ${formatCurrency(table.total)}</div>

                    <div class="draft-box">
                        <h3>ລາຍການທີ່ຈະສົ່ງ</h3>
                        <p class="cart-meta">ປັບຈຳນວນໃຫ້ຖືກກ່ອນ ແລ້ວຄ່ອຍກົດປຸ່ມສົ່ງດ້ານລຸ່ມ</p>
                        <div class="cart-list" style="margin-top:14px;">
                            ${draftItems.length ? draftItems.map((item) => `
                                <div class="cart-row draft-row">
                                    <div>
                                        <strong>${item.name}</strong>
                                        <div class="cart-meta">${formatCurrency(item.price)} / 1 ຈານ</div>
                                    </div>
                                    <div class="qty-controls">
                                        <button class="qty-btn" data-draft-delta="-1" data-draft-item="${item.id}">-</button>
                                        <strong>${item.quantity}</strong>
                                        <button class="qty-btn" data-draft-delta="1" data-draft-item="${item.id}">+</button>
                                        <button class="qty-btn draft-remove" data-draft-remove="${item.id}">x</button>
                                    </div>
                                </div>
                            `).join('') : '<div class="empty">ຍັງບໍ່ມີລາຍການທີ່ຈະສົ່ງ</div>'}
                        </div>
                        <div class="cart-total">ລວມທີ່ຈະສົ່ງ ${formatCurrency(draftTotal)}</div>
                        <div class="cart-actions separate-submit">
                            <button class="btn btn-success" id="submitDraftBtn" ${draftItems.length ? '' : 'disabled'}>ສົ່ງຫາ Admin / Staff</button>
                        </div>
                    </div>
                </aside>
            </section>
        </main>
    `;

    app.querySelectorAll('[data-category]').forEach((button) => {
        button.addEventListener('click', () => {
            state.selectedCategory = button.dataset.category;
            renderCustomer(tableId);
        });
    });

    app.querySelectorAll('[data-add-item]').forEach((button) => {
        button.addEventListener('click', () => addDraftItem(tableId, Number(button.dataset.addItem)));
    });

    app.querySelectorAll('[data-draft-item]').forEach((button) => {
        button.addEventListener('click', () => updateDraftItem(tableId, Number(button.dataset.draftItem), Number(button.dataset.draftDelta)));
    });

    app.querySelectorAll('[data-draft-remove]').forEach((button) => {
        button.addEventListener('click', () => removeDraftItem(tableId, Number(button.dataset.draftRemove)));
    });

    const submitBtn = document.getElementById('submitDraftBtn');
    if (submitBtn) submitBtn.addEventListener('click', () => submitDraft(tableId));
}

function addDraftItem(tableId, menuId) {
    const menuItem = state.menu.find((item) => item.id === menuId);
    if (!menuItem) return;

    const draftItems = [...getDraftItems(tableId)];
    const existing = draftItems.find((item) => item.id === menuId);
    if (existing) existing.quantity += 1;
    else draftItems.push({ id: menuItem.id, name: menuItem.name, price: menuItem.price, quantity: 1 });

    setDraftItems(tableId, draftItems);
    renderCustomer(tableId);
    showNotification(`ເພີ່ມ ${menuItem.name} ເຂົ້າລາຍການທີ່ຈະສົ່ງແລ້ວ`);
}

function updateDraftItem(tableId, menuId, delta) {
    const draftItems = [...getDraftItems(tableId)];
    const item = draftItems.find((entry) => entry.id === menuId);
    if (!item) return;

    item.quantity += delta;
    if (item.quantity <= 0) {
        setDraftItems(tableId, draftItems.filter((entry) => entry.id !== menuId));
    } else {
        setDraftItems(tableId, draftItems);
    }

    renderCustomer(tableId);
}

function removeDraftItem(tableId, menuId) {
    const draftItems = getDraftItems(tableId).filter((entry) => entry.id !== menuId);
    setDraftItems(tableId, draftItems);
    renderCustomer(tableId);
}

async function submitDraft(tableId) {
    const draftItems = getDraftItems(tableId);
    if (!draftItems.length) {
        showNotification('ຍັງບໍ່ມີລາຍການຈະສົ່ງ', 'error');
        return;
    }

    try {
        const snapshot = await apiPost('/order', { tableId, items: draftItems });
        setDraftItems(tableId, []);
        maybeRender(snapshot);
        showNotification('ສົ່ງລາຍການຫາ staff ສຳເລັດແລ້ວ');
    } catch {
        showNotification('ສົ່ງອໍເດີບໍ່ສຳເລັດ', 'error');
    }
}

async function payTable(tableId) {
    const table = getTable(tableId);
    if (!table || !table.items.length) {
        showNotification('ບໍ່ມີລາຍການໃຫ້ຈ່າຍເງິນ', 'error');
        return;
    }

    if (!window.confirm(`ຢືນຢັນການຈ່າຍເງິນໂຕະ ${table.number} ລວມ ${formatCurrency(table.total)} ?`)) {
        return;
    }

    try {
        const snapshot = await apiPost('/pay', { tableId });
        setDraftItems(tableId, []);
        maybeRender(snapshot);
        showNotification(`clear ໂຕະ ${table.number} ແລ້ວ`);
    } catch {
        showNotification('ຈ່າຍເງິນບໍ່ສຳເລັດ', 'error');
    }
}

async function markOrdersSeen() {
    try {
        const snapshot = await apiPost('/mark-seen', {});
        maybeRender(snapshot);
        showNotification('ມາກອໍເດີເປັນເຫັນແລ້ວ', 'info');
    } catch {
        showNotification('ບໍ່ສາມາດອັບເດດສະຖານະໄດ້', 'error');
    }
}

async function copyTableUrl(tableId) {
    try {
        await navigator.clipboard.writeText(buildTableUrl(tableId));
        showNotification(`ສຳເນົາລິ້ງຂອງໂຕະ ${tableId} ແລ້ວ`);
    } catch {
        showNotification('ສຳເນົາ URL ບໍ່ສຳເລັດ', 'error');
    }
}

(async function init() {
    await refreshConfig();
    await refreshState();
    startPolling();
})();
