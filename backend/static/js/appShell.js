// appShell.js – Universal Header & System Component for "Donde David"
// Estética Cashea, adaptabilidad por rol/dispositivo y monitoreo en tiempo real

function getDeviceViewportClass(widthPx = (typeof window !== "undefined" ? window.innerWidth : 1280)) {
  if (widthPx < 640) return "mobile";
  if (widthPx < 1024) return "tablet";
  if (widthPx < 1366) return "laptop";
  if (widthPx < 1920) return "desktop";
  return "tv";
}

function applyResponsiveDeviceMode() {
  if (typeof document === "undefined" || typeof window === "undefined") return "desktop";
  const device = getDeviceViewportClass(window.innerWidth);
  const orientation = window.innerWidth >= window.innerHeight ? "landscape" : "portrait";
  const root = document.documentElement;
  if (root) {
    root.dataset.device = device;
    root.dataset.orientation = orientation;
  }
  return device;
}

if (typeof window !== "undefined") {
  window.DondeDavidViewport = {
    getDeviceType: getDeviceViewportClass,
    applyResponsiveDeviceMode
  };
  applyResponsiveDeviceMode();
  let _ddResizeTimer = null;
  window.addEventListener("resize", () => {
    clearTimeout(_ddResizeTimer);
    _ddResizeTimer = setTimeout(applyResponsiveDeviceMode, 80);
  });
  window.addEventListener("orientationchange", applyResponsiveDeviceMode);
}

function openModal(id) {
  if (id === "client-login-modal" && typeof window.openClientLoginModal === "function") {
    window.openClientLoginModal();
    return;
  }
  const el = document.getElementById(id);
  if (el) {
    el.hidden = false;
    el.classList.add("open");
  }
}

function closeModal(id, restoreFocus = true) {
  if (id === "client-login-modal" && typeof window.closeClientLoginModal === "function") {
    window.closeClientLoginModal(restoreFocus);
    return;
  }
  const el = document.getElementById(id);
  if (el) {
    el.classList.remove("open");
    el.hidden = true;
  }
}

function detectSystemRole() {
  const path = window.location.pathname.toLowerCase();
  if (path.includes("/gerencia/")) return "gerente";
  if (path.includes("/admin/")) return "admin";
  if (path.includes("/cocina/")) return "cocina";
  if (path.includes("/caja/")) return "caja";
  if (path.includes("/mesero/")) return "mesero";
  if (path.includes("/delivery/")) return "delivery";
  if (path.includes("/cliente/")) return "cliente";
  return "landing";
}

function renderLucideIcons(root = document) {
  if (window.lucide && typeof window.lucide.createIcons === "function") {
    window.lucide.createIcons({ root });
  }
}
window.renderAppIcons = renderLucideIcons;

function updateConnectionIndicators(state) {
  const states = {
    connecting: "CONECTANDO",
    connected: "EN VIVO",
    reconnecting: "REINTENTANDO",
    offline: "SIN CONEXIÓN",
    unauthorized: "SESIÓN VENCIDA",
    forbidden: "SIN ACCESO EN TIEMPO REAL",
    "auth-timeout": "TIEMPO DE AUTENTICACIÓN AGOTADO",
    unavailable: ""
  };
  const label = states[state] || states.unavailable;

  document.querySelectorAll("[data-connection-indicator]").forEach(indicator => {
    indicator.dataset.connectionState = state;
    indicator.hidden = state === "unavailable";
    indicator.setAttribute("aria-label", label ? `Conexión: ${label.toLowerCase()}` : "Conexión en tiempo real no disponible");
    const text = indicator.querySelector("[data-connection-label]");
    if (text) text.textContent = label;
  });
}

window.addEventListener("donde-david:connection-state", event => {
  updateConnectionIndicators(event.detail?.state);
});

function setLucideLabel(element, iconName, label) {
  const icon = document.createElement("i");
  icon.dataset.lucide = iconName;
  icon.setAttribute("aria-hidden", "true");
  element.replaceChildren(icon, document.createTextNode(` ${label}`));
  renderLucideIcons(element);
}

function handleUniversalHomeNavigation() {
  const role = detectSystemRole();
  const homeActions = {
    cliente: ["showScreen", "screen-home"],
    admin: ["switchTab", "dashboard"],
    caja: ["switchPosMainView", "pos"]
  };
  const action = homeActions[role];
  if (action && typeof window[action[0]] === "function") {
    window[action[0]](action[1]);
    return;
  }
  window.scrollTo({ top: 0, behavior: "smooth" });
}

