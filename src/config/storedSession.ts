import type { Session } from '@supabase/supabase-js';

export const readStoredSessionOrNull = (): Session | null => {
  try {
    const [key = ''] = Object.keys(localStorage).filter(isSessionKey);

    return JSON.parse(localStorage.getItem(key) ?? 'null') as Session | null;
  } catch {
    return null;
  }
};

export const hasStoredSession = (): boolean => {
  return null !== readStoredSessionOrNull();
};

const isSessionKey = (key: string): boolean => {
  return key.startsWith('sb-') && key.endsWith('-auth-token');
};
