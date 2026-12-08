import { createHmac, timingSafeEqual } from 'node:crypto';
import { WALLET_CURRENCY } from '../constants/academicRules.js';
import { AppError, BadRequestError } from '../utils/errors.js';

const api = 'https://api.stripe.com/v1/checkout/sessions';
const sessionId = /^cs_test_[a-z\d]+$/i;
const currency = WALLET_CURRENCY.toLowerCase();

function settings() {
  const { STRIPE_TEST_SECRET_KEY: key, STRIPE_TEST_WEBHOOK_SECRET: webhook, CLIENT_URL: client } = process.env;
  try {
    const origin = new URL(client);
    const secure = origin.protocol === 'https:' || (origin.protocol === 'http:' && ['localhost', '127.0.0.1', '[::1]'].includes(origin.hostname));
    if (secure && !origin.username && !origin.password && /^(sk|rk)_test_\S+$/.test(key ?? '')
      && /^whsec_\S+$/.test(webhook ?? '')) return { key, webhook, origin: origin.origin };
  } catch { /* Invalid configuration leaves sandbox checkout unavailable. */ }
  return null;
}

export const sandboxAvailable = () => Boolean(settings());

function requireSettings() {
  const config = settings();
  if (!config) throw new AppError('Sandbox checkout is not configured. Contact the system administrator.', 503);
  return config;
}

async function stripeRequest(config, suffix, body, key) {
  try {
    const response = await fetch(api + suffix, {
      method: body ? 'POST' : 'GET',
      headers: { Authorization: `Bearer ${config.key}`, 'Stripe-Version': '2025-04-30.basil',
        ...(key ? { 'Idempotency-Key': key } : {}) },
      body, signal: AbortSignal.timeout(10000), redirect: 'error',
    });
    if (response.ok) return await response.json();
  } catch { /* Provider responses can contain payment data; do not log them. */ }
  throw new AppError('Sandbox checkout could not be reached or verified. Check the payment status before continuing.', 502);
}

export async function createSandboxCheckout(payment) {
  const config = requireSettings();
  const back = `${config.origin}/#extraHours/${payment.request}`;
  const params = new URLSearchParams({
    mode: 'payment', success_url: back, cancel_url: back,
    'payment_method_types[0]': 'card', client_reference_id: String(payment._id),
    'metadata[extra_hours_request]': String(payment.request),
    'adaptive_pricing[enabled]': 'false',
    'line_items[0][price_data][currency]': currency,
    'line_items[0][price_data][product_data][name]': 'Approved extra credit hours',
    'line_items[0][price_data][unit_amount]': String(payment.amount),
    'line_items[0][quantity]': '1',
  });
  return stripeRequest(config, '', params, `extra-hours-${payment._id}`);
}

export async function getSandboxCheckout(id) {
  if (!sessionId.test(id ?? '')) throw new BadRequestError('Invalid sandbox checkout reference.');
  const expand = new URLSearchParams({ 'expand[]': 'payment_intent' });
  const checkout = await stripeRequest(requireSettings(), `/${id}?${expand}`);
  if (checkout?.id !== id) throw new AppError('The sandbox checkout reference could not be verified.', 502);
  return checkout;
}

export async function expireSandboxCheckout(id) {
  if (!sessionId.test(id ?? '')) throw new BadRequestError('Invalid sandbox checkout reference.');
  return stripeRequest(requireSettings(), `/${id}/expire`, new URLSearchParams({ 'expand[]': 'payment_intent' }));
}

export function sandboxPaymentInFlight(checkout) {
  const intent = checkout.payment_intent;
  return checkout.payment_status !== 'unpaid' || typeof intent === 'string'
    || intent?.amount_received > 0 || ['processing', 'requires_capture', 'succeeded'].includes(intent?.status);
}

export function sandboxAttemptStatus(checkout, hadDecline = false) {
  if (checkout.status === 'complete' && checkout.payment_status === 'paid') return 'succeeded';
  if (sandboxPaymentInFlight(checkout)) return 'pending';
  if (checkout.status === 'expired') return hadDecline || checkout.payment_intent?.last_payment_error ? 'failed' : 'cancelled';
  if (checkout.status === 'complete' && checkout.payment_intent?.status === 'canceled') return 'failed';
  return 'pending';
}

export function checkSandboxCheckout(checkout, payment) {
  if (!sessionId.test(checkout?.id ?? '') || checkout.livemode !== false || checkout.mode !== 'payment'
    || checkout.client_reference_id !== String(payment._id)
    || checkout.metadata?.extra_hours_request !== String(payment.request)
    || (payment.reference && payment.reference !== checkout.id)
    || checkout.currency !== currency || checkout.amount_total !== payment.amount) {
    throw new AppError('The sandbox checkout does not match the approved payment. Contact support.', 502);
  }
}

export function checkoutLink(checkout) {
  try {
    const url = new URL(checkout.url);
    if (url.origin === 'https://checkout.stripe.com' && !url.username && !url.password
      && /^\/[cg]\/pay\//.test(url.pathname) && url.pathname.endsWith(checkout.id)) return url.href;
  } catch { /* An invalid link cannot be returned to the browser. */ }
  throw new AppError('The sandbox checkout link could not be verified.', 502);
}

export function verifySandboxEvent(raw, signature) {
  const { webhook } = requireSettings();
  const parts = String(signature ?? '').split(',');
  const timestamp = parts.find((part) => part.startsWith('t='))?.slice(2);
  if (!Buffer.isBuffer(raw) || !/^\d+$/.test(timestamp ?? '')
    || Math.abs(Date.now() / 1000 - Number(timestamp)) > 300) throw new BadRequestError('Invalid sandbox webhook signature.');
  const expected = createHmac('sha256', webhook).update(`${timestamp}.`).update(raw).digest();
  const valid = parts.some((part) => /^v1=[\da-f]{64}$/i.test(part)
    && timingSafeEqual(expected, Buffer.from(part.slice(3), 'hex')));
  if (!valid) throw new BadRequestError('Invalid sandbox webhook signature.');
  try { return JSON.parse(raw.toString('utf8')); }
  catch { throw new BadRequestError('Invalid sandbox webhook payload.'); }
}