function renderUniversalHeader() {
  const headerEl = document.getElementById("app-header");
  if (!headerEl) return;

  const role = detectSystemRole();

  // Etiquetas claras y cortas por rol
  const roleBadges = {
    landing: `<span class="universal-role-badge"><i data-lucide="utensils" aria-hidden="true"></i> FAST FOOD</span>`,
    cliente: `<button type="button" class="universal-role-badge cliente header-pill-btn" id="header-table-badge" data-shell-action="client-name" title="Ver mi perfil o iniciar sesión"><i data-lucide="user-round" aria-hidden="true"></i> Invitado</button>`,
    admin: `<span class="universal-role-badge admin"><i data-lucide="shield" aria-hidden="true"></i> ADMIN</span>`,
    gerente: `<span class="universal-role-badge admin"><i data-lucide="chart-bar" aria-hidden="true"></i> GERENCIA</span>`,
    cocina: `<span class="universal-role-badge cocina"><i data-lucide="chef-hat" aria-hidden="true"></i> COCINA</span>`,
    caja: `<span class="universal-role-badge caja"><i data-lucide="banknote" aria-hidden="true"></i> CAJA</span>`,
    mesero: `<span class="universal-role-badge mesero"><i data-lucide="contact" aria-hidden="true"></i> MESERO</span>`,
    delivery: `<span class="universal-role-badge delivery"><i data-lucide="bike" aria-hidden="true"></i> DELIVERY</span>`
  };
  const clientMesaCameraPill = role === "cliente"
    ? `<button type="button" class="universal-role-badge header-pill-btn header-mesa-camera-pill" id="header-client-mesa-camera-btn" data-shell-action="client-qr" title="Conectar mesa o abrir cámara QR"><i data-lucide="qr-code" aria-hidden="true"></i> QR</button>`
    : "";

  // Botón Menú solo para paneles operativos (Portada y App Cliente usan su propia navegación directa)
  const isPublicRole = ["landing", "cliente"].includes(role);
  const isAdminUser = typeof Auth !== "undefined" && typeof Auth.isAdmin === "function" && Auth.isAdmin();
  const showMenuBtn = !isPublicRole || isAdminUser;
  const menuButtonClass = role === "admin"
    ? "universal-mobile-hamburger-trigger admin-menu-toggle"
    : "universal-mobile-hamburger-trigger";
  const leftAction = showMenuBtn ? `
    <button class="${menuButtonClass}" type="button" aria-label="Abrir menú" aria-controls="${role === "admin" ? "admin-sidebar-drawer" : "universal-mobile-drawer"}" aria-expanded="false" data-shell-action="toggle-drawer">
      <i data-lucide="menu" aria-hidden="true"></i> <strong>MENÚ</strong>
    </button>
  ` : "";

  if (typeof document !== "undefined" && document.body) {
    document.body.classList.remove("light-theme");
  }
  try {
    if (typeof localStorage !== "undefined") localStorage.removeItem("app_theme");
  } catch {}

  headerEl.innerHTML = `
    <header class="universal-header${isPublicRole && !isAdminUser ? " is-public-header" : ""}">
      <div class="universal-header-inner">
        <div class="universal-header-brand-section">
          ${leftAction}
          <a href="#" class="universal-brand" aria-label="Donde David - Ir al inicio" data-shell-action="home">
            <img src="/static/img/logo.png" alt="Donde David">
          </a>
        </div>

        <div class="universal-header-status-section">
          ${roleBadges[role] || roleBadges.landing}
          <div class="bcv-rate-badge" title="Tasa Oficial en Bolívares">
            <i data-lucide="banknote" aria-hidden="true"></i> <span id="hdr-bcv-rate">No disponible</span>
          </div>
          ${clientMesaCameraPill}
          <div class="ws-pulse-indicator" data-connection-indicator data-connection-state="connecting" role="status" aria-live="polite" hidden>
            <span class="ws-pulse-dot"></span>
            <span class="universal-ws-label" data-connection-label></span>
          </div>
        </div>
      </div>
    </header>
  `;
  headerEl.querySelectorAll(".universal-brand-copy small, .universal-brand small").forEach(el => el.remove());
  renderLucideIcons(headerEl);
  refreshClientHeaderPills();
}

function handleClientNamePillClick() {
  const user = typeof Auth !== "undefined" && typeof Auth.getUser === "function" ? Auth.getUser() : null;
  if (user && typeof showScreen === "function") {
    showScreen("screen-perfil");
  } else if (typeof openModal === "function") {
    openModal("client-login-modal");
  }
}

function handleClientMesaCameraClick() {
  if (typeof openQrScannerModal === "function") {
    openQrScannerModal();
  }
}

function refreshClientHeaderPills() {
  if (detectSystemRole() !== "cliente") return;
  const user = typeof Auth !== "undefined" && typeof Auth.getUser === "function" ? Auth.getUser() : null;
  const nameBadge = document.getElementById("header-table-badge");
  if (nameBadge) {
    if (user && user.nombre) {
      const shortName = String(user.nombre).trim().split(/\s+/)[0];
      const pts = Number(user.puntos_fidelidad || 0);
      setLucideLabel(nameBadge, "user-round", shortName);
      nameBadge.title = `${user.nombre} · ${pts} pts (toca para abrir tu perfil)`;
    } else {
      setLucideLabel(nameBadge, "key-round", "Invitado");
      nameBadge.title = "Toca para iniciar sesión o registrarte";
    }
  }
  const mesaCamBtn = document.getElementById("header-client-mesa-camera-btn");
  if (mesaCamBtn) {
    let activeMesa = "";
    try {
      activeMesa = String(localStorage.getItem("dd-current-mesa") || "").trim();
    } catch {}
    if (/^[1-9]\d*$/.test(activeMesa)) {
      setLucideLabel(mesaCamBtn, "utensils", `Mesa #${activeMesa}`);
      mesaCamBtn.classList.add("is-mesa-connected");
      mesaCamBtn.title = `Conectado a Mesa #${activeMesa} (toca para cambiar QR)`;
    } else {
      setLucideLabel(mesaCamBtn, "qr-code", "Cámara QR");
      mesaCamBtn.classList.remove("is-mesa-connected");
      mesaCamBtn.title = "Escanear QR de mesa con la cámara";
    }
  }
}
if (typeof window !== "undefined") {
  window.refreshClientHeaderPills = refreshClientHeaderPills;
  window.handleClientNamePillClick = handleClientNamePillClick;
  window.handleClientMesaCameraClick = handleClientMesaCameraClick;
}

