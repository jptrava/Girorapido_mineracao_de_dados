import { Actor, log } from 'apify';
import { CheerioCrawler } from '@crawlee/cheerio';

await Actor.init();

// 1. Lê os seus parâmetros de entrada
const input = (await Actor.getInput()) || {};
const state = (input.state || 'SP').toLowerCase();
const maxPrice = input.maxPrice || 80000;
const maxItems = input.maxItems || 2;
const onlyPJ = input.onlyPJ !== undefined ? input.onlyPJ : true;
const displayOrder = input.displayOrder || 1;

log.info(`Iniciando Webmotors: Estado=${state.toUpperCase()}, PrecoMax=${maxPrice}, Limite=${maxItems}, Ordenacao=${displayOrder}`);

// 2. Configura o Proxy Residencial do Apify no Brasil
const proxyConfiguration = await Actor.createProxyConfiguration({
  groups: ['RESIDENTIAL'],
  countryCode: 'BR',
});

let itemCount = 0;
const results = [];

const ordemUrl = displayOrder === 2 ? '&exibir=menor-preco' : '';
const filtroAnunciante = onlyPJ ? '&anunciante=Concession%C3%A1ria%7CLoja' : '';
const startUrl = `https://www.webmotors.com.br/carros-usados/${state}/precoate.${maxPrice}?page=1&precoate=${maxPrice}${filtroAnunciante}${ordemUrl}`;

// 3. Crawler do Apify usando Cheerio
const crawler = new CheerioCrawler({
  proxyConfiguration,
  maxConcurrency: 1,
  async requestHandler({ $, request, response }) {
    log.info(`Processando Webmotors: ${request.url}`);

    const nextDataText = $('#__NEXT_DATA__').html();
    if (!nextDataText) {
      log.error('Página sem __NEXT_DATA__. Status:', response.statusCode);
      return;
    }

    const nextData = JSON.parse(nextDataText);
    const items = nextData?.props?.pageProps?.catalogProps?.items || [];
    log.info(`Veículos encontrados no __NEXT_DATA__: ${items.length}`);

    for (const item of items) {
      if (itemCount >= maxItems) break;

      const fullUrl = item.offers?.url || '';
      const externalId = fullUrl.split('/').pop() || '';
      const price = Number(item.offers?.price || 0);
      const fullName = item.name || '';

      // Marca, Modelo e Versão
      const nameParts = fullName.split(' ');
      const brand = nameParts[0] || '';
      const model = nameParts[1] || '';
      const version = nameParts.slice(2).join(' ') || '';

      // Extrai o Ano do Modelo a partir da URL (ex: /2024-2025/ -> 2025)
      const yearMatch = fullUrl.match(/\/(\d{4})-(\d{4})\/|\/(\d{4})\//);
      let modelYear = new Date().getFullYear();
      if (yearMatch) {
        modelYear = Number(yearMatch[2] || yearMatch[1] || yearMatch[3]);
      }

      results.push({
        sourcePortal: 'Webmotors',
        externalId: externalId,
        dealerName: onlyPJ ? 'Loja / Concessionária' : 'Particular',
        price: price,
        mileage: 0,
        brand: brand,
        model: model,
        version: version,
        modelYear: modelYear,
        url: fullUrl,
        scrapedAt: new Date().toISOString(),
      });

      itemCount++;
    }
  },
});

await crawler.run([startUrl]);

log.info(`Sucesso! Total de ${results.length} veículos coletados.`);

// GRAVA OS RESULTADOS NO DATASET DO APIFY
await Actor.pushData(results);
await Actor.exit();