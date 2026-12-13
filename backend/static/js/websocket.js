class WSClient {
  constructor(onEventCallback) {
    this.onEventCallback = onEventCallback;
    this.socket = null;
    this.reconnectTimer = null;
    this.connect();
  }

  connect() {
    const token = localStorage.getItem("token");
    if (!token) return;

    const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
    const host = window.location.host;
    const wsUrl = `${protocol}//${host}/ws`;

    this.socket = new WebSocket(wsUrl);

    this.socket.onopen = () => {
      console.log("Conexión WebSocket establecida con el servidor.");
      this.socket.send(JSON.stringify({ token }));
    };

    this.socket.onmessage = (event) => {
      try {
        const payload = JSON.parse(event.data);
        if (this.onEventCallback) {
          this.onEventCallback(payload.event, payload.data || {});
        }
      } catch (e) {
        console.error("Error al procesar mensaje WebSocket:", e);
      }
    };

    this.socket.onclose = (event) => {
      if ([4401, 4403, 4408].includes(event.code)) {
        console.warn("WebSocket rechazado: inicia sesión con una cuenta de personal.");
        return;
      }
      console.warn("Conexión WebSocket cerrada. Reintentando en 3 segundos...");
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = setTimeout(() => this.connect(), 3000);
    };

    this.socket.onerror = (err) => {
      console.error("Error WebSocket:", err);
    };
  }
}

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
