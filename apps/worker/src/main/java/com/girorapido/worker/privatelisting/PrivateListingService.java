package com.girorapido.worker.privatelisting;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.girorapido.worker.catalog.VehicleCatalogService;
import com.girorapido.worker.catalog.VehicleCatalogService.ResolvedModel;
import com.girorapido.worker.entity.PrivateListing;
import com.girorapido.worker.ingestion.CanonicalListing;
import com.girorapido.worker.ingestion.StreamEnvelope;
import com.girorapido.worker.ingestion.provider.OlxAdapter;
import com.girorapido.worker.repository.PrivateListingRepository;
import com.girorapido.worker.repository.PrivateTargetRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;

import java.util.HashSet;
import java.util.Set;

/**
 * Ingestão dos anúncios de particular da OLX em {@code private_listings}. Roda dentro da transação
 * do {@code ListingIngestionService}; nunca toca {@code listings}, então particular não entra no giro.
 *
 * <p>Regras: o anúncio só é guardado se casar com um alvo da semana ({@code private_targets}). O modelo
 * vem do catálogo (só leitura): particular não cria modelo novo. {@link IllegalArgumentException} =
 * mensagem inválida (DLQ).
 */
@Service
public class PrivateListingService {

    public static final String PROVIDER = "olx";

    private static final Logger logger = LoggerFactory.getLogger(PrivateListingService.class);
    private static final ObjectMapper MAPPER = new ObjectMapper();

    private final OlxAdapter adapter;
    private final VehicleCatalogService catalogService;
    private final PrivateListingRepository listingRepository;
    private final PrivateTargetRepository targetRepository;

    public PrivateListingService(OlxAdapter adapter, VehicleCatalogService catalogService,
                                 PrivateListingRepository listingRepository, PrivateTargetRepository targetRepository) {
        this.adapter = adapter;
        this.catalogService = catalogService;
        this.listingRepository = listingRepository;
        this.targetRepository = targetRepository;
    }

    public void process(StreamEnvelope envelope) {
        switch (envelope.type()) {
            case StreamEnvelope.OBSERVED -> observed(envelope);
            case StreamEnvelope.ALIVE -> alive(envelope);
            case StreamEnvelope.REMOVED -> removed(envelope);
            case StreamEnvelope.SEARCH_COMPLETED -> searchCompleted(envelope);
            default -> throw new IllegalArgumentException("Tipo de evento desconhecido: " + envelope.type());
        }
    }

    /** A busca viu o anúncio no ar. */
    private void observed(StreamEnvelope envelope) {
        CanonicalListing canonical = adapter.toCanonical(envelope.payload(), envelope.schemaVersion());

        ResolvedModel model = catalogService.matchByVersion(canonical.brand(), canonical.version()).orElse(null);
        if (model == null) {
            logger.info("Particular descartado (modelo fora do catálogo): externalId={}, marca={}, versão={}",
                    envelope.externalId(), canonical.brand(), canonical.version());
            return;
        }
        if (!targetRepository.existsTarget(canonical.state(), model.normalized(), canonical.vehicleYear())) {
            logger.debug("Particular descartado (fora dos alvos da semana): externalId={}, {} {} {}",
                    envelope.externalId(), canonical.state(), model.normalized(), canonical.vehicleYear());
            return;
        }

        PrivateListing listing = listingRepository.findForUpdate(envelope.externalId()).orElse(null);
        if (listing == null) {
            listingRepository.save(PrivateListing.create(
                    envelope.externalId(), model.brand(), model.normalized(), canonical, envelope.observedAt()));
            logger.info("Particular novo: externalId={}, modelo={}, ano={}",
                    envelope.externalId(), model.normalized(), canonical.vehicleYear());
        } else if (!listing.isOlderThanLastSeen(envelope.observedAt())) {
            listing.observe(canonical, envelope.observedAt());
        }
    }

    /** Verificador confirmou que o anúncio continua no ar. */
    private void alive(StreamEnvelope envelope) {
        listingRepository.findForUpdate(envelope.externalId()).ifPresent(listing -> {
            if (envelope.observedAt().isAfter(listing.getLastSeenAt())) {
                listing.confirmAlive(envelope.observedAt());
            }
        });
    }

    /** Verificador não achou mais o anúncio. */
    private void removed(StreamEnvelope envelope) {
        listingRepository.findForUpdate(envelope.externalId()).ifPresent(listing -> {
            if (!listing.isOlderThanLastSeen(envelope.observedAt())) {
                listing.markRemoved(envelope.observedAt());
            }
        });
    }

    /**
     * Busca de um alvo terminou: fica só o que ela devolveu. Independe da ordem de chegada dos
     * {@code observed}, porque {@code listIds} traz todos os anúncios da página.
     */
    private void searchCompleted(StreamEnvelope envelope) {
        JsonNode payload = parse(envelope.payload());
        String state = text(payload, "state");
        String model = text(payload, "normalizedModel");
        if (!payload.path("vehicleYear").isInt() || !payload.path("listIds").isArray()) {
            throw new IllegalArgumentException("search.completed sem vehicleYear ou listIds");
        }
        int year = payload.get("vehicleYear").asInt();

        Set<String> keep = new HashSet<>();
        payload.get("listIds").forEach(id -> keep.add(id.asText()));

        int removed = keep.isEmpty()
                ? listingRepository.deleteTargetListings(state, model, year)
                : listingRepository.deleteTargetListingsNotIn(state, model, year, keep);
        logger.info("Busca concluída: alvo={}|{}|{}, anúncios na busca={}, removidos da tabela={}",
                state, model, year, keep.size(), removed);
    }

    private static String text(JsonNode node, String field) {
        String value = node.path(field).asText(null);
        if (value == null || value.isBlank()) {
            throw new IllegalArgumentException("search.completed sem o campo '" + field + "'");
        }
        return value;
    }

    private static JsonNode parse(String payload) {
        try {
            return MAPPER.readTree(payload);
        } catch (JsonProcessingException e) {
            throw new IllegalArgumentException("Payload não é um JSON válido", e);
        }
    }
}
