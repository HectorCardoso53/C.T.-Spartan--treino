// ============================================================
// js/app.js — Utilitários compartilhados (ES Module)
// ============================================================

import { Auth } from "./auth.js";

// --------------------------------------------------------
// PREVIEW de foto no formulário de cadastro
// --------------------------------------------------------
const inputFoto = document.getElementById("a-foto");
const preview   = document.getElementById("preview-foto");

if (inputFoto && preview) {
  inputFoto.addEventListener("change", async () => {
    const file = inputFoto.files[0];
    if (!file) return;
    const base64 = await fileToBase64(file);
    preview.innerHTML = `
      <img src="${base64}" style="width:80px;height:80px;border-radius:50%;object-fit:cover;">`;
  });
}

// --------------------------------------------------------
// TOAST NOTIFICATIONS
// --------------------------------------------------------
export const Toast = {
  container: null,

  init() {
    if (!this.container) {
      this.container = document.createElement("div");
      this.container.className = "toast-container";
      document.body.appendChild(this.container);
    }
  },

  show(message, type = "default", duration = 3000) {
    this.init();
    const toast = document.createElement("div");
    toast.className = `toast ${type}`;
    toast.textContent = message;
    this.container.appendChild(toast);
    setTimeout(() => {
      toast.style.animation = "fadeIn 0.3s ease reverse";
      setTimeout(() => toast.remove(), 300);
    }, duration);
  },

  success(msg) { this.show(msg, "success"); },
  error(msg)   { this.show(msg, "error");   },
};

// --------------------------------------------------------
// FORMAT HELPERS
// --------------------------------------------------------
export const Fmt = {
  time(iso) {
    if (!iso) return "";
    const d = new Date(iso);
    return d.toLocaleString("pt-BR", {
      day: "2-digit", month: "2-digit",
      hour: "2-digit", minute: "2-digit",
    });
  },
  initials(name) {
    return (name || "?")
      .split(" ").map(n => n[0]).join("")
      .substring(0, 2).toUpperCase();
  },
  peso(p)  { return p ? `${p}kg` : "—"; },
  idade(i) { return i ? `${i} anos` : "—"; },
};

// --------------------------------------------------------
// NAVBAR RENDERER
// Label do role:
//   editor / admin → "Admin"
//   viewer         → "Auxiliar"
// --------------------------------------------------------
export function renderNavbar(container) {
  const session = Auth.getSession();
  if (!session || !container) return;

  const initials  = Fmt.initials(session.name);
  // editor / admin → "Admin" | viewer → "Auxiliar"
  const roleLabel = (session.role === "editor" || session.role === "admin")
    ? "Admin"
    : "Auxiliar";

  // Mostra o nome completo do usuário
  const nomeExibido = session.name || session.email || "Usuário";

  container.innerHTML = `
    <nav class="navbar">
      <div class="navbar-inner">
        <a href="dashboard.html" class="navbar-brand">
          <img src="./img/spartan.png" class="logo-navbar">
          <span class="brand-text">C.T. Spartan</span>
        </a>
        <div class="navbar-right">
          <div class="user-badge">
            <div class="avatar">${initials}</div>
            <div>
              <div class="name">${nomeExibido}</div>
              <div class="role">${roleLabel}</div>
            </div>
          </div>
          <button class="btn btn-ghost btn-sm" id="btn-logout">Sair</button>
        </div>
      </div>
    </nav>`;

  document.getElementById("btn-logout")
    ?.addEventListener("click", () => Auth.logout());
}

// --------------------------------------------------------
// MODAL HELPER
// --------------------------------------------------------
export const Modal = {
  open(html) {
    const overlay = document.createElement("div");
    overlay.className = "modal-overlay";
    overlay.innerHTML = `<div class="modal">${html}</div>`;
    overlay.addEventListener("click", e => {
      if (e.target === overlay) this.close(overlay);
    });
    document.body.appendChild(overlay);
    return overlay;
  },
  close(overlay) {
    overlay.style.animation = "fadeIn 0.2s ease reverse";
    setTimeout(() => overlay.remove(), 200);
  },
};

// --------------------------------------------------------
// CONFIRM DIALOG
// --------------------------------------------------------
export function confirmAction(message, onConfirm) {
  const overlay = Modal.open(`
    <div class="modal-header">
      <h3>Confirmar</h3>
      <button class="modal-close" id="modal-x">✕</button>
    </div>
    <p style="color: var(--white-muted); font-size: 0.9rem;">${message}</p>
    <div class="modal-actions">
      <button class="btn btn-ghost" id="modal-cancel">Cancelar</button>
      <button class="btn btn-danger" id="modal-ok">Confirmar</button>
    </div>`);
  overlay.querySelector("#modal-x").onclick      = () => Modal.close(overlay);
  overlay.querySelector("#modal-cancel").onclick = () => Modal.close(overlay);
  overlay.querySelector("#modal-ok").onclick     = () => { Modal.close(overlay); onConfirm(); };
}

// --------------------------------------------------------
// FILE TO BASE64
// --------------------------------------------------------
export function fileToBase64(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.readAsDataURL(file);
    reader.onload  = () => resolve(reader.result);
    reader.onerror = err => reject(err);
  });
}

// expõe globalmente para scripts inline nos HTMLs
window.Toast         = Toast;
window.Fmt           = Fmt;
window.Modal         = Modal;
window.confirmAction = confirmAction;
window.renderNavbar  = renderNavbar;
window.fileToBase64  = fileToBase64;