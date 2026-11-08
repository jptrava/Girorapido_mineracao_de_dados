import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { parseSearchPage, privateAds, slimAd, type OlxAd } from "./parser.js";
import { buildSearchUrl } from "./client.js";

// Anúncios reais da busca "polo 2025" em SP (baixada em 08/11/2026), 1 por versão.
const fixture = JSON.parse(
  readFileSync(new URL("./fixtures/busca_polo2025_sp.json", import.meta.url), "utf-8")
) as { ads: OlxAd[]; totalOfAds: number };

/** Monta o HTML como a OLX: o payload escapado e quebrado em vários self.__next_f.push. */
function htmlWith(payload: object): string {
  const text = `{"props":{"x":"}{ \\" fora do ads"}},${JSON.stringify(payload)},"depois":{"y":1}`;
  const third = Math.floor(text.length / 3);
  const chunks = [text.slice(0, third), text.slice(third, 2 * third), text.slice(2 * third)];
  return (
    "<html><body>" +
    chunks.map((c) => `<script>self.__next_f.push([1,${JSON.stringify(c)}])</script>`).join("") +
    "</body></html>"
  );
}

test("extrai os anúncios do payload espalhado em vários push, com aspas e chaves dentro de strings", () => {
  const page = parseSearchPage(htmlWith({ ads: fixture.ads, totalOfAds: 129 }));
  assert.ok(page);
  assert.equal(page.ads.length, fixture.ads.length);
  assert.equal(page.totalOfAds, 129);
  assert.equal(page.ads[0].listId, fixture.ads[0].listId);
});

test("página sem payload (bloqueio do Cloudflare) retorna null: falha, não 'busca vazia'", () => {
  assert.equal(parseSearchPage("<html><title>Sorry, you have been blocked</title></html>"), null);
  assert.equal(parseSearchPage(htmlWith({ outra: [] })), null);
});

test("busca legítima sem anúncios retorna lista vazia, diferente de falha", () => {
  const page = parseSearchPage(htmlWith({ ads: [], totalOfAds: 0 }));
  assert.deepEqual(page, { ads: [], totalOfAds: 0 });
});

test("privateAds: só com listId e professionalAd === false, sem repetir patrocinados", () => {
  const base = fixture.ads[0];
  const ads: OlxAd[] = [
    base,
    { ...base, listId: undefined },
    { ...base, listId: 2, professionalAd: true },
    { ...base, listId: 3, professionalAd: undefined },
    { ...base }, // mesmo listId do primeiro (fixedOnTop repete)
    { ...base, listId: 4 },
  ];
  assert.deepEqual(privateAds(ads).map((a) => a.listId), [base.listId, 4]);
});

test("slimAd: só o que o worker lê (1 foto, propriedades da lista fechada)", () => {
  const ad = fixture.ads[0];
  assert.ok((ad.properties ?? []).length > 9, "a fixture real tem dezenas de propriedades");

  const slim = slimAd(ad);
  const names = (slim.properties ?? []).map((p) => p.name);
  assert.ok(names.includes("vehicle_model") && names.includes("regdate"));
  assert.ok(!names.includes("car_features") && !names.includes("owner"));
  assert.ok((slim.images ?? []).length <= 1);
  assert.equal(slim.locationDetails?.neighbourhood, ad.locationDetails?.neighbourhood);
  assert.ok(JSON.stringify(slim).length < JSON.stringify(ad).length / 2);
});

test("buildSearchUrl: UF da busca, modelo + ano em minúsculo, f=p, e paginação a partir da 2ª", () => {
  const target = { state: "SP", normalizedModel: "VOLKSWAGEN POLO", vehicleYear: 2025, rank: 1, currentWeek: true };
  assert.equal(
    buildSearchUrl(target, 1),
    "https://www.olx.com.br/autos-e-pecas/carros-vans-e-utilitarios/estado-sp?q=volkswagen%20polo%202025&f=p"
  );
  assert.ok(buildSearchUrl(target, 2).endsWith("&f=p&o=2"));
});
