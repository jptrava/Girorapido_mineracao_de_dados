#!/bin/bash
# Diagnóstico rápido do Dashboard

echo "════════════════════════════════════════"
echo "🔍 DIAGNÓSTICO — Giro Rápido Dashboard"
echo "════════════════════════════════════════"
echo ""

# 1. Verificar dados no banco
echo "📊 [1/5] Verificando dados no PostgreSQL..."
docker compose -f infrastructure/docker-compose.yml exec -T postgres psql -U postgres -d girorapido_db <<EOF 2>/dev/null
\x off
\pset format csv
\pset tuples_only
SELECT 'Usuários' as tipo, COUNT(*) as qtd FROM users
UNION ALL
SELECT 'Listings ACTIVE' as tipo, COUNT(*) FROM listings WHERE status = 'ACTIVE'
UNION ALL
SELECT 'Listings SOLD (30d)' as tipo, COUNT(*) FROM listings WHERE status = 'SOLD' AND sold_at > NOW() - INTERVAL '30 days'
UNION ALL
SELECT 'Listings SOLD (old)' as tipo, COUNT(*) FROM listings WHERE status = 'SOLD' AND sold_at <= NOW() - INTERVAL '30 days'
UNION ALL
SELECT 'Métricas' as tipo, COUNT(*) FROM model_market_metrics;
EOF

if [ $? -eq 0 ]; then
  echo "✅ Banco acessível"
else
  echo "❌ Erro ao acessar banco"
  exit 1
fi

echo ""
echo "🔐 [2/5] Testando login..."
RESPONSE=$(curl -s -X POST http://localhost:8080/auth/login \
  -H 'Content-Type: application/json' \
  -d '{"email":"admin@girorapido.com","password":"admin1234"}' 2>/dev/null)

if echo "$RESPONSE" | grep -q "token"; then
  TOKEN=$(echo "$RESPONSE" | grep -o '"token":"[^"]*"' | cut -d'"' -f4)
  echo "✅ Login bem-sucedido"
  echo "   Token: ${TOKEN:0:20}..."
else
  echo "❌ Login falhou"
  echo "   Resposta: $RESPONSE"
fi

echo ""
echo "📍 [3/5] Testando /ranking/cities..."
CITIES=$(curl -s -H "Authorization: Bearer ${TOKEN:-dev-demo-token}" \
  http://localhost:8080/ranking/cities?region=SP 2>/dev/null | grep -o '\[' | wc -l)

if [ "$CITIES" -gt 0 ]; then
  echo "✅ GET /ranking/cities funcionando"
else
  echo "❌ GET /ranking/cities retornou vazio"
fi

echo ""
echo "🏷️  [4/5] Testando /ranking/brands..."
BRANDS=$(curl -s -H "Authorization: Bearer ${TOKEN:-dev-demo-token}" \
  http://localhost:8080/ranking/brands?region=SP 2>/dev/null | grep -c 'FIAT\|HONDA\|CHEVROLET')

if [ "$BRANDS" -gt 0 ]; then
  echo "✅ GET /ranking/brands funcionando"
else
  echo "❌ GET /ranking/brands retornou vazio"
fi

echo ""
echo "📋 [5/5] Testando /ranking..."
CONTENT=$(curl -s -H "Authorization: Bearer ${TOKEN:-dev-demo-token}" \
  http://localhost:8080/ranking?region=SP 2>/dev/null | grep -o '"model"' | wc -l)

if [ "$CONTENT" -gt 0 ]; then
  echo "✅ GET /ranking funcionando ($CONTENT modelos)"
else
  echo "❌ GET /ranking retornou vazio"
fi

echo ""
echo "════════════════════════════════════════"
echo "✅ Diagnóstico concluído"
echo "════════════════════════════════════════"
echo ""
echo "Se tudo está ✅:"
echo "  1. Abra http://localhost:5173/dashboard"
echo "  2. Faça login com admin@girorapido.com / admin1234"
echo "  3. Dashboard deve exibir dados"
echo ""
echo "Se algum teste falhou:"
echo "  → Leia ENDPOINTS_DASHBOARD.md para soluções"
echo ""
