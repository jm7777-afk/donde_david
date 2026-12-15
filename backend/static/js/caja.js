/* ==========================================================================
   DONDE DAVID POS - MODULO MAESTRO DE CAJA Y FACTURACION INTEGRADA
   ==========================================================================
   ESTRUCTURA MODULAR DEL ARCHIVO:
   --------------------------------------------------------------------------
   [SEC-01] Estado Global y Configuración de Divisas ($ / Bs.)
   [SEC-02] Control de NAVEGACIÓN SPA (POS, Cuentas, Postres, Deliverys, Facturas)
   [SEC-03] CATÁLOGO TOUCH Y DYN-GRID DE PRODUCTOS POS
   [SEC-04] MODAL DE PERSONALIZACIÓN DE PRODUCTOS (Remover, Extras, Notas)
   [SEC-05] TICKETING POS & CÁLCULOS DE MONTO NETO Y CAMBIO
   [SEC-06] ARQUEO Y CONTROL DE TURNO DE CAJA (Apertura / Cierre)
   [SEC-07] COLA UNIFICADA DE CUENTAS Y PAGOS POR COBRAR (Buscador por ID)
   [SEC-08] DESPACHO Y CONTROL DE SALIDA DE POSTRES
   [SEC-09] GESTIÓN DE DELIVERYS Y ASIGNACIÓN MOTORIZADA CON GPS
   [SEC-10] PASARELA DIGITAL DE COBRO (Pago Móvil 4 dígitos, Tarjeta, Zelle)
   [SEC-11] REIMPRESIÓN DE FACTURAS Y FILTRADO HISTÓRICO
   ========================================================================== */

let activeShift = null;
let pendingOrders = [];
let paidOrders = [];
let selectedOrderForPayment = null;
let allProductsPos = [];
let frequentPosProducts = [];
let posCategories = [];
let posTables = [];
let posCart = [];
let posPromos = [];
let posTipAmount = 0;
let selectedSplitOrderId = null;
let lastPrintedInvoiceMeta = null;
let tasaCambioBs = null;
let tasaFuente = "";
let tasaActualizadaAt = null;
let deliveryCouriers = [];
let posTaxRate = 16;
let posDeliveryFee = 5;
let posPackageFee = 3;
let resumePaymentAfterShiftOpen = false;
let onlineUsersRefreshTimer = null;
let onlineUsersRequestInFlight = false;

let currentOrderType = 'llevar'; // llevar, mesa, delivery
let currentPaymentMethod = 'Efectivo';
let selectedCategoryFilter = null;

let currentCustomizingProduct = null;
let currentCustomizingQty = 1;

const CAJA_LUCIDE_ICONS = new Set([
  "banknote", "bike", "cake-slice", "check", "circle-alert", "circle-check",
  "clock-3", "credit-card", "file-text", "flame", "gift", "hash", "landmark",
  "map", "map-pin", "menu", "monitor", "notebook-pen", "package", "package-check",
  "printer", "receipt", "refresh-cw", "scale", "scan-line", "search",
  "settings-2", "shield-check", "shopping-bag", "shopping-cart", "smartphone",
  "sparkles", "trophy", "truck", "user-round", "users", "utensils", "wallet", "zap",
  "trash-2", "plus", "minus", "clipboard-check", "maximize-2", "minimize-2"
]);

const CAJA_ACTIONS = Object.freeze({
  switchPosMainView,
  loadOnlineUsers,
  filterCategoryPos,
  setPosOrderType,
  setPosTipAmount,
  setPosPaymentMethod,
  setPosExactCash,
  setPosQuickCash,
  clearPosCart,
  submitPosOrderFast,
  jumpToPosTicket,
  closeModal,
  adjustPosCustQty,
  confirmAddPosCustomizedItem,
  submitPayment,
  toggleSplitModeFields,
  submitSplitBill,
  printCurrentFacturaThermal,
  submitAbrirTurno,
  confirmarCerrarTurno,
  submitCashExpense,
  confirmPickupOrder,
  confirmMobilePayment,
  selectCustomerPosById,
  assignDeliveryOrder,
  toggleDessertDispatched,
  addPosPromoBundle,
  openEditTicketItemModal,
  updatePosItemQty,
  removePosItem,
  openAdminScreensModal,
  openCashExpenseModal,
  printCorteX,
  submitCerrarTurno,
  openModal,
  togglePosShiftToolbar,
  togglePosProductsMenu,
  togglePosTicketWidth,
  loadVerifiedPayments,
  openSplitBillModal,
  openPayModal,
  viewReceipt,
  logout: () => Auth.logout()
});

function cajaIcon(name, className = "") {
  if (!CAJA_LUCIDE_ICONS.has(name)) {
    throw new Error(`Icono Lucide no permitido en Caja: ${name}`);
  }
  return `<i data-lucide="${name}" class="caja-icon ${className}" aria-hidden="true"></i>`;
}

function cajaIconElement(name) {
  if (!CAJA_LUCIDE_ICONS.has(name)) {
    throw new Error(`Icono Lucide no permitido en Caja: ${name}`);
  }
  const icon = document.createElement("i");
  icon.dataset.lucide = name;
  icon.className = "caja-icon";
  icon.setAttribute("aria-hidden", "true");
  return icon;
}

function renderCajaShellIcons() {
  const roleBadge = document.querySelector("#app-header .universal-role-badge.caja");
  if (roleBadge && !roleBadge.querySelector("[data-lucide]")) {
    roleBadge.replaceChildren(cajaIconElement("banknote"), document.createTextNode(" CAJA"));
  }

  const rateBadge = document.querySelector("#app-header .bcv-rate-badge");
  if (rateBadge && !rateBadge.querySelector("[data-lucide]")) {
    const rateText = Array.from(rateBadge.childNodes).find(node =>
      node.nodeType === Node.TEXT_NODE && /\p{Extended_Pictographic}/u.test(node.textContent)
    );
    if (rateText) {
      rateText.textContent = rateText.textContent.replace(/\p{Extended_Pictographic}/gu, "").trim();
      rateBadge.insertBefore(cajaIconElement("banknote"), rateBadge.firstChild);
    }
  }

  const menuButton = document.querySelector('#app-header button[aria-label="Abrir menú"]');
  const menuGlyph = menuButton && menuButton.querySelector(":scope > span");
  if (menuGlyph && !menuGlyph.querySelector("[data-lucide]")) {
    menuGlyph.replaceChildren(cajaIconElement("menu"));
  }
}

let cajaIconRenderPending = false;

function scheduleCajaIconRender() {
  if (cajaIconRenderPending) return;
  cajaIconRenderPending = true;
  requestAnimationFrame(() => {
    cajaIconRenderPending = false;
    if (!window.lucide || typeof window.lucide.createIcons !== "function") {
      console.error("No se pudo cargar Lucide; los iconos de Caja no se renderizaron.");
      return;
    }
    window.lucide.createIcons();
  });
}

document.addEventListener("click", event => {
  const trigger = event.target instanceof Element ? event.target.closest("[data-caja-action]") : null;
  if (!trigger) return;
  const action = CAJA_ACTIONS[trigger.dataset.cajaAction];
  if (typeof action !== "function") {
    console.error(`Acción de Caja no permitida: ${trigger.dataset.cajaAction}`);
    return;
  }
  const args = trigger.dataset.cajaArgs ? JSON.parse(trigger.dataset.cajaArgs) : [];
  action(...args);
});

document.addEventListener("keydown", event => {
  const trigger = event.target instanceof Element
    ? event.target.closest('[data-caja-action][role="button"], [data-product-id][role="button"]')
    : null;
  if (!trigger || event.target !== trigger || (event.key !== "Enter" && event.key !== " ")) return;
  event.preventDefault();
  trigger.click();
});

document.addEventListener("input", event => {
  const target = event.target instanceof Element ? event.target.closest("[data-caja-input]") : null;
  if (target) {
    const handler = window[target.dataset.cajaInput];
    if (typeof handler !== "function") {
      console.error(`Acción de entrada de Caja no encontrada: ${target.dataset.cajaInput}`);
      return;
    }
    handler();
  }
});

document.addEventListener("change", event => {
  const target = event.target instanceof Element ? event.target.closest("[data-caja-change]") : null;
  if (target) {
    const handler = window[target.dataset.cajaChange];
    if (typeof handler !== "function") {
      console.error(`Acción de cambio de Caja no encontrada: ${target.dataset.cajaChange}`);
      return;
    }
    handler();
  }
});

document.addEventListener("error", event => {
  const image = event.target instanceof HTMLImageElement ? event.target : null;
  if (!image || !image.dataset.fallbackSrc) return;
  const fallbackSrc = image.dataset.fallbackSrc;
  image.removeAttribute("data-fallback-src");
  image.src = fallbackSrc;
}, true);

document.addEventListener("DOMContentLoaded", () => {
  const cajaIconObserver = new MutationObserver(records => {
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
    if (headerChanged) renderCajaShellIcons();
    if (addedIcons) scheduleCajaIconRender();
  });
  cajaIconObserver.observe(document.body, { childList: true, subtree: true });
  renderCajaShellIcons();
  scheduleCajaIconRender();

  if (!Auth.requireRole("caja")) return;

  loadPosConfig().catch(error => {
    console.error("No se pudo cargar la tasa de cambio:", error);
    showToast("Tasa en bolívares no disponible. Los cobros en USD siguen habilitados.", "warning");
  });
  loadShiftStatus();
  loadPendingOrders();
  loadPaidOrders();
  loadPosTables();
  loadPickupOrders();
  loadPosCategories();
  loadPosProducts();
  loadPosPromos();

  document.addEventListener("keydown", evt => {
    if (evt.key === "F2") {
      evt.preventDefault();
      document.getElementById("mc-search-input")?.focus();
    } else if (evt.key === "F9") {
      const posContainer = document.getElementById("view-pos-container");
      if (posContainer && posContainer.style.display !== "none" && !isSubmittingPosFast) {
        evt.preventDefault();
        submitPosOrderFast();
      }
    }
  });
  if (window.location.hash === "#delivery") {
    setTimeout(() => switchPosMainView("deliverys"), 0);
  }

  new WSClient((event, data) => {
    if (event === "CONFIGURACION_ACTUALIZADA" || event === "TASA_ACTUALIZADA") {
      loadPosConfig().then(() => renderPosTicket()).catch(() => {});
    }
    if (event === "NUEVO_PEDIDO" || event === "PEDIDO_PENDIENTE_COBRO" || event === "PAGO_MOVIL_PENDIENTE"
        || event === "PAGO_CONFIRMADO" || event === "TURNO_ACTUALIZADO"
        || event === "CAMBIO_ESTADO_PEDIDO" || event === "MOVIMIENTO_CAJA" || event === "MESA_ACTUALIZADA") {
      loadShiftStatus();
      loadPendingOrders();
      loadPaidOrders();
      loadPosTables();
      loadPickupOrders();
      if (document.getElementById("view-payment-records-container")?.style.display === "block") {
        loadVerifiedPayments();
      }
      if (event === "PAGO_MOVIL_PENDIENTE") {
        notifyHighPriority({
          area: "CAJA",
          title: "Pago Móvil por validar",
          message: `Pedido #${data.id || ""} requiere verificación manual de referencia.`,
          level: "critical",
          tag: `caja-pm-${data.id || ""}`,
        });
      } else if (event === "PEDIDO_PENDIENTE_COBRO") {
        const cashDeliveryAtDoor = data.tipo === "delivery"
          && ["Efectivo", "Punto de Venta"].includes(data.metodo_pago);
        const amount = data.moneda_pago === "VES"
          ? `Bs. ${Number(data.monto_pago || 0).toFixed(2)}`
          : `$${Number(data.monto_pago || data.total || 0).toFixed(2)}`;
        notifyHighPriority({
          area: "CAJA",
          title: cashDeliveryAtDoor ? "Delivery pendiente de cobro al entregar" : "Nuevo pedido pendiente de cobro",
          message: cashDeliveryAtDoor
            ? `Pedido #${data.id || ""}: ${data.metodo_pago} ${amount} al cliente; Caja lo concilia al regresar el repartidor.`
            : `Pedido #${data.id || ""} (${data.numero_mesa || "Mostrador"}) esperando confirmación en Caja.`,
          level: "critical",
          tag: `caja-cobro-${data.id || ""}`,
        });
      } else if (event === "NUEVO_PEDIDO") {
        const cashDeliveryAtDoor = data.tipo === "delivery"
          && ["Efectivo", "Punto de Venta"].includes(data.metodo_pago);
        if (!cashDeliveryAtDoor) {
          notifyHighPriority({
            area: "CAJA",
            title: "Nuevo pedido recibido",
            message: `Pedido #${data.id || ""} · ${data.numero_mesa || "Mostrador"}.`,
            level: "high",
            tag: `caja-new-${data.id || ""}`,
          });
        }
      } else if (event === "CAMBIO_ESTADO_PEDIDO" && (data.nuevo_estado === "LISTO" || data.estado_retiro === "LISTO_PARA_RETIRAR")) {
        notifyHighPriority({
          area: "CAJA",
          title: "Pedido listo para entregar / retirar",
          message: `Pedido #${data.pedido_id || ""} (${data.numero_mesa || "Mostrador"}) está listo.`,
          level: "high",
          tag: `caja-ready-${data.pedido_id || ""}`,
        });
      }
    }
  });
});

async function loadPosConfig() {
  const res = await fetch("/api/v1/cliente/configuraciones-publicas");
  if (!res.ok) throw new Error("No se pudo consultar la configuración pública.");
  const cfg = await res.json();
  const rate = Number(cfg.tasa_cambio_bs);
  tasaCambioBs = Number.isFinite(rate) && rate > 0 ? rate : null;
  const ivaActivo = cfg.iva_activo !== "false" && cfg.iva_activo !== false;
  posTaxRate = ivaActivo && Number.isFinite(Number(cfg.impuesto_porcentaje)) ? Number(cfg.impuesto_porcentaje) : (ivaActivo ? 16 : 0);
  const posTaxLabel = document.getElementById("pos-tax-label");
  if (posTaxLabel) posTaxLabel.textContent = ivaActivo ? `IVA (${posTaxRate}%):` : "IVA (0% · Exento):";
  const ivaBadge = document.getElementById("pos-iva-status-badge");
  if (ivaBadge) {
    ivaBadge.innerHTML = `${cajaIcon("receipt")} IVA: ${ivaActivo ? `${posTaxRate}% Activo (Admin)` : "Exento 0% (Admin)"}`;
  }
  posDeliveryFee = Number.isFinite(Number(cfg.costo_delivery)) ? Number(cfg.costo_delivery) : 5;
  posPackageFee = Number.isFinite(Number(cfg.costo_empaque)) ? Number(cfg.costo_empaque) : 3;
  tasaFuente = cfg.tasa_fuente || "";
  tasaActualizadaAt = cfg.tasa_actualizada_at || null;
  const vesOption = document.querySelector('#pay-currency-select option[value="VES"]');
  if (vesOption) vesOption.disabled = tasaCambioBs === null;
  const rateInfo = document.getElementById("pay-rate-info");
  const posRateInfo = document.getElementById("pos-rate-info");
  const posCurrencySelect = document.getElementById("pos-currency-select");
  const posVesOption = posCurrencySelect?.querySelector('option[value="VES"]');
  if (posVesOption) posVesOption.disabled = tasaCambioBs === null;
  const mobilePaymentButton = document.getElementById("pay-btn-Pago Móvil");
  if (mobilePaymentButton) mobilePaymentButton.disabled = tasaCambioBs === null;
  if (posRateInfo) {
    posRateInfo.textContent = tasaCambioBs
      ? `Tasa BCV ${tasaCambioBs.toFixed(4)} Bs./USD · ${tasaFuente || "fuente no identificada"}`
      : "Tasa no disponible; solo se permiten cobros en USD.";
  }
  const taxLabel = document.getElementById("pos-tax-label");
  if (taxLabel) taxLabel.textContent = ivaActivo ? `IVA (${posTaxRate}%):` : "IVA (Desactivado 0%):";
  if (rateInfo) {
    if (tasaCambioBs === null) {
      rateInfo.textContent = "Tasa no disponible; solo se permiten cobros en USD.";
    } else {
      const source = tasaFuente || "Fuente no identificada";
      const updatedAt = tasaActualizadaAt ? new Date(tasaActualizadaAt).toLocaleString("es-VE") : "fecha no disponible";
      rateInfo.textContent = `Tasa: Bs. ${tasaCambioBs.toFixed(4)}/USD · ${source} · ${updatedAt}`;
    }
  }

}

