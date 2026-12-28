import type { OrderPayment } from '../claude/junior-reply-shared';

import { ORDER_FORM_FIELDS, PAYMENT_CHOICE_TEXT, PAYMENT_FULL_TEXT, PAYMENT_ON_DELIVERY_TEXT } from './junior-manager.constants';

function paymentText(payment: OrderPayment | undefined): string {
  if (payment === 'full') return PAYMENT_FULL_TEXT;
  if (payment === 'on-delivery') return PAYMENT_ON_DELIVERY_TEXT;
  return PAYMENT_CHOICE_TEXT;
}

/** The shop's order form; it asks how she pays only while she has not said it. */
export function orderFormText(payment?: OrderPayment): string {
  return `${ORDER_FORM_FIELDS}\n\n${paymentText(payment)}`;
}
