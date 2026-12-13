const Auth = {
  getToken() {
    return localStorage.getItem("token");
  },
  getUser() {
    const userStr = localStorage.getItem("user");
    return userStr ? JSON.parse(userStr) : null;
  },
  setToken(token) {
    localStorage.setItem("token", token);
    window.dispatchEvent(new Event("donde-david:auth-changed"));
  },
  setAuth(token, user) {
    if (token) localStorage.setItem("token", token);
    if (user) localStorage.setItem("user", JSON.stringify(user));
    window.dispatchEvent(new Event("donde-david:auth-changed"));
  },
  isAdmin() {
    const u = this.getUser();
    return !!(u && (u.rol === "admin" || u.rol === "supervisor"));
  },
  requireRole(allowedRoles, options = {}) {
    const { allowAdminOverride = true } = options;
    const u = this.getUser();
    if (!u) {
      window.location.replace("/login");
      return false;
    }
    // El Administrador tiene acceso universal a los paneles operativos con credenciales activas
    if (allowAdminOverride && this.isAdmin()) return true;
    const roles = Array.isArray(allowedRoles) ? allowedRoles : [allowedRoles];
    if (!roles.includes(u.rol)) {
      window.location.replace("/login");
      return false;
    }
    return true;
  },
  logout() {
    localStorage.removeItem("token");
    localStorage.removeItem("user");
    window.dispatchEvent(new Event("donde-david:auth-changed"));
    window.location.href = "/static/index.html";
  },
  getHeaders() {
    const token = this.getToken();
    return {
      "Content-Type": "application/json",
      ...(token ? { "Authorization": `Bearer ${token}` } : {})
    };
  },
  async login(username, password) {
    const res = await fetch("/api/v1/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ nombre_usuario: username, password })
    });
    if (!res.ok) {
      const err = await res.json();
      throw new Error(err.detail || "Error de inicio de sesión");
    }
    const data = await res.json();
    this.setAuth(data.access_token, data.usuario);
    return data;
  }
};
