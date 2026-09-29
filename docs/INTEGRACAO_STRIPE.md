# Integração com Stripe: passo a passo

Este documento descreve o que falta para ativar a cobrança por assinatura com Stripe no GiroRápido. Ele parte do estado atual do código e segue a ordem em que as peças dependem umas das outras.

## Estado atual

| Parte | Situação hoje |
| --- | --- |
| Backend (`apps/backend`) | Não existe nada de cobrança. Só `POST /auth/register`, `POST /auth/login` e os endpoints de ranking. |
| Banco | A tabela `users` não tem campos de assinatura. Migration única: `V1__initial_schema.sql`. |
| Frontend: cadastro | `src/pages/SignupPage.tsx` cria a conta (`register`), autentica (`login`) e então chama `startCheckout(planId)`. Se receber `{ kind: 'redirect', url }`, já redireciona para o Stripe. |
| Frontend: fronteira de pagamento | `src/services/checkout.ts` sempre responde `{ kind: 'unavailable' }`. É o **único** ponto do frontend que muda para ativar o checkout. |
| Planos e preços | Mock em `src/landing/content.ts` (`essencial`, `revenda`, `rede`). A copy da landing e do cadastro avisa que os valores são provisórios. |
| Acesso ao dashboard | Qualquer conta autenticada entra. `/ranking/**` é público no `SecurityConfig`. |

## Fluxo alvo

```text
Landing (/) ──► /criar-conta?plano=revenda
                    │
                    ├─ POST /auth/register        (já existe)
                    ├─ POST /auth/login           (já existe, devolve JWT)
                    ├─ POST /billing/checkout-session   { planId }  ──► { url }
                    │
                    └─ redirect para o Stripe Checkout (url)
                                   │
              pagamento ok ────────┴──── cancelou
                    │                        │
     /criar-conta/concluido            /criar-conta?plano=...&cancelado=1
     ?session_id=...
                    │
     Stripe ──► POST /billing/webhook  (fonte da verdade)
                    │
                    └─ marca a assinatura do usuário como ativa
```

Regra central: **quem confirma o pagamento é o webhook, nunca o redirect do navegador.** A página de sucesso só informa o estado; ela não libera nada.

## Passo 0: Decisões de produto (bloqueiam o resto)

Antes de escrever código, decida:

1. **Preços finais e periodicidade** de cada plano (mensal, anual ou ambos). Os valores de `content.ts` são mock.
2. **O acesso ao dashboard exige assinatura ativa?** Se sim, o backend precisa bloquear os endpoints (passo 9). Se não, a assinatura só registra o plano.
3. **Período de teste (trial)?** O Stripe suporta trial na própria assinatura, sem código extra de cobrança.
4. **Conta primeiro ou pagamento primeiro?**
   - **Conta primeiro (recomendado, é o fluxo atual):** a conta existe antes do pagamento, e o webhook ativa a assinatura. É mais simples porque o usuário já tem ID e JWT quando o checkout é criado.
   - **Pagamento primeiro:** guarda um "pré-cadastro" e só cria o usuário quando o webhook confirma. Evita contas sem pagamento, mas exige tabela extra, reenvio de senha e mais estados.
5. **Nota fiscal.** O Stripe cobra, mas não emite NF-e brasileira. Defina como a nota será emitida (sistema próprio, contador ou serviço terceiro).
6. **Métodos de pagamento.** Confira no painel do Stripe quais métodos a conta brasileira aceita **para assinaturas recorrentes** (cartão é o padrão; outros métodos têm regras próprias para recorrência).

## Passo 1: Configurar a conta Stripe

Tudo em **modo de teste** primeiro.

1. Crie a conta e ative o modo de teste no painel.
2. Em **Produtos**, crie um produto por plano (Essencial, Revenda, Rede), cada um com um **preço recorrente** em BRL.
3. Anote os IDs dos preços (`price_...`). O backend usa esses IDs, nunca valores em reais vindos do frontend.
4. Em **Desenvolvedores → Chaves de API**, copie a **secret key** de teste (`sk_test_...`). A publishable key não é necessária para o Checkout hospedado.
5. (Opcional, recomendado) Configure o **Customer Portal** para o cliente trocar cartão, mudar de plano e cancelar sem código nosso.

## Passo 2: Variáveis de ambiente

Nenhuma dessas chaves pode ir para o frontend nem para o repositório.

Adicione em `apps/backend/.env.example` (sem valores reais) e no seu `apps/backend/.env`:

```bash
# ── Stripe ───────────────────────────────────────────────────
STRIPE_SECRET_KEY=sk_test_...
STRIPE_WEBHOOK_SECRET=whsec_...
STRIPE_PRICE_ESSENCIAL=price_...
STRIPE_PRICE_REVENDA=price_...
STRIPE_PRICE_REDE=price_...
# URL pública do frontend, usada nos redirects de sucesso e cancelamento
APP_PUBLIC_URL=http://localhost:5173
```

