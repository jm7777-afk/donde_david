let toonProducts = [];
let toonCategories = [];
let toonPromos = [];
let toonCart = [];
let guiaItems = [];
let currentGuiaIndex = 0;
let activeCategoryFilter = null;
let currentSelectedModalProduct = null;
let editingCartIndex = null;
let tasaCambioBs = null;
let checkoutTaxRate = 16;
let checkoutDeliveryFee = 5;
let checkoutPackageFee = 3;
let pagoMovilConfig = {};
let googleMapsApiKey = "";
let currentDetectedMesa = null;
let isTableQrSession = false;
let lastUserOrderItems = [];
let lastUserOrderId = null;
let personalizedProducts = [];
let currentPendingOrderId = null;
let currentTrackingToken = null;
let trackedInvoiceRenderKey = "";
let trackingRefreshTimer = null;
let cachedTrackingProgress = null;
let isSubmittingClientOrder = false;
let clientProgressStorageError = false;
let clientLoginReturnFocus = null;
const CLIENT_PROGRESS_STORAGE_KEY = "dd-client-progress-v1";
const CLIENT_SCREEN_IDS = new Set([
  "screen-home",
  "screen-splash",
  "screen-categorias",
  "screen-menu",
  "screen-carrito",
  "screen-checkout-delivery",
  "screen-checkout-summary",
  "screen-checkout",
  "screen-tracking",
  "screen-historial",
  "screen-perfil"
]);
const CLIENT_LUCIDE_ICONS = new Set([
  "arrow-left", "arrow-right", "banknote", "bell", "bike", "camera",
  "check", "circle-alert", "circle-check", "circle-help", "circle-x", "clock-3", "download",
  "clipboard-list", "credit-card", "film", "flame", "gift", "globe",
  "hand", "heart", "home", "images", "key", "lightbulb", "lock",
  "id-card", "log-out", "map", "map-pin", "minus", "package", "party-popper", "pen-line", "save",
  "plus", "qr-code", "radio", "receipt", "refresh-cw", "rocket",
  "search", "shopping-bag", "shopping-cart", "smartphone", "sparkles",
  "star", "ticket", "trophy", "utensils", "user", "video", "wrench", "zap", "receipt-text"
]);
let clientIconRenderPending = false;

function clientIcon(name, className = "") {
  if (!CLIENT_LUCIDE_ICONS.has(name)) {
    throw new Error(`Icono Lucide no permitido en Cliente: ${name}`);
  }
  return `<i data-lucide="${name}" class="client-icon ${className}" aria-hidden="true"></i>`;
}

function showClientToast(message, ...options) {
  const cleanMessage = String(message)
    .replace(/^[\u{1F300}-\u{1FAFF}\u2600-\u27BF\uFE0F\u200D]+\s*/u, "")
    .replace(/\s+[\u{1F300}-\u{1FAFF}\u2600-\u27BF\uFE0F\u200D]+$/u, "");
  showToast(cleanMessage, ...options);
}

function setClientIconLabel(element, name, label) {
  if (!element) return;
  if (!CLIENT_LUCIDE_ICONS.has(name)) {
    throw new Error(`Icono Lucide no permitido en Cliente: ${name}`);
  }
  const icon = document.createElement("i");
  icon.dataset.lucide = name;
  icon.className = "client-icon";
  icon.setAttribute("aria-hidden", "true");
  const text = document.createElement("span");
  text.textContent = label;
  element.replaceChildren(icon, text);
  scheduleClientIconRender();
}

function renderClientHeaderIcons() {
  if (!window.location.pathname.includes("/cliente/")) return;
  const nameBadge = document.getElementById("header-table-badge");
  if (nameBadge && !nameBadge.querySelector("svg[data-lucide]")) {
    const rawLabel = nameBadge.textContent.trim();
    const prefix = rawLabel.match(/^(\u{1F464}|\u{1F511})\s*/u);
    if (prefix) {
      setClientIconLabel(nameBadge, prefix[1] === "\u{1F511}" ? "key" : "user", rawLabel.slice(prefix[0].length));
    }
  }
  const mesaButton = document.getElementById("header-client-mesa-camera-btn");
  if (mesaButton && !mesaButton.querySelector("svg[data-lucide]")) {
    const rawLabel = mesaButton.textContent.trim();
    const prefix = rawLabel.match(/^(\u{1F37D}\uFE0F?|\u{1F4F7})\s*/u);
    if (prefix) {
      setClientIconLabel(mesaButton, prefix[1].startsWith("\u{1F37D}") ? "utensils" : "camera", rawLabel.slice(prefix[0].length));
    }
  }
  const rateBadge = document.querySelector("#app-header .bcv-rate-badge");
  const rateText = rateBadge && Array.from(rateBadge.childNodes).find(node =>
    node.nodeType === Node.TEXT_NODE && /^\s*\u{1F4B5}/u.test(node.textContent)
  );
  if (rateBadge && rateText) {
    rateText.textContent = rateText.textContent.replace(/^\s*\u{1F4B5}\s*/u, "");
    const icon = document.createElement("i");
    icon.dataset.lucide = "banknote";
    icon.className = "client-icon";
    icon.setAttribute("aria-hidden", "true");
    rateBadge.insertBefore(icon, document.getElementById("hdr-bcv-rate"));
    scheduleClientIconRender();
  }
}

function scheduleClientIconRender() {
  if (clientIconRenderPending) return;
  clientIconRenderPending = true;
  requestAnimationFrame(() => {
    clientIconRenderPending = false;
    if (!window.lucide || typeof window.lucide.createIcons !== "function") {
      console.error("No se pudo cargar Lucide; los iconos de Cliente no se renderizaron.");
      return;
    }
    window.lucide.createIcons();
  });
}

const clientIconObserver = new MutationObserver(records => {
  const addedIcons = records.some(record => Array.from(record.addedNodes).some(node =>
    node.nodeType === Node.ELEMENT_NODE
      && (node.matches("i[data-lucide]") || node.querySelector("i[data-lucide]"))
  ));
  const headerChanged = records.some(record => {
    const target = record.target.nodeType === Node.ELEMENT_NODE
      ? record.target
      : record.target.parentElement;
    return Boolean(target && target.closest("#app-header"));
  });
  if (headerChanged) renderClientHeaderIcons();
  if (addedIcons) scheduleClientIconRender();
});

function getClientNetworkStatusElement() {
  return document.getElementById("client-network-status");
}

function updateClientNetworkStatus(isOnline = navigator.onLine) {
  const status = getClientNetworkStatusElement();
  if (!status) return;
  status.hidden = Boolean(isOnline && !clientProgressStorageError);
  if (!status.hidden) {
    const positionBelowHeader = () => {
      const header = document.querySelector("#app-header .universal-header");
      status.style.top = `${header?.getBoundingClientRect().bottom || 0}px`;
    };
    positionBelowHeader();
    requestAnimationFrame(positionBelowHeader);
  }
  if (!isOnline) {
    status.dataset.state = "offline";
    status.textContent = "Sin conexión. Tu carrito y formulario están guardados en este dispositivo; enviar o actualizar pedidos requiere internet.";
  } else if (clientProgressStorageError) {
    status.dataset.state = "offline";
    status.textContent = "No se pudo guardar el progreso en este dispositivo. Mantén esta página abierta para no perder el borrador.";
  }
}

function markClientNetworkFailure(error) {
  if (!navigator.onLine || error instanceof TypeError) updateClientNetworkStatus(false);
}

function getLegacyTrackingValue(key) {
  try {
    return sessionStorage.getItem(key);
  } catch (error) {
    console.warn("No se pudo leer el seguimiento de la sesión anterior.", error);
    return null;
  }
}

function setLegacyTrackingValue(key, value) {
  try {
    sessionStorage.setItem(key, value);
  } catch (error) {
    console.warn("No se pudo guardar el seguimiento temporal del pedido.", error);
  }
}

function removeLegacyTrackingValue(key) {
  try {
    sessionStorage.removeItem(key);
  } catch (error) {
    console.warn("No se pudo limpiar el seguimiento temporal del pedido.", error);
  }
}

function normalizeStoredCartItem(item) {
  const productId = Number(item?.producto_id);
  const quantity = Number(item?.cantidad);
  const unitPrice = Number(item?.precio_unitario);
  const name = typeof item?.nombre === "string" ? item.nombre.trim().slice(0, 160) : "";
  if (!Number.isInteger(productId) || productId <= 0
    || !Number.isInteger(quantity) || quantity <= 0 || quantity > 99
    || !Number.isFinite(unitPrice) || unitPrice < 0
    || !name) return null;

  const safeStringList = value => Array.isArray(value)
    ? value.filter(entry => typeof entry === "string").slice(0, 30).map(entry => entry.slice(0, 200))
    : [];
  return {
    producto_id: productId,
    nombre: name,
    precio_unitario: unitPrice,
    cantidad: quantity,
    subtotal: unitPrice * quantity,
    imagen_url: typeof item.imagen_url === "string" && /^(https:\/\/|\/static\/|\/api\/v1\/cliente\/media\/)/i.test(item.imagen_url)
      ? item.imagen_url.slice(0, 500)
      : "",
    puntos_fidelidad: Math.max(0, Number(item.puntos_fidelidad) || 0),
    opciones: safeStringList(item.opciones),
    extras: safeStringList(item.extras),
    tiempo_preparacion: Math.max(0, Number(item.tiempo_preparacion) || 15),
    ...(Number.isInteger(Number(item.promo_id)) && Number(item.promo_id) > 0
      ? { promo_id: Number(item.promo_id) }
      : {}),
    ...(Number.isInteger(Number(item.promo_bundle_seq)) && Number(item.promo_bundle_seq) > 0
      ? { promo_bundle_seq: Number(item.promo_bundle_seq) }
      : {}),
    ...(item.promo_tipo === "combo" ? { promo_tipo: "combo" } : {}),
    ...(typeof item.promo_titulo === "string" ? { promo_titulo: item.promo_titulo.slice(0, 150) } : {})
  };
}

function readClientProgress() {
  try {
    const raw = localStorage.getItem(CLIENT_PROGRESS_STORAGE_KEY);
    if (!raw) return null;
    const saved = JSON.parse(raw);
    return saved?.version === 1 ? saved : null;
  } catch (error) {
    clientProgressStorageError = true;
    updateClientNetworkStatus();
    console.warn("No se pudo recuperar el progreso local del cliente.", error);
    return null;
  }
}

function persistClientProgress() {
  try {
    const activeScreen = document.querySelector(".screen.active")?.id;
    const currentGPS = typeof currentCustomerGPS !== "undefined" ? currentCustomerGPS : null;
    localStorage.setItem(CLIENT_PROGRESS_STORAGE_KEY, JSON.stringify({
      version: 1,
      screen: CLIENT_SCREEN_IDS.has(activeScreen) ? activeScreen : "screen-home",
      cart: toonCart.slice(0, 80),
      checkout: {
        type: document.getElementById("checkout-type")?.value || "delivery",
        payment: document.getElementById("checkout-payment")?.value || "Efectivo",
        currency: document.getElementById("checkout-currency")?.value || "USD",
        reference: document.getElementById("checkout-payment-reference")?.value || "",
        deliveryName: document.getElementById("deliv-nombre")?.value || "",
        deliveryPhone: document.getElementById("deliv-telefono")?.value || "",
        deliveryAddress: document.getElementById("deliv-direccion")?.value || "",
        paymentMode: document.querySelector('input[name="modo_pago"]:checked')?.value || "PAGAR_ANTES",
        deliveryCoordinates: currentGPS
          && Number.isFinite(Number(currentGPS.lat))
          && Number.isFinite(Number(currentGPS.lng))
          ? { lat: Number(currentGPS.lat), lng: Number(currentGPS.lng) }
          : null
      },
      tracking: {
        orderId: currentPendingOrderId,
        token: currentTrackingToken,
        progress: cachedTrackingProgress
      }
    }));
  } catch (error) {
    clientProgressStorageError = true;
    updateClientNetworkStatus();
    console.warn("No se pudo guardar el progreso local del cliente.", error);
  }
}

let clientProgressPersistTimer = null;

function scheduleClientProgressPersistence(immediate = false) {
  if (clientProgressPersistTimer) {
    clearTimeout(clientProgressPersistTimer);
    clientProgressPersistTimer = null;
  }
  if (immediate) {
    persistClientProgress();
    return;
  }
  clientProgressPersistTimer = setTimeout(() => {
    clientProgressPersistTimer = null;
    persistClientProgress();
  }, 180);
}

window.addEventListener("pagehide", () => scheduleClientProgressPersistence(true));

function restoreClientProgress() {
  const saved = readClientProgress() || {};

  toonCart = Array.isArray(saved.cart)
    ? saved.cart.slice(0, 80).map(normalizeStoredCartItem).filter(Boolean)
    : [];

  const checkout = saved.checkout || {};
  const fields = {
    "checkout-type": ["delivery", "llevar", "mesa"].includes(checkout.type) ? checkout.type : "delivery",
    "checkout-payment": ["Pago Móvil", "Efectivo", "Punto de Venta"].includes(checkout.payment) ? checkout.payment : "Efectivo",
    "checkout-currency": ["USD", "VES"].includes(checkout.currency) ? checkout.currency : "USD",
    "checkout-payment-reference": typeof checkout.reference === "string" ? checkout.reference.replace(/\D/g, "").slice(0, 4) : "",
    "deliv-nombre": typeof checkout.deliveryName === "string" ? checkout.deliveryName.slice(0, 160) : "",
    "deliv-telefono": typeof checkout.deliveryPhone === "string" ? checkout.deliveryPhone.slice(0, 40) : "",
    "deliv-direccion": typeof checkout.deliveryAddress === "string" ? checkout.deliveryAddress.slice(0, 500) : ""
  };
  Object.entries(fields).forEach(([id, value]) => {
    const field = document.getElementById(id);
    if (field) field.value = value;
  });

  if (["PAGAR_ANTES", "PAGAR_DESPUES"].includes(checkout.paymentMode)) {
    selectedMesaPaymentMode = checkout.paymentMode;
    const modeInput = document.querySelector(`input[name="modo_pago"][value="${selectedMesaPaymentMode}"]`);
    if (modeInput) modeInput.checked = true;
  }
  if (checkout.deliveryCoordinates
    && Number.isFinite(Number(checkout.deliveryCoordinates.lat))
    && Number.isFinite(Number(checkout.deliveryCoordinates.lng))) {
    currentCustomerGPS = {
      lat: Number(checkout.deliveryCoordinates.lat),
      lng: Number(checkout.deliveryCoordinates.lng)
    };
  }

  const tracking = saved.tracking || {};
  const orderId = Number(tracking.orderId || getLegacyTrackingValue("dd-tracking-order-id"));
  currentPendingOrderId = Number.isInteger(orderId) && orderId > 0 ? orderId : null;
  currentTrackingToken = typeof tracking.token === "string" && tracking.token
    ? tracking.token
    : getLegacyTrackingValue("dd-tracking-token");
  cachedTrackingProgress = tracking.progress && Number(tracking.progress.orderId) === currentPendingOrderId
    ? tracking.progress
    : null;

  return CLIENT_SCREEN_IDS.has(saved.screen) ? saved.screen : null;
}

function renderCachedTrackingProgress() {
  if (!cachedTrackingProgress || !currentPendingOrderId) return;
  const orderNumber = document.getElementById("track-order-num");
  const status = document.getElementById("track-order-status");
  const info = document.getElementById("track-order-info");
  const progress = document.getElementById("track-order-progress");
  if (orderNumber) orderNumber.textContent = `PEDIDO #${currentPendingOrderId}`;
  if (status) status.textContent = cachedTrackingProgress.status || "Último estado confirmado";
  if (info) {
    const updatedAt = new Date(cachedTrackingProgress.updatedAt);
    const timestamp = Number.isNaN(updatedAt.getTime()) ? "" : ` (${updatedAt.toLocaleString("es-VE")})`;
    info.textContent = `Mostrando el último progreso confirmado${timestamp}. Conéctate a internet para consultar cambios recientes.`;
  }
  if (cachedTrackingProgress.paymentStatus) {
    updateAsyncPaymentStatus(
      cachedTrackingProgress.paymentStatus,
      cachedTrackingProgress.paymentMethod,
      cachedTrackingProgress.paymentMode
    );
  }
  if (progress && Array.isArray(cachedTrackingProgress.steps)) {
    const currentIndex = Number(cachedTrackingProgress.currentIndex);
    progress.innerHTML = `<strong>Último seguimiento confirmado</strong><ol class="client-tracking-steps">${cachedTrackingProgress.steps.map((step, index) => `
      <li class="client-tracking-step ${index <= currentIndex ? "is-complete" : ""}">${escapeClientHtml(step)}</li>
    `).join("")}</ol>`;
  }
}

function escapeClientHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, char => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  })[char]);
}

function getSafePromoMediaUrl(value) {
  const url = String(value || "").trim();
  return /^(https:\/\/|\/static\/|\/api\/v1\/cliente\/media\/)/i.test(url) && !url.startsWith("//")
    ? url
    : "/static/img/logo.png";
}

