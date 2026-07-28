# Spec Técnica: Monitoramento de Anúncios, Re-publicação e Time-to-Sell

> [!NOTE]
> **Documento de Regras de Negócio & Engenharia:** Este documento formaliza as estratégias de otimização de raspagem leve, algoritmos de unificação de re-publicação (*re-listing*) e cálculo de tempo de pátio (*Time-to-Sell / Days-on-Lot*) para o GiroRápido.

---

## 1. Origem dos Dados e Baseline de Data ($T_{start}$)

Ao receber o payload JSON retornado pelo scraper (ex: Webmotors / OLX), o sistema deve extrair e priorizar os campos nativos do anúncio:

*   **`create_date` / `publish_date`**: Data exata em que o anúncio foi criado/publicado no portal. É a referência primária e mais precisa para o $T_{start}$.
*   **`first_scraped_at`**: Data em que o GiroRápido capturou o anúncio pela primeira vez (utilizada como fallback caso `create_date` venha nulo).

```csharp
// Exemplo de definição do T_start no .NET Worker
DateTime tStart = payload.CreateDate ?? payload.PublishDate ?? DateTime.UtcNow;
```

---

## 2. Checagem Leve de Disponibilidade (Lightweight Checking)

Para economizar largura de banda e custo de proxies, **não é necessário fazer raspagem completa** diariamente de todos os anúncios ativos.

### A. Método HTTP HEAD / Redirect Checking
1.  **Requisição Leve:** O Worker Service efetua uma chamada `HEAD` (ou `GET` filtrado apenas por cabeçalhos) na `url` do anúncio.
2.  **Mapeamento de Status:**
    *   `HTTP 200 OK`: Anúncio permanece **ATIVO**.
    *   `HTTP 404 Not Found` / `HTTP 410 Gone`: Anúncio **REMOVIDO/VENDIDO**.
    *   `HTTP 301 / 302 Redirect`: Portais costumam redirecionar anúncios deletados para a busca principal (ex: `/comprar/carros`). Tratar como **REMOVIDO/VENDIDO**.

### B. Regra de Tolerância a Falhas (3 Tentativas Consecutivas)
*   **Problema:** Instabilidade temporária de proxy ou timeout de rede pode gerar falso `404`.
*   **Regra:** O anúncio só é marcado como `STATUS = SOLD` se a checagem falhar em **3 ciclos consecutivos** (ex: 48 horas).
*   **Retroação de Data ($T_{end}$):** Confirmada a remoção no 3º ciclo, o valor de $T_{end}$ é gravado com a data da **primeira** falha detectada.

---

## 3. Algoritmo de Unificação de Re-Publicação (Re-listing Unification)

### A. O Problema das "Renovações de Anúncio"
Lojistas frequentemente deletam um anúncio antigo e recriam um anúncio idêntico dias depois para impulsionar o veículo ao topo dos resultados de busca do portal. Se o sistema tratar como anúncio novo, zerará o tempo de pátio incorretamente.

### B. Regra de Match para Unificação
Quando um novo anúncio é ingerido, o Worker Service busca anúncios marcados como `SOLD` nos últimos **5 a 7 dias** correspondendo à seguinte assinatura:

```sql
WHERE existing.SellerId = new.SellerId
  AND existing.Make = new.Make
  AND existing.Model = new.Model
  AND existing.ModelYear = new.ModelYear
  AND existing.FinalPlate = new.FinalPlate
  AND ABS(existing.Km - new.Km) <= 500 -- tolerância de KM
```

### C. Ação de Unificação
Se houver correspondência (*Match*):
1.  O novo anúncio é vinculado ao registro original (`ParentAnnouncementId`).
2.  O sistema **preserva o $T_{start}$ original** do primeiro anúncio.
3.  O status é revertido de `SOLD` para `ACTIVE`.
4.  O tempo de pátio continua acumulando normalmente.

---

## 4. Filtros Estatísticos e Tratamento de Anúncios Fantasmas

Para garantir que o cálculo de **Liquidez e Tempo Médio de Giro** da região não seja poluído por dados discrepantes:

| Cenário | Regra de Tratamento | Impacto na Média de Giro |
| :--- | :--- | :--- |
| **Remoção < 24 Horas** | Anúncio publicado e deletado no mesmo dia. | **Excluído** (Possível erro de digitação/postagem do lojista). |
| **Anúncio Fantasma (> 60-90 dias)** | Anúncio ativo sem nenhuma alteração de preço ou fotos por mais de 60-90 dias. | **Marcado como `IS_GHOST = true`** e excluído da mediana de tempo de pátio da região. |
| **Queda de Preço (Price Drop)** | O preço foi alterado ao longo do tempo. | **Gravado no `PriceHistory`** para entender se o giro rápido exigiu desconto agressivo sobre a FIPE. |

---

## 5. Estrutura Proposta de Tabelas (PostgreSQL)

```sql
CREATE TABLE announcements (
    id UUID PRIMARY KEY,
    external_id VARCHAR(100) NOT NULL,
    url TEXT NOT NULL,
    seller_id UUID NOT NULL,
    make VARCHAR(50) NOT NULL,
    model VARCHAR(50) NOT NULL,
    version VARCHAR(100),
    model_year INT NOT NULL,
    km INT NOT NULL,
    price DECIMAL(12,2) NOT NULL,
    fipe_price DECIMAL(12,2),
    final_plate VARCHAR(5),
    is_armored BOOLEAN DEFAULT FALSE,
    t_start TIMESTAMP WITH TIME ZONE NOT NULL,
    t_end TIMESTAMP WITH TIME ZONE NULL,
    status VARCHAR(20) DEFAULT 'ACTIVE', -- ACTIVE, SOLD, GHOST, UNIFIED
    parent_announcement_id UUID NULL REFERENCES announcements(id),
    is_ghost BOOLEAN DEFAULT FALSE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE TABLE announcement_price_history (
    id UUID PRIMARY KEY,
    announcement_id UUID REFERENCES announcements(id),
    old_price DECIMAL(12,2) NOT NULL,
    new_price DECIMAL(12,2) NOT NULL,
    changed_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);
```

---

## 6. Próximos Passos de Desenvolvimento

1. [ ] Atualizar o DTO de Ingestão (`IngestAnnouncementCommand`) no projeto `.NET Application` para mapear `create_date` nativo.
2. [ ] Criar o `AnnouncementCheckWorker` no `.NET Infrastructure/Worker` para rodar as chamadas HTTP `HEAD` diárias.
3. [ ] Implementar a query de match de re-publicação na rotina de upsert do repositório.
