# ⚡ GiroRápido - Inteligência de Liquidez Automotiva

O **GiroRápido** é uma plataforma moderna de inteligência de estoque e análise de liquidez automotiva projetada para lojistas e revendedores de veículos. O principal objetivo do sistema é otimizar o tempo de pátio dos automóveis e orientar decisões de compra pró-ativas com base em dados de mercado em tempo real.

A plataforma automatiza a captura diária de anúncios de grandes portais (como OLX e Webmotors) e cruza essas informações com dados oficiais de frota/transferências (SENATRAN/FENABRAVE) e de precificação de referência (Tabela FIPE). O resultado é o **Score de Giro** e a geração automática de **Buy Lists** inteligentes, sugerindo quais veículos comprar com maior liquidez e menor concorrência na microrregião de atuação do lojista.

---

## 🏗️ Arquitetura do Sistema

O sistema é desenhado seguindo os princípios de **Clean Architecture** (Arquitetura Limpa) no backend .NET e um modelo **Event-Driven Ingestion** (Ingestão Baseada em Eventos) estruturado em 6 camadas principais. Essa arquitetura desacoplada garante resiliência a picos de tráfego de scraping, facilidade de manutenção e tolerância a falhas nos portais externos.

### Diagrama Arquitetural (Visual)

![Arquitetura GiroRápido](docs/arquitetura_giro_rapido.png)

### Diagrama de Fluxo (Mermaid)

```mermaid
flowchart TD
    subgraph L1["Camada 1: Ingestão & Coleta (n8n + Proxies Residenciais)"]
        N8N["n8n Workflow Engine"]
        PROXIES["Proxies Residenciais Rotativos"]
        SCRAPERS["Scraping OLX / Webmotors / Mercado Livre"]
        N8N --- PROXIES
        N8N --- SCRAPERS
    end

    subgraph L2["Camada 2: Buffer Assíncrono & Fila (Redis Stream)"]
        WEBHOOK["POST /api/v1/ingest/listings"]
        REDIS[("Fila Redis Stream (Buffer Fast Insert)")]
        SCRAPERS --> WEBHOOK --> REDIS
    end

    subgraph L3["Camada 3: Worker & Higienização em 2º Plano (.NET Worker)"]
        WORKER[".NET BackgroundWorker"]
        SANITIZER["Higienizador de Strings (C#)"]
        DELETER["Detector de Remoção (Venda)"]
        REDIS --> WORKER
        WORKER --- SANITIZER
        WORKER --- DELETER
    end

    subgraph L4["Camada 4: Persistência de Dados (Datastores)"]
        PG[("PostgreSQL\n(Anúncios Higienizados & Frota)")]
        MONGO[("MongoDB / Staging\n(JSONs Brutos para Auditoria)")]
        WORKER --> PG
        WORKER --> MONGO
    end

    subgraph L5["Camada 5: Motor de Inteligência de Giro (Giro Engine)"]
        ENGINE["Giro Intelligence Engine"]
        PG --> ENGINE
        ENGINE -->|"Atualiza Métricas & BuyList"| PG
    end

    subgraph L6["Camada 6: API & Frontend (.NET API + React)"]
        API["Web API REST (.NET 9)"]
        UI["Dashboard React / UI Lojista"]
        PG --> API --> UI
    end
```

### Detalhamento das Camadas

1.  **Camada 1 (Ingestão & Coleta):** O engine de workflows **n8n** orquestra cron jobs diários para fazer a raspagem dos anúncios. Ele consome **proxies residenciais rotativos** para burlar proteções contra bots (Cloudflare/Imperva) no OLX e Webmotors, enviando payloads JSON brutos padronizados.
2.  **Camada 2 (Buffer Assíncrono & Fila):** O endpoint da API recebe o payload JSON e insere na fila de **Redis Stream** em menos de 5ms. Isso protege o banco de dados contra rajadas súbitas de requisições.
3.  **Camada 3 (Worker & Higienização):** Um **.NET BackgroundService** consome a fila em segundo plano. Ele aciona o `VehicleNormalizerService` para unificar strings com fuzzy match e calcula o tempo de pátio ao detectar quando anúncios são deletados.
4.  **Camada 4 (Persistência):** Os anúncios processados, referências FIPE e estatísticas governamentais são guardados no **PostgreSQL 16**. Em paralelo, o payload original em JSON é armazenado em uma coleção no **MongoDB** ou coluna JSONB para auditorias e logs.
5.  **Camada 5 (Motor de Giro):** Um serviço analisa o tempo médio de pátio (Time-to-Sell) e correlaciona-o com o volume estadual de transferências de veículos, atualizando a **Buy List** recomendada.
6.  **Camada 6 (API & Frontend):** Uma **Web API REST em .NET 9** fornece endpoints com cache HTTP para alimentar uma interface desenvolvida em **React 19 / TypeScript / Vite 8**, otimizada com gráficos e KPIs direcionados ao lojista.

---

## 🛠️ Tecnologias Utilizadas

