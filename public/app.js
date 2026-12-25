// ============================================================================
// BÀI THỰC HÀNH SỐ 6 — KẾT NỐI QUY TRÌNH BÁN HÀNG SOA (CLIENT ORCHESTRATOR)
// Auth :8000 | Product :8001 | Order :8002 | Reporting :8003
// ============================================================================

const SERVICES = {
    auth: 'http://127.0.0.1:8000',
    product: 'http://127.0.0.1:8001',
    order: 'http://127.0.0.1:8002',
    report: 'http://127.0.0.1:8003',
};

const state = {
    token: localStorage.getItem('soa_th6_token') || '',
    user: JSON.parse(localStorage.getItem('soa_th6_user') || 'null'),
    currentStep: 1,
    products: [],
    cart: [], // [{ product_id, name, price, max_stock, quantity }]
    orders: [],
    selectedOrder: null,
    reportDraftItems: [], // [{ product_id, product_name, total_sold, revenue, cost }]
    orderReports: [],
    productReports: [],
    traceLogs: [],
    chartInstance: null,
};

// ----------------------------------------------------------------------------
// Helpers: Formatters, Toast, Trace Logger
// ----------------------------------------------------------------------------
function formatVND(amount) {
    const num = Number(amount || 0);
    return new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' }).format(num);
}