function openCashExpenseModal() {
  openModal("cash-expense-modal");
  loadCashMovements();
}

async function loadCashMovements() {
  const container = document.getElementById("cash-movements-list");
  if (!container) return;
  try {
    const response = await fetch("/api/v1/caja/movimientos", { headers: Auth.getHeaders() });
    const movements = response.status === 404 ? [] : await response.json();
    if (!response.ok && response.status !== 404) {
      throw new Error(movements.detail || "No se pudieron cargar los egresos.");
    }
    container.innerHTML = `<h4>Egresos de este turno</h4>${movements.length
      ? movements.map(item => `<div class="caja-movement-row">
          <span>${escapeCajaHtml(item.concepto)} · ${escapeCajaHtml(item.metodo_pago)}${item.observacion ? `<small class="caja-movement-note">${escapeCajaHtml(item.observacion)}</small>` : ""}</span>
          <strong>-$${Number(item.monto_usd).toFixed(2)}</strong>
        </div>`).join("")
      : `<p class="caja-muted-text">${response.status === 404 ? "No hay turno activo." : "Sin egresos registrados."}</p>`}`;
  } catch (error) {
    console.error("Error al consultar egresos de caja:", error);
    container.innerHTML = `<p role="alert" class="caja-error-text">${escapeCajaHtml(error.message)}</p>`;
  }
}

async function submitCashExpense() {
  const concepto = document.getElementById("cash-expense-concept").value.trim();
  const monto = Number(document.getElementById("cash-expense-amount").value);
  const metodo = document.getElementById("cash-expense-method").value;
  const observacion = document.getElementById("cash-expense-note").value.trim();
  if (concepto.length < 3 || !Number.isFinite(monto) || monto <= 0) {
    showToast("Indica un concepto y un monto de egreso válido.", "warning");
    return;
  }
  try {
    const response = await fetch("/api/v1/caja/movimientos", {
      method: "POST",
      headers: Auth.getHeaders(),
      body: JSON.stringify({ concepto, monto_usd: monto, metodo_pago: metodo, observacion })
    });
    const body = await response.json();
    if (!response.ok) throw new Error(body.detail || "No se pudo registrar el egreso.");
    showToast("Egreso registrado en el turno actual.", "success");
    closeModal("cash-expense-modal");
    document.getElementById("cash-expense-concept").value = "";
    document.getElementById("cash-expense-amount").value = "";
    document.getElementById("cash-expense-note").value = "";
    await loadShiftStatus();
  } catch (error) {
    showToast(error.message, "danger");
  }
}

function formatPriceDual(usdAmount) {
  const amount = Number(usdAmount) || 0;
  if (!Number.isFinite(tasaCambioBs) || tasaCambioBs <= 0) return `$${amount.toFixed(2)}`;
  const bsAmount = (amount * tasaCambioBs).toFixed(2);
  return `$${amount.toFixed(2)} <span class="pos-price-secondary">(Bs. ${bsAmount})</span>`;
}

function formatOrderPaymentAmount(order) {
  const amount = Number(order?.monto_pago ?? order?.total ?? 0);
  return order?.moneda_pago === "VES"
    ? `Bs. ${amount.toFixed(2)}`
    : `$${amount.toFixed(2)}`;
}

function isPhysicalPaymentDueAtDelivery(order) {
  return order?.tipo === "delivery"
    && order.estado_pago === "PENDIENTE"
    && ["Efectivo", "Punto de Venta"].includes(order.metodo_pago);
}

function escapeCajaHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, char => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  })[char]);
}

function switchPosMainView(viewName) {
  document.getElementById("view-pos-container").style.display = viewName === 'pos' ? 'grid' : 'none';
  document.getElementById("view-queue-container").style.display = viewName === 'queue' ? 'block' : 'none';
  document.getElementById("view-history-container").style.display = viewName === 'history' ? 'block' : 'none';
  document.getElementById("view-payment-records-container").style.display = viewName === 'payment-records' ? 'block' : 'none';
  if (document.getElementById("view-online-users-container")) {
    document.getElementById("view-online-users-container").style.display = viewName === "online-users" ? "block" : "none";
  }
  
  if (document.getElementById("view-postres-container")) {
    document.getElementById("view-postres-container").style.display = viewName === 'postres' ? 'block' : 'none';
  }
  if (document.getElementById("view-app-payments-container")) {
    document.getElementById("view-app-payments-container").style.display = viewName === 'app-payments' ? 'block' : 'none';
  }
  if (document.getElementById("view-deliverys-container")) {
    document.getElementById("view-deliverys-container").style.display = viewName === 'deliverys' ? 'block' : 'none';
  }
  if (document.getElementById("view-pickup-container")) {
    document.getElementById("view-pickup-container").style.display = viewName === 'pickup' ? 'block' : 'none';
  }

  if (document.getElementById("view-btn-pos")) document.getElementById("view-btn-pos").classList.toggle("active", viewName === 'pos');
  if (document.getElementById("view-btn-postres")) document.getElementById("view-btn-postres").classList.toggle("active", viewName === 'postres');
  if (document.getElementById("view-btn-app-payments")) document.getElementById("view-btn-app-payments").classList.toggle("active", viewName === 'app-payments');
  if (document.getElementById("view-btn-deliverys")) document.getElementById("view-btn-deliverys").classList.toggle("active", viewName === 'deliverys');
  if (document.getElementById("view-btn-pickup")) document.getElementById("view-btn-pickup").classList.toggle("active", viewName === 'pickup');
  if (document.getElementById("view-btn-queue")) document.getElementById("view-btn-queue").classList.toggle("active", viewName === 'queue');
  if (document.getElementById("view-btn-history")) document.getElementById("view-btn-history").classList.toggle("active", viewName === 'history');
  if (document.getElementById("view-btn-payment-records")) document.getElementById("view-btn-payment-records").classList.toggle("active", viewName === 'payment-records');
  if (document.getElementById("view-btn-online-users")) document.getElementById("view-btn-online-users").classList.toggle("active", viewName === "online-users");

  clearInterval(onlineUsersRefreshTimer);
  onlineUsersRefreshTimer = null;
  if (viewName === 'postres') {
    renderDessertPrepQueue();
  } else if (viewName === 'app-payments') {
    renderAppPaymentsQueue();
  } else if (viewName === 'payment-records') {
    loadVerifiedPayments();
  } else if (viewName === 'deliverys') {
    renderDeliverysQueue();
  } else if (viewName === 'pickup') {
    loadPickupOrders();
  } else if (viewName === "online-users") {
    loadOnlineUsers();
    onlineUsersRefreshTimer = setInterval(loadOnlineUsers, 15000);
  }
}

async function loadOnlineUsers() {
  const container = document.getElementById("online-users-list");
  if (!container || onlineUsersRequestInFlight) return;
  onlineUsersRequestInFlight = true;
  try {
    const response = await fetch("/api/v1/caja/usuarios-en-linea", { headers: Auth.getHeaders() });
    const users = await response.json();
    if (!response.ok) throw new Error(users.detail || "No se pudieron consultar las sesiones activas.");
    if (!Array.isArray(users)) throw new Error("La respuesta de usuarios conectados no tiene el formato esperado.");
    if (!users.length) {
      container.innerHTML = '<div class="caja-empty-state">No hay otras sesiones de personal conectadas.</div>';
      return;
    }
    const roleLabels = {
      admin: "Administrador",
      supervisor: "Supervisor",
      gerente: "Gerencia",
      caja: "Caja",
      cocina: "Cocina",
      mesero: "Mesero",
      repartidor: "Reparto"
    };
    container.innerHTML = users.map(user => `
      <article class="online-user-card">
        <span class="online-user-avatar">${cajaIcon("user-round")}</span>
        <div class="online-user-details">
          <strong>${escapeCajaHtml(user.nombre || user.nombre_usuario || "Personal")}</strong>
          <small>${escapeCajaHtml(roleLabels[user.rol] || user.rol || "Personal")} · ${Number(user.conexiones) || 1} sesión(es)</small>
        </div>
        <span class="online-user-status"><i aria-hidden="true"></i> En línea</span>
      </article>
    `).join("");
    scheduleCajaIconRender();
  } catch (error) {
    container.innerHTML = `<div class="caja-empty-state">${escapeCajaHtml(error.message || "No se pudieron consultar las sesiones activas.")}</div>`;
  } finally {
    onlineUsersRequestInFlight = false;
  }
}

function switchTab(tabName) {
  const viewByTab = {
    pos: "pos",
    pendientes: "queue",
    postres: "postres",
    deliverys: "deliverys",
    facturas: "history",
    "pagos-verificados": "payment-records",
    retiros: "pickup",
    pagos: "app-payments",
  };
  const view = viewByTab[tabName];
  if (view) switchPosMainView(view);
}

async function loadPickupOrders() {
  const container = document.getElementById("pickup-orders-list");
  if (!container) return;
  try {
    const response = await fetch("/api/v1/caja/pedidos-retiro", { headers: Auth.getHeaders() });
    if (!response.ok) throw new Error("No se pudieron cargar los pedidos de retiro.");
    const orders = await response.json();
    const count = document.getElementById("pickup-count");
    if (count) count.textContent = `${orders.length} listo(s)`;
    if (orders.length === 0) {
      container.innerHTML = `<div class="caja-empty-state">No hay pedidos listos para retirar.</div>`;
      return;
    }
    container.innerHTML = orders.map(order => `
      <article class="caja-pickup-card">
        <h3>Pedido #${Number(order.id)}</h3>
        <p><strong>${escapeCajaHtml(order.nombre_factura || "Cliente")}</strong> · ${escapeCajaHtml(order.numero_mesa)}</p>
        <p>Total: ${formatPriceDual(order.total)}</p>
        <label for="pickup-code-${order.id}">Código de retiro del cliente</label>
        <input id="pickup-code-${order.id}" class="form-control" inputmode="numeric" autocomplete="one-time-code" maxlength="6" pattern="[0-9]{6}" aria-label="Código de retiro del pedido ${order.id}">
        <button class="btn btn-cta caja-action-full" data-caja-action="confirmPickupOrder" data-caja-args="[${Number(order.id)}]">Confirmar entrega</button>
      </article>
    `).join("");
  } catch (error) {
    console.error("Error en cola de retiros:", error);
    showToast(error.message, "danger");
  }
}

async function confirmPickupOrder(orderId) {
  const input = document.getElementById(`pickup-code-${orderId}`);
  const code = input?.value.trim();
  if (!/^[0-9]{6}$/.test(code || "")) {
    showToast("Ingresa el código de retiro de seis dígitos.", "warning");
    return;
  }
  try {
    const response = await fetch(`/api/v1/caja/pedidos/${orderId}/confirmar-retiro`, {
      method: "POST",
      headers: Auth.getHeaders(),
      body: JSON.stringify({ codigo_retiro: code })
    });
    const body = await response.json();
    if (!response.ok) throw new Error(body.detail || "No se pudo confirmar el retiro.");
    showToast(body.mensaje, "success");
    await loadPickupOrders();
    await loadPaidOrders();
  } catch (error) {
    showToast(error.message, "danger");
  }
}

const confirmingMobilePaymentIds = new Set();
let isSubmittingPosFast = false;
let isClosingShift = false;
let isSubmittingPayment = false;

function renderAppPaymentsQueue() {
  const container = document.getElementById("app-payments-grid-list");
  const validationOrders = pendingOrders.filter(o => o.estado_pago === "PENDIENTE_VALIDACION");

  const appPaymentsBtn = document.getElementById("view-btn-app-payments");
  if (appPaymentsBtn) {
    appPaymentsBtn.innerHTML = `${cajaIcon("smartphone")} PAGOS MÓVILES (${validationOrders.length})`;
  }

  if (document.getElementById("app-payments-count")) {
    document.getElementById("app-payments-count").innerText = `${validationOrders.length} pagos móviles por validar`;
  }

  if (!container) return;

  if (validationOrders.length === 0) {
    container.innerHTML = `<div class="caja-empty-state">No hay pagos pendientes por confirmar en la caja.</div>`;
    return;
  }

  container.innerHTML = validationOrders.map(o => {
    let ocr = {};
    if (o.pago_movil_ocr_json) {
      try {
        ocr = typeof o.pago_movil_ocr_json === "string"
          ? JSON.parse(o.pago_movil_ocr_json)
          : o.pago_movil_ocr_json;
      } catch (_err) {
        ocr = {};
      }
    }
    const safeUrl = o.captura_pago_url && (String(o.captura_pago_url).startsWith("/") || String(o.captura_pago_url).startsWith("http"))
      ? escapeCajaHtml(o.captura_pago_url)
      : "";
    const ocrMatch = ocr.coincidencia_referencia === true;
    const hasOcrRef = Boolean(ocr.referencia_4_digitos);
    const ocrStatusBadge = ocr.estado_ocr === "ok"
      ? (ocrMatch
        ? `<span class="pm-ocr-badge-match">${cajaIcon("circle-check")} Ref OCR coincide</span>`
        : hasOcrRef
          ? `<span class="pm-ocr-badge-warn">${cajaIcon("circle-alert")} Ref OCR distinta (${escapeCajaHtml(ocr.referencia_4_digitos)})</span>`
          : `<span class="pm-ocr-badge-warn">${cajaIcon("search")} OCR sin ref. clara</span>`)
      : `<span class="pm-ocr-badge-warn">${cajaIcon("notebook-pen")} Revisión visual</span>`;

    return `
      <div class="card fade-in pm-payment-card">
        <div class="pm-payment-card-header">
          <span class="badge pm-payment-type">
            ${cajaIcon("smartphone")} PAGO MÓVIL #${Number(o.id)}
          </span>
          <strong class="pm-payment-amount">Bs. ${Number(o.monto_pago || 0).toFixed(2)}</strong>
        </div>

        <p class="pm-payment-customer"><strong>Cliente:</strong> ${escapeCajaHtml(o.nombre_cliente_delivery || o.nombre_factura || o.numero_mesa || 'Cliente')}</p>
        ${o.direccion_delivery ? `<p class="pm-payment-address">${cajaIcon("map-pin")} ${escapeCajaHtml(o.direccion_delivery)}</p>` : ''}

        <div class="pm-payment-reference">
          <div>${cajaIcon("landmark")} Banco origen: <strong>${escapeCajaHtml(o.banco_origen || "No indicado")}</strong></div>
          <div>${cajaIcon("hash")} Últimos 4 dígitos ref: <strong>${escapeCajaHtml(o.referencia_pago || "Sin referencia")}</strong></div>
          <div>${cajaIcon("banknote")} Total base: $${Number(o.total).toFixed(2)} · Tasa aplicada: Bs. ${Number(o.tasa_cambio_pago || 0).toFixed(4)}/USD</div>
        </div>

        <div class="pm-ocr-box">
          <div class="pm-ocr-header">
            <span>${cajaIcon("scan-line")} Lectura OCR del comprobante</span>
            ${ocrStatusBadge}
          </div>
          ${ocr.banco_detectado ? `<div>Banco detectado: <strong>${escapeCajaHtml(ocr.banco_detectado)}</strong></div>` : ""}
          ${ocr.referencia_4_digitos ? `<div>Últimos 4 dígitos OCR: <strong>${escapeCajaHtml(ocr.referencia_4_digitos)}</strong></div>` : ""}
          ${ocr.monto_detectado ? `<div>Monto detectado: <strong>${escapeCajaHtml(ocr.monto_detectado)}</strong></div>` : ""}
          ${ocr.telefono_detectado ? `<div>Teléfono detectado: <strong>${escapeCajaHtml(ocr.telefono_detectado)}</strong></div>` : ""}
          ${ocr.mensaje && ocr.estado_ocr !== "ok" ? `<div>${escapeCajaHtml(ocr.mensaje)}</div>` : ""}
          ${ocr.texto_crudo ? `<div class="pm-ocr-raw">${escapeCajaHtml(ocr.texto_crudo)}</div>` : ""}
        </div>

        ${safeUrl ? `
          <div class="pm-screenshot-box">
            <a href="${safeUrl}" target="_blank" rel="noopener noreferrer" title="Abrir captura completa">
              <img src="${safeUrl}" alt="Captura Pago Móvil #${o.id}" class="pm-screenshot-thumb" loading="lazy">
            </a>
          </div>
        ` : `<p class="pm-payment-no-capture">${cajaIcon("circle-alert")} Sin captura adjunta.</p>`}

        <div class="pm-payment-actions">
          <button class="btn btn-cta pm-payment-action" data-caja-action="confirmMobilePayment" data-caja-args="[${Number(o.id)},true]"><i data-lucide="check" aria-hidden="true"></i> Confirmar pago</button>
          <button class="btn btn-outline pm-payment-action" data-caja-action="confirmMobilePayment" data-caja-args="[${Number(o.id)},false]">Rechazar</button>
        </div>
      </div>
    `;
  }).join('');
}

