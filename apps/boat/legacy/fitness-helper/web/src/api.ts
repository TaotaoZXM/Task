export class ApiError extends Error {
  status: number;
  code: string;
  constructor(status: number, code: string, message: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export async function api<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  if (init.body && !headers.has("Content-Type")) headers.set("Content-Type", "application/json");
  const response = await fetch(path, { ...init, headers, credentials: "include" });
  const data = (await response.json().catch(() => ({}))) as { error?: string; message?: string };
  if (!response.ok) throw new ApiError(response.status, data.error || "error", data.message || "请求失败");
  return data as T;
}

export type User = {
  id: string;
  email: string;
  onboarding_completed: boolean;
  cloud_consent: boolean | null;
  gender: string | null;
  birth_year: number | null;
  age_band: string | null;
  goals: string[];
  water_goal_ml: number | null;
  weight_kg: number | null;
  weight_skipped: boolean;
};

export type FoodItem = {
  name: string;
  grams: number;
  grams_estimated: boolean;
  lookup: "table" | "model" | "missing";
  kcal: number;
  protein_g: number;
  carb_g: number;
  fat_g: number;
  water_ml: number;
  portion: string | null;
  note?: string;
};

export type Entry = {
  id: string;
  kind: string;
  created_at: string;
  estimated: number;
  kcal: number;
  protein_g: number;
  carb_g: number;
  fat_g: number;
  water_ml: number;
  sleep_min: number;
  exercise_min: number;
  detail: {
    items?: FoodItem[];
    activity?: string;
    minutes?: number;
    bedtime?: string | null;
    wake?: string | null;
    beverage?: string;
    ml?: number;
    estimated?: boolean;
    met?: number;
    weight_kg?: number;
    unclassified?: boolean;
  };
};

export type Usage = {
  yuan_text: string;
  yuan: number;
  limit: number;
  tokens: number;
  warn: boolean;
  blocked: boolean;
};

export type Summary = {
  water_ml: number;
  water_goal_ml: number;
  water_ratio: number;
  kcal: number;
  protein_g: number;
  carb_g: number;
  fat_g: number;
  sleep_min: number;
  sleep_bedtime: string | null;
  sleep_wake: string | null;
  exercise_min: number;
  exercise_kcal: number;
  food_estimated: boolean;
  exercise_estimated: boolean;
};

export type Bootstrap = {
  day: string;
  label: string;
  weekday: string;
  is_today: boolean;
  today: string;
  base_water_ml: number;
  summary: Summary;
  suggestion: { add_ml: number; target_ml: number; label: string } | null;
  entries: Entry[];
  usage: Usage;
  week: Array<{ day: string; weekday: string; date: number; selected: boolean }>;
  user: User;
};

export function grams(n: number) {
  const rounded = Math.round(n * 10) / 10;
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1);
}

export function clock(minutes: number) {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (!minutes) return "还没有";
  if (h && m) return `${h} 小时 ${m} 分`;
  if (h) return `${h} 小时`;
  return `${m} 分钟`;
}