function _isClientVideoUrl(url, explicitType = "") {
  if (String(explicitType || "").toLowerCase() === "video") return true;
  return /(\.(mp4|webm|mov|m4v)|[?&]tipo=video)(?:$|[?&#])/i.test(String(url || "").trim());
}

function _getProductCardThumb(product) {
  const gallery = _getProductGalleryItems(product);
  return gallery.find(item => item.tipo === "imagen") || gallery[0] || { tipo: "imagen", url: "/static/img/logo.png" };
}

function getDeclaredAllergens(product) {
  if (!product?.alergenos) return [];
  return String(product.alergenos).split(",").map(item => item.trim()).filter(Boolean);
}
let adminConfiguredMesas = [];
let activePromoGroup = null;
let promoGroupQuantities = {};
let promoNotifAnnounced = false;

const CLIENT_EYE_OPEN_SVG = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"></path><circle cx="12" cy="12" r="3"></circle></svg>';
const CLIENT_EYE_CLOSED_SVG = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24"></path><line x1="1" y1="1" x2="23" y2="23"></line></svg>';

function toggleClientPasswordVisibility(inputId = "login-pass-input", btnId = "toggle-client-pass") {
  const input = document.getElementById(inputId);
  const btn = document.getElementById(btnId);
  if (!input || !btn) return;
  const isPass = input.type === "password";
  input.type = isPass ? "text" : "password";
  btn.innerHTML = isPass ? CLIENT_EYE_CLOSED_SVG : CLIENT_EYE_OPEN_SVG;
  btn.setAttribute("aria-pressed", String(isPass));
}

function isAdminConfiguredTable(mesaNum) {
  const parsed = Number(mesaNum);
  if (!Number.isInteger(parsed) || parsed <= 0) return false;
  if (!Array.isArray(adminConfiguredMesas) || adminConfiguredMesas.length === 0) return true;
  return adminConfiguredMesas.some(m => Number(m.numero_mesa) === parsed);
}

function getTableOrderIssue(mesaNum) {
  if (!isAdminConfiguredTable(mesaNum)) return "no está registrada por el restaurante.";
  const table = adminConfiguredMesas.find(m => Number(m.numero_mesa) === Number(mesaNum));
  if (["PENDIENTE_LIMPIEZA", "EN_LIMPIEZA"].includes(String(table?.estado || "").toUpperCase())) {
    return "está en limpieza y no admite pedidos por ahora.";
  }
  return "";
}

function isOrderableTable(mesaNum) {
  return !getTableOrderIssue(mesaNum);
}

function applyQrMesaSession(mesaVal) {
  const cleanMesa = String(mesaVal || "").trim();
  if (!/^[1-9]\d*$/.test(cleanMesa)) return;
  currentDetectedMesa = cleanMesa;
  isTableQrSession = true;
  window.clientQrSessionActive = true;
  selectedMesaPaymentMode = "PAGAR_ANTES";
  const payBeforeOption = document.querySelector('input[name="modo_pago"][value="PAGAR_ANTES"]');
  if (payBeforeOption) payBeforeOption.checked = true;
  selectedModality = "mesa";
  try {
    localStorage.setItem("dd-current-mesa", cleanMesa);
    localStorage.setItem("dd-is-table-qr", "true");
  } catch (e) {}
  const checkoutType = document.getElementById("checkout-type");
  if (checkoutType) checkoutType.value = "mesa";
  updateCheckoutModalityVisibility();
  const tableActions = document.getElementById("table-service-actions");
  if (tableActions) tableActions.style.display = "flex";
  if (document.getElementById("current-table-indicator")) {
    setClientIconLabel(document.getElementById("current-table-indicator"), "utensils", `MESA #${currentDetectedMesa} (CONECTADA)`);
  }
  if (document.getElementById("checkout-mesa-name")) {
    document.getElementById("checkout-mesa-name").innerText = `Mesa #${currentDetectedMesa} (QR validado)`;
  }
  if (document.getElementById("checkout-step4-mesa-label")) {
    document.getElementById("checkout-step4-mesa-label").innerText = `Mesa #${currentDetectedMesa}`;
  }
  if (typeof window.refreshClientHeaderPills === "function") {
    window.refreshClientHeaderPills();
  }
}

async function loadPublicMesas() {
  try {
    const res = await fetch("/api/v1/cliente/mesas");
    if (!res.ok) return;
    const mesas = await res.json();
    adminConfiguredMesas = Array.isArray(mesas) ? mesas : [];
    const statusBox = document.getElementById("qr-scanner-admin-status");
    if (statusBox) {
      statusBox.textContent = adminConfiguredMesas.length
        ? `Mesas habilitadas por administración: ${adminConfiguredMesas.map(m => `#${m.numero_mesa}`).join(", ")}`
        : "No hay mesas registradas por el administrador todavía.";
    }
    const tableIssue = currentDetectedMesa && adminConfiguredMesas.length > 0
      ? getTableOrderIssue(currentDetectedMesa)
      : "";
    if (tableIssue) {
      const invalidNum = currentDetectedMesa;
      currentDetectedMesa = null;
      isTableQrSession = false;
      try {
        localStorage.removeItem("dd-current-mesa");
        localStorage.removeItem("dd-is-table-qr");
      } catch (e) {}
      if (document.getElementById("checkout-mesa-name")) {
        document.getElementById("checkout-mesa-name").innerText = "Escanea el QR de tu mesa";
      }
      if (typeof window.refreshClientHeaderPills === "function") {
        window.refreshClientHeaderPills();
      }
      showClientToast(`La Mesa #${invalidNum} ${tableIssue}`, "warning");
    }
  } catch (err) {
    console.warn("No se pudo cargar la lista pública de mesas:", err);
  }
}

function loadClientSavedCredentials() {
  try {
    // Limpiar cualquier contraseña heredada almacenada previamente en localStorage
    localStorage.removeItem("donde_david_client_saved_pass");
    const isRem = localStorage.getItem("donde_david_client_remember") === "true";
    const user = localStorage.getItem("donde_david_client_saved_user");
    const userInput = document.getElementById("login-username-input");
    const remCb = document.getElementById("client-remember-credentials");
    if (isRem && user && userInput) {
      userInput.value = user;
      if (remCb) remCb.checked = true;
    }
  } catch (e) {
    console.warn("No se pudo cargar el usuario recordado de cliente", e);
  }
}

function openClientLoginModal() {
  const el = document.getElementById("client-login-modal");
  if (!el) return;
  el.hidden = false;
  el.classList.add("open");
  el.inert = false;
  const activeElement = document.activeElement;
  const activeModal = activeElement instanceof Element ? activeElement.closest(".product-modal-backdrop") : null;
  if (
    activeElement instanceof HTMLElement
    && !el.contains(activeElement)
    && (!activeModal || activeModal.classList.contains("open"))
  ) {
    clientLoginReturnFocus = activeElement;
  }
  el.setAttribute("aria-hidden", "false");
  loadClientSavedCredentials();
  requestAnimationFrame(() => document.getElementById("login-username-input")?.focus());
}

function closeClientLoginModal(restoreFocus = true) {
  const el = document.getElementById("client-login-modal");
  if (!el) return;
  el.classList.remove("open");
  el.hidden = true;
  el.setAttribute("aria-hidden", "true");
  el.inert = true;
  if (restoreFocus && clientLoginReturnFocus?.isConnected) clientLoginReturnFocus.focus();
}

function openModal(id) {
  if (id === "client-login-modal") {
    openClientLoginModal();
    return;
  }
  const el = document.getElementById(id);
  if (el) {
    el.hidden = false;
    el.classList.add("open");
  }
}

function closeModal(id, restoreFocus = true) {
  if (id === "client-login-modal") {
    closeClientLoginModal(restoreFocus);
    return;
  }
  const el = document.getElementById(id);
  if (!el) return;
  el.classList.remove("open");
  el.hidden = true;
  if (id === "client-login-modal") {
    el.setAttribute("aria-hidden", "true");
    el.inert = true;
    if (restoreFocus && clientLoginReturnFocus?.isConnected) clientLoginReturnFocus.focus();
  }
}

document.addEventListener("keydown", event => {
  const modal = document.getElementById("client-login-modal");
  if (!modal?.classList.contains("open")) return;

  if (event.key === "Escape") {
    event.preventDefault();
    closeModal("client-login-modal");
    return;
  }
  if (event.key !== "Tab") return;

  const focusable = Array.from(modal.querySelectorAll(
    'button:not([disabled]), input:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])'
  )).filter(element => element.getClientRects().length > 0);
  if (!focusable.length) return;

  const first = focusable[0];
  const last = focusable[focusable.length - 1];
  if (event.shiftKey && (document.activeElement === first || !modal.contains(document.activeElement))) {
    event.preventDefault();
    last.focus();
  } else if (!event.shiftKey && (document.activeElement === last || !modal.contains(document.activeElement))) {
    event.preventDefault();
    first.focus();
  }
});

document.addEventListener("DOMContentLoaded", () => {
  const savedScreen = restoreClientProgress();
  const urlParams = new URLSearchParams(window.location.search);
  const mesaParam = urlParams.get("mesa");
  const modoParam = urlParams.get("modo");
  const qrParam = urlParams.get("qr");
  const hasValidMesaQr = Boolean(mesaParam && /^[1-9]\d*$/.test(mesaParam));
  if (urlParams.get("login") === "1") {
    setTimeout(() => openModal("client-login-modal"), 0);
  }
  const requestedScreen = hasValidMesaQr
    ? "screen-home"
    : window.location.hash === "#screen-perfil" ? "screen-perfil" : savedScreen;
  const catParam = Number(urlParams.get("cat"));
  const promoParam = Number(urlParams.get("promo"));
  const productParam = Number(urlParams.get("producto"));
  if (hasValidMesaQr) {
    applyQrMesaSession(mesaParam);
    setTimeout(() => {
      showClientToast(`¡Mesa #${currentDetectedMesa} conectada con éxito! Puedes ordenar directamente tus platos.`, "success");
    }, 250);
  } else {
    currentDetectedMesa = null;
    isTableQrSession = false;
    window.clientQrSessionActive = false;
    if (document.getElementById("checkout-mesa-name")) {
      document.getElementById("checkout-mesa-name").innerText = "Escanea el QR de tu mesa";
    }
    if (modoParam === "delivery" || modoParam === "llevar") {
      const checkoutTypeEl = document.getElementById("checkout-type");
      if (checkoutTypeEl) checkoutTypeEl.value = modoParam;
      if (typeof toggleCheckoutFields === "function") toggleCheckoutFields();
    }
    if (qrParam === "1") {
      setTimeout(() => {
        if (typeof openQrScannerModal === "function") openQrScannerModal();
      }, 250);
    }
  }
  if (Number.isInteger(catParam) && catParam > 0) {
    activeCategoryFilter = catParam;
  }
  renderToonCart();
  updateCartNavBadge();
  if (document.getElementById("checkout-type")) toggleCheckoutFields();
  renderCachedTrackingProgress();
  if (requestedScreen) showScreen(requestedScreen);
  updateClientNetworkStatus();

  document.querySelectorAll("#screen-checkout-delivery input, #screen-checkout-delivery textarea, #screen-checkout-delivery select, #screen-checkout input, #screen-checkout textarea, #screen-checkout select")
    .forEach(field => {
      const saveCheckoutProgress = () => {
        scheduleClientProgressPersistence();
      };
      field.addEventListener("input", saveCheckoutProgress);
      field.addEventListener("change", () => scheduleClientProgressPersistence(true));
    });
  document.getElementById("checkout-payment-instructions")?.addEventListener("click", event => {
    const button = event.target.closest("[data-copy-value]");
    if (button) copyCheckoutValue(button.dataset.copyValue, button.dataset.copyLabel || "Dato");
  });
  window.addEventListener("offline", () => updateClientNetworkStatus(false));
  window.addEventListener("pagehide", persistClientProgress);
  window.addEventListener("resize", () => {
    if (!navigator.onLine) updateClientNetworkStatus(false);
  });
  window.addEventListener("online", () => {
    updateClientNetworkStatus(true);
    if (document.getElementById("screen-tracking")?.classList.contains("active")) {
      refreshTrackedOrder();
    }
  });

  // Peticiones paralelas para reducir el tiempo de carga.
  Promise.all([
    loadPublicMesas(),
    loadConfigPublica(),
    loadToonCategories(),
    loadToonProducts(),
    loadGuiaItems(),
    loadPromocionesToon()
  ]).then(() => {
    renderPromoAndComboNotifications(true);
    if (Number.isInteger(promoParam) && promoParam > 0) {
      openPromoGroupModal(promoParam);
    } else if (Number.isInteger(productParam) && productParam > 0) {
      openProductGalleryFromCard(productParam);
    }
    console.log("Carga paralela completada.");
  }).catch(err => {
    console.error("Error en peticiones iniciales:", err);
    markClientNetworkFailure(err);
  });

  new WSClient((event, data) => {
    if (["CAMBIO_ESTADO_PEDIDO", "PAGO_CONFIRMADO", "PAGO_VALIDADO", "DELIVERY_ACTUALIZADO"].includes(event)) {
      if (Number(data.pedido_id) === Number(currentPendingOrderId)) refreshTrackedOrder();
    } else if (event === "PRODUCTOS_ACTUALIZADOS" || event === "NUEVO_PRODUCTO") {
      Promise.all([loadToonProducts(), loadToonCategories()]).then(() => renderPromoAndComboNotifications(false));
      showClientToast("¡Menú actualizado en tiempo real!", "info");
    } else if (event === "PROMOCIONES_ACTUALIZADAS") {
      loadPromocionesToon().then(() => {
        renderPromoAndComboNotifications(true);
        if (data?.titulo && data?.activo !== false) {
          showClientToast(`Promoción activa: ${data.titulo}`, "info");
        }
      });
    } else if (event === "CONFIGURACION_ACTUALIZADA") {
      loadConfigPublica().then(() => renderToonCart());
    }
  });
  updateProfileUI();
  showCreativeClientWelcomeNotification(false);
});

function isCheckoutOrCartScreen(screenId) {
  return [
    "screen-carrito",
    "screen-checkout-delivery",
    "screen-checkout-summary",
    "screen-checkout"
  ].includes(screenId);
}

function syncFloatingCartVisibility(activeScreenId) {
  const floatWidget = document.getElementById("floating-cart-btn");
  if (!floatWidget) return;
  const currentId = activeScreenId || document.querySelector(".screen.active")?.id || "";
  const totalCount = toonCart.reduce((sum, item) => sum + item.cantidad, 0);
  floatWidget.style.display = (totalCount > 0 && !isCheckoutOrCartScreen(currentId)) ? "flex" : "none";
}

function showScreen(screenId) {
  if (screenId === "screen-checkout-summary") screenId = "screen-checkout";
  document.querySelectorAll(".screen").forEach(s => s.classList.remove("active"));
  const target = document.getElementById(screenId);
  if (target) target.classList.add("active");
  if (target) window.scrollTo(0, 0);

  // Resalte activo en la barra inferior (.bottom-bar li a)
  document.querySelectorAll(".bottom-bar li a, .nav-item").forEach(n => n.classList.remove("active"));
  const idMap = {
    'screen-home': 'nav-link-home',
    'screen-categorias': 'nav-link-menu',
    'screen-menu': 'nav-link-menu',
    'screen-carrito': 'nav-link-cart',
    'screen-checkout-delivery': 'nav-link-cart',
    'screen-checkout-summary': 'nav-link-cart',
    'screen-checkout': 'nav-link-cart',
    'screen-historial': 'nav-link-historial',
    'screen-perfil': 'nav-link-perfil'
  };
  const targetLinkId = idMap[screenId];
  if (targetLinkId) {
    const el = document.getElementById(targetLinkId);
    if (el) el.classList.add("active");
  }

  if (screenId === "screen-historial") loadHistorialPedidos();
  if (screenId === "screen-tracking") startTrackingRefresh();
  if (screenId === "screen-perfil") loadLoyaltyPanel();
  syncFloatingCartVisibility(screenId);
  updateCheckoutProgress(screenId);
  scheduleClientProgressPersistence(true);
  if (typeof scheduleClientTour === "function") scheduleClientTour(screenId);
}

async function loadConfigPublica() {
  try {
    const cfg = typeof window.loadSharedPublicRestaurantConfig === "function"
      ? await window.loadSharedPublicRestaurantConfig()
      : await fetch("/api/v1/cliente/configuraciones-publicas")
        .then(res => {
          if (!res.ok) throw new Error("No se pudo cargar la configuración del restaurante.");
          return res.json();
        });
    const rate = Number(cfg.tasa_cambio_bs);
    tasaCambioBs = Number.isFinite(rate) && rate > 0 ? rate : null;
    const ivaActivo = cfg.iva_activo !== "false" && cfg.iva_activo !== false;
    const parsedTax = Number.parseFloat(cfg.impuesto_porcentaje);
    checkoutTaxRate = ivaActivo ? (Number.isFinite(parsedTax) && parsedTax >= 0 ? parsedTax : 16) : 0;
    const cartTaxLabel = document.getElementById("cart-tax-label");
    if (cartTaxLabel) {
      cartTaxLabel.textContent = ivaActivo ? `IVA (${checkoutTaxRate}%)` : "IVA (Exento 0%)";
    }
    const parsedDelivery = Number.parseFloat(cfg.costo_delivery);
    checkoutDeliveryFee = Number.isFinite(parsedDelivery) && parsedDelivery >= 0 ? parsedDelivery : 0;
    const parsedPackage = Number.parseFloat(cfg.costo_empaque);
    checkoutPackageFee = Number.isFinite(parsedPackage) && parsedPackage >= 0 ? parsedPackage : 0;
    pagoMovilConfig = {
      banco: cfg.pago_movil_banco || "",
      telefono: cfg.pago_movil_telefono || "",
      rif: cfg.pago_movil_rif || "",
      titular: cfg.pago_movil_titular || "",
    };
    googleMapsApiKey = typeof cfg.google_maps_api_key === "string" ? cfg.google_maps_api_key.trim() : "";
    const bankInfo = document.getElementById("checkout-payment-bank-details");
    if (bankInfo && pagoMovilConfig.banco && pagoMovilConfig.telefono && pagoMovilConfig.rif && pagoMovilConfig.titular) {
      bankInfo.textContent = `Banco: ${pagoMovilConfig.banco} · Teléfono: ${pagoMovilConfig.telefono} · RIF: ${pagoMovilConfig.rif} · Titular: ${pagoMovilConfig.titular}`;
    }
    const rateInfo = document.getElementById("checkout-rate-info");
    const homeRate = document.getElementById("home-bcv-rate");
    if (homeRate) {
      homeRate.textContent = tasaCambioBs
        ? `Bs. ${tasaCambioBs.toFixed(4)} / USD · ${cfg.tasa_fuente || "origen desconocido"}`
        : "Tasa no disponible";
    }
    if (rateInfo) {
      rateInfo.textContent = tasaCambioBs
        ? `Tasa: Bs. ${tasaCambioBs.toFixed(4)} por USD · ${cfg.tasa_fuente || "origen no identificado"} · ${cfg.tasa_actualizada_at || "fecha no disponible"}${cfg.tasa_respaldo === "true" ? " · usando respaldo" : ""}`
        : "Tasa BCV no disponible. Los pedidos en bolívares están deshabilitados hasta actualizarla.";
    }
    const vesOption = document.querySelector('#checkout-currency option[value="VES"]');
    if (vesOption) vesOption.disabled = tasaCambioBs === null;
    updateCheckoutPaymentFields();
  } catch (err) {
    console.error("No se pudo cargar configuración pública y tasa BCV:", err);
    markClientNetworkFailure(err);
    tasaCambioBs = null;
    const vesOption = document.querySelector('#checkout-currency option[value="VES"]');
    if (vesOption) vesOption.disabled = true;
    const rateInfo = document.getElementById("checkout-rate-info");
    if (rateInfo) rateInfo.textContent = "No se pudo consultar la tasa; los pagos en bolívares están deshabilitados.";
    const homeRate = document.getElementById("home-bcv-rate");
    if (homeRate) homeRate.textContent = "Tasa no disponible";
    updateCheckoutPaymentFields();
  }
}

function formatPriceDual(usdAmount) {
  if (!Number.isFinite(tasaCambioBs) || tasaCambioBs <= 0) return `$${usdAmount.toFixed(2)}`;
  const bsAmount = (usdAmount * tasaCambioBs).toFixed(2);
  return `$${usdAmount.toFixed(2)} <span class="client-inline-58c54d60">(Bs. ${bsAmount})</span>`;
}

async function loadPromocionesToon() {
  try {
    const res = await fetch("/api/v1/cliente/promociones");
    if (!res.ok) throw new Error(`No se pudieron cargar las promociones (HTTP ${res.status}).`);
    toonPromos = await res.json();
    if (!Array.isArray(toonPromos)) throw new Error("La respuesta de promociones no tiene el formato esperado.");
    renderPromoBanner();
    renderPromoAndComboNotifications(false);
  } catch (err) {
    console.error("Error al cargar las promociones del cliente:", err);
    markClientNetworkFailure(err);
    const container = document.getElementById("home-promo-banner-container");
    if (container) {
      container.innerHTML = `<div role="status" class="client-promo-empty">No se pudieron cargar las promociones.</div>`;
    }
  }
}

function getActiveComboProducts() {
  const comboCatIds = new Set(
    (toonCategories || [])
      .filter(c => String(c.nombre || "").toLowerCase().includes("combo"))
      .map(c => Number(c.id))
  );
  return (toonProducts || []).filter(p =>
    p && p.activo !== false && p.disponible !== false && Number(p.stock || 0) > 0
    && (comboCatIds.has(Number(p.categoria_id)) || String(p.nombre || "").toLowerCase().includes("combo") || (Number(p.precio_promocion) > 0))
  );
}

function renderPromoAndComboNotifications(announceToast = false) {
  const container = document.getElementById("client-promo-notifications");
  if (!container) return;
  const activePromos = (toonPromos || []).filter(p => p && p.activo !== false);
  const comboItems = getActiveComboProducts();

  if (!activePromos.length && !comboItems.length) {
    container.classList.add("u-display-none");
    container.innerHTML = "";
    return;
  }

  const chips = [
    ...activePromos.map(p => {
      const gp = Number(p.precio_global);
      const priceTag = Number.isFinite(gp) && gp > 0
        ? ` · $${gp.toFixed(2)}`
        : (Number(p.descuento_pct) > 0 ? ` (-${Number(p.descuento_pct)}%)` : "");
      return `
      <button type="button" class="promo-notif-chip" data-client-action="openPromoGroupModal" data-client-arg-1="${Number(p.id)}" data-client-arg-1-type="number">
        ${clientIcon("flame")} ${escapeClientHtml(p.titulo)}${priceTag}${Array.isArray(p.productos) && p.productos.length ? ` · ${p.productos.length} prod.` : ""}
      </button>
    `;
    }),
    ...comboItems.slice(0, 4).map(item => `
      <button type="button" class="promo-notif-chip" data-client-action="openProductModal" data-client-arg-1="${Number(item.id)}" data-client-arg-1-type="number">
        ${clientIcon("gift")} ${escapeClientHtml(item.nombre)} · $${Number(item.precio_promocion || item.precio || 0).toFixed(2)}
      </button>
    `)
  ];

  container.classList.remove("u-display-none");
  container.innerHTML = `
    <div class="promo-notifications-header">
      <span>${clientIcon("bell")} PROMOCIONES Y COMBOS ACTIVOS (${activePromos.length + comboItems.length})</span>
      <small>Toca para ver o editar</small>
    </div>
    <div class="promo-notif-chips">${chips.join("")}</div>
  `;

  if (announceToast && !promoNotifAnnounced) {
    promoNotifAnnounced = true;
    const summaryParts = [];
    if (activePromos.length) summaryParts.push(`${activePromos.length} promoción(es)`);
    if (comboItems.length) summaryParts.push(`${comboItems.length} combo(s) disponibles`);
    showClientToast(`Activo hoy: ${summaryParts.join(" y ")}. Toca una oferta para ver el grupo.`, "info");
  }
}

let promoCarouselTimer = null;
let promoCurrentIndex = 0;

function renderPromoBanner() {
  const container = document.getElementById("home-promo-banner-container");
  if (!container) return;

  const list = toonPromos.filter(promo => promo && promo.activo !== false);
  if (!list.length) {
    container.innerHTML = `<div role="status" class="client-promo-empty">No hay promociones activas por ahora.</div>`;
    if (promoCarouselTimer) {
      clearInterval(promoCarouselTimer);
      promoCarouselTimer = null;
    }
    return;
  }

  if (promoCurrentIndex >= list.length) promoCurrentIndex = 0;
  const p = list[promoCurrentIndex];
  const mediaUrl = getSafePromoMediaUrl(p.banner_url);
  const isVideo = _isClientVideoUrl(mediaUrl);
  const safeTitle = escapeClientHtml(p.titulo);
  const safeDescription = escapeClientHtml(p.descripcion || "");
  const safeCoupon = escapeClientHtml(p.codigo_cupon || "DAVID");

  // Puntos indicadores deslizantes
  let dotsHtml = list.map((_, idx) => `
    <button type="button" class="carousel-dot ${idx === promoCurrentIndex ? 'active' : ''}" data-client-action="setCarouselSlide" data-client-arg-1="${idx}" data-client-arg-1-type="number" aria-label="Ver promoción ${idx + 1}"></button>
  `).join('');

  container.innerHTML = `
    <div class="client-promo-carousel-card" data-client-action="handleCarouselClick" data-client-arg-1="${Number(p.id) || 0}" data-client-arg-1-type="number">
      
      <!-- Fondo Multimedia Foto o Video HD -->
      ${isVideo ? `
        <video class="client-promo-carousel-media" src="${escapeClientHtml(mediaUrl)}" autoplay loop muted playsinline></video>
      ` : `
        <img class="client-promo-carousel-media client-promo-carousel-image" src="${escapeClientHtml(mediaUrl)}" alt="${safeTitle}">
      `}

      <!-- Capa de Información y Controles -->
      <div class="client-promo-carousel-overlay">
        
        <!-- Badge de Descuento / Cupón Editable Admin -->
        <div class="client-inline-c2bcea08">
          <span class="client-promo-discount-badge">
            ${Number(p.precio_global) > 0 ? `${clientIcon("flame")} COMBO $${Number(p.precio_global).toFixed(2)}` : `${clientIcon("flame")} PROMO DE LA CASA ${Number(p.descuento_pct) ? `(-${Number(p.descuento_pct)}% OFF)` : ''}`}
          </span>
          <span class="client-promo-coupon-badge">
            CÓDIGO: ${safeCoupon}
          </span>
        </div>

        <!-- Flechas de Navegación Manual -->
        <button type="button" class="client-promo-carousel-arrow is-previous" data-client-action="prevCarouselSlide" data-client-arg-1="${list.length}" data-client-arg-1-type="number" aria-label="Promoción anterior">‹</button>
        <button type="button" class="client-promo-carousel-arrow is-next" data-client-action="nextCarouselSlide" data-client-arg-1="${list.length}" data-client-arg-1-type="number" aria-label="Siguiente promoción">›</button>

        <!-- Detalles del Banner y Puntos Indicadores -->
        <div>
          <h3 class="client-promo-carousel-title">
            ${safeTitle}
          </h3>
          <p class="client-promo-carousel-description">
            ${safeDescription}
          </p>

          <div class="client-inline-c2bcea08">
            <div class="client-inline-4218474f">
              ${dotsHtml}
            </div>
            <button class="btn-gold client-inline-5b725481" >
              <span>${clientIcon("shopping-cart")} PEDIR ESTA PROMO</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  `;

  // Iniciar timer deslizante automático cada 4 segundos
  if (list.length > 1 && !promoCarouselTimer) {
    promoCarouselTimer = setInterval(() => {
      promoCurrentIndex = (promoCurrentIndex + 1) % list.length;
      renderPromoBanner();
    }, 4000);
  } else if (list.length < 2 && promoCarouselTimer) {
    clearInterval(promoCarouselTimer);
    promoCarouselTimer = null;
  }
}

function setCarouselSlide(index) {
  promoCurrentIndex = index;
  renderPromoBanner();
}

function nextCarouselSlide(maxLen) {
  promoCurrentIndex = (promoCurrentIndex + 1) % maxLen;
  renderPromoBanner();
}

function prevCarouselSlide(maxLen) {
  promoCurrentIndex = (promoCurrentIndex - 1 + maxLen) % maxLen;
  renderPromoBanner();
}

function handleCarouselClick(promoId) {
  openPromoGroupModal(promoId);
}

let promoBundleQty = 1;
let promoBundleCustomizations = {};
let editingPromoProductId = null;
let promoSelectedPickIds = new Set();

function _isComboPromo(promo) {
  return Boolean(promo && promo.tipo_promocion === "combo");
}

function _getPromoPickLimit(promo, groupProducts) {
  const limit = Number(promo?.cantidad_productos);
  if (Number.isFinite(limit) && limit > 0 && Array.isArray(groupProducts) && limit < groupProducts.length) {
    return limit;
  }
  return null;
}

function _getSelectedBundleProducts(promo) {
  const all = _getActivePromoProducts(promo);
  const pickLimit = _getPromoPickLimit(promo, all);
  if (!pickLimit) return all;
  return all.filter(p => promoSelectedPickIds.has(Number(p.id)));
}

function _promoHasGlobalPrice(promo) {
  return Boolean(promo && Number(promo.precio_global) > 0 && Array.isArray(promo.productos) && promo.productos.length > 0);
}

function _getActivePromoProducts(promo) {
  if (!promo) return [];
  if (Array.isArray(promo.productos) && promo.productos.length) {
    return promo.productos.map(lp => ({
      ...((toonProducts || []).find(tp => Number(tp.id) === Number(lp.id)) || lp),
      combo_component_id: Number(lp.id)
    }));
  }
  return _promoHasGlobalPrice(promo) ? [] : getActiveComboProducts().slice(0, 4);
}

function _computePromoBundleAllocations(promo, products, qty, customizationsMap) {
  const safeQty = Math.max(1, Number(qty) || 1);
  const globalUnit = Number(promo.precio_global) || 0;
  const targetBaseTotal = Math.round(globalUnit * safeQty * 100) / 100;
  const baseRows = products.map(p => {
    const pid = Number(p.id);
    const baseUnit = Number(p.precio_promocion) > 0 ? Number(p.precio_promocion) : (Number(p.precio) || 0);
    const custom = customizationsMap[pid] || { opciones: [], extras: [], extraPrice: 0 };
    return {
      product: p,
      pid,
      baseRegularSub: baseUnit * safeQty,
      custom
    };
  });
  const totalBaseRegular = baseRows.reduce((sum, r) => sum + r.baseRegularSub, 0);
  let runningAlloc = 0;
  return baseRows.map((row, idx) => {
    let allocBase = 0;
    if (idx === baseRows.length - 1) {
      allocBase = Math.round((targetBaseTotal - runningAlloc) * 100) / 100;
    } else if (totalBaseRegular > 0) {
      allocBase = Math.round((targetBaseTotal * (row.baseRegularSub / totalBaseRegular)) * 100) / 100;
    } else {
      allocBase = Math.round((targetBaseTotal / baseRows.length) * 100) / 100;
    }
    runningAlloc += allocBase;
    const extraTotal = Math.round((Number(row.custom.extraPrice) || 0) * safeQty * 100) / 100;
    const lineSubtotal = Math.round((allocBase + extraTotal) * 100) / 100;
    return {
      ...row,
      allocBase,
      extraTotal,
      lineSubtotal,
      unitPrice: Math.round((lineSubtotal / safeQty) * 100) / 100
    };
  });
}

function updatePromoModalPricingSummary() {
  const pricingBar = document.getElementById("promo-bundle-pricing-bar");
  const globalPriceEl = document.getElementById("promo-modal-global-price");
  const regularSumEl = document.getElementById("promo-modal-regular-sum");
  const bundleQtyEl = document.getElementById("promo-bundle-qty-val");
  const addAllBtn = document.getElementById("promo-add-all-btn");

  const hasGlobal = _promoHasGlobalPrice(activePromoGroup);
  if (pricingBar) pricingBar.hidden = !hasGlobal;
  if (!activePromoGroup || !hasGlobal) {
    if (addAllBtn) setClientIconLabel(addAllBtn, "shopping-cart", "AGREGAR GRUPO AL CARRITO");
    return;
  }

  const isCombo = _isComboPromo(activePromoGroup);
  const products = _getSelectedBundleProducts(activePromoGroup);
  const globalUnit = Number(activePromoGroup.precio_global) || 0;
  const regularUnitSum = products.reduce((sum, p) => sum + (Number(p.precio_promocion) > 0 ? Number(p.precio_promocion) : (Number(p.precio) || 0)), 0);
  const extrasTotal = products.reduce((sum, p) => sum + ((Number(promoBundleCustomizations[Number(p.id)]?.extraPrice) || 0) * promoBundleQty), 0);
  const bundleTotal = Math.round((globalUnit * promoBundleQty + extrasTotal) * 100) / 100;
  const regularTotal = Math.round((regularUnitSum * promoBundleQty + extrasTotal) * 100) / 100;

  if (globalPriceEl) {
    globalPriceEl.textContent = isCombo
      ? `Precio del Combo: $${bundleTotal.toFixed(2)} USD${extrasTotal > 0 ? ` (incluye $${extrasTotal.toFixed(2)} extras)` : ""}`
      : `Precio Global: $${bundleTotal.toFixed(2)} USD${extrasTotal > 0 ? ` (incluye $${extrasTotal.toFixed(2)} extras)` : ""}`;
  }
  if (regularSumEl) {
    regularSumEl.textContent = !isCombo && regularTotal > bundleTotal ? `Individual: $${regularTotal.toFixed(2)} USD` : "";
  }
  if (bundleQtyEl) bundleQtyEl.textContent = String(promoBundleQty);
  if (addAllBtn) {
    setClientIconLabel(
      addAllBtn,
      "shopping-cart",
      `${isCombo ? "AGREGAR COMBO" : "AGREGAR PROMO"} ($${bundleTotal.toFixed(2)})`
    );
  }
}

function adjustPromoBundleQty(delta) {
  promoBundleQty = Math.max(1, Math.min(20, promoBundleQty + delta));
  updatePromoModalPricingSummary();
  if (activePromoGroup) {
    renderPromoGroupProductsList(_getActivePromoProducts(activePromoGroup));
  }
}

function openPromoGroupModal(promoId) {
  const promo = (toonPromos || []).find(item => Number(item.id) === Number(promoId))
    || (toonPromos || [])[0];
  if (!promo) {
    showScreen("screen-menu");
    return;
  }
  activePromoGroup = promo;
  promoGroupQuantities = {};
  promoBundleQty = 1;
  promoBundleCustomizations = {};
  editingPromoProductId = null;
  promoSelectedPickIds = new Set();

  const banner = document.getElementById("promo-modal-banner");
  const discount = document.getElementById("promo-modal-discount");
  const title = document.getElementById("promo-modal-title");
  const desc = document.getElementById("promo-modal-desc");
  const coupon = document.getElementById("promo-modal-coupon");
  const listEl = document.getElementById("promo-group-products-list");
  const addAllBtn = document.getElementById("promo-add-all-btn");

  const hasGlobal = _promoHasGlobalPrice(promo);
  const isCombo = _isComboPromo(promo);
  if (banner) {
    const bannerUrl = getSafePromoMediaUrl(promo.banner_url);
    banner.src = _isClientVideoUrl(bannerUrl) ? "/static/img/logo.png" : bannerUrl;
  }
  if (discount) {
    const discountLabel = hasGlobal
      ? `${isCombo ? "COMBO" : "PROMO"} $${Number(promo.precio_global).toFixed(2)}`
      : (Number(promo.descuento_pct) > 0 ? `-${Number(promo.descuento_pct)}% OFF` : "PROMO ACTIVA");
    setClientIconLabel(discount, "flame", discountLabel);
  }
  if (title) title.textContent = promo.titulo || "Promoción Donde David";
  if (desc) desc.textContent = promo.descripcion || "Personaliza y agrega los productos de esta promoción.";
  if (coupon) coupon.textContent = promo.codigo_cupon ? `Código: ${promo.codigo_cupon}` : "";

  const groupProducts = _getActivePromoProducts(promo);

  if (!groupProducts.length) {
    if (listEl) {
      listEl.innerHTML = `<div class="client-inline-4accd7c6">Esta promoción aún no tiene productos asignados.</div>`;
    }
    if (addAllBtn) addAllBtn.style.display = "none";
    updatePromoModalPricingSummary();
    openModal("promo-products-modal");
    return;
  }

  const pickLimit = _getPromoPickLimit(promo, groupProducts);
  groupProducts.forEach((p, idx) => {
    const pid = Number(p.id);
    promoGroupQuantities[pid] = 1;
    if (!pickLimit || idx < pickLimit) {
      promoSelectedPickIds.add(pid);
    }
  });
  if (addAllBtn) addAllBtn.style.display = "block";
  renderPromoGroupProductsList(groupProducts);
  updatePromoModalPricingSummary();
  openModal("promo-products-modal");
}

function toggleClientPromoPick(productId, checked) {
  const pid = Number(productId);
  const all = _getActivePromoProducts(activePromoGroup);
  const pickLimit = _getPromoPickLimit(activePromoGroup, all);
  if (checked) {
    if (pickLimit && promoSelectedPickIds.size >= pickLimit) {
      showClientToast(`Solo puedes elegir ${pickLimit} producto(s) en esta oferta.`, "warning");
      renderPromoGroupProductsList(all);
      return;
    }
    promoSelectedPickIds.add(pid);
  } else {
    promoSelectedPickIds.delete(pid);
  }
  renderPromoGroupProductsList(all);
  updatePromoModalPricingSummary();
}

function renderPromoGroupProductsList(groupProducts) {
  const listEl = document.getElementById("promo-group-products-list");
  if (!listEl) return;
  const hasGlobal = _promoHasGlobalPrice(activePromoGroup);
  const isCombo = _isComboPromo(activePromoGroup);
  const pickLimit = _getPromoPickLimit(activePromoGroup, groupProducts);
  const subsetHeaderHtml = pickLimit
    ? `<div class="client-inline-1749d3dd">
         ${clientIcon("check")} Selecciona ${pickLimit} producto(s) (${promoSelectedPickIds.size}/${pickLimit} elegidos)
       </div>`
    : "";

  listEl.innerHTML = subsetHeaderHtml + groupProducts.map(p => {
    const pid = Number(p.id);
    const qty = promoGroupQuantities[pid] || 1;
    const price = Number(p.precio_promocion || p.precio || 0);
    const imgUrl = _getProductCardThumb(p).url;
    const available = p.disponible !== false && Number(p.stock || 0) >= (hasGlobal ? promoBundleQty : 1);
    const custom = promoBundleCustomizations[pid];
    const customLabel = custom && custom.opciones?.length
      ? custom.opciones.join(" · ")
      : "";
    const isPicked = !pickLimit || promoSelectedPickIds.has(pid);
    const priceDisplayHtml = isCombo
      ? `Incluido en el combo (×${promoBundleQty})`
      : (hasGlobal ? `Incluido en promo (×${promoBundleQty}) · Ref. $${price.toFixed(2)}` : `$${price.toFixed(2)}`);
    return `
      <div class="promo-group-item-card">
        <div class="promo-group-item-left">
          ${pickLimit ? `<input type="checkbox" aria-label="Incluir ${escapeClientHtml(p.nombre)}" ${isPicked ? "checked" : ""} ${available ? "" : "disabled"} data-client-change="toggleClientPromoPick" data-client-arg-1="${pid}" data-client-arg-1-type="number" data-client-arg-2="$checked" data-client-arg-2-type="special">` : ""}
          <img class="promo-group-item-img" src="${escapeClientHtml(imgUrl)}" alt="${escapeClientHtml(p.nombre)}">
          <div>
            <strong>${escapeClientHtml(p.nombre)}</strong>
            <div class="client-inline-dcccd67c">
              ${priceDisplayHtml}
            </div>
            ${customLabel ? `<small class="promo-group-item-custom">${escapeClientHtml(customLabel)}</small>` : ""}
            ${available ? "" : `<small class="client-inline-793b0207">Sin stock suficiente</small>`}
          </div>
        </div>
        <div class="promo-group-item-actions">
          ${hasGlobal ? "" : `
            <button type="button" class="btn btn-outline client-inline-b8af0fcc"  data-client-action="adjustPromoGroupItemQty" data-client-arg-1="${pid}" data-client-arg-1-type="number" data-client-arg-2="-1" data-client-arg-2-type="number">-</button>
            <strong id="promo-item-qty-${pid}">${qty}</strong>
            <button type="button" class="btn btn-outline client-inline-b8af0fcc"  data-client-action="adjustPromoGroupItemQty" data-client-arg-1="${pid}" data-client-arg-1-type="number" data-client-arg-2="1" data-client-arg-2-type="number">+</button>
          `}
          <button type="button" class="btn btn-outline client-inline-0ef46964"  data-client-action="editPromoGroupProduct" data-client-arg-1="${pid}" data-client-arg-1-type="number" ${available ? "" : "disabled"}>${clientIcon("pen-line")} Editar</button>
          ${hasGlobal ? "" : `<button type="button" class="btn-gold client-inline-39ce0bc0"  data-client-action="addSinglePromoGroupItem" data-client-arg-1="${pid}" data-client-arg-1-type="number" ${available ? "" : "disabled"}>+ Agregar</button>`}
        </div>
      </div>
    `;
  }).join("");
}

function adjustPromoGroupItemQty(productId, delta) {
  const pid = Number(productId);
  const current = promoGroupQuantities[pid] || 1;
  const next = Math.max(0, Math.min(20, current + delta));
  promoGroupQuantities[pid] = next;
  const qtyEl = document.getElementById(`promo-item-qty-${pid}`);
  if (qtyEl) qtyEl.textContent = String(next);
}

function editPromoGroupProduct(productId) {
  editingPromoProductId = Number(productId);
  closeModal("promo-products-modal");
  openProductModal(Number(productId));
}

function _pushPromoProductToCart(product, quantity, overrideCustom = null) {
  if (!product || quantity <= 0) return false;
  if (product.disponible === false || Number(product.stock || 0) < quantity) return false;
  const basePrice = Number(product.precio_promocion || product.precio || 0);
  const extraPrice = Number(overrideCustom?.extraPrice || 0);
  const unitPrice = Math.round((basePrice + extraPrice) * 100) / 100;
  toonCart.push({
    producto_id: Number(product.id),
    nombre: product.nombre,
    precio_unitario: unitPrice,
    cantidad: quantity,
    subtotal: Math.round(unitPrice * quantity * 100) / 100,
    imagen_url: _getProductCardThumb(product).url,
    puntos_fidelidad: Math.max(0, Number(product.puntos_fidelidad) || 0),
    tiempo_preparacion: Math.max(0, Number(product.tiempo_preparacion) || 15),
    opciones: overrideCustom?.opciones ? [...overrideCustom.opciones] : [],
    extras: overrideCustom?.extras ? [...overrideCustom.extras] : [],
    observaciones: activePromoGroup?.codigo_cupon ? `Promo ${activePromoGroup.codigo_cupon}` : ""
  });
  return true;
}

function addSinglePromoGroupItem(productId) {
  const pid = Number(productId);
  const qty = Math.max(1, promoGroupQuantities[pid] || 1);
  const promoList = (activePromoGroup?.productos || []).map(lp => (toonProducts || []).find(tp => Number(tp.id) === Number(lp.id)) || lp);
  const product = (toonProducts || []).find(p => Number(p.id) === pid) || promoList.find(p => Number(p.id) === pid);
  if (!product || !_pushPromoProductToCart(product, qty, promoBundleCustomizations[pid] || null)) {
    showClientToast("Este producto no tiene existencias disponibles.", "warning");
    return;
  }
  updateCartNavBadge();
  renderToonCart();
  showClientToast(`${qty}x ${product.nombre} agregado al carrito.`, "success");
}

function addAllPromoGroupToCart() {
  if (!activePromoGroup) return;
  const allGroupProducts = _getActivePromoProducts(activePromoGroup);
  const pickLimit = _getPromoPickLimit(activePromoGroup, allGroupProducts);
  const products = _getSelectedBundleProducts(activePromoGroup);
  if (pickLimit && products.length !== pickLimit) {
    showClientToast(`Debes seleccionar exactamente ${pickLimit} producto(s) para esta promoción.`, "warning");
    return;
  }
  if (_promoHasGlobalPrice(activePromoGroup)) {
    const unavailable = products.find(p => p.disponible === false || Number(p.stock || 0) < promoBundleQty);
    if (!products.length || unavailable) {
      showClientToast(
        unavailable
          ? `"${unavailable.nombre}" no tiene existencias suficientes para el combo.`
          : "Esta promoción no tiene productos asignados.",
        "warning"
      );
      return;
    }
    const seq = Date.now() + Math.floor(Math.random() * 1000);
    const allocations = _computePromoBundleAllocations(activePromoGroup, products, promoBundleQty, promoBundleCustomizations);
    allocations.forEach(alloc => {
      const p = alloc.product;
      toonCart.push({
        producto_id: alloc.pid,
        nombre: p.nombre,
        precio_unitario: alloc.unitPrice,
        cantidad: promoBundleQty,
        subtotal: alloc.lineSubtotal,
        imagen_url: _getProductCardThumb(p).url,
        puntos_fidelidad: Math.max(0, Number(p.puntos_fidelidad) || 0),
        tiempo_preparacion: Math.max(0, Number(p.tiempo_preparacion) || 15),
        opciones: alloc.custom.opciones ? [...alloc.custom.opciones] : [],
        extras: alloc.custom.extras ? [...alloc.custom.extras] : [],
        promo_id: Number(activePromoGroup.id),
        promo_titulo: activePromoGroup.titulo || "Combo Promocional",
        promo_tipo: activePromoGroup.tipo_promocion === "combo" ? "combo" : "promo",
        promo_bundle_seq: seq,
        promo_extra_unit: Number(alloc.custom.extraPrice) || 0,
        promo_base_share_subtotal: alloc.allocBase,
        observaciones: `Promo ${activePromoGroup.titulo || activePromoGroup.codigo_cupon || ""}`.trim()
      });
    });
    updateCartNavBadge();
    renderToonCart();
    closeModal("promo-products-modal");
    showClientToast(`Combo "${activePromoGroup.titulo}" agregado al carrito (×${promoBundleQty}).`, "success");
    return;
  }

  let addedCount = 0;
  products.forEach(p => {
    const qty = Number(promoGroupQuantities[Number(p.id)] ?? 1);
    if (qty > 0 && _pushPromoProductToCart(p, qty, promoBundleCustomizations[Number(p.id)] || null)) {
      addedCount += qty;
    }
  });
  if (!addedCount) {
    showClientToast("Selecciona al menos 1 producto disponible del grupo para agregar.", "warning");
    return;
  }
  updateCartNavBadge();
  renderToonCart();
  closeModal("promo-products-modal");
  showClientToast(`Grupo de promoción agregado al carrito (${addedCount} artículo(s)).`, "success");
}

function renderPhotoCategories() {
  const container = document.getElementById("home-categories-grid");
  if (!container) return;

  const catIcons = {
    "Hamburguesas": "utensils",
    "Hot Dogs": "utensils",
    "Papas": "utensils",
    "Bebidas": "utensils",
    "Postres": "utensils",
    "Alitas": "utensils",
    "Combos": "gift"
  };

  const isAllActive = !activeCategoryFilter;

  let html = `
    <div class="client-home-category-pills">
      <button type="button" class="cat-pill-item ${isAllActive ? 'active' : ''}" data-client-action="filterCategoryToon" data-client-arg-1="null" data-client-arg-1-type="null">
        ${clientIcon("flame")}
        <span>TODOS</span>
      </button>
  `;

  toonCategories.forEach(c => {
    const icon = catIcons[c.nombre] || "utensils";
    const isActive = activeCategoryFilter === c.id;
    html += `
      <button type="button" class="cat-pill-item ${isActive ? 'active' : ''}" data-client-action="filterCategoryToon" data-client-arg-1="${Number(c.id)}" data-client-arg-1-type="number">
        ${clientIcon(icon)}
        <span>${escapeClientHtml(String(c.nombre || "").toUpperCase())}</span>
      </button>
    `;
  });

  html += `</div>`;
  container.innerHTML = html;
  
  if (document.getElementById("full-categories-grid")) {
    document.getElementById("full-categories-grid").innerHTML = html;
  }
}

let clientMenuModeFilter = "todos";
let clientFavorites = new Set();
let appliedCouponData = null;
let selectedTipAmount = 0;

async function loadClientFavorites() {
  if (typeof Auth === "undefined" || !Auth.isAuthenticated || !Auth.isAuthenticated()) {
    clientFavorites = new Set();
    return;
  }
  try {
    const res = await fetch("/api/v1/cliente/favoritos", { headers: Auth.getHeaders() });
    if (res.ok) {
      const ids = await res.json();
      clientFavorites = new Set(Array.isArray(ids) ? ids.map(Number) : []);
      if (typeof renderToonProducts === "function" && Array.isArray(toonProducts) && toonProducts.length) {
        renderToonProducts();
      }
    }
  } catch (err) {
    console.warn("No se pudieron cargar favoritos:", err);
  }
}

async function toggleFavoriteProduct(prodId, evt) {
  if (evt) evt.stopPropagation();
  const pid = Number(prodId);
  if (typeof Auth === "undefined" || !Auth.isAuthenticated || !Auth.isAuthenticated()) {
    showClientToast("Inicia sesión como cliente para guardar tus favoritos.", "warning");
    openModal("client-login-modal");
    return;
  }
  const isFav = clientFavorites.has(pid);
  try {
    const res = await fetch(`/api/v1/cliente/favoritos/${pid}`, {
      method: isFav ? "DELETE" : "POST",
      headers: Auth.getHeaders()
    });
    if (!res.ok) throw new Error("No se pudo actualizar favoritos.");
    if (isFav) clientFavorites.delete(pid);
    else clientFavorites.add(pid);
    renderToonProducts();
  } catch (err) {
    showClientToast(err.message, "danger");
  }
}

let clientHomeSearchQuery = "";
let clientProductSearchTimer = null;
let clientProductSearchTargets = new Set();
let clientProductSort = "categoria_precio";

function filterHomeProducts(query) {
  clientHomeSearchQuery = String(query || "").trim().toLocaleLowerCase();
  const menuInput = document.getElementById("menu-search-input");
  if (menuInput && menuInput.value.trim().toLocaleLowerCase() !== clientHomeSearchQuery) {
    menuInput.value = String(query || "");
  }
  scheduleClientProductSearchRender("all");
}

function scheduleClientProductSearchRender(target) {
  clientProductSearchTargets.add(target);
  if (clientProductSearchTimer) clearTimeout(clientProductSearchTimer);
  clientProductSearchTimer = setTimeout(() => {
    clientProductSearchTimer = null;
    const targets = clientProductSearchTargets;
    clientProductSearchTargets = new Set();
    if (targets.has("all")) renderToonProducts();
    else if (targets.has("menu")) renderMenuProducts();
  }, 120);
}

function setMenuModeFilter(mode) {
  clientMenuModeFilter = mode || "todos";
  document.querySelectorAll("#menu-filter-pills .menu-filter-pill, #home-filter-pills .menu-filter-pill").forEach(btn => {
    btn.classList.toggle("is-active", btn.getAttribute("data-menu-filter") === clientMenuModeFilter);
  });
  renderToonProducts();
}

function _applyModeFilter(list) {
  if (clientMenuModeFilter === "promo") {
    return list.filter(p => Number(p.precio_promocion) > 0);
  }
  if (clientMenuModeFilter === "favoritos") {
    return list.filter(p => clientFavorites.has(Number(p.id)));
  }
  return list;
}

function filterCategoryToon(catId) {
  activeCategoryFilter = catId;
  renderPhotoCategories();
  renderToonProducts();
}

function getClientProductPrice(product) {
  const promoPrice = Number(product.precio_promocion);
  return promoPrice > 0 ? promoPrice : Number(product.precio) || 0;
}

function setClientProductSort(sortMode) {
  clientProductSort = sortMode === "precio_asc" ? "precio_asc" : "categoria_precio";
  document.querySelectorAll("[data-client-change='setClientProductSort']").forEach(select => {
    select.value = clientProductSort;
  });
  renderToonProducts();
}

function renderClientProductCatalog(products, groupByCategory = false) {
  const sorted = [...products].sort((a, b) => {
    const priceDiff = getClientProductPrice(a) - getClientProductPrice(b);
    if (clientProductSort === "precio_asc" || groupByCategory) {
      return priceDiff || String(a.nombre || "").localeCompare(String(b.nombre || ""), "es");
    }
    return String(a.nombre || "").localeCompare(String(b.nombre || ""), "es");
  });
  if (!groupByCategory) return renderProductCards(sorted);

  const groups = new Map();
  sorted.forEach(product => {
    const categoryId = String(product.categoria_id ?? "");
    if (!groups.has(categoryId)) groups.set(categoryId, []);
    groups.get(categoryId).push(product);
  });
  const orderedGroups = [
    ...(toonCategories || []).map(category => [String(category.id), category.nombre || "Otros"]),
    ...Array.from(groups.keys())
      .filter(id => !(toonCategories || []).some(category => String(category.id) === id))
      .map(id => [id, "Otros"])
  ];
  return orderedGroups
    .filter(([id]) => groups.has(id))
    .map(([id, name]) => `
      <section class="client-category-product-group" aria-label="${escapeClientHtml(name)}">
        <h4>${escapeClientHtml(name)}</h4>
        <div class="product-toon-grid client-category-product-grid">${renderProductCards(groups.get(id))}</div>
      </section>
    `).join("");
}

function renderToonProducts() {
  if (clientProductSearchTimer) {
    clearTimeout(clientProductSearchTimer);
    clientProductSearchTimer = null;
  }
  clientProductSearchTargets.clear();
  let list = toonProducts;
  if (activeCategoryFilter) {
    list = toonProducts.filter(p => p.categoria_id === activeCategoryFilter);
  }
  const modeFiltered = _applyModeFilter(list);
  const categoryNames = new Map((toonCategories || []).map(category => [category.id, category.nombre || ""]));
  const filterProductsByQuery = (products, query) => {
    if (!query) return products;
    return products.filter(product => {
      const category = categoryNames.get(product.categoria_id) || "";
      return `${product.nombre} ${product.descripcion || ""} ${category}`
        .toLocaleLowerCase().includes(query);
    });
  };
  const homeFiltered = filterProductsByQuery(modeFiltered, clientHomeSearchQuery);

  const featured = document.getElementById("home-featured-grid");
  if (featured) {
    featured.innerHTML = homeFiltered.length
      ? renderClientProductCatalog(
        homeFiltered,
        !activeCategoryFilter && clientProductSort === "categoria_precio"
      )
      : `<div class="dd-empty-state"><span class="dd-empty-icon">${clientIcon("search", "is-large")}</span><h3 class="dd-empty-title">Sin resultados</h3><p class="dd-empty-sub">No encontramos platos con ese filtro. Prueba otra categoría o borra la búsqueda.</p></div>`;
  }
  renderMenuProducts();
}

function renderMenuProducts() {
  const menuQuery = (document.getElementById("menu-search-input")?.value || "").trim().toLocaleLowerCase();
  const categoryNames = new Map((toonCategories || []).map(category => [category.id, category.nombre || ""]));
  const filtered = _applyModeFilter(toonProducts).filter(product => {
    if (!menuQuery) return true;
    const category = categoryNames.get(product.categoria_id) || "";
    return `${product.nombre} ${product.descripcion || ""} ${category}`
      .toLocaleLowerCase().includes(menuQuery);
  });
  const menu = document.getElementById("menu-products-grid");
  if (menu) {
    menu.innerHTML = filtered.length
      ? renderClientProductCatalog(
        filtered,
        clientProductSort === "categoria_precio"
      )
      : '<div class="client-inline-13915b4c">No hay productos que coincidan con este filtro.</div>';
  }
}

function filterMenuProducts() {
  scheduleClientProductSearchRender("menu");
}

function _getProductGalleryItems(product) {
  if (!product) return [{ tipo: "imagen", url: "/static/img/logo.png" }];
  const items = [];
  const rawMain = String(product.imagen_url || "").trim();
  if (/^(https:\/\/|\/static\/|\/api\/v1\/cliente\/media\/)/i.test(rawMain) && !rawMain.startsWith("//")) {
    items.push({ tipo: _isClientVideoUrl(rawMain) ? "video" : "imagen", url: rawMain });
  }
  try {
    const parsed = JSON.parse(product.media_json || "[]");
    if (Array.isArray(parsed)) {
      parsed.forEach(entry => {
        if (!entry || typeof entry.url !== "string") return;
        const cleanUrl = entry.url.trim();
        if (!/^(https:\/\/|\/static\/|\/api\/v1\/cliente\/media\/)/i.test(cleanUrl) || cleanUrl.startsWith("//")) return;
        const tipo = _isClientVideoUrl(cleanUrl, entry.tipo) ? "video" : "imagen";
        if (!items.some(existing => existing.url === cleanUrl && existing.tipo === tipo)) {
          items.push({ tipo, url: cleanUrl });
        }
      });
    }
  } catch (err) {}
  return items.length ? items : [{ tipo: "imagen", url: "/static/img/logo.png" }];
}

let dishLightboxItems = [];
let dishLightboxIndex = 0;
let dishLightboxProduct = null;
let modalActiveHeroIndex = 0;

function renderProductCards(products) {
  return products.map(product => {
    const pid = Number(product.id);
    const galleryItems = _getProductGalleryItems(product);
    const cardMedia = _getProductCardThumb(product);
    const mediaSrc = escapeClientHtml(cardMedia.url);
    const extraCount = Math.max(0, galleryItems.length - 1);
    const regularPrice = Number(product.precio) || 0;
    const promoPrice = Number(product.precio_promocion) > 0 ? Number(product.precio_promocion) : null;
    const displayedPrice = promoPrice || regularPrice;
    const isFav = clientFavorites.has(pid);
    const pillLabel = cardMedia.tipo === "video"
      ? `${clientIcon("video")} ${extraCount > 0 ? `${galleryItems.length} archivos` : "Video"}`
      : `${clientIcon(extraCount > 0 ? "images" : "search")} ${extraCount > 0 ? `${galleryItems.length} fotos` : "Ver plato"}`;
    return `
      <div class="product-toon-card" data-client-action="openProductModal" data-client-arg-1="${pid}" data-client-arg-1-type="number">
        <div class="product-img-container" data-client-action="openProductGalleryFromCard" data-client-arg-1="${pid}" data-client-arg-1-type="number" title="Toca la imagen para ver fotos y detalles del plato">
          <button type="button" class="product-fav-btn ${isFav ? "is-fav" : ""}" aria-label="${isFav ? "Quitar de favoritos" : "Agregar a favoritos"} ${escapeClientHtml(product.nombre)}" data-client-action="toggleFavoriteProduct" data-client-arg-1="${pid}" data-client-arg-1-type="number" data-client-arg-2="$event" data-client-arg-2-type="special">${clientIcon("heart")}</button>
          ${cardMedia.tipo === "video"
            ? `<video src="${mediaSrc}" muted loop autoplay playsinline preload="metadata"></video>`
            : `<img src="${mediaSrc}" alt="${escapeClientHtml(product.nombre)}" loading="lazy" data-client-image-fallback="logo">`}
          ${promoPrice ? `<span class="product-badge">${clientIcon("flame")} PROMO</span>` : ""}
          <span class="product-gallery-pill">${pillLabel}</span>
        </div>
        <div class="product-info">
          <div class="product-title">${escapeClientHtml(product.nombre)}</div>
          <div class="product-desc">${escapeClientHtml(product.descripcion || '')}</div>
          <div class="product-price-bar">
            <span class="product-price">${promoPrice ? `<del>${formatPriceDual(regularPrice)}</del> ` : ""}${formatPriceDual(displayedPrice)}</span>
            <button type="button" class="btn-gold client-product-choose-btn">+ Elegir</button>
          </div>
        </div>
      </div>
    `;
  }).join("");
}

function getProductExtras(product) {
  try {
    const extras = JSON.parse(product.extras_json || "[]");
    return Array.isArray(extras)
      ? extras.filter(extra => extra && typeof extra.nombre === "string" && Number.isFinite(Number(extra.precio)) && Number(extra.precio) >= 0)
      : [];
  } catch (error) {
    console.error(`Configuración de extras inválida para el producto ${product.id}.`, error);
    return [];
  }
}

function openProductModal(prodId) {
  currentSelectedModalProduct = toonProducts.find(p => p.id === prodId);
  if (!currentSelectedModalProduct) return;

  currentModalQty = 1;
  modalActiveHeroIndex = 0;
  const addButton = document.getElementById("modal-add-to-cart-btn");
  if (addButton) setClientIconLabel(addButton, "shopping-cart", "AGREGAR AL CARRITO");
  document.getElementById("modal-qty-val").innerText = "1";
  const galleryItems = _getProductGalleryItems(currentSelectedModalProduct);
  const firstHero = galleryItems[0] || { tipo: "imagen", url: "/static/img/logo.png" };
  const modalImgEl = document.getElementById("modal-product-img");
  const modalVideoEl = document.getElementById("modal-product-hero-video");
  setModalHeroMediaDisplay(modalImgEl, modalVideoEl, firstHero);
  const zoomBadge = document.getElementById("modal-hero-zoom-badge");
  if (zoomBadge) {
    const zoomLabel = galleryItems.length > 1
      ? `Ver galería (${galleryItems.length})`
      : (firstHero.tipo === "video" ? "Ampliar video" : "Toca para ampliar");
    setClientIconLabel(zoomBadge, galleryItems.length > 1 ? "images" : firstHero.tipo === "video" ? "video" : "search", zoomLabel);
  }
  const thumbStrip = document.getElementById("modal-product-thumb-strip");
  if (thumbStrip) {
    if (galleryItems.length > 1) {
      thumbStrip.hidden = false;
      thumbStrip.innerHTML = galleryItems.map((item, idx) => `
        <button type="button" class="dish-thumb-btn ${idx === 0 ? "is-active" : ""}" data-client-action="selectModalHeroSlide" data-client-arg-1="${idx}" data-client-arg-1-type="number" aria-label="Ver media ${idx + 1}">
          ${item.tipo === "video" ? `${clientIcon("video")} Video` : `<img src="${escapeClientHtml(item.url)}" alt="" data-client-image-fallback="logo">`}
        </button>
      `).join("");
    } else {
      thumbStrip.hidden = true;
      thumbStrip.innerHTML = "";
    }
  }
  document.getElementById("modal-product-title").innerText = currentSelectedModalProduct.nombre;
  const modalPrice = Number(currentSelectedModalProduct.precio_promocion) > 0
    ? Number(currentSelectedModalProduct.precio_promocion)
    : Number(currentSelectedModalProduct.precio) || 0;
  document.getElementById("modal-product-price").innerHTML = formatPriceDual(modalPrice);
  document.getElementById("modal-product-desc").innerText = currentSelectedModalProduct.descripcion || '';
  const loyaltyInfo = document.getElementById("modal-product-loyalty");
  if (loyaltyInfo) {
    const points = Math.max(0, Number(currentSelectedModalProduct.puntos_fidelidad) || 0);
    if (points) setClientIconLabel(loyaltyInfo, "gift", `Acumula ${points} puntos por unidad al confirmar el pago.`);
    else loyaltyInfo.textContent = "Este plato no acumula puntos.";
  }
  const mediaContainer = document.getElementById("modal-product-media");
  if (mediaContainer) {
    let media = [];
    try {
      const parsedMedia = JSON.parse(currentSelectedModalProduct.media_json || "[]");
      if (Array.isArray(parsedMedia)) media = parsedMedia;
    } catch (error) {
      console.error(`Contenido multimedia inválido para el producto ${currentSelectedModalProduct.id}.`, error);
    }
    mediaContainer.innerHTML = media.map((item, idx) => {
      if (!item || typeof item.url !== "string") return "";
      const cleanUrl = item.url.trim();
      if (!/^(https:\/\/|\/static\/|\/api\/v1\/cliente\/media\/)/i.test(cleanUrl) || cleanUrl.startsWith("//")) return "";
      const url = escapeClientHtml(cleanUrl);
      const isVid = _isClientVideoUrl(cleanUrl, item.tipo);
      const lbIdx = galleryItems.findIndex(g => g.url === cleanUrl);
      return isVid
        ? `<video src="${url}" controls playsinline preload="metadata" class="client-inline-cab2d861"></video>`
        : `<img src="${url}" alt="${escapeClientHtml(currentSelectedModalProduct.nombre)}" loading="lazy" data-client-action="openDishLightbox" data-client-arg-1="${lbIdx >= 0 ? lbIdx : idx}" data-client-arg-1-type="number" data-client-image-fallback="logo" class="client-inline-b52e33cf">`;
    }).join("");
  }
  const allergenInfo = document.getElementById("modal-product-allergens");
  if (allergenInfo) {
    const declared = getDeclaredAllergens(currentSelectedModalProduct);
    allergenInfo.textContent = declared.length
      ? `Alérgenos declarados: ${declared.join(", ")}. Puede existir contaminación cruzada. Consulta al restaurante si tienes una alergia.`
      : "El restaurante no ha declarado alérgenos para este producto. Consulta al personal si tienes una alergia.";
    allergenInfo.style.display = "block";
  }
  if (document.getElementById("modal-product-notes")) document.getElementById("modal-product-notes").value = "";
  const masterConTodoCheck = document.getElementById("modal-con-todo-check");
  if (masterConTodoCheck) masterConTodoCheck.checked = true;

  // 1. Renderizar Todos los Ingredientes del Producto (para remover / mantener)
  const ingContainer = document.getElementById("modal-ingredients-list");
  let defaultIngredients = ["Carne 150g", "Queso Cheddar", "Tomate", "Cebolla Morada", "Pepinillos", "Salsa Especial"];
  if (currentSelectedModalProduct.ingredientes_json) {
    try {
      const parsed = JSON.parse(currentSelectedModalProduct.ingredientes_json);
      if (Array.isArray(parsed) && parsed.length > 0) defaultIngredients = parsed;
    } catch(e){}
  } else if (currentSelectedModalProduct.descripcion) {
    const splitDesc = currentSelectedModalProduct.descripcion.split(/[,+]/).map(s => s.trim()).filter(s => s.length > 2);
    if (splitDesc.length > 1) defaultIngredients = splitDesc;
  }

  if (ingContainer) {
    let ingHtml = "";
    defaultIngredients.forEach((ing, i) => {
      ingHtml += `
        <label class="ing-toggle-item">
          <span>${clientIcon("check")} Con ${escapeClientHtml(ing)}</span>
          <input type="checkbox" class="dyn-ing-check" data-name="${escapeClientHtml(ing)}" checked data-client-change="handleIngredientChange">
        </label>
      `;
    });
    ingContainer.innerHTML = ingHtml;
  }

  // 2. Renderizar Extras Recomendados Dinámicos según la Categoría del Producto
  const extContainer = document.getElementById("modal-extras-list");
  const catExtras = getProductExtras(currentSelectedModalProduct);
  if (extContainer) {
    let extHtml = catExtras.length ? "" : '<small class="client-inline-5872de20">No hay extras configurados para este plato.</small>';
    catExtras.forEach(ext => {
      const price = Number(ext.precio);
      const priceTxt = price > 0 ? `(${formatPriceDual(price)})` : '(GRATIS)';
      extHtml += `
        <label class="extra-item-row">
          <span>${clientIcon("plus")} ${escapeClientHtml(ext.nombre)} <small class="client-inline-3bda4082">${priceTxt}</small></span>
          <input type="checkbox" class="dyn-extra-check" data-name="${escapeClientHtml(ext.nombre)}" data-price="${price}">
        </label>
      `;
    });
    extContainer.innerHTML = extHtml;
  }

  const editingItem = Number.isInteger(editingCartIndex) ? toonCart[editingCartIndex] : null;
  const promoCustomItem = editingPromoProductId === currentSelectedModalProduct.id
    ? (promoBundleCustomizations[Number(currentSelectedModalProduct.id)] || null)
    : null;
  const activePrefill = (editingItem && editingItem.producto_id === currentSelectedModalProduct.id)
    ? editingItem
    : promoCustomItem;
  if (activePrefill) {
    if (editingItem && editingItem.producto_id === currentSelectedModalProduct.id) {
      currentModalQty = editingItem.cantidad;
      document.getElementById("modal-qty-val").innerText = String(currentModalQty);
    }
    const removedIngredients = (activePrefill.opciones || [])
      .filter(option => option.startsWith("Sin "))
      .map(option => option.slice(4));
    document.querySelectorAll(".dyn-ing-check").forEach(checkbox => {
      checkbox.checked = !removedIngredients.includes(checkbox.dataset.name);
    });
    document.querySelectorAll(".dyn-extra-check").forEach(checkbox => {
      checkbox.checked = (activePrefill.extras || []).includes(checkbox.dataset.name);
    });
    const note = (activePrefill.opciones || []).find(option => option.startsWith("Nota: "));
    const notesInput = document.getElementById("modal-product-notes");
    if (notesInput) notesInput.value = note ? note.slice(6) : "";
    if (addButton) {
      setClientIconLabel(addButton, "save", promoCustomItem ? "GUARDAR EN PROMO" : "GUARDAR CAMBIOS");
    }
  }

  if (mediaContainer) mediaContainer.hidden = !mediaContainer.innerHTML.trim();
  document.getElementById("product-detail-modal").classList.add("open");
}

function setModalHeroMediaDisplay(modalImgEl, modalVideoEl, item, autoplayVideo = false) {
  if (item && item.tipo === "video" && modalVideoEl) {
    if (modalImgEl) {
      modalImgEl.hidden = true;
      modalImgEl.style.display = "none";
    }
    modalVideoEl.hidden = false;
    modalVideoEl.style.display = "block";
    modalVideoEl.src = item.url;
    if (autoplayVideo) modalVideoEl.play?.().catch(() => {});
  } else {
    if (modalVideoEl) {
      modalVideoEl.pause();
      modalVideoEl.removeAttribute("src");
      try { modalVideoEl.load(); } catch {}
      modalVideoEl.hidden = true;
      modalVideoEl.style.display = "none";
    }
    if (modalImgEl) {
      modalImgEl.hidden = false;
      modalImgEl.style.display = "block";
      modalImgEl.dataset.clientImageFallback = "logo";
      modalImgEl.src = item?.url || "/static/img/logo.png";
    }
  }
}

function selectModalHeroSlide(index) {
  if (!currentSelectedModalProduct) return;
  const gallery = _getProductGalleryItems(currentSelectedModalProduct);
  const item = gallery[index];
  if (!item) return;
  modalActiveHeroIndex = index;
  const modalImgEl = document.getElementById("modal-product-img");
  const modalVideoEl = document.getElementById("modal-product-hero-video");
  setModalHeroMediaDisplay(modalImgEl, modalVideoEl, item, true);
  document.querySelectorAll("#modal-product-thumb-strip .dish-thumb-btn").forEach((btn, idx) => {
    btn.classList.toggle("is-active", idx === index);
  });
}

function openProductGalleryFromCard(prodId) {
  const product = (toonProducts || []).find(p => Number(p.id) === Number(prodId));
  if (!product) return;
  openDishLightbox(0, product);
}

function openDishLightbox(startIndex = null, productOverride = null) {
  const targetProduct = productOverride || currentSelectedModalProduct;
  if (!targetProduct) return;
  dishLightboxProduct = targetProduct;
  dishLightboxItems = _getProductGalleryItems(targetProduct);
  const initialIndex = Number.isInteger(startIndex) ? startIndex : modalActiveHeroIndex;
  dishLightboxIndex = Math.max(0, Math.min(dishLightboxItems.length - 1, initialIndex || 0));

  const titleEl = document.getElementById("dish-lightbox-title");
  const priceEl = document.getElementById("dish-lightbox-price");
  const descEl = document.getElementById("dish-lightbox-desc");
  const metaEl = document.getElementById("dish-lightbox-meta");
  if (titleEl) titleEl.textContent = targetProduct.nombre || "Platillo";
  const effectivePrice = Number(targetProduct.precio_promocion) > 0
    ? Number(targetProduct.precio_promocion)
    : Number(targetProduct.precio) || 0;
  if (priceEl) priceEl.innerHTML = formatPriceDual(effectivePrice);
  if (descEl) descEl.textContent = targetProduct.descripcion || "Preparado al instante en Donde David.";

  if (metaEl) {
    let ingredients = [];
    try {
      const parsed = JSON.parse(targetProduct.ingredientes_json || "[]");
      if (Array.isArray(parsed)) ingredients = parsed.filter(Boolean);
    } catch (e) {}
    const allergens = getDeclaredAllergens(targetProduct);
    metaEl.innerHTML = `
      <div>Preparación estimada: <strong>${Number(targetProduct.tiempo_preparacion) || 15} min</strong></div>
      ${Number(targetProduct.puntos_fidelidad) > 0 ? `<div>${clientIcon("gift")} Acumula <strong>${Number(targetProduct.puntos_fidelidad)} pts</strong> por unidad</div>` : ""}
      ${ingredients.length ? `<div><strong>Ingredientes:</strong><div class="dish-lightbox-ing-chips">${ingredients.map(ing => `<span class="dish-lightbox-ing-chip">${escapeClientHtml(ing)}</span>`).join("")}</div></div>` : ""}
      ${allergens.length ? `<div>${clientIcon("circle-alert")} Alérgenos: <strong>${allergens.map(escapeClientHtml).join(", ")}</strong></div>` : ""}
    `;
  }

  renderDishLightboxSlide();
  const modal = document.getElementById("product-gallery-lightbox");
  if (modal) modal.classList.add("open");
}

function renderDishLightboxSlide() {
  const canvas = document.getElementById("dish-lightbox-canvas");
  const counter = document.getElementById("dish-lightbox-counter");
  const thumbs = document.getElementById("dish-lightbox-thumbs");
  const prevBtn = document.getElementById("dish-lightbox-prev");
  const nextBtn = document.getElementById("dish-lightbox-next");
  if (!canvas || !dishLightboxItems.length) return;

  const item = dishLightboxItems[dishLightboxIndex] || dishLightboxItems[0];
  const safeUrl = escapeClientHtml(item.url);
  canvas.innerHTML = item.tipo === "video"
    ? `<video src="${safeUrl}" controls autoplay playsinline></video>`
    : `<img src="${safeUrl}" alt="${escapeClientHtml(dishLightboxProduct?.nombre || "Plato")}" data-client-image-fallback="logo">`;

  if (counter) counter.textContent = `${dishLightboxIndex + 1} / ${dishLightboxItems.length}`;
  const hasMultiple = dishLightboxItems.length > 1;
  if (prevBtn) prevBtn.hidden = !hasMultiple;
  if (nextBtn) nextBtn.hidden = !hasMultiple;
  if (thumbs) {
    thumbs.innerHTML = hasMultiple
      ? dishLightboxItems.map((entry, idx) => `
          <button type="button" class="dish-thumb-btn ${idx === dishLightboxIndex ? "is-active" : ""}" data-client-action="selectDishLightboxSlide" data-client-arg-1="${idx}" data-client-arg-1-type="number" aria-label="Foto ${idx + 1}">
            ${entry.tipo === "video" ? `${clientIcon("video")} Video` : `<img src="${escapeClientHtml(entry.url)}" alt="" data-client-image-fallback="logo">`}
          </button>
        `).join("")
      : "";
  }
}

function stepDishLightbox(delta) {
  if (!dishLightboxItems.length) return;
  dishLightboxIndex = (dishLightboxIndex + delta + dishLightboxItems.length) % dishLightboxItems.length;
  renderDishLightboxSlide();
}

function selectDishLightboxSlide(index) {
  if (!dishLightboxItems[index]) return;
  dishLightboxIndex = index;
  renderDishLightboxSlide();
}

function closeDishLightbox() {
  const modal = document.getElementById("product-gallery-lightbox");
  document.querySelectorAll("#dish-lightbox-canvas video").forEach(v => { try { v.pause(); } catch (e) {} });
  if (modal) modal.classList.remove("open");
}

function orderFromDishLightbox() {
  const prod = dishLightboxProduct;
  closeDishLightbox();
  if (prod && (!currentSelectedModalProduct || Number(currentSelectedModalProduct.id) !== Number(prod.id))) {
    openProductModal(Number(prod.id));
  } else if (prod) {
    document.getElementById("product-detail-modal")?.classList.add("open");
  }
}

function closeProductModal() {
  document.getElementById("product-detail-modal").classList.remove("open");
  const modalVideoEl = document.getElementById("modal-product-hero-video");
  if (modalVideoEl) {
    try { modalVideoEl.pause(); } catch (e) {}
  }
  editingCartIndex = null;
  const reopenPromo = editingPromoProductId !== null && Boolean(activePromoGroup);
  editingPromoProductId = null;
  const addButton = document.getElementById("modal-add-to-cart-btn");
  if (addButton) setClientIconLabel(addButton, "shopping-cart", "AGREGAR AL CARRITO");
  if (reopenPromo) {
    openModal("promo-products-modal");
  }
}

function toggleConTodoIngredients(isConTodo) {
  document.querySelectorAll(".dyn-ing-check").forEach(cb => {
    cb.checked = Boolean(isConTodo);
  });
}

function handleIngredientChange() {
  const allChecks = Array.from(document.querySelectorAll(".dyn-ing-check"));
  const allChecked = allChecks.length > 0 && allChecks.every(cb => cb.checked);
  const masterCheck = document.getElementById("modal-con-todo-check");
  if (masterCheck) masterCheck.checked = allChecked;
}

function adjustModalQty(val) {
  currentModalQty = Math.max(1, currentModalQty + val);
  document.getElementById("modal-qty-val").innerText = currentModalQty;
}

function addModalProductToCart() {
  if (!currentSelectedModalProduct) return;
  const wasEditing = Number.isInteger(editingCartIndex);

  let extraPrice = 0.0;
  let opts = [];
  const selectedExtras = [];

  // Registrar estado de ingredientes: ¡Con Todo! o ingredientes específicos removidos
  const masterCheck = document.getElementById("modal-con-todo-check");
  const uncheckedIngs = Array.from(document.querySelectorAll(".dyn-ing-check:not(:checked)"));
  if (masterCheck && masterCheck.checked && uncheckedIngs.length === 0) {
    opts.push("¡CON TODO!");
  } else {
    uncheckedIngs.forEach(cb => {
      const ingName = cb.getAttribute("data-name");
      opts.push(`Sin ${ingName}`);
    });
  }

  // Registrar extras agregados (marcados)
  document.querySelectorAll(".dyn-extra-check:checked").forEach(cb => {
    const extName = cb.getAttribute("data-name");
    const price = parseFloat(cb.getAttribute("data-price")) || 0.0;
    opts.push(`+ ${extName}`);
    selectedExtras.push(extName);
    extraPrice += price;
  });

  const notesInput = document.getElementById("modal-product-notes");
  if (notesInput && notesInput.value.trim() !== "") {
    opts.push(`Nota: ${notesInput.value.trim()}`);
  }

  if (editingPromoProductId === Number(currentSelectedModalProduct.id) && activePromoGroup) {
    promoBundleCustomizations[Number(currentSelectedModalProduct.id)] = {
      opciones: opts,
      extras: selectedExtras,
      extraPrice: Math.round(extraPrice * 100) / 100
    };
    editingPromoProductId = null;
    document.getElementById("product-detail-modal").classList.remove("open");
    const addButton = document.getElementById("modal-add-to-cart-btn");
    if (addButton) setClientIconLabel(addButton, "shopping-cart", "AGREGAR AL CARRITO");
    renderPromoGroupProductsList(_getActivePromoProducts(activePromoGroup));
    updatePromoModalPricingSummary();
    openModal("promo-products-modal");
    showClientToast(`Personalización aplicada en combo: ${currentSelectedModalProduct.nombre}.`, "success");
    return;
  }

  const basePrice = Number(currentSelectedModalProduct.precio_promocion) > 0
    ? Number(currentSelectedModalProduct.precio_promocion)
    : Number(currentSelectedModalProduct.precio) || 0;
  const unitPrice = basePrice + extraPrice;

  const existingCartItem = (Number.isInteger(editingCartIndex) && toonCart[editingCartIndex]) ? toonCart[editingCartIndex] : null;
  if (existingCartItem && existingCartItem.promo_bundle_seq) {
    const keptQty = existingCartItem.cantidad;
    const baseShare = Number(existingCartItem.promo_base_share_subtotal || 0);
    const updatedSub = Math.round((baseShare + extraPrice * keptQty) * 100) / 100;
    toonCart[editingCartIndex] = {
      ...existingCartItem,
      precio_unitario: Math.round((updatedSub / keptQty) * 100) / 100,
      subtotal: updatedSub,
      opciones: opts,
      extras: selectedExtras,
      promo_extra_unit: Math.round(extraPrice * 100) / 100
    };
    editingCartIndex = null;
  } else {
    const cartItem = {
      producto_id: currentSelectedModalProduct.id,
      nombre: currentSelectedModalProduct.nombre,
      imagen_url: _getProductCardThumb(currentSelectedModalProduct).url,
      precio_unitario: unitPrice,
      cantidad: currentModalQty,
      subtotal: unitPrice * currentModalQty,
      puntos_fidelidad: Math.max(0, Number(currentSelectedModalProduct.puntos_fidelidad) || 0),
      opciones: opts,
      extras: selectedExtras,
      tiempo_preparacion: Number(currentSelectedModalProduct.tiempo_preparacion) || 15
    };
    if (existingCartItem) {
      toonCart[editingCartIndex] = cartItem;
      editingCartIndex = null;
    } else {
      toonCart.push(cartItem);
    }
  }

  updateCartNavBadge();
  closeProductModal();
  showClientToast(wasEditing
    ? `Pedido actualizado: ${currentSelectedModalProduct.nombre}.`
    : `¡Agregado al carrito: ${currentSelectedModalProduct.nombre}!`, "success");
  renderToonCart();
}

function updateCartNavBadge() {
  const totalCount = toonCart.reduce((sum, item) => sum + item.cantidad, 0);
  const totalSum = toonCart.reduce((sum, item) => sum + item.subtotal, 0);

  const cartCount = document.getElementById("client-cart-count");
  if (cartCount) cartCount.textContent = `${totalCount} ${totalCount === 1 ? "artículo" : "artículos"}`;
  const badgeEl = document.getElementById("nav-cart-badge");
  if (badgeEl) badgeEl.innerText = totalCount;

  // Carrito Flotante de Alta Visibilidad (oculto en carrito/checkout para no tapar acciones)
  const floatWidget = document.getElementById("floating-cart-btn");
  if (floatWidget) {
    if (totalCount > 0) {
      floatWidget.innerHTML = `
        <div class="client-inline-9a740d0a">
          <span class="client-inline-002349da">${clientIcon("shopping-cart")}</span>
          <span>VER PEDIDO</span>
          <span class="floating-cart-badge">${totalCount} ${totalCount === 1 ? 'ítem' : 'ítems'}</span>
        </div>
        <div class="client-inline-11742086">$${totalSum.toFixed(2)}</div>
      `;
    }
    syncFloatingCartVisibility();
  }
  persistClientProgress();
}

function renderToonCart() {
  const container = document.getElementById("toon-cart-items");
  if (!container) return;
  if (toonCart.length === 0) {
    selectedTipAmount = 0;
    const tipInput = document.getElementById("checkout-tip-amount");
    if (tipInput) {
      tipInput.value = "";
      tipInput.disabled = true;
    }
    document.querySelectorAll("#cart-tip-pills .tip-pill-btn").forEach(button => {
      button.disabled = true;
    });
    syncCheckoutTipControls();
    updateCartNavBadge();
    container.innerHTML = `
      <div class="dd-empty-state">
        <span class="dd-empty-icon">${clientIcon("shopping-cart", "is-large")}</span>
        <h3 class="dd-empty-title">Tu carrito está vacío</h3>
        <p class="dd-empty-sub">Explora nuestras hamburguesas, combos y promociones para armar tu pedido.</p>
        <button class="btn-gold" data-client-action="showScreen" data-client-arg-1="screen-home">${clientIcon("utensils")} IR AL MENÚ</button>
      </div>
    `;
    renderCartUpsell();
    updateCartPricingView(true);
    return;
  }

  const tipInput = document.getElementById("checkout-tip-amount");
  if (tipInput) tipInput.disabled = false;
  document.querySelectorAll("#cart-tip-pills .tip-pill-btn").forEach(button => {
    button.disabled = false;
  });

  let html = "";
  toonCart.forEach((item, idx) => {
    const image = /^(https:\/\/|\/static\/|\/api\/v1\/cliente\/media\/)/i.test(item.imagen_url || "")
      ? escapeClientHtml(item.imagen_url)
      : "/static/img/logo.png";
    const customizations = [...item.opciones, ...(item.extras || []).map(extra => `Extra: ${extra}`)];
    html += `
      <article class="client-cart-item">
        <img class="client-cart-item-image" src="${image}" alt="" loading="lazy" data-client-image-fallback="logo">
        <div class="client-cart-item-content">
          <div class="client-cart-item-heading">
            <strong>${escapeClientHtml(item.nombre)}</strong>
            <span class="client-cart-item-price">${formatPriceDual(item.subtotal)}</span>
          </div>
          ${item.promo_bundle_seq ? `<span class="client-cart-promo-badge">${clientIcon("gift")} ${escapeClientHtml(item.promo_titulo || "Combo")}</span>` : ""}
          ${customizations.length ? `<ul class="client-cart-item-options">${customizations.map(option => `<li>${escapeClientHtml(option)}</li>`).join("")}</ul>` : '<small class="client-cart-item-options">Preparación estándar</small>'}
          <div class="client-cart-item-actions">
            <div class="client-cart-quantity" aria-label="Cantidad">
              <button type="button" aria-label="Disminuir cantidad" data-client-action="adjustToonCartQuantity" data-client-arg-1="${idx}" data-client-arg-1-type="number" data-client-arg-2="-1" data-client-arg-2-type="number">−</button>
              <strong>${item.cantidad}</strong>
              <button type="button" aria-label="Aumentar cantidad" data-client-action="adjustToonCartQuantity" data-client-arg-1="${idx}" data-client-arg-1-type="number" data-client-arg-2="1" data-client-arg-2-type="number">+</button>
            </div>
            <button type="button" class="client-cart-action" data-client-action="editToonCartItem" data-client-arg-1="${idx}" data-client-arg-1-type="number">Editar</button>
            <button type="button" class="client-cart-action remove" data-client-action="removeToonCartItem" data-client-arg-1="${idx}" data-client-arg-1-type="number">${item.promo_bundle_seq ? "Quitar combo" : "Quitar"}</button>
          </div>
        </div>
      </article>
    `;
  });

  container.innerHTML = html;
  renderCartUpsell();
  updateCartPricingView(true);
}

function updateCartPricingView(renderOrderItems = false) {
  const snap = computeCartPricingSnapshot();
  const discountRow = document.getElementById("cart-discount-row");
  const discountVal = document.getElementById("cart-discount");
  const tipRow = document.getElementById("cart-tip-row");
  const tipVal = document.getElementById("cart-tip");
  if (discountRow) discountRow.style.display = snap.couponDiscount > 0 && toonCart.length ? "flex" : "none";
  if (discountVal) discountVal.innerHTML = `-${formatPriceDual(snap.couponDiscount)}`;
  if (tipRow) tipRow.style.display = snap.tipAmount > 0 && toonCart.length ? "flex" : "none";
  if (tipVal) tipVal.innerHTML = formatPriceDual(snap.tipAmount);

  const setPrice = (id, value) => {
    const element = document.getElementById(id);
    if (element) element.innerHTML = formatPriceDual(value);
  };
  setPrice("cart-subtotal", snap.rawSubtotal);
  setPrice("cart-tax", snap.tax);
  setPrice("cart-delivery-cost", snap.delivCost);
  setPrice("cart-empaque-cost", snap.empaqueCost);
  setPrice("cart-total", snap.total);
  const deliveryRow = document.getElementById("cart-delivery-row");
  const packageRow = document.getElementById("cart-empaque-row");
  if (deliveryRow) deliveryRow.style.display = snap.delivCost > 0 ? "flex" : "none";
  if (packageRow) packageRow.style.display = snap.empaqueCost > 0 ? "flex" : "none";
  updateCheckoutOrderSummary(renderOrderItems, snap);
}

function computeCartPricingSnapshot() {
  const rawSubtotal = Math.round(toonCart.reduce((sum, item) => sum + Number(item.subtotal || 0), 0) * 100) / 100;
  let couponDiscount = 0;
  if (appliedCouponData && Number(appliedCouponData.descuento_pct) > 0) {
    const allowedPids = new Set((appliedCouponData.producto_ids || []).map(Number));
    const eligibleSum = toonCart.reduce((sum, item) => {
      if (item.promo_bundle_seq) return sum;
      if (allowedPids.size && !allowedPids.has(Number(item.producto_id))) return sum;
      return sum + Number(item.subtotal || 0);
    }, 0);
    couponDiscount = Math.round(eligibleSum * (Number(appliedCouponData.descuento_pct) / 100) * 100) / 100;
  }
  const netSubtotal = Math.round(Math.max(0, rawSubtotal - couponDiscount) * 100) / 100;
  const tax = Math.round(netSubtotal * (checkoutTaxRate / 100) * 100) / 100;
  const type = document.getElementById("checkout-type")?.value || "mesa";
  const hasItems = toonCart.length > 0;
  const delivCost = hasItems && type === "delivery" ? checkoutDeliveryFee : 0.0;
  const empaqueCost = hasItems && type === "llevar" ? checkoutPackageFee : 0.0;
  const tipAmount = hasItems ? Math.round(selectedTipAmount * 100) / 100 : 0;
  const total = Math.round((netSubtotal + tax + delivCost + empaqueCost + tipAmount) * 100) / 100;
  return { rawSubtotal, couponDiscount, netSubtotal, tax, delivCost, empaqueCost, tipAmount, total };
}

function syncCheckoutTipControls() {
  document.querySelectorAll("#cart-tip-pills .tip-pill-btn").forEach(btn => {
    btn.classList.toggle("is-active", Number(btn.dataset.tipAmount) === selectedTipAmount);
  });
}

function setCheckoutTipAmount(amount) {
  const value = Number(amount);
  if (!Number.isFinite(value) || value < 0) {
    throw new TypeError("El monto de propina debe ser un número igual o mayor a cero.");
  }
  selectedTipAmount = Math.round(value * 100) / 100;
  const input = document.getElementById("checkout-tip-amount");
  if (input) {
    input.value = selectedTipAmount ? selectedTipAmount.toFixed(2) : "";
    input.setCustomValidity("");
    input.removeAttribute("aria-invalid");
  }
  const status = document.getElementById("checkout-tip-status");
  if (status) status.textContent = "Escribe un monto o selecciona uno sugerido.";
  syncCheckoutTipControls();
  updateCartPricingView();
  updateCheckoutAmountHint(false);
}

function updateCheckoutTipAmountFromInput(rawAmount) {
  const input = document.getElementById("checkout-tip-amount");
  const status = document.getElementById("checkout-tip-status");
  const value = String(rawAmount || "").trim();
  if (!value) {
    selectedTipAmount = 0;
    if (input) {
      input.setCustomValidity("");
      input.removeAttribute("aria-invalid");
    }
    if (status) status.textContent = "Escribe un monto o selecciona uno sugerido.";
  } else {
    const amount = Number(value);
    if (!Number.isFinite(amount) || amount < 0) {
      selectedTipAmount = 0;
      if (input) {
        input.setCustomValidity("Ingresa un monto de propina igual o mayor a cero.");
        input.setAttribute("aria-invalid", "true");
      }
      if (status) status.textContent = "El monto debe ser igual o mayor a cero.";
    } else {
      selectedTipAmount = Math.round(amount * 100) / 100;
      if (input) {
        input.setCustomValidity("");
        input.removeAttribute("aria-invalid");
      }
      if (status) status.textContent = "Escribe un monto o selecciona uno sugerido.";
    }
  }
  syncCheckoutTipControls();
  updateCartPricingView();
  updateCheckoutAmountHint(false);
}

async function applyCheckoutCoupon() {
  const input = document.getElementById("checkout-coupon-code");
  const statusEl = document.getElementById("checkout-coupon-status");
  const code = (input?.value || "").trim();
  if (!code) {
    appliedCouponData = null;
    if (statusEl) statusEl.textContent = "";
    updateCartPricingView();
    updateCheckoutAmountHint(false);
    return;
  }
  try {
    const res = await fetch("/api/v1/cliente/cupones/validar", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        codigo_cupon: code,
        producto_ids: toonCart.map(item => Number(item.producto_id))
      })
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.detail || "Cupón inválido.");
    appliedCouponData = data;
    if (statusEl) {
      setClientIconLabel(statusEl, "circle-check", `Cupón ${data.codigo_cupon} aplicado (-${Number(data.descuento_pct)}% OFF)`);
    }
    showClientToast(`Cupón ${data.codigo_cupon} aplicado (-${Number(data.descuento_pct)}%).`, "success");
  } catch (err) {
    appliedCouponData = null;
    if (statusEl) setClientIconLabel(statusEl, "circle-x", err.message);
    showClientToast(err.message, "warning");
  }
  updateCartPricingView();
  updateCheckoutAmountHint(false);
}

