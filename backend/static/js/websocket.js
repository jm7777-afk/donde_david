const wsEventSubscribers = new Set();
let sharedWebSocket = null;
let wsReconnectTimer = null;
let wsRetryAttempt = 0;

function getStoredWebSocketToken() {
  try {
    return localStorage.getItem("token");
  } catch (error) {
    console.error("No se pudo leer la sesión para conectar en tiempo real.", error);
    return null;
  }
}

function publishWebSocketState(state) {
  window.dispatchEvent(new CustomEvent("donde-david:connection-state", { detail: { state } }));
}

function scheduleWebSocketReconnect() {
  clearTimeout(wsReconnectTimer);
  if (!getStoredWebSocketToken()) {
    publishWebSocketState("unavailable");
    return;
  }
  if (!navigator.onLine) {
    publishWebSocketState("offline");
    return;
  }

  publishWebSocketState("reconnecting");
  const delayMs = Math.min(30000, 1000 * (2 ** wsRetryAttempt));
  wsRetryAttempt = Math.min(wsRetryAttempt + 1, 5);
  wsReconnectTimer = setTimeout(connectSharedWebSocket, delayMs);
}

function connectSharedWebSocket() {
  clearTimeout(wsReconnectTimer);
  const token = getStoredWebSocketToken();
  if (!token) {
    publishWebSocketState("unavailable");
    return;
  }
  if (!navigator.onLine) {
    publishWebSocketState("offline");
    return;
  }
  if (sharedWebSocket && [WebSocket.CONNECTING, WebSocket.OPEN].includes(sharedWebSocket.readyState)) return;

  publishWebSocketState("connecting");
  const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
  const socket = new WebSocket(`${protocol}//${window.location.host}/ws`);
  sharedWebSocket = socket;

  socket.onopen = () => {
    if (sharedWebSocket !== socket) return;
    const activeToken = getStoredWebSocketToken();
    if (!activeToken) {
      sharedWebSocket = null;
      socket.close(1000, "Sesión finalizada");
      publishWebSocketState("unavailable");
      return;
    }

    try {
      socket.send(JSON.stringify({ token: activeToken }));
      wsRetryAttempt = 0;
      publishWebSocketState("connected");
    } catch (error) {
      console.error("No se pudo iniciar la sesión WebSocket.", error);
      socket.close();
    }
  };

  socket.onmessage = event => {
    try {
      const payload = JSON.parse(event.data);
      wsEventSubscribers.forEach(callback => {
        try {
          callback(payload.event, payload.data || {});
        } catch (error) {
          console.error("Error en un consumidor de eventos WebSocket:", error);
        }
      });
    } catch (error) {
      console.error("Error al procesar mensaje WebSocket:", error);
    }
  };

  socket.onclose = event => {
    if (sharedWebSocket !== socket) return;
    sharedWebSocket = null;
    if (event.code === 4401) {
      console.warn("WebSocket rechazado: la sesión expiró o no es válida.");
      publishWebSocketState("unauthorized");
      return;
    }
    if (event.code === 4403) {
      console.warn("WebSocket rechazado: este rol no tiene acceso al canal operativo.");
      publishWebSocketState("forbidden");
      return;
    }
    if (event.code === 4408) {
      console.warn("WebSocket rechazado: venció el tiempo de autenticación.");
      publishWebSocketState("auth-timeout");
      return;
    }
    scheduleWebSocketReconnect();
  };

  socket.onerror = error => {
    if (sharedWebSocket === socket) {
      publishWebSocketState("reconnecting");
      console.error("Error WebSocket:", error);
    }
  };
}

class WSClient {
  constructor(onEventCallback) {
    if (typeof onEventCallback === "function") wsEventSubscribers.add(onEventCallback);
    connectSharedWebSocket();
  }
}

window.addEventListener("donde-david:auth-changed", () => {
  clearTimeout(wsReconnectTimer);
  wsRetryAttempt = 0;
  const previousSocket = sharedWebSocket;
  sharedWebSocket = null;
  if (previousSocket && previousSocket.readyState < WebSocket.CLOSING) {
    previousSocket.close(1000, "Sesión actualizada");
  }
  if (getStoredWebSocketToken()) connectSharedWebSocket();
  else publishWebSocketState("unavailable");
});

window.addEventListener("offline", () => {
  clearTimeout(wsReconnectTimer);
  const previousSocket = sharedWebSocket;
  sharedWebSocket = null;
  if (previousSocket && previousSocket.readyState < WebSocket.CLOSING) {
    previousSocket.close(1000, "Sin conexión");
  }
  publishWebSocketState(getStoredWebSocketToken() ? "offline" : "unavailable");
});

window.addEventListener("online", () => {
  wsRetryAttempt = 0;
  connectSharedWebSocket();
});

function escapeNotificationHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, ch => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  })[ch]);
}

document.addEventListener("click", event => {
  const target = event.target instanceof Element ? event.target.closest("[data-priority-alert-ack]") : null;
  if (target) acknowledgePriorityAlert(target.dataset.alertId);
});

