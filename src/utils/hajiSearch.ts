export interface SearchableHajiFields {
  nameBn?: string;
  nameEn?: string;
  name?: string;
  hajiUserId?: string;
  registrationRef?: string;
  passportNo?: string;
  nidNo?: string;
  phone?: string;
}

/**
 * Smart Haji search:
 * - If query exactly matches an ID field (hajiUserId, registrationRef, passportNo, nidNo),
 *   return ONLY that exact ID match(es).
 * - Otherwise return ALL matching Hajis by name (BN/EN), ID substring, or phone.
 */
export function smartFilterHajis<T>(
  items: T[],
  rawQuery: string,
  extract: (item: T) => SearchableHajiFields
): { results: T[]; isExactIdMatch: boolean } {
  const q = rawQuery.trim().toLowerCase();
  if (!q) return { results: [], isExactIdMatch: false };

  const normalize = (v?: string) => (v || '').trim().toLowerCase();
  const compactQ = q.replace(/\s+/g, '');

  const exactMatches = items.filter((item) => {
    const f = extract(item);
    const idVals = [f.hajiUserId, f.registrationRef, f.passportNo, f.nidNo]
      .map(normalize)
      .filter(Boolean);
    return idVals.some((val) => val === q || val.replace(/\s+/g, '') === compactQ);
  });

  if (exactMatches.length > 0) {
    return { results: exactMatches, isExactIdMatch: true };
  }

  const partialMatches = items.filter((item) => {
    const f = extract(item);
    return (
      normalize(f.nameBn).includes(q) ||
      normalize(f.nameEn).includes(q) ||
      normalize(f.name).includes(q) ||
      normalize(f.hajiUserId).includes(q) ||
      normalize(f.registrationRef).includes(q) ||
      normalize(f.passportNo).includes(q) ||
      normalize(f.nidNo).includes(q) ||
      normalize(f.phone).includes(q)
    );
  });

  return { results: partialMatches, isExactIdMatch: false };
}
