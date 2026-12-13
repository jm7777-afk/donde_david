let adminStats = null;
let adminMesas = [];
let qrRequestSequence = 0;
let adminInsumos = [];
let adminProducts = [];
let adminCategories = [];
let editingCategoryId = null;
let adminCategoryMediaItems = [];
let adminCategoryMediaOffset = 0;
let adminCategoryMediaTotal = 0;
let adminCategoryMediaLoaded = false;
let adminCategoryMediaLoading = false;
let adminCategoryMediaRefreshPending = false;
let adminGuiaItems = [];
let adminPromos = [];
let editingPromoId = null;
let editingRecipeProductId = null;
let adminResenas = [];
let adminPublicaciones = [];
let selectedInsumoForIngreso = null;
let tasaCambioBs = null;
let tasaCambioEur = null;
let adminExtraDivisas = [];
let currentWizardStep = 1;
let lastDashboardUpdatedAt = null;
let dashboardStatsRequestId = 0;
let dashboardStaleTimer = null;

const ADMIN_DELEGATED_ACTIONS = new Set([
  "addExtraCurrencyRow", "addRecipeRowUI", "applyAdminMetricFilters", "clearLogsPrompt",
  "closeAdminDrawer", "closeModal", "deleteBackup", "deleteCategoria", "deleteGuiaItem",
  "deleteMesa", "deleteProducto", "deletePromo", "deletePublicacion", "deleteResena",
  "downloadBackup", "downloadLogs", "exportAuditoriaCSV", "exportSalesReportCsv",
  "exportTop30DaysReport", "loadAuditoria", "loadLogs", "loadProfitabilityAndSlaReport",
  "loadTop30DaysReport", "onPromoTypeOrCountChange", "openAdminScreensModal",
  "openCompraInventarioModal", "openCreateUserModal", "openEditProductModal",
  "openEditPromo", "openEditUserModal", "openIngresoInsumoModal", "openModal",
  "openNewComboModal", "openNewPromoModal", "openProductModal", "openRealtimeOpsModal", "openRecipeModal",
  "populateCompraTargetOptions", "printAdminDashboardSummary", "promptCreateBackup",
  "printQrMesa", "promptFormatDatabase", "promptRestoreBackup", "refreshBcvRate", "removeAdminRecipeRow",
  "removeExtraCurrencyRow", "renderProducts", "renderPromoProductsPicker", "retryDashboardStats",
  "openCategoryModal", "openEditCategoryModal", "loadCategoryMediaGallery",
  "restoreProducto", "selectCategoryMedia", "submitCompraInventario", "submitCreateCategory", "submitCreateGuia",
  "submitCreateInsumo", "submitCreateMesa", "submitCreateProduct", "submitCreatePromo",
  "submitCreatePublicacion", "submitCreateResena", "submitCurrencyRatesOnly",
  "submitIngresoInsumo", "submitProductRecipe", "submitSavePortalConfigs",
  "submitUpdateProduct", "submitUserForm", "switchAdminModalSection", "switchTab",
  "toggleAdminIvaQuick", "toggleCategoryMediaGallery", "toggleLogAutoRefresh", "togglePromoProductSelection",
  "updateCategoryImagePreview",
  "toggleUserActive", "updatePromoPriceSummary", "uploadLocalFile",
  "uploadProductGalleryFiles", "viewAuditDetail", "viewQrMesa", "wizardNav"
]);

function runAdminDelegatedAction(actionName, args) {
  if (actionName === "adminLogout") {
    Auth.logout();
    return;
  }
  if (actionName === "adminPrint") {
    window.print();
    return;
  }
  if (!ADMIN_DELEGATED_ACTIONS.has(actionName)) {
    console.error(`Acción de administración no permitida: ${actionName}`);
    return;
  }
  const action = window[actionName];
  if (typeof action !== "function") {
    console.error(`No se encontró la acción de administración: ${actionName}`);
    return;
  }
  action(...args);
}

function handleAdminDelegatedEvent(event, eventType) {
  if (!(event.target instanceof Element)) return;
  const trigger = event.target.closest("[data-admin-event]");
  const keyboardActivation = eventType === "keyup"
    && trigger?.getAttribute("role") === "button"
    && (event.key === "Enter" || event.key === " ");
  if (!trigger || (trigger.dataset.adminEvent !== eventType && !keyboardActivation)) return;
  if (trigger.dataset.adminKey && trigger.dataset.adminKey !== event.key) return;
  if (keyboardActivation) event.preventDefault();

  const resolveArgs = args => args.map(value => {
    if (value === "__event__") return event;
    if (value === "__checked__") return trigger.checked;
    return value;
  });
  if (trigger.dataset.adminActions) {
    JSON.parse(trigger.dataset.adminActions).forEach(([name, args]) => {
      runAdminDelegatedAction(name, resolveArgs(args));
    });
    return;
  }
  runAdminDelegatedAction(
    trigger.dataset.adminAction,
    resolveArgs(JSON.parse(trigger.dataset.adminArgs || "[]"))
  );
}

function renderAdminIcons(root) {
  if (!window.lucide || typeof window.lucide.createIcons !== "function") {
    console.error("No se pudo cargar Lucide para los iconos del panel de administración.");
    return;
  }
  window.lucide.createIcons({ root });
}

document.addEventListener("click", event => handleAdminDelegatedEvent(event, "click"));
document.addEventListener("change", event => handleAdminDelegatedEvent(event, "change"));
document.addEventListener("input", event => handleAdminDelegatedEvent(event, "input"));
document.addEventListener("keyup", event => handleAdminDelegatedEvent(event, "keyup"));
document.addEventListener("error", event => {
  const image = event.target;
  if (!(image instanceof HTMLImageElement) || !image.dataset.adminFallbackSrc) return;
  const fallbackSrc = image.dataset.adminFallbackSrc;
  image.removeAttribute("data-admin-fallback-src");
  image.src = fallbackSrc;
}, true);

function escapeAdminHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, char => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  })[char]);
}

function parseProductEditorList(rawValue, kind) {
  const rows = rawValue.split(/\r?\n/).map(line => line.trim()).filter(Boolean);
  if (rows.length > 30) throw new Error("Se permiten hasta 30 elementos por producto.");
  return rows.map((row, index) => {
    const [first, second, ...rest] = row.split("|").map(value => value.trim());
    if (rest.length || !first || !second) {
      throw new Error(`Revisa la línea ${index + 1}; utiliza el formato indicado.`);
    }
    if (kind === "extras") {
      const price = Number(second);
      if (!Number.isFinite(price) || price < 0 || price > 100000) {
        throw new Error(`El precio del extra en la línea ${index + 1} debe ser válido.`);
      }
      return { nombre: first, precio: price };
    }
    if (!["imagen", "video"].includes(first.toLowerCase())) {
      throw new Error(`El tipo de contenido en la línea ${index + 1} debe ser imagen o video.`);
    }
    if (!(second.startsWith("https://") || second.startsWith("/static/uploads/") || second.startsWith("/api/v1/cliente/media/"))) {
      throw new Error(`La URL multimedia en la línea ${index + 1} debe ser HTTPS o una imagen subida al servidor.`);
    }
    return { tipo: first.toLowerCase(), url: second };
  });
}

function productEditorListValue(jsonValue, kind) {
  try {
    const values = JSON.parse(jsonValue || "[]");
    if (!Array.isArray(values)) return "";
    return values.map(item => kind === "extras"
      ? `${item.nombre} | ${item.precio}`
      : `${item.tipo} | ${item.url}`).join("\n");
  } catch (error) {
    console.error(`No se pudo leer la configuración ${kind} del producto.`, error);
    return "";
  }
}

