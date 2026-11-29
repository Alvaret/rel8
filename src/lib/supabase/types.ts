export interface AuthClaims {
  sub: string;
  email?: string;
  phone?: string;
  role?: string;
  aud?: string;
  exp?: number;
  iat?: number;
  session_id?: string;
  is_anonymous?: boolean;
  user_metadata?: Record<string, unknown>;
  app_metadata?: Record<string, unknown>;
  [key: string]: unknown;
}

export interface Profile {
  id: string;
  email: string | null;
  full_name: string | null;
  avatar_url: string | null;
  created_at: string;
  updated_at: string;
}

export type IncomeType = 'one_time' | 'recurring';
export type IncomeRecurrence = 'monthly' | 'selected_months';

/** Plantilla de un ingreso puntual o periódico (F-018). */
export interface IncomeSource {
  id: string;
  user_id: string;
  name: string;
  amount_cents: number;
  currency: string;
  type: IncomeType;
  recurrence: IncomeRecurrence | null;
  start_period: string;
  end_period: string;
  selected_months: number[];
  created_at: string;
  updated_at: string;
}

/** Ocurrencia ("hijo") de un ingreso (F-018). */
export interface IncomeEntry {
  id: string;
  user_id: string;
  source_id: string;
  amount_cents: number;
  uses_template_amount: boolean;
  expected_date: string;
  period: string;
  received_at: string | null;
  created_at: string;
}
