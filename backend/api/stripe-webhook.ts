/**
 * @fileoverview POST /api/stripe-webhook — Handles Stripe webhook events.
 * Processes checkout.session.completed events to upgrade users to the Pro tier.
 */

import type { VercelRequest, VercelResponse } from '@vercel/node';
import { getStripe, getWebhookSecret } from '../lib/stripe';
import { getSupabase } from '../lib/supabase';
import type { ApiResponse } from '../../shared/types';

/** Disable body parsing so we can verify the raw webhook signature */
export const config = {
  api: {
    bodyParser: false,
  },
};

/**
 * Reads the raw request body as a Buffer for Stripe signature verification.
 */
async function readRawBody(req: VercelRequest): Promise<Buffer> {
  const chunks: Buffer[] = [];
  return new Promise((resolve, reject) => {
    req.on('data', (chunk: Buffer) => chunks.push(chunk));
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}

export default async function handler(
  req: VercelRequest,
  res: VercelResponse
): Promise<void> {
  if (req.method !== 'POST') {
    const response: ApiResponse<never> = { success: false, error: 'Method not allowed' };
    res.status(405).json(response);
    return;
  }

  try {
    const stripe = getStripe();
    const rawBody = await readRawBody(req);
    const signature = req.headers['stripe-signature'] as string;

    if (!signature) {
      const response: ApiResponse<never> = { success: false, error: 'Missing Stripe signature' };
      res.status(400).json(response);
      return;
    }

    // Verify webhook signature
    const event = stripe.webhooks.constructEvent(
      rawBody,
      signature,
      getWebhookSecret()
    );

    if (event.type === 'checkout.session.completed') {
      const session = event.data.object;
      const firebaseUid = session.metadata?.firebase_uid;

      if (firebaseUid) {
        const supabase = getSupabase();

        // Upgrade user to Pro tier
        await supabase
          .from('users')
          .update({
            tier: 'pro',
            updated_at: new Date().toISOString(),
          })
          .eq('firebase_uid', firebaseUid);
      }
    }

    if (event.type === 'customer.subscription.deleted') {
      // Downgrade user back to free tier when subscription is cancelled
      const subscription = event.data.object;
      const customerId = subscription.customer as string;

      const supabase = getSupabase();
      await supabase
        .from('users')
        .update({
          tier: 'free',
          updated_at: new Date().toISOString(),
        })
        .eq('stripe_customer_id', customerId);
    }

    const response: ApiResponse<{ received: boolean }> = {
      success: true,
      data: { received: true },
    };
    res.status(200).json(response);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Webhook processing failed';
    const response: ApiResponse<never> = { success: false, error: message };
    res.status(400).json(response);
  }
}
