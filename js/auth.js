// ============================================================
// js/auth.js — Autenticação via Firebase Authentication
// ============================================================

import {
  signInWithEmailAndPassword,
  signOut,
  onAuthStateChanged,
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";

import {
  doc,
  getDoc,
  setDoc,
  collection,
  getDocs,
  deleteDoc,
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

import { auth, db } from "./firebase-config.js";

// ============================================================
// SESSÃO EM MEMÓRIA
// ============================================================
let _session = null;

// ============================================================
// INIT — escuta o estado de autenticação do Firebase
// ============================================================
export function initAuth() {
  return new Promise((resolve) => {
    onAuthStateChanged(auth, async (user) => {
      if (user) {
        const perfil = await _getPerfil(user.uid);
        _session = {
          uid:   user.uid,
          email: user.email,
          name:  perfil?.name  || user.email,
          role:  perfil?.role  || "viewer",  // padrão seguro: somente leitura
        };
      } else {
        _session = null;
      }
      resolve(_session);
    });
  });
}

// ============================================================
// LOGIN
// ============================================================
export async function login(email, password) {
  try {
    const cred   = await signInWithEmailAndPassword(auth, email.trim(), password);
    const perfil = await _getPerfil(cred.user.uid);
    _session = {
      uid:   cred.user.uid,
      email: cred.user.email,
      name:  perfil?.name  || cred.user.email,
      role:  perfil?.role  || "viewer",
    };
    return _session;
  } catch (err) {
    console.error("Login error:", err.code, err.message);
    return null;
  }
}

// ============================================================
// LOGOUT
// ============================================================
export async function logout() {
  await signOut(auth);
  _session = null;
  window.location.href = "index.html";
}

// ============================================================
// SESSÃO ATUAL
// ============================================================
export function getSession() {
  return _session;
}

// ============================================================
// REQUIRE — redireciona se não autenticado
// ============================================================
export async function requireAuth(redirectUrl = "index.html") {
  if (!_session) {
    window.location.href = redirectUrl;
    return null;
  }
  return _session;
}

// ============================================================
// HELPERS DE ROLE
// editor → lê e escreve tudo, registra anamneses
// viewer → somente leitura, não registra anamneses
// ============================================================
export function isEditor() {
  return _session?.role === "editor" || _session?.role === "admin";
}

export function isViewer() {
  return !!_session; // qualquer logado pode ler
}

// Mantém compatibilidade com código antigo que chama isAdmin()
export function isAdmin() {
  return isEditor();
}

// ============================================================
// PERFIL EXTRA no Firestore
// Coleção: "usuarios" / doc: uid do Firebase Auth
//
// Campos no Firestore:
//   name:  "Nome do usuário"
//   role:  "editor"   → lê e escreve, registra anamneses
//          "viewer"   → somente leitura
//
// Como configurar:
//   Firebase Console → Firestore → usuarios/{uid}
//   Documento 1:
//     ID: mWR992Iy5nevIMn1IzGlQHG1HlL2
//     name: "Rodrigo Pedroso"
//     role: "editor"
//   Documento 2:
//     ID: btb76f0xTTVPWbziF8f5qAzD0W12
//     name: "Treinadores"
//     role: "viewer"
// ============================================================
async function _getPerfil(uid) {
  try {
    const snap = await getDoc(doc(db, "usuarios", uid));
    return snap.exists() ? snap.data() : null;
  } catch {
    return null;
  }
}

// ============================================================
// GERENCIAR USUÁRIOS (painel admin)
// ============================================================
export async function getUsers() {
  const snap = await getDocs(collection(db, "usuarios"));
  return snap.docs.map(d => ({ uid: d.id, ...d.data() }));
}

export async function saveUserProfile(uid, { name, role }) {
  await setDoc(doc(db, "usuarios", uid), { name, role }, { merge: true });
}

export async function removeUserProfile(uid) {
  await deleteDoc(doc(db, "usuarios", uid));
}

// ============================================================
// EXPORT GLOBAL
// ============================================================
export const Auth = {
  initAuth,
  login,
  logout,
  getSession,
  require:           requireAuth,
  isAdmin,
  isEditor,
  isViewer,
  getUsers,
  saveUserProfile,
  removeUserProfile,
};

window.Auth = Auth;