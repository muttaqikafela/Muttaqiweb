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
