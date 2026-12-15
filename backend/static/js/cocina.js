let kdsOrders = [];
let timerInterval = null;
let kdsModeFilter = "todos";
let kdsSearchTerm = "";
let kdsLayoutMode = "kanban";
let kdsHistoryMode = false;
let kdsSoundEnabled = true;
let kdsWakeLockSentinel = null;
const updatingKdsOrderIds = new Set();
const updatingKdsItemIds = new Set();

function escapeKdsHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, ch => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  })[ch]);
}

const kdsIconNames = new Set([
  "utensils", "settings-2", "log-out", "search", "scale", "zoom-in", "layout-grid",
  "volume-2", "volume-x", "monitor", "check", "circle-check", "clock-3", "circle-alert",
  "truck", "shopping-bag", "printer", "flame", "package", "sparkles", "clipboard-list",
  "archive", "banknote", "menu"
]);

function kdsIcon(name) {
  if (!kdsIconNames.has(name)) throw new Error(`Icono KDS no permitido: ${name}`);
  return `<i data-lucide="${name}" aria-hidden="true"></i>`;
}

function renderKdsIcons(root = document) {
  if (window.lucide && typeof window.lucide.createIcons === "function") {
    window.lucide.createIcons({ root });
  }
}

function renderKdsShellIcons() {
  const roleBadge = document.querySelector("#app-header .universal-role-badge.cocina");
  if (roleBadge && !roleBadge.querySelector("[data-lucide], svg.lucide")) {
    const icon = document.createElement("i");
    icon.dataset.lucide = "utensils";
    icon.setAttribute("aria-hidden", "true");
    roleBadge.replaceChildren(icon, document.createTextNode(" COCINA"));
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
  renderKdsIcons(document.getElementById("app-header") || document);
}

const kdsActions = {
  toggleKDSOptionsPanel: trigger => toggleKDSOptionsPanel(trigger),
  toggleKDSHistory,
  setKDSGridScale,
  toggleKDSLayout,
  toggleKDSSound,
  toggleKDSFullscreenWake,
  closeModal,
  updateItemStatus,
  printKdsComanda,
  updateOrderStatus,
  logout: () => Auth.logout()
};

document.addEventListener("click", event => {
  const trigger = event.target.closest("[data-kds-action]");
  if (!trigger) return;
  const action = kdsActions[trigger.dataset.kdsAction];
  if (!action) return;
  let args = [];
  if (trigger.dataset.kdsArgs) {
    try {
      args = JSON.parse(trigger.dataset.kdsArgs);
    } catch (error) {
      console.error("Argumentos de acción KDS inválidos:", error);
      return;
    }
  }
  if (trigger.dataset.kdsPassTrigger === "true") args.unshift(trigger);
  action(...args);
});

document.addEventListener("input", event => {
  const input = event.target.closest("[data-kds-input]");
  if (input && input.dataset.kdsInput === "setKDSSearch") setKDSSearch(input.value);
});

document.addEventListener("change", event => {
  const input = event.target.closest("[data-kds-change]");
  if (input && input.dataset.kdsChange === "setKDSModeFilter") setKDSModeFilter(input.value);
});

function toggleKDSOptionsPanel(triggerBtn) {
  const panel = document.getElementById("kds-options-panel");
  if (!panel) return;
  panel.hidden = !panel.hidden;
  if (triggerBtn) triggerBtn.setAttribute("aria-expanded", String(!panel.hidden));
}

document.addEventListener("DOMContentLoaded", () => {
  renderKdsShellIcons();
  renderKdsIcons();
  const iconObserver = new MutationObserver(records => {
    records.forEach(record => record.addedNodes.forEach(node => {
      if (node.nodeType === Node.ELEMENT_NODE
          && (node.matches("i[data-lucide]") || node.querySelector("i[data-lucide]"))) {
        renderKdsIcons(node);
      }
    }));
  });
  iconObserver.observe(document.body, { childList: true, subtree: true });

  // Check auth
  if (!Auth.requireRole("cocina")) return;

  loadKDSOrders();

  // Listen to WebSocket events
  new WSClient((event, data) => {
    if (event === "NUEVO_PEDIDO" || event === "PAGO_CONFIRMADO" || (event === "PAGO_VALIDADO" && data.aprobado !== false)) {
      playChimeSound();
      notifyHighPriority({
        area: "COCINA",
        title: "Nueva comanda para preparar",
        message: `Pedido #${data.id || data.pedido_id || ""} · ${data.numero_mesa || "Caja"}.`,
        level: "critical",
        tag: `cocina-new-${data.id || data.pedido_id || ""}`,
      });
      loadKDSOrders();
    } else if (event === "CAMBIO_ESTADO_PEDIDO") {
      if (data.nuevo_estado === "CANCELADO") {
        notifyHighPriority({
          area: "COCINA",
          title: "Comanda cancelada",
          message: `Pedido #${data.pedido_id || ""} fue cancelado.`,
          level: "high",
          tag: `cocina-cancel-${data.pedido_id || ""}`,
        });
      }
      loadKDSOrders();
    }
  });

  // Start live timers update every 5 seconds
  timerInterval = setInterval(() => {
    if (kdsHistoryMode) loadKDSOrders();
    else renderKDSOrders();
  }, 15000);
});

async function loadKDSOrders() {
  try {
    const params = new URLSearchParams();
    if (kdsModeFilter !== "todos") params.set("tipo", kdsModeFilter);
    if (kdsHistoryMode) {
      params.set("dias", "14");
      params.set("limite", "100");
    }
    const endpoint = kdsHistoryMode ? "pedidos/historial" : "pedidos";
    const res = await fetch(`/api/v1/cocina/${endpoint}?${params}`, {
      headers: Auth.getHeaders()
    });
    if (!res.ok) throw new Error("Error al cargar pedidos de cocina");
    kdsOrders = await res.json();
    renderKDSOrders();
  } catch (err) {
    console.error(err);
    showToast(err.message, "danger");
  }
}

function renderKDSOrders() {
  const container = document.getElementById("kds-grid");
  if (!container) return;

  const searchTerm = kdsSearchTerm.trim().toLocaleLowerCase();
  const visibleOrders = kdsOrders.filter(order => {
    if (!searchTerm) return true;
    return String(order.id).includes(searchTerm)
      || String(order.numero_mesa || "").toLocaleLowerCase().includes(searchTerm)
      || order.detalles.some(detail => String(detail.producto?.nombre || "").toLocaleLowerCase().includes(searchTerm));
  });
  if (kdsHistoryMode) {
    renderKDSHistory(visibleOrders);
    return;
  }
  const countEl = document.getElementById("kds-order-count");
  if (countEl) {
    const pendCount = visibleOrders.filter(o => o.estado === "PENDIENTE" || o.estado === "COBRADO").length;
    const prepCount = visibleOrders.filter(o => o.estado === "EN_PREPARACION").length;
    const readyCount = visibleOrders.filter(o => o.estado === "LISTO").length;
    countEl.innerText = `Pendientes: ${pendCount} · Cocina: ${prepCount} · Listos: ${readyCount}`;
  }

  const alldayEl = document.getElementById("kds-allday-summary");
  if (alldayEl) {
    const countsByItem = new Map();
    visibleOrders.filter(o => o.estado !== "LISTO").forEach(o => {
      (o.detalles || []).forEach(d => {
        if (d.estado === "LISTO") return;
        const name = d.producto?.nombre || "Producto";
        countsByItem.set(name, (countsByItem.get(name) || 0) + (Number(d.cantidad) || 0));
      });
    });
    if (countsByItem.size) {
      alldayEl.hidden = false;
      alldayEl.innerHTML = `<strong class="kds-allday-title">${kdsIcon("flame")} RESUMEN EN COLA:</strong>`
        + Array.from(countsByItem.entries())
          .sort((a, b) => b[1] - a[1])
          .map(([name, qty]) => `<span class="kds-allday-chip">${qty}× ${escapeKdsHtml(name)}</span>`)
          .join("");
    } else {
      alldayEl.hidden = true;
      alldayEl.innerHTML = "";
    }
  }

  if (visibleOrders.length === 0) {
    container.innerHTML = `
      <div class="kds-empty-state">
        <span class="kds-empty-icon">${kdsIcon("sparkles")}</span>
        <h2>${kdsOrders.length ? "No hay resultados para este filtro" : "No hay comandas pendientes"}</h2>
        <p>${kdsOrders.length ? "Prueba otra modalidad o búsqueda." : "¡Excelente trabajo! La cocina está al día."}</p>
      </div>
    `;
    return;
  }

  // Clasificación en 3 columnas KDS
  const pendientes = visibleOrders.filter(o => o.estado === "PENDIENTE" || o.estado === "COBRADO");
  const preparando = visibleOrders.filter(o => o.estado === "EN_PREPARACION");
  const listos = visibleOrders.filter(o => o.estado === "LISTO");

  function buildColumnHtml(title, icon, ordersList, bgBadge, nextStatus, nextBtnLabel, btnClass) {
    let orderCardsHtml = "";
    if (ordersList.length === 0) {
      orderCardsHtml = `<div class="kds-empty-column">Sin comandas</div>`;
    } else {
      ordersList.forEach(order => {
        const elapsedMinutes = getElapsedMinutes(order.fecha_creacion);
        const isUrgent = elapsedMinutes >= 15;
        const slaClass = isUrgent ? "timer-badge timer-urgent" : elapsedMinutes >= 8 ? "timer-badge sla-warn" : "timer-badge sla-ok";
        const urgentBorder = isUrgent ? 'urgent' : '';
        const modeRaw = String(order.tipo || "mesa").toLowerCase();
        const modeTag = modeRaw === "delivery"
          ? `${kdsIcon("truck")} Delivery`
          : modeRaw === "llevar" ? `${kdsIcon("shopping-bag")} Para llevar` : `${kdsIcon("utensils")} Mesa`;

        let itemsHtml = "";
        const renderedComboGroups = new Set();
        order.detalles.forEach(d => {
          let customText = "";
          let personalizations = {};
          if (d.personalizaciones && typeof d.personalizaciones === "object") {
            personalizations = d.personalizaciones;
          } else if (typeof d.personalizaciones === "string" && d.personalizaciones.trim()) {
            try {
              const parsed = JSON.parse(d.personalizaciones);
              if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
                personalizations = parsed;
              }
            } catch (error) {
              console.warn(`No se pudieron leer las personalizaciones del detalle ${Number(d.id)}.`, error);
            }
          }
          const combo = personalizations.combo;
          const comboId = Number(combo?.promocion_id);
          const comboSequence = Number(combo?.secuencia);
          const comboGroupKey = Number.isInteger(comboId) && comboId > 0
            && Number.isInteger(comboSequence) && comboSequence > 0
            ? `${comboId}:${comboSequence}`
            : "";
          if (comboGroupKey && !renderedComboGroups.has(comboGroupKey)) {
            renderedComboGroups.add(comboGroupKey);
            itemsHtml += `
              <div class="kds-combo-heading">
                ${kdsIcon("package")}
                <strong>Combo: ${escapeKdsHtml(combo.titulo || "Combo")}</strong>
                <span>Componentes para preparar</span>
              </div>
            `;
          }
          // Muestra de Ingredientes Base del Producto
          if (d.producto && d.producto.ingredientes_json) {
            try {
              const ingList = typeof d.producto.ingredientes_json === 'string' 
                ? JSON.parse(d.producto.ingredientes_json) 
                : d.producto.ingredientes_json;
              if (Array.isArray(ingList) && ingList.length > 0) {
                customText += `<br><small class="kds-item-note kds-ingredients">${kdsIcon("utensils")} <em>Ingredientes: ${ingList.map(escapeKdsHtml).join(', ')}</em></small>`;
              } else if (typeof ingList === 'string' && ingList.trim()) {
                customText += `<br><small class="kds-item-note kds-ingredients">${kdsIcon("utensils")} <em>Ingredientes: ${escapeKdsHtml(ingList)}</em></small>`;
              }
            } catch(e) {
              if (typeof d.producto.ingredientes_json === 'string' && d.producto.ingredientes_json.trim()) {
                customText += `<br><small class="kds-item-note kds-ingredients">${kdsIcon("utensils")} <em>Ingredientes: ${escapeKdsHtml(d.producto.ingredientes_json)}</em></small>`;
              }
            }
          }
          if (Array.isArray(personalizations.opciones) && personalizations.opciones.length > 0) {
            customText += `<br><small class="kds-item-note kds-modifications">${kdsIcon("sparkles")} Modificaciones: ${personalizations.opciones.map(escapeKdsHtml).join(', ')}</small>`;
          }
          if (d.observaciones) {
            customText += `<br><small class="kds-item-note kds-customer-note">${kdsIcon("circle-alert")} Nota Cliente: ${escapeKdsHtml(d.observaciones)}</small>`;
          }

          itemsHtml += `
            <div class="kds-item-row${comboGroupKey ? " kds-combo-component" : ""}">
              <div>
                <strong class="kds-item-name">${Number(d.cantidad) || 0}x ${escapeKdsHtml(d.producto ? d.producto.nombre : 'Producto')}</strong>
                ${customText}
              </div>
              <button class="btn btn-outline kds-item-status" data-kds-action="updateItemStatus" data-kds-args='[${Number(d.id)},"${d.estado === 'LISTO' ? 'PENDIENTE' : 'LISTO'}"]'>
                ${d.estado === 'LISTO' ? `${kdsIcon("circle-check")} Listo` : `${kdsIcon("clock-3")} Pendiente`}
              </button>
            </div>
          `;
        });

        orderCardsHtml += `
          <div class="kds-card status-${escapeKdsHtml(order.estado)} ${urgentBorder}" data-kds-mode="${escapeKdsHtml(modeRaw)}">
            <div class="kds-card-header">
              <div>
                <h3 class="kds-card-title">#${Number(order.id)} - ${escapeKdsHtml(order.numero_mesa)}</h3>
                <span class="kds-mode-pill">${modeTag}</span>
              </div>
              <div class="kds-card-meta">
                <button type="button" class="btn btn-outline kds-print-button" data-kds-action="printKdsComanda" data-kds-args='[${Number(order.id)}]' title="Imprimir comanda" aria-label="Imprimir comanda ${Number(order.id)}">${kdsIcon("printer")}</button>
                <span class="${slaClass}" aria-label="${isUrgent ? "Comanda urgente" : "Tiempo transcurrido"}">${kdsIcon(isUrgent ? "circle-alert" : "clock-3")} ${isUrgent ? "URGENTE · " : ""}${elapsedMinutes} min</span>
              </div>
            </div>

            <div class="kds-items">
              ${itemsHtml}
            </div>

            ${nextStatus ? `
              <button class="btn ${btnClass} kds-order-action" data-kds-action="updateOrderStatus" data-kds-args='[${Number(order.id)},"${nextStatus}"]'>
                ${nextBtnLabel}
              </button>
            ` : `
              <div class="kds-ready-state">
                ${order.tipo === "llevar" ? `${kdsIcon("package")} LISTO PARA RETIRAR · Validación en caja` : order.tipo === "delivery" ? `${kdsIcon("truck")} LISTO PARA DESPACHO` : `${kdsIcon("circle-check")} LISTO · ESPERANDO MESERO`}
              </div>
            `}
          </div>
        `;
      });
    }

    return `
      <div class="kds-column">
        <div class="kds-column-header">
          <h2>
            ${kdsIcon(icon)} <span>${title}</span>
          </h2>
          <span class="kds-column-count kds-column-count-${bgBadge}">${ordersList.length}</span>
        </div>
        <div>
          ${orderCardsHtml}
        </div>
      </div>
    `;
  }

  if (kdsLayoutMode === "compact") {
    const allCardsHtml = [
      buildColumnHtml("RECIBIDOS", "clipboard-list", pendientes, "received", "EN_PREPARACION", `${kdsIcon("flame")} INICIAR PREPARACIÓN`, "btn-cta"),
      buildColumnHtml("PREPARANDO", "utensils", preparando, "preparing", "LISTO", `${kdsIcon("circle-check")} MARCAR PEDIDO LISTO`, "btn-success"),
      buildColumnHtml("LISTOS", "circle-check", listos, "ready", null, null, null)
    ].join("");
    container.innerHTML = `<div class="kds-compact-grid">${allCardsHtml}</div>`;
    return;
  }

  const htmlHtml = `
    <div class="kds-columns-layout">
      ${buildColumnHtml("RECIBIDOS", "clipboard-list", pendientes, "received", "EN_PREPARACION", `${kdsIcon("flame")} INICIAR PREPARACIÓN`, "btn-cta")}
      ${buildColumnHtml("PREPARANDO", "utensils", preparando, "preparing", "LISTO", `${kdsIcon("circle-check")} MARCAR PEDIDO LISTO`, "btn-success")}
      ${buildColumnHtml("LISTOS", "circle-check", listos, "ready", null, null, null)}
    </div>
  `;

  container.innerHTML = htmlHtml;
}