function cleanHeaderSubtitles() {
  document.querySelectorAll(".universal-brand-copy small, .universal-brand small, .universal-header small, #header-restaurant-name + small, #app-header small").forEach(el => el.remove());
}
if (typeof document !== "undefined") {
  cleanHeaderSubtitles();
  document.addEventListener("DOMContentLoaded", cleanHeaderSubtitles);
  window.addEventListener("load", cleanHeaderSubtitles);
}

let sharedPublicRestaurantConfigRequest = null;

function loadSharedPublicRestaurantConfig() {
  if (!sharedPublicRestaurantConfigRequest) {
    sharedPublicRestaurantConfigRequest = fetch("/api/v1/cliente/configuraciones-publicas")
      .then(res => {
        if (!res.ok) throw new Error("No se pudo cargar la configuración pública del restaurante.");
        return res.json();
      })
      .finally(() => {
        sharedPublicRestaurantConfigRequest = null;
      });
  }
  return sharedPublicRestaurantConfigRequest;
}

window.loadSharedPublicRestaurantConfig = loadSharedPublicRestaurantConfig;

async function updateHeaderBcvRate() {
  const el = document.getElementById("hdr-bcv-rate");
  try {
    const cfg = await loadSharedPublicRestaurantConfig();
    const brandName = String(cfg.nombre_restaurante || "DONDE DAVID | FAST FOOD").trim();
    const brandEl = document.getElementById("header-restaurant-name");
    if (brandEl) brandEl.textContent = brandName;
    const brandLink = document.querySelector(".universal-brand");
    if (brandLink) brandLink.setAttribute("aria-label", `${brandName}. Recargar página`);
    if (detectSystemRole() === "landing") {
      document.title = brandName;
      const ogTitle = document.querySelector('meta[property="og:title"]');
      if (ogTitle) ogTitle.setAttribute("content", brandName);
    }
    const rateCurrency = cfg.moneda_referencia_tasa === "EUR" ? "EUR" : "USD";
    const rateValue = Number(rateCurrency === "EUR" ? cfg.tasa_cambio_eur : cfg.tasa_cambio_bs);
    const usdRate = Number(cfg.tasa_cambio_bs);
    if (typeof tasaCambioBs !== "undefined") {
      tasaCambioBs = Number.isFinite(usdRate) && usdRate > 0 ? usdRate : null;
    }
    const rateBadge = document.querySelector(".bcv-rate-badge");
    if (rateBadge) {
      rateBadge.title = `Tasa oficial en bolívares por ${rateCurrency === "EUR" ? "euro" : "dólar"}`;
      rateBadge.setAttribute("aria-label", rateBadge.title);
    }
    if (Number.isFinite(rateValue) && rateValue > 0) {
      if (el) el.innerText = `Bs. ${rateValue.toFixed(2)}/${rateCurrency === "EUR" ? "€" : "$"}`;
    } else if (el) {
      el.innerText = "No disponible";
    }
  } catch (err) {
    console.error(err);
    if (el) el.innerText = "No disponible";
  }
}

document.addEventListener("DOMContentLoaded", () => {
  renderUniversalHeader();
  createGlobalLoaderDOM();
  renderLucideIcons(document.body);
  updateHeaderBcvRate();

  if (typeof WSClient !== "undefined") {
    try {
      new WSClient((event, data) => {
        if (event === "CONFIGURACION_ACTUALIZADA" || event === "TURNO_ACTUALIZADO" || event === "TASA_ACTUALIZADA") {
          updateHeaderBcvRate();
        }
        if (event === "TASA_ACTUALIZADA") {
          const staffRoles = new Set(["admin", "supervisor", "gerente", "caja", "cocina", "mesero", "repartidor", "delivery"]);
          const pageRole = detectSystemRole();
          const userRole = typeof Auth !== "undefined" && Auth?.getUser?.()?.rol ? String(Auth.getUser().rol).toLowerCase() : "";
          if (staffRoles.has(pageRole) || staffRoles.has(userRole)) {
            const msg = data?.mensaje || "Se actualizaron las tasas de cambio (USD / EUR / Divisas).";
            if (typeof notifyHighPriority === "function") {
              notifyHighPriority({
                area: "EQUIPO DONDE DAVID",
                title: "Tasa de cambio actualizada",
                message: msg,
                level: "high",
                tag: "tasa-cambio-update",
              });
            } else if (typeof showToast === "function") {
              showToast(msg, "info");
            }
          }
        }
      });
    } catch(e){}
  }
});

// ==================== UNIVERSAL LOADER SYSTEM API ====================
let _ddInitialBooting = true;
let _ddActiveFetchCount = 0;
let _ddActiveMutationCount = 0;
let _ddMutationLoaderTimer = null;
let _ddBootSettleTimer = null;