let verifiedPaymentsOffset = 0;
const VERIFIED_PAYMENTS_PAGE_SIZE = 100;

async function loadVerifiedPayments(offsetDelta = 0) {
  const tbody = document.getElementById("verified-payments-tbody");
  const summary = document.getElementById("verified-payments-summary");
  const pageLabel = document.getElementById("verified-payments-page-label");
  const previousButton = document.getElementById("verified-payments-prev");
  const nextButton = document.getElementById("verified-payments-next");
  if (!tbody || !summary || !pageLabel) return;

  verifiedPaymentsOffset = offsetDelta
    ? Math.max(0, verifiedPaymentsOffset + Number(offsetDelta) * VERIFIED_PAYMENTS_PAGE_SIZE)
    : 0;
  const from = document.getElementById("verified-payments-from");
  const to = document.getElementById("verified-payments-to");
  const today = new Date();
  const dateInputValue = date => {
    const localDate = new Date(date.getTime() - date.getTimezoneOffset() * 60000);
    return localDate.toISOString().slice(0, 10);
  };
  if (from && !from.value) {
    const thirtyDaysAgo = new Date(today);
    thirtyDaysAgo.setDate(today.getDate() - 30);
    from.value = dateInputValue(thirtyDaysAgo);
  }
  if (to && !to.value) to.value = dateInputValue(today);

  const params = new URLSearchParams({
    offset: String(verifiedPaymentsOffset),
    limite: String(VERIFIED_PAYMENTS_PAGE_SIZE),
  });
  if (from?.value) params.set("desde", new Date(`${from.value}T00:00:00`).toISOString());
  if (to?.value) params.set("hasta", new Date(`${to.value}T23:59:59.999`).toISOString());
  summary.textContent = "Consultando pagos verificados…";
  tbody.innerHTML = `<tr><td colspan="6" class="caja-history-empty">Cargando registro de pagos…</td></tr>`;
  try {
    const response = await fetch(`/api/v1/caja/pagos-verificados?${params.toString()}`, { headers: Auth.getHeaders() });
    const body = await response.json();
    if (!response.ok) throw new Error(body.detail || "No se pudo consultar el registro de pagos.");

    const payments = Array.isArray(body.items) ? body.items : [];
    const totals = body.totales_pagina_usd || {};
    const currencyTotals = body.totales_pagina_moneda || {};
    const formatCurrencyBreakdown = method => Object.entries(currencyTotals[method] || {})
      .map(([currency, amount]) => `${currency === "VES" ? "Bs. " : "$"}${Number(amount).toFixed(2)}`)
      .join(" · ") || "Sin pagos en esta página";
    summary.innerHTML = `
      <div class="payment-record-summary-card">
        <small>Pago Móvil · equivalente USD</small>
        <strong>$${Number(totals["Pago Móvil"] || 0).toFixed(2)}</strong>
        <small>${formatCurrencyBreakdown("Pago Móvil")}</small>
      </div>
      <div class="payment-record-summary-card">
        <small>Punto de Venta · equivalente USD</small>
        <strong>$${Number(totals["Punto de Venta"] || 0).toFixed(2)}</strong>
        <small>${formatCurrencyBreakdown("Punto de Venta")}</small>
      </div>
    `;
    if (!payments.length) {
      tbody.innerHTML = `<tr><td colspan="6" class="caja-history-empty">No hay pagos verificados en este rango de fechas.</td></tr>`;
    } else {
      tbody.innerHTML = payments.map(payment => {
        const paidCurrency = payment.moneda_pago === "VES" ? "Bs. " : "$";
        const safeCapture = typeof payment.captura_pago_url === "string"
          && payment.captura_pago_url.startsWith("/api/v1/cliente/media/")
          ? `<a href="${escapeCajaHtml(payment.captura_pago_url)}" target="_blank" rel="noopener noreferrer">Ver comprobante</a>`
          : "";
        const reference = payment.metodo_pago === "Pago Móvil"
          ? `${escapeCajaHtml(payment.referencia_pago || "Sin referencia")} · ${escapeCajaHtml(payment.banco_origen || "Banco no indicado")} ${safeCapture}`
          : "—";
        return `
          <tr>
            <td>${escapeCajaHtml(payment.fecha_pago ? new Date(payment.fecha_pago).toLocaleString("es-VE") : "—")}</td>
            <td><strong>#${Number(payment.pedido_id)}</strong><br><small>${escapeCajaHtml(payment.factura_numero || "Sin factura")} · ${escapeCajaHtml(payment.numero_mesa || "")}</small></td>
            <td>${escapeCajaHtml(payment.metodo_pago)}</td>
            <td>${reference}</td>
            <td>$${Number(payment.monto_usd || 0).toFixed(2)}</td>
            <td>${paidCurrency}${Number(payment.monto_pago || 0).toFixed(2)}</td>
          </tr>
        `;
      }).join("");
    }
    const totalOrders = Number(body.total_pedidos || 0);
    const visibleOrders = Math.min(verifiedPaymentsOffset + VERIFIED_PAYMENTS_PAGE_SIZE, totalOrders);
    pageLabel.textContent = totalOrders
      ? `Pedidos ${verifiedPaymentsOffset + 1}–${visibleOrders} de ${totalOrders} · totales calculados para esta página`
      : "Sin pagos verificados en el rango seleccionado";
    if (previousButton) previousButton.disabled = verifiedPaymentsOffset === 0;
    if (nextButton) nextButton.disabled = verifiedPaymentsOffset + VERIFIED_PAYMENTS_PAGE_SIZE >= totalOrders;
  } catch (error) {
    summary.textContent = error.message || "No se pudo consultar el registro de pagos.";
    tbody.innerHTML = `<tr><td colspan="6" class="caja-history-empty">No se pudo cargar el registro. Revisa las fechas e inténtalo de nuevo.</td></tr>`;
    pageLabel.textContent = "Error al cargar el registro";
    if (previousButton) previousButton.disabled = true;
    if (nextButton) nextButton.disabled = true;
  }
}

async function confirmMobilePayment(orderId, approved) {
  if (confirmingMobilePaymentIds.has(orderId)) return;
  const observation = approved ? "" : (prompt("Motivo del rechazo (opcional):") || "");
  confirmingMobilePaymentIds.add(orderId);
  try {
    const response = await fetch(`/api/v1/caja/pedidos/${orderId}/confirmar-pago`, {
      method: "POST",
      headers: Auth.getHeaders(),
      body: JSON.stringify({ aprobado: approved, observacion: observation })
    });
    if (!response.ok) {
      const error = await response.json();
      throw new Error(error.detail || "No se pudo validar el pago.");
    }
    const result = await response.json();
    showToast(result.mensaje, approved ? "success" : "warning");
    await loadPendingOrders();
    await loadPaidOrders();
  } catch (error) {
    showToast(error.message, "danger");
  } finally {
    confirmingMobilePaymentIds.delete(orderId);
  }
}

// ==================== BÚSQUEDA DE CLIENTES REGISTRADOS POR ID O NOMBRE EN CAJA ====================
let selectedCustomerPos = null;
let lastSearchedCustomersPos = [];

async function searchCustomerPosLive() {
  const query = document.getElementById("pos-customer-search-input")?.value.trim();
  const dropdown = document.getElementById("pos-customer-results-dropdown");
  if (!dropdown) return;

  if (!query || query.length < 1) {
    dropdown.style.display = "none";
    dropdown.innerHTML = "";
    lastSearchedCustomersPos = [];
    return;
  }

  try {
    const res = await fetch(`/api/v1/caja/clientes/buscar?q=${encodeURIComponent(query)}`, { headers: Auth.getHeaders() });
    if (!res.ok) return;
    const clients = await res.json();
    lastSearchedCustomersPos = Array.isArray(clients) ? clients : [];

    if (lastSearchedCustomersPos.length === 0) {
      dropdown.innerHTML = `<div class="caja-customer-empty">No se encontró ningún cliente con '${escapeCajaHtml(query)}'</div>`;
      dropdown.style.display = "block";
      return;
    }

    dropdown.innerHTML = lastSearchedCustomersPos.map(c => `
      <button type="button" class="caja-customer-option" data-caja-action="selectCustomerPosById" data-caja-args="[${Number(c.id)}]">
        <div>
          <strong class="caja-customer-name">${escapeCajaHtml(c.nombre_completo)}</strong>
          <small class="caja-customer-meta">${cajaIcon("user-round")} ${escapeCajaHtml(c.codigo_cliente)} • ${escapeCajaHtml(c.email)}</small>
        </div>
        <span class="caja-customer-points">${Number(c.puntos_fidelidad || 0)} Pts ${cajaIcon("trophy")}</span>
      </button>
    `).join('');
    dropdown.style.display = "block";
  } catch(e) {
    console.error("Error al buscar clientes:", e);
  }
}

function selectCustomerPosById(customerId) {
  const match = lastSearchedCustomersPos.find(c => Number(c.id) === Number(customerId));
  if (!match) return;
  selectCustomerForPos(
    match.id,
    match.nombre_completo,
    match.codigo_cliente,
    match.puntos_fidelidad,
    match.telefono
  );
}

function selectCustomerForPos(id, name, code, points, telefono = null) {
  const cleanPhone = telefono && telefono !== "Sin teléfono" ? String(telefono).trim() : null;
  selectedCustomerPos = { id, name, nombre: name, code, points, telefono: cleanPhone };
  if (document.getElementById("pos-customer-search-input")) {
    document.getElementById("pos-customer-search-input").value = `${name} (${code})`;
  }
  if (currentOrderType !== "mesa" && document.getElementById("pos-mesa-input")) {
    document.getElementById("pos-mesa-input").value = `${name} (${code})`;
  }
  if (document.getElementById("pay-nombre-input") && !document.getElementById("pay-nombre-input").value.trim()) {
    document.getElementById("pay-nombre-input").value = name;
  }
  if (document.getElementById("pos-delivery-name") && !document.getElementById("pos-delivery-name").value.trim()) {
    document.getElementById("pos-delivery-name").value = name;
  }
  if (cleanPhone && document.getElementById("pos-delivery-phone") && !document.getElementById("pos-delivery-phone").value.trim()) {
    document.getElementById("pos-delivery-phone").value = cleanPhone;
  }
  const dropdown = document.getElementById("pos-customer-results-dropdown");
  if (dropdown) dropdown.style.display = "none";
  showToast(`Cliente seleccionado: ${name} (${code}) - ${points} puntos`, "success");
}

async function renderDeliverysQueue() {
  const container = document.getElementById("deliverys-grid-list");
  if (!container) return;
  container.innerHTML = '<div class="caja-empty-state">Cargando entregas…</div>';
  let deliveryOrders;
  try {
    const [ordersResponse, couriersResponse] = await Promise.all([
      fetch("/api/v1/delivery/despacho/pedidos", { headers: Auth.getHeaders() }),
      fetch("/api/v1/delivery/despacho/repartidores", { headers: Auth.getHeaders() })
    ]);
    if (!ordersResponse.ok || !couriersResponse.ok) throw new Error("No se pudo cargar despacho o repartidores.");
    deliveryOrders = await ordersResponse.json();
    deliveryCouriers = await couriersResponse.json();
  } catch (error) {
    container.innerHTML = `<div role="alert" class="caja-empty-state caja-error-text">${escapeCajaHtml(error.message)}</div>`;
    return;
  }
  if (document.getElementById("deliverys-count")) {
    document.getElementById("deliverys-count").innerText = `${deliveryOrders.length} Envíos Delivery Activos`;
  }

  if (deliveryOrders.length === 0) {
    container.innerHTML = `<div class="caja-empty-state">No hay envíos delivery activos en este turno.</div>`;
    return;
  }

  container.innerHTML = deliveryOrders.map(o => {
    const hasGps = o.delivery_lat !== null && o.delivery_lat !== undefined && o.delivery_lng !== null && o.delivery_lng !== undefined && Number.isFinite(Number(o.delivery_lat)) && Number.isFinite(Number(o.delivery_lng));
    const mapsUrl = hasGps ? `https://www.google.com/maps?q=${o.delivery_lat},${o.delivery_lng}` : `https://maps.google.com/?q=${encodeURIComponent(o.direccion_delivery || "")}`;
    const assignedCourier = deliveryCouriers.find(c => c.id === o.repartidor_id);
    const courierOptions = deliveryCouriers.map(c =>
      `<option value="${Number(c.id)}" ${c.id === o.repartidor_id ? "selected" : ""}>${escapeCajaHtml(c.nombre)}</option>`
    ).join("");
    const physicalPaymentAtDoor = isPhysicalPaymentDueAtDelivery(o);
    const canAssignBeforePayment = physicalPaymentAtDoor
      && o.estado_delivery !== "ENTREGADO"
      && ["PENDIENTE", "ASIGNADO"].includes(o.estado_delivery || "PENDIENTE");
    const needsCashReconciliation = physicalPaymentAtDoor
      && o.estado_delivery === "ENTREGADO"
      && o.estado === "ENTREGADO";
    const paymentLabel = o.estado_pago === "PAGADO"
      ? "Pago confirmado por Caja"
      : needsCashReconciliation
        ? "Entregado · pago recibido pendiente de conciliación"
        : physicalPaymentAtDoor
          ? "Cobro al recibir · pendiente del cliente"
          : "Pendiente de validación en Caja";
    const clientName = o.nombre_cliente_delivery || o.nombre_factura || "Cliente Delivery";
    const phone = o.telefono_delivery || "Sin teléfono";
    const address = o.direccion_delivery || "Sin dirección";

    return `
      <div class="card fade-in caja-delivery-card">
      <div class="caja-card-header">
        <span class="badge caja-delivery-badge">${cajaIcon("bike")} Delivery #${Number(o.id)}</span>
        <strong class="caja-card-amount">${escapeCajaHtml(formatOrderPaymentAmount(o))}</strong>
        </div>
      <p class="caja-card-primary"><strong>Cliente:</strong> ${escapeCajaHtml(clientName)}</p>
      <p class="caja-card-secondary"><strong>Teléfono:</strong> ${escapeCajaHtml(phone)}</p>
      <div class="caja-delivery-status"><strong>Pago:</strong> ${escapeCajaHtml(o.metodo_pago || "Por definir")} · ${escapeCajaHtml(formatOrderPaymentAmount(o))}</div>
        
      <div class="caja-delivery-location">
        <div class="caja-delivery-location-title">${cajaIcon("map-pin")} UBICACIÓN Y GPS RECIBIDOS EN CAJA:</div>
        <div class="caja-delivery-location-address">${escapeCajaHtml(address)}</div>
        </div>

      <div class="caja-delivery-status"><strong>Estado de entrega:</strong> ${escapeCajaHtml(o.estado_delivery || "PENDIENTE")} · ${paymentLabel}</div>
      ${assignedCourier ? `<div class="caja-delivery-status"><strong>Repartidor:</strong> ${escapeCajaHtml(assignedCourier.nombre)}</div>` : ""}
      <div class="caja-delivery-actions">
        <a href="${mapsUrl}" target="_blank" rel="noopener noreferrer" class="btn btn-outline">${cajaIcon("map")} Abrir mapa</a>
          ${(o.estado_pago === "PAGADO" || canAssignBeforePayment) && deliveryCouriers.length && ["PENDIENTE", "ASIGNADO"].includes(o.estado_delivery || "PENDIENTE")
          ? `<select id="courier-${Number(o.id)}" class="form-control caja-courier-select">${courierOptions || '<option value="">Selecciona repartidor</option>'}</select><button class="btn btn-cta" data-caja-action="assignDeliveryOrder" data-caja-args="[${Number(o.id)}]">${assignedCourier ? "Guardar asignación" : "Asignar"}</button>`
            : needsCashReconciliation
              ? `<button class="btn btn-cta" data-caja-action="openPayModal" data-caja-args="[${Number(o.id)}]">Conciliar pago recibido · ${escapeCajaHtml(formatOrderPaymentAmount(o))}</button>`
            : physicalPaymentAtDoor
              ? `<span class="caja-delivery-status">El cliente paga al recibir. Caja concilia el importe cuando regrese el repartidor.</span>`
            : o.estado_pago === "PAGADO"
              ? assignedCourier
                ? `<span class="badge">Repartidor en ruta: ${escapeCajaHtml(o.estado_delivery)}</span>`
                : `<a class="btn btn-outline" href="/static/admin/index.html#tab-usuarios">Crear usuario con rol Repartidor</a>`
              : `<button class="btn btn-outline" data-caja-action="openPayModal" data-caja-args="[${Number(o.id)}]">Cobrar antes de asignar</button>`}
        </div>
      </div>
    `;
  }).join('');
}