function renderKDSHistory(orders) {
  const container = document.getElementById("kds-grid");
  if (!container) return;
  const countEl = document.getElementById("kds-order-count");
  if (countEl) countEl.textContent = `Historial · ${orders.length} pedido(s)`;
  if (!orders.length) {
    container.innerHTML = `
      <div class="kds-empty-state">
        <span class="kds-empty-icon">${kdsIcon("archive")}</span>
        <h2>No hay pedidos listos en el historial</h2>
        <p>Se muestran pedidos listos o entregados de los últimos 14 días.</p>
      </div>
    `;
    return;
  }
  container.innerHTML = `<section class="kds-history-list" aria-label="Pedidos listos recientes">${
    orders.map(order => {
      const completedAt = order.fecha_entrega || order.fecha_creacion;
      const completedLabel = completedAt && Number.isFinite(Date.parse(completedAt))
        ? new Date(completedAt).toLocaleString()
        : "Fecha no disponible";
      const items = (order.detalles || []).map(detail =>
        `<li>${Number(detail.cantidad) || 0}× ${escapeKdsHtml(detail.producto?.nombre || "Producto")}</li>`
      ).join("");
      return `
        <article class="kds-history-card">
          <div class="kds-history-heading">
            <strong>#${Number(order.id)} · ${escapeKdsHtml(order.numero_mesa || "Pedido")}</strong>
            <span class="badge badge-${escapeKdsHtml(order.estado)}">${escapeKdsHtml(order.estado === "ENTREGADO" ? "Entregado" : "Listo")}</span>
          </div>
          <small>${escapeKdsHtml(completedLabel)} · ${escapeKdsHtml(order.tipo || "")}</small>
          <ul>${items}</ul>
        </article>
      `;
    }).join("")
  }</section>`;
  renderKdsIcons(container);
}

