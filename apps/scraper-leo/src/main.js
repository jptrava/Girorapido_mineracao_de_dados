import { Actor, log } from "apify";
import { CheerioCrawler } from "@crawlee/cheerio";

await Actor.init();

// 1. Lê os parâmetros de entrada
const input = (await Actor.getInput()) || {};
const state = (input.state || "SP").toLowerCase();
const maxPrice = input.maxPrice || 80000;
const maxItems = input.maxItems || 50;
const onlyPJ = input.onlyPJ !== undefined ? input.onlyPJ : true;
const displayOrder = input.displayOrder || 2;

log.info(`Iniciando Webmotors SP: PrecoMax=${maxPrice}, Limite=${maxItems}, Ordenacao=${displayOrder}`);

// 2. Configura o Proxy Residencial do Apify no Brasil
const proxyConfiguration = await Actor.createProxyConfiguration({
  groups: ["RESIDENTIAL"],
  countryCode: "BR",
});

let itemCount = 0;
const results = [];

const ordemUrl = displayOrder === 2 ? "&exibir=menor-preco" : "";
const filtroAnunciante = onlyPJ ? "&anunciante=Concession%C3%A1ria%7CLoja" : "";
const startUrl = `https://www.webmotors.com.br/carros-usados/${state}/precoate.${maxPrice}?page=1&precoate=${maxPrice}${filtroAnunciante}${ordemUrl}`;

// 3. Crawler usando Cheerio no __NEXT_DATA__
const crawler = new CheerioCrawler({
  proxyConfiguration,
  maxConcurrency: 1,
  async requestHandler({ $, request, response }) {
    log.info(`Processando Webmotors: ${request.url}`);

    const nextDataText = $("#__NEXT_DATA__").html();
    if (!nextDataText) {
      log.error("Página sem __NEXT_DATA__. Status:", response.statusCode);
      return;
    }

    const nextData = JSON.parse(nextDataText);
    const pageProps = nextData?.props?.pageProps || {};
    const items = pageProps.catalogProps?.items || [];

    log.info(`Veículos encontrados no catalogProps: ${items.length}`);

    for (const item of items) {
      if (itemCount >= maxItems) break;

      const fullUrl = item.offers?.url || "";
      const price = Number(item.offers?.price || 0);
      const fullName = item.name || "";

      // Marca, Modelo e Versão a partir do nome
      const nameParts = fullName.split(" ");
      const brand = nameParts[0] || "";
      const model = nameParts[1] || "";
      const version = nameParts.slice(2).join(" ") || "";

      // Extrai o Ano e o ID ancorados no final da URL
      // Ex: /2018-2019/78687643 -> anoFab: 2018, anoModelo: 2019, id: 78687643
      // Ex: /2024/71307879      -> anoFab: 2024, anoModelo: 2024, id: 71307879
      const cleanUrl = fullUrl.split("?")[0].replace(/\/+$/, "");
      const match = cleanUrl.match(/\/(\d{4})(?:-(\d{4}))?\/(\d+)$/);

      let yearFabrication = null;
      let modelYear = null;
      let externalId = cleanUrl.split("/").pop() || "";

      if (match) {
        yearFabrication = Number(match[1]);
        modelYear = Number(match[2] || match[1]);
        externalId = match[3];
      }

      results.push({
        sourcePortal: "Webmotors",
        externalId: externalId,
        dealerName: onlyPJ ? "Loja" : "Particular",
        price: price,
        brand: brand,
        model: model,
        version: version,
        modelYear: modelYear,
        yearFabrication: yearFabrication,
        state: state.toUpperCase(),
        url: fullUrl,
        scrapedAt: new Date().toISOString(),
      });

      itemCount++;
    }
  },
});

await crawler.run([startUrl]);

log.info(`Sucesso! Total de ${results.length} veículos coletados com dados corretos.`);

// Grava no Dataset do Apify
await Actor.pushData(results);
await Actor.exit();