async function assignDeliveryOrder(orderId) {
  const courierId = Number(document.getElementById(`courier-${orderId}`)?.value);
  if (!courierId) {
    showToast("Selecciona un repartidor activo.", "warning");
    return;
  }
  try {
    const response = await fetch(`/api/v1/delivery/despacho/pedidos/${orderId}/asignar`, {
      method: "POST",
      headers: Auth.getHeaders(),
      body: JSON.stringify({ repartidor_id: courierId })
    });
    if (!response.ok) {
      const error = await response.json();
      throw new Error(error.detail || "No se pudo asignar el pedido.");
    }
    showToast(`Pedido #${orderId} asignado.`, "success");
    await renderDeliverysQueue();
  } catch (error) {
    showToast(error.message, "danger");
  }
}

let dispatchedDessertIds = new Set(JSON.parse(localStorage.getItem("dispatched_desserts") || "[]"));

function toggleDessertDispatched(itemId) {
  if (dispatchedDessertIds.has(itemId)) {
    dispatchedDessertIds.delete(itemId);
    showToast("Postre marcado como pendiente.", "info");
  } else {
    dispatchedDessertIds.add(itemId);
    showToast("Postre marcado como despachado por caja.", "success");
  }
  localStorage.setItem("dispatched_desserts", JSON.stringify(Array.from(dispatchedDessertIds)));
  renderDessertPrepQueue();
}

function renderDessertPrepQueue() {
  const container = document.getElementById("postres-grid-list");
  if (!container) return;

  const dessertItems = [];
  pendingOrders.concat(paidOrders).forEach(order => {
    if (!order.detalles) return;
    order.detalles.forEach(d => {
      const prodName = (d.producto ? d.producto.nombre : (d.nombre || '')).toLowerCase();
      const catName = (d.producto && d.producto.categoria ? d.producto.categoria.nombre : '').toLowerCase();
      const isDessert = catName.includes("postre") || 
                        prodName.includes("postre") || 
                        prodName.includes("helado") || 
                        prodName.includes("malteada") || 
                        prodName.includes("torta") || 
                        prodName.includes("pie") || 
                        prodName.includes("marquesa") || 
                        prodName.includes("brownie") || 
                        prodName.includes("sundae");

      if (isDessert) {
        dessertItems.push({ order, item: d });
      }
    });
  });

  if (document.getElementById("postres-queue-count")) {
    const pendingCount = dessertItems.filter(i => !dispatchedDessertIds.has(i.item.id)).length;
    document.getElementById("postres-queue-count").innerText = `${pendingCount} Postres Pendientes (${dessertItems.length} Total)`;
  }

  if (dessertItems.length === 0) {
    container.innerHTML = `
      <div class="caja-dessert-empty">
        <span class="caja-empty-icon">${cajaIcon("cake-slice")}</span>
        <h3>No hay postres solicitados actualmente</h3>
        <p>Todos los postres de comandas activas han sido controlados por la cajera.</p>
      </div>
    `;
    return;
  }

  let html = "";
  dessertItems.forEach(({ order, item }) => {
    const isDispatched = dispatchedDessertIds.has(item.id);
    const prodName = item.producto ? item.producto.nombre : 'Postre';

    html += `
      <div class="card fade-in caja-dessert-card ${isDispatched ? 'is-dispatched' : ''}">
        <div class="caja-card-header">
          <strong class="caja-dessert-title">${cajaIcon("cake-slice")} Comanda #${Number(order.id)} - ${escapeCajaHtml(order.numero_mesa)}</strong>
          <span class="badge ${isDispatched ? 'caja-dessert-status--done' : 'caja-dessert-status--pending'}">
            ${isDispatched ? `${cajaIcon("circle-check")} DESPACHADO` : `${cajaIcon("clock-3")} POR DESPACHAR`}
          </span>
        </div>
        <div class="caja-dessert-item">
          ${Number(item.cantidad)}x ${escapeCajaHtml(prodName)}
        </div>
        <p class="caja-dessert-destination">
          <strong>Cliente / Destino:</strong> ${escapeCajaHtml(order.nombre_cliente_delivery || order.nombre_factura || 'Comensal')} (${escapeCajaHtml(order.tipo)})
        </p>
        ${item.observaciones ? `<div class="caja-dessert-note">${cajaIcon("circle-alert")} Nota: ${escapeCajaHtml(item.observaciones)}</div>` : ''}
        
        <button class="btn ${isDispatched ? 'btn-outline' : 'btn-cta'} caja-dessert-action" data-caja-action="toggleDessertDispatched" data-caja-args="[${Number(item.id)}]">
          ${isDispatched ? `${cajaIcon("refresh-cw")} DESMARCAR Y VOLVER A PENDIENTE` : `${cajaIcon("cake-slice")} MARCAR POSTRE DESPACHADO EN CAJA`}
        </button>
      </div>
    `;
  });

  container.innerHTML = html;
}

async function loadPosCategories() {
  try {
    const res = await fetch("/api/v1/cliente/categorias");
    if (res.ok) {
      posCategories = await res.json();
    }
  } catch (err) {
    console.error(err);
  }

  if (!posCategories || posCategories.length === 0) {
    posCategories = [
      { id: 1, nombre: "Hamburguesas" },
      { id: 2, nombre: "Hot Dogs" },
      { id: 3, nombre: "Papas" },
      { id: 4, nombre: "Bebidas" },
      { id: 6, nombre: "Postres" }
    ];
  }

  renderPosCategorySidebar();
}

function renderPosCategorySidebar() {
  const container = document.getElementById("mc-cat-sidebar");
  if (!container) return;

  const catIcons = {
    "Hamburguesas": "utensils",
    "Hot Dogs": "utensils",
    "Papas": "utensils",
    "Bebidas": "wallet",
    "Alitas": "utensils",
    "Postres": "cake-slice",
    "Combos": "gift",
    "Extras": "sparkles"
  };

  let html = `
    <button type="button" class="mc-cat-btn ${selectedCategoryFilter === null ? 'active' : ''}" data-caja-action="filterCategoryPos" data-caja-args="[null]">
      <span class="icon">${cajaIcon("flame")}</span>
      <span>TODOS</span>
    </button>
    <button type="button" class="mc-cat-btn ${selectedCategoryFilter === '__COMBOS__' ? 'active' : ''}" data-caja-action="filterCategoryPos" data-caja-args='["__COMBOS__"]'>
      <span class="icon">${cajaIcon("gift")}</span>
      <span>COMBOS</span>
    </button>
  `;

  posCategories.forEach(c => {
    const icon = catIcons[c.nombre] || "utensils";
    html += `
      <button type="button" class="mc-cat-btn ${selectedCategoryFilter === c.id ? 'active' : ''}" data-caja-action="filterCategoryPos" data-caja-args="[${Number(c.id)}]">
        <span class="icon">${cajaIcon(icon)}</span>
        <span>${escapeCajaHtml(c.nombre).toUpperCase()}</span>
      </button>
    `;
  });

  container.innerHTML = html;
}

function filterCategoryPos(catId) {
  selectedCategoryFilter = catId;
  renderPosCategorySidebar();
  renderPosTouchProducts();
  
  const catObj = posCategories.find(c => c.id === catId);
  const label = document.getElementById("mc-cat-title-label");
  if (label) {
    label.innerText = catId === "__COMBOS__"
      ? "Combos y Promociones de Precio Global"
      : (catObj ? `Categoría: ${catObj.nombre}` : "Mostrando Menú Completo");
  }
}

async function loadPosPromos() {
  try {
    const res = await fetch("/api/v1/cliente/promociones");
    if (res.ok) {
      const all = await res.json();
      posPromos = Array.isArray(all) ? all.filter(p => p && Number(p.precio_global) > 0 && Array.isArray(p.productos) && p.productos.length) : [];
      if (selectedCategoryFilter === "__COMBOS__") renderPosTouchProducts();
    }
  } catch (err) {
    console.warn("No se pudieron cargar promos POS:", err);
  }
}

function addPosPromoBundle(promoId) {
  const promo = posPromos.find(p => Number(p.id) === Number(promoId));
  if (!promo) return;
  const products = promo.productos.map(lp => allProductsPos.find(ap => Number(ap.id) === Number(lp.id)) || lp);
  const missing = products.find(p => !p.disponible || Number(p.stock || 0) < 1);
  if (missing) {
    showToast(`"${missing.nombre}" no tiene stock suficiente para este combo.`, "warning");
    return;
  }
  const seq = Date.now() + Math.floor(Math.random() * 1000);
  const globalTarget = Number(promo.precio_global);
  const baseSum = products.reduce((s, p) => s + Number(p.precio_promocion || p.precio || 0), 0);
  let running = 0;
  products.forEach((p, idx) => {
    const reg = Number(p.precio_promocion || p.precio || 0);
    const alloc = idx === products.length - 1
      ? Math.round((globalTarget - running) * 100) / 100
      : Math.round((baseSum > 0 ? globalTarget * (reg / baseSum) : globalTarget / products.length) * 100) / 100;
    running += alloc;
    posCart.push({
      producto_id: Number(p.id),
      nombre: `${p.nombre} (${promo.titulo})`,
      precio_unitario: alloc,
      cantidad: 1,
      subtotal: alloc,
      opciones: [],
      extras: [],
      observaciones: `Combo ${promo.titulo}`,
      promo_id: Number(promo.id),
      promo_tipo: promo.tipo_promocion === "combo" ? "combo" : "promo",
      promo_titulo: String(promo.titulo || "Combo"),
      promo_bundle_seq: seq
    });
  });
  renderPosTicket();
  showToast(`Combo "${promo.titulo}" agregado ($${globalTarget.toFixed(2)}).`, "success");
}

async function loadPosProducts() {
  try {
    const res = await fetch("/api/v1/cliente/productos");
    if (!res.ok) throw new Error("No se pudo cargar el catálogo real de productos.");
    allProductsPos = await res.json();
  } catch (err) {
    console.error(err);
    allProductsPos = [];
    showToast(err.message, "danger");
  }
  renderPosTouchProducts();
  loadFrequentPosProducts();
}

function filterProductsPos() {
  const query = document.getElementById("mc-search-input").value.toLowerCase();
  renderPosTouchProducts(query);
}

function renderPosTouchProducts(query = "") {
  const container = document.getElementById("mc-products-touch-grid");
  if (!container) return;

  if (selectedCategoryFilter === "__COMBOS__") {
    const comboCards = (posPromos || []).filter(p => !query || String(p.titulo || "").toLowerCase().includes(query)).map(p => {
      const img = p.banner_url || "/static/img/logo.png";
      return `
        <div class="mc-product-touch-card caja-promo-card" role="button" tabindex="0" aria-label="Agregar combo ${escapeCajaHtml(p.titulo)}" data-caja-action="addPosPromoBundle" data-caja-args="[${Number(p.id)}]">
          <img src="${escapeCajaHtml(img)}" alt="${escapeCajaHtml(p.titulo)}" data-fallback-src="/static/img/logo.png">
          <div class="mc-product-title">${cajaIcon("gift")} ${escapeCajaHtml(p.titulo)}</div>
          <div class="mc-product-price">${formatPriceDual(Number(p.precio_global))}</div>
          <small class="caja-promo-meta">${p.productos.length} productos · Precio global</small>
        </div>
      `;
    }).join("");
    container.innerHTML = comboCards || `<p class="caja-empty-state">No hay combos de precio global configurados.</p>`;
    return;
  }

  let filtered = allProductsPos;
  if (selectedCategoryFilter !== null) {
    filtered = filtered.filter(p => p.categoria_id === selectedCategoryFilter);
  }

  if (query) {
    filtered = filtered.filter(p => p.nombre.toLowerCase().includes(query));
  }

  let html = "";
  filtered.forEach(p => {
    const img = p.imagen_url || "https://images.unsplash.com/photo-1568901346375-23c9450c58cd?w=500";
    const price = p.precio_promocion || p.precio;
    html += `
      <div class="mc-product-touch-card caja-product-card" role="button" tabindex="0" aria-label="Agregar ${escapeCajaHtml(p.nombre)} al ticket" data-product-id="${Number(p.id)}">
        <img src="${escapeCajaHtml(img)}" alt="${escapeCajaHtml(p.nombre)}" data-fallback-src="/static/img/logo.png">
        <div class="mc-product-title">${escapeCajaHtml(p.nombre)}</div>
        <div class="mc-product-price">${formatPriceDual(price)}</div>
        <button type="button" data-customize-product="${Number(p.id)}" aria-label="Personalizar ${escapeCajaHtml(p.nombre)}" class="caja-product-customize" title="Personalizar ingredientes">
          ${cajaIcon("settings-2")} Personalizar
        </button>
      </div>
    `;
  });

  container.innerHTML = html || `<p class="caja-empty-state">No hay productos disponibles para vender.</p>`;
  container.querySelectorAll(".mc-product-touch-card").forEach(card => {
    const productId = card.dataset.productId;
    card.addEventListener("click", () => addPosItemDirect(productId));
    const customizeButton = card.querySelector("[data-customize-product]");
    if (customizeButton) {
      customizeButton.addEventListener("click", event => {
        event.stopPropagation();
        addPosItem(productId);
      });
    }
  });
}