function toggleKDSHistory() {
  kdsHistoryMode = !kdsHistoryMode;
  const button = document.getElementById("kds-history-btn");
  if (button) {
    button.setAttribute("aria-pressed", String(kdsHistoryMode));
    button.innerHTML = `${kdsIcon(kdsHistoryMode ? "clipboard-list" : "archive")} ${kdsHistoryMode ? "Volver a activos" : "Historial listos"}`;
  }
  loadKDSOrders();
}

function setKDSModeFilter(value) {
  kdsModeFilter = value;
  loadKDSOrders();
}

function setKDSSearch(value) {
  kdsSearchTerm = value;
  renderKDSOrders();
}

function toggleKDSLayout() {
  kdsLayoutMode = kdsLayoutMode === "kanban" ? "compact" : "kanban";
  const btn = document.getElementById("kds-layout-btn");
  if (btn) btn.innerHTML = `${kdsIcon("layout-grid")} ${kdsLayoutMode === "kanban" ? "Kanban" : "Compacta"}`;
  renderKDSOrders();
}

function toggleKDSSound() {
  kdsSoundEnabled = !kdsSoundEnabled;
  const btn = document.getElementById("kds-sound-btn");
  if (btn) btn.innerHTML = `${kdsIcon(kdsSoundEnabled ? "volume-2" : "volume-x")} ${kdsSoundEnabled ? "Alarma ON" : "Silencio"}`;
  if (kdsSoundEnabled) playChimeSound();
}

