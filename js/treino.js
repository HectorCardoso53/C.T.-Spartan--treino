// ============================================================
// js/treino.js — Lógica de execução de treino (async/Firebase)
// ============================================================

import { DB } from "./data.js";
import { Auth } from "./auth.js";
import { Fmt, Toast } from "./app.js";

export const Treino = {
  alunoId: null,
  aluno: null,
  treino: null,
  session: null,

  // Inicializa carregando dados do Firestore
  async init(alunoId) {
    this.alunoId = alunoId;
    this.aluno   = await DB.getAluno(alunoId);
    this.treino  = await DB.getTreinoByAluno(alunoId);
    this.session = Auth.getSession();
  },

  // Progresso geral do treino
  async calcProgress() {
    if (!this.treino) return 0;
    const total = this.treino.exercicios.reduce((acc, ex) => acc + ex.series, 0);
    if (total === 0) return 0;
    let done = 0;
    for (let ei = 0; ei < this.treino.exercicios.length; ei++) {
      const ex = this.treino.exercicios[ei];
      for (let s = 0; s < ex.series; s++) {
        if (await DB.isSerieFeita(this.alunoId, ei, s)) done++;
      }
    }
    return Math.round((done / total) * 100);
  },

  // Altera carga (+/-)
  async alterarCarga(exercicioIdx, delta) {
    if (!this.treino) return;
    const ex       = this.treino.exercicios[exercicioIdx];
    const novaCarga = Math.max(0, (ex.carga || 0) + delta);
    await DB.updateCarga(this.alunoId, exercicioIdx, novaCarga, this.session.name);
    this.treino = await DB.getTreinoByAluno(this.alunoId); // reload
    return novaCarga;
  },

  // Marca/desmarca série
  async toggleSerie(exercicioIdx, serieIdx) {
    const atual = await DB.isSerieFeita(this.alunoId, exercicioIdx, serieIdx);
    await DB.saveExecucao(this.alunoId, exercicioIdx, serieIdx, !atual);
    return !atual;
  },

  // Verifica se exercício está completo
  async isExercicioCompleto(exercicioIdx) {
    const ex = this.treino.exercicios[exercicioIdx];
    for (let s = 0; s < ex.series; s++) {
      if (!(await DB.isSerieFeita(this.alunoId, exercicioIdx, s))) return false;
    }
    return ex.series > 0;
  },

  // Renderiza histórico de alteração de carga
  renderHistorico(ex) {
    if (!ex.ultimaAlteracao) return "";
    const { usuario, data } = ex.ultimaAlteracao;
    return `<div class="carga-history">
      Alterado por <span>${usuario}</span> às <span>${Fmt.time(data)}</span>
    </div>`;
  },

  // Renderiza card de exercício (sem estado async — estado pré-carregado via init)
  renderExercicioCard(ex, idx, seriesFeitas = []) {
    const completo  = seriesFeitas.length === ex.series && ex.series > 0 && seriesFeitas.every(Boolean);
    const cargaStr  = ex.carga > 0 ? `${ex.carga}kg` : "Peso Corpo";
    const summary   = `${ex.series}x${ex.reps} reps · ${cargaStr}`;

    const seriesHTML = Array.from({ length: ex.series }, (_, si) => {
      const feita = seriesFeitas[si] || false;
      return `
        <div class="serie-dot ${feita ? "done" : ""}"
             onclick="onToggleSerie(${idx}, ${si})"
             title="Série ${si + 1}">
          <span>${si + 1}</span>
          <span class="dot-label">${feita ? "✓" : "S" + (si + 1)}</span>
        </div>
      `;
    }).join("");

    return `
      <div class="exercise-card ${completo ? "completed" : ""}" id="ex-card-${idx}">
        <div class="exercise-header" onclick="toggleExCard(${idx})">
          <div class="exercise-name-block">
            <div class="exercise-number">${completo ? "✓" : idx + 1}</div>
            <div>
              <div class="exercise-name">${ex.nome}</div>
              <div class="exercise-summary">${summary}</div>
            </div>
          </div>
          <span class="exercise-toggle">▼</span>
        </div>
        <div class="exercise-body" id="ex-body-${idx}">
          <div class="carga-row">
            <div class="carga-label">Carga</div>
            <div>
              <div class="carga-control">
                <button class="btn btn-ghost btn-icon btn-icon-lg"
                        onclick="onAlterarCarga(${idx}, -2.5)">−</button>
                <div>
                  <div class="carga-value" id="carga-val-${idx}">${ex.carga}</div>
                  <div class="carga-unit" style="text-align:center">kg</div>
                </div>
                <button class="btn btn-ghost btn-icon btn-icon-lg"
                        onclick="onAlterarCarga(${idx}, 2.5)">+</button>
                <button class="btn btn-secondary btn-sm"
                        onclick="onAlterarCarga(${idx}, -5)" style="margin-left:4px">−5</button>
                <button class="btn btn-secondary btn-sm"
                        onclick="onAlterarCarga(${idx}, 5)">+5</button>
              </div>
              <div id="carga-hist-${idx}">${this.renderHistorico(ex)}</div>
            </div>
          </div>
          <div class="series-row">
            <div class="carga-label">${ex.series}x${ex.reps}</div>
            <div>
              <div class="series-dots" id="series-dots-${idx}">${seriesHTML}</div>
              <div style="margin-top:8px; font-size:0.78rem; color:var(--white-muted);">
                Toque na série para marcar como concluída
              </div>
            </div>
          </div>
        </div>
      </div>
    `;
  },

  // Render completo da lista (async — pré-busca estado das séries)
  async renderLista(container) {
    if (!this.treino) {
      container.innerHTML = `
        <div class="empty-state">
          <div class="empty-icon"><i class="bi bi-clipboard"></i></div>
          <p>Nenhum treino cadastrado para este aluno.</p>
        </div>`;
      return;
    }

    // Pré-carrega estado de todas as séries de uma vez
    const estadoSeries = await Promise.all(
      this.treino.exercicios.map(async (ex, ei) => {
        return Promise.all(
          Array.from({ length: ex.series }, (_, si) =>
            DB.isSerieFeita(this.alunoId, ei, si)
          )
        );
      })
    );

    container.innerHTML = this.treino.exercicios
      .map((ex, i) => this.renderExercicioCard(ex, i, estadoSeries[i]))
      .join("");
  },
};

// fileToBase64 helper
export function fileToBase64(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.readAsDataURL(file);
    reader.onload  = () => resolve(reader.result);
    reader.onerror = error => reject(error);
  });
}

window.Treino = Treino;