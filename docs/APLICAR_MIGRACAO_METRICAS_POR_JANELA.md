# Como aplicar as alterações de banco — métricas por janela (7d/30d)

> **Contexto:** TASK-01 (ranking por janela) e TASK-02 (filtros de mercado), 30/09/2026.
> **Público:** qualquer pessoa que já rodou o GiroRápido localmente antes destas tasks.
> **Tempo estimado:** 5 minutos.

## O que mudou no banco

Como o sistema **ainda não teve deploy**, as mudanças de schema foram incorporadas direto na migration existente `V1__initial_schema.sql`, sem criar uma migration nova. A `V2__windowed_metrics.sql`, que existiu por pouco tempo durante o desenvolvimento, foi removida.

Na tabela `model_market_metrics`:

| Antes | Depois |
|-------|--------|
| `average_days_on_lot` (média de todas as vendas da história) | `average_days_on_lot_7d`, `average_days_on_lot_30d` |
| `ranking_score` (combinação 0,6 × 7d + 0,4 × 30d) | `ranking_score_7d`, `ranking_score_30d` (`NOT NULL DEFAULT 0`) |
| `sample_size` | removida (era igual a `sold_last_30_days`) |

Índices:

| Removido | Criado | Atende |
|----------|--------|--------|
| `idx_model_market_metrics_ranking_score` | `idx_model_market_metrics_location_score_7d` / `_30d` | `GET /ranking` (ordenação padrão por janela) |
| `idx_model_market_metrics_location_avg_days` | `idx_model_market_metrics_location_days_7d` / `_30d` | `sortBy=days`, filtros `minDays`/`maxDays` |
| `idx_listings_normalized_model_location` (redundante) | `idx_listings_sold_at` (parcial, `WHERE status = 'SOLD'`) | `GiroEngineJob` (vendas dos últimos 30 dias) |

O `apps/backend/scripts/seed.sql` também mudou: agora gera anúncios (`listings`) e **não insere mais métricas**. As métricas são calculadas pelo Worker.

## Por que é preciso agir

O Flyway grava no banco um checksum de cada migration já aplicada. Como a `V1` foi editada, um banco criado antes desta mudança faz o **backend falhar ao subir** com um destes erros:

```text
Migration checksum mismatch for migration version 1
Detected applied migration not resolved locally: 2
```

O Worker não roda Flyway (`spring.flyway.enabled=false`) e valida o schema com `ddl-auto=validate`. Com o banco antigo, ele também falha ao subir, porque não encontra `average_days_on_lot_7d`.

**A solução é recriar o schema local.** Os dados de desenvolvimento vêm do seed e são repostos no processo.

---

## 1. Verifique se o seu banco precisa ser recriado

Com o Postgres de pé (`docker compose -f infrastructure/docker-compose.yml up -d`):

```bash
docker exec girorapido-postgres psql -U postgres -d girorapido_db -c \
  "SELECT column_name FROM information_schema.columns
    WHERE table_name = 'model_market_metrics' AND column_name LIKE 'average_days%';"
```

- Retornou `average_days_on_lot_7d` e `average_days_on_lot_30d` **e** o backend sobe sem erro → nada a fazer.
- Retornou `average_days_on_lot`, a consulta falhou ou o backend dá um dos erros acima → siga o passo 2.

## 2. Pare backend e Worker

Encerre o `run.dev.sh` (Ctrl+C) ou os processos `dev.sh` do backend e do Worker. Nenhum processo pode estar conectado gravando no banco durante a recriação.

```bash
curl -s -o /dev/null -w '%{http_code}\n' localhost:8080/v3/api-docs   # deve imprimir 000
```

## 3. Recrie o schema

Escolha **uma** das opções.

**Opção A — recriar só o schema (recomendada, mantém o container):**

```bash
docker exec girorapido-postgres psql -U postgres -d girorapido_db \
  -c "DROP SCHEMA public CASCADE; CREATE SCHEMA public;"
```

**Opção B — apagar o volume inteiro do Postgres:**

```bash
docker compose -f infrastructure/docker-compose.yml down
docker volume rm infrastructure_postgres_data
docker compose -f infrastructure/docker-compose.yml up -d
```

