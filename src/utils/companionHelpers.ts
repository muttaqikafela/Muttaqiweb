import type { InquiryItem } from '../types';

export interface LinkedCompanionItem {
  id: string;
  hajiUserId: string;
  name: string;
  phone?: string;
  group?: string;
}

/**
 * Resolves all companions linked to `target` from BOTH directions:
 * - Forward links stored on `target.linkedCompanions` and `target.linkedCompanionIds`
 * - Reverse links stored on any other inquiry whose `linkedCompanionIds` or `linkedCompanions` includes `target.id`
 *
 * Also hydrates latest display metadata (name, hajiUserId, phone, group) from `allInquiries`
 * so a stale/partial record on one side never hides linked companions from a Haji profile.
 */
export function resolveEffectiveLinkedCompanions(
  target: InquiryItem | null | undefined,
  allInquiries: InquiryItem[]
): LinkedCompanionItem[] {
  if (!target || !target.id) return [];

  const list = Array.isArray(allInquiries) ? allInquiries : [];
  const byId = new Map<string, InquiryItem>();
  list.forEach((inq) => {
    if (inq && inq.id) byId.set(inq.id, inq);
  });

  const liveTarget = byId.get(target.id);
  const resolvedMap = new Map<string, LinkedCompanionItem>();

  const addOrHydrate = (
    compId: string,
    fallback?: Partial<LinkedCompanionItem>
  ) => {
    if (!compId || compId === target.id) return;
    const match = byId.get(compId);
    if (match) {
      resolvedMap.set(compId, {
        id: match.id,
        hajiUserId:
          match.hajiUserId ||
          match.registrationRef ||
          fallback?.hajiUserId ||
          match.phone ||
          match.id,
        name: match.nameBn || match.name || fallback?.name || 'হাজী সঙ্গী',
        phone: match.phone || fallback?.phone,
        group: match.selectedGroup || fallback?.group
      });
      return;
    }

    if (!resolvedMap.has(compId) && fallback && (fallback.name || fallback.hajiUserId)) {
      resolvedMap.set(compId, {
        id: compId,
        hajiUserId: fallback.hajiUserId || compId,
        name: fallback.name || 'হাজী সঙ্গী',
        phone: fallback.phone,
        group: fallback.group
      });
    }
  };

  // 1. Forward links from target (and liveTarget if different)
  const forwardSources: InquiryItem[] = liveTarget && liveTarget !== target
    ? [target, liveTarget]
    : [target];

  forwardSources.forEach((src) => {
    const compArr = Array.isArray(src.linkedCompanions) ? src.linkedCompanions : [];
    compArr.forEach((c) => {
      if (c && c.id) addOrHydrate(c.id, c);
    });
    const idArr = Array.isArray(src.linkedCompanionIds) ? src.linkedCompanionIds : [];
    idArr.forEach((cid) => {
      if (cid) addOrHydrate(cid);
    });
  });

  // 2. Reverse links: any other inquiry pointing to target.id
  list.forEach((other) => {
    if (!other || !other.id || other.id === target.id) return;
    const otherIds = Array.isArray(other.linkedCompanionIds) ? other.linkedCompanionIds : [];
    const otherComps = Array.isArray(other.linkedCompanions) ? other.linkedCompanions : [];
    const pointsToTarget =
      otherIds.includes(target.id) || otherComps.some((c) => c && c.id === target.id);
    if (pointsToTarget) {
      addOrHydrate(other.id);
    }
  });

  return Array.from(resolvedMap.values());
}

export function resolveEffectiveLinkedCompanionIds(
  target: InquiryItem | null | undefined,
  allInquiries: InquiryItem[]
): string[] {
  return resolveEffectiveLinkedCompanions(target, allInquiries).map((c) => c.id);
}
