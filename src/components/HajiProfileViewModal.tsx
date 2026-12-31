import React, { useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  BadgePercent,
  Check,
  Clock,
  Copy,
  Download,
  Edit,
  Eye,
  EyeOff,
  FileText,
  IdCard,
  KeyRound,
  Lock,
  Plus,
  Printer,
  Receipt,
  Shield,
  Trash2,
  User,
  Users,
  X
} from 'lucide-react';
import { useAdmin } from '../context/AdminContext';
import { stripUntouchedDefaultExpenses } from '../data/defaultFinanceData';
import { getAllGroupsOccupancy, isMoallimInquiry, MAX_PILGRIMS_PER_GROUP } from '../data/kafelaGroups';
import { resolveEffectiveLinkedCompanions } from '../utils/companionHelpers';
import { EditLogBadge } from './EditLogBadge';
import type { HajiFinanceRecord, InquiryItem, PaymentMethod, PaymentRecord } from '../types';

export interface HajiProfileViewModalProps {
  haji: InquiryItem | null;
  onClose: () => void;
  onOpenPrint: (haji: InquiryItem) => void;
  onOpenIdCard: (haji: InquiryItem) => void;
  onOpenExpense: (haji: InquiryItem) => void;
  onOpenEdit: (haji: InquiryItem) => void;
  onDelete: (haji: InquiryItem) => void;
}

const formatBDT = (amount: number): string =>
  `৳ ${Math.round(amount || 0).toLocaleString('en-IN')}`;

const getHajiProfilePhoto = (h?: InquiryItem | null): string | undefined =>
  h?.photoUrl?.trim() || h?.pilgrimPhoto?.trim() || h?.idCardData?.photoUrl?.trim() || undefined;

const isPrimaryHajiEntry = (item: Partial<InquiryItem>) =>
  item.registrationType === 'primary_haji' ||
  item.serviceId === 'primary-haji-registration' ||
  (!!item.registrationRef && item.registrationRef.startsWith('PRIM-'));

const isHajiEntry = (item: InquiryItem): boolean =>
  !isPrimaryHajiEntry(item) &&
  (item.registrationType === 'haji' ||
    item.registrationType === 'umrah' ||
    item.serviceId === 'haji-full-registration' ||
    item.serviceId === 'hajj-umrah' ||
    /ওমরা|উমরা|umrah|হজ/i.test(`${item.serviceName || ''} ${item.serviceId || ''}`) ||
    !!item.hajiUserId ||
    (!!item.registrationRef &&
      (item.registrationRef.startsWith('HAJI-') ||
        item.registrationRef.startsWith('UMD') ||
        item.registrationRef.startsWith('MUT-'))));

