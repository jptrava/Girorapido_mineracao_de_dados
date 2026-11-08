package com.girorapido.worker.ingestion;

import com.girorapido.worker.catalog.VehicleCatalogService;
import com.girorapido.worker.catalog.VehicleCatalogService.ResolvedModel;
import com.girorapido.worker.entity.DealerListing;
import com.girorapido.worker.entity.ListingPriceHistory;
import com.girorapido.worker.ingestion.provider.ProviderAdapter;
import com.girorapido.worker.privatelisting.PrivateListingService;
import com.girorapido.worker.repository.DealerListingRepository;
import com.girorapido.worker.repository.ListingPriceHistoryRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.Map;
import java.util.function.Function;
import java.util.stream.Collectors;

/**
 * Pipeline fixo de ingestão (docs/dados.md, seções 2.3 e 2.8): o adapter do provedor só traduz;
 * catálogo, persistência, histórico de preço e regras de status são comuns a todos os provedores.
 *
 * <p>{@link IllegalArgumentException} = mensagem inválida (vai para a DLQ). Qualquer outra
 * exceção é tratada como transitória pelo consumer.
 */
@Service
public class ListingIngestionService {

    private static final Logger logger = LoggerFactory.getLogger(ListingIngestionService.class);

    private final Map<String, ProviderAdapter> adapters;
    private final VehicleCatalogService catalogService;
    private final DealerListingRepository listingRepository;
    private final ListingPriceHistoryRepository priceHistoryRepository;
    private final PrivateListingService privateListingService;

    public ListingIngestionService(List<ProviderAdapter> adapters,
                                   VehicleCatalogService catalogService,
                                   DealerListingRepository listingRepository,
                                   ListingPriceHistoryRepository priceHistoryRepository,
                                   PrivateListingService privateListingService) {
        this.adapters = adapters.stream().collect(Collectors.toMap(ProviderAdapter::provider, Function.identity()));
        this.catalogService = catalogService;
        this.listingRepository = listingRepository;
        this.priceHistoryRepository = priceHistoryRepository;
        this.privateListingService = privateListingService;
    }

    @Transactional
    public void process(StreamEnvelope envelope) {
        // Particular da OLX tem tabela própria: nunca passa pelo pipeline de listings (nem pelo giro).
        if (PrivateListingService.PROVIDER.equals(envelope.provider())) {
            privateListingService.process(envelope);
            return;
        }
        switch (envelope.type()) {
            case StreamEnvelope.OBSERVED -> observed(envelope);
            case StreamEnvelope.ALIVE -> alive(envelope);
            case StreamEnvelope.REMOVED -> removed(envelope);
            default -> throw new IllegalArgumentException("Tipo de evento desconhecido: " + envelope.type());
        }
    }

    /** Scraper viu o anúncio no ar. */
    private void observed(StreamEnvelope envelope) {
        ProviderAdapter adapter = adapters.get(envelope.provider());
        if (adapter == null) {
            throw new IllegalArgumentException("Provedor sem adapter: " + envelope.provider());
        }

        CanonicalListing canonical = adapter.toCanonical(envelope.payload(), envelope.schemaVersion());
        if (canonical.isBackfillOnly()) {
            backfillPublishedAt(envelope, canonical);
            return;
        }
        ResolvedModel resolved = catalogService.resolve(canonical);

        DealerListing listing = listingRepository
                .findForUpdate(envelope.provider(), envelope.externalId())
                .orElse(null);

        if (listing == null) {
            listing = listingRepository.save(DealerListing.create(
                    envelope.provider(), envelope.externalId(), canonical, resolved, envelope.observedAt()));
            recordPrice(listing, envelope);
            logger.info("Anúncio novo: provider={}, externalId={}, modelo={}",
                    envelope.provider(), envelope.externalId(), resolved.normalized());
            return;
        }

        if (listing.isOlderThanLastSeen(envelope.observedAt())) {
            listing.backfillPublishedAt(canonical.publishedAt());
            logger.debug("Evento atrasado ignorado (só backfill da publicação): externalId={}", envelope.externalId());
            return;
        }

        boolean wasSold = listing.getSoldAt() != null;
        boolean priceChanged = listing.getPrice().compareTo(canonical.price()) != 0;

        listing.observe(canonical, resolved, envelope.observedAt());

        if (priceChanged) {
            recordPrice(listing, envelope);
        }
        if (wasSold && listing.getSoldAt() == null) {
            logger.info("Anúncio reativado (voltou ao ar depois de vendido): externalId={}", envelope.externalId());
        }
    }

    /** Enricher: só preenche {@code published_at} ausente de anúncio existente; não cria nem altera mais nada. */
    private void backfillPublishedAt(StreamEnvelope envelope, CanonicalListing canonical) {
        listingRepository.findForUpdate(envelope.provider(), envelope.externalId()).ifPresentOrElse(
                listing -> listing.backfillPublishedAt(canonical.publishedAt()),
                () -> logger.warn("Backfill de data para anúncio inexistente: externalId={}", envelope.externalId()));
    }

    /** Checker confirmou que o anúncio continua no ar. */
    private void alive(StreamEnvelope envelope) {
        listingRepository.findForUpdate(envelope.provider(), envelope.externalId()).ifPresent(listing -> {
            if (!envelope.observedAt().isAfter(listing.getLastSeenAt())) {
                return; // atrasado ou duplicado
            }
            boolean wasSold = listing.getSoldAt() != null;
            listing.confirmAlive(envelope.observedAt());
            if (wasSold && listing.getSoldAt() == null) {
                logger.info("Anúncio reativado pelo checker: externalId={}", envelope.externalId());
            }
        });
    }

    /** Checker não encontrou mais o anúncio. */
    private void removed(StreamEnvelope envelope) {
        listingRepository.findForUpdate(envelope.provider(), envelope.externalId()).ifPresent(listing -> {
            if (listing.isOlderThanLastSeen(envelope.observedAt())) {
                return; // foi visto vivo depois
            }
            listing.markRemoved(envelope.observedAt());
        });
    }

    /** {@code save} faz merge pela chave: reprocessar o mesmo evento não duplica o histórico. */
    private void recordPrice(DealerListing listing, StreamEnvelope envelope) {
        priceHistoryRepository.save(new ListingPriceHistory(listing.getId(), listing.getPrice(), envelope.observedAt()));
    }
}
