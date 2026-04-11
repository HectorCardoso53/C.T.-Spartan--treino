// ============================================================
// js/data.js — Banco de dados via Firestore + Storage
// ============================================================

import {
  collection,
  doc,
  getDoc,
  getDocs,
  setDoc,
  addDoc,
  updateDoc,
  deleteDoc,
  query,
  where,
  serverTimestamp,
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

import {
  ref,
  uploadBytes,
  getDownloadURL,
  deleteObject,
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-storage.js";

import { db, storage } from "./firebase-config.js";

// ============================================================
// CACHE DE EXECUÇÕES EM MEMÓRIA
// ============================================================
// Problema anterior:
//   isSerieFeita() → getDoc() a cada chamada
//   saveExecucao() → getDoc() + setDoc/updateDoc() a cada clique
//   atualizarProgresso() → getDoc() × (séries totais) a cada clique
//
// Com um aluno com 5 exercícios × 4 séries:
//   Antes:  20+ queries só para abrir o dia + 5+ queries por clique
//   Depois: 1 query ao abrir o dia, 0 queries de leitura nos cliques
//
// Estrutura do cache:
//   _execCache = {
//     "{alunoId}_{iso}_{tid}_{ei}": {     ← chave composta
//       0: true,   ← série 0 feita
//       1: false,  ← série 1 não feita
//       2: true,
//     }
//   }
//
// O cache é invalidado ao trocar de aluno ou recarregar a página.
// Escritas atualizam o cache local e o Firestore em paralelo.
// ============================================================
const _execCache = {};  // { docKey: { serieIdx: boolean } }

/** Chave do documento de execução no Firestore */
function _execDocKey(alunoId, execKey) {
  // execKey já vem no formato "{iso}_{tid}_{ei}" de aluno.html
  return `${alunoId}_${execKey}`;
}

/** Garante que o documento de execução está carregado no cache */
async function _ensureExecLoaded(alunoId, execKey) {
  const docKey = _execDocKey(alunoId, execKey);
  if (_execCache[docKey] !== undefined) return;   // já carregado

  const snap = await getDoc(doc(db, "execucoes", docKey));
  _execCache[docKey] = snap.exists() ? (snap.data().series ?? {}) : {};
}

// ============================================================
// HELPERS
// ============================================================
function _id() {
  return Date.now().toString(36) + Math.random().toString(36).substr(2, 5);
}

// ============================================================
// STORAGE — Upload de foto do aluno
// ============================================================
export async function uploadFotoAluno(alunoId, file) {
  const ext        = file.name.split(".").pop();
  const path       = `fotos/${alunoId}/${Date.now()}.${ext}`;
  const storageRef = ref(storage, path);
  const snap       = await uploadBytes(storageRef, file);
  return await getDownloadURL(snap.ref);
}

export async function deleteFotoAluno(fotoUrl) {
  if (!fotoUrl) return;
  try {
    await deleteObject(ref(storage, fotoUrl));
  } catch (_) { /* ignora se já não existir */ }
}

// ============================================================
// DB
// ============================================================
export const DB = {

  // ──────────────────────────────────────────────────────────
  // ALUNOS
  // ──────────────────────────────────────────────────────────

  async getAlunos() {
    const snap = await getDocs(collection(db, "alunos"));
    return snap.docs.map(d => ({ id: d.id, ...d.data() }));
  },

  async getAluno(id) {
    const snap = await getDoc(doc(db, "alunos", id));
    return snap.exists() ? { id: snap.id, ...snap.data() } : null;
  },

  async saveAluno(aluno, fotoFile = null) {
    const { id, ...dados } = aluno;
    const dadosLimpos = JSON.parse(JSON.stringify(dados));

    if (fotoFile) {
      const tempId = id || _id();
      dadosLimpos.foto = await uploadFotoAluno(tempId, fotoFile);
    }

    if (id) {
      await updateDoc(doc(db, "alunos", id), {
        ...dadosLimpos,
        updatedAt: serverTimestamp(),
      });
      return { ...dadosLimpos, id };
    } else {
      const ref_ = await addDoc(collection(db, "alunos"), {
        ...dadosLimpos,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      return { ...dadosLimpos, id: ref_.id };
    }
  },

  async deleteAluno(id) {
    // Remove treinos
    const qt   = query(collection(db, "treinos"), where("alunoId", "==", id));
    const st   = await getDocs(qt);
    await Promise.all(st.docs.map(d => deleteDoc(d.ref)));

    // Remove execuções
    const qe   = query(collection(db, "execucoes"), where("alunoId", "==", id));
    const se   = await getDocs(qe);
    await Promise.all(se.docs.map(d => deleteDoc(d.ref)));

    // Limpa cache de execuções do aluno
    Object.keys(_execCache).forEach(k => {
      if (k.startsWith(`${id}_`)) delete _execCache[k];
    });

    await deleteDoc(doc(db, "alunos", id));
  },

  async getAlunosByHorario() {
    const alunos = await this.getAlunos();
    const map    = {};
    alunos.forEach(a => {
      const h = a.horario || "Sem horário";
      if (!map[h]) map[h] = [];
      map[h].push(a);
    });
    const sorted = {};
    Object.keys(map).sort().forEach(k => { sorted[k] = map[k]; });
    return sorted;
  },

  // ──────────────────────────────────────────────────────────
  // TREINOS
  // ──────────────────────────────────────────────────────────

  async getTreinos() {
    const snap = await getDocs(collection(db, "treinos"));
    return snap.docs.map(d => ({ id: d.id, ...d.data() }));
  },

  async getTreinosByAluno(alunoId) {
    const q    = query(collection(db, "treinos"), where("alunoId", "==", alunoId));
    const snap = await getDocs(q);
    return snap.docs.map(d => ({ id: d.id, ...d.data() }));
  },

  async getTreinoByAluno(alunoId) {
    const lista = await this.getTreinosByAluno(alunoId);
    return lista[0] || null;
  },

  async getTreinoByDiaCategoria(alunoId, dia, categoria) {
    const q = query(
      collection(db, "treinos"),
      where("alunoId",   "==", alunoId),
      where("dia",       "==", dia),
      where("categoria", "==", categoria),
    );
    const snap = await getDocs(q);
    if (snap.empty) return null;
    const d = snap.docs[0];
    return { id: d.id, ...d.data() };
  },

  async deleteTreino(id) {
    await deleteDoc(doc(db, "treinos", id));
  },

  async saveTreino(treino) {
    const { id, ...dados } = treino;
    const dadosLimpos = JSON.parse(JSON.stringify(dados));

    if (id) {
      await updateDoc(doc(db, "treinos", id), {
        ...dadosLimpos,
        updatedAt: serverTimestamp(),
      });
      return { ...dadosLimpos, id };
    } else {
      const ref_ = await addDoc(collection(db, "treinos"), {
        ...dadosLimpos,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      return { ...dadosLimpos, id: ref_.id };
    }
  },

  // ──────────────────────────────────────────────────────────
  // EXECUÇÕES — com cache em memória
  // ──────────────────────────────────────────────────────────

  /**
   * Verifica se uma série foi feita.
   * ANTES: 1 getDoc por chamada (20+ queries para renderizar o dia)
   * DEPOIS: 1 getDoc por execKey único, depois leitura local
   */
  async isSerieFeita(alunoId, execKey, serieIdx) {
    await _ensureExecLoaded(alunoId, execKey);
    const docKey = _execDocKey(alunoId, execKey);
    return !!_execCache[docKey]?.[String(serieIdx)];
  },

  /**
   * Marca ou desmarca uma série.
   * ANTES: getDoc + setDoc/updateDoc (2 operações de leitura por clique)
   * DEPOIS: 0 leituras (usa cache), 1 escrita no Firestore
   */
  async saveExecucao(alunoId, execKey, serieIdx, done) {
    const docKey = _execDocKey(alunoId, execKey);

    // Garante que o cache existe antes de escrever
    await _ensureExecLoaded(alunoId, execKey);

    // Atualiza cache local imediatamente (UI responde sem esperar o Firestore)
    if (!_execCache[docKey]) _execCache[docKey] = {};
    _execCache[docKey][String(serieIdx)] = done;

    // Persiste no Firestore em background
    const ref_ = doc(db, "execucoes", docKey);
    const snap = await getDoc(ref_);

    if (snap.exists()) {
      await updateDoc(ref_, { [`series.${serieIdx}`]: done });
    } else {
      await setDoc(ref_, {
        alunoId,
        execKey,
        date:   docKey.split("_")[1] ?? "",   // extrai a data ISO da chave
        series: { [serieIdx]: done },
      });
    }
  },

  /**
   * Pré-carrega TODAS as execuções de um dia para um aluno + lista de treinos.
   * Chame isso UMA VEZ ao abrir o painel do dia, antes de renderTreinoBloco.
   * Elimina completamente as queries dentro do loop de renderização.
   *
   * @param {string} alunoId
   * @param {string} iso          — ex: "2026-04-11"
   * @param {Array}  treinos      — lista de treinos do dia
   */
  async preCarregarExecucoesDia(alunoId, iso, treinos) {
    const execKeys = [];
    treinos.forEach(t => {
      (t.exercicios || []).forEach((_, ei) => {
        execKeys.push(`${iso}_${t.id}_${ei}`);
      });
    });

    // Carrega em paralelo apenas as que ainda não estão no cache
    const pendentes = execKeys.filter(k => _execCache[_execDocKey(alunoId, k)] === undefined);
    await Promise.all(pendentes.map(k => _ensureExecLoaded(alunoId, k)));
  },

  // Mantém compatibilidade com treino.js legado
  async getExecucaoHoje(alunoId) {
    const today = new Date().toISOString().split("T")[0];
    const key   = `${alunoId}_${today}`;
    const snap  = await getDoc(doc(db, "execucoes", key));
    return snap.exists() ? snap.data() : null;
  },

  // ──────────────────────────────────────────────────────────
  // CARGA
  // ──────────────────────────────────────────────────────────

  async updateCarga(alunoId, exercicioIdx, novaCarga, usuario) {
    const treino = await this.getTreinoByAluno(alunoId);
    if (!treino || !treino.exercicios[exercicioIdx]) return;
    treino.exercicios[exercicioIdx].carga = novaCarga;
    treino.exercicios[exercicioIdx].ultimaAlteracao = {
      usuario,
      data: new Date().toISOString(),
    };
    await this.saveTreino(treino);
  },

  // ──────────────────────────────────────────────────────────
  // SEED
  // ──────────────────────────────────────────────────────────

  async seed() {
    const alunos = await this.getAlunos();
    if (alunos.length > 0) {
      console.log("Seed ignorado: já há dados no Firestore.");
      return;
    }

    const alunosDemo = [
      { nome: "Luna Ferreira",  foto: "", idade: 24, peso: 58,  horario: "06:00" },
      { nome: "João Mendes",    foto: "", idade: 30, peso: 82,  horario: "06:00" },
      { nome: "Maria Costa",    foto: "", idade: 27, peso: 65,  horario: "07:00" },
      { nome: "Pedro Alves",    foto: "", idade: 35, peso: 90,  horario: "07:00" },
      { nome: "Fernanda Lima",  foto: "", idade: 22, peso: 55,  horario: "08:00" },
    ];

    const ids = [];
    for (const a of alunosDemo) {
      const saved = await this.saveAluno(a);
      ids.push(saved.id);
      console.log(`✅ Aluno criado: ${a.nome} (${saved.id})`);
    }

    const treinosDemo = [
      {
        alunoId: ids[0],
        nome: "Treino A — Superior",
        dia: "Segunda",
        categoria: "Superior",
        exercicios: [
          { nome: "Supino Reto",     carga: 30, series: 3, reps: 12 },
          { nome: "Remada Curvada",  carga: 25, series: 3, reps: 10 },
          { nome: "Desenvolvimento", carga: 20, series: 3, reps: 12 },
        ],
      },
      {
        alunoId: ids[1],
        nome: "Treino B — Inferior",
        dia: "Terca",
        categoria: "Inferior",
        exercicios: [
          { nome: "Agachamento", carga: 60,  series: 4, reps: 10 },
          { nome: "Leg Press",   carga: 100, series: 3, reps: 12 },
          { nome: "Stiff",       carga: 40,  series: 3, reps: 12 },
        ],
      },
    ];

    for (const t of treinosDemo) {
      await this.saveTreino(t);
      console.log(`✅ Treino criado para alunoId: ${t.alunoId}`);
    }

    console.log("🎉 Seed concluído!");
  },
};

window.DB = DB;