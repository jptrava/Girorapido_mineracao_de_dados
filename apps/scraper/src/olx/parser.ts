// ============================================================
// Parser da página de busca da OLX (particulares)
// A OLX não tem API nem __NEXT_DATA__: os anúncios vêm no HTML, dentro de vários
// self.__next_f.push([1, "..."]). Concatena os pedaços e recorta o objeto {"ads":[...]}.
// ============================================================

export interface OlxProperty {
  name: string;
  value: string;
}

/** Anúncio da busca (só os campos que usamos; a OLX manda dezenas). */
export interface OlxAd {
  listId?: number;
  url?: string;
  price?: string;
  oldPrice?: string;
  /** Epoch em segundos: publicação (o bump fica em lastBumpAgeSecs). */
  date?: number;
  professionalAd?: boolean;
  images?: Array<{ originalWebp?: string }>;
  locationDetails?: { municipality?: string; uf?: string; ddd?: string; neighbourhood?: string };
  properties?: OlxProperty[];
}

export interface OlxSearchPage {
  ads: OlxAd[];
  totalOfAds: number;
}

const PUSH_CHUNK = /self\.__next_f\.push\(\[1,("(?:[^"\\]|\\.)*")\]\)/g;

/** Propriedades que o OlxAdapter do worker lê. Nada pessoal passa daqui. */
const KEPT_PROPERTIES = new Set([
  "vehicle_brand",
  "vehicle_model",
  "regdate",
  "mileage",
  "motorpower",
  "gearbox",
  "fuel",
  "has_auction",
  "is_settled",
]);

/**
 * Extrai os anúncios do HTML da busca. Retorna null quando a página não traz o payload
 * (bloqueio, mudança de layout): isso é falha, nunca "busca sem anúncios".
 */
export function parseSearchPage(html: string): OlxSearchPage | null {
  let all = "";
  for (const match of html.matchAll(PUSH_CHUNK)) {
    try {
      all += JSON.parse(match[1]) as string;
    } catch {
      return null;
    }
  }

  const start = all.indexOf('{"ads":[');
  if (start < 0) return null;

  // Recorta o objeto contando chaves, respeitando aspas e barras dentro de strings.
  let depth = 0;
  let inString = false;
  let escaped = false;
  let end = -1;
  for (let i = start; i < all.length; i++) {
    const c = all[i];
    if (inString) {
      if (escaped) escaped = false;
      else if (c === "\\") escaped = true;
      else if (c === '"') inString = false;
      continue;
    }
    if (c === '"') inString = true;
    else if (c === "{") depth++;
    else if (c === "}" && --depth === 0) {
      end = i + 1;
      break;
    }
  }
  if (end < 0) return null;

  try {
    const parsed = JSON.parse(all.slice(start, end)) as { ads?: OlxAd[]; totalOfAds?: number };
    if (!Array.isArray(parsed.ads)) return null;
    return { ads: parsed.ads, totalOfAds: parsed.totalOfAds ?? 0 };
  } catch {
    return null;
  }
}

/** Só anúncio com listId e marcado como particular (professionalAd === false), sem repetir (patrocinados repetem). */
export function privateAds(ads: OlxAd[]): OlxAd[] {
  const seen = new Set<number>();
  const result: OlxAd[] = [];
  for (const ad of ads) {
    if (ad.listId === undefined || ad.professionalAd !== false || seen.has(ad.listId)) continue;
    seen.add(ad.listId);
    result.push(ad);
  }
  return result;
}

/** Versão enxuta para o stream: só o que o worker lê (menos memória no Redis, nada pessoal). */
export function slimAd(ad: OlxAd): OlxAd {
  return {
    listId: ad.listId,
    url: ad.url,
    price: ad.price,
    oldPrice: ad.oldPrice,
    date: ad.date,
    professionalAd: ad.professionalAd,
    images: ad.images?.[0] ? [{ originalWebp: ad.images[0].originalWebp }] : undefined,
    locationDetails: ad.locationDetails && {
      municipality: ad.locationDetails.municipality,
      uf: ad.locationDetails.uf,
      ddd: ad.locationDetails.ddd,
      neighbourhood: ad.locationDetails.neighbourhood,
    },
    properties: (ad.properties ?? [])
      .filter((p) => KEPT_PROPERTIES.has(p.name))
      .map((p) => ({ name: p.name, value: p.value })),
  };
}