function renderCartUpsell() {
  const section = document.getElementById("cart-upsell-section");
  const grid = document.getElementById("cart-upsell-grid");
  if (!section || !grid) return;
  if (!toonCart.length || !Array.isArray(toonProducts) || !toonProducts.length) {
    section.hidden = true;
    grid.innerHTML = "";
    return;
  }
  const inCartIds = new Set(toonCart.map(i => Number(i.producto_id)));
  const complementCategoryKeywords = ["acompan", "helado", "postre", "bebida"];
  const normalizeCategoryName = value => String(value || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
  const complementCatIds = new Set(
    (toonCategories || [])
      .filter(category => complementCategoryKeywords.some(keyword =>
        normalizeCategoryName(category.nombre).includes(keyword)
      ))
      .map(c => Number(c.id))
  );
  const candidates = toonProducts.filter(p =>
    p && p.activo !== false && p.disponible !== false && Number(p.stock || 0) > 0
    && !inCartIds.has(Number(p.id))
    && complementCatIds.has(Number(p.categoria_id))
  );
  const picks = candidates.slice(0, 4);
  if (!picks.length) {
    section.hidden = true;
    grid.innerHTML = "";
    return;
  }
  section.hidden = false;
  grid.innerHTML = picks.map(p => {
    const price = Number(p.precio_promocion || p.precio || 0);
    const img = _getProductCardThumb(p).url;
    return `
      <div class="cart-upsell-card">
        <img src="${escapeClientHtml(img)}" alt="${escapeClientHtml(p.nombre)}" data-client-image-fallback="logo">
        <strong class="client-inline-b5b85336">${escapeClientHtml(p.nombre)}</strong>
        <span class="client-inline-548c3e0d">$${price.toFixed(2)}</span>
        <button type="button" class="btn-gold client-inline-1523c99e"  data-client-action="addUpsellProduct" data-client-arg-1="${Number(p.id)}" data-client-arg-1-type="number">+ Agregar</button>
      </div>
    `;
  }).join("");
}

function addUpsellProduct(prodId) {
  const prod = toonProducts.find(p => Number(p.id) === Number(prodId));
  if (!prod || prod.disponible === false || Number(prod.stock || 0) <= 0) return;
  const price = Number(prod.precio_promocion || prod.precio || 0);
  toonCart.push({
    producto_id: Number(prod.id),
    nombre: prod.nombre,
    imagen_url: _getProductCardThumb(prod).url,
    precio_unitario: price,
    cantidad: 1,
    subtotal: price,
    puntos_fidelidad: Math.max(0, Number(prod.puntos_fidelidad) || 0),
    opciones: [],
    extras: [],
    tiempo_preparacion: Number(prod.tiempo_preparacion) || 15
  });
  updateCartNavBadge();
  renderToonCart();
  showClientToast(`${prod.nombre} agregado al pedido.`, "success");
}

function removeToonCartItem(idx) {
  const target = toonCart[idx];
  if (!target) return;
  if (target.promo_bundle_seq) {
    toonCart = toonCart.filter(item => item.promo_bundle_seq !== target.promo_bundle_seq);
    showClientToast("Combo promocional eliminado del carrito.", "info");
  } else {
    toonCart.splice(idx, 1);
  }
  updateCartNavBadge();
  renderToonCart();
}

function _recalculatePromoBundleInCart(seq, nextQty) {
  const bundleItems = toonCart.filter(item => item.promo_bundle_seq === seq);
  if (!bundleItems.length) return;
  const promoId = Number(bundleItems[0].promo_id);
  const promo = (toonPromos || []).find(p => Number(p.id) === promoId);
  if (promo && Number(promo.precio_global) > 0) {
    const customsMap = {};
    const resolvedProducts = [];
    bundleItems.forEach(item => {
      const prod = (toonProducts || []).find(p => Number(p.id) === Number(item.producto_id))
        || { id: item.producto_id, nombre: item.nombre, precio: item.precio_unitario };
      resolvedProducts.push(prod);
      customsMap[Number(item.producto_id)] = {
        opciones: item.opciones || [],
        extras: item.extras || [],
        extraPrice: Number(item.promo_extra_unit || 0)
      };
    });
    const allocs = _computePromoBundleAllocations(promo, resolvedProducts, nextQty, customsMap);
    bundleItems.forEach((item, i) => {
      const alloc = allocs[i];
      item.cantidad = nextQty;
      item.promo_base_share_subtotal = alloc.allocBase;
      item.subtotal = alloc.lineSubtotal;
      item.precio_unitario = alloc.unitPrice;
    });
  } else {
    bundleItems.forEach(item => {
      const prevQty = Math.max(1, Number(item.cantidad) || 1);
      const baseUnit = Number(item.promo_base_share_subtotal || 0) / prevQty;
      const newBase = Math.round(baseUnit * nextQty * 100) / 100;
      const extraUnit = Number(item.promo_extra_unit || 0);
      item.cantidad = nextQty;
      item.promo_base_share_subtotal = newBase;
      item.subtotal = Math.round((newBase + extraUnit * nextQty) * 100) / 100;
      item.precio_unitario = Math.round((item.subtotal / nextQty) * 100) / 100;
    });
  }
}

function adjustToonCartQuantity(index, amount) {
  const item = toonCart[index];
  if (!item) return;
  if (item.promo_bundle_seq) {
    const nextQty = Math.max(1, Math.min(20, item.cantidad + amount));
    _recalculatePromoBundleInCart(item.promo_bundle_seq, nextQty);
  } else {
    item.cantidad = Math.max(1, Math.min(99, item.cantidad + amount));
    item.subtotal = item.precio_unitario * item.cantidad;
  }
  updateCartNavBadge();
  renderToonCart();
}

function editToonCartItem(index) {
  const item = toonCart[index];
  if (!item) return;
  const product = toonProducts.find(candidate => candidate.id === item.producto_id);
  if (!product || !product.activo || !product.disponible) {
    showClientToast("Este producto ya no está disponible para editar; puedes quitarlo del pedido.", "warning");
    return;
  }
  editingCartIndex = index;
  openProductModal(item.producto_id);
}

function setCheckoutModalityQuick(mode) {
  const select = document.getElementById("checkout-type");
  if (!select) return;
  if (isTableQrSession && currentDetectedMesa) mode = "mesa";
  select.value = mode;
  selectedModality = mode;
  updateCheckoutModalityVisibility();
  toggleCheckoutFields();
}

function updateCheckoutModalityVisibility() {
  const section = document.getElementById("checkout-modality-section");
  const select = document.getElementById("checkout-type");
  const isQrMesa = Boolean(isTableQrSession && currentDetectedMesa);
  if (isQrMesa && select) {
    select.value = "mesa";
    selectedModality = "mesa";
  }
  if (section) section.hidden = isQrMesa;
  const heading = document.querySelector("#screen-checkout-delivery .checkout-heading h2");
  if (heading) {
    heading.textContent = isQrMesa
      ? `Tu pedido para la Mesa #${currentDetectedMesa}`
      : "¿Cómo recibirás tu pedido?";
  }
}

function toggleCheckoutFields() {
  updateCheckoutModalityVisibility();
  const type = document.getElementById("checkout-type").value;
  document.querySelectorAll("#checkout-mode-pills .checkout-mode-pill").forEach(btn => {
    const isActive = btn.getAttribute("data-mode") === type;
    btn.classList.toggle("is-active", isActive);
    btn.setAttribute("aria-pressed", String(isActive));
  });
  const sectionMesa = document.getElementById("section-checkout-mesa");
  const sectionDelivery = document.getElementById("section-checkout-delivery");
  const deliveryRow = document.getElementById("cart-delivery-row");
  const empaqueRow = document.getElementById("cart-empaque-row");
  const takeawayNote = document.getElementById("checkout-takeaway-note");
  const deliveryFields = [
    document.getElementById("deliv-nombre"),
    document.getElementById("deliv-telefono"),
    document.getElementById("deliv-direccion")
  ].filter(Boolean);
  deliveryFields.forEach(field => {
    field.required = type === "delivery";
  });

  if (type === "mesa") {
    sectionMesa.style.display = "block";
    sectionDelivery.style.display = "none";
    if (takeawayNote) takeawayNote.hidden = true;
    if (deliveryRow) deliveryRow.style.display = "none";
    if (empaqueRow) empaqueRow.style.display = "none";
  } else if (type === "delivery") {
    sectionMesa.style.display = "none";
    sectionDelivery.style.display = "block";
    if (takeawayNote) takeawayNote.hidden = true;
    if (deliveryRow) deliveryRow.style.display = "flex";
    if (empaqueRow) empaqueRow.style.display = "none";
  } else {
    sectionMesa.style.display = "none";
    sectionDelivery.style.display = "none";
    if (takeawayNote) takeawayNote.hidden = false;
    if (deliveryRow) deliveryRow.style.display = "none";
    if (empaqueRow) empaqueRow.style.display = "flex";
  }
  updateCartPricingView();
  updateCheckoutPaymentFields({ updateSummary: false });
  updateCheckoutProgress();
}

function syncMesaPaymentMode(mode) {
  const normalized = mode === "PAGAR_DESPUES" ? "PAGAR_DESPUES" : "PAGAR_ANTES";
  selectedMesaPaymentMode = normalized;
  document.querySelectorAll('input[name="modo_pago"]').forEach(radio => {
    radio.checked = radio.value === normalized;
  });
  updateCheckoutPaymentFields({ updateSummary: false });
  updateCheckoutOrderSummary();
  updateCheckoutProgress();
}

function updateCheckoutPaymentFields({ updateSummary = true } = {}) {
  const method = document.getElementById("checkout-payment")?.value || "Efectivo";
  const selectedMode = document.querySelector('input[name="modo_pago"]:checked')?.value || selectedMesaPaymentMode || "PAGAR_ANTES";
  selectedMesaPaymentMode = selectedMode;
  const orderType = document.getElementById("checkout-type")?.value;
  const isDelivery = orderType === "delivery";
  const deferredPayment = orderType === "mesa" && selectedMode === "PAGAR_DESPUES";
  const currencyGroup = document.getElementById("checkout-currency-group");
  const referenceGroup = document.getElementById("checkout-payment-reference-group");
  const currencySelect = document.getElementById("checkout-currency");
  const referenceInput = document.getElementById("checkout-payment-reference");
  const bankInfo = document.getElementById("checkout-payment-bank-details");
  const methodGroup = document.getElementById("checkout-payment-method-group");
  const instructions = document.getElementById("checkout-payment-instructions");
  const paymentSection = document.querySelector("#screen-checkout .checkout-pay-section");
  const deferredNote = document.getElementById("checkout-deferred-payment-note");
  const paymentTitle = document.querySelector("#screen-checkout .checkout-heading h2");
  const paymentSubtitle = document.querySelector("#screen-checkout .checkout-pay-section .checkout-step-title small");
  if (!currencyGroup || !referenceGroup || !currencySelect || !referenceInput) return;

  const isMobilePay = method === "Pago Móvil";
  const bankDetailsConfigured = Boolean(pagoMovilConfig.banco && pagoMovilConfig.telefono && pagoMovilConfig.rif && pagoMovilConfig.titular);
  if (paymentTitle) paymentTitle.textContent = deferredPayment
    ? "Confirma tu cuenta abierta"
    : "Revisa y confirma tu pedido";
  if (paymentSubtitle) {
    paymentSubtitle.textContent = isDelivery
      ? "Elige cómo pagarás. Efectivo o punto de venta se pagan al repartidor; Caja concilia el pago al regresar. Pago Móvil requiere validación de Caja."
      : "Elige una opción. Si pagas en Caja, el pedido pasa a cocina cuando el personal confirme el cobro.";
  }
  const paymentOptions = {
    "Efectivo": isDelivery ? "Efectivo al recibir (USD o Bs.)" : "Efectivo (USD o Bs.)",
    "Punto de Venta": isDelivery ? "Punto de venta con repartidor (USD)" : "Punto de venta en Caja",
    "Pago Móvil": "Pago Móvil (verificación manual de Caja)"
  };
  const methodSelect = document.getElementById("checkout-payment");
  if (methodSelect) {
    Array.from(methodSelect.options).forEach(option => {
      if (paymentOptions[option.value]) option.textContent = paymentOptions[option.value];
    });
  }
  if (paymentSection) paymentSection.style.display = deferredPayment ? "none" : "block";
  if (deferredNote) deferredNote.hidden = !deferredPayment;
  referenceGroup.style.display = !deferredPayment && isMobilePay ? "block" : "none";
  if (bankInfo) {
    bankInfo.hidden = true;
    if (isMobilePay && !bankDetailsConfigured) {
      bankInfo.textContent = "Pago Móvil no está disponible: el restaurante aún no configuró los datos bancarios.";
    }
  }
  currencyGroup.style.display = !deferredPayment && method !== "Punto de Venta" ? "block" : "none";
  if (isMobilePay) currencySelect.value = "VES";
  if (method === "Punto de Venta") currencySelect.value = "USD";
  currencySelect.disabled = deferredPayment || isMobilePay || method === "Punto de Venta";
  referenceInput.required = !deferredPayment && isMobilePay;
  if (methodSelect) methodSelect.disabled = deferredPayment;
  if (methodGroup) methodGroup.style.display = deferredPayment ? "none" : "block";
  if (instructions) instructions.hidden = deferredPayment;
  if (deferredPayment) {
    if (bankInfo) bankInfo.style.display = "none";
    const hint = document.getElementById("checkout-payment-hint");
    if (hint) hint.textContent = "Cuenta abierta en esta mesa. El pedido pasa a cocina; al finalizar, paga con Caja.";
    updateCheckoutSubmitButton();
    return;
  }
  updateCheckoutAmountHint(updateSummary);
  updateCheckoutSubmitButton();
}

function updateCheckoutSubmitButton() {
  const button = document.getElementById("checkout-summary-continue-button");
  if (!button) return;
  const orderType = document.getElementById("checkout-type")?.value;
  const paymentMode = document.querySelector('input[name="modo_pago"]:checked')?.value || selectedMesaPaymentMode;
  const deferredPayment = orderType === "mesa" && paymentMode === "PAGAR_DESPUES";
  const method = document.getElementById("checkout-payment")?.value || "Efectivo";
  button.textContent = deferredPayment
    ? "CONFIRMAR CUENTA ABIERTA · ENVIAR A COCINA →"
    : orderType === "delivery" && ["Efectivo", "Punto de Venta"].includes(method)
      ? "CONFIRMAR PEDIDO · PAGAR AL RECIBIR →"
    : method === "Pago Móvil"
      ? "ENVIAR COMPROBANTE · CONFIRMAR PEDIDO →"
      : "CONFIRMAR PEDIDO · PAGAR EN CAJA →";
  button.setAttribute(
    "aria-describedby",
    deferredPayment ? "checkout-deferred-payment-note" : "checkout-payment-hint"
  );
}

function updateCheckoutAmountHint(updateSummary = true) {
  const hint = document.getElementById("checkout-payment-hint");
  if (!hint) return;
  const method = document.getElementById("checkout-payment")?.value || "Efectivo";
  const currency = document.getElementById("checkout-currency")?.value || "USD";
  const snap = computeCartPricingSnapshot();
  const total = snap.total;
  if (updateSummary) updateCheckoutOrderSummary();
  const paymentInstructions = document.getElementById("checkout-payment-instructions");
  if (paymentInstructions) paymentInstructions.hidden = method !== "Pago Móvil";
  if (method === "Pago Móvil") {
    const required = Number.isFinite(tasaCambioBs) ? (total * tasaCambioBs).toFixed(2) : null;
    hint.textContent = required
      ? `Envía Bs. ${required}, copia la referencia que te entrega tu banco e ingrésala aquí. Caja verificará manualmente antes de liberar el pedido a cocina.`
      : "La tasa BCV no está disponible; Pago Móvil no puede calcularse ahora.";
    renderMobilePaymentInstructions(required);
    return;
  }
  renderMobilePaymentInstructions(null);
  if (document.getElementById("checkout-type")?.value === "delivery") {
    const formattedAmount = currency === "VES"
      ? Number.isFinite(tasaCambioBs) ? `Bs. ${(total * tasaCambioBs).toFixed(2)}` : "Bs. —"
      : `$${total.toFixed(2)}`;
    hint.textContent = method === "Punto de Venta"
      ? `El repartidor cobrará ${formattedAmount} en el terminal al entregar. Caja conciliará el pago cuando regrese el repartidor.`
      : `Paga ${formattedAmount} en efectivo al repartidor al recibir el pedido. Caja conciliará el monto cuando el repartidor regrese.`;
    return;
  }
  if (method === "Punto de Venta") {
    hint.textContent = "Paga en el punto de venta de Caja. El pedido solo pasará a cocina después de que el personal confirme el cobro.";
    return;
  }
  hint.textContent = currency === "VES" && Number.isFinite(tasaCambioBs)
    ? `Paga en Caja: ${currency === "VES" ? `Bs. ${(total * tasaCambioBs).toFixed(2)}` : `$${total.toFixed(2)}`}. El pedido pasa a cocina cuando Caja confirme el efectivo.`
    : "Paga en Caja al retirar o antes de preparar. El pedido pasa a cocina cuando Caja confirme el efectivo.";
}

function renderMobilePaymentInstructions(amountInBolivares) {
  const container = document.getElementById("checkout-payment-instructions");
  if (!container) return;
  const bank = pagoMovilConfig.banco;
  const details = [
    ["Banco", bank],
    ["Teléfono", pagoMovilConfig.telefono],
    ["RIF", pagoMovilConfig.rif],
    ["Titular", pagoMovilConfig.titular],
  ];
  const rateInfo = document.getElementById("checkout-rate-info")?.textContent || "";
  container.innerHTML = `
    <h3>Pago Móvil: pasos sencillos</h3>
    ${bank && pagoMovilConfig.telefono && pagoMovilConfig.rif && pagoMovilConfig.titular
      ? ""
      : '<p class="checkout-payment-warning">El restaurante aún no ha configurado todos los datos de Pago Móvil. Selecciona otra forma de pago o consulta con Caja.</p>'}
    <ol>
      <li>Copia los datos y realiza la transferencia desde tu banco.</li>
      <li>Envía el monto exacto indicado abajo.</li>
      <li>Escribe el número de referencia en el campo siguiente.</li>
      <li>Caja verificará el pago manualmente antes de enviarlo a cocina.</li>
    </ol>
    <div class="checkout-copy-list">
      ${details.map(([label, value]) => `
        <div class="checkout-copy-row"><span><small>${label}</small><strong>${escapeClientHtml(value || "No configurado")}</strong></span>
          ${value ? `<button type="button" data-copy-value="${escapeClientHtml(value)}" data-copy-label="${label}">Copiar</button>` : ""}
        </div>
      `).join("")}
      <div class="checkout-copy-row amount"><span><small>Monto exacto a enviar</small><strong>${amountInBolivares ? `Bs. ${amountInBolivares}` : "Tasa no disponible"}</strong></span>
        ${amountInBolivares ? `<button type="button" data-copy-value="${amountInBolivares}" data-copy-label="Monto">Copiar</button>` : ""}
      </div>
    </div>
    <small class="checkout-rate-note">${escapeClientHtml(rateInfo)}</small>
  `;
}

async function copyCheckoutValue(value, label) {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(String(value));
    } else {
      const input = document.createElement("textarea");
      input.value = String(value);
      input.setAttribute("readonly", "");
      input.style.position = "fixed";
      input.style.opacity = "0";
      document.body.appendChild(input);
      input.select();
      const copied = document.execCommand("copy");
      input.remove();
      if (!copied) throw new Error("El navegador no permitió copiar el dato.");
    }
    showClientToast(`${label} copiado.`, "success");
  } catch (error) {
    console.error("No se pudo copiar el dato de Pago Móvil.", error);
    showClientToast("No se pudo copiar. Mantén presionado el dato para seleccionarlo.", "warning");
  }
}