> ⚠️ Ambas as opções **apagam todos os dados locais**: usuários, anúncios e métricas. Se você tem anúncios reais raspados que quer manter, faça o backup do passo opcional abaixo **antes**.

### (Opcional) Preservar anúncios reais raspados

A tabela `listings` não mudou, então os dados dela podem voltar sem conversão:

```bash
# antes do passo 3
docker exec girorapido-postgres pg_dump -U postgres -d girorapido_db \
  --data-only --table=listings > listings_backup.sql

# depois do passo 4 (backend já subiu e aplicou a V1), no lugar do seed
docker exec -i girorapido-postgres psql -U postgres -d girorapido_db < listings_backup.sql
```

Não rode o `seed.sh` depois de restaurar: ele faz `TRUNCATE` em `listings`.

## 4. Suba o ambiente

Pela forma usual:

```bash
./infrastructure/run.dev.sh
```

O script sobe o backend (que aplica a `V1` nova), depois o Worker e depois o seed. Para fazer manualmente, na mesma ordem:

```bash
apps/backend/scripts/dev.sh      # aguarde "Successfully applied 1 migration ... now at version v1"
apps/worker/scripts/dev.sh       # só depois que o backend estiver no ar
apps/backend/scripts/seed.sh     # opcional: dados de teste
```

**Atenção:** o dashboard fica **vazio por até 2 minutos** depois que o Worker sobe. O `GiroEngineJob` roda 2 min após o boot e depois a cada 30 min, e o seed não insere métricas. Aguarde no log do Worker:

```text
GiroEngineJob completed. listings=4074, metrics=65, removed=0
```

## 5. Confira

```bash
# Migration aplicada (deve haver só a versão 1)
docker exec girorapido-postgres psql -U postgres -d girorapido_db -c \
  "SELECT version, description, success FROM flyway_schema_history;"

# Métricas calculadas pelo Worker (com o seed: 65 linhas, updated_at recente)
docker exec girorapido-postgres psql -U postgres -d girorapido_db -c \
  "SELECT COUNT(*), MAX(updated_at) FROM model_market_metrics;"

# API respondendo por janela
curl -s "localhost:8080/ranking?region=SP&size=3&period=LAST_7_DAYS"
```

No dashboard, o seletor de período mostra só "Últimos 30 Dias" e "Últimos 7 Dias", e a tabela exibe "N dias" e "N vendas".

---

## Problemas comuns

| Sintoma | Causa | Solução |
|---------|-------|---------|
| Backend: `Migration checksum mismatch for migration version 1` | Banco criado com a V1 antiga | Passos 2 a 4 |
| Backend: `Detected applied migration not resolved locally: 2` | O banco aplicou a V2 que existiu durante o desenvolvimento | Passos 2 a 4 |
| Backend aplica a migration, mas os testes (`mvn test`) falham com `column "average_days_on_lot" does not exist` | `target/classes` ainda tem a `V2__windowed_metrics.sql` antiga | `mvn clean test` (ou `mvn clean` antes de subir) |
| Worker: `Schema-validation: missing column [average_days_on_lot_7d]` | Worker subiu antes do backend migrar, ou o banco é antigo | Suba o backend primeiro; se persistir, passos 2 a 4 |
| Dashboard vazio logo após subir | O Worker ainda não rodou o primeiro cálculo | Aguarde 2 min após o boot do Worker |
| Log do Worker: `GiroEngineJob skipped: no ACTIVE or recently SOLD listings` | Não há anúncios ativos nem vendidos em 30 dias (seed não rodou, ingestão parada) | Rode o `seed.sh` ou o scraper. As métricas anteriores são preservadas de propósito |
| `period=CURRENT` (ou `THIS_WEEK` / `THIS_MONTH`) retorna 400 | Os períodos antigos foram removidos da API | Use `LAST_30_DAYS` ou `LAST_7_DAYS` |

## Regra para as próximas mudanças de schema

Editar a `V1` só foi possível porque **nenhum ambiente com dados reais** tinha aplicado essa versão. **A partir do primeiro deploy, migrations aplicadas nunca mais são editadas.** Toda mudança vira uma nova `V{n}__descricao.sql` em `apps/backend/src/main/resources/db/migration/`, que é a fonte única do schema. O Worker só valida o schema, não migra.

Em deploy, o backend (que aplica o Flyway) deve subir **antes** do Worker.
