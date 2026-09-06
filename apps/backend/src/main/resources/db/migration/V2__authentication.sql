-- V2__authentication.sql

CREATE TABLE users (
    id UUID PRIMARY KEY,
    email VARCHAR(255) NOT NULL,
    password_hash VARCHAR(255) NOT NULL,
    role VARCHAR(50) NOT NULL,

    CONSTRAINT uq_users_email
       UNIQUE (email),

    CONSTRAINT chk_users_role
       CHECK (role IN ('USER', 'ADMIN'))
);

CREATE INDEX idx_users_email
    ON users (email);