Mapeie em `apps/backend/src/main/resources/application.properties`, no mesmo estilo das variáveis existentes:

```properties
# Stripe
app.stripe.secret-key=${STRIPE_SECRET_KEY}
app.stripe.webhook-secret=${STRIPE_WEBHOOK_SECRET}
app.stripe.prices.essencial=${STRIPE_PRICE_ESSENCIAL}
app.stripe.prices.revenda=${STRIPE_PRICE_REVENDA}
app.stripe.prices.rede=${STRIPE_PRICE_REDE}
app.public-url=${APP_PUBLIC_URL}
```

Em produção, adicione as mesmas variáveis:
- em `.env.example` da raiz (placeholders);
- no bloco `environment` do serviço `api` em `infrastructure/docker-compose.prod.yml`, lendo do `.env` da raiz, como já é feito com `SPRING_JWT_SECRET`.

## Passo 3: Dependência

Em `apps/backend/pom.xml`, adicione o SDK oficial:

```xml
<dependency>
    <groupId>com.stripe</groupId>
    <artifactId>stripe-java</artifactId>
    <version><!-- versão estável mais recente --></version>
</dependency>
```

## Passo 4: Migration

Crie `apps/backend/src/main/resources/db/migration/V2__billing.sql`. Proposta mínima para o fluxo "conta primeiro":

```sql
ALTER TABLE users
    ADD COLUMN stripe_customer_id     VARCHAR(255),
    ADD COLUMN stripe_subscription_id VARCHAR(255),
    ADD COLUMN plan                   VARCHAR(20),
    ADD COLUMN subscription_status    VARCHAR(30) NOT NULL DEFAULT 'NONE',
    ADD COLUMN current_period_end     TIMESTAMPTZ;

ALTER TABLE users
    ADD CONSTRAINT chk_users_plan
        CHECK (plan IS NULL OR plan IN ('essencial', 'revenda', 'rede'));

CREATE UNIQUE INDEX uq_users_stripe_customer ON users (stripe_customer_id);
CREATE UNIQUE INDEX uq_users_stripe_subscription ON users (stripe_subscription_id);

-- Idempotência: o Stripe pode reenviar o mesmo evento.
CREATE TABLE stripe_events (
    id          VARCHAR(255) PRIMARY KEY,   -- evt_...
    type        VARCHAR(100) NOT NULL,
    received_at TIMESTAMPTZ  NOT NULL DEFAULT now()
);
```

`subscription_status` guarda o status do Stripe (`active`, `trialing`, `past_due`, `canceled`, ...) ou `NONE`.

Atualize a entidade `User` (`auth/entity/User.java`) com os novos campos. O backend usa `ddl-auto=validate`, e o Worker também valida o schema; se o Worker não mapeia `users`, ele não precisa mudar.

## Passo 5: Backend, pacote `billing`

Siga a convenção do projeto (controller → service → repository, DTOs como `record`, injeção por construtor), no mesmo formato do pacote `auth`:

```text
apps/backend/src/main/java/com/girorapido/api/billing/
├── config/StripeConfig.java            # Stripe.apiKey = secret key, IDs de preço por plano
├── controller/BillingController.java
├── dto/CheckoutRequest.java            # record(String planId)
├── dto/CheckoutResponse.java           # record(String url)
├── repository/StripeEventRepository.java
└── service/BillingService.java
```

### 5.1 `POST /billing/checkout-session` (autenticado)

- Lê o usuário do JWT (principal do `JwtAuthenticationFilter`), **não** do corpo da requisição.
- Valida `planId` contra `essencial | revenda | rede` e converte para o `price_...` configurado. **Nunca** aceite preço ou valor vindo do frontend.
- Cria a sessão:

```java
SessionCreateParams params = SessionCreateParams.builder()
    .setMode(SessionCreateParams.Mode.SUBSCRIPTION)
    .addLineItem(SessionCreateParams.LineItem.builder()
        .setPrice(priceId)
        .setQuantity(1L)
        .build())
    .setClientReferenceId(user.getId().toString())
    .setCustomerEmail(user.getEmail())          // ou setCustomer(...) se já houver customer
    .putMetadata("planId", planId)
    .setSuccessUrl(publicUrl + "/criar-conta/concluido?session_id={CHECKOUT_SESSION_ID}")
    .setCancelUrl(publicUrl + "/criar-conta?plano=" + planId + "&cancelado=1")
    .build();

Session session = Session.create(params);
return new CheckoutResponse(session.getUrl());
```

- Se o usuário já tem assinatura ativa, responda `409` com mensagem clara em vez de criar outra.

### 5.2 `POST /billing/webhook` (público, assinado)

