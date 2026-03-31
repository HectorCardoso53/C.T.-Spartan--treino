// ============================================================
// js/auth.js — Autenticação via Firebase Authentication
// Login com e-mail e senha cadastrados no Firebase Console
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
// Chame no topo de cada página antes de qualquer outra coisa
// ============================================================
export function initAuth() {
  return new Promise((resolve) => {
    onAuthStateChanged(auth, async (user) => {
      if (user) {
        const perfil = await _getPerfil(user.uid);
        _session = {
          uid:   user.uid,
          email: user.email,
          name:  perfil?.name || user.email,
          role:  perfil?.role || "auxiliar",
        };
      } else {
        _session = null;
      }
      resolve(_session);
    });
  });
}

// ============================================================
// LOGIN — email + senha reais do Firebase Console
// ============================================================
export async function login(email, password) {
  try {
    const cred   = await signInWithEmailAndPassword(auth, email.trim(), password);
    const perfil = await _getPerfil(cred.user.uid);
    _session = {
      uid:   cred.user.uid,
      email: cred.user.email,
      name:  perfil?.name || cred.user.email,
      role:  perfil?.role || "auxiliar",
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

export function isAdmin() {
  return _session?.role === "admin";
}

// ============================================================
// PERFIL EXTRA no Firestore
// Coleção: "usuarios" / doc: uid do Firebase Auth
// Campos:  name (string), role ("admin" | "auxiliar")
//
// Como configurar um usuário:
//   1. Crie no Firebase Console → Authentication → Add user
//      (preencha e-mail e senha reais)
//   2. Copie o UID gerado
//   3. No Firestore → usuarios/{uid} → Adicione os campos:
//      name: "Nome do usuário"
//      role: "admin"  ou  "auxiliar"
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
  getUsers,
  saveUserProfile,
  removeUserProfile,
};

window.Auth = Auth;