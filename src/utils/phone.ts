const BENGALI_DIGITS = '০১২৩৪৫৬৭৮৯';

export const toAsciiDigits = (value?: string): string =>
  String(value || '').replace(/[০-৯]/g, (digit) => String(BENGALI_DIGITS.indexOf(digit)));

export const normalizePhoneForDial = (value?: string): string =>
  toAsciiDigits(value).replace(/[^0-9+]/g, '');

export const toTelHref = (primary?: string, fallback?: string): string => {
  const digits = normalizePhoneForDial(primary) || normalizePhoneForDial(fallback);
  return digits ? `tel:${digits}` : 'tel:';
};

export const toWhatsAppDigits = (value?: string, fallback = '8801768232501'): string => {
  const digits = toAsciiDigits(value).replace(/[^0-9]/g, '');
  return digits || fallback;
};

export const normalizeWhatsAppDigits = (value?: string, fallback = '8801768232501'): string => {
  const raw = toWhatsAppDigits(value, fallback);
  if (raw.startsWith('01') && raw.length === 11) return `88${raw}`;
  return raw;
};

export const toCallHrefFromWhatsApp = (whatsappValue?: string, fallbackPhone?: string): string => {
  const waDigits = toAsciiDigits(whatsappValue).replace(/[^0-9]/g, '');
  if (waDigits.length >= 10) {
    const normalized = waDigits.startsWith('01') && waDigits.length === 11 ? `88${waDigits}` : waDigits;
    return `tel:+${normalized}`;
  }
  return toTelHref(fallbackPhone, '01768232501');
};

export const toWhatsAppDisplayPhone = (whatsappValue?: string, fallbackDisplay?: string): string => {
  const waDigits = toAsciiDigits(whatsappValue).replace(/[^0-9]/g, '');
  if (waDigits.startsWith('8801') && waDigits.length === 13) return waDigits.slice(2);
  if (waDigits.length >= 10) return `+${waDigits}`;
  return fallbackDisplay || '০১৭৬৮-২৩২৫০১';
};

