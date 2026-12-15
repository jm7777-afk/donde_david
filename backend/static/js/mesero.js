let meseroMesas = [];
let meseroPedidos = [];
let meseroSolicitudes = [];
let meseroProducts = [];
let meseroDeliveryOrders = [];
let selectedPedidoForSwap = null;
let selectedMesaForWaiterOrder = null;
let waiterProductQuantities = {};
let meseroZoneFilter = "todas";
let tasaCambioBs = null;
const meseroInFlightActions = new Set();

function escapeMeseroHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, character => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  })[character]);
}

const meseroIconNames = new Set([
  "bell", "utensils", "clipboard-list", "refresh-cw", "log-out", "globe-2", "map-pin",
  "sun", "cup-soda", "check", "notebook-pen", "flame", "user-round", "sparkles", "package-check", "bike",
  "clock-3", "circle-check", "circle-alert", "plus", "minus", "banknote", "menu"
]);

function meseroIcon(name) {
  if (!meseroIconNames.has(name)) throw new Error(`Icono de mesero no permitido: ${name}`);
  return `<i data-lucide="${name}" aria-hidden="true"></i>`;
}

function renderMeseroIcons(root = document) {
  if (window.lucide && typeof window.lucide.createIcons === "function") {
    window.lucide.createIcons({ root });
  }
}

function renderMeseroShellIcons() {
  const roleBadge = document.querySelector("#app-header .universal-role-badge.mesero");
  if (roleBadge && !roleBadge.querySelector("[data-lucide], svg.lucide")) {
    const icon = document.createElement("i");
    icon.dataset.lucide = "user-round";
    icon.setAttribute("aria-hidden", "true");
    roleBadge.replaceChildren(icon, document.createTextNode(" MESERO"));
  }

  const rateBadge = document.querySelector("#app-header .bcv-rate-badge");
  if (rateBadge && !rateBadge.querySelector("[data-lucide], svg.lucide")) {
    const rateText = Array.from(rateBadge.childNodes).find(node =>
      node.nodeType === Node.TEXT_NODE && /\p{Extended_Pictographic}/u.test(node.textContent)
    );
    if (rateText) {
      rateText.textContent = rateText.textContent.replace(/\p{Extended_Pictographic}/gu, "").trim();
      const icon = document.createElement("i");
      icon.dataset.lucide = "banknote";
      icon.setAttribute("aria-hidden", "true");
      rateBadge.insertBefore(icon, rateBadge.firstChild);
    }
  }

  const menuGlyph = document.querySelector('#app-header button[aria-label="Abrir menú"] > span');
  if (menuGlyph && !menuGlyph.querySelector("[data-lucide], svg.lucide")) {
    const icon = document.createElement("i");
    icon.dataset.lucide = "menu";
    icon.setAttribute("aria-hidden", "true");
    menuGlyph.replaceChildren(icon);
  }
  renderMeseroIcons(document.getElementById("app-header") || document);
}

const meseroActions = {
  loadMeseroData,
  loadPickupOrders,
  loadDeliveryOrders,
  confirmMeseroPickup,
  setMeseroZoneFilter,
  openWaiterOrderModal,
  retryWaiterProducts,
  actualizarLimpiezaMesa,
  adjustWaiterProductQty,
  resolveTableRequest,
  openCambiarMesaModal,
  marcarPedidoEntregado,
  submitCambiarMesa,
  submitWaiterTableOrder,
  closeModal,
  logout: () => Auth.logout(),
  scrollReadyOrders: () => document.getElementById("mesero-pedidos-list")?.scrollIntoView({ behavior: "smooth" })
};

document.addEventListener("click", event => {
  const trigger = event.target.closest("[data-mesero-action]");
  if (!trigger) return;
  const action = meseroActions[trigger.dataset.meseroAction];
  if (!action) return;
  let args = [];
  if (trigger.dataset.meseroArgs) {
    try {
      args = JSON.parse(trigger.dataset.meseroArgs);
    } catch (error) {
      console.error("Argumentos de acción de mesero inválidos:", error);
      return;
    }
  }
  action(...args);
});

document.addEventListener("input", event => {
  const input = event.target.closest("[data-mesero-input]");
  if (input && input.dataset.meseroInput === "renderWaiterProductsPicker") renderWaiterProductsPicker();
});

document.addEventListener("change", event => {
  const input = event.target.closest("[data-mesero-change]");
  if (input && input.dataset.meseroChange === "renderMesas") renderMesas();
});

