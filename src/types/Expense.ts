import { EmbeddedCategory } from '@/types/Category.ts';
import { EmbeddedTag } from '@/types/Tag.ts';

// Only Expense.type consumes this; nothing imports it.
type TransactionType = 'expense' | 'income';

export type Expense = {
  id: string;
  amount: number;
  description: string;
  date: string;
  category_id?: string | null;
  recurring_expense_id?: string | null;
  tag_id?: string | null;
  user_id: string;
  merchant_name?: string | null;
  review_status?: 'pending' | 'reviewed';
  review_reason?: 'import' | null;
  reviewed_at?: string | null;
  receipt_path?: string | null;
  created_at: string;
  // Free text, distinct from `description` — the description is the row's
  // label and has to stay scannable in a list; a note is a sentence.
  note?: string | null;
  // Money that moved but is not spending: a transfer between your own
  // accounts, a cost someone paid back. Still shown in Activity, because it
  // happened, but skipped by every total.
  is_excluded?: boolean;
  // Multi-currency: set when expense was logged in a foreign currency
  original_amount?: number | null;
  original_currency?: string | null;
  exchange_rate?: number | null;
  // Discriminator: 'expense' (outflow) or 'income' (inflow). DB default is
  // 'expense'.
  type?: TransactionType;
  // For a refund row, the expense it reverses. Null on ordinary rows. Lets
  // the refund dialog cap against what is still refundable rather than
  // against the original amount every time.
  refunded_expense_id?: string | null;
  // The plan allocation this row draws from. Null falls back to its schedule,
  // then to its category, see resolveAllocationIdOrNull.
  allocation_id?: string | null;
  payment_source_id?: string | null;
  // Set once the user says a scheduled income arrived.
  confirmed_at?: string | null;
  category?: EmbeddedCategory | null;
  // Primary tag (the free tier's single tag). Additional tags — Pro only —
  // arrive flattened from the expense_tags join table.
  tag?: EmbeddedTag;
  extra_tags?: EmbeddedTag[];
};
