import type { Ionicons } from '@expo/vector-icons';

export const PAYMENT_METHODS = ['cash', 'card', 'ecocash', 'innbucks', 'omari', 'bank'] as const;
export type PaymentMethod = (typeof PAYMENT_METHODS)[number];

export type PaymentMethodInfo = {
  id: PaymentMethod;
  label: string;
  icon: keyof typeof Ionicons.glyphMap;
  kind: 'cash' | 'card' | 'mobile' | 'bank';
};

/** How people actually pay in Zimbabwe: notes, swipe, mobile money, transfer. */
export const PAYMENT_METHOD_INFO: Record<PaymentMethod, PaymentMethodInfo> = {
  cash: { id: 'cash', label: 'Cash', icon: 'cash-outline', kind: 'cash' },
  card: { id: 'card', label: 'Card', icon: 'card-outline', kind: 'card' },
  ecocash: { id: 'ecocash', label: 'EcoCash', icon: 'phone-portrait-outline', kind: 'mobile' },
  innbucks: { id: 'innbucks', label: 'InnBucks', icon: 'qr-code-outline', kind: 'mobile' },
  omari: { id: 'omari', label: "O'mari", icon: 'wallet-outline', kind: 'mobile' },
  bank: { id: 'bank', label: 'Bank', icon: 'business-outline', kind: 'bank' },
};

export function isPaymentMethod(v: unknown): v is PaymentMethod {
  return typeof v === 'string' && (PAYMENT_METHODS as readonly string[]).includes(v);
}

export function paymentMethodLabel(v: string | null | undefined): string {
  return isPaymentMethod(v) ? PAYMENT_METHOD_INFO[v].label : 'Other';
}