function ensureTopLoadingBar() {
  if (typeof document === "undefined" || !document.body) return null;
  let bar = document.getElementById("dd-top-loading-bar");
  if (!bar) {
    bar = document.createElement("div");
    bar.id = "dd-top-loading-bar";
    bar.className = "dd-top-loading-bar";
    bar.setAttribute("aria-hidden", "true");
    document.body.appendChild(bar);
  }
  return bar;
}

function _syncTopLoadingBar() {
  const bar = ensureTopLoadingBar();
  if (!bar) return;
  bar.classList.toggle("active", _ddActiveFetchCount > 0 || _ddInitialBooting);
}

function createGlobalLoaderDOM() {
  if (typeof document === "undefined" || !document.body) return;
  if (document.getElementById("global-loader-backdrop")) return;

  const backdrop = document.createElement("div");
  backdrop.id = "global-loader-backdrop";
  backdrop.className = "global-loader-backdrop";
  backdrop.hidden = true;
  backdrop.setAttribute("role", "status");
  backdrop.setAttribute("aria-live", "polite");
  backdrop.innerHTML = `
    <div class="global-loader-spinner-box">
      <div class="global-loader-logo-wrap">
        <div class="spinner-ring-neon"></div>
        <img src="/static/images/logo-donde.png" alt="Donde David" class="global-loader-logo-img">
      </div>
      <div class="global-loader-body">
        <div class="global-loader-text" id="global-loader-msg">CARGANDO ...</div>
        <div class="global-loader-subtext" id="global-loader-submsg">
          <span class="global-loader-brand">Donde David</span> • Dame un momento que Cargo
        </div>
        <div class="global-loader-progress-track">
          <div class="global-loader-progress-fill"></div>
        </div>
      </div>
    </div>
  `;
  document.body.appendChild(backdrop);
}

function showGlobalLoader(message = "PROCESANDO SOLICITUD...", subtitle = "ESTADO DE OPERACIÓN EN CURSO") {
  createGlobalLoaderDOM();
  const el = document.getElementById("global-loader-backdrop");
  const msgEl = document.getElementById("global-loader-msg");
  const subEl = document.getElementById("global-loader-submsg");
  if (msgEl) msgEl.textContent = message;
  if (subEl) {
    subEl.innerHTML = `<span class="global-loader-brand">Donde David</span> • ${String(subtitle || "").replace(/</g, "&lt;")}`;
  }
  if (el) {
    el.hidden = false;
    el.classList.add("open");
  }
}

function hideGlobalLoader(force = false) {
  if (!force && (_ddInitialBooting || _ddActiveMutationCount > 0)) return;
  const el = document.getElementById("global-loader-backdrop");
  if (el) {
    el.classList.remove("open");
    el.hidden = true;
  }
}

window.showGlobalLoader = showGlobalLoader;
window.hideGlobalLoader = hideGlobalLoader;
window.setButtonLoading = function setButtonLoading(btn, isLoading, loadingText = "Cargando...") {
  if (!btn) return;
  if (isLoading) {
    if (!btn.dataset.ddOriginalHtml) btn.dataset.ddOriginalHtml = btn.innerHTML;
    btn.disabled = true;
    btn.innerHTML = `<span class="dd-btn-spinner" aria-hidden="true"></span>${String(loadingText).replace(/</g, "&lt;")}`;
  } else {
    btn.disabled = false;
    if (btn.dataset.ddOriginalHtml) {
      btn.innerHTML = btn.dataset.ddOriginalHtml;
      delete btn.dataset.ddOriginalHtml;
    }
  }
};

function _resolveLoadingMessage(url, method) {
  const lower = String(url || "").toLowerCase();
  if (lower.includes("/pago-movil/captura")) return ["EXTRAYENDO DATOS OCR...", "ANALIZANDO COMPROBANTE"];
  if (lower.includes("/confirmar-pago") || lower.includes("/cobrar") || lower.includes("-turno")) {
    return ["PROCESANDO EN CAJA...", "VALIDANDO TRANSACCIÓN"];
  }
  if (lower.includes("/pedidos")) return ["PROCESANDO PEDIDO...", "SINCRONIZANDO COCINA Y CAJA"];
  if (lower.includes("/auth/login") || lower.includes("/registro")) return ["INICIANDO SESIÓN...", "VERIFICANDO CREDENCIALES"];
  if (lower.includes("/upload")) return ["SUBIENDO ARCHIVO...", "ALMACENANDO EN SERVIDOR"];
  if (lower.includes("/backups")) return ["PROCESANDO RESPALDO...", "BASE DE DATOS SEGURA"];
  if (method === "DELETE") return ["ELIMINANDO REGISTRO...", "ACTUALIZANDO SISTEMA"];
  return ["GUARDANDO CAMBIOS...", "OPERACIÓN EN VIVO"];
}