function updateCheckoutOrderSummary(renderCartItems = false, pricingSnapshot = null) {
  const snap = pricingSnapshot || computeCartPricingSnapshot();
  const subtotal = snap.rawSubtotal;
  const tax = snap.tax;
  const type = document.getElementById("checkout-type")?.value || "mesa";
  const deliveryFee = snap.delivCost;
  const packageFee = snap.empaqueCost;
  const total = snap.total;
  const destinationSummary = document.getElementById("checkout-summary-destination");
  if (destinationSummary) {
    const destinationIcon = type === "mesa" ? "utensils" : type === "delivery" ? "bike" : "shopping-bag";
    const destination = type === "mesa"
      ? `Pedido en mesa · ${document.getElementById("checkout-mesa-name")?.textContent.trim() || `Mesa #${currentDetectedMesa || 1}`}`
      : type === "delivery"
        ? `Delivery · ${document.getElementById("deliv-direccion")?.value.trim() || "Dirección pendiente"}`
        : "Retiro en mostrador";
    const paymentMode = document.querySelector('input[name="modo_pago"]:checked')?.value;
    destinationSummary.innerHTML = `${clientIcon(destinationIcon)} <strong>${escapeClientHtml(destination)}</strong>${
      type === "delivery" && document.getElementById("deliv-nombre")?.value.trim()
        ? `<small>Recibe: ${escapeClientHtml(document.getElementById("deliv-nombre").value.trim())}</small>`
        : ""
    }${
      type === "mesa"
        ? `<small>${paymentMode === "PAGAR_DESPUES"
          ? "Cuenta abierta: pagarás en Caja al finalizar."
          : "Pagar antes: el pedido pasa a cocina cuando Caja confirme el cobro."}</small>`
        : ""
    }`;
  }
  const cartSummary = document.getElementById("checkout-cart-items");
  if (cartSummary && renderCartItems) {
    cartSummary.innerHTML = toonCart.length
      ? toonCart.map(item => `<div class="checkout-item-row"><span>${escapeClientHtml(item.nombre)} × ${item.cantidad}</span><strong>${formatPriceDual(item.subtotal)}</strong></div>`).join("")
      : '<p class="checkout-empty-cart">No hay productos en el pedido.</p>';
  }
  const earnedPoints = toonCart.reduce(
    (sum, item) => sum + (Math.max(0, Number(item.puntos_fidelidad) || 0) * item.cantidad),
    0
  );
  const values = {
    "checkout-summary-subtotal": subtotal,
    "checkout-summary-discount": snap.couponDiscount,
    "checkout-summary-tax": tax,
    "checkout-summary-delivery": deliveryFee,
    "checkout-summary-package": packageFee,
    "checkout-summary-tip": snap.tipAmount,
    "checkout-summary-total": total,
  };
  Object.entries(values).forEach(([id, value]) => {
    const element = document.getElementById(id);
    if (element) {
      element.innerHTML = id === "checkout-summary-discount" ? `-${formatPriceDual(value)}` : formatPriceDual(value);
    }
  });
  const discountRow = document.getElementById("checkout-summary-discount-row");
  const tipRow = document.getElementById("checkout-summary-tip-row");
  const deliveryRow = document.getElementById("checkout-summary-delivery-row");
  const packageRow = document.getElementById("checkout-summary-package-row");
  if (discountRow) discountRow.style.display = snap.couponDiscount > 0 ? "flex" : "none";
  if (tipRow) tipRow.style.display = snap.tipAmount > 0 ? "flex" : "none";
  if (deliveryRow) deliveryRow.style.display = deliveryFee > 0 ? "flex" : "none";
  if (packageRow) packageRow.style.display = packageFee > 0 ? "flex" : "none";
  const pointsSummary = document.getElementById("checkout-summary-points");
  if (pointsSummary) {
    pointsSummary.textContent = `Puntos estimados al pagar: ${earnedPoints}${earnedPoints ? " (se acreditan cuando Caja confirma el pago)" : ""}`;
  }
  updateCheckoutSubmitButton();
}

