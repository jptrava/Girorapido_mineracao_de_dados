-- Foto principal do anúncio de particular, exibida no card da tela de oportunidades.
ALTER TABLE private_listings ADD COLUMN image_url TEXT;

COMMENT ON COLUMN private_listings.image_url IS 'Primeira foto do anúncio na OLX (webp); NULL quando não veio foto.';