(function initPageReloadLoader() {
  if (typeof document === "undefined") return;

  function startBootLoader() {
    if (!document.body) return;
    ensureTopLoadingBar();
    showGlobalLoader("CARGANDO DONDE DAVID...", "PREPARANDO INTERFAZ Y DATOS");
    _syncTopLoadingBar();
  }

  function tryFinishBootLoader() {
    if (!_ddInitialBooting) return;
    if (_ddBootSettleTimer) clearTimeout(_ddBootSettleTimer);
    _ddBootSettleTimer = setTimeout(() => {
      if (_ddActiveFetchCount === 0 || document.readyState === "complete") {
        _ddInitialBooting = false;
        _syncTopLoadingBar();
        hideGlobalLoader();
      }
    }, 180);
  }

  if (document.body) startBootLoader();
  document.addEventListener("DOMContentLoaded", () => {
    startBootLoader();
    tryFinishBootLoader();
  });
  window.addEventListener("load", tryFinishBootLoader);
  // Límite de seguridad para que nunca quede bloqueado ante redes lentas
  setTimeout(() => {
    _ddInitialBooting = false;
    _syncTopLoadingBar();
    hideGlobalLoader(true);
  }, 2400);

  // Mostrar loading al navegar entre módulos por enlaces internos
  document.addEventListener("click", evt => {
    const link = evt.target?.closest?.("a[href]");
    if (!link) return;
    const href = link.getAttribute("href") || "";
    if (!href || href.startsWith("#") || href.startsWith("javascript:") || link.hasAttribute("download") || link.target === "_blank") {
      return;
    }
    if (evt.metaKey || evt.ctrlKey || evt.shiftKey || evt.altKey) return;
    if (href.startsWith("/") || href.startsWith(window.location.origin)) {
      _ddInitialBooting = true;
      showGlobalLoader("CARGANDO PANTALLA...", "CAMBIANDO DE MÓDULO");
      setTimeout(() => {
        _ddInitialBooting = false;
        hideGlobalLoader(true);
      }, 3000);
    }
  });
})();



