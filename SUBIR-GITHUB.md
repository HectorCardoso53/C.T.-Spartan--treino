# 📤 Guia: Subir para o GitHub com segurança

## Pré-requisito: ter o Git instalado
Verifique com: `git --version`  
Se não tiver: https://git-scm.com/downloads

---

## Passo 1 — Prepare a pasta do projeto

Coloque todos os arquivos do projeto numa pasta, por exemplo `ct-spartan/`.  
A estrutura deve ficar assim:

```
ct-spartan/
├── index.html
├── dashboard.html
├── cadastro.html
├── aluno.html
├── firestore.rules
├── storage.rules
├── .gitignore
├── README.md
├── SUBIR-GITHUB.md
├── css/
│   └── styles.css
└── js/
    ├── firebase-config.example.js   ← vai para o GitHub ✅
    ├── firebase-config.js           ← NÃO vai (no .gitignore) 🔒
    ├── auth.js
    ├── data.js
    ├── app.js
    └── treino.js
```

---

## Passo 2 — Confirme que o .gitignore está correto

Abra o arquivo `.gitignore` e verifique que esta linha existe:

```
js/firebase-config.js
```

---

## Passo 3 — Crie um repositório no GitHub

1. Acesse https://github.com e faça login
2. Clique em **"New repository"** (botão verde)
3. Dê um nome: `ct-spartan`
4. Deixe **Private** (recomendado) ou Public
5. **NÃO** marque "Add a README" (já temos um)
6. Clique em **"Create repository"**
7. Copie a URL do repositório (ex: `https://github.com/seu-usuario/ct-spartan.git`)

---

## Passo 4 — Inicialize o Git e suba o código

Abra o terminal dentro da pasta `ct-spartan/` e execute:

```bash
# 1. Inicia o repositório Git local
git init

# 2. Adiciona todos os arquivos (o .gitignore já exclui os sensíveis)
git add .

# 3. Confirme que firebase-config.js NÃO aparece na lista
git status
# Você deve ver todos os arquivos EXCETO js/firebase-config.js

# 4. Cria o primeiro commit
git commit -m "feat: projeto inicial C.T. Spartan com Firebase"

# 5. Define a branch principal como 'main'
git branch -M main

# 6. Conecta ao repositório remoto (cole sua URL)
git remote add origin https://github.com/seu-usuario/ct-spartan.git

# 7. Sobe o código
git push -u origin main
```

---

## Passo 5 — Verifique no GitHub

Acesse seu repositório no GitHub e confirme:

- ✅ `js/firebase-config.example.js` está lá (sem chaves reais)
- 🔒 `js/firebase-config.js` **NÃO aparece** (chaves seguras)
- ✅ `.gitignore` está visível
- ✅ `README.md` renderizado na página inicial

---

## Como atualizar depois (próximos commits)

```bash
# Adiciona as mudanças
git add .

# Cria o commit com descrição
git commit -m "fix: corrige bug no cadastro de aluno"

# Sobe para o GitHub
git push
```

---

## ⚠️ Se por acidente subiu o firebase-config.js com chaves reais

1. **Imediatamente** vá ao Firebase Console e **regenere a API Key**
2. Remova o arquivo do histórico do Git:
```bash
git rm --cached js/firebase-config.js
git commit -m "chore: remove firebase-config.js do repositório"
git push
```
3. Confirme que o arquivo está no `.gitignore`
