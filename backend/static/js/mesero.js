let meseroMesas = [];
let meseroPedidos = [];
let meseroSolicitudes = [];
let meseroProducts = [];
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

document.addEventListener("DOMContentLoaded", () => {
  if (!Auth.requireRole("mesero")) return;

  loadConfigPublica();
  loadMeseroData();

  new WSClient((event, data) => {
    if (event === "NUEVO_PEDIDO" || event === "CAMBIO_ESTADO_PEDIDO" || event === "PAGO_CONFIRMADO"
        || event === "SOLICITUD_MESA" || event === "SOLICITUD_MESA_ACTUALIZADA"
        || event === "MESA_ACTUALIZADA") {
      loadMeseroData();
      if (event === "SOLICITUD_MESA") {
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
  await Promise.all([loadMesas(), loadPedidosActivos(), loadSolicitudesMesa()]);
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
      <div class="mesero-summary-pill"><span>🟢 Libres</span><strong>${libresCount}</strong></div>
      <div class="mesero-summary-pill"><span>🔴 Ocupadas</span><strong>${ocupadasCount}</strong></div>
      <div class="mesero-summary-pill"><span>🧹 Por limpiar</span><strong>${limpiezaCount}</strong></div>
      <div class="mesero-summary-pill"><span>🔔 Solicitudes</span><strong>${reqCount}</strong></div>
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
    html += `
      <div class="mesa-card-mesero ${escapeMeseroHtml(m.estado)}">
        <strong style="font-size: 1.2rem; color: #fff;">Mesa #${Number(m.numero_mesa)}</strong>
        <div style="font-size:0.72rem;color:var(--cyan-accent);font-weight:800;">📍 ${escapeMeseroHtml(m.zona || "Salón")}</div>
        <div style="font-size: 0.8rem; color: var(--text-muted); margin: 0.3rem 0;">${escapeMeseroHtml(m.cliente_actual || 'Disponible')}</div>
        <span class="badge" style="background: ${m.estado === 'OCUPADA' ? 'var(--neon-red)' : m.estado === 'LIBRE' ? 'var(--neon-green)' : 'var(--gold-accent)'}; color: ${m.estado === 'PENDIENTE_LIMPIEZA' || m.estado === 'EN_LIMPIEZA' ? '#000' : '#fff'}; font-size: 0.7rem; padding: 0.2rem 0.5rem; border-radius: 6px;">
          ${escapeMeseroHtml(m.estado)}
        </span>
        ${m.estado === 'OCUPADA' ? `
          <div style="font-size: 0.78rem; color: var(--gold-accent); margin-top: 0.55rem;">
            ${m.tiempo_ocupacion_min || 0} min · ${m.pedidos_activos || 0} pedido(s) activo(s)
          </div>
        ` : ''}
        ${readyCount > 0 ? `<div class="mesa-ready-pill">✅ ${readyCount} plato(s) listo(s) en cocina</div>` : ""}
        ${m.solicitudes_pendientes ? `<div style="margin-top:.55rem;color:var(--color-yellow);font-weight:800">🔔 ${m.solicitudes_pendientes} solicitud(es) pendiente(s)</div>` : ''}
        ${m.estado === "LIBRE" || m.estado === "OCUPADA" ? `<button type="button" class="btn btn-outline" style="width:100%;margin-top:.65rem;font-size:0.78rem;" onclick="openWaiterOrderModal(${Number(m.numero_mesa)})">📝 Tomar pedido</button>` : ""}
        ${m.estado === "PENDIENTE_LIMPIEZA" ? `<button class="btn btn-cta" style="width:100%;margin-top:.75rem" onclick="actualizarLimpiezaMesa(${m.id}, 'INICIAR')">🧹 Iniciar limpieza</button>` : ""}
        ${m.estado === "EN_LIMPIEZA" ? `<button class="btn btn-success" style="width:100%;margin-top:.75rem" onclick="actualizarLimpiezaMesa(${m.id}, 'FINALIZAR')">✅ Marcar limpia y liberar</button>` : ""}
      </div>
    `;
  });
  container.innerHTML = html || `<div class="dd-empty-state"><span class="dd-empty-icon">🪑</span><h3 class="dd-empty-title">Sin mesas para este filtro</h3><p class="dd-empty-sub">Prueba otra zona o cambia el filtro de estado.</p></div>`;
}

async function openWaiterOrderModal(numMesa) {
  selectedMesaForWaiterOrder = Number(numMesa);
  waiterProductQuantities = {};
  document.getElementById("waiter-order-mesa-num").textContent = String(numMesa);
  if (document.getElementById("waiter-product-search")) document.getElementById("waiter-product-search").value = "";
  if (document.getElementById("waiter-order-notes")) document.getElementById("waiter-order-notes").value = "";
  if (!meseroProducts.length) {
    try {
      const res = await fetch("/api/v1/cliente/productos");
      if (res.ok) meseroProducts = await res.json();
    } catch (e) {}
  }
  renderWaiterProductsPicker();
  openModal("waiter-order-modal");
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
        <div>
          <strong>${escapeMeseroHtml(p.nombre)}</strong>
          <small style="display:block;color:var(--gold-accent);">$${price} (Stock: ${Number(p.stock || 0)})</small>
        </div>
        <div style="display:flex;align-items:center;gap:0.4rem;">
          <button type="button" class="btn btn-outline" style="padding:0.2rem 0.5rem;" onclick="adjustWaiterProductQty(${pid}, -1)">-</button>
          <strong id="waiter-prod-qty-${pid}">${qty}</strong>
          <button type="button" class="btn btn-outline" style="padding:0.2rem 0.5rem;" onclick="adjustWaiterProductQty(${pid}, 1)">+</button>
        </div>
      </div>
    `;
  }).join("") || `<div style="text-align:center;color:var(--text-muted);padding:1rem;">Sin productos disponibles.</div>`;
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
    container.innerHTML = `<p style="color:var(--text-muted);margin:.25rem">No hay solicitudes pendientes.</p>`;
    return;
  }
  container.innerHTML = meseroSolicitudes.map(item => {
    const label = item.tipo === "SOLICITAR_CUENTA" ? "Solicita la cuenta" : "Llama al mesero";
    const created = item.fecha_creacion ? new Date(item.fecha_creacion).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) : "";
    return `<article style="border:1px solid var(--toon-border);border-radius:10px;padding:.85rem">
      <strong>Mesa #${item.mesa} · ${label}</strong>
      ${item.nota ? `<p>${escapeMeseroHtml(item.nota)}</p>` : ""}
      <small style="display:block;color:var(--text-muted);margin:.35rem 0">${created}</small>
      <button class="btn btn-cta" onclick="resolveTableRequest(${item.id}, 'ATENDIDA')">Marcar atendida</button>
      <button class="btn btn-outline" onclick="resolveTableRequest(${item.id}, 'CANCELADA')">Descartar</button>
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
      readyJump.textContent = `📋 ${readyOrdersCount} listo(s) para servir ↓`;
    } else {
      readyJump.classList.add("u-display-none");
    }
  }
  if (meseroPedidos.length === 0) {
    container.innerHTML = `<div style="color: var(--text-muted); text-align: center; padding: 2rem; background: var(--toon-card); border-radius: var(--radius-md); grid-column: 1 / -1;">No hay pedidos pendientes de entrega en mesa.</div>`;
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

    html += `
      <div style="background: var(--toon-card); border: 1px solid ${isListo ? 'var(--neon-green)' : 'var(--toon-border)'}; border-radius: var(--radius-md); padding: 1.25rem; display: flex; flex-direction: column; justify-content: space-between;">
        <div>
          <div style="display: flex; justify-content: space-between; align-items: center;">
            <strong style="font-size: 1.2rem; color: #fff;">#${p.id} - ${escapeMeseroHtml(p.numero_mesa)}</strong>
            <span class="badge" style="background: ${isListo ? 'var(--neon-green)' : 'var(--gold-accent)'}; color: #000; font-size: 0.75rem; font-weight: 800; padding: 0.2rem 0.6rem; border-radius: 6px;">
              ${escapeMeseroHtml(p.estado)}
            </span>
          </div>
          <div style="font-size: 0.78rem; color: ${elapsedMinutes >= 15 ? 'var(--neon-red)' : 'var(--text-muted)'}; font-weight: 800; margin-top: 0.35rem;">
            ${elapsedMinutes >= 15 ? 'Prioridad · ' : ''}${elapsedMinutes} min transcurridos
          </div>
          <div style="font-size: 0.85rem; color: #fff; margin-top: 0.3rem;">Cliente: <strong>${escapeMeseroHtml(p.nombre_factura || p.nombre_cliente_delivery || 'Comensal')}</strong></div>
          <div style="font-size: 0.85rem; color: var(--gold-accent); font-weight: 800;">Total: ${formatPriceDual(p.total)}</div>
          
          <!-- Bloque de Destacado de BEBIDAS para Entregas Rápidas en Mesa -->
          ${bebidas.length > 0 ? `
            <div style="background: rgba(0,245,212,0.1); border: 1px solid var(--cyan-accent); border-radius: 8px; padding: 0.5rem 0.75rem; margin: 0.6rem 0;">
              <strong style="color: var(--cyan-accent); font-size: 0.78rem; display: block;">🥤 BEBIDAS (ENTREGA INMEDIATA):</strong>
              <div style="color: #fff; font-size: 0.82rem; font-weight: 700;">${bebidas.join(', ')}</div>
            </div>
          ` : ''}

          <p style="font-size: 0.85rem; color: var(--text-muted); margin: 0.4rem 0;"><strong>🍽️ Platos:</strong> ${comidas.join(', ') || 'Sin comida'}</p>
        </div>

        <div style="display: flex; flex-wrap:wrap; gap: 0.5rem; margin-top: 1rem; border-top: 1px dashed var(--toon-border); padding-top: 0.75rem;">
          <button class="btn-gold" ${hasFreeTable ? "" : "disabled"} style="flex: 1; min-width:9rem; padding: 0.4rem 0.6rem; font-size: 0.75rem; background: transparent; border: 1px solid var(--gold-accent); color: var(--gold-accent);" onclick="openCambiarMesaModal(${p.id})">🔄 Cambiar Mesa</button>
          ${isListo ? `<button class="btn-gold" style="flex: 1; min-width:9rem; padding: 0.4rem 0.6rem; font-size: 0.75rem;" onclick="marcarPedidoEntregado(${p.id})">✅ Entregado</button>` : `<span style="flex:1;align-self:center;color:var(--text-muted);font-size:.8rem">Esperando a que cocina termine</span>`}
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