async function toggleKDSFullscreenWake() {
  const btn = document.getElementById("kds-wakelock-btn");
  try {
    if (!document.fullscreenElement) {
      await document.documentElement.requestFullscreen();
    } else {
      await document.exitFullscreen();
    }
  } catch (err) {}
  try {
    if ("wakeLock" in navigator && !kdsWakeLockSentinel) {
      kdsWakeLockSentinel = await navigator.wakeLock.request("screen");
    }
  } catch (err) {}
  if (btn) btn.innerHTML = `${kdsIcon("monitor")} ${document.fullscreenElement ? "Salir Pantalla" : "Pantalla"}`;
}

function printKdsComanda(orderId) {
  const order = kdsOrders.find(o => Number(o.id) === Number(orderId));
  if (!order || typeof window.printThermalDocument !== "function") return;
  const rows = (order.detalles || []).map(d => `
    <div class="dd-thermal-row"><span><strong>${Number(d.cantidad) || 1}x</strong> ${escapeKdsHtml(d.producto?.nombre || "Producto")}</span></div>
    ${d.observaciones ? `<div class="kds-print-note">Nota: ${escapeKdsHtml(d.observaciones)}</div>` : ""}
  `).join("");
  window.printThermalDocument(
    `<div class="dd-thermal-row"><span>Comanda #${order.id}</span><span>${escapeKdsHtml(order.numero_mesa)}</span></div><hr>${rows}`,
    `COMANDA COCINA #${order.id}`
  );
}

