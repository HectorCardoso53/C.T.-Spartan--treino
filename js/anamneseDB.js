// ============================================================
// js/anamneseDB.js
// Camada de acesso ao Firestore para anamneses diárias.
//
// ESTRUTURA NO FIRESTORE:
//
//   anamneses/{alunoId}/
//     ├─ meses/
//     │    └─ {ano-mes}/           ← ex: "2026-04"
//     │         dias: ["2026-04-07", "2026-04-12"]   ← índice (1 leitura)
//     └─ dias/
//          └─ {isoDate}/           ← ex: "2026-04-07"
//               └─ relatos/
//                    └─ {autoId}
//                         texto:   string
//                         usuario: string
//                         uid:     string
//                         ts:      Timestamp
//
// LEITURAS POR NAVEGAÇÃO DE MÊS (antes → depois):
//   Antes:  31 queries (1 por dia)
//   Depois:  1 query  (índice do mês) + N queries sob demanda ao abrir o dia
//
// OPERAÇÕES AO SALVAR UM RELATO:
//   1. addDoc no relato           → 1 escrita
//   2. setDoc (merge) no índice   → 1 escrita (arrayUnion é idempotente)
// ============================================================

import { db } from "./firebase-config.js";
import {
  collection,
  doc,
  addDoc,
  getDoc,
  getDocs,
  setDoc,
  query,
  orderBy,
  serverTimestamp,
  arrayUnion,
  Timestamp,
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

// ── Referências ──────────────────────────────────────────────

/** Subcoleção de relatos de um dia específico */
function relatosRef(alunoId, isoDate) {
  return collection(db, "anamneses", alunoId, "dias", isoDate, "relatos");
}

/** Documento de índice do mês — ex: anamneses/{id}/meses/2026-04 */
function mesRef(alunoId, ano, mes) {
  const chave = `${ano}-${String(mes + 1).padStart(2, "0")}`;
  return doc(db, "anamneses", alunoId, "meses", chave);
}

// ── Leitura do mês — 1 query em vez de 31 ────────────────────

/**
 * Retorna um Set com as datas ISO que têm ao menos 1 relato no mês.
 * Usa o documento de índice; se ele não existir (meses antigos sem índice),
 * cai no fallback de varredura completa e reconstrói o índice automaticamente.
 *
 * @param {string} alunoId
 * @param {number} ano
 * @param {number} mes   — 0-indexed (igual a Date.getMonth())
 * @returns {Promise<Set<string>>}  ex: Set { "2026-04-07", "2026-04-12" }
 */
export async function getDiasComRelatos(alunoId, ano, mes) {
  try {
    const snap = await getDoc(mesRef(alunoId, ano, mes));

    if (snap.exists()) {
      // Caminho feliz: índice encontrado → 1 leitura total
      const dias = snap.data().dias ?? [];
      return new Set(dias);
    }

    // Fallback: índice ainda não existe (dados anteriores à migração)
    // Reconstrói varrendo os dias — executa uma única vez por mês histórico
    return await _reconstruirIndice(alunoId, ano, mes);

  } catch (err) {
    console.error("[anamneseDB] getDiasComRelatos:", err);
    return new Set();
  }
}

/**
 * Reconstrói o índice de um mês fazendo as 31 queries legadas.
 * Chamado apenas uma vez por mês histórico sem índice.
 * @private
 */
async function _reconstruirIndice(alunoId, ano, mes) {
  const diasNoMes = new Date(ano, mes + 1, 0).getDate();
  const datas = Array.from({ length: diasNoMes }, (_, i) => {
    return `${ano}-${String(mes + 1).padStart(2, "0")}-${String(i + 1).padStart(2, "0")}`;
  });

  const resultados = await Promise.all(
    datas.map(async iso => {
      const relatos = await getRelatosDia(alunoId, iso);
      return relatos.length > 0 ? iso : null;
    })
  );

  const diasComRelatos = resultados.filter(Boolean);

  // Grava o índice para que as próximas visitas sejam rápidas
  if (diasComRelatos.length > 0) {
    try {
      await setDoc(mesRef(alunoId, ano, mes), { dias: diasComRelatos }, { merge: true });
    } catch (e) {
      // Falha silenciosa — viewer não tem permissão de escrita, isso é esperado
      console.warn("[anamneseDB] reconstrução de índice ignorada (sem permissão):", e.code);
    }
  }

  return new Set(diasComRelatos);
}

// ── Leitura de um dia específico ─────────────────────────────

/**
 * Busca todos os relatos de um dia específico, ordenados por timestamp.
 * Retorna array de objetos normalizados com ts como ISO string.
 *
 * @param {string} alunoId
 * @param {string} isoDate — ex: "2026-04-07"
 * @returns {Promise<Array<{id, texto, usuario, uid, ts}>>}
 */
export async function getRelatosDia(alunoId, isoDate) {
  try {
    const q    = query(relatosRef(alunoId, isoDate), orderBy("ts", "asc"));
    const snap = await getDocs(q);
    return snap.docs.map(d => _normalizar(d.id, d.data()));
  } catch (err) {
    console.error("[anamneseDB] getRelatosDia:", err);
    return [];
  }
}

// ── Escrita de um relato ─────────────────────────────────────

/**
 * Salva um novo relato no Firestore e atualiza o índice do mês atomicamente.
 * Retorna o objeto do relato com id e ts (aproximação local até o snapshot chegar).
 *
 * @param {string} alunoId
 * @param {string} isoDate   — ex: "2026-04-07"
 * @param {string} texto
 * @param {{ name: string, uid: string }} session
 * @returns {Promise<{id, texto, usuario, uid, ts}>}
 */
export async function addRelato(alunoId, isoDate, texto, session) {
  const dados = {
    texto:   texto.trim(),
    usuario: session.name || "Usuário",
    uid:     session.uid  || "",
    ts:      serverTimestamp(),
  };

  // 1. Salva o relato
  const docRef = await addDoc(relatosRef(alunoId, isoDate), dados);

  // 2. Atualiza o índice do mês (arrayUnion é idempotente — sem duplicatas)
  const [ano, mes] = _parseMes(isoDate);
  await setDoc(
    mesRef(alunoId, ano, mes),
    { dias: arrayUnion(isoDate) },
    { merge: true }
  );

  return _normalizar(docRef.id, { ...dados, ts: new Date().toISOString() });
}

// ── Helpers privados ──────────────────────────────────────────

/** Normaliza um documento do Firestore para o formato interno da aplicação */
function _normalizar(id, data) {
  return {
    id,
    texto:   data.texto   || "",
    usuario: data.usuario || "—",
    uid:     data.uid     || "",
    ts: data.ts instanceof Timestamp
      ? data.ts.toDate().toISOString()
      : (typeof data.ts === "string" ? data.ts : new Date().toISOString()),
  };
}

/** Extrai ano (number) e mês 0-indexed (number) de uma string ISO */
function _parseMes(isoDate) {
  const [ano, mes] = isoDate.split("-").map(Number);
  return [ano, mes - 1];   // mes - 1 para ficar 0-indexed como Date.getMonth()
}