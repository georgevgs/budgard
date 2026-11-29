import { supabase } from '@/config/supabase';
import { done, maybeRow, row } from '@/common/api/supabaseCrud';
import type {
  Budget,
  NotificationPreferences,
  NotificationSettings,
} from '@/types/Budget';

export type PushSubscriptionPayload = {
  userId: string;
  endpoint: string;
  p256dh: string;
  auth: string;
};

// Supabase queries for settings, at the feature root so an audit of what
// this feature reads and writes is one file.
export const settingsApi = {
  async updateDefaultCurrency(currency: string, ownerId: string) {
    return row<Budget>(
      supabase
        .from('user_budgets')
        .upsert(
          { user_id: ownerId, default_currency: currency },
          { onConflict: 'user_id' },
        )
        .select(
          'id, user_id, monthly_amount, default_savings_pct, default_currency, created_at, updated_at',
        )
        .maybeSingle(),
    );
  },

  async updateDefaultSavingsPct(pct: number | null, ownerId: string) {
    return row<Budget>(
      supabase
        .from('user_budgets')
        .upsert(
          { user_id: ownerId, default_savings_pct: pct },
          { onConflict: 'user_id' },
        )
        .select(
          'id, user_id, monthly_amount, default_savings_pct, default_currency, created_at, updated_at',
        )
        .maybeSingle(),
    );
  },

  async updateDailyReminderHour(hour: number | null) {
    // Read the user id from the local session — no network round trip.
    const {
      data: { session },
    } = await supabase.auth.getSession();
    if (!session) {
      throw new Error('Not authenticated');
    }

    return row<NotificationSettings>(
      supabase
        .from('user_notification_settings')
        .upsert(
          { user_id: session.user.id, daily_reminder_hour: hour },
          { onConflict: 'user_id' },
        )
        .select()
        .maybeSingle(),
    );
  },

  async updateNotificationPreferences(prefs: NotificationPreferences) {
    // Read the user id from the local session — no network round trip.
    const {
      data: { session },
    } = await supabase.auth.getSession();
    if (!session) {
      throw new Error('Not authenticated');
    }

    return row<NotificationSettings>(
      supabase
        .from('user_notification_settings')
        .upsert(
          { user_id: session.user.id, notification_preferences: prefs },
          { onConflict: 'user_id' },
        )
        .select()
        .maybeSingle(),
    );
  },

  async getNotificationSettings(signal?: AbortSignal) {
    let query = supabase.from('user_notification_settings').select('*');
    if (signal) {
      query = query.abortSignal(signal);
    }

    return maybeRow<NotificationSettings>(query.maybeSingle());
  },

  async savePushSubscription({
    userId,
    endpoint,
    p256dh,
    auth,
  }: PushSubscriptionPayload): Promise<void> {
    await done(
      supabase.from('push_subscriptions').upsert(
        {
          user_id: userId,
          endpoint,
          p256dh,
          auth,
        },
        { onConflict: 'endpoint' },
      ),
    );
  },

  async deleteAccount(): Promise<void> {
    const {
      data: { session },
    } = await supabase.auth.getSession();

    if (null === session || '' === session.access_token) {
      throw new Error('Not authenticated');
    }

    const response = await fetch(
      `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/delete-account`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${session.access_token}`,
          'Content-Type': 'application/json',
        },
      },
    );

    if (false === response.ok) {
      const body: unknown = await response.json().catch(() => null);
      throw new Error(readErrorMessage(body));
    }
  },
};

const readErrorMessage = (body: unknown): string => {
  if (isErrorBody(body)) {
    return body.error;
  } else {
    return 'Failed to delete account';
  }
};

const isErrorBody = (body: unknown): body is { error: string } =>
  'object' === typeof body &&
  null !== body &&
  'error' in body &&
  'string' === typeof body.error &&
  '' !== body.error;