- Receba o corpo **cru** (`@RequestBody String payload`) e o header `Stripe-Signature`.
- Valide a assinatura antes de qualquer coisa:

```java
Event event = Webhook.constructEvent(payload, signatureHeader, webhookSecret);
```

  Assinatura inválida → `400`, sem processar.
- Idempotência: se `event.getId()` já está em `stripe_events`, responda `200` e pare. Senão, grave o ID na mesma transação do processamento.
- Eventos a tratar:

| Evento | Ação |
| --- | --- |
| `checkout.session.completed` | Pelo `client_reference_id`, grava `stripe_customer_id`, `stripe_subscription_id` e `plan` no usuário. |
| `customer.subscription.created` / `updated` | Atualiza `subscription_status`, `plan` (pelo preço) e `current_period_end`. |
| `customer.subscription.deleted` | `subscription_status = 'canceled'`. |
| `invoice.payment_failed` | Status fica `past_due` via evento de assinatura; opcionalmente registre para aviso ao cliente. |

- Responda `2xx` rápido. O Stripe reenvia em caso de erro, e a idempotência cobre os reenvios.
- Não logue o payload inteiro (contém e-mail e dados do cliente).

### 5.3 Status para o frontend

`GET /billing/status` (autenticado) → `{ plan, status, currentPeriodEnd }`, lido do banco. A página de sucesso usa esse endpoint para saber se o webhook já confirmou.

### 5.4 (Opcional) Customer Portal

`POST /billing/portal-session` (autenticado) → cria uma sessão do portal para o `stripe_customer_id` e devolve a URL.

## Passo 6: Segurança, proxy e erros

1. **`SecurityConfig`** (`auth/security/SecurityConfig.java`): libere só o webhook. Os demais endpoints `/billing/**` ficam cobertos por `anyRequest().authenticated()`.

   ```java
   .requestMatchers(HttpMethod.POST, "/billing/webhook").permitAll()
   ```

   O CSRF já está desabilitado (API stateless), então o webhook não é bloqueado por isso.
2. **Nginx** (`infrastructure/nginx.conf`): inclua `billing` na regex que faz proxy para a API:

   ```nginx
   location ~ ^/(auth|ranking|billing|v3/api-docs|swagger-ui|actuator) {
   ```

   Sem isso, `/billing/...` cai no fallback do SPA e devolve `index.html`.
3. **Vite** (`apps/frontend/vite.config.ts`): adicione `/billing` no `server.proxy`, como `/auth` e `/ranking`.
4. **`GlobalExceptionHandler`**: trate `StripeException` devolvendo `502` com uma mensagem útil, em vez de cair no handler genérico (`500`).

## Passo 7: Frontend

1. **`src/services/checkout.ts`**: troque a implementação por uma chamada real. A página de cadastro já trata o redirect.

   ```ts
   import api from './api';

   export async function startCheckout(planId: PlanId): Promise<CheckoutResult> {
     const { data } = await api.post<{ url: string }>('/billing/checkout-session', { planId });
     return { kind: 'redirect', url: data.url };
   }
   ```

   Atualize o comentário do arquivo para refletir que a integração existe.
2. **Erros do checkout em `SignupPage.tsx`**: hoje a falha em `startCheckout` não é tratada separadamente. Envolva a chamada num `try/catch`: a conta já foi criada, então a mensagem deve ser "Conta criada, mas não foi possível abrir o pagamento" com um botão para tentar de novo (chamando só `startCheckout`, sem recriar a conta).
3. **Rota de retorno `/criar-conta/concluido`**: adicione em `App.tsx`. A página:
   - chama `GET /billing/status` até o status ficar `active` ou `trialing` (com intervalo e limite de tentativas);
   - mostra "Confirmando pagamento" enquanto espera e, depois, "Assinatura ativa" com o botão para o dashboard;
   - se o tempo acabar, informa que a confirmação pode levar alguns minutos, sem afirmar que falhou.
4. **Retorno cancelado**: em `SignupPage.tsx`, se `?cancelado=1`, mostre um aviso de que o pagamento não foi concluído. O usuário já está logado; ofereça só o botão de pagar de novo.
5. **Copy honesta a remover quando a cobrança estiver ativa**:
   - `SignupPage.tsx`: a tela "Conta criada. O pagamento online ainda não está disponível..." e a nota lateral "A cobrança ainda não está ativa".
   - `LandingPage.tsx`: a nota "Valores provisórios" da seção de planos.
6. **Preços exibidos**: `content.ts` precisa bater com os preços do Stripe. Duas opções:
   - manter `content.ts` sincronizado manualmente (simples, mas pode divergir);
   - criar `GET /billing/plans` no backend lendo os preços do Stripe e fazer landing e cadastro lerem desse endpoint (sem divergência).

## Passo 8: Testes locais com a Stripe CLI

