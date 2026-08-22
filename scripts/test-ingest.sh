#!/bin/bash
# Teste E2E: envia um lote de anúncios e verifica a resposta

API_URL="${1:-http://localhost:8080}"
API_KEY="${2:-giro_secret_prod_test_2026}"

echo "=== Teste 1: Ingestão de novo anúncio ==="
curl -s -w "\nHTTP Status: %{http_code}\n" \
  -X POST "$API_URL/api/v1/ingest/listings" \
  -H "Content-Type: application/json" \
  -H "X-Api-Key: $API_KEY" \
  -d '{
    "listings": [{
      "sourcePortal": "webmotors",
      "externalId": "WM-TEST-001",
      "dealerName": "Auto Teste LTDA",
      "brand": "VOLKSWAGEN",
      "model": "POLO",
      "version": "1.0 MPI 12V FLEX",
      "modelYear": 2022,
      "price": 75000.00,
      "mileage": 30000,
      "regionDDD": 11,
      "city": "São Paulo",
      "state": "SP",
      "url": "https://www.webmotors.com.br/anuncio/WM-TEST-001"
    }]
  }'

echo ""
echo "=== Teste 2: Atualização de preço (mesmo ExternalId — deve fazer upsert) ==="
curl -s -w "\nHTTP Status: %{http_code}\n" \
  -X POST "$API_URL/api/v1/ingest/listings" \
  -H "Content-Type: application/json" \
  -H "X-Api-Key: $API_KEY" \
  -d '{
    "listings": [{
      "sourcePortal": "webmotors",
      "externalId": "WM-TEST-001",
      "dealerName": "Auto Teste LTDA",
      "brand": "VOLKSWAGEN",
      "model": "POLO",
      "version": "1.0 MPI 12V FLEX",
      "modelYear": 2022,
      "price": 72000.00,
      "mileage": 30100,
      "regionDDD": 11,
      "city": "São Paulo",
      "state": "SP",
      "url": "https://www.webmotors.com.br/anuncio/WM-TEST-001"
    }]
  }'

echo ""
echo "=== Verificação no banco: deve existir exatamente 1 registro para WM-TEST-001 ==="
echo "Execute manualmente:"
echo "  docker exec -it girorapido-postgres psql -U postgres -d girorapido_db -c \"SELECT id, external_id, price, mileage, last_seen_at FROM dealer_listings WHERE external_id = 'WM-TEST-001';\""
