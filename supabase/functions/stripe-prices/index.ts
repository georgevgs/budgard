// Public, read-only endpoint returning the live Pro plan prices straight from
// Stripe, so what the UI displays can never drift from what checkout charges.
// The client falls back to compiled-in prices when this endpoint is
// unreachable. No auth: prices are public information and the landing page
// shows them to signed-out visitors. Must be verify_jwt = false in
// config.toml.

import { corsHeadersFor, jsonResponder } from '../_shared/cors.ts';

const STRIPE_PRICE_URL = 'https://api.stripe.com/v1/prices';

// Same version the stripe-checkout function charges with.
const STRIPE_API_VERSION = '2025-03-31.basil';

// Prices change rarely; hold them in the isolate between requests so bursts
// of traffic do not fan out to the Stripe API.
const CACHE_TTL_MS = 10 * 60 * 1000;

type PlanPrice = {
  priceId: string;
  amount: number;
  currency: string;
  interval: string;
};

type PlansResponse = {
  monthly: PlanPrice;
  yearly: PlanPrice;
};

let cachedPlans: PlansResponse | null = null;
let cachedAt = 0;

Deno.serve(async (req) => {
  // Let browsers reuse the answer for an hour; the client additionally keeps a
  // longer-lived localStorage copy with its own fallback.
  const jsonResponse = jsonResponder(req, {
    'Cache-Control': 'public, max-age=3600',
  });
  const errorResponse = jsonResponder(req, { 'Cache-Control': 'no-store' });

  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeadersFor(req) });
  }

  if ('GET' === req.method) {
    return servePlans(jsonResponse, errorResponse);
  } else {
    return errorResponse({ error: 'Method not allowed' }, 405);
  }
});

// --- Helpers ---

type Responder = (body: Record<string, unknown>, status: number) => Response;

const servePlans = async (
  jsonResponse: Responder,
  errorResponse: Responder,
): Promise<Response> => {
  try {
    const now = Date.now();
    if (cachedPlans && now - cachedAt < CACHE_TTL_MS) {
      return jsonResponse(cachedPlans, 200);
    } else {
      return await loadPlans(now, jsonResponse, errorResponse);
    }
  } catch (error) {
    console.error('stripe-prices error:', error);

    return errorResponse({ error: 'Internal server error' }, 500);
  }
};

const loadPlans = async (
  now: number,
  jsonResponse: Responder,
  errorResponse: Responder,
): Promise<Response> => {
  const secretKey = Deno.env.get('STRIPE_SECRET_KEY');
  const monthlyId = Deno.env.get('STRIPE_PRICE_MONTHLY');
  const yearlyId = Deno.env.get('STRIPE_PRICE_YEARLY');
  if (isFilled(secretKey) && isFilled(monthlyId) && isFilled(yearlyId)) {
    return fetchPlans(now, monthlyId, yearlyId, secretKey, {
      jsonResponse,
      errorResponse,
    });
  } else {
    console.error('stripe-prices: missing Stripe env configuration');

    return errorResponse({ error: 'Server misconfigured' }, 500);
  }
};

const isFilled = (value: string | undefined): value is string => {
  return undefined !== value && '' !== value;
};

const fetchPlans = async (
  now: number,
  monthlyId: string,
  yearlyId: string,
  secretKey: string,
  responders: { jsonResponse: Responder; errorResponse: Responder },
): Promise<Response> => {
  const [monthly, yearly] = await Promise.all([
    fetchPrice(monthlyId, secretKey),
    fetchPrice(yearlyId, secretKey),
  ]);
  if (null === monthly || null === yearly) {
    return responders.errorResponse({ error: 'Failed to load prices' }, 502);
  } else {
    cachedPlans = { monthly, yearly };
    cachedAt = now;

    return responders.jsonResponse(cachedPlans, 200);
  }
};

const fetchPrice = async (
  priceId: string,
  secretKey: string,
): Promise<PlanPrice | null> => {
  const response = await fetch(`${STRIPE_PRICE_URL}/${priceId}`, {
    headers: {
      Authorization: `Bearer ${secretKey}`,
      'Stripe-Version': STRIPE_API_VERSION,
    },
  });

  if (!response.ok) {
    const errorBody = await response.text();
    console.error(
      `stripe-prices: Stripe returned ${response.status} for ${priceId}: ${errorBody}`,
    );

    return null;
  }

  const price = await response.json();
  if (typeof price?.unit_amount !== 'number' || !price?.currency) {
    console.error(`stripe-prices: unexpected price payload for ${priceId}`);

    return null;
  }

  return {
    priceId,
    amount: price.unit_amount,
    currency: String(price.currency).toUpperCase(),
    interval: price.recurring?.interval ?? 'month',
  };
};
