import React, { useMemo, useState } from 'react';
import {
  Compass,
  Users,
  Wallet,
  AlertCircle,
  Search,
  ArrowUpRight,
  Building2,
  User,
  Plus,
  X,
  Calendar,
  Package
} from 'lucide-react';
import { useAdmin } from '../context/AdminContext';
import { stripUntouchedDefaultExpenses } from '../data/defaultFinanceData';
import { smartFilterHajis } from '../utils/hajiSearch';
import {
  extractItemType,
  extractItemGroup,
  extractItemYear,
  normalizeBengaliYear
} from '../utils/drillDownHelpers';
import type { HajiFinanceRecord, InquiryItem } from '../types';

interface AdminOverviewDashboardProps {
  onNavigateTab: (tab: 'finance' | 'haji-registrations' | 'haji-list') => void;
  onOpenRegistrationView?: (view: 'hajj' | 'umrah' | 'primary') => void;
  canViewFinance?: boolean;
  canViewRegistrations?: boolean;
}

const formatBDT = (amount: number): string =>
  `৳ ${Math.round(amount || 0).toLocaleString('en-IN')}`;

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

export const AdminOverviewDashboard: React.FC<AdminOverviewDashboardProps> = ({
  onNavigateTab,
  onOpenRegistrationView,
  canViewFinance = true,
  canViewRegistrations = true
}) => {
  const {
    inquiries,
    kafelaGroups,
    hajiFinanceRecords,
    officeExpenses,
    getFinanceSummary,
    openInquiryModal,
    canSubAdminAdd
  } = useAdmin();

  const [searchTerm, setSearchTerm] = useState<string>('');
  const [searchFocused, setSearchFocused] = useState(false);
  const [selectedReportYear, setSelectedReportYear] = useState<string>('all');
  const [selectedReportType, setSelectedReportType] = useState<'all' | 'hajj' | 'umrah'>('all');

  const allHajiRegistrations = useMemo(
    () => inquiries.filter(isHajiOrUmrahItem),
    [inquiries]
  );
  const allPrimaryRegistrations = useMemo(
    () => inquiries.filter(isPrimaryHajiItem),
    [inquiries]
  );

  const getHajiPhoto = (h?: InquiryItem | null): string | undefined =>
    h?.photoUrl?.trim() || h?.pilgrimPhoto?.trim() || h?.idCardData?.photoUrl?.trim() || undefined;

  const totalHajjCount = useMemo(
    () => allHajiRegistrations.filter((h) => extractItemType(h) === 'hajj').length,
    [allHajiRegistrations]
  );
  const totalUmrahCount = useMemo(
    () => allHajiRegistrations.filter((h) => extractItemType(h) === 'umrah').length,
    [allHajiRegistrations]
  );
  const primaryPendingCount = useMemo(
    () => allPrimaryRegistrations.filter((p) => p.status === 'pending').length,
    [allPrimaryRegistrations]
  );

  const quickSearch = useMemo(
    () =>
      smartFilterHajis(allHajiRegistrations, searchTerm, (h) => ({
        nameBn: h.nameBn,
        nameEn: h.nameEn || h.englishName,
        name: h.name,
        hajiUserId: h.hajiUserId,
        registrationRef: h.registrationRef,
        passportNo: h.passportNo,
        nidNo: h.nidNo || h.passportOrNid,
        phone: h.phone
      })),
    [allHajiRegistrations, searchTerm]
  );

  const summary = useMemo(
    () => getFinanceSummary('all'),
    [getFinanceSummary, hajiFinanceRecords, officeExpenses]
  );

  const collectionRate =
    summary.grandTotalContract > 0
      ? Math.min(100, (summary.grandTotalDeposited / summary.grandTotalContract) * 100)
      : 0;

  // Build Active Package & Year-wise Financial Report
  const packageReports = useMemo(() => {
    interface PackageReportRow {
      key: string;
      packageName: string;
      year: string;
      seasonLabel: string;
      type: 'hajj' | 'umrah';
      leader?: string;
      maxCapacity?: number;
      departureLabel?: string;
      pilgrimCount: number;
      totalContract: number;
      totalDeposited: number;
      totalDue: number;
      totalExpense: number;
    }

    const inquiryById = new Map<string, InquiryItem>();
    const inquiryByUid = new Map<string, InquiryItem>();
    const inquiryByRef = new Map<string, InquiryItem>();
    inquiries.forEach((inq) => {
      if (inq.id) inquiryById.set(inq.id, inq);
      if (inq.hajiUserId) inquiryByUid.set(inq.hajiUserId.trim().toLowerCase(), inq);
      if (inq.registrationRef) inquiryByRef.set(inq.registrationRef.trim().toLowerCase(), inq);
    });

    const findLinkedInquiry = (rec: HajiFinanceRecord): InquiryItem | undefined =>
      (rec.inquiryId ? inquiryById.get(rec.inquiryId) : undefined) ||
      (rec.hajiUserId ? inquiryByUid.get(rec.hajiUserId.trim().toLowerCase()) : undefined) ||
      (rec.registrationRef ? inquiryByRef.get(rec.registrationRef.trim().toLowerCase()) : undefined);

    const groupMetaByName = new Map<
      string,
      { leader?: string; maxCapacity?: number; departureLabel?: string; type?: 'hajj' | 'umrah' | 'both' }
    >();
    kafelaGroups.forEach((g) => {
      if (!g.name) return;
      groupMetaByName.set(g.name.trim().toLowerCase(), {
        leader: g.leader,
        maxCapacity: g.maxCapacity,
        departureLabel: g.departureMonth || g.departureDate,
        type: g.type
      });
    });

    const map = new Map<string, PackageReportRow>();
    const coveredInquiryIds = new Set<string>();

    const ensureRow = (
      packageName: string,
      year: string,
      type: 'hajj' | 'umrah',
      seasonHint?: string
    ): PackageReportRow => {
      const cleanName = packageName.trim() || (type === 'umrah' ? 'ওমরাহ্ প্যাকেজ' : 'মূল হজ প্যাকেজ');
      const cleanYear = normalizeBengaliYear(year || seasonHint || cleanName);
      const key = `${cleanYear}::${cleanName.toLowerCase()}::${type}`;
      let row = map.get(key);
      if (!row) {
        const meta = groupMetaByName.get(cleanName.toLowerCase());
        row = {
          key,
          packageName: cleanName,
          year: cleanYear,
          seasonLabel: seasonHint?.trim() || `${cleanYear}`,
          type,
          leader: meta?.leader,
          maxCapacity: meta?.maxCapacity,
          departureLabel: meta?.departureLabel,
          pilgrimCount: 0,
          totalContract: 0,
          totalDeposited: 0,
          totalDue: 0,
          totalExpense: 0
        };
        map.set(key, row);
      }
      return row;
    };

    // 1. Aggregate from Finance Records (authoritative monetary numbers)
    hajiFinanceRecords.forEach((rec) => {
      const linked = findLinkedInquiry(rec);
      if (linked?.id) coveredInquiryIds.add(linked.id);
      if (rec.inquiryId) coveredInquiryIds.add(rec.inquiryId);

      const type: 'hajj' | 'umrah' = rec.hajiType === 'umrah' ? 'umrah' : 'hajj';
      const groupName = extractItemGroup(linked || rec, inquiries, kafelaGroups);
      const displayName =
        groupName && groupName !== 'সাধারণ / আনঅ্যাসাইন্ড গ্রুপ'
          ? groupName
          : (rec.packageName || linked?.serviceName || (type === 'umrah' ? 'ওমরাহ্ প্যাকেজ' : 'মূল হজ প্যাকেজ')).trim();
      const year = extractItemYear(rec) || extractItemYear(linked || rec);
      const seasonHint = rec.yearSeason?.trim() || year;
      const realExpense = stripUntouchedDefaultExpenses(rec.expenses).reduce(
        (sum, item) => sum + (Number(item.amount) || 0),
        0
      );

      const row = ensureRow(displayName, year, type, seasonHint);
      row.pilgrimCount += 1;
      row.totalContract += Number(rec.finalTotalAmount || 0);
      row.totalDeposited += Number(rec.totalDeposited || 0);
      row.totalDue += Number(rec.dueAmount || 0);
      row.totalExpense += realExpense;
    });

    // 2. Include any registered Hajis not yet in hajiFinanceRecords
    allHajiRegistrations.forEach((inq) => {
      if (coveredInquiryIds.has(inq.id)) return;
      const type = extractItemType(inq);
      const groupName = extractItemGroup(inq, inquiries, kafelaGroups);
      const displayName =
        groupName && groupName !== 'সাধারণ / আনঅ্যাসাইন্ড গ্রুপ'
          ? groupName
          : (inq.serviceName || (type === 'umrah' ? 'ওমরাহ্ প্যাকেজ' : 'মূল হজ প্যাকেজ')).trim();
      const year = extractItemYear(inq);
      const contract = Number(inq.finalTotalAmount || 0);
      const paid = Number(inq.paidAmount || 0);
      const due = inq.dueAmount !== undefined ? Number(inq.dueAmount || 0) : Math.max(0, contract - paid);

      const row = ensureRow(displayName, year, type, year);
      row.pilgrimCount += 1;
      row.totalContract += contract;
      row.totalDeposited += paid;
      row.totalDue += due;
    });

    // 3. Ensure active kafelaGroups appear even if 0 pilgrims are registered yet
    kafelaGroups.forEach((g) => {
      if (!g.name?.trim()) return;
      const lowerName = g.name.trim().toLowerCase();
      const alreadyExists = Array.from(map.values()).some(
        (r) => r.packageName.toLowerCase() === lowerName
      );
      if (alreadyExists) return;
      const inferredYear = normalizeBengaliYear(`${g.name} ${g.departureDate || ''} ${g.departureMonth || ''}`);
      const inferredType: 'hajj' | 'umrah' = g.type === 'umrah' ? 'umrah' : 'hajj';
      ensureRow(g.name, inferredYear, inferredType, g.departureMonth || inferredYear);
    });

    return Array.from(map.values()).sort((a, b) => {
      if (b.year !== a.year) return b.year.localeCompare(a.year, 'bn');
      if (b.pilgrimCount !== a.pilgrimCount) return b.pilgrimCount - a.pilgrimCount;
      return a.packageName.localeCompare(b.packageName, 'bn');
    });
  }, [inquiries, kafelaGroups, hajiFinanceRecords, allHajiRegistrations]);

  const availableReportYears = useMemo(() => {
    const years = Array.from(new Set(packageReports.map((r) => r.year)));
    return years.sort((a, b) => b.localeCompare(a, 'bn'));
  }, [packageReports]);

  const filteredPackageReports = useMemo(() => {
    return packageReports.filter((r) => {
      if (selectedReportYear !== 'all' && r.year !== selectedReportYear) return false;
      if (selectedReportType !== 'all' && r.type !== selectedReportType) return false;
      return true;
    });
  }, [packageReports, selectedReportYear, selectedReportType]);

  const filteredReportTotals = useMemo(() => {
    return filteredPackageReports.reduce(
      (acc, r) => ({
        pilgrims: acc.pilgrims + r.pilgrimCount,
        contract: acc.contract + r.totalContract,
        deposited: acc.deposited + r.totalDeposited,
        due: acc.due + r.totalDue,
        expense: acc.expense + r.totalExpense
      }),
      { pilgrims: 0, contract: 0, deposited: 0, due: 0, expense: 0 }
    );
  }, [filteredPackageReports]);

  return (
    <div className="space-y-5 motion-tab-enter">
      {/* 1. Header Bar: Add Haji Button + Smart Search */}
      <div className="bg-[#0d221c] text-white rounded-2xl px-4 sm:px-5 py-3.5 sm:py-4 border border-[#DCB473]/30 shadow-sm flex flex-col sm:flex-row sm:items-center gap-2.5">
        {canSubAdminAdd('haji-registrations') && (
          <button
            type="button"
            onClick={() => openInquiryModal('new-haji')}
            className="px-4 py-2.5 bg-gradient-to-r from-[#DCB473] to-[#C99C53] hover:from-[#c99c53] hover:to-[#b88c42] text-[#0f2922] font-black rounded-xl text-xs sm:text-sm flex items-center justify-center gap-2 shadow-md transition-all cursor-pointer shrink-0"
          >
            <Plus className="w-4 h-4" />
            <span>নতুন হাজী যোগ করুন</span>
          </button>
        )}

        <div className="relative flex-1 min-w-[200px]">
          <Search className="w-4 h-4 text-stone-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchTerm}
            onFocus={() => setSearchFocused(true)}
            onBlur={() => setTimeout(() => setSearchFocused(false), 180)}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="হাজীর নাম বা আইডি / পাসপোর্ট / মোবাইল দিয়ে খুঁজুন..."
            className="w-full pl-10 pr-9 py-2.5 text-xs sm:text-sm rounded-xl border border-[#DCB473]/40 bg-white text-stone-900 placeholder:text-stone-400 focus:outline-none focus:ring-2 focus:ring-[#DCB473] shadow-xs"
          />
          {searchTerm && (
            <button
              type="button"
              onClick={() => setSearchTerm('')}
              aria-label="সার্চ মুছুন"
              className="absolute right-3 top-1/2 -translate-y-1/2 text-stone-400 hover:text-stone-700 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          )}

          {searchFocused && searchTerm.trim() && (
            <div className="absolute left-0 right-0 top-full mt-2 bg-white text-stone-900 rounded-2xl shadow-2xl border border-stone-200 z-40 max-h-80 overflow-y-auto divide-y divide-stone-100">
              {quickSearch.results.length === 0 ? (
                <p className="p-4 text-center text-xs font-bold text-stone-400">
                  কোনো হাজী পাওয়া যায়নি
                </p>
              ) : (
                quickSearch.results.slice(0, 8).map((h) => {
                  const photo = getHajiPhoto(h);
                  return (
                    <button
                      key={h.id}
                      type="button"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => {
                        setSearchFocused(false);
                        openInquiryModal(h);
                      }}
                      className="w-full p-3 flex items-center gap-3 hover:bg-emerald-50/70 transition-colors text-left cursor-pointer"
                    >
                      {photo ? (
                        <img
                          src={photo}
                          alt={h.nameBn || h.name || 'হাজী'}
                          className="w-9 h-9 rounded-full object-cover border border-[#DCB473]/70 shrink-0"
                        />
                      ) : (
                        <div className="w-9 h-9 rounded-full bg-emerald-50 border border-emerald-200 flex items-center justify-center text-emerald-700 shrink-0">
                          <User className="w-4 h-4" />
                        </div>
                      )}
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-bold text-stone-900 truncate">
                          {h.nameBn || h.name || h.nameEn || h.englishName || '—'}
                        </p>
                        <p className="text-[11px] font-mono text-emerald-700 truncate">
                          {h.hajiUserId || h.registrationRef || '—'}
                          {h.phone ? ` · ${h.phone}` : ''}
                        </p>
                      </div>
                      <ArrowUpRight className="w-4 h-4 text-stone-400 shrink-0" />
                    </button>
                  );
                })
              )}
            </div>
          )}
        </div>
      </div>

      {/* 2. Quick 3-Card Selector (মূল হজ / ওমরাহ্ হজ / Primary Haji) */}
      {canViewRegistrations && (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <button
            type="button"
            onClick={() =>
              onOpenRegistrationView
                ? onOpenRegistrationView('hajj')
                : onNavigateTab('haji-registrations')
            }
            className="group text-left bg-gradient-to-br from-amber-50 via-white to-amber-50/40 border-2 border-amber-300/90 hover:border-[#0d221c] hover:shadow-md rounded-2xl p-5 transition-all cursor-pointer flex items-center justify-between gap-3"
          >
            <div className="flex items-center gap-3.5 min-w-0">
              <div className="w-12 h-12 rounded-2xl bg-[#0d221c] text-[#DCB473] flex items-center justify-center font-black text-xl shrink-0">
                ১
              </div>
              <div className="min-w-0">
                <p className="text-base font-black text-[#0d221c] truncate">মূল হজ</p>
                <p className="text-xs font-bold text-amber-800 mt-0.5">{totalHajjCount} জন</p>
              </div>
            </div>
            <ArrowUpRight className="w-5 h-5 text-amber-700 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform shrink-0" />
          </button>

          <button
            type="button"
            onClick={() =>
              onOpenRegistrationView
                ? onOpenRegistrationView('umrah')
                : onNavigateTab('haji-registrations')
            }
            className="group text-left bg-gradient-to-br from-emerald-50 via-white to-emerald-50/40 border-2 border-emerald-300/90 hover:border-emerald-700 hover:shadow-md rounded-2xl p-5 transition-all cursor-pointer flex items-center justify-between gap-3"
          >
            <div className="flex items-center gap-3.5 min-w-0">
              <div className="w-12 h-12 rounded-2xl bg-emerald-700 text-white flex items-center justify-center font-black text-xl shrink-0">
                ২
              </div>
              <div className="min-w-0">
                <p className="text-base font-black text-emerald-950 truncate">ওমরাহ্ হজ</p>
                <p className="text-xs font-bold text-emerald-700 mt-0.5">{totalUmrahCount} জন</p>
              </div>
            </div>
            <ArrowUpRight className="w-5 h-5 text-emerald-700 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform shrink-0" />
          </button>

          <button
            type="button"
            onClick={() =>
              onOpenRegistrationView
                ? onOpenRegistrationView('primary')
                : onNavigateTab('haji-registrations')
            }
            className="group text-left bg-gradient-to-br from-teal-50 via-white to-stone-50 border-2 border-teal-300/90 hover:border-[#0d221c] hover:shadow-md rounded-2xl p-5 transition-all cursor-pointer flex items-center justify-between gap-3"
          >
            <div className="flex items-center gap-3.5 min-w-0">
              <div className="w-12 h-12 rounded-2xl bg-teal-700 text-[#E5C97B] flex items-center justify-center font-black text-xl shrink-0">
                ৩
              </div>
              <div className="min-w-0">
                <p className="text-base font-black text-[#0d221c] truncate">Primary Haji</p>
                <p className="text-xs font-bold text-teal-800 mt-0.5">
                  {allPrimaryRegistrations.length} জন
                  {primaryPendingCount > 0 ? ` · ${primaryPendingCount} নতুন` : ''}
                </p>
              </div>
            </div>
            <ArrowUpRight className="w-5 h-5 text-teal-700 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform shrink-0" />
          </button>
        </div>
      )}

      {/* 3. Hero KPI Cards (3 big clean numbers) */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        {canViewRegistrations && (
          <button
            type="button"
            onClick={() => onNavigateTab('haji-list')}
            className="text-left bg-white rounded-2xl p-5 border border-stone-200 hover:border-[#0d221c]/40 shadow-xs flex flex-col justify-between transition-all cursor-pointer group"
          >
            <div className="flex items-center justify-between w-full">
              <span className="text-xs font-bold text-stone-500">মোট হাজী</span>
              <Users className="w-4 h-4 text-emerald-700" />
            </div>
            <p className="text-3xl font-black text-[#0d221c] mt-2 tabular-nums">
              {totalHajjCount + totalUmrahCount}
            </p>
            <p className="text-xs font-semibold text-stone-500 mt-1 flex items-center justify-between w-full">
              <span>হজ {totalHajjCount} · ওমরাহ্ {totalUmrahCount}</span>
              <ArrowUpRight className="w-3.5 h-3.5 text-emerald-700 opacity-70 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform" />
            </p>
          </button>
        )}

        {canViewFinance && (
          <>
            <div className="bg-white rounded-2xl p-5 border border-emerald-200 shadow-xs flex flex-col justify-between">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-emerald-700">মোট জমা</span>
                <Wallet className="w-4 h-4 text-emerald-600" />
              </div>
              <p className="text-2xl font-black text-emerald-700 mt-2 tabular-nums truncate">
                {formatBDT(summary.grandTotalDeposited)}
              </p>
              <div className="mt-2 h-1.5 w-full bg-emerald-100 rounded-full overflow-hidden">
                <div
                  className="h-full bg-emerald-600 rounded-full transition-all"
                  style={{ width: `${collectionRate}%` }}
                />
              </div>
            </div>

            <div className="bg-white rounded-2xl p-5 border border-rose-200 shadow-xs flex flex-col justify-between">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-rose-700">মোট বকেয়া</span>
                <AlertCircle className="w-4 h-4 text-rose-600" />
              </div>
              <p className="text-2xl font-black text-rose-700 mt-2 tabular-nums truncate">
                {formatBDT(summary.grandTotalDue)}
              </p>
              <p className="text-xs font-semibold text-stone-500 mt-1 tabular-nums">
                ধার্য {formatBDT(summary.grandTotalContract)}
              </p>
            </div>
          </>
        )}
      </div>

      {/* 4. Compact 3-Column Financial Snapshot */}
      {canViewFinance && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="bg-white rounded-2xl p-4 border border-stone-200 shadow-xs space-y-2">
            <div className="flex items-center justify-between pb-1.5 border-b border-stone-100">
              <span className="text-xs font-black text-[#0d221c] flex items-center gap-1.5">
                <Compass className="w-3.5 h-3.5 text-amber-600" />
                মূল হজ
              </span>
              <span className="text-[11px] font-bold text-stone-500">
                {summary.totalHajjPilgrims} জন
              </span>
            </div>
            <div className="grid grid-cols-2 gap-y-1 text-xs tabular-nums">
              <span className="text-stone-500">জমা</span>
              <span className="text-right font-bold text-emerald-700">
                {formatBDT(summary.hajjTotalDeposited)}
              </span>
              <span className="text-stone-500">বকেয়া</span>
              <span className="text-right font-bold text-rose-700">
                {formatBDT(summary.hajjTotalDue)}
              </span>
              <span className="text-stone-500">ব্যয়</span>
              <span className="text-right font-bold text-amber-800">
                {formatBDT(summary.hajjTotalExpense)}
              </span>
            </div>
          </div>

          <div className="bg-white rounded-2xl p-4 border border-stone-200 shadow-xs space-y-2">
            <div className="flex items-center justify-between pb-1.5 border-b border-stone-100">
              <span className="text-xs font-black text-[#0d221c] flex items-center gap-1.5">
                <Users className="w-3.5 h-3.5 text-emerald-700" />
                ওমরাহ্ হজ
              </span>
              <span className="text-[11px] font-bold text-stone-500">
                {summary.totalUmrahPilgrims} জন
              </span>
            </div>
            <div className="grid grid-cols-2 gap-y-1 text-xs tabular-nums">
              <span className="text-stone-500">জমা</span>
              <span className="text-right font-bold text-emerald-700">
                {formatBDT(summary.umrahTotalDeposited)}
              </span>
              <span className="text-stone-500">বকেয়া</span>
              <span className="text-right font-bold text-rose-700">
                {formatBDT(summary.umrahTotalDue)}
              </span>
              <span className="text-stone-500">ব্যয়</span>
              <span className="text-right font-bold text-amber-800">
                {formatBDT(summary.umrahTotalExpense)}
              </span>
            </div>
          </div>

          <div className="bg-white rounded-2xl p-4 border border-stone-200 shadow-xs space-y-2">
            <div className="flex items-center justify-between pb-1.5 border-b border-stone-100">
              <span className="text-xs font-black text-[#0d221c] flex items-center gap-1.5">
                <Building2 className="w-3.5 h-3.5 text-[#b3873a]" />
                অন্যান্য
              </span>
              <span className="text-[11px] font-bold text-stone-500">
                {officeExpenses.length} এন্ট্রি
              </span>
            </div>
            <div className="grid grid-cols-2 gap-y-1 text-xs tabular-nums">
              <span className="text-stone-500">আয়</span>
              <span className="text-right font-bold text-emerald-700">
                {formatBDT(summary.totalOtherIncome)}
              </span>
              <span className="text-stone-500">ব্যয়</span>
              <span className="text-right font-bold text-rose-700">
                {formatBDT(summary.totalOtherExpense)}
              </span>
              <span className="text-stone-500">স্থিতি</span>
              <span
                className={`text-right font-bold ${
                  summary.netOtherBalance >= 0 ? 'text-[#0d221c]' : 'text-rose-700'
                }`}
              >
                {formatBDT(summary.netOtherBalance)}
              </span>
            </div>
          </div>
        </div>
      )}

      {/* 5. Active Packages & Year-wise Financial Report */}
      {(canViewFinance || canViewRegistrations) && (
        <section
          aria-labelledby="active-package-report-heading"
          className="bg-white rounded-2xl border border-stone-200 shadow-xs overflow-hidden"
        >
          {/* Header + Year/Type Filters */}
          <div className="p-4 sm:p-5 border-b border-stone-200 bg-gradient-to-r from-[#0d221c] to-[#163a30] text-white space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-9 h-9 rounded-xl bg-[#DCB473] text-[#0d221c] flex items-center justify-center shrink-0">
                  <Package className="w-4.5 h-4.5" />
                </div>
                <div className="min-w-0">
                  <h3
                    id="active-package-report-heading"
                    className="text-sm sm:text-base font-black text-white leading-snug"
                  >
                    চলমান প্যাকেজ ও সালভিত্তিক আর্থিক রিপোর্ট
                  </h3>
                  <p className="text-[11px] text-stone-300">
                    বর্তমান চালু প্যাকেজসমূহ, প্যাকেজ সাল এবং প্রতিটি প্যাকেজের আর্থিক হিসাব
                  </p>
                </div>
              </div>

              <span className="inline-flex items-center gap-1.5 self-start sm:self-auto px-3 py-1 rounded-full bg-white/10 border border-[#DCB473]/40 text-[#DCB473] text-[11px] font-bold shrink-0">
                <Calendar className="w-3.5 h-3.5" />
                <span>মোট {filteredPackageReports.length}টি প্যাকেজ</span>
              </span>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 pt-2 border-t border-white/10">
              {/* Year Filter Chips */}
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setSelectedReportYear('all')}
                  className={`px-3 py-1 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                    selectedReportYear === 'all'
                      ? 'bg-[#DCB473] text-[#0d221c]'
                      : 'bg-white/10 text-stone-200 hover:bg-white/20'
                  }`}
                >
                  সকল সাল
                </button>
                {availableReportYears.map((yr) => (
                  <button
                    key={yr}
                    type="button"
                    onClick={() => setSelectedReportYear(yr)}
                    className={`px-3 py-1 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                      selectedReportYear === yr
                        ? 'bg-[#DCB473] text-[#0d221c]'
                        : 'bg-white/10 text-stone-200 hover:bg-white/20'
                    }`}
                  >
                    {yr}
                  </button>
                ))}
              </div>

              {/* Type Filter Chips */}
              <div className="flex items-center gap-1.5">
                {(
                  [
                    { id: 'all', label: 'সব' },
                    { id: 'hajj', label: 'মূল হজ' },
                    { id: 'umrah', label: 'ওমরাহ্' }
                  ] as const
                ).map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setSelectedReportType(t.id)}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-colors cursor-pointer ${
                      selectedReportType === t.id
                        ? 'bg-emerald-500 text-white'
                        : 'bg-white/10 text-stone-200 hover:bg-white/20'
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Selected Year Summary Strip */}
          {canViewFinance && filteredPackageReports.length > 0 && (
            <div className="px-4 sm:px-5 py-3 bg-stone-50 border-b border-stone-200 grid grid-cols-2 sm:grid-cols-5 gap-3 text-xs tabular-nums">
              <div>
                <span className="text-[11px] text-stone-500 block font-semibold">
                  মোট হাজী ({selectedReportYear === 'all' ? 'সব সাল' : selectedReportYear})
                </span>
                <b className="text-sm font-black text-[#0d221c]">{filteredReportTotals.pilgrims} জন</b>
              </div>
              <div>
                <span className="text-[11px] text-stone-500 block font-semibold">মোট ধার্য</span>
                <b className="text-sm font-black text-stone-800">{formatBDT(filteredReportTotals.contract)}</b>
              </div>
              <div>
                <span className="text-[11px] text-emerald-700 block font-semibold">মোট জমা</span>
                <b className="text-sm font-black text-emerald-700">{formatBDT(filteredReportTotals.deposited)}</b>
              </div>
              <div>
                <span className="text-[11px] text-rose-700 block font-semibold">মোট বকেয়া</span>
                <b className="text-sm font-black text-rose-700">{formatBDT(filteredReportTotals.due)}</b>
              </div>
              <div>
                <span className="text-[11px] text-amber-800 block font-semibold">মোট ব্যয়</span>
                <b className="text-sm font-black text-amber-800">{formatBDT(filteredReportTotals.expense)}</b>
              </div>
            </div>
          )}

          {/* Package Report Cards */}
          {filteredPackageReports.length === 0 ? (
            <div className="p-8 text-center text-xs font-bold text-stone-400">
              নির্বাচিত সাল বা ক্যাটাগরিতে কোনো চলমান প্যাকেজ পাওয়া যায়নি।
            </div>
          ) : (
            <div className="p-4 sm:p-5 grid grid-cols-1 md:grid-cols-2 gap-4">
              {filteredPackageReports.map((pkg) => {
                const pkgRate =
                  pkg.totalContract > 0
                    ? Math.min(100, Math.round((pkg.totalDeposited / pkg.totalContract) * 100))
                    : 0;
                const isHajj = pkg.type === 'hajj';

                return (
                  <article
                    key={pkg.key}
                    className={`rounded-2xl border p-4 sm:p-5 flex flex-col justify-between gap-3.5 transition-shadow hover:shadow-md ${
                      isHajj
                        ? 'border-amber-200/90 bg-gradient-to-br from-amber-50/35 via-white to-white'
                        : 'border-emerald-200/90 bg-gradient-to-br from-emerald-50/35 via-white to-white'
                    }`}
                  >
                    {/* Card Top: Title + Badges */}
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0 space-y-1.5">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10.5px] font-bold ${
                              isHajj
                                ? 'bg-amber-100 text-amber-900 border border-amber-200'
                                : 'bg-emerald-100 text-emerald-800 border border-emerald-200'
                            }`}
                          >
                            {isHajj ? 'মূল হজ' : 'ওমরাহ্ হজ'}
                          </span>
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10.5px] font-bold bg-[#0d221c] text-[#DCB473]">
                            <Calendar className="w-3 h-3" />
                            <span>প্যাকেজ সাল: {pkg.year}</span>
                          </span>
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10.5px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                            চলমান
                          </span>
                        </div>

                        <h4 className="text-sm sm:text-base font-black text-[#0d221c] leading-snug break-words">
                          {pkg.packageName}
                        </h4>

                        {(pkg.leader || pkg.departureLabel) && (
                          <p className="text-[11px] text-stone-500">
                            {pkg.leader ? `মোয়াল্লেম/গাইড: ${pkg.leader}` : ''}
                            {pkg.leader && pkg.departureLabel ? ' · ' : ''}
                            {pkg.departureLabel ? `সময়সূচি: ${pkg.departureLabel}` : ''}
                          </p>
                        )}
                      </div>

                      <div className="text-right shrink-0 bg-stone-50 border border-stone-200 rounded-xl px-2.5 py-1.5">
                        <span className="block text-base sm:text-lg font-black text-[#0d221c] leading-none tabular-nums">
                          {pkg.pilgrimCount}
                        </span>
                        <span className="text-[10px] font-bold text-stone-500">
                          {pkg.maxCapacity ? `/ ${pkg.maxCapacity} আসন` : 'জন হাজী'}
                        </span>
                      </div>
                    </div>

                    {/* Financial Numbers Grid */}
                    {canViewFinance && (
                      <div className="space-y-2.5 pt-2.5 border-t border-stone-100">
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs tabular-nums">
                          <div className="bg-stone-50 rounded-xl p-2 border border-stone-100">
                            <span className="block text-[10px] font-semibold text-stone-500">ধার্য</span>
                            <b className="text-xs sm:text-[13px] font-black text-stone-900 block truncate">
                              {formatBDT(pkg.totalContract)}
                            </b>
                          </div>
                          <div className="bg-emerald-50/70 rounded-xl p-2 border border-emerald-100">
                            <span className="block text-[10px] font-semibold text-emerald-700">জমা</span>
                            <b className="text-xs sm:text-[13px] font-black text-emerald-700 block truncate">
                              {formatBDT(pkg.totalDeposited)}
                            </b>
                          </div>
                          <div className="bg-rose-50/70 rounded-xl p-2 border border-rose-100">
                            <span className="block text-[10px] font-semibold text-rose-700">বকেয়া</span>
                            <b className="text-xs sm:text-[13px] font-black text-rose-700 block truncate">
                              {formatBDT(pkg.totalDue)}
                            </b>
                          </div>
                          <div className="bg-amber-50/70 rounded-xl p-2 border border-amber-100">
                            <span className="block text-[10px] font-semibold text-amber-800">ব্যয়</span>
                            <b className="text-xs sm:text-[13px] font-black text-amber-800 block truncate">
                              {formatBDT(pkg.totalExpense)}
                            </b>
                          </div>
                        </div>

                        {/* Collection Rate Bar */}
                        <div className="flex items-center gap-2.5">
                          <div className="flex-1 h-1.5 bg-stone-200 rounded-full overflow-hidden">
                            <div
                              className="h-full bg-emerald-600 rounded-full transition-all"
                              style={{ width: `${pkgRate}%` }}
                            />
                          </div>
                          <span className="text-[11px] font-bold text-stone-600 tabular-nums shrink-0">
                            আদায় {pkgRate}%
                          </span>
                        </div>
                      </div>
                    )}

                    {/* Quick Link Footer */}
                    <div className="flex items-center justify-end gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => onNavigateTab('haji-list')}
                        className="text-[11px] font-bold text-[#0d221c] hover:text-emerald-700 inline-flex items-center gap-1 cursor-pointer"
                      >
                        <span>হাজী তালিকা</span>
                        <ArrowUpRight className="w-3.5 h-3.5" />
                      </button>
                      {canViewFinance && (
                        <button
                          type="button"
                          onClick={() => onNavigateTab('finance')}
                          className="text-[11px] font-bold text-emerald-700 hover:underline inline-flex items-center gap-1 cursor-pointer"
                        >
                          <span>আর্থিক লেজার</span>
                          <ArrowUpRight className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      )}
    </div>
  );
};

