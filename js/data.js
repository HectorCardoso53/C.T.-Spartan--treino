// ============================================================
// js/data.js — Banco de dados via Firestore + Storage
// Substitui o data.js com localStorage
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
// HELPERS
// ============================================================
function _id() {
  return Date.now().toString(36) + Math.random().toString(36).substr(2, 5);
}

// ============================================================
// STORAGE — Upload de foto do aluno
// Caminho: fotos/{alunoId}/{filename}
// Retorna URL pública do arquivo
// ============================================================
export async function uploadFotoAluno(alunoId, file) {
  const ext      = file.name.split(".").pop();
  const path     = `fotos/${alunoId}/${Date.now()}.${ext}`;
  const storageRef = ref(storage, path);
  const snap     = await uploadBytes(storageRef, file);
  const url      = await getDownloadURL(snap.ref);
  return url;
}

export async function deleteFotoAluno(fotoUrl) {
  if (!fotoUrl) return;
  try {
    const storageRef = ref(storage, fotoUrl);
    await deleteObject(storageRef);
  } catch (_) { /* ignora se já não existir */ }
}

// ============================================================
// ALUNOS — Coleção: "alunos"
// ============================================================
export const DB = {

  // ---- Listar todos os alunos ----
  async getAlunos() {
    const snap = await getDocs(collection(db, "alunos"));
    return snap.docs.map(d => ({ id: d.id, ...d.data() }));
  },

  // ---- Buscar aluno por ID ----
  async getAluno(id) {
    const snap = await getDoc(doc(db, "alunos", id));
    return snap.exists() ? { id: snap.id, ...snap.data() } : null;
  },

  // ---- Salvar/Atualizar aluno ----
  async saveAluno(aluno, fotoFile = null) {
    // Remove campos undefined antes de enviar ao Firestore
    const { id, ...dados } = aluno;
    const dadosLimpos = JSON.parse(JSON.stringify(dados)); // elimina undefined

    // Upload da foto se um arquivo foi enviado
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
      const ref = await addDoc(collection(db, "alunos"), {
        ...dadosLimpos,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      return { ...dadosLimpos, id: ref.id };
    }
  },

  // ---- Remover aluno + treinos associados ----
  async deleteAluno(id) {
    // Remove treinos do aluno
    const q    = query(collection(db, "treinos"), where("alunoId", "==", id));
    const snap = await getDocs(q);
    const promises = snap.docs.map(d => deleteDoc(d.ref));
    await Promise.all(promises);

    // Remove execuções do aluno
    const qe    = query(collection(db, "execucoes"), where("alunoId", "==", id));
    const snapE = await getDocs(qe);
    const promisesE = snapE.docs.map(d => deleteDoc(d.ref));
    await Promise.all(promisesE);

    // Remove o aluno
    await deleteDoc(doc(db, "alunos", id));
  },

  // ---- Alunos agrupados por horário (para o dashboard) ----
  async getAlunosByHorario() {
    const alunos = await this.getAlunos();
    const map    = {};
    alunos.forEach(a => {
      const h = a.horario || "Sem horário";
      if (!map[h]) map[h] = [];
      map[h].push(a);
    });
    // Ordena horários
    const sorted = {};
    Object.keys(map).sort().forEach(k => { sorted[k] = map[k]; });
    return sorted;
  },

  // ============================================================
  // TREINOS — Coleção: "treinos"
  // ============================================================

  // ---- Listar todos os treinos ----
  async getTreinos() {
    const snap = await getDocs(collection(db, "treinos"));
    return snap.docs.map(d => ({ id: d.id, ...d.data() }));
  },

  // ---- Buscar TODOS os treinos de um aluno ----
  async getTreinosByAluno(alunoId) {
    const q    = query(collection(db, "treinos"), where("alunoId", "==", alunoId));
    const snap = await getDocs(q);
    return snap.docs.map(d => ({ id: d.id, ...d.data() }));
  },

  // ---- Buscar treino de um aluno (legado — retorna o primeiro) ----
  async getTreinoByAluno(alunoId) {
    const lista = await this.getTreinosByAluno(alunoId);
    return lista[0] || null;
  },

  // ---- Buscar treino específico: aluno + dia + categoria ----
  // dia: "Segunda" | "Terca" | "Quarta" | "Quinta" | "Sexta" | "Sabado" | "Domingo"
  // categoria: "Superior" | "Inferior" | "Cardio"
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

  // ---- Remover treino por ID ----
  async deleteTreino(id) {
    await deleteDoc(doc(db, "treinos", id));
  },

  // ---- Salvar/Atualizar treino ----
  async saveTreino(treino) {
    // Remove campos undefined antes de enviar ao Firestore
    const { id, ...dados } = treino;
    const dadosLimpos = JSON.parse(JSON.stringify(dados)); // elimina undefined

    if (id) {
      await updateDoc(doc(db, "treinos", id), {
        ...dadosLimpos,
        updatedAt: serverTimestamp(),
      });
      return { ...dadosLimpos, id };
    } else {
      const ref = await addDoc(collection(db, "treinos"), {
        ...dadosLimpos,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      return { ...dadosLimpos, id: ref.id };
    }
  },

  // ============================================================
  // EXECUÇÕES — Coleção: "execucoes"
  // Documento: {alunoId}_{data_hoje}
  // ============================================================

  _execKey(alunoId) {
    const today = new Date().toISOString().split("T")[0];
    return `${alunoId}_${today}`;
  },

  async getExecucaoHoje(alunoId) {
    const key  = this._execKey(alunoId);
    const snap = await getDoc(doc(db, "execucoes", key));
    return snap.exists() ? snap.data() : null;
  },

  async saveExecucao(alunoId, exercicioIdx, serieIdx, done) {
    const key    = this._execKey(alunoId);
    const exKey  = `${exercicioIdx}_${serieIdx}`;
    const ref_   = doc(db, "execucoes", key);
    const snap   = await getDoc(ref_);

    if (snap.exists()) {
      await updateDoc(ref_, { [`series.${exKey}`]: done });
    } else {
      await setDoc(ref_, {
        alunoId,
        date: new Date().toISOString().split("T")[0],
        series: { [exKey]: done },
      });
    }
  },

  async isSerieFeita(alunoId, exercicioIdx, serieIdx) {
    const exec = await this.getExecucaoHoje(alunoId);
    if (!exec) return false;
    return !!exec.series[`${exercicioIdx}_${serieIdx}`];
  },

  // ============================================================
  // CARGA — Atualiza carga de exercício no treino
  // ============================================================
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

  // ============================================================
  // SEED — Dados de demonstração
  // Execute UMA VEZ: DB.seed()
  // ============================================================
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
        exercicios: [
          { nome: "Supino Reto",      carga: 30, series: 3, reps: 12 },
          { nome: "Remada Curvada",   carga: 25, series: 3, reps: 10 },
          { nome: "Desenvolvimento",  carga: 20, series: 3, reps: 12 },
        ],
      },
      {
        alunoId: ids[1],
        nome: "Treino B — Inferior",
        exercicios: [
          { nome: "Agachamento",      carga: 60, series: 4, reps: 10 },
          { nome: "Leg Press",        carga: 100, series: 3, reps: 12 },
          { nome: "Stiff",            carga: 40, series: 3, reps: 12 },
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

window.DB = DB; // expõe globalmente para os HTMLs inline