async function loadFrequentPosProducts() {
  const section = document.getElementById("pos-frequent-products");
  const container = document.getElementById("pos-frequent-products-list");
  if (!section || !container) return;
  try {
    const response = await fetch("/api/v1/caja/productos-frecuentes", { headers: Auth.getHeaders() });
    if (!response.ok) throw new Error("No se pudieron cargar los productos frecuentes.");
    frequentPosProducts = await response.json();
    const availableProducts = frequentPosProducts
      .map(item => ({ item, product: allProductsPos.find(product => product.id === item.id) }))
      .filter(entry => entry.product);
    section.style.display = availableProducts.length ? "block" : "none";
    container.replaceChildren(...availableProducts.map(({ item, product }) => {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "mc-mode-btn";
      button.textContent = `${product.nombre} · ${item.unidades_vendidas} ventas`;
      button.addEventListener("click", () => addPosItemDirect(product.id));
      return button;
    }));
  } catch (error) {
    console.error(error);
    section.style.display = "none";
  }
}

// Adición rápida de un producto al ticket de caja.
function addPosItemDirect(prodId) {
  const p = allProductsPos.find(item => String(item.id) === String(prodId));
  if (!p) {
    showToast("Producto no encontrado", "warning");
    return;
  }

  const basePrice = p.precio_promocion || p.precio;

  const existing = posCart.find(i => i.producto_id === p.id && (!i.opciones || i.opciones.length === 0) && !i.observaciones);
  if (existing) {
    existing.cantidad += 1;
    existing.subtotal = existing.cantidad * existing.precio_unitario;
  } else {
    posCart.push({
      producto_id: p.id,
      nombre: p.nombre,
      precio_unitario: basePrice,
      cantidad: 1,
      subtotal: basePrice,
      opciones: [],
      observaciones: ""
    });
  }

  renderPosCart();
  showToast(`+1 ${p.nombre} agregado al ticket`, "success");
}

/* ==================== MCDONALD'S CUSTOMIZATION MODAL ==================== */
let editingPosItemIndex = null;

function addPosItem(prodId) {
  const p = allProductsPos.find(item => String(item.id) === String(prodId));
  if (!p) {
    showToast("No se pudo cargar el producto para personalizarlo.", "danger");
    return;
  }

  editingPosItemIndex = null;
  currentCustomizingProduct = p;
  currentCustomizingQty = 1;
  renderPosCustomization(p, [], [], "");
  openModal("pos-customization-modal");
}

function parsePosProductList(value) {
  if (!value) return [];
  try {
    const parsed = typeof value === "string" ? JSON.parse(value) : value;
    return Array.isArray(parsed) ? parsed : [];
  } catch (error) {
    console.error("La configuración de personalización del producto no es válida.", error);
    return [];
  }
}

function renderPosCustomization(product, selectedOptions, selectedExtras, notes) {
  document.getElementById("pos-cust-title").textContent = `PERSONALIZAR: ${product.nombre}`;
  document.getElementById("pos-cust-desc").textContent = product.descripcion || "";
  document.getElementById("pos-cust-img").src = product.imagen_url || "";
  document.getElementById("pos-cust-price").innerHTML = formatPriceDual(product.precio_promocion || product.precio || 0);
  document.getElementById("pos-cust-qty").textContent = String(currentCustomizingQty);
  document.getElementById("pos-cust-notes").value = notes || "";

  const ingredients = parsePosProductList(product.ingredientes_json)
    .filter(ingredient => typeof ingredient === "string");
  let html = "";
  if (ingredients.length) {
    html += `<div class="caja-custom-section-title">${cajaIcon("minus")} REMOVER INGREDIENTES</div>`;
    html += ingredients.map(ingredient => {
      const option = `Sin ${ingredient}`;
      const checked = selectedOptions.includes(option) ? "checked" : "";
      return `<label class="caja-custom-option">
        <span>${escapeCajaHtml(option)}</span><input type="checkbox" class="pos-dyn-ing-no" value="${escapeCajaHtml(option)}" ${checked}>
      </label>`;
    }).join("");
  }

  const extras = parsePosProductList(product.extras_json).filter(extra =>
    extra && typeof extra.nombre === "string" && Number.isFinite(Number(extra.precio)) && Number(extra.precio) >= 0
  );
  if (extras.length) {
    html += `<div class="caja-custom-section-title caja-custom-section-title--spaced">${cajaIcon("sparkles")} EXTRAS OPCIONALES</div>`;
    html += extras.map(extra => {
      const checked = selectedExtras.includes(extra.nombre) ? "checked" : "";
      return `<label class="caja-custom-option">
        <span>${escapeCajaHtml(extra.nombre)} (+${formatPriceDual(Number(extra.precio))})</span>
        <input type="checkbox" class="pos-dyn-extra" value="${escapeCajaHtml(extra.nombre)}" ${checked}>
      </label>`;
    }).join("");
  } else {
    html += `<p class="caja-muted-text">Este producto no tiene extras configurados.</p>`;
  }
  document.getElementById("pos-cust-ingredients-container").innerHTML = html;
}

function openEditTicketItemModal(idx) {
  const item = posCart[idx];
  if (!item) {
    showToast("El producto ya no está en el ticket. Actualiza el pedido e inténtalo de nuevo.", "warning");
    return;
  }

  editingPosItemIndex = idx;
  const p = allProductsPos.find(prod => String(prod.id) === String(item.producto_id));
  if (!p) {
    showToast("No se pudo cargar la configuración actual del producto.", "danger");
    return;
  }
  currentCustomizingProduct = p;
  currentCustomizingQty = item.cantidad;
  renderPosCustomization(p, item.opciones || [], item.extras || [], item.observaciones || "");
  openModal("pos-customization-modal");
}

function adjustPosCustQty(delta) {
  currentCustomizingQty = Math.max(1, currentCustomizingQty + delta);
  document.getElementById("pos-cust-qty").innerText = currentCustomizingQty;
}

function confirmAddPosCustomizedItem() {
  if (!currentCustomizingProduct) return;

  const basePrice = currentCustomizingProduct.precio_promocion || currentCustomizingProduct.precio || 0;
  let opts = [];
  const selectedExtras = [];

  document.querySelectorAll(".pos-dyn-ing-no:checked").forEach(cb => {
    opts.push(cb.value);
  });
  document.querySelectorAll(".pos-dyn-extra:checked").forEach(input => selectedExtras.push(input.value));
  const configuredExtras = parsePosProductList(currentCustomizingProduct.extras_json);
    const configuredPrices = new Map(configuredExtras.map(extra => [extra.nombre, Number(extra.precio)]));
  if (selectedExtras.some(name => !configuredPrices.has(name))) {
    showToast("Uno de los extras ya no está disponible. Actualiza el menú e inténtalo de nuevo.", "danger");
    return;
  }
  const extraPrice = selectedExtras.reduce((sum, name) => sum + configuredPrices.get(name), 0);

  const notes = document.getElementById("pos-cust-notes")?.value.trim();
  const unitPrice = basePrice + extraPrice;

  if (editingPosItemIndex !== null && posCart[editingPosItemIndex]) {
    posCart[editingPosItemIndex].cantidad = currentCustomizingQty;
    posCart[editingPosItemIndex].precio_unitario = unitPrice;
    posCart[editingPosItemIndex].subtotal = unitPrice * currentCustomizingQty;
    posCart[editingPosItemIndex].opciones = opts;
    posCart[editingPosItemIndex].extras = selectedExtras;
    posCart[editingPosItemIndex].observaciones = notes;
    editingPosItemIndex = null;
  } else {
    posCart.push({
      producto_id: currentCustomizingProduct.id,
      nombre: currentCustomizingProduct.nombre,
      precio_unitario: unitPrice,
      cantidad: currentCustomizingQty,
      subtotal: unitPrice * currentCustomizingQty,
      opciones: opts,
      extras: selectedExtras,
      observaciones: notes
    });
  }

  closeModal("pos-customization-modal");
  renderPosTicket();
  showToast("Personalización guardada en el ticket.", "success");
}

function renderPosCart() {
  renderPosTicket();
}

async function loadPosTables() {
  const select = document.getElementById("pos-mesa-select");
  const availability = document.getElementById("pos-table-availability");
  if (!select || !availability) return;

  try {
    const response = await fetch("/api/v1/mesero/mesas", { headers: Auth.getHeaders() });
    const body = await response.json();
    if (!response.ok) throw new Error(body.detail || "No se pudo consultar la disponibilidad de mesas.");
    if (!Array.isArray(body)) throw new Error("La respuesta de mesas no tiene el formato esperado.");

    posTables = body;
    const selectedBeforeRefresh = select.value;
    const availableTables = posTables.filter(table => table.estado === "LIBRE");
    select.replaceChildren();
    const placeholder = document.createElement("option");
    placeholder.value = "";
    placeholder.textContent = availableTables.length ? "Selecciona una mesa disponible" : "No hay mesas disponibles";
    select.append(placeholder);

    availableTables.forEach(table => {
      const option = document.createElement("option");
      option.value = String(table.numero_mesa);
      option.textContent = `Mesa ${table.numero_mesa} · ${table.zona || "Salón"} · ${Number(table.capacidad) || 0} puestos`;
      select.append(option);
    });
    select.disabled = availableTables.length === 0;
    select.value = availableTables.some(table => String(table.numero_mesa) === selectedBeforeRefresh)
      ? selectedBeforeRefresh
      : "";

    const statusLabels = {
      LIBRE: "Disponible",
      OCUPADA: "Ocupada",
      RESERVADA: "Reservada",
      PENDIENTE_LIMPIEZA: "Pendiente de limpieza",
      EN_LIMPIEZA: "En limpieza",
    };
    availability.replaceChildren();
    if (!posTables.length) {
      availability.textContent = "No hay mesas registradas.";
    } else {
      posTables.forEach(table => {
        const chip = document.createElement("span");
        const state = statusLabels[table.estado] || "No disponible";
        chip.className = `pos-table-status-chip ${
          table.estado === "LIBRE" ? "is-free" :
            table.estado === "OCUPADA" ? "is-occupied" : "is-unavailable"
        }`;
        chip.textContent = `Mesa ${table.numero_mesa}: ${state}`;
        availability.append(chip);
      });
    }

    if (currentOrderType === "mesa" && !select.value && availableTables.length === 0) {
      availability.setAttribute("aria-label", "No hay mesas disponibles para nuevos pedidos");
    }
  } catch (error) {
    console.error("No se pudo cargar el estado de las mesas:", error);
    select.replaceChildren(new Option("No se pudo cargar la disponibilidad", ""));
    select.disabled = true;
    availability.textContent = error.message || "No se pudo cargar la disponibilidad de mesas.";
  }
}

/* ==================== ACTIVE TICKET & CART LOGIC ==================== */
function setPosOrderType(type) {
  currentOrderType = type;
  document.getElementById("type-btn-llevar").classList.toggle("active", type === 'llevar');
  document.getElementById("type-btn-mesa").classList.toggle("active", type === 'mesa');
  document.getElementById("type-btn-delivery").classList.toggle("active", type === 'delivery');

  const mesaInput = document.getElementById("pos-mesa-input");
  const mesaPicker = document.getElementById("pos-mesa-picker");
  const mesaReferenceLabel = document.getElementById("pos-mesa-reference-label");
  const isTableOrder = type === "mesa";
  if (mesaPicker) mesaPicker.hidden = !isTableOrder;
  if (mesaInput) mesaInput.hidden = isTableOrder;
  if (mesaReferenceLabel) mesaReferenceLabel.hidden = isTableOrder;
  if (type === 'llevar') mesaInput.value = "Mostrador";
  else if (type === 'delivery') mesaInput.value = "Delivery A Domicilio";
  document.getElementById("pos-delivery-details").hidden = type !== "delivery";

  renderPosTicket();
}

function setPosPaymentMethod(method) {
  if (method === "Pago Móvil" && tasaCambioBs === null) {
    showToast("Pago Móvil requiere una tasa BCV válida para cobrar en bolívares.", "warning");
    return;
  }
  currentPaymentMethod = method === "Tarjeta" ? "Punto de Venta" : method;
  document.getElementById("pay-btn-Efectivo").classList.toggle("active", method === 'Efectivo');
  document.getElementById("pay-btn-Tarjeta").classList.toggle("active", method === 'Tarjeta' || method === "Punto de Venta");
  document.getElementById("pay-btn-Pago Móvil").classList.toggle("active", method === 'Pago Móvil');
  const cashGroup = document.getElementById("pos-cash-received-group");
  if (cashGroup) cashGroup.hidden = (method !== 'Efectivo');
  if (method === "Pago Móvil" && tasaCambioBs !== null) {
    document.getElementById("pos-currency-select").value = "VES";
  }
  calcPosChange();
}

function updatePosItemQty(idx, delta) {
  posCart[idx].cantidad += delta;
  if (posCart[idx].cantidad <= 0) {
    posCart.splice(idx, 1);
  } else {
    posCart[idx].subtotal = posCart[idx].cantidad * posCart[idx].precio_unitario;
  }
  renderPosTicket();
}

function removePosItem(idx) {
  posCart.splice(idx, 1);
  renderPosTicket();
}

function clearPosCart() {
  posCart = [];
  renderPosTicket();
}

function jumpToPosTicket() {
  document.getElementById("pos-ticket-panel")?.scrollIntoView({ behavior: "smooth", block: "start" });
}

function renderPosTicket() {
  const container = document.getElementById("pos-ticket-items-list");
  const mobileBadge = document.getElementById("pos-mobile-ticket-count");
  if (mobileBadge) {
    mobileBadge.textContent = String(posCart.reduce((acc, it) => acc + (Number(it.cantidad) || 0), 0));
  }
  if (posCart.length === 0) {
    if (container) container.innerHTML = `<p class="caja-ticket-empty">Toca productos a la izquierda para armar el pedido presencial.</p>`;
    if (document.getElementById("pos-subtotal")) document.getElementById("pos-subtotal").innerHTML = "$0.00";
    if (document.getElementById("pos-tax")) document.getElementById("pos-tax").innerHTML = "$0.00";
    if (document.getElementById("pos-extra")) document.getElementById("pos-extra").innerHTML = "$0.00";
    if (document.getElementById("pos-tip-display")) document.getElementById("pos-tip-display").innerHTML = formatPriceDual(posTipAmount);
    if (document.getElementById("pos-total")) document.getElementById("pos-total").innerHTML = "$0.00";
    if (document.getElementById("pos-received-input")) document.getElementById("pos-received-input").value = "";
    if (document.getElementById("pos-change-lbl")) document.getElementById("pos-change-lbl").textContent = "Cambio: $0.00";
    return;
  }

  let subtotal = 0.0;
  let html = "";
  posCart.forEach((item, idx) => {
    subtotal += item.subtotal;
    html += `
      <div class="mc-ticket-row caja-ticket-row">
        <div class="caja-ticket-item-content">
          <strong class="caja-ticket-item-name">${escapeCajaHtml(item.nombre)}</strong><br>
          ${item.opciones && item.opciones.length > 0 ? `<small class="caja-ticket-item-options">${cajaIcon("settings-2")} ${escapeCajaHtml(item.opciones.join(', '))}</small>` : ''}
          <small class="caja-ticket-item-price">${formatPriceDual(item.precio_unitario)} x ${Number(item.cantidad)}</small><br>
          <button class="caja-ticket-customize" data-caja-action="openEditTicketItemModal" data-caja-args="[${idx}]">${cajaIcon("settings-2")} Personalizar / Nota</button>
        </div>
        <div class="caja-ticket-controls">
          <button class="caja-ticket-quantity" data-caja-action="updatePosItemQty" data-caja-args="[${idx},-1]" aria-label="Reducir cantidad">-</button>
          <strong class="caja-ticket-quantity-value">${Number(item.cantidad)}</strong>
          <button class="caja-ticket-quantity" data-caja-action="updatePosItemQty" data-caja-args="[${idx},1]" aria-label="Aumentar cantidad">+</button>
          <button class="caja-ticket-remove" data-caja-action="removePosItem" data-caja-args="[${idx}]" aria-label="Quitar producto">&times;</button>
        </div>
      </div>
    `;
  });

  const tax = subtotal * (posTaxRate / 100);
  const extraFee = getPosExtraFee();
  const tipAmount = Math.round(posTipAmount * 100) / 100;
  const total = subtotal + tax + extraFee + tipAmount;

  if (container) container.innerHTML = html;
  if (document.getElementById("pos-subtotal")) document.getElementById("pos-subtotal").innerHTML = formatPriceDual(subtotal);
  if (document.getElementById("pos-tax")) document.getElementById("pos-tax").innerHTML = formatPriceDual(tax);
  if (document.getElementById("pos-extra")) document.getElementById("pos-extra").innerHTML = formatPriceDual(extraFee);
  if (document.getElementById("pos-tip-display")) document.getElementById("pos-tip-display").innerHTML = formatPriceDual(tipAmount);
  if (document.getElementById("pos-total")) document.getElementById("pos-total").innerHTML = formatPriceDual(total);

  calcPosChange();
}

