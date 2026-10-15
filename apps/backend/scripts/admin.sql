INSERT INTO users (id, email, password_hash, role) VALUES
    ('a0000000-0000-0000-0000-000000000001', 'admin@girorapido.com', '$2a$10$7ke8QENVmFNiLIGn0FQ.weI3A3yUCW.oH3colxuuffyQIcR91nzza', 'ADMIN'),
    ('a0000000-0000-0000-0000-000000000002', 'user@girorapido.com',  '$2a$10$7ke8QENVmFNiLIGn0FQ.weI3A3yUCW.oH3colxuuffyQIcR91nzza', 'USER')
ON CONFLICT (id) DO UPDATE SET
    email = EXCLUDED.email,
    password_hash = EXCLUDED.password_hash,
    role = EXCLUDED.role;

