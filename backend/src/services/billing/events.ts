/**
 * The parts of Stripe's objects that Tessaly reads. Real events and the events of
 * the local sandbox have this same shape and go through the same processing.
 */
export interface SubscriptionObject {
  id: string;
  customer: string | { id: string };
  status: string;
  cancel_at_period_end: boolean;
  cancel_at?: number | null;
  canceled_at: number | null;
  ended_at?: number | null;
  trial_end: number | null;
  metadata: Record<string, string>;
  items: { data: { current_period_start: number; current_period_end: number; quantity?: number; price: { id: string; unit_amount: number | null; recurring: { interval: string } | null; metadata: Record<string, string> } }[] };
}
export interface InvoiceObject {
  id?: string;
  number: string | null;
  customer: string | { id: string } | null;
  status: string | null;
  currency: string;
  amount_due: number;
  amount_paid: number;
  attempt_count: number;
  created: number;
  period_start: number;
  period_end: number;
  hosted_invoice_url?: string | null;
  invoice_pdf?: string | null;
  status_transitions: { paid_at: number | null };
  lines: { data: { description: string | null; period: { start: number; end: number } }[] };
  /** Only the sandbox fills this in. Stripe keeps the reason on the payment. */
  failure_reason?: string;
}
export interface BillingEvent {
  id: string;
  type: string;
  created: number;
  data: { object: unknown };
}
export const idOf = (value: string | { id: string } | null | undefined) => (typeof value === 'string' ? value : (value?.id ?? null));