// ==================== UNIVERSAL MOBILE DRAWER SYSTEM ====================
function createUniversalMobileDrawerDOM() {
  if (document.getElementById("universal-mobile-drawer")) return;

  const role = detectSystemRole();
  if (role === "admin") return;

  let roleItems = "";
  if (role === "caja") {
    roleItems = `
      <button type="button" class="drawer-nav-item" data-shell-close="true" data-shell-call="switchTab" data-shell-args='["pos"]'><i data-lucide="monitor" aria-hidden="true"></i> Caja Rápida</button>
      <button type="button" class="drawer-nav-item" data-shell-close="true" data-shell-call="switchTab" data-shell-args='["pendientes"]'><i data-lucide="receipt" aria-hidden="true"></i> Por Cobrar</button>
      <button type="button" class="drawer-nav-item" data-shell-close="true" data-shell-call="switchTab" data-shell-args='["pagos"]'><i data-lucide="smartphone" aria-hidden="true"></i> Pagos Móviles</button>
      <button type="button" class="drawer-nav-item" data-shell-close="true" data-shell-call="switchTab" data-shell-args='["postres"]'><i data-lucide="cake-slice" aria-hidden="true"></i> Postres</button>
      <button type="button" class="drawer-nav-item" data-shell-close="true" data-shell-call="switchTab" data-shell-args='["retiros"]'><i data-lucide="package" aria-hidden="true"></i> Retiros</button>
      <button type="button" class="drawer-nav-item" data-shell-close="true" data-shell-call="switchTab" data-shell-args='["deliverys"]'><i data-lucide="bike" aria-hidden="true"></i> Deliverys</button>
      <button type="button" class="drawer-nav-item" data-shell-close="true" data-shell-call="switchTab" data-shell-args='["facturas"]'><i data-lucide="file-text" aria-hidden="true"></i> Facturas</button>
      <button type="button" class="drawer-nav-item" data-shell-close="true" data-shell-call="openModal" data-shell-args='["open-shift-modal"]'><i data-lucide="circle-play" aria-hidden="true"></i> Abrir / Cerrar Turno</button>
    `;
  } else if (role === "cliente") {
    roleItems = `
      <button type="button" class="drawer-nav-item" data-shell-close="true" data-shell-call="showScreen" data-shell-args='["screen-home"]'><i data-lucide="house" aria-hidden="true"></i> Inicio y Menú</button>
      <button type="button" class="drawer-nav-item" data-shell-close="true" data-shell-call="showScreen" data-shell-args='["screen-carrito"]'><i data-lucide="shopping-cart" aria-hidden="true"></i> Mi Carrito</button>
      <button type="button" class="drawer-nav-item" data-shell-close="true" data-shell-call="showScreen" data-shell-args='["screen-historial"]'><i data-lucide="clipboard-list" aria-hidden="true"></i> Mis Pedidos</button>
      <button type="button" class="drawer-nav-item" data-shell-close="true" data-shell-call="showScreen" data-shell-args='["screen-tracking"]'><i data-lucide="map-pin" aria-hidden="true"></i> Seguimiento</button>
      <button type="button" class="drawer-nav-item" data-shell-close="true" data-shell-call="showScreen" data-shell-args='["screen-perfil"]'><i data-lucide="user-round" aria-hidden="true"></i> Mi Cuenta y Puntos</button>
      <button type="button" class="drawer-nav-item" data-shell-close="true" data-shell-call="openModal" data-shell-args='["service-rating-modal"]'><i data-lucide="star" aria-hidden="true"></i> Calificar Servicio</button>
    `;
  } else if (role === "cocina") {
    roleItems = `
      <button type="button" class="drawer-nav-item" data-shell-close="true" data-shell-call="loadCocinaComandas"><i data-lucide="refresh-cw" aria-hidden="true"></i> Actualizar Comandas</button>
      <button type="button" class="drawer-nav-item" data-shell-close="true" data-shell-call="setKDSGridScale" data-shell-args='["scale-sm"]'><i data-lucide="zoom-in" aria-hidden="true"></i> Escala 80%</button>
      <button type="button" class="drawer-nav-item" data-shell-close="true" data-shell-call="setKDSGridScale" data-shell-args='["scale-md"]'><i data-lucide="ruler" aria-hidden="true"></i> Escala 100%</button>
      <button type="button" class="drawer-nav-item" data-shell-close="true" data-shell-call="setKDSGridScale" data-shell-args='["scale-lg"]'><i data-lucide="maximize" aria-hidden="true"></i> Escala 120%</button>
      <button type="button" class="drawer-nav-item" data-shell-close="true" data-shell-call="openModal" data-shell-args='["cocina-guide-modal"]'><i data-lucide="book-open" aria-hidden="true"></i> Guía de Cocina</button>
    `;
  } else if (role === "mesero") {
    roleItems = `
      <button type="button" class="drawer-nav-item" data-shell-close="true" data-shell-call="loadMeseroData"><i data-lucide="refresh-cw" aria-hidden="true"></i> Actualizar Salón</button>
      <button type="button" class="drawer-nav-item" data-shell-close="true" data-shell-call="openModal" data-shell-args='["mesero-guide-modal"]'><i data-lucide="book-open" aria-hidden="true"></i> Guía de Meseros</button>
    `;
  } else if (role === "delivery") {
    roleItems = `
      <button type="button" class="drawer-nav-item" data-shell-close="true" data-shell-call="loadCourierOrders"><i data-lucide="refresh-cw" aria-hidden="true"></i> Actualizar Entregas</button>
    `;
  } else if (role === "gerente") {
    roleItems = `
      <button type="button" class="drawer-nav-item" data-shell-close="true" data-shell-call="loadManagerDashboard"><i data-lucide="chart-bar" aria-hidden="true"></i> Actualizar Indicadores</button>
    `;
  } else {
    roleItems = `
      <a class="drawer-nav-item" href="/static/cliente/app.html"><i data-lucide="utensils" aria-hidden="true"></i> Ver Menú y Pedir</a>
      <a class="drawer-nav-item" href="/static/cliente/app.html?qr=1"><i data-lucide="qr-code" aria-hidden="true"></i> Escanear QR en Mesa</a>
      <a class="drawer-nav-item" href="/static/cliente/app.html?login=1"><i data-lucide="user-round" aria-hidden="true"></i> Mi Cuenta de Cliente</a>
    `;
  }

  const backdrop = document.createElement("div");
  backdrop.id = "universal-mobile-overlay";
  backdrop.className = "universal-mobile-drawer-overlay";
  backdrop.addEventListener("click", closeUniversalMobileDrawer);

  const drawer = document.createElement("div");
  drawer.id = "universal-mobile-drawer";
  drawer.className = "universal-mobile-drawer-card";
  drawer.innerHTML = `
    <div class="universal-mobile-drawer-header">
      <div class="universal-mobile-drawer-brand">
        <a href="#" aria-label="Ir al inicio" data-shell-action="home">
          <img src="/static/img/logo.png" alt="Donde David" class="universal-mobile-drawer-logo">
        </a>
        <span class="universal-mobile-drawer-title">MENÚ</span>
      </div>
      <button type="button" class="universal-mobile-drawer-close" data-shell-action="close-drawer" aria-label="Cerrar menú"><i data-lucide="x" aria-hidden="true"></i></button>
    </div>

    <div class="universal-mobile-drawer-content">
      <div class="universal-mobile-drawer-section-title">OPCIONES DEL MÓDULO</div>
      ${roleItems}
      ${(typeof Auth !== "undefined" && typeof Auth.isAdmin === "function" && Auth.isAdmin()) ? `
        <div class="universal-mobile-drawer-admin-title">PANTALLAS DEL SISTEMA (ADMIN)</div>
        <a class="drawer-nav-item" href="/static/admin/index.html"><i data-lucide="settings" aria-hidden="true"></i> Panel Administrador</a>
        <a class="drawer-nav-item" href="/static/caja/panel.html"><i data-lucide="banknote" aria-hidden="true"></i> Caja POS / Cobro</a>
        <a class="drawer-nav-item" href="/static/cocina/monitor.html"><i data-lucide="chef-hat" aria-hidden="true"></i> Monitor KDS Cocina</a>
        <a class="drawer-nav-item" href="/static/mesero/panel.html"><i data-lucide="contact" aria-hidden="true"></i> Meseros & Salón</a>
        <a class="drawer-nav-item" href="/static/delivery/panel.html"><i data-lucide="bike" aria-hidden="true"></i> Despacho Delivery</a>
        <a class="drawer-nav-item" href="/static/gerencia/panel.html"><i data-lucide="chart-bar" aria-hidden="true"></i> Panel de Gerencia</a>
      ` : ''}
    </div>

    ${(typeof Auth !== "undefined" && Auth.getToken && Auth.getToken()) ? `
    <div class="universal-mobile-drawer-footer">
      <button type="button" class="drawer-nav-item universal-mobile-drawer-logout" data-shell-action="logout"><i data-lucide="log-out" aria-hidden="true"></i> Cerrar Sesión / Salir</button>
    </div>` : ""}
  `;

  document.body.appendChild(backdrop);
  document.body.appendChild(drawer);
  renderLucideIcons(drawer);
}

