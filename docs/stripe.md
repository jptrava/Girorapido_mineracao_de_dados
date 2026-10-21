# Stripe: configuração (teste e produção)

O fluxo: `POST /billing/checkout` guarda o cadastro e devolve a URL do Stripe Checkout; o webhook `checkout.session.completed` cria a conta. Sem o webhook funcionando ninguém consegue entrar depois de pagar.

## Variáveis do `apps/backend/.env`

| Variável | O que é |
| --- | --- |
| `STRIPE_SECRET_KEY` | Chave secreta (`sk_test_...` / `rk_live_...`). Sem ela o cadastro responde 503. |
| `STRIPE_WEBHOOK_SECRET` | Segredo de assinatura do webhook (`whsec_...`). Tem que ser **da mesma conta** da chave secreta. |
| `STRIPE_PRICE_ID` | Preço mensal (`price_...`). Vazio = R$ 99,90/mês criado na hora (só para teste). |
| `FRONTEND_URL` | URL pública do frontend (retorno do Checkout e do portal). Em produção, `https://seu-dominio`. |
| `CHECKOUT_RATE_LIMIT_PER_MINUTE` | Opcional. Tentativas de cadastro por IP por minuto (padrão 5). |

Depois de mudar o `.env`, recrie o backend: `docker compose -f infrastructure/docker-compose.yml up -d --force-recreate backend`.

## Teste (sandbox)

1. No dashboard, deixe o seletor em **Sandbox / modo de teste**.
2. **Catálogo de produtos → Adicionar produto**: nome "GiroRápido", preço **recorrente**, R$ 99,90, BRL, mensal. Copie o ID do preço (`price_...`).
3. **Desenvolvedores → Chaves de API**: copie a chave secreta (`sk_test_...`). O backend não usa a chave publicável.
4. **Configurações → Billing → Portal do cliente → Ativar**. Habilite cancelar assinatura, atualizar forma de pagamento e histórico de faturas. Sem isso o botão "Assinatura" falha.
5. **Configurações → Dados da empresa**: defina o nome público como "GiroRápido". É o nome que aparece no Checkout e no portal.
6. **Webhook local** (deixe aberto durante os testes). Use sempre `--api-key`, assim o CLI usa a mesma conta da chave do `.env`:
   ```bash
   set -a; . apps/backend/.env; set +a
   stripe listen --api-key "$STRIPE_SECRET_KEY" \
     --events checkout.session.completed,customer.subscription.updated,customer.subscription.deleted \
     --forward-to localhost:8080/billing/webhook
   ```
   Ele imprime `Your webhook signing secret is whsec_...`: esse valor vai em `STRIPE_WEBHOOK_SECRET`. Para só ver o segredo: acrescente `--print-secret`.

   > Sem `--api-key`, o CLI usa a conta do `stripe login`, que pode ser outra. Aí o segredo não bate com a chave, nenhum evento chega e a conta nunca é criada depois de pagar.
7. Preencha o `.env` (acima) e recrie o backend.
8. **Teste**: em `/create-account`, cartão `4242 4242 4242 4242`, qualquer validade futura e CVC. Recusa: `4000 0000 0000 0002`. Depois confira: login, botão "Assinatura" (portal), cancelar a assinatura e "Assinar novamente" na tela `/assinatura`.

## Produção (modo live)

1. **Ative a conta** (dados da empresa, documentos e conta bancária). Sem isso o modo live não abre.
2. Troque o seletor para **Live** e **recrie o produto e o preço** (objetos de teste não existem no live). Anote o novo `price_...`.
3. **Chaves de API live**: prefira uma chave restrita (`rk_live_...`) com acesso a Checkout Sessions (escrita), Subscriptions (leitura) e Customer portal (escrita). Teste antes com uma `rk_test_...` com as mesmas permissões; se faltar alguma, o log do backend mostra o erro do Stripe.
4. **Portal do cliente** e **nome público da empresa**: configure de novo no modo live (as configurações são separadas).
5. **Desenvolvedores → Webhooks → Adicionar endpoint**: URL `https://SEU_DOMINIO/billing/webhook`, eventos `checkout.session.completed`, `customer.subscription.updated` e `customer.subscription.deleted`. Depois de criar, revele o segredo (`whsec_...`): é diferente do segredo do `stripe listen`.
6. `apps/backend/.env` **no servidor**, nunca no git, com as chaves live e `FRONTEND_URL=https://SEU_DOMINIO` (veja também `docs/SERVER_SETUP.md`).
7. Suba o backend: `docker compose -f infrastructure/docker-compose.prod.yml up -d --build backend`. O Nginx já encaminha `/billing`.
8. **Teste de fumaça**: crie um cupom de 100% no Stripe, faça um cadastro real e confira em Desenvolvedores → Webhooks que o evento chegou com status 200. Depois teste cancelar e assinar de novo.

Se o webhook falhar, olhe a lista de entregas do endpoint no dashboard: ela mostra o status HTTP e o corpo de cada tentativa, e o Stripe reenvia sozinho por até 3 dias.