document.addEventListener("DOMContentLoaded", () => {
  renderMeseroShellIcons();
  renderMeseroIcons();
  const iconObserver = new MutationObserver(records => {
    records.forEach(record => record.addedNodes.forEach(node => {
      if (node.nodeType === Node.ELEMENT_NODE
          && (node.matches("i[data-lucide]") || node.querySelector("i[data-lucide]"))) {
        renderMeseroIcons(node);
      }
    }));
  });
  iconObserver.observe(document.body, { childList: true, subtree: true });

  if (!Auth.requireRole("mesero")) return;

  loadConfigPublica();
  loadMeseroData();

  new WSClient((event, data) => {
    if (event === "NUEVO_PEDIDO" || event === "PEDIDO_PENDIENTE_COBRO"
        || event === "PAGO_MOVIL_PENDIENTE" || event === "DELIVERY_ACTUALIZADO"
        || event === "CAMBIO_ESTADO_PEDIDO" || event === "PAGO_CONFIRMADO"
        || event === "SOLICITUD_MESA" || event === "SOLICITUD_MESA_ACTUALIZADA"
        || event === "MESA_ACTUALIZADA") {
      loadMeseroData();
      if (event !== "PEDIDO_PENDIENTE_COBRO"
          && ["NUEVO_PEDIDO", "PAGO_MOVIL_PENDIENTE"].includes(event)
          && data.tipo === "delivery") {
        const amount = data.moneda_pago === "VES"
          ? `Bs. ${Number(data.monto_pago || 0).toFixed(2)}`
          : `$${Number(data.monto_pago || data.total || 0).toFixed(2)}`;
        notifyHighPriority({
          area: "DELIVERY",
          title: "Nuevo pedido delivery",
          message: `Pedido #${data.id || ""} · ${data.metodo_pago || "Pago pendiente"} · ${amount}.`,
          level: "high",
          tag: `mesero-delivery-${data.id || ""}`,
        });
      } else if (event === "SOLICITUD_MESA") {
        notifyHighPriority({
          area: "SALÓN",
          title: data.tipo === "SOLICITAR_CUENTA" ? "Mesa solicita la cuenta" : "Llamado urgente de mesa",
          message: `Mesa #${data.mesa || ""} solicita atención del mesero.`,
          level: "critical",
          tag: `salon-req-${data.id || data.mesa || ""}`,
        });
      } else if (event === "CAMBIO_ESTADO_PEDIDO" && data.nuevo_estado === "LISTO") {
        notifyHighPriority({
          area: "SALÓN",
          title: "Pedido listo en cocina",
          message: `Pedido #${data.pedido_id || ""} (${data.numero_mesa || "Mesa"}) listo para llevar al comensal.`,
          level: "critical",
          tag: `salon-ready-${data.pedido_id || ""}`,
        });
      } else if (event === "NUEVO_PEDIDO" && (data.tipo === "mesa" || String(data.numero_mesa || "").toLowerCase().includes("mesa"))) {
        notifyHighPriority({
          area: "SALÓN",
          title: "Nueva comanda en salón",
          message: `Pedido #${data.id || ""} en ${data.numero_mesa || "Mesa"}.`,
          level: "high",
          tag: `salon-new-${data.id || ""}`,
        });
      } else if (event === "PAGO_CONFIRMADO") {
        notifyHighPriority({
          area: "SALÓN",
          title: "Cuenta cobrada en Caja",
          message: `Pedido #${data.pedido_id || data.id || ""} cobrado; verifica estado de la mesa.`,
          level: "high",
          tag: `salon-paid-${data.pedido_id || data.id || ""}`,
        });
      }
    }
  });
});

async function loadConfigPublica() {
  try {
    const res = await fetch("/api/v1/cliente/configuraciones-publicas");
    if (!res.ok) throw new Error("No se pudo cargar la tasa de cambio.");
    const cfg = await res.json();
    const rate = Number(cfg.tasa_cambio_bs);
    tasaCambioBs = Number.isFinite(rate) && rate > 0 ? rate : null;
  } catch(error) {
    console.error("No se pudo cargar la tasa de cambio:", error);
  }
}

function formatPriceDual(usdAmount) {
  if (!Number.isFinite(tasaCambioBs) || tasaCambioBs <= 0) return `$${usdAmount.toFixed(2)}`;
  const bsAmount = (usdAmount * tasaCambioBs).toFixed(2);
  return `$${usdAmount.toFixed(2)} (Bs. ${bsAmount})`;
}

