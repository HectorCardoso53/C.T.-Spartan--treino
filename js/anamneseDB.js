// ============================================================
// js/anamneseDB.js
// Camada de acesso ao Firestore para anamneses diárias.
//
// Estrutura no Firestore:
//   anamneses/
//     {alunoId}/
//       dias/
//         {iso_date}/          ← ex: "2026-04-07"
//           relatos/
//             {autoId}/        ← cada relato é um documento
//               texto:   string
//               usuario: string   (nome do usuário logado)
//               uid:     string   (uid Firebase Auth)
//               ts:      Timestamp
//
// Regras de acesso (Security Rules):
//   - Usuário com role "editor"  → leitura + escrita
//   - Usuário com role "viewer"  → somente leitura
//   (roles controladas em /userProfiles/{uid})
// ============================================================

import { db } from "./firebase-config.js";
import {
  collection,
  addDoc,
  getDocs,
  query,
  orderBy,
  serverTimestamp,
  Timestamp,
} from "https://www.gstatic.com/firebasejs/10.12.0/firebase-firestore.js";

// ── Referência à subcoleção de relatos de um dia ─────────
function relatosRef(alunoId, isoDate) {
  return collection(db, "anamneses", alunoId, "dias", isoDate, "relatos");
}

// ── Busca todos os relatos de um dia específico ──────────
// Retorna: [ { id, texto, usuario, uid, ts: ISO string }, ... ]
export async function getRelatosDia(alunoId, isoDate) {
  try {
    const q       = query(relatosRef(alunoId, isoDate), orderBy("ts", "asc"));
    const snap    = await getDocs(q);
    return snap.docs.map(d => {
      const data = d.data();
      return {
        id:      d.id,
        texto:   data.texto   || "",
        usuario: data.usuario || "—",
        uid:     data.uid     || "",
        // Converte Timestamp do Firestore → ISO string
        ts: data.ts instanceof Timestamp
          ? data.ts.toDate().toISOString()
          : (data.ts || new Date().toISOString()),
      };
    });
  } catch (err) {
    console.error("[anamneseDB] getRelatosDia:", err);
    return [];
  }
}

// ── Busca relatos de VÁRIOS dias de uma vez (para o calendário) ──
// datas: array de strings ISO  ex: ["2026-04-01", "2026-04-07", ...]
// Retorna: { "2026-04-01": [...], "2026-04-07": [...] }
export async function getRelatosMes(alunoId, ano, mes) {
  // Gera todas as datas do mês
  const diasNoMes = new Date(ano, mes + 1, 0).getDate();
  const datas = Array.from({ length: diasNoMes }, (_, i) => {
    const d = i + 1;
    return `${ano}-${String(mes + 1).padStart(2,"0")}-${String(d).padStart(2,"0")}`;
  });

  // Busca em paralelo (máx 31 reads — dentro do free tier)
  const resultados = await Promise.all(
    datas.map(async iso => {
      const relatos = await getRelatosDia(alunoId, iso);
      return { iso, relatos };
    })
  );

  // Monta mapa só com dias que têm relatos
  const mapa = {};
  resultados.forEach(({ iso, relatos }) => {
    if (relatos.length > 0) mapa[iso] = relatos;
  });
  return mapa;
}

// ── Adiciona um novo relato ──────────────────────────────
// session: { name, uid }
// Retorna o objeto salvo com id e ts
export async function addRelato(alunoId, isoDate, texto, session) {
  const ref  = relatosRef(alunoId, isoDate);
  const data = {
    texto:   texto.trim(),
    usuario: session.name || "Usuário",
    uid:     session.uid  || "",
    ts:      serverTimestamp(),
  };
  const docRef = await addDoc(ref, data);
  return {
    id:      docRef.id,
    texto:   data.texto,
    usuario: data.usuario,
    uid:     data.uid,
    ts:      new Date().toISOString(), // aproximação local até o snapshot chegar
  };
}