function showToast(message, type = "info", durationMs = 4000, isHighPriority = false) {
  let container = document.getElementById("toast-container");
  if (!container) {
    container = document.createElement("div");
    container.id = "toast-container";
    document.body.appendChild(container);
  }

  const iconMap = {
    success: "circle-check",
    danger: "circle-alert",
    warning: "circle-alert",
    info: "bell"
  };

  const toast = document.createElement("div");
  toast.className = `toast toast-${type}${isHighPriority ? " toast-priority" : ""}`;
  toast.setAttribute("role", "status");
  toast.setAttribute("aria-live", "polite");
  const content = document.createElement("div");
  content.className = "toast-content";
  const iconName = iconMap[type] || "bell";
  const icon = document.createElement(window.lucide ? "i" : "span");
  if (window.lucide) {
    icon.dataset.lucide = iconName;
  } else {
    icon.textContent = type === "success" ? "OK" : type === "info" ? "i" : "!";
  }
  icon.className = "toast-icon";
  icon.setAttribute("aria-hidden", "true");
  const text = document.createElement("span");
  text.className = "toast-message";
  text.textContent = String(message ?? "");
  const close = document.createElement("button");
  close.type = "button";
  close.className = "toast-close";
  close.setAttribute("aria-label", "Cerrar notificación");
  close.textContent = "×";
  close.addEventListener("click", () => toast.remove());
  content.append(icon, text);
  toast.append(content, close);
  container.appendChild(toast);

  setTimeout(() => {
    if (toast.parentNode) {
      toast.classList.add("is-leaving");
      setTimeout(() => { if (toast.parentNode) toast.remove(); }, 300);
    }
  }, durationMs);
}

const _priorityAlertRecentTags = new Map();
let _priorityAlertSeq = 0;

function playOperationalAlertSound(level = "high") {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const tones = level === "critical" ? [880, 1174.66, 1318.51] : [783.99, 987.77];
    tones.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = level === "critical" ? "triangle" : "sine";
      const start = ctx.currentTime + idx * 0.11;
      osc.frequency.setValueAtTime(freq, start);
      gain.gain.setValueAtTime(0.24, start);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.25);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + 0.26);
    });
    if (navigator.vibrate) {
      navigator.vibrate(level === "critical" ? [200, 80, 200] : [140]);
    }
  } catch (err) {
    console.debug("Audio de notificación no disponible:", err);
  }
}

function ensurePriorityAlertsMount() {
  let region = document.getElementById("priority-alerts-region");
  if (region) return region;
  region = document.createElement("section");
  region.id = "priority-alerts-region";
  region.className = "priority-alerts-region";
  region.setAttribute("role", "region");
  region.setAttribute("aria-label", "Notificaciones de alta prioridad");
  region.innerHTML = `<div id="priority-alerts-list"></div>`;
  region.addEventListener("click", evt => {
    if (evt.target === region) {
      const list = document.getElementById("priority-alerts-list");
      if (list) list.innerHTML = "";
      region.classList.remove("has-alerts");
    }
  });

  const header = document.getElementById("app-header");
  if (header && header.parentNode) {
    header.parentNode.insertBefore(region, header.nextSibling);
  } else {
    document.body.insertBefore(region, document.body.firstChild);
  }
  return region;
}

function acknowledgePriorityAlert(alertId) {
  const el = document.getElementById(alertId);
  if (el) el.remove();
  const region = document.getElementById("priority-alerts-region");
  const list = document.getElementById("priority-alerts-list");
  if (region && list) {
    region.classList.toggle("has-alerts", list.children.length > 0);
  }
}

function notifyHighPriority({
  area = "SISTEMA",
  title = "Alerta operativa",
  message = "",
  level = "high",
  tag = null,
  silent = false,
  autoDismissMs = 0,
  badgeText = null
} = {}) {
  const now = Date.now();
  if (tag) {
    const prevTs = _priorityAlertRecentTags.get(tag) || 0;
    if (now - prevTs < 1500) return;
    _priorityAlertRecentTags.set(tag, now);
  }

  ensurePriorityAlertsMount();
  const list = document.getElementById("priority-alerts-list");
  if (!list) return;

  if (!silent) {
    playOperationalAlertSound(level);
    showToast(`[${area}] ${title}: ${message}`, level === "critical" ? "danger" : "warning", 7000, true);
  }

  const alertId = `priority-alert-${++_priorityAlertSeq}`;
  const card = document.createElement("div");
  card.id = alertId;
  card.className = `priority-alert-card${level === "critical" ? " is-critical" : ""}`;
  card.setAttribute("role", "alert");
  card.setAttribute("aria-live", "assertive");
  const timeText = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" });
  const badgeLabel = badgeText || `${area} · ALTA PRIORIDAD`;
  const acknowledgementIcon = window.lucide
    ? '<i data-lucide="check" class="priority-alert-icon" aria-hidden="true"></i>'
    : "✓";
  card.innerHTML = `
    <div>
      <div>
        <span class="priority-alert-badge">${escapeNotificationHtml(badgeLabel)}</span>
        <strong>${escapeNotificationHtml(title)}</strong>
        <small class="priority-alert-time">${escapeNotificationHtml(timeText)}</small>
      </div>
      <div class="priority-alert-message">${escapeNotificationHtml(message)}</div>
    </div>
    <div class="priority-alert-actions">
      <button type="button" class="priority-alert-ack-btn" data-priority-alert-ack data-alert-id="${alertId}">${acknowledgementIcon} Entendido</button>
    </div>
  `;
  list.insertBefore(card, list.firstChild);
  while (list.children.length > 5) {
    list.removeChild(list.lastChild);
  }
  const region = document.getElementById("priority-alerts-region");
  if (region) region.classList.add("has-alerts");
  if (Number(autoDismissMs) > 0) {
    setTimeout(() => acknowledgePriorityAlert(alertId), Number(autoDismissMs));
  }

  if (typeof Notification !== "undefined" && Notification.permission === "granted" && document.hidden) {
    try {
      new Notification(`[${area}] ${title}`, { body: message, tag: tag || alertId });
    } catch (e) {}
  }
}
