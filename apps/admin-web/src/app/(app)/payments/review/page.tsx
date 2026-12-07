import type { PaymentReviewItemView } from '@fnb/contracts';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { ApiProblem, apiFetch } from '@/lib/api';
import { getAppConfig } from '@/lib/server-context';
import { ReviewQueue } from './review-queue';

export const metadata: Metadata = { title: 'Transfers to review' };

export default async function PaymentReviewPage() {
  const config = await getAppConfig();
  if (!config.permissions.includes('payment.confirm_manual_transfer')) notFound();
  let items: PaymentReviewItemView[];
  try {
    items = await apiFetch<PaymentReviewItemView[]>('/v1/payments/review');
  } catch (err) {
    if (err instanceof ApiProblem && err.status === 403) notFound();
    throw err;
  }
  return <ReviewQueue items={items} />;
}
