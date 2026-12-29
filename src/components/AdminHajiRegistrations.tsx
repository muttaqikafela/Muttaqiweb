import React, { useState, useMemo, useEffect, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { HajiFinanceRecord, InquiryItem, KafelaGroup, PaymentMethod, PaymentRecord, PilgrimExpenseCategory, PilgrimExpenseItem } from '../types';
import { useAdmin } from '../context/AdminContext';
import { stripUntouchedDefaultExpenses } from '../data/defaultFinanceData';
import { useSite } from '../context/SiteContext';
import { useLiquidIndicator } from '../utils/liquidMotion';
import { resolveEffectiveLinkedCompanions } from '../utils/companionHelpers';
import { smartFilterHajis } from '../utils/hajiSearch';
import {
  getAllGroupsOccupancy,
  matchesKafelaGroupFilter,
  MAX_PILGRIMS_PER_GROUP,
  isMoallimInquiry
} from '../data/kafelaGroups';
import {
  HajiIdCard,
  BulkHajiIdCardA4Exporter,
  type BulkHajiIdCardA4Item
} from './HajiIdCard';
import { EditLogBadge } from './EditLogBadge';
import {
  Compass,
  CheckCircle2,
  Clock,
  Phone,
  Mail,
  User,
  MapPin,
  Calendar,
  Shield,
  FileText,
  Link as LinkIcon,
  Users,
  Search,
  Filter,
  Check,
  X,
  Trash2,
  Edit,
  Edit3,
  Plus,
  Printer,
  Eye,
  EyeOff,
  Copy,
  KeyRound,
  Lock,
  ExternalLink,
  RotateCcw,
  AlertCircle,
  FileCheck,
  Sparkles,
  Download,
  BadgePercent,
  Calculator,
  Receipt,
  IdCard,
  ImageDown,
  Loader2,
  ChevronRight,
  ArrowLeft,
  Layers,
  FolderOpen
} from 'lucide-react';
import {
  extractItemType,
  extractItemYear,
  extractItemGroup,
  normalizeBengaliYear
} from '../utils/drillDownHelpers';

interface AdminHajiRegistrationsProps {
  onOpenHajiForm?: () => void;
  initialView?: 'hajj' | 'umrah' | 'primary' | null;
  onInitialViewConsumed?: () => void;
}

const formatBDT = (amount: number): string => `৳ ${Math.round(amount || 0).toLocaleString('en-IN')}`;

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

export const AdminHajiRegistrations: React.FC<AdminHajiRegistrationsProps> = ({
  initialView,
  onInitialViewConsumed
}) => {
  const {
    inquiries,
    hajiFinanceRecords,
    saveHajiIdCard,
    updateInquiryStatus,
    deleteInquiry,
    openInquiryModal,
    requestConfirm,
    showToast,
    applyHajiDiscount,
    removeHajiDiscount,
    updatePilgrimExpenses,
    importInquiryToFinance,
    kafelaGroups,
    addKafelaGroup,
    updateKafelaGroup,
    deleteKafelaGroup,
    resetKafelaGroups,
    assignHajiGroup,
    linkHajiCompanion,
    unlinkHajiCompanion,
    isSubAdmin,
    isEmployee,
    canEdit,
    activeSubAdmin,
    hasPermission,
    canSubAdminAdd,
    canSubAdminEdit,
    canSubAdminDelete,
    canEditRecord,
    canDeleteRecord,
    canApproveRecords,
    getSubAdminModuleRole,
    companyInfo
  } = useAdmin();
  const { siteSettings } = useSite();

  const [companionSelectMap, setCompanionSelectMap] = useState<Record<string, string>>({});
  const [searchTerm, setSearchTerm] = useState('');
  const [registrationTypeFilter, setRegistrationTypeFilter] = useState<'all' | 'hajj' | 'umrah'>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'pending' | 'approved' | 'contacted' | 'rejected'>('all');
  const { containerRef: statusFilterContainerRef, pillRef: statusFilterPillRef } =
    useLiquidIndicator<HTMLDivElement>(statusFilter, { radius: 12 });
  const [packageFilter, setPackageFilter] = useState<string>('all');
  const [groupFilter, setGroupFilter] = useState<string>('all');

  // 4-Level Drill-Down System (ব্যবহারকারীর চাহিদা অনুযায়ী ধাপভিত্তিক নেভিগেশন):
  // ধাপ ১: হজের ধরন (১। মূল হজ / ২। ওমরাহ্ হজ)
  // ধাপ ২: হাজির রেজিস্ট্রেশনের সাল (যেমন: ২০২৬ সাল)
  // ধাপ ৩: রেজিস্ট্রেশনকৃত কাফেলা গ্রুপ (যেমন: Group-DECEMBER 2026)
  // ধাপ ৪: সেই গ্রুপে রেজিস্ট্রেশনকৃত হাজীদের তালিকা ও লেজার
  const [drillType, setDrillType] = useState<'hajj' | 'umrah' | null>(null);
  const [drillYear, setDrillYear] = useState<string | null>(null);
  const [drillGroup, setDrillGroup] = useState<string | null>(null);
  const [showPrimaryHajiView, setShowPrimaryHajiView] = useState(false);
  const [primarySearchTerm, setPrimarySearchTerm] = useState('');
  const [viewMode, setViewMode] = useState<'drill' | 'flat'>('drill');

  useEffect(() => {
    if (!initialView) return;
    setViewMode('drill');
    setDrillYear(null);
    setDrillGroup(null);
    if (initialView === 'primary') {
      setDrillType(null);
      setShowPrimaryHajiView(true);
    } else {
      setShowPrimaryHajiView(false);
      setDrillType(initialView);
    }
    onInitialViewConsumed?.();
  }, [initialView, onInitialViewConsumed]);

  const [previewDoc, setPreviewDoc] = useState<{ url: string; title: string; hajiName: string } | null>(null);
  const [showPasswordMap, setShowPasswordMap] = useState<Record<string, boolean>>({});
  const [printHaji, setPrintHaji] = useState<InquiryItem | null>(null);
  const [printMode, setPrintMode] = useState<'choose' | 'profile' | 'payment'>('choose');
  const openPrintSelector = (haji: InquiryItem) => {
    setPrintMode('choose');
    setPrintHaji(haji);
  };
  const closePrintModal = () => {
    setPrintHaji(null);
    setPrintMode('choose');
  };
  const [idCardHaji, setIdCardHaji] = useState<InquiryItem | null>(null);
  const [quickJpgHaji, setQuickJpgHaji] = useState<InquiryItem | null>(null);
  const [bulkIdCardExport, setBulkIdCardExport] = useState<{
    items: BulkHajiIdCardA4Item[];
    titleLabel: string;
    fileSlug: string;
  } | null>(null);
  const [selectedProfileHaji, setSelectedProfileHaji] = useState<InquiryItem | null>(null);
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

  const getHajiProfilePhoto = (h?: InquiryItem | null): string | undefined =>
    h?.photoUrl?.trim() || h?.pilgrimPhoto?.trim() || h?.idCardData?.photoUrl?.trim() || undefined;

  const activeProfileHaji = useMemo(() => {
    if (!selectedProfileHaji) return null;
    return inquiries.find((i) => i.id === selectedProfileHaji.id) || selectedProfileHaji;
  }, [selectedProfileHaji, inquiries]);

  const activeProfileCompanions = useMemo(() => {
    if (!activeProfileHaji) return [];
    return resolveEffectiveLinkedCompanions(activeProfileHaji, inquiries);
  }, [activeProfileHaji, inquiries]);

  const activeProfileCompanionIds = useMemo(
    () => new Set(activeProfileCompanions.map((c) => c.id)),
    [activeProfileCompanions]
  );

  const activeIdCardHaji = useMemo(() => {
    if (!idCardHaji) return null;
    return inquiries.find((i) => i.id === idCardHaji.id) || idCardHaji;
  }, [idCardHaji, inquiries]);

  const activePrintHaji = useMemo(() => {
    if (!printHaji) return null;
    return inquiries.find((i) => i.id === printHaji.id) || printHaji;
  }, [printHaji, inquiries]);

  // Discount Modal State
  const [discountHaji, setDiscountHaji] = useState<InquiryItem | null>(null);
  const [discountPercentInput, setDiscountPercentInput] = useState<number>(0);
  const [discountNoteInput, setDiscountNoteInput] = useState<string>('');

  // Group Management Modal State (এডমিন ইচ্ছামত গ্রুপ বাড়ানো ও কমানোর সুবিধা)
  const [groupModalOpen, setGroupModalOpen] = useState<boolean>(false);
  const [editingGroup, setEditingGroup] = useState<KafelaGroup | null>(null);
  const [groupFormData, setGroupFormData] = useState({
    name: '',
    leader: '',
    maxCapacity: 50,
    category: 'হজ্ব ও ওমরাহ',
    departureDate: ''
  });

  // Groups Occupancy calculations (প্রকৃত রেজিস্টার্ড হাজীদের ভিত্তিতে গতিশীল হিসাব)
  const groupsOccupancy = useMemo(
    () => getAllGroupsOccupancy(kafelaGroups, inquiries),
    [kafelaGroups, inquiries]
  );

  const groupsOccupancyMap = useMemo(() => {
    const map: Record<string, number> = {};
    groupsOccupancy.forEach((item) => {
      map[item.group.name] = item.currentCount;
      map[item.group.id] = item.currentCount;
    });
    return map;
  }, [groupsOccupancy]);

  // Filter Primary Haji Registration leads (হোমপেজ "হাজী প্রাথমিক রেজিস্ট্রেশন" বাটন থেকে জমা তথ্য)
  const isPrimaryHajiEntry = useCallback((inq: InquiryItem) => {
    return (
      inq.registrationType === 'primary_haji' ||
      inq.serviceId === 'primary-haji-registration' ||
      (!!inq.registrationRef && inq.registrationRef.startsWith('PRIM-'))
    );
  }, []);

  const primaryHajiList = useMemo(() => {
    const list = inquiries.filter(isPrimaryHajiEntry);
    return [...list].sort((a, b) => {
      if (a.status === 'pending' && b.status !== 'pending') return -1;
      if (a.status !== 'pending' && b.status === 'pending') return 1;
      return 0;
    });
  }, [inquiries, isPrimaryHajiEntry]);

  const filteredPrimaryHajis = useMemo(() => {
    const q = primarySearchTerm.trim().toLowerCase();
    return primaryHajiList.filter((item) => {
      if (statusFilter !== 'all' && item.status !== statusFilter) return false;
      if (!q) return true;
      return (
        (item.name || '').toLowerCase().includes(q) ||
        (item.nameBn || '').toLowerCase().includes(q) ||
        (item.phone || '').toLowerCase().includes(q) ||
        (item.presentAddress || '').toLowerCase().includes(q) ||
        (item.registrationRef || '').toLowerCase().includes(q)
      );
    });
  }, [primaryHajiList, primarySearchTerm, statusFilter]);

  const primaryPendingCount = primaryHajiList.filter((h) => h.status === 'pending').length;

  // Filter only Haji & Umrah Registrations (নিশ্চিত করা যে কোনো হাজী আবেদন মিস হবে না)
  const hajiList = useMemo(() => {
    const list = inquiries.filter(
      (inq) =>
        !isPrimaryHajiEntry(inq) &&
        (inq.registrationType === 'haji' ||
          inq.registrationType === 'umrah' ||
          inq.serviceId === 'haji-full-registration' ||
          inq.serviceId === 'hajj-umrah' ||
          isMoallimInquiry(inq) ||
          /ওমরা|উমরা|umrah|হজ/i.test(`${inq.serviceName || ''} ${inq.serviceId || ''}`) ||
          !!inq.hajiUserId ||
          (!!inq.registrationRef && (inq.registrationRef.startsWith('HAJI-') || inq.registrationRef.startsWith('UMD') || inq.registrationRef.startsWith('MUT-'))))
    );
    // পেন্ডিং আবেদনসমূহ সবার শীর্ষে দেখানো যাতে এডমিনের চোখে সহজে পড়ে
    return [...list].sort((a, b) => {
      if (a.status === 'pending' && b.status !== 'pending') return -1;
      if (a.status !== 'pending' && b.status === 'pending') return 1;
      return 0;
    });
  }, [inquiries, isPrimaryHajiEntry]);

  const findLinkedFinance = (haji: InquiryItem): HajiFinanceRecord | undefined => {
    const normalizePhone = (val?: string) => (val || '').replace(/\D+/g, '').trim();
    const normalizeName = (val?: string) => (val || '').trim().toLowerCase().replace(/\s+/g, ' ');

    const byInquiryId = hajiFinanceRecords.find((rec) => rec.inquiryId && rec.inquiryId === haji.id);
    if (byInquiryId) return byInquiryId;

    const byRef = hajiFinanceRecords.find(
      (rec) =>
        (!rec.inquiryId || rec.inquiryId === haji.id) &&
        rec.registrationRef &&
        haji.registrationRef &&
        rec.registrationRef === haji.registrationRef
    );
    if (byRef) return byRef;

    const byUserId = hajiFinanceRecords.find(
      (rec) =>
        (!rec.inquiryId || rec.inquiryId === haji.id) &&
        rec.hajiUserId &&
        haji.hajiUserId &&
        rec.hajiUserId === haji.hajiUserId
    );
    if (byUserId) return byUserId;

    const byDirectId = hajiFinanceRecords.find(
      (rec) => rec.id === haji.id || rec.id === `fin-inq-${haji.id}`
    );
    if (byDirectId) return byDirectId;

    const targetPhone = normalizePhone(haji.phone);
    if (!targetPhone) return undefined;
    const targetName = normalizeName(haji.nameBn || haji.name);

    return hajiFinanceRecords.find((rec) => {
      if (rec.inquiryId && rec.inquiryId !== haji.id) return false;
      const recPhone = normalizePhone(rec.phone);
      if (!recPhone || recPhone !== targetPhone) return false;
      const recName = normalizeName(rec.hajiNameBn || rec.hajiName);
      if (!targetName || !recName) return true;
      return recName === targetName || recName.includes(targetName) || targetName.includes(recName);
    });
  };

  const getRegistrationType = (haji: InquiryItem): 'hajj' | 'umrah' => {
    if (haji.registrationType === 'umrah') return 'umrah';
    const packageLabel = `${haji.serviceName || ''} ${haji.serviceId || ''}`.toLocaleLowerCase();
    if (/ওমরা|উমরা|umrah|omrah/i.test(packageLabel) || haji.serviceId === 'hajj-umrah') return 'umrah';
    if (/মূল\s*হজ|হজ্জ|হজ্ব/i.test(packageLabel) || haji.registrationType === 'haji') return 'hajj';
    const linkedFinance = findLinkedFinance(haji);
    return linkedFinance?.hajiType || 'hajj';
  };

  const activeExpenseHaji = expenseModalHaji
    ? inquiries.find((i) => i.id === expenseModalHaji.id) || expenseModalHaji
    : null;
  const activeExpenseRecord = activeExpenseHaji ? findLinkedFinance(activeExpenseHaji) : undefined;
  const activeExpenseItems = activeExpenseRecord
    ? stripUntouchedDefaultExpenses(activeExpenseRecord.expenses)
    : [];
  const activeExpenseTotal = activeExpenseItems.reduce((sum, item) => sum + (Number(item.amount) || 0), 0);
  const activeExpenseDeposited = activeExpenseRecord ? Number(activeExpenseRecord.totalDeposited) || 0 : 0;
  const activeExpenseNet = activeExpenseDeposited - activeExpenseTotal;

  const canModifyExpenseHaji = (haji: InquiryItem): boolean => {
    const linked = findLinkedFinance(haji);
    const isApproved = linked ? linked.isApproved !== false : haji.status === 'approved';
    return !isSubAdmin && (canEditRecord('finance', isApproved) || canEditRecord('haji-registrations', isApproved));
  };

  const handleAddPilgrimExpense = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeExpenseHaji) return;
    if (!canModifyExpenseHaji(activeExpenseHaji)) {
      showToast('এই হাজীর খরচ যোগ করার অনুমতি নেই।');
      return;
    }
    const parsedAmount = Number(expAmount);
    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      showToast('অনুগ্রহ করে সঠিক খরচের পরিমাণ লিখুন।');
      return;
    }

    let record = findLinkedFinance(activeExpenseHaji);
    if (!record) {
      record = importInquiryToFinance(activeExpenseHaji.id, getRegistrationType(activeExpenseHaji)) || undefined;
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

  const handleDeletePilgrimExpense = (record: HajiFinanceRecord, expense: PilgrimExpenseItem) => {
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

  const getSyncedHajiAmounts = (haji: InquiryItem) => {
    if (isMoallimInquiry(haji)) {
      return { subtotal: 0, discountAmount: 0, discountPercent: 0, finalTotal: 0, paid: 0, due: 0, linkedFinance: undefined };
    }
    const regType = getRegistrationType(haji);
    const defaultBase = regType === 'umrah' ? 165000 : 650000;
    const linkedFinance = findLinkedFinance(haji);

    if (linkedFinance) {
      const subtotal =
        Number(linkedFinance.packagePrice || 0) ||
        (Number(linkedFinance.finalTotalAmount || 0) + Number(linkedFinance.discountAmount || 0)) ||
        Number(haji.subtotalAmount || defaultBase);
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
        haji.discountPercent !== undefined && Number(haji.discountAmount || 0) === discountAmount
          ? Number(haji.discountPercent)
          : subtotal > 0
            ? Math.round((discountAmount / subtotal) * 100)
            : 0;

      return { subtotal, discountAmount, discountPercent, finalTotal, paid, due, linkedFinance };
    }

    const discountAmount = Math.max(0, Number(haji.discountAmount || 0));
    const finalTotal =
      haji.finalTotalAmount !== undefined && Number(haji.finalTotalAmount) > 0
        ? Number(haji.finalTotalAmount)
        : Math.max(0, (Number(haji.subtotalAmount || 0) || defaultBase) - discountAmount);
    const subtotal =
      haji.subtotalAmount !== undefined && Number(haji.subtotalAmount) >= finalTotal
        ? Number(haji.subtotalAmount)
        : finalTotal + discountAmount;
    const paid = Math.max(0, Number(haji.paidAmount || 0));
    const due = Math.max(0, finalTotal - paid);
    const discountPercent =
      haji.discountPercent !== undefined
        ? Number(haji.discountPercent)
        : subtotal > 0
          ? Math.round((discountAmount / subtotal) * 100)
          : 0;

    return { subtotal, discountAmount, discountPercent, finalTotal, paid, due, linkedFinance: undefined };
  };

  const getHajiPaymentHistory = (haji: InquiryItem): PaymentRecord[] => {
    const linkedFinance = findLinkedFinance(haji);
    if (linkedFinance?.payments && linkedFinance.payments.length > 0) {
      return linkedFinance.payments.map((pmt, idx) =>
        idx === 0 && !pmt.receiptDataUrl && haji.paymentReceiptUrl
          ? {
              ...pmt,
              receiptDataUrl: haji.paymentReceiptUrl,
              receiptFileName: pmt.receiptFileName || haji.paymentReceiptName || 'অ্যাডমিশন রসিদ'
            }
          : pmt
      );
    }
    const initialPaid = Math.max(0, Number(haji.paidAmount || 0));
    if (initialPaid > 0) {
      return [
        {
          id: `adm-${haji.id}`,
          amount: initialPaid,
          date: haji.paymentDate || haji.date || new Date().toISOString().split('T')[0],
          method: ((haji.paymentMethod as PaymentMethod) || 'bank'),
          voucherNo: haji.registrationRef || 'ADMISSION',
          receivedBy: 'অফিস ক্যাশ কাউন্টার',
          note: 'অ্যাডমিশন / রেজিস্ট্রেশনের সময় প্রাথমিক জমা',
          receiptDataUrl: haji.paymentReceiptUrl || undefined,
          receiptFileName: haji.paymentReceiptName || (haji.paymentReceiptUrl ? 'অ্যাডমিশন রসিদ' : undefined),
          status: 'approved'
        }
      ];
    }
    return [];
  };

  const hajjRegistrationCount = hajiList.filter((haji) => getRegistrationType(haji) === 'hajj').length;
  const umrahRegistrationCount = hajiList.filter((haji) => getRegistrationType(haji) === 'umrah').length;

  // Statistics
  const totalCount = hajiList.length;
  const pendingCount = hajiList.filter((h) => h.status === 'pending').length;
  const approvedCount = hajiList.filter((h) => h.status === 'approved').length;
  const contactedCount = hajiList.filter((h) => h.status === 'contacted').length;
  const rejectedCount = hajiList.filter((h) => h.status === 'rejected').length;

  // Available Registration Years for chosen drillType (Level 2)
  const availableDrillYears = useMemo(() => {
    if (!drillType) return [];
    const list = hajiList.filter((h) => getRegistrationType(h) === drillType);
    const yearCounts = new Map<string, number>();
    list.forEach((h) => {
      const yr = extractItemYear(h);
      yearCounts.set(yr, (yearCounts.get(yr) || 0) + 1);
    });
    // Ensure active season year '২০২৬' is always visible
    if (!yearCounts.has('২০২৬')) {
      yearCounts.set('২০২৬', 0);
    }
    return Array.from(yearCounts.entries()).map(([year, count]) => ({
      year,
      count
    }));
  }, [hajiList, drillType]);

  // Available Registered Groups for chosen drillType & drillYear (Level 3)
  const availableDrillGroups = useMemo(() => {
    if (!drillType || !drillYear) return [];
    const list = hajiList.filter((h) => {
      if (getRegistrationType(h) !== drillType) return false;
      const yr = extractItemYear(h);
      return yr === drillYear;
    });

    const groupMap = new Map<string, InquiryItem[]>();
    list.forEach((h) => {
      const grp = extractItemGroup(h, inquiries, kafelaGroups);
      if (!groupMap.has(grp)) groupMap.set(grp, []);
      groupMap.get(grp)!.push(h);
    });

    // Also include default kafela groups
    kafelaGroups.forEach((g) => {
      if (!groupMap.has(g.name)) {
        groupMap.set(g.name, []);
      }
    });

    return Array.from(groupMap.entries()).map(([groupName, pilgrims]) => {
      const matchingKafelaGroup = kafelaGroups.find((g) => g.name.toLowerCase() === groupName.toLowerCase());
      return {
        groupName,
        pilgrims,
        count: pilgrims.length,
        leader: matchingKafelaGroup?.leader || 'প্রধান মোয়াল্লেম / কাফেলা পরিচালক',
        maxCapacity: matchingKafelaGroup?.maxCapacity || 50,
        departureDate: matchingKafelaGroup?.departureDate || (drillType === 'umrah' ? 'ডিসেম্বর ২০২৬' : 'জিলহজ ১৪৪৭ হি.')
      };
    }).sort((a, b) => b.count - a.count);
  }, [hajiList, drillType, drillYear, inquiries, kafelaGroups]);

  // Smart global search across ALL Hajis (exact ID -> ONLY that Haji; Name -> ALL same-name Hajis)
  const hajiQuickSearch = useMemo(() => {
    return smartFilterHajis(hajiList, searchTerm, (haji) => ({
      nameBn: haji.nameBn,
      nameEn: haji.nameEn,
      name: haji.name,
      hajiUserId: haji.hajiUserId,
      registrationRef: haji.registrationRef,
      passportNo: haji.passportNo || haji.passportOrNid,
      nidNo: haji.nidNo,
      phone: haji.phone
    }));
  }, [hajiList, searchTerm]);

  // Filtered List based on search, drill-down and filters
  const filteredHajis = useMemo(() => {
    if (searchTerm.trim()) {
      return hajiQuickSearch.results;
    }
    return hajiList.filter((haji) => {
      // Drill-down hierarchical enforcement
      if (viewMode === 'drill') {
        if (drillType && getRegistrationType(haji) !== drillType) return false;
        if (drillYear && extractItemYear(haji) !== drillYear) return false;
        if (drillGroup && extractItemGroup(haji, inquiries, kafelaGroups) !== drillGroup) return false;
      } else {
        if (registrationTypeFilter !== 'all' && getRegistrationType(haji) !== registrationTypeFilter) {
          return false;
        }
        // Group filter
        if (groupFilter !== 'all') {
          if (groupFilter === 'unassigned') {
            if (haji.selectedGroup && haji.selectedGroup.trim() !== '') return false;
          } else if (!matchesKafelaGroupFilter(haji, groupFilter, kafelaGroups)) {
            return false;
          }
        }
      }
      // Status filter
      if (statusFilter !== 'all' && haji.status !== statusFilter) {
        return false;
      }
      // Package filter
      if (packageFilter !== 'all' && haji.serviceName !== packageFilter) {
        return false;
      }
      return true;
    });
  }, [
    hajiList,
    hajiQuickSearch,
    viewMode,
    drillType,
    drillYear,
    drillGroup,
    inquiries,
    kafelaGroups,
    registrationTypeFilter,
    statusFilter,
    packageFilter,
    groupFilter,
    searchTerm
  ]);

  const handleStartBulkIdCardExport = () => {
    if (bulkIdCardExport) return;
    if (filteredHajis.length === 0) {
      showToast('ডাউনলোড করার জন্য তালিকায় কোনো হাজী পাওয়া যায়নি।');
      return;
    }
    const items: BulkHajiIdCardA4Item[] = filteredHajis.map((h) => {
      const latest = inquiries.find((i) => i.id === h.id) || h;
      return {
        haji: latest,
        hajiType: getRegistrationType(latest)
      };
    });
    const isDrill = viewMode === 'drill' && drillGroup;
    const titleLabel = isDrill
      ? `${drillGroup}${drillYear ? ` (${drillYear})` : ''}`
      : groupFilter !== 'all'
      ? groupFilter
      : 'সকল হাজী';
    const fileSlug = isDrill
      ? `${drillType || 'haji'}-${drillYear || ''}-${drillGroup}`
      : groupFilter !== 'all'
      ? groupFilter
      : 'all-hajis';
    setBulkIdCardExport({ items, titleLabel, fileSlug });
  };

  const handleBulkIdCardDone = useCallback(
    (result: { ok: boolean; cancelled?: boolean; count: number; pages: number; fileName?: string }) => {
      setBulkIdCardExport(null);
      if (result.cancelled) {
        showToast('আইডি কার্ড A4 PDF ডাউনলোড বাতিল করা হয়েছে।');
      } else if (result.ok) {
        showToast(
          `মোট ${result.count} জন হাজীর আইডি কার্ড ${result.pages}টি A4 পেজে PDF আকারে ডাউনলোড হয়েছে!`
        );
      } else {
        showToast('আইডি কার্ড A4 PDF তৈরি করতে সমস্যা হয়েছে — অনুগ্রহ করে আবার চেষ্টা করুন।');
      }
    },
    [showToast]
  );

  // Financial summary for selected drillGroup
  const currentDrillGroupSummary = useMemo(() => {
    if (!drillType || !drillYear || !drillGroup) return null;
    const pilgrims = hajiList.filter((h) => {
      if (getRegistrationType(h) !== drillType) return false;
      if (extractItemYear(h) !== drillYear) return false;
      return extractItemGroup(h, inquiries, kafelaGroups) === drillGroup;
    });

    let totalContract = 0;
    let totalDeposited = 0;

    pilgrims.forEach((haji) => {
      if (isMoallimInquiry(haji)) return;
      const synced = getSyncedHajiAmounts(haji);
      totalContract += synced.finalTotal;
      totalDeposited += synced.paid;
    });

    const totalDue = Math.max(0, totalContract - totalDeposited);

    return {
      count: pilgrims.length,
      totalContract,
      totalDeposited,
      totalDue
    };
  }, [hajiList, drillType, drillYear, drillGroup, inquiries, kafelaGroups, hajiFinanceRecords]);

  // Distinct packages for filter dropdown
  const packageOptions = useMemo(() => {
    const set = new Set<string>();
    hajiList.forEach((h) => {
      if (h.serviceName) set.add(h.serviceName);
    });
    return Array.from(set);
  }, [hajiList]);

  // Handle Approve
  const handleApprove = (haji: InquiryItem) => {
    updateInquiryStatus(haji.id, 'approved', 'কাফেলা এডমিন কর্তৃক অনুমোদিত');
  };

  // Handle Delete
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

  // Toggle Password visibility
  const togglePassword = (id: string) => {
    setShowPasswordMap((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  // Copy text helper
  const handleCopy = (text: string, label: string) => {
    try {
      navigator.clipboard.writeText(text);
      showToast(`${label} ক্লিপবোর্ডে কপি করা হয়েছে!`);
    } catch {
      showToast(`${label}: ${text}`);
    }
  };

  // Kafela Group Action Handlers
  const handleOpenAddGroup = () => {
    const nextLetter = String.fromCharCode(65 + (kafelaGroups.length % 26));
    setEditingGroup(null);
    setGroupFormData({
      name: `Group-${nextLetter}`,
      leader: '',
      maxCapacity: 50,
      category: 'হজ্ব ও ওমরাহ',
      departureDate: ''
    });
    setGroupModalOpen(true);
  };

  const handleOpenEditGroup = (group: KafelaGroup) => {
    setEditingGroup(group);
    setGroupFormData({
      name: group.name,
      leader: group.leader || '',
      maxCapacity: group.maxCapacity || 50,
      category: group.category || 'হজ্ব ও ওমরাহ',
      departureDate: group.departureDate || ''
    });
    setGroupModalOpen(true);
  };

  const handleSaveGroup = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = groupFormData.name.trim();
    if (!cleanName) {
      showToast('অনুগ্রহ করে গ্রুপের নাম প্রদান করুন!');
      return;
    }
    const cap = Math.max(1, Number(groupFormData.maxCapacity) || 50);

    if (editingGroup) {
      updateKafelaGroup({
        ...editingGroup,
        name: cleanName,
        leader: groupFormData.leader.trim() || 'নির্ধারিত হয়নি',
        maxCapacity: cap,
        category: groupFormData.category,
        departureDate: groupFormData.departureDate.trim() || undefined
      });
    } else {
      addKafelaGroup({
        name: cleanName,
        leader: groupFormData.leader.trim() || 'নির্ধারিত হয়নি',
        maxCapacity: cap,
        type: 'both',
        category: groupFormData.category,
        departureDate: groupFormData.departureDate.trim() || undefined,
        departureMonth: `কাফেলা গ্রুপ (${cleanName})`
      });
    }
    setGroupModalOpen(false);
  };

  const handleDeleteGroup = (group: KafelaGroup) => {
    const registeredInGroup = inquiries.filter(
      (inq) =>
        (inq.registrationType === 'haji' || inq.registrationType === 'umrah' || inq.serviceId === 'haji-full-registration') &&
        (inq.selectedGroup || '').toLowerCase() === group.name.toLowerCase()
    ).length;

    requestConfirm({
      title: 'কাফেলা গ্রুপ মুছে ফেলা',
      message: registeredInGroup > 0
        ? `সতর্কতা: "${group.name}" গ্রুপে বর্তমানে ${registeredInGroup} জন হজযাত্রী নিবন্ধিত আছেন! আপনি কি নিশ্চিতভাবে এই গ্রুপটি মুছে ফেলতে চান?`
        : `আপনি কি নিশ্চিতভাবে "${group.name}" গ্রুপটি তালিকা থেকে মুছে ফেলতে চান?`,
      confirmText: 'হ্যাঁ, গ্রুপ মুছুন',
      onConfirm: () => {
        deleteKafelaGroup(group.id);
        if (groupFilter === group.name) {
          setGroupFilter('all');
        }
      }
    });
  };

  return (
    <div className="space-y-6 animate-in fade-in duration-200">
      {/* 1. Action Button & Live Smart Search Bar */}
      <div className="bg-gradient-to-r from-[#0b1f1a] via-[#12362c] to-[#0f2922] text-white p-4 sm:p-5 rounded-3xl shadow-sm border border-[#DCB473]/30">
        <div className="flex flex-col sm:flex-row sm:items-center gap-3">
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

          {/* Search Field with instant Name/ID smart lookup */}
          <div className="relative flex-1 min-w-[220px]">
            <Search className="w-4 h-4 text-stone-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="হাজীর নাম বা আইডি (User ID / রেফারেন্স / পাসপোর্ট / NID / মোবাইল) দিয়ে খুঁজুন..."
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

            {searchTerm.trim() && (
              <div className="absolute left-0 right-0 top-full mt-2 z-40 rounded-2xl border border-[#DCB473]/70 bg-white text-stone-800 shadow-2xl overflow-hidden">
                <div className="px-3.5 py-2 bg-[#0f2922] text-white flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="font-bold text-[#DCB473]">
                    {hajiQuickSearch.results.length === 0
                      ? 'কোনো হাজী পাওয়া যায়নি'
                      : hajiQuickSearch.isExactIdMatch
                      ? 'আইডি অনুযায়ী সঠিক হাজী পাওয়া গেছে'
                      : `মোট ${hajiQuickSearch.results.length} জন হাজী পাওয়া গেছে`}
                  </span>
                  {canSubAdminAdd('haji-registrations') && (
                    <button
                      type="button"
                      onClick={() => openInquiryModal('new-haji')}
                      className="px-2.5 py-1 rounded-lg bg-[#DCB473] hover:bg-[#e5c284] text-[#0f2922] font-bold text-[11px] inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Plus className="w-3 h-3" />
                      <span>নতুন হাজী যোগ</span>
                    </button>
                  )}
                </div>

                {hajiQuickSearch.results.length === 0 ? (
                  <p className="p-4 text-center text-xs text-stone-500">
                    “{searchTerm}” নামে বা আইডিতে কোনো হাজী পাওয়া যায়নি।
                  </p>
                ) : (
                  <div className="max-h-80 overflow-y-auto divide-y divide-stone-100">
                    {hajiQuickSearch.results.map((haji) => {
                      const displayName = haji.nameBn || haji.name;
                      const displayId = haji.hajiUserId?.trim() || haji.registrationRef?.trim() || haji.id;
                      const photo = getHajiProfilePhoto(haji);
                      const hType = extractItemType(haji);
                      return (
                        <div
                          key={haji.id}
                          onClick={() => setSelectedProfileHaji(haji)}
                          className="p-3 hover:bg-emerald-50/60 transition-colors cursor-pointer flex flex-wrap items-center justify-between gap-3"
                        >
                          <div className="flex items-center gap-3 min-w-0 flex-1">
                            <div className="w-10 h-10 rounded-full bg-[#0f2922]/10 border border-[#DCB473]/40 overflow-hidden shrink-0 flex items-center justify-center">
                              {photo ? (
                                <img src={photo} alt={displayName} className="w-full h-full object-cover" />
                              ) : (
                                <User className="w-4 h-4 text-[#0f2922]/70" />
                              )}
                            </div>
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="text-xs sm:text-sm font-extrabold text-[#0f2922] truncate">
                                  {displayName}
                                </span>
                                <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded bg-emerald-50 text-emerald-900 border border-emerald-200">
                                  {displayId}
                                </span>
                                <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-stone-100 text-stone-700">
                                  {hType === 'umrah' ? 'ওমরাহ্' : 'মূল হজ'}
                                </span>
                              </div>
                              <p className="text-[11px] text-stone-500 truncate mt-0.5">
                                {haji.phone || 'ফোন নেই'}
                                {haji.selectedGroup ? ` · ${haji.selectedGroup}` : ''}
                                {haji.passportNo ? ` · পাসপোর্ট: ${haji.passportNo}` : ''}
                              </p>
                            </div>
                          </div>

                          <div
                            className="flex items-center gap-1.5 shrink-0"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <button
                              type="button"
                              onClick={() => setSelectedProfileHaji(haji)}
                              className="px-2.5 py-1.5 rounded-lg bg-[#0f2922] hover:bg-[#184035] text-[#DCB473] text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                            >
                              <Eye className="w-3 h-3" />
                              <span>প্রোফাইল</span>
                            </button>
                            {canEditRecord('haji-registrations', haji.status === 'approved') && (
                              <button
                                type="button"
                                onClick={() => openInquiryModal(haji)}
                                className="px-2.5 py-1.5 rounded-lg bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-200 text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                              >
                                <Edit className="w-3 h-3" />
                                <span>এডিট</span>
                              </button>
                            )}
                            {canDeleteRecord('haji-registrations', haji.status === 'approved') && (
                              <button
                                type="button"
                                onClick={() => {
                                  requestConfirm({
                                    title: 'হাজী প্রোফাইল মুছুন',
                                    message: `আপনি কি নিশ্চিতভাবে "${displayName}" এর তথ্য মুছে ফেলতে চান?`,
                                    confirmText: 'হ্যাঁ, মুছে ফেলুন',
                                    onConfirm: () => deleteInquiry(haji.id)
                                  });
                                }}
                                className="p-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 cursor-pointer"
                                title="মুছে ফেলুন"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* ======================================================== */}
      {/* 4-LEVEL HIERARCHY DRILL-DOWN CONSOLES                      */}
      {/* ======================================================== */}

      {/* STEP 1: হজের ধরন নির্বাচন (১। মূল হজ vs ২। ওমরাহ্ হজ vs ৩। Primary Haji Registration) */}
      {viewMode === 'drill' && drillType === null && !showPrimaryHajiView && (
        <div className="motion-tab-enter bg-white p-6 sm:p-8 rounded-3xl border border-stone-200 shadow-sm space-y-6">
          <div className="text-center max-w-xl mx-auto">
            <h3 className="text-xl sm:text-2xl font-black text-[#0f2922]">
              হজের ধরন নির্বাচন করুন
            </h3>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-5 max-w-5xl mx-auto">
            {/* Card 1: মূল হজ */}
            <div
              onClick={() => {
                setShowPrimaryHajiView(false);
                setDrillType('hajj');
                setDrillYear(null);
                setDrillGroup(null);
              }}
              className="group bg-gradient-to-br from-amber-50/80 via-white to-amber-50/40 border-2 border-amber-300 hover:border-[#0f2922] hover:shadow-lg p-6 rounded-3xl transition-all cursor-pointer flex flex-col justify-between"
            >
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <div className="w-12 h-12 rounded-2xl bg-[#0f2922] text-[#DCB473] flex items-center justify-center font-black text-xl shadow-xs">
                    ১
                  </div>
                  <span className="px-3 py-1 rounded-full bg-amber-100 text-amber-900 text-xs font-extrabold">
                    {hajjRegistrationCount} জন নিবন্ধিত
                  </span>
                </div>
                <h4 className="text-xl font-black text-[#0f2922] group-hover:text-amber-700 transition-colors flex items-center gap-2">
                  <Compass className="w-5 h-5 text-[#DCB473]" />
                  <span>১। মূল হজ</span>
                </h4>
              </div>

              <div className="mt-5 pt-4 border-t border-amber-200/60 flex items-center justify-between text-xs font-bold text-amber-900 group-hover:text-[#0f2922]">
                <span>সাল নির্বাচন</span>
                <span className="text-base group-hover:translate-x-1 transition-transform">➔</span>
              </div>
            </div>

            {/* Card 2: ওমরাহ্ হজ */}
            <div
              onClick={() => {
                setShowPrimaryHajiView(false);
                setDrillType('umrah');
                setDrillYear(null);
                setDrillGroup(null);
              }}
              className="group bg-gradient-to-br from-emerald-50/80 via-white to-emerald-50/40 border-2 border-emerald-300 hover:border-emerald-600 hover:shadow-lg p-6 rounded-3xl transition-all cursor-pointer flex flex-col justify-between"
            >
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <div className="w-12 h-12 rounded-2xl bg-emerald-700 text-white flex items-center justify-center font-black text-xl shadow-xs">
                    ২
                  </div>
                  <span className="px-3 py-1 rounded-full bg-emerald-100 text-emerald-900 text-xs font-extrabold">
                    {umrahRegistrationCount} জন নিবন্ধিত
                  </span>
                </div>
                <h4 className="text-xl font-black text-emerald-950 group-hover:text-emerald-700 transition-colors flex items-center gap-2">
                  <Users className="w-5 h-5 text-emerald-600" />
                  <span>২। ওমরাহ্ হজ</span>
                </h4>
              </div>

              <div className="mt-5 pt-4 border-t border-emerald-200/60 flex items-center justify-between text-xs font-bold text-emerald-900 group-hover:text-emerald-700">
                <span>সাল নির্বাচন</span>
                <span className="text-base group-hover:translate-x-1 transition-transform">➔</span>
              </div>
            </div>

            {/* Card 3: Primary Haji Registration */}
            <div
              onClick={() => {
                setDrillType(null);
                setDrillYear(null);
                setDrillGroup(null);
                setShowPrimaryHajiView(true);
              }}
              className="group bg-gradient-to-br from-teal-50/80 via-white to-stone-50 border-2 border-teal-300 hover:border-[#0f2922] hover:shadow-lg p-6 rounded-3xl transition-all cursor-pointer flex flex-col justify-between"
            >
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="w-12 h-12 rounded-2xl bg-teal-700 text-[#E5C97B] flex items-center justify-center font-black text-xl shadow-xs">
                    ৩
                  </div>
                  <span className="px-3 py-1 rounded-full bg-teal-100 text-teal-900 text-xs font-extrabold">
                    {primaryHajiList.length} জন{primaryPendingCount > 0 ? ` (${primaryPendingCount} নতুন)` : ''}
                  </span>
                </div>
                <h4 className="text-xl font-black text-[#0f2922] group-hover:text-teal-700 transition-colors flex items-center gap-2">
                  <FileText className="w-5 h-5 text-teal-600 shrink-0" />
                  <span>Primary Haji Registration</span>
                </h4>
                <p className="text-xs text-stone-600">
                  হোমপেজ থেকে জমা দেওয়া নাম, মোবাইল ও ঠিকানা
                </p>
              </div>

              <div className="mt-5 pt-4 border-t border-teal-200/60 flex items-center justify-between text-xs font-bold text-teal-900 group-hover:text-[#0f2922]">
                <span>তালিকা দেখুন</span>
                <span className="text-base group-hover:translate-x-1 transition-transform">➔</span>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* DEDICATED VIEW: Primary Haji Registration */}
      {viewMode === 'drill' && showPrimaryHajiView && (
        <div className="motion-tab-enter bg-white p-5 sm:p-6 rounded-3xl border border-stone-200 shadow-sm space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-stone-100">
            <div>
              <h3 className="text-xl sm:text-2xl font-black text-[#0f2922]">
                Primary Haji Registration
              </h3>
              <p className="text-xs text-stone-500 mt-0.5">
                হাজী প্রাথমিক রেজিস্ট্রেশন ফরম থেকে প্রাপ্ত তথ্যসমূহ ({filteredPrimaryHajis.length} জন)
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowPrimaryHajiView(false)}
              className="px-4 py-2 rounded-xl border border-stone-300 bg-stone-50 hover:bg-stone-100 text-stone-700 text-xs font-bold flex items-center gap-1.5 cursor-pointer self-start sm:self-auto"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>ফিরে যান</span>
            </button>
          </div>

          <div className="relative max-w-md">
            <Search className="w-4 h-4 text-stone-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={primarySearchTerm}
              onChange={(e) => setPrimarySearchTerm(e.target.value)}
              placeholder="নাম, মোবাইল নম্বর, ঠিকানা বা রেফারেন্স খুঁজুন..."
              className="w-full pl-10 pr-8 py-2 text-xs sm:text-sm rounded-xl border border-stone-300 focus:outline-none focus:ring-2 focus:ring-[#DCB473] bg-stone-50/50 focus:bg-white"
            />
            {primarySearchTerm && (
              <button
                type="button"
                onClick={() => setPrimarySearchTerm('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-stone-400 hover:text-stone-600 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          {filteredPrimaryHajis.length === 0 ? (
            <div className="text-center py-12 bg-stone-50 rounded-2xl border border-dashed border-stone-300 text-stone-500 text-sm">
              এখনও কোনো প্রাথমিক হাজী রেজিস্ট্রেশন জমা হয়নি।
            </div>
          ) : (
            <div className="overflow-x-auto rounded-2xl border border-stone-200">
              <table className="w-full text-left border-collapse text-xs sm:text-sm">
                <thead className="bg-[#0f2922] text-[#E5C97B]">
                  <tr>
                    <th className="px-4 py-3 font-bold whitespace-nowrap"># / রেফারেন্স</th>
                    <th className="px-4 py-3 font-bold whitespace-nowrap">হাজীর নাম</th>
                    <th className="px-4 py-3 font-bold whitespace-nowrap">ধরণ</th>
                    <th className="px-4 py-3 font-bold whitespace-nowrap">মোবাইল নম্বর</th>
                    <th className="px-4 py-3 font-bold">ঠিকানা</th>
                    <th className="px-4 py-3 font-bold whitespace-nowrap">তারিখ</th>
                    <th className="px-4 py-3 font-bold whitespace-nowrap">স্ট্যাটাস</th>
                    <th className="px-4 py-3 font-bold text-right whitespace-nowrap">অ্যাকশন</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100 bg-white">
                  {filteredPrimaryHajis.map((item, idx) => {
                    const statusBadge =
                      item.status === 'approved'
                        ? { text: 'অনুমোদিত', cls: 'bg-emerald-50 text-emerald-800 border-emerald-200' }
                        : item.status === 'contacted'
                        ? { text: 'যোগাযোগকৃত', cls: 'bg-blue-50 text-blue-800 border-blue-200' }
                        : item.status === 'rejected'
                        ? { text: 'বাতিল', cls: 'bg-rose-50 text-rose-800 border-rose-200' }
                        : { text: 'পেন্ডিং', cls: 'bg-amber-50 text-amber-800 border-amber-200' };
                    const isUmrah = /ওমরাহ|umrah/i.test(`${item.serviceName || ''} ${item.message || ''}`);

                    return (
                      <tr key={item.id} className="hover:bg-stone-50/80 transition-colors">
                        <td className="px-4 py-3 whitespace-nowrap">
                          <span className="font-bold text-stone-500 mr-1.5">{idx + 1}.</span>
                          <span className="font-mono text-xs font-semibold text-[#0f2922]">
                            {item.hajiUserId?.trim() || item.registrationRef?.trim() || item.id}
                          </span>
                        </td>
                        <td className="px-4 py-3 font-bold text-stone-900 whitespace-nowrap">
                          {item.nameBn || item.name}
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap">
                          <span className={`text-xs font-bold ${isUmrah ? 'text-emerald-700' : 'text-amber-800'}`}>
                            {isUmrah ? 'পবিত্র ওমরাহ্' : 'পবিত্র হজ্ব ২০২৬'}
                          </span>
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap">
                          <a
                            href={`tel:${item.phone}`}
                            className="inline-flex items-center gap-1.5 font-mono font-semibold text-emerald-800 hover:underline tabular-nums"
                          >
                            <Phone className="w-3.5 h-3.5 text-emerald-600" />
                            <span>{item.phone}</span>
                          </a>
                        </td>
                        <td className="px-4 py-3 text-stone-700 max-w-xs">
                          <span className="inline-flex items-start gap-1.5">
                            <MapPin className="w-3.5 h-3.5 text-[#C9A24B] shrink-0 mt-0.5" />
                            <span>{item.presentAddress || '—'}</span>
                          </span>
                        </td>
                        <td className="px-4 py-3 text-stone-500 whitespace-nowrap tabular-nums">
                          {item.date}
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap">
                          <span className={`px-2.5 py-1 rounded-lg text-xs font-bold border ${statusBadge.cls}`}>
                            {statusBadge.text}
                          </span>
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap">
                          <div className="flex items-center justify-end gap-1.5">
                            {canSubAdminEdit('haji-registrations') && item.status !== 'contacted' && (
                              <button
                                type="button"
                                onClick={() => updateInquiryStatus(item.id, 'contacted')}
                                title="যোগাযোগকৃত চিহ্নিত করুন"
                                className="px-2.5 py-1.5 rounded-lg bg-blue-50 hover:bg-blue-100 text-blue-800 border border-blue-200 text-xs font-bold cursor-pointer"
                              >
                                কল হয়েছে
                              </button>
                            )}
                            {canApproveRecords && item.status !== 'approved' && (
                              <button
                                type="button"
                                onClick={() => updateInquiryStatus(item.id, 'approved')}
                                title="অনুমোদন করুন"
                                className="p-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 cursor-pointer"
                              >
                                <Check className="w-3.5 h-3.5" />
                              </button>
                            )}
                            {canSubAdminDelete('haji-registrations') && (
                              <button
                                type="button"
                                onClick={() =>
                                  requestConfirm({
                                    title: 'প্রাথমিক রেজিস্ট্রেশন মুছে ফেলুন',
                                    message: `আপনি কি নিশ্চিতভাবে "${item.name}"-এর প্রাথমিক রেজিস্ট্রেশন মুছে ফেলতে চান?`,
                                    confirmText: 'হ্যাঁ, মুছুন',
                                    onConfirm: () => deleteInquiry(item.id)
                                  })
                                }
                                title="মুছে ফেলুন"
                                className="p-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* STEP 2: রেজিস্ট্রেশনের সাল নির্বাচন */}
      {viewMode === 'drill' && !showPrimaryHajiView && drillType !== null && drillYear === null && (
        <div className="bg-white p-6 sm:p-8 rounded-3xl border border-stone-200 shadow-sm space-y-6 animate-in fade-in duration-150">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-stone-100">
            <h3 className="text-xl sm:text-2xl font-black text-[#0f2922]">
              {drillType === 'hajj' ? 'মূল হজ' : 'ওমরাহ্ হজ'} — সাল নির্বাচন
            </h3>

            <button
              type="button"
              onClick={() => {
                setDrillType(null);
                setDrillYear(null);
                setDrillGroup(null);
              }}
              className="px-3.5 py-2 rounded-xl bg-stone-100 hover:bg-stone-200 text-stone-700 font-bold text-xs flex items-center gap-1.5 transition-colors cursor-pointer self-start sm:self-auto"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>← হজের ধরন পরিবর্তন</span>
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4 max-w-3xl">
            {availableDrillYears.map(({ year, count }) => (
              <div
                key={year}
                onClick={() => {
                  setDrillYear(year);
                  setDrillGroup(null);
                }}
                className="group bg-gradient-to-br from-stone-50 to-white hover:from-amber-50/50 hover:to-white border-2 border-stone-200 hover:border-[#DCB473] p-5 rounded-2xl shadow-xs hover:shadow-md transition-all cursor-pointer flex flex-col justify-between"
              >
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <Calendar className="w-6 h-6 text-[#DCB473]" />
                    <span className="px-2.5 py-0.5 rounded-full bg-[#0f2922] text-[#DCB473] text-xs font-mono font-bold">
                      {count} জন যাত্রী
                    </span>
                  </div>
                  <h4 className="text-lg font-black text-[#0f2922] group-hover:text-amber-800">
                    {year} সাল (১৪৪৭ হি.)
                  </h4>
                  <p className="text-[11px] text-stone-500 mt-1">
                    {drillType === 'hajj' ? 'মূল হজ সেশন' : 'ওমরাহ্ হজ কাফেলা সেশন'}
                  </p>
                </div>

                <div className="mt-4 pt-3 border-t border-stone-100 flex items-center justify-between text-xs font-bold text-stone-700 group-hover:text-[#0f2922]">
                  <span>রেজিস্ট্রেশনকৃত গ্রুপ দেখুন</span>
                  <span className="group-hover:translate-x-1 transition-transform">➔</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* STEP 3: রেজিস্ট্রেশনকৃত কাফেলা গ্রুপ নির্বাচন */}
      {viewMode === 'drill' && drillType !== null && drillYear !== null && drillGroup === null && (
        <div className="bg-white p-6 sm:p-8 rounded-3xl border border-stone-200 shadow-sm space-y-6 animate-in fade-in duration-150">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-stone-100">
            <h3 className="text-xl sm:text-2xl font-black text-[#0f2922]">
              {drillType === 'hajj' ? 'মূল হজ' : 'ওমরাহ্ হজ'} ({drillYear}) — গ্রুপ নির্বাচন
            </h3>

            <div className="flex items-center gap-2 self-start sm:self-auto">
              <button
                type="button"
                onClick={() => {
                  setDrillYear(null);
                  setDrillGroup(null);
                }}
                className="px-3.5 py-2 rounded-xl bg-stone-100 hover:bg-stone-200 text-stone-700 font-bold text-xs flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>← সাল পরিবর্তন</span>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {availableDrillGroups.map((grp) => {
              const hasPilgrims = grp.count > 0;
              return (
                <div
                  key={grp.groupName}
                  onClick={() => setDrillGroup(grp.groupName)}
                  className={`group p-5 rounded-2xl border-2 transition-all cursor-pointer flex flex-col justify-between ${
                    hasPilgrims
                      ? 'bg-gradient-to-br from-emerald-50/70 via-white to-purple-50/30 border-emerald-400 hover:border-[#0f2922] shadow-xs hover:shadow-md'
                      : 'bg-stone-50/80 border-stone-200 hover:border-stone-300'
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between mb-2">
                      <span className="font-mono text-xs font-bold text-[#0f2922] bg-white px-2.5 py-1 rounded-lg border border-stone-200 shadow-2xs">
                        {grp.groupName}
                      </span>
                      <span
                        className={`text-xs font-bold px-2.5 py-0.5 rounded-full ${
                          hasPilgrims
                            ? 'bg-emerald-600 text-white font-mono'
                            : 'bg-stone-200 text-stone-600'
                        }`}
                      >
                        {grp.count} জন হাজী নিবন্ধিত
                      </span>
                    </div>

                    <h4 className="text-base font-black text-stone-900 group-hover:text-emerald-800">
                      {grp.groupName}
                    </h4>
                    <p className="text-xs text-stone-600 mt-1">
                      মোয়াল্লেম / গাইড: <b>{grp.leader}</b>
                    </p>
                    <p className="text-[11px] text-stone-500 mt-0.5">
                      সফর সূচি: {grp.departureDate} · আসন ক্ষমতা: {grp.maxCapacity} জন
                    </p>
                  </div>

                  <div className="mt-4 pt-3 border-t border-stone-200/60 flex items-center justify-between text-xs font-extrabold text-[#0f2922]">
                    <span>হাজীদের পূর্ণ তালিকা ও হিসাব দেখুন</span>
                    <span className="group-hover:translate-x-1 transition-transform">➔</span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* STEP 4: Group Header Banner with Financial Summary if in Drill Mode and Group is chosen */}
      {viewMode === 'drill' && drillGroup && (
        <div className="bg-gradient-to-br from-white via-[#FAF8F5] to-white rounded-3xl p-5 sm:p-6 shadow-md border-2 border-[#DCB473]/70 space-y-4 animate-in fade-in duration-150">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-stone-200">
            <div>
              <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#0f2922] text-[#DCB473] text-[11px] font-bold tracking-wide uppercase shadow-xs mb-1">
                <CheckCircle2 className="w-3.5 h-3.5 text-[#DCB473]" />
                <span>ধাপ ৪: গ্রুপে রেজিস্ট্রেশনকৃত হাজীদের তালিকা ও আর্থিক সমীকরণ</span>
              </div>
              <h3 className="text-lg sm:text-xl font-black text-[#0f2922] flex items-center gap-2">
                <span>গ্রুপ: {drillGroup}</span>
                <span className="text-xs font-bold text-stone-600 bg-stone-100 px-2.5 py-0.5 rounded-lg border border-stone-200">
                  {drillType === 'hajj' ? 'মূল হজ' : 'ওমরাহ্ হজ'} · {drillYear} সাল
                </span>
              </h3>
              <p className="text-xs text-stone-500">
                এই গ্রুপে রেজিস্ট্রেশনকৃত হাজীদের তালিকা এবং নির্ধারিত, পরিশোধিত ও ডিউ টাকার হিসাব সমীকরণ।
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
              <button
                type="button"
                onClick={handleStartBulkIdCardExport}
                disabled={filteredHajis.length === 0 || Boolean(bulkIdCardExport)}
                className="px-3.5 py-2 rounded-xl bg-[#0f2922] hover:bg-[#163a30] disabled:opacity-50 disabled:cursor-not-allowed text-[#DCB473] font-bold text-xs flex items-center gap-1.5 shadow-xs transition-colors cursor-pointer"
                title="এই তালিকার সকল হাজীর আইডি কার্ড একসাথে A4 পেজে (প্রতি পেজে ৪টি) PDF আকারে ডাউনলোড করুন"
              >
                {bulkIdCardExport ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <IdCard className="w-3.5 h-3.5" />
                )}
                <span>আইডিকার্ড ডাউনলোড ({filteredHajis.length})</span>
                <Download className="w-3 h-3 opacity-85" />
              </button>
              <button
                type="button"
                onClick={() => setDrillGroup(null)}
                className="px-3.5 py-2 rounded-xl bg-stone-100 hover:bg-stone-200 text-stone-800 font-bold text-xs flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>← গ্রুপ পরিবর্তন</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setDrillYear(null);
                  setDrillGroup(null);
                }}
                className="px-3.5 py-2 rounded-xl bg-stone-100 hover:bg-stone-200 text-stone-700 font-bold text-xs transition-colors cursor-pointer"
              >
                সাল পরিবর্তন
              </button>
            </div>
          </div>

          {/* 3 Prominent Calculation Cards for the selected Group */}
          {currentDrillGroupSummary && (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5 items-stretch">
              {/* ১. রেজিস্ট্রেশনকৃত টাকার পরিমাণ */}
              <div className="bg-white p-4 sm:p-4.5 rounded-2xl border-2 border-[#0f2922]/20 shadow-xs relative flex flex-col justify-between">
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-[#0f2922]">
                      <span className="w-5 h-5 rounded-full bg-[#0f2922] text-[#DCB473] text-[11px] flex items-center justify-center font-bold">১</span>
                      <span>রেজিস্ট্রেশনকৃত টাকার পরিমাণ</span>
                    </span>
                    <span className="text-[10px] bg-stone-100 text-stone-600 font-bold px-2 py-0.5 rounded-full">
                      ধার্যকৃত মোট
                    </span>
                  </div>
                  <p className="text-[11px] text-stone-500 mb-1.5">
                    {drillGroup} গ্রুপে হাজী রেজিস্ট্রেশনের সময় ধার্যকৃত টাকা
                  </p>
                  <div className="text-xl sm:text-2xl font-black text-[#0f2922]">
                    {formatBDT(currentDrillGroupSummary.totalContract)}
                  </div>
                </div>
              </div>

              {/* ২. পরিশোধিত টাকার পরিমাণ */}
              <div className="bg-emerald-50/50 p-4 sm:p-4.5 rounded-2xl border-2 border-emerald-300 shadow-xs relative flex flex-col justify-between">
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-emerald-900">
                      <span className="w-5 h-5 rounded-full bg-emerald-700 text-white text-[11px] flex items-center justify-center font-bold">২</span>
                      <span>পরিশোধিত টাকার পরিমাণ</span>
                    </span>
                    <span className="text-[10px] bg-emerald-100 text-emerald-800 font-bold px-2 py-0.5 rounded-full">
                      মোট জমা
                    </span>
                  </div>
                  <p className="text-[11px] text-stone-500 mb-1.5">
                    এই গ্রুপের যাত্রীদের থেকে আদায়কৃত মোট জমা টাকা
                  </p>
                  <div className="text-xl sm:text-2xl font-black text-emerald-700">
                    {formatBDT(currentDrillGroupSummary.totalDeposited)}
                  </div>
                </div>
              </div>

              {/* ৩. ডিউ টাকার পরিমাণ */}
              <div className="bg-rose-50/50 p-4 sm:p-4.5 rounded-2xl border-2 border-rose-300 shadow-xs relative flex flex-col justify-between">
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-rose-900">
                      <span className="w-5 h-5 rounded-full bg-rose-600 text-white text-[11px] flex items-center justify-center font-bold">৩</span>
                      <span>ডিউ টাকার পরিমাণ</span>
                    </span>
                    <span className="text-[10px] bg-rose-100 text-rose-800 font-bold px-2 py-0.5 rounded-full">
                      মোট বকেয়া
                    </span>
                  </div>
                  <p className="text-[11px] text-stone-500 mb-1.5">
                    রেজিস্ট্রেশনকৃত টাকা − পরিশোধিত টাকা = মোট ডিউ
                  </p>
                  <div className="text-xl sm:text-2xl font-black text-rose-700">
                    {formatBDT(currentDrillGroupSummary.totalDue)}
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* 2.5. Kafela Groups Capacity Summary Widget (এডমিন ইচ্ছামত গ্রুপ বাড়াতে ও কমাতে পারবেন) */}
      {viewMode === 'flat' && (
      <div className="bg-white p-5 sm:p-6 rounded-3xl border border-stone-200/90 shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-stone-100">
          <div className="space-y-0.5">
            <div className="flex items-center gap-2">
              <Users className="w-5 h-5 text-purple-700" />
              <h3 className="text-sm sm:text-base font-bold text-[#0f2922]">
                কাফেলা গ্রুপভিত্তিক হজযাত্রী আসন ট্র্যাকার (গ্রুপ নিয়ন্ত্রণ ও আসন সংখ্যা)
              </h3>
            </div>
            <p className="text-[11px] text-stone-500">
              হাজীরা যে গ্রুপ সিলেক্ট করে আবেদন করেছেন শুধুমাত্র তাদেরই সংখ্যা গণনা হচ্ছে। এডমিন প্রয়োজনে যেকোনো গ্রুপ যোগ, সম্পাদনা বা মুছে ফেলতে পারেন।
            </p>
          </div>

          {(canSubAdminAdd('haji-registrations') || (!isEmployee && canSubAdminEdit('haji-registrations'))) ? (
            <div className="flex items-center gap-2 self-start sm:self-auto shrink-0">
              {canSubAdminAdd('haji-registrations') && (
                <button
                  type="button"
                  onClick={handleOpenAddGroup}
                  className="px-3.5 py-1.5 bg-purple-700 hover:bg-purple-800 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 shadow-xs transition-colors cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>+ নতুন গ্রুপ যোগ করুন</span>
                </button>
              )}
              {!isEmployee && canSubAdminEdit('haji-registrations') && (
                <button
                  type="button"
                  onClick={() => {
                    requestConfirm({
                      title: 'কাফেলা গ্রুপ ডিফল্ট রিসেট',
                      message: 'আপনি কি কাফেলা গ্রুপগুলো প্রাথমিক অবস্থায় (Group-A, Group-B, Group-C) রিসেট করতে চান?',
                      confirmText: 'হ্যাঁ, রিসেট করুন',
                      onConfirm: resetKafelaGroups
                    });
                  }}
                  title="ডিফল্ট গ্রুপ রিসেট"
                  className="p-2 bg-stone-100 hover:bg-stone-200 text-stone-600 rounded-xl text-xs transition-colors cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          ) : (
            <span className="text-[11px] font-semibold text-stone-500 bg-stone-200/70 px-2.5 py-1 rounded-lg">
              রিড-অনলি মোড
            </span>
          )}
        </div>

        {/* Groups Occupancy Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {kafelaGroups.map((group) => {
            const count = groupsOccupancyMap[group.name] || 0;
            const max = group.maxCapacity || MAX_PILGRIMS_PER_GROUP;
            const pct = Math.min(100, Math.round((count / max) * 100));
            const isFull = count >= max;

            return (
              <div
                key={group.id}
                className={`p-3.5 rounded-2xl border transition-all ${
                  groupFilter === group.name
                    ? 'border-purple-600 bg-purple-50/80 ring-2 ring-purple-200'
                    : 'border-stone-200 bg-stone-50/60 hover:bg-white'
                }`}
              >
                <div className="flex items-center justify-between mb-1.5">
                  <button
                    type="button"
                    onClick={() => setGroupFilter(groupFilter === group.name ? 'all' : group.name)}
                    className="font-bold text-xs text-stone-800 hover:text-purple-700 flex items-center gap-1.5 cursor-pointer text-left"
                  >
                    <Compass className="w-3.5 h-3.5 text-purple-600" />
                    <span>{group.name}</span>
                  </button>
                  <span
                    className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                      isFull
                        ? 'bg-rose-100 text-rose-700'
                        : 'bg-purple-100 text-purple-700'
                    }`}
                  >
                    {count}/{max}
                  </span>
                </div>
                <div className="w-full bg-stone-200 rounded-full h-1.5 mb-2 overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all ${
                      isFull ? 'bg-rose-500' : 'bg-purple-600'
                    }`}
                    style={{ width: `${pct}%` }}
                  />
                </div>
                <div className="flex items-center justify-between text-[11px] text-stone-500">
                  <span className="truncate max-w-[120px] flex items-center gap-1">
                    {group.isApproved === false && (
                      <span className="px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 text-[9px] font-bold">পেন্ডিং</span>
                    )}
                    {group.leader || 'মোয়াল্লিম'}
                  </span>
                  <div className="flex items-center gap-1 flex-wrap justify-end">
                    <EditLogBadge targetId={group.id} targetTitle={group.name} compact />
                    {canApproveRecords && group.isApproved === false && (
                      <button
                        type="button"
                        onClick={() => updateKafelaGroup({ ...group, isApproved: true })}
                        className="px-1.5 py-0.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded text-[9px] font-bold cursor-pointer"
                        title="গ্রুপ অনুমোদন করুন"
                      >
                        অনুমোদন
                      </button>
                    )}
                    {canEditRecord('haji-registrations', group.isApproved !== false) && (
                      <button
                        type="button"
                        onClick={() => handleOpenEditGroup(group)}
                        className="p-1 hover:bg-stone-200 rounded text-stone-600 cursor-pointer"
                        title="গ্রুপ সম্পাদনা"
                      >
                        <Edit3 className="w-3 h-3" />
                      </button>
                    )}
                    {canDeleteRecord('haji-registrations', group.isApproved !== false) && (
                      <button
                        type="button"
                        onClick={() => handleDeleteGroup(group)}
                        className="p-1 hover:bg-rose-100 rounded text-rose-600 cursor-pointer"
                        title="গ্রুপ মুছুন"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
      )}

      {/* 3. Haji Registrations List - Displayed in Flat Mode OR at Step 4 (when group is selected) */}
      {(viewMode === 'flat' || (drillType !== null && drillYear !== null && drillGroup !== null)) && (
      filteredHajis.length === 0 ? (
        <div className="bg-white rounded-3xl p-12 text-center border border-stone-200 shadow-xs">
          <div className="w-16 h-16 rounded-2xl bg-stone-100 text-stone-400 flex items-center justify-center mx-auto mb-3">
            <Compass className="w-8 h-8" />
          </div>
          <h3 className="text-base font-bold text-stone-700 mb-1">কোনো হাজী নিবন্ধন পাওয়া যায়নি</h3>
          <p className="text-xs text-stone-500 max-w-md mx-auto">
            {searchTerm || statusFilter !== 'all' || packageFilter !== 'all'
              ? 'আপনার ফিল্টারের সাথে মিলে এমন কোনো আবেদন পাওয়া যায়নি। ফিল্টার পরিবর্তন করে পুনরায় চেষ্টা করুন।'
              : 'এখনও কোনো হাজী প্রাক-নিবন্ধন আবেদন জমা হয়নি। ওয়েবসাইট থেকে নতুন নিবন্ধন আসলে তা স্বয়ংক্রিয়ভাবে এখানে পেন্ডিং অবস্থায় জমা হবে।'}
          </p>
        </div>
      ) : (
        <div className="bg-white rounded-3xl border border-stone-200/90 shadow-xs overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 bg-[#FAF8F5] border-b border-stone-200">
            <div className="text-xs font-bold text-[#0f2922] flex items-center gap-2">
              <Users className="w-4 h-4 text-[#0f2922]" />
              <span>
                {viewMode === 'drill' && drillGroup
                  ? `৪. হাজীদের তালিকা (${drillGroup}) — মোট ${filteredHajis.length} জন`
                  : `তালিকায় মোট হাজী: ${filteredHajis.length} জন`}
              </span>
            </div>
            <button
              type="button"
              onClick={handleStartBulkIdCardExport}
              disabled={filteredHajis.length === 0 || Boolean(bulkIdCardExport)}
              className="px-3.5 py-2 rounded-xl bg-[#0f2922] hover:bg-[#163a30] disabled:opacity-50 disabled:cursor-not-allowed text-[#DCB473] font-bold text-xs flex items-center gap-1.5 shadow-xs transition-colors cursor-pointer border border-[#DCB473]/50"
              title="এই তালিকার সকল হাজীর আইডি কার্ড একসাথে A4 পেজে (প্রতি পেজে ৪টি) PDF আকারে ডাউনলোড করুন"
            >
              {bulkIdCardExport ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <IdCard className="w-3.5 h-3.5" />
              )}
              <span>আইডিকার্ড ডাউনলোড ({filteredHajis.length} জন · A4 PDF)</span>
              <Download className="w-3.5 h-3.5 opacity-90" />
            </button>
          </div>
          {/* Desktop & Tablet Table View — fits fully without horizontal scrolling */}
          <div className="hidden md:block overflow-x-auto lg:overflow-x-visible">
            <table className="w-full lg:table-fixed text-left border-collapse">
              <thead>
                <tr className="border-b border-stone-200 bg-stone-50/80 text-[12.5px] font-bold text-stone-600">
                  <th className="py-2.5 px-2.5 lg:w-[27%]">হাজী ও আইডি</th>
                  <th className="py-2.5 px-2 lg:w-[15%]">শেয়ার / প্যাকেজ</th>
                  <th className="py-2.5 px-2 lg:w-[24%]">নির্ধারিত টাকা ও জমা</th>
                  <th className="py-2.5 px-2 lg:w-[17%]">যোগাযোগ ও স্ট্যাটাস</th>
                  <th className="py-2.5 px-2.5 text-right lg:w-[17%]">অ্যাকশন</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {filteredHajis.map((haji) => {
                  const isApproved = haji.status === 'approved';
                  const isPending = haji.status === 'pending';
                  const isRejected = haji.status === 'rejected';
                  const hasCredentials = !!haji.hajiPassword;
                  const displayUserId = haji.hajiUserId?.trim() || haji.registrationRef?.trim() || haji.id;
                  const sharesCount =
                    resolveEffectiveLinkedCompanions(haji, inquiries).length +
                    (haji.travelersCount || 1);
                  const regType = getRegistrationType(haji);
                  const synced = getSyncedHajiAmounts(haji);
                  const determinedTotal = synced.finalTotal;
                  const paidAmt = synced.paid;
                  const dueAmt = synced.due;

                  return (
                    <tr
                      key={haji.id}
                      className="hover:bg-emerald-50/25 transition-colors group"
                    >
                      {/* 1. হাজী ও আইডি (Photo + Clickable name + User ID + Credentials) */}
                      <td className="py-2.5 px-2.5 align-top break-words">
                        <button
                          type="button"
                          onClick={() => setSelectedProfileHaji(haji)}
                          className="text-left group/btn cursor-pointer focus:outline-none flex items-start gap-2.5 w-full"
                          title="সম্পূর্ণ প্রোফাইল দেখতে ক্লিক করুন"
                        >
                          <div className="w-11 h-11 rounded-xl overflow-hidden border border-stone-200 bg-stone-100 flex items-center justify-center shrink-0 shadow-2xs mt-0.5">
                            {getHajiProfilePhoto(haji) ? (
                              <img
                                src={getHajiProfilePhoto(haji)}
                                alt={haji.nameEn || haji.nameBn || haji.name}
                                className="w-full h-full object-cover"
                              />
                            ) : (
                              <User className="w-5 h-5 text-stone-400" />
                            )}
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className="font-bold text-[14px] leading-snug text-stone-900 group-hover/btn:text-emerald-700 underline-offset-2 group-hover/btn:underline transition-colors uppercase break-words">
                                {haji.nameEn || haji.name || haji.nameBn}
                              </span>
                              {isMoallimInquiry(haji) && (
                                <span className="px-1.5 py-0.5 rounded-full text-[10.5px] font-bold bg-amber-100 text-amber-900 border border-amber-300 leading-tight">
                                  মোয়াল্লিন
                                </span>
                              )}
                              {haji.selectedGroup && (
                                <span className="px-1.5 py-0.5 rounded-full text-[10.5px] font-semibold bg-purple-50 text-purple-700 border border-purple-200 leading-tight">
                                  {haji.selectedGroup}
                                </span>
                              )}
                            </div>
                            <div className="text-[12.5px] text-stone-600 font-medium mt-0.5 break-words">
                              {haji.nameBn || haji.name}
                            </div>
                          </div>
                        </button>
                        <div className="flex items-center flex-wrap gap-1.5 mt-1.5">
                          <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10.5px] font-bold font-mono bg-blue-50 text-blue-700 border border-blue-200 break-all">
                            {displayUserId}
                          </span>
                          {hasCredentials ? (
                            <span className="inline-flex items-center gap-0.5 text-[10.5px] font-medium text-emerald-600" title="পাসওয়ার্ড সেট করা আছে">
                              <KeyRound className="w-3 h-3 shrink-0" />
                              পাসওয়ার্ড সেট
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-0.5 text-[10.5px] font-medium text-stone-400" title="পাসওয়ার্ড নেই">
                              <KeyRound className="w-3 h-3 shrink-0" />
                              পাসওয়ার্ড নেই
                            </span>
                          )}
                        </div>
                      </td>

                      {/* 2. শেয়ার / প্যাকেজ */}
                      <td className="py-2.5 px-2 align-top break-words">
                        <div className="text-[13.5px] font-bold text-stone-900">
                          {sharesCount} <span className="text-[11.5px] font-normal text-stone-500">shares</span>
                        </div>
                        <div className="text-[11.5px] text-stone-600 leading-snug mt-0.5 break-words" title={haji.serviceName}>
                          {haji.serviceName || (regType === 'umrah' ? 'পবিত্র ওমরাহ কাফেলা প্যাকেজ' : 'বেসরকারি ভিআইপি হজ্ব প্যাকেজ')}
                        </div>
                      </td>

                      {/* 3. নির্ধারিত টাকা ও জমা */}
                      <td className="py-2.5 px-2 align-top break-words">
                        {isMoallimInquiry(haji) ? (
                          <div className="space-y-1">
                            <span className="inline-flex items-center gap-1 font-bold text-[12.5px] text-amber-900 bg-amber-50 px-2 py-0.5 rounded-md border border-amber-300">
                              <Shield className="w-3.5 h-3.5 text-amber-700 shrink-0" />
                              মোয়াল্লিন
                            </span>
                            <div className="text-[11px] font-semibold text-stone-500">
                              আয়-ব্যয় লেজার মুক্ত
                            </div>
                          </div>
                        ) : (
                          <>
                        <div className="text-[14px] font-black text-[#0f2922] tabular-nums">
                          ৳ {determinedTotal.toLocaleString('bn-BD')}
                        </div>
                        <div className="mt-1 space-y-1 text-[11.5px]">
                          {dueAmt <= 0 ? (
                            <span className="inline-flex items-center gap-1 font-bold text-emerald-700 bg-emerald-50 px-1.5 py-0.5 rounded-md border border-emerald-200 tabular-nums">
                              <Check className="w-3 h-3 text-emerald-600 shrink-0" />
                              পরিশোধিত: ৳{paidAmt.toLocaleString('bn-BD')}
                            </span>
                          ) : (
                            <div className="flex flex-col gap-0.5 tabular-nums">
                              <span className="text-stone-600 font-medium">
                                জমা: <b className="text-emerald-700">৳{paidAmt.toLocaleString('bn-BD')}</b>
                              </span>
                              <span className="text-rose-700 font-bold bg-rose-50 px-1.5 py-0.5 rounded border border-rose-200 w-fit">
                                ডিউ: ৳{dueAmt.toLocaleString('bn-BD')}
                              </span>
                            </div>
                          )}

                          {/* Chronological Deposit Dates + Small Receipt Thumbnails or 'অফিসে জমা' */}
                          {(() => {
                            const payList = getHajiPaymentHistory(haji);
                            if (payList.length === 0) return null;
                            return (
                              <div className="pt-1 space-y-1">
                                {payList.map((pmt, pIdx) => {
                                  const isPdf = Boolean(
                                    pmt.receiptDataUrl &&
                                      (pmt.receiptMimeType === 'application/pdf' ||
                                        pmt.receiptDataUrl.startsWith('data:application/pdf'))
                                  );
                                  return (
                                    <div
                                      key={pmt.id || pIdx}
                                      className="flex items-center flex-wrap gap-1 bg-stone-50 border border-stone-200 rounded-md px-1.5 py-0.5 w-fit max-w-full"
                                    >
                                      <span className="text-[10.5px] font-mono text-stone-500">{pmt.date}</span>
                                      <span className="text-[10.5px] font-mono font-bold text-emerald-700 tabular-nums">
                                        ৳{Number(pmt.amount || 0).toLocaleString('bn-BD')}
                                      </span>
                                      {pmt.receiptDataUrl ? (
                                        <button
                                          type="button"
                                          onClick={() =>
                                            setPreviewDoc({
                                              url: pmt.receiptDataUrl!,
                                              title: `মানি রিসিট (৳${Number(pmt.amount || 0).toLocaleString('bn-BD')} • ${pmt.date})`,
                                              hajiName: haji.nameBn || haji.name
                                            })
                                          }
                                          className="inline-flex items-center gap-0.5 p-0.5 rounded bg-amber-50 hover:bg-amber-100 border border-amber-200 cursor-pointer shrink-0"
                                          title="রসিদ বড় করে দেখুন"
                                        >
                                          {isPdf ? (
                                            <FileText className="w-3.5 h-3.5 text-rose-600" />
                                          ) : (
                                            <img
                                              src={pmt.receiptDataUrl}
                                              alt="রসিদ"
                                              className="w-5 h-5 object-cover rounded border border-amber-300 bg-white"
                                            />
                                          )}
                                        </button>
                                      ) : (
                                        <span className="px-1 py-0.5 rounded bg-stone-200/75 text-stone-700 text-[10.5px] font-bold leading-none whitespace-nowrap">
                                          অফিসে জমা
                                        </span>
                                      )}
                                    </div>
                                  );
                                })}
                              </div>
                            );
                          })()}
                        </div>
                          </>
                        )}
                      </td>

                      {/* 4. যোগাযোগ ও স্ট্যাটাস */}
                      <td className="py-2.5 px-2 align-top break-words">
                        <div className="text-[12.5px] font-semibold text-stone-900 font-mono break-all">
                          {haji.phone}
                        </div>
                        <div className="flex items-start gap-1 text-[11.5px] text-stone-500 mt-0.5 min-w-0">
                          <Mail className="w-3 h-3 text-stone-400 shrink-0 mt-0.5" />
                          <span className="break-all leading-tight" title={haji.email || ''}>
                            {haji.email || 'N/A'}
                          </span>
                        </div>
                        <div className="mt-1.5">
                          {isApproved ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11.5px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                              <Check className="w-3 h-3 text-emerald-600" />
                              Approved
                            </span>
                          ) : isPending ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11.5px] font-semibold bg-amber-50 text-amber-700 border border-amber-200">
                              <Clock className="w-3 h-3 text-amber-600" />
                              Pending
                            </span>
                          ) : isRejected ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11.5px] font-semibold bg-rose-50 text-rose-700 border border-rose-200">
                              <X className="w-3 h-3 text-rose-600" />
                              Rejected
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11.5px] font-semibold bg-blue-50 text-blue-700 border border-blue-200">
                              <Phone className="w-3 h-3 text-blue-600" />
                              Contacted
                            </span>
                          )}
                        </div>
                      </td>

                      {/* 5. অ্যাকশন */}
                      <td className="py-2.5 px-2.5 align-top text-right">
                        <div className="flex items-center justify-end gap-1 flex-wrap">
                          <EditLogBadge
                            targetId={haji.id}
                            secondaryIds={[haji.registrationRef, `fin-inq-${haji.id}`]}
                            targetTitle={haji.nameBn || haji.name}
                            compact
                          />
                          <button
                            type="button"
                            onClick={() => setSelectedProfileHaji(haji)}
                            className="p-1 text-emerald-700 hover:bg-emerald-50 rounded-md transition-colors cursor-pointer"
                            title="সম্পূর্ণ প্রোফাইল দেখুন"
                          >
                            <Eye className="w-[16px] h-[16px]" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setIdCardHaji(haji)}
                            className="inline-flex items-center gap-1 px-1.5 py-1 text-[11.5px] font-bold text-[#0f2922] bg-[#DCB473]/25 hover:bg-[#DCB473]/45 border border-[#DCB473]/60 rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0"
                            title="হাজী আইডি কার্ড তৈরি ও এডিট করুন"
                          >
                            <IdCard className="w-[13px] h-[13px] text-[#0f2922]" />
                            <span>আইডি কার্ড</span>
                          </button>
                          <button
                            type="button"
                            disabled={quickJpgHaji !== null}
                            onClick={() => setQuickJpgHaji(haji)}
                            className="inline-flex items-center gap-0.5 px-1.5 py-1 text-[11.5px] font-bold text-emerald-900 bg-emerald-50 hover:bg-emerald-100 disabled:opacity-60 border border-emerald-300 rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0"
                            title="হাজী আইডি কার্ড JPG আকারে ডাউনলোড করুন"
                          >
                            {quickJpgHaji?.id === haji.id ? (
                              <Loader2 className="w-[13px] h-[13px] animate-spin text-emerald-700" />
                            ) : (
                              <ImageDown className="w-[13px] h-[13px] text-emerald-700" />
                            )}
                            <span>{quickJpgHaji?.id === haji.id ? '...' : 'JPG'}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => openPrintSelector(haji)}
                            className="p-1 text-stone-600 hover:bg-stone-100 rounded-md transition-colors cursor-pointer"
                            title="প্রিন্ট (প্রোফাইল / পেমেন্ট হিস্টোরি)"
                          >
                            <Printer className="w-[16px] h-[16px]" />
                          </button>
                          {canEditRecord('haji-registrations', isApproved) && (
                            <button
                              type="button"
                              onClick={() => openInquiryModal(haji)}
                              className="p-1 text-blue-600 hover:bg-blue-50 rounded-md transition-colors cursor-pointer"
                              title="সম্পাদনা করুন"
                            >
                              <Edit className="w-[16px] h-[16px]" />
                            </button>
                          )}
                          {canDeleteRecord('haji-registrations', isApproved) && (
                            <button
                              type="button"
                              onClick={() => handleDelete(haji)}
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
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Mobile Concise Cards View */}
          <div className="md:hidden divide-y divide-stone-100">
            {filteredHajis.map((haji) => {
              const isApproved = haji.status === 'approved';
              const isPending = haji.status === 'pending';
              const hasCredentials = !!haji.hajiPassword;
              const displayUserId = haji.hajiUserId?.trim() || haji.registrationRef?.trim() || haji.id;
              const sharesCount =
                resolveEffectiveLinkedCompanions(haji, inquiries).length +
                (haji.travelersCount || 1);
              const regType = getRegistrationType(haji);
              const synced = getSyncedHajiAmounts(haji);
              const determinedTotal = synced.finalTotal;
              const paidAmt = synced.paid;
              const dueAmt = synced.due;

              return (
                <div key={haji.id} className="p-4 hover:bg-emerald-50/10 transition-colors">
                  <div className="flex items-start justify-between gap-2 mb-2">
                    <div>
                      <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-bold font-mono bg-blue-50 text-blue-700 border border-blue-200">
                        {displayUserId}
                      </span>
                      <div className="flex items-center gap-1 text-[11px] font-medium mt-1">
                        {hasCredentials ? (
                          <span className="flex items-center gap-1 text-emerald-600">
                            <KeyRound className="w-3 h-3 text-emerald-600 shrink-0" />
                            Credentials Set
                          </span>
                        ) : (
                          <span className="text-stone-400">No Password</span>
                        )}
                      </div>
                    </div>

                    {isApproved ? (
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                        <Check className="w-3 h-3 text-emerald-600" /> Approved
                      </span>
                    ) : isPending ? (
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-amber-50 text-amber-700 border border-amber-200">
                        <Clock className="w-3 h-3 text-amber-600" /> Pending
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-rose-50 text-rose-700 border border-rose-200">
                        <X className="w-3 h-3 text-rose-600" /> Rejected
                      </span>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => setSelectedProfileHaji(haji)}
                    className="text-left w-full group/btn cursor-pointer mb-2 flex items-start gap-2.5"
                  >
                    <div className="w-11 h-11 rounded-xl overflow-hidden border border-stone-200 bg-stone-100 flex items-center justify-center shrink-0 shadow-2xs mt-0.5">
                      {getHajiProfilePhoto(haji) ? (
                        <img
                          src={getHajiProfilePhoto(haji)}
                          alt={haji.nameEn || haji.nameBn || haji.name}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <User className="w-5 h-5 text-stone-400" />
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5 flex-wrap font-bold text-sm text-stone-900 group-hover/btn:text-emerald-700 uppercase">
                        <span>{haji.nameEn || haji.name || haji.nameBn}</span>
                        {isMoallimInquiry(haji) && (
                          <span className="px-1.5 py-0.5 rounded-full text-[10.5px] font-bold bg-amber-100 text-amber-900 border border-amber-300 leading-tight normal-case">
                            মোয়াল্লিন
                          </span>
                        )}
                      </div>
                      <div className="text-xs text-stone-500 font-medium">
                        {haji.nameBn || haji.name}
                      </div>
                    </div>
                  </button>

                  <div className="grid grid-cols-2 gap-2 text-xs text-stone-600 pt-2 border-t border-stone-100 mb-3">
                    <div>
                      <span className="text-stone-400 text-[11px] block">Shares / গ্রুপ:</span>
                      <span className="font-semibold text-stone-800">{sharesCount} shares</span>
                      {haji.selectedGroup && (
                        <span className="ml-1 text-[10px] text-purple-700 font-bold">({haji.selectedGroup})</span>
                      )}
                      <span className="text-stone-400 text-[10px] block mt-0.5 truncate" title={haji.serviceName}>
                        {haji.serviceName || (regType === 'umrah' ? 'পবিত্র ওমরাহ কাফেলা প্যাকেজ' : 'বেসরকারি ভিআইপি হজ্ব প্যাকেজ')}
                      </span>
                    </div>
                    <div>
                      <span className="text-stone-400 text-[11px] block">নির্ধারিত টাকার পরিমাণ:</span>
                      {isMoallimInquiry(haji) ? (
                        <div className="mt-0.5 space-y-0.5">
                          <span className="inline-flex items-center gap-1 font-bold text-xs text-amber-900 bg-amber-50 px-2 py-0.5 rounded border border-amber-300">
                            মোয়াল্লিন
                          </span>
                          <span className="block text-[10.5px] text-stone-500 font-medium">
                            আয়-ব্যয় লেজার মুক্ত
                          </span>
                        </div>
                      ) : (
                        <>
                      <span className="font-black text-[#0f2922] text-sm block">
                        ৳ {determinedTotal.toLocaleString('bn-BD')}
                      </span>
                      {dueAmt <= 0 ? (
                        <span className="text-[10px] text-emerald-700 font-bold bg-emerald-50 px-1.5 py-0.5 rounded border border-emerald-200 inline-block mt-0.5">
                          পরিশোধিত (৳ {paidAmt.toLocaleString('bn-BD')})
                        </span>
                      ) : (
                        <div className="flex flex-col gap-0.5 mt-0.5">
                          <span className="text-[10px] text-stone-600 font-medium">
                            জমা: <b className="text-emerald-700">৳ {paidAmt.toLocaleString('bn-BD')}</b>
                          </span>
                          <span className="text-[10px] text-rose-600 font-bold bg-rose-50 px-1.5 py-0.5 rounded border border-rose-200 inline-block w-fit">
                            ডিউ: ৳ {dueAmt.toLocaleString('bn-BD')}
                          </span>
                        </div>
                      )}
                        </>
                      )}
                      {(() => {
                        const payList = getHajiPaymentHistory(haji);
                        if (payList.length === 0) return null;
                        return (
                          <div className="mt-1 space-y-1">
                            {payList.map((pmt, pIdx) => {
                              const isPdf = Boolean(
                                pmt.receiptDataUrl &&
                                  (pmt.receiptMimeType === 'application/pdf' ||
                                    pmt.receiptDataUrl.startsWith('data:application/pdf'))
                              );
                              return (
                                <div
                                  key={pmt.id || pIdx}
                                  className="flex items-center gap-1.5 bg-stone-50 border border-stone-200 rounded-md px-1.5 py-0.5 w-fit"
                                >
                                  <span className="text-[9.5px] font-mono text-stone-500">{pmt.date}</span>
                                  <span className="text-[9.5px] font-mono font-bold text-emerald-700">
                                    ৳{Number(pmt.amount || 0).toLocaleString('bn-BD')}
                                  </span>
                                  {pmt.receiptDataUrl ? (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setPreviewDoc({
                                          url: pmt.receiptDataUrl!,
                                          title: `মানি রিসিট (৳${Number(pmt.amount || 0).toLocaleString('bn-BD')} • ${pmt.date})`,
                                          hajiName: haji.nameBn || haji.name
                                        })
                                      }
                                      className="inline-flex items-center p-0.5 rounded bg-amber-50 border border-amber-200 cursor-pointer shrink-0"
                                      title="রসিদ বড় করে দেখুন"
                                    >
                                      {isPdf ? (
                                        <FileText className="w-3.5 h-3.5 text-rose-600" />
                                      ) : (
                                        <img
                                          src={pmt.receiptDataUrl}
                                          alt="রসিদ"
                                          className="w-5 h-5 object-cover rounded border border-amber-300 bg-white"
                                        />
                                      )}
                                    </button>
                                  ) : (
                                    <span className="px-1 py-0.2 rounded bg-stone-200/70 text-stone-700 text-[9px] font-bold">
                                      অফিসে জমা
                                    </span>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        );
                      })()}
                    </div>
                  </div>

                  <div className="flex items-center justify-between pt-2 border-t border-stone-100">
                    <button
                      type="button"
                      onClick={() => setSelectedProfileHaji(haji)}
                      className="text-xs font-bold text-emerald-700 hover:text-emerald-800 flex items-center gap-1 cursor-pointer"
                    >
                      <Eye className="w-3.5 h-3.5" /> সম্পূর্ণ প্রোফাইল
                    </button>

                    <div className="flex items-center gap-1 flex-wrap justify-end">
                      <EditLogBadge
                        targetId={haji.id}
                        secondaryIds={[haji.registrationRef, `fin-inq-${haji.id}`]}
                        targetTitle={haji.nameBn || haji.name}
                        compact
                      />
                      <button
                        type="button"
                        onClick={() => setIdCardHaji(haji)}
                        className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-bold text-[#0f2922] bg-[#DCB473]/25 hover:bg-[#DCB473]/45 border border-[#DCB473]/60 rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
                        title="হাজী আইডি কার্ড তৈরি ও এডিট করুন"
                      >
                        <IdCard className="w-3.5 h-3.5 text-[#0f2922]" />
                        <span>আইডি কার্ড</span>
                      </button>
                      <button
                        type="button"
                        disabled={quickJpgHaji !== null}
                        onClick={() => setQuickJpgHaji(haji)}
                        className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-bold text-emerald-900 bg-emerald-50 hover:bg-emerald-100 disabled:opacity-60 border border-emerald-300 rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
                        title="হাজী আইডি কার্ড JPG আকারে ডাউনলোড করুন"
                      >
                        {quickJpgHaji?.id === haji.id ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin text-emerald-700" />
                        ) : (
                          <ImageDown className="w-3.5 h-3.5 text-emerald-700" />
                        )}
                        <span>{quickJpgHaji?.id === haji.id ? '...' : 'JPG'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => openPrintSelector(haji)}
                        className="p-1.5 text-stone-600 hover:bg-stone-100 rounded-lg cursor-pointer"
                        title="প্রিন্ট (প্রোফাইল / পেমেন্ট হিস্টোরি)"
                      >
                        <Printer className="w-3.5 h-3.5" />
                      </button>
                      {canEditRecord('haji-registrations', isApproved) && (
                        <button
                          type="button"
                          onClick={() => openInquiryModal(haji)}
                          className="p-1.5 text-blue-600 hover:bg-blue-50 rounded-lg"
                          title="সম্পাদনা করুন"
                        >
                          <Edit className="w-3.5 h-3.5" />
                        </button>
                      )}
                      {canDeleteRecord('haji-registrations', isApproved) && (
                        <button
                          type="button"
                          onClick={() => handleDelete(haji)}
                          className="p-1.5 text-rose-600 hover:bg-rose-50 rounded-lg"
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
              );
            })}
          </div>
        </div>
      ))}

      {/* FULL HAJI PROFILE MODAL (Opens upon clicking name or full profile) */}
      {activeProfileHaji && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-xs p-3 sm:p-5 overflow-y-auto animate-in fade-in duration-150">
          <div className="bg-white rounded-3xl max-w-4xl w-full shadow-2xl overflow-hidden border border-stone-200 my-auto flex flex-col max-h-[92vh]">
            {/* Modal Header */}
            <div className="p-5 sm:p-6 bg-gradient-to-r from-[#0b1f1a] via-[#12362c] to-[#0f2922] text-white flex items-start justify-between gap-4 shrink-0">
              <div className="flex items-center gap-4">
                <div className="relative">
                  {getHajiProfilePhoto(activeProfileHaji) ? (
                    <img
                      src={getHajiProfilePhoto(activeProfileHaji)}
                      alt={activeProfileHaji.nameBn || activeProfileHaji.name}
                      className="w-16 h-16 rounded-2xl object-cover border-2 border-[#DCB473] shadow-md cursor-pointer hover:opacity-90"
                      onClick={() =>
                        setPreviewDoc({
                          url: getHajiProfilePhoto(activeProfileHaji)!,
                          title: 'হাজীর পাসপোর্ট সাইজ ছবি',
                          hajiName: activeProfileHaji.nameBn || activeProfileHaji.name
                        })
                      }
                    />
                  ) : (
                    <div className="w-16 h-16 rounded-2xl bg-emerald-950/80 border-2 border-[#DCB473]/50 flex items-center justify-center text-[#DCB473]">
                      <User className="w-8 h-8" />
                    </div>
                  )}
                  {getHajiProfilePhoto(activeProfileHaji) && (
                    <button
                      type="button"
                      onClick={() =>
                        setPreviewDoc({
                          url: getHajiProfilePhoto(activeProfileHaji)!,
                          title: 'হাজীর পাসপোর্ট সাইজ ছবি',
                          hajiName: activeProfileHaji.nameBn || activeProfileHaji.name
                        })
                      }
                      className="absolute -bottom-1 -right-1 p-1 bg-[#DCB473] text-[#0f2922] rounded-full shadow-sm hover:scale-105"
                      title="ছবি বড় করে দেখুন"
                    >
                      <Eye className="w-3 h-3" />
                    </button>
                  )}
                </div>

                <div>
                  <div className="flex items-center gap-2 flex-wrap mb-1">
                    <span className="font-mono text-xs font-bold bg-[#DCB473] text-[#0f2922] px-2.5 py-0.5 rounded-full">
                      ID: {activeProfileHaji.hajiUserId?.trim() || activeProfileHaji.registrationRef?.trim() || activeProfileHaji.id}
                    </span>
                    <span className="text-[11px] text-stone-300 font-mono">
                      Ref: {activeProfileHaji.registrationRef || activeProfileHaji.id}
                    </span>
                    {activeProfileHaji.status === 'approved' ? (
                      <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-400/30 flex items-center gap-1">
                        <Check className="w-3 h-3" /> অনুমোদিত (Approved)
                      </span>
                    ) : (
                      <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-amber-500/20 text-amber-300 border border-amber-400/30 flex items-center gap-1">
                        <Clock className="w-3 h-3" /> অপেক্ষমাণ (Pending)
                      </span>
                    )}
                  </div>
                  <h3 className="text-xl sm:text-2xl font-bold text-white flex items-center gap-2">
                    {activeProfileHaji.nameBn || activeProfileHaji.name}
                  </h3>
                  {activeProfileHaji.nameEn && (
                    <p className="text-xs text-[#DCB473] font-mono tracking-wider">
                      {activeProfileHaji.nameEn}
                    </p>
                  )}
                </div>
              </div>

              <button
                type="button"
                onClick={() => setSelectedProfileHaji(null)}
                className="p-2 text-stone-300 hover:text-white rounded-full hover:bg-white/10 cursor-pointer shrink-0"
              >
                <X className="w-6 h-6" />
              </button>
            </div>

            {/* Modal Body (Scrollable Profile Sections) */}
            <div className="p-5 sm:p-6 overflow-y-auto space-y-6 flex-1 text-xs">
              {/* Portal Login Credentials Bar */}
              <div className="bg-amber-50/70 border border-amber-200/80 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-xl bg-amber-100 text-amber-800 flex items-center justify-center shrink-0">
                    <KeyRound className="w-5 h-5" />
                  </div>
                  <div>
                    <h4 className="font-bold text-stone-900 text-sm">হাজী পোর্টাল লগইন ক্রেডেনশিয়াল</h4>
                    <p className="text-[11px] text-stone-600">হাজী এই তথ্য দিয়ে ওয়েবসাইটের লগইন প্যানেল থেকে নিজের একাউন্টে লগইন করতে পারবেন।</p>
                  </div>
                </div>

                <div className="flex items-center gap-2 flex-wrap">
                  <div className="bg-white px-3 py-1.5 rounded-xl border border-stone-200 text-xs">
                    <span className="text-stone-400 block text-[10px]">User ID:</span>
                    <span className="font-mono font-bold text-emerald-800">
                      {activeProfileHaji.hajiUserId || activeProfileHaji.phone}
                    </span>
                  </div>

                  <div className="bg-white px-3 py-1.5 rounded-xl border border-stone-200 text-xs flex items-center gap-1.5">
                    <div>
                      <span className="text-stone-400 block text-[10px]">Password:</span>
                      <span className="font-mono font-bold text-stone-900">
                        {showPasswordMap[activeProfileHaji.id]
                          ? (activeProfileHaji.hajiPassword || 'সেট করা নেই')
                          : (activeProfileHaji.hajiPassword ? '••••••••' : 'নেই')}
                      </span>
                    </div>
                    {activeProfileHaji.hajiPassword && (
                      <button
                        type="button"
                        onClick={() => togglePassword(activeProfileHaji.id)}
                        className="p-1 text-stone-400 hover:text-stone-700 cursor-pointer"
                        title={showPasswordMap[activeProfileHaji.id] ? 'পাসওয়ার্ড লুকান' : 'পাসওয়ার্ড দেখুন'}
                      >
                        {showPasswordMap[activeProfileHaji.id] ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                      </button>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() =>
                      handleCopy(
                        `User ID: ${activeProfileHaji.hajiUserId || activeProfileHaji.phone}\nPassword: ${activeProfileHaji.hajiPassword || ''}`,
                        'লগইন তথ্য'
                      )
                    }
                    className="px-3 py-2 bg-stone-100 hover:bg-stone-200 text-stone-700 font-bold rounded-xl flex items-center gap-1 transition-colors cursor-pointer"
                    title="কপি করুন"
                  >
                    <Copy className="w-3.5 h-3.5" />
                    <span>কপি</span>
                  </button>
                </div>
              </div>

              {/* Grid 1: Personal & Family Information */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="p-4 rounded-2xl bg-stone-50 border border-stone-200/80 space-y-3">
                  <h4 className="font-bold text-stone-900 text-sm flex items-center gap-2 border-b border-stone-200 pb-2">
                    <User className="w-4 h-4 text-emerald-700" />
                    ব্যক্তিগত তথ্য (Personal Information)
                  </h4>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <span className="text-stone-400 block text-[11px]">পিতার নাম:</span>
                      <span className="font-semibold text-stone-800">{activeProfileHaji.fatherNameBn || activeProfileHaji.fatherNameEn || '—'}</span>
                    </div>
                    <div>
                      <span className="text-stone-400 block text-[11px]">মাতার নাম:</span>
                      <span className="font-semibold text-stone-800">{activeProfileHaji.motherNameBn || activeProfileHaji.motherNameEn || '—'}</span>
                    </div>
                    <div>
                      <span className="text-stone-400 block text-[11px]">জন্ম তারিখ:</span>
                      <span className="font-semibold text-stone-800 font-mono">{activeProfileHaji.dateOfBirth || '—'}</span>
                    </div>
                    <div>
                      <span className="text-stone-400 block text-[11px]">বয়স ও লিঙ্গ:</span>
                      <span className="font-semibold text-stone-800">
                        {activeProfileHaji.age ? `${activeProfileHaji.age} বছর` : '—'} {activeProfileHaji.gender ? `(${activeProfileHaji.gender})` : ''}
                      </span>
                    </div>
                    <div>
                      <span className="text-stone-400 block text-[11px]">বৈবাহিক অবস্থা:</span>
                      <span className="font-semibold text-stone-800">{activeProfileHaji.maritalStatus || '—'}</span>
                    </div>
                    <div>
                      <span className="text-stone-400 block text-[11px]">রক্তের গ্রুপ:</span>
                      <span className="font-bold text-rose-700 bg-rose-50 px-2 py-0.5 rounded border border-rose-200 inline-block font-mono">
                        {activeProfileHaji.bloodGroup || '—'}
                      </span>
                    </div>
                    <div className="col-span-2">
                      <span className="text-stone-400 block text-[11px]">পেশা (Occupation):</span>
                      <span className="font-semibold text-stone-800">{activeProfileHaji.occupation || '—'}</span>
                    </div>
                  </div>
                </div>

                {/* Grid 2: Identity & Addresses */}
                <div className="p-4 rounded-2xl bg-stone-50 border border-stone-200/80 space-y-3">
                  <h4 className="font-bold text-stone-900 text-sm flex items-center gap-2 border-b border-stone-200 pb-2">
                    <Shield className="w-4 h-4 text-emerald-700" />
                    পরিচয়পত্র ও ঠিকানা (ID & Address)
                  </h4>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <span className="text-stone-400 block text-[11px]">NID / স্মার্ট কার্ড নং:</span>
                      <span className="font-bold text-stone-900 font-mono bg-stone-200/60 px-2 py-0.5 rounded inline-block">
                        {activeProfileHaji.nidNo || 'নেই'}
                      </span>
                    </div>
                    <div>
                      <span className="text-stone-400 block text-[11px]">পাসপোর্ট নম্বর:</span>
                      <span className="font-bold text-purple-900 font-mono bg-purple-50 px-2 py-0.5 rounded border border-purple-200 inline-block">
                        {activeProfileHaji.passportNo || 'নেই'}
                      </span>
                    </div>
                    <div className="col-span-2">
                      <span className="text-stone-400 block text-[11px]">পাসপোর্টের মেয়াদ:</span>
                      <span className="font-mono text-stone-800">{activeProfileHaji.passportExpiryDate || 'প্রদান করা হয়নি'}</span>
                    </div>
                    <div className="col-span-2">
                      <span className="text-stone-400 block text-[11px]">বর্তমান ঠিকানা:</span>
                      <span className="font-medium text-stone-800 block">{activeProfileHaji.presentAddress || '—'}</span>
                    </div>
                    <div className="col-span-2">
                      <span className="text-stone-400 block text-[11px]">স্থায়ী ঠিকানা:</span>
                      <span className="font-medium text-stone-800 block">{activeProfileHaji.permanentAddress || '—'}</span>
                    </div>
                    <div>
                      <span className="text-stone-400 block text-[11px]">থানা / উপজেলা:</span>
                      <span className="font-semibold text-stone-800">{activeProfileHaji.policeStation || '—'}</span>
                    </div>
                    <div>
                      <span className="text-stone-400 block text-[11px]">জেলা:</span>
                      <span className="font-semibold text-stone-800">{activeProfileHaji.district || '—'}</span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Grid 3: Kafela Group, Package & Companions */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {/* Kafela Group Assignment */}
                <div className="p-4 rounded-2xl bg-purple-50/60 border border-purple-200/80 space-y-3">
                  <div className="flex items-center justify-between border-b border-purple-200 pb-2">
                    <h4 className="font-bold text-purple-950 text-sm flex items-center gap-2">
                      <Users className="w-4 h-4 text-purple-700" />
                      কাফেলা গ্রুপ নির্ধারণ
                    </h4>
                    {activeProfileHaji.selectedGroup && (
                      <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-purple-200/80 text-purple-900 border border-purple-300">
                        {activeProfileHaji.selectedGroup}
                      </span>
                    )}
                  </div>

                  <p className="text-[11px] text-purple-800">
                    এই হাজীকে নির্দিষ্ট কাফেলা গ্রুপে অন্তর্ভুক্ত করুন (প্রতি গ্রুপে সর্বোচ্চ ৫০ জন হাজী রাখা যাবে)।
                  </p>

                  {canEdit && (
                    <div className="flex items-center gap-2 pt-1">
                      <select
                        value={activeProfileHaji.selectedGroup || ''}
                        onChange={(e) => assignHajiGroup(activeProfileHaji.id, e.target.value)}
                        className="flex-1 px-3 py-2 text-xs font-semibold rounded-xl border border-purple-300 bg-white text-purple-950 focus:outline-none focus:ring-2 focus:ring-purple-500 cursor-pointer"
                      >
                        <option value="">-- গ্রুপ নির্বাচন করুন (গ্রুপমুক্ত) --</option>
                        {kafelaGroups.map((grp) => {
                          const occ = groupsOccupancyMap[grp.name] || 0;
                          return (
                            <option key={grp.id} value={grp.name}>
                              {grp.name} ({occ}/{grp.maxCapacity || MAX_PILGRIMS_PER_GROUP} জন) - {grp.leader || 'মোয়াল্লিম'}
                            </option>
                          );
                        })}
                      </select>
                      {activeProfileHaji.selectedGroup && (
                        <button
                          type="button"
                          onClick={() => assignHajiGroup(activeProfileHaji.id, '')}
                          className="px-2.5 py-2 text-xs text-rose-700 hover:bg-rose-100 rounded-xl font-bold border border-rose-200 cursor-pointer"
                          title="গ্রুপ থেকে মুক্ত করুন"
                        >
                          রিমুভ
                        </button>
                      )}
                    </div>
                  )}

                  <div className="pt-2 border-t border-purple-200/60 text-[11px] text-purple-900 flex justify-between">
                    <span>নির্বাচিত প্যাকেজ:</span>
                    <span className="font-bold">{activeProfileHaji.serviceName || 'সাধারণ হজ্ব/ওমরাহ'}</span>
                  </div>
                </div>

                {/* Companions & Mahram */}
                <div className="p-4 rounded-2xl bg-emerald-50/60 border border-emerald-200/80 space-y-3">
                  <h4 className="font-bold text-emerald-950 text-sm flex items-center gap-2 border-b border-emerald-200 pb-2">
                    <Users className="w-4 h-4 text-emerald-700" />
                    যুক্তকৃত কাফেলা সঙ্গী ও মাহরাম ({activeProfileCompanions.length} জন)
                  </h4>

                  {activeProfileCompanions.length > 0 ? (
                    <div className="space-y-1.5 max-h-32 overflow-y-auto">
                      {activeProfileCompanions.map((comp) => (
                        <div
                          key={comp.id}
                          className="flex items-center justify-between p-2 rounded-xl bg-white border border-emerald-200 text-xs"
                        >
                          <div>
                            <span className="font-bold text-stone-900 block">{comp.name}</span>
                            <span className="text-[11px] text-emerald-800 font-mono">
                              ID: {comp.hajiUserId} {comp.group ? `(${comp.group})` : ''}
                            </span>
                          </div>
                          {canEditRecord('haji-registrations', activeProfileHaji.status === 'approved') && (
                            <button
                              type="button"
                              onClick={() => {
                                requestConfirm({
                                  title: 'সঙ্গী আনলিঙ্ক নিশ্চিতকরণ',
                                  message: `আপনি কি "${comp.name}" কে এই হাজির সঙ্গীদের তালিকা থেকে মুছে ফেলতে চান?`,
                                  confirmText: 'হ্যাঁ, আনলিঙ্ক করুন',
                                  onConfirm: () => unlinkHajiCompanion(activeProfileHaji.id, comp.id)
                                });
                              }}
                              className="p-1 text-rose-600 hover:bg-rose-50 rounded-lg cursor-pointer"
                              title="সঙ্গী বাদ দিন"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="text-[11px] text-emerald-800 italic">
                      বর্তমানে কোনো কাফেলা সঙ্গী যুক্ত নেই।
                    </p>
                  )}

                  {canEditRecord('haji-registrations', activeProfileHaji.status === 'approved') && (
                    <div className="pt-2 border-t border-emerald-200/60 flex items-center gap-2">
                      <select
                        value={companionSelectMap[activeProfileHaji.id] || ''}
                        onChange={(e) =>
                          setCompanionSelectMap((prev) => ({
                            ...prev,
                            [activeProfileHaji.id]: e.target.value
                          }))
                        }
                        className="flex-1 px-3 py-1.5 text-xs rounded-xl border border-emerald-300 bg-white font-medium text-stone-900 focus:outline-none focus:ring-2 focus:ring-[#DCB473]"
                      >
                        <option value="">-- সঙ্গী হিসেবে যোগ করতে হাজী নির্বাচন --</option>
                        {hajiList
                          .filter(
                            (other) =>
                              other.id !== activeProfileHaji.id &&
                              !activeProfileCompanionIds.has(other.id)
                          )
                          .map((other) => (
                            <option key={other.id} value={other.id}>
                              [{other.hajiUserId || other.registrationRef || other.id}] {other.nameBn || other.name} ({other.phone})
                            </option>
                          ))}
                      </select>
                      <button
                        type="button"
                        onClick={() => {
                          const targetId = companionSelectMap[activeProfileHaji.id];
                          if (!targetId) {
                            showToast('অনুগ্রহ করে ড্রপডাউন থেকে একজন হাজী নির্বাচন করুন!');
                            return;
                          }
                          linkHajiCompanion(activeProfileHaji.id, targetId);
                          setCompanionSelectMap((prev) => ({ ...prev, [activeProfileHaji.id]: '' }));
                        }}
                        className="px-3 py-1.5 bg-emerald-700 hover:bg-emerald-800 text-white font-bold rounded-xl text-xs flex items-center gap-1 cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>যুক্ত</span>
                      </button>
                    </div>
                  )}
                </div>
              </div>

              {/* Grid 4: Financial Summary & Discount */}
              <div className="p-4 rounded-2xl bg-gradient-to-r from-stone-50 to-amber-50/40 border border-stone-200 space-y-3">
                <div className="flex items-center justify-between border-b border-stone-200 pb-2">
                  <h4 className="font-bold text-stone-900 text-sm flex items-center gap-2">
                    <Receipt className="w-4 h-4 text-[#b88e44]" />
                    আর্থিক হিসাব ও এডমিন ছাড় (Financial Accounting)
                  </h4>
                  {canEditRecord('haji-registrations', activeProfileHaji.status === 'approved') && (
                    <button
                      type="button"
                      onClick={() => {
                        const synced = getSyncedHajiAmounts(activeProfileHaji);
                        setDiscountHaji(activeProfileHaji);
                        setDiscountPercentInput(synced.discountPercent || 0);
                        setDiscountNoteInput(activeProfileHaji.discountNote || '');
                      }}
                      className="px-3 py-1 bg-[#0f2922] hover:bg-[#163d33] text-[#DCB473] font-bold rounded-xl text-xs flex items-center gap-1.5 cursor-pointer shadow-xs"
                    >
                      <BadgePercent className="w-3.5 h-3.5" />
                      <span>{getSyncedHajiAmounts(activeProfileHaji).discountAmount > 0 ? 'ছাড় পরিবর্তন করুন' : 'বিশেষ ছাড় (%) দিন'}</span>
                    </button>
                  )}
                </div>

                {(() => {
                  const synced = getSyncedHajiAmounts(activeProfileHaji);
                  return (
                    <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 text-xs">
                      <div className="p-2.5 bg-white rounded-xl border border-stone-200">
                        <span className="text-stone-400 block text-[10px]">মূল প্যাকেজ ফি:</span>
                        <span className="font-mono font-bold text-stone-800 text-sm">
                          ৳ {synced.subtotal.toLocaleString('bn-BD')}
                        </span>
                      </div>

                      <div className="p-2.5 bg-amber-50 rounded-xl border border-amber-200 text-amber-900">
                        <span className="text-amber-700 block text-[10px]">
                          এডমিন ছাড় {synced.discountPercent ? `(${synced.discountPercent}%)` : ''}:
                        </span>
                        <span className="font-mono font-bold text-sm">
                          ৳ {synced.discountAmount.toLocaleString('bn-BD')}
                        </span>
                      </div>

                      <div className="p-2.5 bg-stone-100 rounded-xl border border-stone-300 text-stone-950">
                        <span className="text-stone-600 block text-[10px]">রেজিস্ট্রেশনকৃত নিট ফি:</span>
                        <span className="font-mono font-extrabold text-sm text-[#0f2922]">
                          ৳ {synced.finalTotal.toLocaleString('bn-BD')}
                        </span>
                      </div>

                      <div className="p-2.5 bg-emerald-50 rounded-xl border border-emerald-200 text-emerald-950">
                        <span className="text-emerald-700 block text-[10px]">মোট জমা (পরিশোধিত):</span>
                        <span className="font-mono font-extrabold text-sm text-emerald-800">
                          ৳ {synced.paid.toLocaleString('bn-BD')}
                        </span>
                      </div>

                      <div className="p-2.5 bg-rose-50 rounded-xl border border-rose-200 text-rose-950 col-span-2 sm:col-span-1">
                        <span className="text-rose-700 block text-[10px]">অবশিষ্ট বকেয়া (Due):</span>
                        <span className="font-mono font-extrabold text-sm text-rose-800">
                          ৳ {synced.due.toLocaleString('bn-BD')}
                        </span>
                      </div>
                    </div>
                  );
                })()}
              </div>

                {/* Grid 4.5: টাকা জমা ও রসিদ তালিকা (অ্যাডমিশন থেকে পরবর্তী সকল কিস্তি) */}
                {(() => {
                  const historyList = getHajiPaymentHistory(activeProfileHaji);
                  return (
                    <div className="p-4 rounded-2xl bg-white border border-stone-200 space-y-3">
                      <div className="flex items-center justify-between border-b border-stone-200 pb-2">
                        <h4 className="font-bold text-stone-900 text-sm flex items-center gap-2">
                          <Receipt className="w-4 h-4 text-emerald-700" />
                          <span>টাকা জমা ও রসিদের তালিকা (অ্যাডমিশন ও পরবর্তী কিস্তি)</span>
                        </h4>
                        <span className="text-[11px] font-bold text-stone-500">
                          মোট কিস্তি: {historyList.length}টি
                        </span>
                      </div>

                      {historyList.length === 0 ? (
                        <p className="text-xs text-stone-400 italic py-2 text-center">
                          এখনো কোনো টাকা জমার রেকর্ড নেই।
                        </p>
                      ) : (
                        <div className="space-y-2">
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
                                className="p-2.5 rounded-xl bg-stone-50 border border-stone-200 flex flex-wrap items-center justify-between gap-2.5 text-xs"
                              >
                                <div className="flex flex-wrap items-center gap-2">
                                  <span className="px-2 py-0.5 rounded bg-[#0f2922]/10 text-[#0f2922] font-bold text-[10px]">
                                    {isAdm ? '#১ অ্যাডমিশন জমা' : `#${idx + 1} কিস্তি`}
                                  </span>
                                  <span className="font-mono font-bold text-stone-800">{pmt.date}</span>
                                  {pmt.voucherNo && (
                                    <span className="text-[11px] font-mono text-stone-500">
                                      ({pmt.voucherNo})
                                    </span>
                                  )}
                                  <span
                                    className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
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

                                <div className="flex flex-wrap items-center gap-2">
                                  <span
                                    className={`font-mono font-extrabold text-sm ${
                                      pmt.status === 'pending'
                                        ? 'text-amber-700'
                                        : pmt.status === 'rejected'
                                        ? 'text-stone-400 line-through'
                                        : 'text-emerald-700'
                                    }`}
                                  >
                                    +৳ {Number(pmt.amount || 0).toLocaleString('bn-BD')}
                                  </span>

                                  {pmt.receiptDataUrl ? (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setPreviewDoc({
                                          url: pmt.receiptDataUrl!,
                                          title: `${isAdm ? 'অ্যাডমিশন রসিদ' : `কিস্তি #${idx + 1} রসিদ`} (${pmt.date})`,
                                          hajiName: activeProfileHaji.nameBn || activeProfileHaji.name
                                        })
                                      }
                                      className="px-2 py-1 bg-amber-50 hover:bg-amber-100 text-amber-950 rounded-lg text-[11px] font-bold border border-amber-200 flex items-center gap-1.5 cursor-pointer"
                                      title="রসিদ বড় করে দেখুন"
                                    >
                                      {isPdf ? (
                                        <FileText className="w-4 h-4 text-rose-600 shrink-0" />
                                      ) : (
                                        <img
                                          src={pmt.receiptDataUrl}
                                          alt="রসিদ"
                                          className="w-7 h-7 object-cover rounded border border-amber-300 bg-white shrink-0"
                                        />
                                      )}
                                      <span>{isPdf ? 'রসিদ (PDF)' : 'রসিদ দেখুন'}</span>
                                    </button>
                                  ) : (
                                    <span className="px-2.5 py-1 bg-white text-stone-700 rounded-lg text-[11px] font-bold border border-stone-300">
                                      অফিসে জমা
                                    </span>
                                  )}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  );
                })()}

              {/* Grid 5: Attached Documents & Proofs */}
              <div className="p-4 rounded-2xl bg-stone-50 border border-stone-200 space-y-3">
                <h4 className="font-bold text-stone-900 text-sm flex items-center gap-2 border-b border-stone-200 pb-2">
                  <FileText className="w-4 h-4 text-emerald-700" />
                  সংযুক্ত ডকুমেন্টস ও প্রমাণপত্র (Attached Documents)
                </h4>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  {/* Photo */}
                  <div className="p-3 bg-white rounded-xl border border-stone-200 text-center space-y-2">
                    <span className="text-stone-500 font-semibold block text-xs">হাজীর পাসপোর্ট সাইজ ছবি</span>
                    {getHajiProfilePhoto(activeProfileHaji) ? (
                      <div className="relative group">
                        <img
                          src={getHajiProfilePhoto(activeProfileHaji)}
                          alt="হাজীর ছবি"
                          className="w-24 aspect-[7/9] mx-auto object-contain bg-stone-50 rounded-xl border border-stone-200 cursor-pointer"
                          onClick={() =>
                            setPreviewDoc({
                              url: getHajiProfilePhoto(activeProfileHaji)!,
                              title: 'হাজীর পাসপোর্ট সাইজ ছবি',
                              hajiName: activeProfileHaji.nameBn || activeProfileHaji.name
                            })
                          }
                        />
                        <button
                          type="button"
                          onClick={() =>
                            setPreviewDoc({
                              url: getHajiProfilePhoto(activeProfileHaji)!,
                              title: 'হাজীর পাসপোর্ট সাইজ ছবি',
                              hajiName: activeProfileHaji.nameBn || activeProfileHaji.name
                            })
                          }
                          className="mt-2 w-full py-1.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 font-bold rounded-lg text-[11px] flex items-center justify-center gap-1 cursor-pointer"
                        >
                          <Eye className="w-3.5 h-3.5" /> বড় করে দেখুন
                        </button>
                      </div>
                    ) : (
                      <div className="h-28 flex items-center justify-center text-stone-400 bg-stone-50 rounded-lg border border-dashed border-stone-300">
                        ছবি দেওয়া হয়নি
                      </div>
                    )}
                  </div>

                  {/* NID Card */}
                  <div className="p-3 bg-white rounded-xl border border-stone-200 text-center space-y-2">
                    <span className="text-stone-500 font-semibold block text-xs">জাতীয় পরিচয়পত্র (NID) কপি</span>
                    {activeProfileHaji.nidDocumentUrl ? (
                      <div className="relative group">
                        <img
                          src={activeProfileHaji.nidDocumentUrl}
                          alt="NID ডকুমেন্ট"
                          className="w-full h-28 object-cover rounded-lg border border-stone-200 cursor-pointer"
                          onClick={() =>
                            setPreviewDoc({
                              url: activeProfileHaji.nidDocumentUrl!,
                              title: 'জাতীয় পরিচয়পত্র (NID) কপি',
                              hajiName: activeProfileHaji.nameBn || activeProfileHaji.name
                            })
                          }
                        />
                        <button
                          type="button"
                          onClick={() =>
                            setPreviewDoc({
                              url: activeProfileHaji.nidDocumentUrl!,
                              title: 'জাতীয় পরিচয়পত্র (NID) কপি',
                              hajiName: activeProfileHaji.nameBn || activeProfileHaji.name
                            })
                          }
                          className="mt-2 w-full py-1.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 font-bold rounded-lg text-[11px] flex items-center justify-center gap-1 cursor-pointer"
                        >
                          <Eye className="w-3.5 h-3.5" /> বড় করে দেখুন
                        </button>
                      </div>
                    ) : (
                      <div className="h-28 flex items-center justify-center text-stone-400 bg-stone-50 rounded-lg border border-dashed border-stone-300">
                        NID কপি দেওয়া হয়নি
                      </div>
                    )}
                  </div>

                  {/* Passport */}
                  <div className="p-3 bg-white rounded-xl border border-stone-200 text-center space-y-2">
                    <span className="text-stone-500 font-semibold block text-xs">পাসপোর্ট কপি</span>
                    {activeProfileHaji.passportDocumentUrl ? (
                      <div className="relative group">
                        <img
                          src={activeProfileHaji.passportDocumentUrl}
                          alt="পাসপোর্ট ডকুমেন্ট"
                          className="w-full h-28 object-cover rounded-lg border border-stone-200 cursor-pointer"
                          onClick={() =>
                            setPreviewDoc({
                              url: activeProfileHaji.passportDocumentUrl!,
                              title: 'পাসপোর্ট ডকুমেন্টের কপি',
                              hajiName: activeProfileHaji.nameBn || activeProfileHaji.name
                            })
                          }
                        />
                        <button
                          type="button"
                          onClick={() =>
                            setPreviewDoc({
                              url: activeProfileHaji.passportDocumentUrl!,
                              title: 'পাসপোর্ট ডকুমেন্টের কপি',
                              hajiName: activeProfileHaji.nameBn || activeProfileHaji.name
                            })
                          }
                          className="mt-2 w-full py-1.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 font-bold rounded-lg text-[11px] flex items-center justify-center gap-1 cursor-pointer"
                        >
                          <Eye className="w-3.5 h-3.5" /> বড় করে দেখুন
                        </button>
                      </div>
                    ) : (
                      <div className="h-28 flex items-center justify-center text-stone-400 bg-stone-50 rounded-lg border border-dashed border-stone-300">
                        পাসপোর্ট কপি দেওয়া হয়নি
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </div>

            {/* Modal Footer Controls */}
            <div className="p-4 sm:p-5 bg-stone-50 border-t border-stone-200 flex flex-wrap items-center justify-between gap-3 shrink-0">
              <div className="flex items-center gap-2 flex-wrap">
                <button
                  type="button"
                  onClick={() => openPrintSelector(activeProfileHaji)}
                  className="px-4 py-2 bg-stone-800 hover:bg-stone-900 text-white font-bold rounded-xl text-xs flex items-center gap-1.5 cursor-pointer shadow-xs"
                >
                  <Printer className="w-4 h-4 text-[#DCB473]" />
                  <span>প্রিন্ট অপশন</span>
                </button>

                <button
                  type="button"
                  onClick={() => setIdCardHaji(activeProfileHaji)}
                  className="px-4 py-2 bg-[#0f2922] hover:bg-[#163d33] text-[#DCB473] font-bold rounded-xl text-xs flex items-center gap-1.5 cursor-pointer shadow-xs border border-[#DCB473]/30"
                >
                  <IdCard className="w-4 h-4" />
                  <span>হাজী আইডি কার্ড তৈরি</span>
                </button>

                <button
                  type="button"
                  disabled={quickJpgHaji !== null}
                  onClick={() => setQuickJpgHaji(activeProfileHaji)}
                  className="px-4 py-2 bg-emerald-50 hover:bg-emerald-100 disabled:opacity-60 text-emerald-900 border border-emerald-300 font-bold rounded-xl text-xs flex items-center gap-1.5 cursor-pointer shadow-xs"
                >
                  {quickJpgHaji?.id === activeProfileHaji.id ? (
                    <Loader2 className="w-4 h-4 animate-spin text-emerald-700" />
                  ) : (
                    <ImageDown className="w-4 h-4 text-emerald-700" />
                  )}
                  <span>
                    {quickJpgHaji?.id === activeProfileHaji.id
                      ? 'JPG তৈরি হচ্ছে...'
                      : 'আইডি কার্ড JPG ডাউনলোড'}
                  </span>
                </button>

                {(() => {
                  const linkedExpRec = findLinkedFinance(activeProfileHaji);
                  const linkedExpTotal = linkedExpRec
                    ? stripUntouchedDefaultExpenses(linkedExpRec.expenses).reduce(
                        (sum, item) => sum + (Number(item.amount) || 0),
                        0
                      )
                    : 0;
                  return (
                    <button
                      type="button"
                      onClick={() => openHajiExpenseModal(activeProfileHaji)}
                      className="px-4 py-2 bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-300 font-bold rounded-xl text-xs flex items-center gap-1.5 cursor-pointer shadow-xs"
                    >
                      <Receipt className="w-4 h-4 text-amber-700" />
                      <span>হাজী বাবদ খরচ</span>
                      {linkedExpTotal > 0 && (
                        <span className="ml-0.5 px-1.5 py-0.5 rounded-md bg-amber-200/80 text-amber-950 font-mono text-[10px]">
                          {formatBDT(linkedExpTotal)}
                        </span>
                      )}
                    </button>
                  );
                })()}

                {canEditRecord('haji-registrations', activeProfileHaji.status === 'approved') && (
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedProfileHaji(null);
                      openInquiryModal(activeProfileHaji);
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
                {canApproveRecords && (
                  activeProfileHaji.status === 'pending' ? (
                    <button
                      type="button"
                      onClick={() => handleApprove(activeProfileHaji)}
                      className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-xl text-xs flex items-center gap-1.5 cursor-pointer shadow-xs"
                    >
                      <Check className="w-4 h-4" />
                      <span>আবেদন অনুমোদন করুন</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => updateInquiryStatus(activeProfileHaji.id, 'pending', 'পুনরায় অপেক্ষমাণ করা হলো')}
                      className="px-4 py-2 bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-300 font-bold rounded-xl text-xs flex items-center gap-1.5 cursor-pointer"
                    >
                      <Clock className="w-4 h-4" />
                      <span>পুনরায় অপেক্ষমাণ (Pending) করুন</span>
                    </button>
                  )
                )}

                {canDeleteRecord('haji-registrations', activeProfileHaji.status === 'approved') && (
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedProfileHaji(null);
                      handleDelete(activeProfileHaji);
                    }}
                    className="px-3 py-2 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 font-bold rounded-xl text-xs flex items-center gap-1 cursor-pointer"
                    title="আবেদন মুছে ফেলুন"
                  >
                    <Trash2 className="w-4 h-4" />
                    <span>মুছুন</span>
                  </button>
                )}

                {isEmployee && activeProfileHaji.status === 'approved' && (
                  <span className="px-3 py-2 bg-stone-100 text-stone-600 border border-stone-200 font-bold rounded-xl text-xs inline-flex items-center gap-1.5">
                    <Lock className="w-3.5 h-3.5" />
                    <span>অ্যাডমিন অনুমোদিত (শুধু দেখার জন্য)</span>
                  </span>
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
      )}

      {activeExpenseHaji && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-black/70 backdrop-blur-xs p-3 sm:p-5 overflow-y-auto animate-in fade-in duration-150"
          onClick={() => setExpenseModalHaji(null)}
        >
          <div
            className="bg-white rounded-3xl max-w-2xl w-full shadow-2xl overflow-hidden border border-stone-200 my-auto flex flex-col max-h-[90vh]"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div className="p-4 sm:p-5 bg-gradient-to-r from-[#0b1f1a] via-[#12362c] to-[#0f2922] text-white flex items-center justify-between gap-3 shrink-0">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-xl bg-[#DCB473]/20 border border-[#DCB473]/40 flex items-center justify-center text-[#DCB473] shrink-0">
                  <Receipt className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <h3 className="text-base font-bold truncate">হাজী বাবদ খরচ</h3>
                  <p className="text-xs text-stone-300 truncate">
                    {activeExpenseHaji.nameBn || activeExpenseHaji.name}
                    {(activeExpenseHaji.hajiUserId || activeExpenseHaji.registrationRef) && (
                      <span className="ml-2 font-mono text-[#DCB473]">
                        {activeExpenseHaji.hajiUserId || activeExpenseHaji.registrationRef}
                      </span>
                    )}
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
              {/* Summary Strip */}
              <div className="grid grid-cols-3 gap-2.5">
                <div className="rounded-2xl bg-emerald-50 border border-emerald-200 p-3 text-center">
                  <span className="block text-[10px] font-bold text-emerald-700 mb-0.5">মোট জমা</span>
                  <span className="font-mono font-extrabold text-sm text-emerald-900">
                    {formatBDT(activeExpenseDeposited)}
                  </span>
                </div>
                <div className="rounded-2xl bg-amber-50 border border-amber-200 p-3 text-center">
                  <span className="block text-[10px] font-bold text-amber-700 mb-0.5">মোট খরচ</span>
                  <span className="font-mono font-extrabold text-sm text-amber-900">
                    {formatBDT(activeExpenseTotal)}
                  </span>
                </div>
                <div
                  className={`rounded-2xl border p-3 text-center ${
                    activeExpenseNet >= 0
                      ? 'bg-sky-50 border-sky-200'
                      : 'bg-rose-50 border-rose-200'
                  }`}
                >
                  <span
                    className={`block text-[10px] font-bold mb-0.5 ${
                      activeExpenseNet >= 0 ? 'text-sky-700' : 'text-rose-700'
                    }`}
                  >
                    নিট স্থিতি
                  </span>
                  <span
                    className={`font-mono font-extrabold text-sm ${
                      activeExpenseNet >= 0 ? 'text-sky-900' : 'text-rose-900'
                    }`}
                  >
                    {formatBDT(activeExpenseNet)}
                  </span>
                </div>
              </div>

              {/* Add Expense Form */}
              {canModifyExpenseHaji(activeExpenseHaji) ? (
                <form
                  onSubmit={handleAddPilgrimExpense}
                  className="rounded-2xl border border-stone-200 bg-stone-50/80 p-4 space-y-3"
                >
                  <h4 className="font-bold text-stone-800 text-xs flex items-center gap-1.5">
                    <Plus className="w-4 h-4 text-emerald-700" />
                    <span>নতুন খরচ যোগ করুন</span>
                  </h4>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[11px] font-bold text-stone-600 mb-1">খরচের খাত</label>
                      <select
                        value={expCategory}
                        onChange={(e) => setExpCategory(e.target.value as PilgrimExpenseCategory)}
                        className="w-full rounded-xl border border-stone-300 bg-white px-3 py-2 text-xs font-medium text-stone-800 focus:outline-none focus:ring-2 focus:ring-emerald-600/30"
                      >
                        {(Object.keys(PILGRIM_EXPENSE_CATEGORY_LABELS) as PilgrimExpenseCategory[]).map(
                          (cat) => (
                            <option key={cat} value={cat}>
                              {PILGRIM_EXPENSE_CATEGORY_LABELS[cat]}
                            </option>
                          )
                        )}
                      </select>
                    </div>

                    <div>
                      <label className="block text-[11px] font-bold text-stone-600 mb-1">টাকার পরিমাণ (৳) *</label>
                      <input
                        type="number"
                        min="1"
                        step="any"
                        required
                        value={expAmount}
                        onChange={(e) => setExpAmount(e.target.value)}
                        placeholder="যেমন: 45000"
                        className="w-full rounded-xl border border-stone-300 bg-white px-3 py-2 text-xs font-mono font-bold text-stone-900 focus:outline-none focus:ring-2 focus:ring-emerald-600/30"
                      />
                    </div>

                    {expCategory === 'misc' && (
                      <div className="sm:col-span-2">
                        <label className="block text-[11px] font-bold text-stone-600 mb-1">কাস্টম খাতের নাম</label>
                        <input
                          type="text"
                          value={expCustomCategory}
                          onChange={(e) => setExpCustomCategory(e.target.value)}
                          placeholder="যেমন: অতিরিক্ত লাগেজ ফি"
                          className="w-full rounded-xl border border-stone-300 bg-white px-3 py-2 text-xs text-stone-800 focus:outline-none focus:ring-2 focus:ring-emerald-600/30"
                        />
                      </div>
                    )}

                    <div className="sm:col-span-2">
                      <label className="block text-[11px] font-bold text-stone-600 mb-1">বিবরণ</label>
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

                  <div className="flex justify-end pt-1">
                    <button
                      type="submit"
                      className="px-4 py-2 rounded-xl bg-[#0f2922] hover:bg-[#163d33] text-[#DCB473] font-bold text-xs flex items-center gap-1.5 cursor-pointer shadow-xs"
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

              {/* Existing Expenses List */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <h4 className="font-bold text-stone-800 text-xs">
                    যোগকৃত খরচের তালিকা ({activeExpenseItems.length})
                  </h4>
                  <span className="font-mono font-bold text-xs text-amber-800">
                    {formatBDT(activeExpenseTotal)}
                  </span>
                </div>

                {activeExpenseItems.length === 0 ? (
                  <div className="rounded-2xl border border-dashed border-stone-300 bg-stone-50 py-7 text-center text-stone-400 font-medium">
                    এখনো কোনো খরচ যোগ করা হয়নি
                  </div>
                ) : (
                  <div className="divide-y divide-stone-100 rounded-2xl border border-stone-200 overflow-hidden bg-white">
                    {activeExpenseItems.map((exp) => (
                      <div
                        key={exp.id}
                        className="p-3 flex items-start justify-between gap-3 hover:bg-stone-50/70"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-800 border border-emerald-200 text-[10px] font-bold">
                              {exp.customCategoryName || PILGRIM_EXPENSE_CATEGORY_LABELS[exp.category]}
                            </span>
                            {exp.date && (
                              <span className="text-[10px] text-stone-400 font-mono">{exp.date}</span>
                            )}
                            {exp.voucherNo && (
                              <span className="text-[10px] text-stone-500 font-mono">#{exp.voucherNo}</span>
                            )}
                          </div>
                          <p className="font-bold text-stone-800 mt-1 break-words">{exp.title}</p>
                          {exp.note && (
                            <p className="text-[11px] text-stone-500 mt-0.5 break-words">{exp.note}</p>
                          )}
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <span className="font-mono font-extrabold text-amber-900">
                            {formatBDT(exp.amount)}
                          </span>
                          {activeExpenseRecord && canModifyExpenseHaji(activeExpenseHaji) && (
                            <button
                              type="button"
                              onClick={() => handleDeletePilgrimExpense(activeExpenseRecord, exp)}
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
      )}

      {activeIdCardHaji && (
        <HajiIdCard
          haji={activeIdCardHaji}
          hajiType={getRegistrationType(activeIdCardHaji)}
          onSave={saveHajiIdCard}
          onClose={() => setIdCardHaji(null)}
        />
      )}

      {quickJpgHaji && (
        <HajiIdCard
          haji={inquiries.find((i) => i.id === quickJpgHaji.id) || quickJpgHaji}
          hajiType={getRegistrationType(quickJpgHaji)}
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

      {bulkIdCardExport && (
        <BulkHajiIdCardA4Exporter
          items={bulkIdCardExport.items}
          titleLabel={bulkIdCardExport.titleLabel}
          fileSlug={bulkIdCardExport.fileSlug}
          onDone={handleBulkIdCardDone}
        />
      )}

      {/* DOCUMENT PREVIEW MODAL */}
      {previewDoc && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-xs p-4 animate-in fade-in duration-150">
          <div className="bg-white rounded-3xl max-w-2xl w-full p-5 sm:p-6 shadow-2xl relative border border-stone-200 space-y-3">
            <button
              onClick={() => setPreviewDoc(null)}
              className="absolute top-4 right-4 p-2 text-stone-400 hover:text-stone-700 rounded-full hover:bg-stone-100 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 pb-2 border-b border-stone-100">
              <Compass className="w-5 h-5 text-[#b88e44]" />
              <div>
                <h4 className="font-bold text-sm text-[#0f2922]">{previewDoc.title}</h4>
                <p className="text-xs text-stone-500">হাজী: {previewDoc.hajiName}</p>
              </div>
            </div>
            <div className="max-h-[70vh] overflow-auto flex items-center justify-center bg-stone-900 rounded-2xl p-2">
              <img
                src={previewDoc.url}
                alt={previewDoc.title}
                className="max-h-[65vh] w-auto rounded-xl object-contain shadow-md"
              />
            </div>
            <div className="flex justify-between items-center pt-2">
              <a
                href={previewDoc.url}
                target="_blank"
                rel="noreferrer"
                download="haji-doc.jpg"
                className="px-4 py-2 bg-stone-100 hover:bg-stone-200 text-stone-700 font-bold rounded-xl text-xs flex items-center gap-1.5 transition-colors"
              >
                <Download className="w-4 h-4" />
                <span>ডাউনলোড / নতুন ট্যাবে ওপেন</span>
              </a>
              <button
                onClick={() => setPreviewDoc(null)}
                className="px-4 py-2 bg-[#0f2922] text-[#DCB473] font-bold rounded-xl text-xs"
              >
                বন্ধ করুন
              </button>
            </div>
          </div>
        </div>
      )}

      {/* HAJI PRINT MODAL — STEP 1: CHOOSE (1. প্রোফাইল | 2. পেমেন্ট হিস্টোরি) + PREVIEWS */}
      {printHaji &&
        typeof document !== 'undefined' &&
        createPortal(
          <div className="haji-print-slip-overlay fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-xs p-3 sm:p-4 animate-in fade-in duration-150">
            {printMode === 'choose' ? (
              <div className="bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl relative border-2 border-[#DCB473] space-y-5">
                <button
                  type="button"
                  onClick={closePrintModal}
                  className="absolute top-4 right-4 p-2 text-stone-400 hover:text-stone-700 rounded-full hover:bg-stone-100 cursor-pointer"
                  aria-label="বন্ধ করুন"
                >
                  <X className="w-5 h-5" />
                </button>

                <div className="text-center space-y-1 pt-1">
                  <div className="w-12 h-12 rounded-2xl bg-[#0f2922] text-[#DCB473] flex items-center justify-center mx-auto mb-2 shadow-sm">
                    <Printer className="w-6 h-6" />
                  </div>
                  <h3 className="text-lg font-extrabold text-[#0f2922]">প্রিন্টের ধরন নির্বাচন করুন</h3>
                  <p className="text-xs font-semibold text-stone-600 truncate">
                    {printHaji.nameBn || printHaji.name}
                  </p>
                </div>

                <div className="grid grid-cols-1 gap-3">
                  <button
                    type="button"
                    onClick={() => setPrintMode('profile')}
                    className="w-full p-4 rounded-2xl border-2 border-stone-200 hover:border-[#0f2922] bg-stone-50/70 hover:bg-emerald-50/60 transition-all flex items-center gap-3.5 text-left cursor-pointer group"
                  >
                    <div className="w-11 h-11 rounded-xl bg-[#0f2922] text-[#DCB473] flex items-center justify-center shrink-0 font-extrabold text-base group-hover:scale-105 transition-transform">
                      ১
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="text-sm font-extrabold text-[#0f2922] flex items-center gap-1.5">
                        <User className="w-4 h-4 text-emerald-700" />
                        <span>১। প্রোফাইল</span>
                      </div>
                      <p className="text-[11px] text-stone-500 mt-0.5">
                        পূর্ণাঙ্গ নিবন্ধন আবেদন রশিদ ও প্রোফাইল স্লিপ
                      </p>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => setPrintMode('payment')}
                    className="w-full p-4 rounded-2xl border-2 border-[#DCB473]/60 hover:border-[#b88e44] bg-amber-50/50 hover:bg-amber-50 transition-all flex items-center gap-3.5 text-left cursor-pointer group"
                  >
                    <div className="w-11 h-11 rounded-xl bg-gradient-to-br from-[#DCB473] to-[#b88e44] text-[#0f2922] flex items-center justify-center shrink-0 font-extrabold text-base group-hover:scale-105 transition-transform">
                      ২
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="text-sm font-extrabold text-[#0f2922] flex items-center gap-1.5">
                        <Receipt className="w-4 h-4 text-[#9a722c]" />
                        <span>২। পেমেন্ট হিস্টোরি</span>
                      </div>
                      <p className="text-[11px] text-stone-600 mt-0.5">
                        A4 পেজে ২ কপি (হাজির জন্য + অফিস কপি)
                      </p>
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
            ) : printMode === 'payment' ? (
              /* ============================================================ */
              /* MODE 2: PAYMENT HISTORY — A4 DUAL COPY (TOP: HAJI, BOT: OFFICE) */
              /* ============================================================ */
              (() => {
                const targetPrint = activePrintHaji || printHaji;
                const synced = getSyncedHajiAmounts(targetPrint);
                const companions = resolveEffectiveLinkedCompanions(targetPrint, inquiries);

                const renderPaymentReceiptHalf = (copyBadge: string, copyKey: string) => (
                  <div
                    key={copyKey}
                    className="haji-dual-receipt-half bg-white border border-stone-300 rounded-xl p-3 sm:p-4 flex flex-col justify-between gap-1.5"
                  >
                    {/* Header: Top-Left Photo + Center Branding + Top-Right Copy Badge */}
                    <div className="pb-2 border-b-2 border-stone-800 flex items-center gap-2.5">
                      <div className="w-12 sm:w-14 print:w-[46px] shrink-0">
                        {getHajiProfilePhoto(targetPrint) ? (
                          <img
                            src={getHajiProfilePhoto(targetPrint)}
                            alt={targetPrint.nameBn || targetPrint.name}
                            className="w-12 sm:w-14 print:w-[46px] aspect-[7/9] object-contain bg-stone-50 border border-stone-300 rounded"
                          />
                        ) : (
                          <div className="w-12 sm:w-14 print:w-[46px] aspect-[7/9] border border-dashed border-stone-300 rounded flex items-center justify-center text-[8px] text-stone-400 text-center p-0.5">
                            ছবি
                          </div>
                        )}
                      </div>

                      <div className="flex-1 text-center leading-tight space-y-0.5">
                        <h2 className="text-base sm:text-lg print:text-[17px] font-extrabold text-[#0f2922] leading-tight">
                          {printSlipSiteName}
                        </h2>
                        <h3 className="text-[11px] sm:text-xs print:text-[10.5px] font-bold text-[#9a722c] print:text-stone-800">
                          হাজী প্রাক-নিবন্ধন আবেদন রশিদ ও সারসংক্ষেপ
                        </h3>
                        <p className="text-[9.5px] print:text-[8.5px] text-stone-600 leading-tight">
                          হেড অফিস: {printSlipAddress}
                        </p>
                        <p className="text-[9.5px] print:text-[8.5px] font-semibold text-stone-700 leading-tight">
                          মোবাইল: {printSlipPhone}
                        </p>
                      </div>

                      <div className="w-20 sm:w-24 print:w-[82px] shrink-0 flex flex-col items-end justify-start">
                        <span className="inline-block px-2 py-0.5 rounded border border-[#0f2922] bg-[#0f2922] text-[#DCB473] text-[9.5px] print:text-[8.5px] font-extrabold whitespace-nowrap">
                          {copyBadge}
                        </span>
                      </div>
                    </div>

                    {/* Reference & Date Bar */}
                    <div className="grid grid-cols-2 bg-stone-100 px-2.5 py-1 text-[10.5px] print:text-[9.5px] font-bold border border-stone-300 rounded">
                      <span>আইডি: {targetPrint.hajiUserId?.trim() || targetPrint.registrationRef?.trim() || targetPrint.id}</span>
                      <span className="text-right">আবেদনের তারিখ: {targetPrint.date}</span>
                    </div>

                    {/* Details (Removed: ইংরেজি নাম, ইউজার আইডি, সঙ্গীর আইডি/গ্রুপ) */}
                    <div className="text-[10.5px] print:text-[9.5px] space-y-0.5">
                      <div className="grid grid-cols-2 gap-x-5 gap-y-0.5">
                        <div className="flex items-baseline gap-1.5 border-b border-stone-200 py-0.5">
                          <span className="text-stone-500 shrink-0">হাজীর নাম:</span>
                          <span className="font-bold text-stone-900 truncate">
                            {targetPrint.nameBn || targetPrint.name}
                          </span>
                        </div>
                        <div className="flex items-baseline gap-1.5 border-b border-stone-200 py-0.5">
                          <span className="text-stone-500 shrink-0">পাসওয়ার্ড:</span>
                          <span className="font-mono font-bold text-stone-900">
                            {targetPrint.hajiPassword || 'সেট করা নেই'}
                          </span>
                        </div>
                        <div className="flex items-baseline gap-1.5 border-b border-stone-200 py-0.5">
                          <span className="text-stone-500 shrink-0">মোবাইল নম্বর:</span>
                          <span className="font-mono font-bold text-stone-800">
                            {targetPrint.phone}
                          </span>
                        </div>
                        <div className="flex items-baseline gap-1.5 border-b border-stone-200 py-0.5">
                          <span className="text-stone-500 shrink-0">পাসপোর্ট নম্বর:</span>
                          <span className="font-mono text-stone-800">
                            {targetPrint.passportNo || 'নেই'}
                          </span>
                        </div>
                        <div className="flex items-baseline gap-1.5 border-b border-stone-200 py-0.5">
                          <span className="text-stone-500 shrink-0">NID নম্বর:</span>
                          <span className="font-mono text-stone-800">
                            {targetPrint.nidNo || 'নেই'}
                          </span>
                        </div>
                        <div className="flex items-baseline gap-1.5 border-b border-stone-200 py-0.5">
                          <span className="text-stone-500 shrink-0">মোট পার্টনার / যাত্রী:</span>
                          <span className="font-semibold text-stone-800 truncate">
                            {targetPrint.totalHajPartner || '১ জন (একক)'}
                          </span>
                        </div>
                        <div className="flex items-baseline gap-1.5 border-b border-stone-200 py-0.5">
                          <span className="text-stone-500 shrink-0">নির্বাচিত প্যাকেজ:</span>
                          <span className="font-semibold text-emerald-900 truncate">
                            {targetPrint.serviceName}
                          </span>
                        </div>
                        <div className="flex items-baseline gap-1.5 border-b border-stone-200 py-0.5">
                          <span className="text-stone-500 shrink-0">কাফেলা গ্রুপ:</span>
                          <span className="font-semibold text-purple-900 truncate">
                            {targetPrint.selectedGroup ? `${targetPrint.selectedGroup} (সর্বোচ্চ ৫০ জন)` : 'নির্ধারিত নয়'}
                          </span>
                        </div>
                      </div>

                      {/* Linked Companions — NAMES ONLY (ID & Group removed per screenshot) */}
                      {companions.length > 0 && (
                        <div className="border-b border-stone-200 py-1">
                          <span className="text-stone-500 block text-[9.5px] print:text-[8.5px] mb-0.5">
                            যুক্তকৃত কাফেলা সঙ্গী/সহযাত্রীগণ:
                          </span>
                          <div className="grid grid-cols-2 sm:grid-cols-3 gap-1">
                            {companions.map((comp) => (
                              <div
                                key={comp.id}
                                className="text-[9.5px] print:text-[8.5px] bg-emerald-50 text-emerald-950 px-1.5 py-0.5 rounded border border-emerald-200 font-bold truncate"
                              >
                                {comp.name}
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>

                    {/* Financial Summary & Payment Box (Labels & values placed side-by-side) */}
                    <div className="grid grid-cols-2 gap-2 text-[10px] print:text-[9px]">
                      <div className="bg-stone-50 border border-stone-200 rounded-lg px-2.5 py-1.5 space-y-0.5 text-stone-700">
                        <div className="flex items-baseline gap-1.5">
                          <span className="shrink-0">মূল প্রাক্কলিত ফি (Subtotal):</span>
                          <span className="font-mono font-bold text-stone-900">
                            ৳ {synced.subtotal.toLocaleString('bn-BD')}
                          </span>
                        </div>
                        {synced.discountAmount > 0 && (
                          <div className="flex items-baseline gap-1.5 text-amber-700 font-semibold">
                            <span className="shrink-0">বিশেষ ছাড় {synced.discountPercent ? `(${synced.discountPercent}%)` : ''}:</span>
                            <span className="font-mono">- ৳ {synced.discountAmount.toLocaleString('bn-BD')}</span>
                          </div>
                        )}
                        <div className="flex items-baseline gap-1.5 font-bold text-emerald-950 pt-0.5 border-t border-stone-200 text-[10.5px] print:text-[9.5px]">
                          <span className="shrink-0">{synced.discountAmount > 0 ? 'চূড়ান্ত নিট প্রদেয় ফি:' : 'মোট প্রদেয় ফি:'}</span>
                          <span className="font-mono font-extrabold text-emerald-800">
                            ৳ {synced.finalTotal.toLocaleString('bn-BD')}
                          </span>
                        </div>
                      </div>

                      <div className="bg-amber-50/70 border border-amber-200 rounded-lg px-2.5 py-1.5 space-y-0.5 text-stone-800">
                        <div className="flex items-baseline gap-1.5">
                          <span className="text-stone-600 shrink-0">টাকা জমার তারিখ:</span>
                          <span className="font-mono font-bold text-stone-900">
                            {targetPrint.paymentDate || targetPrint.date}
                          </span>
                        </div>
                        <div className="flex items-baseline gap-1.5 text-emerald-900 font-semibold">
                          <span className="shrink-0">জমা দেওয়া টাকা (Paid):</span>
                          <span className="font-mono font-bold">
                            ৳ {synced.paid.toLocaleString('bn-BD')}
                          </span>
                        </div>
                        <div className="flex items-baseline gap-1.5 text-amber-950 font-bold border-t border-amber-200 pt-0.5 text-[10.5px] print:text-[9.5px]">
                          <span className="shrink-0">অবশিষ্ট বকেয়া (Due):</span>
                          <span className="font-mono font-extrabold text-amber-900">
                            ৳ {synced.due.toLocaleString('bn-BD')}
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* All Deposit Installments + Receipt Images Shown Together */}
                    {(() => {
                      const paymentHistory = getHajiPaymentHistory(targetPrint);
                      if (paymentHistory.length === 0) return null;
                      return (
                        <div className="border border-stone-200 rounded-lg px-2 py-1.5 bg-stone-50/70 space-y-1 text-[9px] print:text-[8px]">
                          <div className="flex items-center justify-between">
                            <span className="font-bold text-stone-800">
                              সকল টাকা জমার লিস্ট ও মানি রসিদের ছবি (তারিখসহ):
                            </span>
                            <span className="text-stone-500 font-semibold">
                              মোট জমা: {paymentHistory.length}টি
                            </span>
                          </div>
                          <div
                            className={`grid gap-1.5 ${
                              paymentHistory.length === 1
                                ? 'grid-cols-1'
                                : paymentHistory.length === 2
                                ? 'grid-cols-2'
                                : 'grid-cols-2 sm:grid-cols-3'
                            }`}
                          >
                            {paymentHistory.map((pmt, pIdx) => {
                              const isAdm =
                                pIdx === 0 &&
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
                                  key={pmt.id || pIdx}
                                  className="flex items-center justify-between gap-2 bg-white border border-stone-300 rounded-lg p-1.5"
                                >
                                  <div className="min-w-0 flex-1 space-y-0.5 leading-tight">
                                    <div className="flex flex-wrap items-center gap-1">
                                      <span className="px-1 py-0.2 rounded bg-[#0f2922] text-[#DCB473] font-bold text-[7.5px]">
                                        {isAdm ? '#১ অ্যাডমিশন' : `#${pIdx + 1}`}
                                      </span>
                                      <span className="font-mono text-stone-700">{pmt.date}</span>
                                    </div>
                                    <div className="font-mono font-black text-emerald-800 text-[9.5px] print:text-[9px]">
                                      ৳{Number(pmt.amount || 0).toLocaleString('bn-BD')}
                                    </div>
                                    {pmt.voucherNo && (
                                      <div className="text-[7.5px] font-mono text-stone-500 truncate">
                                        {pmt.voucherNo}
                                      </div>
                                    )}
                                  </div>

                                  <div
                                    className={`shrink-0 flex items-center justify-center rounded border border-amber-300 bg-stone-50 overflow-hidden ${
                                      paymentHistory.length === 1
                                        ? 'w-28 h-[60px] print:h-[56px]'
                                        : 'w-14 h-12 print:w-[54px] print:h-[42px]'
                                    }`}
                                  >
                                    {pmt.receiptDataUrl ? (
                                      isPdf ? (
                                        <span className="px-1 text-center text-[7.5px] font-bold text-amber-900">
                                          PDF রসিদ
                                        </span>
                                      ) : (
                                        <img
                                          src={pmt.receiptDataUrl}
                                          alt={`রসিদ #${pIdx + 1}`}
                                          className="w-full h-full object-contain bg-white"
                                        />
                                      )
                                    ) : (
                                      <span className="px-1 text-center text-stone-700 font-extrabold text-[7.5px] print:text-[7px] leading-tight">
                                        অফিসে জমা
                                      </span>
                                    )}
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      );
                    })()}

                    {/* Status row */}
                    <div className="flex items-baseline gap-1.5 text-[10px] print:text-[9px] border-b border-stone-200 pb-0.5">
                      <span className="text-stone-500">বর্তমান স্ট্যাটাস:</span>
                      <span className="font-bold text-emerald-800">
                        {targetPrint.status === 'approved' ? 'অনুমোদিত' : 'অপেক্ষমাণ (পেন্ডিং)'}
                      </span>
                    </div>

                    {/* Signatures — Uploaded signature image REMOVED per screenshot */}
                    <div className="pt-5 print:pt-6 flex justify-between items-end text-[9.5px] print:text-[8.5px] text-stone-600">
                      <div className="text-center min-w-[130px]">
                        <div className="w-32 border-b border-stone-500 mb-0.5 mx-auto" />
                        <span>আবেদনকারী হাজীর স্বাক্ষর</span>
                      </div>
                      <div className="text-center min-w-[130px]">
                        <div className="w-32 border-b border-stone-500 mb-0.5 mx-auto" />
                        <span>কাফেলা পরিচালকের স্বাক্ষর ও সিল</span>
                      </div>
                    </div>
                  </div>
                );

                return (
                  <div className="bg-white rounded-3xl max-w-3xl w-full p-4 sm:p-6 shadow-2xl relative border-2 border-[#DCB473] print:border-0 print:rounded-none print:shadow-none print:p-0 print:max-w-full max-h-[94vh] print:max-h-none overflow-y-auto print:overflow-visible">
                    {/* Top Action / Mode Bar (Screen Only) */}
                    <div className="print:hidden flex flex-wrap items-center justify-between gap-2 pb-3 mb-3 border-b border-stone-200">
                      <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-stone-100 border border-stone-200">
                        <button
                          type="button"
                          onClick={() => setPrintMode('profile')}
                          className="px-3 py-1.5 rounded-lg text-xs font-bold text-stone-600 hover:text-[#0f2922] cursor-pointer"
                        >
                          ১। প্রোফাইল
                        </button>
                        <button
                          type="button"
                          onClick={() => setPrintMode('payment')}
                          className="px-3 py-1.5 rounded-lg text-xs font-bold bg-[#0f2922] text-[#DCB473] shadow-xs cursor-pointer"
                        >
                          ২। পেমেন্ট হিস্টোরি (A4 ডুয়াল)
                        </button>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => window.print()}
                          className="px-4 py-2 bg-[#0f2922] text-[#DCB473] font-bold rounded-xl text-xs flex items-center gap-1.5 cursor-pointer shadow-sm"
                        >
                          <Printer className="w-4 h-4" />
                          <span>A4 প্রিন্ট করুন</span>
                        </button>
                        <button
                          type="button"
                          onClick={closePrintModal}
                          className="p-2 text-stone-400 hover:text-stone-700 rounded-full hover:bg-stone-100 cursor-pointer"
                          aria-label="বন্ধ করুন"
                        >
                          <X className="w-5 h-5" />
                        </button>
                      </div>
                    </div>

                    {/* Printable A4 Dual Sheet (Top: ১। হাজির জন্য | Bottom: ২। অফিস কপি) */}
                    <div className="haji-dual-receipt-card flex flex-col gap-2">
                      {renderPaymentReceiptHalf('১। হাজির জন্য', 'haji-copy')}

                      {/* Dashed Cut Divider */}
                      <div className="haji-dual-cut-line flex items-center gap-2 my-1">
                        <div className="flex-1 border-t border-dashed border-stone-400" />
                        <span className="text-[9px] font-bold text-stone-400 tracking-wider select-none">
                          ✂ এখান থেকে কাটুন
                        </span>
                        <div className="flex-1 border-t border-dashed border-stone-400" />
                      </div>

                      {renderPaymentReceiptHalf('২। অফিস কপি', 'office-copy')}
                    </div>
                  </div>
                );
              })()
            ) : (
              /* ============================================================ */
              /* MODE 1: FULL PROFILE REGISTRATION SLIP                       */
              /* ============================================================ */
              <div className="haji-print-slip-card bg-white rounded-3xl max-w-2xl w-full p-6 sm:p-8 shadow-2xl relative border-2 border-[#DCB473] print:border-0 print:rounded-none print:shadow-none max-h-[90vh] overflow-y-auto space-y-4 print:space-y-3">
                {/* Screen-Only Mode Switcher */}
                <div className="print:hidden flex items-center justify-between gap-2 pb-2 border-b border-stone-200">
                  <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-stone-100 border border-stone-200">
                    <button
                      type="button"
                      onClick={() => setPrintMode('profile')}
                      className="px-3 py-1.5 rounded-lg text-xs font-bold bg-[#0f2922] text-[#DCB473] shadow-xs cursor-pointer"
                    >
                      ১। প্রোফাইল
                    </button>
                    <button
                      type="button"
                      onClick={() => setPrintMode('payment')}
                      className="px-3 py-1.5 rounded-lg text-xs font-bold text-stone-600 hover:text-[#0f2922] cursor-pointer"
                    >
                      ২। পেমেন্ট হিস্টোরি (A4 ডুয়াল)
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={closePrintModal}
                    className="p-2 text-stone-400 hover:text-stone-700 rounded-full hover:bg-stone-100 cursor-pointer"
                    aria-label="বন্ধ করুন"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>

                {/* Print Header with Top-Left Pilgrim Photo & Live Website Info */}
                <div className="pb-4 print:pb-3 border-b-2 border-stone-800 flex items-center gap-3 sm:gap-4">
                  <div className="w-20 sm:w-24 print:w-24 shrink-0">
                    {getHajiProfilePhoto(printHaji) ? (
                      <img
                        src={getHajiProfilePhoto(printHaji)}
                        alt={printHaji.nameBn || printHaji.name}
                        className="w-20 sm:w-24 print:w-24 aspect-[7/9] object-contain bg-stone-50 border border-stone-300 rounded-lg"
                      />
                    ) : (
                      <div className="w-20 sm:w-24 print:w-24 aspect-[7/9] border border-dashed border-stone-300 rounded-lg flex items-center justify-center text-[10px] text-stone-400 text-center p-1">
                        হাজীর ছবি
                      </div>
                    )}
                  </div>

                  <div className="flex-1 text-center space-y-1">
                    <h2 className="text-2xl sm:text-[26px] print:text-[28px] font-extrabold text-[#0f2922] leading-tight">
                      {printSlipSiteName}
                    </h2>
                    <h3 className="text-sm sm:text-base print:text-base font-bold text-[#b88e44] print:text-stone-800">
                      হাজী প্রাক-নিবন্ধন আবেদন রশিদ ও সারসংক্ষেপ
                    </h3>
                    <p className="text-[11px] sm:text-xs print:text-xs text-stone-600 leading-snug">
                      হেড অফিস: {printSlipAddress}
                    </p>
                    <p className="text-[11px] sm:text-xs print:text-xs font-semibold text-stone-700">
                      মোবাইল: {printSlipPhone}
                    </p>
                  </div>

                  <div className="hidden sm:block print:block w-20 sm:w-24 print:w-24 shrink-0" />
                </div>

                {/* Slip Details Table */}
                <div className="border border-stone-300 rounded-2xl print:border-0 print:rounded-none overflow-hidden text-xs print:text-[13px]">
                  <div className="grid grid-cols-2 bg-stone-100 p-2.5 print:px-3 print:py-2 font-bold border-b border-stone-300">
                    <span>আইডি: {printHaji.hajiUserId?.trim() || printHaji.registrationRef?.trim() || printHaji.id}</span>
                    <span className="text-right">আবেদনের তারিখ: {printHaji.date}</span>
                  </div>
                  <div className="p-3 print:px-2 print:py-2.5 space-y-2 print:space-y-1.5">
                    <div className="flex justify-between border-b pb-1">
                      <span className="text-stone-500">হাজীর নাম:</span>
                      <span className="font-bold text-stone-900">{printHaji.nameBn || printHaji.name}</span>
                    </div>
                    {printHaji.nameEn && (
                      <div className="flex justify-between border-b pb-1 font-mono">
                        <span className="text-stone-500 font-sans">ইংরেজি নাম:</span>
                        <span className="font-semibold text-stone-800">{printHaji.nameEn}</span>
                      </div>
                    )}
                    <div className="flex justify-between border-b pb-1">
                      <span className="text-stone-500">ইউজার আইডি (Login User ID):</span>
                      <span className="font-mono font-bold text-emerald-800">
                        {printHaji.hajiUserId?.trim() || printHaji.registrationRef?.trim() || printHaji.id}
                      </span>
                    </div>
                    <div className="flex justify-between border-b pb-1">
                      <span className="text-stone-500">রেজিস্ট্রেশনকৃত পাসওয়ার্ড (Password):</span>
                      <span className="font-mono font-bold text-stone-900">
                        {printHaji.hajiPassword || 'সেট করা নেই'}
                      </span>
                    </div>
                    <div className="flex justify-between border-b pb-1">
                      <span className="text-stone-500">মোবাইল নম্বর:</span>
                      <span className="font-mono font-bold text-stone-800">{printHaji.phone}</span>
                    </div>
                    <div className="flex justify-between border-b pb-1">
                      <span className="text-stone-500">পাসপোর্ট নম্বর:</span>
                      <span className="font-mono text-stone-800">{printHaji.passportNo || 'নেই'}</span>
                    </div>
                    <div className="flex justify-between border-b pb-1">
                      <span className="text-stone-500">NID নম্বর:</span>
                      <span className="font-mono text-stone-800">{printHaji.nidNo || 'নেই'}</span>
                    </div>
                    <div className="flex justify-between border-b pb-1">
                      <span className="text-stone-500">নির্বাচিত প্যাকেজ:</span>
                      <span className="font-semibold text-emerald-900">{printHaji.serviceName}</span>
                    </div>
                    {printHaji.selectedGroup && (
                      <div className="flex justify-between border-b pb-1">
                        <span className="text-stone-500">কাফেলা গ্রুপ:</span>
                        <span className="font-semibold text-purple-900 bg-purple-50 px-2 py-0.5 rounded border border-purple-200">
                          {printHaji.selectedGroup} (সর্বোচ্চ ৫০ জন)
                        </span>
                      </div>
                    )}
                    {(() => {
                      const printCompanions = resolveEffectiveLinkedCompanions(
                        activePrintHaji || printHaji,
                        inquiries
                      );
                      if (printCompanions.length === 0) return null;
                      return (
                        <div className="border-b pb-1.5 space-y-1">
                          <span className="text-stone-500 block">যুক্তকৃত কাফেলা সঙ্গী/সহযাত্রীগণ:</span>
                          <div className="space-y-1">
                            {printCompanions.map((comp) => (
                              <div key={comp.id} className="text-xs bg-emerald-50 text-emerald-950 px-2 py-1 rounded border border-emerald-200 flex justify-between">
                                <span className="font-bold">{comp.name}</span>
                                <span className="font-mono">আইডি: {comp.hajiUserId} {comp.group ? `(${comp.group})` : ''}</span>
                              </div>
                            ))}
                          </div>
                        </div>
                      );
                    })()}
                    <div className="flex justify-between border-b pb-1">
                      <span className="text-stone-500">মোট পার্টনার / যাত্রী:</span>
                      <span className="font-semibold text-stone-800">
                        {printHaji.totalHajPartner || '১ জন (একক)'}
                      </span>
                    </div>
                    {/* Pricing & Payment in Print Slip (Synced with Finance Sheet) */}
                    {(() => {
                      const targetPrint = activePrintHaji || printHaji;
                      const synced = getSyncedHajiAmounts(targetPrint);
                      return (
                        <>
                          <div className="pt-2 border-t border-stone-200 space-y-1 bg-stone-50 p-2.5 rounded-xl text-stone-700">
                            <div className="flex justify-between">
                              <span>মূল প্রাক্কলিত ফি (Subtotal):</span>
                              <span className="font-mono font-bold text-stone-900">
                                ৳ {synced.subtotal.toLocaleString('bn-BD')}
                              </span>
                            </div>
                            {synced.discountAmount > 0 ? (
                              <>
                                <div className="flex justify-between text-amber-700 font-semibold">
                                  <span>এডমিন বিশেষ ছাড় {synced.discountPercent ? `(${synced.discountPercent}%)` : ''}:</span>
                                  <span className="font-mono tabular-nums">
                                    - ৳ {synced.discountAmount.toLocaleString('bn-BD')}
                                  </span>
                                </div>
                                {targetPrint.discountNote && (
                                  <div className="text-[10px] text-stone-500 italic">
                                    নোট: {targetPrint.discountNote}
                                  </div>
                                )}
                                <div className="flex justify-between font-bold text-emerald-950 text-sm pt-1 border-t border-stone-200">
                                  <span>চূড়ান্ত নিট প্রদেয় ফি:</span>
                                  <span className="font-mono font-extrabold text-emerald-800">
                                    ৳ {synced.finalTotal.toLocaleString('bn-BD')}
                                  </span>
                                </div>
                              </>
                            ) : (
                              <div className="flex justify-between font-bold text-emerald-950 pt-1 border-t border-stone-200">
                                <span>মোট প্রদেয় ফি:</span>
                                <span className="font-mono font-extrabold text-emerald-800">
                                  ৳ {synced.finalTotal.toLocaleString('bn-BD')}
                                </span>
                              </div>
                            )}
                          </div>

                          {/* Payment & Remaining Due in Print Slip */}
                          <div className="pt-2 border-t border-stone-200 space-y-1 bg-amber-50/70 p-2.5 rounded-xl text-stone-800 text-xs">
                            <div className="flex justify-between">
                              <span className="text-stone-600">টাকা জমার তারিখ:</span>
                              <span className="font-mono font-bold text-stone-900">{targetPrint.paymentDate || targetPrint.date}</span>
                            </div>
                            <div className="flex justify-between text-emerald-900 font-semibold">
                              <span>জমা দেওয়া টাকা (Paid Amount):</span>
                              <span className="font-mono font-bold text-sm">
                                ৳ {synced.paid.toLocaleString('bn-BD')}
                              </span>
                            </div>
                            <div className="flex justify-between text-amber-950 font-bold border-t border-amber-200 pt-1">
                              <span>অবশিষ্ট বকেয়া (Due Balance):</span>
                              <span className="font-mono font-extrabold text-sm text-amber-900">
                                ৳ {synced.due.toLocaleString('bn-BD')}
                              </span>
                            </div>
                          </div>

                          {/* All Payment Deposits + Receipt Images Shown Together */}
                          {(() => {
                            const profilePayHistory = getHajiPaymentHistory(targetPrint);
                            if (profilePayHistory.length === 0) return null;
                            return (
                              <div className="border border-stone-200 rounded-xl p-2.5 bg-white space-y-2 text-xs">
                                <div className="flex items-center justify-between">
                                  <span className="font-bold text-stone-800">
                                    সকল টাকা জমার লিস্ট ও মানি রসিদের ছবি (তারিখসহ):
                                  </span>
                                  <span className="text-[11px] text-stone-500 font-semibold">
                                    মোট: {profilePayHistory.length}টি
                                  </span>
                                </div>
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                  {profilePayHistory.map((pmt, pIdx) => {
                                    const isAdm =
                                      pIdx === 0 &&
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
                                        key={pmt.id || pIdx}
                                        className="flex items-center justify-between gap-2 p-2 rounded-lg border border-stone-200 bg-stone-50/70"
                                      >
                                        <div className="space-y-0.5 min-w-0">
                                          <div className="flex items-center gap-1.5">
                                            <span className="px-1.5 py-0.5 rounded bg-[#0f2922] text-[#DCB473] text-[10px] font-bold">
                                              {isAdm ? '#১ অ্যাডমিশন' : `#${pIdx + 1}`}
                                            </span>
                                            <span className="font-mono text-[11px] text-stone-700">
                                              {pmt.date}
                                            </span>
                                          </div>
                                          <div className="font-mono font-black text-emerald-800 text-xs">
                                            ৳{Number(pmt.amount || 0).toLocaleString('bn-BD')}
                                          </div>
                                          {pmt.voucherNo && (
                                            <div className="font-mono text-[10px] text-stone-500 truncate">
                                              {pmt.voucherNo}
                                            </div>
                                          )}
                                        </div>
                                        <div className="w-20 h-14 shrink-0 rounded border border-amber-300 bg-white flex items-center justify-center overflow-hidden">
                                          {pmt.receiptDataUrl ? (
                                            isPdf ? (
                                              <span className="text-[10px] font-bold text-amber-900">
                                                PDF রসিদ
                                              </span>
                                            ) : (
                                              <img
                                                src={pmt.receiptDataUrl}
                                                alt={`রসিদ #${pIdx + 1}`}
                                                className="w-full h-full object-contain"
                                              />
                                            )
                                          ) : (
                                            <span className="text-[10px] font-extrabold text-stone-700 text-center px-1">
                                              অফিসে জমা
                                            </span>
                                          )}
                                        </div>
                                      </div>
                                    );
                                  })}
                                </div>
                              </div>
                            );
                          })()}
                        </>
                      );
                    })()}

                    <div className="flex justify-between border-b pb-1">
                      <span className="text-stone-500">বর্তমান স্ট্যাটাস:</span>
                      <span className="font-bold uppercase text-emerald-800">
                        {printHaji.status === 'approved' ? 'অনুমোদিত' : 'অপেক্ষমাণ (পেন্ডিং)'}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Seal and Signatures */}
                <div className="pt-6 print:pt-8 flex justify-between items-end text-xs print:text-[13px] text-stone-600 break-inside-avoid">
                  <div className="text-center min-w-[140px]">
                    {printHaji.signatureUrl ? (
                      <img
                        src={printHaji.signatureUrl}
                        alt="আবেদনকারী হাজীর স্বাক্ষর"
                        className="h-12 w-36 object-contain mx-auto mb-1"
                      />
                    ) : (
                      <div className="h-10" />
                    )}
                    <div className="w-36 border-b border-stone-400 mb-1 mx-auto" />
                    <span>আবেদনকারী হাজীর স্বাক্ষর</span>
                  </div>
                  <div className="text-center min-w-[140px]">
                    <div className="h-10" />
                    <div className="w-36 border-b border-stone-400 mb-1 mx-auto" />
                    <span>কাফেলা পরিচালকের স্বাক্ষর ও সিল</span>
                  </div>
                </div>

                <div className="print:hidden flex justify-end gap-2.5 pt-4 border-t">
                  <button
                    type="button"
                    onClick={() => window.print()}
                    className="px-5 py-2.5 bg-[#0f2922] text-[#DCB473] font-bold rounded-xl text-xs flex items-center gap-2 cursor-pointer shadow-sm"
                  >
                    <Printer className="w-4 h-4" />
                    <span>সরাসরি প্রিন্ট করুন</span>
                  </button>
                  <button
                    type="button"
                    onClick={closePrintModal}
                    className="px-4 py-2.5 bg-stone-100 hover:bg-stone-200 text-stone-700 font-bold rounded-xl text-xs cursor-pointer"
                  >
                    বন্ধ করুন
                  </button>
                </div>
              </div>
            )}
          </div>,
          document.body
        )}

      {/* HAJI DISCOUNT CONTROLLER MODAL */}
      {discountHaji && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 animate-in fade-in duration-150">
          <div className="bg-white rounded-3xl max-w-lg w-full p-6 sm:p-8 shadow-2xl relative border-2 border-[#DCB473]">
            <button
              onClick={() => setDiscountHaji(null)}
              className="absolute top-4 right-4 p-2 text-stone-400 hover:text-stone-700 rounded-full hover:bg-stone-100 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="border-b pb-3 mb-4 space-y-1">
              <span className="text-[10px] font-bold text-[#b88e44] uppercase tracking-wider flex items-center gap-1">
                <BadgePercent className="w-3.5 h-3.5" />
                হাজীর জন্য বিশেষ ছাড় (%) নির্ধারণ ও মূল্য হ্রাস
              </span>
              <h3 className="text-lg font-bold text-[#0f2922]">
                {discountHaji.nameBn || discountHaji.name}
              </h3>
              <p className="text-xs text-stone-500">
                আইডি: <span className="font-mono font-semibold">{discountHaji.hajiUserId?.trim() || discountHaji.registrationRef?.trim() || discountHaji.id}</span> | প্যাকেজ: {discountHaji.serviceName}
              </p>
            </div>

            {/* Modal Calculation logic */}
            {(() => {
              const subtotal = getSyncedHajiAmounts(discountHaji).subtotal;
              const validPercent = Math.max(0, Math.min(100, Number(discountPercentInput) || 0));
              const discountAmt = Math.round((subtotal * validPercent) / 100);
              const finalTotal = Math.max(0, subtotal - discountAmt);

              return (
                <div className="space-y-4">
                  {/* Current Base Price display */}
                  <div className="p-3 bg-stone-50 rounded-xl border border-stone-200 text-xs flex justify-between items-center">
                    <span className="text-stone-600 font-semibold">মূল প্যাকেজ খরচ (Subtotal):</span>
                    <span className="font-mono text-base font-bold text-stone-900">
                      ৳ {subtotal.toLocaleString('bn-BD')}
                    </span>
                  </div>

                  {/* Discount Percentage Input & Quick Buttons */}
                  <div>
                    <label className="block text-xs font-bold text-stone-800 mb-1 flex items-center justify-between">
                      <span>ছাড়ের হার (Discount Percentage %) *</span>
                      <span className="text-xs font-mono font-bold text-[#b88e44]">
                        {validPercent}% ছাড়
                      </span>
                    </label>

                    <div className="relative mb-2">
                      <input
                        type="number"
                        min="0"
                        max="100"
                        step="any"
                        value={discountPercentInput}
                        onChange={(e) => setDiscountPercentInput(Number(e.target.value) || 0)}
                        placeholder="যেকোনো পার্সেন্ট লিখুন (যেমন: ৫, ১০, ১৫)"
                        className="w-full px-3.5 py-2.5 text-sm font-mono font-bold rounded-xl border border-stone-300 focus:outline-none focus:ring-2 focus:ring-[#DCB473] bg-white text-stone-900"
                      />
                      <span className="absolute right-3 top-2.5 font-bold text-stone-500 text-sm">
                        %
                      </span>
                    </div>

                    {/* Quick Preset Buttons */}
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {[0, 5, 10, 15, 20, 25, 30, 50].map((pct) => (
                        <button
                          key={pct}
                          type="button"
                          onClick={() => setDiscountPercentInput(pct)}
                          className={`px-2.5 py-1 text-xs rounded-lg font-bold transition-all cursor-pointer border ${
                            discountPercentInput === pct
                              ? 'bg-[#0f2922] text-[#DCB473] border-[#0f2922]'
                              : 'bg-stone-100 hover:bg-stone-200 text-stone-700 border-stone-200'
                          }`}
                        >
                          {pct === 0 ? '০% (রিমুভ)' : `${pct}%`}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Live Calculation Result Preview */}
                  <div className="p-4 bg-gradient-to-br from-[#0c241d] to-[#081813] text-white rounded-2xl border border-[#DCB473]/50 space-y-2 text-xs">
                    <div className="flex justify-between items-center text-stone-300">
                      <span>মূল প্রাক্কলিত খরচ:</span>
                      <span className="font-mono tabular-nums">৳ {subtotal.toLocaleString('bn-BD')}</span>
                    </div>
                    <div className="flex justify-between items-center text-amber-300 font-bold">
                      <span>কর্তনকৃত ছাড়ের পরিমাণ ({validPercent}%):</span>
                      <span className="font-mono tabular-nums">- ৳ {discountAmt.toLocaleString('bn-BD')}</span>
                    </div>
                    <div className="flex justify-between items-center pt-2 border-t border-white/20 font-bold text-sm">
                      <span className="text-[#DCB473]">চূড়ান্ত নিট প্রদেয় মূল্য:</span>
                      <span className="font-mono text-lg font-extrabold text-[#DCB473] tabular-nums">
                        ৳ {finalTotal.toLocaleString('bn-BD')}
                      </span>
                    </div>
                  </div>

                  {/* Optional Discount Note */}
                  <div>
                    <label className="block text-xs font-bold text-stone-700 mb-1">
                      ছাড়ের কারণ / রেফারেন্স নোট (ঐচ্ছিক)
                    </label>
                    <input
                      type="text"
                      value={discountNoteInput}
                      onChange={(e) => setDiscountNoteInput(e.target.value)}
                      placeholder="যেমন: পরিবার ভিত্তিক বিশেষ ছাড়, গ্রুপ কোটা, মুক্তিযোদ্ধা"
                      className="w-full px-3 py-2 text-xs rounded-xl border border-stone-300 focus:outline-none focus:ring-2 focus:ring-[#DCB473]"
                    />
                  </div>

                  {/* Action buttons */}
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t">
                    {discountHaji.discountPercent && discountHaji.discountPercent > 0 ? (
                      <button
                        type="button"
                        onClick={() => {
                          removeHajiDiscount(discountHaji.id);
                          setDiscountHaji(null);
                        }}
                        className="px-3.5 py-2 text-xs font-bold text-rose-700 hover:bg-rose-50 rounded-xl border border-rose-200 transition-colors cursor-pointer flex items-center gap-1.5"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>ছাড় মুছে ফেলুন (০% রিসেট)</span>
                      </button>
                    ) : (
                      <div />
                    )}

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setDiscountHaji(null)}
                        className="px-4 py-2 text-xs font-semibold text-stone-600 hover:bg-stone-100 rounded-xl cursor-pointer"
                      >
                        বাতিল
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          applyHajiDiscount(discountHaji.id, validPercent, discountNoteInput);
                          setDiscountHaji(null);
                        }}
                        className="px-5 py-2 bg-[#0f2922] text-[#DCB473] hover:bg-[#184236] font-bold text-xs rounded-xl flex items-center gap-1.5 shadow-sm cursor-pointer"
                      >
                        <Check className="w-4 h-4" />
                        <span>ছাড় সংরক্ষণ ও প্রয়োগ করুন</span>
                      </button>
                    </div>
                  </div>
                </div>
              );
            })()}
          </div>
        </div>
      )}

      {/* KAFELA GROUP ADD/EDIT MODAL */}
      {groupModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 animate-in fade-in duration-150">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 sm:p-7 shadow-2xl relative border-2 border-purple-300">
            <button
              type="button"
              onClick={() => setGroupModalOpen(false)}
              className="absolute top-4 right-4 p-2 text-stone-400 hover:text-stone-700 rounded-full hover:bg-stone-100 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="border-b pb-3 mb-4 space-y-1">
              <span className="text-[10px] font-bold text-purple-700 uppercase tracking-wider flex items-center gap-1">
                <Users className="w-3.5 h-3.5" />
                কাফেলা গ্রুপ ব্যবস্থাপনা
              </span>
              <h3 className="text-lg font-bold text-[#0f2922]">
                {editingGroup ? `"${editingGroup.name}" সম্পাদনা ও আসন পরিবর্তন` : 'নতুন কাফেলা গ্রুপ তৈরি করুন'}
              </h3>
              <p className="text-xs text-stone-500">
                গ্রুপের নাম, সর্বোচ্চ যাত্রী ধারণক্ষমতা এবং দায়িত্বপ্রাপ্ত মোয়াল্লিম নির্ধারণ করুন।
              </p>
            </div>

            <form onSubmit={handleSaveGroup} className="space-y-3.5 text-xs">
              <div>
                <label className="block font-bold text-stone-700 mb-1">
                  গ্রুপের নাম * (যেমন: Group-A, Group-D, ইত্যাদি)
                </label>
                <input
                  type="text"
                  required
                  value={groupFormData.name}
                  onChange={(e) => setGroupFormData({ ...groupFormData, name: e.target.value })}
                  placeholder="যেমন: Group-D"
                  className="w-full px-3 py-2 text-sm font-semibold rounded-xl border border-stone-300 focus:outline-none focus:ring-2 focus:ring-purple-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-stone-700 mb-1">
                    সর্বোচ্চ আসন সংখ্যা *
                  </label>
                  <input
                    type="number"
                    min="1"
                    max="500"
                    required
                    value={groupFormData.maxCapacity}
                    onChange={(e) =>
                      setGroupFormData({
                        ...groupFormData,
                        maxCapacity: Number(e.target.value) || 50
                      })
                    }
                    placeholder="৫০"
                    className="w-full px-3 py-2 font-mono font-bold text-sm rounded-xl border border-stone-300 focus:outline-none focus:ring-2 focus:ring-purple-500"
                  />
                </div>
                <div>
                  <label className="block font-bold text-stone-700 mb-1">
                    ক্যাটাগরি
                  </label>
                  <select
                    value={groupFormData.category}
                    onChange={(e) => setGroupFormData({ ...groupFormData, category: e.target.value })}
                    className="w-full px-3 py-2 text-xs font-semibold rounded-xl border border-stone-300 focus:outline-none focus:ring-2 focus:ring-purple-500 bg-white"
                  >
                    <option value="হজ্ব ও ওমরাহ">হজ্ব ও ওমরাহ</option>
                    <option value="পবিত্র ওমরাহ">পবিত্র ওমরাহ</option>
                    <option value="পবিত্র হজ্ব">পবিত্র হজ্ব</option>
                    <option value="রমজান কাফেলা">রমজান কাফেলা</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block font-bold text-stone-700 mb-1">
                  দায়িত্বপ্রাপ্ত মোয়াল্লিম / দলনেতার নাম
                </label>
                <input
                  type="text"
                  value={groupFormData.leader}
                  onChange={(e) => setGroupFormData({ ...groupFormData, leader: e.target.value })}
                  placeholder="যেমন: মাওলানা আব্দুর রহমান (মোয়াল্লেম)"
                  className="w-full px-3 py-2 text-xs rounded-xl border border-stone-300 focus:outline-none focus:ring-2 focus:ring-purple-500"
                />
              </div>

              <div>
                <label className="block font-bold text-stone-700 mb-1">
                  যাত্রার আনুমানিক তারিখ বা মৌসুম (ঐচ্ছিক)
                </label>
                <input
                  type="text"
                  value={groupFormData.departureDate}
                  onChange={(e) => setGroupFormData({ ...groupFormData, departureDate: e.target.value })}
                  placeholder="যেমন: জিলহজ ১৪৪৭ হি. / রমজান ২০২৬"
                  className="w-full px-3 py-2 text-xs rounded-xl border border-stone-300 focus:outline-none focus:ring-2 focus:ring-purple-500"
                />
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t">
                <button
                  type="button"
                  onClick={() => setGroupModalOpen(false)}
                  className="px-4 py-2 text-stone-600 hover:bg-stone-100 rounded-xl font-semibold cursor-pointer"
                >
                  বাতিল
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-purple-700 hover:bg-purple-800 text-white font-bold rounded-xl shadow-sm cursor-pointer flex items-center gap-1.5"
                >
                  <Check className="w-4 h-4" />
                  <span>{editingGroup ? 'আপডেট সংরক্ষণ' : 'গ্রুপ যোগ করুন'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
