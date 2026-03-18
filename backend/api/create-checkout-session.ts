/**
 * @fileoverview POST /api/create-checkout-session — Creates a Stripe Checkout session
 * for upgrading to the Pro tier at £4.99/month.
 */

import type { VercelRequest, VercelResponse } from '@vercel/node';
import { verifyToken } from '../lib/firebase-admin';
import { getStripe, getStripePriceId } from '../lib/stripe';
import { getSupabase } from '../lib/supabase';
import type { ApiResponse, CheckoutSessionResponse } from '../../shared/types';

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
    // Verify Firebase JWT
    const authHeader = req.headers.authorization;
    if (!authHeader?.startsWith('Bearer ')) {
      const response: ApiResponse<never> = { success: false, error: 'Missing or invalid Authorization header' };
      res.status(401).json(response);
      return;
    }

    const token = authHeader.slice(7);
    const { uid, email } = await verifyToken(token);

    const stripe = getStripe();
    const supabase = getSupabase();

    // Check if user already has a Stripe customer ID
    const { data: userRow } = await supabase
      .from('users')
      .select('stripe_customer_id, tier')
      .eq('firebase_uid', uid)
      .single();

    if (userRow?.tier === 'pro') {
      const response: ApiResponse<never> = { success: false, error: 'User is already on the Pro tier' };
      res.status(400).json(response);
      return;
    }

    let customerId = userRow?.stripe_customer_id as string | undefined;

    // Create Stripe customer if needed
    if (!customerId) {
      const customer = await stripe.customers.create({
        email,
        metadata: { firebase_uid: uid },
      });
      customerId = customer.id;

      await supabase
        .from('users')
        .update({ stripe_customer_id: customerId })
        .eq('firebase_uid', uid);
    }

    // Create checkout session
    const session = await stripe.checkout.sessions.create({
      customer: customerId,
      mode: 'subscription',
      payment_method_types: ['card'],
      line_items: [
        {
          price: getStripePriceId(),
          quantity: 1,
        },
      ],
      success_url: `${process.env.BACKEND_URL ?? 'http://localhost:3000'}/api/checkout-success?session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${process.env.BACKEND_URL ?? 'http://localhost:3000'}/api/checkout-cancel`,
      metadata: {
        firebase_uid: uid,
      },
    });

    if (!session.url) {
      const response: ApiResponse<never> = { success: false, error: 'Failed to create checkout session' };
      res.status(500).json(response);
      return;
    }

    const result: CheckoutSessionResponse = { sessionUrl: session.url };
    const response: ApiResponse<CheckoutSessionResponse> = { success: true, data: result };
    res.status(200).json(response);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Internal server error';
    const response: ApiResponse<never> = { success: false, error: message };
    res.status(500).json(response);
  }
}