async function loadMeseroData() {
  await Promise.all([
    loadMesas(),
    loadPedidosActivos(),
    loadSolicitudesMesa(),
    loadPickupOrders(),
    loadDeliveryOrders()
  ]);
}

async function loadPickupOrders() {
  const container = document.getElementById("mesero-pickup-orders-list");
  if (!container) return;
  try {
    const response = await fetch("/api/v1/mesero/pedidos-retiro", { headers: Auth.getHeaders() });
    const orders = await response.json();
    if (!response.ok) throw new Error(orders.detail || "No se pudieron cargar los retiros.");
    if (!Array.isArray(orders)) throw new Error("La respuesta de retiros tiene un formato inesperado.");
    if (!orders.length) {
      container.innerHTML = '<div class="mesero-pickup-empty">No hay pedidos listos para retirar.</div>';
      return;
    }
    container.innerHTML = orders.map(order => `
      <article class="mesero-pickup-card">
        <div class="mesero-pickup-details">
          <strong>Pedido #${Number(order.id)} · ${escapeMeseroHtml(order.nombre_factura || "Cliente invitado")}</strong>
          <span>${escapeMeseroHtml(order.numero_mesa || "Mostrador")} · ${formatPriceDual(Number(order.total) || 0)}</span>
        </div>
        <label for="mesero-pickup-code-${Number(order.id)}">Código de retiro entregado por el cliente</label>
        <input
          id="mesero-pickup-code-${Number(order.id)}"
          class="form-control mesero-pickup-code"
          type="text"
          inputmode="numeric"
          autocomplete="one-time-code"
          maxlength="6"
          pattern="[0-9]{6}"
          placeholder="6 dígitos"
          aria-label="Código de retiro para el pedido ${Number(order.id)}"
        >
        <button type="button" class="btn btn-cta" data-mesero-action="confirmMeseroPickup" data-mesero-args='[${Number(order.id)}]'>
          ${meseroIcon("package-check")} Confirmar entrega
        </button>
      </article>
    `).join("");
    renderMeseroIcons(container);
  } catch (error) {
    console.error("Error al cargar pedidos de retiro:", error);
    container.innerHTML = `<div class="mesero-pickup-empty" role="alert">${escapeMeseroHtml(error.message || "No se pudieron cargar los retiros.")}</div>`;
  }
}

async function confirmMeseroPickup(orderId) {
  const actionKey = `pickup-${orderId}`;
  if (meseroInFlightActions.has(actionKey)) return;
  const input = document.getElementById(`mesero-pickup-code-${orderId}`);
  const code = input?.value.trim();
  if (!/^[0-9]{6}$/.test(code || "")) {
    showToast("Ingresa el código de retiro de seis dígitos.", "warning");
    input?.focus();
    return;
  }
  meseroInFlightActions.add(actionKey);
  try {
    const response = await fetch(`/api/v1/mesero/pedidos/${orderId}/confirmar-retiro`, {
      method: "POST",
      headers: Auth.getHeaders(),
      body: JSON.stringify({ codigo_retiro: code })
    });
    const body = await response.json();
    if (!response.ok) throw new Error(body.detail || "No se pudo confirmar la entrega.");
    showToast(body.mensaje || `Pedido #${orderId} entregado.`, "success");
    await loadMeseroData();
  } catch (error) {
    showToast(error.message || "No se pudo confirmar la entrega.", "danger");
  } finally {
    meseroInFlightActions.delete(actionKey);
  }
}

