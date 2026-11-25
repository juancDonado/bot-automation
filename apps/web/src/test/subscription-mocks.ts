/** Subscription data as the API returns it. */
export const PRO_PLAN = {
  id: 'plan_pro',
  name: 'Pro',
  monthlyPrice: '49.90',
  currency: 'USD',
  description: 'Plan pro',
  isActive: true,
};
export const BASIC_PLAN = { ...PRO_PLAN, id: 'plan_basic', name: 'Básico', monthlyPrice: '19.00' };

export function summary(
  status: string,
  expiresAt = '2026-12-31T00:00:00.000Z',
  suspendsAt = '2027-01-10T00:00:00.000Z',
) {
  return { planName: 'Pro', expiresAt, status, suspendsAt };
}

export const ADMIN_VIEW = {
  id: 'tenant_1',
  name: 'Casa Nébula',
  isActive: true,
  aiSystemPrompt: 'Eres el asistente de Casa Nébula.',
  handoffWebhookUrl: null,
  handoffWebhookSecretMasked: null,
  channels: ['WHATSAPP'],
  subscription: null,
};

export function subscriptionDetails(expiresAt: string, status = 'ACTIVE') {
  return {
    planId: 'plan_pro',
    planName: 'Pro',
    startsAt: '2026-10-01T00:00:00.000Z',
    expiresAt,
    notes: '',
    subscription: summary(status, expiresAt),
  };
}

export const PAYMENT = {
  id: 'pay_1',
  tenantId: 'tenant_1',
  amount: '49.90',
  currency: 'USD',
  paidAt: '2026-11-01T00:00:00.000Z',
  periodFrom: '2026-11-01T00:00:00.000Z',
  periodTo: '2026-12-01T00:00:00.000Z',
  note: 'Transferencia',
  recordedByUserId: 'user_admin',
  createdAt: '2026-11-01T10:00:00.000Z',
};