let mobilePayScreenshotUrl = "";
let mobilePayOcrResult = null;

function sanitizeFourDigitRef(inputEl) {
  if (!inputEl) return;
  inputEl.value = String(inputEl.value || "").replace(/\D/g, "").slice(0, 4);
}

function parseClientOcrAmount(value) {
  let raw = String(value || "").replace(/[^0-9.,]/g, "");
  if (!raw) return null;
  if (raw.includes(",") && raw.includes(".")) {
    const decimalSeparator = raw.lastIndexOf(",") > raw.lastIndexOf(".") ? "," : ".";
    const groupingSeparator = decimalSeparator === "," ? "." : ",";
    raw = raw.split(groupingSeparator).join("").replace(decimalSeparator, ".");
  } else if (raw.includes(",") || raw.includes(".")) {
    const separator = raw.includes(",") ? "," : ".";
    const parts = raw.split(separator);
    const fraction = parts.pop();
    raw = parts.join("") + (fraction.length <= 2 ? `.${fraction}` : fraction);
  }
  const amount = Number(raw);
  return Number.isFinite(amount) && amount >= 0 ? amount : null;
}

function normalizeClientPaymentIdentity(value) {
  let identity = String(value || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
  if (/^58\d{10,}$/.test(identity)) identity = `0${identity.slice(2)}`;
  return identity;
}

function getMobilePaymentOcrMismatch(ocr = mobilePayOcrResult) {
  if (!ocr || typeof ocr !== "object") return "";
  const detectedReference = String(ocr.referencia_4_digitos || "").replace(/\D/g, "").slice(-4);
  const enteredReference = document.getElementById("checkout-payment-reference")?.value.trim();
  if (detectedReference && enteredReference && detectedReference !== enteredReference) {
    return "La referencia ingresada no coincide con la que se lee en la captura.";
  }
  const detectedAmount = parseClientOcrAmount(ocr.monto_detectado);
  if (detectedAmount !== null && Number.isFinite(tasaCambioBs)) {
    const expectedAmount = Math.round(computeCartPricingSnapshot().total * tasaCambioBs * 100) / 100;
    if (Math.abs(detectedAmount - expectedAmount) > 0.02) {
      return `La captura muestra Bs. ${detectedAmount.toFixed(2)}; el total correcto es Bs. ${expectedAmount.toFixed(2)}.`;
    }
  }
  const detectedPhone = normalizeClientPaymentIdentity(ocr.telefono_destino_detectado);
  const configuredPhone = normalizeClientPaymentIdentity(pagoMovilConfig.telefono);
  if (detectedPhone && configuredPhone && detectedPhone !== configuredPhone) {
    return "El teléfono destino de la captura no coincide con el registrado por el restaurante.";
  }
  const detectedRif = normalizeClientPaymentIdentity(ocr.rif_destino_detectado);
  const configuredRif = normalizeClientPaymentIdentity(pagoMovilConfig.rif);
  if (detectedRif && configuredRif && detectedRif !== configuredRif) {
    return "El RIF destino de la captura no coincide con el registrado por el restaurante.";
  }
  return "";
}

async function uploadMobilePaymentScreenshot(event) {
  const file = event?.target?.files?.[0];
  if (!file) return;
  const ocrStatusEl = document.getElementById("checkout-pm-ocr-status");
  const previewEl = document.getElementById("checkout-pm-screenshot-preview");
  if (ocrStatusEl) {
    ocrStatusEl.hidden = false;
    ocrStatusEl.textContent = "Subiendo captura y analizando comprobante con OCR...";
  }
  const formData = new FormData();
  formData.append("file", file);
  try {
    const res = await fetch("/api/v1/cliente/pago-movil/captura", {
      method: "POST",
      body: formData
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.detail || "No se pudo subir la captura del Pago Móvil.");
    mobilePayScreenshotUrl = data.url || "";
    mobilePayOcrResult = data.ocr || null;
    if (previewEl && mobilePayScreenshotUrl) {
      previewEl.src = mobilePayScreenshotUrl;
      previewEl.hidden = false;
    }
    const ocr = data.ocr || {};
    const bankSelect = document.getElementById("checkout-payment-bank");
    const refInput = document.getElementById("checkout-payment-reference");
    if (bankSelect && !bankSelect.value && ocr.banco_detectado) {
      const opt = Array.from(bankSelect.options).find(o =>
        o.value && ocr.banco_detectado.toLowerCase().includes(o.value.toLowerCase())
      );
      if (opt) bankSelect.value = opt.value;
    }
    if (refInput && !refInput.value && ocr.referencia_4_digitos) {
      refInput.value = String(ocr.referencia_4_digitos).replace(/\D/g, "").slice(-4);
    }
    const mismatch = getMobilePaymentOcrMismatch(ocr);
    if (ocrStatusEl) {
      const parts = [];
      if (ocr.banco_detectado) parts.push(`Banco detectado: ${ocr.banco_detectado}`);
      if (ocr.referencia_4_digitos) parts.push(`Ref. (últimos 4): ${ocr.referencia_4_digitos}`);
      if (ocr.monto_detectado) parts.push(`Monto: Bs. ${ocr.monto_detectado}`);
      setClientIconLabel(ocrStatusEl, mismatch ? "circle-alert" : "circle-check",
        mismatch || (parts.length ? `OCR: ${parts.join(" · ")}` : `Captura cargada (${ocr.mensaje || "lista para revisión en Caja"}).`));
    }
    persistClientProgress();
    showClientToast(mismatch || "Captura de Pago Móvil cargada correctamente.", mismatch ? "warning" : "success");
  } catch (err) {
    mobilePayScreenshotUrl = "";
    mobilePayOcrResult = null;
    if (previewEl) {
      previewEl.hidden = true;
      previewEl.removeAttribute("src");
    }
    if (ocrStatusEl) {
      ocrStatusEl.hidden = false;
      setClientIconLabel(ocrStatusEl, "circle-alert", err.message || "Error al procesar la captura.");
    }
    showClientToast(err.message || "Error subiendo captura.", "danger");
  }
}

async function submitFinalOrder() {
  if (isSubmittingClientOrder) return;
  if (toonCart.length === 0) {
    showClientToast("Tu carrito está vacío. Agrega productos primero.", "warning");
    return;
  }

  const orderType = document.getElementById("checkout-type").value;
  if (!validateCheckoutDelivery()) {
    showScreen("screen-checkout-delivery");
    return;
  }
  const selectedModoPago = orderType === "mesa"
    ? (document.querySelector('input[name="modo_pago"]:checked')?.value || "PAGAR_ANTES")
    : "PAGAR_ANTES";
  const deferredPayment = orderType === "mesa" && selectedModoPago === "PAGAR_DESPUES";
  const paymentMethod = deferredPayment ? null : document.getElementById("checkout-payment").value;
  const paymentCurrency = deferredPayment ? "USD" : document.getElementById("checkout-currency").value;
  const bankSelect = document.getElementById("checkout-payment-bank");
  const bankOrigin = deferredPayment || !bankSelect ? "" : bankSelect.value.trim();
  const paymentReference = deferredPayment ? "" : document.getElementById("checkout-payment-reference").value.trim();

  if (!deferredPayment && paymentMethod === "Pago Móvil") {
    if (!Number.isFinite(tasaCambioBs)) {
      showClientToast("Pago Móvil requiere una tasa BCV disponible.", "warning");
      return;
    }
    if (!bankOrigin) {
      showClientToast("Selecciona el banco origen de tu Pago Móvil.", "warning");
      bankSelect?.focus();
      return;
    }
    if (!/^\d{4}$/.test(paymentReference)) {
      showClientToast("Ingresa exactamente los últimos 4 números de la referencia bancaria.", "warning");
      document.getElementById("checkout-payment-reference")?.focus();
      return;
    }
    if (!mobilePayScreenshotUrl) {
      showClientToast("Adjunta la captura de pantalla de tu Pago Móvil.", "warning");
      document.getElementById("checkout-payment-screenshot")?.focus();
      return;
    }
    const proofMismatch = getMobilePaymentOcrMismatch();
    if (proofMismatch) {
      showClientToast(proofMismatch, "danger");
      document.getElementById("checkout-payment-screenshot")?.focus();
      return;
    }
  }
  if (!deferredPayment && paymentMethod === "Pago Móvil" && !(pagoMovilConfig.banco && pagoMovilConfig.telefono && pagoMovilConfig.rif && pagoMovilConfig.titular)) {
    showClientToast("Pago Móvil no está configurado por el restaurante. Elige otro método o consulta con caja.", "warning");
    return;
  }

  if (orderType === "mesa" && !currentDetectedMesa) {
    showClientToast("Escanea el código QR de una mesa registrada antes de enviar tu pedido.", "warning");
    openQrScannerModal();
    return;
  }

  let mesaName = currentDetectedMesa ? `Mesa ${currentDetectedMesa}` : "Mostrador";
  let delivNombre = null;
  let delivTel = null;
  let delivDir = null;
  const deliveryCoordinates = orderType === "delivery" ? currentCustomerGPS : null;

  if (orderType === "delivery") {
    delivNombre = document.getElementById("deliv-nombre").value.trim();
    delivTel = document.getElementById("deliv-telefono").value.trim();
    delivDir = document.getElementById("deliv-direccion").value.trim();

    if (!delivNombre || !delivDir || !delivTel) {
      showClientToast("Por favor completa los datos obligatorios de entrega para Delivery.", "danger");
      return;
    }
    mesaName = "Delivery";
  }

  const promoCounts = new Map();
  const seenBundleSeqs = new Set();
  toonCart.forEach(item => {
    if (item.promo_id && item.promo_bundle_seq && !seenBundleSeqs.has(item.promo_bundle_seq)) {
      seenBundleSeqs.add(item.promo_bundle_seq);
      promoCounts.set(
        Number(item.promo_id),
        (promoCounts.get(Number(item.promo_id)) || 0) + Math.max(1, Number(item.cantidad) || 1)
      );
    }
  });
  const promocionesPayload = Array.from(promoCounts.entries()).map(([promocion_id, cantidad]) => ({
    promocion_id,
    cantidad
  }));

  const pricingSnap = computeCartPricingSnapshot();
  const payload = {
    numero_mesa: mesaName,
    tipo: orderType,
    modo_pago: selectedModoPago,
    nombre_cliente_delivery: delivNombre,
    telefono_delivery: delivTel,
    direccion_delivery: delivDir,
    delivery_lat: deliveryCoordinates ? Number(deliveryCoordinates.lat) : null,
    delivery_lng: deliveryCoordinates ? Number(deliveryCoordinates.lng) : null,
    metodo_pago: paymentMethod,
    moneda_pago: paymentCurrency,
    referencia_pago: paymentMethod === "Pago Móvil" ? paymentReference : null,
    banco_origen: paymentMethod === "Pago Móvil" ? bankOrigin : null,
    captura_pago_url: paymentMethod === "Pago Móvil" ? mobilePayScreenshotUrl : null,
    pago_movil_ocr_json: paymentMethod === "Pago Móvil" && mobilePayOcrResult ? JSON.stringify(mobilePayOcrResult) : null,
    codigo_cupon: appliedCouponData?.codigo_cupon || null,
    propina: pricingSnap.tipAmount,
    detalles: toonCart.map(item => ({
      producto_id: item.producto_id,
      cantidad: item.cantidad,
      personalizaciones: {
        opciones: item.opciones,
        extras: item.extras || [],
        ...(item.promo_tipo === "combo" && item.promo_id && item.promo_bundle_seq
          ? {
            combo: {
              promocion_id: Number(item.promo_id),
              secuencia: Number(item.promo_bundle_seq),
              titulo: String(item.promo_titulo || "Combo")
            }
          }
          : {})
      }
    })),
    promociones: promocionesPayload
  };

  if (!navigator.onLine) {
    updateClientNetworkStatus(false);
    showClientToast("No hay conexión. El pedido permanece guardado en este dispositivo; vuelve a enviarlo cuando recuperes internet.", "warning");
    return;
  }

  isSubmittingClientOrder = true;
  const submitButton = document.querySelector(".screen.active .checkout-submit-button");
  const originalSubmitLabel = submitButton?.textContent;
  if (submitButton) {
    submitButton.disabled = true;
    submitButton.setAttribute("aria-busy", "true");
    submitButton.textContent = "Registrando pedido…";
  }
  try {
    const res = await fetch("/api/v1/cliente/pedidos", {
      method: "POST",
      headers: Auth.getHeaders(),
      body: JSON.stringify(payload)
    });
    if (!res.ok) {
      const error = await res.json();
      throw new Error(error.detail || "Error al registrar el pedido");
    }
    const order = await res.json();

    const prepEstimateMinutes = Math.max(0, ...toonCart.map(item => item.tiempo_preparacion || 0));
    currentPendingOrderId = order.id;
    currentTrackingToken = order.token_seguimiento || null;
    setLegacyTrackingValue("dd-tracking-order-id", String(order.id));
    if (currentTrackingToken) {
      setLegacyTrackingValue("dd-tracking-token", currentTrackingToken);
    } else {
      removeLegacyTrackingValue("dd-tracking-token");
    }
    cachedTrackingProgress = null;
    toonCart = [];
    appliedCouponData = null;
    selectedTipAmount = 0;
    mobilePayScreenshotUrl = "";
    mobilePayOcrResult = null;
    if (document.getElementById("checkout-payment-reference")) document.getElementById("checkout-payment-reference").value = "";
    if (document.getElementById("checkout-payment-bank")) document.getElementById("checkout-payment-bank").value = "";
    if (document.getElementById("checkout-payment-screenshot")) document.getElementById("checkout-payment-screenshot").value = "";
    const pmPreview = document.getElementById("checkout-pm-screenshot-preview");
    if (pmPreview) { pmPreview.hidden = true; pmPreview.removeAttribute("src"); }
    const pmOcrStatus = document.getElementById("checkout-pm-ocr-status");
    if (pmOcrStatus) { pmOcrStatus.hidden = true; pmOcrStatus.textContent = ""; }
    const couponInputEl = document.getElementById("checkout-coupon-code");
    const couponStatusEl = document.getElementById("checkout-coupon-status");
    if (couponInputEl) couponInputEl.value = "";
    if (couponStatusEl) couponStatusEl.textContent = "";
    const tipInput = document.getElementById("checkout-tip-amount");
    if (tipInput) tipInput.value = "";
    syncCheckoutTipControls();
    updateCartNavBadge();
    renderToonCart();

    document.getElementById("track-order-num").innerText = `PEDIDO #${order.id}`;
    const deliveryPhysicalPayment = order.tipo === "delivery"
      && order.estado_pago === "PENDIENTE"
      && ["Efectivo", "Punto de Venta"].includes(order.metodo_pago);
    const paymentAmount = order.moneda_pago === "VES"
      ? `Bs. ${Number(order.monto_pago || 0).toFixed(2)}`
      : `$${Number(order.monto_pago || order.total || 0).toFixed(2)}`;
    const waitingForCashier = order.estado_pago === "PENDIENTE"
      && order.modo_pago !== "PAGAR_DESPUES"
      && !deliveryPhysicalPayment;
    document.getElementById("track-order-status").innerText = order.estado_pago === "PENDIENTE_VALIDACION"
      ? "PAGO MÓVIL PENDIENTE DE VALIDACIÓN"
      : deliveryPhysicalPayment
        ? "PAGO AL RECIBIR CON EL REPARTIDOR"
      : waitingForCashier
        ? "PENDIENTE DE COBRO EN CAJA"
        : (order.modo_pago === "PAGAR_DESPUES" ? "CUENTA ABIERTA EN MESA" : "RECIBIDO EN COCINA");
    const preparationNotice = prepEstimateMinutes
      ? ` Preparación estimada: ${prepEstimateMinutes} min; no incluye el traslado.`
      : "";
    document.getElementById("track-order-info").innerText = order.estado_pago === "PENDIENTE_VALIDACION"
      ? `Referencia ${order.referencia_pago} recibida. Caja validará el pago antes de liberar el pedido. Total: Bs. ${Number(order.monto_pago).toFixed(2)}.${preparationNotice}`
      : deliveryPhysicalPayment
        ? `Paga ${paymentAmount} en ${order.metodo_pago === "Punto de Venta" ? "el terminal del repartidor" : "efectivo al repartidor"} al recibir. Caja conciliará el pago cuando el repartidor regrese.${preparationNotice}`
      : waitingForCashier
        ? `Tu pedido está en la cola de Caja. Cocina lo recibirá después de confirmar el pago${order.metodo_pago === "Punto de Venta" ? " en el terminal" : " en efectivo"}.${preparationNotice}`
      : order.tipo === "llevar"
        ? `Pedido para retirar en mostrador. Código de seguridad: ${order.codigo_retiro}. Muéstralo en caja al recibirlo.${preparationNotice}`
        : `${order.tipo === "delivery" ? `Entrega solicitada en: ${order.direccion_delivery}` : `Procesando para ${order.numero_mesa}`}.${preparationNotice}`;
    updateAsyncPaymentStatus(
      order.estado_pago,
      order.metodo_pago,
      order.modo_pago,
      order.tipo,
      order.moneda_pago,
      order.monto_pago,
      order.estado_delivery
    );

    showClientToast("¡Pedido emitido! Sigue el estado y el pago desde esta pantalla.", "success");
    showScreen("screen-tracking");
  } catch (err) {
    if (!navigator.onLine || err instanceof TypeError) {
      updateClientNetworkStatus(false);
      showClientToast("Se interrumpió la conexión y no podemos confirmar si el servidor recibió el pedido. Conservé el borrador; revisa «Pedidos» antes de reenviarlo para evitar duplicados.", "warning");
    } else {
      showClientToast(err.message, "danger");
    }
  } finally {
    isSubmittingClientOrder = false;
    if (submitButton) {
      submitButton.disabled = false;
      submitButton.removeAttribute("aria-busy");
      if (originalSubmitLabel) submitButton.textContent = originalSubmitLabel;
    }
  }
}

function openOtpModal(orderId, code) {
  const modal = document.getElementById("otp-modal");
  if (!modal) return;
  currentPendingOrderId = orderId;
  const simLabel = document.getElementById("otp-simulated-code");
  const codeInput = document.getElementById("otp-input-code");
  if (simLabel) simLabel.innerText = `Código sim enviado por WhatsApp: ${code}`;
  if (codeInput) codeInput.value = code || "";
  modal.classList.add("open");
}

async function submitOtpVerification() {
  const codeInput = document.getElementById("otp-input-code")?.value;
  if (!codeInput) {
    showClientToast("Ingresa el código OTP de 6 dígitos", "warning");
    return;
  }

  try {
    const headers = { ...Auth.getHeaders() };
    if (activeTrackingOrder?.token_seguimiento) {
      headers["X-Order-Tracking-Token"] = activeTrackingOrder.token_seguimiento;
    }
    const res = await fetch("/api/v1/cliente/pedidos/verificar-otp", {
      method: "POST",
      headers,
      body: JSON.stringify({
        pedido_id: currentPendingOrderId,
        codigo_otp: codeInput
      })
    });

    if (!res.ok) {
      const err = await res.json();
      throw new Error(err.detail || "Código OTP incorrecto");
    }

    showClientToast("Teléfono verificado con éxito por OTP", "success");
    document.getElementById("otp-modal")?.classList.remove("open");
    showScreen("screen-tracking");
  } catch (err) {
    showClientToast(err.message, "danger");
  }
}

let clientHistoryOrdersCache = [];

async function loadHistorialPedidos() {
  try {
    const res = await fetch("/api/v1/cliente/pedidos/historial", {
      headers: Auth.getHeaders()
    });
    if (!res.ok) return;
    const pedidos = await res.json();
    clientHistoryOrdersCache = Array.isArray(pedidos) ? pedidos : [];
    
    let html = "";
    if (!clientHistoryOrdersCache.length) {
      html = `<p class="client-inline-e1a7948f">No tienes pedidos anteriores registrados.</p>`;
    } else {
      clientHistoryOrdersCache.forEach(p => {
        const isActive = !["ENTREGADO", "CANCELADO"].includes(p.estado);
        html += `
          <div class="client-inline-d56697d6">
            <div class="client-inline-01d94c06">
              <span>PEDIDO #${p.id} (${escapeClientHtml(p.numero_mesa)})</span>
              <span>${formatPriceDual(p.total)}</span>
            </div>
            <div class="client-inline-1588a911">Estado: <strong class="client-inline-28267ccc">${escapeClientHtml(p.estado_delivery || p.estado)}</strong></div>
            <div class="historial-actions-row">
              ${isActive ? `<button type="button" class="btn-gold" data-client-action="trackOrderById" data-client-arg-1="${Number(p.id)}" data-client-arg-1-type="number">${clientIcon("map-pin")} Seguir pedido</button>` : ""}
              ${Array.isArray(p.detalles) && p.detalles.length ? `<button type="button" class="btn btn-outline" data-client-action="reorderHistoryOrder" data-client-arg-1="${Number(p.id)}" data-client-arg-1-type="number">${clientIcon("zap")} Volver a pedir</button>` : ""}
            </div>
          </div>
        `;
      });
    }
    document.getElementById("historial-orders-list").innerHTML = html;
  } catch (err) {
    console.error(err);
  }
}

function reorderHistoryOrder(orderId) {
  const order = clientHistoryOrdersCache.find(o => Number(o.id) === Number(orderId));
  if (!order || !Array.isArray(order.detalles) || !order.detalles.length) return;
  let added = 0;
  order.detalles.forEach(d => {
    const product = (toonProducts || []).find(p => Number(p.id) === Number(d.producto_id));
    if (!product || product.activo === false || product.disponible === false || Number(product.stock || 0) < Number(d.cantidad || 1)) {
      return;
    }
    const price = Number(product.precio_promocion || product.precio || 0);
    toonCart.push({
      producto_id: product.id,
      nombre: product.nombre,
      imagen_url: _getProductCardThumb(product).url,
      precio_unitario: price,
      cantidad: Number(d.cantidad || 1),
      subtotal: Math.round(price * Number(d.cantidad || 1) * 100) / 100,
      puntos_fidelidad: Math.max(0, Number(product.puntos_fidelidad) || 0),
      opciones: [],
      extras: [],
      tiempo_preparacion: Number(product.tiempo_preparacion) || 15
    });
    added += Number(d.cantidad || 1);
  });
  if (!added) {
    showClientToast("Ninguno de los productos de ese pedido está disponible ahora.", "warning");
    return;
  }
  updateCartNavBadge();
  renderToonCart();
  showScreen("screen-carrito");
  showClientToast(`Se cargaron ${added} producto(s) del pedido #${orderId} al carrito.`, "success");
}

function trackOrderById(orderId) {
  currentPendingOrderId = Number(orderId);
  currentTrackingToken = null;
  setLegacyTrackingValue("dd-tracking-order-id", String(currentPendingOrderId));
  removeLegacyTrackingValue("dd-tracking-token");
  cachedTrackingProgress = null;
  persistClientProgress();
  showScreen("screen-tracking");
}

function startTrackingRefresh() {
  if (!currentPendingOrderId) {
    const savedTracking = readClientProgress()?.tracking || {};
    const savedOrderId = Number(savedTracking.orderId || getLegacyTrackingValue("dd-tracking-order-id"));
    currentPendingOrderId = Number.isInteger(savedOrderId) && savedOrderId > 0 ? savedOrderId : null;
    currentTrackingToken = savedTracking.token || getLegacyTrackingValue("dd-tracking-token");
  }
  renderCachedTrackingProgress();
  if (trackingRefreshTimer) clearInterval(trackingRefreshTimer);
  refreshTrackedOrder();
  trackingRefreshTimer = setInterval(() => {
    if (document.getElementById("screen-tracking")?.classList.contains("active")) {
      refreshTrackedOrder();
    }
  }, 15000);
}

function updateAsyncPaymentStatus(
  paymentStatus,
  paymentMethod,
  paymentMode,
  orderType = null,
  currency = "USD",
  paymentAmount = null,
  deliveryStatus = null
) {
  const statusElement = document.getElementById("track-async-payment-status");
  if (!statusElement) return;

  const isPhysicalDeliveryPayment = orderType === "delivery"
    && paymentStatus === "PENDIENTE"
    && ["Efectivo", "Punto de Venta"].includes(paymentMethod);
  const formattedDeliveryAmount = currency === "VES"
    ? `Bs. ${Number(paymentAmount || 0).toFixed(2)}`
    : `$${Number(paymentAmount || 0).toFixed(2)}`;
  const pendingText = isPhysicalDeliveryPayment
    ? {
      state: deliveryStatus === "ENTREGADO" ? "pending" : "open",
      title: deliveryStatus === "ENTREGADO"
        ? "Entrega completada · pago pendiente de conciliación"
        : "Pago al recibir · entrega en curso",
      detail: deliveryStatus === "ENTREGADO"
        ? `Caja conciliará ${formattedDeliveryAmount} cuando el repartidor regrese.`
        : `Paga ${formattedDeliveryAmount} en ${paymentMethod === "Punto de Venta" ? "el terminal del repartidor" : "efectivo al repartidor"} al recibir el pedido.`
    }
    : paymentStatus === "PENDIENTE_VALIDACION"
    ? {
      state: "pending",
      title: "Pago Móvil enviado · esperando validación",
      detail: "Caja comprobará la referencia manualmente. No vuelvas a transferir; esta pantalla se actualizará cuando validen el pago."
    }
    : paymentStatus === "PENDIENTE" && paymentMode !== "PAGAR_DESPUES"
      ? {
        state: "pending",
        title: "Pedido recibido · esperando confirmación de Caja",
        detail: `${paymentMethod === "Punto de Venta" ? "Paga en el terminal de Caja." : "Paga en Caja."} El pedido pasará a cocina cuando el personal confirme el cobro.`
      }
      : paymentMode === "PAGAR_DESPUES" && paymentStatus !== "PAGADO"
        ? {
          state: "open",
          title: "Cuenta abierta · pedido enviado a cocina",
          detail: "Disfruta tu pedido y paga en Caja al finalizar."
        }
        : paymentStatus === "PAGADO"
          ? {
            state: "complete",
            title: "Pago confirmado",
            detail: "El restaurante recibió la confirmación del pago."
          }
          : paymentStatus === "RECHAZADO"
            ? {
              state: "error",
              title: "Pago no validado",
              detail: "Contacta a Caja antes de volver a pagar. No realices otra transferencia sin confirmar el estado de esta operación."
            }
            : null;

  statusElement.hidden = !pendingText;
  statusElement.dataset.state = pendingText?.state || "";
  statusElement.innerHTML = pendingText
    ? `<strong>${escapeClientHtml(pendingText.title)}</strong><span>${escapeClientHtml(pendingText.detail)}</span>`
    : "";
}

function renderTrackedInvoice(invoice, codes = {}) {
  const card = document.getElementById("track-invoice-card");
  const image = document.getElementById("track-invoice-image");
  const download = document.getElementById("track-invoice-download");
  const status = document.getElementById("track-invoice-status");
  if (!card || !image || !download || !status) return;
  if (!invoice) {
    card.hidden = true;
    image.removeAttribute("src");
    download.removeAttribute("href");
    trackedInvoiceRenderKey = "";
    return;
  }

  const renderKey = JSON.stringify({ invoice, codes });
  if (renderKey === trackedInvoiceRenderKey) {
    card.hidden = false;
    return;
  }
  trackedInvoiceRenderKey = renderKey;

  const items = Array.isArray(invoice.detalles) ? invoice.detalles : [];
  const mixedPayments = Array.isArray(invoice.pagos_mixtos) ? invoice.pagos_mixtos : [];
  const receiptCodes = [
    codes.pickupCode ? { label: "Código para retirar", value: codes.pickupCode } : null,
    codes.deliveryCode ? { label: "Código de entrega", value: codes.deliveryCode } : null
  ].filter(Boolean);
  const canvas = document.createElement("canvas");
  canvas.width = 760;
  canvas.height = 520 + items.length * 66 + mixedPayments.length * 34 + receiptCodes.length * 82;
  const context = canvas.getContext("2d");
  if (!context) {
    status.textContent = "Este navegador no pudo preparar la imagen. Intenta abrir el seguimiento en otro navegador.";
    card.hidden = false;
    return;
  }

  const money = value => `$${(Number(value) || 0).toFixed(2)}`;
  const write = (text, x, y, maxWidth, align = "left") => {
    context.textAlign = align;
    context.fillText(String(text ?? "—"), x, y, maxWidth);
    context.textAlign = "left";
  };
  const divider = y => {
    context.strokeStyle = "#d8dee8";
    context.beginPath();
    context.moveTo(52, y);
    context.lineTo(708, y);
    context.stroke();
  };

  context.fillStyle = "#f8fafc";
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.fillStyle = "#111827";
  context.fillRect(0, 0, canvas.width, 145);
  context.fillStyle = "#f5c451";
  context.fillRect(0, 141, canvas.width, 4);
  context.fillStyle = "#ffffff";
  context.font = "700 30px Arial, sans-serif";
  write("DONDE DAVID", 52, 58, 380);
  context.font = "16px Arial, sans-serif";
  write(invoice.restaurante || "Fresh & Tasty!", 52, 91, 420);
  context.font = "700 20px Arial, sans-serif";
  write(invoice.factura_numero || "Factura", 708, 55, 300, "right");
  context.font = "14px Arial, sans-serif";
  const createdAt = new Date(invoice.fecha);
  write(
    Number.isNaN(createdAt.getTime()) ? invoice.fecha : createdAt.toLocaleString("es-VE"),
    708,
    87,
    300,
    "right"
  );
  context.font = "700 14px Arial, sans-serif";
  write("PAGO CONFIRMADO", 52, 122, 300);

  let y = 188;
  context.fillStyle = "#334155";
  context.font = "700 15px Arial, sans-serif";
  write(`Cliente: ${invoice.nombre_factura || "Consumidor Final"}`, 52, y, 656);
  y += 27;
  context.font = "14px Arial, sans-serif";
  write(`Identificación: ${invoice.nit_cliente || "CF"}`, 52, y, 300);
  write(`Modalidad: ${invoice.tipo_pedido || "—"}`, 708, y, 300, "right");
  y += 25;
  if (invoice.direccion_delivery) {
    write(`Entrega: ${invoice.direccion_delivery}`, 52, y, 656);
    y += 25;
  }
  divider(y);
  y += 34;

  context.fillStyle = "#111827";
  context.font = "700 15px Arial, sans-serif";
  write("PRODUCTO", 52, y, 450);
  write("IMPORTE", 708, y, 150, "right");
  y += 24;
  context.font = "14px Arial, sans-serif";
  context.fillStyle = "#334155";
  items.forEach(item => {
    write(item.producto || "Producto", 52, y, 480);
    write(`${Number(item.cantidad) || 0} × ${money(item.precio_unitario)}`, 52, y + 22, 380);
    write(money(item.subtotal), 708, y + 22, 150, "right");
    y += 57;
    divider(y);
    y += 9;
  });
  y += 7;

  const totalRow = (label, amount, bold = false) => {
    context.fillStyle = bold ? "#111827" : "#475569";
    context.font = `${bold ? "700" : "400"} ${bold ? "18" : "14"}px Arial, sans-serif`;
    write(label, 52, y, 450);
    write(amount, 708, y, 220, "right");
    y += bold ? 36 : 27;
  };
  totalRow("Subtotal", money(invoice.subtotal));
  if (Number(invoice.descuento) > 0) totalRow("Descuento", `−${money(invoice.descuento)}`);
  if (Number(invoice.impuesto_iva) > 0) totalRow("IVA", money(invoice.impuesto_iva));
  if (Number(invoice.propina) > 0) totalRow("Propina", money(invoice.propina));
  totalRow("TOTAL", money(invoice.total), true);
  context.fillStyle = "#475569";
  context.font = "14px Arial, sans-serif";
  const paidCurrency = invoice.moneda_pago === "VES"
    ? `Bs. ${(Number(invoice.monto_pago) || 0).toFixed(2)}`
    : money(invoice.monto_pago);
  totalRow(`Pagado · ${invoice.metodo_pago || "Efectivo"}`, paidCurrency);
  if (Number(invoice.cambio) > 0) totalRow("Cambio", money(invoice.cambio));
  mixedPayments.forEach(payment => {
    totalRow(
      `${payment.metodo_pago || "Pago"} · ${payment.moneda || "USD"}`,
      money(payment.monto_usd)
    );
  });

  receiptCodes.forEach(code => {
    y += 4;
    context.fillStyle = "#fff7db";
    context.fillRect(52, y - 22, 656, 64);
    context.fillStyle = "#6b4d00";
    context.font = "700 14px Arial, sans-serif";
    write(code.label.toUpperCase(), 68, y, 620);
    context.font = "700 24px Arial, sans-serif";
    write(code.value, 68, y + 29, 620);
    y += 72;
  });

  context.fillStyle = "#64748b";
  context.font = "13px Arial, sans-serif";
  write("Gracias por tu compra · Conserva esta imagen como comprobante.", 52, canvas.height - 24, 656);

  try {
    const imageUrl = canvas.toDataURL("image/png");
    image.src = imageUrl;
    image.hidden = false;
    download.href = imageUrl;
    download.download = `factura-${String(invoice.factura_numero || "pedido").replace(/[^a-zA-Z0-9_-]/g, "")}.png`;
    download.hidden = false;
    status.textContent = codes.deliveryCode
      ? "Factura lista. El código de entrega está incluido; compártelo solo al recibir el pedido."
      : invoice.tipo_pedido === "delivery"
        ? "Factura lista. El código de entrega aparecerá cuando el pedido esté en ruta."
        : "Factura y código de retiro listos para descargar.";
    card.hidden = false;
  } catch (error) {
    trackedInvoiceRenderKey = "";
    status.textContent = `No se pudo generar la imagen de la factura: ${error.message || "error del navegador"}.`;
    card.hidden = false;
  }
}

async function refreshTrackedOrder() {
  if (!currentPendingOrderId) {
    const status = document.getElementById("track-order-status");
    if (status) status.textContent = "No hay un pedido seleccionado";
    const info = document.getElementById("track-order-info");
    if (info) info.textContent = "Inicia sesión y selecciona un pedido de tu historial para consultar su estado.";
    return;
  }

  try {
    const headers = { ...Auth.getHeaders() };
    if (currentTrackingToken) headers["X-Order-Tracking-Token"] = currentTrackingToken;
    const response = await fetch(`/api/v1/cliente/pedidos/${currentPendingOrderId}/seguimiento`, { headers });
    const result = await response.json();
    if (!response.ok) throw new Error(result.detail || "No se pudo consultar el pedido.");

    document.getElementById("track-order-num").textContent = `PEDIDO #${result.id}`;
    const statusLabels = {
      PAGO_PENDIENTE: "Pago pendiente de validación",
      PENDIENTE: "Pedido recibido",
      COBRADO: "Pago confirmado",
      EN_PREPARACION: "En preparación",
      LISTO: "Listo",
      ENTREGADO: "Entregado",
      CANCELADO: "Cancelado"
    };
    const deliveryLabels = {
      PENDIENTE: "Esperando asignación de repartidor",
      ASIGNADO: "Repartidor asignado",
      RECOGIDO: "Pedido recogido por el repartidor",
      EN_CAMINO: "Repartidor en camino",
      ENTREGADO: "Pedido entregado"
    };
    const isPhysicalDeliveryPayment = result.tipo === "delivery"
      && result.estado_pago === "PENDIENTE"
      && ["Efectivo", "Punto de Venta"].includes(result.metodo_pago);
    const deliveryAmount = result.moneda_pago === "VES"
      ? `Bs. ${Number(result.monto_pago || 0).toFixed(2)}`
      : `$${Number(result.monto_pago || result.total || 0).toFixed(2)}`;
    const state = result.tipo === "delivery" && result.estado_delivery
      && result.estado_pago === "PAGADO"
      ? deliveryLabels[result.estado_delivery] || result.estado_delivery
      : isPhysicalDeliveryPayment
        ? result.estado_delivery === "ENTREGADO"
          ? "Entregado · pago pendiente de Caja"
          : "Pago al recibir · repartidor en camino"
      : result.tipo === "delivery" && ["PENDIENTE_VALIDACION", "RECHAZADO"].includes(result.estado_pago)
        ? (result.estado_pago === "RECHAZADO" ? "Pago rechazado" : "Pago pendiente de validación")
      : result.estado_pago === "PENDIENTE_VALIDACION"
        ? "Pago Móvil pendiente de validación"
      : result.estado_pago === "PENDIENTE" && result.modo_pago !== "PAGAR_DESPUES"
        ? "Pendiente de cobro en Caja"
      : result.modo_pago === "PAGAR_DESPUES" && result.estado_pago !== "PAGADO"
        ? "Cuenta abierta · pedido en cocina"
      : statusLabels[result.estado] || result.estado;
    document.getElementById("track-order-status").textContent = state;
    updateAsyncPaymentStatus(
      result.estado_pago,
      result.metodo_pago,
      result.modo_pago,
      result.tipo,
      result.moneda_pago,
      result.monto_pago,
      result.estado_delivery
    );
    const paymentStatus = isPhysicalDeliveryPayment
      ? result.estado_delivery === "ENTREGADO"
        ? `pendiente de conciliación en Caja (${deliveryAmount})`
        : `se paga al repartidor al recibir (${deliveryAmount})`
      : result.estado_pago === "PENDIENTE"
      ? "pendiente de confirmación en Caja"
      : result.estado_pago === "PENDIENTE_VALIDACION"
        ? "en verificación manual por Caja"
        : result.estado_pago;
    document.getElementById("track-order-info").textContent = result.tipo === "delivery"
      ? `Entrega a: ${result.direccion_delivery || "dirección registrada"}. ${result.metodo_pago || "Pago"} · ${paymentStatus}. Repartidor: ${result.repartidor_nombre || "pendiente de asignación"}${result.repartidor_telefono ? ` · ${result.repartidor_telefono}` : ""}.`
      : `Modalidad: ${result.tipo === "mesa" ? result.numero_mesa : result.tipo}. Pago ${paymentStatus}.`;

    const deliveryCode = document.getElementById("track-delivery-code");
    const deliveryCodeValue = document.getElementById("track-delivery-code-value");
    if (deliveryCode && deliveryCodeValue) {
      deliveryCode.hidden = !result.codigo_otp;
      deliveryCodeValue.textContent = result.codigo_otp || "";
    }
    const pickupCode = document.getElementById("track-pickup-code");
    const pickupCodeValue = document.getElementById("track-pickup-code-value");
    if (pickupCode && pickupCodeValue) {
      pickupCode.hidden = !result.codigo_retiro;
      pickupCodeValue.textContent = result.codigo_retiro || "";
    }
    renderTrackedInvoice(result.factura, {
      pickupCode: result.codigo_retiro || null,
      deliveryCode: result.codigo_otp || null
    });

    const mapContainer = document.getElementById("track-order-map");
    if (mapContainer) {
      const riderLat = Number(result.repartidor_lat);
      const riderLng = Number(result.repartidor_lng);
      const hasRiderLocation = result.repartidor_lat !== null
        && result.repartidor_lat !== undefined
        && result.repartidor_lng !== null
        && result.repartidor_lng !== undefined
        && Number.isFinite(riderLat)
        && Number.isFinite(riderLng);
      const destinationLat = Number(result.delivery_lat);
      const destinationLng = Number(result.delivery_lng);
      if (result.tipo === "delivery" && hasRiderLocation) {
        const points = [[riderLat, riderLng]];
        if (
          result.delivery_lat !== null
          && result.delivery_lat !== undefined
          && result.delivery_lng !== null
          && result.delivery_lng !== undefined
          && Number.isFinite(destinationLat)
          && Number.isFinite(destinationLng)
        ) {
          points.push([destinationLat, destinationLng]);
        }
        const latitudes = points.map(point => point[0]);
        const longitudes = points.map(point => point[1]);
        const pad = 0.006;
        const bbox = [
          Math.min(...longitudes) - pad,
          Math.min(...latitudes) - pad,
          Math.max(...longitudes) + pad,
          Math.max(...latitudes) + pad
        ].map(value => value.toFixed(6)).join(",");
        const mapUrl = `https://www.openstreetmap.org/export/embed.html?bbox=${bbox}&layer=mapnik&marker=${riderLat.toFixed(6)},${riderLng.toFixed(6)}`;
        const directionsUrl = `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(`${riderLat},${riderLng}`)}`;
        mapContainer.innerHTML = `<div class="client-inline-8e1c8fc9"><strong>${clientIcon("bike")} Repartidor en ruta</strong><small class="client-inline-2b7a4b64">Ubicación actualizada</small></div><iframe title="Ubicación en vivo del repartidor" src="${mapUrl}" loading="lazy" referrerpolicy="no-referrer" class="client-inline-ccc2a03d"></iframe><a class="btn btn-outline client-inline-11ddef84"  href="${directionsUrl}" target="_blank" rel="noopener noreferrer">Abrir ubicación en Google Maps</a></div>`;
      } else if (result.tipo === "delivery" && result.estado_delivery === "EN_CAMINO") {
        mapContainer.innerHTML = '<p role="status" class="client-inline-5872de20">El repartidor está en camino. Esperando la primera actualización de ubicación del dispositivo.</p>';
      } else {
        mapContainer.innerHTML = "";
      }
    }

    const progress = document.getElementById("track-order-progress");
    const visualStepper = document.getElementById("track-visual-stepper");
    if (visualStepper) {
      const visualStages = [
        { key: "recibido", label: "1. Recibido" },
        { key: "cocina", label: "2. Cocina" },
        { key: "listo", label: result.tipo === "delivery" ? "3. En Ruta" : "3. Listo" },
        { key: "entregado", label: "4. Entregado" }
      ];
      let activeStage = 0;
      if (result.estado === "EN_PREPARACION" || result.estado === "COBRADO") activeStage = 1;
      if (result.estado === "LISTO" || result.estado_delivery === "RECOGIDO" || result.estado_delivery === "EN_CAMINO") activeStage = 2;
      if (result.estado === "ENTREGADO") activeStage = 3;
      visualStepper.innerHTML = visualStages.map((s, idx) => `
        <div class="tracking-step-chip ${idx < activeStage ? "is-done" : idx === activeStage ? "is-current" : ""}">${s.label}</div>
      `).join("");
    }
    if (progress) {
      const deliveryStates = ["PENDIENTE", "ASIGNADO", "RECOGIDO", "EN_CAMINO", "ENTREGADO"];
      const kitchenStates = ["PAGO_PENDIENTE", "PENDIENTE", "COBRADO", "EN_PREPARACION", "LISTO", "ENTREGADO"];
      const steps = result.tipo === "delivery" && result.estado_pago === "PAGADO"
        ? deliveryStates
        : kitchenStates;
      const currentState = result.tipo === "delivery" && result.estado_pago === "PAGADO" && result.estado_delivery
        ? result.estado_delivery
        : result.estado;
      const currentIndex = steps.indexOf(currentState);
      progress.innerHTML = `<strong>Seguimiento</strong><ol class="client-tracking-steps">${steps.map((step, index) => `
        <li class="client-tracking-step ${index <= currentIndex ? "is-complete" : ""}">${escapeClientHtml(statusLabels[step] || deliveryLabels[step] || step)}</li>
      `).join("")}</ol>`;
      cachedTrackingProgress = {
        orderId: currentPendingOrderId,
        status: state,
        paymentStatus: result.estado_pago,
        paymentMethod: result.metodo_pago,
        paymentMode: result.modo_pago,
        steps: steps.map(step => statusLabels[step] || deliveryLabels[step] || step),
        currentIndex,
        updatedAt: new Date().toISOString()
      };
      persistClientProgress();
    }
    } catch (error) {
      const info = document.getElementById("track-order-info");
      if (!navigator.onLine || error instanceof TypeError) {
        updateClientNetworkStatus(false);
        renderCachedTrackingProgress();
        if (info && !cachedTrackingProgress) {
          info.textContent = "No hay conexión. El seguimiento volverá a actualizarse cuando recuperes internet.";
        }
      } else if (info) {
        info.textContent = error.message;
      }
    }
}

async function loadToonCategories() {
  try {
    const res = await fetch("/api/v1/cliente/categorias");
    if (res.ok) {
      toonCategories = await res.json();
      renderPhotoCategories();
      renderToonProducts();
    }
  } catch (err) {
    console.error("Error al cargar categorías:", err);
    markClientNetworkFailure(err);
  }
}

async function loadToonProducts() {
  try {
    const res = await fetch("/api/v1/cliente/productos");
    if (res.ok) {
      toonProducts = await res.json();
      renderToonProducts();
    }
  } catch (err) {
    console.error("Error al cargar productos:", err);
    markClientNetworkFailure(err);
  }
}

async function loadGuiaItems() {
  try {
    const res = await fetch("/api/v1/cliente/guia?tipo=cliente");
    if (res.ok) {
      guiaItems = await res.json();
      renderHomeGuiaSection();
    }
  } catch (err) {
    console.error("Error al cargar guía:", err);
    markClientNetworkFailure(err);
  }
}

function renderHomeGuiaSection() {
  const section = document.getElementById("home-guia-section");
  const grid = document.getElementById("home-guia-grid");
  if (!section || !grid) return;
  const list = Array.isArray(guiaItems) ? guiaItems.filter(g => g && g.media_url) : [];
  if (!list.length) {
    section.hidden = true;
    grid.innerHTML = "";
    return;
  }
  section.hidden = false;
  grid.innerHTML = list.map(g => {
    const url = getSafePromoMediaUrl(g.media_url);
    const safeUrl = escapeClientHtml(url);
    const isVid = _isClientVideoUrl(url, g.tipo_media);
    return `
      <article class="home-guia-card">
        ${isVid
          ? `<video src="${safeUrl}" controls playsinline preload="metadata"></video>`
          : `<img src="${safeUrl}" alt="${escapeClientHtml(g.titulo)}" loading="lazy" data-client-image-fallback="logo">`}
        <div class="home-guia-card-body">
          <strong class="client-inline-4800ab42">${escapeClientHtml(g.titulo)}</strong>
          ${g.descripcion ? `<small class="client-inline-6a4d9f72">${escapeClientHtml(g.descripcion)}</small>` : ""}
        </div>
      </article>
    `;
  }).join("");
}

/* ==================== FLUJO DE MODALIDAD, MAPA Y PASARELA DE PAGO CLIENTE (ESTILO CASHEA) ==================== */
let selectedModality = 'mesa';
let selectedMesaPaymentMode = 'PAGAR_ANTES';
let leafletMap = null;
let leafletMarker = null;
let googleMap = null;
let googleMapMarker = null;
let googleMapsApiPromise = null;
let selectedDeliveryCoords = null;
let currentRatingStars = 5;

function updateCheckoutProgress(screenId = document.querySelector(".screen.active")?.id) {
  const orderType = document.getElementById("checkout-type")?.value;
  const paymentMode = document.querySelector('input[name="modo_pago"]:checked')?.value || selectedMesaPaymentMode;
  const isDeferredTableOrder = orderType === "mesa" && paymentMode === "PAGAR_DESPUES";
  const deliveryStepLabel = document.getElementById("checkout-delivery-step-label");
  const summaryStepLabel = document.getElementById("checkout-summary-step-label");
  const summaryTitle = document.getElementById("checkout-summary-title");
  if (deliveryStepLabel) deliveryStepLabel.textContent = "PASO 2 DE 4";
  if (summaryStepLabel) summaryStepLabel.textContent = "PASO 3 DE 4";
  if (summaryTitle) summaryTitle.textContent = isDeferredTableOrder
    ? "Confirma tu cuenta abierta"
    : "Revisa y confirma tu pedido";
  const activeStep = {
    "screen-carrito": 1,
    "screen-checkout-delivery": 2,
    "screen-checkout-summary": 3,
    "screen-checkout": 3,
    "screen-tracking": 4
  }[screenId];
  if (!activeStep) return;

  document.querySelectorAll(".checkout-progress").forEach(progress => {
    progress.querySelectorAll("[data-checkout-progress]").forEach(step => {
      const originalStep = Number(step.dataset.checkoutProgress);
      step.classList.toggle("is-complete", originalStep < activeStep);
      step.classList.toggle("is-current", originalStep === activeStep);
      if (originalStep === activeStep) step.setAttribute("aria-current", "step");
      else step.removeAttribute("aria-current");
    });
  });
}

function startCheckoutFlow() {
  if (!toonCart.length) {
    showClientToast("Agrega productos al carrito antes de continuar.", "warning");
    return;
  }
  enterCheckout(isTableQrSession && currentDetectedMesa ? "mesa" : "llevar");
}

function validateCheckoutDelivery() {
  updateCheckoutModalityVisibility();
  const type = document.getElementById("checkout-type")?.value;
  if (!["mesa", "delivery", "llevar"].includes(type)) {
    showClientToast("Selecciona cómo recibirás tu pedido.", "warning");
    return false;
  }
  if (type === "mesa") {
    const tableIssue = currentDetectedMesa ? getTableOrderIssue(currentDetectedMesa) : "no tiene una mesa QR asignada.";
    if (tableIssue) {
      showClientToast(`No se puede continuar: ${tableIssue}`, "warning");
      openQrScannerModal();
      return false;
    }
  }
  if (type === "delivery") {
    const deliveryFields = [
      document.getElementById("deliv-nombre"),
      document.getElementById("deliv-telefono"),
      document.getElementById("deliv-direccion")
    ].filter(Boolean);
    const firstInvalidField = deliveryFields.find(field => !field.value.trim());
    if (firstInvalidField) {
      if (document.querySelector(".screen.active")?.id !== "screen-checkout-delivery") {
        showScreen("screen-checkout-delivery");
      }
      firstInvalidField.reportValidity();
      showClientToast("Completa los datos de contacto y entrega para continuar.", "warning");
      return false;
    }
  }
  return true;
}

function continueToOrderSummary() {
  if (!toonCart.length) {
    showClientToast("Tu carrito está vacío. Agrega productos antes de continuar.", "warning");
    showScreen("screen-carrito");
    return;
  }
  if (!validateCheckoutDelivery()) return;
  updateCheckoutOrderSummary(true);
  updateCheckoutPaymentFields({ updateSummary: false });
  showScreen("screen-checkout");
}

function continueToPayment() {
  continueToOrderSummary();
}

function enterCheckout(modality) {
  selectedModality = modality;
  const typeSelect = document.getElementById("checkout-type");
  if (typeSelect) typeSelect.value = modality;
  if (modality === "mesa") {
    const modeInput = document.querySelector(`input[name="modo_pago"][value="${selectedMesaPaymentMode}"]`);
    if (modeInput) modeInput.checked = true;
  }
  if (modality === "delivery") {
    const user = Auth.getUser();
    if (user) {
      const name = document.getElementById("deliv-nombre");
      const phone = document.getElementById("deliv-telefono");
      if (name && !name.value) name.value = `${user.nombre || ""} ${user.apellido || ""}`.trim();
      if (phone && !phone.value) phone.value = user.telefono || "";
    }
  }
  showScreen("screen-checkout-delivery");
  toggleCheckoutFields();
}

function openDeliveryMapModal() {
  openModal("delivery-map-modal");
  setTimeout(() => {
    initDeliveryLocationMap();
  }, 300);
}

function initDeliveryLocationMap() {
  const container = document.getElementById("leaflet-map-container");
  if (!container) return;
  if (googleMapsApiKey) {
    loadGoogleMapsApi()
      .then(() => initGoogleDeliveryMap(container))
      .catch(error => {
        console.error("No se pudo cargar Google Maps; se mostrará el mapa alternativo.", error);
        showClientToast("Google Maps no está disponible. Se usará el mapa alternativo.", "warning");
        initLeafletDeliveryMap(container);
      });
    return;
  }
  initLeafletDeliveryMap(container);
}

function loadGoogleMapsApi() {
  if (window.google?.maps) return Promise.resolve();
  if (googleMapsApiPromise) return googleMapsApiPromise;

  googleMapsApiPromise = new Promise((resolve, reject) => {
    const callbackName = `googleMapsReady${Date.now()}`;
    const script = document.createElement("script");
    window[callbackName] = () => {
      delete window[callbackName];
      resolve();
    };
    script.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(googleMapsApiKey)}&callback=${callbackName}`;
    script.async = true;
    script.addEventListener("error", () => {
      delete window[callbackName];
      googleMapsApiPromise = null;
      reject(new Error("No se pudo cargar la API de Google Maps."));
    }, { once: true });
    document.head.appendChild(script);
  });
  return googleMapsApiPromise;
}

function initGoogleDeliveryMap(container) {
  const initialPosition = selectedDeliveryCoords || { lat: 10.4806, lng: -66.9036 };
  if (!googleMap) {
    googleMap = new google.maps.Map(container, { center: initialPosition, zoom: 14 });
    googleMapMarker = new google.maps.Marker({
      position: initialPosition,
      map: googleMap,
      draggable: true,
    });
    googleMap.addListener("click", event => {
      googleMapMarker.setPosition(event.latLng);
      updateCustomerDeliveryLocation(event.latLng.lat(), event.latLng.lng());
    });
    googleMapMarker.addListener("dragend", event => {
      updateCustomerDeliveryLocation(event.latLng.lat(), event.latLng.lng());
    });
  } else {
    googleMap.setCenter(initialPosition);
    googleMapMarker.setPosition(initialPosition);
  }
  if (selectedDeliveryCoords) updateCustomerDeliveryLocation(initialPosition.lat, initialPosition.lng);
}

function initLeafletDeliveryMap(container = document.getElementById("leaflet-map-container")) {
  if (!container || typeof L === "undefined") {
    showClientToast("No se pudo cargar el mapa. Puedes continuar ingresando la dirección manualmente.", "warning");
    return;
  }
  const initialPosition = selectedDeliveryCoords || { lat: 10.4806, lng: -66.9036 };
  if (leafletMap) {
    leafletMap.setView([initialPosition.lat, initialPosition.lng], 14);
    if (leafletMarker) leafletMarker.setLatLng([initialPosition.lat, initialPosition.lng]);
    setTimeout(() => leafletMap.invalidateSize(), 100);
    return;
  }
  container.replaceChildren();
  leafletMap = L.map(container).setView([initialPosition.lat, initialPosition.lng], 14);
  L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
    maxZoom: 19,
    attribution: "© OpenStreetMap"
  }).addTo(leafletMap);

  leafletMarker = L.marker([initialPosition.lat, initialPosition.lng], { draggable: true }).addTo(leafletMap);

  leafletMarker.on("dragend", function (e) {
    const latlng = e.target.getLatLng();
    updateCustomerDeliveryLocation(latlng.lat, latlng.lng);
  });
  leafletMap.on("click", event => {
    leafletMarker.setLatLng(event.latlng);
    updateCustomerDeliveryLocation(event.latlng.lat, event.latlng.lng);
  });
  if (selectedDeliveryCoords) updateCustomerDeliveryLocation(initialPosition.lat, initialPosition.lng);
}

function updateCustomerDeliveryLocation(lat, lng) {
  const numLat = Number(lat);
  const numLng = Number(lng);
  selectedDeliveryCoords = { lat: numLat, lng: numLng };
  currentCustomerGPS = { ...selectedDeliveryCoords };
  const mapAddress = document.getElementById("map-address-input");
  if (mapAddress && !mapAddress.value.trim()) mapAddress.value = "Punto seleccionado en el mapa";
  const mapsUrl = `https://www.google.com/maps?q=${selectedDeliveryCoords.lat.toFixed(6)},${selectedDeliveryCoords.lng.toFixed(6)}`;
  const badge = document.getElementById("gps-status-badge");
  if (badge) {
    badge.style.display = "block";
    badge.innerHTML = `${clientIcon("map-pin")} Ubicación seleccionada · ${selectedDeliveryCoords.lat.toFixed(6)}, ${selectedDeliveryCoords.lng.toFixed(6)} · <a href="${mapsUrl}" target="_blank" rel="noopener noreferrer" class="client-inline-3101815e">Ver en Google Maps</a>`;
  }
  persistClientProgress();
}

function confirmDeliveryMapLocation() {
  const address = document.getElementById("map-address-input")?.value.trim() || "";
  if (!address && !selectedDeliveryCoords) {
    showClientToast("Selecciona un punto en el mapa o escribe una dirección.", "warning");
    return;
  }
  const coordinates = selectedDeliveryCoords
    ? `GPS: ${selectedDeliveryCoords.lat.toFixed(6)}, ${selectedDeliveryCoords.lng.toFixed(6)}`
    : "";
  const addr = [address, coordinates].filter(Boolean).join(" · ");
  const addressInput = document.getElementById("deliv-direccion");
  if (addressInput) addressInput.value = addr;
  closeModal("delivery-map-modal");
  enterCheckout("delivery");
}

let currentCustomerGPS = null;
let deliveryMap = null;
let deliveryMarker = null;

function initDeliveryInteractiveMap(initialLat = 10.4806, initialLng = -66.9036) {
  const container = document.getElementById("delivery-google-map");
  if (!container || typeof L === "undefined") return;

  if (deliveryMap) {
    deliveryMap.setView([initialLat, initialLng], 15);
    if (deliveryMarker) deliveryMarker.setLatLng([initialLat, initialLng]);
    setTimeout(() => deliveryMap.invalidateSize(), 300);
    return;
  }

  deliveryMap = L.map('delivery-google-map').setView([initialLat, initialLng], 15);

  L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 19,
    attribution: '© Google Maps / OpenStreetMap'
  }).addTo(deliveryMap);

  const customIcon = L.divIcon({
    className: 'custom-gps-pin',
    html: `<div class="client-inline-c54f2282">${clientIcon("map-pin")}</div>`,
    iconSize: [36, 36],
    iconAnchor: [18, 36]
  });

  deliveryMarker = L.marker([initialLat, initialLng], { draggable: true, icon: customIcon }).addTo(deliveryMap);

  function updateAddressFromMarker(lat, lng) {
    const numLat = parseFloat(lat);
    const numLng = parseFloat(lng);
    currentCustomerGPS = { lat: numLat, lng: numLng };
    selectedDeliveryCoords = { lat: numLat, lng: numLng };
    const mapsUrl = `https://www.google.com/maps?q=${numLat.toFixed(6)},${numLng.toFixed(6)}`;
    
    const input = document.getElementById("deliv-direccion");
    if (input && (!input.value.trim() || input.value.startsWith("Ubicación GPS") || input.value.startsWith("\u{1F4CD}"))) {
      input.value = `Ubicación GPS seleccionada (${numLat.toFixed(5)}, ${numLng.toFixed(5)})`;
    }

    const badge = document.getElementById("gps-status-badge");
    if (badge) {
      badge.style.display = "block";
      badge.innerHTML = `${clientIcon("globe")} <strong>GPS Google Maps:</strong> ${numLat.toFixed(6)}, ${numLng.toFixed(6)} • <a href="${mapsUrl}" target="_blank" rel="noopener noreferrer" class="client-inline-01ddef1a">${clientIcon("map-pin")} Abrir en Google Maps</a>`;
    }
    persistClientProgress();
  }

  deliveryMarker.on('dragend', function (e) {
    const latLng = e.target.getLatLng();
    updateAddressFromMarker(latLng.lat, latLng.lng);
  });

  deliveryMap.on('click', function (e) {
    deliveryMarker.setLatLng(e.latlng);
    updateAddressFromMarker(e.latlng.lat, e.latlng.lng);
  });

  updateAddressFromMarker(initialLat, initialLng);
  setTimeout(() => deliveryMap.invalidateSize(), 300);
}

function getDeviceGPSLocation() {
  if (!navigator.geolocation) {
    showClientToast("Tu navegador o celular no soporta geolocalización GPS", "warning");
    return;
  }

  showClientToast("Obteniendo tu ubicación actual...", "info");

  navigator.geolocation.getCurrentPosition(
    (position) => {
      const lat = parseFloat(position.coords.latitude);
      const lng = parseFloat(position.coords.longitude);
      currentCustomerGPS = { lat, lng };
      selectedDeliveryCoords = { lat, lng };
      updateCustomerDeliveryLocation(lat, lng);

      const dirInput = document.getElementById("deliv-direccion");
      if (dirInput && (!dirInput.value.trim() || dirInput.value.startsWith("Ubicación GPS") || dirInput.value.startsWith("\u{1F4CD}"))) {
        dirInput.value = `Ubicación GPS actual (${lat.toFixed(5)}, ${lng.toFixed(5)})`;
      }

      const mapsUrl = `https://www.google.com/maps?q=${lat.toFixed(6)},${lng.toFixed(6)}`;
      const badge = document.getElementById("gps-status-badge");
      if (badge) {
        badge.style.display = "block";
        badge.innerHTML = `${clientIcon("circle-check")} <strong>Ubicación GPS obtenida:</strong> ${lat.toFixed(6)}, ${lng.toFixed(6)} • <a href="${mapsUrl}" target="_blank" rel="noopener noreferrer" class="client-inline-01ddef1a">${clientIcon("map-pin")} Abrir en Google Maps</a>`;
      }

      if (leafletMap && leafletMarker) {
        leafletMap.setView([Number(lat), Number(lng)], 16);
        leafletMarker.setLatLng([Number(lat), Number(lng)]);
      }
      if (googleMap && googleMapMarker) {
        const point = { lat: Number(lat), lng: Number(lng) };
        googleMap.setCenter(point);
        googleMap.setZoom(16);
        googleMapMarker.setPosition(point);
      }

      showClientToast("¡Ubicación obtenida exitosamente!", "success");
    },
    (error) => {
      let errMsg = "No se pudo obtener la ubicación GPS.";
      if (error.code === error.PERMISSION_DENIED) {
        errMsg = "Permiso de ubicación denegado en tu celular.";
      }
      showClientToast(errMsg, "danger");
    },
    { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 }
  );
}

function openServiceRatingModal() {
  setRatingStars(5);
  const comment = document.getElementById("rating-comment-input");
  if (comment) comment.value = "";
  document.querySelectorAll(".rating-comment-chip").forEach(button => {
    button.classList.remove("is-active");
    button.setAttribute("aria-pressed", "false");
  });
  openModal("service-rating-modal");
}

function setRatingStars(count) {
  currentRatingStars = count;
  const stars = document.querySelectorAll("#star-rating-picker .client-rating-star");
  stars.forEach((s, idx) => {
    const active = idx < count;
    s.classList.toggle("is-active", active);
    s.setAttribute("aria-pressed", String(idx + 1 === count));
  });
}

function setRatingComment(comment) {
  const input = document.getElementById("rating-comment-input");
  if (!input) return;
  input.value = String(comment || "");
  document.querySelectorAll(".rating-comment-chip").forEach(button => {
    const selected = button.getAttribute("data-client-arg-1") === input.value;
    button.classList.toggle("is-active", selected);
    button.setAttribute("aria-pressed", String(selected));
  });
  input.focus();
}

async function submitServiceRating() {
  const comment = document.getElementById("rating-comment-input")?.value.trim() || "Excelente atención y comida deliciosa";
  const u = Auth.getUser();
  const name = u ? `${u.nombre} ${u.apellido}` : "Cliente Satisfecho";

  try {
    let response;
    if (currentPendingOrderId) {
      const hdrs = { ...Auth.getHeaders(), "Content-Type": "application/json" };
      if (currentTrackingToken) hdrs["X-Order-Tracking-Token"] = currentTrackingToken;
      response = await fetch(`/api/v1/cliente/pedidos/${currentPendingOrderId}/resena`, {
        method: "POST",
        headers: hdrs,
        body: JSON.stringify({
          nombre_cliente: name,
          comentario: comment,
          estrellas: currentRatingStars
        })
      });
    } else {
      response = await fetch("/api/v1/cliente/resenas", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          nombre_cliente: name,
          comentario: comment,
          estrellas: currentRatingStars
        })
      });
    }
    const result = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(result.detail || "No se pudo guardar la calificación.");
    showClientToast("¡Gracias por calificar nuestro servicio!", "success");
    closeModal("service-rating-modal");
    showScreen("screen-tracking");
  } catch (error) {
    showClientToast(error.message || "No se pudo guardar la calificación.", "danger");
  }
}

