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

export type ExpenseCategory = 'planned' | 'financing';
export type ExpenseType = 'one_time' | 'recurring';
export type ExpenseRecurrence = 'monthly' | 'selected_months';

export interface ExpenseSubcategory {
  id: string;
  user_id: string;
  name: string;
  name_normalized: string;
  created_at: string;
}

export interface ExpenseSource {
  id: string;
  user_id: string;
  name: string;
  category: ExpenseCategory;
  subcategory_id: string;
  amount_cents: number;
  currency: string;
  type: ExpenseType;
  recurrence: ExpenseRecurrence | null;
  start_period: string;
  end_period: string;
  selected_months: number[];
  created_at: string;
  updated_at: string;
}

export interface ExpenseEntry {
  id: string;
  user_id: string;
  source_id: string;
  amount_cents: number;
  uses_template_amount: boolean;
  expected_date: string;
  period: string;
  paid_at: string | null;
  created_at: string;
}

export interface SavingsProject {
  id: string;
  user_id: string;
  name: string;
  target_cents: number;
  initial_amount_cents: number;
  monthly_contribution_cents: number;
  currency: string;
  target_date: string | null;
  archived_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface SavingsContribution {
  id: string;
  user_id: string;
  project_id: string;
  amount_cents: number;
  contribution_date: string;
  period: string;
  note: string | null;
  created_at: string;
}
