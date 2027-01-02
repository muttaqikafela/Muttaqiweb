import { PageId } from '../types';

export type AdminTabId =
  | 'dashboard'
  | 'haji-list'
  | 'approvals'
  | 'finance'
  | 'haji-registrations'
  | 'notices'
  | 'recycle-bin'
  | 'sub-admins'
  | 'pricing'
  | 'general'
  | 'prayers'
  | 'services'
  | 'gallery'
  | 'team'
  | 'stats'
  | 'inquiries'
  | 'reviews';

export const ADMIN_TABS: readonly AdminTabId[] = [
  'dashboard',
  'haji-list',
  'approvals',
  'finance',
  'haji-registrations',
  'notices',
  'recycle-bin',
  'sub-admins',
  'pricing',
  'general',
  'prayers',
  'services',
  'gallery',
  'team',
  'stats',
  'inquiries',
  'reviews'
] as const;

export const PUBLIC_PAGES: readonly PageId[] = [
  'home',
  'services',
  'about',
  'gallery',
  'contact',
  'admin'
] as const;

export const FINANCE_SUB_TABS = [
  'overview',
  'hajj',
  'umrah',
  'other-income',
  'pilgrim-expenses',
  'other-expense'
] as const;

export const PRICING_SUB_TABS = ['package', 'room', 'airfare', 'incidental', 'group'] as const;

export const RECYCLE_SUB_TABS = ['recycle', 'edit-logs'] as const;

export const HAJI_REG_SUB_TABS = ['hajj', 'umrah', 'primary'] as const;

export const DEV_SUB_TABS = ['credit', 'ads', 'global', 'source', 'password'] as const;

export const PENDING_ADMIN_ROUTE_KEY = 'muttaqi_pending_admin_route';
export const ROUTE_CHANGE_EVENT = 'muttaqi_route_change';

export interface ParsedAppRoute {
  page: PageId;
  /** For `#login` direct modal route */
  isLoginRoute: boolean;
  /** For `#profile` direct Haji profile modal route */
  isHajiProfileRoute: boolean;
  /** Admin main tab (only meaningful when page === 'admin') */
  adminTab: AdminTabId | null;
  /** Optional sub-tab segment from `#admin/<tab>/<subTab>` */
  subTab: string | null;
  /** Optional active modal identifier from `?modal=<name>` */
  modal: string | null;
  /** Optional modal record id from `?id=<id>` */
  modalId: string | null;
  /** Full parsed query params inside hash */
  params: Record<string, string>;
  /** Raw normalized hash (without leading `#`) */
  rawHash: string;
}

export const isAdminTabId = (value: string | null | undefined): value is AdminTabId => {
  if (!value) return false;
  return (ADMIN_TABS as readonly string[]).includes(value);
};