async function submitClientUserRegistration() {
  const nombre = document.getElementById("reg-nombre")?.value;
  const apellido = document.getElementById("reg-apellido")?.value;
  const email = document.getElementById("reg-email")?.value;
  const tel = document.getElementById("reg-tel")?.value;
  const username = document.getElementById("reg-username")?.value;
  const pass = document.getElementById("reg-pass")?.value;

  if (!nombre || !email || !username || !pass) {
    showClientToast("Por favor completa los campos obligatorios de registro.", "warning");
    return;
  }

  try {
    const res = await fetch("/api/v1/auth/register", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        nombre: nombre,
        apellido: apellido || "",
        email: email,
        telefono: tel || "",
        nombre_usuario: username,
        password: pass
      })
    });

    if (!res.ok) {
      const err = await res.json();
      throw new Error(err.detail || "Error al registrar cliente");
    }

    const data = await res.json();
    if (data.access_token) {
      Auth.setAuth(data.access_token, data.usuario);
    }

    showClientToast("¡Registro completado con éxito! Ganaste 50 Puntos de Bienvenida.", "success");
    closeModal("client-register-modal");
    updateProfileUI();
    showCreativeClientWelcomeNotification(true);
  } catch (err) {
    showClientToast(err.message, "danger");
  }
}