function escapeHtml(str) {
    return String(str ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
}

function showToast(message, type = 'info') {
    const colors = {
        success: 'bg-emerald-600 text-white',
        error: 'bg-rose-600 text-white',
        warning: 'bg-amber-500 text-white',
        info: 'bg-slate-800 text-white',
    };
    const icons = {
        success: 'fa-circle-check',
        error: 'fa-circle-exclamation',
        warning: 'fa-triangle-exclamation',
        info: 'fa-circle-info',
    };
    const container = document.getElementById('toast-container');
    const el = document.createElement('div');
    el.className = `${colors[type] || colors.info} px-4 py-3 rounded-xl shadow-lg text-xs font-medium flex items-center gap-2.5 animate-fade-in`;
    el.innerHTML = `<i class="fa-solid ${icons[type] || icons.info} text-sm"></i><span>${escapeHtml(message)}</span>`;
    container.appendChild(el);
    setTimeout(() => el.remove(), 4200);
}

function addTraceLog({ step, method, url, status, durationMs, requestBody, responseBody }) {
    const entry = {
        id: state.traceLogs.length + 1,
        time: new Date().toLocaleTimeString('vi-VN'),
        step,
        method,
        url,
        status,
        durationMs,
        requestBody,
        responseBody,
    };
    state.traceLogs.unshift(entry);
    document.getElementById('trace-count-badge').textContent = state.traceLogs.length;
    renderTraceLogs();
}

function renderTraceLogs() {
    const body = document.getElementById('trace-console-body');
    if (state.traceLogs.length === 0) {
        body.innerHTML = `<div class="text-slate-500 italic">Mọi lời gọi API tới :8000 / :8001 / :8002 / :8003 sẽ hiển thị đầy đủ Request &amp; Response tại đây...</div>`;
        return;
    }

    body.innerHTML = state.traceLogs.map((log) => {
        const methodColors = {
            GET: 'bg-sky-500/20 text-sky-300 border-sky-500/40',
            POST: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40',
            PUT: 'bg-amber-500/20 text-amber-300 border-amber-500/40',
            DELETE: 'bg-rose-500/20 text-rose-300 border-rose-500/40',
        };
        const statusColor = log.status >= 200 && log.status < 300
            ? 'text-emerald-400'
            : (log.status === 0 ? 'text-rose-400' : 'text-amber-400');

        const reqStr = log.requestBody ? JSON.stringify(log.requestBody, null, 2) : null;
        const resStr = typeof log.responseBody === 'string'
            ? log.responseBody
            : JSON.stringify(log.responseBody, null, 2);

        return `
            <details class="bg-slate-800/70 rounded-lg border border-slate-700/70 px-3 py-2">
                <summary class="cursor-pointer flex flex-wrap items-center justify-between gap-2 select-none">
                    <div class="flex flex-wrap items-center gap-2">
                        <span class="text-slate-500">[${log.time}]</span>
                        <span class="px-1.5 py-0.5 rounded bg-slate-700 text-slate-300 text-[10px]">${escapeHtml(log.step)}</span>
                        <span class="px-1.5 py-0.5 rounded border text-[11px] font-bold ${methodColors[log.method] || 'bg-slate-700 text-white'}">${log.method}</span>
                        <span class="text-slate-200 break-all">${escapeHtml(log.url)}</span>
                    </div>
                    <div class="flex items-center gap-2">
                        <span class="font-bold ${statusColor}">HTTP ${log.status || 'ERR'}</span>
                        <span class="text-slate-500">${log.durationMs}ms</span>
                    </div>
                </summary>
                <div class="mt-2 pt-2 border-t border-slate-700/70 grid grid-cols-1 ${reqStr ? 'md:grid-cols-2' : ''} gap-3 text-[11px]">
                    ${reqStr ? `<div><div class="text-slate-400 mb-1">Request Payload:</div><pre class="bg-slate-950/70 p-2 rounded overflow-x-auto text-amber-200 max-h-48">${escapeHtml(reqStr)}</pre></div>` : ''}
                    <div><div class="text-slate-400 mb-1">Response JSON:</div><pre class="bg-slate-950/70 p-2 rounded overflow-x-auto text-emerald-200 max-h-48">${escapeHtml(resStr)}</pre></div>
                </div>
            </details>
        `;
    }).join('');
}

function clearTraceLogs() {
    state.traceLogs = [];
    document.getElementById('trace-count-badge').textContent = '0';
    renderTraceLogs();
}

function scrollToConsole() {
    document.getElementById('console-section').scrollIntoView({ behavior: 'smooth' });
}

// Unified API wrapper with Bearer Token + Trace Logging
async function apiCall(step, method, url, body = null, useAuth = true) {
    const start = performance.now();
    const headers = { Accept: 'application/json' };
    if (body !== null) {
        headers['Content-Type'] = 'application/json';
    }
    if (useAuth && state.token) {
        headers['Authorization'] = `Bearer ${state.token}`;
    }

    try {
        const res = await fetch(url, {
            method,
            headers,
            body: body !== null ? JSON.stringify(body) : undefined,
        });
        const durationMs = Math.round(performance.now() - start);
        let data;
        const text = await res.text();
        try {
            data = JSON.parse(text);
        } catch {
            data = { raw: text };
        }

        addTraceLog({ step, method, url, status: res.status, durationMs, requestBody: body, responseBody: data });
        return { ok: res.ok, status: res.status, data };
    } catch (err) {
        const durationMs = Math.round(performance.now() - start);
        const errData = { error: err.message, hint: 'Kiểm tra service tương ứng đã khởi chạy chưa và bật CORS.' };
        addTraceLog({ step, method, url, status: 0, durationMs, requestBody: body, responseBody: errData });
        return { ok: false, status: 0, data: errData };
    }
}

// ----------------------------------------------------------------------------
// Health Check for 4 Services
// ----------------------------------------------------------------------------
function setHealthPill(elId, isUp, text) {
    const el = document.getElementById(elId);
    el.className = `status-pill ${isUp ? 'status-up' : 'status-down'}`;
    el.textContent = text;
}

async function checkAllServices() {
    // Auth service (:8000) doesn't have /health -> probe /auth (401 or 200 both prove service is UP)
    try {
        const res = await fetch(`${SERVICES.auth}/auth`, {
            headers: state.token ? { Authorization: `Bearer ${state.token}` } : {},
        });
        setHealthPill('health-auth', res.status === 200 || res.status === 401, 'UP');
    } catch {
        setHealthPill('health-auth', false, 'OFFLINE');
    }

    const targets = [
        { id: 'health-product', url: `${SERVICES.product}/health` },
        { id: 'health-order', url: `${SERVICES.order}/health` },
        { id: 'health-report', url: `${SERVICES.report}/health` },
    ];

    await Promise.all(targets.map(async (t) => {
        try {
            const r = await fetch(t.url);
            setHealthPill(t.id, r.ok, r.ok ? 'UP' : `HTTP ${r.status}`);
        } catch {
            setHealthPill(t.id, false, 'OFFLINE');
        }
    }));
}

// ----------------------------------------------------------------------------
// Step 0: Authentication (Auth Service :8000)
// ----------------------------------------------------------------------------
function updateAuthUI() {
    const badge = document.getElementById('auth-badge');
    const info = document.getElementById('auth-user-info');
    const preview = document.getElementById('token-preview');

    if (state.token) {
        badge.className = 'px-2.5 py-1 rounded-full font-semibold bg-emerald-100 text-emerald-800';
        badge.textContent = 'Đã xác thực JWT';
        const uname = state.user?.UserName || 'student';
        info.innerHTML = `Xin chào <strong>${escapeHtml(uname)}</strong> • Sẵn sàng gọi tất cả API SOA.`;
        preview.textContent = `Bearer ${state.token.slice(0, 32)}...${state.token.slice(-10)}`;
        preview.classList.remove('hidden');
    } else {
        badge.className = 'px-2.5 py-1 rounded-full font-semibold bg-amber-100 text-amber-800';
        badge.textContent = 'Chưa đăng nhập';
        info.innerHTML = `Tài khoản mẫu: <code class="bg-slate-100 px-1.5 py-0.5 rounded">student</code> / <code class="bg-slate-100 px-1.5 py-0.5 rounded">123456</code> (tự động Base64)`;
        preview.classList.add('hidden');
    }
}

async function handleLogin() {
    const userName = document.getElementById('login-username').value.trim();
    const rawPassword = document.getElementById('login-password').value;

    if (!userName || !rawPassword) {
        showToast('Vui lòng nhập đầy đủ tên đăng nhập và mật khẩu.', 'warning');
        return;
    }

    const b64Password = btoa(rawPassword);
    const res = await apiCall('Bước 0: Đăng nhập', 'POST', `${SERVICES.auth}/login`, {
        userName,
        password: b64Password,
    }, false);

    if (res.ok && res.data.access_token) {
        state.token = res.data.access_token;
        state.user = res.data.user || { UserName: userName };
        localStorage.setItem('soa_th6_token', state.token);
        localStorage.setItem('soa_th6_user', JSON.stringify(state.user));
        updateAuthUI();
        showToast('Đăng nhập thành công! Đang tải danh sách sản phẩm...', 'success');
        setHealthPill('health-auth', true, 'UP');
        await loadProducts();
    } else {
        showToast(res.data?.message || 'Đăng nhập thất bại. Kiểm tra Auth Service (:8000).', 'error');
    }
}

async function verifyCurrentToken() {
    if (!state.token) {
        showToast('Chưa có token. Vui lòng đăng nhập trước.', 'warning');
        return;
    }
    const res = await apiCall('Bước 0: Xác minh Token', 'GET', `${SERVICES.auth}/auth`, null, true);
    if (res.ok) {
        showToast('Token hợp lệ tại Auth Service (:8000/auth).', 'success');
    } else {
        showToast('Token không hợp lệ hoặc đã hết hạn. Vui lòng đăng nhập lại.', 'error');
    }
}

function handleLogout() {
    state.token = '';
    state.user = null;
    localStorage.removeItem('soa_th6_token');
    localStorage.removeItem('soa_th6_user');
    updateAuthUI();
    showToast('Đã xóa phiên đăng nhập.', 'info');
}

function requireToken() {
    if (!state.token) {
        showToast('Vui lòng đăng nhập ở thanh trên trước khi gọi API.', 'warning');
        return false;
    }
    return true;
}

// ----------------------------------------------------------------------------
// Stepper Navigation
// ----------------------------------------------------------------------------
function switchStep(step) {
    state.currentStep = step;
    document.querySelectorAll('.step-panel').forEach((p, idx) => {
        p.classList.toggle('hidden', idx + 1 !== step);
    });
    document.querySelectorAll('.step-tab').forEach((btn) => {
        const s = Number(btn.dataset.step);
        btn.classList.toggle('active-step', s === step);
    });

    if (step === 2) renderCheckoutSummary();
    if (step === 3 && state.token && state.orders.length === 0) loadOrders();
    if (step === 4) renderReportDraftTable();
    if (step === 5 && state.token) loadStatistics();
}

function markStepCompleted(step) {
    const btn = document.querySelector(`.step-tab[data-step="${step}"]`);
    if (btn) btn.classList.add('completed-step');
}

// ----------------------------------------------------------------------------
// STEP 1: Products & Shopping Cart (GET :8001/products)
// ----------------------------------------------------------------------------
async function loadProducts() {
    if (!requireToken()) return;
    const res = await apiCall('Bước 1: Lấy SP', 'GET', `${SERVICES.product}/products`);
    if (res.ok && Array.isArray(res.data?.data)) {
        state.products = res.data.data;
        renderProducts();
        showToast(`Đã tải ${state.products.length} sản phẩm từ Product Service.`, 'success');
    } else {
        showToast(res.data?.message || 'Không thể tải sản phẩm từ :8001/products.', 'error');
    }
}

function renderProducts() {
    const grid = document.getElementById('products-grid');
    const keyword = (document.getElementById('product-search')?.value || '').trim().toLowerCase();

    const filtered = state.products.filter((p) => {
        if (!keyword) return true;
        return (p.name || '').toLowerCase().includes(keyword) || (p.description || '').toLowerCase().includes(keyword);
    });

    if (filtered.length === 0) {
        grid.innerHTML = `<div class="col-span-full text-center py-8 text-slate-400 text-sm">Không tìm thấy sản phẩm nào.</div>`;
        return;
    }

    grid.innerHTML = filtered.map((p) => {
        const stock = Number(p.quantity || 0);
        const inCart = state.cart.find((c) => c.product_id === p.id);
        const stockBadge = stock === 0
            ? `<span class="px-2 py-0.5 bg-rose-100 text-rose-700 rounded-full text-[11px] font-bold">Hết hàng</span>`
            : stock <= 5
                ? `<span class="px-2 py-0.5 bg-amber-100 text-amber-800 rounded-full text-[11px] font-bold">Còn ${stock}</span>`
                : `<span class="px-2 py-0.5 bg-emerald-100 text-emerald-700 rounded-full text-[11px] font-bold">Kho: ${stock}</span>`;

        return `
            <div class="rounded-xl border border-slate-200 p-4 flex flex-col justify-between hover:border-indigo-300 hover:shadow-sm transition bg-white">
                <div>
                    <div class="flex items-start justify-between gap-2">
                        <span class="text-[11px] font-mono text-slate-400">#${p.id}</span>
                        ${stockBadge}
                    </div>
                    <h4 class="font-bold text-slate-800 text-sm mt-1 leading-snug">${escapeHtml(p.name)}</h4>
                    <p class="text-xs text-slate-500 mt-1 line-clamp-2">${escapeHtml(p.description || 'Sản phẩm chính hãng')}</p>
                </div>
                <div class="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between gap-2">
                    <div class="font-extrabold text-indigo-600 text-sm">${formatVND(p.price)}</div>
                    <button onclick="addToCart(${p.id})" ${stock === 0 ? 'disabled' : ''} class="px-3 py-1.5 rounded-lg text-xs font-semibold transition flex items-center gap-1 ${stock === 0 ? 'bg-slate-200 text-slate-400 cursor-not-allowed' : 'bg-indigo-600 hover:bg-indigo-700 text-white'}">
                        <i class="fa-solid fa-cart-plus"></i> ${inCart ? `Đã chọn (${inCart.quantity})` : 'Thêm vào giỏ'}
                    </button>
                </div>
            </div>
        `;
    }).join('');
}

function addToCart(productId) {
    const product = state.products.find((p) => p.id === productId);
    if (!product) return;

    const existing = state.cart.find((c) => c.product_id === productId);
    if (existing) {
        if (existing.quantity + 1 > product.quantity) {
            showToast(`Vượt quá tồn kho hiện tại (${product.quantity}) của sản phẩm này.`, 'warning');
            return;
        }
        existing.quantity += 1;
    } else {
        if (product.quantity <= 0) {
            showToast('Sản phẩm đã hết hàng.', 'warning');
            return;
        }
        state.cart.push({
            product_id: product.id,
            name: product.name,
            price: Number(product.price),
            max_stock: Number(product.quantity),
            quantity: 1,
        });
    }

    renderCart();
    renderProducts();
}

function updateCartQty(productId, delta) {
    const item = state.cart.find((c) => c.product_id === productId);
    if (!item) return;
    const nextQty = item.quantity + delta;
    if (nextQty <= 0) {
        state.cart = state.cart.filter((c) => c.product_id !== productId);
    } else if (nextQty > item.max_stock) {
        showToast(`Chỉ còn ${item.max_stock} sản phẩm trong kho.`, 'warning');
        return;
    } else {
        item.quantity = nextQty;
    }
    renderCart();
    renderProducts();
}

function clearCart() {
    state.cart = [];
    renderCart();
    renderProducts();
}

function renderCart() {
    const list = document.getElementById('cart-items-list');
    const totalQty = state.cart.reduce((s, i) => s + i.quantity, 0);
    const totalAmount = state.cart.reduce((s, i) => s + i.quantity * i.price, 0);

    document.getElementById('cart-count').textContent = state.cart.length;
    document.getElementById('cart-total-qty').textContent = totalQty;
    document.getElementById('cart-total-amount').textContent = formatVND(totalAmount);

    if (state.cart.length === 0) {
        list.innerHTML = `<p class="text-center text-slate-400 text-xs py-8">Chưa có sản phẩm nào trong giỏ.</p>`;
        return;
    }

    list.innerHTML = state.cart.map((item) => `
        <div class="py-2.5 flex items-center justify-between gap-2 text-xs">
            <div class="min-w-0 flex-1">
                <div class="font-semibold text-slate-800 truncate">${escapeHtml(item.name)}</div>
                <div class="text-slate-500">${formatVND(item.price)} × ${item.quantity} = <strong class="text-indigo-600">${formatVND(item.price * item.quantity)}</strong></div>
            </div>
            <div class="flex items-center gap-1 shrink-0">
                <button onclick="updateCartQty(${item.product_id}, -1)" class="w-6 h-6 rounded bg-slate-100 hover:bg-slate-200 font-bold">-</button>
                <span class="w-6 text-center font-bold">${item.quantity}</span>
                <button onclick="updateCartQty(${item.product_id}, 1)" class="w-6 h-6 rounded bg-slate-100 hover:bg-slate-200 font-bold">+</button>
            </div>
        </div>
    `).join('');
}

function proceedToCheckout() {
    if (!requireToken()) return;
    if (state.cart.length === 0) {
        showToast('Giỏ hàng đang trống. Hãy chọn ít nhất 1 sản phẩm ở Bước 1.', 'warning');
        return;
    }
    markStepCompleted(1);
    switchStep(2);
}

// ----------------------------------------------------------------------------
// STEP 2: Create Order -> Add Order Items -> Update Product Stock
// ----------------------------------------------------------------------------
function renderCheckoutSummary() {
    const box = document.getElementById('checkout-cart-summary');
    if (state.cart.length === 0) {
        box.innerHTML = `<div class="text-slate-400 text-xs">Giỏ hàng trống. Quay lại Bước 1 để chọn sản phẩm.</div>`;
        return;
    }
    const total = state.cart.reduce((s, i) => s + i.quantity * i.price, 0);
    box.innerHTML = state.cart.map((i) => `
        <div class="flex items-center justify-between text-xs py-1 border-b border-slate-200/70">
            <span><code class="text-slate-500">#${i.product_id}</code> <strong>${escapeHtml(i.name)}</strong> × ${i.quantity} (đơn giá: ${formatVND(i.price)})</span>
            <span class="font-bold text-slate-800">${formatVND(i.quantity * i.price)}</span>
        </div>
    `).join('') + `
        <div class="flex items-center justify-between pt-2 font-bold text-sm">
            <span>Tổng giá trị đơn hàng:</span>
            <span class="text-indigo-600">${formatVND(total)}</span>
        </div>
    `;
}

function setProgressState(id, status) {
    const el = document.getElementById(id);
    if (!el) return;
    el.classList.remove('running', 'done', 'error');
    if (status) el.classList.add(status);
}

async function executeCreateOrderFlow() {
    if (!requireToken()) return;
    if (state.cart.length === 0) {
        showToast('Giỏ hàng trống!', 'warning');
        return;
    }

    const customerName = document.getElementById('cust-name').value.trim();
    const customerEmail = document.getElementById('cust-email').value.trim();
    const shippingAddress = document.getElementById('cust-address').value.trim();
    const notes = document.getElementById('cust-notes').value.trim();

    if (!customerName || !customerEmail) {
        showToast('Vui lòng nhập đầy đủ Tên khách hàng và Email khách hàng.', 'warning');
        return;
    }

    const btn = document.getElementById('btn-place-order');
    btn.disabled = true;
    document.getElementById('step2-result-box').classList.add('hidden');
    ['prog-2a', 'prog-2b', 'prog-2c'].forEach((id) => setProgressState(id, ''));

    try {
        // 2a. POST :8002/orders (Tạo đơn hàng khởi tạo)
        setProgressState('prog-2a', 'running');
        const orderRes = await apiCall('Bước 2a: Tạo đơn hàng', 'POST', `${SERVICES.order}/orders`, {
            customer_name: customerName,
            customer_email: customerEmail,
            shipping_address: shippingAddress || null,
            notes: notes || null,
        });

        if (!orderRes.ok || !orderRes.data?.data?.id) {
            setProgressState('prog-2a', 'error');
            showToast(orderRes.data?.message || 'Lỗi tạo đơn hàng (POST /orders).', 'error');
            return;
        }
        setProgressState('prog-2a', 'done');
        const createdOrder = orderRes.data.data;

        // 2b. POST :8002/order_items (Thêm danh sách sản phẩm của đơn hàng, skip_stock_deduction = true để bước 2c tự trừ)
        setProgressState('prog-2b', 'running');
        const itemsPayload = state.cart.map((c) => ({
            product_id: c.product_id,
            quantity: c.quantity,
            unit_price: c.price,
        }));

        const itemsRes = await apiCall('Bước 2b: Thêm SP vào đơn', 'POST', `${SERVICES.order}/order_items`, {
            order_id: createdOrder.id,
            skip_stock_deduction: true,
            items: itemsPayload,
        });

        if (!itemsRes.ok) {
            setProgressState('prog-2b', 'error');
            showToast(itemsRes.data?.message || 'Lỗi thêm chi tiết đơn hàng (POST /order_items).', 'error');
            return;
        }
        setProgressState('prog-2b', 'done');

        // 2c. PUT :8001/products/{id} (Cập nhật lại số lượng tồn kho từng sản phẩm)
        setProgressState('prog-2c', 'running');
        const stockUpdates = [];
        for (const item of state.cart) {
            const freshProduct = state.products.find((p) => p.id === item.product_id);
            const currentStock = Number(freshProduct ? freshProduct.quantity : item.max_stock);
            const newQuantity = Math.max(0, currentStock - item.quantity);

            const putRes = await apiCall(
                `Bước 2c: Cập nhật kho SP #${item.product_id}`,
                'PUT',
                `${SERVICES.product}/products/${item.product_id}`,
                { quantity: newQuantity }
            );

            if (!putRes.ok) {
                setProgressState('prog-2c', 'error');
                showToast(`Lỗi cập nhật tồn kho SP #${item.product_id}.`, 'error');
                return;
            }
            stockUpdates.push({ name: item.name, oldStock: currentStock, newStock: newQuantity });
        }
        setProgressState('prog-2c', 'done');

        // Refresh products & fetch full created order
        const fullOrderRes = await apiCall('Bước 2: Tải chi tiết đơn mới', 'GET', `${SERVICES.order}/orders/${createdOrder.id}`);
        state.selectedOrder = fullOrderRes.ok ? fullOrderRes.data.data : createdOrder;
        await loadProducts();
        await loadOrders();

        // Clear cart after successful checkout
        clearCart();
        markStepCompleted(2);

        const detailsEl = document.getElementById('step2-result-details');
        detailsEl.innerHTML = `
            <div>• Mã đơn hàng: <strong>#${state.selectedOrder.id}</strong> (Trạng thái: <span class="font-bold uppercase">${state.selectedOrder.status}</span>)</div>
            <div>• Tổng tiền: <strong>${formatVND(state.selectedOrder.total_amount)}</strong></div>
            <div>• Tồn kho mới: ${stockUpdates.map((s) => `${escapeHtml(s.name)}: ${s.oldStock} → <strong>${s.newStock}</strong>`).join('; ')}</div>
        `;
        document.getElementById('step2-result-box').classList.remove('hidden');
        renderSelectedOrderCard();
        prepareReportDraftFromOrder(state.selectedOrder);
        showToast(`Đã tạo thành công đơn hàng #${state.selectedOrder.id} và cập nhật tồn kho!`, 'success');
    } finally {
        btn.disabled = false;
    }
}

// ----------------------------------------------------------------------------
// STEP 3: Update Order Status (PUT :8002/orders/:id)
// ----------------------------------------------------------------------------
async function loadOrders() {
    if (!requireToken()) return;
    const res = await apiCall('Bước 3: Lấy danh sách đơn', 'GET', `${SERVICES.order}/orders`);
    if (res.ok && Array.isArray(res.data?.data)) {
        state.orders = res.data.data;
        if (!state.selectedOrder && state.orders.length > 0) {
            state.selectedOrder = state.orders[0];
            prepareReportDraftFromOrder(state.selectedOrder);
        } else if (state.selectedOrder) {
            const refreshed = state.orders.find((o) => o.id === state.selectedOrder.id);
            if (refreshed) {
                state.selectedOrder = refreshed;
                prepareReportDraftFromOrder(refreshed);
            }
        }
        renderOrdersTable();
        renderSelectedOrderCard();
    }
}

function statusBadgeHtml(status) {
    const map = {
        pending: 'bg-amber-100 text-amber-800',
        confirmed: 'bg-sky-100 text-sky-800',
        shipping: 'bg-indigo-100 text-indigo-800',
        completed: 'bg-emerald-100 text-emerald-800',
        cancelled: 'bg-rose-100 text-rose-800',
    };
    return `<span class="px-2 py-0.5 rounded-full text-[11px] font-bold uppercase ${map[status] || 'bg-slate-100 text-slate-700'}">${escapeHtml(status)}</span>`;
}

function renderOrdersTable() {
    const tbody = document.getElementById('orders-table-body');
    if (state.orders.length === 0) {
        tbody.innerHTML = `<tr><td colspan="6" class="text-center py-6 text-slate-400">Chưa có đơn hàng nào.</td></tr>`;
        return;
    }

    tbody.innerHTML = state.orders.map((o) => {
        const isSelected = state.selectedOrder && state.selectedOrder.id === o.id;
        const itemsText = (o.items && o.items.length)
            ? o.items.map((it) => `${escapeHtml(it.product_name)} (×${it.quantity})`).join(', ')
            : 'Chưa có SP';
        return `
            <tr class="${isSelected ? 'bg-indigo-50/70' : 'hover:bg-slate-50'}">
                <td class="px-3 py-2.5 font-mono font-bold text-slate-700">#${o.id}</td>
                <td class="px-3 py-2.5">
                    <div class="font-semibold text-slate-800">${escapeHtml(o.customer_name)}</div>
                    <div class="text-[11px] text-slate-400">${escapeHtml(o.customer_email || '')}</div>
                </td>
                <td class="px-3 py-2.5 text-slate-600 max-w-[200px] truncate" title="${itemsText}">${itemsText}</td>
                <td class="px-3 py-2.5 text-right font-bold text-slate-800">${formatVND(o.total_amount)}</td>
                <td class="px-3 py-2.5 text-center">${statusBadgeHtml(o.status)}</td>
                <td class="px-3 py-2.5 text-right">
                    <button onclick="selectOrderForStep3(${o.id})" class="px-2.5 py-1 rounded-lg text-[11px] font-semibold ${isSelected ? 'bg-indigo-600 text-white' : 'bg-slate-100 hover:bg-indigo-100 text-slate-700'}">
                        ${isSelected ? 'Đang chọn' : 'Chọn'}
                    </button>
                </td>
            </tr>
        `;
    }).join('');
}

function selectOrderForStep3(orderId) {
    const found = state.orders.find((o) => o.id === orderId);
    if (!found) return;
    state.selectedOrder = found;
    renderOrdersTable();
    renderSelectedOrderCard();
    prepareReportDraftFromOrder(found);
}

function renderSelectedOrderCard() {
    const card = document.getElementById('active-order-card');
    const o = state.selectedOrder;
    if (!o) {
        card.innerHTML = `<div class="text-slate-400">Chưa chọn đơn hàng. Hãy tạo đơn ở Bước 2 hoặc chọn đơn từ danh sách bên phải.</div>`;
        return;
    }

    const itemsList = (o.items || []).map((it) =>
        `<li class="flex justify-between"><span>#${it.product_id} ${escapeHtml(it.product_name)} × ${it.quantity}</span><strong>${formatVND(it.total_price)}</strong></li>`
    ).join('');

    card.innerHTML = `
        <div class="flex items-center justify-between">
            <span class="font-bold text-slate-800 text-sm">Đơn hàng #${o.id}</span>
            ${statusBadgeHtml(o.status)}
        </div>
        <div class="text-slate-600">Khách hàng: <strong>${escapeHtml(o.customer_name)}</strong> (${escapeHtml(o.customer_email || 'N/A')})</div>
        <ul class="pt-1.5 mt-1.5 border-t border-slate-200 space-y-1 text-slate-700">${itemsList || '<li class="text-slate-400">Không có sản phẩm</li>'}</ul>
        <div class="pt-1.5 mt-1.5 border-t border-slate-200 flex justify-between font-bold text-indigo-700">
            <span>Tổng tiền:</span>
            <span>${formatVND(o.total_amount)}</span>
        </div>
    `;
}

async function updateSelectedOrderStatus(newStatus) {
    if (!requireToken()) return;
    if (!state.selectedOrder) {
        showToast('Vui lòng chọn một đơn hàng trước.', 'warning');
        return;
    }

    if (newStatus === 'completed' && !document.getElementById('confirm-3rd-party').checked) {
        showToast('Vui lòng đánh dấu xác nhận hoàn thành thanh toán & vận chuyển bên thứ 3.', 'warning');
        return;
    }

    const payment = document.getElementById('payment-provider').value;
    const shipping = document.getElementById('shipping-provider').value;
    const payload = {
        status: newStatus,
        notes: newStatus === 'completed'
            ? `Thanh toán: ${payment} | Vận chuyển: ${shipping} (Hoàn tất)`
            : 'Đơn hàng đã bị hủy từ quy trình TH6',
    };

    const res = await apiCall(
        `Bước 3: Cập nhật trạng thái (${newStatus})`,
        'PUT',
        `${SERVICES.order}/orders/${state.selectedOrder.id}`,
        payload
    );

    if (res.ok && res.data?.data) {
        state.selectedOrder = res.data.data;
        prepareReportDraftFromOrder(state.selectedOrder);
        await loadOrders();
        if (newStatus === 'cancelled') {
            await loadProducts(); // Tồn kho đã được Order Service hoàn lại
        }
        if (newStatus === 'completed') {
            markStepCompleted(3);
        }
        showToast(`Đã cập nhật đơn #${state.selectedOrder.id} sang trạng thái "${newStatus}"!`, 'success');
    } else {
        showToast(res.data?.message || 'Cập nhật trạng thái đơn hàng thất bại.', 'error');
    }
}

function goToReportingStep() {
    if (!state.selectedOrder) {
        showToast('Vui lòng chọn đơn hàng ở Bước 3 trước.', 'warning');
        return;
    }
    prepareReportDraftFromOrder(state.selectedOrder);
    switchStep(4);
}

// ----------------------------------------------------------------------------
// STEP 4: Create Order & Product Reports (POST :8003/reports/orders & /products)
// ----------------------------------------------------------------------------
function prepareReportDraftFromOrder(order) {
    if (!order || !Array.isArray(order.items)) {
        state.reportDraftItems = [];
        return;
    }
    const ratio = Number(document.getElementById('default-cost-ratio')?.value || 70) / 100;
    state.reportDraftItems = order.items.map((it) => {
        const rev = Number(it.total_price ?? (Number(it.unit_price || 0) * Number(it.quantity || 0)));
        return {
            product_id: Number(it.product_id),
            product_name: it.product_name || `Sản phẩm #${it.product_id}`,
            total_sold: Number(it.quantity),
            revenue: Math.round(rev * 100) / 100,
            cost: Math.round(rev * ratio * 100) / 100,
        };
    });
}

function reapplyCostRatio() {
    const ratio = Math.min(100, Math.max(0, Number(document.getElementById('default-cost-ratio').value || 70))) / 100;
    state.reportDraftItems.forEach((it) => {
        it.cost = Math.round(it.revenue * ratio * 100) / 100;
    });
    renderReportDraftTable();
}

function updateDraftCost(index, value) {
    const num = Math.max(0, Number(value || 0));
    state.reportDraftItems[index].cost = num;
    renderReportDraftTable();
}

function renderReportDraftTable() {
    const banner = document.getElementById('step4-order-banner');
    const tbody = document.getElementById('report-draft-body');
    const tfoot = document.getElementById('report-draft-foot');

    if (!state.selectedOrder) {
        banner.innerHTML = `<span>Chưa chọn đơn hàng. Vui lòng hoàn tất đơn hàng ở Bước 2–3 trước.</span>`;
        tbody.innerHTML = `<tr><td colspan="6" class="text-center py-8 text-slate-400">Chưa có dữ liệu.</td></tr>`;
        tfoot.innerHTML = '';
        return;
    }

    const o = state.selectedOrder;
    banner.innerHTML = `
        <div>Đang lập báo cáo cho <strong>Đơn hàng #${o.id}</strong> — Khách hàng: <strong>${escapeHtml(o.customer_name)}</strong></div>
        <div>Trạng thái hiện tại: ${statusBadgeHtml(o.status)}</div>
    `;

    if (state.reportDraftItems.length === 0) {
        tbody.innerHTML = `<tr><td colspan="6" class="text-center py-8 text-slate-400">Đơn hàng này không có chi tiết mặt hàng.</td></tr>`;
        tfoot.innerHTML = '';
        return;
    }

    let sumSold = 0, sumRev = 0, sumCost = 0;
    tbody.innerHTML = state.reportDraftItems.map((it, idx) => {
        const profit = it.revenue - it.cost;
        sumSold += it.total_sold;
        sumRev += it.revenue;
        sumCost += it.cost;
        return `
            <tr>
                <td class="px-4 py-3 font-mono font-bold">#${it.product_id}</td>
                <td class="px-4 py-3 font-semibold text-slate-800">${escapeHtml(it.product_name)}</td>
                <td class="px-4 py-3 text-center font-bold">${it.total_sold}</td>
                <td class="px-4 py-3 text-right font-semibold text-emerald-700">${formatVND(it.revenue)}</td>
                <td class="px-4 py-3 text-right">
                    <input type="number" min="0" step="10000" value="${it.cost}" onchange="updateDraftCost(${idx}, this.value)"
                        class="w-36 px-2 py-1 text-right border border-slate-300 rounded-lg font-mono text-xs focus:ring-2 focus:ring-emerald-500 focus:outline-none">
                </td>
                <td class="px-4 py-3 text-right font-bold ${profit >= 0 ? 'text-violet-700' : 'text-rose-600'}">${formatVND(profit)}</td>
            </tr>
        `;
    }).join('');

    const sumProfit = sumRev - sumCost;
    tfoot.innerHTML = `
        <tr>
            <td colspan="2" class="px-4 py-3 text-right uppercase text-[11px]">Tổng cộng báo cáo đơn hàng:</td>
            <td class="px-4 py-3 text-center">${sumSold}</td>
            <td class="px-4 py-3 text-right text-emerald-700">${formatVND(sumRev)}</td>
            <td class="px-4 py-3 text-right text-amber-700">${formatVND(sumCost)}</td>
            <td class="px-4 py-3 text-right text-violet-700">${formatVND(sumProfit)}</td>
        </tr>
    `;
}

async function executeCreateReportsFlow() {
    if (!requireToken()) return;
    if (!state.selectedOrder || state.reportDraftItems.length === 0) {
        showToast('Chưa có dữ liệu đơn hàng để tạo báo cáo.', 'warning');
        return;
    }

    if (state.selectedOrder.status === 'cancelled') {
        showToast('Không thể lập báo cáo cho đơn hàng đã hủy (cancelled).', 'error');
        return;
    }

    const itemsPayload = state.reportDraftItems.map((it) => ({
        product_id: it.product_id,
        total_sold: it.total_sold,
        revenue: it.revenue,
        cost: it.cost,
    }));

    // 4a. POST :8003/reports/orders (auto_create_product_reports = false để Bước 4b tự gọi POST /reports/products không bị trùng)
    const orderRepRes = await apiCall('Bước 4a: Tạo báo cáo đơn hàng', 'POST', `${SERVICES.report}/reports/orders`, {
        order_id: state.selectedOrder.id,
        auto_create_product_reports: false,
        items: itemsPayload,
    });

    if (!orderRepRes.ok || !orderRepRes.data?.data?.id) {
        showToast(orderRepRes.data?.message || 'Lỗi tạo báo cáo đơn hàng (POST /reports/orders).', 'error');
        return;
    }

    const orderReportId = orderRepRes.data.data.id;

    // 4b. POST :8003/reports/products
    const prodRepRes = await apiCall('Bước 4b: Tạo báo cáo sản phẩm', 'POST', `${SERVICES.report}/reports/products`, {
        order_report_id: orderReportId,
        items: itemsPayload,
    });

    if (!prodRepRes.ok) {
        showToast(prodRepRes.data?.message || 'Lỗi tạo báo cáo sản phẩm (POST /reports/products).', 'error');
        return;
    }

    markStepCompleted(4);
    document.getElementById('step4-status-msg').innerHTML =
        `<span class="text-emerald-700 font-bold"><i class="fa-solid fa-circle-check mr-1"></i> Đã tạo Báo cáo Đơn hàng #${orderReportId} và ${itemsPayload.length} Báo cáo Sản phẩm thành công!</span>`;
    showToast(`Tạo báo cáo thành công (Order Report #${orderReportId})!`, 'success');
}

// ----------------------------------------------------------------------------
// STEP 5: Statistics Dashboard (GET :8003/reports/orders, /orders/:id, /products, /products/:id)
// ----------------------------------------------------------------------------
async function loadStatistics() {
    if (!requireToken()) return;

    const [orderRepRes, prodRepRes] = await Promise.all([
        apiCall('Bước 5: DS Báo cáo đơn hàng', 'GET', `${SERVICES.report}/reports/orders`),
        apiCall('Bước 5: DS Báo cáo sản phẩm', 'GET', `${SERVICES.report}/reports/products`),
    ]);

    if (orderRepRes.ok && Array.isArray(orderRepRes.data?.data)) {
        state.orderReports = orderRepRes.data.data;
    }
    if (prodRepRes.ok && Array.isArray(prodRepRes.data?.data)) {
        state.productReports = prodRepRes.data.data;
    }

    markStepCompleted(5);
    renderStatisticsUI();
}

function renderStatisticsUI() {
    const totalRevenue = state.orderReports.reduce((s, r) => s + Number(r.total_revenue || 0), 0);
    const totalCost = state.orderReports.reduce((s, r) => s + Number(r.total_cost || 0), 0);
    const totalProfit = state.orderReports.reduce((s, r) => s + Number(r.total_profit || 0), 0);
    const totalSold = state.productReports.reduce((s, r) => s + Number(r.total_sold || 0), 0);
    const margin = totalRevenue > 0 ? ((totalProfit / totalRevenue) * 100).toFixed(1) : '0.0';

    document.getElementById('kpi-order-reports').textContent = state.orderReports.length;
    document.getElementById('kpi-total-sold').textContent = totalSold;
    document.getElementById('kpi-total-revenue').textContent = formatVND(totalRevenue);
    document.getElementById('kpi-total-cost').textContent = formatVND(totalCost);
    document.getElementById('kpi-total-profit').textContent = formatVND(totalProfit);
    document.getElementById('kpi-profit-margin').textContent = `Biên LN: ${margin}%`;

    // Order Reports table
    document.getElementById('order-reports-total').textContent = `${state.orderReports.length} bản ghi`;
    const orBody = document.getElementById('order-reports-tbody');
    orBody.innerHTML = state.orderReports.length === 0
        ? `<tr><td colspan="5" class="text-center py-6 text-slate-400">Chưa có báo cáo đơn hàng nào.</td></tr>`
        : state.orderReports.map((r) => `
            <tr class="hover:bg-slate-50">
                <td class="px-3 py-2 font-mono font-bold">#${r.id}</td>
                <td class="px-3 py-2 font-mono text-indigo-700">Đơn #${r.order_id}</td>
                <td class="px-3 py-2 text-right font-semibold text-emerald-700">${formatVND(r.total_revenue)}</td>
                <td class="px-3 py-2 text-right font-bold text-violet-700">${formatVND(r.total_profit)}</td>
                <td class="px-3 py-2 text-right">
                    <button onclick="viewOrderReportDetail(${r.id})" class="px-2 py-1 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 rounded font-semibold text-[11px]">
                        Chi tiết
                    </button>
                </td>
            </tr>
        `).join('');

    // Product Reports table
    document.getElementById('product-reports-total').textContent = `${state.productReports.length} bản ghi`;
    const prBody = document.getElementById('product-reports-tbody');
    prBody.innerHTML = state.productReports.length === 0
        ? `<tr><td colspan="5" class="text-center py-6 text-slate-400">Chưa có báo cáo sản phẩm nào.</td></tr>`
        : state.productReports.map((r) => `
            <tr class="hover:bg-slate-50">
                <td class="px-3 py-2 font-mono font-bold">#${r.id}</td>
                <td class="px-3 py-2 font-mono text-sky-700">SP #${r.product_id}</td>
                <td class="px-3 py-2 text-center font-bold">${r.total_sold}</td>
                <td class="px-3 py-2 text-right font-semibold text-emerald-700">${formatVND(r.revenue)}</td>
                <td class="px-3 py-2 text-right">
                    <button onclick="viewProductReportDetail(${r.id})" class="px-2 py-1 bg-sky-50 hover:bg-sky-100 text-sky-700 rounded font-semibold text-[11px]">
                        Chi tiết
                    </button>
                </td>
            </tr>
        `).join('');

    renderRevenueChart();
}

function renderRevenueChart() {
    const ctx = document.getElementById('revenueChart');
    if (!ctx) return;

    if (state.chartInstance) {
        state.chartInstance.destroy();
    }

    const recent = [...state.orderReports].slice(0, 8).reverse();
    const labels = recent.map((r) => `BC #${r.id} (Đơn #${r.order_id})`);

    state.chartInstance = new Chart(ctx, {
        type: 'bar',
        data: {
            labels,
            datasets: [
                {
                    label: 'Doanh thu (VNĐ)',
                    data: recent.map((r) => Number(r.total_revenue || 0)),
                    backgroundColor: 'rgba(16, 185, 129, 0.8)',
                    borderRadius: 6,
                },
                {
                    label: 'Chi phí (VNĐ)',
                    data: recent.map((r) => Number(r.total_cost || 0)),
                    backgroundColor: 'rgba(245, 158, 11, 0.8)',
                    borderRadius: 6,
                },
                {
                    label: 'Lợi nhuận (VNĐ)',
                    data: recent.map((r) => Number(r.total_profit || 0)),
                    backgroundColor: 'rgba(124, 58, 237, 0.85)',
                    borderRadius: 6,
                },
            ],
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: { position: 'bottom' },
            },
            scales: {
                y: {
                    beginAtZero: true,
                    ticks: {
                        callback: (val) => `${(val / 1000000).toFixed(1)}tr`,
                    },
                },
            },
        },
    });
}