1. Instale a [Stripe CLI](https://docs.stripe.com/stripe-cli) e faça `stripe login`.
2. Encaminhe os webhooks para o backend local:

   ```bash
   stripe listen --forward-to localhost:8080/billing/webhook
   ```

   O comando imprime um `whsec_...`: use-o em `STRIPE_WEBHOOK_SECRET` no `.env` local.
3. Rode o fluxo completo pela landing: escolher plano, criar conta, pagar no Checkout, voltar para `/criar-conta/concluido`.
4. Cartões de teste do Stripe:
   - `4242 4242 4242 4242`: pagamento aprovado;
   - `4000 0000 0000 9995`: recusado por saldo insuficiente;
   - `4000 0025 0000 3155`: exige autenticação 3D Secure.

   Qualquer data futura e qualquer CVC.
5. Dispare eventos avulsos para testar o webhook: `stripe trigger customer.subscription.deleted`.
6. Cubra no backend, com testes no padrão dos existentes:
   - `BillingService`: plano inválido, usuário já assinante, mapeamento plano → preço;
   - webhook: assinatura inválida (`400`), evento repetido (idempotência), cada tipo de evento atualizando o usuário.

## Passo 9: Bloquear acesso sem assinatura (se decidido no passo 0)

Só faça isto se o acesso ao dashboard depender de pagamento.

1. **Backend primeiro.** Hoje `/ranking/**` é público no `SecurityConfig`. Bloquear só no frontend não protege nada: a API continuaria aberta.
   - Mova `/ranking/**` para autenticado.
   - Verifique `subscription_status IN ('active', 'trialing')` para esses endpoints e responda `402` ou `403` quando não houver assinatura.
   - O frontend já envia o JWT em todas as chamadas (interceptor em `api.ts`).
2. **Frontend depois.** No `ProtectedRoute` (`App.tsx`) ou no Dashboard, trate a resposta de "sem assinatura" levando o usuário para o pagamento, em vez de mostrar erro genérico.
3. **Seed e testes.** Atualize `apps/backend/scripts/seed.sql` para o usuário de teste ter assinatura ativa, senão o dashboard local para de funcionar. Ajuste `RankingControllerTest` para o novo requisito de autenticação.

## Passo 10: Ir para produção

- [ ] Preços finais criados no modo **live**, com os IDs `price_...` de produção nas variáveis de ambiente.
- [ ] `STRIPE_SECRET_KEY` live (`sk_live_...`) só no `.env` do servidor.
- [ ] Endpoint de webhook cadastrado no painel (**Desenvolvedores → Webhooks**) apontando para `https://<domínio>/billing/webhook`, com os eventos do passo 5.2, e o `whsec_...` de produção configurado.
- [ ] Domínio servido em HTTPS (exigido para o webhook em produção).
- [ ] `APP_PUBLIC_URL` com o domínio real.
- [ ] Nginx fazendo proxy de `/billing` (passo 6.2) no servidor.
- [ ] Customer Portal configurado, se usado.
- [ ] Emissão de nota fiscal definida (passo 0, item 5).
- [ ] Copy provisória removida da landing e do cadastro (passo 7.5).
- [ ] Documentação atualizada: seção "Frontend: rotas e landing page" do `README.md` e `PRODUCT.md` (que hoje registram que cobrança não existe).

## Arquivos que mudam

| Arquivo | Mudança |
| --- | --- |
| `apps/backend/pom.xml` | Dependência `stripe-java` |
| `apps/backend/.env.example`, `.env.example` (raiz) | Variáveis do Stripe (placeholders) |
| `apps/backend/src/main/resources/application.properties` | Propriedades `app.stripe.*` e `app.public-url` |
| `infrastructure/docker-compose.prod.yml` | Variáveis do Stripe no serviço `api` |
| `apps/backend/.../db/migration/V2__billing.sql` | Campos de assinatura e tabela de idempotência |
| `apps/backend/.../auth/entity/User.java` | Novos campos |
| `apps/backend/.../billing/**` | Controller, service, repository, DTOs e config |
| `apps/backend/.../auth/security/SecurityConfig.java` | Webhook público; `/ranking/**` autenticado (se houver bloqueio) |
| `apps/backend/.../config/GlobalExceptionHandler.java` | Tratamento de `StripeException` |
| `infrastructure/nginx.conf` | Proxy de `/billing` |
| `apps/frontend/vite.config.ts` | Proxy de `/billing` em dev |
| `apps/frontend/src/services/checkout.ts` | Chamada real ao backend |
| `apps/frontend/src/pages/SignupPage.tsx` | Erro de checkout, retorno cancelado, remoção da copy provisória |
| `apps/frontend/src/App.tsx` + nova página de retorno | Rota `/criar-conta/concluido` |
| `apps/frontend/src/landing/LandingPage.tsx`, `content.ts` | Remoção da nota provisória; preços finais |
