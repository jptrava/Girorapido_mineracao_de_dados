# Stripe: configuração (teste e produção)

O fluxo: `POST /billing/checkout` (com o plano escolhido) guarda o cadastro e devolve a URL do Stripe Checkout; o webhook `checkout.session.completed` cria a conta. Sem o webhook funcionando ninguém consegue entrar depois de pagar.

## Planos

| Plano (`Plan`) | Preço | Acesso |
| --- | --- | --- |
| `STANDARD` (Padrão) | R$ 99/mês | Ranking. **Sem** a aba Oportunidades (`/ranking/opportunities/**` responde 403; a UI mostra cadeado). |
| `ULTIMATE` | R$ 249/mês | Dashboard completo (Ranking + Oportunidades). |

O plano da conta vem do **price vigente da assinatura no Stripe** (`STRIPE_PRICE_STANDARD` / `STRIPE_PRICE_ULTIMATE`), gravado em `subscriptions.plan` pelo webhook (`checkout.session.completed` e `customer.subscription.updated`). Por isso trocar de plano no portal do Stripe reflete na plataforma sozinho. Price desconhecido cai no `metadata.plan` que o checkout grava; sem nenhum dos dois, `STANDARD` (menor acesso). ADMIN acessa tudo, sem assinatura.

Status HTTP: 401 sem login, 402 sem assinatura ativa, 403 assinatura ativa mas plano sem acesso à rota.

## Variáveis do `apps/backend/.env`

| Variável | O que é |
| --- | --- |
| `STRIPE_SECRET_KEY` | Chave secreta (`sk_test_...` / `rk_live_...`). Sem ela o cadastro responde 503. |
| `STRIPE_WEBHOOK_SECRET` | Segredo de assinatura do webhook (`whsec_...`). Tem que ser **da mesma conta** da chave secreta. |
| `STRIPE_PRICE_STANDARD` | Preço mensal do plano Padrão (`price_...`, R$ 99). Vazio = preço criado na hora (só para teste). |
| `STRIPE_PRICE_ULTIMATE` | Preço mensal do plano Ultimate (`price_...`, R$ 249). Vazio = preço criado na hora (só para teste). |
| `FRONTEND_URL` | URL pública do frontend (retorno do Checkout e do portal). Em produção, `https://seu-dominio`. |
| `CHECKOUT_RATE_LIMIT_PER_MINUTE` | Opcional. Tentativas de cadastro por IP por minuto (padrão 5). |

Depois de mudar o `.env`, recrie o backend: `docker compose -f infrastructure/docker-compose.yml up -d --force-recreate backend`.

## Teste (sandbox)

1. No dashboard, deixe o seletor em **Sandbox / modo de teste**.
2. **Catálogo de produtos**: crie **dois produtos**, cada um com um preço **recorrente**, BRL, mensal:
   - "GiroRápido Padrão": R$ 99,00 → copie o `price_...` para `STRIPE_PRICE_STANDARD`.
   - "GiroRápido Ultimate": R$ 249,00 → copie o `price_...` para `STRIPE_PRICE_ULTIMATE`.
3. **Desenvolvedores → Chaves de API**: copie a chave secreta (`sk_test_...`). O backend não usa a chave publicável.
4. **Configurações → Billing → Portal do cliente → Ativar**. Habilite cancelar assinatura, atualizar forma de pagamento e histórico de faturas. Sem isso o botão "Assinatura" falha.
   Habilite também **Clientes podem trocar de plano** (atualizar assinatura) e adicione os **dois produtos** da etapa 2. O upgrade do Padrão (botão azul "Oportunidades ↗" e botão da aba bloqueada) chama `POST /billing/upgrade`, que abre em outra aba a página de confirmação do Stripe para trocar o preço **da mesma assinatura** (sem cancelar e criar outra) para `STRIPE_PRICE_ULTIMATE`; isso exige a troca de plano habilitada. O downgrade é feito no portal comum ("Assinatura ↗"). Defina o comportamento de cobrança proporcional (prorata) como preferir.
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
8. **Teste**: em `/create-account` (ou pelos botões da landing, `?plano=standard|ultimate`), escolha o plano, cartão `4242 4242 4242 4242`, qualquer validade futura e CVC. Recusa: `4000 0000 0000 0002`. Depois confira:
   - Padrão: cadeado em "Oportunidades", `/oportunidades` mostra a tela de upgrade, `GET /ranking/opportunities/cities?region=SP` com o token responde 403.
   - Ultimate: Oportunidades liberada.
   - Upgrade Padrão → Ultimate pelo portal: o webhook `customer.subscription.updated` muda `subscriptions.plan`; recarregue a página e a aba libera (confira com `select status, plan from subscriptions`).
   - Botão "Assinatura" (portal), cancelar a assinatura e "Assinar novamente" na tela `/assinatura` (reassina o mesmo plano que a conta tinha).

## Produção (modo live)

1. **Ative a conta** (dados da empresa, documentos e conta bancária). Sem isso o modo live não abre.
2. Troque o seletor para **Live** e **recrie os dois produtos e preços** (objetos de teste não existem no live). Anote os novos `price_...` (Padrão e Ultimate).
3. **Chaves de API live**: prefira uma chave restrita (`rk_live_...`) com acesso a Checkout Sessions (escrita), Subscriptions (leitura) e Customer portal (escrita). Teste antes com uma `rk_test_...` com as mesmas permissões; se faltar alguma, o log do backend mostra o erro do Stripe.
4. **Portal do cliente** e **nome público da empresa**: configure de novo no modo live (as configurações são separadas).
5. **Desenvolvedores → Webhooks → Adicionar endpoint**: URL `https://SEU_DOMINIO/billing/webhook`, eventos `checkout.session.completed`, `customer.subscription.updated` e `customer.subscription.deleted`. Depois de criar, revele o segredo (`whsec_...`): é diferente do segredo do `stripe listen`.
6. `apps/backend/.env` **no servidor**, nunca no git, com as chaves live e `FRONTEND_URL=https://SEU_DOMINIO` (veja também `docs/SERVER_SETUP.md`).
7. Suba o backend: `docker compose -f infrastructure/docker-compose.prod.yml up -d --build backend`. O Nginx já encaminha `/billing`.
8. **Teste de fumaça**: crie um cupom de 100% no Stripe, faça um cadastro real e confira em Desenvolvedores → Webhooks que o evento chegou com status 200. Depois teste cancelar e assinar de novo.

Se o webhook falhar, olhe a lista de entregas do endpoint no dashboard: ela mostra o status HTTP e o corpo de cada tentativa, e o Stripe reenvia sozinho por até 3 dias.