async function loadDeliveryOrders() {
  const container = document.getElementById("mesero-delivery-orders-list");
  if (!container) return;
  try {
    const response = await fetch("/api/v1/mesero/pedidos-delivery", { headers: Auth.getHeaders() });
    const orders = await response.json();
    if (!response.ok) throw new Error(orders.detail || "No se pudieron cargar los pedidos delivery.");
    if (!Array.isArray(orders)) throw new Error("La respuesta de pedidos delivery tiene un formato inesperado.");
    meseroDeliveryOrders = orders;
    if (!orders.length) {
      container.innerHTML = '<div class="mesero-pickup-empty">No hay pedidos delivery activos.</div>';
      return;
    }
    container.innerHTML = orders.map(order => {
      const amount = order.moneda_pago === "VES"
        ? `Bs. ${Number(order.monto_pago || 0).toFixed(2)}`
        : `$${Number(order.monto_pago || order.total || 0).toFixed(2)}`;
      const paymentStatus = order.estado_pago === "PAGADO"
        ? "Pago confirmado por Caja"
        : order.estado_pago === "PENDIENTE_VALIDACION"
          ? "Pago digital pendiente de Caja"
          : ["Efectivo", "Punto de Venta"].includes(order.metodo_pago)
            ? "Cobro al cliente por el repartidor"
            : "Pendiente de confirmación en Caja";
      const lines = (order.detalles || []).map(detail =>
        `${Number(detail.cantidad) || 0} × ${escapeMeseroHtml(detail.producto?.nombre || "Producto")}`
      ).join(", ");
      return `<article class="mesero-pickup-card">
        <div class="mesero-pickup-details">
          <strong>Pedido #${Number(order.id)} · ${escapeMeseroHtml(order.nombre_cliente_delivery || "Cliente")}</strong>
          <span>${escapeMeseroHtml(order.estado_delivery || "Pendiente de asignación")} · ${escapeMeseroHtml(order.estado || "PENDIENTE")}</span>
          <span>${escapeMeseroHtml(order.metodo_pago || "Método pendiente")} · ${escapeMeseroHtml(amount)}</span>
          <span>${escapeMeseroHtml(paymentStatus)}</span>
          ${lines ? `<small>${lines}</small>` : ""}
        </div>
      </article>`;
    }).join("");
    renderMeseroIcons(container);
  } catch (error) {
    console.error("Error al cargar pedidos delivery:", error);
    container.innerHTML = `<div class="mesero-pickup-empty" role="alert">${escapeMeseroHtml(error.message || "No se pudieron cargar los pedidos delivery.")}</div>`;
  }
}

async function loadMesas() {
  try {
    const res = await fetch("/api/v1/mesero/mesas", { headers: Auth.getHeaders() });
    if (!res.ok) throw new Error("No se pudieron cargar las mesas.");
    meseroMesas = await res.json();
    renderMesas();
  } catch (err) {
    console.error("Error al cargar mesas:", err);
    showToast(err.message, "danger");
  }
}

function setMeseroZoneFilter(zone) {
  meseroZoneFilter = zone || "todas";
  document.querySelectorAll(".mesero-filter-chip[data-mesero-zone]").forEach(btn => {
    btn.classList.toggle("is-active", btn.getAttribute("data-mesero-zone") === meseroZoneFilter);
  });
  renderMesas();
}