let _clientWelcomeShown = false;

function _pickCreativeClientGreeting(user) {
  const hour = new Date().getHours();
  const moment = hour < 12 ? "días" : (hour < 19 ? "tardes" : "noches");
  let seed = 0;
  try {
    seed = Number(localStorage.getItem("dd-welcome-idx") || "0") + 1;
    localStorage.setItem("dd-welcome-idx", String(seed));
  } catch {
    seed = Math.floor(Math.random() * 10);
  }
  if (user && user.nombre) {
    const firstName = String(user.nombre).trim().split(/\s+/)[0];
    const pts = Number(user.puntos_fidelidad || 0);
    const greetings = [
      `¡Qué gusto verte por aquí, ${firstName}! La parrilla está en su punto.`,
      `¡A disfrutar, ${firstName}! Tus antojos recién hechos te esperan.`,
      `¡Buenas ${moment}, ${firstName}! Pide al instante y acumula puntos (${pts} pts).`,
      `¡Bienvenido de vuelta, ${firstName}! ¿Hamburguesa artesanal, perro o combo hoy?`,
      `¡Todo listo para ti, ${firstName}! Hoy puedes armar tu pedido en segundos.`,
      `¡Llegaste al mejor sabor de la ciudad, ${firstName}! Que comience el festín.`
    ];
    return greetings[seed % greetings.length];
  }
  const guestGreetings = [
    `¡Buenas ${moment}! El sabor recién hecho de Donde David te espera.`,
    `¡Antojo activado! Descubre hamburguesas artesanales, combos y promos del día.`,
    `¡Pide fácil, rápido y sin filas! Tu mesa o delivery en pocos toques.`,
    `¡Qué bueno tenerte aquí! Arma tu pedido ideal o escanea tu mesa con la cámara QR.`,
    `¡Bienvenido a Donde David! Regístrate gratis y recibe +50 puntos de bienvenida.`
  ];
  return guestGreetings[seed % guestGreetings.length];
}