### Backend
*   **Linguagem & Framework:** `.NET 9` (C# 13)
*   **Banco de Dados Relacional:** `PostgreSQL 16`
*   **Mapeamento de Banco:** `Entity Framework Core (EF Core 9)`
*   **Fila e Cache:** `Redis 7` (via stack StackExchange.Redis)
*   **Padrão de Mensageria Interno:** `Mediator` (alternativa gerada por código e de alto desempenho ao MediatR)
*   **Processamento em Segundo Plano:** `IHostedService` (.NET BackgroundWorker)

### Frontend
*   **Biblioteca Principal:** `React 19`
*   **Ferramenta de Build:** `Vite 8`
*   **Linguagem:** `TypeScript`
*   **Comunicação API:** `Axios`
*   **Visualização de Gráficos:** `Chart.js` (via react-chartjs-2)
*   **Linter:** `Oxlint` (linter ultra-rápido para JS/TS)

### Ingestão & Infraestrutura
*   **Orquestrador ETL:** `n8n (Self-Hosted)`
*   **Contêineres de Infraestrutura:** `Docker` e `Docker Compose`
*   **Scraping Proxies:** `Webshare` / `IPRoyal` (Proxies residenciais rotativos para ocultar IPs de VPS)

---

## 📂 Estrutura do Repositório

O projeto é configurado como um monorepo para facilitar o desenvolvimento integrado:

```text
GiroRapido/
├── GiroRapido/                          # Backend em .NET
│   ├── GiroRapido.Api/                  # Controllers HTTP, Middlewares e Program.cs
│   ├── GiroRapido.Application/          # Casos de Uso (CQRS), DTOs, Handlers e Regras
│   ├── GiroRapido.Domain/               # Entidades Rich Domain, Enums e Erros de Negócio
│   ├── GiroRapido.Infrastructure/       # Contexto EF Core, Migrações, Worker de Ingestão e Redis
│   ├── GiroRapido.UnitTests/            # Testes Unitários de Domain e Application
│   └── GiroRapido.sln                   # Arquivo de Solução do Visual Studio
├── frontend/                            # Frontend em React
│   ├── src/
│   │   ├── components/                  # Componentes reutilizáveis (KpiCard, Sidebar, etc)
│   │   ├── pages/                       # Telas Principais (Dashboard de Decisão)
│   │   ├── services/                    # Cliente HTTP Axios mapeando a API do backend
│   │   ├── types/                       # Tipagem TypeScript e Adapters de API para Domínio
│   │   ├── App.tsx                      # Layout base e navegação
│   │   ├── index.css                    # Estilização CSS Moderna (Dark Mode & Glassmorphism)
│   │   └── main.tsx                     # Ponto de entrada do React
│   ├── package.json                     # Arquivo de Dependências do Node.js
│   └── vite.config.ts                   # Configurações do Vite
├── Planos_proj/                         # Planejamento Técnico e Roadmap de Negócio
├── docs/                                # Guias de Desenvolvimento de Agentes
├── docker-compose.yml                   # Subida do PostgreSQL e Redis locais via Docker
└── README.md                            # Documentação principal (Este arquivo)
```

---

## ⚙️ Lógica de Ingestão e Regras de Negócio

### 1. Higienização por Fuzzy Matching
O mesmo veículo pode ter strings diferentes nos portais (ex: `"VW - VOLKSWAGEN POLO 1.0 MPI"` na OLX e `"VOLKSWAGEN POLO 1.0 MPI 12V FLEX"` na Webmotors). O `VehicleNormalizerService` do backend limpa caracteres e marcas repetidas e mapeia-as para um modelo e versão FIPE unificados.

### 2. Detecção de Time-to-Sell (Dias em Pátio)
*   **Primeira Aparição ($T_{start}$):** O n8n envia a data de criação nativa ou a primeira data de captura.
*   **Monitoramento:** O sistema executa requisições leves de cabeçalho (`HTTP HEAD`) para verificar a validade das URLs de anúncios existentes.
*   **Vendido ($T_{end}$):** Se o anúncio retornar status `404 Not Found` por 3 checagens consecutivas, ele é marcado no banco como `Status = Sold` com $T_{end}$ definido como a primeira falha de verificação.
*   **Cálculo:** O tempo de pátio é medido como $T_{end} - T_{start}$ em dias.

### 3. Filtro de Anúncios Fantasmas
Anúncios que continuam ativos na OLX/Webmotors sem nenhuma alteração por mais de **60 dias** são marcados como `IS_GHOST = true` e são omitidos da mediana regional de dias de giro, pois podem representar veículos já vendidos que o anunciante esqueceu de retirar.

### 4. Fórmula do Score de Giro
O score que ranqueia as oportunidades de compra é calculado como:

$$\text{Score de Giro} = \text{Mediana do Tempo de Pátio (Scraping)} \times \frac{\text{Demanda Real (SENATRAN / FENABRAVE)}}{\text{Oferta Ativa (Anúncios Ativos Locais)}}$$

---

## 🚀 Como Executar o Projeto Localmente

### Pré-requisitos
*   **Docker** e **Docker Compose**
*   **.NET 8 ou 9 SDK**
*   **Node.js (v18+)** e **NPM**

### Passo 1: Inicializar a Infraestrutura (PostgreSQL e Redis)
Abra um terminal na raiz do repositório e execute o docker-compose para subir os bancos:
```bash
docker-compose up -d
```
Isso iniciará:
*   **PostgreSQL** rodando em `localhost:5432` (banco: `girorapido_db`, user/pass: `postgres`)
*   **Redis** rodando em `localhost:6379`

### Passo 2: Executar o Backend (.NET Web API)
Abra uma pasta no terminal em `GiroRapido/GiroRapido.Api` e inicie a API:
```bash
cd GiroRapido/GiroRapido.Api
dotnet run
```
*   A API REST estará rodando em: `http://localhost:5000/api/v1` (ou na porta configurada em seu profile de desenvolvimento).
*   Na primeira execução, o EF Core aplicará as migrações automáticas para estruturar as tabelas.

### Passo 3: Executar o Frontend (React)
Abra outra janela no terminal na pasta `frontend`, instale as dependências e inicie o Vite:
```bash
cd frontend
npm install
npm run dev
```
*   O frontend estará acessível em: `http://localhost:5173`.
*   A aplicação consome a API através das variáveis de ambiente configuradas no arquivo `frontend/.env`. Se necessário, ajuste a url `VITE_API_URL`.