function toggleUniversalMobileDrawer() {
  createUniversalMobileDrawerDOM();
  const overlay = document.getElementById("universal-mobile-overlay");
  const drawer = document.getElementById("universal-mobile-drawer");
  if (overlay && drawer) {
    overlay.classList.toggle("open");
    drawer.classList.toggle("open");
    const trigger = document.querySelector('[data-shell-action="toggle-drawer"]');
    if (trigger) trigger.setAttribute("aria-expanded", String(drawer.classList.contains("open")));
  }
}

function closeUniversalMobileDrawer() {
  const overlay = document.getElementById("universal-mobile-overlay");
  const drawer = document.getElementById("universal-mobile-drawer");
  if (overlay) overlay.classList.remove("open");
  if (drawer) drawer.classList.remove("open");
  const trigger = document.querySelector('[data-shell-action="toggle-drawer"]');
  if (trigger) trigger.setAttribute("aria-expanded", "false");
}

document.addEventListener("keydown", event => {
  if (event.key === "Escape") closeUniversalMobileDrawer();
});

document.addEventListener("click", event => {
  const trigger = event.target?.closest?.("[data-shell-action], [data-shell-call]");
  if (!trigger) return;

  const action = trigger.dataset.shellAction;
  if (action) {
    if (action === "toggle-drawer") {
      if (detectSystemRole() === "admin" && typeof window.toggleAdminDrawer === "function") {
        window.toggleAdminDrawer();
      } else {
        toggleUniversalMobileDrawer();
      }
      return;
    }
    if (action === "home") {
      event.preventDefault();
      closeUniversalMobileDrawer();
      handleUniversalHomeNavigation();
      return;
    }
    if (action === "client-name") {
      handleClientNamePillClick();
      return;
    }
    if (action === "client-qr") {
      handleClientMesaCameraClick();
      return;
    }
    if (action === "close-drawer") {
      closeUniversalMobileDrawer();
      return;
    }
    if (action === "logout") {
      closeUniversalMobileDrawer();
      if (typeof Auth !== "undefined" && typeof Auth.logout === "function") {
        Auth.logout();
      } else {
        window.location.href = "/login";
      }
      return;
    }
    if (action === "close-admin-screens") {
      closeAdminScreensModal();
      return;
    }
  }

  const methodName = trigger.dataset.shellCall;
  const allowedMethods = new Set([
    "switchTab",
    "showScreen",
    "switchPosMainView",
    "openModal",
    "loadCocinaComandas",
    "setKDSGridScale",
    "loadMeseroData",
    "loadCourierOrders",
    "loadManagerDashboard"
  ]);
  if (!methodName || !allowedMethods.has(methodName) || typeof window[methodName] !== "function") return;

  let args = [];
  if (trigger.dataset.shellArgs) {
    try {
      args = JSON.parse(trigger.dataset.shellArgs);
    } catch (error) {
      console.error("Argumentos de navegación inválidos:", error);
      return;
    }
    if (!Array.isArray(args)) {
      console.error("Los argumentos de navegación deben ser una lista.");
      return;
    }
  }

  if (trigger.dataset.shellClose === "true") closeUniversalMobileDrawer();
  window[methodName](...args);
});

function openAdminScreensModal() {
  let modal = document.getElementById("admin-screens-modal");
  if (!modal) {
    modal = document.createElement("div");
    modal.id = "admin-screens-modal";
    modal.className = "product-modal-backdrop";
    modal.hidden = true;
    modal.addEventListener("click", event => {
      if (event.target === modal) closeAdminScreensModal();
    });
    modal.innerHTML = `
      <div class="product-modal-card admin-screens-card">
        <div class="admin-screens-header">
          <h3 class="admin-screens-title">
            <i data-lucide="monitor" aria-hidden="true"></i> PANTALLAS DEL SISTEMA
          </h3>
          <button type="button" class="modal-close-btn" data-shell-action="close-admin-screens" aria-label="Cerrar modal"><i data-lucide="x" aria-hidden="true"></i></button>
        </div>
        <p class="admin-screens-desc">
          Acceso rápido del Administrador a todos los paneles y pantallas del restaurante:
        </p>
        <div class="admin-screens-grid">
          <a href="/static/admin/index.html" class="admin-screens-link">
            <i data-lucide="settings" aria-hidden="true"></i> <span>Administración</span>
          </a>
          <a href="/static/caja/panel.html" class="admin-screens-link">
            <i data-lucide="banknote" aria-hidden="true"></i> <span>Caja POS Touch</span>
          </a>
          <a href="/static/cocina/monitor.html" class="admin-screens-link">
            <i data-lucide="chef-hat" aria-hidden="true"></i> <span>Monitor Cocina KDS</span>
          </a>
          <a href="/static/mesero/panel.html" class="admin-screens-link">
            <i data-lucide="contact" aria-hidden="true"></i> <span>Meseros & Salón</span>
          </a>
          <a href="/static/delivery/panel.html" class="admin-screens-link">
            <i data-lucide="bike" aria-hidden="true"></i> <span>Despacho Delivery</span>
          </a>
          <a href="/static/gerencia/panel.html" class="admin-screens-link">
            <i data-lucide="chart-bar" aria-hidden="true"></i> <span>Panel de Gerencia</span>
          </a>
          <a href="/static/cliente/app.html" class="admin-screens-link">
            <i data-lucide="smartphone" aria-hidden="true"></i> <span>Menú Clientes (PWA)</span>
          </a>
          <a href="/static/index.html" class="admin-screens-link">
            <i data-lucide="globe" aria-hidden="true"></i> <span>Portada Web Oficial</span>
          </a>
        </div>
      </div>
    `;
    document.body.appendChild(modal);
  }
  modal.hidden = false;
  modal.classList.add("open");
  renderLucideIcons(modal);
}

