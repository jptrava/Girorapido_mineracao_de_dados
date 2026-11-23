-- Uso do produto por conta: uma linha por conta e dia (fuso de São Paulo).
-- sessions = acessos no dia (nova sessão após 30 min sem atividade); last_at = última atividade registrada.
CREATE TABLE user_access_days (
    user_id  UUID        NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    day      DATE        NOT NULL,
    sessions INTEGER     NOT NULL DEFAULT 1 CHECK (sessions >= 1),
    last_at  TIMESTAMPTZ NOT NULL,
    PRIMARY KEY (user_id, day)
);

CREATE INDEX idx_user_access_days_day ON user_access_days (day);
