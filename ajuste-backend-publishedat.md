# Ajuste no Backend: Separação de `publishedAt` e `seenAt`

Seu raciocínio de negócio está 100% correto — no melhor dos mundos, se soubermos a data exata de publicação do anúncio, o cálculo de tempo de pátio fica muito mais preciso e não dependemos de ter começado a monitorar o carro desde o minuto zero.

No entanto, você **NÃO DEVE** simplesmente colocar a data de publicação no campo `seenAt` atual, porque isso causaria um problema crítico no algoritmo de detecção de vendas.

Entenda o motivo e qual é a forma correta de resolver isso:

---

### ⚠️ A Armadilha Técnica: O papel do `seenAt`

No banco de dados (`V1__migration.sql:18-19`), a tabela `listings` possui duas datas fundamentais:

1. `first_seen_at`: Quando o anúncio entrou no radar (início do pátio).
2. `last_seen_at`: O heartbeat ("ainda está ativo hoje").

Veja o que acontece no fluxo atual:

• Quando o anúncio é visto pela primeira vez, ele é criado em `DealerListing.java:75-76` com `first_seen_at = seenAt` e `last_seen_at = seenAt`.  
• Nas coletas seguintes, o método `updateFrom()` atualiza:
```java
this.lastSeenAt = seenAt;
```
• Paralelamente, o job `ListingRemovalDetectionJob.java:43-60` roda de tempos em tempos procurando anúncios cujo `last_seen_at` ficou para trás:
```java
Instant soldThreshold = now.minus(expectedInterval.multipliedBy(MISSED_CHECKS_BEFORE_SOLD));
List<DealerListing> listings = dealerListingRepository.findByStatusAndLastSeenAtBefore(ListingStatus.ACTIVE, soldThreshold);
for (DealerListing listing : listings) {
    listing.markSold(listing.getLastSeenAt());
}
```

#### O que aconteceria se você mandasse a data de publicação no `seenAt`:

Se um carro foi postado há 20 dias e você mandar essa data no `seenAt`:

1. Na primeira coleta, `first_seen_at` seria há 20 dias (ótimo!).
2. Porém, `last_seen_at` também seria gravado como há 20 dias.
3. Na próxima execução do `ListingRemovalDetectionJob`, o sistema olharia para `last_seen_at` antigo e marcaria o carro como **VENDIDO** imediatamente, mesmo com o anúncio ainda ativo no ar!

---

### 🔍 Um detalhe no Worker atual

Se você olhar a linha 49 de `ListingsIngestionJob.java:49-61`:

```java
Instant now = Instant.now();
...
if (existingListing.isPresent()) {
    listing.updateFrom(payload, normalizedModel, now);
} else {
    listing = DealerListing.create(payload, normalizedModel, now);
}
```

O worker hoje está usando `Instant.now()` na hora de persistir no banco, sem repassar o `payload.seenAt()` para a entidade. Ou seja, hoje o sistema opera no modo "Data de Captura":

• $T_{start}$ (`first_seen_at`): momento em que o scraper coletou o anúncio pela 1ª vez.  
• $T_{end}$ (`sold_at`): momento em que o scraper parou de achar o anúncio.

---

### 🚀 A Solução Ideal: Separar `publishedAt` de `seenAt`

Para o produto ter essa inteligência superior sem quebrar o monitoramento de saída, o caminho correto é ter dois conceitos distintos:

1. **`seenAt` / `scrapedAt` (Obrigatório - Heartbeat):**
   • Sempre o timestamp da execução do scraping (`new Date().toISOString()`).  
   • Mantém o anúncio ativo e informa ao sistema que ele continuava no ar hoje.

2. **`publishedAt` (Opcional - Data de Postagem):**
   • A data em que o vendedor publicou o anúncio na Webmotors/OLX (se estiver disponível no HTML ou na API interna do portal).

#### Como o Worker deve tratar isso:

• Se `publishedAt` for fornecido: o Worker grava `first_seen_at = publishedAt`.  
• Se `publishedAt` não existir: o Worker usa o fallback padrão: `first_seen_at = seenAt`.  
• E o `last_seen_at` sempre recebe `seenAt`.

Dessa forma:
$$\text{Tempo de Pátio} = \text{sold\_at} - \text{first\_seen\_at} = \text{Data de Saída} - \text{Data de Publicação Real}$$

---

### 💡 Na prática com a Webmotors:

1. **A Webmotors expõe a data de postagem?**
   • Diferente da OLX (que costuma exibir abertamente "Inserido em 10/08 às 14:00"), a Webmotors frequentemente omite ou ofusca a data de criação no layout público, expondo apenas se é novo/usado ou o ano do modelo.  
   • Se você inspecionar as requisições de API interna ou o `__NEXT_DATA__` / script JSON-LD da página e encontrar campos como `CreatedDate`, `PublicationDate` ou `created_at`, capture com certeza!

2. **O que fazer no payload agora:**
   • No campo `seenAt`, mande sempre o momento da raspagem (`new Date().toISOString()`).  
   • Se você conseguir extrair a data de postagem da Webmotors, inclua um novo campo no JSON:
     ```json
     "publishedAt": "2026-08-01T10:00:00.000Z"
     ```
   • Avise o Rafael / time de backend para adicionar o campo `publishedAt` no `RawListingPayload.java:11-22` e gravar no `first_seen_at`.