function renderMesas() {
  const container = document.getElementById("mesero-mesas-grid");
  const summaryEl = document.getElementById("mesero-salon-summary");
  if (summaryEl) {
    const libresCount = meseroMesas.filter(m => m.estado === "LIBRE").length;
    const ocupadasCount = meseroMesas.filter(m => m.estado === "OCUPADA").length;
    const limpiezaCount = meseroMesas.filter(m => m.estado === "PENDIENTE_LIMPIEZA" || m.estado === "EN_LIMPIEZA").length;
    const reqCount = meseroMesas.reduce((acc, m) => acc + Number(m.solicitudes_pendientes || 0), 0);
    summaryEl.innerHTML = `
      <div class="mesero-summary-pill mesero-summary-free"><span>${meseroIcon("circle-check")} Libres</span><strong>${libresCount}</strong></div>
      <div class="mesero-summary-pill mesero-summary-occupied"><span>${meseroIcon("user-round")} Ocupadas</span><strong>${ocupadasCount}</strong></div>
      <div class="mesero-summary-pill mesero-summary-cleaning"><span>${meseroIcon("sparkles")} Por limpiar</span><strong>${limpiezaCount}</strong></div>
      <div class="mesero-summary-pill mesero-summary-requests"><span>${meseroIcon("bell")} Solicitudes</span><strong>${reqCount}</strong></div>
    `;
  }
  const readyByTable = new Map();
  (meseroPedidos || []).forEach(p => {
    if (p.estado === "LISTO") {
      const m = String(p.numero_mesa || "").match(/\d+/);
      if (m) readyByTable.set(Number(m[0]), (readyByTable.get(Number(m[0])) || 0) + 1);
    }
  });
  const statusFilter = document.getElementById("mesero-status-filter")?.value || "todos";
  const filtered = meseroMesas.filter(m => {
    const zoneMatch = meseroZoneFilter === "todas" || (m.zona || "Salón") === meseroZoneFilter;
    const statusMatch = statusFilter === "todos" || m.estado === statusFilter;
    return zoneMatch && statusMatch;
  });
  let html = "";
  filtered.forEach(m => {
    const readyCount = readyByTable.get(Number(m.numero_mesa)) || 0;
    const statusClass = ({
      LIBRE: "free",
      OCUPADA: "occupied",
      PENDIENTE_LIMPIEZA: "pending-cleaning",
      EN_LIMPIEZA: "cleaning"
    })[m.estado] || "unknown";
    const statusIcon = m.estado === "LIBRE" ? "circle-check"
      : m.estado === "OCUPADA" ? "user-round"
        : m.estado === "EN_LIMPIEZA" ? "sparkles" : "clock-3";
    const mesaId = Number(m.id) || 0;
    html += `
      <div class="mesa-card-mesero mesa-state-${statusClass}">
        <strong class="mesa-number">Mesa #${Number(m.numero_mesa)}</strong>
        <div class="mesa-zone">${meseroIcon("map-pin")} ${escapeMeseroHtml(m.zona || "Salón")}</div>
        <div class="mesa-client">${escapeMeseroHtml(m.cliente_actual || "Disponible")}</div>
        <span class="badge mesa-status mesa-status-${statusClass}">
          ${meseroIcon(statusIcon)} ${escapeMeseroHtml(m.estado)}
        </span>
        ${m.estado === 'OCUPADA' ? `
          <div class="mesa-occupancy">
            ${Number(m.tiempo_ocupacion_min) || 0} min · ${Number(m.pedidos_activos) || 0} pedido(s) activo(s)
          </div>
        ` : ''}
        ${readyCount > 0 ? `<div class="mesa-ready-pill">${meseroIcon("circle-check")} ${readyCount} plato(s) listo(s) en cocina</div>` : ""}
        ${m.solicitudes_pendientes ? `<div class="mesa-pending-requests">${meseroIcon("bell")} ${Number(m.solicitudes_pendientes)} solicitud(es) pendiente(s)</div>` : ""}
        ${m.estado === "PENDIENTE_LIMPIEZA" ? `<button class="btn btn-cta mesa-action" data-mesero-action="actualizarLimpiezaMesa" data-mesero-args='[${mesaId},"INICIAR"]'>${meseroIcon("sparkles")} Iniciar limpieza</button>` : ""}
        ${m.estado === "EN_LIMPIEZA" ? `<button class="btn btn-success mesa-action" data-mesero-action="actualizarLimpiezaMesa" data-mesero-args='[${mesaId},"FINALIZAR"]'>${meseroIcon("circle-check")} Marcar limpia y liberar</button>` : ""}
      </div>
    `;
  });
  container.innerHTML = html || `<div class="dd-empty-state"><span class="dd-empty-icon">${meseroIcon("utensils")}</span><h3 class="dd-empty-title">Sin mesas para este filtro</h3><p class="dd-empty-sub">Prueba otra zona o cambia el filtro de estado.</p></div>`;
}

async function openWaiterOrderModal(numMesa) {
  selectedMesaForWaiterOrder = Number(numMesa);
  waiterProductQuantities = {};
  document.getElementById("waiter-order-mesa-num").textContent = String(numMesa);
  if (document.getElementById("waiter-product-search")) document.getElementById("waiter-product-search").value = "";
  if (document.getElementById("waiter-order-notes")) document.getElementById("waiter-order-notes").value = "";
  openModal("waiter-order-modal");
  if (!meseroProducts.length) {
    await loadWaiterProducts();
    return;
  }
  renderWaiterProductsPicker();
}

async function loadWaiterProducts() {
  const container = document.getElementById("waiter-products-picker");
  if (!container) return;
  container.innerHTML = '<div class="waiter-products-status" role="status">Cargando productos disponibles…</div>';

  try {
    const res = await fetch("/api/v1/cliente/productos");
    const products = await res.json().catch(() => null);
    if (!res.ok) {
      const detail = typeof products?.detail === "string" ? products.detail : `No se pudo cargar el menú (HTTP ${res.status}).`;
      throw new Error(detail);
    }
    if (!Array.isArray(products)) {
      throw new Error("La respuesta del menú no tiene el formato esperado. Actualiza e inténtalo de nuevo.");
    }
    meseroProducts = products;
    renderWaiterProductsPicker();
  } catch (error) {
    console.error("No se pudieron cargar los productos para el pedido de mesa:", error);
    container.innerHTML = `
      <div class="waiter-products-error" role="alert">
        <p>${escapeMeseroHtml(error.message || "No se pudo cargar el menú.")}</p>
        <button type="button" class="btn btn-outline" data-mesero-action="retryWaiterProducts">Reintentar</button>
      </div>
    `;
  }
}

async function retryWaiterProducts() {
  meseroProducts = [];
  await loadWaiterProducts();
}