function setPosTipAmount(amount) {
  const parsedAmount = Number(amount);
  posTipAmount = Number.isFinite(parsedAmount) && parsedAmount >= 0
    ? Math.round(parsedAmount * 100) / 100
    : 0;
  const input = document.getElementById("pos-tip-amount");
  if (input) input.value = posTipAmount.toFixed(2);
  renderPosTicket();
}

function setPosTipAmountFromInput() {
  const input = document.getElementById("pos-tip-amount");
  if (!input) return;
  if (input.value.trim() === "") {
    posTipAmount = 0;
  } else {
    const parsedAmount = Number(input.value);
    if (!Number.isFinite(parsedAmount) || parsedAmount < 0) {
      posTipAmount = 0;
      input.value = "0.00";
    } else {
      posTipAmount = Math.round(parsedAmount * 100) / 100;
    }
  }
  renderPosTicket();
}

function normalizePosTipAmount() {
  const input = document.getElementById("pos-tip-amount");
  if (!input) return;
  input.value = posTipAmount.toFixed(2);
}

function getPosCurrentTotalDue() {
  const subtotal = posCart.reduce((sum, item) => sum + item.subtotal, 0);
  const tax = subtotal * (posTaxRate / 100);
  const extraFee = getPosExtraFee();
  const tipAmount = Math.round(posTipAmount * 100) / 100;
  return subtotal + tax + extraFee + tipAmount;
}

function setPosExactCash() {
  const total = getPosCurrentTotalDue();
  const currency = document.getElementById("pos-currency-select")?.value || "USD";
  const due = currency === "VES" && tasaCambioBs ? total * tasaCambioBs : total;
  const input = document.getElementById("pos-received-input");
  if (input) {
    input.value = due.toFixed(2);
    calcPosChange();
  }
}

function setPosQuickCash(billAmount) {
  const input = document.getElementById("pos-received-input");
  if (input) {
    input.value = Number(billAmount).toFixed(2);
    calcPosChange();
  }
}

function calcPosChange() {
  const total = getPosCurrentTotalDue();

  const currency = document.getElementById("pos-currency-select")?.value || "USD";
  const received = Number.parseFloat(document.getElementById("pos-received-input")?.value || "0");
  const receivedLabel = document.getElementById("pos-received-label");
  const changeLabel = document.getElementById("pos-change-lbl");
  if (receivedLabel) receivedLabel.textContent = `Monto recibido (${currency === "VES" ? "Bs." : "USD"}):`;
  if (currency === "VES" && (!Number.isFinite(tasaCambioBs) || tasaCambioBs <= 0)) {
    if (changeLabel) changeLabel.textContent = "Tasa BCV no disponible";
    return;
  }
  const totalDue = currency === "VES" ? total * tasaCambioBs : total;
  const change = Math.max(0, (Number.isFinite(received) ? received : 0) - totalDue);
  const changeText = currency === "VES"
    ? `Bs. ${change.toFixed(2)} ($${(change / tasaCambioBs).toFixed(2)})`
    : `$${change.toFixed(2)}${tasaCambioBs ? ` (Bs. ${(change * tasaCambioBs).toFixed(2)})` : ""}`;
  if (changeLabel) changeLabel.textContent = `Cambio: ${changeText}`;
}

function getPosExtraFee() {
  if (currentOrderType === "llevar") return posPackageFee;
  if (currentOrderType === "delivery") return posDeliveryFee;
  return 0;
}

async function submitPosOrderFast() {
  if (isSubmittingPosFast) return;
  if (posCart.length === 0) {
    showToast("Toca al menos 1 producto para armar el pedido presencial.", "warning");
    return;
  }

  const subtotal = posCart.reduce((sum, item) => sum + item.subtotal, 0);
  const tax = subtotal * (posTaxRate / 100);
  const extraFee = getPosExtraFee();
  const tipAmount = Math.round(posTipAmount * 100) / 100;
  const total = subtotal + tax + extraFee + tipAmount;
  const currency = document.getElementById("pos-currency-select")?.value || "USD";
  if (currentPaymentMethod === "Pago Móvil" && currency !== "VES") {
    showToast("Pago Móvil debe cobrarse en bolívares.", "warning");
    return;
  }
  if (currency === "VES" && tasaCambioBs === null) {
    showToast("No hay una tasa BCV válida para cobrar en bolívares.", "warning");
    return;
  }
  const totalDue = currency === "VES" ? total * tasaCambioBs : total;
  const selectedCustomerName = selectedCustomerPos ? (selectedCustomerPos.nombre || selectedCustomerPos.name || "") : "";
  const selectedCustomerPhone = selectedCustomerPos?.telefono || "";
  const mesa = currentOrderType === "mesa"
    ? document.getElementById("pos-mesa-select")?.value || ""
    : document.getElementById("pos-mesa-input")?.value || "Mostrador";
  if (currentOrderType === "mesa" && !mesa) {
    const hasAvailableTables = posTables.some(table => table.estado === "LIBRE");
    showToast(
      hasAvailableTables
        ? "Selecciona una mesa disponible para continuar."
        : "No hay mesas disponibles. Revisa el estado de mesas antes de crear el pedido.",
      "warning"
    );
    return;
  }
  const deliveryName = document.getElementById("pos-delivery-name")?.value.trim() || selectedCustomerName;
  const deliveryAddress = document.getElementById("pos-delivery-address")?.value.trim() || "";
  const deliveryPhone = document.getElementById("pos-delivery-phone")?.value.trim() || selectedCustomerPhone;
  const received = Number.parseFloat(document.getElementById("pos-received-input")?.value || "0");
  if (currentOrderType === "delivery" && (!deliveryName || !deliveryAddress || !deliveryPhone)) {
    showToast("Para crear un delivery indica nombre, dirección y teléfono de contacto.", "warning");
    return;
  }
  if (!Number.isFinite(received) || received < totalDue) {
    showToast(`El monto recibido debe ser al menos ${currency === "VES" ? "Bs. " : "$"}${totalDue.toFixed(2)}.`, "warning");
    return;
  }

  const posPromoMap = new Map();
  const seenSeqs = new Set();
  posCart.forEach(item => {
    if (item.promo_id && item.promo_bundle_seq && !seenSeqs.has(item.promo_bundle_seq)) {
      seenSeqs.add(item.promo_bundle_seq);
      posPromoMap.set(Number(item.promo_id), (posPromoMap.get(Number(item.promo_id)) || 0) + 1);
    }
  });
  const payload = {
    numero_mesa: mesa,
    tipo: currentOrderType,
    metodo_pago: currentPaymentMethod,
    moneda_pago: currency,
    cliente_id: selectedCustomerPos ? Number(selectedCustomerPos.id) : null,
    monto_recibido: received,
    propina: tipAmount,
    nit_cliente: document.getElementById("pay-nit-input")?.value.trim() || "CF",
    nombre_factura: currentOrderType === "delivery"
      ? deliveryName
      : document.getElementById("pay-nombre-input")?.value.trim()
        || (selectedCustomerName || "Consumidor Final"),
    nombre_cliente_delivery: currentOrderType === "delivery"
      ? deliveryName
      : (selectedCustomerName || "Cliente Presencial"),
    telefono_delivery: currentOrderType === "delivery"
      ? deliveryPhone
      : (selectedCustomerPhone || null),
    direccion_delivery: currentOrderType === "delivery" ? deliveryAddress : null,
    detalles: posCart.map(item => ({
      producto_id: item.producto_id,
      cantidad: item.cantidad,
      personalizaciones: {
        opciones: item.opciones.filter(option => !String(option).startsWith("Nota: ")),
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
      },
      observaciones: item.observaciones || null,
    })),
    promociones: Array.from(posPromoMap.entries()).map(([promocion_id, cantidad]) => ({ promocion_id, cantidad }))
  };

  isSubmittingPosFast = true;
  const submitBtn = document.querySelector('button[data-caja-action="submitPosOrderFast"]');
  if (submitBtn) submitBtn.disabled = true;
  try {
    const res = await fetch("/api/v1/caja/crear-y-cobrar-rapido", {
      method: "POST",
      headers: Auth.getHeaders(),
      body: JSON.stringify(payload)
    });

    if (!res.ok) {
      const error = await res.json();
      throw new Error(error.detail || "Error al registrar comanda en caja");
    }
    const result = await res.json();
    posCart = [];
    renderPosTicket();
    const changeCurrency = result.moneda_pago === "VES" ? "Bs. " : "$";
    const deliveryCode = result.codigo_otp ? ` Código de entrega: ${result.codigo_otp}.` : "";
    const pickupCode = result.codigo_retiro ? ` Código de retiro: ${result.codigo_retiro}.` : "";
    showToast(`Factura ${result.factura_numero} emitida. Cambio: ${changeCurrency}${Number(result.cambio).toFixed(2)}.${deliveryCode}${pickupCode}`, "success");
    await Promise.all([loadShiftStatus(), loadPendingOrders(), loadPaidOrders(), loadPickupOrders()]);
    viewReceipt(result.pedido_id);
  } catch (err) {
    showToast(err.message, "danger");
  } finally {
    isSubmittingPosFast = false;
    if (submitBtn) submitBtn.disabled = false;
  }
}

/* ==================== SHIFT & QUEUE LOADERS ==================== */
async function loadShiftStatus() {
  try {
    const res = await fetch("/api/v1/caja/turno-activo", { headers: Auth.getHeaders() });
    if (res.ok) {
      activeShift = await res.json();
      renderShiftBar(true);
    } else {
      activeShift = null;
      renderShiftBar(false);
    }
  } catch (err) {
    activeShift = null;
    renderShiftBar(false);
  }
}

function renderShiftBar(isOpen) {
  const labelNumber = document.getElementById("shift-number-label");
  const labelSales = document.getElementById("shift-sales-label");
  const actionsContainer = document.getElementById("shift-actions");
  const isAdminUser = typeof Auth !== "undefined" && typeof Auth.isAdmin === "function" && Auth.isAdmin();
  const extraControls = `
    ${isAdminUser ? `<button type="button" class="btn btn-outline caja-shift-action" data-caja-action="openAdminScreensModal">${cajaIcon("monitor")} Pantallas</button>` : ""}
    <button type="button" class="btn btn-outline caja-shift-action" data-caja-action="logout">${cajaIcon("shield-check")} Salir</button>
  `;

  if (isOpen && activeShift) {
    labelNumber.innerText = `Turno #${activeShift.numero_turno} Activo`;
    labelSales.innerHTML = `Ventas: ${formatPriceDual(activeShift.total_ventas)} (${activeShift.total_pedidos} cobrados) · Efectivo esperado: $${Number(activeShift.efectivo_esperado || activeShift.monto_apertura).toFixed(2)}`;
    actionsContainer.innerHTML = `
      <button class="btn-gold caja-shift-action caja-shift-action--danger" data-caja-action="submitCerrarTurno">${cajaIcon("circle-alert")} CERRAR TURNO</button>
      <button class="btn-gold caja-shift-action" data-caja-action="openCashExpenseModal">${cajaIcon("minus")} REGISTRAR EGRESO</button>
      <button class="btn btn-outline caja-shift-action" data-caja-action="printCorteX">${cajaIcon("file-text")} CORTE X</button>
      ${extraControls}
    `;
  } else {
    labelNumber.innerText = "Caja: CERRADA";
    labelSales.innerText = "Debe abrir turno";
    actionsContainer.innerHTML = `
      <button class="btn-gold caja-shift-action" data-caja-action="openModal" data-caja-args='["open-shift-modal"]'>${cajaIcon("circle-check")} ABRIR TURNO DE CAJA</button>
      ${extraControls}
    `;
  }
}

function togglePosShiftToolbar() {
  const toolbar = document.getElementById("pos-shift-toolbar");
  const details = document.getElementById("pos-shift-details");
  const toggle = document.getElementById("pos-shift-toggle");
  const label = document.getElementById("pos-shift-toggle-label");
  if (!toolbar || !details || !toggle || !label) return;

  const expanded = details.hidden;
  details.hidden = !expanded;
  toolbar.classList.toggle("is-collapsed", !expanded);
  toggle.setAttribute("aria-expanded", String(expanded));
  label.textContent = expanded ? "Minimizar turno" : "Mostrar turno";
}

function togglePosTicketWidth() {
  const container = document.getElementById("view-pos-container");
  const toggle = document.getElementById("pos-ticket-width-toggle");
  const label = document.getElementById("pos-ticket-width-toggle-label");
  if (!container || !toggle || !label) return;

  const expanded = !container.classList.contains("pos-ticket-expanded");
  container.classList.toggle("pos-ticket-expanded", expanded);
  toggle.setAttribute("aria-expanded", String(expanded));
  label.textContent = expanded ? "Reducir" : "Ampliar";
}

function togglePosProductsMenu() {
  const container = document.getElementById("view-pos-container");
  const closeButton = document.getElementById("pos-products-menu-close");
  const openButton = document.getElementById("pos-products-menu-open");
  const widthButton = document.getElementById("pos-ticket-width-toggle");
  const widthLabel = document.getElementById("pos-ticket-width-toggle-label");
  if (!container || !closeButton || !openButton || !widthButton || !widthLabel) return;

  const collapsed = !container.classList.contains("pos-products-collapsed");
  container.classList.toggle("pos-products-collapsed", collapsed);
  container.classList.remove("pos-ticket-expanded");
  closeButton.setAttribute("aria-expanded", String(!collapsed));
  openButton.setAttribute("aria-expanded", String(!collapsed));
  openButton.hidden = !collapsed;
  widthButton.hidden = collapsed;
  widthButton.setAttribute("aria-expanded", "false");
  widthLabel.textContent = "Ampliar";
  (collapsed ? openButton : closeButton).focus();
}

async function loadPendingOrders() {
  try {
    const res = await fetch("/api/v1/caja/pedidos-pendientes", { headers: Auth.getHeaders() });
    if (res.ok) {
      pendingOrders = await res.json();
      renderPendingOrders();
      renderAppPaymentsQueue();
      renderDeliverysQueue();
    }
  } catch (err) {
    console.error(err);
  }
}

let currentQueueSearchQuery = "";

function searchPosQueueLive() {
  const input = document.getElementById("pos-queue-search-input");
  if (input) {
    currentQueueSearchQuery = input.value.trim().toLowerCase();
  }
  renderPendingOrders();
}