document.addEventListener("DOMContentLoaded", () => {
  renderAdminIcons(document.body);
  const iconObserver = new MutationObserver(records => {
    records.forEach(record => {
      Array.from(record.addedNodes).forEach(node => {
        if (node instanceof Element && (node.matches("i[data-lucide]") || node.querySelector("i[data-lucide]"))) {
          renderAdminIcons(node);
        }
      });
    });
  });
  iconObserver.observe(document.body, { childList: true, subtree: true });

  if (!Auth.requireRole("admin")) return;

  loadDashboardStats();
  loadGuiaAdmin();
  loadMesas();
  loadInsumos();
  loadProducts();
  loadCategories();
  loadUsers();
  loadPromosAdmin();
  loadResenasAdmin();
  loadPublicacionesAdmin();
  loadPortalConfigsAdmin();
  const requestedTab = window.location.hash.replace(/^#tab-/, "");
  if (["dashboard", "productos", "inventario", "promociones", "combos", "publicaciones", "portal", "mesas", "categorias", "usuarios"].includes(requestedTab)) {
    switchTab(requestedTab);
  }

  new WSClient((event, data) => {
    if (event === "NUEVO_PEDIDO" || event === "PAGO_CONFIRMADO") {
      loadDashboardStats();
      loadMesas();
      loadInsumos();
    } else if (event === "CONFIGURACION_ACTUALIZADA" || event === "TASA_ACTUALIZADA") {
      loadPortalConfigsAdmin();
    } else if (event === "PROMOCIONES_ACTUALIZADAS") {
      loadPromosAdmin();
    } else if (event === "ALERTA_STOCK_CRITICO") {
      loadInsumos();
      loadProducts();
      const firstAlert = Array.isArray(data?.alertas) && data.alertas[0] ? data.alertas[0] : null;
      const msg = firstAlert
        ? `${firstAlert.nombre}: quedan ${firstAlert.stock} (mínimo ${firstAlert.stock_minimo}).`
        : "Uno o más productos/insumos alcanzaron nivel crítico.";
      if (typeof notifyHighPriority === "function") {
        notifyHighPriority({
          area: "INVENTARIO",
          title: "Stock crítico detectado",
          message: msg,
          level: "critical",
          tag: `stock-crit-${firstAlert?.id || Date.now()}`,
        });
      } else {
        showToast(` ${msg}`, "danger");
      }
    }
  });
});

function formatPriceDual(usdAmount) {
  const usd = Number(usdAmount) || 0;
  if (!Number.isFinite(tasaCambioBs) || tasaCambioBs <= 0) return `$${usd.toFixed(2)}`;
  const bsAmount = (usd * tasaCambioBs).toFixed(2);
  return `$${usd.toFixed(2)} <br><small class="admin-extracted-7079730f">(Bs. ${bsAmount})</small>`;
}

function _isAdminAllowedMediaUrl(value) {
  const url = String(value || "").trim();
  return /^(https:\/\/|\/static\/|\/api\/v1\/cliente\/media\/)/i.test(url) && !url.startsWith("//");
}

function _isAdminVideoMedia(url, explicitType = "") {
  if (String(explicitType || "").toLowerCase() === "video") return true;
  return /(\.(mp4|webm|mov|m4v)|[?&]tipo=video)(?:$|[?&#])/i.test(String(url || "").trim());
}

function _resolveAdminProductMedia(product) {
  const main = String(product?.imagen_url || "").trim();
  if (_isAdminAllowedMediaUrl(main)) {
    return { url: main, isVideo: _isAdminVideoMedia(main) };
  }
  try {
    const parsed = JSON.parse(product?.media_json || "[]");
    if (Array.isArray(parsed)) {
      const preferred = parsed.find(m => m && _isAdminAllowedMediaUrl(m.url) && m.tipo !== "video")
        || parsed.find(m => m && _isAdminAllowedMediaUrl(m.url));
      if (preferred) {
        const cleanUrl = String(preferred.url).trim();
        return { url: cleanUrl, isVideo: _isAdminVideoMedia(cleanUrl, preferred.tipo) };
      }
    }
  } catch (e) {}
  return { url: "/static/img/logo.png", isVideo: false };
}

function _renderAdminThumbHtml(rawUrl, altText, widthPx = 44, heightPx = 44, radiusPx = 8, explicitType = "") {
  const url = _isAdminAllowedMediaUrl(rawUrl) ? String(rawUrl).trim() : "/static/img/logo.png";
  const safeUrl = escapeAdminHtml(url);
  const thumbClass = `admin-media-thumb admin-media-thumb--${widthPx}x${heightPx} admin-media-thumb--radius-${radiusPx}`;
  if (_isAdminVideoMedia(url, explicitType)) {
    return `<video src="${safeUrl}" class="${thumbClass}" muted loop autoplay playsinline preload="metadata"></video>`;
  }
  return `<img src="${safeUrl}" alt="${escapeAdminHtml(altText || "")}" class="${thumbClass}" loading="lazy" data-admin-fallback-src="/static/img/logo.png">`;
}

async function uploadLocalFile(event, targetInputId) {
  const file = event.target.files[0];
  if (!file) return;

  const formData = new FormData();
  formData.append("file", file);

  const isVideoFile = String(file.type || "").startsWith("video/") || /\.(mp4|webm|mov|m4v)$/i.test(file.name || "");
  showToast(`Subiendo ${isVideoFile ? "video" : "imagen"} a la base de datos...`, "info");

  try {
    const res = await fetch("/api/v1/admin/upload", {
      method: "POST",
      headers: Auth.getToken() ? { Authorization: `Bearer ${Auth.getToken()}` } : {},
      body: formData
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.detail || "Error al subir archivo");
    const targetInput = document.getElementById(targetInputId);
    if (targetInput) targetInput.value = data.url;
    if (targetInputId === "cat-img") {
      updateCategoryImagePreview();
      adminCategoryMediaLoaded = false;
      if (!document.getElementById("cat-media-gallery")?.hidden) {
        if (adminCategoryMediaLoading) {
          adminCategoryMediaRefreshPending = true;
        } else {
          loadCategoryMediaGallery(true);
        }
      }
    }
    if (targetInputId === "guia-media-url") {
      const mediaTypeSel = document.getElementById("guia-tipo-media");
      if (mediaTypeSel) mediaTypeSel.value = (data.media_type === "video" || isVideoFile) ? "video" : "imagen";
    }
    showToast(
      data.provider === "database"
        ? `¡${(data.media_type === "video" || isVideoFile) ? "Video" : "Imagen"} guardado en la base de datos con éxito!`
        : "¡Archivo guardado en el servidor con éxito!",
      "success"
    );
  } catch (err) {
    showToast(err.message || "Error al subir archivo", "danger");
  } finally {
    event.target.value = "";
  }
}

async function uploadProductGalleryFiles(event, textareaId) {
  const files = Array.from(event.target.files || []);
  const textarea = document.getElementById(textareaId);
  if (!files.length || !textarea) return;

  showToast(`Subiendo ${files.length} archivo(s) multimedia a la galería en BD...`, "info");
  let uploadedCount = 0;
  const mainInputId = textareaId === "edit-prod-media" ? "edit-prod-img" : "prod-img";
  const mainInput = document.getElementById(mainInputId);
  for (const file of files) {
    const formData = new FormData();
    formData.append("file", file);
    const isVideoFile = String(file.type || "").startsWith("video/") || /\.(mp4|webm|mov|m4v)$/i.test(file.name || "");
    try {
      const res = await fetch("/api/v1/admin/upload", {
        method: "POST",
        headers: Auth.getToken() ? { Authorization: `Bearer ${Auth.getToken()}` } : {},
        body: formData
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.detail || "No se pudo subir un archivo.");
      const kind = (data.media_type === "video" || isVideoFile) ? "video" : "imagen";
      const line = `${kind} | ${data.url}`;
      const existing = textarea.value.trim();
      textarea.value = existing ? `${existing}\n${line}` : line;
      if (mainInput && !mainInput.value.trim() && kind === "imagen") {
        mainInput.value = data.url;
      }
      uploadedCount += 1;
    } catch (err) {
      showToast(err.message || "Error subiendo archivo de galería.", "danger");
    }
  }
  event.target.value = "";
  if (uploadedCount > 0) {
    showToast(` ${uploadedCount} archivo(s) guardado(s) en la BD y añadidos a la galería.`, "success");
  }
}

function toggleAdminDrawer() {
  const drawer = document.getElementById("admin-sidebar-drawer");
  if (!drawer) return;

  let overlay = document.getElementById("admin-drawer-overlay");
  if (!overlay) {
    overlay = document.createElement("div");
    overlay.id = "admin-drawer-overlay";
    overlay.className = "admin-drawer-overlay";
    overlay.setAttribute("aria-hidden", "true");
    overlay.addEventListener("click", closeAdminDrawer);
    document.body.appendChild(overlay);
  }

  drawer.classList.toggle("open");
  const isOpen = drawer.classList.contains("open");
  overlay.classList.toggle("open", isOpen);
  overlay.setAttribute("aria-hidden", String(!isOpen));
  drawer.setAttribute("aria-hidden", String(!isOpen));
  document.querySelector(".admin-menu-toggle")?.setAttribute("aria-expanded", String(isOpen));
}

function closeAdminDrawer() {
  const drawer = document.getElementById("admin-sidebar-drawer");
  const overlay = document.getElementById("admin-drawer-overlay");
  if (drawer) drawer.classList.remove("open");
  if (drawer) drawer.setAttribute("aria-hidden", "true");
  if (overlay) {
    overlay.classList.remove("open");
    overlay.setAttribute("aria-hidden", "true");
  }
  document.querySelector(".admin-menu-toggle")?.setAttribute("aria-expanded", "false");
}

document.addEventListener("keydown", event => {
  if (event.key === "Escape") closeAdminDrawer();
});

function switchTab(tabId) {
  document.querySelectorAll(".tab-btn, .admin-sidebar-btn").forEach(b => b.classList.remove("active"));
  document.querySelectorAll(".tab-content").forEach(c => c.classList.remove("active"));

  const btns = Array.from(document.querySelectorAll(".tab-btn, .admin-sidebar-btn"))
    .filter(button => button.dataset.adminAction === "switchTab" && JSON.parse(button.dataset.adminArgs || "[]")[0] === tabId);
  btns.forEach(b => b.classList.add("active"));
  if (["auditoria", "logs", "backups"].includes(tabId)) {
    document.getElementById("btn-system-maintenance")?.classList.add("active");
  }
  const content = document.getElementById(`tab-${tabId}`);
  if (content) content.classList.add("active");

  closeAdminDrawer();

  // Gestión de ciclos de vida por pestaña
  if (tabId === "auditoria") {
    loadAuditoria();
  } else if (tabId === "logs") {
    loadLogs();
  } else if (tabId === "backups") {
    loadBackups();
  } else {
    // Si sale de logs, apagar auto-refresco para ahorrar recursos
    if (window._logAutoRefreshInterval) {
      clearInterval(window._logAutoRefreshInterval);
      window._logAutoRefreshInterval = null;
      const toggle = document.getElementById("log-autorefresh-toggle");
      if (toggle) toggle.checked = false;
    }
  }
}

function openModal(id) { document.getElementById(id).classList.add("open"); }
function closeModal(id) { document.getElementById(id).classList.remove("open"); }

function openAdminScreenGuide() {
  openModal("system-screen-guide-modal");
}

/* ==================== WIZARD DE CONFIGURACIÓN INICIAL ==================== */
function openWizardModal() {
  currentWizardStep = 1;
  updateWizardUI();
  openModal("wizard-modal");
}

function wizardNav(direction) {
  currentWizardStep += direction;
  if (currentWizardStep < 1) currentWizardStep = 1;
  if (currentWizardStep > 4) {
    submitWizardFinish();
    return;
  }
  updateWizardUI();
}

function updateWizardUI() {
  document.querySelectorAll(".wizard-step").forEach((s, idx) => {
    s.classList.toggle("active", idx + 1 === currentWizardStep);
  });

  const stepTitles = [
    "Paso 1 de 4: Identidad y Moneda",
    "Paso 2 de 4: Menú y Productos",
    "Paso 3 de 4: Mesas y Códigos QR",
    "Paso 4 de 4: Resumen de Usuarios"
  ];
  document.getElementById("wizard-step-title").innerText = stepTitles[currentWizardStep - 1];

  const btnPrev = document.getElementById("wiz-btn-prev");
  const btnNext = document.getElementById("wiz-btn-next");

  btnPrev.classList.toggle("u-display-none", currentWizardStep === 1);
  btnNext.innerText = currentWizardStep === 4 ? " FINALIZAR Y GUARDAR CONFIGURACIÓN" : "Siguiente →";
}

async function submitWizardFinish() {
  const nombre = document.getElementById("wiz-nombre").value;
  const historia = document.getElementById("wiz-historia").value;
  const tasa = document.getElementById("wiz-tasa").value.trim();
  const whatsapp = document.getElementById("wiz-whatsapp").value;

  if (tasa && (!Number.isFinite(Number(tasa)) || Number(tasa) <= 0)) {
    showToast("La tasa manual debe ser un número mayor que cero.", "warning");
    return;
  }
  tasaCambioBs = Number(tasa) > 0 ? Number(tasa) : null;

  const items = [
    { clave: "nombre_restaurante", valor: nombre },
    { clave: "historia_restaurante", valor: historia },
    { clave: "whatsapp_contacto", valor: whatsapp }
  ];
  if (tasa) items.push({ clave: "tasa_cambio_bs", valor: tasa });

  try {
    const response = await fetch("/api/v1/admin/configuraciones/lote", {
      method: "POST",
      headers: Auth.getHeaders(),
      body: JSON.stringify({ configuraciones: items })
    });
    if (!response.ok) {
      const error = await response.json();
      throw new Error(error.detail || "El servidor rechazó la configuración.");
    }
    showToast("Configuración inicial guardada correctamente.", "success");
    closeModal("wizard-modal");
    await loadPortalConfigsAdmin();
    loadDashboardStats();
  } catch (err) {
    showToast(`No se guardó la configuración: ${err.message}`, "danger");
  }
}

async function loadDashboardStats() {
  const requestId = ++dashboardStatsRequestId;
  clearTimeout(dashboardStaleTimer);
  setDashboardDataStatus("loading", adminStats ? "Actualizando indicadores…" : "Cargando indicadores del restaurante…");
  try {
    const cat = document.getElementById("filter-metrics-category")?.value || "todas";
    const pay = document.getElementById("filter-metrics-payment")?.value || "todos";
    const params = new URLSearchParams();
    if (cat && cat !== "todas") params.set("categoria", cat);
    if (pay && pay !== "todos") params.set("metodo_pago", pay);
    const querySuffix = params.toString() ? `?${params.toString()}` : "";
    const res = await fetch(`/api/v1/admin/dashboard-stats${querySuffix}`, { headers: Auth.getHeaders() });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    if (!data || typeof data !== "object" || Array.isArray(data)) {
      throw new TypeError("El servidor devolvió métricas inválidas.");
    }
    if (requestId !== dashboardStatsRequestId) return;

    adminStats = data;
      const vHoy = Number(adminStats.ventas_hoy ?? 0);
      const vSemana = Number(adminStats.ventas_semana ?? 0);
      const vMes = Number(adminStats.ventas_mes ?? 0);
      const vTotal = Number(adminStats.total_ventas ?? 0);
      const montoCaja = Number(adminStats.monto_caja ?? 0);

      if (document.getElementById("stat-sales-today")) {
        document.getElementById("stat-sales-today").innerHTML = formatPriceDual(vHoy);
      }
      if (document.getElementById("stat-sales-week")) {
        document.getElementById("stat-sales-week").innerHTML = formatPriceDual(vSemana);
      }
      if (document.getElementById("stat-sales-month")) {
        document.getElementById("stat-sales-month").innerHTML = formatPriceDual(vMes);
      }
      if (document.getElementById("stat-sales-total")) {
        document.getElementById("stat-sales-total").innerHTML = formatPriceDual(vTotal);
      }
      if (document.getElementById("stat-pct-week")) {
        document.getElementById("stat-pct-week").innerText = `${adminStats.pct_crecimiento_semanal || "N/D"} vs semana anterior`;
      }
      if (document.getElementById("stat-pct-month")) {
        document.getElementById("stat-pct-month").innerText = `${adminStats.pct_crecimiento_mensual || "N/D"} vs mes anterior`;
      }
      if (document.getElementById("stat-caja")) {
        document.getElementById("stat-caja").innerText = `$${montoCaja.toFixed(2)}`;
      }

      if (document.getElementById("stat-critical")) document.getElementById("stat-critical").innerText = `${Number(adminStats.stock_critico ?? 0)} insumos`;
      if (document.getElementById("stat-cocina")) document.getElementById("stat-cocina").innerText = `${Number(adminStats.pedidos_cocina ?? 0)} pedidos`;
      if (document.getElementById("stat-mesas")) document.getElementById("stat-mesas").innerText = `${Number(adminStats.mesas_ocupadas ?? 0)} / ${Number(adminStats.total_mesas ?? 0)}`;

      if (adminStats.desglose_canales) {
        if (document.getElementById("pct-canal-mesa")) document.getElementById("pct-canal-mesa").innerText = `${adminStats.desglose_canales.pct_mesa}%`;
        if (document.getElementById("pct-canal-delivery")) document.getElementById("pct-canal-delivery").innerText = `${adminStats.desglose_canales.pct_delivery}%`;
        if (document.getElementById("pct-canal-llevar")) document.getElementById("pct-canal-llevar").innerText = `${adminStats.desglose_canales.pct_llevar}%`;
        ["mesa", "delivery", "llevar"].forEach(channel => {
          const bar = document.getElementById(`bar-canal-${channel}`);
          const value = Number(adminStats.desglose_canales[`pct_${channel}`] || 0);
          if (bar) bar.value = Math.max(0, Math.min(100, value));
        });
      }

      let topHtml = "";
      if (adminStats.top_productos && adminStats.top_productos.length > 0) {
        adminStats.top_productos.forEach((p, idx) => {
          topHtml += `
            <div class="admin-extracted-0e6ef346">
              <span><strong>#${idx + 1} ${escapeAdminHtml(p.nombre)}</strong> (${Number(p.unidades || 0)} unidades vendidas)</span>
              <strong class="admin-extracted-8cec7510">${formatPriceDual(p.total)}</strong>
            </div>
          `;
        });
      } else {
        topHtml = `<div class="admin-extracted-6e2dc872">No hay ventas registradas para los filtros seleccionados.</div>`;
      }
      if (document.getElementById("top-products-container")) {
        document.getElementById("top-products-container").innerHTML = topHtml;
      }
      lastDashboardUpdatedAt = new Date();
      setDashboardDataStatus("loaded", `Última consulta: ${new Intl.DateTimeFormat("es-VE", {
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
        timeZone: "America/Caracas"
      }).format(lastDashboardUpdatedAt)} (hora de Venezuela)`);
      clearTimeout(dashboardStaleTimer);
      dashboardStaleTimer = setTimeout(() => {
        if (!lastDashboardUpdatedAt || Date.now() - lastDashboardUpdatedAt.getTime() < 120000) return;
        const time = new Intl.DateTimeFormat("es-VE", {
          hour: "2-digit",
          minute: "2-digit",
          timeZone: "America/Caracas"
        }).format(lastDashboardUpdatedAt);
        setDashboardDataStatus("stale", `Los datos pueden estar desactualizados. Última consulta: ${time}.`);
      }, 120000);
      loadTop30DaysReport();
  } catch (err) {
    if (requestId !== dashboardStatsRequestId) return;
    console.error("No se pudieron actualizar las métricas del panel.", err);
    const message = lastDashboardUpdatedAt
      ? `No se pudo actualizar. Se conservan los datos de las ${new Intl.DateTimeFormat("es-VE", {
        hour: "2-digit",
        minute: "2-digit",
        timeZone: "America/Caracas"
      }).format(lastDashboardUpdatedAt)}.`
      : navigator.onLine
        ? "No se pudieron cargar las métricas. Verifica la conexión e inténtalo de nuevo."
        : "Sin conexión. Las métricas se cargarán cuando se restablezca el servicio.";
    setDashboardDataStatus("error", message);
  }
}

function setDashboardDataStatus(state, message) {
  const status = document.getElementById("admin-dashboard-data-status");
  if (!status) return;
  status.dataset.state = state;
  const messageNode = status.querySelector("[data-dashboard-status-message]");
  if (messageNode) messageNode.textContent = message;
  const retryButton = status.querySelector(".admin-dashboard-retry");
  if (retryButton) {
    retryButton.hidden = !["error", "stale"].includes(state);
    retryButton.disabled = state === "loading";
  }
}

function retryDashboardStats() {
  return loadDashboardStats();
}

function getDashboardMetric(key) {
  const rawValue = adminStats?.[key];
  if (rawValue === null || rawValue === undefined || rawValue === "") return null;
  const value = Number(rawValue);
  return Number.isFinite(value) ? value : null;
}

window.addEventListener("offline", () => {
  const message = lastDashboardUpdatedAt
    ? "Sin conexión. Se conservan las últimas métricas cargadas."
    : "Sin conexión. No hay métricas disponibles todavía.";
  setDashboardDataStatus(lastDashboardUpdatedAt ? "stale" : "error", message);
});

window.addEventListener("online", () => {
  loadDashboardStats();
});

/* ==================== PUBLICACIONES WEB ADMIN ==================== */
async function loadPublicacionesAdmin() {
  try {
    const res = await fetch("/api/v1/admin/publicaciones", { headers: Auth.getHeaders() });
    if (res.ok) {
      adminPublicaciones = await res.json();
      renderPublicacionesAdmin();
    }
  } catch (err) {
    console.error(err);
  }
}

function renderPublicacionesAdmin() {
  const tbody = document.getElementById("publicaciones-tbody");
  if (!tbody) return;

  let html = "";
  if (adminPublicaciones.length === 0) {
    tbody.innerHTML = `<tr><td colspan="5" class="admin-extracted-9da960fc">No hay publicaciones creadas. Agrega una nueva.</td></tr>`;
    return;
  }

  adminPublicaciones.forEach(p => {
    const mediaHtml = _renderAdminThumbHtml(p.imagen_url, p.titulo, 50, 50, 8);
    html += `
      <tr class="admin-extracted-bac19146">
        <td class="admin-extracted-c7525f83">${mediaHtml}</td>
        <td class="admin-extracted-45e178aa">${escapeAdminHtml(p.titulo)}</td>
        <td class="admin-extracted-ca347724">${escapeAdminHtml(p.contenido)}</td>
        <td class="admin-extracted-c7525f83"><span class="badge admin-extracted-fb8ae701">${escapeAdminHtml(p.autor)}</span></td>
        <td class="admin-extracted-c7525f83"><button class="btn-gold admin-extracted-d0401a4e" data-admin-event="click" data-admin-action="deletePublicacion" data-admin-args="[${Number(p.id)}]"><i data-lucide="trash-2" aria-hidden="true"></i> Eliminar</button></td>
      </tr>
    `;
  });
  tbody.innerHTML = html;
}

async function submitCreatePublicacion() {
  const payload = {
    titulo: document.getElementById("pub-titulo").value,
    contenido: document.getElementById("pub-contenido").value,
    imagen_url: document.getElementById("pub-img").value || "https://images.unsplash.com/photo-1568901346375-23c9450c58cd?w=500",
    autor: "Donde David Admin"
  };

  if (!payload.titulo || !payload.contenido) {
    showToast("Ingresa título y contenido para el anuncio", "warning");
    return;
  }

  try {
    const res = await fetch("/api/v1/admin/publicaciones", {
      method: "POST",
      headers: Auth.getHeaders(),
      body: JSON.stringify(payload)
    });
    if (!res.ok) throw new Error("Error al publicar");
    showToast("Publicación publicada en la Web Pública con éxito", "success");
    closeModal("add-publicacion-modal");
    loadPublicacionesAdmin();
  } catch (err) {
    showToast(err.message, "danger");
  }
}

async function deletePublicacion(id) {
  if (!(await window.showConfirmModal({ title: "Eliminar publicación", message: "¿Eliminar esta publicación de la web pública?", confirmLabel: "Eliminar", danger: true }))) return;
  try {
    const res = await fetch(`/api/v1/admin/publicaciones/${id}`, { method: "DELETE", headers: Auth.getHeaders() });
    if (!res.ok) throw new Error("Error al eliminar");
    showToast("Publicación eliminada", "success");
    loadPublicacionesAdmin();
  } catch (err) {
    showToast(err.message, "danger");
  }
}

/* ==================== PRODUCTOS E INGREDIENTES EDITABLES ==================== */
async function loadProducts() {
  try {
    const res = await fetch("/api/v1/admin/productos", { headers: Auth.getHeaders() });
    if (res.ok) {
      adminProducts = await res.json();
      renderProducts();
    }
  } catch (err) {
    console.error(err);
  }
}

function renderProducts() {
  const tbody = document.getElementById("products-tbody");
  if (!tbody) return;

  const query = (document.getElementById("products-search")?.value || "").trim().toLocaleLowerCase();
  const sortBy = document.getElementById("products-sort")?.value || "category-name";
  const categoriesById = new Map(adminCategories.map(category => [category.id, category.nombre]));
  const products = adminProducts.filter(product => {
    const categoryName = categoriesById.get(product.categoria_id) || product.categoria?.nombre || "";
    return `${product.nombre} ${categoryName}`.toLocaleLowerCase().includes(query);
  });
  products.sort((left, right) => {
    if (sortBy === "newest") return right.id - left.id;
    if (sortBy === "name") return left.nombre.localeCompare(right.nombre, "es", { sensitivity: "base" });
    const categorySort = (categoriesById.get(left.categoria_id) || left.categoria?.nombre || "")
      .localeCompare(categoriesById.get(right.categoria_id) || right.categoria?.nombre || "", "es", { sensitivity: "base" });
    return categorySort || left.nombre.localeCompare(right.nombre, "es", { sensitivity: "base" });
  });
  if (!products.length) {
    tbody.innerHTML = '<tr><td colspan="10" class="admin-extracted-ba291ddd">No hay productos que coincidan con la búsqueda.</td></tr>';
    return;
  }

  tbody.innerHTML = products.map(p => {
    const thumb = _resolveAdminProductMedia(p);
    const thumbHtml = _renderAdminThumbHtml(thumb.url, p.nombre, 44, 44, 8, thumb.isVideo ? "video" : "imagen");
    let ingsStr = "";
    if (p.ingredientes_json) {
      try {
        const arr = JSON.parse(p.ingredientes_json);
        ingsStr = Array.isArray(arr) ? arr.join(", ") : "Configuración inválida";
      } catch(error) {
        console.error(`Ingredientes inválidos para producto ${p.id}.`, error);
        ingsStr = "Configuración inválida";
      }
    } else {
      ingsStr = "Estándar";
    }
    const category = categoriesById.get(p.categoria_id) || p.categoria?.nombre || "Sin categoría";

    return `
      <tr class="admin-extracted-bac19146">
        <td class="admin-extracted-c7525f83">${thumbHtml}</td>
        <td class="admin-extracted-c7525f83">${escapeAdminHtml(category)}</td>
        <td class="admin-extracted-45e178aa">${escapeAdminHtml(p.nombre)}</td>
        <td class="admin-extracted-620a942f">${formatPriceDual(p.precio)}</td>
        <td class="admin-extracted-18e7c9cd">${escapeAdminHtml(ingsStr)}</td>
        <td class="admin-extracted-7a51e9bd">${escapeAdminHtml(p.alergenos || "Sin declarar")}</td>
        <td class="admin-extracted-c7525f83"><i data-lucide="gift" aria-hidden="true"></i> ${Number(p.puntos_fidelidad) || 0}</td>
        <td class="admin-extracted-c7525f83">${p.disponible ? "Disponible" : "No disponible"}</td>
        <td class="admin-extracted-c7525f83">${p.stock}</td>
        <td class="admin-extracted-39e72600">
          <button class="btn-gold admin-extracted-9700ab80" data-admin-event="click" data-admin-action="openEditProductModal" data-admin-args="[${Number(p.id)}]"><i data-lucide="pencil" aria-hidden="true"></i> Editar</button>
          <button type="button" class="btn btn-outline admin-extracted-9700ab80" data-admin-event="click" data-admin-action="openRecipeModal" data-admin-args="[${Number(p.id)}]"><i data-lucide="flask-conical" aria-hidden="true"></i> Receta</button>
          <button type="button" class="btn-gold admin-product-toggle ${p.activo ? "is-active" : "is-archived"}" data-admin-event="click" data-admin-action="${p.activo ? "deleteProducto" : "restoreProducto"}" data-admin-args="[${Number(p.id)}]">${p.activo ? '<i data-lucide="package" aria-hidden="true"></i> Archivar' : '<i data-lucide="undo-2" aria-hidden="true"></i> Reactivar'}</button>
        </td>
      </tr>
    `;
  }).join("");
}

function openEditProductModal(prodId) {
  const p = adminProducts.find(item => item.id === prodId);
  if (!p) return;

  document.getElementById("edit-prod-id").value = p.id;
  document.getElementById("edit-prod-name").value = p.nombre;
  document.getElementById("edit-prod-desc").value = p.descripcion || '';
  document.getElementById("edit-prod-price").value = p.precio;
  if (document.getElementById("edit-prod-costo")) document.getElementById("edit-prod-costo").value = Number(p.costo_unitario || 0).toFixed(2);
  document.getElementById("edit-prod-price-promo").value = p.precio_promocion || '';
  document.getElementById("edit-prod-points").value = Number(p.puntos_fidelidad) || 0;
  document.getElementById("edit-prod-tiempo-preparacion").value = p.tiempo_preparacion || 15;
  document.getElementById("edit-prod-img").value = p.imagen_url || '';
  document.getElementById("edit-prod-alergenos").value = p.alergenos || '';
  document.getElementById("edit-prod-disponible").checked = p.disponible !== false;
  document.getElementById("edit-prod-extras").value = productEditorListValue(p.extras_json, "extras");
  document.getElementById("edit-prod-media").value = productEditorListValue(p.media_json, "media");

  let ingsStr = "";
  if (p.ingredientes_json) {
    try {
      const arr = JSON.parse(p.ingredientes_json);
      ingsStr = arr.join(", ");
    } catch(e) { ingsStr = p.ingredientes_json; }
  }
  document.getElementById("edit-prod-ingredientes").value = ingsStr;

  const select = document.getElementById("edit-prod-cat-select");
  let opts = "";
  adminCategories.forEach(c => {
    opts += `<option value="${c.id}" ${c.id === p.categoria_id ? 'selected' : ''}>${c.nombre}</option>`;
  });
  select.innerHTML = opts;

  switchAdminModalSection("edit-product-modal", "basic");
  openModal("edit-product-modal");
}

function switchAdminModalSection(modalId, sectionKey) {
  const modal = document.getElementById(modalId);
  if (!modal) return;
  modal.querySelectorAll(".admin-modal-tab-btn").forEach(btn => {
    btn.classList.toggle("is-active", btn.getAttribute("data-section") === sectionKey);
  });
  modal.querySelectorAll(".admin-modal-panel").forEach(panel => {
    panel.classList.toggle("is-active", panel.getAttribute("data-section") === sectionKey);
  });
}

async function submitUpdateProduct() {
  const prodId = document.getElementById("edit-prod-id").value;
  const ingsInput = document.getElementById("edit-prod-ingredientes").value;
  let ingsArr = ingsInput.split(",").map(i => i.trim()).filter(i => i.length > 0);

  let extras;
  let media;
  try {
    extras = parseProductEditorList(document.getElementById("edit-prod-extras").value, "extras");
    media = parseProductEditorList(document.getElementById("edit-prod-media").value, "media");
  } catch (error) {
    showToast(error.message, "warning");
    return;
  }
  const rawMainImg = document.getElementById("edit-prod-img").value.trim();
  const fallbackMainImg = media.find(m => m.tipo === "imagen")?.url || media[0]?.url || "";
  const payload = {
    nombre: document.getElementById("edit-prod-name").value,
    descripcion: document.getElementById("edit-prod-desc").value,
    precio: parseFloat(document.getElementById("edit-prod-price").value),
    costo_unitario: parseFloat(document.getElementById("edit-prod-costo")?.value || "0") || 0,
    precio_promocion: parseFloat(document.getElementById("edit-prod-price-promo").value) || null,
    puntos_fidelidad: parseInt(document.getElementById("edit-prod-points").value, 10) || 0,
    tiempo_preparacion: parseInt(document.getElementById("edit-prod-tiempo-preparacion").value, 10),
    categoria_id: parseInt(document.getElementById("edit-prod-cat-select").value),
    imagen_url: rawMainImg || fallbackMainImg,
    ingredientes_json: JSON.stringify(ingsArr),
    extras_json: JSON.stringify(extras),
    media_json: JSON.stringify(media),
    alergenos: document.getElementById("edit-prod-alergenos").value.trim() || null,
    disponible: document.getElementById("edit-prod-disponible").checked
  };

  try {
    const res = await fetch(`/api/v1/admin/productos/${prodId}`, {
      method: "PUT",
      headers: Auth.getHeaders(),
      body: JSON.stringify(payload)
    });
    if (!res.ok) {
      const result = await res.json();
      throw new Error(result.detail || "Error al actualizar producto");
    }
    showToast("Producto e ingredientes actualizados con éxito", "success");
    closeModal("edit-product-modal");
    loadProducts();
  } catch (err) {
    showToast(err.message, "danger");
  }
}

/* ==================== PROMOCIONES ADMIN ("BOOM! PROMO DEL DIA") ==================== */
async function loadPromosAdmin() {
  try {
    const res = await fetch("/api/v1/admin/promociones", { headers: Auth.getHeaders() });
    if (!res.ok) {
      const error = await res.json();
      throw new Error(error.detail || "No se pudieron cargar las promociones.");
    }
    adminPromos = await res.json();
    renderPromosAdmin();
  } catch (err) {
    console.error("Error al cargar las promociones:", err);
    showToast(err.message || "No se pudieron cargar las promociones.", "danger");
  }
}

let promoSelectedProductIds = new Set();

function onPromoTypeOrCountChange() {
  renderPromoProductsPicker();
}

function updatePromoPriceSummary() {
  const promoType = document.getElementById("promo-tipo")?.value || "promo";
  const isCombo = promoType === "combo";
  const pctGroup = document.getElementById("promo-pct-group");
  if (pctGroup) pctGroup.classList.toggle("u-display-none", isCombo);
  const globalLabel = document.getElementById("promo-precio-global-label");
  if (globalLabel) {
    globalLabel.textContent = isCombo
      ? "Precio Único del Combo (USD) — Obligatorio"
      : "Precio Global del Combo / Grupo (USD)";
  }

  const countVal = document.getElementById("promo-cantidad-productos")?.value || "";
  const counter = document.getElementById("promo-products-selected-count");
  if (counter) {
    counter.textContent = countVal
      ? `${promoSelectedProductIds.size} marcado(s) · Aplica a ${countVal} prod.`
      : `${promoSelectedProductIds.size} seleccionado(s)`;
  }
  const hint = document.getElementById("promo-regular-sum-hint");
  if (!hint) return;
  if (promoSelectedProductIds.size === 0) {
    hint.textContent = isCombo
      ? "Modo Combo: los productos elegidos no tendrán precio individual; define el precio del combo."
      : "Selecciona los productos incluidos en esta promoción o combo.";
    return;
  }
  if (isCombo) {
    hint.textContent = `Combo de ${promoSelectedProductIds.size} producto(s) sin precio individual (el precio único lo defines arriba).`;
    return;
  }
  const regularSum = (adminProducts || []).reduce((sum, p) => {
    if (!promoSelectedProductIds.has(Number(p.id))) return sum;
    return sum + Number(p.precio_promocion || p.precio || 0);
  }, 0);
  hint.textContent = `Suma individual de ${promoSelectedProductIds.size} producto(s): $${regularSum.toFixed(2)} USD`;
}

function renderPromoProductsPicker() {
  const picker = document.getElementById("promo-products-picker");
  updatePromoPriceSummary();
  if (!picker) return;
  const isCombo = (document.getElementById("promo-tipo")?.value || "promo") === "combo";
  const query = (document.getElementById("promo-products-search")?.value || "").trim().toLowerCase();
  const list = (adminProducts || []).filter(p => !query || String(p.nombre || "").toLowerCase().includes(query));
  if (!list.length) {
    picker.innerHTML = `<div class="admin-extracted-e189843a">No hay productos que coincidan.</div>`;
    return;
  }
  picker.innerHTML = list.map(p => {
    const checked = promoSelectedProductIds.has(Number(p.id)) ? "checked" : "";
    const price = Number(p.precio_promocion || p.precio || 0).toFixed(2);
    const subLabel = isCombo
      ? `Sin precio individual · Incluido en combo${p.disponible ? "" : " · No disponible"}`
      : `$${price}${p.disponible ? "" : " · No disponible"}`;
    return `
      <label class="promo-product-row">
        <span>
          <strong>${escapeAdminHtml(p.nombre)}</strong>
          <small class="admin-extracted-e879c9de">${subLabel}</small>
        </span>
        <input type="checkbox" ${checked} data-admin-event="change" data-admin-action="togglePromoProductSelection" data-admin-args='[${Number(p.id)},"__checked__"]'>
      </label>
    `;
  }).join("");
}

function togglePromoProductSelection(productId, checked) {
  const id = Number(productId);
  if (checked) promoSelectedProductIds.add(id);
  else promoSelectedProductIds.delete(id);
  updatePromoPriceSummary();
}

function renderPromosAdmin() {
  renderPromoTable(
    document.getElementById("promos-tbody"),
    adminPromos.filter(p => p.tipo_promocion !== "combo"),
    "No hay promociones. Crea una para publicarla en ambos carruseles.",
    false
  );
  renderPromoTable(
    document.getElementById("combos-tbody"),
    adminPromos.filter(p => p.tipo_promocion === "combo"),
    "Todavía no hay combos configurados. Crea uno para ofrecer varios productos a un precio único.",
    true
  );
}

function renderPromoTable(tbody, promos, emptyMessage, isCombo) {
  if (!tbody) return;
  let html = "";
  promos.forEach(p => {
    const rawImage = String(p.banner_url || "").trim();
    const bannerThumbHtml = _renderAdminThumbHtml(rawImage, p.titulo, 60, 40, 6);
    const linkedProducts = Array.isArray(p.productos) ? p.productos : [];
    const qtyLimit = Number(p.cantidad_productos);
    const qtyBadge = Number.isFinite(qtyLimit) && qtyLimit > 0 ? ` · Elegir ${qtyLimit}` : "";
    const linkedLabel = linkedProducts.length
      ? `${linkedProducts.length} prod.${qtyBadge}: ${linkedProducts.slice(0, 2).map(prod => escapeAdminHtml(prod.nombre)).join(", ")}${linkedProducts.length > 2 ? "…" : ""}`
      : "Sin productos asignados";
    const globalPriceVal = Number(p.precio_global);
    const priceColHtml = Number.isFinite(globalPriceVal) && globalPriceVal > 0
      ? `<span class="badge admin-extracted-0b8bfc32">$${globalPriceVal.toFixed(2)} ${isCombo ? "COMBO" : "GLOBAL"}</span>${!isCombo && Number(p.descuento_pct) > 0 ? `<small class="admin-extracted-1cbf6bae">${Number(p.descuento_pct)}% OFF ref.</small>` : ""}`
      : `${Number(p.descuento_pct) || 0}% OFF`;
    html += `
      <tr class="admin-extracted-bac19146">
        <td class="admin-extracted-c7525f83">${bannerThumbHtml}</td>
        <td class="admin-extracted-857fcff9" role="button" tabindex="0" aria-label="Editar ${isCombo ? "combo" : "promoción"} ${Number(p.id)}" data-admin-event="click" data-admin-action="openEditPromo" data-admin-args="[${Number(p.id)}]">
          ${escapeAdminHtml(p.titulo)}
          ${isCombo ? `<div class="admin-extracted-04cdf78d"><span class="admin-combo-badge"><i data-lucide="utensils" aria-hidden="true"></i> COMBO</span></div>` : ""}
        </td>
        <td class="admin-extracted-ca347724">${escapeAdminHtml(p.descripcion || "")}</td>
        <td class="admin-extracted-c7525f83">
          <button type="button" class="btn btn-outline admin-extracted-9700ab80" data-admin-event="click" data-admin-action="openEditPromo" data-admin-args="[${Number(p.id)}]"><i data-lucide="package" aria-hidden="true"></i> ${linkedLabel}</button>
        </td>
        <td class="admin-extracted-1a6ecb75">${priceColHtml}</td>
        <td class="admin-extracted-c7525f83"><span class="badge admin-extracted-4d6f6481">${escapeAdminHtml(p.codigo_cupon || "Sin código")}</span></td>
        <td class="admin-extracted-0f206f9f">
          <span class="badge admin-promo-status ${p.activo ? "is-active" : "is-hidden"}">${p.activo ? "Activa" : "Oculta"}</span>
          <button class="btn btn-outline admin-extracted-9700ab80" data-admin-event="click" data-admin-action="openEditPromo" data-admin-args="[${Number(p.id)}]"><i data-lucide="pencil" aria-hidden="true"></i> Editar</button>
          <button class="btn-gold admin-extracted-d0401a4e" data-admin-event="click" data-admin-action="deletePromo" data-admin-args="[${Number(p.id)}]"><i data-lucide="trash-2" aria-hidden="true"></i> Eliminar</button>
        </td>
      </tr>
    `;
  });
  tbody.innerHTML = html || `<tr><td colspan="7" class="admin-extracted-ba291ddd">${escapeAdminHtml(emptyMessage)}</td></tr>`;
}

function openNewPromoModal() {
  editingPromoId = null;
  promoSelectedProductIds = new Set();
  document.getElementById("promo-modal-title").textContent = " NUEVA PROMOCIÓN / COMBO";
  document.getElementById("promo-submit-btn").textContent = "GUARDAR PROMOCIÓN";
  if (document.getElementById("promo-tipo")) document.getElementById("promo-tipo").value = "promo";
  if (document.getElementById("promo-cantidad-productos")) document.getElementById("promo-cantidad-productos").value = "";
  document.getElementById("promo-titulo").value = "";
  document.getElementById("promo-desc").value = "";
  if (document.getElementById("promo-precio-global")) document.getElementById("promo-precio-global").value = "";
  document.getElementById("promo-pct").value = "0";
  document.getElementById("promo-codigo").value = "";
  if (document.getElementById("promo-dias-semana")) document.getElementById("promo-dias-semana").value = "";
  if (document.getElementById("promo-hora-inicio")) document.getElementById("promo-hora-inicio").value = "";
  if (document.getElementById("promo-hora-fin")) document.getElementById("promo-hora-fin").value = "";
  document.getElementById("promo-img").value = "";
  document.getElementById("promo-activo").checked = true;
  if (document.getElementById("promo-products-search")) document.getElementById("promo-products-search").value = "";
  renderPromoProductsPicker();
  openModal("promo-modal");
}

function openNewComboModal() {
  openNewPromoModal();
  document.getElementById("promo-tipo").value = "combo";
  document.getElementById("promo-modal-title").textContent = " NUEVO COMBO DE PRODUCTOS";
  document.getElementById("promo-submit-btn").textContent = "GUARDAR COMBO";
  renderPromoProductsPicker();
}

function openEditPromo(id) {
  const promo = adminPromos.find(item => Number(item.id) === Number(id));
  if (!promo) {
    showToast("No se encontró la promoción que deseas editar.", "danger");
    return;
  }
  editingPromoId = Number(promo.id);
  promoSelectedProductIds = new Set((promo.producto_ids || []).map(Number));
  document.getElementById("promo-modal-title").textContent = ` EDITAR ${promo.tipo_promocion === "combo" ? "COMBO" : "PROMOCIÓN"} #${promo.id}`;
  document.getElementById("promo-submit-btn").textContent = "GUARDAR CAMBIOS";
  if (document.getElementById("promo-tipo")) document.getElementById("promo-tipo").value = promo.tipo_promocion || "promo";
  if (document.getElementById("promo-cantidad-productos")) {
    document.getElementById("promo-cantidad-productos").value = promo.cantidad_productos ? String(promo.cantidad_productos) : "";
  }
  document.getElementById("promo-titulo").value = promo.titulo || "";
  document.getElementById("promo-desc").value = promo.descripcion || "";
  const globalInput = document.getElementById("promo-precio-global");
  if (globalInput) {
    const gVal = Number(promo.precio_global);
    globalInput.value = Number.isFinite(gVal) && gVal > 0 ? gVal.toFixed(2) : "";
  }
  document.getElementById("promo-pct").value = String(Number(promo.descuento_pct) || 0);
  document.getElementById("promo-codigo").value = promo.codigo_cupon || "";
  if (document.getElementById("promo-dias-semana")) document.getElementById("promo-dias-semana").value = promo.dias_semana || "";
  if (document.getElementById("promo-hora-inicio")) document.getElementById("promo-hora-inicio").value = promo.hora_inicio || "";
  if (document.getElementById("promo-hora-fin")) document.getElementById("promo-hora-fin").value = promo.hora_fin || "";
  document.getElementById("promo-img").value = promo.banner_url || "";
  document.getElementById("promo-activo").checked = Boolean(promo.activo);
  if (document.getElementById("promo-products-search")) document.getElementById("promo-products-search").value = "";
  renderPromoProductsPicker();
  openModal("promo-modal");
}

async function submitCreatePromo() {
  const promoType = document.getElementById("promo-tipo")?.value || "promo";
  const isCombo = promoType === "combo";
  const title = document.getElementById("promo-titulo").value.trim();
  const discount = isCombo ? 0 : Number(document.getElementById("promo-pct").value);
  if (!title || !Number.isFinite(discount) || discount < 0 || discount > 100) {
    showToast("Indica un título y un descuento válido entre 0 y 100%.", "warning");
    return;
  }
  const rawGlobalPrice = document.getElementById("promo-precio-global")?.value.trim() ?? "";
  let globalPrice = null;
  if (isCombo && rawGlobalPrice === "") {
    showToast("Para crear un combo debes establecer su precio único.", "warning");
    return;
  }
  if (rawGlobalPrice !== "") {
    globalPrice = Number(rawGlobalPrice);
    if (!Number.isFinite(globalPrice) || globalPrice <= 0) {
      showToast("El precio del combo/promo debe ser un monto válido mayor a 0.", "warning");
      return;
    }
    if (promoSelectedProductIds.size === 0) {
      showToast("Selecciona al menos 1 producto para el combo o promoción.", "warning");
      return;
    }
  }
  const rawQty = document.getElementById("promo-cantidad-productos")?.value || "";
  const cantidadProductos = rawQty ? Number(rawQty) : null;
  if (cantidadProductos !== null && promoSelectedProductIds.size > 0 && cantidadProductos > promoSelectedProductIds.size) {
    showToast("La cantidad de productos en la promo no puede superar los productos marcados.", "warning");
    return;
  }
  const payload = {
    titulo: title,
    descripcion: document.getElementById("promo-desc").value.trim(),
    tipo_promocion: promoType,
    cantidad_productos: cantidadProductos,
    descuento_pct: discount,
    precio_global: globalPrice !== null ? Math.round(globalPrice * 100) / 100 : null,
    codigo_cupon: document.getElementById("promo-codigo").value.trim(),
    dias_semana: document.getElementById("promo-dias-semana")?.value.trim() || null,
    hora_inicio: document.getElementById("promo-hora-inicio")?.value.trim() || null,
    hora_fin: document.getElementById("promo-hora-fin")?.value.trim() || null,
    banner_url: document.getElementById("promo-img").value.trim(),
    activo: document.getElementById("promo-activo").checked,
    producto_ids: Array.from(promoSelectedProductIds)
  };

  try {
    const isEditing = editingPromoId !== null;
    const endpoint = isEditing
      ? `/api/v1/admin/promociones/${editingPromoId}`
      : "/api/v1/admin/promociones";
    const res = await fetch(endpoint, {
      method: isEditing ? "PUT" : "POST",
      headers: Auth.getHeaders(),
      body: JSON.stringify(payload)
    });
    if (!res.ok) {
      const error = await res.json();
      throw new Error(error.detail || "Error al guardar promoción.");
    }
    editingPromoId = null;
    showToast(
      isCombo
        ? "Combo guardado. Sus productos se agruparán en Cocina."
        : "Promoción guardada y sincronizada en los carruseles Home y Landing.",
      "success"
    );
    closeModal("promo-modal");
    await loadPromosAdmin();
  } catch (err) {
    showToast(err.message, "danger");
  }
}

async function deletePromo(id) {
  const promo = adminPromos.find(item => Number(item.id) === Number(id));
  const isCombo = promo?.tipo_promocion === "combo";
  if (!(await window.showConfirmModal({
    title: isCombo ? "Eliminar combo" : "Eliminar promoción",
    message: `¿Eliminar ${isCombo ? "el combo" : "la promoción"}${promo?.titulo ? ` "${promo.titulo}"` : ""}?`,
    confirmLabel: "Eliminar",
    danger: true
  }))) return;
  try {
    const res = await fetch(`/api/v1/admin/promociones/${id}`, { method: "DELETE", headers: Auth.getHeaders() });
    if (!res.ok) throw new Error("Error al eliminar");
    showToast("Promoción eliminada", "success");
    loadPromosAdmin();
  } catch (err) {
    showToast(err.message, "danger");
  }
}

let currentAdminIvaActive = true;
let currentAdminIvaRate = "16.0";

function syncAdminIvaUI(ivaActivo, rateValue) {
  currentAdminIvaActive = ivaActivo !== false && ivaActivo !== "false";
  currentAdminIvaRate = Number.isFinite(Number(rateValue)) ? String(rateValue) : "16.0";
  const pill = document.getElementById("admin-iva-status-pill");
  const btn = document.getElementById("admin-iva-toggle-btn");
  const select = document.getElementById("cfg-iva-activo");
  if (select) select.value = currentAdminIvaActive ? "true" : "false";
  if (pill) {
    pill.textContent = currentAdminIvaActive ? ` IVA Activo (${currentAdminIvaRate}%)` : " IVA Deshabilitado (0%)";
    pill.classList.toggle("is-disabled", !currentAdminIvaActive);
  }
  if (btn) {
    btn.textContent = currentAdminIvaActive ? "Deshabilitar IVA" : "Habilitar IVA";
  }
}

async function toggleAdminIvaQuick() {
  const btn = document.getElementById("admin-iva-toggle-btn");
  const nextState = !currentAdminIvaActive;
  if (btn) btn.disabled = true;
  try {
    const res = await fetch("/api/v1/admin/configuraciones", {
      method: "POST",
      headers: Auth.getHeaders(),
      body: JSON.stringify({ clave: "iva_activo", valor: nextState ? "true" : "false" })
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.detail || "No se pudo actualizar el estado del IVA.");
    }
    syncAdminIvaUI(nextState, currentAdminIvaRate);
    showToast(nextState ? " IVA habilitado en todo el sistema." : " IVA deshabilitado (0%).", "success");
  } catch (err) {
    showToast(err.message, "danger");
  } finally {
    if (btn) btn.disabled = false;
  }
}

async function loadTop30DaysReport() {
  const days = Number(document.getElementById("report-30d-days")?.value || 30);
  const productsBody = document.getElementById("top-30d-products-tbody");
  const movementsBody = document.getElementById("top-30d-movements-tbody");
  try {
    const res = await fetch(`/api/v1/admin/reportes/productos-mas-vendidos?dias=${days}`, {
      headers: Auth.getHeaders()
    });
    if (!res.ok) return;
    const data = await res.json();
    const unitsPill = document.getElementById("top-30d-summary-units");
    const revPill = document.getElementById("top-30d-summary-revenue");
    if (unitsPill) unitsPill.textContent = ` ${Number(data.total_unidades || 0)} unidades (${data.dias} días)`;
    if (revPill) revPill.textContent = ` $${Number(data.total_ingresos_usd || 0).toFixed(2)} USD`;

    if (productsBody) {
      const items = Array.isArray(data.productos) ? data.productos : [];
      productsBody.innerHTML = items.length
        ? items.map(item => `
            <tr>
              <td><strong>#${Number(item.ranking)}</strong></td>
              <td>
                <strong>${escapeAdminHtml(item.nombre)}</strong>
                <small class="admin-extracted-e879c9de">${escapeAdminHtml(item.categoria || "General")}</small>
              </td>
              <td><strong>${Number(item.unidades_vendidas || 0)}</strong></td>
              <td>${Number(item.pedidos_count || 0)}</td>
              <td class="admin-extracted-aa0b5db0">$${Number(item.ingresos_usd || 0).toFixed(2)}</td>
              <td>${Number(item.stock_actual || 0)}</td>
            </tr>
          `).join("")
        : `<tr><td colspan="6" class="admin-extracted-fcb5dd33">Sin ventas en los últimos ${days} días.</td></tr>`;
    }

    if (movementsBody) {
      const movs = Array.isArray(data.movimientos_inventario) ? data.movimientos_inventario : [];
      movementsBody.innerHTML = movs.length
        ? movs.slice(0, 30).map(m => {
            const delta = Number(m.cantidad_cambio || 0);
            const deltaSign = delta > 0 ? `+${delta}` : `${delta}`;
            const dateLabel = m.fecha ? new Date(m.fecha).toLocaleString() : "—";
            return `
              <tr>
                <td><small>${escapeAdminHtml(dateLabel)}</small></td>
                <td><span class="badge">${escapeAdminHtml(m.tipo_movimiento)}</span></td>
                <td>${escapeAdminHtml(m.producto || m.insumo || "—")}</td>
                <td class="admin-movement-delta ${delta >= 0 ? "is-positive" : "is-negative"}">${deltaSign}</td>
                <td>${Number(m.cantidad_nueva || 0)}</td>
                <td><small>${escapeAdminHtml(m.motivo || "—")}</small></td>
              </tr>
            `;
          }).join("")
        : `<tr><td colspan="6" class="admin-extracted-fcb5dd33">Sin movimientos recientes registrados.</td></tr>`;
    }
  } catch (err) {
    console.error("Error cargando reporte 30 días:", err);
  }
}

function exportTop30DaysReport(formato = "csv") {
  const days = Number(document.getElementById("report-30d-days")?.value || 30);
  const token = typeof Auth !== "undefined" ? Auth.getToken() : "";
  fetch(`/api/v1/admin/reportes/productos-mas-vendidos/exportar?dias=${days}&formato=${encodeURIComponent(formato)}`, {
    headers: token ? { Authorization: `Bearer ${token}` } : {}
  })
    .then(res => {
      if (!res.ok) throw new Error("No se pudo exportar el reporte.");
      return res.blob();
    })
    .then(blob => {
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `productos_mas_vendidos_${days}d.csv`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      showToast("Reporte descargado correctamente.", "success");
    })
    .catch(err => showToast(err.message, "danger"));
}

function renderAdminExtraCurrencies() {
  const list = document.getElementById("admin-divisas-list");
  if (!list) return;
  if (!adminExtraDivisas.length) {
    list.innerHTML = `<small class="admin-extracted-5872de20">No hay otras divisas configuradas. Puedes agregar COP, GBP, BRL, etc.</small>`;
    return;
  }
  list.innerHTML = adminExtraDivisas.map((div, idx) => `
    <div class="admin-divisa-row" data-divisa-idx="${idx}">
      <input type="text" class="form-control divisa-codigo" maxlength="10" placeholder="Código" value="${escapeAdminHtml(div.codigo || "")}">
      <input type="text" class="form-control divisa-nombre" maxlength="40" placeholder="Nombre (ej. Peso Col.)" value="${escapeAdminHtml(div.nombre || "")}">
      <input type="number" step="0.0001" min="0" class="form-control divisa-tasa" placeholder="Tasa Bs." value="${div.tasa_bs ? Number(div.tasa_bs) : ""}">
      <input type="text" class="form-control divisa-simbolo" maxlength="10" placeholder="Símbolo" value="${escapeAdminHtml(div.simbolo || "")}">
      <button type="button" class="btn btn-outline" aria-label="Eliminar divisa" data-admin-event="click" data-admin-action="removeExtraCurrencyRow" data-admin-args="[${idx}]"><i data-lucide="trash-2" aria-hidden="true"></i></button>
    </div>
  `).join("");
}

function addExtraCurrencyRow() {
  adminExtraDivisas = collectExtraCurrenciesFromUI(false);
  adminExtraDivisas.push({ codigo: "", nombre: "", tasa_bs: "", simbolo: "" });
  renderAdminExtraCurrencies();
}

function removeExtraCurrencyRow(idx) {
  adminExtraDivisas = collectExtraCurrenciesFromUI(false);
  adminExtraDivisas.splice(idx, 1);
  renderAdminExtraCurrencies();
}

function collectExtraCurrenciesFromUI(validate = true) {
  const rows = Array.from(document.querySelectorAll("#admin-divisas-list .admin-divisa-row"));
  const result = [];
  for (const row of rows) {
    const codigo = (row.querySelector(".divisa-codigo")?.value || "").trim().toUpperCase();
    const nombre = (row.querySelector(".divisa-nombre")?.value || "").trim();
    const rawRate = (row.querySelector(".divisa-tasa")?.value || "").trim();
    const simbolo = (row.querySelector(".divisa-simbolo")?.value || "").trim();
    if (!codigo && !nombre && !rawRate) continue;
    const tasa = Number(rawRate);
    if (validate && (!codigo || !Number.isFinite(tasa) || tasa <= 0)) {
      throw new Error("Cada divisa extra requiere un código (ej. COP) y una tasa mayor que 0.");
    }
    result.push({
      codigo,
      nombre: nombre || codigo,
      tasa_bs: Number.isFinite(tasa) && tasa > 0 ? Math.round(tasa * 10000) / 10000 : 0,
      simbolo: simbolo || codigo
    });
  }
  return result;
}

/* ==================== PORTAL CONFIGS & HISTORIA & TASA BS ==================== */
async function loadPortalConfigsAdmin() {
  try {
    const res = await fetch("/api/v1/cliente/configuraciones-publicas");
    if (res.ok) {
      const cfg = await res.json();
      const displayCurrency = document.getElementById("cfg-rate-display-currency");
      if (displayCurrency) {
        displayCurrency.value = cfg.moneda_referencia_tasa === "EUR" ? "EUR" : "USD";
      }
      const rate = Number(cfg.tasa_cambio_bs);
      tasaCambioBs = Number.isFinite(rate) && rate > 0 ? rate : null;
      if (document.getElementById("cfg-tasa-cambio")) {
        document.getElementById("cfg-tasa-cambio").value = tasaCambioBs === null ? "" : tasaCambioBs;
      }
      const eurRate = Number(cfg.tasa_cambio_eur);
      tasaCambioEur = Number.isFinite(eurRate) && eurRate > 0 ? eurRate : null;
      if (document.getElementById("cfg-tasa-eur")) {
        document.getElementById("cfg-tasa-eur").value = tasaCambioEur === null ? "" : tasaCambioEur;
      }
      adminExtraDivisas = Array.isArray(cfg.divisas) ? cfg.divisas : [];
      renderAdminExtraCurrencies();
      if (document.getElementById("cfg-nombre-restaurante")) document.getElementById("cfg-nombre-restaurante").value = cfg.nombre_restaurante || "DONDE DAVID | FAST FOOD";
      if (document.getElementById("cfg-direccion-restaurante")) document.getElementById("cfg-direccion-restaurante").value = cfg.direccion_restaurante || "";
      if (document.getElementById("cfg-landing-titulo")) document.getElementById("cfg-landing-titulo").value = cfg.landing_titulo || "";
      if (document.getElementById("cfg-landing-descripcion")) document.getElementById("cfg-landing-descripcion").value = cfg.landing_descripcion || "";
      if (document.getElementById("cfg-historia")) document.getElementById("cfg-historia").value = cfg.historia_restaurante || '';
      if (document.getElementById("cfg-footer-enlaces-titulo")) document.getElementById("cfg-footer-enlaces-titulo").value = cfg.footer_enlaces_titulo || "";
      if (document.getElementById("cfg-footer-inicio-texto")) document.getElementById("cfg-footer-inicio-texto").value = cfg.footer_inicio_texto || "";
      if (document.getElementById("cfg-footer-menu-texto")) document.getElementById("cfg-footer-menu-texto").value = cfg.footer_menu_texto || "";
      if (document.getElementById("cfg-footer-puntos-texto")) document.getElementById("cfg-footer-puntos-texto").value = cfg.footer_puntos_texto || "";
      if (document.getElementById("cfg-footer-atencion-titulo")) document.getElementById("cfg-footer-atencion-titulo").value = cfg.footer_atencion_titulo || "";
      if (document.getElementById("cfg-horario-atencion")) document.getElementById("cfg-horario-atencion").value = cfg.horario_atencion || "";
      if (document.getElementById("cfg-servicio-restaurante")) document.getElementById("cfg-servicio-restaurante").value = cfg.servicio_restaurante || "";
      if (document.getElementById("cfg-medios-pago-texto")) document.getElementById("cfg-medios-pago-texto").value = cfg.medios_pago_texto || "";
      if (document.getElementById("cfg-whatsapp")) document.getElementById("cfg-whatsapp").value = cfg.whatsapp_contacto || '';
      if (document.getElementById("cfg-instagram")) document.getElementById("cfg-instagram").value = cfg.instagram_link || '';
      if (document.getElementById("cfg-tiktok")) document.getElementById("cfg-tiktok").value = cfg.tiktok_link || '';
      if (document.getElementById("cfg-costo-delivery")) document.getElementById("cfg-costo-delivery").value = cfg.costo_delivery || '5.00';
      if (document.getElementById("cfg-costo-empaque")) document.getElementById("cfg-costo-empaque").value = cfg.costo_empaque || '3.00';
      if (document.getElementById("cfg-iva-activo")) document.getElementById("cfg-iva-activo").value = (cfg.iva_activo === "false" || cfg.iva_activo === false) ? "false" : "true";
      if (document.getElementById("cfg-impuesto-porcentaje")) document.getElementById("cfg-impuesto-porcentaje").value = Number.isFinite(Number(cfg.impuesto_porcentaje)) ? cfg.impuesto_porcentaje : "16.0";
      if (document.getElementById("cfg-validar-horario")) document.getElementById("cfg-validar-horario").value = cfg.validar_horario_pedidos === "true" ? "true" : "false";
      if (document.getElementById("cfg-horario-apertura")) document.getElementById("cfg-horario-apertura").value = cfg.horario_apertura || "09:00";
      if (document.getElementById("cfg-horario-cierre")) document.getElementById("cfg-horario-cierre").value = cfg.horario_cierre || "23:00";
      syncAdminIvaUI(cfg.iva_activo, cfg.impuesto_porcentaje);
      if (document.getElementById("cfg-pm-banco")) document.getElementById("cfg-pm-banco").value = cfg.pago_movil_banco || '';
      if (document.getElementById("cfg-pm-telefono")) document.getElementById("cfg-pm-telefono").value = cfg.pago_movil_telefono || '';
      if (document.getElementById("cfg-pm-rif")) document.getElementById("cfg-pm-rif").value = cfg.pago_movil_rif || '';
      if (document.getElementById("cfg-pm-titular")) document.getElementById("cfg-pm-titular").value = cfg.pago_movil_titular || '';
      if (document.getElementById("cfg-google-maps-api-key")) document.getElementById("cfg-google-maps-api-key").value = cfg.google_maps_api_key || '';
      const rateStatus = document.getElementById("cfg-tasa-status");
      if (rateStatus) {
        rateStatus.textContent = cfg.tasa_cambio_bs
          ? `Origen: ${cfg.tasa_fuente || "no identificado"} · Actualizada: ${cfg.tasa_actualizada_at || "fecha no disponible"} · Estado: ${cfg.tasa_estado || "manual"}${cfg.tasa_respaldo === "true" ? " (respaldo)" : ""}`
          : "No hay una tasa válida. Consulta el feed o guarda un valor manual revisado.";
      }
      const eurStatus = document.getElementById("cfg-tasa-eur-status");
      if (eurStatus) {
        eurStatus.textContent = cfg.tasa_cambio_eur
          ? `Origen: ${cfg.tasa_eur_fuente || "no identificado"} · Actualizada: ${cfg.tasa_eur_actualizada_at || "fecha no disponible"}`
          : "No hay tasa Euro guardada. Consulta o guarda un valor manual.";
      }
    }
  } catch (err) {
    showToast(`No se pudo cargar la configuración: ${err.message}`, "danger");
  }
}

async function submitCurrencyRatesOnly() {
  const tasaVal = document.getElementById("cfg-tasa-cambio")?.value.trim() || "";
  const eurVal = document.getElementById("cfg-tasa-eur")?.value.trim() || "";
  if (tasaVal && (!Number.isFinite(Number(tasaVal)) || Number(tasaVal) <= 0)) {
    showToast("La tasa USD debe ser mayor que cero.", "warning");
    return;
  }
  if (eurVal && (!Number.isFinite(Number(eurVal)) || Number(eurVal) <= 0)) {
    showToast("La tasa EUR debe ser mayor que cero.", "warning");
    return;
  }
  let extraDivisas = [];
  try {
    extraDivisas = collectExtraCurrenciesFromUI(true);
  } catch (err) {
    showToast(err.message, "warning");
    return;
  }
  const items = [
    { clave: "divisas_json", valor: JSON.stringify(extraDivisas) },
    { clave: "moneda_referencia_tasa", valor: document.getElementById("cfg-rate-display-currency")?.value === "EUR" ? "EUR" : "USD" },
  ];
  if (tasaVal) items.push({ clave: "tasa_cambio_bs", valor: tasaVal });
  if (eurVal) items.push({ clave: "tasa_cambio_eur", valor: eurVal });

  try {
    const response = await fetch("/api/v1/admin/configuraciones/lote", {
      method: "POST",
      headers: Auth.getHeaders(),
      body: JSON.stringify({ configuraciones: items })
    });
    if (!response.ok) {
      const error = await response.json();
      throw new Error(error.detail || "No se pudieron guardar las divisas.");
    }
    showToast(" Tasas y divisas guardadas. Se notificó al equipo de Donde David.", "success");
    await loadPortalConfigsAdmin();
    loadProducts();
  } catch (err) {
    showToast(err.message, "danger");
  }
}

async function submitSavePortalConfigs() {
  const tasaVal = document.getElementById("cfg-tasa-cambio").value.trim();
  const eurVal = document.getElementById("cfg-tasa-eur")?.value.trim() || "";
  if (tasaVal && (!Number.isFinite(Number(tasaVal)) || Number(tasaVal) <= 0)) {
    showToast("La tasa USD debe ser un número mayor que cero.", "warning");
    return;
  }
  if (eurVal && (!Number.isFinite(Number(eurVal)) || Number(eurVal) <= 0)) {
    showToast("La tasa EUR debe ser un número mayor que cero.", "warning");
    return;
  }
  let extraDivisas = [];
  try {
    extraDivisas = collectExtraCurrenciesFromUI(true);
  } catch (err) {
    showToast(err.message, "warning");
    return;
  }

  const items = [
    { clave: "divisas_json", valor: JSON.stringify(extraDivisas) },
    { clave: "moneda_referencia_tasa", valor: document.getElementById("cfg-rate-display-currency")?.value === "EUR" ? "EUR" : "USD" },
    { clave: "nombre_restaurante", valor: document.getElementById("cfg-nombre-restaurante").value.trim() },
    { clave: "direccion_restaurante", valor: document.getElementById("cfg-direccion-restaurante").value.trim() },
    { clave: "landing_titulo", valor: document.getElementById("cfg-landing-titulo").value.trim() },
    { clave: "landing_descripcion", valor: document.getElementById("cfg-landing-descripcion").value.trim() },
    { clave: "historia_restaurante", valor: document.getElementById("cfg-historia").value },
    { clave: "footer_enlaces_titulo", valor: document.getElementById("cfg-footer-enlaces-titulo").value.trim() },
    { clave: "footer_inicio_texto", valor: document.getElementById("cfg-footer-inicio-texto").value.trim() },
    { clave: "footer_menu_texto", valor: document.getElementById("cfg-footer-menu-texto").value.trim() },
    { clave: "footer_puntos_texto", valor: document.getElementById("cfg-footer-puntos-texto").value.trim() },
    { clave: "footer_atencion_titulo", valor: document.getElementById("cfg-footer-atencion-titulo").value.trim() },
    { clave: "horario_atencion", valor: document.getElementById("cfg-horario-atencion").value.trim() },
    { clave: "servicio_restaurante", valor: document.getElementById("cfg-servicio-restaurante").value.trim() },
    { clave: "medios_pago_texto", valor: document.getElementById("cfg-medios-pago-texto").value.trim() },
    { clave: "whatsapp_contacto", valor: document.getElementById("cfg-whatsapp").value },
    { clave: "instagram_link", valor: document.getElementById("cfg-instagram").value },
    { clave: "tiktok_link", valor: document.getElementById("cfg-tiktok").value },
    { clave: "costo_delivery", valor: document.getElementById("cfg-costo-delivery").value },
    { clave: "costo_empaque", valor: document.getElementById("cfg-costo-empaque").value },
    { clave: "iva_activo", valor: document.getElementById("cfg-iva-activo") ? document.getElementById("cfg-iva-activo").value : "true" },
    { clave: "impuesto_porcentaje", valor: document.getElementById("cfg-impuesto-porcentaje") ? document.getElementById("cfg-impuesto-porcentaje").value.trim() : "16.0" },
    { clave: "validar_horario_pedidos", valor: document.getElementById("cfg-validar-horario")?.value || "false" },
    { clave: "horario_apertura", valor: document.getElementById("cfg-horario-apertura")?.value || "09:00" },
    { clave: "horario_cierre", valor: document.getElementById("cfg-horario-cierre")?.value || "23:00" },
    { clave: "pago_movil_banco", valor: document.getElementById("cfg-pm-banco").value.trim() },
    { clave: "pago_movil_telefono", valor: document.getElementById("cfg-pm-telefono").value.trim() },
    { clave: "pago_movil_rif", valor: document.getElementById("cfg-pm-rif").value.trim() },
    { clave: "pago_movil_titular", valor: document.getElementById("cfg-pm-titular").value.trim() },
    { clave: "google_maps_api_key", valor: document.getElementById("cfg-google-maps-api-key").value.trim() }
  ];
  if (tasaVal) items.unshift({ clave: "tasa_cambio_bs", valor: tasaVal });
  if (eurVal) items.unshift({ clave: "tasa_cambio_eur", valor: eurVal });

  try {
    const response = await fetch("/api/v1/admin/configuraciones/lote", {
      method: "POST",
      headers: Auth.getHeaders(),
      body: JSON.stringify({ configuraciones: items })
    });
    if (!response.ok) {
      const error = await response.json();
      throw new Error(error.detail || "El servidor rechazó la configuración.");
    }
    if (tasaVal) {
      tasaCambioBs = Number(tasaVal);
      showToast(`Configuración guardada y equipo notificado. Tasa USD: Bs. ${tasaCambioBs.toFixed(4)}`, "success");
    } else {
      showToast("Configuración guardada correctamente.", "success");
    }
    await loadPortalConfigsAdmin();
    loadProducts();
  } catch (err) {
    showToast(`No se guardaron los cambios: ${err.message}`, "danger");
  }
}

async function refreshBcvRate() {
  const status = document.getElementById("cfg-tasa-status");
  if (status) status.textContent = "Consultando tasas oficiales USD y EUR…";
  try {
    const response = await fetch("/api/v1/admin/tasa-bcv/actualizar", {
      method: "POST",
      headers: Auth.getHeaders()
    });
    if (!response.ok) {
      const error = await response.json();
      throw new Error(error.detail || "No se pudo obtener la tasa.");
    }
    const data = await response.json();
    tasaCambioBs = Number(data.tasa_cambio_bs);
    document.getElementById("cfg-tasa-cambio").value = tasaCambioBs.toFixed(4);
    if (status) status.textContent = `Origen: ${data.tasa_fuente} · Actualizada: ${data.tasa_actualizada_at}`;
    if (data.tasa_cambio_eur && document.getElementById("cfg-tasa-eur")) {
      tasaCambioEur = Number(data.tasa_cambio_eur);
      document.getElementById("cfg-tasa-eur").value = tasaCambioEur.toFixed(4);
      const eurStatus = document.getElementById("cfg-tasa-eur-status");
      if (eurStatus) eurStatus.textContent = `Origen: ${data.tasa_eur_fuente || "DolarApi EUR"} · Actualizada: ${data.tasa_eur_actualizada_at || ""}`;
    }
    showToast(`Tasas actualizadas y notificadas al equipo: USD Bs. ${tasaCambioBs.toFixed(4)}${tasaCambioEur ? ` · EUR Bs. ${tasaCambioEur.toFixed(4)}` : ""}`, "success");
    loadProducts();
  } catch (err) {
    await loadPortalConfigsAdmin();
    showToast(`No se actualizó la tasa; se conserva la última guardada. ${err.message}`, "warning");
  }
}

/* ==================== RESEÑAS ADMIN ==================== */
async function loadResenasAdmin() {
  try {
    const res = await fetch("/api/v1/admin/resenas", { headers: Auth.getHeaders() });
    if (res.ok) {
      adminResenas = await res.json();
      renderResenasAdmin();
    }
  } catch (err) {
    console.error(err);
  }
}

function renderResenasAdmin() {
  const tbody = document.getElementById("resenas-tbody");
  if (!tbody) return;

  let html = "";
  adminResenas.forEach(r => {
    html += `
      <tr class="admin-extracted-bac19146">
        <td class="admin-extracted-45e178aa">${escapeAdminHtml(r.nombre_cliente)}</td>
        <td class="admin-extracted-771cea4b">${'<i data-lucide="star" aria-hidden="true"></i>'.repeat(Math.min(5, Math.max(1, parseInt(r.estrellas) || 5)))}</td>
        <td class="admin-extracted-ca347724">"${escapeAdminHtml(r.comentario)}"</td>
        <td class="admin-extracted-c7525f83"><button class="btn-gold admin-extracted-d0401a4e" data-admin-event="click" data-admin-action="deleteResena" data-admin-args="[${Number(r.id)}]"><i data-lucide="trash-2" aria-hidden="true"></i> Eliminar</button></td>
      </tr>
    `;
  });
  tbody.innerHTML = html;
}

async function submitCreateResena() {
  const payload = {
    nombre_cliente: document.getElementById("res-nombre").value,
    comentario: document.getElementById("res-comentario").value,
    estrellas: parseInt(document.getElementById("res-estrellas").value) || 5
  };

  try {
    const res = await fetch("/api/v1/admin/resenas", {
      method: "POST",
      headers: Auth.getHeaders(),
      body: JSON.stringify(payload)
    });
    if (!res.ok) throw new Error("Error al guardar reseña");
    showToast("Reseña publicada en el portal web", "success");
    closeModal("resena-modal");
    loadResenasAdmin();
  } catch (err) {
    showToast(err.message, "danger");
  }
}

async function deleteResena(id) {
  if (!(await window.showConfirmModal({ title: "Eliminar reseña", message: "¿Eliminar esta reseña?", confirmLabel: "Eliminar", danger: true }))) return;
  try {
    const res = await fetch(`/api/v1/admin/resenas/${id}`, { method: "DELETE", headers: Auth.getHeaders() });
    if (!res.ok) throw new Error("Error al eliminar");
    showToast("Reseña eliminada", "success");
    loadResenasAdmin();
  } catch (err) {
    showToast(err.message, "danger");
  }
}

/* ==================== GUÍA & CARRUSEL ADMIN ==================== */
async function loadGuiaAdmin() {
  if (!document.getElementById("guia-tbody")) return;
  try {
    const res = await fetch("/api/v1/admin/guia", { headers: Auth.getHeaders() });
    if (res.ok) {
      adminGuiaItems = await res.json();
      renderGuiaAdmin();
    }
  } catch (err) {
    console.error(err);
  }
}

function renderGuiaAdmin() {
  const tbody = document.getElementById("guia-tbody");
  if (!tbody) return;

  if (adminGuiaItems.length === 0) {
    tbody.innerHTML = `<tr><td colspan="5" class="admin-extracted-9da960fc">No hay diapositivas en la guía. Agrega una nueva.</td></tr>`;
    return;
  }

  let html = "";
  adminGuiaItems.forEach(g => {
    const safeMediaUrl = escapeAdminHtml(g.media_url);
    const isVideo = _isAdminVideoMedia(g.media_url, g.tipo_media);
    const mediaPreview = isVideo ? `<video src="${safeMediaUrl}" class="admin-extracted-18683cea" autoplay muted loop playsinline preload="metadata"></video>` : `<img src="${safeMediaUrl}" alt="${escapeAdminHtml(g.titulo)}" data-admin-fallback-src="/static/img/logo.png" class="admin-extracted-18683cea">`;

    html += `
      <tr class="admin-extracted-bac19146">
        <td class="admin-extracted-c7525f83">${mediaPreview}</td>
        <td class="admin-extracted-45e178aa">${escapeAdminHtml(g.titulo)}</td>
        <td class="admin-extracted-ca347724">${escapeAdminHtml(g.descripcion || '')}</td>
        <td class="admin-extracted-c7525f83"><span class="badge admin-extracted-6a7f2e24">${escapeAdminHtml(g.tipo_vista)}</span></td>
        <td class="admin-extracted-c7525f83"><button class="btn-gold admin-extracted-d0401a4e" data-admin-event="click" data-admin-action="deleteGuiaItem" data-admin-args="[${Number(g.id)}]"><i data-lucide="trash-2" aria-hidden="true"></i> Eliminar</button></td>
      </tr>
    `;
  });
  tbody.innerHTML = html;
}

async function submitCreateGuia() {
  const payload = {
    titulo: document.getElementById("guia-titulo").value,
    descripcion: document.getElementById("guia-desc").value,
    media_url: document.getElementById("guia-media-url").value,
    tipo_media: document.getElementById("guia-tipo-media").value,
    tipo_vista: document.getElementById("guia-tipo-vista").value,
    orden: adminGuiaItems.length + 1
  };

  if (!payload.titulo || !payload.media_url) {
    showToast("Completa los campos obligatorios", "warning");
    return;
  }

  try {
    const res = await fetch("/api/v1/admin/guia", {
      method: "POST",
      headers: Auth.getHeaders(),
      body: JSON.stringify(payload)
    });
    if (!res.ok) throw new Error("Error al guardar diapositiva");
    showToast("Diapositiva agregada al carrusel con éxito", "success");
    closeModal("add-guia-modal");
    loadGuiaAdmin();
  } catch (err) {
    showToast(err.message, "danger");
  }
}

async function deleteGuiaItem(id) {
  if (!(await window.showConfirmModal({ title: "Eliminar diapositiva", message: "¿Deseas eliminar esta diapositiva del carrusel guía?", confirmLabel: "Eliminar", danger: true }))) return;
  try {
    const res = await fetch(`/api/v1/admin/guia/${id}`, { method: "DELETE", headers: Auth.getHeaders() });
    if (!res.ok) throw new Error("Error al eliminar");
    showToast("Diapositiva eliminada del carrusel", "success");
    loadGuiaAdmin();
  } catch (err) {
    showToast(err.message, "danger");
  }
}

async function loadMesas() {
  try {
    const res = await fetch("/api/v1/admin/mesas", { headers: Auth.getHeaders() });
    if (res.ok) {
      adminMesas = await res.json();
      renderMesas();
    }
  } catch (err) {
    console.error(err);
  }
}

function renderMesas() {
  const container = document.getElementById("admin-mesas-grid");
  let html = "";
  adminMesas.forEach(m => {
    html += `
      <div class="mesa-card ${escapeAdminHtml(m.estado)}">
        <div class="admin-extracted-7456990c">Mesa #${Number(m.numero_mesa)}</div>
        <div class="admin-extracted-2e2eb865"><i data-lucide="map-pin" aria-hidden="true"></i> ${escapeAdminHtml(m.zona || "Salón")}</div>
        <div class="admin-extracted-f85514d0">Estado: ${escapeAdminHtml(m.estado)}</div>
        <div class="admin-extracted-91957305">
          <button class="btn-gold admin-extracted-71fa50e3" data-admin-event="click" data-admin-action="viewQrMesa" data-admin-args="[${Number(m.numero_mesa)}]"><i data-lucide="smartphone" aria-hidden="true"></i> QR</button>
          <button type="button" class="btn-gold admin-extracted-fcb02e01" aria-label="Eliminar mesa ${Number(m.numero_mesa)}" data-admin-event="click" data-admin-action="deleteMesa" data-admin-args="[${Number(m.numero_mesa)}]"><i data-lucide="trash-2" aria-hidden="true"></i></button>
        </div>
      </div>
    `;
  });
  container.innerHTML = html;
}

async function viewQrMesa(numMesa) {
  const requestId = ++qrRequestSequence;
  try {
    const res = await fetch(`/api/v1/admin/mesas/${numMesa}/qr`, { headers: Auth.getHeaders() });
    const data = await res.json();
    if (!res.ok) throw new Error(data.detail || "No se pudo obtener el código QR de la mesa.");
    if (requestId !== qrRequestSequence) return;

    const tableNumber = Number(data.numero_mesa);
    if (!Number.isSafeInteger(tableNumber) || tableNumber <= 0 || tableNumber !== Number(numMesa)) {
      throw new Error("El servidor devolvió un número de mesa inválido para este QR.");
    }
    const accessUrl = new URL(data.url_acceso);
    const imageUrl = new URL(data.qr_image_url);
    if (
      accessUrl.pathname !== "/static/cliente/app.html"
      || accessUrl.searchParams.get("mesa") !== String(tableNumber)
      || imageUrl.searchParams.get("data") !== data.url_acceso
    ) {
      throw new Error("El QR no apunta al menú de la mesa seleccionada.");
    }

    const image = document.getElementById("qr-modal-img");
    const status = document.getElementById("qr-modal-status");
    const printButton = document.getElementById("qr-print-button");
    image.hidden = true;
    image.alt = `Código QR para abrir el menú de la mesa ${tableNumber}`;
    image.dataset.tableNumber = String(tableNumber);
    status.hidden = false;
    status.textContent = "Preparando el código QR…";
    printButton.disabled = true;
    image.addEventListener("load", () => {
      if (requestId !== qrRequestSequence) return;
      image.hidden = false;
      status.hidden = true;
      printButton.disabled = false;
    }, { once: true });
    image.addEventListener("error", () => {
      if (requestId !== qrRequestSequence) return;
      image.hidden = true;
      status.hidden = false;
      status.textContent = "No se pudo cargar el QR. Revisa la conexión e inténtalo de nuevo.";
      printButton.disabled = true;
      showToast("No se pudo cargar la imagen del QR de la mesa.", "danger");
    }, { once: true });

    document.getElementById("qr-modal-title").textContent = `MESA #${tableNumber}`;
    document.getElementById("qr-modal-table-number").textContent = `MESA #${tableNumber}`;
    document.getElementById("qr-modal-url").textContent = data.url_acceso;
    openModal("qr-modal");
    image.src = imageUrl.href;
  } catch (err) {
    if (requestId === qrRequestSequence) {
      showToast(err.message || "No se pudo preparar el código QR.", "danger");
    }
  }
}

function printQrMesa() {
  const image = document.getElementById("qr-modal-img");
  const tableNumber = Number(image?.dataset.tableNumber);
  if (!image?.complete || image.naturalWidth === 0 || !Number.isSafeInteger(tableNumber)) {
    showToast("Espera a que el QR de la mesa termine de generarse antes de imprimir.", "warning");
    return;
  }
  if (typeof window.printThermalDocument !== "function") {
    showToast("La impresión no está disponible en este momento.", "danger");
    return;
  }

  const safeImageUrl = escapeAdminHtml(image.src);
  const printHtml = `
    <div class="qr-print-poster">
      <div class="qr-print-brand">
        <img src="/static/images/logo-donde.png" alt="">
        <strong>DONDE DAVID</strong>
      </div>
      <span class="qr-print-kicker">MENÚ DIGITAL · ESCANEA Y PIDE</span>
      <h1>MESA #${tableNumber}</h1>
      <img class="qr-print-code" src="${safeImageUrl}" alt="Código QR de la mesa ${tableNumber}">
      <p>Abre la cámara de tu teléfono para ver el menú y pedir desde tu mesa.</p>
      <footer>Recién preparado para ti · Fresh &amp; Tasty</footer>
    </div>
  `;
  window.printThermalDocument(printHtml, `QR MESA #${tableNumber}`, "dd-qr-print");
}

async function submitCreateMesa() {
  const num = parseInt(document.getElementById("new-mesa-num").value);
  const cap = parseInt(document.getElementById("new-mesa-cap").value) || 4;
  const zona = document.getElementById("new-mesa-zona")?.value || "Salón";

  if (!num) {
    showToast("Ingresa un número de mesa válido", "warning");
    return;
  }

  try {
    const res = await fetch("/api/v1/admin/mesas", {
      method: "POST",
      headers: Auth.getHeaders(),
      body: JSON.stringify({ numero_mesa: num, capacidad: cap, zona })
    });
    if (!res.ok) throw new Error("Error al crear mesa");
    showToast(`Mesa #${num} creada exitosamente`, "success");
    closeModal("add-mesa-modal");
    loadMesas();
  } catch (err) {
    showToast(err.message, "danger");
  }
}

async function deleteMesa(numMesa) {
  if (!(await window.showConfirmModal({ title: "Eliminar mesa", message: `¿Eliminar la Mesa #${numMesa}?`, confirmLabel: "Eliminar", danger: true }))) return;
  try {
    const res = await fetch(`/api/v1/admin/mesas/${numMesa}`, { method: "DELETE", headers: Auth.getHeaders() });
    if (!res.ok) throw new Error("Error al eliminar la mesa");
    showToast(`Mesa #${numMesa} eliminada`, "success");
    loadMesas();
  } catch (err) {
    showToast(err.message, "danger");
  }
}

async function loadInsumos() {
  try {
    const res = await fetch("/api/v1/admin/insumos", { headers: Auth.getHeaders() });
    if (res.ok) {
      adminInsumos = await res.json();
      renderInsumos();
    }
  } catch (err) {
    console.error(err);
  }
}

function renderInsumos() {
  const tbody = document.getElementById("insumos-tbody");
  let html = "";
  adminInsumos.forEach(i => {
    const isCrit = i.estado === "CRITICO";
    html += `
      <tr class="admin-extracted-bac19146">
        <td class="admin-extracted-45e178aa">${escapeAdminHtml(i.nombre)}</td>
        <td class="admin-inventory-stock ${isCrit ? "is-critical" : "is-ok"}">${Number(i.stock_actual || 0)} ${escapeAdminHtml(i.unidad_medida)}</td>
        <td class="admin-extracted-0ada151c">${Number(i.stock_minimo || 0)} ${escapeAdminHtml(i.unidad_medida)}</td>
        <td class="admin-extracted-c7525f83">${escapeAdminHtml(i.unidad_medida)}</td>
        <td class="admin-extracted-c7525f83"><span class="badge admin-inventory-status ${isCrit ? "is-critical" : "is-ok"}">${escapeAdminHtml(i.estado)}</span></td>
        <td class="admin-extracted-c7525f83"><button class="btn-gold admin-extracted-9700ab80" data-admin-event="click" data-admin-action="openIngresoInsumoModal" data-admin-args="[${Number(i.id)}]"><i data-lucide="download" aria-hidden="true"></i> Ingreso Stock</button></td>
      </tr>
    `;
  });
  tbody.innerHTML = html;
}

function openIngresoInsumoModal(insumoId) {
  selectedInsumoForIngreso = adminInsumos.find(i => i.id === insumoId);
  if (!selectedInsumoForIngreso) return;

  document.getElementById("ingreso-insumo-title").innerText = `Insumo: ${selectedInsumoForIngreso.nombre} (Stock Actual: ${selectedInsumoForIngreso.stock_actual} ${selectedInsumoForIngreso.unidad_medida})`;
  document.getElementById("ingreso-cant-input").value = "";
  openModal("ingreso-insumo-modal");
}

async function submitIngresoInsumo() {
  if (!selectedInsumoForIngreso) return;
  const cant = parseFloat(document.getElementById("ingreso-cant-input").value);
  if (!cant || cant <= 0) {
    showToast("Ingresa una cantidad mayor a 0", "warning");
    return;
  }

  try {
    const res = await fetch(`/api/v1/admin/insumos/${selectedInsumoForIngreso.id}/ingreso`, {
      method: "POST",
      headers: Auth.getHeaders(),
      body: JSON.stringify({ cantidad: cant })
    });
    if (!res.ok) throw new Error("Error al ingresar stock");
    showToast(`+${cant} ${selectedInsumoForIngreso.unidad_medida} añadidos a ${selectedInsumoForIngreso.nombre}`, "success");
    closeModal("ingreso-insumo-modal");
    loadInsumos();
  } catch (err) {
    showToast(err.message, "danger");
  }
}

async function submitCreateInsumo() {
  const payload = {
    nombre: document.getElementById("ins-nombre").value,
    stock_actual: parseFloat(document.getElementById("ins-stock").value) || 0.0,
    stock_minimo: parseFloat(document.getElementById("ins-min").value) || 5.0,
    unidad_medida: document.getElementById("ins-unidad").value || "kg"
  };

  try {
    const res = await fetch("/api/v1/admin/insumos", {
      method: "POST",
      headers: Auth.getHeaders(),
      body: JSON.stringify(payload)
    });
    if (!res.ok) throw new Error("Error al crear insumo");
    showToast("Insumo registrado correctamente", "success");
    closeModal("add-insumo-modal");
    loadInsumos();
  } catch (err) {
    showToast(err.message, "danger");
  }
}

function openProductModal() {
  const select = document.getElementById("prod-cat-select");
  let opts = "";
  adminCategories.forEach(c => {
    opts += `<option value="${c.id}">${c.nombre}</option>`;
  });
  select.innerHTML = opts;
  document.getElementById("prod-extras").value = "";
  document.getElementById("prod-media").value = "";
  document.getElementById("prod-points").value = "0";
  openModal("product-modal");
}

async function submitCreateProduct() {
  const ingsInput = document.getElementById("prod-ingredientes").value;
  let ingsArr = ingsInput.split(",").map(i => i.trim()).filter(i => i.length > 0);
  let extras;
  let media;
  try {
    extras = parseProductEditorList(document.getElementById("prod-extras").value, "extras");
    media = parseProductEditorList(document.getElementById("prod-media").value, "media");
  } catch (error) {
    showToast(error.message, "warning");
    return;
  }

  const rawMainCreateImg = document.getElementById("prod-img").value.trim();
  const fallbackMainCreateImg = media.find(m => m.tipo === "imagen")?.url || media[0]?.url || "/static/img/logo.png";
  const payload = {
    nombre: document.getElementById("prod-name").value,
    categoria_id: parseInt(document.getElementById("prod-cat-select").value),
    descripcion: document.getElementById("prod-desc").value,
    precio: parseFloat(document.getElementById("prod-price").value),
    costo_unitario: parseFloat(document.getElementById("prod-costo")?.value || "0") || 0,
    puntos_fidelidad: parseInt(document.getElementById("prod-points").value, 10) || 0,
    tiempo_preparacion: parseInt(document.getElementById("prod-tiempo-preparacion").value, 10),
    imagen_url: rawMainCreateImg || fallbackMainCreateImg,
    ingredientes_json: JSON.stringify(ingsArr),
    extras_json: JSON.stringify(extras),
    media_json: JSON.stringify(media),
    alergenos: document.getElementById("prod-alergenos").value.trim() || null,
    disponible: document.getElementById("prod-disponible").checked
  };

  try {
    const res = await fetch("/api/v1/admin/productos", {
      method: "POST",
      headers: Auth.getHeaders(),
      body: JSON.stringify(payload)
    });
    if (!res.ok) {
      const result = await res.json();
      throw new Error(result.detail || "Error al crear producto");
    }
    showToast("Producto guardado correctamente en el catálogo", "success");
    closeModal("product-modal");
    loadProducts();
  } catch (err) {
    showToast(err.message, "danger");
  }
}

async function deleteProducto(id) {
  if (!(await window.showConfirmModal({ title: "Archivar producto", message: "¿Archivar este producto? Se ocultará del menú, pero se conservará en pedidos anteriores.", confirmLabel: "Archivar", danger: true }))) return;
  try {
    const res = await fetch(`/api/v1/admin/productos/${id}`, { method: "DELETE", headers: Auth.getHeaders() });
    const result = await res.json();
    if (!res.ok) throw new Error(result.detail || "No se pudo archivar el producto.");
    showToast(result.mensaje || "Producto archivado.", "success");
    await loadProducts();
  } catch (err) {
    showToast(err.message, "danger");
  }
}

async function restoreProducto(id) {
  try {
    const res = await fetch(`/api/v1/admin/productos/${id}`, {
      method: "PUT",
      headers: Auth.getHeaders(),
      body: JSON.stringify({ activo: true })
    });
    const result = await res.json();
    if (!res.ok) throw new Error(result.detail || "No se pudo reactivar el producto.");
    showToast("Producto reactivado; revisa su disponibilidad antes de publicarlo.", "success");
    await loadProducts();
  } catch (err) {
    showToast(err.message, "danger");
  }
}

async function loadCategories() {
  try {
    const res = await fetch("/api/v1/admin/categorias", { headers: Auth.getHeaders() });
    if (res.ok) {
      adminCategories = await res.json();
      renderCategories();
      renderProducts();
    }
  } catch (err) {
    console.error(err);
  }
}

function renderCategories() {
  const tbody = document.getElementById("categories-tbody");
  let html = "";
  adminCategories.forEach(c => {
    const img = escapeAdminHtml(c.imagen_url || "https://images.unsplash.com/photo-1568901346375-23c9450c58cd?w=500");
    html += `
      <tr class="admin-extracted-bac19146">
        <td class="admin-extracted-c7525f83"><img src="${img}" alt="${escapeAdminHtml(c.nombre)}" data-admin-fallback-src="/static/img/logo.png" class="admin-extracted-1e21e763"></td>
        <td class="admin-extracted-45e178aa">${escapeAdminHtml(c.nombre)}</td>
        <td class="admin-extracted-0ada151c">${escapeAdminHtml(c.descripcion || '')}</td>
        <td class="category-actions-cell">
          <button type="button" class="btn btn-outline category-action-button" data-admin-event="click" data-admin-action="openEditCategoryModal" data-admin-args="[${Number(c.id)}]"><i data-lucide="pencil" aria-hidden="true"></i> Editar</button>
          <button type="button" class="btn-gold category-action-button" data-admin-event="click" data-admin-action="deleteCategoria" data-admin-args="[${Number(c.id)}]"><i data-lucide="trash-2" aria-hidden="true"></i> Eliminar</button>
        </td>
      </tr>
    `;
  });
  tbody.innerHTML = html || `<tr><td colspan="4" class="category-empty-state">Todavía no hay categorías registradas.</td></tr>`;
  renderAdminIcons(tbody);
}

function openCategoryModal() {
  editingCategoryId = null;
  document.getElementById("cat-modal-title").innerHTML = '<i data-lucide="folder-plus" aria-hidden="true"></i> CREAR NUEVA CATEGORÍA';
  document.getElementById("cat-submit-button").textContent = "GUARDAR CATEGORÍA EN EL SERVIDOR";
  document.getElementById("cat-name").value = "";
  document.getElementById("cat-desc").value = "";
  document.getElementById("cat-img").value = "";
  updateCategoryImagePreview();
  const gallery = document.getElementById("cat-media-gallery");
  gallery.hidden = true;
  document.querySelector(".category-gallery-toggle").setAttribute("aria-expanded", "false");
  openModal("category-modal");
}

function openEditCategoryModal(categoryId) {
  const category = adminCategories.find(item => Number(item.id) === Number(categoryId));
  if (!category) {
    showToast("No se encontró la categoría que quieres editar.", "danger");
    return;
  }
  editingCategoryId = Number(category.id);
  document.getElementById("cat-modal-title").innerHTML = '<i data-lucide="folder-pen" aria-hidden="true"></i> EDITAR CATEGORÍA';
  document.getElementById("cat-submit-button").textContent = "GUARDAR CAMBIOS";
  document.getElementById("cat-name").value = category.nombre || "";
  document.getElementById("cat-desc").value = category.descripcion || "";
  document.getElementById("cat-img").value = category.imagen_url || "";
  updateCategoryImagePreview();
  const gallery = document.getElementById("cat-media-gallery");
  gallery.hidden = false;
  document.querySelector(".category-gallery-toggle").setAttribute("aria-expanded", "true");
  openModal("category-modal");
  if (!adminCategoryMediaLoaded) loadCategoryMediaGallery(true);
}

function toggleCategoryMediaGallery() {
  const gallery = document.getElementById("cat-media-gallery");
  const toggle = document.querySelector(".category-gallery-toggle");
  gallery.hidden = !gallery.hidden;
  toggle.setAttribute("aria-expanded", String(!gallery.hidden));
  if (!gallery.hidden && !adminCategoryMediaLoaded) loadCategoryMediaGallery(true);
}

async function loadCategoryMediaGallery(reset = false) {
  if (adminCategoryMediaLoading) {
    if (reset) adminCategoryMediaRefreshPending = true;
    return;
  }
  if (!reset && adminCategoryMediaLoaded && adminCategoryMediaOffset >= adminCategoryMediaTotal) return;

  const status = document.getElementById("cat-media-status");
  const grid = document.getElementById("cat-media-grid");
  const moreButton = document.getElementById("cat-media-load-more");
  if (reset) {
    adminCategoryMediaOffset = 0;
    adminCategoryMediaTotal = 0;
    adminCategoryMediaItems = [];
    adminCategoryMediaLoaded = false;
    grid.innerHTML = "";
    moreButton.hidden = true;
  }
  adminCategoryMediaLoading = true;
  moreButton.disabled = true;
  status.hidden = false;
  status.textContent = "Cargando imágenes guardadas…";
  const requestedOffset = adminCategoryMediaOffset;

  try {
    const res = await fetch(
      `/api/v1/admin/media?offset=${requestedOffset}&limit=24`,
      { headers: Auth.getHeaders() }
    );
    const data = await res.json();
    if (!res.ok) throw new Error(data.detail || "No se pudo cargar la galería de imágenes.");
    if (!Array.isArray(data.items)) throw new Error("La galería devolvió una respuesta inválida.");
    const responseOffset = Number(data.offset);
    const responseTotal = Number(data.total);
    if (!Number.isSafeInteger(responseOffset) || responseOffset !== requestedOffset
      || !Number.isSafeInteger(responseTotal) || responseTotal < 0) {
      throw new Error("La galería devolvió una paginación inválida.");
    }

    adminCategoryMediaItems = reset ? data.items : adminCategoryMediaItems.concat(data.items);
    adminCategoryMediaOffset = responseOffset + data.items.length;
    adminCategoryMediaTotal = responseTotal;
    adminCategoryMediaLoaded = true;
    grid.innerHTML = adminCategoryMediaItems.map(item => `
      <button type="button" class="category-media-card" aria-label="Usar imagen ${escapeAdminHtml(item.filename)}"
        data-admin-event="click" data-admin-action="selectCategoryMedia" data-admin-args='["${escapeAdminHtml(item.id)}"]'>
        <img src="${escapeAdminHtml(item.url)}" alt="" loading="lazy" data-admin-fallback-src="/static/img/logo.png">
        <span>${escapeAdminHtml(item.filename)}</span>
      </button>
    `).join("");
    status.textContent = adminCategoryMediaTotal
      ? `${adminCategoryMediaTotal} imagen(es) guardada(s). Selecciona una para reutilizarla.`
      : "Todavía no hay imágenes guardadas. Sube una y aparecerá aquí para reutilizarla.";
    moreButton.hidden = adminCategoryMediaOffset >= adminCategoryMediaTotal;
    renderAdminIcons(grid);
  } catch (err) {
    status.textContent = err.message || "No se pudo cargar la galería de imágenes.";
    showToast(status.textContent, "danger");
  } finally {
    adminCategoryMediaLoading = false;
    moreButton.disabled = false;
    if (adminCategoryMediaRefreshPending) {
      adminCategoryMediaRefreshPending = false;
      loadCategoryMediaGallery(true);
    }
  }
}

function selectCategoryMedia(mediaId) {
  const media = adminCategoryMediaItems.find(item => item.id === mediaId);
  if (!media) {
    showToast("No se encontró la imagen seleccionada en la galería.", "danger");
    return;
  }
  document.getElementById("cat-img").value = media.url;
  updateCategoryImagePreview();
  showToast("Imagen seleccionada de la galería guardada.", "success");
}

function updateCategoryImagePreview() {
  const preview = document.getElementById("cat-img-preview");
  const url = document.getElementById("cat-img").value.trim();
  preview.dataset.adminFallbackSrc = "/static/img/logo.png";
  preview.hidden = !url || !_isAdminAllowedMediaUrl(url);
  if (!preview.hidden) preview.src = url;
}

async function submitCreateCategory() {
  const payload = {
    nombre: document.getElementById("cat-name").value.trim(),
    descripcion: document.getElementById("cat-desc").value.trim(),
    imagen_url: document.getElementById("cat-img").value.trim() || "https://images.unsplash.com/photo-1568901346375-23c9450c58cd?w=500"
  };
  if (!payload.nombre) {
    showToast("Escribe el nombre de la categoría.", "warning");
    return;
  }

  try {
    const isEditing = editingCategoryId !== null;
    const url = isEditing ? `/api/v1/admin/categorias/${editingCategoryId}` : "/api/v1/admin/categorias";
    const res = await fetch(url, {
      method: isEditing ? "PUT" : "POST",
      headers: Auth.getHeaders(),
      body: JSON.stringify(payload)
    });
    const result = await res.json();
    if (!res.ok) throw new Error(result.detail || "No se pudo guardar la categoría.");
    showToast(isEditing ? "Categoría actualizada correctamente." : "Categoría guardada correctamente en el servidor.", "success");
    editingCategoryId = null;
    closeModal("category-modal");
    await loadCategories();
  } catch (err) {
    showToast(err.message || "No se pudo guardar la categoría.", "danger");
  }
}

async function deleteCategoria(id) {
  if (!(await window.showConfirmModal({ title: "Eliminar categoría", message: "¿Eliminar esta categoría? Solo se puede eliminar si no tiene productos asociados.", confirmLabel: "Eliminar", danger: true }))) return;
  try {
    const res = await fetch(`/api/v1/admin/categorias/${id}`, { method: "DELETE", headers: Auth.getHeaders() });
    const result = await res.json();
    if (!res.ok) throw new Error(result.detail || "No se pudo eliminar la categoría.");
    showToast(result.mensaje || "Categoría eliminada.", "success");
    await loadCategories();
  } catch (err) {
    showToast(err.message, "danger");
  }
}

let currentLoadedUsers = [];
let activeUserTypeFilter = 'all';

function filterUsersType(type) {
  activeUserTypeFilter = type;
  renderUsers(currentLoadedUsers);
}

async function loadUsers() {
  try {
    const res = await fetch("/api/v1/admin/usuarios", { headers: Auth.getHeaders() });
    if (res.ok) {
      currentLoadedUsers = await res.json();
      renderUsers(currentLoadedUsers);
    }
  } catch (err) {
    console.error(err);
  }
}

function renderUsers(users) {
  const tbody = document.getElementById("users-tbody");
  if (!tbody) return;

  let filtered = users;
  if (activeUserTypeFilter === 'staff') {
    filtered = users.filter(u => u.rol !== 'cliente');
  } else if (activeUserTypeFilter === 'cliente') {
    filtered = users.filter(u => u.rol === 'cliente');
  }

  let html = "";
  filtered.forEach(u => {
    const roleBadges = {
      'admin': '<span class="badge admin-extracted-388a4f1f"><i data-lucide="crown" aria-hidden="true"></i> Admin</span>',
      'gerente': '<span class="badge admin-extracted-74c72260"><i data-lucide="bar-chart-3" aria-hidden="true"></i> Gerente · lectura</span>',
      'caja': '<span class="badge admin-extracted-723cb1e4"><i data-lucide="banknote" aria-hidden="true"></i> Caja</span>',
      'cocina': '<span class="badge admin-extracted-2a7f6625"><i data-lucide="cooking-pot" aria-hidden="true"></i> Cocina</span>',
      'mesero': '<span class="badge admin-extracted-6a355858"><i data-lucide="user-round" aria-hidden="true"></i> Mesero</span>',
      'repartidor': '<span class="badge admin-extracted-89be49bc"><i data-lucide="bike" aria-hidden="true"></i> Repartidor</span>',
      'cliente': '<span class="badge admin-extracted-e87ab368"><i data-lucide="smartphone" aria-hidden="true"></i> Cliente</span>'
    };
    const roleBadge = roleBadges[u.rol] || `<span class="badge">${escapeAdminHtml(u.rol)}</span>`;

    html += `
      <tr class="admin-extracted-bac19146">
        <td class="admin-extracted-7ac04189">#${Number(u.id)}</td>
        <td class="admin-extracted-45e178aa">${escapeAdminHtml(u.nombre)} ${escapeAdminHtml(u.apellido)}</td>
        <td class="admin-extracted-c7525f83"><code>${escapeAdminHtml(u.nombre_usuario)}</code></td>
        <td class="admin-extracted-0ada151c">${escapeAdminHtml(u.email)}</td>
        <td class="admin-extracted-c7525f83">${escapeAdminHtml(u.telefono || '-')}</td>
        <td class="admin-extracted-c7525f83">${roleBadge}</td>
        <td class="admin-extracted-c7525f83">${u.activo ? '<span class="admin-extracted-b4795bcf"><i data-lucide="circle-check" aria-hidden="true"></i> Activo</span>' : '<span class="admin-extracted-f9b00223"><i data-lucide="circle-alert" aria-hidden="true"></i> Inactivo</span>'}</td>
        <td class="admin-extracted-8cec6eae">
          <button class="btn-gold admin-extracted-9700ab80" data-admin-event="click" data-admin-action="openEditUserModal" data-admin-args="[${Number(u.id)}]"><i data-lucide="pencil" aria-hidden="true"></i> Editar</button>
          <button type="button" class="btn-gold admin-user-toggle ${u.activo ? "is-active" : "is-inactive"}" data-admin-event="click" data-admin-action="toggleUserActive" data-admin-args="[${Number(u.id)},${!u.activo}]">
            ${u.activo ? '<i data-lucide="circle-x" aria-hidden="true"></i> Desactivar' : '<i data-lucide="circle-check" aria-hidden="true"></i> Activar'}
          </button>
        </td>
      </tr>
    `;
  });
  tbody.innerHTML = html;
}

function openCreateUserModal() {
  document.getElementById("user-modal-title").innerText = " CREAR NUEVO USUARIO / PERSONAL";
  document.getElementById("user-edit-id").value = "";
  document.getElementById("user-nombre").value = "";
  document.getElementById("user-apellido").value = "";
  document.getElementById("user-username").value = "";
  document.getElementById("user-username").disabled = false;
  document.getElementById("user-email").value = "";
  document.getElementById("user-telefono").value = "";
  document.getElementById("user-rol").value = "mesero";
  document.getElementById("user-password").value = "";
  document.getElementById("user-pwd-label").innerText = "Contraseña";
  document.getElementById("user-password").required = true;
  openModal("user-modal");
}

function openEditUserModal(userId) {
  const u = currentLoadedUsers.find(x => x.id === userId);
  if (!u) return;
  document.getElementById("user-modal-title").innerText = ` EDITAR USUARIO #${u.id} (${u.nombre_usuario})`;
  document.getElementById("user-edit-id").value = u.id;
  document.getElementById("user-nombre").value = u.nombre || "";
  document.getElementById("user-apellido").value = u.apellido || "";
  document.getElementById("user-username").value = u.nombre_usuario || "";
  document.getElementById("user-username").disabled = true;
  document.getElementById("user-email").value = u.email || "";
  document.getElementById("user-telefono").value = u.telefono || "";
  document.getElementById("user-rol").value = u.rol || "mesero";
  document.getElementById("user-password").value = "";
  document.getElementById("user-pwd-label").innerText = "Nueva Contraseña (dejar en blanco para conservar actual)";
  document.getElementById("user-password").required = false;
  openModal("user-modal");
}

async function submitUserForm() {
  const editId = document.getElementById("user-edit-id").value;
  const isEdit = !!editId;

  const payload = {
    nombre: document.getElementById("user-nombre").value,
    apellido: document.getElementById("user-apellido").value,
    email: document.getElementById("user-email").value,
    telefono: document.getElementById("user-telefono").value,
    nombre_usuario: document.getElementById("user-username").value,
    rol: document.getElementById("user-rol").value
  };

  const pwd = document.getElementById("user-password").value;
  if (pwd && pwd.trim()) {
    payload.password = pwd.trim();
  }

  if (!isEdit && (!pwd || !pwd.trim())) {
    showToast("Por favor ingresa una contraseña para el usuario", "warning");
    return;
  }

  try {
    const url = isEdit ? `/api/v1/admin/usuarios/${editId}` : "/api/v1/admin/usuarios";
    const method = isEdit ? "PUT" : "POST";
    const res = await fetch(url, {
      method: method,
      headers: Auth.getHeaders(),
      body: JSON.stringify(payload)
    });

    if (!res.ok) {
      const err = await res.json();
      throw new Error(err.detail || "Error al guardar usuario");
    }

    showToast(isEdit ? "Usuario actualizado correctamente" : "Usuario creado con éxito", "success");
    closeModal("user-modal");
    loadUsers();
  } catch (err) {
    showToast(err.message, "danger");
  }
}

async function toggleUserActive(userId, newActive) {
  try {
    const res = await fetch(`/api/v1/admin/usuarios/${userId}`, {
      method: "PUT",
      headers: Auth.getHeaders(),
      body: JSON.stringify({ activo: newActive })
    });
    if (!res.ok) throw new Error("Error al cambiar estado del usuario");
    showToast(`Usuario ${newActive ? 'activado' : 'desactivado'} con éxito`, "info");
    loadUsers();
  } catch (err) {
    showToast(err.message, "danger");
  }
}

/* ==================== FILTROS Y BÚSQUEDAS ==================== */

function applyAdminMetricFilters() {
  const cat = document.getElementById("filter-metrics-category")?.value || "todas";
  const pay = document.getElementById("filter-metrics-payment")?.value || "todos";
  const filterState = document.getElementById("admin-filter-state");
  if (filterState) {
    const count = Number(cat !== "todas") + Number(pay !== "todos");
    filterState.textContent = count ? `${count} ${count === 1 ? "filtro" : "filtros"} activo${count === 1 ? "" : "s"}` : "Todos los datos";
  }
  loadDashboardStats();
}

async function openRealtimeOpsModal() {
  openModal("realtime-ops-modal");

  const occupiedTables = getDashboardMetric("mesas_ocupadas");
  const totalTables = getDashboardMetric("total_mesas");
  const cashAmount = getDashboardMetric("monto_caja");
  const tableSummary = occupiedTables === null || totalTables === null
    ? "—"
    : `${occupiedTables} / ${totalTables} Mesas`;
  const tablesNode = document.getElementById("modal-ops-mesas");
  const cashNode = document.getElementById("modal-ops-caja");
  if (tablesNode) tablesNode.textContent = tableSummary;
  if (cashNode) cashNode.textContent = cashAmount === null ? "—" : `$${cashAmount.toFixed(2)}`;

  const container = document.getElementById("modal-ops-orders-list");
  if (!container) return;

  container.innerHTML = `<div role="status">Cargando comandas…</div>`;
  try {
    const res = await fetch("/api/v1/cocina/pedidos", { headers: Auth.getHeaders() });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const orders = await res.json();
    if (!Array.isArray(orders)) throw new TypeError("El servidor devolvió una lista de comandas inválida.");
    if (orders.length === 0) {
      container.innerHTML = `<div role="status" class="admin-extracted-2f81eb60">No hay comandas activas en este momento.</div>`;
      return;
    }

    let html = "";
    orders.forEach(o => {
      const createdAt = new Date(o.fecha_creacion).getTime();
      const elapsedMin = Number.isFinite(createdAt) ? Math.max(0, Math.floor((Date.now() - createdAt) / 60000)) : 0;
      const isUrgent = elapsedMin >= 15;

      html += `
        <div class="admin-realtime-order ${isUrgent ? "is-urgent" : ""}">
          <div>
            <strong class="admin-extracted-5a4274b6">Comanda #${Number(o.id)} - ${escapeAdminHtml(o.numero_mesa)}</strong>
            <div class="admin-extracted-8badcfd7">Estado: <strong class="admin-extracted-cedb70a7">${escapeAdminHtml(o.estado)}</strong></div>
          </div>
          <div class="admin-extracted-13cbe03b">
            <span class="badge admin-realtime-order-time ${isUrgent ? "is-urgent" : ""}"><i data-lucide="timer" aria-hidden="true"></i> ${elapsedMin} min</span>
          </div>
        </div>
      `;
    });
    container.innerHTML = html;
  } catch (error) {
    console.error("No se pudieron cargar las operaciones actuales.", error);
    container.innerHTML = `
      <div role="alert" class="admin-extracted-3cb56033">
        <p>No se pudieron cargar las operaciones.</p>
        <button type="button" class="btn btn-outline admin-realtime-retry" data-admin-event="click" data-admin-action="openRealtimeOpsModal" data-admin-args="[]">Reintentar</button>
      </div>
    `;
  }
}


/* ==========================================================================
   MÓDULOS DE PRODUCCIÓN: AUDITORÍA, LOGS Y COPIAS DE SEGURIDAD (BACKUPS)
   ========================================================================== */

// Cache en memoria para detalles de auditoría
window._auditRecordsCache = [];

/**
 * Carga y renderiza los registros de auditoría y trazabilidad con filtros activos.
 */
async function loadAuditoria() {
  const tbody = document.getElementById("auditoria-tbody");
  const countLabel = document.getElementById("auditoria-count-label");
  if (!tbody) return;

  tbody.innerHTML = `<tr><td colspan="7" class="u-text-align-center u-padding-2rem u-color-token-text-muted">Cargando eventos de auditoría...</td></tr>`;

  const search = document.getElementById("audit-search-input")?.value?.trim() || "";
  const accion = document.getElementById("audit-action-filter")?.value?.trim() || "";
  const recurso = document.getElementById("audit-resource-filter")?.value?.trim() || "";

  const queryParams = new URLSearchParams({ skip: "0", limit: "100" });
  if (search) queryParams.set("search", search);
  if (accion) queryParams.set("accion", accion);
  if (recurso) queryParams.set("recurso", recurso);

  try {
    const res = await fetch(`/api/v1/admin/auditoria?${queryParams.toString()}`, {
      headers: Auth.getHeaders()
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);

    const data = await res.json();
    window._auditRecordsCache = data.items || [];

    // Llenar selectores de filtro si están vacíos
    const actionSelect = document.getElementById("audit-action-filter");
    if (actionSelect && actionSelect.options.length <= 1 && data.acciones_disponibles) {
      data.acciones_disponibles.forEach(act => {
        const opt = document.createElement("option");
        opt.value = act;
        opt.textContent = act;
        actionSelect.appendChild(opt);
      });
      if (accion) actionSelect.value = accion;
    }

    const resSelect = document.getElementById("audit-resource-filter");
    if (resSelect && resSelect.options.length <= 1 && data.recursos_disponibles) {
      data.recursos_disponibles.forEach(rc => {
        const opt = document.createElement("option");
        opt.value = rc;
        opt.textContent = rc.toUpperCase();
        resSelect.appendChild(opt);
      });
      if (recurso) resSelect.value = recurso;
    }

    if (!data.items || data.items.length === 0) {
      tbody.innerHTML = `<tr><td colspan="7" class="u-text-align-center u-padding-2rem u-color-token-text-muted">No se encontraron eventos de auditoría con los filtros seleccionados.</td></tr>`;
      if (countLabel) countLabel.textContent = `Total coincidencias: 0`;
      return;
    }

    let rowsHtml = "";
    data.items.forEach(item => {
      const dateStr = item.fecha ? new Date(item.fecha).toLocaleString() : "N/D";
      const act = (item.accion || "").toUpperCase();
      let badgeClass = "audit-badge-info";
      if (act.includes("CREATE") || act.includes("SUCCESS") || act.includes("REGISTER")) badgeClass = "audit-badge-create";
      else if (act.includes("UPDATE") || act.includes("EDIT")) badgeClass = "audit-badge-update";
      else if (act.includes("DELETE") || act.includes("FAIL") || act.includes("CANCEL")) badgeClass = "audit-badge-delete";
      else if (act.includes("WARN") || act.includes("EXPENSE")) badgeClass = "audit-badge-warning";

      const hasDiff = item.datos_previos || item.datos_nuevos;
      const safeUser = escapeHtml(item.usuario || "sistema");
      const safeDetail = escapeHtml(item.detalle || "-");
      const safeResource = escapeHtml(item.recurso || "-");
      const safeIp = escapeHtml(item.ip_address || "local");

      rowsHtml += `
        <tr class="u-border-bottom-1px-solid-token-toon-border">
          <td class="u-padding-0-75rem u-font-size-0-8rem u-color-token-text-muted">${dateStr}</td>
          <td class="u-padding-0-75rem"><strong class="u-color-token-gold-accent">${safeUser}</strong></td>
          <td class="u-padding-0-75rem"><span class="audit-badge ${badgeClass}">${escapeHtml(act)}</span></td>
          <td class="u-padding-0-75rem u-font-size-0-8rem">${safeResource}</td>
          <td class="u-padding-0-75rem u-font-size-0-85rem">${safeDetail}</td>
          <td class="u-padding-0-75rem u-font-size-0-8rem u-color-token-text-dim">${safeIp}</td>
          <td class="u-padding-0-75rem">
            ${hasDiff ? `<button class="btn-gold u-font-size-0-75rem" data-admin-event="click" data-admin-action="viewAuditDetail" data-admin-args="[${Number(item.id)}]"><i data-lucide="search" aria-hidden="true"></i> Ver JSON</button>` : `<span class="u-color-token-text-dim u-font-size-0-75rem">-</span>`}
          </td>
        </tr>
      `;
    });

    tbody.innerHTML = rowsHtml;
    if (countLabel) countLabel.textContent = `Mostrando ${data.items.length} de ${data.total} eventos registrados`;
  } catch (err) {
    console.error("Error al cargar auditoría:", err);
    tbody.innerHTML = `<tr><td colspan="7" class="u-text-align-center u-padding-2rem u-color-token-neon-red">Error al cargar la auditoría del sistema.</td></tr>`;
  }
}

/**
 * Abre el modal con la inspección profunda de datos JSON previos y nuevos de un evento.
 */
function viewAuditDetail(auditId) {
  const item = (window._auditRecordsCache || []).find(r => r.id === auditId);
  if (!item) {
    showToast("No se encontraron los datos del evento", "error");
    return;
  }

  const titleElem = document.getElementById("audit-modal-title");
  const metaElem = document.getElementById("audit-modal-meta");
  const prevElem = document.getElementById("audit-modal-prev");
  const newElem = document.getElementById("audit-modal-new");

  if (titleElem) titleElem.textContent = `Evento de Auditoría #${item.id} — ${item.accion}`;
  if (metaElem) {
    const d = item.fecha ? new Date(item.fecha).toLocaleString() : "";
    metaElem.textContent = `Usuario: ${item.usuario} | Recurso: ${item.recurso || '-'} #${item.recurso_id || '-'} | IP: ${item.ip_address || '-'} | Fecha: ${d}`;
  }

  function formatJsonPayload(str) {
    if (!str) return "Sin datos registrados.";
    try {
      const parsed = JSON.parse(str);
      return JSON.stringify(parsed, null, 2);
    } catch (e) {
      return str;
    }
  }

  if (prevElem) prevElem.textContent = formatJsonPayload(item.datos_previos);
  if (newElem) newElem.textContent = formatJsonPayload(item.datos_nuevos);

  openModal("audit-detail-modal");
}

/**
 * Descarga los registros de auditoría en formato CSV para cumplimiento o respaldo legal.
 */
async function exportAuditoriaCSV() {
  try {
    showToast("Preparando exportación CSV...", "info");
    const res = await fetch("/api/v1/admin/auditoria/export?limit=2000", {
      headers: Auth.getHeaders()
    });
    if (!res.ok) throw new Error("No se pudo generar el archivo CSV.");

    const blob = await res.blob();
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `auditoria_donde_david_${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    window.URL.revokeObjectURL(url);
    showToast("Exportación CSV completada con éxito", "success");
  } catch (e) {
    console.error("Error al exportar CSV:", e);
    showToast("Error al exportar registros de auditoría", "error");
  }
}

/**
 * Carga y renderiza el visor de logs del servidor y las métricas KPI.
 */
async function loadLogs() {
  const terminal = document.getElementById("log-terminal-container");
  if (!terminal) return;

  const level = document.getElementById("log-level-filter")?.value || "ALL";
  const search = document.getElementById("log-search-input")?.value?.trim() || "";
  const limit = document.getElementById("log-limit-filter")?.value || "250";

  const queryParams = new URLSearchParams({
    level: level,
    limit: limit
  });
  if (search) queryParams.set("search", search);

  try {
    // 1. Obtener logs
    const resLogs = await fetch(`/api/v1/admin/logs?${queryParams.toString()}`, {
      headers: Auth.getHeaders()
    });
    if (!resLogs.ok) throw new Error(`HTTP ${resLogs.status}`);
    const logData = await resLogs.json();

    // 2. Obtener estadísticas de observabilidad
    const resStats = await fetch("/api/v1/admin/logs/stats", {
      headers: Auth.getHeaders()
    });
    if (resStats.ok) {
      const stats = await resStats.json();
      const elTotal = document.getElementById("log-stat-total");
      const elErrors = document.getElementById("log-stat-errors");
      const elWarns = document.getElementById("log-stat-warnings");
      const elRate = document.getElementById("log-stat-rate");

      if (elTotal) elTotal.textContent = stats.total_recent_events || 0;
      if (elErrors) elErrors.textContent = (stats.counts_by_level?.ERROR || 0) + (stats.counts_by_level?.CRITICAL || 0);
      if (elWarns) elWarns.textContent = stats.counts_by_level?.WARNING || 0;
      if (elRate) elRate.textContent = `${stats.error_rate_percentage || 0}%`;
    }

    // 3. Renderizar líneas terminal
    if (!logData.logs || logData.logs.length === 0) {
      terminal.innerHTML = `<div class="u-color-token-text-muted u-text-align-center u-padding-1rem">No hay registros que coincidan con los filtros seleccionados.</div>`;
      return;
    }

    let terminalHtml = "";
    logData.logs.forEach(entry => {
      let lvlClass = "log-lvl-info";
      if (entry.level === "WARNING") lvlClass = "log-lvl-warning";
      else if (entry.level === "ERROR") lvlClass = "log-lvl-error";
      else if (entry.level === "CRITICAL") lvlClass = "log-lvl-critical";

      const timeStr = entry.timestamp ? `<span class="log-timestamp">[${escapeHtml(entry.timestamp)}]</span> ` : "";
      const loggerStr = entry.logger ? `<span class="u-color-token-text-dim">(${escapeHtml(entry.logger)})</span> ` : "";

      terminalHtml += `
        <div class="log-line">
          ${timeStr}<span class="${lvlClass}">[${escapeHtml(entry.level)}]</span> ${loggerStr}${escapeHtml(entry.message || entry.raw)}
        </div>
      `;
    });

    terminal.innerHTML = terminalHtml;
  } catch (err) {
    console.error("Error al cargar logs del servidor:", err);
    terminal.innerHTML = `<div class="u-color-token-neon-red u-padding-1rem">Error al conectar con el servicio de observabilidad y logs.</div>`;
  }
}

/**
 * Controla el ciclo de refresco automático del visor de logs en vivo.
 */
function toggleLogAutoRefresh(enabled) {
  if (window._logAutoRefreshInterval) {
    clearInterval(window._logAutoRefreshInterval);
    window._logAutoRefreshInterval = null;
  }
  if (enabled) {
    window._logAutoRefreshInterval = setInterval(() => {
      loadLogs();
    }, 5000);
    showToast("Auto-refresco de logs activado (5s)", "info");
  } else {
    showToast("Auto-refresco pausado", "info");
  }
}

/**
 * Descarga el archivo de registro en bruto ('app' o 'error').
 */
async function downloadLogs(tipo) {
  try {
    showToast(`Descargando archivo de logs (${tipo})...`, "info");
    const res = await fetch(`/api/v1/admin/logs/download?tipo=${tipo}`, {
      headers: Auth.getHeaders()
    });
    if (!res.ok) throw new Error("No se pudo descargar el archivo de registro.");

    const blob = await res.blob();
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `donde_david_${tipo}_log_${new Date().toISOString().slice(0, 10)}.log`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    window.URL.revokeObjectURL(url);
    showToast("Descarga de log completada", "success");
  } catch (e) {
    console.error("Error al descargar log:", e);
    showToast("El archivo de log aún no contiene datos para descargar", "warning");
  }
}

/**
 * Solicita confirmación y limpia los archivos de registro activos.
 */
async function clearLogsPrompt() {
  if (!(await window.showConfirmModal({ title: "Reiniciar logs", message: " ¿Estás seguro de que deseas limpiar y reiniciar los archivos de log del servidor? Esta acción no se puede deshacer.", confirmLabel: "Reiniciar logs", danger: true }))) {
    return;
  }
  try {
    const res = await fetch("/api/v1/admin/logs/clear", {
      method: "DELETE",
      headers: Auth.getHeaders()
    });
    if (!res.ok) throw new Error("No se pudieron reiniciar los logs.");
    showToast("Logs del servidor reiniciados correctamente", "success");
    loadLogs();
  } catch (e) {
    showToast("Error al reiniciar los logs del servidor", "error");
  }
}

/**
 * Carga y renderiza el listado de copias de seguridad de la base de datos.
 */
async function loadBackups() {
  const tbody = document.getElementById("backups-tbody");
  const countLabel = document.getElementById("backup-total-count");
  const engineLabel = document.getElementById("backup-engine-label");
  if (!tbody) return;

  tbody.innerHTML = `<tr><td colspan="6" class="u-text-align-center u-padding-2rem u-color-token-text-muted">Cargando copias de seguridad...</td></tr>`;

  try {
    const res = await fetch("/api/v1/admin/backups", {
      headers: Auth.getHeaders()
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);

    const backups = await res.json();
    if (countLabel) countLabel.textContent = backups.length;

    if (backups.length > 0 && engineLabel && backups[0].engine) {
      engineLabel.textContent = backups[0].engine;
    }

    if (!backups || backups.length === 0) {
      tbody.innerHTML = `<tr><td colspan="6" class="u-text-align-center u-padding-2rem u-color-token-text-muted">No hay copias de seguridad almacenadas todavía. Haz clic en 'Generar Respaldo Ahora'.</td></tr>`;
      return;
    }

    let rowsHtml = "";
    backups.forEach(b => {
      const dateStr = b.created_at ? new Date(b.created_at).toLocaleString() : "N/D";
      const shaShort = b.sha256 ? `${b.sha256.substring(0, 12)}...` : "N/D";
      const safeDesc = escapeHtml(b.description || "Respaldo del sistema");

      rowsHtml += `
        <tr class="u-border-bottom-1px-solid-token-toon-border">
          <td class="u-padding-0-75rem">
            <strong class="u-color-token-gold-accent u-display-block">${escapeHtml(b.filename)}</strong>
            <small class="u-color-token-text-muted">${safeDesc}</small>
          </td>
          <td class="u-padding-0-75rem"><span class="audit-badge audit-badge-info">${escapeHtml(b.engine || 'DB')}</span></td>
          <td class="u-padding-0-75rem u-font-size-0-85rem u-color-token-text-muted">${dateStr}</td>
          <td class="u-padding-0-75rem"><strong class="u-color-token-cyan-accent">${escapeHtml(b.size_human || '')}</strong></td>
          <td class="u-padding-0-75rem u-font-size-0-8rem u-color-token-text-dim" title="${escapeHtml(b.sha256 || '')}">${shaShort}</td>
          <td class="u-padding-0-75rem">
            <div class="u-display-flex u-gap-0-5rem">
              <button type="button" class="btn-gold u-font-size-0-75rem" data-admin-event="click" data-admin-action="downloadBackup" data-admin-args="${escapeAdminHtml(JSON.stringify([String(b.filename)]))}"><i data-lucide="download" aria-hidden="true"></i> Descargar</button>
              <button type="button" class="btn-gold u-font-size-0-75rem u-background-rgba-255-188-13-0-1 u-color-token-color-yellow" data-admin-event="click" data-admin-action="promptRestoreBackup" data-admin-args="${escapeAdminHtml(JSON.stringify([String(b.filename)]))}"><i data-lucide="refresh-cw" aria-hidden="true"></i> Restaurar</button>
              <button type="button" class="btn-gold u-font-size-0-75rem u-background-rgba-239-68-68-0-2 u-color-token-neon-red u-border-1px-solid-token-neon-red" aria-label="Eliminar copia de seguridad" data-admin-event="click" data-admin-action="deleteBackup" data-admin-args="${escapeAdminHtml(JSON.stringify([String(b.filename)]))}"><i data-lucide="trash-2" aria-hidden="true"></i></button>
            </div>
          </td>
        </tr>
      `;
    });

    tbody.innerHTML = rowsHtml;
  } catch (err) {
    console.error("Error al cargar copias de seguridad:", err);
    tbody.innerHTML = `<tr><td colspan="6" class="u-text-align-center u-padding-2rem u-color-token-neon-red">Error al cargar las copias de seguridad.</td></tr>`;
  }
}

/**
 * Solicita una descripción opcional y genera un nuevo respaldo consistente en caliente.
 */
async function promptCreateBackup() {
  const desc = prompt("Ingresa un motivo o descripción para la copia de seguridad:", "Respaldo manual administrativo");
  if (desc === null) return;

  try {
    showToast("Generando copia de seguridad consistente...", "info");
    const res = await fetch("/api/v1/admin/backups/crear", {
      method: "POST",
      headers: { ...Auth.getHeaders(), "Content-Type": "application/json" },
      body: JSON.stringify({ descripcion: desc || "Respaldo manual" })
    });

    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.detail || "Error al crear el respaldo.");
    }

    const created = await res.json();
    showToast(`Respaldo creado con éxito: ${created.size_human}`, "success");
    loadBackups();
  } catch (e) {
    console.error("Error al generar copia de seguridad:", e);
    showToast(e.message || "Error al generar la copia de seguridad", "error");
  }
}

async function promptFormatDatabase() {
  const confirmed = await window.showConfirmModal({
    title: " Formatear registros de la BD",
    message: "Se eliminarán productos, categorías, promociones, mesas, pedidos, turnos, reseñas e imágenes almacenadas (se conservará únicamente tu usuario administrador activo y se generará un respaldo previo).",
    confirmLabel: "Continuar",
    danger: true
  });
  if (!confirmed) return;

  const phrase = prompt("Escribe exactamente FORMATEAR para confirmar el reinicio completo de registros:");
  if (phrase === null) return;
  if (phrase.trim().toUpperCase() !== "FORMATEAR") {
    showToast("Confirmación cancelada: debes escribir FORMATEAR.", "warning");
    return;
  }

  try {
    showToast("Formateando registros de la base de datos...", "info");
    const res = await fetch("/api/v1/admin/backups/formatear-bd", {
      method: "POST",
      headers: { ...Auth.getHeaders(), "Content-Type": "application/json" },
      body: JSON.stringify({ confirmacion: "FORMATEAR" })
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.detail || "No se pudo formatear la base de datos.");
    showToast("Base de datos formateada correctamente.", "success");
    await Promise.all([
      loadDashboardStats(),
      loadProducts(),
      loadCategories(),
      loadMesas(),
      loadInsumos(),
      loadPromosAdmin(),
      loadResenasAdmin(),
      loadPublicacionesAdmin(),
      loadBackups()
    ]);
  } catch (err) {
    showToast(err.message || "Error al formatear la base de datos.", "danger");
  }
}

/**
 * Descarga de manera autenticada el archivo de respaldo seleccionado.
 */
async function downloadBackup(filename) {
  try {
    showToast(`Descargando copia de seguridad '${filename}'...`, "info");
    const res = await fetch(`/api/v1/admin/backups/${encodeURIComponent(filename)}/descargar`, {
      headers: Auth.getHeaders()
    });
    if (!res.ok) throw new Error("No se pudo descargar el archivo de respaldo.");

    const blob = await res.blob();
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    window.URL.revokeObjectURL(url);
    showToast("Descarga de copia de seguridad completada", "success");
  } catch (e) {
    console.error("Error al descargar respaldo:", e);
    showToast("Error al descargar la copia de seguridad", "error");
  }
}

/**
 * Confirma y ejecuta la restauración segura de la base de datos desde un archivo.
 */
async function promptRestoreBackup(filename) {
  const confirmed = await window.showConfirmModal({
    title: "Restaurar base de datos",
    message: ` ATENCIÓN: ¿Estás seguro de restaurar la base de datos desde '${filename}'? Se creará un punto de control automático antes de aplicar.`,
    confirmLabel: "Restaurar",
    danger: true
  });
  if (!confirmed) return;

  try {
    showToast("Restaurando base de datos...", "warning");
    const res = await fetch(`/api/v1/admin/backups/${encodeURIComponent(filename)}/restaurar`, {
      method: "POST",
      headers: Auth.getHeaders()
    });

    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.detail || "Error durante la restauración.");
    }

    const result = await res.json();
    alert(` RESTAURACIÓN EXITOSA:\n\n${result.mensaje}\n\nPunto de seguridad previo guardado en: ${result.checkpoint_previo || 'Automático'}`);
    loadBackups();
  } catch (e) {
    console.error("Error al restaurar respaldo:", e);
    alert(` ERROR DE RESTAURACIÓN:\n\n${e.message || 'No se pudo completar la restauración de la base de datos.'}`);
  }
}

/**
 * Confirma y elimina una copia de seguridad específica.
 */
async function deleteBackup(filename) {
  if (!(await window.showConfirmModal({ title: "Eliminar respaldo", message: `¿Eliminar permanentemente la copia de seguridad '${filename}'?`, confirmLabel: "Eliminar", danger: true }))) {
    return;
  }
  try {
    const res = await fetch(`/api/v1/admin/backups/${encodeURIComponent(filename)}`, {
      method: "DELETE",
      headers: Auth.getHeaders()
    });
    if (!res.ok) throw new Error("No se pudo eliminar el archivo.");

    showToast("Copia de seguridad eliminada", "success");
    loadBackups();
  } catch (e) {
    console.error("Error al eliminar respaldo:", e);
    showToast("Error al eliminar la copia de seguridad", "error");
  }
}

/**
 * Utilidad segura para escapar texto HTML y evitar inyecciones XSS en el DOM.
 */
function escapeHtml(str) {
  if (str === null || str === undefined) return "";
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

/* ==================== RECETAS, COMPRAS, REPORTES & SLA ==================== */
async function openRecipeModal(prodId) {
  const product = adminProducts.find(p => Number(p.id) === Number(prodId));
  if (!product) return;
  editingRecipeProductId = Number(product.id);
  const titleEl = document.getElementById("recipe-product-name");
  if (titleEl) titleEl.textContent = product.nombre || "Producto";
  if (!adminInsumos.length) await loadInsumos();
  let rows = [];
  try {
    const res = await fetch(`/api/v1/admin/productos/${editingRecipeProductId}/receta`, { headers: Auth.getHeaders() });
    if (res.ok) rows = await res.json();
  } catch (e) {}
  const listEl = document.getElementById("recipe-rows-list");
  if (listEl) listEl.innerHTML = "";
  if (rows.length) {
    rows.forEach(r => addRecipeRowUI(r.insumo_id, r.cantidad_por_unidad));
  } else {
    addRecipeRowUI();
  }
  openModal("recipe-modal");
}

function addRecipeRowUI(selectedInsumoId = null, qtyValue = 0.2) {
  const listEl = document.getElementById("recipe-rows-list");
  if (!listEl) return;
  if (!adminInsumos.length) {
    listEl.innerHTML = `<p class="admin-extracted-fb726b7c">Primero registra al menos un insumo en la pestaña Insumos.</p>`;
    return;
  }
  const row = document.createElement("div");
  row.className = "recipe-editor-row admin-recipe-row";
  const options = adminInsumos.map(i => `<option value="${Number(i.id)}" ${Number(i.id) === Number(selectedInsumoId) ? "selected" : ""}>${escapeAdminHtml(i.nombre)} (${escapeAdminHtml(i.unidad_medida)})</option>`).join("");
  row.innerHTML = `
    <select class="form-control recipe-insumo-select admin-extracted-331e9253">${options}</select>
    <input type="number" step="0.01" min="0.01" class="form-control recipe-qty-input admin-extracted-7623f055" value="${Number(qtyValue) || 0.1}">
    <button type="button" class="btn btn-outline" aria-label="Eliminar ingrediente de la receta" data-admin-event="click" data-admin-action="removeAdminRecipeRow" data-admin-args="[&quot;__event__&quot;]">×</button>
  `;
  listEl.appendChild(row);
}

function removeAdminRecipeRow(event) {
  event.target.closest(".recipe-editor-row")?.remove();
}

async function submitProductRecipe() {
  if (!editingRecipeProductId) return;
  const rows = Array.from(document.querySelectorAll("#recipe-rows-list .recipe-editor-row"));
  const items = rows.map(row => ({
    insumo_id: Number(row.querySelector(".recipe-insumo-select")?.value),
    cantidad_por_unidad: Number(row.querySelector(".recipe-qty-input")?.value || 0)
  })).filter(it => it.insumo_id > 0 && it.cantidad_por_unidad > 0);
  try {
    const res = await fetch(`/api/v1/admin/productos/${editingRecipeProductId}/receta`, {
      method: "PUT",
      headers: Auth.getHeaders(),
      body: JSON.stringify({ items })
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.detail || "No se pudo guardar la receta.");
    showToast("Receta de insumos guardada correctamente.", "success");
    closeModal("recipe-modal");
  } catch (err) {
    showToast(err.message, "danger");
  }
}

function openCompraInventarioModal() {
  populateCompraTargetOptions();
  openModal("compra-inventario-modal");
}

function populateCompraTargetOptions() {
  const type = document.getElementById("compra-target-type")?.value || "insumo";
  const sel = document.getElementById("compra-target-id");
  if (!sel) return;
  if (type === "insumo") {
    sel.innerHTML = adminInsumos.map(i => `<option value="${Number(i.id)}">${escapeAdminHtml(i.nombre)} (Actual: ${i.stock_actual} ${escapeAdminHtml(i.unidad_medida)})</option>`).join("");
  } else {
    sel.innerHTML = adminProducts.map(p => `<option value="${Number(p.id)}">${escapeAdminHtml(p.nombre)} (Stock: ${Number(p.stock || 0)})</option>`).join("");
  }
}

async function submitCompraInventario() {
  const type = document.getElementById("compra-target-type")?.value || "insumo";
  const targetId = Number(document.getElementById("compra-target-id")?.value);
  const cantidad = Number(document.getElementById("compra-cantidad")?.value || 0);
  const costo = Number(document.getElementById("compra-costo")?.value || 0);
  const proveedor = document.getElementById("compra-proveedor")?.value.trim() || null;
  if (!targetId || cantidad <= 0) {
    showToast("Selecciona un ítem y una cantidad válida.", "warning");
    return;
  }
  const payload = {
    insumo_id: type === "insumo" ? targetId : null,
    producto_id: type === "producto" ? targetId : null,
    cantidad,
    costo_unitario: costo >= 0 ? costo : 0,
    proveedor
  };
  try {
    const res = await fetch("/api/v1/admin/inventario/compra", {
      method: "POST",
      headers: Auth.getHeaders(),
      body: JSON.stringify(payload)
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.detail || "No se pudo registrar la compra.");
    showToast(data.mensaje || "Compra registrada.", "success");
    closeModal("compra-inventario-modal");
    await Promise.all([loadInsumos(), loadProducts()]);
  } catch (err) {
    showToast(err.message, "danger");
  }
}

async function exportSalesReportCsv(formato = "excel") {
  try {
    const res = await fetch(`/api/v1/admin/reportes/exportar?formato=${encodeURIComponent(formato)}`, {
      headers: Auth.getHeaders()
    });
    if (!res.ok) throw new Error("No se pudo exportar el reporte.");
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "reporte_ventas_donde_david.csv";
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    showToast("Reporte descargado correctamente.", "success");
  } catch (err) {
    showToast(err.message, "danger");
  }
}

async function loadProfitabilityAndSlaReport() {
  const panel = document.getElementById("admin-profit-sla-panel");
  const slaPill = document.getElementById("admin-sla-summary-pill");
  const listEl = document.getElementById("admin-profitability-list");
  if (!panel || !listEl) return;
  panel.classList.remove("u-display-none");
  try {
    const [profRes, slaRes] = await Promise.all([
      fetch("/api/v1/admin/reportes/rentabilidad", { headers: Auth.getHeaders() }),
      fetch("/api/v1/admin/cocina/sla", { headers: Auth.getHeaders() })
    ]);
    const prof = profRes.ok ? await profRes.json() : null;
    const sla = slaRes.ok ? await slaRes.json() : null;
    if (slaPill && sla) {
      slaPill.textContent = ` Prom. Cocina: ${sla.tiempo_promedio_min} min · Atrasados >15m: ${sla.atrasados_mas_15_min}`;
    }
    if (prof) {
      const rowsHtml = (prof.productos || []).slice(0, 12).map(p => `
        <div class="admin-extracted-24740d34">
          <span><strong>${escapeAdminHtml(p.nombre)}</strong> (${p.unidades_vendidas} u.)</span>
          <span>Ingresos: <strong>$${Number(p.ingresos_usd).toFixed(2)}</strong> · Margen: <strong class="admin-extracted-612a49f5">$${Number(p.margen_usd).toFixed(2)} (${p.margen_pct}%)</strong></span>
        </div>
      `).join("");
      listEl.innerHTML = `
        <div class="admin-extracted-34f86b2d">
          Ingresos: <strong>$${Number(prof.total_ingresos_usd).toFixed(2)}</strong> · Costos: <strong>$${Number(prof.total_costos_usd).toFixed(2)}</strong> · Utilidad bruta: <strong class="admin-extracted-fc4b1bf1">$${Number(prof.utilidad_bruta_usd).toFixed(2)}</strong>
        </div>
        ${rowsHtml || `<p class="admin-extracted-fb726b7c">Sin ventas pagadas aún para calcular rentabilidad.</p>`}
      `;
    }
  } catch (err) {
    showToast("No se pudo cargar el reporte de rentabilidad.", "danger");
  }
}

function printAdminDashboardSummary() {
  if (!adminStats || typeof window.printThermalDocument !== "function") {
    window.print();
    return;
  }
  const html = `
    <div class="dd-thermal-row"><span>Ventas hoy:</span><strong>$${Number(adminStats.ventas_hoy || 0).toFixed(2)}</strong></div>
    <div class="dd-thermal-row"><span>Ventas semana:</span><strong>$${Number(adminStats.ventas_semana || 0).toFixed(2)}</strong></div>
    <div class="dd-thermal-row"><span>Ventas mes:</span><strong>$${Number(adminStats.ventas_mes || 0).toFixed(2)}</strong></div>
    <div class="dd-thermal-row"><span>Mesas ocupadas:</span><strong>${adminStats.mesas_ocupadas || 0}/${adminStats.total_mesas || 0}</strong></div>
    <div class="dd-thermal-row"><span>Stock crítico:</span><strong>${adminStats.stock_critico || 0} insumos</strong></div>
    <div class="dd-thermal-total"><span>Caja esperada:</span><span>$${Number(adminStats.monto_caja || 0).toFixed(2)}</span></div>
  `;
  window.printThermalDocument(html, "RESUMEN GERENCIAL / ADMIN");
}
