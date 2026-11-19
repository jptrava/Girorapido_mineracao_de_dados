import { BRAZILIAN_STATES } from '../types';

const STORAGE_KEY = 'girorapido_regiao';
const DEFAULT_REGION = 'SP';

export interface RegionPreference {
  region: string;
  city: string;
}

export function isValidRegion(uf: string | null | undefined): uf is string {
  return BRAZILIAN_STATES.some((s) => s.uf === uf);
}

/** Última UF e cidade escolhidas pelo lojista: Ranking e Oportunidades abrem no mesmo recorte. */
export function loadRegionPreference(): RegionPreference {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null') as Partial<RegionPreference> | null;
    if (saved && isValidRegion(saved.region)) {
      return { region: saved.region, city: typeof saved.city === 'string' ? saved.city : '' };
    }
  } catch {
    // Sem acesso ao armazenamento ou valor corrompido: segue no padrão.
  }
  return { region: DEFAULT_REGION, city: '' };
}

export function saveRegionPreference(region: string, city: string): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ region, city }));
  } catch {
    // Preferência é só conveniência: a tela funciona sem ela.
  }
}

/** UF da URL (link compartilhado) tem prioridade; a cidade salva só vale para a UF salva. */
export function initialRegion(ufParam: string | null): RegionPreference {
  const saved = loadRegionPreference();
  if (isValidRegion(ufParam) && ufParam !== saved.region) return { region: ufParam, city: '' };
  return saved;
}
