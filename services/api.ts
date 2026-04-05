import axios from "axios";

import type { Product } from "@/types/product";
import type { SentimentLabel } from "@/types/review";

export interface SentimentApiItem {
  productId: string;
  productName: string;
  averageSentiment: number;
  reviewCount: number;
  label: SentimentLabel;
}

export interface PricingApiItem {
  productId: string;
  productName: string;
  currentPrice: number;
  suggestedPrice: number;
  adjustmentPercent: number;
  rationale: string;
}

export interface UploadApiResponse {
  message: string;
  products: Product[];
  reviewsCount: number;
}

const apiClient = axios.create({
  baseURL: "/api",
});

export const uploadCsv = async (file: File): Promise<UploadApiResponse> => {
  const formData = new FormData();
  formData.append("file", file);

  const { data } = await apiClient.post<UploadApiResponse>("/upload", formData, {
    headers: {
      "Content-Type": "multipart/form-data",
    },
  });

  return data;
};

export const getUploadedProducts = async (): Promise<Product[]> => {
  const { data } = await apiClient.get<{ items: Product[] }>("/upload");
  return data.items;
};

export const getSentimentData = async (): Promise<SentimentApiItem[]> => {
  const { data } = await apiClient.get<{ items: SentimentApiItem[] }>("/sentiment");
  return data.items;
};

export const getPricingData = async (): Promise<PricingApiItem[]> => {
  const { data } = await apiClient.get<{ items: PricingApiItem[] }>("/pricing");
  return data.items;
};
