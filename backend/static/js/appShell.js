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
  const el = document.getElementById(id);
  if (el) {
    el.style.display = "flex";
    el.style.opacity = "1";
    el.style.pointerEvents = "auto";
    el.classList.add("open");
  }
}

function closeModal(id) {
  const el = document.getElementById(id);
  if (el) {
    el.classList.remove("open");
    el.style.opacity = "0";
    el.style.pointerEvents = "none";
    el.style.display = "none";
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

function getRoleHomeAction(role) {
  if (role === "cliente") return "if(typeof showScreen==='function'){showScreen('screen-home');}else{window.scrollTo({top:0,behavior:'smooth'});} return false;";
  if (role === "admin") return "if(typeof switchTab==='function'){switchTab('dashboard');}else{window.scrollTo({top:0,behavior:'smooth'});} return false;";
  if (role === "caja") return "if(typeof switchPosMainView==='function'){switchPosMainView('pos');}else{window.scrollTo({top:0,behavior:'smooth'});} return false;";
  if (role === "landing") return "window.scrollTo({top:0,behavior:'smooth'}); return false;";
  return "window.scrollTo({top:0,behavior:'smooth'}); return false;";
}

function renderUniversalHeader() {
  const headerEl = document.getElementById("app-header");
  if (!headerEl) return;

  const role = detectSystemRole();

  // Etiquetas claras y cortas por rol
  const roleBadges = {
    landing: `<span class="universal-role-badge">🍔 FAST FOOD</span>`,
    cliente: `<button type="button" class="universal-role-badge cliente header-pill-btn" id="header-table-badge" onclick="handleClientNamePillClick()" title="Ver mi perfil o iniciar sesión">👤 Invitado</button>`,
    admin: `<span class="universal-role-badge admin">👑 ADMIN</span>`,
    gerente: `<span class="universal-role-badge admin">📊 GERENCIA</span>`,
    cocina: `<span class="universal-role-badge cocina">🍳 COCINA</span>`,
    caja: `<span class="universal-role-badge caja">💵 CAJA</span>`,
    mesero: `<span class="universal-role-badge mesero">🤵 MESERO</span>`,
    delivery: `<span class="universal-role-badge delivery">🛵 DELIVERY</span>`
  };
  const clientMesaCameraPill = role === "cliente"
    ? `<button type="button" class="universal-role-badge header-pill-btn header-mesa-camera-pill" id="header-client-mesa-camera-btn" onclick="handleClientMesaCameraClick()" title="Conectar mesa o abrir cámara QR">📷 QR</button>`
    : "";

  // Botón Menú solo para paneles operativos (Portada y App Cliente usan su propia navegación directa)
  const isPublicRole = ["landing", "cliente"].includes(role);
  const isAdminUser = typeof Auth !== "undefined" && typeof Auth.isAdmin === "function" && Auth.isAdmin();
  const showMenuBtn = !isPublicRole || isAdminUser;
  const menuToggle = role === "admin" ? "toggleAdminDrawer()" : "toggleUniversalMobileDrawer()";
  const menuButtonClass = role === "admin"
    ? "universal-mobile-hamburger-trigger admin-menu-toggle"
    : "universal-mobile-hamburger-trigger";
  const leftAction = showMenuBtn ? `
    <button class="${menuButtonClass}" type="button" aria-label="Abrir menú" aria-controls="${role === "admin" ? "admin-sidebar-drawer" : "universal-mobile-drawer"}" aria-expanded="false" onclick="${menuToggle}">
      <span>☰</span> <strong>MENÚ</strong>
    </button>
  ` : "";

  if (typeof document !== "undefined" && document.body) {
    document.body.classList.remove("light-theme");
  }
  try {
    if (typeof localStorage !== "undefined") localStorage.removeItem("app_theme");
  } catch {}

  const homeAction = getRoleHomeAction(role);

  headerEl.innerHTML = `
    <header class="universal-header${isPublicRole && !isAdminUser ? " is-public-header" : ""}">
      <div class="universal-header-inner">
        <div class="universal-header-brand-section">
          ${leftAction}
          <a href="#" class="universal-brand" aria-label="Donde David - Ir al inicio" onclick="${homeAction}">
            <img src="/static/img/logo.png" alt="Donde David">
          </a>
        </div>

        <div class="universal-header-status-section">
          ${roleBadges[role] || roleBadges.landing}
          <div class="bcv-rate-badge" title="Tasa Oficial en Bolívares">
            💵 <span id="hdr-bcv-rate">No disponible</span>
          </div>
          ${clientMesaCameraPill}
          <div class="ws-pulse-indicator" title="Conexión en Tiempo Real">
            <span class="ws-pulse-dot"></span>
            <span class="universal-ws-label">EN VIVO</span>
          </div>
        </div>
      </div>
    </header>
  `;
  headerEl.querySelectorAll(".universal-brand-copy small, .universal-brand small").forEach(el => el.remove());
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
      nameBadge.textContent = `👤 ${shortName}`;
      nameBadge.title = `${user.nombre} · ${pts} pts (toca para abrir tu perfil)`;
    } else {
      nameBadge.textContent = "🔑 Invitado";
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
      mesaCamBtn.textContent = `🍽️ Mesa #${activeMesa}`;
      mesaCamBtn.classList.add("is-mesa-connected");
      mesaCamBtn.title = `Conectado a Mesa #${activeMesa} (toca para cambiar QR)`;
    } else {
      mesaCamBtn.textContent = "📷 Cámara QR";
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

// Invalidador automático de caches obsoletos en el cliente
if (typeof window !== "undefined" && "caches" in window) {
  caches.keys().then(names => {
    names.forEach(name => {
      if (name.startsWith("donde-david-pwa-") && name !== "donde-david-pwa-v52") {
        caches.delete(name);
      }
    });
  }).catch(() => {});
}

async function updateHeaderBcvRate() {
  const el = document.getElementById("hdr-bcv-rate");
  try {
    const res = await fetch("/api/v1/cliente/configuraciones-publicas");
    if (res.ok) {
      const cfg = await res.json();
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
      const rateValue = Number(cfg.tasa_cambio_bs);
      if (Number.isFinite(rateValue) && rateValue > 0) {
        if (el) el.innerText = `Bs. ${rateValue.toFixed(2)}/$`;
        if (typeof tasaCambioBs !== "undefined") tasaCambioBs = rateValue;
      } else if (el) {
        el.innerText = "No disponible";
        if (typeof tasaCambioBs !== "undefined") tasaCambioBs = null;
      }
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
                title: "💱 Tasa de cambio actualizada",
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
  backdrop.setAttribute("role", "status");
  backdrop.setAttribute("aria-live", "polite");
  backdrop.innerHTML = `
    <div class="global-loader-spinner-box">
      <div class="global-loader-logo-wrap">
        <div class="spinner-ring-neon"></div>
        <img src="/static/img/logo.png" alt="Donde David" class="global-loader-logo-img">
      </div>
      <div class="global-loader-body">
        <div class="global-loader-text" id="global-loader-msg">CARGANDO DONDE DAVID...</div>
        <div class="global-loader-subtext" id="global-loader-submsg">
          <span class="global-loader-brand">DONDE DAVID POS</span> • PREPARANDO SISTEMA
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
    subEl.innerHTML = `<span class="global-loader-brand">DONDE DAVID POS</span> • ${String(subtitle || "").replace(/</g, "&lt;")}`;
  }
  if (el) {
    el.style.display = "flex";
    el.style.opacity = "1";
    el.style.pointerEvents = "auto";
    el.style.zIndex = "999999";
    el.classList.add("open");
  }
}

function hideGlobalLoader(force = false) {
  if (!force && (_ddInitialBooting || _ddActiveMutationCount > 0)) return;
  const el = document.getElementById("global-loader-backdrop");
  if (el) {
    el.classList.remove("open");
    el.style.opacity = "0";
    el.style.pointerEvents = "none";
    el.style.display = "none";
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
      <div class="drawer-nav-item" onclick="closeUniversalMobileDrawer(); if (typeof switchTab==='function') switchTab('pos');">🖥️ Caja Rápida</div>
      <div class="drawer-nav-item" onclick="closeUniversalMobileDrawer(); if (typeof switchTab==='function') switchTab('pendientes');">🧾 Por Cobrar</div>
      <div class="drawer-nav-item" onclick="closeUniversalMobileDrawer(); if (typeof switchTab==='function') switchTab('pagos');">📱 Pagos Móviles</div>
      <div class="drawer-nav-item" onclick="closeUniversalMobileDrawer(); if (typeof switchTab==='function') switchTab('postres');">🍰 Postres</div>
      <div class="drawer-nav-item" onclick="closeUniversalMobileDrawer(); if (typeof switchTab==='function') switchTab('retiros');">📦 Retiros</div>
      <div class="drawer-nav-item" onclick="closeUniversalMobileDrawer(); if (typeof switchTab==='function') switchTab('deliverys');">🛵 Deliverys</div>
      <div class="drawer-nav-item" onclick="closeUniversalMobileDrawer(); if (typeof switchTab==='function') switchTab('facturas');">📄 Facturas</div>
      <div class="drawer-nav-item" onclick="closeUniversalMobileDrawer(); if (typeof openModal==='function') openModal('open-shift-modal');">🟢 Abrir / Cerrar Turno</div>
    `;
  } else if (role === "cliente") {
    roleItems = `
      <div class="drawer-nav-item" onclick="closeUniversalMobileDrawer(); if (typeof showScreen==='function') showScreen('screen-home');">🏠 Inicio y Menú</div>
      <div class="drawer-nav-item" onclick="closeUniversalMobileDrawer(); if (typeof showScreen==='function') showScreen('screen-carrito');">🛒 Mi Carrito</div>
      <div class="drawer-nav-item" onclick="closeUniversalMobileDrawer(); if (typeof showScreen==='function') showScreen('screen-historial');">📋 Mis Pedidos</div>
      <div class="drawer-nav-item" onclick="closeUniversalMobileDrawer(); if (typeof showScreen==='function') showScreen('screen-tracking');">📍 Seguimiento</div>
      <div class="drawer-nav-item" onclick="closeUniversalMobileDrawer(); if (typeof showScreen==='function') showScreen('screen-perfil');">👤 Mi Cuenta y Puntos</div>
      <div class="drawer-nav-item" onclick="closeUniversalMobileDrawer(); if (typeof openModal==='function') openModal('service-rating-modal');">⭐ Calificar Servicio</div>
    `;
  } else if (role === "cocina") {
    roleItems = `
      <div class="drawer-nav-item" onclick="closeUniversalMobileDrawer(); if (typeof loadCocinaComandas==='function') loadCocinaComandas();">🍳 Actualizar Comandas</div>
      <div class="drawer-nav-item" onclick="closeUniversalMobileDrawer(); if (typeof setKDSGridScale==='function') setKDSGridScale('scale-sm');">🔍 Escala 80%</div>
      <div class="drawer-nav-item" onclick="closeUniversalMobileDrawer(); if (typeof setKDSGridScale==='function') setKDSGridScale('scale-md');">📐 Escala 100%</div>
      <div class="drawer-nav-item" onclick="closeUniversalMobileDrawer(); if (typeof setKDSGridScale==='function') setKDSGridScale('scale-lg');">🐘 Escala 120%</div>
      <div class="drawer-nav-item" onclick="closeUniversalMobileDrawer(); if (typeof openModal==='function') openModal('cocina-guide-modal');">📜 Guía de Cocina</div>
    `;
  } else if (role === "mesero") {
    roleItems = `
      <div class="drawer-nav-item" onclick="closeUniversalMobileDrawer(); if (typeof loadMeseroData==='function') loadMeseroData();">🍽️ Actualizar Salón</div>
      <div class="drawer-nav-item" onclick="closeUniversalMobileDrawer(); if (typeof openModal==='function') openModal('mesero-guide-modal');">❓ Guía de Meseros</div>
    `;
  } else if (role === "delivery") {
    roleItems = `
      <div class="drawer-nav-item" onclick="closeUniversalMobileDrawer(); if (typeof loadCourierOrders==='function') loadCourierOrders();">🛵 Actualizar Entregas</div>
    `;
  } else if (role === "gerente") {
    roleItems = `
      <div class="drawer-nav-item" onclick="closeUniversalMobileDrawer(); loadManagerDashboard();">📊 Actualizar Indicadores</div>
    `;
  } else {
    roleItems = `
      <div class="drawer-nav-item" onclick="closeUniversalMobileDrawer(); window.location.href='/static/cliente/app.html';">🍔 Ver Menú y Pedir</div>
      <div class="drawer-nav-item" onclick="closeUniversalMobileDrawer(); window.location.href='/static/cliente/app.html?qr=1';">📷 Escanear QR en Mesa</div>
      <div class="drawer-nav-item" onclick="closeUniversalMobileDrawer(); window.location.href='/static/cliente/app.html?login=1';">👤 Mi Cuenta de Cliente</div>
    `;
  }

  const backdrop = document.createElement("div");
  backdrop.id = "universal-mobile-overlay";
  backdrop.className = "universal-mobile-drawer-overlay";
  backdrop.onclick = closeUniversalMobileDrawer;

  const drawer = document.createElement("div");
  drawer.id = "universal-mobile-drawer";
  drawer.className = "universal-mobile-drawer-card";
  drawer.innerHTML = `
    <div style="display: flex; align-items: center; justify-content: space-between; margin-bottom: 1.25rem; border-bottom: 1px solid var(--toon-border); padding-bottom: 0.85rem;">
      <div style="display: flex; align-items: center; gap: 0.6rem;">
        <a href="#" aria-label="Ir al inicio" onclick="closeUniversalMobileDrawer(); ${getRoleHomeAction(role)}">
          <img src="/static/img/logo.png" alt="Donde David" style="height: 42px; width: auto; object-fit: contain;">
        </a>
        <span style="font-weight: 900; font-family: var(--font-display); color: var(--gold-accent); font-size: 0.95rem;">MENÚ</span>
      </div>
      <button onclick="closeUniversalMobileDrawer()" style="background: transparent; border: none; color: #fff; font-size: 1.6rem; cursor: pointer;">&times;</button>
    </div>

    <div style="flex: 1;">
      <div style="font-size: 0.72rem; font-weight: 900; text-transform: uppercase; color: var(--cyan-accent); letter-spacing: 1px; margin-bottom: 0.6rem;">OPCIONES DEL MÓDULO</div>
      ${roleItems}
      ${(typeof Auth !== "undefined" && typeof Auth.isAdmin === "function" && Auth.isAdmin()) ? `
        <div style="font-size: 0.72rem; font-weight: 900; text-transform: uppercase; color: var(--gold-accent); letter-spacing: 1px; margin: 1.25rem 0 0.6rem 0;">PANTALLAS DEL SISTEMA (ADMIN)</div>
        <div class="drawer-nav-item" onclick="closeUniversalMobileDrawer(); window.location.href='/static/admin/index.html';">⚙️ Panel Administrador</div>
        <div class="drawer-nav-item" onclick="closeUniversalMobileDrawer(); window.location.href='/static/caja/panel.html';">💰 Caja POS / Cobro</div>
        <div class="drawer-nav-item" onclick="closeUniversalMobileDrawer(); window.location.href='/static/cocina/monitor.html';">👨‍🍳 Monitor KDS Cocina</div>
        <div class="drawer-nav-item" onclick="closeUniversalMobileDrawer(); window.location.href='/static/mesero/panel.html';">🍽️ Meseros & Salón</div>
        <div class="drawer-nav-item" onclick="closeUniversalMobileDrawer(); window.location.href='/static/delivery/panel.html';">🛵 Despacho Delivery</div>
        <div class="drawer-nav-item" onclick="closeUniversalMobileDrawer(); window.location.href='/static/gerencia/panel.html';">📈 Panel de Gerencia</div>
      ` : ''}
    </div>

    ${(typeof Auth !== "undefined" && Auth.getToken && Auth.getToken()) ? `
    <div style="border-top: 1px solid var(--toon-border); padding-top: 1rem; margin-top: 1rem;">
      <div class="drawer-nav-item" style="color: var(--neon-red); border-color: rgba(255,71,87,0.3);" onclick="closeUniversalMobileDrawer(); if (typeof Auth!=='undefined') Auth.logout(); else window.location.href='/login';">🚪 Cerrar Sesión / Salir</div>
    </div>` : ""}
  `;

  document.body.appendChild(backdrop);
  document.body.appendChild(drawer);
}

function toggleUniversalMobileDrawer() {
  createUniversalMobileDrawerDOM();
  const overlay = document.getElementById("universal-mobile-overlay");
  const drawer = document.getElementById("universal-mobile-drawer");
  if (overlay && drawer) {
    overlay.classList.toggle("open");
    drawer.classList.toggle("open");
  }
}

function closeUniversalMobileDrawer() {
  const overlay = document.getElementById("universal-mobile-overlay");
  const drawer = document.getElementById("universal-mobile-drawer");
  if (overlay) overlay.classList.remove("open");
  if (drawer) drawer.classList.remove("open");
}

function openAdminScreensModal() {
  let modal = document.getElementById("admin-screens-modal");
  if (!modal) {
    modal = document.createElement("div");
    modal.id = "admin-screens-modal";
    modal.className = "product-modal-backdrop";
    modal.onclick = (e) => {
      if (e.target === modal) closeAdminScreensModal();
    };
    modal.innerHTML = `
      <div class="product-modal-card admin-screens-card">
        <div class="admin-screens-header">
          <h3 class="admin-screens-title">
            <span>🖥️</span> PANTALLAS DEL SISTEMA
          </h3>
          <button class="modal-close-btn" onclick="closeAdminScreensModal()" aria-label="Cerrar modal">&times;</button>
        </div>
        <p class="admin-screens-desc">
          Acceso rápido del Administrador a todos los paneles y pantallas del restaurante:
        </p>
        <div class="admin-screens-grid">
          <a href="/static/admin/index.html" class="admin-screens-link">
            <span>⚙️</span> <span>Administración</span>
          </a>
          <a href="/static/caja/panel.html" class="admin-screens-link">
            <span>💰</span> <span>Caja POS Touch</span>
          </a>
          <a href="/static/cocina/monitor.html" class="admin-screens-link">
            <span>👨‍🍳</span> <span>Monitor Cocina KDS</span>
          </a>
          <a href="/static/mesero/panel.html" class="admin-screens-link">
            <span>🍽️</span> <span>Meseros & Salón</span>
          </a>
          <a href="/static/delivery/panel.html" class="admin-screens-link">
            <span>🛵</span> <span>Despacho Delivery</span>
          </a>
          <a href="/static/gerencia/panel.html" class="admin-screens-link">
            <span>📈</span> <span>Panel de Gerencia</span>
          </a>
          <a href="/static/cliente/app.html" class="admin-screens-link">
            <span>📱</span> <span>Menú Clientes (PWA)</span>
          </a>
          <a href="/static/index.html" class="admin-screens-link">
            <span>🌐</span> <span>Portada Web Oficial</span>
          </a>
        </div>
      </div>
    `;
    document.body.appendChild(modal);
  }
  modal.classList.add("open");
}

function closeAdminScreensModal() {
  const modal = document.getElementById("admin-screens-modal");
  if (modal) modal.classList.remove("open");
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

window.printThermalDocument = function printThermalDocument(innerHtml, title = "Donde David") {
  let root = document.getElementById("dd-print-root");
  if (!root) {
    root = document.createElement("div");
    root.id = "dd-print-root";
    root.className = "dd-print-only";
    document.body.appendChild(root);
  }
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
