import React, { useMemo, useState } from 'react';
import {
  Compass,
  Users,
  Wallet,
  TrendingUp,
  TrendingDown,
  AlertCircle,
  Search,
  ArrowUpRight,
  Building2,
  User,
  Plus,
  X
} from 'lucide-react';
import { useAdmin } from '../context/AdminContext';
import { smartFilterHajis } from '../utils/hajiSearch';
import { extractItemType } from '../utils/drillDownHelpers';
import type { InquiryItem } from '../types';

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
    hajiFinanceRecords,
    officeExpenses,
    getFinanceSummary,
    openInquiryModal,
    canSubAdminAdd
  } = useAdmin();

  const [searchTerm, setSearchTerm] = useState<string>('');
  const [searchFocused, setSearchFocused] = useState(false);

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

      {/* 3. Hero KPI Cards (4 big clean numbers) */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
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

            <div
              className={`rounded-2xl p-5 border shadow-sm flex flex-col justify-between ${
                summary.grandNetProfit >= 0
                  ? 'bg-[#0d221c] border-[#DCB473]/50 text-white'
                  : 'bg-rose-900 border-rose-500/50 text-white'
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-[#DCB473]">নিট লাভ</span>
                {summary.grandNetProfit >= 0 ? (
                  <TrendingUp className="w-4 h-4 text-[#DCB473]" />
                ) : (
                  <TrendingDown className="w-4 h-4 text-rose-300" />
                )}
              </div>
              <p className="text-2xl font-black mt-2 tabular-nums truncate">
                {formatBDT(summary.grandNetProfit)}
              </p>
              <p className="text-xs font-semibold text-stone-300 mt-1 tabular-nums">
                খরচ {formatBDT(summary.grandTotalExpenses)}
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
    </div>
  );
};