function renderWaiterProductsPicker() {
  const container = document.getElementById("waiter-products-picker");
  if (!container) return;
  const q = (document.getElementById("waiter-product-search")?.value || "").trim().toLowerCase();
  const list = meseroProducts.filter(p => !q || String(p.nombre || "").toLowerCase().includes(q));
  container.innerHTML = list.map(p => {
    const pid = Number(p.id);
    const qty = waiterProductQuantities[pid] || 0;
    const price = Number(p.precio_promocion || p.precio || 0).toFixed(2);
    return `
      <div class="waiter-product-row">
        <div class="waiter-product-info">
          <strong>${escapeMeseroHtml(p.nombre)}</strong>
          <small class="waiter-product-stock">$${price} (Stock: ${Number(p.stock || 0)})</small>
        </div>
        <div class="waiter-product-quantity">
          <button type="button" class="btn btn-outline waiter-quantity-button" aria-label="Quitar una unidad de ${escapeMeseroHtml(p.nombre)}" data-mesero-action="adjustWaiterProductQty" data-mesero-args='[${pid},-1]'>${meseroIcon("minus")}</button>
          <strong id="waiter-prod-qty-${pid}">${qty}</strong>
          <button type="button" class="btn btn-outline waiter-quantity-button" aria-label="Agregar una unidad de ${escapeMeseroHtml(p.nombre)}" data-mesero-action="adjustWaiterProductQty" data-mesero-args='[${pid},1]'>${meseroIcon("plus")}</button>
        </div>
      </div>
    `;
  }).join("") || `<div class="waiter-products-empty" role="status">${q ? "No hay productos que coincidan con la búsqueda." : "No hay productos disponibles con stock para agregar al pedido."}</div>`;
}

function adjustWaiterProductQty(prodId, delta) {
  const pid = Number(prodId);
  const next = Math.max(0, Math.min(20, (waiterProductQuantities[pid] || 0) + delta));
  waiterProductQuantities[pid] = next;
  const el = document.getElementById(`waiter-prod-qty-${pid}`);
  if (el) el.textContent = String(next);
}

async function submitWaiterTableOrder() {
  const detalles = Object.entries(waiterProductQuantities)
    .filter(([, qty]) => qty > 0)
    .map(([pid, qty]) => ({ producto_id: Number(pid), cantidad: Number(qty) }));
  if (!detalles.length) {
    showToast("Selecciona al menos 1 producto para enviar la comanda.", "warning");
    return;
  }
  try {
    const res = await fetch("/api/v1/mesero/pedidos", {
      method: "POST",
      headers: Auth.getHeaders(),
      body: JSON.stringify({
        numero_mesa: `Mesa ${selectedMesaForWaiterOrder}`,
        tipo: "mesa",
        modo_pago: "PAGAR_DESPUES",
        observaciones: document.getElementById("waiter-order-notes")?.value.trim() || null,
        detalles
      })
    });
    const body = await res.json();
    if (!res.ok) throw new Error(body.detail || "No se pudo registrar el pedido.");
    showToast(body.mensaje || "Comanda enviada a cocina.", "success");
    closeModal("waiter-order-modal");
    await loadMeseroData();
  } catch (err) {
    showToast(err.message, "danger");
  }
}

async function actualizarLimpiezaMesa(mesaId, accion) {
  try {
    const response = await fetch(`/api/v1/mesero/mesas/${mesaId}/limpieza`, {
      method: "PUT",
      headers: Auth.getHeaders(),
      body: JSON.stringify({ accion })
    });
    const body = await response.json();
    if (!response.ok) throw new Error(body.detail || "No se pudo actualizar la limpieza de la mesa.");
    showToast(accion === "INICIAR" ? "Limpieza iniciada." : `Mesa #${body.numero_mesa} limpia y disponible.`, "success");
    await loadMeseroData();
  } catch (error) {
    showToast(error.message, "danger");
  }
}

async function loadSolicitudesMesa() {
  try {
    const response = await fetch("/api/v1/mesero/solicitudes", { headers: Auth.getHeaders() });
    if (!response.ok) throw new Error("No se pudieron cargar las solicitudes de mesa.");
    meseroSolicitudes = await response.json();
    renderSolicitudesMesa();
  } catch (error) {
    console.error("Error al cargar solicitudes de mesa:", error);
    showToast(error.message, "danger");
  }
}

