package com.girorapido.api.ranking.controller;

import com.girorapido.api.ranking.dto.PeriodType;
import com.girorapido.api.ranking.dto.RankingDetailResponse;
import com.girorapido.api.ranking.dto.RankingResponse;
import com.girorapido.api.ranking.service.RankingService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.Parameter;
import io.swagger.v3.oas.annotations.tags.Tag;
import org.springframework.web.bind.annotation.*;

import java.math.BigDecimal;
import java.util.List;

@Tag(name = "Ranking", description = "Endpoints de consulta ao ranking e estatísticas de veículos")
@RestController
@RequestMapping("/ranking")
public class RankingController {

    private final RankingService rankingService;

    public RankingController(RankingService rankingService) {
        this.rankingService = rankingService;
    }

    @Operation(
            summary = "Listar ranking",
            description = """
                    Retorna a listagem paginada do ranking de veículos por região e janela (últimos 30 ou 7 dias).
                    Sem `sortBy`, ordena pelo ranking score da janela (menor tempo de pátio + maior volume);
                    modelos sem venda na janela ficam no final.
                    Todos os filtros além de `region` são opcionais e acumuláveis.
                    A paginação é resolvida no banco (server-side), garantindo que `search` busque
                    em todos os registros, não apenas nos da página atual.
                    """
    )
    @GetMapping
    public RankingResponse getRanking(
            @Parameter(description = "Sigla da região/UF dos anúncios (ex: SP, RJ, MG)", example = "SP", required = true)
            @RequestParam String region,

            @Parameter(description = "Janela das métricas: LAST_30_DAYS ou LAST_7_DAYS", example = "LAST_30_DAYS")
            @RequestParam(defaultValue = "LAST_30_DAYS") PeriodType period,

            @Parameter(description = "Cidade específica dentro da região (ex: São Paulo, Campinas)", example = "São Paulo")
            @RequestParam(required = false) String city,

            @Parameter(description = "Busca parcial por modelo em todo o banco (ex: CIVIC, ONIX)", example = "CIVIC")
            @RequestParam(required = false) String search,

            @Parameter(description = "Mínimo de dias médios no pátio", example = "5")
            @RequestParam(required = false) BigDecimal minDays,

            @Parameter(description = "Máximo de dias médios no pátio", example = "30")
            @RequestParam(required = false) BigDecimal maxDays,

            @Parameter(description = "Preço mínimo dos anúncios (em R$)", example = "30000")
            @RequestParam(required = false) BigDecimal minPrice,

            @Parameter(description = "Preço máximo dos anúncios (em R$)", example = "150000")
            @RequestParam(required = false) BigDecimal maxPrice,

            @Parameter(description = "Mínimo de vendas na janela", example = "5")
            @RequestParam(required = false) Integer minSales,

            @Parameter(description = "Marca/montadora (ex: HONDA, FIAT)", example = "HONDA")
            @RequestParam(required = false) String brand,

            @Parameter(description = "Ano mínimo do veículo (há anúncio ativo a partir deste ano)", example = "2018")
            @RequestParam(required = false) Integer minYear,

            @Parameter(description = "Ano máximo do veículo (há anúncio ativo até este ano)", example = "2024")
            @RequestParam(required = false) Integer maxYear,

            @Parameter(description = "Coluna de ordenação: days | sales | price | model (padrão: ranking score da janela)", example = "days")
            @RequestParam(required = false) String sortBy,

            @Parameter(description = "Direção de ordenação: ASC ou DESC", example = "ASC")
            @RequestParam(required = false) String sortDirection,

            @Parameter(description = "Número da página (base 0)", example = "0")
            @RequestParam(defaultValue = "0") int page,

            @Parameter(description = "Quantidade de itens por página", example = "20")
            @RequestParam(defaultValue = "20") int size
    ) {
        return rankingService.getRanking(
                region,
                period,
                city,
                search,
                minDays,
                maxDays,
                minPrice,
                maxPrice,
                minSales,
                brand,
                minYear,
                maxYear,
                sortBy,
                sortDirection,
                page,
                size
        );
    }

    @Operation(
            summary = "Detalhes do veículo no ranking",
            description = "Retorna métricas detalhadas de um modelo de veículo em uma determinada região"
    )
    @GetMapping("/details")
    public RankingDetailResponse getRankingDetail(
            @Parameter(description = "Sigla da região/UF dos anúncios (ex: SP, RJ, MG)", example = "SP", required = true)
            @RequestParam String region,

            @Parameter(description = "Modelo normalizado do veículo (ex: HONDA CIVIC, ONIX)", example = "HONDA CIVIC", required = true)
            @RequestParam String model,

            @Parameter(description = "Janela do tempo médio de pátio: LAST_30_DAYS ou LAST_7_DAYS", example = "LAST_30_DAYS")
            @RequestParam(defaultValue = "LAST_30_DAYS") PeriodType period
    ) {
        return rankingService.getDetail(
                region,
                model,
                period
        );
    }

    @Operation(
            summary = "Cidades disponíveis por região",
            description = """
                    Retorna a lista de cidades distintas que possuem anúncios cadastrados para
                    a UF informada. Usado pelo frontend para popular o dropdown de cidades
                    sem precisar fixar nomes no código.
                    Exemplo de retorno: ["Campinas", "Ribeirão Preto", "São Paulo"]
                    """
    )
    @GetMapping("/cities")
    public List<String> getCities(
            @Parameter(description = "Sigla da região/UF (ex: SP, RJ, MG)", example = "SP", required = true)
            @RequestParam String region
    ) {
        return rankingService.getCities(region);
    }

    @Operation(
            summary = "Marcas disponíveis por região",
            description = "Retorna as marcas do catálogo que possuem métricas na UF informada. Ex: [\"FIAT\", \"HONDA\"]"
    )
    @GetMapping("/brands")
    public List<String> getBrands(
            @Parameter(description = "Sigla da região/UF (ex: SP, RJ, MG)", example = "SP", required = true)
            @RequestParam String region
    ) {
        return rankingService.getBrands(region);
    }
}
