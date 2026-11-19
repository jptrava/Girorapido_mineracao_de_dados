-- Oportunidades de compra de particular (OLX).
-- Tabelas separadas de `listings`: o que os jobs de giro leem não recebe anúncio de particular.
-- Escritas só pelo worker, lidas pelo backend. Nunca guardar nome ou telefone do anunciante.


-- Top 30 modelos + ano por UF da semana: o que o scraper busca na OLX. Substituída inteira a cada semana.
CREATE TABLE private_targets (
    state            VARCHAR(2)   NOT NULL,
    normalized_model VARCHAR(255) NOT NULL,
    vehicle_year     INTEGER      NOT NULL,
    rank             INTEGER      NOT NULL,
    selected_at      TIMESTAMPTZ  NOT NULL,

    CONSTRAINT pk_private_targets PRIMARY KEY (state, normalized_model, vehicle_year),
    CONSTRAINT chk_private_targets_state CHECK (length(state) = 2),
    CONSTRAINT chk_private_targets_rank  CHECK (rank >= 1),
    CONSTRAINT chk_private_targets_year  CHECK (vehicle_year >= 1900)
);


-- 1 linha por anúncio de particular. Tabela rotativa: a busca semanal troca os anúncios de cada alvo.
CREATE TABLE private_listings (
    id                UUID PRIMARY KEY,
    external_id       VARCHAR(100)   NOT NULL,

    brand             VARCHAR(100)   NOT NULL,
    normalized_model  VARCHAR(255)   NOT NULL,
    vehicle_year      INTEGER        NOT NULL,
    version           VARCHAR(255),
    engine            VARCHAR(20),
    transmission      VARCHAR(30),

    state             VARCHAR(2)     NOT NULL,
    city              VARCHAR(100),
    neighborhood      VARCHAR(100),

    price             NUMERIC(12, 2) NOT NULL,
    old_price         NUMERIC(12, 2),
    mileage           INTEGER,
    original_url      TEXT           NOT NULL,

    published_at      TIMESTAMPTZ,
    first_seen_at     TIMESTAMPTZ    NOT NULL,
    last_seen_at      TIMESTAMPTZ    NOT NULL,
    status            VARCHAR(20)    NOT NULL DEFAULT 'ACTIVE',
    removed_at        TIMESTAMPTZ,

    reference_price   NUMERIC(12, 2),
    reference_count   INTEGER,
    reference_mileage INTEGER,

    attributes        JSONB          NOT NULL DEFAULT '{}',
    updated_at        TIMESTAMPTZ    NOT NULL DEFAULT now(),

    CONSTRAINT uq_private_listings_external_id UNIQUE (external_id),
    CONSTRAINT chk_private_listings_status     CHECK (status IN ('ACTIVE', 'REMOVED')),
    CONSTRAINT chk_private_listings_removed_at CHECK ((status = 'ACTIVE'  AND removed_at IS NULL)
                                                   OR (status = 'REMOVED' AND removed_at IS NOT NULL)),
    CONSTRAINT chk_private_listings_state      CHECK (length(state) = 2),
    CONSTRAINT chk_private_listings_price      CHECK (price >= 0),
    CONSTRAINT chk_private_listings_old_price  CHECK (old_price IS NULL OR old_price >= 0),
    CONSTRAINT chk_private_listings_mileage    CHECK (mileage IS NULL OR mileage >= 0),
    CONSTRAINT chk_private_listings_year       CHECK (vehicle_year >= 1900),
    CONSTRAINT chk_private_listings_dates      CHECK (last_seen_at >= first_seen_at)
);

-- Aba de oportunidades: anúncios ativos da UF, ligados aos alvos por modelo + ano.
CREATE INDEX idx_private_listings_status_place
    ON private_listings (status, state, normalized_model, vehicle_year);

COMMENT ON COLUMN private_targets.rank IS 'Posição do modelo + ano no ranking da UF (1 = maior ranking_score).';
COMMENT ON COLUMN private_targets.selected_at IS 'Quando a lista da semana foi calculada; o scraper só roda com a lista da semana atual.';
COMMENT ON COLUMN private_listings.external_id IS 'listId do anúncio na OLX.';
COMMENT ON COLUMN private_listings.version IS 'Texto vehicle_model da OLX, no padrão FIPE (ex: Polo Track 1.0 Flex 12V 5P).';
COMMENT ON COLUMN private_listings.neighborhood IS 'Bairro informado pela OLX. A OLX não entrega CEP nem coordenadas.';
COMMENT ON COLUMN private_listings.reference_price IS 'Mediana de preço dos SOLD da Webmotors no grupo (30 dias); NULL até o cálculo do worker.';
COMMENT ON COLUMN private_listings.reference_count IS 'Quantidade de vendas usadas no reference_price.';
COMMENT ON COLUMN private_listings.reference_mileage IS 'Km mediana das vendas do grupo; só para comparação, não ajusta a margem.';
COMMENT ON COLUMN private_listings.attributes IS 'Campos extras da OLX (color, ddd, hasAuction...). Vira coluna quando entrar em filtro ou métrica. Nunca nome ou telefone.';
