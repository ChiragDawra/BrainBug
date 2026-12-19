import axios, { AxiosError } from 'axios';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5001/api';
const TOKEN_KEY = 'brainbug.token';

export const apiClient = axios.create({ baseURL: API_URL, timeout: 60000 });

export const tokenStore = {
  get: () => localStorage.getItem(TOKEN_KEY),
  set: (token: string) => localStorage.setItem(TOKEN_KEY, token),
  clear: () => localStorage.removeItem(TOKEN_KEY),
};

// Every request carries the session token; the backend reads the user from it.
apiClient.interceptors.request.use((config) => {
  const token = tokenStore.get();
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

/** Listeners told when the server says the session is no longer valid. */
const expiredListeners = new Set<() => void>();
export const onSessionExpired = (fn: () => void) => {
  expiredListeners.add(fn);
  return () => expiredListeners.delete(fn);
};

apiClient.interceptors.response.use(
  (res) => res,
  (err: AxiosError) => {
    if (err.response?.status === 401 && tokenStore.get() && !err.config?.url?.startsWith('/auth/')) {
      tokenStore.clear();
      expiredListeners.forEach((fn) => fn());
    }
    return Promise.reject(err);
  },
);

/** The server's own error message, or a plain fallback. */
export function errorMessage(err: unknown, fallback = 'Something went wrong. Try again.'): string {
  if (axios.isAxiosError(err)) {
    const msg = (err.response?.data as { error?: string } | undefined)?.error;
    if (msg) return msg;
    if (!err.response) return 'Cannot reach the BrainBug server. Is the backend running?';
  }
  return fallback;
}

// ---- types ----------------------------------------------------------------

export interface User {
  id: string;
  name: string;
  email: string;
}

export interface AuthResponse {
  token: string;
  user: User;
}

export interface Finding {
  rule: string;
  bugType: string;
  severity: 'high' | 'medium' | 'low';
  line: number;
  snippet?: string;
  message: string;
  fix?: string;
}

export interface Analysis {
  hasBug: boolean;
  bugType: string;
  rootCause: string;
  recommendation: string;
  suggestedFix: string;
}

export interface AnalyzeResponse {
  saved: boolean;
  id: string | null;
  language: string;
  source: 'gemini' | 'static';
  aiError: string | null;
  analysis: Analysis;
  repeat: { bugType: string; count: number } | null;
  findings: Finding[];
  qualityScore: number;
}

export interface DashboardData {
  stats: {
    totalBugs: number;
    mostCommonMistake: string;
    improvementScore: number;
    improvementTrend: string;
    mostCommonShare: number;
  };
  aiAnalysis: {
    patternRecognition: string;
    rootCauseAnalysis: string;
    improvementInsights: string;
    personalizedRecommendation: string;
  };
  bugsOverTime: { date: string; count: number }[];
  recentBugs: { id: string; type: string; file: string; line: number | null; date: string }[];
}

export interface HeatmapRow {
  hour: string;
  mon: number;
  tue: number;
  wed: number;
  thu: number;
  fri: number;
  sat: number;
  sun: number;
}

export interface RoadmapStep {
  title: string;
  detail: string;
  status: 'done' | 'focus' | 'next';
}

export interface AnalyticsData {
  bugTypeDistribution: { name: string; value: number }[];
  bugsByProject: { project: string; bugs: number }[];
  bugsByLanguage: { language: string; bugs: number }[];
  heatmap: HeatmapRow[];
  roadmap: RoadmapStep[];
}

export interface BugRecord {
  id: string;
  type: string;
  file: string;
  line: number | null;
  date: string;
  language: string;
  rootCause: string;
  recommendation: string;
  suggestedFix: string;
  source: 'gemini' | 'static';
  isRepeat: boolean;
}

export interface BugHistoryPage {
  data: BugRecord[];
  pagination: { page: number; limit: number; total: number; totalPages: number };
}

// ---- calls ----------------------------------------------------------------

export const signupRequest = async (name: string, email: string, password: string) =>
  (await apiClient.post<AuthResponse>('/auth/signup', { name, email, password })).data;

export const loginRequest = async (email: string, password: string) =>
  (await apiClient.post<AuthResponse>('/auth/login', { email, password })).data;

export const meRequest = async () => (await apiClient.get<{ user: User }>('/auth/me')).data.user;

export const analyzeCode = async (input: { code: string; filePath?: string; language?: string }) =>
  (await apiClient.post<AnalyzeResponse>('/analyze', input)).data;

export const getDashboardData = async () => (await apiClient.get<DashboardData>('/dashboard')).data;

export const getAnalyticsData = async () =>
  (await apiClient.get<AnalyticsData>('/analytics', { params: { tzOffset: new Date().getTimezoneOffset() } })).data;

export const getBugHistory = async (filters: { type: string; date: string; page?: number }) =>
  (await apiClient.get<BugHistoryPage>('/bug-history', { params: { ...filters, limit: 20 } })).data;

export const getBugTypes = async () => (await apiClient.get<string[]>('/bug-types')).data;

export const deleteBug = async (id: string) => {
  await apiClient.delete(`/bug-history/${id}`);
};
