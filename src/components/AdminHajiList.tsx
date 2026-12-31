import React, { useMemo, useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import {
  Search,
  X,
  Plus,
  Eye,
  EyeOff,
  ArrowUpDown,
  ArrowUp,
  ArrowDown,
  User,
  Users,
  Compass,
  Phone,
  CreditCard,
  Calendar,
  MapPin,
  ChevronDown,
  ChevronUp,
  RotateCcw,
  Wallet,
  AlertCircle,
  Filter,
  IdCard,
  ImageDown,
  Loader2,
  Printer,
  Edit,
  Trash2,
  Lock,
  Receipt,
  Copy,
  KeyRound
} from 'lucide-react';
import { useAdmin } from '../context/AdminContext';
import { useSite } from '../context/SiteContext';
import { extractItemType, extractItemGroup, resolveCurrentGroupName } from '../utils/drillDownHelpers';
import { HajiIdCard } from './HajiIdCard';
import { EditLogBadge } from './EditLogBadge';
import { stripUntouchedDefaultExpenses } from '../data/defaultFinanceData';
import { Badge, Button, Card, CardContent, Input } from '@/components/ui';
import type { HajiFinanceRecord, InquiryItem, PilgrimExpenseCategory, PilgrimExpenseItem } from '../types';

const PILGRIM_EXPENSE_CATEGORY_LABELS: Record<PilgrimExpenseCategory, string> = {
  air_ticket: 'বিমান টিকেট',
  visa_insurance: 'ভিসা ও ট্রাভেল ইন্স্যুরেন্স',
  hotel_makkah: 'মক্কা হোটেল',
  hotel_madinah: 'মদিনা হোটেল',
  muallim_tent: 'মোয়াল্লেম ফি ও মিনা-আরাফাত তাবু',
  food_catering: 'খাবার ও ক্যাটারিং',
  transport: 'বাস ও ট্রান্সপোর্ট',
  qurbani: 'কোরবানি / হাদিয়া',
  ziyarah_guide: 'জিয়ারাহ ও গাইড',
  supplies_kit: 'এহরাম, ট্রলি ব্যাগ ও কিট',
  misc: 'অন্যান্য বিবিধ খরচ'
};

export type HajiListSortKey = 'date' | 'category' | 'group' | 'id' | 'name';

const isPrimaryHajiItem = (i: Partial<InquiryItem>) =>
  i.registrationType === 'primary_haji' ||
  i.serviceId === 'primary-haji-registration' ||
  (!!i.registrationRef && i.registrationRef.startsWith('PRIM-'));

const isHajiOrUmrahItem = (i: Partial<InquiryItem>) =>
  !isPrimaryHajiItem(i) &&
  (i.registrationType === 'haji' ||
    i.registrationType === 'umrah' ||
    i.serviceId === 'haji-full-registration' ||
    i.serviceId === 'hajj-umrah' ||
    /ওমরা|উমরা|umrah|হজ/i.test(`${i.serviceName || ''} ${i.serviceId || ''}`) ||
    !!i.hajiUserId ||
    (!!i.registrationRef &&
      (i.registrationRef.startsWith('HAJI-') ||
        i.registrationRef.startsWith('UMD') ||
        i.registrationRef.startsWith('MUT-'))));

const formatBDT = (amount: number): string =>
  `৳ ${Math.round(amount || 0).toLocaleString('en-IN')}`;

const getItemCategory = (h: InquiryItem): 'hajj' | 'umrah' | 'primary' => {
  if (isPrimaryHajiItem(h)) return 'primary';
  return extractItemType(h) === 'umrah' ? 'umrah' : 'hajj';
};

const getCategoryLabel = (cat: 'hajj' | 'umrah' | 'primary'): string => {
  if (cat === 'hajj') return 'মূল হজ';
  if (cat === 'umrah') return 'ওমরাহ্ হজ';
  return 'Primary Haji';
};

const getItemDisplayName = (h: InquiryItem): string =>
  (h.nameBn || h.name || h.nameEn || h.englishName || '—').trim();

const getItemDisplayId = (h: InquiryItem): string =>
  (h.hajiUserId || h.registrationRef || h.id || '').trim();

const getItemDateValue = (h: InquiryItem): string =>
  (h.date || h.approvedAt || h.paymentDate || '').trim();

const formatDisplayDate = (raw: string): string => {
  if (!raw) return '—';
  const parsed = new Date(raw);
  if (Number.isNaN(parsed.getTime())) return raw.slice(0, 10);
  return parsed.toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric'
  });
};

const getHajiPhoto = (h?: InquiryItem | null): string | undefined =>
  h?.photoUrl?.trim() || h?.pilgrimPhoto?.trim() || h?.idCardData?.photoUrl?.trim() || undefined;

const SORT_LABELS: Record<HajiListSortKey, string> = {
  date: 'Date (তারিখ)',
  category: 'Category (ক্যাটাগরি)',
  group: 'Group (গ্রুপ)',
  id: 'ID (আইডি)',
  name: 'Name (নাম)'
};

