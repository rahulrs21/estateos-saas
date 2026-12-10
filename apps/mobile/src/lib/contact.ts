import { normalizePhone } from "@estateos/shared/leads";

/**
 * Links for the quick actions on a lead. They open the phone's own dialer, WhatsApp or mail app;
 * nothing is sent from EstateOS. Null when the value cannot make a working link.
 */

export function callUrl(phone: string | null | undefined) {
  const dialable = phone?.replace(/[^\d+]/g, "") ?? "";
  return /\d{3,}/.test(dialable) ? `tel:${dialable}` : null;
}

/** wa.me needs the full international number, so local numbers with no known country get no link. */
export function whatsAppUrl(phone: string | null | undefined) {
  const international = normalizePhone(phone).normalizedPhone;
  return international ? `https://wa.me/${international.slice(1)}` : null;
}

export function emailUrl(email: string | null | undefined) {
  const address = email?.trim() ?? "";
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(address) ? `mailto:${address}` : null;
}