function renderSolicitudesMesa() {
  const container = document.getElementById("mesero-solicitudes-list");
  if (!container) return;
  if (meseroSolicitudes.length === 0) {
    container.innerHTML = `<p class="mesero-requests-empty">No hay solicitudes pendientes.</p>`;
    return;
  }
  container.innerHTML = meseroSolicitudes.map(item => {
    const label = item.tipo === "SOLICITAR_CUENTA" ? "Solicita la cuenta" : "Llama al mesero";
    const created = item.fecha_creacion ? new Date(item.fecha_creacion).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) : "";
    return `<article class="mesero-request-card">
      <strong>${meseroIcon("bell")} Mesa #${Number(item.mesa)} · ${label}</strong>
      ${item.nota ? `<p>${escapeMeseroHtml(item.nota)}</p>` : ""}
      <small class="mesero-request-time">${escapeMeseroHtml(created)}</small>
      <button class="btn btn-cta" data-mesero-action="resolveTableRequest" data-mesero-args='[${Number(item.id)},"ATENDIDA"]'>Marcar atendida</button>
      <button class="btn btn-outline" data-mesero-action="resolveTableRequest" data-mesero-args='[${Number(item.id)},"CANCELADA"]'>Descartar</button>
    </article>`;
  }).join("");
}

async function resolveTableRequest(requestId, estado) {
  try {
    const response = await fetch(`/api/v1/mesero/solicitudes/${requestId}/estado`, {
      method: "PUT",
      headers: Auth.getHeaders(),
      body: JSON.stringify({ estado })
    });
    const body = await response.json();
    if (!response.ok) throw new Error(body.detail || "No se pudo actualizar la solicitud.");
    await loadMeseroData();
  } catch (error) {
    showToast(error.message, "danger");
  }
}

async function loadPedidosActivos() {
  try {
    const res = await fetch("/api/v1/mesero/pedidos-activos", { headers: Auth.getHeaders() });
    if (!res.ok) throw new Error("No se pudieron cargar los pedidos activos.");
    meseroPedidos = await res.json();
    renderPedidosActivos();
  } catch (err) {
    console.error("Error al cargar pedidos mesero:", err);
    showToast(err.message, "danger");
  }
}

function renderPedidosActivos() {
  const container = document.getElementById("mesero-pedidos-list");
  const readyJump = document.getElementById("mesero-ready-jump");
  const readyOrdersCount = meseroPedidos.filter(p => p.estado === "LISTO").length;
  if (readyJump) {
    if (readyOrdersCount > 0) {
      readyJump.classList.remove("u-display-none");
      readyJump.innerHTML = `${meseroIcon("clipboard-list")} ${readyOrdersCount} listo(s) para servir <span aria-hidden="true">↓</span>`;
    } else {
      readyJump.classList.add("u-display-none");
    }
  }
  if (meseroPedidos.length === 0) {
    container.innerHTML = `<div class="mesero-orders-empty">No hay pedidos pendientes de entrega en mesa.</div>`;
    return;
  }

  let html = "";
  meseroPedidos.forEach(p => {
    // Separa bebidas de comida
    const bebidas = [];
    const comidas = [];

    p.detalles.forEach(d => {
      const prodName = d.producto ? d.producto.nombre : '';
      const safeLine = `${Number(d.cantidad) || 0}x ${escapeMeseroHtml(prodName)}`;
      const catName = (d.producto && d.producto.categoria) ? d.producto.categoria.nombre.toLowerCase() : '';
      
      if (catName.includes("bebida") || prodName.toLowerCase().includes("refresco") || prodName.toLowerCase().includes("jugo") || prodName.toLowerCase().includes("agua") || prodName.toLowerCase().includes("cerveza")) {
        bebidas.push(safeLine);
      } else {
        comidas.push(safeLine);
      }
    });

    const isListo = p.estado === "LISTO";
    const hasFreeTable = meseroMesas.some(table => table.estado === "LIBRE");
    const elapsedMinutes = p.fecha_creacion
      ? Math.max(0, Math.floor((Date.now() - new Date(p.fecha_creacion).getTime()) / 60000))
      : 0;
    const pedidoId = Number(p.id) || 0;

    html += `
      <div class="mesero-order-card ${isListo ? "is-ready" : ""}">
        <div>
          <div class="mesero-order-header">
            <strong class="mesero-order-title">#${pedidoId} - ${escapeMeseroHtml(p.numero_mesa)}</strong>
            <span class="badge mesero-order-status ${isListo ? "is-ready" : "is-preparing"}">
              ${meseroIcon(isListo ? "circle-check" : "clock-3")} ${escapeMeseroHtml(p.estado)}
            </span>
          </div>
          <div class="mesero-order-elapsed ${elapsedMinutes >= 15 ? "is-urgent" : ""}">
            ${elapsedMinutes >= 15 ? `${meseroIcon("circle-alert")} Prioridad · ` : `${meseroIcon("clock-3")} `}${elapsedMinutes} min transcurridos
          </div>
          <div class="mesero-order-customer">Cliente: <strong>${escapeMeseroHtml(p.nombre_factura || p.nombre_cliente_delivery || "Comensal")}</strong></div>
          <div class="mesero-order-total">Total: ${formatPriceDual(p.total)}</div>
          
          <!-- Bloque de Destacado de BEBIDAS para Entregas Rápidas en Mesa -->
          ${bebidas.length > 0 ? `
            <div class="mesero-order-drinks">
              <strong>${meseroIcon("cup-soda")} BEBIDAS (ENTREGA INMEDIATA):</strong>
              <div>${bebidas.join(", ")}</div>
            </div>
          ` : ''}

          <p class="mesero-order-dishes"><strong>${meseroIcon("utensils")} Platos:</strong> ${comidas.join(", ") || "Sin comida"}</p>
        </div>

        <div class="mesero-order-actions">
          <button class="btn-gold mesero-order-action" ${hasFreeTable ? "" : "disabled"} data-mesero-action="openCambiarMesaModal" data-mesero-args='[${pedidoId}]'>${meseroIcon("refresh-cw")} Cambiar Mesa</button>
          ${isListo ? `<button class="btn-gold mesero-order-action" data-mesero-action="marcarPedidoEntregado" data-mesero-args='[${pedidoId}]'>${meseroIcon("circle-check")} Entregado</button>` : `<span class="mesero-order-waiting">Esperando a que cocina termine</span>`}
        </div>
      </div>
    `;
  });

  container.innerHTML = html;
}