export const AdminHajiList: React.FC = () => {
  const {
    inquiries,
    kafelaGroups,
    hajiFinanceRecords,
    openInquiryModal,
    deleteInquiry,
    requestConfirm,
    showToast,
    saveHajiIdCard,
    updatePilgrimExpenses,
    importInquiryToFinance,
    canSubAdminAdd,
    canEditRecord,
    canDeleteRecord,
    isEmployee,
    isSubAdmin,
    companyInfo
  } = useAdmin();
  const { siteSettings } = useSite();

  const [searchTerm, setSearchTerm] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<'all' | 'hajj' | 'umrah' | 'primary'>('all');
  const [groupFilter, setGroupFilter] = useState<string>('all');
  const [paymentFilter, setPaymentFilter] = useState<'all' | 'paid' | 'due' | 'unpaid'>('all');
  const [sortBy, setSortBy] = useState<HajiListSortKey>('date');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [selectedProfileHaji, setSelectedProfileHaji] = useState<InquiryItem | null>(null);
  const [idCardHaji, setIdCardHaji] = useState<InquiryItem | null>(null);
  const [quickJpgHaji, setQuickJpgHaji] = useState<InquiryItem | null>(null);
  const [printHaji, setPrintHaji] = useState<InquiryItem | null>(null);
  const [printMode, setPrintMode] = useState<'choose' | 'profile' | 'payment'>('choose');
  const [showPasswordMap, setShowPasswordMap] = useState<Record<string, boolean>>({});
  const [expenseModalHaji, setExpenseModalHaji] = useState<InquiryItem | null>(null);
  const [expCategory, setExpCategory] = useState<PilgrimExpenseCategory>('air_ticket');
  const [expCustomCategory, setExpCustomCategory] = useState('');
  const [expTitle, setExpTitle] = useState('');
  const [expAmount, setExpAmount] = useState('');
  const [expDate, setExpDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [expVoucher, setExpVoucher] = useState('');
  const [expNote, setExpNote] = useState('');

  const openHajiExpenseModal = (haji: InquiryItem) => {
    setExpCategory('air_ticket');
    setExpCustomCategory('');
    setExpTitle('');
    setExpAmount('');
    setExpDate(new Date().toISOString().slice(0, 10));
    setExpVoucher('');
    setExpNote('');
    setExpenseModalHaji(haji);
  };

  useEffect(() => {
    if (typeof document === 'undefined') return;
    if (printHaji) {
      document.body.classList.add('has-haji-print-slip');
    } else {
      document.body.classList.remove('has-haji-print-slip');
    }
    return () => {
      document.body.classList.remove('has-haji-print-slip');
    };
  }, [printHaji]);

  const openPrintSelector = (haji: InquiryItem) => {
    setPrintMode('choose');
    setPrintHaji(haji);
  };

  const closePrintModal = () => {
    setPrintHaji(null);
    setPrintMode('choose');
  };

  const handleDelete = (haji: InquiryItem) => {
    requestConfirm({
      title: 'হাজী নিবন্ধন আবেদন বাতিল ও মুছে ফেলা',
      message: `আপনি কি নিশ্চিতভাবে "${haji.nameBn || haji.name}" এর নিবন্ধন আবেদনটি সম্পূর্ণ মুছে ফেলতে চান? এটি পুনরুদ্ধার করা যাবে না।`,
      confirmText: 'হ্যাঁ, মুছে ফেলুন',
      onConfirm: () => {
        deleteInquiry(haji.id);
      }
    });
  };

  const handleCopy = (text: string, label: string) => {
    try {
      navigator.clipboard.writeText(text);
      showToast(`${label} ক্লিপবোর্ডে কপি করা হয়েছে!`);
    } catch {
      showToast(`${label}: ${text}`);
    }
  };

  const getHajiRegType = (h: InquiryItem): 'hajj' | 'umrah' =>
    extractItemType(h) === 'umrah' ? 'umrah' : 'hajj';

  const getResolvedGroup = (h: InquiryItem): string =>
    resolveCurrentGroupName(extractItemGroup(h, inquiries, kafelaGroups) || h.selectedGroup || '', kafelaGroups).trim();

  const activeProfileHaji = useMemo(() => {
    if (!selectedProfileHaji) return null;
    return inquiries.find((i) => i.id === selectedProfileHaji.id) || selectedProfileHaji;
  }, [selectedProfileHaji, inquiries]);

  const activeIdCardHaji = useMemo(() => {
    if (!idCardHaji) return null;
    return inquiries.find((i) => i.id === idCardHaji.id) || idCardHaji;
  }, [idCardHaji, inquiries]);

  const activePrintHaji = useMemo(() => {
    if (!printHaji) return null;
    return inquiries.find((i) => i.id === printHaji.id) || printHaji;
  }, [printHaji, inquiries]);

  const printSlipSiteName =
    siteSettings.siteNameBn || companyInfo.name || 'মুত্তাকী হজ্ব ও কন্সাল্টেন্সি';
  const printSlipAddress =
    (siteSettings.footer?.address &&
    siteSettings.footer.address !== 'দুপচাঁচিয়া, বগুড়া, বাংলাদেশ'
      ? siteSettings.footer.address
      : '') ||
    companyInfo.address ||
    'এ-১৬, মদিনা শপিং কমপ্লেক্স, দুপচাঁচিয়া, বগুড়া, বাংলাদেশ।';
  const printSlipPhone =
    siteSettings.footer?.phone ||
    [companyInfo.phone1Display, companyInfo.phone2Display].filter(Boolean).join(' / ') ||
    companyInfo.phone1 ||
    '০১৭৬৮-২৩২৫০১';

  const financeByKey = useMemo(() => {
    const map = new Map<string, HajiFinanceRecord>();
    hajiFinanceRecords.forEach((rec) => {
      if (rec.inquiryId) map.set(`id:${rec.inquiryId}`, rec);
      if (rec.hajiUserId) map.set(`uid:${rec.hajiUserId.trim().toLowerCase()}`, rec);
      if (rec.registrationRef) map.set(`ref:${rec.registrationRef.trim().toLowerCase()}`, rec);
    });
    return map;
  }, [hajiFinanceRecords]);

  const findFinanceForHaji = (h: InquiryItem): HajiFinanceRecord | undefined =>
    financeByKey.get(`id:${h.id}`) ||
    (h.hajiUserId ? financeByKey.get(`uid:${h.hajiUserId.trim().toLowerCase()}`) : undefined) ||
    (h.registrationRef
      ? financeByKey.get(`ref:${h.registrationRef.trim().toLowerCase()}`)
      : undefined);

  // All Hajis (Hajj + Umrah + Primary if user selects primary or all)
  const allHajis = useMemo(
    () => inquiries.filter((item) => isHajiOrUmrahItem(item) || isPrimaryHajiItem(item)),
    [inquiries]
  );

  // Unique groups for dropdown filter
  const availableGroups = useMemo(() => {
    const set = new Set<string>();
    allHajis.forEach((h) => {
      const g = getResolvedGroup(h);
      if (g && g !== 'সাধারণ / আনঅ্যাসাইন্ড গ্রুপ') set.add(g);
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'bn'));
  }, [allHajis, inquiries, kafelaGroups]);

  const filteredAndSorted = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();

    const filtered = allHajis.filter((h) => {
      const cat = getItemCategory(h);
      const group = getResolvedGroup(h);
      const fin = findFinanceForHaji(h);
      const paid = fin ? Number(fin.totalDeposited || 0) : Number(h.paidAmount || 0);
      const total = fin ? Number(fin.finalTotalAmount || 0) : Number(h.finalTotalAmount || 0);
      const due = fin ? Number(fin.dueAmount || 0) : Math.max(0, total - paid);

      if (categoryFilter === 'all' && cat === 'primary') {
        // Default "all" focuses on full Hajj & Umrah Hajis to match dashboard counts cleanly;
        // Primary Hajis are shown directly when selecting "Primary Haji".
        return false;
      }
      if (categoryFilter !== 'all' && cat !== categoryFilter) return false;
      if (groupFilter !== 'all' && group !== groupFilter) return false;

      if (paymentFilter === 'paid' && !(total > 0 && due <= 0)) return false;
      if (paymentFilter === 'due' && !(due > 0)) return false;
      if (paymentFilter === 'unpaid' && paid > 0) return false;

      if (!q) return true;
      const haystack = [
        h.hajiUserId,
        h.registrationRef,
        h.name,
        h.nameBn,
        h.nameEn,
        h.englishName,
        h.phone,
        h.alternatePhone,
        h.passportNo,
        h.nidNo,
        h.passportOrNid,
        h.visaNo,
        h.selectedGroup,
        group,
        h.fatherNameBn,
        h.fatherNameEn,
        h.motherNameBn,
        h.motherNameEn,
        h.presentAddress,
        h.permanentAddress,
        h.guardianName,
        h.guardianPhone,
        h.email
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      return haystack.includes(q);
    });

    const dir = sortDir === 'asc' ? 1 : -1;

    return [...filtered].sort((a, b) => {
      switch (sortBy) {
        case 'date': {
          const da = getItemDateValue(a);
          const db = getItemDateValue(b);
          const ta = da ? new Date(da).getTime() || 0 : 0;
          const tb = db ? new Date(db).getTime() || 0 : 0;
          if (ta !== tb) return (ta - tb) * dir;
          return da.localeCompare(db) * dir;
        }
        case 'category': {
          const ca = getCategoryLabel(getItemCategory(a));
          const cb = getCategoryLabel(getItemCategory(b));
          return ca.localeCompare(cb, 'bn') * dir;
        }
        case 'group': {
          const ga = getResolvedGroup(a) || 'zzz';
          const gb = getResolvedGroup(b) || 'zzz';
          return ga.localeCompare(gb, 'bn', { numeric: true }) * dir;
        }
        case 'id': {
          const ia = getItemDisplayId(a);
          const ib = getItemDisplayId(b);
          return ia.localeCompare(ib, 'en', { numeric: true, sensitivity: 'base' }) * dir;
        }
        case 'name': {
          const na = getItemDisplayName(a);
          const nb = getItemDisplayName(b);
          return na.localeCompare(nb, 'bn', { sensitivity: 'base' }) * dir;
        }
        default:
          return 0;
      }
    });
  }, [allHajis, searchTerm, categoryFilter, groupFilter, paymentFilter, sortBy, sortDir, financeByKey, inquiries, kafelaGroups]);

  const counts = useMemo(() => {
    let hajj = 0;
    let umrah = 0;
    let primary = 0;
    let totalPaid = 0;
    let totalDue = 0;

    allHajis.forEach((h) => {
      const cat = getItemCategory(h);
      if (cat === 'hajj') hajj++;
      else if (cat === 'umrah') umrah++;
      else primary++;
    });

    filteredAndSorted.forEach((h) => {
      const fin = findFinanceForHaji(h);
      const paid = fin ? Number(fin.totalDeposited || 0) : Number(h.paidAmount || 0);
      const total = fin ? Number(fin.finalTotalAmount || 0) : Number(h.finalTotalAmount || 0);
      const due = fin ? Number(fin.dueAmount || 0) : Math.max(0, total - paid);
      totalPaid += paid;
      totalDue += due;
    });

    return { hajj, umrah, primary, totalPaid, totalDue };
  }, [allHajis, filteredAndSorted, financeByKey]);

  const hasActiveFilters =
    Boolean(searchTerm.trim()) ||
    categoryFilter !== 'all' ||
    groupFilter !== 'all' ||
    paymentFilter !== 'all' ||
    sortBy !== 'date' ||
    sortDir !== 'desc';

  const handleResetFilters = () => {
    setSearchTerm('');
    setCategoryFilter('all');
    setGroupFilter('all');
    setPaymentFilter('all');
    setSortBy('date');
    setSortDir('desc');
  };

  const handleHeaderSort = (key: HajiListSortKey) => {
    if (sortBy === key) {
      setSortDir((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortBy(key);
      setSortDir(key === 'date' ? 'desc' : 'asc');
    }
  };

  const renderSortIcon = (key: HajiListSortKey) => {
    if (sortBy !== key) return <ArrowUpDown className="w-3.5 h-3.5 opacity-45" />;
    return sortDir === 'asc' ? (
      <ArrowUp className="w-3.5 h-3.5 text-emerald-700" />
    ) : (
      <ArrowDown className="w-3.5 h-3.5 text-emerald-700" />
    );
  };

  return (
    <div className="space-y-5 motion-tab-enter">
      {/* Top Action Header: Add Haji Button + Search */}
      <div className="bg-[#0d221c] text-white rounded-2xl px-4 sm:px-5 py-3.5 border border-[#DCB473]/30 shadow-sm flex flex-col sm:flex-row sm:items-center gap-2.5">
        {canSubAdminAdd('haji-registrations') && (
          <Button
            type="button"
            variant="gold"
            onClick={() => openInquiryModal('new-haji')}
            className="font-bold shrink-0"
          >
            <Plus className="w-4 h-4" />
            <span>নতুন হাজী যোগ করুন</span>
          </Button>
        )}

        <div className="relative flex-1 min-w-[200px]">
          <Search className="w-4 h-4 text-stone-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <Input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="নাম, আইডি, পাসপোর্ট, NID, মোবাইল, গ্রুপ বা ঠিকানা দিয়ে খুঁজুন..."
            className="pl-10 pr-9 h-10 bg-white border-[#DCB473]/40 text-[#0d221c] placeholder:text-stone-400 focus-visible:border-[#DCB473] focus-visible:ring-[#DCB473]/30"
          />
          {searchTerm && (
            <button
              type="button"
              onClick={() => setSearchTerm('')}
              aria-label="সার্চ মুছুন"
              className="absolute right-3 top-1/2 -translate-y-1/2 text-stone-400 hover:text-rose-600 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* Compact Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <Card className="border-stone-200 bg-white py-0">
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-xs font-semibold text-stone-500">তালিকায় প্রদর্শিত</p>
              <p className="text-2xl font-black text-[#0d221c] tabular-nums mt-0.5">
                {filteredAndSorted.length}
              </p>
            </div>
            <div className="w-9 h-9 rounded-xl bg-stone-100 text-stone-700 flex items-center justify-center">
              <Users className="w-4 h-4" />
            </div>
          </CardContent>
        </Card>

        <Card className="border-amber-200 bg-white py-0">
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-xs font-semibold text-stone-500">মূল হজ / ওমরাহ্</p>
              <p className="text-xl font-black text-[#0d221c] tabular-nums mt-0.5">
                {counts.hajj} <span className="text-xs font-bold text-stone-400">/</span> {counts.umrah}
              </p>
            </div>
            <div className="w-9 h-9 rounded-xl bg-amber-100 text-amber-800 flex items-center justify-center">
              <Compass className="w-4 h-4" />
            </div>
          </CardContent>
        </Card>

        <Card className="border-emerald-200 bg-white py-0">
          <CardContent className="p-4 flex items-center justify-between gap-2">
            <div className="min-w-0">
              <p className="text-xs font-semibold text-emerald-700">মোট জমা</p>
              <p className="text-lg sm:text-xl font-black text-emerald-700 tabular-nums truncate mt-0.5">
                {formatBDT(counts.totalPaid)}
              </p>
            </div>
            <div className="w-9 h-9 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0">
              <Wallet className="w-4 h-4" />
            </div>
          </CardContent>
        </Card>

        <Card className="border-rose-200 bg-white py-0">
          <CardContent className="p-4 flex items-center justify-between gap-2">
            <div className="min-w-0">
              <p className="text-xs font-semibold text-rose-700">মোট বকেয়া</p>
              <p className="text-lg sm:text-xl font-black text-rose-700 tabular-nums truncate mt-0.5">
                {formatBDT(counts.totalDue)}
              </p>
            </div>
            <div className="w-9 h-9 rounded-xl bg-rose-50 text-rose-700 flex items-center justify-center shrink-0">
              <AlertCircle className="w-4 h-4" />
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Filter & Sort Toolbar */}
      <Card className="border-stone-200 bg-white py-0">
        <CardContent className="p-4">
          {/* Filters & Sort */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
            {/* Category Filter */}
            <div className="space-y-1">
              <label className="text-[11px] font-bold text-stone-600 flex items-center gap-1">
                <Filter className="w-3 h-3 text-emerald-700" />
                Category (ক্যাটাগরি)
              </label>
              <select
                value={categoryFilter}
                onChange={(e) =>
                  setCategoryFilter(e.target.value as 'all' | 'hajj' | 'umrah' | 'primary')
                }
                aria-label="Category filter"
                className="w-full h-9 px-3 rounded-lg border border-stone-200 bg-white text-[#0d221c] text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-[#0d221c]/20 focus:border-[#0d221c] cursor-pointer"
              >
                <option value="all">সকল হাজী (হজ + ওমরাহ্)</option>
                <option value="hajj">মূল হজ ({counts.hajj})</option>
                <option value="umrah">ওমরাহ্ হজ ({counts.umrah})</option>
                <option value="primary">Primary Haji ({counts.primary})</option>
              </select>
            </div>

            {/* Group Filter */}
            <div className="space-y-1">
              <label className="text-[11px] font-bold text-stone-600 flex items-center gap-1">
                <Users className="w-3 h-3 text-amber-600" />
                Group (গ্রুপ)
              </label>
              <select
                value={groupFilter}
                onChange={(e) => setGroupFilter(e.target.value)}
                aria-label="Group filter"
                className="w-full h-9 px-3 rounded-lg border border-stone-200 bg-white text-[#0d221c] text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-[#0d221c]/20 focus:border-[#0d221c] cursor-pointer"
              >
                <option value="all">সকল গ্রুপ ({availableGroups.length})</option>
                {availableGroups.map((g) => (
                  <option key={g} value={g}>
                    {g}
                  </option>
                ))}
              </select>
            </div>

            {/* Payment Status Filter */}
            <div className="space-y-1">
              <label className="text-[11px] font-bold text-stone-600 flex items-center gap-1">
                <Wallet className="w-3 h-3 text-emerald-700" />
                Payment Status (হিসাব)
              </label>
              <select
                value={paymentFilter}
                onChange={(e) =>
                  setPaymentFilter(e.target.value as 'all' | 'paid' | 'due' | 'unpaid')
                }
                aria-label="Payment status filter"
                className="w-full h-9 px-3 rounded-lg border border-stone-200 bg-white text-[#0d221c] text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-[#0d221c]/20 focus:border-[#0d221c] cursor-pointer"
              >
                <option value="all">সকল অবস্থা</option>
                <option value="paid">পরিশোধিত</option>
                <option value="due">বকেয়া আছে</option>
                <option value="unpaid">কোনো জমা নেই</option>
              </select>
            </div>

            {/* Sort By + Direction */}
            <div className="space-y-1">
              <label className="text-[11px] font-bold text-stone-600 flex items-center gap-1">
                <ArrowUpDown className="w-3 h-3 text-emerald-700" />
                Sort By (সাজান)
              </label>
              <div className="flex items-center gap-1.5">
                <select
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value as HajiListSortKey)}
                  aria-label="Sort field"
                  className="flex-1 h-9 px-2.5 rounded-lg border border-stone-200 bg-white text-[#0d221c] text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-[#0d221c]/20 focus:border-[#0d221c] cursor-pointer"
                >
                  {(Object.keys(SORT_LABELS) as HajiListSortKey[]).map((key) => (
                    <option key={key} value={key}>
                      {SORT_LABELS[key]}
                    </option>
                  ))}
                </select>
                <Button
                  type="button"
                  variant="outline"
                  size="icon-sm"
                  onClick={() => setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'))}
                  title={sortDir === 'asc' ? 'ছোট থেকে বড় (Ascending)' : 'বড় থেকে ছোট (Descending)'}
                  aria-label="Toggle sort order"
                  className="h-9 w-9 shrink-0 border-stone-200 bg-white text-[#0d221c] hover:bg-emerald-50 hover:border-emerald-300"
                >
                  {sortDir === 'asc' ? (
                    <ArrowUp className="w-4 h-4 text-emerald-700" />
                  ) : (
                    <ArrowDown className="w-4 h-4 text-emerald-700" />
                  )}
                </Button>
              </div>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Main Haji List Table (Desktop) & Cards (Mobile) */}
      <Card className="border-stone-200 bg-white overflow-hidden py-0">
        {filteredAndSorted.length === 0 ? (
          <div className="py-14 px-6 text-center space-y-3">
            <div className="w-12 h-12 rounded-2xl bg-stone-100 text-stone-400 flex items-center justify-center mx-auto">
              <Users className="w-6 h-6" />
            </div>
            <p className="text-sm font-bold text-[#0d221c]">কোনো হাজীর তথ্য পাওয়া যায়নি</p>
            <p className="text-xs text-stone-500">
              সার্চ বা ফিল্টার পরিবর্তন করে আবার চেষ্টা করুন।
            </p>
            {hasActiveFilters && (
              <Button type="button" variant="outline" size="sm" onClick={handleResetFilters}>
                <RotateCcw className="w-3.5 h-3.5" />
                <span>সব ফিল্টার রিসেট করুন</span>
              </Button>
            )}
          </div>
        ) : (
          <>
            {/* Desktop Table */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead className="bg-[#0d221c] text-white">
                  <tr>
                    <th className="py-3 px-4 font-bold">
                      <button
                        type="button"
                        onClick={() => handleHeaderSort('name')}
                        className="inline-flex items-center gap-1 hover:text-[#DCB473] cursor-pointer"
                      >
                        <span>হাজীর নাম</span>
                        {renderSortIcon('name')}
                      </button>
                    </th>
                    <th className="py-3 px-3 font-bold">
                      <button
                        type="button"
                        onClick={() => handleHeaderSort('id')}
                        className="inline-flex items-center gap-1 hover:text-[#DCB473] cursor-pointer"
                      >
                        <span>ID</span>
                        {renderSortIcon('id')}
                      </button>
                    </th>
                    <th className="py-3 px-3 font-bold">
                      <button
                        type="button"
                        onClick={() => handleHeaderSort('category')}
                        className="inline-flex items-center gap-1 hover:text-[#DCB473] cursor-pointer"
                      >
                        <span>Category</span>
                        {renderSortIcon('category')}
                      </button>
                    </th>
                    <th className="py-3 px-3 font-bold">
                      <button
                        type="button"
                        onClick={() => handleHeaderSort('group')}
                        className="inline-flex items-center gap-1 hover:text-[#DCB473] cursor-pointer"
                      >
                        <span>Group</span>
                        {renderSortIcon('group')}
                      </button>
                    </th>
                    <th className="py-3 px-3 font-bold">
                      <button
                        type="button"
                        onClick={() => handleHeaderSort('date')}
                        className="inline-flex items-center gap-1 hover:text-[#DCB473] cursor-pointer"
                      >
                        <span>Date</span>
                        {renderSortIcon('date')}
                      </button>
                    </th>
                    <th className="py-3 px-3 font-bold">মোবাইল ও পাসপোর্ট</th>
                    <th className="py-3 px-3 font-bold text-right">জমা</th>
                    <th className="py-3 px-3 font-bold text-right">বকেয়া</th>
                    <th className="py-3 px-4 font-bold text-right">অ্যাকশন</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100">
                  {filteredAndSorted.map((h) => {
                    const cat = getItemCategory(h);
                    const group = getResolvedGroup(h) || '—';
                    const isApproved = h.status === 'approved';
                    const fin = findFinanceForHaji(h);
                    const paid = fin ? Number(fin.totalDeposited || 0) : Number(h.paidAmount || 0);
                    const total = fin
                      ? Number(fin.finalTotalAmount || 0)
                      : Number(h.finalTotalAmount || 0);
                    const due = fin ? Number(fin.dueAmount || 0) : Math.max(0, total - paid);
                    const photo = getHajiPhoto(h);
                    const isExpanded = expandedId === h.id;

                    return (
                      <React.Fragment key={h.id}>
                        <tr className="hover:bg-stone-50/80 transition-colors bg-white">
                          <td className="py-3 px-4">
                            <div className="flex items-center gap-3 min-w-[200px]">
                              {photo ? (
                                <img
                                  src={photo}
                                  alt={getItemDisplayName(h)}
                                  className="w-10 h-10 rounded-full object-cover border-2 border-[#DCB473]/70 shrink-0"
                                  loading="lazy"
                                />
                              ) : (
                                <div className="w-10 h-10 rounded-full bg-emerald-50 border border-emerald-200 flex items-center justify-center text-emerald-700 shrink-0">
                                  <User className="w-4 h-4" />
                                </div>
                              )}
                              <div className="min-w-0">
                                <p className="font-bold text-[#0d221c] truncate">
                                  {getItemDisplayName(h)}
                                </p>
                                {(h.nameEn || h.englishName) && (
                                  <p className="text-[11px] text-stone-500 truncate">
                                    {h.nameEn || h.englishName}
                                  </p>
                                )}
                              </div>
                            </div>
                          </td>
                          <td className="py-3 px-3 font-mono font-bold text-[#0d221c] whitespace-nowrap">
                            {getItemDisplayId(h) || '—'}
                          </td>
                          <td className="py-3 px-3 whitespace-nowrap">
                            <Badge
                              className={
                                cat === 'hajj'
                                  ? 'bg-amber-100 text-amber-900 border-amber-300 hover:bg-amber-100'
                                  : cat === 'umrah'
                                  ? 'bg-emerald-100 text-emerald-800 border-emerald-200 hover:bg-emerald-100'
                                  : 'bg-stone-100 text-stone-700 border-stone-200 hover:bg-stone-100'
                              }
                            >
                              {getCategoryLabel(cat)}
                            </Badge>
                          </td>
                          <td className="py-3 px-3 text-[#0d221c] font-semibold whitespace-nowrap">
                            {group}
                          </td>
                          <td className="py-3 px-3 text-stone-600 whitespace-nowrap tabular-nums">
                            {formatDisplayDate(getItemDateValue(h))}
                          </td>
                          <td className="py-3 px-3 whitespace-nowrap">
                            <p className="font-mono font-semibold text-[#0d221c]">
                              {h.phone || '—'}
                            </p>
                            {h.passportNo && (
                              <p className="text-[11px] font-mono text-stone-500">
                                PP: {h.passportNo}
                              </p>
                            )}
                          </td>
                          <td className="py-3 px-3 text-right font-bold text-emerald-700 tabular-nums whitespace-nowrap">
                            {formatBDT(paid)}
                          </td>
                          <td className="py-3 px-3 text-right font-bold text-rose-700 tabular-nums whitespace-nowrap">
                            {formatBDT(due)}
                          </td>
                          <td className="py-2.5 px-3 text-right align-middle">
                            <div className="flex items-center justify-end gap-1 flex-wrap min-w-[175px]">
                              <EditLogBadge
                                targetId={h.id}
                                secondaryIds={[h.registrationRef, `fin-inq-${h.id}`]}
                                targetTitle={h.nameBn || h.name}
                                compact
                              />
                              <button
                                type="button"
                                onClick={() => setExpandedId(isExpanded ? null : h.id)}
                                className="p-1 text-stone-600 hover:bg-stone-100 rounded-md transition-colors cursor-pointer"
                                title="সংক্ষিপ্ত তথ্য দেখুন"
                                aria-label="Toggle full details"
                              >
                                {isExpanded ? (
                                  <ChevronUp className="w-[15px] h-[15px]" />
                                ) : (
                                  <ChevronDown className="w-[15px] h-[15px]" />
                                )}
                              </button>
                              <button
                                type="button"
                                onClick={() => setSelectedProfileHaji(h)}
                                className="p-1 text-emerald-700 hover:bg-emerald-50 rounded-md transition-colors cursor-pointer"
                                title="সম্পূর্ণ প্রোফাইল দেখুন"
                                aria-label="Open profile"
                              >
                                <Eye className="w-[16px] h-[16px]" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setIdCardHaji(h)}
                                className="inline-flex items-center gap-1 px-1.5 py-1 text-[11.5px] font-bold text-[#0B3D2E] bg-[#C9A24B]/25 hover:bg-[#C9A24B]/45 border border-[#C9A24B]/60 rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0"
                                title="হাজী আইডি কার্ড তৈরি ও এডিট করুন"
                              >
                                <IdCard className="w-[13px] h-[13px] text-[#0B3D2E]" />
                                <span>আইডি কার্ড</span>
                              </button>
                              <button
                                type="button"
                                disabled={quickJpgHaji !== null}
                                onClick={() => setQuickJpgHaji(h)}
                                className="inline-flex items-center gap-0.5 px-1.5 py-1 text-[11.5px] font-bold text-emerald-900 bg-emerald-50 hover:bg-emerald-100 disabled:opacity-60 border border-emerald-300 rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0"
                                title="হাজী আইডি কার্ড JPG আকারে ডাউনলোড করুন"
                              >
                                {quickJpgHaji?.id === h.id ? (
                                  <Loader2 className="w-[13px] h-[13px] animate-spin text-emerald-700" />
                                ) : (
                                  <ImageDown className="w-[13px] h-[13px] text-emerald-700" />
                                )}
                                <span>{quickJpgHaji?.id === h.id ? '...' : 'JPG'}</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => openPrintSelector(h)}
                                className="p-1 text-stone-600 hover:bg-stone-100 rounded-md transition-colors cursor-pointer"
                                title="প্রিন্ট (প্রোফাইল / পেমেন্ট হিস্টোরি)"
                              >
                                <Printer className="w-[16px] h-[16px]" />
                              </button>
                              {canEditRecord('haji-registrations', isApproved) && (
                                <button
                                  type="button"
                                  onClick={() => openInquiryModal(h)}
                                  className="p-1 text-blue-600 hover:bg-blue-50 rounded-md transition-colors cursor-pointer"
                                  title="সম্পাদনা করুন"
                                >
                                  <Edit className="w-[16px] h-[16px]" />
                                </button>
                              )}
                              {canDeleteRecord('haji-registrations', isApproved) && (
                                <button
                                  type="button"
                                  onClick={() => handleDelete(h)}
                                  className="p-1 text-rose-600 hover:bg-rose-50 rounded-md transition-colors cursor-pointer"
                                  title="মুছে ফেলুন"
                                >
                                  <Trash2 className="w-[16px] h-[16px]" />
                                </button>
                              )}
                              {isEmployee && isApproved && (
                                <span
                                  title="অ্যাডমিন অনুমোদিত — এডিট বা ডিলিট করা যাবে না"
                                  className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-stone-100 text-stone-500 border border-stone-200 text-[10.5px] font-bold"
                                >
                                  <Lock className="w-3 h-3" />
                                  লকড
                                </span>
                              )}
                            </div>
                          </td>
                        </tr>

                        {isExpanded && (
                          <tr className="bg-stone-50/90">
                            <td colSpan={9} className="px-5 py-4">
                              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
                                <div className="space-y-1">
                                  <p className="font-bold text-stone-500">পিতা ও মাতা</p>
                                  <p className="text-[#0d221c]">
                                    পিতা: <span className="font-semibold">{h.fatherNameEn || h.fatherNameBn || '—'}</span>
                                  </p>
                                  <p className="text-[#0d221c]">
                                    মাতা: <span className="font-semibold">{h.motherNameEn || h.motherNameBn || '—'}</span>
                                  </p>
                                </div>
                                <div className="space-y-1">
                                  <p className="font-bold text-stone-500">পরিচয়পত্র ও জন্ম তারিখ</p>
                                  <p className="text-[#0d221c] font-mono">
                                    NID: <span className="font-semibold">{h.nidNo || h.passportOrNid || '—'}</span>
                                  </p>
                                  <p className="text-[#0d221c] font-mono">
                                    DOB: <span className="font-semibold">{h.dateOfBirth || '—'}</span>
                                  </p>
                                  {h.visaNo && (
                                    <p className="text-emerald-700 font-mono font-bold">
                                      Visa: {h.visaNo}
                                    </p>
                                  )}
                                </div>
                                <div className="space-y-1">
                                  <p className="font-bold text-stone-500">অভিভাবক ও ঠিকানা</p>
                                  <p className="text-[#0d221c]">
                                    অভিভাবক: <span className="font-semibold">{h.guardianName || '—'}</span>
                                    {h.guardianRelation ? ` (${h.guardianRelation})` : ''}
                                  </p>
                                  <p className="text-[#0d221c] font-mono">
                                    ফোন: {h.guardianPhone || '—'}
                                  </p>
                                  <p className="text-stone-700 truncate" title={h.presentAddress || h.permanentAddress}>
                                    {h.presentAddress || h.permanentAddress || '—'}
                                  </p>
                                </div>
                                <div className="space-y-1">
                                  <p className="font-bold text-stone-500">আর্থিক সারাংশ</p>
                                  <p className="text-[#0d221c] tabular-nums">
                                    মোট ধার্য: <span className="font-bold">{formatBDT(total)}</span>
                                  </p>
                                  <p className="text-emerald-700 tabular-nums">
                                    মোট জমা: <span className="font-bold">{formatBDT(paid)}</span>
                                  </p>
                                  <p className="text-rose-700 tabular-nums">
                                    বকেয়া: <span className="font-bold">{formatBDT(due)}</span>
                                  </p>
                                </div>
                              </div>
                            </td>
                          </tr>
                        )}
                      </React.Fragment>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Mobile Card List */}
            <div className="md:hidden divide-y divide-stone-100">
              {filteredAndSorted.map((h) => {
                const cat = getItemCategory(h);
                const group = getResolvedGroup(h) || '—';
                const isApproved = h.status === 'approved';
                const fin = findFinanceForHaji(h);
                const paid = fin ? Number(fin.totalDeposited || 0) : Number(h.paidAmount || 0);
                const total = fin
                  ? Number(fin.finalTotalAmount || 0)
                  : Number(h.finalTotalAmount || 0);
                const due = fin ? Number(fin.dueAmount || 0) : Math.max(0, total - paid);
                const photo = getHajiPhoto(h);

                return (
                  <div key={h.id} className="p-4 space-y-3 bg-white">
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        {photo ? (
                          <img
                            src={photo}
                            alt={getItemDisplayName(h)}
                            className="w-11 h-11 rounded-full object-cover border-2 border-[#DCB473]/70 shrink-0"
                            loading="lazy"
                          />
                        ) : (
                          <div className="w-11 h-11 rounded-full bg-emerald-50 border border-emerald-200 flex items-center justify-center text-emerald-700 shrink-0">
                            <User className="w-5 h-5" />
                          </div>
                        )}
                        <div className="min-w-0">
                          <p className="font-bold text-sm text-[#0d221c] truncate">
                            {getItemDisplayName(h)}
                          </p>
                          <p className="text-[11px] font-mono text-stone-600">
                            {getItemDisplayId(h) || '—'}
                          </p>
                        </div>
                      </div>
                      <Badge
                        className={
                          cat === 'hajj'
                            ? 'bg-amber-100 text-amber-900 border-amber-300 shrink-0'
                            : cat === 'umrah'
                            ? 'bg-emerald-100 text-emerald-800 border-emerald-200 shrink-0'
                            : 'bg-stone-100 text-stone-700 border-stone-200 shrink-0'
                        }
                      >
                        {getCategoryLabel(cat)}
                      </Badge>
                    </div>

                    <div className="grid grid-cols-2 gap-2 text-xs text-stone-700">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <Users className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                        <span className="truncate">{group}</span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <Calendar className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                        <span className="tabular-nums">{formatDisplayDate(getItemDateValue(h))}</span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <Phone className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                        <span className="font-mono">{h.phone || '—'}</span>
                      </div>
                      <div className="flex items-center gap-1.5 min-w-0">
                        <CreditCard className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                        <span className="font-mono truncate">{h.passportNo || '—'}</span>
                      </div>
                    </div>

                    {(h.presentAddress || h.permanentAddress) && (
                      <div className="flex items-start gap-1.5 text-[11px] text-stone-600">
                        <MapPin className="w-3.5 h-3.5 shrink-0 mt-0.5 text-amber-600" />
                        <span className="line-clamp-1">{h.presentAddress || h.permanentAddress}</span>
                      </div>
                    )}

                    <div className="pt-2 border-t border-stone-100 space-y-2">
                      <div className="flex items-center justify-between text-xs tabular-nums">
                        <span className="font-bold text-emerald-700">জমা: {formatBDT(paid)}</span>
                        <span className="font-bold text-rose-700">বকেয়া: {formatBDT(due)}</span>
                      </div>
                      <div className="flex items-center justify-between gap-2 flex-wrap">
                        <button
                          type="button"
                          onClick={() => setSelectedProfileHaji(h)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#0d221c] text-[#DCB473] text-[11px] font-bold cursor-pointer"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          <span>প্রোফাইল</span>
                        </button>

                        <div className="flex items-center gap-1 flex-wrap justify-end">
                          <EditLogBadge
                            targetId={h.id}
                            secondaryIds={[h.registrationRef, `fin-inq-${h.id}`]}
                            targetTitle={h.nameBn || h.name}
                            compact
                          />
                          <button
                            type="button"
                            onClick={() => setIdCardHaji(h)}
                            className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-bold text-[#0B3D2E] bg-[#C9A24B]/25 hover:bg-[#C9A24B]/45 border border-[#C9A24B]/60 rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
                            title="হাজী আইডি কার্ড তৈরি ও এডিট করুন"
                          >
                            <IdCard className="w-3.5 h-3.5 text-[#0B3D2E]" />
                            <span>আইডি কার্ড</span>
                          </button>
                          <button
                            type="button"
                            disabled={quickJpgHaji !== null}
                            onClick={() => setQuickJpgHaji(h)}
                            className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-bold text-emerald-900 bg-emerald-50 hover:bg-emerald-100 disabled:opacity-60 border border-emerald-300 rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
                            title="হাজী আইডি কার্ড JPG আকারে ডাউনলোড করুন"
                          >
                            {quickJpgHaji?.id === h.id ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin text-emerald-700" />
                            ) : (
                              <ImageDown className="w-3.5 h-3.5 text-emerald-700" />
                            )}
                            <span>{quickJpgHaji?.id === h.id ? '...' : 'JPG'}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => openPrintSelector(h)}
                            className="p-1.5 text-stone-600 hover:bg-stone-100 rounded-lg cursor-pointer"
                            title="প্রিন্ট (প্রোফাইল / পেমেন্ট হিস্টোরি)"
                          >
                            <Printer className="w-3.5 h-3.5" />
                          </button>
                          {canEditRecord('haji-registrations', isApproved) && (
                            <button
                              type="button"
                              onClick={() => openInquiryModal(h)}
                              className="p-1.5 text-blue-600 hover:bg-blue-50 rounded-lg cursor-pointer"
                              title="সম্পাদনা করুন"
                            >
                              <Edit className="w-3.5 h-3.5" />
                            </button>
                          )}
                          {canDeleteRecord('haji-registrations', isApproved) && (
                            <button
                              type="button"
                              onClick={() => handleDelete(h)}
                              className="p-1.5 text-rose-600 hover:bg-rose-50 rounded-lg cursor-pointer"
                              title="মুছে ফেলুন"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                          {isEmployee && isApproved && (
                            <span
                              title="অ্যাডমিন অনুমোদিত — এডিট বা ডিলিট করা যাবে না"
                              className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-stone-100 text-stone-500 border border-stone-200 text-[10px] font-bold"
                            >
                              <Lock className="w-3 h-3" />
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </>
        )}
      </Card>

      {/* Profile View Modal (portaled to document.body so it always centers on screen with zero scroll) */}
      {activeProfileHaji &&
        typeof document !== 'undefined' &&
        createPortal((() => {
        const fin = findFinanceForHaji(activeProfileHaji);
        const total = fin ? Number(fin.finalTotalAmount || 0) : Number(activeProfileHaji.finalTotalAmount || 0);
        const paid = fin ? Number(fin.totalDeposited || 0) : Number(activeProfileHaji.paidAmount || 0);
        const due = fin ? Number(fin.dueAmount || 0) : Math.max(0, total - paid);
        const expTotal = fin
          ? stripUntouchedDefaultExpenses(fin.expenses).reduce((s, x) => s + (Number(x.amount) || 0), 0)
          : 0;
        const photo = getHajiPhoto(activeProfileHaji);
        const displayId = getItemDisplayId(activeProfileHaji) || '—';
        const isPassShown = !!showPasswordMap[activeProfileHaji.id];
        const isApproved = activeProfileHaji.status === 'approved';
        return (
          <div
            className="fixed inset-0 z-[120] flex items-center justify-center bg-black/75 backdrop-blur-xs p-3 sm:p-5 overflow-y-auto"
            onClick={() => setSelectedProfileHaji(null)}
          >
            <div
              className="bg-white rounded-3xl max-w-3xl w-full shadow-2xl border border-stone-200 overflow-hidden max-h-[90vh] flex flex-col my-auto"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="bg-[#0d221c] text-white px-5 py-4 flex items-center justify-between gap-3 shrink-0">
                <div className="flex items-center gap-3 min-w-0">
                  {photo ? (
                    <img
                      src={photo}
                      alt={getItemDisplayName(activeProfileHaji)}
                      className="w-12 h-12 rounded-full object-cover border-2 border-[#DCB473] shrink-0"
                    />
                  ) : (
                    <div className="w-12 h-12 rounded-full bg-white/10 border border-[#DCB473]/50 flex items-center justify-center text-[#DCB473] shrink-0">
                      <User className="w-5 h-5" />
                    </div>
                  )}
                  <div className="min-w-0">
                    <h3 className="text-base font-black truncate">{getItemDisplayName(activeProfileHaji)}</h3>
                    <p className="text-xs text-[#DCB473] font-mono truncate">
                      {displayId} · {getResolvedGroup(activeProfileHaji) || '—'}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedProfileHaji(null)}
                  className="p-2 rounded-full hover:bg-white/10 text-stone-200 cursor-pointer"
                  aria-label="বন্ধ করুন"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="p-5 overflow-y-auto space-y-4 text-xs">
                <div className="grid grid-cols-3 gap-2.5 text-center tabular-nums">
                  <div className="rounded-xl bg-stone-50 border border-stone-200 p-2.5">
                    <span className="block text-[10px] text-stone-500 font-semibold">নির্ধারিত</span>
                    <b className="text-sm font-black text-[#0d221c]">{formatBDT(total)}</b>
                  </div>
                  <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-2.5">
                    <span className="block text-[10px] text-emerald-700 font-semibold">জমা</span>
                    <b className="text-sm font-black text-emerald-700">{formatBDT(paid)}</b>
                  </div>
                  <div className="rounded-xl bg-rose-50 border border-rose-200 p-2.5">
                    <span className="block text-[10px] text-rose-700 font-semibold">বকেয়া</span>
                    <b className="text-sm font-black text-rose-700">{formatBDT(due)}</b>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 bg-stone-50 rounded-2xl p-4 border border-stone-200">
                  <div>
                    <span className="text-stone-500 block">মোবাইল</span>
                    <b className="font-mono text-[#0d221c]">{activeProfileHaji.phone || '—'}</b>
                  </div>
                  <div>
                    <span className="text-stone-500 block">পাসপোর্ট</span>
                    <b className="font-mono text-[#0d221c]">{activeProfileHaji.passportNo || '—'}</b>
                  </div>
                  <div>
                    <span className="text-stone-500 block">NID</span>
                    <b className="font-mono text-[#0d221c]">{activeProfileHaji.nidNo || activeProfileHaji.passportOrNid || '—'}</b>
                  </div>
                  <div>
                    <span className="text-stone-500 block">পিতা / মাতা</span>
                    <b className="text-[#0d221c]">
                      {activeProfileHaji.fatherNameBn || activeProfileHaji.fatherNameEn || '—'} /{' '}
                      {activeProfileHaji.motherNameBn || activeProfileHaji.motherNameEn || '—'}
                    </b>
                  </div>
                  <div className="sm:col-span-2">
                    <span className="text-stone-500 block">ঠিকানা</span>
                    <b className="text-[#0d221c]">
                      {activeProfileHaji.presentAddress || activeProfileHaji.permanentAddress || '—'}
                    </b>
                  </div>
                  {activeProfileHaji.hajiPassword && (
                    <div className="sm:col-span-2 flex items-center justify-between gap-2 pt-2 border-t border-stone-200">
                      <div className="flex items-center gap-2 font-mono">
                        <KeyRound className="w-3.5 h-3.5 text-emerald-700" />
                        <span>পাসওয়ার্ড: {isPassShown ? activeProfileHaji.hajiPassword : '••••••••'}</span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() =>
                            setShowPasswordMap((prev) => ({
                              ...prev,
                              [activeProfileHaji.id]: !prev[activeProfileHaji.id]
                            }))
                          }
                          className="p-1 text-stone-600 hover:bg-stone-200 rounded cursor-pointer"
                        >
                          {isPassShown ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleCopy(activeProfileHaji.hajiPassword || '', 'পাসওয়ার্ড')}
                          className="p-1 text-stone-600 hover:bg-stone-200 rounded cursor-pointer"
                        >
                          <Copy className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  )}
                </div>

              </div>

              {/* Modal Footer Controls (matches হাজী নিবন্ধন; JPG download removed) */}
              <div className="p-4 sm:p-5 bg-stone-50 border-t border-stone-200 flex flex-wrap items-center justify-between gap-2.5 shrink-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <button
                    type="button"
                    onClick={() => openPrintSelector(activeProfileHaji)}
                    className="px-4 py-2 bg-stone-800 hover:bg-stone-900 text-white font-bold rounded-xl text-xs flex items-center gap-1.5 cursor-pointer shadow-xs"
                  >
                    <Printer className="w-4 h-4 text-[#C9A24B]" />
                    <span>প্রিন্ট অপশন</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setIdCardHaji(activeProfileHaji)}
                    className="px-4 py-2 bg-[#0B3D2E] hover:bg-[#163d33] text-[#C9A24B] font-bold rounded-xl text-xs flex items-center gap-1.5 cursor-pointer shadow-xs border border-[#C9A24B]/30"
                  >
                    <IdCard className="w-4 h-4" />
                    <span>হাজী আইডি কার্ড তৈরি</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => openHajiExpenseModal(activeProfileHaji)}
                    className="px-4 py-2 bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-300 font-bold rounded-xl text-xs flex items-center gap-1.5 cursor-pointer shadow-xs"
                  >
                    <Receipt className="w-4 h-4 text-amber-700" />
                    <span>হাজী বাবদ খরচ</span>
                    {expTotal > 0 && (
                      <span className="ml-0.5 px-1.5 py-0.5 rounded-md bg-amber-200/80 text-amber-950 font-mono text-[10px]">
                        {formatBDT(expTotal)}
                      </span>
                    )}
                  </button>

                  {canEditRecord('haji-registrations', isApproved) && (
                    <button
                      type="button"
                      onClick={() => {
                        const target = activeProfileHaji;
                        setSelectedProfileHaji(null);
                        openInquiryModal(target);
                      }}
                      className="px-4 py-2 bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 font-bold rounded-xl text-xs flex items-center gap-1.5 cursor-pointer"
                    >
                      <Edit className="w-4 h-4" />
                      <span>তথ্য সম্পাদনা (Edit)</span>
                    </button>
                  )}

                  <EditLogBadge
                    targetId={activeProfileHaji.id}
                    secondaryIds={[activeProfileHaji.registrationRef, `fin-inq-${activeProfileHaji.id}`]}
                    targetTitle={activeProfileHaji.nameBn || activeProfileHaji.name}
                  />
                </div>

                <div className="flex items-center gap-2 flex-wrap">
                  {canDeleteRecord('haji-registrations', isApproved) && (
                    <button
                      type="button"
                      onClick={() => {
                        const target = activeProfileHaji;
                        setSelectedProfileHaji(null);
                        handleDelete(target);
                      }}
                      className="px-3 py-2 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 font-bold rounded-xl text-xs flex items-center gap-1 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                      <span>মুছুন</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setSelectedProfileHaji(null)}
                    className="px-5 py-2 bg-stone-200 hover:bg-stone-300 text-stone-700 font-bold rounded-xl text-xs cursor-pointer"
                  >
                    বন্ধ করুন
                  </button>
                </div>
              </div>
            </div>
          </div>
        );
      })(), document.body)}

      {/* Pilgrim Expense Modal (portaled above Profile Modal) */}
      {expenseModalHaji &&
        typeof document !== 'undefined' &&
        createPortal((() => {
          const activeExpHaji = inquiries.find((i) => i.id === expenseModalHaji.id) || expenseModalHaji;
          const expRec = findFinanceForHaji(activeExpHaji);
          const expItems = expRec ? stripUntouchedDefaultExpenses(expRec.expenses) : [];
          const expTotal = expItems.reduce((sum, item) => sum + (Number(item.amount) || 0), 0);
          const expDeposited = expRec ? Number(expRec.totalDeposited || 0) : Number(activeExpHaji.paidAmount || 0);
          const expApproved = expRec ? expRec.isApproved !== false : activeExpHaji.status === 'approved';
          const canModifyExp =
            !isSubAdmin &&
            (canEditRecord('finance', expApproved) || canEditRecord('haji-registrations', expApproved));

          const onAddExpense = (e: React.FormEvent) => {
            e.preventDefault();
            if (!canModifyExp) {
              showToast('এই হাজীর খরচ যোগ করার অনুমতি নেই।');
              return;
            }
            const parsedAmount = Number(expAmount);
            if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
              showToast('অনুগ্রহ করে সঠিক খরচের পরিমাণ লিখুন।');
              return;
            }
            let record = findFinanceForHaji(activeExpHaji);
            if (!record) {
              record = importInquiryToFinance(activeExpHaji.id, getHajiRegType(activeExpHaji)) || undefined;
            }
            if (!record) {
              showToast('এই হাজীর জন্য আয়-ব্যয় লেজার পাওয়া যায়নি।');
              return;
            }
            const customName = expCategory === 'misc' ? expCustomCategory.trim() : '';
            const resolvedTitle =
              expTitle.trim() || customName || PILGRIM_EXPENSE_CATEGORY_LABELS[expCategory];
            const newItem: PilgrimExpenseItem = {
              id: `exp-${Date.now()}`,
              category: expCategory,
              title: resolvedTitle,
              amount: parsedAmount,
              date: expDate || new Date().toISOString().slice(0, 10),
              voucherNo: expVoucher.trim() || undefined,
              note: expNote.trim() || undefined,
              customCategoryName: customName || undefined
            };
            const existing = stripUntouchedDefaultExpenses(record.expenses);
            updatePilgrimExpenses(record.id, [...existing, newItem]);
            setExpTitle('');
            setExpAmount('');
            setExpVoucher('');
            setExpNote('');
            setExpCustomCategory('');
          };

          const onDeleteExpense = (record: HajiFinanceRecord, expense: PilgrimExpenseItem) => {
            requestConfirm({
              title: 'খরচটি মুছে ফেলবেন?',
              message: `"${expense.title}" (${formatBDT(expense.amount)}) স্থায়ীভাবে মুছে ফেলতে চান?`,
              confirmText: 'হ্যাঁ, মুছে ফেলুন',
              onConfirm: () => {
                const nextExpenses = stripUntouchedDefaultExpenses(record.expenses).filter(
                  (item) => item.id !== expense.id
                );
                updatePilgrimExpenses(record.id, nextExpenses);
              }
            });
          };

          return (
            <div
              className="fixed inset-0 z-[130] flex items-center justify-center bg-black/70 backdrop-blur-xs p-3 sm:p-5 overflow-y-auto"
              onClick={() => setExpenseModalHaji(null)}
            >
              <div
                className="bg-white rounded-3xl max-w-2xl w-full shadow-2xl overflow-hidden border border-stone-200 my-auto flex flex-col max-h-[90vh]"
                onClick={(e) => e.stopPropagation()}
              >
                <div className="p-4 sm:p-5 bg-gradient-to-r from-[#0b1f1a] via-[#12362c] to-[#0B3D2E] text-white flex items-center justify-between gap-3 shrink-0">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-10 h-10 rounded-xl bg-[#C9A24B]/20 border border-[#C9A24B]/40 flex items-center justify-center text-[#C9A24B] shrink-0">
                      <Receipt className="w-5 h-5" />
                    </div>
                    <div className="min-w-0">
                      <h3 className="text-base font-bold truncate">হাজী বাবদ খরচ</h3>
                      <p className="text-xs text-stone-300 truncate">
                        {getItemDisplayName(activeExpHaji)}
                        <span className="ml-2 font-mono text-[#C9A24B]">
                          {getItemDisplayId(activeExpHaji)}
                        </span>
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setExpenseModalHaji(null)}
                    className="p-2 rounded-full bg-white/10 hover:bg-white/20 text-white cursor-pointer shrink-0"
                    aria-label="বন্ধ করুন"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <div className="p-4 sm:p-5 overflow-y-auto space-y-4 flex-1 text-xs">
                  <div className="grid grid-cols-3 gap-2.5 text-center tabular-nums">
                    <div className="rounded-2xl bg-emerald-50 border border-emerald-200 p-3">
                      <span className="block text-[10px] font-bold text-emerald-700">মোট জমা</span>
                      <span className="font-mono font-extrabold text-sm text-emerald-900">
                        {formatBDT(expDeposited)}
                      </span>
                    </div>
                    <div className="rounded-2xl bg-amber-50 border border-amber-200 p-3">
                      <span className="block text-[10px] font-bold text-amber-800">মোট খরচ</span>
                      <span className="font-mono font-extrabold text-sm text-amber-900">
                        {formatBDT(expTotal)}
                      </span>
                    </div>
                    <div className="rounded-2xl bg-stone-50 border border-stone-200 p-3">
                      <span className="block text-[10px] font-bold text-stone-600">স্থিতি</span>
                      <span
                        className={`font-mono font-extrabold text-sm ${
                          expDeposited - expTotal >= 0 ? 'text-[#0B3D2E]' : 'text-rose-700'
                        }`}
                      >
                        {formatBDT(expDeposited - expTotal)}
                      </span>
                    </div>
                  </div>

                  {canModifyExp ? (
                    <form
                      onSubmit={onAddExpense}
                      className="rounded-2xl border border-stone-200 bg-stone-50/80 p-3.5 sm:p-4 space-y-3"
                    >
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        <div>
                          <label className="block text-[11px] font-bold text-stone-600 mb-1">খরচের খাত</label>
                          <select
                            value={expCategory}
                            onChange={(e) => setExpCategory(e.target.value as PilgrimExpenseCategory)}
                            className="w-full rounded-xl border border-stone-300 bg-white px-3 py-2 text-xs text-stone-800 focus:outline-none focus:ring-2 focus:ring-emerald-600/30"
                          >
                            {(Object.keys(PILGRIM_EXPENSE_CATEGORY_LABELS) as PilgrimExpenseCategory[]).map(
                              (key) => (
                                <option key={key} value={key}>
                                  {PILGRIM_EXPENSE_CATEGORY_LABELS[key]}
                                </option>
                              )
                            )}
                          </select>
                        </div>
                        <div>
                          <label className="block text-[11px] font-bold text-stone-600 mb-1">টাকার পরিমাণ *</label>
                          <input
                            type="number"
                            min="1"
                            step="any"
                            required
                            value={expAmount}
                            onChange={(e) => setExpAmount(e.target.value)}
                            placeholder="0"
                            className="w-full rounded-xl border border-stone-300 bg-white px-3 py-2 text-xs font-mono text-stone-800 focus:outline-none focus:ring-2 focus:ring-emerald-600/30"
                          />
                        </div>
                        {expCategory === 'misc' && (
                          <div className="sm:col-span-2">
                            <label className="block text-[11px] font-bold text-stone-600 mb-1">খাতের নাম</label>
                            <input
                              type="text"
                              value={expCustomCategory}
                              onChange={(e) => setExpCustomCategory(e.target.value)}
                              placeholder="অন্যান্য খরচের নাম লিখুন"
                              className="w-full rounded-xl border border-stone-300 bg-white px-3 py-2 text-xs text-stone-800 focus:outline-none focus:ring-2 focus:ring-emerald-600/30"
                            />
                          </div>
                        )}
                        <div className="sm:col-span-2">
                          <label className="block text-[11px] font-bold text-stone-600 mb-1">বিবরণ (ঐচ্ছিক)</label>
                          <input
                            type="text"
                            value={expTitle}
                            onChange={(e) => setExpTitle(e.target.value)}
                            placeholder="খালি রাখলে খাতের নাম ব্যবহৃত হবে"
                            className="w-full rounded-xl border border-stone-300 bg-white px-3 py-2 text-xs text-stone-800 focus:outline-none focus:ring-2 focus:ring-emerald-600/30"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-bold text-stone-600 mb-1">তারিখ</label>
                          <input
                            type="date"
                            value={expDate}
                            onChange={(e) => setExpDate(e.target.value)}
                            className="w-full rounded-xl border border-stone-300 bg-white px-3 py-2 text-xs text-stone-800 focus:outline-none focus:ring-2 focus:ring-emerald-600/30"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-bold text-stone-600 mb-1">ভাউচার নং (ঐচ্ছিক)</label>
                          <input
                            type="text"
                            value={expVoucher}
                            onChange={(e) => setExpVoucher(e.target.value)}
                            placeholder="যেমন: VCH-102"
                            className="w-full rounded-xl border border-stone-300 bg-white px-3 py-2 text-xs text-stone-800 focus:outline-none focus:ring-2 focus:ring-emerald-600/30"
                          />
                        </div>
                        <div className="sm:col-span-2">
                          <label className="block text-[11px] font-bold text-stone-600 mb-1">নোট (ঐচ্ছিক)</label>
                          <input
                            type="text"
                            value={expNote}
                            onChange={(e) => setExpNote(e.target.value)}
                            placeholder="সংক্ষিপ্ত মন্তব্য"
                            className="w-full rounded-xl border border-stone-300 bg-white px-3 py-2 text-xs text-stone-800 focus:outline-none focus:ring-2 focus:ring-emerald-600/30"
                          />
                        </div>
                      </div>
                      <div className="flex justify-end">
                        <button
                          type="submit"
                          className="px-4 py-2 rounded-xl bg-[#0B3D2E] hover:bg-[#163d33] text-[#C9A24B] font-bold text-xs flex items-center gap-1.5 cursor-pointer shadow-xs"
                        >
                          <Plus className="w-4 h-4" />
                          <span>খরচ যোগ করুন</span>
                        </button>
                      </div>
                    </form>
                  ) : (
                    <div className="rounded-2xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-amber-800 font-bold flex items-center gap-2">
                      <Lock className="w-4 h-4 shrink-0" />
                      <span>শুধু দেখার অনুমতি রয়েছে</span>
                    </div>
                  )}

                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <h4 className="font-bold text-stone-800 text-xs">
                        যোগকৃত খরচের তালিকা ({expItems.length})
                      </h4>
                      <span className="font-mono font-bold text-xs text-amber-800">{formatBDT(expTotal)}</span>
                    </div>
                    {expItems.length === 0 ? (
                      <div className="rounded-2xl border border-dashed border-stone-300 bg-stone-50 py-7 text-center text-stone-400 font-medium">
                        এখনো কোনো খরচ যোগ করা হয়নি
                      </div>
                    ) : (
                      <div className="divide-y divide-stone-100 rounded-2xl border border-stone-200 overflow-hidden bg-white">
                        {expItems.map((exp) => (
                          <div key={exp.id} className="p-3 flex items-start justify-between gap-3 hover:bg-stone-50/70">
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <span className="px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-800 border border-emerald-200 text-[10px] font-bold">
                                  {exp.customCategoryName || PILGRIM_EXPENSE_CATEGORY_LABELS[exp.category]}
                                </span>
                                {exp.date && <span className="text-[10px] text-stone-400 font-mono">{exp.date}</span>}
                                {exp.voucherNo && <span className="text-[10px] text-stone-500 font-mono">#{exp.voucherNo}</span>}
                              </div>
                              <p className="font-bold text-stone-800 mt-1 break-words">{exp.title}</p>
                              {exp.note && <p className="text-[11px] text-stone-500 mt-0.5 break-words">{exp.note}</p>}
                            </div>
                            <div className="flex items-center gap-2 shrink-0">
                              <span className="font-mono font-extrabold text-amber-900">{formatBDT(exp.amount)}</span>
                              {expRec && canModifyExp && (
                                <button
                                  type="button"
                                  onClick={() => onDeleteExpense(expRec, exp)}
                                  className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50 cursor-pointer"
                                  title="মুছুন"
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>

                <div className="p-3.5 sm:p-4 bg-stone-50 border-t border-stone-200 flex justify-end shrink-0">
                  <button
                    type="button"
                    onClick={() => setExpenseModalHaji(null)}
                    className="px-5 py-2 bg-stone-200 hover:bg-stone-300 text-stone-700 font-bold rounded-xl text-xs cursor-pointer"
                  >
                    বন্ধ করুন
                  </button>
                </div>
              </div>
            </div>
          );
        })(), document.body)}

      {/* ID Card Create/Edit Modal */}
      {activeIdCardHaji && (
        <HajiIdCard
          haji={activeIdCardHaji}
          hajiType={getHajiRegType(activeIdCardHaji)}
          onSave={saveHajiIdCard}
          onClose={() => setIdCardHaji(null)}
        />
      )}

      {/* Headless 1-click JPG Download */}
      {quickJpgHaji && (
        <HajiIdCard
          haji={inquiries.find((i) => i.id === quickJpgHaji.id) || quickJpgHaji}
          hajiType={getHajiRegType(quickJpgHaji)}
          headlessExportJpg
          onHeadlessExportDone={(success) => {
            if (success) {
              showToast(
                `"${quickJpgHaji.nameBn || quickJpgHaji.name}"-এর আইডি কার্ড JPG আকারে ডাউনলোড হয়েছে!`
              );
            } else {
              showToast('আইডি কার্ড JPG ডাউনলোড করতে সমস্যা হয়েছে — আইডি কার্ড খুলে আবার চেষ্টা করুন।');
            }
          }}
          onClose={() => setQuickJpgHaji(null)}
        />
      )}

      {/* Print Selector & Print Preview Modal */}
      {printHaji &&
        typeof document !== 'undefined' &&
        createPortal(
          <div className="haji-print-slip-overlay fixed inset-0 z-[140] flex items-center justify-center bg-black/70 backdrop-blur-xs p-3 sm:p-4">
            {printMode === 'choose' ? (
              <div className="bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl relative border-2 border-[#C9A24B] space-y-5">
                <button
                  type="button"
                  onClick={closePrintModal}
                  className="absolute top-4 right-4 p-2 text-stone-400 hover:text-stone-700 rounded-full hover:bg-stone-100 cursor-pointer"
                  aria-label="বন্ধ করুন"
                >
                  <X className="w-5 h-5" />
                </button>
                <div className="text-center space-y-1 pt-1">
                  <div className="w-12 h-12 rounded-2xl bg-[#0B3D2E] text-[#C9A24B] flex items-center justify-center mx-auto mb-2 shadow-sm">
                    <Printer className="w-6 h-6" />
                  </div>
                  <h3 className="text-lg font-extrabold text-[#0B3D2E]">প্রিন্টের ধরন নির্বাচন করুন</h3>
                  <p className="text-xs font-semibold text-stone-600 truncate">
                    {printHaji.nameBn || printHaji.name}
                  </p>
                </div>
                <div className="grid grid-cols-1 gap-3">
                  <button
                    type="button"
                    onClick={() => setPrintMode('profile')}
                    className="w-full p-4 rounded-2xl border-2 border-stone-200 hover:border-[#0B3D2E] bg-stone-50/70 hover:bg-emerald-50/60 transition-all flex items-center gap-3.5 text-left cursor-pointer"
                  >
                    <div className="w-11 h-11 rounded-xl bg-[#0B3D2E] text-[#C9A24B] flex items-center justify-center shrink-0 font-extrabold text-base">
                      ১
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="text-sm font-extrabold text-[#0B3D2E] flex items-center gap-1.5">
                        <User className="w-4 h-4 text-emerald-700" />
                        <span>১। প্রোফাইল</span>
                      </div>
                      <p className="text-[11px] text-stone-500 mt-0.5">নিবন্ধন আবেদন রশিদ ও প্রোফাইল স্লিপ</p>
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => setPrintMode('payment')}
                    className="w-full p-4 rounded-2xl border-2 border-[#C9A24B]/60 hover:border-[#C9A24B] bg-amber-50/50 hover:bg-amber-50 transition-all flex items-center gap-3.5 text-left cursor-pointer"
                  >
                    <div className="w-11 h-11 rounded-xl bg-[#C9A24B] text-[#0B3D2E] flex items-center justify-center shrink-0 font-extrabold text-base">
                      ২
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="text-sm font-extrabold text-[#0B3D2E] flex items-center gap-1.5">
                        <Receipt className="w-4 h-4 text-[#9a722c]" />
                        <span>২। পেমেন্ট হিস্টোরি</span>
                      </div>
                      <p className="text-[11px] text-stone-600 mt-0.5">জমা ও বকেয়া রশিদ</p>
                    </div>
                  </button>
                </div>
                <div className="flex justify-end pt-1">
                  <button
                    type="button"
                    onClick={closePrintModal}
                    className="px-4 py-2 bg-stone-100 hover:bg-stone-200 text-stone-700 font-bold rounded-xl text-xs cursor-pointer"
                  >
                    বন্ধ করুন
                  </button>
                </div>
              </div>
            ) : (() => {
              const target = activePrintHaji || printHaji;
              const fin = findFinanceForHaji(target);
              const total = fin ? Number(fin.finalTotalAmount || 0) : Number(target.finalTotalAmount || 0);
              const paid = fin ? Number(fin.totalDeposited || 0) : Number(target.paidAmount || 0);
              const due = fin ? Number(fin.dueAmount || 0) : Math.max(0, total - paid);
              const payments = fin?.payments || [];
              return (
                <div className="bg-white rounded-3xl max-w-2xl w-full p-5 sm:p-6 shadow-2xl border-2 border-[#C9A24B] max-h-[92vh] overflow-y-auto space-y-4">
                  <div className="flex items-center justify-between gap-2 print:hidden border-b border-stone-200 pb-3">
                    <button
                      type="button"
                      onClick={() => setPrintMode('choose')}
                      className="px-3 py-1.5 rounded-lg bg-stone-100 hover:bg-stone-200 text-xs font-bold text-stone-700 cursor-pointer"
                    >
                      ← পিছনে
                    </button>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => window.print()}
                        className="px-4 py-1.5 rounded-lg bg-[#0B3D2E] text-[#C9A24B] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <Printer className="w-3.5 h-3.5" />
                        <span>প্রিন্ট করুন</span>
                      </button>
                      <button
                        type="button"
                        onClick={closePrintModal}
                        className="p-1.5 rounded-lg hover:bg-stone-100 text-stone-500 cursor-pointer"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  <div className="space-y-4 text-xs">
                    <div className="text-center border-b border-stone-300 pb-3">
                      <h2 className="text-lg font-black text-[#0B3D2E]">{printSlipSiteName}</h2>
                      <p className="text-[11px] text-stone-600">{printSlipAddress}</p>
                      <p className="text-[11px] text-stone-600 font-mono">মোবাইল: {printSlipPhone}</p>
                    </div>

                    {printMode === 'profile' ? (
                      <div className="grid grid-cols-2 gap-2.5 border border-stone-200 rounded-xl p-4">
                        <div><span className="text-stone-500 block">নাম</span><b>{getItemDisplayName(target)}</b></div>
                        <div><span className="text-stone-500 block">আইডি</span><b className="font-mono">{getItemDisplayId(target) || '—'}</b></div>
                        <div><span className="text-stone-500 block">গ্রুপ</span><b>{getResolvedGroup(target) || '—'}</b></div>
                        <div><span className="text-stone-500 block">মোবাইল</span><b className="font-mono">{target.phone || '—'}</b></div>
                        <div><span className="text-stone-500 block">পাসপোর্ট</span><b className="font-mono">{target.passportNo || '—'}</b></div>
                        <div><span className="text-stone-500 block">NID</span><b className="font-mono">{target.nidNo || target.passportOrNid || '—'}</b></div>
                        <div><span className="text-stone-500 block">পিতা</span><b>{target.fatherNameBn || target.fatherNameEn || '—'}</b></div>
                        <div><span className="text-stone-500 block">মাতা</span><b>{target.motherNameBn || target.motherNameEn || '—'}</b></div>
                        <div className="col-span-2"><span className="text-stone-500 block">ঠিকানা</span><b>{target.presentAddress || target.permanentAddress || '—'}</b></div>
                      </div>
                    ) : (
                      <div className="space-y-3">
                        <div className="grid grid-cols-3 gap-2 text-center tabular-nums">
                          <div className="p-2.5 rounded-lg bg-stone-50 border border-stone-200">
                            <span className="block text-[10px] text-stone-500">নির্ধারিত</span>
                            <b className="font-black text-[#0d221c]">{formatBDT(total)}</b>
                          </div>
                          <div className="p-2.5 rounded-lg bg-emerald-50 border border-emerald-200">
                            <span className="block text-[10px] text-emerald-700">পরিশোধিত</span>
                            <b className="font-black text-emerald-700">{formatBDT(paid)}</b>
                          </div>
                          <div className="p-2.5 rounded-lg bg-rose-50 border border-rose-200">
                            <span className="block text-[10px] text-rose-700">বকেয়া</span>
                            <b className="font-black text-rose-700">{formatBDT(due)}</b>
                          </div>
                        </div>
                        {payments.length === 0 ? (
                          <p className="text-center text-stone-500 py-4 border border-stone-200 rounded-xl">
                            কোনো পেমেন্ট এন্ট্রি নেই
                          </p>
                        ) : (
                          <table className="w-full border-collapse border border-stone-200 text-xs">
                            <thead className="bg-stone-100">
                              <tr>
                                <th className="border border-stone-200 px-2 py-1.5 text-left">তারিখ</th>
                                <th className="border border-stone-200 px-2 py-1.5 text-left">মাধ্যম</th>
                                <th className="border border-stone-200 px-2 py-1.5 text-right">পরিমাণ</th>
                              </tr>
                            </thead>
                            <tbody>
                              {payments.map((p, idx) => (
                                <tr key={p.id || idx}>
                                  <td className="border border-stone-200 px-2 py-1.5">{formatDisplayDate(p.date || '')}</td>
                                  <td className="border border-stone-200 px-2 py-1.5">{p.method || '—'}</td>
                                  <td className="border border-stone-200 px-2 py-1.5 text-right font-bold tabular-nums">
                                    {formatBDT(Number(p.amount || 0))}
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              );
            })()}
          </div>,
          document.body
        )}
    </div>
  );
};
