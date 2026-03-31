// ============================================================
// js/firebase-config.js
// Inicializa Firebase e exporta os serviços usados no app.
//
// COMO USAR:
//   1. Copie .env.example para .env e preencha com seus dados
//   2. Se usar HTML puro (sem bundler), substitua as variáveis
//      abaixo pelos valores reais do seu Firebase Console e
//      NUNCA suba esse arquivo com dados reais para o GitHub.
//      Adicione js/firebase-config.js ao .gitignore nesse caso.
//
// Firebase Console → Configurações → Seus apps → Config SDK
// ============================================================

import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import { getAuth }        from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import { getFirestore }   from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import { getStorage }     from "https://www.gstatic.com/firebasejs/10.12.2/firebase-storage.js";

// ⚠️  Se você NÃO usa um bundler (Vite/Webpack), cole aqui
//     os valores diretamente e adicione este arquivo ao .gitignore.
const firebaseConfig = {
  apiKey: "AIzaSyC6br4odYs7CPm2QcQeyOcr0mUgkWwUmHA",
  authDomain: "planilha-de-treino-d80d5.firebaseapp.com",
  projectId: "planilha-de-treino-d80d5",
  storageBucket: "planilha-de-treino-d80d5.firebasestorage.app",
  messagingSenderId: "198182242221",
  appId: "1:198182242221:web:6dd31a5860d812e5090324"          // substitua
};

const app     = initializeApp(firebaseConfig);
export const auth    = getAuth(app);
export const db      = getFirestore(app);
export const storage = getStorage(app);
