function escapeDeliveryText(value) {
  return String(value ?? "").replace(/[&<>"']/g, char => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  })[char]);
}

function getDeliveryStage(status) {
  if (status === "EN_CAMINO") return 3;
  if (status === "RECOGIDO") return 2;
  if (status === "ASIGNADO") return 1;
  return 0;
}

let courierLocationWatchId = null;
let courierLocationOrderId = null;
let lastCourierPositionSentAt = 0;
let courierLocationWarningShown = false;

document.addEventListener("DOMContentLoaded", () => {
  if (!Auth.requireRole("repartidor")) return;
  loadCourierOrders();
  new WSClient((event, data) => {
    if (["DELIVERY_ACTUALIZADO", "CAMBIO_ESTADO_PEDIDO", "PAGO_CONFIRMADO"].includes(event)
        || (["NUEVO_PEDIDO", "PAGO_MOVIL_PENDIENTE"].includes(event) && data.tipo === "delivery")) {
      loadCourierOrders();
    }
  });
});

document.addEventListener("click", event => {
  const button = event.target instanceof Element
    ? event.target.closest("[data-delivery-action]")
    : null;
  if (!button) return;

  const action = button.dataset.deliveryAction;
  if (action === "refresh") {
    loadCourierOrders();
  } else if (action === "logout") {
    Auth.logout();
  } else if (action === "update-status") {
    const orderId = Number(button.dataset.orderId);
    if (!Number.isSafeInteger(orderId) || orderId <= 0) {
      console.error("No se pudo actualizar el pedido: identificador inválido.");
      return;
    }
    updateCourierStatus(orderId, button.dataset.status);
  } else if (action === "confirm-delivery") {
    const orderId = Number(button.dataset.orderId);
    if (!Number.isSafeInteger(orderId) || orderId <= 0) {
      console.error("No se pudo confirmar la entrega: identificador inválido.");
      return;
    }
    confirmCourierDelivery(orderId);
  }
});

async function loadCourierOrders() {
  const container = document.getElementById("courier-orders");
  const unassignedContainer = document.getElementById("courier-unassigned-orders");
  container.innerHTML = '<div class="delivery-empty">Cargando tus pedidos…</div>';
  try {
    const [response, unassignedResponse] = await Promise.all([
      fetch("/api/v1/delivery/mis-pedidos", { headers: Auth.getHeaders() }),
      fetch("/api/v1/delivery/nuevos-pedidos", { headers: Auth.getHeaders() })
    ]);
    if (!response.ok || !unassignedResponse.ok) {
      const failedResponse = !response.ok ? response : unassignedResponse;
      const error = await failedResponse.json();
      throw new Error(error.detail || "No se pudieron cargar los pedidos.");
    }
    const orders = await response.json();
    const unassignedOrders = await unassignedResponse.json();
    document.getElementById("courier-count-unassigned").textContent = String(unassignedOrders.length);
    unassignedContainer.innerHTML = unassignedOrders.length
      ? unassignedOrders.map(renderUnassignedOrderCard).join("")
      : '<div class="delivery-empty">No hay pedidos nuevos por asignar.</div>';
    const activeRoute = orders.find(order => order.estado_delivery === "EN_CAMINO");
    if (activeRoute) {
      startCourierLocationSharing(activeRoute.id);
    } else {
      stopCourierLocationSharing();
    }
    const assigned = orders.filter(order => order.estado_delivery === "ASIGNADO").length;
    const route = orders.filter(order => ["RECOGIDO", "EN_CAMINO"].includes(order.estado_delivery)).length;
    const open = orders.filter(order => order.estado_delivery !== "ENTREGADO").length;
    document.getElementById("courier-count-assigned").textContent = String(assigned);
    document.getElementById("courier-count-route").textContent = String(route);
    document.getElementById("courier-count-open").textContent = String(open);
    if (!orders.length) {
      container.innerHTML = '<div class="delivery-empty">No tienes entregas asignadas.</div>';
      return;
    }
    const renderOrderCard = order => {
      let lat = Number.isFinite(Number(order.delivery_lat)) ? Number(order.delivery_lat) : null;
      let lng = Number.isFinite(Number(order.delivery_lng)) ? Number(order.delivery_lng) : null;
      if ((lat === null || lng === null) && order.direccion_delivery) {
        const coordMatch = String(order.direccion_delivery).match(/(-?\d{1,3}\.\d{3,})\s*,\s*(-?\d{1,3}\.\d{3,})/);
        if (coordMatch) {
          lat = parseFloat(coordMatch[1]);
          lng = parseFloat(coordMatch[2]);
        }
      }
      const hasCoords = lat !== null && lng !== null && Number.isFinite(lat) && Number.isFinite(lng);
      const cleanAddr = String(order.direccion_delivery || "")
        .replace(/\u{1F4CD}|\u{1F310}|\u{2705}|GPS:?|Lat:?|Lng:?|\(https?:\/\/[^)]+\)/giu, "")
        .trim();
      const mapsUrl = hasCoords
        ? `https://www.google.com/maps?q=${lat},${lng}`
        : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(cleanAddr || "Valencia")}`;
      const dirUrl = hasCoords
        ? `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}`
        : mapsUrl;
      const elapsedMinutes = order.fecha_creacion
        ? Math.max(0, Math.floor((Date.now() - new Date(order.fecha_creacion).getTime()) / 60000))
        : null;
      const canPickup = order.estado_delivery === "ASIGNADO" && order.estado === "LISTO";
      const canStartRoute = order.estado_delivery === "RECOGIDO";
      const canDeliver = order.estado_delivery === "EN_CAMINO";
      const deliveryPaymentAmount = order.moneda_pago === "VES"
        ? `Bs. ${Number(order.monto_pago || 0).toFixed(2)}`
        : `$${Number(order.monto_pago || order.total || 0).toFixed(2)}`;
      const physicalPaymentAtDoor = order.estado_pago === "PENDIENTE"
        && ["Efectivo", "Punto de Venta"].includes(order.metodo_pago);
      const deliveryPaymentMessage = order.estado_pago === "PAGADO"
        ? "Pago confirmado por Caja"
        : physicalPaymentAtDoor
          ? `Cobrar ${deliveryPaymentAmount} al cliente al entregar y llevar el pago a Caja`
          : order.estado_pago === "PENDIENTE_VALIDACION"
            ? "Pago digital pendiente de validación por Caja"
            : `Pendiente de confirmación por Caja · ${deliveryPaymentAmount}`;
      const currentStage = getDeliveryStage(order.estado_delivery);
      const details = (order.detalles || []).map(item => {
        let extras = [];
        try {
          const personalizations = JSON.parse(item.personalizaciones || "{}");
          extras = Array.isArray(personalizations.extras) ? personalizations.extras : [];
        } catch (error) {
          console.error(`Personalizaciones inválidas para el detalle ${item.id}.`, error);
        }
        return `<li><strong>${escapeDeliveryText(item.cantidad)} × ${escapeDeliveryText(item.producto?.nombre || "Producto")}</strong>${extras.length ? `<small class="delivery-item-extras">Extras: ${extras.map(escapeDeliveryText).join(", ")}</small>` : ""}</li>`;
      }).join("");
      return `<article class="delivery-card">
        <div class="delivery-card-header">
          <h2>Pedido #${escapeDeliveryText(order.id)}</h2>
          <strong class="delivery-state">${escapeDeliveryText(order.estado_delivery || "PENDIENTE")}</strong>
        </div>
        <div class="delivery-progress" role="img" aria-label="Progreso de entrega">
          ${[1, 2, 3].map(stage => `<span class="${currentStage >= stage ? "active" : ""}"></span>`).join("")}
        </div>
        <small class="delivery-stage-copy">${order.estado_delivery === "ENTREGADO" ? "Entregado correctamente" : currentStage === 1 ? "Paso 1/3: Recoge el pedido en el local" : currentStage === 2 ? "Paso 2/3: Inicia la ruta hacia el cliente" : "Paso 3/3: Pide al cliente su código OTP de 6 dígitos"}</small>
        ${elapsedMinutes !== null ? `<p><strong><i data-lucide="timer" aria-hidden="true"></i> Tiempo:</strong> ${elapsedMinutes} min desde el pedido</p>` : ""}
        <p><strong>Cliente:</strong> ${escapeDeliveryText(order.nombre_cliente_delivery || "Cliente")}</p>
        <p><strong>Teléfono:</strong> ${order.telefono_delivery ? `<a href="tel:${escapeDeliveryText(order.telefono_delivery)}">${escapeDeliveryText(order.telefono_delivery)}</a>` : "No indicado"}</p>
        <p><strong>Dirección:</strong> ${escapeDeliveryText(order.direccion_delivery || "Sin dirección")}</p>
        <div class="delivery-payment-summary" role="status">
          <strong>Pago: ${escapeDeliveryText(order.metodo_pago || "Por definir")} · ${escapeDeliveryText(deliveryPaymentAmount)}</strong>
          <span>${escapeDeliveryText(deliveryPaymentMessage)}. El código de 6 dígitos confirma la entrega; Caja confirma el pago.</span>
        </div>
        ${(hasCoords || cleanAddr) ? `
          <div class="delivery-route-actions">
            <a class="btn btn-outline" href="${mapsUrl}" target="_blank" rel="noopener noreferrer"><i data-lucide="map-pin" aria-hidden="true"></i> Ver punto en Google Maps</a>
            <a class="btn btn-cta" href="${dirUrl}" target="_blank" rel="noopener noreferrer"><i data-lucide="navigation" aria-hidden="true"></i> Iniciar navegación GPS</a>
          </div>
        ` : '<p role="status" class="delivery-address-missing">Falta la dirección de entrega.</p>'}
        <ul>${details}</ul>
        <div class="delivery-actions">
          ${canPickup ? `<button type="button" class="btn btn-cta" data-delivery-action="update-status" data-order-id="${escapeDeliveryText(order.id)}" data-status="RECOGIDO"><i data-lucide="package-check" aria-hidden="true"></i> Confirmar recogida</button>` : ""}
          ${canStartRoute ? `<button type="button" class="btn btn-cta" data-delivery-action="update-status" data-order-id="${escapeDeliveryText(order.id)}" data-status="EN_CAMINO"><i data-lucide="navigation" aria-hidden="true"></i> Iniciar entrega</button>` : ""}
          ${canDeliver ? `<label class="delivery-otp-field">Código de entrega del cliente
            <input id="delivery-otp-${escapeDeliveryText(order.id)}" class="form-control" inputmode="numeric" autocomplete="one-time-code" maxlength="6" pattern="[0-9]{6}" placeholder="6 dígitos">
          </label><button type="button" class="btn btn-cta" data-delivery-action="confirm-delivery" data-order-id="${escapeDeliveryText(order.id)}"><i data-lucide="circle-check" aria-hidden="true"></i> Confirmar entrega</button>` : ""}
        </div>
      </article>`;
    };
    const activeOrders = orders.filter(order => order.estado_delivery !== "ENTREGADO");
    const completedOrders = orders.filter(order => order.estado_delivery === "ENTREGADO");
    container.innerHTML =
      (activeOrders.length ? activeOrders.map(renderOrderCard).join("") : '<div class="delivery-empty">No tienes entregas pendientes por ahora.</div>') +
      (completedOrders.length ? `<details class="delivery-completed-group"><summary><i data-lucide="circle-check" aria-hidden="true"></i> Entregas completadas (${completedOrders.length})</summary>${completedOrders.map(renderOrderCard).join("")}</details>` : "");
    if (typeof window.renderAppIcons === "function") window.renderAppIcons(container);
  } catch (error) {
    container.innerHTML = `<div class="delivery-empty" role="alert">${escapeDeliveryText(error.message)}</div>`;
    if (unassignedContainer) {
      unassignedContainer.innerHTML = `<div class="delivery-empty" role="alert">${escapeDeliveryText(error.message)}</div>`;
    }
  }
}

function renderUnassignedOrderCard(order) {
  const amount = order.moneda_pago === "VES"
    ? `Bs. ${Number(order.monto_pago || 0).toFixed(2)}`
    : `$${Number(order.monto_pago || order.total || 0).toFixed(2)}`;
  const paymentMessage = order.estado_pago === "PENDIENTE_VALIDACION"
    ? "Pago digital pendiente de validación por Caja."
    : order.estado_pago === "PAGADO"
      ? "Pago validado por Caja; espera la asignación del reparto."
      : ["Efectivo", "Punto de Venta"].includes(order.metodo_pago)
        ? "El cliente paga al recibir; lleva el importe a Caja después de la entrega."
        : "Pedido pendiente de confirmación por Caja.";
  return `<article class="delivery-card delivery-unassigned-card">
    <div class="delivery-card-header">
      <h3>Pedido #${escapeDeliveryText(order.id)}</h3>
      <strong class="delivery-state">Pendiente de asignación</strong>
    </div>
    <div class="delivery-payment-summary" role="status">
      <strong>${escapeDeliveryText(order.metodo_pago || "Método por definir")} · ${escapeDeliveryText(amount)}</strong>
      <span>${escapeDeliveryText(paymentMessage)} Caja asigna el repartidor. La dirección y los datos del cliente aparecerán después de la asignación.</span>
    </div>
  </article>`;
}

function stopCourierLocationSharing() {
  if (courierLocationWatchId !== null && navigator.geolocation) {
    navigator.geolocation.clearWatch(courierLocationWatchId);
  }
  courierLocationWatchId = null;
  courierLocationOrderId = null;
  const status = document.getElementById("courier-location-status");
  if (status) status.textContent = "La ubicación en vivo se activa al iniciar una entrega.";
}

function startCourierLocationSharing(orderId) {
  if (courierLocationWatchId !== null && courierLocationOrderId === orderId) return;
  stopCourierLocationSharing();
  const status = document.getElementById("courier-location-status");
  if (!navigator.geolocation) {
    if (status) status.textContent = "Este dispositivo no permite compartir ubicación. Mantén actualizada la dirección del cliente.";
    return;
  }

  courierLocationOrderId = orderId;
  courierLocationWarningShown = false;
  if (status) status.textContent = "Solicitando ubicación del dispositivo para compartirla durante esta entrega…";
  courierLocationWatchId = navigator.geolocation.watchPosition(async position => {
    const now = Date.now();
    if (now - lastCourierPositionSentAt < 10000) return;
    lastCourierPositionSentAt = now;
    try {
      const response = await fetch(`/api/v1/delivery/pedidos/${orderId}/ubicacion`, {
        method: "POST",
        headers: Auth.getHeaders(),
        body: JSON.stringify({
          lat: position.coords.latitude,
          lng: position.coords.longitude
        })
      });
      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.detail || "No se pudo actualizar la ubicación.");
      }
      if (status) status.textContent = "Compartiendo tu ubicación con el cliente cada pocos segundos.";
    } catch (error) {
      console.error("No se pudo compartir la ubicación del repartidor:", error);
      if (!courierLocationWarningShown) {
        showToast(error.message, "warning");
        courierLocationWarningShown = true;
      }
    }
  }, error => {
    console.warn("El navegador no pudo obtener la ubicación del repartidor:", error.message);
    if (!courierLocationWarningShown) {
      showToast("Activa el GPS y permite la ubicación para que el cliente pueda seguir la entrega.", "warning");
      courierLocationWarningShown = true;
    }
    if (status) status.textContent = "Ubicación no disponible. Revisa el permiso de GPS del navegador.";
  }, {
    enableHighAccuracy: true,
    maximumAge: 5000,
    timeout: 15000
  });
}

window.addEventListener("beforeunload", stopCourierLocationSharing);

async function updateCourierStatus(orderId, estado) {
  try {
    const response = await fetch(`/api/v1/delivery/pedidos/${orderId}/estado`, {
      method: "POST",
      headers: Auth.getHeaders(),
      body: JSON.stringify({ estado })
    });
    if (!response.ok) {
      const error = await response.json();
      throw new Error(error.detail || "No se pudo actualizar el pedido.");
    }
    showToast(estado === "RECOGIDO" ? "Pedido recogido." : "Ruta iniciada.", "success");
    await loadCourierOrders();
  } catch (error) {
    showToast(error.message, "danger");
  }
}

async function confirmCourierDelivery(orderId) {
  const codeInput = document.getElementById(`delivery-otp-${orderId}`);
  const code = codeInput?.value.trim() || "";
  if (!/^\d{6}$/.test(code)) {
    showToast("El código de entrega debe tener 6 dígitos.", "warning");
    return;
  }
  try {
    const response = await fetch(`/api/v1/delivery/pedidos/${orderId}/entregar`, {
      method: "POST",
      headers: Auth.getHeaders(),
      body: JSON.stringify({ codigo_otp: code })
    });
    if (!response.ok) {
      const error = await response.json();
      throw new Error(error.detail || "No se pudo confirmar la entrega.");
    }
    showToast(`Pedido #${orderId} entregado.`, "success");
    await loadCourierOrders();
  } catch (error) {
    showToast(error.message, "danger");
  }
}
