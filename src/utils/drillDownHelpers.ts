import { InquiryItem, HajiFinanceRecord, KafelaGroup } from '../types';

/**
 * Extracts and normalizes the Hajj Type ('hajj' | 'umrah') for an inquiry or finance record
 */
export const extractItemType = (
  item: InquiryItem | HajiFinanceRecord | Partial<InquiryItem> | Partial<HajiFinanceRecord>
): 'hajj' | 'umrah' => {
  if ('hajiType' in item && item.hajiType) {
    return item.hajiType === 'umrah' ? 'umrah' : 'hajj';
  }
  if ('registrationType' in item && item.registrationType === 'umrah') {
    return 'umrah';
  }
  const label = `${(item as any).serviceName || ''} ${(item as any).serviceId || ''} ${(item as any).packageName || ''}`.toLowerCase();
  if (/ওমরা|উমরা|umra|omra/i.test(label) || (item as any).serviceId === 'hajj-umrah') {
    return 'umrah';
  }
  if ((item as any).registrationRef && String((item as any).registrationRef).startsWith('UMD')) {
    return 'umrah';
  }
  return 'hajj';
};

/**
 * Normalizes year strings to consistent Bengali digits (e.g., '২০২৬')
 */
export const normalizeBengaliYear = (yearStr?: string): string => {
  if (!yearStr) return '২০২৬';
  if (/2027|২০২৭/.test(yearStr)) return '২০২৭';
  if (/2026|২০২৬/.test(yearStr)) return '২০২৬';
  if (/2025|২০২৫/.test(yearStr)) return '২০২৫';
  if (/2024|২০২৪/.test(yearStr)) return '২০২৪';
  const match = yearStr.match(/\d{4}/);
  if (match) {
    return match[0].replace(/\d/g, (d) => '০১২৩৪৫৬৭৮৯'[parseInt(d, 10)]);
  }
  return '২০২৬';
};

/**
 * Extracts the registration year from an inquiry or finance record
 */
export const extractItemYear = (
  item: InquiryItem | HajiFinanceRecord | Partial<InquiryItem> | Partial<HajiFinanceRecord>
): string => {
  const text = `${(item as any).date || ''} ${(item as any).yearSeason || ''} ${(item as any).createdAt || ''}`;
  return normalizeBengaliYear(text);
};

/**
 * Extracts the group name for an inquiry or finance record
 */
export const extractItemGroup = (
  item: InquiryItem | HajiFinanceRecord | Partial<InquiryItem> | Partial<HajiFinanceRecord>,
  allInquiries: InquiryItem[] = [],
  kafelaGroups: KafelaGroup[] = []
): string => {
  // 1. Direct selectedGroup field
  if ((item as any).selectedGroup && String((item as any).selectedGroup).trim()) {
    return String((item as any).selectedGroup).trim();
  }
  // 2. Direct groupName field
  if ((item as any).groupName && String((item as any).groupName).trim()) {
    return String((item as any).groupName).trim();
  }
  // 3. Link via inquiryId or registrationRef
  if ('inquiryId' in item && item.inquiryId) {
    const linked = allInquiries.find((inq) => inq.id === item.inquiryId);
    if (linked?.selectedGroup && linked.selectedGroup.trim()) {
      return linked.selectedGroup.trim();
    }
  }
  if ('registrationRef' in item && item.registrationRef) {
    const linked = allInquiries.find(
      (inq) => inq.registrationRef === item.registrationRef || inq.hajiUserId === item.registrationRef
    );
    if (linked?.selectedGroup && linked.selectedGroup.trim()) {
      return linked.selectedGroup.trim();
    }
  }

  // 4. Inspect text for known group names
  const fullText = `${(item as any).yearSeason || ''} ${(item as any).notes || ''} ${(item as any).packageName || ''}`;
  for (const group of kafelaGroups) {
    if (group.name && fullText.toLowerCase().includes(group.name.toLowerCase())) {
      return group.name;
    }
  }
  if (/Group-DECEMBER\s*2026|december\s*2026/i.test(fullText)) {
    return 'Group-DECEMBER 2026';
  }
  if (/Group-A\b/i.test(fullText)) return 'Group-A';
  if (/Group-B\b/i.test(fullText)) return 'Group-B';
  if (/Group-C\b/i.test(fullText)) return 'Group-C';

  return 'সাধারণ / আনঅ্যাসাইন্ড গ্রুপ';
};

const normalizeGroupKey = (value: string): string =>
  (value || '')
    .normalize('NFC')
    .replace(/[\u200B-\u200F\uFEFF]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();

/**
 * Strips year tokens and extra punctuation to match a renamed KafelaGroup
 * (e.g. "রমজান ও হজ ২০২৬" -> "রমজান ও হজ").
 */
const stripGroupYear = (value: string): string =>
  normalizeGroupKey(value)
    .replace(/\b(20\d{2}|19\d{2})\b/g, '')
    .replace(/[১৯২০][০-৯]{3}/g, '')
    .replace(/হজ্ব/g, 'হজ')
    .replace(/ওমরাহ্/g, 'ওমরাহ')
    .replace(/[-–—_/]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

/**
 * Maps an orphaned group label (from records created before a group rename)
 * to the single current KafelaGroup sharing the same non-year base name.
 */
export const resolveCurrentGroupName = (
  groupName: string,
  kafelaGroups: KafelaGroup[] = []
): string => {
  const clean = (groupName || '').replace(/[\u200B-\u200F\uFEFF]/g, '').trim();
  if (!clean || clean === 'সাধারণ / আনঅ্যাসাইন্ড গ্রুপ') return clean;
  const cleanLower = normalizeGroupKey(clean);
  const exact = kafelaGroups.find((g) => normalizeGroupKey(g.name || '') === cleanLower);
  if (exact) return exact.name.trim();

  const base = stripGroupYear(clean);
  if (!base) return clean;
  const candidates = kafelaGroups.filter(
    (g) => g.name?.trim() && stripGroupYear(g.name) === base
  );
  return candidates.length === 1 ? candidates[0].name.trim() : clean;
};

export interface YearGroupSummary {
  year: string;
  count: number;
  totalContract: number;
  totalDeposited: number;
  totalDue: number;
}

export interface KafelaGroupSummary {
  groupName: string;
  count: number;
  totalContract: number;
  totalDeposited: number;
  totalDue: number;
  leader?: string;
  maxCapacity?: number;
}