function openCambiarMesaModal(pedidoId) {
  selectedPedidoForSwap = meseroPedidos.find(p => p.id === pedidoId);
  if (!selectedPedidoForSwap) return;
  if (!meseroMesas.some(table => table.estado === "LIBRE")) {
    showToast("No hay mesas libres para reasignar este pedido.", "warning");
    return;
  }

  document.getElementById("swap-order-label").innerText = `Reasignar Pedido #${pedidoId} (Actualmente en ${selectedPedidoForSwap.numero_mesa})`;
  
  const select = document.getElementById("swap-nueva-mesa-select");
  let opts = "";
  meseroMesas.forEach(m => {
    if (m.estado === "LIBRE") {
      opts += `<option value="${m.numero_mesa}">Mesa #${m.numero_mesa} (Disponible)</option>`;
    }
  });
  select.innerHTML = opts;

  openModal("cambiar-mesa-modal");
}

async function submitCambiarMesa() {
  if (!selectedPedidoForSwap || meseroInFlightActions.has("swap")) return;
  const nuevaMesa = parseInt(document.getElementById("swap-nueva-mesa-select").value);
  meseroInFlightActions.add("swap");
  try {
    const res = await fetch(`/api/v1/mesero/pedidos/${selectedPedidoForSwap.id}/cambiar-mesa`, {
      method: "POST",
      headers: Auth.getHeaders(),
      body: JSON.stringify({ nueva_mesa: nuevaMesa })
    });

    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.detail || "Error al reasignar mesa");
    }
    const data = await res.json();
    showToast(data.mensaje, "success");
    closeModal("cambiar-mesa-modal");
    await loadMeseroData();
  } catch (err) {
    showToast(err.message, "danger");
  } finally {
    meseroInFlightActions.delete("swap");
  }
}

async function marcarPedidoEntregado(pedidoId) {
  const key = `deliver-${pedidoId}`;
  if (meseroInFlightActions.has(key)) return;
  meseroInFlightActions.add(key);
  try {
    const res = await fetch(`/api/v1/mesero/pedidos/${pedidoId}/marcar-entregado`, {
      method: "POST",
      headers: Auth.getHeaders()
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.detail || "Error al actualizar estado");
    }
    showToast(`Pedido #${pedidoId} entregado a la mesa`, "success");
    await loadMeseroData();
  } catch (err) {
    showToast(err.message, "danger");
  } finally {
    meseroInFlightActions.delete(key);
  }
}

function openModal(id) { document.getElementById(id).classList.add("open"); }
function closeModal(id) { document.getElementById(id).classList.remove("open"); }
