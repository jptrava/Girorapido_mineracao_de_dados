import axios from 'axios';
import type {
  ApiBuyListRecommendationDto,
  ApiVehicleModelDto,
  BuyListRecommendation,
  VehicleModel,
} from '../types';
import { mapApiRecommendationToDomain, mapApiVehicleToDomain } from '../types';

const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000/api/v1';
const API_KEY = import.meta.env.VITE_API_KEY || 'giro_secret_key_n8n_2026';
export const USE_MOCK_DATA = import.meta.env.VITE_USE_MOCK_DATA === 'true';

export const api = axios.create({
  baseURL: API_BASE_URL,
  headers: {
    'Content-Type': 'application/json',
    'X-Api-Key': API_KEY,
  },
  timeout: 5000,
});

export const getBuyListRecommendations = async (
  regionDDD: string = '11',
  limit: number = 20,
  city?: string
): Promise<BuyListRecommendation[]> => {
  // Parse numeric DDD for API query parameter
  const numericDDD = parseInt(regionDDD.replace(/\D/g, ''), 10) || 11;

  try {
    const response = await api.get<ApiBuyListRecommendationDto[]>('/buylist/recommendations', {
      params: {
        regionDDD: numericDDD,
        limit,
        city,
      },
    });

    if (response.data && Array.isArray(response.data)) {
      return response.data.map((dto, idx) => mapApiRecommendationToDomain(dto, idx, regionDDD));
    }
    return [];
  } catch (error) {
    console.warn('[GiroRápido Service] API REST offline ou em standby. Utilizando dados de demonstração.', error);
    return [];
  }
};

export const searchVehicles = async (query: string, limit: number = 20): Promise<VehicleModel[]> => {
  if (!query || !query.trim()) return [];

  const parts = query.trim().split(/\s+/);
  const brand = parts[0] || '';
  const model = parts.slice(1).join(' ') || parts[0] || '';

  try {
    const response = await api.get<ApiVehicleModelDto[]>('/vehicles/search', {
      params: {
        brand,
        model,
        limit,
      },
    });

    if (response.data && Array.isArray(response.data)) {
      return response.data.map(mapApiVehicleToDomain);
    }
    return [];
  } catch (error) {
    console.warn('[GiroRápido Service] Falha na busca reativa de veículos na API.', error);
    return [];
  }
};