function getElapsedMinutes(dateStr) {
  if (!dateStr) return 0;
  const created = new Date(dateStr);
  const now = new Date();
  const diffMs = now - created;
  return Math.max(0, Math.floor(diffMs / 60000));
}

async function updateOrderStatus(orderId, newStatus) {
  if (updatingKdsOrderIds.has(orderId)) return;
  updatingKdsOrderIds.add(orderId);
  try {
    const res = await fetch(`/api/v1/cocina/pedidos/${orderId}/estado?estado=${encodeURIComponent(newStatus)}`, {
      method: "PUT",
      headers: Auth.getHeaders()
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.detail || "Error al actualizar el estado");
    }
    showToast(`Comanda #${orderId} actualizada a ${newStatus}`, "success");
    await loadKDSOrders();
  } catch (err) {
    showToast(err.message, "danger");
  } finally {
    updatingKdsOrderIds.delete(orderId);
  }
}

async function updateItemStatus(itemId, newStatus) {
  if (updatingKdsItemIds.has(itemId)) return;
  updatingKdsItemIds.add(itemId);
  try {
    const res = await fetch(`/api/v1/cocina/detalles/${itemId}/estado?estado=${encodeURIComponent(newStatus)}`, {
      method: "PUT",
      headers: Auth.getHeaders()
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.detail || "Error al actualizar estado del ítem");
    }
    await loadKDSOrders();
  } catch (err) {
    showToast(err.message, "danger");
  } finally {
    updatingKdsItemIds.delete(itemId);
  }
}

// Synthesize audio chime alert for new incoming orders
function playChimeSound() {
  if (!kdsSoundEnabled) return;
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(587.33, ctx.currentTime); // D5
    osc.frequency.setValueAtTime(880, ctx.currentTime + 0.15); // A5

    gain.gain.setValueAtTime(0.3, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.5);

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.start();
    osc.stop(ctx.currentTime + 0.5);
  } catch (e) {
    console.log("Audio notice blocked or unsupported.");
  }
}

function setKDSGridScale(scaleClass) {
  const grid = document.getElementById("kds-grid");
  if (!grid) return;
  grid.classList.remove("scale-sm", "scale-md", "scale-lg");
  grid.classList.add(scaleClass);
  showToast("Escala de pantalla KDS fijada", "info");
}