async function viewOrderReportDetail(id) {
    if (!requireToken()) return;
    const url = `${SERVICES.report}/reports/orders/${id}`;
    const res = await apiCall(`Bước 5: Chi tiết BC đơn #${id}`, 'GET', url);
    if (!res.ok || !res.data?.data) {
        showToast('Không thể lấy chi tiết báo cáo đơn hàng.', 'error');
        return;
    }

    const r = res.data.data;
    const subRows = (r.product_reports || []).map((p) => `
        <tr class="border-t border-slate-100">
            <td class="py-1.5 font-mono">SP #${p.product_id}</td>
            <td class="py-1.5 text-center">${p.total_sold}</td>
            <td class="py-1.5 text-right">${formatVND(p.revenue)}</td>
            <td class="py-1.5 text-right text-amber-700">${formatVND(p.cost)}</td>
            <td class="py-1.5 text-right font-bold text-violet-700">${formatVND(p.profit)}</td>
        </tr>
    `).join('');

    openDetailModal(
        `Chi tiết Báo cáo Đơn hàng #${r.id}`,
        `GET ${url}`,
        `
            <div class="grid grid-cols-2 gap-3 text-xs">
                <div class="p-3 bg-slate-50 rounded-xl"><strong>Mã báo cáo:</strong> #${r.id}</div>
                <div class="p-3 bg-slate-50 rounded-xl"><strong>Mã đơn hàng:</strong> #${r.order_id}</div>
                <div class="p-3 bg-emerald-50 rounded-xl text-emerald-800"><strong>Tổng doanh thu:</strong> ${formatVND(r.total_revenue)}</div>
                <div class="p-3 bg-amber-50 rounded-xl text-amber-800"><strong>Tổng chi phí:</strong> ${formatVND(r.total_cost)}</div>
                <div class="p-3 bg-violet-50 rounded-xl text-violet-800 col-span-2"><strong>Tổng lợi nhuận:</strong> ${formatVND(r.total_profit)}</div>
            </div>
            ${subRows ? `
                <div>
                    <div class="text-xs font-bold text-slate-700 mb-1.5">Báo cáo sản phẩm liên kết:</div>
                    <table class="w-full text-xs">
                        <thead class="text-slate-500 text-[11px] uppercase">
                            <tr><th class="text-left">SP</th><th>SL</th><th class="text-right">Doanh thu</th><th class="text-right">Chi phí</th><th class="text-right">Lợi nhuận</th></tr>
                        </thead>
                        <tbody>${subRows}</tbody>
                    </table>
                </div>
            ` : ''}
        `
    );
}