function renderPendingOrders() {
  const queueButton = document.getElementById("view-btn-queue");
  if (queueButton) {
    queueButton.innerHTML = `${cajaIcon("receipt")} CUENTAS Y PAGOS POR COBRAR (${pendingOrders.length})`;
  }

  const container = document.getElementById("pending-orders-list");
  if (!container) return;

  let queueOrders = pendingOrders;

  // Filtrar con la barra de búsqueda en tiempo real por ID (#104), Código cliente (CLI-XXXX) o Nombre
  if (currentQueueSearchQuery && currentQueueSearchQuery.length > 0) {
    const q = currentQueueSearchQuery.replace("#", "").replace("cli-", "").trim();
    queueOrders = queueOrders.filter(o => {
      const matchId = String(o.id) === q || String(o.id).includes(q);
      const matchMesa = (o.numero_mesa || '').toLowerCase().includes(q);
      const matchCliente = (o.nombre_cliente_delivery || o.nombre_factura || '').toLowerCase().includes(q);
      const matchMetodo = (o.metodo_pago || '').toLowerCase().includes(q);
      const matchCliCode = (o.usuario_id ? `cli-${String(o.usuario_id).padStart(4, '0')}` : '').includes(q);
      return matchId || matchMesa || matchCliente || matchMetodo || matchCliCode;
    });
  }

  if (document.getElementById("pending-count")) {
    document.getElementById("pending-count").innerText = `${queueOrders.length} En Espera`;
  }

  if (queueOrders.length === 0) {
    container.innerHTML = `
      <div class="caja-empty-state caja-queue-empty">
        <span class="caja-empty-icon">${cajaIcon("search")}</span>
        <h3>No hay cuentas o pagos pendientes que coincidan</h3>
        <p>Intenta buscar por otro ID (#104), código de cliente o nombre.</p>
      </div>
    `;
    return;
  }

  let html = "";
  queueOrders.forEach(o => {
    const isPagoMovil = o.metodo_pago && o.metodo_pago.includes("Pago Móvil");
    const isCuentaAbierta = o.modo_pago === "PAGAR_DESPUES";
    const deliveryCashDue = isPhysicalPaymentDueAtDelivery(o);
    const deliveryCashDelivered = deliveryCashDue && o.estado_delivery === "ENTREGADO" && o.estado === "ENTREGADO";

    // Formatear Lista de Productos Detallados con Precios
    let itemsHtml = "";
    if (o.detalles && o.detalles.length > 0) {
      itemsHtml = o.detalles.map(d => {
        const prodName = escapeCajaHtml(d.producto ? d.producto.nombre : (d.nombre || 'Producto'));
        const opts = d.personalizaciones
          ? escapeCajaHtml(typeof d.personalizaciones === 'string' ? d.personalizaciones : JSON.stringify(d.personalizaciones))
          : '';
        return `
          <div class="caja-order-item">
            <span><strong>${Number(d.cantidad)}x</strong> ${prodName} ${opts ? `<small>(${opts})</small>` : ''}</span>
            <span>$${Number(d.subtotal || (d.precio_unitario * d.cantidad)).toFixed(2)}</span>
          </div>
        `;
      }).join('');
    } else {
      itemsHtml = `<span class="caja-muted-text">Sin detalles de renglones.</span>`;
    }

    const clientCode = o.usuario_id ? `CLI-${String(o.usuario_id).padStart(4, '0')}` : 'CLIENTE CASUAL';
    const clientName = escapeCajaHtml(o.nombre_cliente_delivery || o.nombre_factura || 'Consumidor Final');

    html += `
      <div class="card fade-in caja-pending-order-card ${isPagoMovil ? 'is-mobile-payment' : ''}">
        <div>
          <div class="caja-order-header">
            <div>
              <div class="caja-order-id">
                ID #${Number(o.id)} <span>(${escapeCajaHtml(o.numero_mesa)})</span>
              </div>
              <small class="caja-order-customer">${cajaIcon("user-round")} ${clientName} • <span>${escapeCajaHtml(clientCode)}</span></small>
            </div>
            <span class="badge caja-order-status ${isCuentaAbierta ? 'is-open' : ''}">
              ${isCuentaAbierta ? `${cajaIcon("receipt")} CUENTA ABIERTA` : (isPagoMovil ? `${cajaIcon("smartphone")} REFERENCIA POR VALIDAR` : `${cajaIcon("zap")} POR COBRAR`)}
            </span>
          </div>

          <!-- Bloque de Detalle de Productos -->
          <div class="caja-order-details">
            <div class="caja-order-details-title">
              ${cajaIcon("package")} DETALLE DEL PEDIDO (${Array.isArray(o.detalles) ? o.detalles.length : 0} ÍTEMS):
            </div>
            ${itemsHtml}
          </div>

          <!-- Método de Pago / Referencia -->
          <div class="caja-order-payment">
            <small>FORMA DE PAGO SELECCIONADA:</small>
            <div>${escapeCajaHtml(o.metodo_pago || 'Confirmación en Caja POS')}${deliveryCashDue ? ` · ${escapeCajaHtml(formatOrderPaymentAmount(o))}` : ""}</div>
            ${deliveryCashDue ? `<small>${deliveryCashDelivered ? "El repartidor entregó el pedido; concilia el pago recibido." : "El cliente paga al recibir; registra el cobro cuando vuelva el repartidor."}</small>` : ""}
          </div>
        </div>

        <!-- Pie de la Tarjeta con Total Dual y Botón de Cobro -->
        <div class="caja-order-footer">
          <div>
            <small class="caja-order-total-label">TOTAL NETO:</small>
            <div class="caja-order-total">            ${deliveryCashDue ? escapeCajaHtml(formatOrderPaymentAmount(o)) : formatPriceDual(o.total)}</div>
          </div>
          ${o.estado_pago === "PENDIENTE_VALIDACION"
            ? `<button class="btn btn-outline caja-order-action" data-caja-action="switchPosMainView" data-caja-args='["app-payments"]'>${cajaIcon("smartphone")} Validar Pago Móvil</button>`
            : `<div class="caja-order-actions">
                ${o.estado_pago === "PENDIENTE" && !deliveryCashDue ? `<button type="button" class="btn btn-outline caja-order-action" data-caja-action="openSplitBillModal" data-caja-args="[${Number(o.id)}]">${cajaIcon("scale")} Dividir</button>` : ""}
                ${deliveryCashDue && !deliveryCashDelivered
                  ? `<span class="caja-muted-text">Cobro pendiente al entregar</span>`
                  : `<button class="btn btn-cta caja-order-action" data-caja-action="openPayModal" data-caja-args="[${Number(o.id)}]">${cajaIcon("credit-card")} ${deliveryCashDue ? "CONCILIAR PAGO DEL REPARTIDOR" : `COBRAR #${Number(o.id)}`}</button>`}
              </div>`}
        </div>
      </div>
    `;
  });
  container.innerHTML = html;
}

async function loadPaidOrders() {
  try {
    const res = await fetch("/api/v1/caja/pedidos-cobrados", { headers: Auth.getHeaders() });
    if (res.ok) {
      paidOrders = await res.json();
      renderPaidOrders();
      renderDeliverysQueue();
    }
  } catch (err) {
    console.error(err);
  }
}

let currentHistoryPaymentFilter = "ALL";

function filterPaidOrdersByPaymentMethod() {
  const select = document.getElementById("pos-history-payment-filter");
  if (select) {
    currentHistoryPaymentFilter = select.value;
  }
  renderPaidOrders();
}

function renderPaidOrders() {
  const tbody = document.getElementById("paid-orders-tbody");
  if (!tbody) return;

  let filtered = paidOrders;
  if (currentHistoryPaymentFilter !== "ALL") {
    filtered = paidOrders.filter(o => {
      const method = (o.metodo_pago || "").toLowerCase();
      const target = currentHistoryPaymentFilter.toLowerCase();
      return method.includes(target);
    });
  }

  if (filtered.length === 0) {
    tbody.innerHTML = `<tr><td colspan="5" class="caja-history-empty">No hay facturas emitidas con el filtro '${escapeCajaHtml(currentHistoryPaymentFilter)}'.</td></tr>`;
    return;
  }

  let html = "";
  filtered.forEach(o => {
    const facNum = o.factura_numero || `FAC-DD-${o.id}`;
    html += `
      <tr class="caja-history-row">
        <td class="caja-history-cell"><strong class="caja-history-invoice-number">${escapeCajaHtml(facNum)}</strong></td>
        <td class="caja-history-cell">${escapeCajaHtml(o.numero_mesa)}</td>
        <td class="caja-history-cell"><span class="badge caja-history-payment-method">${escapeCajaHtml(o.metodo_pago || 'Efectivo')}</span></td>
        <td class="caja-history-cell caja-history-total">${formatPriceDual(o.total)}</td>
        <td class="caja-history-action-cell"><button class="btn-gold caja-history-action" data-caja-action="viewReceipt" data-caja-args="[${Number(o.id)}]">${cajaIcon("file-text")} FACTURA TICKET</button></td>
      </tr>
    `;
  });
  tbody.innerHTML = html;
}



async function submitAbrirTurno() {
  const rawAmount = document.getElementById("monto-apertura-input").value.trim();
  const monto = Number(rawAmount);
  if (!rawAmount || !Number.isFinite(monto) || monto < 0) {
    showToast("Ingresa un monto inicial válido en USD equivalente.", "warning");
    return;
  }
  try {
    const res = await fetch("/api/v1/caja/abrir-turno", {
      method: "POST",
      headers: Auth.getHeaders(),
      body: JSON.stringify({ monto_apertura: monto })
    });
    if (!res.ok) {
      const err = await res.json();
      throw new Error(err.detail || "Error al abrir turno");
    }
    showToast("Turno de caja abierto correctamente.", "success");
    closeModal("open-shift-modal");
    await loadShiftStatus();
    if (resumePaymentAfterShiftOpen && selectedOrderForPayment) {
      resumePaymentAfterShiftOpen = false;
      openPayModal(selectedOrderForPayment.id);
    }
  } catch (err) {
    showToast(err.message, "danger");
  }
}

async function submitCerrarTurno() {
  if (!activeShift) return;
  const expected = activeShift.esperado_por_metodo || {};
  document.getElementById("shift-cash-expected").textContent =
    `Esperado: efectivo $${Number(expected["Efectivo"] ?? activeShift.efectivo_esperado ?? 0).toFixed(2)} · pago móvil $${Number(expected["Pago Móvil"] || 0).toFixed(2)} · punto de venta $${Number(expected["Punto de Venta"] || 0).toFixed(2)}.`;
  document.getElementById("monto-cierre-input").value =
    Math.max(0, Number(expected["Efectivo"] ?? activeShift.efectivo_esperado ?? 0)).toFixed(2);
  document.getElementById("cierre-movil-input").value = Math.max(0, Number(expected["Pago Móvil"] || 0)).toFixed(2);
  document.getElementById("cierre-pos-input").value = Math.max(0, Number(expected["Punto de Venta"] || 0)).toFixed(2);
  openModal("close-shift-modal");
}

async function confirmarCerrarTurno() {
  if (isClosingShift) return;
  const rawAmount = document.getElementById("monto-cierre-input").value.trim();
  const amount = Number(rawAmount);
  const mobileAmount = Number(document.getElementById("cierre-movil-input").value);
  const posAmount = Number(document.getElementById("cierre-pos-input").value);
  if (!rawAmount || !Number.isFinite(amount) || amount < 0
      || !Number.isFinite(mobileAmount) || mobileAmount < 0
      || !Number.isFinite(posAmount) || posAmount < 0) {
    showToast("Ingresa montos contados válidos para cada método de pago.", "warning");
    return;
  }
  isClosingShift = true;
  const closeBtn = document.querySelector('button[data-caja-action="confirmarCerrarTurno"]');
  if (closeBtn) closeBtn.disabled = true;
  try {
    const res = await fetch("/api/v1/caja/cerrar-turno", {
      method: "POST",
      headers: Auth.getHeaders(),
      body: JSON.stringify({
        monto_cierre: amount,
        arqueo: [
          { metodo_pago: "Efectivo", contado_usd: amount },
          { metodo_pago: "Pago Móvil", contado_usd: mobileAmount },
          { metodo_pago: "Punto de Venta", contado_usd: posAmount }
        ]
      })
    });
    if (!res.ok) {
      const err = await res.json();
      throw new Error(err.detail || "Error al cerrar turno");
    }
    const closedShift = await res.json();
    showToast(`Turno cerrado. Diferencia de caja: $${Number(closedShift.diferencia || 0).toFixed(2)} USD.`, "success");
    closeModal("close-shift-modal");
    await loadShiftStatus();
  } catch (err) {
    showToast(err.message, "danger");
  } finally {
    isClosingShift = false;
    if (closeBtn) closeBtn.disabled = false;
  }
}

function openPayModal(orderId) {
  closeModal("pos-customization-modal");

  if (typeof orderId === "object" && orderId !== null) {
    selectedOrderForPayment = orderId;
  } else {
    selectedOrderForPayment = pendingOrders.find(o => String(o.id) === String(orderId) || o.id == orderId);
    if (!selectedOrderForPayment) {
      selectedOrderForPayment = paidOrders.find(o => String(o.id) === String(orderId) || o.id == orderId);
    }
  }

  if (!selectedOrderForPayment) {
    showToast(`No se ubican detalles del pedido. Cargando datos...`, "warning");
    return;
  }

  const deliveryCashDue = isPhysicalPaymentDueAtDelivery(selectedOrderForPayment);
  const deliveryCashDelivered = deliveryCashDue
    && selectedOrderForPayment.estado_delivery === "ENTREGADO"
    && selectedOrderForPayment.estado === "ENTREGADO";
  if (deliveryCashDue && !deliveryCashDelivered) {
    showToast("El cobro del delivery se concilia en Caja cuando el repartidor regresa.", "warning");
    return;
  }

  if (document.getElementById("pay-order-id")) document.getElementById("pay-order-id").innerText = `#${selectedOrderForPayment.id}`;
  if (document.getElementById("pay-order-mesa")) document.getElementById("pay-order-mesa").innerText = selectedOrderForPayment.numero_mesa || "Mostrador";
  if (document.getElementById("pay-order-total")) {
    document.getElementById("pay-order-total").innerHTML = deliveryCashDue
      ? escapeCajaHtml(formatOrderPaymentAmount(selectedOrderForPayment))
      : formatPriceDual(selectedOrderForPayment.total);
  }
  const reconciliationNote = document.getElementById("pay-delivery-reconciliation-note");
  if (reconciliationNote) reconciliationNote.hidden = !deliveryCashDue;
  const paymentTotalLabel = document.getElementById("pay-order-total-label");
  if (paymentTotalLabel) {
    paymentTotalLabel.textContent = deliveryCashDue
      ? "IMPORTE A CONCILIAR RECIBIDO DEL REPARTIDOR:"
      : "TOTAL NETO A COBRAR EN PASARELA:";
  }
  const methodLabel = document.getElementById("pay-method-label");
  if (methodLabel) {
    methodLabel.textContent = deliveryCashDue
      ? "MÉTODO RECIBIDO (DEBE COINCIDIR CON EL PEDIDO)"
      : "MÉTODO DE PAGO RECIBIDO";
  }
  const methodSelect = document.getElementById("pay-method-select");
  if (methodSelect && ["Efectivo", "Punto de Venta"].includes(selectedOrderForPayment.metodo_pago)) {
    methodSelect.value = selectedOrderForPayment.metodo_pago;
  } else if (methodSelect) {
    methodSelect.value = "Efectivo";
  }
  if (methodSelect) methodSelect.disabled = deliveryCashDue;
  const currencySelect = document.getElementById("pay-currency-select");
  if (currencySelect) {
    currencySelect.value = deliveryCashDue ? selectedOrderForPayment.moneda_pago : "USD";
    currencySelect.disabled = deliveryCashDue;
  }
  const mixedCheck = document.getElementById("pay-mixed-toggle");
  if (mixedCheck) {
    mixedCheck.checked = false;
    mixedCheck.disabled = deliveryCashDue;
  }
  if (deliveryCashDue && selectedOrderForPayment.moneda_pago === "VES") {
    const vesOption = currencySelect?.querySelector('option[value="VES"]');
    if (vesOption) vesOption.disabled = false;
  }
  toggleMixedPaymentUI();
  updatePaymentCurrencyAmount();
  openModal("payment-modal");
}

function toggleMixedPaymentUI() {
  const checked = Boolean(document.getElementById("pay-mixed-toggle")?.checked);
  const box = document.getElementById("pay-mixed-box");
  if (box) box.hidden = !checked;
  if (checked && selectedOrderForPayment) {
    const half = Math.round((Number(selectedOrderForPayment.total || 0) / 2) * 100) / 100;
    const a1 = document.getElementById("pay-mix-amount-1");
    if (a1) a1.value = half.toFixed(2);
    syncMixedPaymentSecond();
  }
}

function syncMixedPaymentSecond() {
  if (!selectedOrderForPayment) return;
  const total = Number(selectedOrderForPayment.total || 0);
  const a1 = Number.parseFloat(document.getElementById("pay-mix-amount-1")?.value || "0") || 0;
  const rem = Math.max(0, Math.round((total - a1) * 100) / 100);
  const a2 = document.getElementById("pay-mix-amount-2");
  if (a2) a2.value = rem.toFixed(2);
}

function openPaymentModal(orderId) {
  openPayModal(orderId);
}

function updatePaymentCurrencyAmount() {
  if (!selectedOrderForPayment) return;
  const currency = document.getElementById("pay-currency-select")?.value || "USD";
  const receivedInput = document.getElementById("pay-received-input");
  if (receivedInput) {
    const total = isPhysicalPaymentDueAtDelivery(selectedOrderForPayment)
      ? Number(selectedOrderForPayment.monto_pago || selectedOrderForPayment.total)
      : currency === "VES" && tasaCambioBs !== null
        ? Number(selectedOrderForPayment.total) * tasaCambioBs
        : Number(selectedOrderForPayment.total);
    receivedInput.value = total.toFixed(2);
  }
  calculateChange();
}

function calculateChange() {
  if (!selectedOrderForPayment) return;
  const received = parseFloat(document.getElementById("pay-received-input").value) || 0;
  const currency = document.getElementById("pay-currency-select")?.value || "USD";
  const rate = isPhysicalPaymentDueAtDelivery(selectedOrderForPayment)
    ? Number(selectedOrderForPayment.tasa_cambio_pago || tasaCambioBs || 0)
    : tasaCambioBs || 0;
  if (currency === "VES" && rate === 0) {
    document.getElementById("pay-change-display").textContent = "No hay tasa disponible para cobrar en Bs.";
    return;
  }
  const total = isPhysicalPaymentDueAtDelivery(selectedOrderForPayment)
    ? Number(selectedOrderForPayment.monto_pago || selectedOrderForPayment.total)
    : currency === "VES" ? selectedOrderForPayment.total * rate : selectedOrderForPayment.total;
  const change = Math.max(0, received - total);
  const label = currency === "VES" ? `Bs. ${change.toFixed(2)}` : `$${change.toFixed(2)}`;
  document.getElementById("pay-change-display").innerHTML = rate > 0
    ? `${label} (${currency === "VES" ? "$" + (change / rate).toFixed(2) : "Bs. " + (change * rate).toFixed(2)})`
    : label;
  const receivedLabel = document.getElementById("pay-received-label");
  if (receivedLabel) receivedLabel.textContent = `Monto recibido (${currency === "VES" ? "Bs." : "USD"})`;
}

async function submitPayment() {
  if (!selectedOrderForPayment || isSubmittingPayment) return;

  const method = document.getElementById("pay-method-select").value;
  const currency = document.getElementById("pay-currency-select").value;
  const received = parseFloat(document.getElementById("pay-received-input").value) || 0;
  const nit = document.getElementById("pay-nit-input").value || "CF";
  const nombre = document.getElementById("pay-nombre-input").value || "Consumidor Final";

  isSubmittingPayment = true;
  const payBtn = document.querySelector('#payment-modal button[data-caja-action="submitPayment"]');
  if (payBtn) payBtn.disabled = true;
  try {
    const deliveryCashDue = isPhysicalPaymentDueAtDelivery(selectedOrderForPayment);
    if (currency === "VES" && !(deliveryCashDue && selectedOrderForPayment.tasa_cambio_pago)) {
      try {
        await loadPosConfig();
      } catch (error) {
        showToast(error.message, "danger");
        return;
      }
      if (tasaCambioBs === null) {
        showToast("No hay una tasa BCV válida para cobrar en bolívares.", "warning");
        return;
      }
    }
    const isMixed = Boolean(document.getElementById("pay-mixed-toggle")?.checked);
    let pagosMixtosPayload = null;
    if (isMixed) {
      const m1 = document.getElementById("pay-mix-method-1").value;
      const a1 = Number.parseFloat(document.getElementById("pay-mix-amount-1").value) || 0;
      const m2 = document.getElementById("pay-mix-method-2").value;
      const a2 = Number.parseFloat(document.getElementById("pay-mix-amount-2").value) || 0;
      if (a1 <= 0 || a2 <= 0) {
        showToast("En pago mixto ambos montos deben ser mayores a 0.", "warning");
        return;
      }
      pagosMixtosPayload = [
        { metodo_pago: m1, monto_usd: Math.round(a1 * 100) / 100, moneda: "USD" },
        { metodo_pago: m2, monto_usd: Math.round(a2 * 100) / 100, moneda: "USD" }
      ];
    }

    const totalDue = deliveryCashDue
      ? Number(selectedOrderForPayment.monto_pago || selectedOrderForPayment.total)
      : currency === "VES" ? selectedOrderForPayment.total * tasaCambioBs : selectedOrderForPayment.total;
    if (!isMixed && received < totalDue) {
      showToast(`El monto recibido debe ser al menos ${currency === "VES" ? "Bs. " : "$"}${totalDue.toFixed(2)}`, "warning");
      return;
    }

    const res = await fetch(`/api/v1/caja/pedidos/${selectedOrderForPayment.id}/cobrar`, {
      method: "POST",
      headers: Auth.getHeaders(),
      body: JSON.stringify({
        metodo_pago: isMixed ? "Pago Mixto" : method,
        monto_recibido: isMixed ? selectedOrderForPayment.total : received,
        moneda_pago: isMixed ? "USD" : currency,
        nit_cliente: nit,
        nombre_factura: nombre,
        pagos_mixtos: pagosMixtosPayload
      })
    });

    if (!res.ok) {
      const err = await res.json();
      const detail = typeof err.detail === "string" ? err.detail : "Error al procesar el cobro.";
      if (res.status === 403) {
        throw new Error("Tu sesión no tiene permiso para cobrar. Inicia sesión con una cuenta de Caja, supervisor o administrador.");
      }
      if (res.status === 409 && detail.toLowerCase().includes("turno de caja")) {
        resumePaymentAfterShiftOpen = true;
        closeModal("payment-modal");
        openModal("open-shift-modal");
        showToast("La caja no tiene un turno abierto. Abre el turno para continuar con este cobro.", "warning");
        return;
      }
      throw new Error(detail);
    }

    const data = await res.json();
    const changeLabel = currency === "VES" ? `Bs. ${data.cambio.toFixed(2)}` : `$${data.cambio.toFixed(2)}`;
    showToast(data.repetido
      ? `Este cobro ya estaba confirmado (${data.factura_numero}); no se registró otra venta.`
      : `Factura emitida ${data.factura_numero} (Cambio: ${changeLabel})`, "success");
    
    loadShiftStatus();
    loadPendingOrders();
    loadPaidOrders();
    closeModal("payment-modal");
    viewReceipt(selectedOrderForPayment.id);
  } catch (err) {
    showToast(err.message, "danger");
  } finally {
    isSubmittingPayment = false;
    if (payBtn) payBtn.disabled = false;
  }
}

async function viewReceipt(orderId) {
  try {
    const res = await fetch(`/api/v1/caja/pedidos/${orderId}/factura`, { headers: Auth.getHeaders() });
    if (!res.ok) throw new Error("Error al obtener la factura");
    const fac = await res.json();
    const invoiceRateValue = Number(fac.tasa_cambio_pago) || tasaCambioBs;
    const invoiceHasRate = Number.isFinite(invoiceRateValue) && invoiceRateValue > 0;
    const invoiceCurrency = fac.moneda_pago === "VES" ? "VES" : "USD";
    const currencyLabel = invoiceCurrency === "VES" ? "Bs. " : "$";
    const dualAmount = amount => invoiceHasRate
      ? `$${Number(amount).toFixed(2)} (Bs. ${(Number(amount) * invoiceRateValue).toFixed(2)})`
      : `$${Number(amount).toFixed(2)}`;

    let itemsHtml = "";
    fac.detalles.forEach(d => {
      itemsHtml += `
        <tr>
          <td>${escapeCajaHtml(d.cantidad)}x ${escapeCajaHtml(d.producto)}</td>
          <td class="factura-align-right">${dualAmount(d.subtotal)}</td>
        </tr>
      `;
    });

    const ticketHtml = `
      <div class="factura-header">
        <img src="/static/img/logo.png" alt="Logo" class="factura-logo">
        <h2 class="factura-restaurant">${escapeCajaHtml(fac.restaurante)}</h2>
        <div class="factura-meta">TASA ${escapeCajaHtml(fac.nit_emisor)}${invoiceHasRate ? ` | Tasa aplicada: Bs. ${invoiceRateValue.toFixed(4)}/USD` : ""}</div>
        <div class="factura-invoice-number">FACTURA: ${escapeCajaHtml(fac.factura_numero)}</div>
        <div class="factura-date">${escapeCajaHtml(String(fac.fecha).substring(0, 19))}</div>
      </div>
      <div class="factura-customer-details">
        <div><strong>CLIENTE:</strong> ${escapeCajaHtml(fac.nombre_factura)}</div>
        <div><strong>CI/RIF:</strong> ${escapeCajaHtml(fac.nit_cliente)}</div>
        <div><strong>UBICACIÓN:</strong> ${escapeCajaHtml(fac.numero_mesa)}</div>
        ${fac.direccion_delivery ? `<div><strong>DIRECCIÓN:</strong> ${escapeCajaHtml(fac.direccion_delivery)}</div>` : ''}
      </div>
      <table class="factura-items">
        <thead>
          <tr class="factura-table-heading">
            <th>DESCRIPCIÓN</th>
            <th class="factura-align-right">TOTAL</th>
          </tr>
        </thead>
        <tbody>
          ${itemsHtml}
        </tbody>
      </table>
      <div class="factura-summary">
        <div class="factura-summary-row"><span>Subtotal:</span><span>${dualAmount(fac.subtotal)}</span></div>
        <div class="factura-summary-row factura-total-row">
          <span>TOTAL COMPRA:</span><span>${dualAmount(fac.total)}</span>
        </div>
      </div>
      <div class="factura-payment-details">
        <div>Método de Pago: ${escapeCajaHtml(fac.metodo_pago)}</div>
        <div>Monto recibido: ${currencyLabel}${Number(fac.monto_recibido).toFixed(2)}</div>
        <div>Cambio entregado: ${currencyLabel}${Number(fac.cambio).toFixed(2)}${invoiceHasRate ? ` (${invoiceCurrency === "VES" ? "$" + (Number(fac.cambio) / invoiceRateValue).toFixed(2) : "Bs. " + (Number(fac.cambio) * invoiceRateValue).toFixed(2)})` : ""}</div>
      </div>
      <div class="factura-thanks">
        ¡Gracias por su compra en Donde David!
      </div>
    `;

    closeModal("pos-customization-modal");
    closeModal("payment-modal");
    lastPrintedInvoiceMeta = fac;
    document.getElementById("factura-ticket-content").innerHTML = ticketHtml;
    openModal("receipt-modal");
  } catch (err) {
    showToast(err.message, "danger");
  }
}

function printCurrentFacturaThermal() {
  const ticketEl = document.getElementById("factura-ticket-content");
  if (!ticketEl || typeof window.printThermalDocument !== "function") {
    window.print();
    return;
  }
  window.printThermalDocument(ticketEl.innerHTML, lastPrintedInvoiceMeta?.factura_numero || "Ticket Caja");
}

async function printCorteX() {
  try {
    const res = await fetch("/api/v1/caja/corte-x", { headers: Auth.getHeaders() });
    const data = await res.json();
    if (!res.ok) throw new Error(data.detail || "No se pudo generar Corte X.");
    const rows = Object.entries(data.esperado_por_metodo || {}).map(([k, v]) => `
      <div class="dd-thermal-row"><span>${escapeCajaHtml(k)}:</span><strong>$${Number(v).toFixed(2)}</strong></div>
    `).join("");
    const html = `
      <div class="dd-thermal-row"><span>Turno:</span><strong>#${data.numero_turno}</strong></div>
      <div class="dd-thermal-row"><span>Pedidos pagados:</span><strong>${data.total_pedidos}</strong></div>
      <div class="dd-thermal-row"><span>Ventas totales:</span><strong>$${Number(data.total_ventas).toFixed(2)}</strong></div>
      <div class="dd-thermal-row"><span>Propinas:</span><strong>$${Number(data.total_propinas).toFixed(2)}</strong></div>
      <div class="dd-thermal-row"><span>Egresos:</span><strong>-$${Number(data.total_egresos).toFixed(2)}</strong></div>
      <div class="dd-thermal-total">${rows}</div>
    `;
    if (typeof window.printThermalDocument === "function") {
      window.printThermalDocument(html, `CORTE X PARCIAL · TURNO #${data.numero_turno}`);
    }
  } catch (err) {
    showToast(err.message, "danger");
  }
}

function openSplitBillModal(orderId) {
  const order = pendingOrders.find(o => Number(o.id) === Number(orderId));
  if (!order) return;
  selectedSplitOrderId = Number(order.id);
  document.getElementById("split-order-id-label").textContent = String(order.id);
  document.getElementById("split-mode-select").value = "igual";
  document.getElementById("split-parts-input").value = "2";
  const itemsList = document.getElementById("split-items-list");
  if (itemsList) {
    itemsList.innerHTML = (order.detalles || []).map(d => `
      <label class="pos-split-item-row">
        <span><strong>${Number(d.cantidad) || 1}x</strong> ${escapeCajaHtml(d.producto?.nombre || d.nombre || "Producto")}</span>
        <span>
          <strong class="caja-split-price">$${Number(d.subtotal || 0).toFixed(2)}</strong>
          <input type="checkbox" class="split-detail-checkbox" value="${Number(d.id)}">
        </span>
      </label>
    `).join("");
  }
  toggleSplitModeFields();
  openModal("split-bill-modal");
}

function toggleSplitModeFields() {
  const mode = document.getElementById("split-mode-select")?.value || "igual";
  const equalEl = document.getElementById("split-equal-fields");
  const itemsEl = document.getElementById("split-items-fields");
  if (equalEl) equalEl.style.display = mode === "igual" ? "block" : "none";
  if (itemsEl) itemsEl.style.display = mode === "items" ? "block" : "none";
}

async function submitSplitBill() {
  if (!selectedSplitOrderId) return;
  const mode = document.getElementById("split-mode-select")?.value || "igual";
  const payload = mode === "igual"
    ? { modo: "igual", partes: parseInt(document.getElementById("split-parts-input")?.value || "2", 10) }
    : {
        modo: "items",
        detalle_ids: Array.from(document.querySelectorAll(".split-detail-checkbox:checked")).map(cb => Number(cb.value))
      };
  try {
    const res = await fetch(`/api/v1/caja/pedidos/${selectedSplitOrderId}/dividir`, {
      method: "POST",
      headers: Auth.getHeaders(),
      body: JSON.stringify(payload)
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.detail || "No se pudo dividir la cuenta.");
    showToast(data.mensaje || "Cuenta dividida exitosamente.", "success");
    closeModal("split-bill-modal");
    await loadPendingOrders();
  } catch (err) {
    showToast(err.message, "danger");
  }
}