function showCreativeClientWelcomeNotification(force = false) {
  if (!force && _clientWelcomeShown) return;
  if (isTableQrSession) return;
  _clientWelcomeShown = true;

  const user = Auth.getUser();
  const title = _pickCreativeClientGreeting(user)
    .replace(/^[\u{1F300}-\u{1FAFF}\u2600-\u27BF\uFE0F\u200D]+\s*/u, "");
  const summary = user
    ? `Tienes ${Number(user.puntos_fidelidad || 0)} pts • Explora el menú, arma combos sin filas, conecta tu mesa con QR o pide delivery, aplica cupones, paga con Pago Móvil y sigue tu pedido en vivo.`
    : "Explora el menú, escanea el QR de tu mesa con la cámara o pide delivery/retiro, arma combos con precio único, paga por Pago Móvil y sigue tu orden en tiempo real.";

  showClientToast(`${title}. ${summary}`, "info", 7000);
}

function updateProfileUI() {
  const u = Auth.getUser();
  const actionsContainer = document.getElementById("profile-actions-container");
  if (typeof window.refreshClientHeaderPills === "function") {
    window.refreshClientHeaderPills();
  }

  if (u) {
    const clientCode = `CLI-${String(u.id).padStart(4, '0')}`;
    if (document.getElementById("profile-name")) document.getElementById("profile-name").innerText = `${u.nombre} ${u.apellido || ''}`;
    const profileEmail = document.getElementById("profile-email");
    if (profileEmail) {
      profileEmail.textContent = "";
      const codeBadge = document.createElement("span");
      codeBadge.className = "client-profile-code";
      setClientIconLabel(codeBadge, "id-card", `CÓDIGO CLIENTE: ${clientCode}`);
      const email = document.createElement("span");
      email.className = "client-profile-email";
      email.textContent = String(u.email || "");
      profileEmail.append(codeBadge, document.createElement("br"), email);
    }
    if (document.getElementById("profile-points-display")) {
      setClientIconLabel(document.getElementById("profile-points-display"), "trophy", `${u.puntos_fidelidad || 0} Puntos`);
    }
    if (document.getElementById("profile-avatar")) {
      const initials = (u.nombre[0] + (u.apellido ? u.apellido[0] : '')).toUpperCase();
      document.getElementById("profile-avatar").innerText = initials;
    }

    if (actionsContainer) {
      actionsContainer.innerHTML = `
        <button class="btn-gold client-profile-action" data-client-action="showScreen" data-client-arg-1="screen-historial">
          ${clientIcon("clipboard-list")} VER MI HISTORIAL COMPLETO DE PEDIDOS
        </button>
        <button class="btn-gold client-profile-action client-profile-logout" data-client-action="logout">
          ${clientIcon("log-out")} Cerrar Sesión
        </button>
      `;
    }

    initSmartRecommendationsAlgorithm();
    loadLoyaltyPanel();
  } else {
    if (actionsContainer) {
      actionsContainer.innerHTML = `
        <button class="btn-gold client-profile-action" data-client-action="openModal" data-client-arg-1="client-login-modal">
          ${clientIcon("key")} INICIAR SESIÓN EN MI CUENTA
        </button>
        <button class="btn-gold client-profile-action client-profile-register" data-client-action="openModal" data-client-arg-1="client-register-modal">
          ${clientIcon("pen-line")} REGISTRARME COMO NUEVO CLIENTE (+50 PTS)
        </button>
      `;
    }
  }
}

const loyaltyRewards = [
  { name: "Bebida Gratis", cost: 50 },
  { name: "Papas Gratis", cost: 100 },
  { name: "Descuento 10%", cost: 150 }
];

async function loadLoyaltyPanel() {
  const historyContainer = document.getElementById("loyalty-history");
  const rewardsContainer = document.getElementById("loyalty-rewards");
  const progress = document.getElementById("loyalty-progress");
  if (!historyContainer || !rewardsContainer || !progress) return;

  if (!Auth.getUser()) {
    progress.textContent = "Inicia sesión para consultar tus puntos y canjear recompensas.";
    rewardsContainer.innerHTML = "";
    historyContainer.innerHTML = "";
    return;
  }

  historyContainer.innerHTML = '<small class="client-inline-5872de20">Cargando movimientos…</small>';
  try {
    const response = await fetch("/api/v1/cliente/puntos/historial", { headers: Auth.getHeaders() });
    if (!response.ok) {
      const error = await response.json();
      throw new Error(error.detail || "No se pudo cargar el historial de puntos.");
    }
    const data = await response.json();
    const points = Number(data.puntos_actuales) || 0;
    const nextReward = loyaltyRewards.find(reward => points < reward.cost);
    if (nextReward) {
      const floor = loyaltyRewards
        .filter(reward => reward.cost <= points)
        .reduce((highest, reward) => Math.max(highest, reward.cost), 0);
      const progressPercent = Math.min(100, Math.round(
        ((points - floor) / (nextReward.cost - floor)) * 100
      ));
      const progressBucket = Math.round(progressPercent / 5) * 5;
      progress.innerHTML = `<strong>${points} puntos</strong> · te faltan ${nextReward.cost - points} para ${escapeClientHtml(nextReward.name)}<div role="progressbar" aria-valuenow="${progressPercent}" aria-valuemin="0" aria-valuemax="100" class="client-loyalty-progress-track"><span class="client-loyalty-progress-fill" data-progress="${progressBucket}"></span></div>`;
    } else {
      progress.innerHTML = `<strong>${points} puntos</strong> · ya puedes canjear todas las recompensas disponibles.`;
    }
    const pointsDisplay = document.getElementById("profile-points-display");
    if (pointsDisplay) setClientIconLabel(pointsDisplay, "trophy", `${points} Puntos`);
    rewardsContainer.innerHTML = loyaltyRewards.map(reward => `
      <div class="client-inline-57f5e8f2">
        <span>${escapeClientHtml(reward.name)} · ${reward.cost} pts</span>
        <button class="btn-gold" type="button" ${points < reward.cost ? "disabled" : ""} data-client-action="redeemLoyaltyReward" data-client-arg-1="${escapeClientHtml(reward.name)}">Canjear</button>
      </div>
    `).join("");
    const history = Array.isArray(data.historial) ? data.historial : [];
    historyContainer.innerHTML = history.length
      ? `<h4 class="client-inline-b00e0724">Movimientos recientes</h4>${history.slice(0, 10).map(item => {
        const date = new Date(item.fecha);
        const dateText = Number.isNaN(date.getTime()) ? "" : date.toLocaleDateString();
        const pointsText = `${Number(item.puntos) > 0 ? "+" : ""}${Number(item.puntos) || 0}`;
        return `<div class="client-loyalty-history-row"><span>${escapeClientHtml(item.concepto)}<small class="client-loyalty-history-date">${escapeClientHtml(dateText)}</small></span><strong>${escapeClientHtml(pointsText)}</strong></div>`;
      }).join("")}`
      : '<small class="client-inline-5872de20">Aún no tienes movimientos de puntos.</small>';
  } catch (error) {
    historyContainer.innerHTML = `<small role="alert" class="client-inline-f51c9d53">${escapeClientHtml(error.message)}</small>`;
    console.error("No se pudo cargar el historial de fidelidad.", error);
  }
}

async function redeemLoyaltyReward(rewardName) {
  try {
    const response = await fetch(`/api/v1/cliente/puntos/canjear?recompensa=${encodeURIComponent(rewardName)}`, {
      method: "POST",
      headers: Auth.getHeaders()
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.detail || "No se pudo canjear la recompensa.");
    showClientToast(`${result.mensaje}. Puntos restantes: ${result.puntos_restantes}.`, "success");
    await loadLoyaltyPanel();
  } catch (error) {
    showClientToast(error.message || "No se pudo canjear la recompensa.", "danger");
  }
}

async function submitClientLogin() {
  const username = document.getElementById("login-username-input")?.value?.trim();
  const pass = document.getElementById("login-pass-input")?.value;
  const rememberCb = document.getElementById("client-remember-credentials");

  if (!username || !pass) {
    showClientToast("Ingresa tu usuario y contraseña", "warning");
    return;
  }

  // Guardar o limpiar solo el nombre de usuario (nunca la contraseña) según checkbox
  try {
    localStorage.removeItem("donde_david_client_saved_pass");
    if (rememberCb && rememberCb.checked) {
      localStorage.setItem("donde_david_client_saved_user", username);
      localStorage.setItem("donde_david_client_remember", "true");
    } else {
      localStorage.removeItem("donde_david_client_saved_user");
      localStorage.removeItem("donde_david_client_remember");
    }
  } catch (err) {
    console.warn("No se pudo guardar la preferencia de recordar usuario", err);
  }

  try {
    const res = await fetch("/api/v1/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ nombre_usuario: username, password: pass })
    });

    if (!res.ok) {
      const err = await res.json();
      throw new Error(err.detail || "Credenciales incorrectas");
    }

    const data = await res.json();
    Auth.setAuth(data.access_token, data.usuario);

    showClientToast(`¡Bienvenido de nuevo, ${data.usuario.nombre}!`, "success");
    closeModal("client-login-modal");
    updateProfileUI();
    showCreativeClientWelcomeNotification(true);
  } catch (err) {
    showClientToast(err.message, "danger");
  }
}

async function initSmartRecommendationsAlgorithm() {
  const u = Auth.getUser();
  if (!u) return;

  try {
    const res = await fetch("/api/v1/cliente/personalizacion", {
      headers: Auth.getHeaders()
    });
    if (!res.ok) {
      const error = await res.json();
      throw new Error(error.detail || "No se pudo cargar tu personalización.");
    }
    const data = await res.json();
    personalizedProducts = data.recomendaciones || [];
    lastUserOrderItems = data.ultima_orden?.items || [];
    lastUserOrderId = data.ultima_orden?.id || null;
    if (typeof window.refreshClientHeaderPills === "function") {
      window.refreshClientHeaderPills();
    }

    const summaryText = lastUserOrderItems
      .map(item => `${item.cantidad}x ${item.nombre}`)
      .join(" + ");
    const homeReorderBox = document.getElementById("reorder-algorithm-container");
    const profileReorderBox = document.getElementById("profile-reorder-container");
    [homeReorderBox, profileReorderBox].forEach(box => {
      if (box) box.style.display = lastUserOrderItems.length ? "block" : "none";
    });
    const summary = document.getElementById("reorder-items-summary");
    const profileSummary = document.getElementById("profile-reorder-summary");
    if (summary) summary.textContent = summaryText;
    if (profileSummary) profileSummary.textContent = summaryText;
    const orderNumber = document.getElementById("reorder-price-val");
    const profileOrderNumber = document.getElementById("profile-reorder-price-val");
    if (orderNumber) orderNumber.textContent = String(lastUserOrderId || "");
    if (profileOrderNumber) profileOrderNumber.textContent = String(lastUserOrderId || "");

    renderSmartRecommendations(personalizedProducts);
  } catch (error) {
    console.error("Error al cargar personalización:", error);
  }
}

function renderSmartRecommendations(products = personalizedProducts) {
  const recomGrid = document.getElementById("smart-recommendations-grid");
  const recomBox = document.getElementById("smart-recommendations-container");
  const profileRecomGrid = document.getElementById("profile-smart-recommendations-grid");
  const profileRecomBox = document.getElementById("profile-smart-recommendations-container");

  const suggested = (products || []).filter(product => Number(product.stock) > 0).slice(0, 3);
  if (suggested.length === 0) {
    if (recomBox) recomBox.style.display = "none";
    if (profileRecomBox) profileRecomBox.style.display = "none";
    return;
  }

  let html = "";
  suggested.forEach(p => {
    const thumb = _getProductCardThumb(p);
    const imageUrl = escapeClientHtml(thumb.url);
    const price = Number(p.precio);
    html += `
      <div class="client-inline-b9dd9179">
        ${thumb.tipo === "video"
          ? `<video src="${imageUrl}" muted loop autoplay playsinline preload="metadata" class="client-inline-4b7b8b01"></video>`
          : `<img src="${imageUrl}" class="client-inline-62efc438" alt="${escapeClientHtml(p.nombre)}" data-client-image-fallback="logo">`}
        <div class="client-inline-085c2b83">${escapeClientHtml(p.nombre)}</div>
        <small class="client-inline-5872de20">${escapeClientHtml(p.motivo || "")}</small>
        <div class="client-inline-2862df9d">
          <span class="client-inline-e22bc61d">$${Number.isFinite(price) ? price.toFixed(2) : "0.00"}</span>
          <button class="btn-gold client-inline-4b0f9f01" data-client-action="addQuickProductToCart" data-client-arg-1="${Number(p.id)}" data-client-arg-1-type="number">${clientIcon("zap")} Agregar</button>
        </div>
      </div>
    `;
  });

  if (recomGrid && recomBox) {
    recomGrid.innerHTML = html;
    recomBox.style.display = "block";
  }
  if (profileRecomGrid && profileRecomBox) {
    profileRecomGrid.innerHTML = html;
    profileRecomBox.style.display = "block";
  }
}

function addQuickProductToCart(prodId) {
  const p = toonProducts.find(item => Number(item.id) === Number(prodId))
    || personalizedProducts.find(item => Number(item.id) === Number(prodId));
  if (!p) return;
  if (Number(p.stock) < 1) {
    showClientToast("Este producto no tiene existencias disponibles.", "warning");
    return;
  }
  const price = Number(p.precio_promocion || p.precio || 0);

  toonCart.push({
    producto_id: p.id,
    nombre: p.nombre,
    imagen_url: _getProductCardThumb(p).url,
    precio_unitario: price,
    cantidad: 1,
    subtotal: price,
    puntos_fidelidad: Math.max(0, Number(p.puntos_fidelidad) || 0),
    opciones: [],
    extras: [],
    tiempo_preparacion: Number(p.tiempo_preparacion) || 15
  });
  updateCartNavBadge();
  showClientToast(`${p.nombre} agregado al carrito`, "success");
}

async function repeatLastOrderOneClick() {
  if (!lastUserOrderItems || lastUserOrderItems.length === 0) {
    showClientToast("Todavía no tienes pedidos anteriores para repetir.", "info");
    return;
  }

  if (toonProducts.length === 0) await loadToonProducts();
  const items = [];
  for (const previousItem of lastUserOrderItems) {
    const product = toonProducts.find(item => item.id === previousItem.producto_id);
    if (!product || !product.activo || !product.disponible || product.stock < previousItem.cantidad) {
      showClientToast(`${previousItem.nombre} ya no está disponible en la cantidad solicitada. No se agregó ningún artículo.`, "warning");
      return;
    }
    let options = [];
    let extras = [];
    if (previousItem.personalizaciones) {
      try {
        const parsed = JSON.parse(previousItem.personalizaciones);
        options = Array.isArray(parsed.opciones) ? parsed.opciones : [];
        extras = Array.isArray(parsed.extras) ? parsed.extras : [];
      } catch (error) {
        console.warn("No se pudieron recuperar las opciones del pedido anterior.", error);
      }
    }
    const currentExtras = getProductExtras(product);
    if (extras.some(name => !currentExtras.some(extra => extra.nombre === name))) {
      showClientToast(`${previousItem.nombre} ya no tiene todos los extras del pedido anterior. No se agregó ningún artículo.`, "warning");
      return;
    }
    const extraPrice = extras.reduce((total, name) => total + Number(currentExtras.find(extra => extra.nombre === name).precio), 0);
    const price = Number(product.precio_promocion || product.precio || 0) + extraPrice;
    items.push({
      producto_id: product.id,
      nombre: product.nombre,
      imagen_url: _getProductCardThumb(product).url,
      precio_unitario: price,
      cantidad: previousItem.cantidad,
      subtotal: price * previousItem.cantidad,
      puntos_fidelidad: Math.max(0, Number(product.puntos_fidelidad) || 0),
      opciones: options,
      extras,
      tiempo_preparacion: Number(product.tiempo_preparacion) || 15
    });
  }
  toonCart.push(...items);
  updateCartNavBadge();
  showClientToast(`Pedido #${lastUserOrderId} cargado. Revisa precios y modalidad antes de confirmar.`, "success");
  startCheckoutFlow();
}

async function sendTableServiceRequest(type) {
  if (!isTableQrSession || !currentDetectedMesa) {
    showClientToast("Abre el menú con el QR de tu mesa para solicitar atención.", "warning");
    return;
  }
  try {
    const response = await fetch("/api/v1/cliente/solicitudes-mesa", {
      method: "POST",
      headers: { "Content-Type": "application/json", ...Auth.getHeaders() },
      body: JSON.stringify({
        numero_mesa: Number(currentDetectedMesa),
        tipo
      })
    });
    const body = await response.json();
    if (!response.ok) throw new Error(body.detail || "No se pudo enviar la solicitud.");
    showClientToast(body.mensaje || "Solicitud enviada al equipo de sala.", "success");
  } catch (error) {
    showClientToast(error.message || "No se pudo enviar la solicitud.", "danger");
  }
}

const CLIENT_DELEGATED_ACTIONS = new Set([
  "addAllPromoGroupToCart", "addModalProductToCart", "addQuickProductToCart",
  "addSinglePromoGroupItem", "addUpsellProduct", "adjustModalQty",
  "adjustPromoBundleQty", "adjustPromoGroupItemQty", "adjustToonCartQuantity",
  "applyCheckoutCoupon", "closeDishLightbox",
  "closeModal", "closeProductModal", "closeQrScannerModal",
  "confirmDeliveryMapLocation", "continueToOrderSummary", "continueToPayment",
  "editPromoGroupProduct", "editToonCartItem", "filterCategoryToon",
  "filterHomeProducts", "filterMenuProducts", "getDeviceGPSLocation",
  "handleCarouselClick", "handleIngredientChange", "openDeliveryMapModal",
  "openDishLightbox", "openModal", "openProductGalleryFromCard",
  "openProductModal", "openPromoGroupModal", "openQrScannerModal",
  "openServiceRatingModal", "orderFromDishLightbox", "prevCarouselSlide",
  "nextCarouselSlide", "refreshTrackedOrder", "redeemLoyaltyReward",
  "removeToonCartItem", "reorderHistoryOrder", "repeatLastOrderOneClick",
  "sanitizeFourDigitRef", "selectDishLightboxSlide", "selectModalHeroSlide",
  "sendTableServiceRequest", "setCarouselSlide", "setClientProductSort",
  "setCheckoutModalityQuick", "setCheckoutTipAmount", "setMenuModeFilter",
  "setRatingComment", "setRatingStars", "showScreen", "startCheckoutFlow", "startClientTour",
  "startRealCameraQrScanner", "stepDishLightbox", "submitClientLogin",
  "submitClientUserRegistration", "submitFinalOrder", "submitServiceRating",
  "syncMesaPaymentMode", "toggleCheckoutFields", "toggleClientPasswordVisibility",
  "toggleClientPromoPick", "toggleConTodoIngredients", "toggleFavoriteProduct",
  "trackOrderById", "updateCheckoutAmountHint", "updateCheckoutPaymentFields",
  "updateCheckoutTipAmountFromInput", "uploadMobilePaymentScreenshot"
]);

function getClientDelegatedArgs(element, event) {
  const args = [];
  for (let index = 1; element.hasAttribute(`data-client-arg-${index}`); index += 1) {
    const rawValue = element.getAttribute(`data-client-arg-${index}`);
    const type = element.getAttribute(`data-client-arg-${index}-type`) || "string";
    if (type === "special") {
      const specialArgs = {
        "$value": element.value,
        "$checked": element.checked,
        "$element": element,
        "$event": event
      };
      if (!Object.prototype.hasOwnProperty.call(specialArgs, rawValue)) {
        throw new Error(`Argumento de evento de cliente no reconocido: ${rawValue}`);
      }
      args.push(specialArgs[rawValue]);
    } else if (type === "number") {
      const value = Number(rawValue);
      if (!Number.isFinite(value)) throw new TypeError(`Argumento numérico inválido: ${rawValue}`);
      args.push(value);
    } else if (type === "boolean") {
      if (rawValue !== "true" && rawValue !== "false") {
        throw new TypeError(`Argumento booleano inválido: ${rawValue}`);
      }
      args.push(rawValue === "true");
    } else if (type === "null") {
      if (rawValue !== "null") throw new TypeError(`Argumento nulo inválido: ${rawValue}`);
      args.push(null);
    } else if (type === "string") {
      args.push(rawValue);
    } else {
      throw new TypeError(`Tipo de argumento de evento desconocido: ${type}`);
    }
  }
  return args;
}

function runClientDelegatedAction(element, event) {
  const action = element.dataset.clientAction;
  if (action === "reload-page") {
    event.preventDefault();
    window.location.reload();
    return;
  }
  if (action === "close-lightbox-backdrop") {
    if (event.target === element) closeDishLightbox();
    return;
  }
  if (action === "switch-register-to-login") {
    closeModal("client-register-modal", false);
    openModal("client-login-modal");
    return;
  }
  if (action === "switch-login-to-register") {
    closeModal("client-login-modal", false);
    openModal("client-register-modal");
    return;
  }
  if (action === "logout") {
    Auth.logout();
    return;
  }
  if (!CLIENT_DELEGATED_ACTIONS.has(action)) {
    throw new Error(`Acción de interfaz de cliente no permitida: ${action}`);
  }
  const handler = window[action];
  if (typeof handler !== "function") {
    throw new Error(`No se encontró el controlador de interfaz de cliente: ${action}`);
  }
  handler(...getClientDelegatedArgs(element, event));
}

document.addEventListener("click", event => {
  if (!(event.target instanceof Element)) return;
  const control = event.target.closest("[data-client-action]");
  if (!control) return;
  if (control instanceof HTMLAnchorElement) event.preventDefault();
  runClientDelegatedAction(control, event);
});

document.addEventListener("input", event => {
  if (!(event.target instanceof Element)) return;
  const control = event.target.closest("[data-client-input]");
  if (!control) return;
  const action = control.dataset.clientInput;
  if (!CLIENT_DELEGATED_ACTIONS.has(action)) throw new Error(`Acción de entrada de cliente no permitida: ${action}`);
  const handler = window[action];
  if (typeof handler !== "function") throw new Error(`No se encontró el controlador de entrada de cliente: ${action}`);
  handler(...getClientDelegatedArgs(control, event));
});

document.addEventListener("change", event => {
  if (!(event.target instanceof Element)) return;
  const control = event.target.closest("[data-client-change]");
  if (!control) return;
  const action = control.dataset.clientChange;
  if (!CLIENT_DELEGATED_ACTIONS.has(action)) throw new Error(`Acción de cambio de cliente no permitida: ${action}`);
  const handler = window[action];
  if (typeof handler !== "function") throw new Error(`No se encontró el controlador de cambio de cliente: ${action}`);
  handler(...getClientDelegatedArgs(control, event));
});

document.addEventListener("keydown", event => {
  if (event.key !== "Enter" && event.key !== " ") return;
  if (!(event.target instanceof Element)) return;
  const control = event.target.closest('[data-client-action][role="button"]');
  if (!control || control instanceof HTMLButtonElement
    || (control instanceof HTMLAnchorElement && control.hasAttribute("href"))) return;
  event.preventDefault();
  runClientDelegatedAction(control, event);
});

document.addEventListener("error", event => {
  const image = event.target;
  if (!(image instanceof HTMLImageElement) || !image.dataset.clientImageFallback) return;
  delete image.dataset.clientImageFallback;
  image.src = "/static/img/logo.png";
}, true);

document.addEventListener("DOMContentLoaded", () => {
  clientIconObserver.observe(document.body, { childList: true, subtree: true });
  scheduleClientIconRender();
  loadClientFavorites();
  const homeCarousel = document.getElementById("home-promo-banner-container");
  if (homeCarousel) {
    let homeTouchStartX = 0;
    homeCarousel.addEventListener("touchstart", e => {
      homeTouchStartX = e.changedTouches?.[0]?.clientX || 0;
    }, { passive: true });
    homeCarousel.addEventListener("touchend", e => {
      const activeList = (toonPromos || []).filter(p => p && p.activo !== false);
      if (activeList.length < 2) return;
      const delta = (e.changedTouches?.[0]?.clientX || 0) - homeTouchStartX;
      if (Math.abs(delta) < 40) return;
      if (delta < 0) nextCarouselSlide(activeList.length);
      else prevCarouselSlide(activeList.length);
    }, { passive: true });
  }
  const lightboxStage = document.getElementById("dish-lightbox-stage");
  if (lightboxStage) {
    let lbStartX = 0;
    lightboxStage.addEventListener("touchstart", e => {
      lbStartX = e.changedTouches?.[0]?.clientX || 0;
    }, { passive: true });
    lightboxStage.addEventListener("touchend", e => {
      const delta = (e.changedTouches?.[0]?.clientX || 0) - lbStartX;
      if (Math.abs(delta) < 35) return;
      stepDishLightbox(delta < 0 ? 1 : -1);
    }, { passive: true });
  }
  document.addEventListener("keydown", e => {
    const lb = document.getElementById("product-gallery-lightbox");
    if (!lb || !lb.classList.contains("open")) return;
    if (e.key === "Escape") closeDishLightbox();
    else if (e.key === "ArrowRight") stepDishLightbox(1);
    else if (e.key === "ArrowLeft") stepDishLightbox(-1);
  });
});
