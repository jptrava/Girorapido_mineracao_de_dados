import axios from 'axios';
import type { BuyListRecommendation, VehicleModel } from '../types';

const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000/api/v1';

export const api = axios.create({
  baseURL: API_BASE_URL,
  headers: {
    'Content-Type': 'application/json',
  },
});

export const getBuyListRecommendations = async (
  regionDDD: string = '11',
  maxPrice?: number
): Promise<BuyListRecommendation[]> => {
  const params: Record<string, any> = { regionDDD };
  if (maxPrice) params.maxPrice = maxPrice;

  const response = await api.get<BuyListRecommendation[]>('/buylist/recommendations', { params });
  return response.data;
};

export const searchVehicles = async (query: string): Promise<VehicleModel[]> => {
  const response = await api.get<VehicleModel[]>('/vehicles/search', {
    params: { q: query },
  });
  return response.data;
};