export const parseAppHash = (hashInput?: string): ParsedAppRoute => {
  const raw = (hashInput ?? (typeof window !== 'undefined' ? window.location.hash : ''))
    .replace(/^#/, '')
    .replace(/^\/+/, '')
    .trim();

  const [pathPartRaw, queryPartRaw = ''] = raw.split('?');
  const pathPart = (pathPartRaw || '').replace(/\/+$/, '');
  const segments = pathPart
    .split('/')
    .map((s) => decodeURIComponent(s).trim())
    .filter(Boolean);

  const searchParams = new URLSearchParams(queryPartRaw);
  const params: Record<string, string> = {};
  searchParams.forEach((value, key) => {
    params[key] = value;
  });

  const first = (segments[0] || '').toLowerCase();
  const modal = params.modal ? params.modal.trim().toLowerCase() : null;
  const modalId = params.id ? params.id.trim() : null;

  if (first === 'login') {
    return {
      page: 'home',
      isLoginRoute: true,
      isHajiProfileRoute: false,
      adminTab: null,
      subTab: segments[1]?.toLowerCase() || null,
      modal,
      modalId,
      params,
      rawHash: raw
    };
  }

  if (first === 'profile') {
    return {
      page: 'home',
      isLoginRoute: false,
      isHajiProfileRoute: true,
      adminTab: null,
      subTab: segments[1]?.toLowerCase() || null,
      modal,
      modalId,
      params,
      rawHash: raw
    };
  }

  if (first === 'admin') {
    const seg1 = (segments[1] || '').toLowerCase();
    const seg2 = (segments[2] || '').toLowerCase();
    const adminTab: AdminTabId | null = isAdminTabId(seg1) ? seg1 : null;
    const subTab = seg2 || params.view?.toLowerCase() || null;

    return {
      page: 'admin',
      isLoginRoute: false,
      isHajiProfileRoute: false,
      adminTab,
      subTab,
      modal,
      modalId,
      params,
      rawHash: raw
    };
  }

  if ((PUBLIC_PAGES as readonly string[]).includes(first)) {
    return {
      page: first as PageId,
      isLoginRoute: false,
      isHajiProfileRoute: false,
      adminTab: null,
      subTab: null,
      modal,
      modalId,
      params,
      rawHash: raw
    };
  }

  return {
    page: 'home',
    isLoginRoute: false,
    isHajiProfileRoute: false,
    adminTab: null,
    subTab: null,
    modal,
    modalId,
    params,
    rawHash: raw
  };
};

export const buildAdminHash = (opts: {
  tab: AdminTabId;
  subTab?: string | null;
  modal?: string | null;
  modalId?: string | null;
  extraParams?: Record<string, string | null | undefined>;
}): string => {
  const path = ['admin', opts.tab, opts.subTab ? encodeURIComponent(opts.subTab) : null]
    .filter(Boolean)
    .join('/');

  const sp = new URLSearchParams();
  if (opts.modal) sp.set('modal', opts.modal);
  if (opts.modal && opts.modalId !== undefined && opts.modalId !== null && opts.modalId !== '') {
    sp.set('id', opts.modalId);
  }
  if (opts.extraParams) {
    Object.entries(opts.extraParams).forEach(([key, val]) => {
      if (val !== undefined && val !== null && val !== '') {
        sp.set(key, val);
      }
    });
  }
  const qs = sp.toString();
  return qs ? `#${path}?${qs}` : `#${path}`;
};

export const navigateToHash = (nextHash: string, mode: 'push' | 'replace' = 'push') => {
  if (typeof window === 'undefined') return;
  const normalized = nextHash.startsWith('#') ? nextHash : `#${nextHash}`;
  if (window.location.hash === normalized) return;

  try {
    if (mode === 'replace') {
      window.history.replaceState(null, '', normalized);
    } else {
      window.history.pushState(null, '', normalized);
    }
  } catch {
    window.location.hash = normalized;
  }
  window.dispatchEvent(new CustomEvent(ROUTE_CHANGE_EVENT, { detail: normalized }));
};

/**
 * Sets or replaces the modal query parameters on the current route while preserving
 * the current page/tab/sub-tab path.
 */
export const setModalQueryOnCurrentRoute = (
  modal: string | null,
  modalId?: string | null,
  extraParams?: Record<string, string | null | undefined>,
  mode: 'push' | 'replace' = 'push'
) => {
  if (typeof window === 'undefined') return;
  const parsed = parseAppHash();
  const basePath =
    parsed.page === 'admin'
      ? [
          'admin',
          parsed.adminTab || 'dashboard',
          parsed.subTab ? encodeURIComponent(parsed.subTab) : null
        ]
          .filter(Boolean)
          .join('/')
      : parsed.isLoginRoute
      ? ['login', parsed.subTab ? encodeURIComponent(parsed.subTab) : null]
          .filter(Boolean)
          .join('/')
      : parsed.isHajiProfileRoute
      ? 'profile'
      : parsed.page;

  const sp = new URLSearchParams();
  if (modal) {
    sp.set('modal', modal);
    if (modalId !== undefined && modalId !== null && modalId !== '') {
      sp.set('id', modalId);
    }
    if (extraParams) {
      Object.entries(extraParams).forEach(([k, v]) => {
        if (v !== undefined && v !== null && v !== '') {
          sp.set(k, v);
        }
      });
    }
  }
  const qs = sp.toString();
  navigateToHash(qs ? `#${basePath}?${qs}` : `#${basePath}`, mode);
};

/**
 * Clears modal query params only if the currently active modal matches `expectedModal`
 * (or matches any of the supplied modal names).
 */
export const clearModalIfActive = (
  expectedModals: string | string[],
  mode: 'push' | 'replace' = 'replace'
) => {
  if (typeof window === 'undefined') return;
  const parsed = parseAppHash();
  if (!parsed.modal) return;
  const list = Array.isArray(expectedModals) ? expectedModals : [expectedModals];
  if (list.includes(parsed.modal)) {
    setModalQueryOnCurrentRoute(null, null, undefined, mode);
  }
};

export const setPendingAdminRoute = (hash: string | null) => {
  try {
    if (hash) {
      window.sessionStorage.setItem(PENDING_ADMIN_ROUTE_KEY, hash);
    } else {
      window.sessionStorage.removeItem(PENDING_ADMIN_ROUTE_KEY);
    }
  } catch {}
};

export const consumePendingAdminRoute = (): string | null => {
  try {
    const val = window.sessionStorage.getItem(PENDING_ADMIN_ROUTE_KEY);
    window.sessionStorage.removeItem(PENDING_ADMIN_ROUTE_KEY);
    return val && val.startsWith('#admin') ? val : null;
  } catch {
    return null;
  }
};
