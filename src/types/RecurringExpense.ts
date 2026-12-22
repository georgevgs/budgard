import { EmbeddedCategory } from '@/types/Category';

type RecurringExpenseFrequency =
  'weekly' | 'biweekly' | 'monthly' | 'quarterly' | 'yearly';

export type RecurringExpense = {
  id: string;
  user_id: string;
  amount: number;
  description: string;
  category_id?: string | null;
  frequency: RecurringExpenseFrequency;
  // Every N periods, so a passport is yearly with 10. Absent means 1.
  interval_count?: number;
  allocation_id?: string | null;
  payment_source_id?: string | null;
  start_date: string;
  end_date?: string | null;
  last_generated_date?: string;
  created_at: string;
  active: boolean;
  type?: 'expense' | 'income';
  detection_source?: 'manual' | 'suggested';
  merchant_pattern?: string | null;
  category?: EmbeddedCategory;
};
