import React, { useMemo, useState } from 'react';
import {
  Search,
  X,
  Plus,
  Eye,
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
  Filter
} from 'lucide-react';
import { useAdmin } from '../context/AdminContext';
import { extractItemType, extractItemGroup } from '../utils/drillDownHelpers';
import { Badge, Button, Card, CardContent, Input } from '@/components/ui';
import type { HajiFinanceRecord, InquiryItem } from '../types';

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
  const { inquiries, hajiFinanceRecords, openInquiryModal, canSubAdminAdd } = useAdmin();

  const [searchTerm, setSearchTerm] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<'all' | 'hajj' | 'umrah' | 'primary'>('all');
  const [groupFilter, setGroupFilter] = useState<string>('all');
  const [paymentFilter, setPaymentFilter] = useState<'all' | 'paid' | 'due' | 'unpaid'>('all');
  const [sortBy, setSortBy] = useState<HajiListSortKey>('date');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');
  const [expandedId, setExpandedId] = useState<string | null>(null);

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
      const g = (extractItemGroup(h) || h.selectedGroup || '').trim();
      if (g) set.add(g);
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'bn'));
  }, [allHajis]);

  const filteredAndSorted = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();

    const filtered = allHajis.filter((h) => {
      const cat = getItemCategory(h);
      const group = (extractItemGroup(h) || h.selectedGroup || '').trim();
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
          const ga = (extractItemGroup(a) || a.selectedGroup || 'zzz').trim();
          const gb = (extractItemGroup(b) || b.selectedGroup || 'zzz').trim();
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
  }, [allHajis, searchTerm, categoryFilter, groupFilter, paymentFilter, sortBy, sortDir, financeByKey]);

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
      {/* Top Action Header */}
      <div className="bg-[#0d221c] text-white rounded-2xl px-4 sm:px-5 py-4 border border-[#DCB473]/30 shadow-sm flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-[#DCB473] text-[#0d221c] flex items-center justify-center shrink-0">
            <Users className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-lg sm:text-xl font-black tracking-tight text-white">
              Haji List
            </h2>
            <p className="text-xs text-stone-300">
              মোট {filteredAndSorted.length} জন প্রদর্শিত (মূল হজ {counts.hajj} · ওমরাহ্ {counts.umrah} · Primary {counts.primary})
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {hasActiveFilters && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleResetFilters}
              className="border-[#DCB473]/40 bg-transparent text-white hover:bg-white/10 hover:text-white"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>রিসেট</span>
            </Button>
          )}
          {canSubAdminAdd('haji-registrations') && (
            <Button
              type="button"
              variant="gold"
              onClick={() => openInquiryModal('new-haji')}
              className="font-bold"
            >
              <Plus className="w-4 h-4" />
              <span>নতুন হাজী যোগ করুন</span>
            </Button>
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

      {/* Search, Filter & Sort Toolbar */}
      <Card className="border-stone-200 bg-white py-0">
        <CardContent className="p-4 space-y-3">
          {/* Row 1: Search */}
          <div className="relative">
            <Search className="w-4 h-4 text-stone-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <Input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="নাম, আইডি, পাসপোর্ট, NID, মোবাইল, গ্রুপ বা ঠিকানা দিয়ে খুঁজুন..."
              className="pl-10 pr-9 h-10 bg-white border-stone-200 text-[#0d221c] focus-visible:border-[#0d221c] focus-visible:ring-[#0d221c]/20"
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

          {/* Row 2: Filters & Sort */}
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

          {/* Quick Sort Pills */}
          <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-stone-100">
            <span className="text-[11px] font-bold text-stone-500 mr-1">দ্রুত সর্ট:</span>
            {(['date', 'category', 'group', 'id', 'name'] as HajiListSortKey[]).map((key) => {
              const active = sortBy === key;
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => handleHeaderSort(key)}
                  className={`px-2.5 py-1 rounded-md text-xs font-bold inline-flex items-center gap-1 transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#0d221c] text-[#DCB473]'
                      : 'bg-stone-100 text-[#0d221c] hover:bg-stone-200'
                  }`}
                >
                  <span className="capitalize">{key}</span>
                  {active && (
                    sortDir === 'asc' ? (
                      <ArrowUp className="w-3 h-3" />
                    ) : (
                      <ArrowDown className="w-3 h-3" />
                    )
                  )}
                </button>
              );
            })}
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
                    <th className="py-3 px-4 font-bold text-center">তথ্য</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100">
                  {filteredAndSorted.map((h) => {
                    const cat = getItemCategory(h);
                    const group = (extractItemGroup(h) || h.selectedGroup || '—').trim();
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
                          <td className="py-3 px-4 text-center whitespace-nowrap">
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => setExpandedId(isExpanded ? null : h.id)}
                                className="p-1.5 rounded-lg bg-stone-100 hover:bg-[#DCB473]/25 text-[#0d221c] transition-colors cursor-pointer"
                                title="সম্পূর্ণ তথ্য দেখুন"
                                aria-label="Toggle full details"
                              >
                                {isExpanded ? (
                                  <ChevronUp className="w-3.5 h-3.5" />
                                ) : (
                                  <ChevronDown className="w-3.5 h-3.5" />
                                )}
                              </button>
                              <button
                                type="button"
                                onClick={() => openInquiryModal(h)}
                                className="p-1.5 rounded-lg bg-[#0d221c] hover:bg-[#0f2922] text-[#DCB473] transition-colors cursor-pointer"
                                title="প্রোফাইল খুলুন ও এডিট করুন"
                                aria-label="Open profile"
                              >
                                <Eye className="w-3.5 h-3.5" />
                              </button>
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
                const group = (extractItemGroup(h) || h.selectedGroup || '—').trim();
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

                    <div className="flex items-center justify-between pt-2 border-t border-stone-100 gap-2">
                      <div className="flex items-center gap-3 text-xs tabular-nums">
                        <span className="font-bold text-emerald-700">জমা: {formatBDT(paid)}</span>
                        <span className="font-bold text-rose-700">বকেয়া: {formatBDT(due)}</span>
                      </div>
                      <Button
                        type="button"
                        size="sm"
                        onClick={() => openInquiryModal(h)}
                        className="bg-[#0d221c] hover:bg-[#0f2922] text-[#DCB473]"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        <span>দেখুন</span>
                      </Button>
                    </div>
                  </div>
                );
              })}
            </div>
          </>
        )}
      </Card>
    </div>
  );
};
