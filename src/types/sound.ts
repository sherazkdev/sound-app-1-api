export type SoundStatus = "Active" | "Inactive";
export type CategoryStatus = "Active" | "Inactive";

export interface SoundCategory {
  id: string;
  name: string;
  slug: string;
  order: number;
  status: CategoryStatus;
  createdAt: string;
  updatedAt: string;
  sounds?: Sound[];
  _count?: { sounds: number };
}

export interface Sound {
  id: string;
  name: string;
  url: string;
  fileName: string;
  fileSize: number;
  mimeType: string;
  order: number;
  status: SoundStatus;
  categoryId: string;
  category?: Pick<SoundCategory, "id" | "name" | "slug">;
  createdAt: string;
  updatedAt: string;
}

export interface DashboardStats {
  totalSounds: number;
  activeSounds: number;
  inactiveSounds: number;
  totalCategories: number;
  storageUsed: number;
  apiStatus: "Active" | "Inactive";
  totalApiRequests: number;
}

export interface ApiSettings {
  apiStatus: "Active" | "Inactive";
  apiKey: string;
  rateLimitPerHour: number;
  totalRequests: number;
  rateLimitRemaining: number;
  rateLimitResetMinutes: number;
}
