# 🔥 Guia — Configuração Firestore para Anamneses

## O que foi criado

| Arquivo | Função |
|---|---|
| `js/anamneseDB.js` | Camada de acesso ao Firestore (leitura e escrita de relatos) |
| `aluno.html` | Página do aluno com anamnese integrada ao Firestore |
| `firestore.rules` | Regras de segurança: perfil `editor` × `viewer` |

---

## Estrutura de dados no Firestore

```
anamneses/                          ← coleção raiz
  {alunoId}/                        ← documento por aluno
    dias/                           ← subcoleção
      2026-04-07/                   ← documento por data (ISO)
        relatos/                    ← subcoleção
          {autoId}/                 ← cada relato é um documento
            texto:   "Aluno chegou cansado, dor lombar leve."
            usuario: "Carlos Admin"
            uid:     "abc123xyz"    ← UID do Firebase Auth
            ts:      Timestamp      ← serverTimestamp()
```

---

## Passo 1 — Criar o projeto Firebase

1. Acesse [console.firebase.google.com](https://console.firebase.google.com)
2. Clique em **Adicionar projeto** → dê um nome → crie
3. No menu lateral: **Firestore Database** → **Criar banco de dados**
   - Modo: **Produção** (as rules já controlam o acesso)
   - Região: `southamerica-east1` (São Paulo)

---

## Passo 2 — Pegar o firebaseConfig

1. Firebase Console → **Configurações do projeto** (ícone ⚙️)
2. Role até **Seus apps** → clique em `</>` (Web)
3. Registre o app → copie o objeto `firebaseConfig`
4. Cole em **`js/firebase.js`** substituindo os valores `"SUA_..."`:

```js
const firebaseConfig = {
  apiKey:            "AIzaSy...",
  authDomain:        "meu-projeto.firebaseapp.com",
  projectId:         "meu-projeto",
  storageBucket:     "meu-projeto.appspot.com",
  messagingSenderId: "123456789",
  appId:             "1:123...",
};
```

---

## Passo 3 — Criar os dois usuários no Firebase Auth

### Usuário EDITOR (leitura + escrita)
- Firebase Console → **Authentication** → **Adicionar usuário**
- E-mail: `personal@spartan.com` / Senha: `(sua senha forte)`
- **Copie o UID gerado** (ex: `Xk9mN3pQ...`)

### Usuário VIEWER (somente leitura)
- Adicione outro usuário
- E-mail: `observador@spartan.com` / Senha: `(sua senha forte)`
- **Copie o UID gerado**

---

## Passo 4 — Criar os perfis no Firestore

Para cada usuário, crie manualmente um documento em
**`userProfiles/{uid}`** com o campo `role`:

### Via Firebase Console (mais fácil):
1. Firestore → **Iniciar coleção** → nome: `userProfiles`
2. ID do documento: *(cole o UID do editor)*
3. Adicione campo: `role` = `"editor"` (tipo: string)
4. Repita para o viewer com `role` = `"viewer"`

### Resultado esperado:
```
userProfiles/
  Xk9mN3pQ.../    ← UID do personal/editor
    role: "editor"
    name: "Carlos Admin"      ← opcional mas útil

  AbCdEf12.../    ← UID do observador/viewer
    role: "viewer"
    name: "Observador"
```

---

## Passo 5 — Publicar as Security Rules

1. Firebase Console → **Firestore** → aba **Regras**
2. Substitua o conteúdo pelo arquivo `firestore.rules` deste projeto
3. Clique em **Publicar**

### O que as rules garantem:
- ✅ **editor** → lê e escreve em tudo (alunos, treinos, anamneses)
- ✅ **viewer** → lê tudo, mas **não consegue** escrever (tentativa gera erro `permission-denied`)
- ✅ Relatos de anamnese são **imutáveis** após criação (ninguém edita ou apaga)
- ✅ O campo `uid` do relato deve bater com o usuário autenticado
- ✅ Texto limitado a 800 caracteres pela própria rule
- 🔒 Qualquer outro acesso é bloqueado

---

## Passo 6 — Verificar na interface

Ao abrir `aluno.html` logado como **editor**:
- Campo de texto aparece habilitado
- Botão "Registrar Relato" salva no Firestore
- Ponto verde aparece no calendário após salvar

Ao abrir logado como **viewer**:
- Campo de texto **não aparece**
- Mensagem: *"Seu perfil é somente leitura — apenas editores podem registrar relatos."*
- Histórico de relatos é **visível normalmente**

---

## Custo estimado (Firestore free tier)

| Operação | Free tier/dia | Estimativa de uso |
|---|---|---|
| Leituras | 50.000 | ~31 leituras por aluno/mês visitado |
| Escritas | 20.000 | 1 escrita por relato |
| Exclusões | 20.000 | Não usadas (relatos são imutáveis) |

Para uma academia com até ~50 alunos, o uso ficará bem dentro do plano gratuito (Spark).