function closeAdminScreensModal() {
  const modal = document.getElementById("admin-screens-modal");
  if (modal) {
    modal.classList.remove("open");
    modal.hidden = true;
  }
}

window.showConfirmModal = function showConfirmModal({
  title = "Confirmar acción",
  message = "¿Estás seguro de continuar?",
  confirmLabel = "Confirmar",
  cancelLabel = "Cancelar",
  danger = false
} = {}) {
  return new Promise(resolve => {
    const backdrop = document.createElement("div");
    backdrop.className = "dd-confirm-backdrop";
    backdrop.setAttribute("role", "dialog");
    backdrop.setAttribute("aria-modal", "true");
    const safeTitle = String(title).replace(/[&<>"']/g, m => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;", "'": "&#39;" }[m]));
    const safeMsg = String(message).replace(/[&<>"']/g, m => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;", "'": "&#39;" }[m]));
    backdrop.innerHTML = `
      <div class="dd-confirm-card">
        <h4 class="dd-confirm-title">${safeTitle}</h4>
        <p class="dd-confirm-msg">${safeMsg}</p>
        <div class="dd-confirm-actions">
          <button type="button" class="btn btn-outline" id="dd-confirm-cancel">${cancelLabel}</button>
          <button type="button" class="${danger ? "btn-gold" : "btn btn-cta"}" id="dd-confirm-ok">${confirmLabel}</button>
        </div>
      </div>
    `;
    const cleanup = answer => {
      document.removeEventListener("keydown", onKey);
      backdrop.remove();
      resolve(answer);
    };
    const onKey = evt => {
      if (evt.key === "Escape") cleanup(false);
    };
    document.addEventListener("keydown", onKey);
    document.body.appendChild(backdrop);
    backdrop.querySelector("#dd-confirm-cancel")?.addEventListener("click", () => cleanup(false));
    backdrop.querySelector("#dd-confirm-ok")?.addEventListener("click", () => cleanup(true));
  });
};

window.printThermalDocument = function printThermalDocument(innerHtml, title = "Donde David", printClass = "") {
  let root = document.getElementById("dd-print-root");
  if (!root) {
    root = document.createElement("div");
    root.id = "dd-print-root";
    document.body.appendChild(root);
  }
  root.className = `dd-print-only${printClass ? ` ${printClass}` : ""}`;
  root.innerHTML = `<div class="dd-thermal-head"><strong>DONDE DAVID</strong><br><small>${String(title).replace(/</g, "&lt;")}</small></div>${innerHtml}`;
  window.print();
};

// Fetch Interceptor con barra superior continua y overlay inteligente con conteo de peticiones
if (typeof window !== "undefined" && window.fetch) {
  const originalFetch = window.fetch;
  window.fetch = async function (...args) {
    const url = args[0] ? args[0].toString() : "";
    const options = args[1] || {};
    const method = (options.method || "GET").toUpperCase();
    const isSilent = url.includes("/health") || url.includes("/websocket");
    const isMutation = method !== "GET" && !isSilent;

    if (!isSilent) {
      _ddActiveFetchCount += 1;
      _syncTopLoadingBar();
    }

    if (isMutation) {
      _ddActiveMutationCount += 1;
      const [msg, sub] = _resolveLoadingMessage(url, method);
      if (!_ddMutationLoaderTimer) {
        _ddMutationLoaderTimer = setTimeout(() => {
          _ddMutationLoaderTimer = null;
          if (_ddActiveMutationCount > 0) {
            showGlobalLoader(msg, sub);
          }
        }, 120);
      }
    }

    try {
      const response = await originalFetch.apply(this, args);
      return response;
    } finally {
      if (!isSilent) {
        _ddActiveFetchCount = Math.max(0, _ddActiveFetchCount - 1);
        _syncTopLoadingBar();
        if (_ddInitialBooting && _ddActiveFetchCount === 0 && document.readyState === "complete") {
          _ddInitialBooting = false;
          _syncTopLoadingBar();
          hideGlobalLoader();
        }
      }
      if (isMutation) {
        _ddActiveMutationCount = Math.max(0, _ddActiveMutationCount - 1);
        if (_ddActiveMutationCount === 0) {
          if (_ddMutationLoaderTimer) {
            clearTimeout(_ddMutationLoaderTimer);
            _ddMutationLoaderTimer = null;
          }
          hideGlobalLoader();
        }
      }
    }
  };
}