export const HajiProfileViewModal: React.FC<HajiProfileViewModalProps> = ({
  haji,
  onClose,
  onOpenPrint,
  onOpenIdCard,
  onOpenExpense,
  onOpenEdit,
  onDelete
}) => {
  const {
    inquiries,
    hajiFinanceRecords,
    kafelaGroups,
    assignHajiGroup,
    linkHajiCompanion,
    unlinkHajiCompanion,
    applyHajiDiscount,
    removeHajiDiscount,
    updateInquiryStatus,
    requestConfirm,
    showToast,
    canEdit,
    canEditRecord,
    canDeleteRecord,
    canApproveRecords,
    isEmployee
  } = useAdmin();

  const [showPassword, setShowPassword] = useState(false);
  const [companionSelectId, setCompanionSelectId] = useState('');
  const [previewDoc, setPreviewDoc] = useState<{ url: string; title: string; hajiName: string } | null>(null);
  const [discountOpen, setDiscountOpen] = useState(false);
  const [discountPercentInput, setDiscountPercentInput] = useState<number>(0);
  const [discountNoteInput, setDiscountNoteInput] = useState<string>('');

  const activeHaji = useMemo(() => {
    if (!haji) return null;
    return inquiries.find((i) => i.id === haji.id) || haji;
  }, [haji, inquiries]);

  const companionList = useMemo(() => {
    if (!activeHaji) return [];
    return resolveEffectiveLinkedCompanions(activeHaji, inquiries);
  }, [activeHaji, inquiries]);

  const companionIds = useMemo(
    () => new Set(companionList.map((c) => c.id)),
    [companionList]
  );

  const eligibleCompanions = useMemo(() => {
    if (!activeHaji) return [];
    return inquiries.filter(
      (other) =>
        isHajiEntry(other) &&
        other.id !== activeHaji.id &&
        !companionIds.has(other.id)
    );
  }, [activeHaji, inquiries, companionIds]);

  const groupsOccupancyMap = useMemo(() => {
    const map: Record<string, number> = {};
    getAllGroupsOccupancy(kafelaGroups, inquiries).forEach((item) => {
      map[item.group.name] = item.currentCount;
      map[item.group.id] = item.currentCount;
    });
    return map;
  }, [kafelaGroups, inquiries]);

  const findLinkedFinance = (target: InquiryItem): HajiFinanceRecord | undefined => {
    const normalizePhone = (val?: string) => (val || '').replace(/\D+/g, '').trim();
    const normalizeName = (val?: string) => (val || '').trim().toLowerCase().replace(/\s+/g, ' ');

    const byInquiryId = hajiFinanceRecords.find((rec) => rec.inquiryId && rec.inquiryId === target.id);
    if (byInquiryId) return byInquiryId;

    const byRef = hajiFinanceRecords.find(
      (rec) =>
        (!rec.inquiryId || rec.inquiryId === target.id) &&
        rec.registrationRef &&
        target.registrationRef &&
        rec.registrationRef === target.registrationRef
    );
    if (byRef) return byRef;

    const byUserId = hajiFinanceRecords.find(
      (rec) =>
        (!rec.inquiryId || rec.inquiryId === target.id) &&
        rec.hajiUserId &&
        target.hajiUserId &&
        rec.hajiUserId === target.hajiUserId
    );
    if (byUserId) return byUserId;

    const byDirectId = hajiFinanceRecords.find(
      (rec) => rec.id === target.id || rec.id === `fin-inq-${target.id}`
    );
    if (byDirectId) return byDirectId;

    const targetPhone = normalizePhone(target.phone);
    if (!targetPhone) return undefined;
    const targetName = normalizeName(target.nameBn || target.name);

    return hajiFinanceRecords.find((rec) => {
      if (rec.inquiryId && rec.inquiryId !== target.id) return false;
      const recPhone = normalizePhone(rec.phone);
      if (!recPhone || recPhone !== targetPhone) return false;
      const recName = normalizeName(rec.hajiNameBn || rec.hajiName);
      if (!targetName || !recName) return true;
      return recName === targetName || recName.includes(targetName) || targetName.includes(recName);
    });
  };

  const getRegistrationType = (target: InquiryItem): 'hajj' | 'umrah' => {
    if (target.registrationType === 'umrah') return 'umrah';
    const packageLabel = `${target.serviceName || ''} ${target.serviceId || ''}`.toLocaleLowerCase();
    if (/ওমরা|উমরা|umrah|omrah/i.test(packageLabel) || target.serviceId === 'hajj-umrah') return 'umrah';
    if (/মূল\s*হজ|হজ্জ|হজ্ব/i.test(packageLabel) || target.registrationType === 'haji') return 'hajj';
    return findLinkedFinance(target)?.hajiType || 'hajj';
  };

  const getSyncedAmounts = (target: InquiryItem) => {
    if (isMoallimInquiry(target)) {
      return { subtotal: 0, discountAmount: 0, discountPercent: 0, finalTotal: 0, paid: 0, due: 0, linkedFinance: undefined };
    }
    const regType = getRegistrationType(target);
    const defaultBase = regType === 'umrah' ? 165000 : 650000;
    const linkedFinance = findLinkedFinance(target);

    if (linkedFinance) {
      const subtotal =
        Number(linkedFinance.packagePrice || 0) ||
        Number(linkedFinance.finalTotalAmount || 0) + Number(linkedFinance.discountAmount || 0) ||
        Number(target.subtotalAmount || defaultBase);
      const discountAmount = Math.max(0, Number(linkedFinance.discountAmount || 0));
      const finalTotal = Math.max(
        0,
        linkedFinance.finalTotalAmount !== undefined
          ? Number(linkedFinance.finalTotalAmount)
          : Math.max(0, subtotal - discountAmount)
      );
      const paid = Math.max(0, Number(linkedFinance.totalDeposited || 0));
      const due = Math.max(
        0,
        linkedFinance.dueAmount !== undefined ? Number(linkedFinance.dueAmount) : Math.max(0, finalTotal - paid)
      );
      const discountPercent =
        target.discountPercent !== undefined && Number(target.discountAmount || 0) === discountAmount
          ? Number(target.discountPercent)
          : subtotal > 0
            ? Math.round((discountAmount / subtotal) * 100)
            : 0;
      return { subtotal, discountAmount, discountPercent, finalTotal, paid, due, linkedFinance };
    }

    const discountAmount = Math.max(0, Number(target.discountAmount || 0));
    const finalTotal =
      target.finalTotalAmount !== undefined && Number(target.finalTotalAmount) > 0
        ? Number(target.finalTotalAmount)
        : Math.max(0, (Number(target.subtotalAmount || 0) || defaultBase) - discountAmount);
    const subtotal =
      target.subtotalAmount !== undefined && Number(target.subtotalAmount) >= finalTotal
        ? Number(target.subtotalAmount)
        : finalTotal + discountAmount;
    const paid = Math.max(0, Number(target.paidAmount || 0));
    const due = Math.max(0, finalTotal - paid);
    const discountPercent =
      target.discountPercent !== undefined
        ? Number(target.discountPercent)
        : subtotal > 0
          ? Math.round((discountAmount / subtotal) * 100)
          : 0;
    return { subtotal, discountAmount, discountPercent, finalTotal, paid, due, linkedFinance: undefined };
  };

  const getPaymentHistory = (target: InquiryItem): PaymentRecord[] => {
    const linkedFinance = findLinkedFinance(target);
    if (linkedFinance?.payments && linkedFinance.payments.length > 0) {
      return linkedFinance.payments.map((pmt, idx) =>
        idx === 0 && !pmt.receiptDataUrl && target.paymentReceiptUrl
          ? {
              ...pmt,
              receiptDataUrl: target.paymentReceiptUrl,
              receiptFileName: pmt.receiptFileName || target.paymentReceiptName || 'অ্যাডমিশন রসিদ'
            }
          : pmt
      );
    }
    const initialPaid = Math.max(0, Number(target.paidAmount || 0));
    if (initialPaid > 0) {
      return [
        {
          id: `adm-${target.id}`,
          amount: initialPaid,
          date: target.paymentDate || target.date || new Date().toISOString().split('T')[0],
          method: (target.paymentMethod as PaymentMethod) || 'bank',
          voucherNo: target.registrationRef || 'ADMISSION',
          receivedBy: 'অফিস ক্যাশ কাউন্টার',
          note: 'অ্যাডমিশন / রেজিস্ট্রেশনের সময় প্রাথমিক জমা',
          receiptDataUrl: target.paymentReceiptUrl || undefined,
          receiptFileName: target.paymentReceiptName || (target.paymentReceiptUrl ? 'অ্যাডমিশন রসিদ' : undefined),
          status: 'approved'
        }
      ];
    }
    return [];
  };

  const handleCopy = (text: string, label: string) => {
    try {
      navigator.clipboard.writeText(text);
      showToast(`${label} ক্লিপবোর্ডে কপি করা হয়েছে!`);
    } catch {
      showToast(`${label}: ${text}`);
    }
  };

  if (!activeHaji || typeof document === 'undefined') return null;

  const photo = getHajiProfilePhoto(activeHaji);
  const displayName = activeHaji.nameBn || activeHaji.name;
  const displayId =
    activeHaji.hajiUserId?.trim() || activeHaji.registrationRef?.trim() || activeHaji.id;
  const isApproved = activeHaji.status === 'approved';
  const canEditThis = canEditRecord('haji-registrations', isApproved);
  const canDeleteThis = canDeleteRecord('haji-registrations', isApproved);
  const synced = getSyncedAmounts(activeHaji);
  const historyList = getPaymentHistory(activeHaji);
  const linkedExpTotal = synced.linkedFinance
    ? stripUntouchedDefaultExpenses(synced.linkedFinance.expenses).reduce(
        (sum, item) => sum + (Number(item.amount) || 0),
        0
      )
    : 0;

  return createPortal(
    <>
      <div
        className="fixed inset-0 z-[120] flex items-center justify-center bg-black/75 backdrop-blur-xs p-1.5 sm:p-3 overflow-hidden"
        onClick={onClose}
      >
        <div
          className="bg-white rounded-2xl max-w-6xl w-full shadow-2xl overflow-hidden border border-stone-200 flex flex-col max-h-[96vh]"
          onClick={(e) => e.stopPropagation()}
        >
          {/* Compact, Simple Header */}
          <div className="px-3 py-1.5 bg-[#0d221c] text-white flex items-center justify-between gap-2 shrink-0 border-b border-[#C9A24B]/30">
            <div className="flex items-center gap-2 min-w-0">
              {photo ? (
                <img
                  src={photo}
                  alt={displayName}
                  onClick={() =>
                    setPreviewDoc({
                      url: photo,
                      title: 'হাজীর পাসপোর্ট সাইজ ছবি',
                      hajiName: displayName
                    })
                  }
                  className="w-8 h-8 rounded-lg object-cover border border-[#C9A24B] shrink-0 cursor-pointer hover:opacity-90"
                  title="ছবি বড় করে দেখুন"
                />
              ) : (
                <div className="w-8 h-8 rounded-lg bg-emerald-950 border border-[#C9A24B]/50 flex items-center justify-center text-[#C9A24B] shrink-0">
                  <User className="w-4 h-4" />
                </div>
              )}

              <div className="flex items-center gap-2 min-w-0 flex-wrap">
                <h3 className="text-sm sm:text-base font-bold text-white truncate">
                  {displayName}
                </h3>
                {activeHaji.nameEn && (
                  <span className="hidden md:inline text-[11px] text-[#C9A24B]/90 font-mono truncate">
                    {activeHaji.nameEn}
                  </span>
                )}
                <span className="font-mono text-[10px] font-bold bg-[#C9A24B] text-[#0B3D2E] px-1.5 py-0.5 rounded shrink-0">
                  {displayId}
                </span>
                {isApproved ? (
                  <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-400/30 inline-flex items-center gap-0.5 shrink-0">
                    <Check className="w-2.5 h-2.5" /> অনুমোদিত
                  </span>
                ) : (
                  <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-amber-500/20 text-amber-300 border border-amber-400/30 inline-flex items-center gap-0.5 shrink-0">
                    <Clock className="w-2.5 h-2.5" /> অপেক্ষমাণ
                  </span>
                )}
              </div>
            </div>

            <button
              type="button"
              onClick={onClose}
              className="p-1 text-stone-300 hover:text-white rounded-full hover:bg-white/10 cursor-pointer shrink-0"
              aria-label="বন্ধ করুন"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Full-View Compact Body */}
          <div className="p-2.5 sm:p-3 overflow-y-auto space-y-2 flex-1 text-[11px]">
            {/* Row 1: Compact Login Credentials Bar */}
            <div className="bg-amber-50/80 border border-amber-200/90 rounded-xl px-2.5 py-1.5 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 font-bold text-stone-900">
                <KeyRound className="w-3.5 h-3.5 text-amber-700 shrink-0" />
                <span>পোর্টাল লগইন</span>
              </div>

              <div className="flex items-center gap-1.5 flex-wrap">
                <div className="bg-white px-2 py-0.5 rounded-lg border border-stone-200 flex items-center gap-1">
                  <span className="text-stone-400 text-[10px]">ID:</span>
                  <span className="font-mono font-bold text-emerald-800">
                    {activeHaji.hajiUserId || activeHaji.phone}
                  </span>
                </div>

                <div className="bg-white px-2 py-0.5 rounded-lg border border-stone-200 flex items-center gap-1">
                  <span className="text-stone-400 text-[10px]">Pass:</span>
                  <span className="font-mono font-bold text-stone-900">
                    {showPassword
                      ? activeHaji.hajiPassword || 'নেই'
                      : activeHaji.hajiPassword
                        ? '••••••••'
                        : 'নেই'}
                  </span>
                  {activeHaji.hajiPassword && (
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      className="text-stone-400 hover:text-stone-700 cursor-pointer"
                      title={showPassword ? 'পাসওয়ার্ড লুকান' : 'পাসওয়ার্ড দেখুন'}
                    >
                      {showPassword ? <EyeOff className="w-3 h-3" /> : <Eye className="w-3 h-3" />}
                    </button>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() =>
                    handleCopy(
                      `User ID: ${activeHaji.hajiUserId || activeHaji.phone}\nPassword: ${activeHaji.hajiPassword || ''}`,
                      'লগইন তথ্য'
                    )
                  }
                  className="px-2 py-0.5 bg-white hover:bg-stone-100 text-stone-700 font-bold rounded-lg border border-stone-200 inline-flex items-center gap-1 cursor-pointer"
                >
                  <Copy className="w-3 h-3" />
                  <span>কপি</span>
                </button>
              </div>
            </div>

            {/* Row 2: 3-column Personal | ID & Address | Group & Companions */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2">
              {/* Personal Info */}
              <div className="p-2.5 rounded-xl bg-stone-50 border border-stone-200/90 space-y-1.5">
                <h4 className="font-bold text-stone-900 text-xs flex items-center gap-1.5 border-b border-stone-200 pb-1">
                  <User className="w-3.5 h-3.5 text-emerald-700" />
                  ব্যক্তিগত তথ্য
                </h4>
                <div className="grid grid-cols-2 gap-x-2 gap-y-1">
                  <div>
                    <span className="text-stone-400 block text-[10px]">পিতার নাম</span>
                    <span className="font-semibold text-stone-800">{activeHaji.fatherNameBn || activeHaji.fatherNameEn || '—'}</span>
                  </div>
                  <div>
                    <span className="text-stone-400 block text-[10px]">মাতার নাম</span>
                    <span className="font-semibold text-stone-800">{activeHaji.motherNameBn || activeHaji.motherNameEn || '—'}</span>
                  </div>
                  <div>
                    <span className="text-stone-400 block text-[10px]">জন্ম তারিখ</span>
                    <span className="font-semibold text-stone-800 font-mono">{activeHaji.dateOfBirth || '—'}</span>
                  </div>
                  <div>
                    <span className="text-stone-400 block text-[10px]">বয়স ও লিঙ্গ</span>
                    <span className="font-semibold text-stone-800">
                      {activeHaji.age ? `${activeHaji.age} বছর` : '—'} {activeHaji.gender ? `(${activeHaji.gender})` : ''}
                    </span>
                  </div>
                  <div>
                    <span className="text-stone-400 block text-[10px]">বৈবাহিক অবস্থা</span>
                    <span className="font-semibold text-stone-800">{activeHaji.maritalStatus || '—'}</span>
                  </div>
                  <div>
                    <span className="text-stone-400 block text-[10px]">রক্তের গ্রুপ</span>
                    <span className="font-bold text-rose-700 bg-rose-50 px-1.5 rounded border border-rose-200 inline-block font-mono">
                      {activeHaji.bloodGroup || '—'}
                    </span>
                  </div>
                  <div>
                    <span className="text-stone-400 block text-[10px]">পেশা</span>
                    <span className="font-semibold text-stone-800">{activeHaji.occupation || '—'}</span>
                  </div>
                  <div>
                    <span className="text-stone-400 block text-[10px]">মোবাইল</span>
                    <span className="font-mono font-semibold text-emerald-800">{activeHaji.phone || '—'}</span>
                  </div>
                </div>
              </div>

              {/* Identity & Address */}
              <div className="p-2.5 rounded-xl bg-stone-50 border border-stone-200/90 space-y-1.5">
                <h4 className="font-bold text-stone-900 text-xs flex items-center gap-1.5 border-b border-stone-200 pb-1">
                  <Shield className="w-3.5 h-3.5 text-emerald-700" />
                  পরিচয়পত্র ও ঠিকানা
                </h4>
                <div className="grid grid-cols-2 gap-x-2 gap-y-1">
                  <div>
                    <span className="text-stone-400 block text-[10px]">NID নম্বর</span>
                    <span className="font-bold text-stone-900 font-mono bg-stone-200/70 px-1.5 rounded inline-block">
                      {activeHaji.nidNo || activeHaji.passportOrNid || 'নেই'}
                    </span>
                  </div>
                  <div>
                    <span className="text-stone-400 block text-[10px]">পাসপোর্ট নম্বর</span>
                    <span className="font-bold text-purple-900 font-mono bg-purple-50 px-1.5 rounded border border-purple-200 inline-block">
                      {activeHaji.passportNo || 'নেই'}
                    </span>
                  </div>
                  <div className="col-span-2">
                    <span className="text-stone-400 block text-[10px]">পাসপোর্টের মেয়াদ</span>
                    <span className="font-mono text-stone-800">{activeHaji.passportExpiryDate || 'প্রদান করা হয়নি'}</span>
                  </div>
                  <div className="col-span-2">
                    <span className="text-stone-400 block text-[10px]">বর্তমান ঠিকানা</span>
                    <span className="font-medium text-stone-800 block leading-snug">{activeHaji.presentAddress || '—'}</span>
                  </div>
                  <div className="col-span-2">
                    <span className="text-stone-400 block text-[10px]">স্থায়ী ঠিকানা</span>
                    <span className="font-medium text-stone-800 block leading-snug">{activeHaji.permanentAddress || '—'}</span>
                  </div>
                  <div>
                    <span className="text-stone-400 block text-[10px]">থানা / উপজেলা</span>
                    <span className="font-semibold text-stone-800">{activeHaji.policeStation || '—'}</span>
                  </div>
                  <div>
                    <span className="text-stone-400 block text-[10px]">জেলা</span>
                    <span className="font-semibold text-stone-800">{activeHaji.district || '—'}</span>
                  </div>
                </div>
              </div>

              {/* Group Assignment & Companions */}
              <div className="space-y-2 md:col-span-2 lg:col-span-1 flex flex-col">
                <div className="p-2.5 rounded-xl bg-purple-50/70 border border-purple-200/80 space-y-1.5">
                  <div className="flex items-center justify-between gap-1 border-b border-purple-200 pb-1">
                    <h4 className="font-bold text-purple-950 text-xs flex items-center gap-1.5">
                      <Users className="w-3.5 h-3.5 text-purple-700" />
                      কাফেলা গ্রুপ নির্ধারণ
                    </h4>
                    {activeHaji.selectedGroup && (
                      <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-purple-200/80 text-purple-900 truncate max-w-[130px]">
                        {activeHaji.selectedGroup}
                      </span>
                    )}
                  </div>

                  {canEdit && (
                    <div className="flex items-center gap-1.5">
                      <select
                        value={activeHaji.selectedGroup || ''}
                        onChange={(e) => assignHajiGroup(activeHaji.id, e.target.value)}
                        className="flex-1 min-w-0 px-2 py-1 text-[11px] font-semibold rounded-lg border border-purple-300 bg-white text-purple-950 focus:outline-none focus:ring-1 focus:ring-purple-500 cursor-pointer"
                      >
                        <option value="">-- গ্রুপ নির্বাচন (গ্রুপমুক্ত) --</option>
                        {kafelaGroups.map((grp) => {
                          const occ = groupsOccupancyMap[grp.name] || 0;
                          return (
                            <option key={grp.id} value={grp.name}>
                              {grp.name} ({occ}/{grp.maxCapacity || MAX_PILGRIMS_PER_GROUP})
                            </option>
                          );
                        })}
                      </select>
                      {activeHaji.selectedGroup && (
                        <button
                          type="button"
                          onClick={() => assignHajiGroup(activeHaji.id, '')}
                          className="px-2 py-1 text-[10px] text-rose-700 hover:bg-rose-100 rounded-lg font-bold border border-rose-200 cursor-pointer shrink-0"
                        >
                          রিমুভ
                        </button>
                      )}
                    </div>
                  )}

                  <div className="text-[10px] text-purple-900 flex items-center justify-between gap-2">
                    <span className="text-purple-700">প্যাকেজ:</span>
                    <span className="font-bold truncate">{activeHaji.serviceName || 'সাধারণ হজ্ব/ওমরাহ'}</span>
                  </div>
                </div>

                <div className="p-2.5 rounded-xl bg-emerald-50/70 border border-emerald-200/80 space-y-1.5 flex-1">
                  <h4 className="font-bold text-emerald-950 text-xs flex items-center gap-1.5 border-b border-emerald-200 pb-1">
                    <Users className="w-3.5 h-3.5 text-emerald-700" />
                    কাফেলা সঙ্গী ও মাহরাম ({companionList.length})
                  </h4>

                  {companionList.length > 0 ? (
                    <div className="space-y-1 max-h-20 overflow-y-auto">
                      {companionList.map((comp) => (
                        <div
                          key={comp.id}
                          className="flex items-center justify-between gap-1 px-2 py-1 rounded-lg bg-white border border-emerald-200"
                        >
                          <div className="min-w-0 truncate">
                            <span className="font-bold text-stone-900">{comp.name}</span>{' '}
                            <span className="text-[10px] text-emerald-800 font-mono">
                              ({comp.hajiUserId})
                            </span>
                          </div>
                          {canEditThis && (
                            <button
                              type="button"
                              onClick={() =>
                                requestConfirm({
                                  title: 'সঙ্গী আনলিঙ্ক নিশ্চিতকরণ',
                                  message: `আপনি কি "${comp.name}" কে এই হাজির সঙ্গীদের তালিকা থেকে মুছে ফেলতে চান?`,
                                  confirmText: 'হ্যাঁ, আনলিঙ্ক করুন',
                                  onConfirm: () => unlinkHajiCompanion(activeHaji.id, comp.id)
                                })
                              }
                              className="p-0.5 text-rose-600 hover:bg-rose-50 rounded cursor-pointer shrink-0"
                              title="সঙ্গী বাদ দিন"
                            >
                              <X className="w-3 h-3" />
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="text-[10px] text-emerald-800 italic">কোনো সঙ্গী যুক্ত নেই।</p>
                  )}

                  {canEditThis && (
                    <div className="flex items-center gap-1.5 pt-1 border-t border-emerald-200/70">
                      <select
                        value={companionSelectId}
                        onChange={(e) => setCompanionSelectId(e.target.value)}
                        className="flex-1 min-w-0 px-2 py-1 text-[10px] rounded-lg border border-emerald-300 bg-white font-medium text-stone-900 focus:outline-none focus:ring-1 focus:ring-[#C9A24B]"
                      >
                        <option value="">-- সঙ্গী নির্বাচন --</option>
                        {eligibleCompanions.map((other) => (
                          <option key={other.id} value={other.id}>
                            [{other.hajiUserId || other.registrationRef || other.id}] {other.nameBn || other.name}
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        onClick={() => {
                          if (!companionSelectId) {
                            showToast('অনুগ্রহ করে ড্রপডাউন থেকে একজন হাজী নির্বাচন করুন!');
                            return;
                          }
                          linkHajiCompanion(activeHaji.id, companionSelectId);
                          setCompanionSelectId('');
                        }}
                        className="px-2 py-1 bg-emerald-700 hover:bg-emerald-800 text-white font-bold rounded-lg text-[10px] inline-flex items-center gap-0.5 cursor-pointer shrink-0"
                      >
                        <Plus className="w-3 h-3" />
                        <span>যুক্ত</span>
                      </button>
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* Row 3: Financial Accounting Strip */}
            <div className="p-2.5 rounded-xl bg-gradient-to-r from-stone-50 to-amber-50/40 border border-stone-200 space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <h4 className="font-bold text-stone-900 text-xs flex items-center gap-1.5">
                  <Receipt className="w-3.5 h-3.5 text-[#C9A24B]" />
                  আর্থিক হিসাব ও এডমিন ছাড়
                </h4>
                {canEditThis && (
                  <button
                    type="button"
                    onClick={() => {
                      setDiscountPercentInput(synced.discountPercent || 0);
                      setDiscountNoteInput(activeHaji.discountNote || '');
                      setDiscountOpen(true);
                    }}
                    className="px-2 py-0.5 bg-[#0B3D2E] hover:bg-[#163d33] text-[#C9A24B] font-bold rounded-lg text-[10px] inline-flex items-center gap-1 cursor-pointer"
                  >
                    <BadgePercent className="w-3 h-3" />
                    <span>{synced.discountAmount > 0 ? 'ছাড় পরিবর্তন' : 'বিশেষ ছাড় (%)'}</span>
                  </button>
                )}
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-5 gap-1.5 tabular-nums">
                <div className="px-2 py-1 bg-white rounded-lg border border-stone-200">
                  <span className="text-stone-400 block text-[10px]">মূল ফি</span>
                  <span className="font-mono font-bold text-stone-800 text-xs">
                    {formatBDT(synced.subtotal)}
                  </span>
                </div>
                <div className="px-2 py-1 bg-amber-50 rounded-lg border border-amber-200">
                  <span className="text-amber-700 block text-[10px]">
                    ছাড় {synced.discountPercent ? `(${synced.discountPercent}%)` : ''}
                  </span>
                  <span className="font-mono font-bold text-amber-900 text-xs">
                    {formatBDT(synced.discountAmount)}
                  </span>
                </div>
                <div className="px-2 py-1 bg-stone-100 rounded-lg border border-stone-300">
                  <span className="text-stone-600 block text-[10px]">নিট ফি</span>
                  <span className="font-mono font-extrabold text-[#0B3D2E] text-xs">
                    {formatBDT(synced.finalTotal)}
                  </span>
                </div>
                <div className="px-2 py-1 bg-emerald-50 rounded-lg border border-emerald-200">
                  <span className="text-emerald-700 block text-[10px]">মোট জমা</span>
                  <span className="font-mono font-extrabold text-emerald-800 text-xs">
                    {formatBDT(synced.paid)}
                  </span>
                </div>
                <div className="px-2 py-1 bg-rose-50 rounded-lg border border-rose-200 col-span-2 sm:col-span-1">
                  <span className="text-rose-700 block text-[10px]">বকেয়া</span>
                  <span className="font-mono font-extrabold text-rose-800 text-xs">
                    {formatBDT(synced.due)}
                  </span>
                </div>
              </div>
            </div>

            {/* Row 4: Payment History & Attached Documents side-by-side */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-2">
              {/* Payment & Receipt History */}
              <div className="p-2.5 rounded-xl bg-white border border-stone-200 space-y-1.5">
                <div className="flex items-center justify-between border-b border-stone-200 pb-1">
                  <h4 className="font-bold text-stone-900 text-xs flex items-center gap-1.5">
                    <Receipt className="w-3.5 h-3.5 text-emerald-700" />
                    টাকা জমা ও রসিদের তালিকা
                  </h4>
                  <span className="text-[10px] font-bold text-stone-500">
                    মোট: {historyList.length}টি
                  </span>
                </div>

                {historyList.length === 0 ? (
                  <p className="text-[11px] text-stone-400 italic py-3 text-center">
                    এখনো কোনো টাকা জমার রেকর্ড নেই।
                  </p>
                ) : (
                  <div className="space-y-1 max-h-28 overflow-y-auto pr-0.5">
                    {historyList.map((pmt, idx) => {
                      const isAdm =
                        idx === 0 &&
                        (!pmt.note ||
                          pmt.note.includes('রেজিস্ট্রেশন') ||
                          pmt.note.includes('অ্যাডমিশন'));
                      const isPdf = Boolean(
                        pmt.receiptDataUrl &&
                          (pmt.receiptMimeType === 'application/pdf' ||
                            pmt.receiptDataUrl.startsWith('data:application/pdf'))
                      );
                      return (
                        <div
                          key={pmt.id || idx}
                          className="px-2 py-1 rounded-lg bg-stone-50 border border-stone-200 flex items-center justify-between gap-2"
                        >
                          <div className="flex items-center gap-1.5 min-w-0 flex-wrap">
                            <span className="px-1.5 py-0.5 rounded bg-[#0B3D2E]/10 text-[#0B3D2E] font-bold text-[10px] shrink-0">
                              {isAdm ? '#১ অ্যাডমিশন' : `#${idx + 1} কিস্তি`}
                            </span>
                            <span className="font-mono font-bold text-stone-800">{pmt.date}</span>
                            <span
                              className={`px-1.5 py-0.5 rounded-full text-[9px] font-bold border ${
                                pmt.status === 'pending'
                                  ? 'bg-amber-100 text-amber-900 border-amber-300'
                                  : pmt.status === 'rejected'
                                    ? 'bg-rose-100 text-rose-800 border-rose-300 line-through'
                                    : 'bg-emerald-50 text-emerald-800 border-emerald-200'
                              }`}
                            >
                              {pmt.status === 'pending'
                                ? 'অপেক্ষমাণ'
                                : pmt.status === 'rejected'
                                  ? 'বাতিল'
                                  : 'অনুমোদিত'}
                            </span>
                          </div>

                          <div className="flex items-center gap-1.5 shrink-0">
                            <span
                              className={`font-mono font-extrabold ${
                                pmt.status === 'pending'
                                  ? 'text-amber-700'
                                  : pmt.status === 'rejected'
                                    ? 'text-stone-400 line-through'
                                    : 'text-emerald-700'
                              }`}
                            >
                              +{formatBDT(Number(pmt.amount || 0))}
                            </span>

                            {pmt.receiptDataUrl ? (
                              <button
                                type="button"
                                onClick={() =>
                                  setPreviewDoc({
                                    url: pmt.receiptDataUrl!,
                                    title: `${isAdm ? 'অ্যাডমিশন রসিদ' : `কিস্তি #${idx + 1} রসিদ`} (${pmt.date})`,
                                    hajiName: displayName
                                  })
                                }
                                className="px-1.5 py-0.5 bg-amber-50 hover:bg-amber-100 text-amber-950 rounded border border-amber-200 inline-flex items-center gap-1 text-[10px] font-bold cursor-pointer"
                              >
                                <Eye className="w-3 h-3" />
                                <span>{isPdf ? 'PDF' : 'রসিদ'}</span>
                              </button>
                            ) : (
                              <span className="px-1.5 py-0.5 bg-white text-stone-500 rounded border border-stone-200 text-[9px] font-bold">
                                অফিস
                              </span>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Attached Documents */}
              <div className="p-2.5 rounded-xl bg-stone-50 border border-stone-200 space-y-1.5">
                <h4 className="font-bold text-stone-900 text-xs flex items-center gap-1.5 border-b border-stone-200 pb-1">
                  <FileText className="w-3.5 h-3.5 text-emerald-700" />
                  সংযুক্ত ডকুমেন্টস ও প্রমাণপত্র
                </h4>

                <div className="grid grid-cols-3 gap-2">
                  {/* Photo */}
                  <div className="p-1.5 bg-white rounded-lg border border-stone-200 text-center space-y-1">
                    <span className="text-stone-500 font-semibold block text-[10px] truncate">হাজীর ছবি</span>
                    {photo ? (
                      <img
                        src={photo}
                        alt="হাজীর ছবি"
                        className="w-full h-16 object-contain bg-stone-50 rounded border border-stone-200 cursor-pointer hover:opacity-90"
                        onClick={() =>
                          setPreviewDoc({
                            url: photo,
                            title: 'হাজীর পাসপোর্ট সাইজ ছবি',
                            hajiName: displayName
                          })
                        }
                      />
                    ) : (
                      <div className="h-16 flex items-center justify-center text-[10px] text-stone-400 bg-stone-50 rounded border border-dashed border-stone-300">
                        নেই
                      </div>
                    )}
                  </div>

                  {/* NID */}
                  <div className="p-1.5 bg-white rounded-lg border border-stone-200 text-center space-y-1">
                    <span className="text-stone-500 font-semibold block text-[10px] truncate">NID কপি</span>
                    {activeHaji.nidDocumentUrl ? (
                      <img
                        src={activeHaji.nidDocumentUrl}
                        alt="NID কপি"
                        className="w-full h-16 object-cover rounded border border-stone-200 cursor-pointer hover:opacity-90"
                        onClick={() =>
                          setPreviewDoc({
                            url: activeHaji.nidDocumentUrl!,
                            title: 'জাতীয় পরিচয়পত্র (NID) কপি',
                            hajiName: displayName
                          })
                        }
                      />
                    ) : (
                      <div className="h-16 flex items-center justify-center text-[10px] text-stone-400 bg-stone-50 rounded border border-dashed border-stone-300">
                        নেই
                      </div>
                    )}
                  </div>

                  {/* Passport */}
                  <div className="p-1.5 bg-white rounded-lg border border-stone-200 text-center space-y-1">
                    <span className="text-stone-500 font-semibold block text-[10px] truncate">পাসপোর্ট কপি</span>
                    {activeHaji.passportDocumentUrl ? (
                      <img
                        src={activeHaji.passportDocumentUrl}
                        alt="পাসপোর্ট কপি"
                        className="w-full h-16 object-cover rounded border border-stone-200 cursor-pointer hover:opacity-90"
                        onClick={() =>
                          setPreviewDoc({
                            url: activeHaji.passportDocumentUrl!,
                            title: 'পাসপোর্ট ডকুমেন্টের কপি',
                            hajiName: displayName
                          })
                        }
                      />
                    ) : (
                      <div className="h-16 flex items-center justify-center text-[10px] text-stone-400 bg-stone-50 rounded border border-dashed border-stone-300">
                        নেই
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Compact Single-Row Footer (JPG Download removed as requested earlier) */}
          <div className="px-3 py-2 bg-stone-50 border-t border-stone-200 flex flex-wrap items-center justify-between gap-1.5 shrink-0">
            <div className="flex items-center gap-1.5 flex-wrap">
              <button
                type="button"
                onClick={() => onOpenPrint(activeHaji)}
                className="px-2.5 py-1.5 bg-stone-800 hover:bg-stone-900 text-white font-bold rounded-lg text-[11px] inline-flex items-center gap-1 cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5 text-[#C9A24B]" />
                <span>প্রিন্ট</span>
              </button>

              <button
                type="button"
                onClick={() => onOpenIdCard(activeHaji)}
                className="px-2.5 py-1.5 bg-[#0B3D2E] hover:bg-[#163d33] text-[#C9A24B] font-bold rounded-lg text-[11px] inline-flex items-center gap-1 cursor-pointer border border-[#C9A24B]/30"
              >
                <IdCard className="w-3.5 h-3.5" />
                <span>আইডি কার্ড</span>
              </button>

              <button
                type="button"
                onClick={() => onOpenExpense(activeHaji)}
                className="px-2.5 py-1.5 bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-300 font-bold rounded-lg text-[11px] inline-flex items-center gap-1 cursor-pointer"
              >
                <Receipt className="w-3.5 h-3.5 text-amber-700" />
                <span>খরচ</span>
                {linkedExpTotal > 0 && (
                  <span className="px-1 rounded bg-amber-200/80 text-amber-950 font-mono text-[10px]">
                    {formatBDT(linkedExpTotal)}
                  </span>
                )}
              </button>

              {canEditThis && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenEdit(activeHaji);
                  }}
                  className="px-2.5 py-1.5 bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 font-bold rounded-lg text-[11px] inline-flex items-center gap-1 cursor-pointer"
                >
                  <Edit className="w-3.5 h-3.5" />
                  <span>Edit</span>
                </button>
              )}

              <EditLogBadge
                targetId={activeHaji.id}
                secondaryIds={[activeHaji.registrationRef, `fin-inq-${activeHaji.id}`]}
                targetTitle={displayName}
                compact
              />
            </div>

            <div className="flex items-center gap-1.5 flex-wrap">
              {canApproveRecords &&
                (activeHaji.status === 'pending' ? (
                  <button
                    type="button"
                    onClick={() =>
                      updateInquiryStatus(activeHaji.id, 'approved', 'কাফেলা এডমিন কর্তৃক অনুমোদিত')
                    }
                    className="px-2.5 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-lg text-[11px] inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Check className="w-3.5 h-3.5" />
                    <span>অনুমোদন</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() =>
                      updateInquiryStatus(activeHaji.id, 'pending', 'পুনরায় অপেক্ষমাণ করা হলো')
                    }
                    className="px-2.5 py-1.5 bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-300 font-bold rounded-lg text-[11px] inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Clock className="w-3.5 h-3.5" />
                    <span>পুনরায় অপেক্ষমাণ</span>
                  </button>
                ))}

              {canDeleteThis && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onDelete(activeHaji);
                  }}
                  className="px-2.5 py-1.5 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 font-bold rounded-lg text-[11px] inline-flex items-center gap-1 cursor-pointer"
                  title="আবেদন মুছে ফেলুন"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>মুছুন</span>
                </button>
              )}

              {isEmployee && isApproved && (
                <span className="px-2 py-1 bg-stone-100 text-stone-600 border border-stone-200 font-bold rounded-lg text-[10px] inline-flex items-center gap-1">
                  <Lock className="w-3 h-3" />
                  <span>লকড</span>
                </span>
              )}

              <button
                type="button"
                onClick={onClose}
                className="px-3 py-1.5 bg-stone-200 hover:bg-stone-300 text-stone-700 font-bold rounded-lg text-[11px] cursor-pointer"
              >
                বন্ধ করুন
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Discount Modal */}
      {discountOpen && (() => {
        const subtotal = synced.subtotal;
        const validPercent = Math.max(0, Math.min(100, Number(discountPercentInput) || 0));
        const discountAmt = Math.round((subtotal * validPercent) / 100);
        const finalTotal = Math.max(0, subtotal - discountAmt);

        return (
          <div
            className="fixed inset-0 z-[135] flex items-center justify-center bg-black/70 backdrop-blur-xs p-3"
            onClick={() => setDiscountOpen(false)}
          >
            <div
              className="bg-white rounded-2xl max-w-md w-full shadow-2xl border border-stone-200 overflow-hidden"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="px-4 py-2.5 bg-[#0d221c] text-white flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <BadgePercent className="w-4 h-4 text-[#C9A24B]" />
                  <h3 className="text-sm font-bold">বিশেষ এডমিন ছাড় (%)</h3>
                </div>
                <button
                  type="button"
                  onClick={() => setDiscountOpen(false)}
                  className="p-1 text-stone-300 hover:text-white rounded-full cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-4 space-y-3 text-xs">
                <div className="flex items-center justify-between gap-2 bg-stone-50 p-2.5 rounded-xl border border-stone-200">
                  <span className="font-bold text-stone-800 truncate">{displayName}</span>
                  <span className="font-mono font-bold text-[#0B3D2E] shrink-0">
                    মূল: {formatBDT(subtotal)}
                  </span>
                </div>

                <div>
                  <label className="block font-bold text-stone-700 mb-1">ছাড়ের শতকরা হার (%)</label>
                  <div className="flex items-center gap-2">
                    <input
                      type="number"
                      min={0}
                      max={100}
                      value={discountPercentInput}
                      onChange={(e) => setDiscountPercentInput(Number(e.target.value))}
                      className="flex-1 px-3 py-1.5 rounded-xl border border-stone-300 font-mono font-bold text-sm focus:outline-none focus:ring-2 focus:ring-[#C9A24B]"
                    />
                    {[5, 10, 15, 20].map((pct) => (
                      <button
                        key={pct}
                        type="button"
                        onClick={() => setDiscountPercentInput(pct)}
                        className="px-2 py-1.5 rounded-lg bg-stone-100 hover:bg-amber-100 text-stone-800 font-mono font-bold cursor-pointer"
                      >
                        {pct}%
                      </button>
                    ))}
                  </div>
                </div>

                <div className="p-3 bg-[#0c241d] text-white rounded-xl border border-[#C9A24B]/40 space-y-1">
                  <div className="flex justify-between text-stone-300">
                    <span>মূল ফি:</span>
                    <span className="font-mono">{formatBDT(subtotal)}</span>
                  </div>
                  <div className="flex justify-between text-amber-300 font-bold">
                    <span>ছাড় ({validPercent}%):</span>
                    <span className="font-mono">- {formatBDT(discountAmt)}</span>
                  </div>
                  <div className="flex justify-between pt-1 border-t border-white/20 font-bold text-[#C9A24B]">
                    <span>চূড়ান্ত নিট ফি:</span>
                    <span className="font-mono text-sm">{formatBDT(finalTotal)}</span>
                  </div>
                </div>

                <div>
                  <label className="block font-bold text-stone-700 mb-1">
                    ছাড়ের কারণ / নোট (ঐচ্ছিক)
                  </label>
                  <input
                    type="text"
                    value={discountNoteInput}
                    onChange={(e) => setDiscountNoteInput(e.target.value)}
                    placeholder="যেমন: গ্রুপ কোটা বা বিশেষ ছাড়"
                    className="w-full px-3 py-1.5 rounded-xl border border-stone-300 focus:outline-none focus:ring-2 focus:ring-[#C9A24B]"
                  />
                </div>

                <div className="flex items-center justify-between gap-2 pt-2 border-t">
                  {activeHaji.discountPercent && activeHaji.discountPercent > 0 ? (
                    <button
                      type="button"
                      onClick={() => {
                        removeHajiDiscount(activeHaji.id);
                        setDiscountOpen(false);
                      }}
                      className="px-2.5 py-1.5 text-[11px] font-bold text-rose-700 hover:bg-rose-50 rounded-lg border border-rose-200 cursor-pointer"
                    >
                      ছাড় রিসেট (০%)
                    </button>
                  ) : (
                    <div />
                  )}

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setDiscountOpen(false)}
                      className="px-3 py-1.5 text-stone-600 hover:bg-stone-100 rounded-lg font-semibold cursor-pointer"
                    >
                      বাতিল
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        applyHajiDiscount(activeHaji.id, validPercent, discountNoteInput);
                        setDiscountOpen(false);
                      }}
                      className="px-4 py-1.5 bg-[#0B3D2E] text-[#C9A24B] hover:bg-[#184236] font-bold rounded-lg inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Check className="w-3.5 h-3.5" />
                      <span>সংরক্ষণ</span>
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Document Preview Lightbox */}
      {previewDoc && (
        <div
          className="fixed inset-0 z-[140] flex items-center justify-center bg-black/85 backdrop-blur-xs p-3"
          onClick={() => setPreviewDoc(null)}
        >
          <div
            className="bg-white rounded-2xl max-w-3xl w-full max-h-[92vh] overflow-hidden shadow-2xl flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 py-2 bg-[#0d221c] text-white flex items-center justify-between gap-2 shrink-0">
              <div className="min-w-0">
                <h4 className="text-xs sm:text-sm font-bold truncate">{previewDoc.title}</h4>
                <p className="text-[10px] text-[#C9A24B] truncate">{previewDoc.hajiName}</p>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <a
                  href={previewDoc.url}
                  download={`${previewDoc.hajiName}-${previewDoc.title}`}
                  className="px-2.5 py-1 bg-[#C9A24B] text-[#0B3D2E] rounded-lg text-[11px] font-bold inline-flex items-center gap-1"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>ডাউনলোড</span>
                </a>
                <button
                  type="button"
                  onClick={() => setPreviewDoc(null)}
                  className="p-1 text-stone-300 hover:text-white rounded-full cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
            <div className="p-3 bg-stone-100 flex-1 overflow-auto flex items-center justify-center min-h-[260px]">
              {previewDoc.url.startsWith('data:application/pdf') ? (
                <iframe
                  src={previewDoc.url}
                  title={previewDoc.title}
                  className="w-full h-[70vh] rounded border border-stone-200 bg-white"
                />
              ) : (
                <img
                  src={previewDoc.url}
                  alt={previewDoc.title}
                  className="max-w-full max-h-[75vh] object-contain rounded shadow"
                />
              )}
            </div>
          </div>
        </div>
      )}
    </>,
    document.body
  );
};
