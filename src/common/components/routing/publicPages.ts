import { lazyWithRetry } from '@/constants/lazyWithRetry';

export const LandingPage = lazyWithRetry(
  () => import('@/pages/landing/LandingPage'),
);
export const PrivacyPage = lazyWithRetry(
  () => import('@/pages/legal/PrivacyPage'),
);
export const TermsPage = lazyWithRetry(() => import('@/pages/legal/TermsPage'));
export const ContactPage = lazyWithRetry(
  () => import('@/pages/legal/ContactPage'),
);
