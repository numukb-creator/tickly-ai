/**
 * @fileoverview Stripe client initialization for payment processing.
 * Handles Pro tier subscriptions at £4.99/month.
 */

import Stripe from 'stripe';

let stripeInstance: Stripe | null = null;

/**
 * Returns a singleton Stripe client instance.
 */
export function getStripe(): Stripe {
  if (stripeInstance) return stripeInstance;

  const secretKey = process.env.STRIPE_SECRET_KEY;
  if (!secretKey) {
    throw new Error('Missing STRIPE_SECRET_KEY environment variable');
  }

  stripeInstance = new Stripe(secretKey, {
    apiVersion: '2025-02-24.acacia',
    typescript: true,
  });

  return stripeInstance;
}

/**
 * Returns the Stripe price ID for the Pro tier subscription.
 */
export function getStripePriceId(): string {
  const priceId = process.env.STRIPE_PRICE_ID;
  if (!priceId) {
    throw new Error('Missing STRIPE_PRICE_ID environment variable');
  }
  return priceId;
}

/**
 * Returns the Stripe webhook secret for verifying webhook signatures.
 */
export function getWebhookSecret(): string {
  const secret = process.env.STRIPE_WEBHOOK_SECRET;
  if (!secret) {
    throw new Error('Missing STRIPE_WEBHOOK_SECRET environment variable');
  }
  return secret;
}