async function viewProductReportDetail(id) {
    if (!requireToken()) return;
    const url = `${SERVICES.report}/reports/products/${id}`;
    const res = await apiCall(`Bước 5: Chi tiết BC SP #${id}`, 'GET', url);
    if (!res.ok || !res.data?.data) {
        showToast('Không thể lấy chi tiết báo cáo sản phẩm.', 'error');
        return;
    }

    const r = res.data.data;
    openDetailModal(
        `Chi tiết Báo cáo Sản phẩm #${r.id}`,
        `GET ${url}`,
        `
            <div class="grid grid-cols-2 gap-3 text-xs">
                <div class="p-3 bg-slate-50 rounded-xl"><strong>Mã báo cáo:</strong> #${r.id}</div>
                <div class="p-3 bg-slate-50 rounded-xl"><strong>Mã sản phẩm:</strong> #${r.product_id}</div>
                <div class="p-3 bg-slate-50 rounded-xl"><strong>Order Report ID:</strong> ${r.order_report_id ?? 'Độc lập'}</div>
                <div class="p-3 bg-sky-50 rounded-xl text-sky-800"><strong>Số lượng đã bán:</strong> ${r.total_sold}</div>
                <div class="p-3 bg-emerald-50 rounded-xl text-emerald-800"><strong>Doanh thu:</strong> ${formatVND(r.revenue)}</div>
                <div class="p-3 bg-amber-50 rounded-xl text-amber-800"><strong>Chi phí (giá gốc):</strong> ${formatVND(r.cost)}</div>
                <div class="p-3 bg-violet-50 rounded-xl text-violet-800 col-span-2"><strong>Lợi nhuận:</strong> ${formatVND(r.profit)}</div>
            </div>
        `
    );
}

function openDetailModal(title, endpoint, htmlBody) {
    document.getElementById('detail-modal-title').textContent = title;
    document.getElementById('detail-modal-endpoint').textContent = endpoint;
    document.getElementById('detail-modal-body').innerHTML = htmlBody;
    const modal = document.getElementById('detail-modal');
    modal.classList.remove('hidden');
    modal.classList.add('flex');
}

function closeDetailModal() {
    const modal = document.getElementById('detail-modal');
    modal.classList.add('hidden');
    modal.classList.remove('flex');
}

// ----------------------------------------------------------------------------
// Bootstrap on Page Load
// ----------------------------------------------------------------------------
document.addEventListener('DOMContentLoaded', async () => {
    updateAuthUI();
    renderCart();
    await checkAllServices();
    if (state.token) {
        await loadProducts();
    }
});
