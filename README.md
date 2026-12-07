# GiroRápido — Inteligência Automotiva + Mineração de Dados (KDD, KNN e K-Means)

Versão enxuta preparada para apresentação acadêmica/técnica, contendo apenas:
- **Backend + Motor de Mineração (`apps/backend`)**: Python 3.11 (sem dependências externas) + banco local **SQLite** (`apps/backend/db/girorapido.db`).
- **Frontend (`apps/frontend`)**: React 19 + Vite + TypeScript (Ranking, Oportunidades e nova aba **Mineração KDD**).

---

## Como Executar Localmente (Mínimo de Instalações)

### Pré-requisitos
1. **Python 3.11+** (sem necessidade de `pip install`).
2. **Node.js 18+** (para o frontend React/Vite).

> **Não precisa** de Docker, PostgreSQL, Redis, Maven nem chave do Stripe.

### Subir o projeto
No PowerShell, na raiz do repositório:

```powershell
.\start.ps1
```

Ou manualmente em dois terminais:

1. **Backend + Banco SQLite + Motor KDD (porta 8080):**
```powershell
cd apps\backend
python3.11 server.py
```
*(Na primeira execução, `db/girorapido.db` é criado e populado automaticamente com ~10.767 anúncios.)*

2. **Frontend (porta 5173):**
```powershell
cd apps\frontend
npm install
npm run dev
```

Acesse **`http://localhost:5173`** (ou **`http://localhost:8080`** caso use apenas o `server.py` após o build) — o sistema abre direto no **Ranking**, com acesso livre às abas **Oportunidades** e **Mineração KDD** (sem login nem assinatura).

---

## O que foi implementado de Mineração de Dados (KDD)

Na rota **`/mineracao`** (aba **Mineração KDD** no topo):

1. **Pipeline KDD completo (`apps/backend/kdd_engine.py`):**
   - **Seleção:** extrai os registros de `listings` e métricas de `model_market_metrics`.
   - **Limpeza:** remove anúncios fantasmas (`is_ghost`), `NAO_CLASSIFICADO`, campos nulos, regra anti-feirão ($\le 4$ dias) e outliers via **IQR**.
   - **Transformação:** normalização **Min-Max $[0, 1]$** de `preço`, `ano`, `quilometragem` e `dias de giro`.
2. **Buscador de Carros Similares (KNN):**
   - Calcula distância Euclidiana ponderada entre o carro escolhido pelo usuário e toda a base limpa.
   - Permite alternar entre **Todos Similares** e **Alternativas (Outros Modelos)**, ajustar $K$ (`3..15`) e calibrar os pesos das variáveis em tempo real.
   - Exibe diagnóstico preditivo (preço justo estimado e tempo de pátio) e gráfico de dispersão **Preço × Quilometragem**.
3. **Segmentação de Mercado (K-Means) & Avaliação:**
   - Agrupa os veículos em $K$ clusters ($2..6$) com inicialização **K-Means++**, mostrando **Curva do Cotovelo (Elbow Method)**, **Silhouette Score** e centróides nomeados automaticamente.
   - Validação supervisionada 80/20 nos veículos vendidos (`SOLD`) exibindo **Acurácia**, **MAE** e **Matriz de Confusão**.
