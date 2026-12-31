import React, { useState, useMemo, useRef, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { useAdmin } from '../context/AdminContext';
import { useSite } from '../context/SiteContext';
import { smartFilterHajis } from '../utils/hajiSearch';
import {
  HajiFinanceRecord,
  InquiryItem,
  OfficeExpense,
  PilgrimExpenseItem,
  PaymentRecord,
  HajjType,
  OfficeExpenseCategory,
  PilgrimExpenseCategory,
  PaymentMethod
} from '../types';
import {
  Calculator,
  Receipt,
  Plus,
  Search,
  Filter,
  Printer,
  Edit2,
  Trash2,
  CheckCircle2,
  Clock,
  AlertCircle,
  Building2,
  Users,
  Compass,
  ArrowUpRight,
  ArrowDownRight,
  BarChart3,
  DollarSign,
  TrendingUp,
  CreditCard,
  Calendar,
  Phone,
  FileText,
  ChevronDown,
  ChevronUp,
  Download,
  Copy,
  Sparkles,
  Database,
  RefreshCw,
  BadgePercent,
  Check,
  Lock,
  ChevronRight,
  ArrowLeft,
  Layers,
  FolderOpen,
  Eye,
  Upload,
  X,
  User,
  ExternalLink,
  Image as ImageIcon,
  Package
} from 'lucide-react';
import {
  extractItemType,
  normalizeBengaliYear,
  extractItemYear,
  extractItemGroup
} from '../utils/drillDownHelpers';
import { stripUntouchedDefaultExpenses } from '../data/defaultFinanceData';
import { prepareReceiptFile } from '../utils/receiptHelpers';
import { SupabaseService } from '../services/supabaseService';
import { EditLogBadge } from './EditLogBadge';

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
const PILGRIM_EXPENSE_CATEGORIES = Object.keys(PILGRIM_EXPENSE_CATEGORY_LABELS) as PilgrimExpenseCategory[];
const getPilgrimExpenseCategoryLabel = (item: Pick<PilgrimExpenseItem, 'category' | 'customCategoryName'>): string =>
  item.customCategoryName?.trim() || PILGRIM_EXPENSE_CATEGORY_LABELS[item.category] || item.category;
type ManualExpenseLineDraft = {
  category: PilgrimExpenseCategory;
  customCategoryName: string;
  amount: number;
  voucherNo: string;
  receiptDataUrl: string;
  receiptFileName: string;
  receiptMimeType: string;
  isReceiptUploading: boolean;
};
const createEmptyManualExpenseLine = (category: PilgrimExpenseCategory): ManualExpenseLineDraft => ({
  category,
  customCategoryName: '',
  amount: 0,
  voucherNo: '',
  receiptDataUrl: '',
  receiptFileName: '',
  receiptMimeType: '',
  isReceiptUploading: false
});
const createEmptyManualExpenseLines = (): Record<string, ManualExpenseLineDraft> =>
  Object.fromEntries(PILGRIM_EXPENSE_CATEGORIES.map((category) => [category, createEmptyManualExpenseLine(category)]));

const MAX_MANUAL_RECEIPT_DATA_URL_CHARS = 1_000_000;
const MAX_MANUAL_RECEIPTS_TOTAL_CHARS = 2_000_000;
const isSafeManualReceiptDataUrl = (value?: string): value is string =>
  Boolean(value && /^data:(?:image\/(?:jpeg|png|webp)|application\/pdf);base64,[A-Za-z0-9+/=]+$/.test(value));

const readBlobAsDataUrl = (blob: Blob): Promise<string> => new Promise((resolve, reject) => {
  const reader = new FileReader();
  reader.onerror = () => reject(new Error('ফাইলটি পড়া যায়নি।'));
  reader.onload = () => typeof reader.result === 'string' ? resolve(reader.result) : reject(new Error('ফাইলটি পড়া যায়নি।'));
  reader.readAsDataURL(blob);
});

const prepareManualReceiptFile = async (file: File): Promise<{ dataUrl: string; fileName: string; mimeType: string }> => {
  const allowedImageTypes = ['image/jpeg', 'image/png', 'image/webp'];
  if (file.type !== 'application/pdf' && !allowedImageTypes.includes(file.type)) {
    throw new Error('শুধু JPG, PNG, WEBP ছবি অথবা PDF রসিদ আপলোড করা যাবে।');
  }
  if (file.size > 8 * 1024 * 1024) throw new Error('রসিদের ছবির ফাইল ৮ MB-এর মধ্যে রাখুন।');
  if (file.type === 'application/pdf') {
    if (file.size > 700 * 1024) throw new Error('PDF রসিদ ৭০০ KB-এর মধ্যে রাখুন।');
    return { dataUrl: await readBlobAsDataUrl(file), fileName: file.name, mimeType: file.type };
  }

  const sourceUrl = await readBlobAsDataUrl(file);
  const image = await new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('ছবিটি খোলা যায়নি। JPG, PNG বা WEBP ছবি ব্যবহার করুন।'));
    img.src = sourceUrl;
  });
  const makeCompressedImage = (maxSide: number, quality: number) => {
    const scale = Math.min(1, maxSide / Math.max(image.naturalWidth, image.naturalHeight));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
    const context = canvas.getContext('2d');
    if (!context) throw new Error('ছবিটি সংকুচিত করা যায়নি।');
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL('image/jpeg', quality);
  };
  let dataUrl = makeCompressedImage(1800, 0.82);
  if (dataUrl.length > MAX_MANUAL_RECEIPT_DATA_URL_CHARS) dataUrl = makeCompressedImage(1400, 0.68);
  if (dataUrl.length > MAX_MANUAL_RECEIPT_DATA_URL_CHARS) throw new Error('সংকুচিত ছবিটি ১ MB-এর মধ্যে রাখা যাচ্ছে না।');
  const baseName = file.name.replace(/\.[^.]+$/, '') || 'money-receipt';
  return { dataUrl, fileName: `${baseName}.jpg`, mimeType: 'image/jpeg' };
};

export const AdminFinanceManager: React.FC = () => {
  const {
    hajiFinanceRecords,
    officeExpenses,
    inquiries,
    kafelaGroups,
    addHajiFinanceRecord,
    updateHajiFinanceRecord,
    deleteHajiFinanceRecord,
    addPilgrimPayment,
    approvePilgrimPayment,
    rejectPilgrimPayment,
    deletePilgrimPayment,
    updatePilgrimExpenses,
    addOfficeExpense,
    updateOfficeExpense,
    deleteOfficeExpense,
    importInquiryToFinance,
    syncAllHajisToFinance,
    getFinanceSummary,
    requestConfirm,
    showToast,
    isSubAdmin,
    isEmployee,
    canEdit,
    activeSubAdmin,
    canSubAdminAdd,
    canSubAdminEdit,
    canSubAdminDelete,
    canEditRecord,
    canDeleteRecord,
    canApproveRecords,
    approveHajiFinanceRecord,
    approveOfficeExpense,
    getSubAdminModuleRole,
    silentRefreshFromSupabase,
    companyInfo,
    openInquiryModal
  } = useAdmin();
  const { siteSettings } = useSite();

  // Pull latest Haji-submitted pending payments & receipts from Supabase when entering ledger
  useEffect(() => {
    void silentRefreshFromSupabase();
  }, []);

  // Sub-tabs grouped under Overview, Income Calculator, and Cost Calculator
  type FinanceTab = 'overview' | 'hajj' | 'umrah' | 'other-income' | 'pilgrim-expenses' | 'other-expense';
  const [activeTab, setActiveTab] = useState<FinanceTab>('overview');
  const [pilgrimExpenseType, setPilgrimExpenseType] = useState<HajjType | null>(null);
  const [isGeneratingExpensePdf, setIsGeneratingExpensePdf] = useState(false);
  const inlineOfficeFormRef = useRef<HTMLFormElement | null>(null);

  // Pilgrim Profile Modal state (সম্পূর্ণ তথ্য, প্যাকেজ, রুম, ফ্লাইট ও মানি রিসিট স্টেটমেন্ট)
  const [profilePilgrim, setProfilePilgrim] = useState<HajiFinanceRecord | null>(null);

  // Inline Reject Payment Modal state (avoids browser prompt inside iframe)
  const [rejectPaymentTarget, setRejectPaymentTarget] = useState<{
    recordId: string;
    paymentId: string;
    hajiName: string;
    amount: number;
  } | null>(null);
  const [rejectPaymentReason, setRejectPaymentReason] = useState('');

  // Receipt Lightbox Viewer state (মানি রিসিট বড় করে দেখার লাইটবক্স)
  const [receiptViewer, setReceiptViewer] = useState<{
    url: string;
    fileName?: string;
    title: string;
    amount?: number;
    date?: string;
  } | null>(null);

  // 4-Level Drill-Down State for Hajj & Umrah Finance Ledgers
  // Level 1: activeTab ('hajj' | 'umrah')
  // Level 2: finDrillYear ('২০২৬', etc.)
  // Level 3: finDrillGroup ('Group-DECEMBER 2026', etc.)
  // Level 4: Group Financial Ledger & Pilgrims Table
  const [finDrillYear, setFinDrillYear] = useState<string | null>(null);
  const [finDrillGroup, setFinDrillGroup] = useState<string | null>(null);
  const [finViewMode, setFinViewMode] = useState<'drill' | 'flat'>('drill');

  // Search & Filter state
  const [searchTerm, setSearchTerm] = useState('');
  const [yearFilter, setYearFilter] = useState('all');
  const [reportYearFilter, setReportYearFilter] = useState<string>('all');
  const [reportTypeFilter, setReportTypeFilter] = useState<'all' | 'hajj' | 'umrah'>('all');
  const [paymentStatusFilter, setPaymentStatusFilter] = useState<'all' | 'paid' | 'partial' | 'due'>('all');
  const [officeFilterType, setOfficeFilterType] = useState<'all' | 'income' | 'expense'>('all');

  // Expanded pilgrim row for expense and payment details
  const [expandedPilgrimId, setExpandedPilgrimId] = useState<string | null>(null);

  // Payment Modal state (with Money Receipt upload)
  const [paymentModalHaji, setPaymentModalHaji] = useState<HajiFinanceRecord | null>(null);
  const [paymentAmountInput, setPaymentAmountInput] = useState<number>(0);
  const [paymentDateInput, setPaymentDateInput] = useState<string>(new Date().toISOString().split('T')[0]);
  const [paymentMethodInput, setPaymentMethodInput] = useState<PaymentMethod>('bank');
  const [paymentVoucherInput, setPaymentVoucherInput] = useState<string>('');
  const [paymentReceivedByInput, setPaymentReceivedByInput] = useState<string>('মুত্তাকী ক্যাশিয়ার');
  const [paymentNoteInput, setPaymentNoteInput] = useState<string>('');
  const [paymentReceiptDataUrl, setPaymentReceiptDataUrl] = useState<string>('');
  const [paymentReceiptFileName, setPaymentReceiptFileName] = useState<string>('');
  const [paymentReceiptMimeType, setPaymentReceiptMimeType] = useState<string>('');
  const [isPaymentReceiptUploading, setIsPaymentReceiptUploading] = useState<boolean>(false);

  // Edit Haji Financial Account Modal state (রেজিস্ট্রেশনকৃত ফি, ছাড় ও মোট জমার হিসাব এডিট — উভয় শীটে সিঙ্ক)
  const [editFinanceHaji, setEditFinanceHaji] = useState<HajiFinanceRecord | null>(null);
  const [editPkgPrice, setEditPkgPrice] = useState<number>(0);
  const [editDiscountAmt, setEditDiscountAmt] = useState<number>(0);
  const [editDepositedAmt, setEditDepositedAmt] = useState<number>(0);
  const [editFinanceReason, setEditFinanceReason] = useState<string>('');

  // Edit Expense Modal state
  const [expenseModalHaji, setExpenseModalHaji] = useState<HajiFinanceRecord | null>(null);
  const [editedExpenses, setEditedExpenses] = useState<PilgrimExpenseItem[]>([]);
  const [isManualPilgrimExpenseModalOpen, setIsManualPilgrimExpenseModalOpen] = useState(false);
  const [manualExpenseRecordId, setManualExpenseRecordId] = useState('');
  const [manualExpenseLines, setManualExpenseLines] = useState<Record<string, ManualExpenseLineDraft>>(createEmptyManualExpenseLines);
  const manualExpenseLinesRef = useRef(manualExpenseLines);
  manualExpenseLinesRef.current = manualExpenseLines;
  const updateManualExpenseLine = (lineKey: string, patch: Partial<ManualExpenseLineDraft>) => {
    const next = {
      ...manualExpenseLinesRef.current,
      [lineKey]: { ...manualExpenseLinesRef.current[lineKey], ...patch }
    };
    manualExpenseLinesRef.current = next;
    setManualExpenseLines(next);
  };
  const manualCustomCategoryCount = Object.keys(manualExpenseLines).filter((key) => key.startsWith('custom:')).length;
  const isAnyManualReceiptUploading = Object.values(manualExpenseLines).some((line) => line.isReceiptUploading);
  const [manualExpenseDate, setManualExpenseDate] = useState(new Date().toISOString().split('T')[0]);
  const [manualExpenseNote, setManualExpenseNote] = useState('');
  const [customPilgrimExpenseCategories, setCustomPilgrimExpenseCategories] = useState<string[]>([]);
  const [hiddenPilgrimExpenseCategories, setHiddenPilgrimExpenseCategories] = useState<PilgrimExpenseCategory[]>([]);
  const [newPilgrimExpenseCategory, setNewPilgrimExpenseCategory] = useState('');
  const [editingOfficeExpense, setEditingOfficeExpense] = useState<OfficeExpense | null>(null);
  const [officeReceiptDataUrl, setOfficeReceiptDataUrl] = useState('');
  const [officeReceiptFileName, setOfficeReceiptFileName] = useState('');
  const [officeReceiptMimeType, setOfficeReceiptMimeType] = useState('');
  const [isOfficeReceiptUploading, setIsOfficeReceiptUploading] = useState(false);
  const [isOfficeReceiptRemoved, setIsOfficeReceiptRemoved] = useState(false);

  useEffect(() => {
    let active = true;
    try {
      const localSaved = window.localStorage.getItem('muttaqi_finance_pilgrim_expense_categories');
      if (localSaved) {
        const parsed = JSON.parse(localSaved);
        if (Array.isArray(parsed?.custom)) setCustomPilgrimExpenseCategories(parsed.custom.slice(0, 30));
        if (Array.isArray(parsed?.hidden)) setHiddenPilgrimExpenseCategories(parsed.hidden.filter((category: PilgrimExpenseCategory) => PILGRIM_EXPENSE_CATEGORIES.includes(category)));
      }
    } catch {}
    SupabaseService.getAppStorageItem<{ custom?: string[]; hidden?: PilgrimExpenseCategory[] } | string[]>('finance_pilgrim_expense_categories').then((saved) => {
      if (!active || !saved) return;
      if (Array.isArray(saved)) setCustomPilgrimExpenseCategories(saved.filter((name) => typeof name === 'string').slice(0, 30));
      else {
        setCustomPilgrimExpenseCategories(Array.isArray(saved.custom) ? saved.custom.slice(0, 30) : []);
        setHiddenPilgrimExpenseCategories(Array.isArray(saved.hidden) ? saved.hidden.filter((category) => PILGRIM_EXPENSE_CATEGORIES.includes(category)) : []);
      }
    });
    return () => { active = false; };
  }, []);

  const savePilgrimExpenseCategorySettings = (categories: string[], hidden: PilgrimExpenseCategory[]) => {
    const uniqueCategories = Array.from(new Set(categories.map((name) => name.trim()).filter(Boolean))).slice(0, 30);
    const uniqueHidden = Array.from(new Set(hidden));
    setCustomPilgrimExpenseCategories(uniqueCategories);
    setHiddenPilgrimExpenseCategories(uniqueHidden);
    const settings = { custom: uniqueCategories, hidden: uniqueHidden };
    try { window.localStorage.setItem('muttaqi_finance_pilgrim_expense_categories', JSON.stringify(settings)); } catch {}
    SupabaseService.saveAppStorageItem('finance_pilgrim_expense_categories', settings);
  };

  // Add New Pilgrim Modal
  const [isAddPilgrimModalOpen, setIsAddPilgrimModalOpen] = useState(false);
  const [newPilgrimType, setNewPilgrimType] = useState<HajjType>('hajj');
  const [newPilgrimName, setNewPilgrimName] = useState('');
  const [newPilgrimPhone, setNewPilgrimPhone] = useState('');
  const [newPilgrimNid, setNewPilgrimNid] = useState('');
  const [newPilgrimPassport, setNewPilgrimPassport] = useState('');
  const [newPilgrimDistrict, setNewPilgrimDistrict] = useState('বগুড়া');
  const [newPilgrimYear, setNewPilgrimYear] = useState('২০২৬ (১৪৪৭ হি.)');
  const [newPilgrimPackage, setNewPilgrimPackage] = useState('বেসরকারি ভিআইপি হজ্ব প্যাকেজ (৪০ দিন)');
  const [newPilgrimPrice, setNewPilgrimPrice] = useState<number>(650000);
  const [newPilgrimDiscount, setNewPilgrimDiscount] = useState<number>(0);
  const [newPilgrimInitialDeposit, setNewPilgrimInitialDeposit] = useState<number>(200000);

  // Office / Other Incomes & Expenses Modal state
  const [isOfficeExpModalOpen, setIsOfficeExpModalOpen] = useState(false);
  const [isOfficeOverheadEntry, setIsOfficeOverheadEntry] = useState(false);
  const [officeEntryType, setOfficeEntryType] = useState<'expense' | 'income'>('expense');
  const [officeExpTitle, setOfficeExpTitle] = useState('');
  const [officeExpCategory, setOfficeExpCategory] = useState<OfficeExpenseCategory>('rent');
  const [officeExpAmount, setOfficeExpAmount] = useState<number>(0);
  const [officeExpDate, setOfficeExpDate] = useState<string>(new Date().toISOString().split('T')[0]);
  const [officeExpType, setOfficeExpType] = useState<'general' | 'hajj_overhead' | 'umrah_overhead'>('general');
  const [officeExpVoucher, setOfficeExpVoucher] = useState('');
  const [officeExpPayer, setOfficeExpPayer] = useState('অফিস অ্যাকাউন্টস');
  const [officeExpNote, setOfficeExpNote] = useState('');
  const [officeFilterDate, setOfficeFilterDate] = useState('');

  // Printable Voucher / Receipt Modal state
  const [printPilgrim, setPrintPilgrim] = useState<HajiFinanceRecord | null>(null);
  const [printPaymentId, setPrintPaymentId] = useState<string | null>(null);
  const [printReceiptViewMode, setPrintReceiptViewMode] = useState<'receipt' | 'expenses'>('receipt');

  useEffect(() => {
    if (typeof document === 'undefined') return;
    if (printPilgrim) {
      document.body.classList.add('has-haji-print-slip');
    } else {
      document.body.classList.remove('has-haji-print-slip');
    }
    return () => {
      document.body.classList.remove('has-haji-print-slip');
    };
  }, [printPilgrim]);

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

  const findLinkedInquiryForFinance = (rec: HajiFinanceRecord): InquiryItem | undefined =>
    inquiries.find((i) => rec.inquiryId && i.id === rec.inquiryId) ||
    inquiries.find((i) => rec.registrationRef && i.registrationRef === rec.registrationRef) ||
    inquiries.find((i) => rec.hajiUserId && i.hajiUserId === rec.hajiUserId) ||
    inquiries.find((i) => !rec.inquiryId && rec.phone && i.phone === rec.phone);

  const getPilgrimPhotoForFinance = (rec: HajiFinanceRecord): string | undefined => {
    const linked = findLinkedInquiryForFinance(rec);
    return linked?.photoUrl?.trim() || linked?.pilgrimPhoto?.trim() || linked?.idCardData?.photoUrl?.trim() || undefined;
  };

  const getPilgrimEnglishName = (rec: HajiFinanceRecord): string => {
    const linked = findLinkedInquiryForFinance(rec);
    return (
      (linked?.nameEn || linked?.englishName || '').trim() ||
      (rec.hajiName || '').trim() ||
      (linked?.name || '').trim() ||
      (rec.hajiNameBn || '').trim() ||
      'হাজী'
    );
  };

  // Single unified Haji ID matching "হাজী নিবন্ধন": prioritizes profile User ID, then registrationRef, then record ID
  const getUnifiedHajiId = (rec: HajiFinanceRecord): string => {
    const linked = findLinkedInquiryForFinance(rec);
    return (
      linked?.hajiUserId?.trim() ||
      rec.hajiUserId?.trim() ||
      linked?.registrationRef?.trim() ||
      rec.registrationRef?.trim() ||
      rec.id
    );
  };

  const getEffectivePaymentReceipt = (
    pmt: PaymentRecord,
    idx: number,
    linkedInq?: InquiryItem
  ): { url: string; fileName?: string; mimeType?: string } | null => {
    if (pmt.receiptDataUrl) {
      return {
        url: pmt.receiptDataUrl,
        fileName: pmt.receiptFileName,
        mimeType: pmt.receiptMimeType
      };
    }
    if (idx === 0 && linkedInq?.paymentReceiptUrl) {
      return {
        url: linkedInq.paymentReceiptUrl,
        fileName: linkedInq.paymentReceiptName || 'অ্যাডমিশন রসিদ',
        mimeType: undefined
      };
    }
    return null;
  };

  const getDisplayPaymentsForRecord = (rec: HajiFinanceRecord): PaymentRecord[] => {
    const linkedInq = findLinkedInquiryForFinance(rec);
    if (rec.payments && rec.payments.length > 0) {
      return rec.payments;
    }
    const fallbackPaid = Math.max(0, Number(rec.totalDeposited || linkedInq?.paidAmount || 0));
    if (fallbackPaid > 0) {
      return [
        {
          id: `adm-fallback-${rec.id}`,
          amount: fallbackPaid,
          date:
            linkedInq?.paymentDate ||
            linkedInq?.date ||
            (rec.createdAt ? rec.createdAt.split('T')[0] : new Date().toISOString().split('T')[0]),
          method: 'bank',
          voucherNo: rec.registrationRef || 'ADMISSION',
          note: 'অ্যাডমিশন জমা',
          receiptDataUrl: linkedInq?.paymentReceiptUrl || undefined,
          receiptFileName:
            linkedInq?.paymentReceiptName || (linkedInq?.paymentReceiptUrl ? 'অ্যাডমিশন রসিদ' : undefined),
          status: 'approved'
        }
      ];
    }
    return [];
  };

  // Compute live financial summary
  const summary = useMemo(() => {
    return getFinanceSummary(yearFilter);
  }, [getFinanceSummary, yearFilter, hajiFinanceRecords, officeExpenses]);

  // Ongoing / active package financial report for সার্বিক ব্যালেন্স শিট
  const activePackageReports = useMemo(() => {
    interface PackageReportRow {
      key: string;
      packageName: string;
      year: string;
      seasonText: string;
      type: 'hajj' | 'umrah';
      isRealGroup: boolean;
      maxCapacity?: number;
      pilgrimCount: number;
      totalContract: number;
      totalDeposited: number;
      totalDue: number;
      totalExpense: number;
    }

    const isPrimaryItem = (i: Partial<InquiryItem>) =>
      i.registrationType === 'primary_haji' ||
      i.serviceId === 'primary-haji-registration' ||
      (!!i.registrationRef && i.registrationRef.startsWith('PRIM-'));

    const isHajiOrUmrahItem = (i: Partial<InquiryItem>) =>
      !isPrimaryItem(i) &&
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

    const inquiryById = new Map<string, InquiryItem>();
    const inquiryByUid = new Map<string, InquiryItem>();
    const inquiryByRef = new Map<string, InquiryItem>();
    inquiries.forEach((inq) => {
      if (inq.id) inquiryById.set(inq.id, inq);
      if (inq.hajiUserId) inquiryByUid.set(inq.hajiUserId.trim().toLowerCase(), inq);
      if (inq.registrationRef) inquiryByRef.set(inq.registrationRef.trim().toLowerCase(), inq);
    });

    const matchInquiry = (rec: HajiFinanceRecord): InquiryItem | undefined =>
      (rec.inquiryId ? inquiryById.get(rec.inquiryId) : undefined) ||
      (rec.hajiUserId ? inquiryByUid.get(rec.hajiUserId.trim().toLowerCase()) : undefined) ||
      (rec.registrationRef ? inquiryByRef.get(rec.registrationRef.trim().toLowerCase()) : undefined);

    const groupMetaByName = new Map<string, { maxCapacity?: number }>();
    kafelaGroups.forEach((g) => {
      if (g.name?.trim()) {
        groupMetaByName.set(g.name.trim().toLowerCase(), { maxCapacity: g.maxCapacity });
      }
    });

    const map = new Map<string, PackageReportRow>();
    const coveredInquiryIds = new Set<string>();

    const ensureRow = (
      packageName: string,
      year: string,
      type: 'hajj' | 'umrah',
      isRealGroup: boolean,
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
          seasonText: `${cleanYear} ${cleanName} ${seasonHint || ''}`,
          type,
          isRealGroup,
          maxCapacity: meta?.maxCapacity,
          pilgrimCount: 0,
          totalContract: 0,
          totalDeposited: 0,
          totalDue: 0,
          totalExpense: 0
        };
        map.set(key, row);
      } else if (seasonHint && !row.seasonText.includes(seasonHint)) {
        row.seasonText = `${row.seasonText} ${seasonHint}`;
      }
      return row;
    };

    // 1. Aggregate from finance records
    hajiFinanceRecords.forEach((rec) => {
      const linked = matchInquiry(rec);
      if (linked?.id) coveredInquiryIds.add(linked.id);
      if (rec.inquiryId) coveredInquiryIds.add(rec.inquiryId);

      const type: 'hajj' | 'umrah' = rec.hajiType === 'umrah' ? 'umrah' : 'hajj';
      const groupName = extractItemGroup(linked || rec, inquiries, kafelaGroups);
      const isRealGroup = Boolean(groupName && groupName !== 'সাধারণ / আনঅ্যাসাইন্ড গ্রুপ');
      const displayName = isRealGroup
        ? groupName
        : (rec.packageName || linked?.serviceName || (type === 'umrah' ? 'ওমরাহ্ প্যাকেজ' : 'মূল হজ প্যাকেজ')).trim();
      const year = extractItemYear(rec) || extractItemYear(linked || rec);
      const realExpense = stripUntouchedDefaultExpenses(rec.expenses).reduce(
        (sum, item) => sum + (Number(item.amount) || 0),
        0
      );

      const row = ensureRow(displayName, year, type, isRealGroup, rec.yearSeason);
      row.pilgrimCount += 1;
      row.totalContract += Number(rec.finalTotalAmount || 0);
      row.totalDeposited += Number(rec.totalDeposited || 0);
      row.totalDue += Number(rec.dueAmount || 0);
      row.totalExpense += realExpense;
    });

    // 2. Include Hajj/Umrah registrations not yet in finance ledger
    inquiries.filter(isHajiOrUmrahItem).forEach((inq) => {
      if (coveredInquiryIds.has(inq.id)) return;
      const type = extractItemType(inq);
      const groupName = extractItemGroup(inq, inquiries, kafelaGroups);
      const isRealGroup = Boolean(groupName && groupName !== 'সাধারণ / আনঅ্যাসাইন্ড গ্রুপ');
      const displayName = isRealGroup
        ? groupName
        : (inq.serviceName || (type === 'umrah' ? 'ওমরাহ্ প্যাকেজ' : 'মূল হজ প্যাকেজ')).trim();
      const year = extractItemYear(inq);
      const contract = Number(inq.finalTotalAmount || 0);
      const paid = Number(inq.paidAmount || 0);
      const due = inq.dueAmount !== undefined ? Number(inq.dueAmount || 0) : Math.max(0, contract - paid);

      const row = ensureRow(displayName, year, type, isRealGroup, year);
      row.pilgrimCount += 1;
      row.totalContract += contract;
      row.totalDeposited += paid;
      row.totalDue += due;
    });

    // 3. Include active kafelaGroups with 0 pilgrims yet
    kafelaGroups.forEach((g) => {
      if (!g.name?.trim()) return;
      const lowerName = g.name.trim().toLowerCase();
      if (Array.from(map.values()).some((r) => r.packageName.toLowerCase() === lowerName)) return;
      const inferredYear = normalizeBengaliYear(`${g.name} ${g.departureDate || ''} ${g.departureMonth || ''}`);
      const inferredType: 'hajj' | 'umrah' = g.type === 'umrah' ? 'umrah' : 'hajj';
      ensureRow(g.name, inferredYear, inferredType, true, g.departureMonth || inferredYear);
    });

    return Array.from(map.values()).sort((a, b) => {
      if (b.year !== a.year) return b.year.localeCompare(a.year, 'bn');
      if (b.pilgrimCount !== a.pilgrimCount) return b.pilgrimCount - a.pilgrimCount;
      return a.packageName.localeCompare(b.packageName, 'bn');
    });
  }, [hajiFinanceRecords, inquiries, kafelaGroups]);

  const availableReportYears = useMemo(
    () => Array.from(new Set(activePackageReports.map((r) => r.year))).sort((a, b) => b.localeCompare(a, 'bn')),
    [activePackageReports]
  );

  const filteredPackageReports = useMemo(() => {
    return activePackageReports.filter((r) => {
      if (yearFilter !== 'all') {
        const matchesTop =
          r.year.includes(yearFilter) ||
          r.seasonText.includes(yearFilter) ||
          (yearFilter === '২০২৬' && /2026|২০২৬/i.test(r.seasonText));
        if (!matchesTop) return false;
      }
      if (reportYearFilter !== 'all' && r.year !== reportYearFilter) return false;
      if (reportTypeFilter !== 'all' && r.type !== reportTypeFilter) return false;
      return true;
    });
  }, [activePackageReports, yearFilter, reportYearFilter, reportTypeFilter]);

  const filteredReportTotals = useMemo(
    () =>
      filteredPackageReports.reduce(
        (acc, r) => ({
          pilgrims: acc.pilgrims + r.pilgrimCount,
          contract: acc.contract + r.totalContract,
          deposited: acc.deposited + r.totalDeposited,
          due: acc.due + r.totalDue,
          expense: acc.expense + r.totalExpense
        }),
        { pilgrims: 0, contract: 0, deposited: 0, due: 0, expense: 0 }
      ),
    [filteredPackageReports]
  );

  const findLinkedInquiry = (rec: HajiFinanceRecord): InquiryItem | undefined => {
    return inquiries.find(
      (inq) =>
        (rec.inquiryId && inq.id === rec.inquiryId) ||
        (rec.hajiUserId && inq.hajiUserId && inq.hajiUserId.trim().toLowerCase() === rec.hajiUserId.trim().toLowerCase()) ||
        (rec.registrationRef && inq.registrationRef && inq.registrationRef.trim().toLowerCase() === rec.registrationRef.trim().toLowerCase())
    );
  };

  // Smart global search (exact ID -> only that Haji; Name -> all matching Hajis)
  const financeSearchData = useMemo(() => {
    const basePool =
      activeTab === 'hajj'
        ? hajiFinanceRecords.filter((r) => r.hajiType === 'hajj')
        : activeTab === 'umrah'
        ? hajiFinanceRecords.filter((r) => r.hajiType === 'umrah')
        : hajiFinanceRecords;
    return smartFilterHajis(basePool, searchTerm, (rec) => {
      const linked = findLinkedInquiry(rec);
      return {
        nameBn: rec.hajiNameBn || linked?.nameBn,
        nameEn: linked?.nameEn,
        name: rec.hajiName,
        hajiUserId: rec.hajiUserId,
        registrationRef: rec.registrationRef,
        passportNo: rec.passportNo,
        nidNo: rec.nidNo,
        phone: rec.phone
      };
    });
  }, [hajiFinanceRecords, inquiries, activeTab, searchTerm]);

  // Filtered lists
  const filteredHajjRecords = useMemo(() => {
    const byTypeAndYear = hajiFinanceRecords.filter((rec) => {
      if (rec.hajiType !== 'hajj') return false;
      if (yearFilter !== 'all' && !rec.yearSeason.includes(yearFilter) && !(yearFilter === '২০২৬' && /2026|২০২৬/i.test(rec.yearSeason))) return false;
      return true;
    });
    if (!searchTerm.trim()) return byTypeAndYear;
    return smartFilterHajis(byTypeAndYear, searchTerm, (rec) => {
      const linked = findLinkedInquiry(rec);
      return {
        nameBn: rec.hajiNameBn || linked?.nameBn,
        nameEn: linked?.nameEn,
        name: rec.hajiName,
        hajiUserId: rec.hajiUserId,
        registrationRef: rec.registrationRef,
        passportNo: rec.passportNo,
        nidNo: rec.nidNo,
        phone: rec.phone
      };
    }).results;
  }, [hajiFinanceRecords, inquiries, yearFilter, searchTerm]);

  const filteredUmrahRecords = useMemo(() => {
    const byTypeAndYear = hajiFinanceRecords.filter((rec) => {
      if (rec.hajiType !== 'umrah') return false;
      if (yearFilter !== 'all' && !rec.yearSeason.includes(yearFilter) && !(yearFilter === '২০২৬' && /2026|২০২৬/i.test(rec.yearSeason))) return false;
      return true;
    });
    if (!searchTerm.trim()) return byTypeAndYear;
    return smartFilterHajis(byTypeAndYear, searchTerm, (rec) => {
      const linked = findLinkedInquiry(rec);
      return {
        nameBn: rec.hajiNameBn || linked?.nameBn,
        nameEn: linked?.nameEn,
        name: rec.hajiName,
        hajiUserId: rec.hajiUserId,
        registrationRef: rec.registrationRef,
        passportNo: rec.passportNo,
        nidNo: rec.nidNo,
        phone: rec.phone
      };
    }).results;
  }, [hajiFinanceRecords, inquiries, yearFilter, searchTerm]);

  // Active type for current ledger tab
  const currentLedgerType: 'hajj' | 'umrah' = activeTab === 'hajj' ? 'hajj' : 'umrah';

  // Available Registration Years for active ledger tab (Level 2)
  const availableFinYears = useMemo(() => {
    if (activeTab !== 'hajj' && activeTab !== 'umrah') return [];
    const list = hajiFinanceRecords.filter((rec) => rec.hajiType === currentLedgerType);
    const yearMap = new Map<string, { count: number; totalContract: number; totalDeposited: number; totalDue: number }>();

    list.forEach((rec) => {
      const yr = extractItemYear(rec);
      const curr = yearMap.get(yr) || { count: 0, totalContract: 0, totalDeposited: 0, totalDue: 0 };
      yearMap.set(yr, {
        count: curr.count + 1,
        totalContract: curr.totalContract + (Number(rec.finalTotalAmount) || 0),
        totalDeposited: curr.totalDeposited + (Number(rec.totalDeposited) || 0),
        totalDue: curr.totalDue + (Number(rec.dueAmount) || 0)
      });
    });

    if (!yearMap.has('২০২৬')) {
      yearMap.set('২০২৬', { count: 0, totalContract: 0, totalDeposited: 0, totalDue: 0 });
    }

    return Array.from(yearMap.entries()).map(([year, data]) => ({
      year,
      ...data
    }));
  }, [hajiFinanceRecords, activeTab, currentLedgerType]);

  // Available Groups for chosen activeTab & finDrillYear (Level 3)
  const availableFinGroups = useMemo(() => {
    if ((activeTab !== 'hajj' && activeTab !== 'umrah') || !finDrillYear) return [];
    const list = hajiFinanceRecords.filter((rec) => {
      if (rec.hajiType !== currentLedgerType) return false;
      const yr = extractItemYear(rec);
      return yr === finDrillYear;
    });

    const groupMap = new Map<string, HajiFinanceRecord[]>();
    list.forEach((rec) => {
      const grp = extractItemGroup(rec, inquiries, kafelaGroups);
      if (!groupMap.has(grp)) groupMap.set(grp, []);
      groupMap.get(grp)!.push(rec);
    });

    // Include configured kafela groups
    kafelaGroups.forEach((g) => {
      if (!groupMap.has(g.name)) {
        groupMap.set(g.name, []);
      }
    });

    return Array.from(groupMap.entries()).map(([groupName, records]) => {
      const matchingKafelaGroup = kafelaGroups.find((g) => g.name.toLowerCase() === groupName.toLowerCase());
      const totalContract = records.reduce((sum, r) => sum + (Number(r.finalTotalAmount) || 0), 0);
      const totalDeposited = records.reduce((sum, r) => sum + (Number(r.totalDeposited) || 0), 0);
      const totalDue = Math.max(0, totalContract - totalDeposited);

      return {
        groupName,
        records,
        count: records.length,
        totalContract,
        totalDeposited,
        totalDue,
        leader: matchingKafelaGroup?.leader || 'প্রধান মোয়াল্লেম / কাফেলা পরিচালক',
        maxCapacity: matchingKafelaGroup?.maxCapacity || 50,
        departureDate: matchingKafelaGroup?.departureDate || (currentLedgerType === 'umrah' ? 'ডিসেম্বর ২০২৬' : 'জিলহজ ১৪৪৭ হি.')
      };
    }).sort((a, b) => b.count - a.count);
  }, [hajiFinanceRecords, activeTab, currentLedgerType, finDrillYear, inquiries, kafelaGroups]);

  // Current selected group summary (Level 4)
  const currentFinGroupSummary = useMemo(() => {
    if (!finDrillGroup) return null;
    const targetGroup = availableFinGroups.find((g) => g.groupName === finDrillGroup);
    if (!targetGroup) return null;
    return targetGroup;
  }, [availableFinGroups, finDrillGroup]);

  // Filtered records to display for the ledger
  const displayedLedgerRecords = useMemo(() => {
    const baseList = activeTab === 'hajj' ? filteredHajjRecords : filteredUmrahRecords;
    if (finViewMode === 'flat') {
      return baseList;
    }
    if (finDrillYear && finDrillGroup) {
      return baseList.filter((rec) => {
        const yr = extractItemYear(rec);
        const grp = extractItemGroup(rec, inquiries, kafelaGroups);
        return yr === finDrillYear && grp === finDrillGroup;
      });
    }
    return baseList;
  }, [activeTab, filteredHajjRecords, filteredUmrahRecords, finViewMode, finDrillYear, finDrillGroup, inquiries, kafelaGroups]);

  const getPilgrimExpenseAmount = (record: HajiFinanceRecord): number => {
    const expenseItems = Array.isArray(record.expenses) ? record.expenses : [];
    return expenseItems.reduce((sum, item) => sum + (Number(item.amount) || 0), 0);
  };

  const matchesYearFilter = (season?: string): boolean => {
    if (yearFilter === 'all') return true;
    const val = season || '';
    return val.includes(yearFilter) || (yearFilter === '২০২৬' && /2026|২০২৬/i.test(val));
  };

  const getOfficeCategoryLabel = (category: string): string => {
    switch (category) {
      case 'rent': return 'অফিস ভাড়া';
      case 'salary': return 'স্টাফ বেতন';
      case 'utility': return 'ইউটিলিটি ও বিল';
      case 'marketing': return 'বিজ্ঞাপন ও প্রচার';
      case 'stationery': return 'আপ্যায়ন ও স্টেশনারি';
      case 'legal_license': return 'লাইসেন্স ও সরকারি ফি';
      case 'consultancy_fee': return 'কনসালটেন্সি ফি';
      case 'service_charge': return 'সার্ভিস চার্জ';
      case 'commission': return 'কমিশন ও ইনসেন্টিভ';
      case 'donation_sponsor': return 'অনুদান ও স্পন্সর';
      default: return 'অন্যান্য খাত';
    }
  };

  const pilgrimRecordsWithAnyExpense = useMemo(() => {
    return hajiFinanceRecords.filter((rec) => {
      if (!matchesYearFilter(rec.yearSeason)) return false;
      return getPilgrimExpenseAmount(rec) > 0 || (Array.isArray(rec.expenses) && rec.expenses.length > 0);
    });
  }, [hajiFinanceRecords, yearFilter]);

  const pilgrimExpensesHajjCount = useMemo(
    () => pilgrimRecordsWithAnyExpense.filter((r) => r.hajiType === 'hajj').length,
    [pilgrimRecordsWithAnyExpense]
  );

  const pilgrimExpensesUmrahCount = useMemo(
    () => pilgrimRecordsWithAnyExpense.filter((r) => r.hajiType === 'umrah').length,
    [pilgrimRecordsWithAnyExpense]
  );

  const filteredPilgrimExpenseRecords = useMemo(() => {
    return pilgrimRecordsWithAnyExpense.filter((rec) => {
      if (pilgrimExpenseType !== null && rec.hajiType !== pilgrimExpenseType) return false;
      if (searchTerm.trim()) {
        const q = searchTerm.toLowerCase();
        return (
          rec.hajiName.toLowerCase().includes(q) ||
          (rec.hajiNameBn || '').toLowerCase().includes(q) ||
          (rec.phone || '').includes(q) ||
          (rec.registrationRef || '').toLowerCase().includes(q) ||
          (rec.hajiUserId || '').toLowerCase().includes(q) ||
          (rec.passportNo || '').toLowerCase().includes(q) ||
          (rec.nidNo || '').includes(q)
        );
      }
      return true;
    });
  }, [pilgrimRecordsWithAnyExpense, pilgrimExpenseType, searchTerm]);

  const manualExpenseCandidates = useMemo(() => {
    return hajiFinanceRecords.filter((record) => {
      if (pilgrimExpenseType !== null && record.hajiType !== pilgrimExpenseType) return false;
      return matchesYearFilter(record.yearSeason);
    });
  }, [hajiFinanceRecords, pilgrimExpenseType, yearFilter]);

  const pilgrimExpenseTotal = useMemo(
    () => filteredPilgrimExpenseRecords.reduce((sum, record) => sum + getPilgrimExpenseAmount(record), 0),
    [filteredPilgrimExpenseRecords]
  );

  const pilgrimExpenseCategorySummary = useMemo(() => {
    const totals = new Map<string, { name: string; amount: number; entries: number }>();
    filteredPilgrimExpenseRecords.forEach((record) => {
      (Array.isArray(record.expenses) ? record.expenses : []).forEach((item) => {
        const amount = Number(item.amount) || 0;
        if (amount <= 0) return;
        const name = getPilgrimExpenseCategoryLabel(item);
        const current = totals.get(name) || { name, amount: 0, entries: 0 };
        totals.set(name, { name, amount: current.amount + amount, entries: current.entries + 1 });
      });
    });
    return Array.from(totals.values()).sort((a, b) => b.amount - a.amount);
  }, [filteredPilgrimExpenseRecords]);

  const topPilgrimExpenseRecords = useMemo(() =>
    filteredPilgrimExpenseRecords
      .map((record) => ({ record, amount: getPilgrimExpenseAmount(record) }))
      .filter((item) => item.amount > 0)
      .sort((a, b) => b.amount - a.amount)
      .slice(0, 5),
  [filteredPilgrimExpenseRecords]);

  const filteredPilgrimOfficeOverheads = useMemo(() => {
    return officeExpenses.filter((expense) => {
      if (expense.entryType === 'income') return false;
      if (pilgrimExpenseType === 'hajj' && expense.expenseType !== 'hajj_overhead') return false;
      if (pilgrimExpenseType === 'umrah' && expense.expenseType !== 'umrah_overhead') return false;
      if (pilgrimExpenseType === null && expense.expenseType === 'general') return false;
      if (expense.yearSeason && !matchesYearFilter(expense.yearSeason)) return false;
      return true;
    });
  }, [officeExpenses, pilgrimExpenseType, yearFilter]);

  const pilgrimOfficeOverheadTotal = useMemo(
    () => filteredPilgrimOfficeOverheads.reduce((sum, expense) => sum + (Number(expense.amount) || 0), 0),
    [filteredPilgrimOfficeOverheads]
  );

  const otherIncomeRecordsAll = useMemo(
    () => officeExpenses.filter((exp) => exp.entryType === 'income' && (!exp.yearSeason || matchesYearFilter(exp.yearSeason))),
    [officeExpenses, yearFilter]
  );

  const otherExpenseRecordsAll = useMemo(
    () => officeExpenses.filter((exp) => exp.entryType !== 'income' && (!exp.yearSeason || matchesYearFilter(exp.yearSeason))),
    [officeExpenses, yearFilter]
  );

  const activeOtherEntryType: 'income' | 'expense' | null =
    activeTab === 'other-income' ? 'income' : activeTab === 'other-expense' ? 'expense' : null;

  const filteredOfficeExpenses = useMemo(() => {
    const base = activeOtherEntryType === 'income'
      ? otherIncomeRecordsAll
      : activeOtherEntryType === 'expense'
      ? otherExpenseRecordsAll
      : officeExpenses.filter((exp) => !exp.yearSeason || matchesYearFilter(exp.yearSeason));
    return base.filter((exp) => {
      if (!activeOtherEntryType && officeFilterType === 'income' && exp.entryType !== 'income') return false;
      if (!activeOtherEntryType && officeFilterType === 'expense' && exp.entryType === 'income') return false;
      if (officeFilterDate && (exp.date || '').slice(0, 10) !== officeFilterDate) return false;
      if (searchTerm.trim()) {
        const q = searchTerm.toLowerCase();
        return (
          exp.title.toLowerCase().includes(q) ||
          getOfficeCategoryLabel(exp.category).toLowerCase().includes(q) ||
          (exp.voucherNo || '').toLowerCase().includes(q) ||
          (exp.paidBy || '').toLowerCase().includes(q) ||
          (exp.note || '').toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [activeOtherEntryType, otherIncomeRecordsAll, otherExpenseRecordsAll, officeExpenses, officeFilterType, officeFilterDate, searchTerm, yearFilter]);

  // Registered Hajj/Umrah inquiries that are NOT currently present in the finance ledger
  const unimportedInquiries = useMemo(() => {
    const existingInqIds = new Set(
      hajiFinanceRecords.filter((r) => r.inquiryId).map((r) => r.inquiryId)
    );
    const existingRefs = new Set(
      hajiFinanceRecords.filter((r) => r.registrationRef).map((r) => r.registrationRef)
    );
    return inquiries.filter((inq) => {
      const isPilgrimReg =
        inq.registrationType === 'haji' ||
        inq.registrationType === 'umrah' ||
        inq.serviceId === 'haji-full-registration' ||
        inq.serviceId === 'hajj-umrah' ||
        /ওমরা|উমরা|umra|omra|হজ/i.test(`${inq.serviceName || ''} ${inq.serviceId || ''}`) ||
        !!inq.hajiUserId ||
        (!!inq.registrationRef && (inq.registrationRef.startsWith('HAJI-') || inq.registrationRef.startsWith('UMD') || inq.registrationRef.startsWith('MUT-')));
      if (!isPilgrimReg) return false;
      if (existingInqIds.has(inq.id)) return false;
      if (inq.registrationRef && existingRefs.has(inq.registrationRef)) return false;
      return true;
    });
  }, [inquiries, hajiFinanceRecords]);

  const unimportedForActiveLedger = useMemo(() => {
    if (activeTab !== 'hajj' && activeTab !== 'umrah') return [];
    return unimportedInquiries.filter((inq) => extractItemType(inq) === activeTab);
  }, [unimportedInquiries, activeTab]);

  // All pending payments submitted by Hajis (or employees) awaiting Admin verification & Money Receipt check
  const allPendingPilgrimPayments = useMemo(() => {
    const items: { record: HajiFinanceRecord; payment: PaymentRecord }[] = [];
    hajiFinanceRecords.forEach((record) => {
      (record.payments || []).forEach((payment) => {
        if (payment.status === 'pending') {
          items.push({ record, payment });
        }
      });
    });
    return items.sort((a, b) =>
      (b.payment.submittedAt || b.payment.date || '').localeCompare(a.payment.submittedAt || a.payment.date || '')
    );
  }, [hajiFinanceRecords]);

  const hajjPendingPaymentsCount = useMemo(
    () => allPendingPilgrimPayments.filter(({ record }) => record.hajiType === 'hajj').length,
    [allPendingPilgrimPayments]
  );

  const umrahPendingPaymentsCount = useMemo(
    () => allPendingPilgrimPayments.filter(({ record }) => record.hajiType === 'umrah').length,
    [allPendingPilgrimPayments]
  );

  const visiblePendingPilgrimPayments = useMemo(() => {
    if (activeTab === 'hajj') return allPendingPilgrimPayments.filter(({ record }) => record.hajiType === 'hajj');
    if (activeTab === 'umrah') return allPendingPilgrimPayments.filter(({ record }) => record.hajiType === 'umrah');
    return allPendingPilgrimPayments;
  }, [allPendingPilgrimPayments, activeTab]);


  // Format currency in Bengali BDT
  const formatBDT = (amount: number): string => {
    return `৳${Math.round(amount).toLocaleString('en-IN')}`;
  };

  const escapeHtmlForPdf = (value: unknown) =>
    String(value ?? '').replace(/[&<>"']/g, (char) => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    }[char] || char));

  const isSafeImageReceiptUrl = (url?: string): boolean =>
    Boolean(url && /^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(url));

  const printHtmlInA4Iframe = (htmlContent: string) => {
    setIsGeneratingExpensePdf(true);
    try {
      const iframe = document.createElement('iframe');
      iframe.style.position = 'fixed';
      iframe.style.right = '0';
      iframe.style.bottom = '0';
      iframe.style.width = '0';
      iframe.style.height = '0';
      iframe.style.border = '0';
      iframe.setAttribute('aria-hidden', 'true');
      document.body.appendChild(iframe);

      const cleanup = () => {
        try {
          if (iframe.parentNode) iframe.parentNode.removeChild(iframe);
        } catch {}
        setIsGeneratingExpensePdf(false);
      };

      const frameDoc = iframe.contentDocument || iframe.contentWindow?.document;
      if (!frameDoc || !iframe.contentWindow) {
        cleanup();
        window.print();
        return;
      }

      frameDoc.open();
      frameDoc.write(htmlContent);
      frameDoc.close();

      let cleaned = false;
      let printed = false;
      const safeCleanup = () => {
        if (cleaned) return;
        cleaned = true;
        cleanup();
      };

      const triggerPrint = () => {
        if (printed) return;
        printed = true;
        try {
          iframe.contentWindow?.focus();
          iframe.contentWindow?.print();
        } catch {
          window.print();
        }
        window.setTimeout(safeCleanup, 2000);
      };

      iframe.onload = triggerPrint;
      window.setTimeout(triggerPrint, 400);
      window.setTimeout(safeCleanup, 6500);
    } catch {
      setIsGeneratingExpensePdf(false);
      window.print();
    }
  };

  const buildA4HeaderHtml = (reportTitle: string, subtitle: string) => `
    <div class="header">
      <div>
        <h1>${escapeHtmlForPdf(printSlipSiteName)}</h1>
        <p class="addr">${escapeHtmlForPdf(printSlipAddress)} · ${escapeHtmlForPdf(printSlipPhone)}</p>
      </div>
      <div class="badge">${escapeHtmlForPdf(reportTitle)}</div>
    </div>
    <p class="meta">${escapeHtmlForPdf(subtitle)} · প্রিন্ট তারিখ: ${escapeHtmlForPdf(new Date().toLocaleDateString('bn-BD'))}</p>
  `;

  const A4_BASE_CSS = `
    @page { size: A4 portrait; margin: 12mm; }
    * { box-sizing: border-box; }
    body { font-family: Arial, 'Noto Sans Bengali', sans-serif; color: #171717; margin: 0; padding: 8px; font-size: 12px; }
    .header { display: flex; justify-content: space-between; align-items: flex-start; gap: 16px; border-bottom: 2px solid #0B3D2E; padding-bottom: 10px; margin-bottom: 8px; }
    h1 { font-size: 20px; margin: 0; color: #0B3D2E; }
    h2 { font-size: 14px; margin: 12px 0 4px; color: #0B3D2E; }
    .addr { font-size: 11px; color: #555; margin: 4px 0 0; }
    .badge { background: #0B3D2E; color: #C9A24B; padding: 6px 12px; border-radius: 6px; font-weight: bold; font-size: 12px; white-space: nowrap; }
    .meta { font-size: 11px; color: #555; margin: 0 0 14px; }
    .summary { padding: 10px 14px; background: #f8f1e6; border: 1px solid #C9A24B; border-radius: 6px; margin: 10px 0 16px; font-weight: bold; display: flex; justify-content: space-between; }
    table { width: 100%; border-collapse: collapse; margin: 6px 0 16px; }
    th, td { border: 1px solid #ccc; padding: 6px 8px; text-align: left; vertical-align: top; }
    th { background: #f2f4f2; color: #0B3D2E; font-size: 11px; }
    .amount { text-align: right; white-space: nowrap; font-weight: bold; }
    .total { font-weight: bold; background: #f7f7f5; }
    small { display: block; color: #666; font-size: 10px; margin-top: 2px; }
    .pilgrim { break-inside: avoid; margin-bottom: 16px; padding-bottom: 8px; border-bottom: 1px dashed #ccc; }
    .info-grid { display: grid; grid-template-columns: repeat(2, 1fr); gap: 8px; background: #fafaf9; border: 1px solid #e5e5e5; border-radius: 6px; padding: 10px 12px; margin-bottom: 14px; }
    .info-label { font-size: 10px; color: #666; display: block; }
    .info-value { font-size: 12px; font-weight: bold; color: #111; }
    .voucher-img { max-width: 100%; max-height: 360px; object-fit: contain; border: 1px solid #ddd; border-radius: 6px; margin-top: 8px; }
    .signs { display: flex; justify-content: space-between; margin-top: 40px; padding-top: 8px; }
    .sign-box { width: 180px; border-top: 1px solid #444; text-align: center; padding-top: 6px; font-size: 11px; }
  `;

  const handleExportPilgrimExpensesCsv = () => {
    const typeLabel = pilgrimExpenseType === 'hajj' ? 'মূল হজ' : pilgrimExpenseType === 'umrah' ? 'ওমরাহ্ হজ' : 'সকল (হজ ও ওমরাহ্)';
    const rows: string[][] = [
      ['বিভাগ', 'ধরন', 'হাজীর নাম', 'রেজিস্ট্রেশন নম্বর', 'সেশন', 'খরচের ক্যাটাগরি', 'খরচের বিবরণ', 'নোট', 'ভাউচার নং', 'মানি রিসিট ফাইল', 'তারিখ', 'পরিমাণ (BDT)']
    ];
    filteredPilgrimExpenseRecords.forEach((record) => {
      const expenses = Array.isArray(record.expenses) ? record.expenses : [];
      const hType = record.hajiType === 'hajj' ? 'মূল হজ' : 'ওমরাহ্';
      if (expenses.length === 0) {
        rows.push(['হাজী বাবদ খরচ', hType, getPilgrimEnglishName(record), getUnifiedHajiId(record), record.yearSeason, 'বিস্তারিত নেই', 'সংরক্ষিত মোট খরচ', '', '', '', '', String(getPilgrimExpenseAmount(record))]);
      } else {
        expenses.forEach((item) => rows.push([
          'হাজী বাবদ খরচ', hType, getPilgrimEnglishName(record), getUnifiedHajiId(record),
          record.yearSeason, getPilgrimExpenseCategoryLabel(item),
          item.title === getPilgrimExpenseCategoryLabel(item) ? '' : item.title,
          item.note || '', item.voucherNo || '', item.receiptFileName || '', item.date || '', String(Number(item.amount) || 0)
        ]));
      }
    });
    rows.push(['', '', '', '', '', '', '', '', '', '', 'হাজী বাবদ মোট', String(pilgrimExpenseTotal)]);
    const csv = [
      ['হজ ও ওমরাহ্ হাজী বাবদ খরচ', typeLabel, 'সেশন', yearFilter === 'all' ? 'সকল সেশন' : yearFilter],
      ...rows
    ].map((row) => row.map((cell) => {
      const value = String(cell ?? '');
      const safeValue = /^[\s]*[=+@-]/.test(value) ? `'${value}` : value;
      return `"${safeValue.replace(/"/g, '""')}"`;
    }).join(',')).join('\r\n');
    const blob = new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `haji-expenses-${pilgrimExpenseType || 'all'}-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const handlePrintSinglePilgrimExpenseA4 = (record: HajiFinanceRecord) => {
    const expenses = Array.isArray(record.expenses) ? record.expenses : [];
    const total = getPilgrimExpenseAmount(record);
    const hType = record.hajiType === 'hajj' ? 'মূল হজ' : 'ওমরাহ্ হজ';
    const detailRows = expenses.length
      ? expenses.map((item, idx) => `
          <tr>
            <td>${idx + 1}</td>
            <td>${escapeHtmlForPdf(item.date || '-')}</td>
            <td>${escapeHtmlForPdf(getPilgrimExpenseCategoryLabel(item))}</td>
            <td>${escapeHtmlForPdf(item.title || '-')}${item.note ? `<small>${escapeHtmlForPdf(item.note)}</small>` : ''}</td>
            <td>${escapeHtmlForPdf(item.voucherNo || '-')}</td>
            <td class="amount">৳${Math.round(Number(item.amount) || 0).toLocaleString('en-IN')}</td>
          </tr>
        `).join('')
      : `<tr><td colspan="5">বিস্তারিত খাত সংরক্ষিত নেই</td><td class="amount">৳${Math.round(total).toLocaleString('en-IN')}</td></tr>`;

    const htmlContent = `<!doctype html><html lang="bn"><head><meta charset="utf-8"><title>${escapeHtmlForPdf(getPilgrimEnglishName(record))} - হাজী বাবদ খরচ</title><style>${A4_BASE_CSS}</style></head><body>
      ${buildA4HeaderHtml('হাজী বাবদ খরচ (A4)', `${hType} · সেশন: ${record.yearSeason}`)}
      <div class="info-grid">
        <div><span class="info-label">হাজীর নাম</span><span class="info-value">${escapeHtmlForPdf(record.hajiNameBn || record.hajiName)} (${escapeHtmlForPdf(getPilgrimEnglishName(record))})</span></div>
        <div><span class="info-label">আইডি / রেফারেন্স</span><span class="info-value">${escapeHtmlForPdf(getUnifiedHajiId(record))}</span></div>
        <div><span class="info-label">মোবাইল</span><span class="info-value">${escapeHtmlForPdf(record.phone || '-')}</span></div>
        <div><span class="info-label">সেশন / ধরন</span><span class="info-value">${escapeHtmlForPdf(hType)} · ${escapeHtmlForPdf(record.yearSeason)}</span></div>
      </div>
      <table>
        <thead><tr><th>#</th><th>তারিখ</th><th>ক্যাটাগরি</th><th>বিবরণ ও নোট</th><th>ভাউচার নং</th><th class="amount">পরিমাণ (৳)</th></tr></thead>
        <tbody>${detailRows}<tr class="total"><td colspan="5">সর্বমোট হাজী বাবদ খরচ</td><td class="amount">৳${Math.round(total).toLocaleString('en-IN')}</td></tr></tbody>
      </table>
      <div class="signs"><div class="sign-box">প্রস্তুতকারী / হিসাবরক্ষক</div><div class="sign-box">কর্তৃপক্ষের স্বাক্ষর</div></div>
    </body></html>`;
    printHtmlInA4Iframe(htmlContent);
  };

  const handleExportPilgrimExpensesPdf = () => {
    const typeLabel = pilgrimExpenseType === 'hajj' ? 'মূল হজের খরচ' : pilgrimExpenseType === 'umrah' ? 'ওমরাহ্ হজের খরচ' : 'সকল হাজী বাবদ খরচ (হজ ও ওমরাহ্)';
    const money = (amount: number) => `৳${Math.round(amount || 0).toLocaleString('en-IN')}`;
    const pilgrimRows = filteredPilgrimExpenseRecords.map((record) => {
      const expenses = Array.isArray(record.expenses) ? record.expenses : [];
      const hType = record.hajiType === 'hajj' ? 'মূল হজ' : 'ওমরাহ্';
      const detailRows = expenses.length
        ? expenses.map((item) => `<tr><td>${escapeHtmlForPdf(item.date || '-')}</td><td>${escapeHtmlForPdf(getPilgrimExpenseCategoryLabel(item))}</td><td>${escapeHtmlForPdf(item.title === getPilgrimExpenseCategoryLabel(item) ? '' : item.title)}${item.note ? `<small>${escapeHtmlForPdf(item.note)}</small>` : ''}</td><td>${escapeHtmlForPdf(item.voucherNo || '-')}</td><td class="amount">${money(Number(item.amount) || 0)}</td></tr>`).join('')
        : `<tr><td colspan="4">বিস্তারিত খাত নেই</td><td class="amount">${money(getPilgrimExpenseAmount(record))}</td></tr>`;
      return `<section class="pilgrim"><h2>${escapeHtmlForPdf(record.hajiNameBn || record.hajiName)} (${escapeHtmlForPdf(getPilgrimEnglishName(record))}) — ${hType}</h2><p class="meta">আইডি: ${escapeHtmlForPdf(getUnifiedHajiId(record))} · ${escapeHtmlForPdf(record.yearSeason)}</p><table><thead><tr><th>তারিখ</th><th>ক্যাটাগরি</th><th>বিবরণ</th><th>ভাউচার নং</th><th class="amount">পরিমাণ</th></tr></thead><tbody>${detailRows}<tr class="total"><td colspan="4">হাজী বাবদ মোট</td><td class="amount">${money(getPilgrimExpenseAmount(record))}</td></tr></tbody></table></section>`;
    }).join('');
    const htmlContent = `<!doctype html><html lang="bn"><head><meta charset="utf-8"><title>${escapeHtmlForPdf(typeLabel)}</title><style>${A4_BASE_CSS}</style></head><body>
      ${buildA4HeaderHtml('দলীয় হাজী বাবদ খরচ (A4)', `${typeLabel} · সেশন: ${yearFilter === 'all' ? 'সকল সেশন' : yearFilter}`)}
      <div class="summary"><span>মোট হাজী: ${filteredPilgrimExpenseRecords.length} জন</span><span>সর্বমোট খরচ: ${money(pilgrimExpenseTotal)}</span></div>
      ${pilgrimRows || '<p>এই ফিল্টারে কোনো হাজীর খরচ পাওয়া যায়নি।</p>'}
      <div class="signs"><div class="sign-box">প্রস্তুতকারী / হিসাবরক্ষক</div><div class="sign-box">কর্তৃপক্ষের স্বাক্ষর</div></div>
    </body></html>`;
    printHtmlInA4Iframe(htmlContent);
  };

  const handlePrintSingleOfficeEntryA4 = (entry: OfficeExpense) => {
    const isInc = entry.entryType === 'income';
    const titleLabel = isInc ? 'অন্যান্য আয় ভাউচার (A4)' : 'অন্যান্য ব্যয় ভাউচার (A4)';
    const money = `৳${Math.round(Number(entry.amount) || 0).toLocaleString('en-IN')}`;
    const voucherImgBlock = isSafeImageReceiptUrl(entry.receiptDataUrl)
      ? `<div style="margin-top:16px;"><h2>সংযুক্ত ভাউচার / রসিদ</h2><img class="voucher-img" src="${entry.receiptDataUrl}" alt="voucher" /></div>`
      : entry.receiptFileName
      ? `<div style="margin-top:12px;"><small>সংযুক্ত ফাইল: ${escapeHtmlForPdf(entry.receiptFileName)}</small></div>`
      : '';
    const htmlContent = `<!doctype html><html lang="bn"><head><meta charset="utf-8"><title>${escapeHtmlForPdf(entry.title)} - ${escapeHtmlForPdf(titleLabel)}</title><style>${A4_BASE_CSS}</style></head><body>
      ${buildA4HeaderHtml(titleLabel, `ভাউচার নং: ${entry.voucherNo || '-'}`)}
      <div class="info-grid">
        <div><span class="info-label">তারিখ</span><span class="info-value">${escapeHtmlForPdf(entry.date || '-')}</span></div>
        <div><span class="info-label">ক্যাটাগরি</span><span class="info-value">${escapeHtmlForPdf(getOfficeCategoryLabel(entry.category))}</span></div>
        <div><span class="info-label">${isInc ? 'গ্রহীতা / কর্মকর্তা' : 'পরিশোধকারী'}</span><span class="info-value">${escapeHtmlForPdf(entry.paidBy || '-')}</span></div>
        <div><span class="info-label">ভাউচার নং</span><span class="info-value">${escapeHtmlForPdf(entry.voucherNo || '-')}</span></div>
      </div>
      <table>
        <thead><tr><th>বিবরণ / খাত</th><th>বিস্তারিত নোট</th><th class="amount">পরিমাণ (৳)</th></tr></thead>
        <tbody>
          <tr><td>${escapeHtmlForPdf(entry.title)}</td><td>${escapeHtmlForPdf(entry.note || '-')}</td><td class="amount">${money}</td></tr>
          <tr class="total"><td colspan="2">সর্বমোট ${isInc ? 'আয়' : 'ব্যয়'}</td><td class="amount">${money}</td></tr>
        </tbody>
      </table>
      ${voucherImgBlock}
      <div class="signs"><div class="sign-box">প্রস্তুতকারী</div><div class="sign-box">অনুমোদনকারী</div></div>
    </body></html>`;
    printHtmlInA4Iframe(htmlContent);
  };

  const handlePrintBulkOfficeEntriesA4 = (entryType: 'income' | 'expense', entries: OfficeExpense[]) => {
    const isInc = entryType === 'income';
    const titleLabel = isInc ? 'অন্যান্য আয়ের তালিকা (A4)' : 'অন্যান্য ব্যয়ের তালিকা (A4)';
    const total = entries.reduce((sum, e) => sum + (Number(e.amount) || 0), 0);
    const money = (amount: number) => `৳${Math.round(amount || 0).toLocaleString('en-IN')}`;
    const rowsHtml = entries.length
      ? entries.map((e, i) => `
          <tr>
            <td>${i + 1}</td>
            <td>${escapeHtmlForPdf(e.date || '-')}</td>
            <td>${escapeHtmlForPdf(e.title)}${e.note ? `<small>${escapeHtmlForPdf(e.note)}</small>` : ''}</td>
            <td>${escapeHtmlForPdf(getOfficeCategoryLabel(e.category))}</td>
            <td>${escapeHtmlForPdf(e.voucherNo || '-')}</td>
            <td>${escapeHtmlForPdf(e.paidBy || '-')}</td>
            <td class="amount">${money(Number(e.amount) || 0)}</td>
          </tr>
        `).join('')
      : `<tr><td colspan="7">কোনো এন্ট্রি পাওয়া যায়নি।</td></tr>`;
    const htmlContent = `<!doctype html><html lang="bn"><head><meta charset="utf-8"><title>${escapeHtmlForPdf(titleLabel)}</title><style>${A4_BASE_CSS}</style></head><body>
      ${buildA4HeaderHtml(titleLabel, `সেশন: ${yearFilter === 'all' ? 'সকল সেশন' : yearFilter}${officeFilterDate ? ` · তারিখ: ${officeFilterDate}` : ''}`)}
      <div class="summary"><span>মোট এন্ট্রি: ${entries.length} টি</span><span>সর্বমোট ${isInc ? 'আয়' : 'ব্যয়'}: ${money(total)}</span></div>
      <table>
        <thead><tr><th>#</th><th>তারিখ</th><th>খাত / বিবরণ</th><th>ক্যাটাগরি</th><th>ভাউচার</th><th>${isInc ? 'গ্রহীতা' : 'পরিশোধকারী'}</th><th class="amount">পরিমাণ (৳)</th></tr></thead>
        <tbody>${rowsHtml}<tr class="total"><td colspan="6">সর্বমোট</td><td class="amount">${money(total)}</td></tr></tbody>
      </table>
      <div class="signs"><div class="sign-box">প্রস্তুতকারী / হিসাবরক্ষক</div><div class="sign-box">কর্তৃপক্ষের স্বাক্ষর</div></div>
    </body></html>`;
    printHtmlInA4Iframe(htmlContent);
  };

  // Open Payment Modal (টাকা জমা গ্রহণ ও মানি রিসিট আপলোড)
  const handleOpenPaymentModal = (record: HajiFinanceRecord) => {
    setPaymentModalHaji(record);
    setPaymentAmountInput(record.dueAmount > 0 ? record.dueAmount : 0);
    setPaymentDateInput(new Date().toISOString().split('T')[0]);
    setPaymentMethodInput('bank');
    setPaymentVoucherInput(`TRX-${Math.floor(1000 + Math.random() * 9000)}`);
    setPaymentReceivedByInput('মুত্তাকী ক্যাশিয়ার');
    setPaymentNoteInput('');
    setPaymentReceiptDataUrl('');
    setPaymentReceiptFileName('');
    setPaymentReceiptMimeType('');
    setIsPaymentReceiptUploading(false);
  };

  const handleSavePayment = (e: React.FormEvent) => {
    e.preventDefault();
    if (!paymentModalHaji) return;
    if (paymentAmountInput <= 0) {
      showToast('অনুগ্রহ করে সঠিক পেমেন্টের পরিমাণ লিখুন!');
      return;
    }

    addPilgrimPayment(paymentModalHaji.id, {
      amount: paymentAmountInput,
      date: paymentDateInput,
      method: paymentMethodInput,
      voucherNo: paymentVoucherInput,
      receivedBy: paymentReceivedByInput,
      note: paymentNoteInput,
      receiptDataUrl: paymentReceiptDataUrl || undefined,
      receiptFileName: paymentReceiptFileName || undefined,
      receiptMimeType: paymentReceiptMimeType || undefined,
      submittedBy: 'admin',
      status: 'approved'
    });

    setPaymentModalHaji(null);
  };

  // Open Haji Financial Account Edit Modal (উভয় শীটে সিঙ্কসহ রেজিস্ট্রেশন ফি, ছাড় ও জমার হিসাব সম্পাদনা)
  const handleOpenFinanceEditModal = (record: HajiFinanceRecord) => {
    const liveRec = hajiFinanceRecords.find((r) => r.id === record.id) || record;
    setEditFinanceHaji(liveRec);
    const grossPrice =
      Number(liveRec.packagePrice || 0) ||
      Number(liveRec.finalTotalAmount || 0) + Number(liveRec.discountAmount || 0);
    setEditPkgPrice(Math.max(0, grossPrice));
    setEditDiscountAmt(Math.max(0, Number(liveRec.discountAmount || 0)));
    setEditDepositedAmt(Math.max(0, Number(liveRec.totalDeposited || 0)));
    setEditFinanceReason('');
  };

  const handleSaveFinanceEdit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editFinanceHaji) return;

    const cleanPkgPrice = Math.max(0, Math.round(Number(editPkgPrice) || 0));
    const cleanDiscount = Math.max(0, Math.min(cleanPkgPrice, Math.round(Number(editDiscountAmt) || 0)));
    const cleanTargetPaid = Math.max(0, Math.round(Number(editDepositedAmt) || 0));

    const existingPayments = Array.isArray(editFinanceHaji.payments) ? editFinanceHaji.payments : [];
    const nonApproved = existingPayments.filter(
      (p) => p.status === 'pending' || p.status === 'rejected'
    );
    const approved = existingPayments
      .filter((p) => p.status !== 'pending' && p.status !== 'rejected')
      .map((p) => ({ ...p }));
    const currentApprovedSum = approved.reduce((sum, p) => sum + Number(p.amount || 0), 0);

    let reconciledPayments: PaymentRecord[] = existingPayments;
    if (currentApprovedSum !== cleanTargetPaid) {
      const todayIso = new Date().toISOString().split('T')[0];
      if (cleanTargetPaid <= 0) {
        reconciledPayments = [...nonApproved];
      } else if (approved.length === 0) {
        reconciledPayments = [
          {
            id: `pay-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            amount: cleanTargetPaid,
            date: todayIso,
            method: 'bank',
            voucherNo: `ADJ-${Date.now().toString().slice(-5)}`,
            receivedBy: 'মুত্তাকী অ্যাকাউন্টস',
            note: editFinanceReason.trim() || 'আয়-ব্যয় শীট থেকে হালনাগাদকৃত জমা',
            status: 'approved'
          },
          ...nonApproved
        ];
      } else if (approved.length === 1) {
        approved[0] = {
          ...approved[0],
          amount: cleanTargetPaid
        };
        reconciledPayments = [...approved, ...nonApproved];
      } else if (cleanTargetPaid > currentApprovedSum) {
        reconciledPayments = [
          ...approved,
          {
            id: `pay-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            amount: cleanTargetPaid - currentApprovedSum,
            date: todayIso,
            method: 'bank',
            voucherNo: `ADJ-${Date.now().toString().slice(-5)}`,
            receivedBy: 'মুত্তাকী অ্যাকাউন্টস',
            note: editFinanceReason.trim() || 'আয়-ব্যয় শীট থেকে সমন্বয়কৃত জমা',
            status: 'approved'
          },
          ...nonApproved
        ];
      } else {
        let toReduce = currentApprovedSum - cleanTargetPaid;
        const trimmedReversed: PaymentRecord[] = [];
        for (let idx = approved.length - 1; idx >= 0; idx--) {
          const item = approved[idx];
          const amt = Number(item.amount || 0);
          if (toReduce <= 0) {
            trimmedReversed.push(item);
          } else if (amt <= toReduce) {
            toReduce -= amt;
          } else {
            trimmedReversed.push({ ...item, amount: amt - toReduce });
            toReduce = 0;
          }
        }
        reconciledPayments = [...trimmedReversed.reverse(), ...nonApproved];
      }
    }

    updateHajiFinanceRecord(
      {
        ...editFinanceHaji,
        packagePrice: cleanPkgPrice,
        discountAmount: cleanDiscount,
        finalTotalAmount: Math.max(0, cleanPkgPrice - cleanDiscount),
        payments: reconciledPayments
      },
      editFinanceReason.trim() || 'আয়-ব্যয় শীট থেকে রেজিস্ট্রেশনকৃত ফি ও জমার হিসাব হালনাগাদ'
    );

    setEditFinanceHaji(null);
  };

  // Open Expense Editing Modal
  const handleOpenExpenseModal = (record: HajiFinanceRecord) => {
    setExpenseModalHaji(record);
    const expenses = Array.isArray(record.expenses) ? record.expenses : [];
    setEditedExpenses(JSON.parse(JSON.stringify(expenses)));
  };

  const handleUpdateExpenseItemAmount = (id: string, amount: number) => {
    setEditedExpenses((prev) =>
      prev.map((item) => (item.id === id ? { ...item, amount: Math.max(0, amount) } : item))
    );
  };

  const handleUpdateExpenseItem = (id: string, patch: Partial<PilgrimExpenseItem>) => {
    setEditedExpenses((prev) => prev.map((item) => item.id === id ? { ...item, ...patch } : item));
  };

  const handleExpenseItemReceiptUpload = async (id: string, file: File | null) => {
    if (!file) return;
    try {
      const receipt = await prepareReceiptFile(file);
      const otherReceiptChars = editedExpenses.reduce((total, item) => total + (item.id === id ? 0 : item.receiptDataUrl?.length || 0), 0);
      if (otherReceiptChars + receipt.dataUrl.length > MAX_MANUAL_RECEIPTS_TOTAL_CHARS) {
        throw new Error('এই হাজীর সব রসিদ মিলিয়ে ২ MB-এর মধ্যে রাখুন।');
      }
      handleUpdateExpenseItem(id, { receiptDataUrl: receipt.dataUrl, receiptFileName: receipt.fileName, receiptMimeType: receipt.mimeType });
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'রসিদ আপলোড করা যায়নি।');
    }
  };

  const handleAddCustomExpenseItem = () => {
    const newItem: PilgrimExpenseItem = {
      id: `exp-custom-${Date.now()}`,
      category: 'misc',
      title: '',
      customCategoryName: '',
      amount: 0,
      date: new Date().toISOString().split('T')[0]
    };
    setEditedExpenses((prev) => [...prev, newItem]);
  };

  const handleRemoveExpenseItem = (id: string) => {
    setEditedExpenses((prev) => prev.filter((item) => item.id !== id));
  };

  const handleSaveEditedExpenses = () => {
    if (!expenseModalHaji) return;
    if (editedExpenses.some((item) => Number(item.amount) > 0 && !(item.customCategoryName || item.title).trim())) {
      showToast('টাকার পরিমাণ থাকা প্রতিটি খাতের নাম লিখুন।');
      return;
    }
    const cleanedExpenses = editedExpenses
      .filter((item) => Number.isFinite(Number(item.amount)) && Number(item.amount) > 0)
      .map((item) => ({
        ...item,
        title: (item.customCategoryName || item.title).trim(),
        amount: Number(item.amount),
        date: item.date || new Date().toISOString().split('T')[0]
      }));
    updatePilgrimExpenses(expenseModalHaji.id, cleanedExpenses);
    setExpenseModalHaji(null);
  };

  const handleManualExpenseReceiptUpload = async (lineKey: string, file: File | null) => {
    if (!file) return;
    updateManualExpenseLine(lineKey, { isReceiptUploading: true });
    try {
      const receipt = await prepareManualReceiptFile(file);
      const otherReceiptSize = Object.entries(manualExpenseLinesRef.current).reduce((total, [key, line]) =>
        total + (key === lineKey ? 0 : line.receiptDataUrl.length), 0);
      if (otherReceiptSize + receipt.dataUrl.length > MAX_MANUAL_RECEIPTS_TOTAL_CHARS) {
        throw new Error('সব রসিদ মিলিয়ে ২ MB-এর মধ্যে রাখুন।');
      }
      updateManualExpenseLine(lineKey, {
        receiptDataUrl: receipt.dataUrl,
        receiptFileName: receipt.fileName,
        receiptMimeType: receipt.mimeType,
        isReceiptUploading: false
      });
    } catch (error) {
      updateManualExpenseLine(lineKey, { isReceiptUploading: false });
      showToast(error instanceof Error ? error.message : 'রসিদ ফাইল প্রস্তুত করা যায়নি।');
    }
  };

  const handleRemoveManualExpenseReceipt = (lineKey: string) => {
    updateManualExpenseLine(lineKey, { receiptDataUrl: '', receiptFileName: '', receiptMimeType: '' });
  };

  const handleAddCustomManualExpenseLine = () => {
    if (manualCustomCategoryCount >= 10) {
      showToast('একবারে সর্বোচ্চ ১০টি নতুন খাত যোগ করা যাবে।');
      return;
    }
    const lineKey = `custom:${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const next = { ...manualExpenseLinesRef.current, [lineKey]: createEmptyManualExpenseLine('misc') };
    manualExpenseLinesRef.current = next;
    setManualExpenseLines(next);
  };

  const handleRemoveCustomManualExpenseLine = (lineKey: string) => {
    if (!lineKey.startsWith('custom:') || manualExpenseLinesRef.current[lineKey]?.isReceiptUploading) return;
    const next = { ...manualExpenseLinesRef.current };
    delete next[lineKey];
    manualExpenseLinesRef.current = next;
    setManualExpenseLines(next);
  };

  const handleSaveManualPilgrimExpense = (e: React.FormEvent) => {
    e.preventDefault();
    const target = manualExpenseCandidates.find((record) => record.id === manualExpenseRecordId);
    if (!target) {
      showToast('অনুগ্রহ করে সঠিক হাজী নির্বাচন করুন।');
      return;
    }
    if (isAnyManualReceiptUploading) {
      showToast('রসিদ ফাইল প্রস্তুত হওয়া পর্যন্ত অপেক্ষা করুন।');
      return;
    }
    const activeCustomLines = Object.entries(manualExpenseLines).filter(([key, line]) =>
      key.startsWith('custom:') && Number(line.amount) > 0
    );
    if (activeCustomLines.some(([, line]) => !line.customCategoryName.trim())) {
      showToast('পরিমাণ দেওয়া প্রতিটি নতুন খাতের নাম লিখুন।');
      return;
    }
    const customNames = activeCustomLines.map(([, line]) => line.customCategoryName.trim().toLocaleLowerCase());
    if (new Set(customNames).size !== customNames.length) {
      showToast('একই ফর্মে নতুন খাতের নাম আলাদা করে লিখুন।');
      return;
    }
    const timestamp = Date.now();
    const manualExpenses = Object.entries(manualExpenseLines).flatMap(([lineKey, line]) => {
      const amount = Number(line.amount);
      if (!Number.isFinite(amount) || amount <= 0) return [];
      const customCategoryName = lineKey.startsWith('custom:') ? line.customCategoryName.trim() : lineKey.startsWith('saved:') ? line.customCategoryName : '';
      return [{
        id: `exp-manual-${timestamp}-${Math.random().toString(36).slice(2, 7)}`,
        category: line.category,
        title: customCategoryName || PILGRIM_EXPENSE_CATEGORY_LABELS[line.category],
        customCategoryName: customCategoryName || undefined,
        amount,
        date: manualExpenseDate,
        note: manualExpenseNote.trim() || undefined,
        voucherNo: line.voucherNo.trim() || undefined,
        receiptDataUrl: line.receiptDataUrl || undefined,
        receiptFileName: line.receiptFileName || undefined,
        receiptMimeType: line.receiptMimeType || undefined
      }];
    });
    if (manualExpenses.length === 0) {
      showToast('কমপক্ষে একটি খরচের খাতে শূন্যের বেশি টাকার পরিমাণ দিন।');
      return;
    }

    updatePilgrimExpenses(target.id, [...(Array.isArray(target.expenses) ? target.expenses : []), ...manualExpenses]);
    setIsManualPilgrimExpenseModalOpen(false);
    setManualExpenseRecordId('');
    const emptyManualExpenseLines = createEmptyManualExpenseLines();
    manualExpenseLinesRef.current = emptyManualExpenseLines;
    setManualExpenseLines(emptyManualExpenseLines);
    setManualExpenseDate(new Date().toISOString().split('T')[0]);
    setManualExpenseNote('');
  };

  const renderManualExpenseLine = (lineKey: string, line: ManualExpenseLineDraft, isCustom = false) => {
    const safeKey = lineKey.replace(/[^a-zA-Z0-9_-]/g, '-');
    const amountInputId = `manual-expense-amount-${safeKey}`;
    const categoryLabel = isCustom || lineKey.startsWith('saved:') ? line.customCategoryName.trim() || 'নতুন খরচের খাত' : PILGRIM_EXPENSE_CATEGORY_LABELS[line.category];
    return (
      <div key={lineKey} className="rounded-xl border border-stone-200 bg-stone-50 px-3 py-2 space-y-2">
        <div className="grid grid-cols-[minmax(0,1fr)_140px] sm:grid-cols-[minmax(0,1fr)_180px] items-center gap-3">
          {isCustom ? (
            <div>
              <label htmlFor={`manual-expense-name-${safeKey}`} className="block text-[11px] font-semibold text-stone-600 mb-1">নতুন খাতের নাম *</label>
              <input
                id={`manual-expense-name-${safeKey}`}
                type="text"
                maxLength={60}
                required={line.amount > 0}
                value={line.customCategoryName}
                onChange={(e) => updateManualExpenseLine(lineKey, { customCategoryName: e.target.value })}
                placeholder="যেমন: ওষুধ / অতিরিক্ত লাগেজ"
                className="w-full px-2.5 py-2 text-xs rounded-lg border border-stone-300 bg-white"
              />
            </div>
          ) : (
            <label htmlFor={amountInputId} className="text-xs font-semibold text-stone-800">{categoryLabel}</label>
          )}
          <div className="relative">
            <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-xs text-stone-500">৳</span>
            <input
              id={amountInputId}
              aria-label={`${categoryLabel} খরচের পরিমাণ`}
              type="number"
              min="0"
              step="1"
              value={line.amount || ''}
              onChange={(e) => updateManualExpenseLine(lineKey, { amount: Number(e.target.value) || 0 })}
              placeholder="০"
              className="w-full pl-7 pr-2.5 py-2 text-sm font-bold rounded-lg border border-stone-300 bg-white text-right focus:outline-none focus:ring-1 focus:ring-[#0B3D2E]"
            />
          </div>
        </div>
        {isCustom && (
          <button type="button" disabled={line.isReceiptUploading} onClick={() => handleRemoveCustomManualExpenseLine(lineKey)} className="text-[10px] text-rose-700 underline disabled:opacity-50">নতুন খাতটি বাদ দিন</button>
        )}
        {line.amount > 0 && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 border-t border-stone-200 pt-2">
            <div>
              <label htmlFor={`manual-expense-voucher-${safeKey}`} className="block text-[11px] font-semibold text-stone-600 mb-1">ভাউচার নং (ঐচ্ছিক)</label>
              <input
                id={`manual-expense-voucher-${safeKey}`}
                type="text"
                maxLength={60}
                value={line.voucherNo}
                onChange={(e) => updateManualExpenseLine(lineKey, { voucherNo: e.target.value })}
                placeholder="যেমন: VCH-102"
                className="w-full px-2.5 py-2 text-xs rounded-lg border border-stone-300 bg-white"
              />
            </div>
            <div>
              <label htmlFor={`manual-expense-receipt-${safeKey}`} className="block text-[11px] font-semibold text-stone-600 mb-1">মানি রিসিট (ঐচ্ছিক)</label>
              <input
                id={`manual-expense-receipt-${safeKey}`}
                type="file"
                accept="image/jpeg,image/png,image/webp,application/pdf"
                disabled={line.isReceiptUploading}
                onChange={(e) => {
                  const file = e.currentTarget.files?.[0] || null;
                  e.currentTarget.value = '';
                  void handleManualExpenseReceiptUpload(lineKey, file);
                }}
                className="w-full text-[11px] file:mr-2 file:px-2 file:py-1.5 file:rounded-md file:border-0 file:bg-white file:text-stone-700 file:font-semibold"
              />
              {line.isReceiptUploading ? (
                <p className="mt-1 text-[10px] text-amber-700">রসিদ প্রস্তুত হচ্ছে...</p>
              ) : line.receiptDataUrl ? (
                <div className="mt-1 flex items-center justify-between gap-2 text-[10px]">
                  <a href={line.receiptDataUrl} download={line.receiptFileName || 'money-receipt'} className="truncate text-emerald-800 underline">{line.receiptFileName || 'রসিদ ডাউনলোড করুন'}</a>
                  <button type="button" onClick={() => handleRemoveManualExpenseReceipt(lineKey)} className="shrink-0 text-rose-700 underline">বাদ দিন</button>
                </div>
              ) : (
                <p className="mt-1 text-[10px] text-stone-500">JPG/PNG/WEBP: ৮ MB পর্যন্ত, সংকুচিত হবে; PDF: ৭০০ KB পর্যন্ত। সব রসিদ মিলিয়ে ২ MB সীমা।</p>
              )}
            </div>
          </div>
        )}
      </div>
    );
  };

  // Save New Pilgrim Record
  const handleSaveNewPilgrim = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newPilgrimName.trim()) {
      showToast('অনুগ্রহ করে যাত্রীর নাম লিখুন!');
      return;
    }

    const initialPayments: PaymentRecord[] = [];
    if (newPilgrimInitialDeposit > 0) {
      initialPayments.push({
        id: `pay-${Date.now()}`,
        amount: newPilgrimInitialDeposit,
        date: new Date().toISOString().split('T')[0],
        method: 'bank',
        voucherNo: `VCH-${Math.floor(1000 + Math.random() * 9000)}`,
        receivedBy: 'মুত্তাকী অ্যাকাউন্টস',
        note: 'প্রাথমিক নিবন্ধন কিস্তি'
      });
    }

    const generatedRef = `MUT-${newPilgrimType.toUpperCase()}-${Math.floor(1000 + Math.random() * 9000)}`;
    addHajiFinanceRecord({
      hajiType: newPilgrimType,
      hajiName: newPilgrimName,
      hajiNameBn: newPilgrimName,
      phone: newPilgrimPhone,
      nidNo: newPilgrimNid,
      passportNo: newPilgrimPassport,
      district: newPilgrimDistrict,
      yearSeason: newPilgrimYear,
      packageName: newPilgrimPackage,
      packagePrice: newPilgrimPrice,
      discountAmount: newPilgrimDiscount,
      paymentStatus: 'due',
      registrationRef: generatedRef,
      hajiUserId: generatedRef,
      payments: initialPayments
    });

    setIsAddPilgrimModalOpen(false);
    setNewPilgrimName('');
    setNewPilgrimPhone('');
    setNewPilgrimNid('');
    setNewPilgrimPassport('');
    setNewPilgrimInitialDeposit(0);
  };

  const openNewOfficeExpenseEditor = (entryType: 'income' | 'expense', overheadType: 'general' | 'hajj_overhead' | 'umrah_overhead' = 'general') => {
    setEditingOfficeExpense(null);
    setIsOfficeOverheadEntry(overheadType !== 'general');
    setOfficeEntryType(entryType);
    setOfficeExpType(overheadType);
    setOfficeExpTitle('');
    setOfficeExpAmount(0);
    setOfficeExpDate(new Date().toISOString().split('T')[0]);
    setOfficeExpVoucher('');
    setOfficeExpPayer(entryType === 'income' ? 'মুত্তাকী ক্যাশিয়ার' : 'অফিস অ্যাকাউন্টস');
    setOfficeExpNote('');
    setOfficeReceiptDataUrl('');
    setOfficeReceiptFileName('');
    setOfficeReceiptMimeType('');
    setIsOfficeReceiptRemoved(false);
    setOfficeExpCategory(entryType === 'income' ? 'consultancy_fee' : 'rent');
    setIsOfficeExpModalOpen(true);
  };

  const openOfficeExpenseEditor = (expense: OfficeExpense) => {
    setEditingOfficeExpense(expense);
    setIsOfficeOverheadEntry(expense.expenseType !== 'general');
    setOfficeEntryType(expense.entryType === 'income' ? 'income' : 'expense');
    setOfficeExpTitle(expense.title);
    setOfficeExpCategory(expense.category);
    setOfficeExpAmount(Number(expense.amount) || 0);
    setOfficeExpDate(expense.date || new Date().toISOString().split('T')[0]);
    setOfficeExpType(expense.expenseType || 'general');
    setOfficeExpVoucher(expense.voucherNo || '');
    setOfficeExpPayer(expense.paidBy || '');
    setOfficeExpNote(expense.note || '');
    setOfficeReceiptDataUrl(expense.receiptDataUrl || '');
    setOfficeReceiptFileName(expense.receiptFileName || '');
    setOfficeReceiptMimeType(expense.receiptMimeType || '');
    setIsOfficeReceiptRemoved(false);
    setIsOfficeExpModalOpen(true);
  };

  const handleOfficeReceiptUpload = async (file: File | null) => {
    if (!file) return;
    setIsOfficeReceiptUploading(true);
    try {
      const receipt = await prepareReceiptFile(file);
      setOfficeReceiptDataUrl(receipt.dataUrl);
      setOfficeReceiptFileName(receipt.fileName);
      setOfficeReceiptMimeType(receipt.mimeType);
      setIsOfficeReceiptRemoved(false);
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'রসিদ আপলোড করা যায়নি।');
    } finally {
      setIsOfficeReceiptUploading(false);
    }
  };

  // Save Office / Other Income & Expense
  const handleSaveOfficeExpense = (e: React.FormEvent) => {
    e.preventDefault();
    if (!officeExpTitle.trim() || officeExpAmount <= 0) {
      showToast('অনুগ্রহ করে বিবরণ ও সঠিক পরিমাণ লিখুন!');
      return;
    }

    const savedEntryType = isOfficeOverheadEntry ? 'expense' : officeEntryType;
    const savedExpenseType = isOfficeOverheadEntry
      ? (officeExpType === 'umrah_overhead' ? 'umrah_overhead' : 'hajj_overhead')
      : savedEntryType === 'income' ? 'general' : officeExpType;

    const expenseData = {
      title: officeExpTitle,
      entryType: savedEntryType,
      category: officeExpCategory,
      amount: officeExpAmount,
      date: officeExpDate,
      expenseType: savedExpenseType,
      yearSeason: editingOfficeExpense?.yearSeason || (yearFilter !== 'all' ? yearFilter : '২০২৬'),
      paidBy: officeExpPayer,
      voucherNo: editingOfficeExpense ? officeExpVoucher.trim() || undefined : officeExpVoucher || `VCH-${savedEntryType === 'income' ? 'INC' : 'EXP'}-${Math.floor(1000 + Math.random() * 9000)}`,
      note: officeExpNote,
      receiptDataUrl: isOfficeReceiptRemoved ? undefined : officeReceiptDataUrl || undefined,
      receiptFileName: isOfficeReceiptRemoved ? undefined : officeReceiptFileName || undefined,
      receiptMimeType: isOfficeReceiptRemoved ? undefined : officeReceiptMimeType || undefined
    };

    if (editingOfficeExpense) {
      updateOfficeExpense({ ...editingOfficeExpense, ...expenseData });
    } else {
      addOfficeExpense(expenseData);
    }

    setIsOfficeExpModalOpen(false);
    setOfficeExpTitle('');
    setOfficeExpAmount(0);
    setOfficeExpVoucher('');
    setOfficeExpNote('');
    setOfficeExpType('general');
    setOfficeEntryType(activeTab === 'other-income' ? 'income' : 'expense');
    setOfficeExpCategory(activeTab === 'other-income' ? 'consultancy_fee' : 'rent');
    setIsOfficeOverheadEntry(false);
    setEditingOfficeExpense(null);
    setOfficeReceiptDataUrl('');
    setOfficeReceiptFileName('');
    setOfficeReceiptMimeType('');
    setIsOfficeReceiptRemoved(false);
    if (editingOfficeExpense) showToast('এন্ট্রিটি সফলভাবে আপডেট হয়েছে!');
    else showToast(`${savedEntryType === 'income' ? 'অন্যান্য আয়' : 'অন্যান্য ব্যয়'} সফলভাবে সংরক্ষিত হয়েছে!`);
  };

  const resetInlineOfficeForm = (targetType: 'income' | 'expense') => {
    setEditingOfficeExpense(null);
    setIsOfficeOverheadEntry(false);
    setOfficeEntryType(targetType);
    setOfficeExpTitle('');
    setOfficeExpCategory(targetType === 'income' ? 'consultancy_fee' : 'rent');
    setOfficeExpAmount(0);
    setOfficeExpDate(new Date().toISOString().split('T')[0]);
    setOfficeExpType('general');
    setOfficeExpVoucher('');
    setOfficeExpPayer(targetType === 'income' ? 'মুত্তাকী ক্যাশিয়ার' : 'অফিস অ্যাকাউন্টস');
    setOfficeExpNote('');
    setOfficeReceiptDataUrl('');
    setOfficeReceiptFileName('');
    setOfficeReceiptMimeType('');
    setIsOfficeReceiptRemoved(false);
  };

  const loadOfficeEntryIntoInlineForm = (expense: OfficeExpense) => {
    setEditingOfficeExpense(expense);
    setIsOfficeOverheadEntry(false);
    setOfficeEntryType(expense.entryType === 'income' ? 'income' : 'expense');
    setOfficeExpTitle(expense.title);
    setOfficeExpCategory(expense.category);
    setOfficeExpAmount(Number(expense.amount) || 0);
    setOfficeExpDate(expense.date || new Date().toISOString().split('T')[0]);
    setOfficeExpType(expense.expenseType || 'general');
    setOfficeExpVoucher(expense.voucherNo || '');
    setOfficeExpPayer(expense.paidBy || '');
    setOfficeExpNote(expense.note || '');
    setOfficeReceiptDataUrl(expense.receiptDataUrl || '');
    setOfficeReceiptFileName(expense.receiptFileName || '');
    setOfficeReceiptMimeType(expense.receiptMimeType || '');
    setIsOfficeReceiptRemoved(false);
    window.setTimeout(() => {
      inlineOfficeFormRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, 50);
  };


  return (
    <div className="space-y-8">
      {/* Navigation Toolbar: সার্বিক ব্যালেন্স শিট | ইনকাম ক্যালকুলেটর | কস্ট ক্যালকুলেটর */}
      <div className="bg-white p-3.5 rounded-2xl shadow-xs border border-stone-200 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          {/* Primary Group Buttons (+ Back button) */}
          <div className="flex flex-wrap items-center gap-2">
            {activeTab !== 'overview' && (
              <button
                type="button"
                onClick={() => {
                  if (activeTab === 'hajj' || activeTab === 'umrah') {
                    if (finDrillGroup !== null) {
                      setFinDrillGroup(null);
                    } else if (finDrillYear !== null) {
                      setFinDrillYear(null);
                    } else {
                      setActiveTab('overview');
                    }
                  } else {
                    setActiveTab('overview');
                  }
                }}
                title="পিছনে যান"
                aria-label="পিছনে যান"
                className="flex items-center gap-1 px-2.5 py-2 rounded-xl text-xs font-bold text-[#0B3D2E] bg-stone-100 hover:bg-[#C9A24B]/25 border border-stone-200 transition-colors cursor-pointer shrink-0"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">পিছনে</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                setActiveTab('overview');
                setSearchTerm('');
              }}
              className={`flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                activeTab === 'overview'
                  ? 'bg-[#0B3D2E] text-[#C9A24B] shadow-xs'
                  : 'text-stone-700 bg-stone-50 hover:bg-stone-100 border border-stone-200'
              }`}
            >
              <Calculator className="w-3.5 h-3.5" />
              <span>সার্বিক ব্যালেন্স শিট</span>
              {allPendingPilgrimPayments.length > 0 && (
                <span className="ml-0.5 px-1.5 py-0.5 text-[10px] font-extrabold rounded-full bg-amber-500 text-white">
                  {allPendingPilgrimPayments.length}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => {
                if (activeTab !== 'hajj' && activeTab !== 'umrah' && activeTab !== 'other-income') {
                  setActiveTab('hajj');
                  setFinDrillYear(null);
                  setFinDrillGroup(null);
                  setSearchTerm('');
                }
              }}
              className={`flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                activeTab === 'hajj' || activeTab === 'umrah' || activeTab === 'other-income'
                  ? 'bg-emerald-700 text-white shadow-xs'
                  : 'text-emerald-800 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200'
              }`}
            >
              <TrendingUp className="w-3.5 h-3.5" />
              <span>ইনকাম ক্যালকুলেটর</span>
              {(hajjPendingPaymentsCount + umrahPendingPaymentsCount) > 0 && (
                <span className="ml-0.5 px-1.5 py-0.5 text-[10px] font-extrabold rounded-full bg-amber-500 text-white">
                  {hajjPendingPaymentsCount + umrahPendingPaymentsCount}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => {
                if (activeTab !== 'pilgrim-expenses' && activeTab !== 'other-expense') {
                  setActiveTab('pilgrim-expenses');
                  setPilgrimExpenseType(null);
                  setSearchTerm('');
                }
              }}
              className={`flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                activeTab === 'pilgrim-expenses' || activeTab === 'other-expense'
                  ? 'bg-rose-700 text-white shadow-xs'
                  : 'text-rose-800 bg-rose-50 hover:bg-rose-100 border border-rose-200'
              }`}
            >
              <Receipt className="w-3.5 h-3.5" />
              <span>কস্ট ক্যালকুলেটর</span>
            </button>
          </div>

          {/* Quick Year / Season Filter */}
          <div className="flex items-center gap-2">
            <span className="text-xs text-stone-500 font-medium hidden sm:inline">সেশন:</span>
            <select
              value={yearFilter}
              onChange={(e) => setYearFilter(e.target.value)}
              className="text-xs font-semibold px-2.5 py-1.5 rounded-lg border border-stone-300 bg-stone-50 text-stone-800 focus:outline-none focus:ring-1 focus:ring-[#0B3D2E]"
            >
              <option value="all">সকল বছর / সেশন</option>
              <option value="২০২৬">২০২৬ (১৪৪৭ হি.)</option>
              <option value="রমজান">রমজান সেশন</option>
              <option value="শাওয়াল">শাওয়াল সেশন</option>
            </select>
          </div>
        </div>

        {/* Sub-buttons inside ইনকাম ক্যালকুলেটর */}
        {(activeTab === 'hajj' || activeTab === 'umrah' || activeTab === 'other-income') && (
          <div className="flex flex-wrap items-center gap-2 pt-2.5 border-t border-emerald-100 bg-emerald-50/50 -mx-1 px-2.5 py-2 rounded-xl">
            <button
              type="button"
              onClick={() => {
                setActiveTab('hajj');
                setFinDrillYear(null);
                setFinDrillGroup(null);
                setSearchTerm('');
              }}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                activeTab === 'hajj'
                  ? 'bg-[#0B3D2E] text-[#C9A24B] shadow-2xs'
                  : 'bg-white text-stone-700 border border-emerald-200 hover:bg-emerald-50'
              }`}
            >
              <Compass className="w-3.5 h-3.5" />
              <span>মূল হজ লেজার ({filteredHajjRecords.length})</span>
              {hajjPendingPaymentsCount > 0 && (
                <span className="px-1.5 py-0.2 text-[10px] font-extrabold rounded-full bg-amber-500 text-white">
                  {hajjPendingPaymentsCount}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => {
                setActiveTab('umrah');
                setFinDrillYear(null);
                setFinDrillGroup(null);
                setSearchTerm('');
              }}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                activeTab === 'umrah'
                  ? 'bg-[#0B3D2E] text-[#C9A24B] shadow-2xs'
                  : 'bg-white text-stone-700 border border-emerald-200 hover:bg-emerald-50'
              }`}
            >
              <Users className="w-3.5 h-3.5" />
              <span>ওমরাহ্ লেজার ({filteredUmrahRecords.length})</span>
              {umrahPendingPaymentsCount > 0 && (
                <span className="px-1.5 py-0.2 text-[10px] font-extrabold rounded-full bg-amber-500 text-white">
                  {umrahPendingPaymentsCount}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => {
                setActiveTab('other-income');
                resetInlineOfficeForm('income');
                setSearchTerm('');
              }}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                activeTab === 'other-income'
                  ? 'bg-emerald-700 text-white shadow-2xs'
                  : 'bg-white text-emerald-800 border border-emerald-200 hover:bg-emerald-50'
              }`}
            >
              <Building2 className="w-3.5 h-3.5" />
              <span>অন্যান্য আয় ({otherIncomeRecordsAll.length})</span>
            </button>
          </div>
        )}

        {/* Sub-buttons inside কস্ট ক্যালকুলেটর */}
        {(activeTab === 'pilgrim-expenses' || activeTab === 'other-expense') && (
          <div className="flex flex-wrap items-center gap-2 pt-2.5 border-t border-rose-100 bg-rose-50/50 -mx-1 px-2.5 py-2 rounded-xl">
            <button
              type="button"
              onClick={() => {
                setActiveTab('pilgrim-expenses');
                setPilgrimExpenseType(null);
                setSearchTerm('');
              }}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                activeTab === 'pilgrim-expenses'
                  ? 'bg-rose-700 text-white shadow-2xs'
                  : 'bg-white text-rose-800 border border-rose-200 hover:bg-rose-50'
              }`}
            >
              <Receipt className="w-3.5 h-3.5" />
              <span>হাজী বাবদ খরচ ({pilgrimRecordsWithAnyExpense.length})</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setActiveTab('other-expense');
                resetInlineOfficeForm('expense');
                setSearchTerm('');
              }}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                activeTab === 'other-expense'
                  ? 'bg-rose-700 text-white shadow-2xs'
                  : 'bg-white text-rose-800 border border-rose-200 hover:bg-rose-50'
              }`}
            >
              <Building2 className="w-3.5 h-3.5" />
              <span>অন্যান্য ব্যয়ের হিসাব ({otherExpenseRecordsAll.length})</span>
            </button>
          </div>
        )}

        {/* Search Bar for Table Views */}
        {activeTab !== 'overview' && (
          <div className="pt-2 border-t border-stone-100 space-y-2.5">
            <div className="relative w-full">
              <Search className="w-4 h-4 text-stone-400 absolute left-3.5 top-2.5 pointer-events-none" />
              <input
                type="text"
                placeholder={
                  activeTab === 'other-income'
                    ? 'অন্যান্য আয়ের বিবরণ, খাত, ভাউচার বা গ্রহীতা দিয়ে খুঁজুন...'
                    : activeTab === 'other-expense'
                    ? 'অন্যান্য ব্যয়ের বিবরণ, খাত, ভাউচার বা পরিশোধকারী দিয়ে খুঁজুন...'
                    : 'হাজীর নাম বা আইডি (User ID / রেফারেন্স / পাসপোর্ট / মোবাইল) দিয়ে খুঁজুন...'
                }
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="w-full pl-10 pr-9 py-2 text-xs sm:text-sm rounded-xl border border-stone-200 focus:outline-none focus:ring-2 focus:ring-[#C9A24B] bg-stone-50 focus:bg-white"
              />
              {searchTerm && (
                <button
                  type="button"
                  onClick={() => setSearchTerm('')}
                  aria-label="সার্চ মুছুন"
                  className="absolute right-2.5 top-2 p-0.5 text-stone-400 hover:text-stone-700 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>

            {activeTab !== 'other-income' && activeTab !== 'other-expense' && searchTerm.trim() && (
              <div className="rounded-2xl border border-[#C9A24B]/60 bg-[#FAF8F4] overflow-hidden shadow-xs">
                <div className="px-3.5 py-2 bg-[#0B3D2E] text-white flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="font-bold text-[#C9A24B]">
                    {financeSearchData.results.length === 0
                      ? 'কোনো হাজী পাওয়া যায়নি'
                      : financeSearchData.isExactIdMatch
                      ? 'আইডি অনুযায়ী সঠিক হাজী পাওয়া গেছে'
                      : `মোট ${financeSearchData.results.length} জন হাজী পাওয়া গেছে`}
                  </span>
                  {canSubAdminAdd('finance') && (
                    <button
                      type="button"
                      onClick={() => {
                        setNewPilgrimType(activeTab === 'umrah' ? 'umrah' : 'hajj');
                        setIsAddPilgrimModalOpen(true);
                      }}
                      className="px-2.5 py-1 rounded-lg bg-[#C9A24B] hover:bg-[#e5c284] text-[#0B3D2E] font-bold text-[11px] inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Plus className="w-3 h-3" />
                      <span>নতুন হাজী যোগ</span>
                    </button>
                  )}
                </div>

                {financeSearchData.results.length === 0 ? (
                  <p className="p-4 text-center text-xs text-stone-500">
                    “{searchTerm}” নামে বা আইডিতে কোনো হাজী খুঁজে পাওয়া যায়নি।
                  </p>
                ) : (
                  <div className="max-h-72 overflow-y-auto divide-y divide-stone-200/80 bg-white">
                    {financeSearchData.results.map((rec) => {
                      const linkedInq = findLinkedInquiry(rec);
                      const photo = linkedInq?.photoUrl?.trim() || linkedInq?.pilgrimPhoto?.trim() || linkedInq?.idCardData?.photoUrl?.trim();
                      const displayName = rec.hajiNameBn || rec.hajiName;
                      const displayId = getUnifiedHajiId(rec);
                      return (
                        <div
                          key={rec.id}
                          onClick={() => setProfilePilgrim(rec)}
                          className="p-3 hover:bg-emerald-50/60 transition-colors cursor-pointer flex flex-wrap items-center justify-between gap-3"
                        >
                          <div className="flex items-center gap-3 min-w-0 flex-1">
                            <div className="w-10 h-10 rounded-full bg-[#0B3D2E]/10 text-[#0B3D2E] border border-[#C9A24B]/40 overflow-hidden shrink-0 flex items-center justify-center font-bold text-xs">
                              {photo ? (
                                <img src={photo} alt={displayName} className="w-full h-full object-cover" />
                              ) : (
                                <User className="w-4 h-4 text-[#0B3D2E]/70" />
                              )}
                            </div>
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="text-xs sm:text-sm font-extrabold text-[#0B3D2E] truncate">
                                  {displayName}
                                </span>
                                <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded bg-emerald-50 text-emerald-900 border border-emerald-200">
                                  {displayId}
                                </span>
                                <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-stone-100 text-stone-700">
                                  {rec.hajiType === 'umrah' ? 'ওমরাহ্' : 'মূল হজ'}
                                </span>
                              </div>
                              <p className="text-[11px] text-stone-500 truncate mt-0.5">
                                {rec.phone || 'ফোন নেই'}
                                {linkedInq?.selectedGroup ? ` · ${linkedInq.selectedGroup}` : ''}
                                {` · জমা: ${formatBDT(rec.totalDeposited)} · বকেয়া: ${formatBDT(rec.dueAmount)}`}
                              </p>
                            </div>
                          </div>

                          <div
                            className="flex items-center gap-1.5 shrink-0"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <button
                              type="button"
                              onClick={() => setProfilePilgrim(rec)}
                              className="px-2.5 py-1.5 rounded-lg bg-[#0B3D2E] hover:bg-[#184035] text-[#C9A24B] text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                            >
                              <Eye className="w-3 h-3" />
                              <span>প্রোফাইল</span>
                            </button>
                            {canEditRecord('finance', Boolean(rec.isApproved)) && (
                              <button
                                type="button"
                                onClick={() => {
                                  if (linkedInq) openInquiryModal(linkedInq);
                                  else handleOpenFinanceEditModal(rec);
                                }}
                                className="px-2.5 py-1.5 rounded-lg bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-200 text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                              >
                                <Edit2 className="w-3 h-3" />
                                <span>এডিট</span>
                              </button>
                            )}
                            {canSubAdminAdd('finance') && (
                              <button
                                type="button"
                                onClick={() => handleOpenPaymentModal(rec)}
                                className="px-2.5 py-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                              >
                                <Plus className="w-3 h-3" />
                                <span>জমা</span>
                              </button>
                            )}
                            {canDeleteRecord('finance', Boolean(rec.isApproved)) && (
                              <button
                                type="button"
                                onClick={() => {
                                  requestConfirm({
                                    title: 'হাজীর হিসাব মুছুন',
                                    message: `আপনি কি নিশ্চিতভাবে "${displayName}" এর লেজার রেকর্ডটি মুছে ফেলতে চান?`,
                                    confirmText: 'হ্যাঁ, মুছে ফেলুন',
                                    onConfirm: () => deleteHajiFinanceRecord(rec.id)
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
        )}
      </div>

      {/* Prominent Pending Haji Payments & Money Receipt Verification Queue */}
      {(activeTab === 'overview' || activeTab === 'hajj' || activeTab === 'umrah') &&
        visiblePendingPilgrimPayments.length > 0 && (
          <div className="bg-gradient-to-br from-amber-50 via-white to-amber-50/50 rounded-3xl p-4 sm:p-6 border-2 border-amber-400 shadow-md space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-amber-200">
              <div className="flex items-start sm:items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-amber-500 text-white flex items-center justify-center shrink-0 shadow-xs">
                  <Clock className="w-5 h-5" />
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="text-base sm:text-lg font-extrabold text-[#0B3D2E]">
                    পেন্ডিং পেমেন্ট অনুমোদন
                  </h3>
                  <span className="px-2.5 py-0.5 rounded-full bg-amber-500 text-white text-xs font-extrabold">
                    {visiblePendingPilgrimPayments.length}
                  </span>
                </div>
              </div>

              <div className="px-3.5 py-2 rounded-2xl bg-white border border-amber-300 text-right shrink-0 self-start sm:self-auto">
                <span className="text-[10px] font-bold text-amber-800 block">মোট পেন্ডিং জমা</span>
                <span className="text-base font-black text-amber-700 font-mono">
                  {formatBDT(
                    visiblePendingPilgrimPayments.reduce((sum, item) => sum + Number(item.payment.amount || 0), 0)
                  )}
                </span>
              </div>
            </div>

            <div className="space-y-3">
              {visiblePendingPilgrimPayments.map(({ record, payment }) => {
                const isImageReceipt = Boolean(payment.receiptDataUrl && payment.receiptDataUrl.startsWith('data:image/'));
                return (
                  <div
                    key={`${record.id}-${payment.id}`}
                    className="bg-white rounded-2xl p-4 border border-amber-300/90 shadow-2xs flex flex-col lg:flex-row lg:items-center justify-between gap-4"
                  >
                    <div className="flex items-start gap-3.5 min-w-0 flex-1">
                      {/* Clickable Money Receipt Thumbnail */}
                      {payment.receiptDataUrl ? (
                        <button
                          type="button"
                          onClick={() =>
                            setReceiptViewer({
                              url: payment.receiptDataUrl!,
                              fileName: payment.receiptFileName,
                              title: `${record.hajiNameBn || record.hajiName} — মানি রিসিট (${payment.voucherNo || payment.date})`,
                              amount: payment.amount,
                              date: payment.date
                            })
                          }
                          className="w-16 h-16 rounded-xl border-2 border-amber-300 overflow-hidden bg-amber-50 flex items-center justify-center shrink-0 hover:scale-105 transition-transform cursor-pointer relative group"
                          title="মানি রিসিট বড় করে দেখুন"
                        >
                          {isImageReceipt ? (
                            <img
                              src={payment.receiptDataUrl}
                              alt="মানি রিসিট"
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <div className="text-center px-1">
                              <FileText className="w-6 h-6 text-amber-700 mx-auto" />
                              <span className="text-[9px] font-bold text-amber-900 block">PDF</span>
                            </div>
                          )}
                          <span className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 flex items-center justify-center transition-opacity">
                            <Eye className="w-4 h-4 text-white" />
                          </span>
                        </button>
                      ) : (
                        <div className="w-16 h-16 rounded-xl border border-dashed border-stone-300 bg-stone-50 flex items-center justify-center shrink-0 text-stone-400">
                          <Receipt className="w-6 h-6" />
                        </div>
                      )}

                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <div className="w-8 h-8 rounded-lg overflow-hidden border border-stone-200 bg-stone-100 flex items-center justify-center shrink-0">
                            {getPilgrimPhotoForFinance(record) ? (
                              <img
                                src={getPilgrimPhotoForFinance(record)}
                                alt={getPilgrimEnglishName(record)}
                                className="w-full h-full object-cover"
                              />
                            ) : (
                              <User className="w-4 h-4 text-stone-400" />
                            )}
                          </div>
                          <span className="font-extrabold text-sm sm:text-base text-[#0B3D2E] uppercase">
                            {getPilgrimEnglishName(record)}
                          </span>
                          <span
                            className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${
                              record.hajiType === 'umrah'
                                ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                                : 'bg-amber-50 text-amber-900 border-amber-200'
                            }`}
                          >
                            {record.hajiType === 'umrah' ? 'ওমরাহ্ হজ' : 'মূল হজ'}
                          </span>
                          <span className="text-[11px] font-mono font-bold bg-stone-100 text-stone-700 px-2 py-0.5 rounded border border-stone-200">
                            {getUnifiedHajiId(record)}
                          </span>
                          {payment.submittedBy === 'haji' && (
                            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-blue-50 text-blue-700 border border-blue-200">
                              হাজী প্রোফাইল হতে দাখিলকৃত
                            </span>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-stone-600">
                          <span>
                            জমার পরিমাণ:{' '}
                            <strong className="text-amber-700 font-mono text-sm">
                              +{formatBDT(payment.amount)}
                            </strong>
                          </span>
                          <span>• মাধ্যম: <strong className="uppercase">{payment.method}</strong></span>
                          <span>• তারিখ: <strong className="font-mono">{payment.date}</strong></span>
                          {payment.voucherNo && (
                            <span>• ভাউচার/স্লিপ: <strong className="font-mono">{payment.voucherNo}</strong></span>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] text-stone-500">
                          <span>বর্তমান অনুমোদিত জমা: <strong className="text-emerald-700">{formatBDT(record.totalDeposited)}</strong></span>
                          <span>• বর্তমান বকেয়া: <strong className="text-rose-600">{formatBDT(record.dueAmount)}</strong></span>
                          {payment.note && <span className="italic text-stone-600">• মন্তব্য: {payment.note}</span>}
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0 pt-2 lg:pt-0 border-t lg:border-t-0 border-stone-100">
                      {payment.receiptDataUrl && (
                        <button
                          type="button"
                          onClick={() =>
                            setReceiptViewer({
                              url: payment.receiptDataUrl!,
                              fileName: payment.receiptFileName,
                              title: `${record.hajiNameBn || record.hajiName} — মানি রিসিট (${payment.voucherNo || payment.date})`,
                              amount: payment.amount,
                              date: payment.date
                            })
                          }
                          className="px-3 py-2 bg-amber-100 hover:bg-amber-200 text-amber-950 font-bold rounded-xl text-xs flex items-center gap-1.5 border border-amber-300 cursor-pointer transition-colors"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          <span>মানি রিসিট দেখুন</span>
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => setProfilePilgrim(record)}
                        className="px-3 py-2 bg-stone-100 hover:bg-stone-200 text-stone-800 font-bold rounded-xl text-xs flex items-center gap-1.5 border border-stone-200 cursor-pointer transition-colors"
                      >
                        <User className="w-3.5 h-3.5" />
                        <span>প্রোফাইল</span>
                      </button>

                      {canApproveRecords && (
                        <>
                          <button
                            type="button"
                            onClick={() => approvePilgrimPayment(record.id, payment.id)}
                            className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-xl text-xs flex items-center gap-1.5 shadow-xs cursor-pointer transition-colors"
                          >
                            <Check className="w-3.5 h-3.5" />
                            <span>অ্যাপ্রুভ করুন</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setRejectPaymentReason('');
                              setRejectPaymentTarget({
                                recordId: record.id,
                                paymentId: payment.id,
                                hajiName: record.hajiNameBn || record.hajiName,
                                amount: payment.amount
                              });
                            }}
                            className="px-3 py-2 bg-rose-50 hover:bg-rose-100 text-rose-700 font-bold rounded-xl text-xs flex items-center gap-1 border border-rose-200 cursor-pointer transition-colors"
                          >
                            <X className="w-3.5 h-3.5" />
                            <span>বাতিল</span>
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

      {activeTab === 'pilgrim-expenses' && (
        <section className="space-y-4" aria-labelledby="pilgrim-expenses-heading">
          <div className="bg-white p-5 rounded-2xl border border-stone-200 shadow-xs space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 id="pilgrim-expenses-heading" className="text-lg font-extrabold text-[#0B3D2E]">
                  হাজী বাবদ খরচ ({filteredPilgrimExpenseRecords.length})
                </h3>
                <p className="mt-0.5 text-xs text-stone-500">
                  যেকোনো হাজীর প্রোফাইল বা এখান থেকে খরচ যোগ করলে সরাসরি এই তালিকায় জমা হবে।
                </p>
              </div>
              <div className="rounded-xl bg-rose-50 border border-rose-200 px-4 py-2 text-left sm:text-right shrink-0">
                <span className="block text-[11px] font-bold text-rose-800">মোট খরচ</span>
                <strong className="text-lg sm:text-xl font-black text-rose-700 tabular-nums">
                  {formatBDT(pilgrimExpenseTotal)}
                </strong>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap gap-2" role="group" aria-label="হাজীর ধরন অনুযায়ী খরচ বাছাই">
                <button
                  type="button"
                  onClick={() => setPilgrimExpenseType(null)}
                  className={`px-3.5 py-2 rounded-xl text-xs font-bold border transition-colors cursor-pointer inline-flex items-center gap-1.5 ${
                    pilgrimExpenseType === null
                      ? 'bg-[#0B3D2E] text-[#C9A24B] border-[#0B3D2E]'
                      : 'bg-stone-50 text-stone-700 border-stone-200 hover:bg-stone-100'
                  }`}
                >
                  <span>সকল ({pilgrimRecordsWithAnyExpense.length})</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPilgrimExpenseType('hajj')}
                  className={`px-3.5 py-2 rounded-xl text-xs font-bold border transition-colors cursor-pointer inline-flex items-center gap-1.5 ${
                    pilgrimExpenseType === 'hajj'
                      ? 'bg-[#0B3D2E] text-[#C9A24B] border-[#0B3D2E]'
                      : 'bg-stone-50 text-stone-700 border-stone-200 hover:bg-stone-100'
                  }`}
                >
                  <span>মূল হজ ({pilgrimExpensesHajjCount})</span>
                  <span className="font-mono">{formatBDT(summary.hajjPilgrimsExpense)}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPilgrimExpenseType('umrah')}
                  className={`px-3.5 py-2 rounded-xl text-xs font-bold border transition-colors cursor-pointer inline-flex items-center gap-1.5 ${
                    pilgrimExpenseType === 'umrah'
                      ? 'bg-[#0B3D2E] text-[#C9A24B] border-[#0B3D2E]'
                      : 'bg-stone-50 text-stone-700 border-stone-200 hover:bg-stone-100'
                  }`}
                >
                  <span>ওমরাহ্ ({pilgrimExpensesUmrahCount})</span>
                  <span className="font-mono">{formatBDT(summary.umrahPilgrimsExpense)}</span>
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {canSubAdminAdd('finance') && (
                  <button
                    type="button"
                    disabled={manualExpenseCandidates.length === 0}
                    onClick={() => {
                      setManualExpenseRecordId('');
                      const emptyManualExpenseLines = {
                        ...createEmptyManualExpenseLines(),
                        ...Object.fromEntries(customPilgrimExpenseCategories.map((name) => {
                          const lineKey = `saved:${encodeURIComponent(name)}`;
                          return [lineKey, { ...createEmptyManualExpenseLine('misc'), customCategoryName: name }];
                        }))
                      };
                      manualExpenseLinesRef.current = emptyManualExpenseLines;
                      setManualExpenseLines(emptyManualExpenseLines);
                      setManualExpenseDate(new Date().toISOString().split('T')[0]);
                      setManualExpenseNote('');
                      setIsManualPilgrimExpenseModalOpen(true);
                    }}
                    className="px-3 py-2 rounded-xl bg-rose-700 text-white text-xs font-bold hover:bg-rose-800 transition-colors cursor-pointer inline-flex items-center gap-1.5 disabled:opacity-50"
                  >
                    <Plus className="w-3.5 h-3.5" /> খরচ যোগ করুন
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleExportPilgrimExpensesPdf}
                  disabled={isGeneratingExpensePdf || filteredPilgrimExpenseRecords.length === 0}
                  className="px-3 py-2 rounded-xl bg-[#0B3D2E] text-[#C9A24B] text-xs font-bold hover:bg-[#0B3D2E] transition-colors cursor-pointer inline-flex items-center gap-1.5 disabled:opacity-50"
                >
                  <Printer className="w-3.5 h-3.5" /> {isGeneratingExpensePdf ? 'PDF হচ্ছে...' : 'দলীয় PDF (A4)'}
                </button>
                <button
                  type="button"
                  onClick={handleExportPilgrimExpensesCsv}
                  disabled={filteredPilgrimExpenseRecords.length === 0}
                  className="px-3 py-2 rounded-xl bg-stone-100 border border-stone-200 text-stone-700 text-xs font-bold hover:bg-stone-200 transition-colors cursor-pointer inline-flex items-center gap-1.5 disabled:opacity-50"
                >
                  <Download className="w-3.5 h-3.5" /> CSV
                </button>
              </div>
            </div>
          </div>

          {filteredPilgrimExpenseRecords.length === 0 ? (
            <div className="bg-white p-10 rounded-2xl border border-stone-200 text-center space-y-2">
              <Receipt className="w-10 h-10 text-stone-300 mx-auto" />
              <p className="text-sm font-bold text-stone-700">এখনো কোনো হাজী বাবদ খরচ যুক্ত হয়নি</p>
              <p className="text-xs text-stone-500">যেকোনো হাজীর প্রোফাইল থেকে বা উপরের “খরচ যোগ করুন” বাটন থেকে খরচ যোগ করুন।</p>
            </div>
          ) : (
            <div className="space-y-3">
              {filteredPilgrimExpenseRecords.map((record) => {
                const expenseItems = Array.isArray(record.expenses) ? record.expenses : [];
                const pilgrimPhoto = getPilgrimPhotoForFinance(record);
                const englishName = getPilgrimEnglishName(record);
                return (
                  <article key={record.id} className="bg-white rounded-2xl border border-stone-200 shadow-xs overflow-hidden">
                    <div className="p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                      <div className="flex items-start gap-3">
                        <div className="w-11 h-11 rounded-xl overflow-hidden border border-stone-200 bg-stone-100 flex items-center justify-center shrink-0">
                          {pilgrimPhoto ? (
                            <img src={pilgrimPhoto} alt={englishName} className="w-full h-full object-cover" />
                          ) : (
                            <User className="w-5 h-5 text-stone-400" />
                          )}
                        </div>
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <h5 className="font-extrabold text-stone-900">{record.hajiNameBn || record.hajiName}</h5>
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-stone-100 text-stone-700 border border-stone-200">
                              {record.hajiType === 'hajj' ? 'মূল হজ' : 'ওমরাহ্'}
                            </span>
                            {record.isApproved === false && (
                              <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-900 border border-amber-300">
                                <Clock className="w-2.5 h-2.5" /> পেন্ডিং
                              </span>
                            )}
                          </div>
                          <div className="mt-1 flex flex-wrap gap-x-3 gap-y-1 text-xs text-stone-500">
                            <span>আইডি: {getUnifiedHajiId(record)}</span>
                            {record.phone && <span>মোবাইল: {record.phone}</span>}
                            <span>{record.yearSeason}</span>
                            <span>{expenseItems.length}টি এন্ট্রি</span>
                          </div>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center justify-between lg:justify-end gap-2.5">
                        <div className="text-left lg:text-right mr-2">
                          <span className="block text-[10px] text-stone-500">মোট খরচ</span>
                          <strong className="text-lg font-black text-rose-700 tabular-nums">{formatBDT(getPilgrimExpenseAmount(record))}</strong>
                        </div>
                        <EditLogBadge
                          targetId={record.id}
                          secondaryIds={[record.inquiryId, record.registrationRef]}
                          targetTitle={record.hajiName}
                          compact
                        />
                        {canEditRecord('finance', record.isApproved !== false) && (
                          <button
                            type="button"
                            onClick={() => handleOpenExpenseModal(record)}
                            className="px-3 py-2 rounded-lg bg-rose-100 text-rose-900 text-xs font-bold hover:bg-rose-200 cursor-pointer"
                          >
                            এডিট / যোগ
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => handlePrintSinglePilgrimExpenseA4(record)}
                          disabled={isGeneratingExpensePdf}
                          className="px-3 py-2 rounded-lg bg-[#0B3D2E] hover:bg-[#0B3D2E] text-[#C9A24B] text-xs font-bold transition-colors cursor-pointer inline-flex items-center gap-1.5 disabled:opacity-60"
                          title="এই হাজীর খরচের A4 PDF ডাউনলোড/প্রিন্ট করুন"
                        >
                          <Printer className="w-3.5 h-3.5" />
                          <span>A4 PDF</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setExpandedPilgrimId(expandedPilgrimId === record.id ? null : record.id)}
                          aria-expanded={expandedPilgrimId === record.id}
                          className="px-3 py-2 rounded-lg bg-stone-100 hover:bg-stone-200 text-stone-700 text-xs font-bold transition-colors cursor-pointer"
                        >
                          {expandedPilgrimId === record.id ? 'বন্ধ' : 'বিস্তারিত'}
                        </button>
                      </div>
                    </div>
                    {expandedPilgrimId === record.id && (
                      <div className="border-t border-stone-200 bg-stone-50/70 p-4 sm:p-5">
                        {expenseItems.length === 0 ? (
                          <p className="text-sm text-stone-500">এই রেকর্ডে আলাদা খরচের খাতের বিবরণ নেই।</p>
                        ) : (
                          <div className="divide-y divide-stone-200">
                            {expenseItems.map((item) => (
                              <div key={item.id} className="py-2.5 flex flex-wrap items-center justify-between gap-2 text-sm">
                                <div>
                                  <span className="mr-2 inline-flex rounded-md bg-white border border-stone-200 px-1.5 py-0.5 text-[10px] font-bold text-stone-600">{getPilgrimExpenseCategoryLabel(item)}</span>
                                  {item.title !== getPilgrimExpenseCategoryLabel(item) && <span className="font-semibold text-stone-800">{item.title}</span>}
                                  {item.note && <span className="ml-2 text-xs text-stone-500">{item.note}</span>}
                                  {item.date && <span className="ml-2 text-xs text-stone-400">{item.date}</span>}
                                  {item.voucherNo && <span className="ml-2 text-xs font-semibold text-stone-600">ভাউচার নং: {item.voucherNo}</span>}
                                  {isSafeManualReceiptDataUrl(item.receiptDataUrl) && (
                                    <button
                                      type="button"
                                      onClick={() => setReceiptViewer({ url: item.receiptDataUrl!, fileName: item.receiptFileName, title: item.title, amount: Number(item.amount) || 0, date: item.date })}
                                      className="ml-2 text-xs font-semibold text-emerald-800 underline cursor-pointer"
                                    >
                                      ভাউচার দেখুন
                                    </button>
                                  )}
                                </div>
                                <span className="font-bold text-rose-700 tabular-nums">{formatBDT(Number(item.amount) || 0)}</span>
                              </div>
                            ))}
                            <div className="pt-3 flex justify-between gap-2 font-extrabold text-stone-900">
                              <span>মোট</span>
                              <span className="text-rose-700 tabular-nums">{formatBDT(getPilgrimExpenseAmount(record))}</span>
                            </div>
                          </div>
                        )}
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* ======================================================== */}
      {/* SUB-TAB 1: চলমান আর্থিক রিপোর্ট (Compact Active Packages) */}
      {/* ======================================================== */}
      {activeTab === 'overview' && (
        <section
          aria-labelledby="finance-active-report-heading"
          className="bg-white rounded-2xl border border-stone-200 shadow-xs overflow-hidden"
        >
          {/* Compact Header + Filters + Print */}
          <div className="px-4 py-3.5 border-b border-stone-200 bg-[#0d221c] text-white flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            <div className="flex items-center gap-2 min-w-0">
              <Package className="w-4 h-4 text-[#DCB473] shrink-0" />
              <h3
                id="finance-active-report-heading"
                className="text-sm sm:text-base font-black text-white truncate"
              >
                চলমান আর্থিক রিপোর্ট
              </h3>
              <span className="px-2 py-0.5 rounded-full bg-white/10 text-[#DCB473] text-[11px] font-bold shrink-0">
                {filteredPackageReports.length}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => setReportYearFilter('all')}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-colors cursor-pointer ${
                  reportYearFilter === 'all'
                    ? 'bg-[#DCB473] text-[#0d221c]'
                    : 'bg-white/10 text-stone-200 hover:bg-white/20'
                }`}
              >
                সব
              </button>
              {availableReportYears.map((yr) => (
                <button
                  key={yr}
                  type="button"
                  onClick={() => setReportYearFilter(yr)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-colors cursor-pointer ${
                    reportYearFilter === yr
                      ? 'bg-[#DCB473] text-[#0d221c]'
                      : 'bg-white/10 text-stone-200 hover:bg-white/20'
                  }`}
                >
                  {yr}
                </button>
              ))}

              <span className="w-px h-4 bg-white/15 mx-0.5 hidden sm:inline-block" />

              {(
                [
                  { id: 'all', label: 'সব' },
                  { id: 'hajj', label: 'হজ' },
                  { id: 'umrah', label: 'ওমরাহ্' }
                ] as const
              ).map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setReportTypeFilter(t.id)}
                  className={`px-2 py-1 rounded-lg text-[11px] font-bold transition-colors cursor-pointer ${
                    reportTypeFilter === t.id
                      ? 'bg-emerald-500 text-white'
                      : 'bg-white/10 text-stone-200 hover:bg-white/20'
                  }`}
                >
                  {t.label}
                </button>
              ))}

              <button
                type="button"
                onClick={() => window.print()}
                className="ml-0.5 px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-white text-[11px] font-bold inline-flex items-center gap-1 transition-colors cursor-pointer print:hidden"
                title="প্রিন্ট"
              >
                <Printer className="w-3 h-3" />
                <span className="hidden sm:inline">প্রিন্ট</span>
              </button>
            </div>
          </div>

          {/* Compact Totals Bar */}
          {filteredPackageReports.length > 0 && (
            <div className="px-4 py-2.5 bg-stone-50 border-b border-stone-200 grid grid-cols-3 sm:grid-cols-5 gap-2 text-xs tabular-nums">
              <div>
                <span className="text-[10px] text-stone-500 block font-semibold">হাজী</span>
                <b className="font-black text-[#0d221c]">{filteredReportTotals.pilgrims}</b>
              </div>
              <div>
                <span className="text-[10px] text-stone-500 block font-semibold">ধার্য</span>
                <b className="font-black text-stone-800">{formatBDT(filteredReportTotals.contract)}</b>
              </div>
              <div>
                <span className="text-[10px] text-emerald-700 block font-semibold">জমা</span>
                <b className="font-black text-emerald-700">{formatBDT(filteredReportTotals.deposited)}</b>
              </div>
              <div>
                <span className="text-[10px] text-rose-700 block font-semibold">বকেয়া</span>
                <b className="font-black text-rose-700">{formatBDT(filteredReportTotals.due)}</b>
              </div>
              <div>
                <span className="text-[10px] text-amber-800 block font-semibold">ব্যয়</span>
                <b className="font-black text-amber-800">{formatBDT(filteredReportTotals.expense)}</b>
              </div>
            </div>
          )}

          {/* Compact Ongoing Package Cards */}
          {filteredPackageReports.length === 0 ? (
            <div className="p-6 text-center text-xs font-bold text-stone-400">
              কোনো চলমান প্যাকেজ নেই
            </div>
          ) : (
            <div className="p-3.5 sm:p-4 grid grid-cols-1 md:grid-cols-2 gap-3">
              {filteredPackageReports.map((pkg) => {
                const pkgRate =
                  pkg.totalContract > 0
                    ? Math.min(100, Math.round((pkg.totalDeposited / pkg.totalContract) * 100))
                    : 0;
                const isHajj = pkg.type === 'hajj';

                return (
                  <button
                    key={pkg.key}
                    type="button"
                    onClick={() => {
                      setActiveTab(pkg.type);
                      setFinViewMode('drill');
                      setFinDrillYear(pkg.year);
                      setFinDrillGroup(pkg.isRealGroup ? pkg.packageName : null);
                      setSearchTerm('');
                    }}
                    className={`w-full text-left rounded-2xl border p-3.5 space-y-2.5 transition-all hover:shadow-sm cursor-pointer ${
                      isHajj
                        ? 'border-amber-200 hover:border-amber-400 bg-white'
                        : 'border-emerald-200 hover:border-emerald-400 bg-white'
                    }`}
                  >
                    {/* Title Row */}
                    <div className="flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 mb-1">
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                              isHajj
                                ? 'bg-amber-100 text-amber-900'
                                : 'bg-emerald-100 text-emerald-800'
                            }`}
                          >
                            {isHajj ? 'হজ' : 'ওমরাহ্'}
                          </span>
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#0d221c] text-[#DCB473]">
                            <Calendar className="w-2.5 h-2.5" />
                            {pkg.year}
                          </span>
                        </div>
                        <h4 className="text-sm font-black text-[#0d221c] truncate">
                          {pkg.packageName}
                        </h4>
                      </div>

                      <div className="shrink-0 text-right">
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-stone-100 text-[#0d221c] text-xs font-black tabular-nums">
                          {pkg.pilgrimCount}
                          {pkg.maxCapacity ? `/${pkg.maxCapacity}` : ''}
                        </span>
                      </div>
                    </div>

                    {/* 4-Number Grid */}
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 text-[11px] tabular-nums">
                      <div className="bg-stone-50 rounded-lg px-2 py-1.5">
                        <span className="block text-[10px] text-stone-500">ধার্য</span>
                        <b className="font-black text-stone-900 block truncate">
                          {formatBDT(pkg.totalContract)}
                        </b>
                      </div>
                      <div className="bg-emerald-50/80 rounded-lg px-2 py-1.5">
                        <span className="block text-[10px] text-emerald-700">জমা</span>
                        <b className="font-black text-emerald-700 block truncate">
                          {formatBDT(pkg.totalDeposited)}
                        </b>
                      </div>
                      <div className="bg-rose-50/80 rounded-lg px-2 py-1.5">
                        <span className="block text-[10px] text-rose-700">বকেয়া</span>
                        <b className="font-black text-rose-700 block truncate">
                          {formatBDT(pkg.totalDue)}
                        </b>
                      </div>
                      <div className="bg-amber-50/80 rounded-lg px-2 py-1.5">
                        <span className="block text-[10px] text-amber-800">ব্যয়</span>
                        <b className="font-black text-amber-800 block truncate">
                          {formatBDT(pkg.totalExpense)}
                        </b>
                      </div>
                    </div>

                    {/* Slim Progress Bar */}
                    <div className="flex items-center gap-2">
                      <div className="flex-1 h-1.5 bg-stone-100 rounded-full overflow-hidden">
                        <div
                          className="h-full bg-emerald-600 rounded-full transition-all"
                          style={{ width: `${pkgRate}%` }}
                        />
                      </div>
                      <span className="text-[11px] font-bold text-[#0d221c] tabular-nums shrink-0">
                        {pkgRate}%
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* ======================================================== */}
      {/* SUB-TAB 2: মূল হজ লেজার (Main Hajj) & SUB-TAB 3: ওমরাহ্  */}
      {/* ======================================================== */}
      {(activeTab === 'hajj' || activeTab === 'umrah') && (
        <div className="space-y-4">

          {/* Unsynced Active Pilgrims Banner */}
          {unimportedForActiveLedger.length > 0 && !isSubAdmin && !isEmployee && (
            <div className="bg-amber-50 border-2 border-amber-300 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-start gap-2.5">
                <AlertCircle className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
                <div>
                  <p className="text-xs sm:text-sm font-extrabold text-amber-950">
                    &ldquo;হাজী নিবন্ধন&rdquo; তালিকায় {unimportedForActiveLedger.length} জন নিবন্ধিত {activeTab === 'umrah' ? 'ওমরাহ্' : 'মূল হজ'} যাত্রী আছেন যাদের হিসাব এখনো এই লেজারে যুক্ত নেই।
                  </p>
                  <p className="text-[11px] text-amber-800 mt-0.5">
                    {unimportedForActiveLedger.slice(0, 4).map((i) => i.nameBn || i.name).join(', ')}
                    {unimportedForActiveLedger.length > 4 ? ` এবং আরও ${unimportedForActiveLedger.length - 4} জন` : ''}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => syncAllHajisToFinance()}
                className="px-4 py-2 bg-[#0B3D2E] hover:bg-[#0B3D2E] text-[#C9A24B] text-xs font-extrabold rounded-xl flex items-center gap-1.5 shrink-0 cursor-pointer shadow-xs"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>এখনই লেজারে যুক্ত করুন</span>
              </button>
            </div>
          )}

          {/* STEP 2: রেজিস্ট্রেশনের সাল নির্বাচন */}
          {finViewMode === 'drill' && finDrillYear === null && (
            <div className="bg-white p-6 sm:p-8 rounded-3xl border border-stone-200 shadow-sm space-y-6 animate-in fade-in duration-150">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-stone-100">
                <h3 className="text-xl sm:text-2xl font-black text-[#0B3D2E]">
                  {activeTab === 'hajj' ? 'মূল হজ' : 'ওমরাহ্ হজ'} — সাল নির্বাচন
                </h3>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4 max-w-3xl">
                {availableFinYears.map(({ year, count, totalContract, totalDeposited, totalDue }) => (
                  <div
                    key={year}
                    onClick={() => {
                      setFinDrillYear(year);
                      setFinDrillGroup(null);
                    }}
                    className="group bg-gradient-to-br from-stone-50 to-white hover:from-amber-50/50 hover:to-white border-2 border-stone-200 hover:border-[#C9A24B] p-5 rounded-2xl shadow-xs hover:shadow-md transition-all cursor-pointer flex flex-col justify-between"
                  >
                    <div>
                      <div className="flex items-center justify-between mb-2">
                        <Calendar className="w-6 h-6 text-[#C9A24B]" />
                        <span className="px-2.5 py-0.5 rounded-full bg-[#0B3D2E] text-[#C9A24B] text-xs font-mono font-bold">
                          {count} জন যাত্রী
                        </span>
                      </div>
                      <h4 className="text-lg font-black text-[#0B3D2E] group-hover:text-amber-800">
                        {year} সাল (১৪৪৭ হি.)
                      </h4>
                      <p className="text-[11px] text-stone-500 mt-1">
                        {activeTab === 'hajj' ? 'মূল হজ সেশন লেজার' : 'ওমরাহ্ হজ সেশন লেজার'}
                      </p>

                      <div className="mt-3 pt-2.5 border-t border-stone-100 text-[11px] space-y-1">
                        <div className="flex justify-between text-stone-600">
                          <span>নির্ধারিত মোট:</span>
                          <b className="text-stone-900">{formatBDT(totalContract)}</b>
                        </div>
                        <div className="flex justify-between text-emerald-700">
                          <span>পরিশোধিত জমা:</span>
                          <b>{formatBDT(totalDeposited)}</b>
                        </div>
                        <div className="flex justify-between text-rose-700">
                          <span>মোট ডিউ:</span>
                          <b>{formatBDT(totalDue)}</b>
                        </div>
                      </div>
                    </div>

                    <div className="mt-4 pt-3 border-t border-stone-100 flex items-center justify-between text-xs font-bold text-stone-700 group-hover:text-[#0B3D2E]">
                      <span>রেজিস্ট্রেশনকৃত গ্রুপ দেখুন</span>
                      <span className="group-hover:translate-x-1 transition-transform">➔</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* STEP 3: রেজিস্ট্রেশনকৃত কাফেলা গ্রুপ নির্বাচন */}
          {finViewMode === 'drill' && finDrillYear !== null && finDrillGroup === null && (
            <div className="bg-white p-6 sm:p-8 rounded-3xl border border-stone-200 shadow-sm space-y-6 animate-in fade-in duration-150">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-stone-100">
                <h3 className="text-xl sm:text-2xl font-black text-[#0B3D2E]">
                  {activeTab === 'hajj' ? 'মূল হজ' : 'ওমরাহ্ হজ'} ({finDrillYear}) — গ্রুপ নির্বাচন
                </h3>

                <div className="flex items-center gap-2 self-start sm:self-auto">
                  <button
                    type="button"
                    onClick={() => {
                      setFinDrillYear(null);
                      setFinDrillGroup(null);
                    }}
                    className="px-3.5 py-2 rounded-xl bg-stone-100 hover:bg-stone-200 text-stone-700 font-bold text-xs flex items-center gap-1.5 transition-colors cursor-pointer"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" />
                    <span>← সাল পরিবর্তন</span>
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {availableFinGroups.map((grp) => {
                  const hasPilgrims = grp.count > 0;
                  const grpPendingCount = grp.records.reduce(
                    (sum, rec) => sum + (rec.payments || []).filter((p) => p.status === 'pending').length,
                    0
                  );
                  return (
                    <div
                      key={grp.groupName}
                      onClick={() => setFinDrillGroup(grp.groupName)}
                      className={`group p-5 rounded-2xl border-2 transition-all cursor-pointer flex flex-col justify-between ${
                        grpPendingCount > 0
                          ? 'bg-gradient-to-br from-amber-50/70 via-white to-emerald-50/30 border-amber-400 hover:border-[#0B3D2E] shadow-xs hover:shadow-md'
                          : hasPilgrims
                          ? 'bg-gradient-to-br from-emerald-50/70 via-white to-purple-50/30 border-emerald-400 hover:border-[#0B3D2E] shadow-xs hover:shadow-md'
                          : 'bg-stone-50/80 border-stone-200 hover:border-stone-300'
                      }`}
                    >
                      <div>
                        <div className="flex items-center justify-between gap-1.5 mb-2 flex-wrap">
                          <span className="font-mono text-xs font-bold text-[#0B3D2E] bg-white px-2.5 py-1 rounded-lg border border-stone-200 shadow-2xs">
                            {grp.groupName}
                          </span>
                          <div className="flex items-center gap-1">
                            {grpPendingCount > 0 && (
                              <span className="text-[10px] font-extrabold px-2 py-0.5 rounded-full bg-amber-500 text-white">
                                {grpPendingCount} পেন্ডিং
                              </span>
                            )}
                            <span
                              className={`text-xs font-bold px-2.5 py-0.5 rounded-full ${
                                hasPilgrims
                                  ? 'bg-emerald-600 text-white font-mono'
                                  : 'bg-stone-200 text-stone-600'
                              }`}
                            >
                              {grp.count} জন হাজী
                            </span>
                          </div>
                        </div>

                        <h4 className="text-base font-black text-stone-900 group-hover:text-emerald-800">
                          {grp.groupName}
                        </h4>
                        <p className="text-xs text-stone-600 mt-1">
                          মোয়াল্লেম / গাইড: <b>{grp.leader}</b>
                        </p>
                        <p className="text-[11px] text-stone-500 mt-0.5">
                          সফর: {grp.departureDate} · আসন: {grp.maxCapacity} জন
                        </p>

                        <div className="mt-3 pt-2.5 border-t border-stone-200/60 text-xs space-y-1">
                          <div className="flex justify-between text-stone-700">
                            <span>১. নির্ধারিত টাকা:</span>
                            <b className="font-black text-stone-900">{formatBDT(grp.totalContract)}</b>
                          </div>
                          <div className="flex justify-between text-emerald-800">
                            <span>২. পরিশোধিত টাকা:</span>
                            <b className="font-black text-emerald-700">{formatBDT(grp.totalDeposited)}</b>
                          </div>
                          <div className="flex justify-between text-rose-800">
                            <span>৩. ডিউ টাকা:</span>
                            <b className="font-black text-rose-700">{formatBDT(grp.totalDue)}</b>
                          </div>
                        </div>
                      </div>

                      <div className="mt-4 pt-3 border-t border-stone-200/60 flex items-center justify-between text-xs font-extrabold text-[#0B3D2E]">
                        <span>গ্রুপের লেজার ও হাজীদের হিসাব</span>
                        <span className="group-hover:translate-x-1 transition-transform">➔</span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* STEP 4: Group Header & 3 Calculation Cards + Pilgrims Ledger */}
          {(finViewMode === 'flat' || (finDrillYear !== null && finDrillGroup !== null)) && (
            <div className="space-y-4">
              {/* Group Header Banner if in Drill Mode */}
              {finViewMode === 'drill' && finDrillGroup && (
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white p-4 rounded-2xl border border-stone-200 shadow-xs">
                  <div>
                    <div className="inline-flex items-center gap-1.5 px-3 py-0.5 rounded-full bg-[#0B3D2E] text-[#C9A24B] text-[11px] font-bold uppercase tracking-wide mb-1">
                      <CheckCircle2 className="w-3.5 h-3.5 text-[#C9A24B]" />
                      <span>ধাপ ৪: গ্রুপের আর্থিক সমীকরণ ও নিবন্ধিত হাজীদের লেজার</span>
                    </div>
                    <h3 className="text-base sm:text-lg font-black text-[#0B3D2E] flex items-center gap-2">
                      <span>গ্রুপ: {finDrillGroup}</span>
                      <span className="text-xs font-bold text-stone-600 bg-stone-100 px-2.5 py-0.5 rounded-lg border border-stone-200">
                        {activeTab === 'hajj' ? 'মূল হজ' : 'ওমরাহ্ হজ'} · {finDrillYear} সাল
                      </span>
                    </h3>
                  </div>

                  <div className="flex items-center gap-2 self-start sm:self-auto">
                    <button
                      type="button"
                      onClick={() => setFinDrillGroup(null)}
                      className="px-3.5 py-1.5 rounded-xl bg-stone-100 hover:bg-stone-200 text-stone-800 font-bold text-xs flex items-center gap-1.5 transition-colors cursor-pointer"
                    >
                      <ArrowLeft className="w-3.5 h-3.5" />
                      <span>← গ্রুপ পরিবর্তন</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setFinDrillYear(null);
                        setFinDrillGroup(null);
                      }}
                      className="px-3 py-1.5 rounded-xl bg-stone-100 hover:bg-stone-200 text-stone-700 font-bold text-xs transition-colors cursor-pointer"
                    >
                      সাল পরিবর্তন
                    </button>
                  </div>
                </div>
              )}

              {/* 3 Prominent Calculation Cards with Exact Requested Names */}
              {/* সূত্র: রেজিস্ট্রেশনকৃত টাকার পরিমাণ - পরিশোধিত টাকার পরিমাণ = ডিউ টাকার পরিমাণ */}
              <div className="bg-gradient-to-br from-white via-[#F8F9F7] to-white rounded-3xl p-5 sm:p-7 shadow-md border-2 border-[#C9A24B]/60 relative overflow-hidden space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-stone-200">
                  <div>
                    <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#0B3D2E] text-[#C9A24B] text-[11px] font-bold tracking-wide uppercase shadow-xs mb-1">
                      {activeTab === 'hajj' ? <Compass className="w-3.5 h-3.5 text-[#C9A24B]" /> : <Users className="w-3.5 h-3.5 text-[#C9A24B]" />}
                      <span>
                        {finViewMode === 'drill' && finDrillGroup
                          ? `${finDrillGroup} গ্রুপের লেজার সমীকরণ`
                          : (activeTab === 'hajj' ? 'মূল হজ নিবন্ধন ও বকেয়া লেজার সমীকরণ' : 'ওমরাহ্ নিবন্ধন ও বকেয়া লেজার সমীকরণ')}
                      </span>
                    </div>
                    <h3 className="text-lg sm:text-xl font-black text-[#0B3D2E]">
                      {finViewMode === 'drill' && finDrillGroup
                        ? `${finDrillGroup} — আর্থিক হিসাব`
                        : (activeTab === 'hajj' ? 'মূল হজ হিসাব' : 'ওমরাহ্ হজ হিসাব')}
                    </h3>
                  </div>

                  <div className="inline-flex items-center gap-2 bg-[#0B3D2E]/5 px-3.5 py-2 rounded-2xl border border-[#0B3D2E]/10 text-xs font-bold text-[#0B3D2E] self-start sm:self-auto">
                    <span>যাত্রী সংখ্যা:</span>
                    <span className="bg-[#0B3D2E] text-[#C9A24B] px-2.5 py-0.5 rounded-lg font-mono">
                      {displayedLedgerRecords.length} জন
                    </span>
                  </div>
                </div>

                {/* 3 Prominent Calculation Cards */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-stretch">
                  {/* ১. রেজিস্ট্রেশনকৃত টাকার পরিমাণ */}
                  <div className="bg-white p-5 rounded-2xl border-2 border-[#0B3D2E]/20 shadow-xs relative flex flex-col justify-between">
                    <div>
                      <div className="flex items-center justify-between mb-2">
                        <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-[#0B3D2E] uppercase tracking-wide">
                          <span className="w-5 h-5 rounded-full bg-[#0B3D2E] text-[#C9A24B] text-[11px] flex items-center justify-center font-bold">১</span>
                          <span>রেজিস্ট্রেশনকৃত টাকার পরিমাণ</span>
                        </span>
                        <span className="text-[10px] bg-stone-100 text-stone-600 font-semibold px-2 py-0.5 rounded-full">
                          ধার্যকৃত মোট টাকা
                        </span>
                      </div>
                      <p className="text-[11px] text-stone-500 mb-2">
                        {finViewMode === 'drill' && finDrillGroup
                          ? `${finDrillGroup} গ্রুপে হাজী রেজিস্ট্রেশনের সময় ধার্যকৃত টাকা`
                          : (activeTab === 'hajj' ? 'মূল হজ সকল হাজির রেজিস্ট্রেশনের সময় ধার্যকৃত টাকা' : 'ওমরাহ্ সকল হাজির রেজিস্ট্রেশনের সময় ধার্যকৃত টাকা')}
                      </p>
                      <div className="text-2xl sm:text-3xl font-black text-[#0B3D2E] tracking-tight">
                        {formatBDT(
                          finViewMode === 'drill' && currentFinGroupSummary
                            ? currentFinGroupSummary.totalContract
                            : (activeTab === 'hajj' ? summary.hajjTotalContract : summary.umrahTotalContract)
                        )}
                      </div>
                    </div>
                    <div className="mt-3 pt-3 border-t border-stone-100 flex items-center justify-between text-[11px] text-stone-500">
                      <span>যাত্রী সংখ্যা: {displayedLedgerRecords.length} জন</span>
                      <span className="font-bold text-stone-700">প্যাকেজ চুক্তি অনুযায়ী</span>
                    </div>
                  </div>

                  {/* ২. পরিশোধিত টাকার পরিমাণ */}
                  <div className="bg-emerald-50/50 p-5 rounded-2xl border-2 border-emerald-300 shadow-xs relative flex flex-col justify-between">
                    <div>
                      <div className="flex items-center justify-between mb-2">
                        <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-emerald-900 uppercase tracking-wide">
                          <span className="w-5 h-5 rounded-full bg-emerald-700 text-white text-[11px] flex items-center justify-center font-bold">২</span>
                          <span>পরিশোধিত টাকার পরিমাণ</span>
                        </span>
                        <span className="text-[10px] bg-emerald-100 text-emerald-800 font-bold px-2 py-0.5 rounded-full">
                          মোট আদায়কৃত
                        </span>
                      </div>
                      <p className="text-[11px] text-stone-500 mb-2">
                        যাত্রীদের থেকে এ পর্যন্ত ক্যাশ ও ব্যাংকে জমাকৃত মোট টাকা
                      </p>
                      <div className="text-2xl sm:text-3xl font-black text-emerald-700 tracking-tight">
                        {formatBDT(
                          finViewMode === 'drill' && currentFinGroupSummary
                            ? currentFinGroupSummary.totalDeposited
                            : (activeTab === 'hajj' ? summary.hajjTotalDeposited : summary.umrahTotalDeposited)
                        )}
                      </div>
                    </div>
                    <div className="mt-3 pt-3 border-t border-emerald-200/60 flex items-center justify-between text-[11px] text-stone-600">
                      <span>আদায় সম্পন্ন:</span>
                      <span className="font-bold text-emerald-800">
                        {(() => {
                          const contract = finViewMode === 'drill' && currentFinGroupSummary
                            ? currentFinGroupSummary.totalContract
                            : (activeTab === 'hajj' ? summary.hajjTotalContract : summary.umrahTotalContract);
                          const deposited = finViewMode === 'drill' && currentFinGroupSummary
                            ? currentFinGroupSummary.totalDeposited
                            : (activeTab === 'hajj' ? summary.hajjTotalDeposited : summary.umrahTotalDeposited);
                          return contract > 0 ? `${Math.round((deposited / contract) * 100)}% পরিশোধিত` : '০%';
                        })()}
                      </span>
                    </div>
                  </div>

                  {/* ৩. ডিউ টাকার পরিমাণ */}
                  <div className="bg-rose-50/60 p-5 rounded-2xl border-2 border-rose-300 shadow-xs relative flex flex-col justify-between">
                    <div>
                      <div className="flex items-center justify-between mb-2">
                        <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-rose-900 uppercase tracking-wide">
                          <span className="w-5 h-5 rounded-full bg-rose-600 text-white text-[11px] flex items-center justify-center font-bold">৩</span>
                          <span>ডিউ টাকার পরিমাণ</span>
                        </span>
                        <span className="text-[10px] bg-rose-100 text-rose-800 font-bold px-2 py-0.5 rounded-full">
                          মোট বকেয়া
                        </span>
                      </div>
                      <p className="text-[11px] text-stone-500 mb-2">
                        রেজিস্ট্রেশনকৃত টাকা − পরিশোধিত টাকা = মোট ডিউ
                      </p>
                      <div className="text-2xl sm:text-3xl font-black text-rose-600 tracking-tight">
                        {formatBDT(
                          finViewMode === 'drill' && currentFinGroupSummary
                            ? currentFinGroupSummary.totalDue
                            : (activeTab === 'hajj' ? summary.hajjTotalDue : summary.umrahTotalDue)
                        )}
                      </div>
                    </div>
                    <div className="mt-3 pt-3 border-t border-rose-200/60 flex items-center justify-between text-[11px] text-stone-600">
                      <span>বকেয়া অনুপাত:</span>
                      <span className="font-bold text-rose-700">
                        {(() => {
                          const contract = finViewMode === 'drill' && currentFinGroupSummary
                            ? currentFinGroupSummary.totalContract
                            : (activeTab === 'hajj' ? summary.hajjTotalContract : summary.umrahTotalContract);
                          const due = finViewMode === 'drill' && currentFinGroupSummary
                            ? currentFinGroupSummary.totalDue
                            : (activeTab === 'hajj' ? summary.hajjTotalDue : summary.umrahTotalDue);
                          return contract > 0 ? `${Math.round((due / contract) * 100)}% অবশিষ্ট` : '০%';
                        })()}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Formula Badge Footer */}
                {(() => {
                  const contract = finViewMode === 'drill' && currentFinGroupSummary
                    ? currentFinGroupSummary.totalContract
                    : (activeTab === 'hajj' ? summary.hajjTotalContract : summary.umrahTotalContract);
                  const deposited = finViewMode === 'drill' && currentFinGroupSummary
                    ? currentFinGroupSummary.totalDeposited
                    : (activeTab === 'hajj' ? summary.hajjTotalDeposited : summary.umrahTotalDeposited);
                  const due = finViewMode === 'drill' && currentFinGroupSummary
                    ? currentFinGroupSummary.totalDue
                    : (activeTab === 'hajj' ? summary.hajjTotalDue : summary.umrahTotalDue);

                  return (
                    <div className="p-3 bg-stone-100/90 rounded-2xl border border-stone-200/90 flex flex-wrap items-center justify-between gap-3 text-xs">
                      <div className="flex flex-wrap items-center gap-2 text-stone-700 font-semibold">
                        <span className="font-bold text-[#0B3D2E]">হিসাব সূত্র:</span>
                        <span className="bg-white px-2.5 py-1 rounded-lg border border-stone-200 font-bold text-[#0B3D2E]">
                          রেজিস্ট্রেশনকৃত টাকার পরিমাণ ({formatBDT(contract)})
                        </span>
                        <span className="text-stone-500 font-black">−</span>
                        <span className="bg-white px-2.5 py-1 rounded-lg border border-emerald-200 text-emerald-700 font-bold">
                          পরিশোধিত টাকার পরিমাণ ({formatBDT(deposited)})
                        </span>
                        <span className="text-stone-500 font-black">=</span>
                        <span className="bg-rose-50 px-2.5 py-1 rounded-lg border border-rose-300 text-rose-700 font-black">
                          ডিউ টাকার পরিমাণ ({formatBDT(due)})
                        </span>
                      </div>
                      <span className="text-[11px] text-stone-500 italic">
                        {finViewMode === 'drill' && finDrillGroup ? `${finDrillGroup} গ্রুপ অনুযায়ী স্বয়ংক্রিয় সমন্বিত` : 'স্বয়ংক্রিয় সমন্বিত লেজার'}
                      </span>
                    </div>
                  );
                })()}
              </div>

              {/* Pilgrims Table / Cards */}
              {displayedLedgerRecords.length === 0 ? (
                <div className="bg-white p-12 rounded-2xl border border-stone-200 text-center space-y-3">
                  <AlertCircle className="w-10 h-10 text-stone-300 mx-auto" />
                  <h4 className="font-bold text-stone-700">
                    {activeTab === 'hajj' ? 'কোনো মূল হজ যাত্রী নেই' : 'কোনো ওমরাহ্ যাত্রী নেই'}
                  </h4>
                  {unimportedForActiveLedger.length > 0 && !isSubAdmin && !isEmployee && (
                    <button
                      type="button"
                      onClick={() => syncAllHajisToFinance()}
                      className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#0B3D2E] hover:bg-[#0B3D2E] text-[#C9A24B] text-xs font-bold rounded-xl cursor-pointer shadow-xs"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      <span>{unimportedForActiveLedger.length} জন নিবন্ধিত যাত্রী লেজারে যুক্ত করুন</span>
                    </button>
                  )}
                </div>
              ) : (
                <div className="space-y-3">
                  {displayedLedgerRecords.map((record) => {
                    const isExpanded = expandedPilgrimId === record.id;
                return (
                  <div
                    key={record.id}
                    className="bg-white rounded-2xl border border-stone-200 shadow-xs hover:border-[#C9A24B]/50 transition-all overflow-hidden"
                  >
                    {/* Row Summary */}
                    <div className="p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                      {/* Left: Pilgrim Basic Info */}
                      <div className="flex items-start gap-3.5">
                        {(() => {
                          const rowPhoto = getPilgrimPhotoForFinance(record);
                          const rowEnglishName = getPilgrimEnglishName(record);
                          return (
                            <>
                              <button
                                type="button"
                                onClick={() => setProfilePilgrim(record)}
                                className={`w-12 h-12 rounded-xl overflow-hidden flex items-center justify-center shrink-0 cursor-pointer border shadow-2xs ${
                                  record.hajiType === 'hajj'
                                    ? 'bg-amber-50 text-amber-900 border-amber-200'
                                    : 'bg-emerald-50 text-emerald-900 border-emerald-200'
                                }`}
                                title="হাজীর সম্পূর্ণ প্রোফাইল দেখতে ক্লিক করুন"
                              >
                                {rowPhoto ? (
                                  <img
                                    src={rowPhoto}
                                    alt={rowEnglishName}
                                    className="w-full h-full object-cover"
                                  />
                                ) : (
                                  <User className="w-5 h-5 opacity-70" />
                                )}
                              </button>

                              <div>
                                <div className="flex flex-wrap items-center gap-2">
                                  <button
                                    type="button"
                                    onClick={() => setProfilePilgrim(record)}
                                    className="font-extrabold text-stone-900 text-base hover:text-emerald-700 hover:underline cursor-pointer text-left flex items-center gap-1.5 group uppercase"
                                    title="হাজীর সম্পূর্ণ প্রোফাইল, তথ্য ও মানি রিসিট দেখতে ক্লিক করুন"
                                  >
                                    <span>{rowEnglishName}</span>
                                    <ExternalLink className="w-3.5 h-3.5 text-stone-400 group-hover:text-emerald-700" />
                                  </button>
                                  <span
                                    className={`text-[10px] font-bold px-2 py-0.5 rounded-md border ${
                                      record.hajiType === 'hajj'
                                        ? 'bg-amber-50 text-amber-900 border-amber-200'
                                        : 'bg-emerald-50 text-emerald-900 border-emerald-200'
                                    }`}
                                  >
                                    {record.hajiType === 'hajj' ? 'হজ' : 'ওমরাহ'}
                                  </span>
                            <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded-md bg-stone-100 text-stone-600 border border-stone-200">
                              {getUnifiedHajiId(record)}
                            </span>
                            <span
                              className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                                record.paymentStatus === 'paid'
                                  ? 'bg-emerald-100 text-emerald-800 border border-emerald-300'
                                  : record.paymentStatus === 'partial'
                                  ? 'bg-amber-100 text-amber-800 border border-amber-300'
                                  : 'bg-rose-100 text-rose-800 border border-rose-300'
                              }`}
                            >
                              {record.paymentStatus === 'paid'
                                ? 'পরিশোধিত'
                                : record.paymentStatus === 'partial'
                                ? 'আংশিক জমা'
                                : 'বকেয়া'}
                            </span>
                            {record.isApproved === false && (
                              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-100 text-amber-900 border border-amber-300 flex items-center gap-1">
                                <Clock className="w-3 h-3" />
                                <span>পেন্ডিং (অ্যাপ্রুভ বাকি)</span>
                              </span>
                            )}
                            {record.payments.some((p) => p.status === 'pending') && (
                              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-100 text-amber-900 border border-amber-300 flex items-center gap-1">
                                <Clock className="w-3 h-3" />
                                <span>পেমেন্ট অ্যাপ্রুভাল পেন্ডিং ({record.payments.filter((p) => p.status === 'pending').length})</span>
                              </span>
                            )}
                          </div>

                          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-stone-500 mt-1">
                            <span className="flex items-center gap-1">
                              <Phone className="w-3 h-3 text-stone-400" />
                              <span>{record.phone}</span>
                            </span>
                            {record.passportNo && (
                              <span className="flex items-center gap-1 font-mono">
                                <span>পাসপোর্ট:</span>
                                <b>{record.passportNo}</b>
                              </span>
                            )}
                            <span className="text-stone-400">|</span>
                            <span className="text-stone-600 font-medium">{record.packageName}</span>
                          </div>
                        </div>
                            </>
                          );
                        })()}
                      </div>

                      {/* Middle: Financial Metrics (Exact requested 1. রেজিস্ট্রেশনকৃত, 2. পরিশোধিত, 3. ডিউ) */}
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-center sm:text-right bg-stone-50 p-2.5 rounded-xl border border-stone-100">
                        <div>
                          <span className="text-[10px] text-stone-500 block font-semibold">১. রেজিস্ট্রেশনকৃত টাকা</span>
                          <span className="font-bold text-stone-900 text-xs sm:text-sm">
                            {formatBDT(record.finalTotalAmount)}
                          </span>
                        </div>
                        <div>
                          <span className="text-[10px] text-emerald-700 block font-semibold">২. পরিশোধিত টাকা</span>
                          <span className="font-bold text-emerald-700 text-xs sm:text-sm">
                            {formatBDT(record.totalDeposited)}
                          </span>
                        </div>
                        <div>
                          <span className="text-[10px] text-rose-600 block font-semibold">৩. ডিউ টাকা</span>
                          <span className={`font-bold text-xs sm:text-sm ${record.dueAmount > 0 ? 'text-rose-600' : 'text-stone-400'}`}>
                            {formatBDT(record.dueAmount)}
                          </span>
                        </div>
                        <div>
                          <span className="text-[10px] text-stone-400 block font-semibold">ব্যয় / নিট লাভ</span>
                          <span
                            className={`font-black text-xs sm:text-sm ${
                              record.netProfit >= 0 ? 'text-emerald-700' : 'text-rose-600'
                            }`}
                          >
                            {formatBDT(record.netProfit)}
                          </span>
                        </div>
                      </div>

                      {/* Right: Actions */}
                      <div className="flex items-center justify-end gap-1.5 flex-wrap shrink-0">
                        <EditLogBadge
                          targetId={record.id}
                          secondaryIds={[record.inquiryId, record.registrationRef]}
                          targetTitle={record.hajiName}
                          compact
                        />
                        <button
                          onClick={() => setProfilePilgrim(record)}
                          className="px-2.5 py-1.5 bg-stone-900 hover:bg-stone-800 text-white rounded-lg text-xs font-semibold flex items-center gap-1 transition-colors cursor-pointer shadow-xs"
                          title="হাজীর সম্পূর্ণ প্রোফাইল ও বিবরণী দেখুন"
                        >
                          <User className="w-3.5 h-3.5 text-stone-300" />
                          <span>প্রোফাইল</span>
                        </button>

                        {canApproveRecords && record.isApproved === false && (
                          <button
                            type="button"
                            onClick={() => approveHajiFinanceRecord(record.id)}
                            className="px-2.5 py-1.5 bg-emerald-700 hover:bg-emerald-800 text-white rounded-lg text-xs font-bold flex items-center gap-1 transition-colors cursor-pointer shadow-xs"
                            title="কর্মচারীর ইনপুটকৃত হিসাব অনুমোদন করুন"
                          >
                            <Check className="w-3.5 h-3.5" />
                            <span>অনুমোদন দিন</span>
                          </button>
                        )}

                        {(canSubAdminAdd('finance') || (!isEmployee && canSubAdminEdit('finance'))) && (
                          <button
                            onClick={() => handleOpenPaymentModal(record)}
                            className="px-2.5 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-semibold flex items-center gap-1 transition-colors cursor-pointer shadow-xs"
                            title="টাকা জমা নিন / পেমেন্ট এন্ট্রি"
                          >
                            <CreditCard className="w-3.5 h-3.5" />
                            <span>পেমেন্ট জমা</span>
                          </button>
                        )}

                        {canEditRecord('finance', record.isApproved !== false) && (
                          <button
                            type="button"
                            onClick={() => handleOpenFinanceEditModal(record)}
                            className="px-2.5 py-1.5 bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-200 rounded-lg text-xs font-semibold flex items-center gap-1 transition-colors cursor-pointer"
                            title="রেজিস্ট্রেশন ফি, ছাড় ও মোট জমার হিসাব এডিট করুন (উভয় শীটে আপডেট হবে)"
                          >
                            <Calculator className="w-3.5 h-3.5 text-amber-700" />
                            <span>হিসাব এডিট</span>
                          </button>
                        )}

                        {canEditRecord('finance', record.isApproved !== false) && (
                          <button
                            onClick={() => handleOpenExpenseModal(record)}
                            className="px-2.5 py-1.5 bg-stone-100 hover:bg-stone-200 text-stone-800 rounded-lg text-xs font-semibold flex items-center gap-1 transition-colors cursor-pointer"
                            title="এই হাজীর খরচের খাতসমূহ সম্পাদন করুন"
                          >
                            <Edit2 className="w-3.5 h-3.5 text-stone-600" />
                            <span>খরচ এডিট</span>
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={() => {
                            setPrintPaymentId(null);
                            setPrintReceiptViewMode('receipt');
                            setPrintPilgrim(record);
                          }}
                          className="p-1.5 bg-stone-100 hover:bg-stone-200 text-stone-700 rounded-lg text-xs transition-colors cursor-pointer"
                          title="মানি রিসিট (A4 ডুয়াল কপি) প্রিন্ট"
                        >
                          <Printer className="w-4 h-4" />
                        </button>

                        {canDeleteRecord('finance', record.isApproved !== false) ? (
                          <button
                            onClick={() => {
                              requestConfirm({
                                title: 'হিসাব মুছে ফেলতে নিশ্চিত?',
                                message: `আপনি কি "${record.hajiName}"-এর হিসাব রেকর্ডটি নিশ্চিতভাবে মুছে ফেলতে চান?`,
                                onConfirm: () => deleteHajiFinanceRecord(record.id)
                              });
                            }}
                            className="p-1.5 bg-rose-50 hover:bg-rose-100 text-rose-600 rounded-lg text-xs transition-colors cursor-pointer"
                            title="মুছে ফেলুন"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        ) : isEmployee && record.isApproved !== false ? (
                          <span
                            className="p-1.5 bg-stone-100 text-stone-500 rounded-lg text-xs inline-flex items-center gap-1"
                            title="অ্যাডমিন কর্তৃক অনুমোদিত তথ্য কর্মচারী ডিলিট বা পরিবর্তন করতে পারবেন না"
                          >
                            <Lock className="w-3.5 h-3.5" />
                          </span>
                        ) : null}

                        <button
                          onClick={() => setExpandedPilgrimId(isExpanded ? null : record.id)}
                          className="p-1.5 text-stone-400 hover:text-stone-700 rounded-lg cursor-pointer transition-colors"
                          title="খরচের বিস্তারিত ও পেমেন্ট হিস্ট্রি দেখুন"
                        >
                          {isExpanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                        </button>
                      </div>
                    </div>

                    {/* Always-Visible Deposit Dates, Amounts & Small Receipt Thumbnails (or 'অফিসে জমা') */}
                    {(() => {
                      const linkedInq = findLinkedInquiryForFinance(record);
                      const rowPayments = getDisplayPaymentsForRecord(record);
                      if (rowPayments.length === 0) return null;
                      return (
                        <div className="px-4 sm:px-5 pb-3 pt-2 border-t border-stone-100 bg-stone-50/40 flex flex-wrap items-center gap-2 text-xs">
                          <span className="text-[11px] font-bold text-stone-600 flex items-center gap-1 shrink-0">
                            <Receipt className="w-3.5 h-3.5 text-emerald-700" />
                            <span>জমা ও রসিদ:</span>
                          </span>
                          {rowPayments.map((pmt, pmtIdx) => {
                            const eff = getEffectivePaymentReceipt(pmt, pmtIdx, linkedInq);
                            const isPdf = Boolean(
                              eff &&
                                (eff.mimeType === 'application/pdf' ||
                                  eff.url.startsWith('data:application/pdf'))
                            );
                            const isAdm =
                              pmtIdx === 0 &&
                              (!pmt.note ||
                                pmt.note.includes('রেজিস্ট্রেশন') ||
                                pmt.note.includes('অ্যাডমিশন'));

                            return (
                              <div
                                key={pmt.id || pmtIdx}
                                className={`inline-flex items-center gap-1.5 px-2 py-1 rounded-xl border bg-white shadow-2xs ${
                                  pmt.status === 'pending'
                                    ? 'border-amber-300'
                                    : pmt.status === 'rejected'
                                    ? 'border-rose-200 opacity-70'
                                    : 'border-stone-200'
                                }`}
                              >
                                <span className="text-[10px] font-bold text-stone-500">
                                  {isAdm ? '#১ অ্যাডমিশন' : `#${pmtIdx + 1}`}
                                </span>
                                <span className="text-[11px] font-mono text-stone-700">{pmt.date}</span>
                                <span
                                  className={`text-xs font-extrabold font-mono ${
                                    pmt.status === 'pending'
                                      ? 'text-amber-700'
                                      : pmt.status === 'rejected'
                                      ? 'text-stone-400 line-through'
                                      : 'text-emerald-700'
                                  }`}
                                >
                                  +{formatBDT(pmt.amount)}
                                </span>

                                {eff ? (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setReceiptViewer({
                                        url: eff.url,
                                        fileName: eff.fileName,
                                        title: `${record.hajiName} - মানি রিসিট (${pmt.voucherNo || pmt.date})`,
                                        amount: pmt.amount,
                                        date: pmt.date
                                      })
                                    }
                                    className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-lg bg-amber-50 hover:bg-amber-100 border border-amber-200 cursor-pointer transition-colors"
                                    title="মানি রিসিট বড় করে দেখুন"
                                  >
                                    {isPdf ? (
                                      <FileText className="w-4 h-4 text-rose-600" />
                                    ) : (
                                      <img
                                        src={eff.url}
                                        alt="রসিদ"
                                        className="w-6 h-6 object-cover rounded border border-amber-300 bg-white"
                                      />
                                    )}
                                    <span className="text-[10px] font-bold text-amber-900">
                                      {isPdf ? 'PDF' : 'রসিদ'}
                                    </span>
                                  </button>
                                ) : (
                                  <span className="px-1.5 py-0.5 rounded-md bg-stone-100 border border-stone-300 text-[10px] font-bold text-stone-700">
                                    অফিসে জমা
                                  </span>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      );
                    })()}

                    {/* Expandable Details: Per-Person Purpose Expense Items & Payment Records */}
                    {isExpanded && (
                      <div className="border-t border-stone-200 bg-stone-50/70 p-5 space-y-5">
                        {/* 1. Itemized Expenses Breakdown (কি কি পারপাজে খরচ হয়েছে) */}
                        <div>
                          <div className="flex items-center justify-between mb-2">
                            <h5 className="font-bold text-stone-800 text-xs sm:text-sm flex items-center gap-1.5">
                              <FileText className="w-4 h-4 text-[#C9A24B]" />
                              <span>এই যাত্রীর পেছনে খরচসমূহ (Itemized Expenses Breakdown)</span>
                            </h5>
                            <span className="text-xs font-bold text-stone-700">
                              মোট ব্যয়: <span className="text-rose-600 font-extrabold">{formatBDT(record.totalExpense)}</span>
                            </span>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                            {record.expenses.map((exp) => (
                              <div
                                key={exp.id}
                                className="bg-white p-2.5 rounded-xl border border-stone-200 text-xs flex justify-between items-start gap-2"
                              >
                                <div>
                                  <span className="font-bold text-stone-800 block">{exp.title}</span>
                                  {exp.note && <span className="text-[10px] text-stone-400 block">{exp.note}</span>}
                                </div>
                                <span className="font-bold text-rose-600 shrink-0">{formatBDT(exp.amount)}</span>
                              </div>
                            ))}
                          </div>
                        </div>

                        {/* 2. Payment Deposit History (জমা হওয়া টাকার কিস্তি তালিকা) */}
                        <div>
                          <div className="flex items-center justify-between mb-2">
                            <h5 className="font-bold text-stone-800 text-xs sm:text-sm flex items-center gap-1.5">
                              <Receipt className="w-4 h-4 text-emerald-600" />
                              <span>জমা হওয়া কিস্তিসমূহ (Deposit Records)</span>
                            </h5>
                            <span className="text-xs font-bold text-stone-700">
                              মোট অনুমোদিত জমা: <span className="text-emerald-700 font-extrabold">{formatBDT(record.totalDeposited)}</span>
                            </span>
                          </div>

                          {record.payments.length === 0 ? (
                            <div className="bg-white p-3 rounded-xl border border-stone-200 text-center text-xs text-stone-400">
                              এখনো কোনো টাকা জমা করা হয়নি।
                            </div>
                          ) : (
                            <div className="space-y-2">
                              {(() => {
                                const linkedInq = findLinkedInquiryForFinance(record);
                                return record.payments.map((pmt, pmtIdx) => {
                                  const effectiveReceipt = getEffectivePaymentReceipt(
                                    pmt,
                                    pmtIdx,
                                    linkedInq
                                  );
                                  const isReceiptPdf = Boolean(
                                    effectiveReceipt &&
                                      (effectiveReceipt.mimeType === 'application/pdf' ||
                                        effectiveReceipt.url.startsWith('data:application/pdf'))
                                  );
                                  const isAdmissionDeposit =
                                    pmtIdx === 0 &&
                                    (!pmt.note ||
                                      pmt.note.includes('রেজিস্ট্রেশন') ||
                                      pmt.note.includes('অ্যাডমিশন'));

                                  return (
                                    <div
                                      key={pmt.id}
                                      className="bg-white p-3 rounded-xl border border-stone-200 text-xs flex flex-wrap items-center justify-between gap-3 shadow-2xs"
                                    >
                                      <div className="flex flex-wrap items-center gap-2">
                                        <span className="px-2 py-0.5 rounded bg-[#0B3D2E]/10 text-[#0B3D2E] font-bold text-[10px]">
                                          {isAdmissionDeposit
                                            ? `#১ অ্যাডমিশন জমা`
                                            : `#${pmtIdx + 1} কিস্তি`}
                                        </span>
                                        <span className="font-bold text-stone-800">{pmt.date}</span>
                                        <span className="px-2 py-0.5 bg-stone-100 text-stone-700 rounded font-semibold text-[11px] border border-stone-200">
                                          {(pmt.method || 'cash').toUpperCase()}
                                        </span>
                                        {pmt.voucherNo && (
                                          <span className="font-mono text-stone-600 text-[11px]">
                                            ভাউচার: <b>{pmt.voucherNo}</b>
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
                                            ? 'অনুমোদনের অপেক্ষায়'
                                            : pmt.status === 'rejected'
                                            ? 'বাতিল'
                                            : 'অনুমোদিত'}
                                        </span>
                                        {pmt.submittedBy === 'haji' && (
                                          <span className="px-1.5 py-0.5 rounded bg-blue-50 text-blue-700 text-[10px] font-medium border border-blue-200">
                                            হাজী পোর্টাল হতে
                                          </span>
                                        )}
                                        {pmt.submittedBy === 'employee' && (
                                          <span className="px-1.5 py-0.5 rounded bg-sky-50 text-sky-800 text-[10px] font-medium border border-sky-200">
                                            কর্মচারী দাখিলকৃত
                                          </span>
                                        )}
                                        {pmt.note && (
                                          <span className="text-stone-400 text-[11px] italic">
                                            ({pmt.note})
                                          </span>
                                        )}
                                      </div>

                                      <div className="flex flex-wrap items-center gap-2">
                                        <span
                                          className={`font-black text-sm ${
                                            pmt.status === 'pending'
                                              ? 'text-amber-700'
                                              : pmt.status === 'rejected'
                                              ? 'text-stone-400 line-through'
                                              : 'text-emerald-700'
                                          }`}
                                        >
                                          +{formatBDT(pmt.amount)}
                                        </span>

                                        {effectiveReceipt ? (
                                          <button
                                            type="button"
                                            onClick={() =>
                                              setReceiptViewer({
                                                url: effectiveReceipt.url,
                                                fileName: effectiveReceipt.fileName,
                                                title: `${record.hajiName} - মানি রিসিট (${pmt.voucherNo || pmt.date})`,
                                                amount: pmt.amount,
                                                date: pmt.date
                                              })
                                            }
                                            className="px-2 py-1 bg-amber-50 hover:bg-amber-100 text-amber-900 rounded-lg text-[11px] font-bold border border-amber-200 flex items-center gap-1.5 cursor-pointer transition-colors"
                                            title="মানি রিসিট বড় করে দেখুন"
                                          >
                                            {isReceiptPdf ? (
                                              <FileText className="w-4 h-4 text-rose-600 shrink-0" />
                                            ) : (
                                              <img
                                                src={effectiveReceipt.url}
                                                alt="রসিদ"
                                                className="w-7 h-7 object-cover rounded border border-amber-300 bg-white shrink-0"
                                              />
                                            )}
                                            <span>{isReceiptPdf ? 'রসিদ (PDF)' : 'রসিদ'}</span>
                                          </button>
                                        ) : (
                                          <span className="px-2.5 py-1 bg-stone-100 text-stone-700 rounded-lg text-[11px] font-bold border border-stone-300">
                                            অফিসে জমা
                                          </span>
                                        )}

                                        <button
                                          type="button"
                                          onClick={() => {
                                            setPrintPaymentId(pmt.id);
                                            setPrintReceiptViewMode('receipt');
                                            setPrintPilgrim(record);
                                          }}
                                          className="px-2 py-1 bg-stone-100 hover:bg-stone-200 text-stone-800 rounded-md text-[11px] font-bold border border-stone-200 flex items-center gap-1 cursor-pointer transition-colors"
                                          title="এই পেমেন্ট ও রসিদের A4 ডুয়াল কপি প্রিন্ট করুন"
                                        >
                                          <Printer className="w-3 h-3 text-stone-700" />
                                          <span>প্রিন্ট</span>
                                        </button>

                                        {pmt.status === 'pending' && canApproveRecords && (
                                          <div className="flex items-center gap-1">
                                            <button
                                              type="button"
                                              onClick={() => approvePilgrimPayment(record.id, pmt.id)}
                                              className="px-2 py-1 bg-emerald-600 hover:bg-emerald-700 text-white rounded-md text-[11px] font-bold flex items-center gap-1 cursor-pointer transition-colors shadow-2xs"
                                              title="পেমেন্ট অনুমোদন করুন"
                                            >
                                              <Check className="w-3 h-3" />
                                              <span>অনুমোদন</span>
                                            </button>
                                            <button
                                              type="button"
                                              onClick={() => {
                                                setRejectPaymentReason('');
                                                setRejectPaymentTarget({
                                                  recordId: record.id,
                                                  paymentId: pmt.id,
                                                  hajiName: record.hajiNameBn || record.hajiName,
                                                  amount: pmt.amount
                                                });
                                              }}
                                              className="px-2 py-1 bg-rose-50 hover:bg-rose-100 text-rose-700 rounded-md text-[11px] font-bold flex items-center gap-1 cursor-pointer transition-colors border border-rose-200"
                                              title="পেমেন্ট বাতিল করুন"
                                            >
                                              <X className="w-3 h-3" />
                                              <span>বাতিল</span>
                                            </button>
                                          </div>
                                        )}

                                        {(canApproveRecords || (isEmployee && (pmt.status === 'pending' || pmt.status === 'rejected') && canSubAdminDelete('finance'))) ? (
                                          <button
                                            onClick={() => {
                                              requestConfirm({
                                                title: 'পেমেন্ট ভাউচার মুছবেন?',
                                                message: `৳${pmt.amount} টাকার এই পেমেন্ট ভাউচারটি কি নিশ্চিতভাবে ডিলিট করবেন?`,
                                                onConfirm: () => deletePilgrimPayment(record.id, pmt.id)
                                              });
                                            }}
                                            className="p-1 text-stone-300 hover:text-rose-500 cursor-pointer transition-colors rounded"
                                            title="ভাউচার বাতিল"
                                          >
                                            <Trash2 className="w-3.5 h-3.5" />
                                          </button>
                                        ) : isEmployee ? (
                                          <span className="p-1 text-stone-400" title="অ্যাডমিন অনুমোদিত পেমেন্ট ডিলিট করা যাবে না">
                                            <Lock className="w-3.5 h-3.5" />
                                          </span>
                                        ) : null}
                                      </div>
                                    </div>
                                  );
                                });
                              })()}
                            </div>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
            </div>
          )}
        </div>
      )}

      {/* ======================================================== */}
      {/* SUB-TABS: অন্যান্য আয় (Income Calc) & অন্যান্য ব্যয়ের হিসাব (Cost Calc) */}
      {/* ======================================================== */}
      {(activeTab === 'other-income' || activeTab === 'other-expense') && (() => {
        const isIncomeTab = activeTab === 'other-income';
        const targetType: 'income' | 'expense' = isIncomeTab ? 'income' : 'expense';
        const sectionTotal = filteredOfficeExpenses.reduce((sum, e) => sum + (Number(e.amount) || 0), 0);
        const isEditingThisType = Boolean(editingOfficeExpense && (editingOfficeExpense.entryType === 'income' ? 'income' : 'expense') === targetType);

        return (
          <div className="space-y-4">
            {/* Header Summary + Bulk A4 PDF */}
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 bg-white p-5 rounded-2xl border border-stone-200 shadow-xs">
              <div>
                <h3 className="font-extrabold text-stone-900 text-base sm:text-lg flex items-center gap-2">
                  <Building2 className={`w-5 h-5 ${isIncomeTab ? 'text-emerald-700' : 'text-rose-700'}`} />
                  <span>{isIncomeTab ? 'অন্যান্য আয়' : 'অন্যান্য ব্যয়ের হিসাব'} ({filteredOfficeExpenses.length})</span>
                </h3>
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <div className={`px-3.5 py-2 rounded-xl border text-xs font-bold ${isIncomeTab ? 'bg-emerald-50 border-emerald-200 text-emerald-800' : 'bg-rose-50 border-rose-200 text-rose-800'}`}>
                  মোট {isIncomeTab ? 'আয়' : 'ব্যয়'}:{' '}
                  <strong className="text-sm font-black tabular-nums">{formatBDT(sectionTotal)}</strong>
                </div>

                <div className="flex items-center gap-1.5">
                  <input
                    type="date"
                    value={officeFilterDate}
                    onChange={(e) => setOfficeFilterDate(e.target.value)}
                    aria-label="তারিখ ফিল্টার"
                    className="px-2.5 py-1.5 text-xs rounded-lg border border-stone-200 bg-stone-50 font-mono text-stone-700"
                  />
                  {officeFilterDate && (
                    <button
                      type="button"
                      onClick={() => setOfficeFilterDate('')}
                      className="px-2 py-1.5 text-xs font-bold rounded-lg bg-stone-100 hover:bg-stone-200 text-stone-600 cursor-pointer"
                    >
                      ✕
                    </button>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => handlePrintBulkOfficeEntriesA4(targetType, filteredOfficeExpenses)}
                  disabled={isGeneratingExpensePdf || filteredOfficeExpenses.length === 0}
                  className="px-3.5 py-2 bg-[#0B3D2E] hover:bg-[#0B3D2E] text-[#C9A24B] text-xs font-bold rounded-xl flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>দলীয় PDF (A4)</span>
                </button>
              </div>
            </div>

            {/* Inline Add / Edit Form */}
            {(canSubAdminAdd('finance') || isEditingThisType) && (
              <form
                ref={inlineOfficeFormRef}
                onSubmit={handleSaveOfficeExpense}
                className={`bg-white p-5 rounded-2xl border shadow-xs space-y-3.5 ${
                  isIncomeTab ? 'border-emerald-200' : 'border-rose-200'
                }`}
              >
                <div className="flex items-center justify-between gap-2 pb-2 border-b border-stone-100">
                  <h4 className="font-extrabold text-sm text-stone-900 flex items-center gap-1.5">
                    {isEditingThisType ? (
                      <>
                        <Edit2 className="w-4 h-4 text-amber-600" />
                        <span>{isIncomeTab ? 'আয়ের তথ্য সম্পাদনা' : 'ব্যয়ের তথ্য সম্পাদনা'}</span>
                      </>
                    ) : (
                      <>
                        <Plus className={`w-4 h-4 ${isIncomeTab ? 'text-emerald-700' : 'text-rose-700'}`} />
                        <span>{isIncomeTab ? 'নতুন অন্যান্য আয় যোগ করুন' : 'নতুন অন্যান্য ব্যয় যোগ করুন'}</span>
                      </>
                    )}
                  </h4>
                  {isEditingThisType && (
                    <button
                      type="button"
                      onClick={() => resetInlineOfficeForm(targetType)}
                      className="text-xs font-bold text-stone-600 hover:text-stone-900 px-2.5 py-1 rounded-lg bg-stone-100 cursor-pointer"
                    >
                      বাতিল
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  <div className="lg:col-span-2">
                    <label className="block text-[11px] font-bold text-stone-700 mb-1">
                      {isIncomeTab ? 'আয়ের খাত / বিবরণ *' : 'ব্যয়ের খাত / বিবরণ *'}
                    </label>
                    <input
                      type="text"
                      required
                      placeholder={isIncomeTab ? 'যেমন: কনসালটেন্সি ফি / সার্ভিস চার্জ' : 'যেমন: অফিস ভাড়া / স্টাফ বেতন / বিদ্যুৎ বিল'}
                      value={officeExpTitle}
                      onChange={(e) => setOfficeExpTitle(e.target.value)}
                      className="w-full px-3 py-2 text-xs font-semibold rounded-xl border border-stone-300 bg-stone-50 focus:bg-white focus:outline-none focus:ring-1 focus:ring-[#0B3D2E]"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold text-stone-700 mb-1">ক্যাটাগরি</label>
                    <select
                      value={officeExpCategory}
                      onChange={(e) => setOfficeExpCategory(e.target.value as OfficeExpenseCategory)}
                      className="w-full px-3 py-2 text-xs rounded-xl border border-stone-300 bg-stone-50"
                    >
                      {isIncomeTab ? (
                        <>
                          <option value="consultancy_fee">কনসালটেন্সি ফি</option>
                          <option value="service_charge">সার্ভিস চার্জ</option>
                          <option value="commission">কমিশন ও ইনসেন্টিভ</option>
                          <option value="donation_sponsor">অনুদান ও স্পন্সর</option>
                          <option value="other">অন্যান্য আয়</option>
                        </>
                      ) : (
                        <>
                          <option value="rent">অফিস ভাড়া</option>
                          <option value="salary">স্টাফ বেতন</option>
                          <option value="utility">বিদ্যুৎ ও ইন্টারনেট</option>
                          <option value="marketing">বিজ্ঞাপন ও প্রচার</option>
                          <option value="stationery">আপ্যায়ন ও স্টেশনারি</option>
                          <option value="legal_license">লাইসেন্স ও সরকারি ফি</option>
                          <option value="other">অন্যান্য ব্যয়</option>
                        </>
                      )}
                    </select>
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold text-stone-700 mb-1">টাকার পরিমাণ (৳) *</label>
                    <input
                      type="number"
                      required
                      min="1"
                      placeholder="0"
                      value={officeExpAmount || ''}
                      onChange={(e) => setOfficeExpAmount(Number(e.target.value))}
                      className={`w-full px-3 py-2 text-xs font-black rounded-xl border border-stone-300 bg-stone-50 focus:bg-white text-right ${
                        isIncomeTab ? 'text-emerald-700' : 'text-rose-700'
                      }`}
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold text-stone-700 mb-1">তারিখ *</label>
                    <input
                      type="date"
                      required
                      value={officeExpDate}
                      onChange={(e) => setOfficeExpDate(e.target.value)}
                      className="w-full px-3 py-2 text-xs rounded-xl border border-stone-300 bg-stone-50"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold text-stone-700 mb-1">ভাউচার / রসিদ নং</label>
                    <input
                      type="text"
                      placeholder={isIncomeTab ? 'REC-101' : 'VCH-101'}
                      value={officeExpVoucher}
                      onChange={(e) => setOfficeExpVoucher(e.target.value)}
                      className="w-full px-3 py-2 text-xs rounded-xl border border-stone-300 bg-stone-50"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold text-stone-700 mb-1">
                      {isIncomeTab ? 'গ্রহীতা / কর্মকর্তা' : 'পরিশোধকারী'}
                    </label>
                    <input
                      type="text"
                      value={officeExpPayer}
                      onChange={(e) => setOfficeExpPayer(e.target.value)}
                      className="w-full px-3 py-2 text-xs rounded-xl border border-stone-300 bg-stone-50"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold text-stone-700 mb-1">নোট (ঐচ্ছিক)</label>
                    <input
                      type="text"
                      placeholder="সংক্ষিপ্ত মন্তব্য"
                      value={officeExpNote}
                      onChange={(e) => setOfficeExpNote(e.target.value)}
                      className="w-full px-3 py-2 text-xs rounded-xl border border-stone-300 bg-stone-50"
                    />
                  </div>
                </div>

                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <label className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-stone-100 hover:bg-stone-200 text-stone-800 font-bold cursor-pointer border border-stone-200">
                      <Upload className="w-3.5 h-3.5" />
                      <span>{isOfficeReceiptUploading ? 'আপলোড হচ্ছে...' : 'ভাউচার আপলোড'}</span>
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp,application/pdf"
                        disabled={isOfficeReceiptUploading}
                        onChange={(e) => {
                          const file = e.currentTarget.files?.[0] || null;
                          e.currentTarget.value = '';
                          setOfficeEntryType(targetType);
                          void handleOfficeReceiptUpload(file);
                        }}
                        className="sr-only"
                      />
                    </label>
                    {officeReceiptDataUrl && !isOfficeReceiptRemoved && (
                      <div className="inline-flex items-center gap-2 px-2.5 py-1.5 rounded-lg bg-emerald-50 border border-emerald-200 text-[11px] text-emerald-800">
                        <span className="max-w-[160px] truncate font-semibold">{officeReceiptFileName || 'ভাউচার সংযুক্ত'}</span>
                        <button
                          type="button"
                          onClick={() => {
                            setOfficeReceiptDataUrl('');
                            setOfficeReceiptFileName('');
                            setOfficeReceiptMimeType('');
                            setIsOfficeReceiptRemoved(true);
                          }}
                          className="text-rose-600 font-bold cursor-pointer"
                        >
                          ✕
                        </button>
                      </div>
                    )}
                  </div>

                  <button
                    type="submit"
                    disabled={isOfficeReceiptUploading}
                    onClick={() => {
                      setIsOfficeOverheadEntry(false);
                      setOfficeEntryType(targetType);
                    }}
                    className={`px-5 py-2.5 rounded-xl text-xs font-bold text-white shadow-xs transition-colors cursor-pointer disabled:opacity-50 ${
                      isIncomeTab
                        ? 'bg-emerald-700 hover:bg-emerald-800'
                        : 'bg-rose-700 hover:bg-rose-800'
                    }`}
                  >
                    {isEditingThisType
                      ? 'পরিবর্তন সংরক্ষণ করুন'
                      : isIncomeTab
                      ? '+ আয় যোগ করুন'
                      : '+ ব্যয় যোগ করুন'}
                  </button>
                </div>
              </form>
            )}

            {/* List / Table Directly Below */}
            {filteredOfficeExpenses.length === 0 ? (
              <div className="bg-white p-10 rounded-2xl border border-stone-200 text-center space-y-2">
                <Building2 className="w-10 h-10 text-stone-300 mx-auto" />
                <p className="font-bold text-sm text-stone-700">
                  {isIncomeTab ? 'কোনো অন্যান্য আয়ের রেকর্ড পাওয়া যায়নি' : 'কোনো অন্যান্য ব্যয়ের রেকর্ড পাওয়া যায়নি'}
                </p>
              </div>
            ) : (
              <div className="bg-white rounded-2xl border border-stone-200 overflow-hidden shadow-xs">
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs text-stone-700">
                    <thead className="bg-stone-50 border-b border-stone-200 text-[11px] font-bold text-stone-500">
                      <tr>
                        <th className="p-3.5">তারিখ</th>
                        <th className="p-3.5">খাত / বিবরণ</th>
                        <th className="p-3.5">ক্যাটাগরি</th>
                        <th className="p-3.5">ভাউচার</th>
                        <th className="p-3.5">{isIncomeTab ? 'গ্রহীতা' : 'পরিশোধকারী'}</th>
                        <th className="p-3.5 text-right">পরিমাণ (৳)</th>
                        <th className="p-3.5 text-center">অ্যাকশন</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-stone-100">
                      {filteredOfficeExpenses.map((exp) => {
                        const isApprovedExp = exp.isApproved !== false;
                        return (
                          <tr key={exp.id} className="hover:bg-stone-50/60 transition-colors">
                            <td className="p-3.5 font-bold text-stone-800 whitespace-nowrap">{exp.date}</td>
                            <td className="p-3.5">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="font-bold text-stone-900">{exp.title}</span>
                                {!isApprovedExp && (
                                  <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-900 border border-amber-300">
                                    <Clock className="w-2.5 h-2.5" /> পেন্ডিং
                                  </span>
                                )}
                              </div>
                              {exp.note && <span className="text-[11px] text-stone-400 block">{exp.note}</span>}
                              {exp.receiptDataUrl && (
                                <button
                                  type="button"
                                  onClick={() => setReceiptViewer({ url: exp.receiptDataUrl!, fileName: exp.receiptFileName, title: exp.title, amount: exp.amount, date: exp.date })}
                                  className="mt-1 inline-block text-[10px] font-semibold text-emerald-800 underline cursor-pointer"
                                >
                                  ভাউচার দেখুন / ডাউনলোড
                                </button>
                              )}
                            </td>
                            <td className="p-3.5 whitespace-nowrap">
                              <span className="px-2 py-0.5 rounded-full font-bold text-[10px] bg-stone-100 text-stone-700 border border-stone-200">
                                {getOfficeCategoryLabel(exp.category)}
                              </span>
                            </td>
                            <td className="p-3.5 font-mono text-[11px] text-stone-600">{exp.voucherNo || '-'}</td>
                            <td className="p-3.5 text-stone-600">{exp.paidBy || '-'}</td>
                            <td className={`p-3.5 text-right font-black text-sm whitespace-nowrap tabular-nums ${isIncomeTab ? 'text-emerald-700' : 'text-rose-600'}`}>
                              {isIncomeTab ? `+ ${formatBDT(exp.amount)}` : `- ${formatBDT(exp.amount)}`}
                            </td>
                            <td className="p-3.5 text-center whitespace-nowrap">
                              <div className="inline-flex items-center gap-1.5">
                                {canApproveRecords && !isApprovedExp && (
                                  <button
                                    type="button"
                                    onClick={() => approveOfficeExpense(exp.id)}
                                    className="rounded-md bg-emerald-600 px-2 py-1 text-[10px] font-bold text-white hover:bg-emerald-700 cursor-pointer"
                                  >
                                    অনুমোদন
                                  </button>
                                )}
                                <EditLogBadge targetId={exp.id} targetTitle={exp.title} compact />
                                {canEditRecord('finance', isApprovedExp) && (
                                  <button
                                    type="button"
                                    onClick={() => loadOfficeEntryIntoInlineForm(exp)}
                                    className="rounded-md bg-stone-100 px-2 py-1 text-[10px] font-bold text-stone-700 hover:bg-stone-200 cursor-pointer"
                                  >
                                    এডিট
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() => handlePrintSingleOfficeEntryA4(exp)}
                                  disabled={isGeneratingExpensePdf}
                                  className="rounded-md bg-[#0B3D2E] px-2 py-1 text-[10px] font-bold text-[#C9A24B] hover:bg-[#0B3D2E] cursor-pointer inline-flex items-center gap-1 disabled:opacity-50"
                                  title="একক A4 PDF"
                                >
                                  <Printer className="w-3 h-3" />
                                  <span>A4</span>
                                </button>
                                {canDeleteRecord('finance', isApprovedExp) && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      requestConfirm({
                                        title: `${isIncomeTab ? 'আয়' : 'ব্যয়'} হিসাব মুছবেন?`,
                                        message: `আপনি কি "${exp.title}" এর রেকর্ডটি নিশ্চিতভাবে মুছে ফেলতে চান?`,
                                        onConfirm: () => deleteOfficeExpense(exp.id)
                                      });
                                    }}
                                    className="p-1 text-stone-400 hover:text-rose-600 cursor-pointer transition-colors"
                                    title="মুছে ফেলুন"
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
              </div>
            )}
          </div>
        );
      })()}

      {/* ======================================================== */}
      {/* MODAL 0: হাজীর রেজিস্ট্রেশন ফি ও জমার হিসাব সম্পাদনা       */}
      {/* ======================================================== */}
      {editFinanceHaji && (() => {
        const previewPkg = Math.max(0, Math.round(Number(editPkgPrice) || 0));
        const previewDisc = Math.max(0, Math.min(previewPkg, Math.round(Number(editDiscountAmt) || 0)));
        const previewNet = Math.max(0, previewPkg - previewDisc);
        const previewPaid = Math.max(0, Math.round(Number(editDepositedAmt) || 0));
        const previewDue = Math.max(0, previewNet - previewPaid);
        const pendingPaymentsCount = (editFinanceHaji.payments || []).filter((p) => p.status === 'pending').length;

        return (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
            <div className="bg-white rounded-3xl p-6 max-w-md w-full shadow-2xl border border-stone-200 max-h-[92vh] overflow-y-auto">
              <div className="flex justify-between items-center mb-4 pb-3 border-b border-stone-100">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-xl bg-amber-100 text-amber-800 flex items-center justify-center">
                    <Calculator className="w-4.5 h-4.5" />
                  </div>
                  <div>
                    <h4 className="font-extrabold text-stone-900 text-sm">হাজীর টাকার হিসাব সম্পাদনা</h4>
                    <p className="text-[11px] text-stone-500">
                      {editFinanceHaji.hajiName} • {getUnifiedHajiId(editFinanceHaji)}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setEditFinanceHaji(null)}
                  className="p-1.5 text-stone-400 hover:text-stone-700 rounded-lg hover:bg-stone-100 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="mb-4 p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-[11px] text-emerald-900 flex items-start gap-2">
                <RefreshCw className="w-3.5 h-3.5 text-emerald-700 shrink-0 mt-0.5" />
                <span>
                  এখানে টাকার হিসাব পরিবর্তন করলে <b>&ldquo;হাজী নিবন্ধন&rdquo;</b> এবং <b>&ldquo;হাজী ও ওমরাহ্ আয়-ব্যয়&rdquo;</b> — উভয় শীটেই স্বয়ংক্রিয়ভাবে একই তথ্য আপডেট হবে।
                </span>
              </div>

              <form onSubmit={handleSaveFinanceEdit} className="space-y-3.5">
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-stone-700 mb-1">
                      মূল প্যাকেজ ফি (৳ BDT) *
                    </label>
                    <input
                      type="number"
                      required
                      min="0"
                      value={editPkgPrice}
                      onChange={(e) => setEditPkgPrice(Math.max(0, Number(e.target.value) || 0))}
                      className="w-full px-3 py-2 text-sm font-mono font-bold rounded-xl border border-stone-300 focus:outline-none focus:ring-2 focus:ring-[#0B3D2E]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-stone-700 mb-1">
                      বিশেষ ছাড় / ডিসকাউন্ট (৳)
                    </label>
                    <input
                      type="number"
                      min="0"
                      max={editPkgPrice}
                      value={editDiscountAmt}
                      onChange={(e) => setEditDiscountAmt(Math.max(0, Number(e.target.value) || 0))}
                      className="w-full px-3 py-2 text-sm font-mono font-bold rounded-xl border border-stone-300 focus:outline-none focus:ring-2 focus:ring-[#0B3D2E]"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-stone-700 mb-1">
                    মোট পরিশোধিত / জমা টাকা (৳ BDT) *
                  </label>
                  <input
                    type="number"
                    required
                    min="0"
                    value={editDepositedAmt}
                    onChange={(e) => setEditDepositedAmt(Math.max(0, Number(e.target.value) || 0))}
                    className="w-full px-3 py-2 text-sm font-mono font-bold rounded-xl border border-emerald-300 bg-emerald-50/40 text-emerald-900 focus:outline-none focus:ring-2 focus:ring-emerald-600"
                  />
                  {pendingPaymentsCount > 0 && (
                    <p className="mt-1 text-[10px] text-amber-700">
                      নোট: এই হাজীর {pendingPaymentsCount}টি পেন্ডিং পেমেন্ট আবেদন রয়েছে, যা অ্যাপ্রুভ না হওয়া পর্যন্ত আলাদা থাকবে।
                    </p>
                  )}
                </div>

                {/* Live Sync Preview */}
                <div className="grid grid-cols-3 gap-2 p-3 rounded-2xl bg-stone-50 border border-stone-200 text-center">
                  <div>
                    <span className="text-[10px] text-stone-500 font-semibold block">রেজিস্ট্রেশনকৃত নিট</span>
                    <span className="font-mono font-black text-stone-900 text-xs sm:text-sm">
                      {formatBDT(previewNet)}
                    </span>
                  </div>
                  <div>
                    <span className="text-[10px] text-emerald-700 font-semibold block">মোট জমা</span>
                    <span className="font-mono font-black text-emerald-700 text-xs sm:text-sm">
                      {formatBDT(previewPaid)}
                    </span>
                  </div>
                  <div>
                    <span className="text-[10px] text-rose-600 font-semibold block">অবশিষ্ট ডিউ</span>
                    <span className={`font-mono font-black text-xs sm:text-sm ${previewDue > 0 ? 'text-rose-600' : 'text-emerald-700'}`}>
                      {formatBDT(previewDue)}
                    </span>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-stone-700 mb-1">
                    হিসাব পরিবর্তনের নোট / কারণ (ঐচ্ছিক)
                  </label>
                  <input
                    type="text"
                    value={editFinanceReason}
                    onChange={(e) => setEditFinanceReason(e.target.value)}
                    placeholder="যেমন: প্যাকেজ ফি ও জমার টাকা হালনাগাদ"
                    className="w-full px-3 py-2 text-xs rounded-xl border border-stone-300 bg-stone-50 focus:outline-none focus:ring-2 focus:ring-[#0B3D2E]"
                  />
                </div>

                <div className="flex justify-end gap-2 pt-2 border-t border-stone-100">
                  <button
                    type="button"
                    onClick={() => setEditFinanceHaji(null)}
                    className="px-4 py-2 text-xs font-bold text-stone-600 bg-stone-100 hover:bg-stone-200 rounded-xl cursor-pointer transition-colors"
                  >
                    বাতিল
                  </button>
                  <button
                    type="submit"
                    className="px-5 py-2 text-xs font-bold text-[#C9A24B] bg-[#0B3D2E] hover:bg-[#163d33] rounded-xl cursor-pointer transition-colors shadow-xs flex items-center gap-1.5"
                  >
                    <Check className="w-3.5 h-3.5" />
                    <span>উভয় শীটে আপডেট করুন</span>
                  </button>
                </div>
              </form>
            </div>
          </div>
        );
      })()}

      {/* ======================================================== */}
      {/* MODAL 1: পেমেন্ট জমা গ্রহণ (Add Deposit Payment)         */}
      {/* ======================================================== */}
      {paymentModalHaji && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
          <div className="bg-white rounded-3xl p-6 max-w-md w-full shadow-2xl border border-stone-200">
            <div className="flex justify-between items-center mb-4 pb-3 border-b border-stone-100">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-lg bg-emerald-100 text-emerald-800 flex items-center justify-center font-bold">
                  <CreditCard className="w-4 h-4" />
                </div>
                <div>
                  <h4 className="font-extrabold text-stone-900 text-sm">হাজী পেমেন্ট জমা গ্রহণ</h4>
                  <p className="text-[11px] text-stone-500">{paymentModalHaji.hajiName}</p>
                </div>
              </div>
              <button
                onClick={() => setPaymentModalHaji(null)}
                className="text-stone-400 hover:text-stone-700 text-lg cursor-pointer"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleSavePayment} className="space-y-3.5">
              <div className="bg-stone-50 p-3 rounded-xl border border-stone-200 flex justify-between items-center text-xs">
                <span className="text-stone-500">বাকি বকেয়া রয়েছে:</span>
                <span className="font-black text-rose-600 text-sm">
                  {formatBDT(paymentModalHaji.dueAmount)}
                </span>
              </div>

              <div>
                <label className="block text-xs font-bold text-stone-700 mb-1">
                  জমা টাকার পরিমাণ (৳ BDT) *
                </label>
                <input
                  type="number"
                  required
                  min="1"
                  value={paymentAmountInput || ''}
                  onChange={(e) => setPaymentAmountInput(Number(e.target.value))}
                  className="w-full px-3 py-2 text-sm font-bold rounded-xl border border-stone-300 focus:outline-none focus:ring-2 focus:ring-[#0B3D2E]"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-stone-700 mb-1">পরিশোধের মাধ্যম</label>
                  <select
                    value={paymentMethodInput}
                    onChange={(e) => setPaymentMethodInput(e.target.value as any)}
                    className="w-full px-3 py-2 text-xs rounded-xl border border-stone-300 bg-stone-50"
                  >
                    <option value="bank">ব্যাংক ট্রান্সফার</option>
                    <option value="cash">নগদ ক্যাশ</option>
                    <option value="bkash">বিকাশ</option>
                    <option value="nagad">নগদ মোবাইল মানি</option>
                    <option value="check">ব্যাংক চেক</option>
                    <option value="other">অন্যান্য</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-stone-700 mb-1">তারিখ</label>
                  <input
                    type="date"
                    required
                    value={paymentDateInput}
                    onChange={(e) => setPaymentDateInput(e.target.value)}
                    className="w-full px-3 py-2 text-xs rounded-xl border border-stone-300 bg-stone-50"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-stone-700 mb-1">
                  ভাউচার / ট্রানজেকশন আইডি নং
                </label>
                <input
                  type="text"
                  value={paymentVoucherInput}
                  onChange={(e) => setPaymentVoucherInput(e.target.value)}
                  placeholder="যেমন: TRX-8842 / রসিদ নং"
                  className="w-full px-3 py-2 text-xs rounded-xl border border-stone-300 bg-stone-50"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-stone-700 mb-1">গ্রহীতা / কর্মকর্তা</label>
                <input
                  type="text"
                  value={paymentReceivedByInput}
                  onChange={(e) => setPaymentReceivedByInput(e.target.value)}
                  className="w-full px-3 py-2 text-xs rounded-xl border border-stone-300 bg-stone-50"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-stone-700 mb-1">মন্তব্য / নোট (ঐচ্ছিক)</label>
                <input
                  type="text"
                  value={paymentNoteInput}
                  onChange={(e) => setPaymentNoteInput(e.target.value)}
                  placeholder="যেমন: ২য় কিস্তি পরিশোধ"
                  className="w-full px-3 py-2 text-xs rounded-xl border border-stone-300 bg-stone-50"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-stone-700 mb-1">
                  মানি রিসিট / ব্যাংক স্লিপ আপলোড (ছবি বা PDF)
                </label>
                {paymentReceiptDataUrl ? (
                  <div className="p-3 bg-stone-50 rounded-xl border border-stone-300 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2 overflow-hidden">
                      {paymentReceiptMimeType === 'application/pdf' ? (
                        <FileText className="w-6 h-6 text-rose-600 shrink-0" />
                      ) : (
                        <img
                          src={paymentReceiptDataUrl}
                          alt="রসিদ প্রিভিউ"
                          className="w-10 h-10 object-cover rounded-lg border border-stone-200 shrink-0"
                        />
                      )}
                      <div className="overflow-hidden">
                        <p className="text-xs font-bold text-stone-800 truncate">
                          {paymentReceiptFileName || 'মানি রিসিট'}
                        </p>
                        <p className="text-[10px] text-stone-500">
                          {paymentReceiptMimeType === 'application/pdf' ? 'PDF ডকুমেন্ট' : 'ছবি ডকুমেন্ট'}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() =>
                          setReceiptViewer({
                            url: paymentReceiptDataUrl,
                            fileName: paymentReceiptFileName,
                            title: `${paymentModalHaji.hajiName} - মানি রিসিট প্রিভিউ`,
                            amount: paymentAmountInput,
                            date: paymentDateInput
                          })
                        }
                        className="p-1.5 bg-stone-200 hover:bg-stone-300 text-stone-700 rounded-lg text-xs cursor-pointer"
                        title="বড় করে দেখুন"
                      >
                        <Eye className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setPaymentReceiptDataUrl('');
                          setPaymentReceiptFileName('');
                          setPaymentReceiptMimeType('');
                        }}
                        className="p-1.5 bg-rose-100 hover:bg-rose-200 text-rose-700 rounded-lg text-xs cursor-pointer"
                        title="মুছে ফেলুন"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ) : (
                  <div>
                    <label className="border-2 border-dashed border-stone-300 hover:border-emerald-600 rounded-xl p-3 flex flex-col items-center justify-center gap-1.5 cursor-pointer bg-stone-50 hover:bg-emerald-50/40 transition-colors">
                      <Upload className="w-5 h-5 text-stone-400" />
                      <span className="text-xs font-semibold text-stone-600">
                        {isPaymentReceiptUploading ? 'রসিদ প্রসেস হচ্ছে...' : 'রসিদ বা ব্যাংক স্লিপ নির্বাচন করুন'}
                      </span>
                      <span className="text-[10px] text-stone-400">JPG, PNG, WebP বা PDF (সর্বোচ্চ ১.২ MB)</span>
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp,application/pdf"
                        disabled={isPaymentReceiptUploading}
                        onChange={async (e) => {
                          const file = e.target.files?.[0];
                          if (!file) return;
                          try {
                            setIsPaymentReceiptUploading(true);
                            const processed = await prepareReceiptFile(file);
                            setPaymentReceiptDataUrl(processed.dataUrl);
                            setPaymentReceiptFileName(processed.fileName);
                            setPaymentReceiptMimeType(processed.mimeType);
                          } catch (err: any) {
                            showToast(err.message || 'রসিদ আপলোড করা সম্ভব হয়নি');
                          } finally {
                            setIsPaymentReceiptUploading(false);
                            e.target.value = '';
                          }
                        }}
                        className="hidden"
                      />
                    </label>
                  </div>
                )}
              </div>

              <div className="pt-2 flex gap-2">
                <button
                  type="button"
                  onClick={() => setPaymentModalHaji(null)}
                  className="flex-1 py-2.5 bg-stone-100 hover:bg-stone-200 text-stone-700 rounded-xl text-xs font-bold transition-colors cursor-pointer"
                >
                  বাতিল
                </button>
                <button
                  type="submit"
                  className="flex-1 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold transition-colors cursor-pointer shadow-sm"
                >
                  জমা নিশ্চিত করুন
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ======================================================== */}
      {/* MODAL 2: প্রতিজনের খরচের খাত এডিট (Customize Expenses)   */}
      {/* ======================================================== */}
      {expenseModalHaji && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
          <div className="bg-white rounded-3xl p-6 max-w-2xl w-full shadow-2xl border border-stone-200 max-h-[90vh] flex flex-col">
            <div className="flex justify-between items-center mb-4 pb-3 border-b border-stone-100 shrink-0">
              <div>
                <h4 className="font-extrabold text-stone-900 text-base">
                  ব্যয়ের খাতসমূহ সম্পাদন ({expenseModalHaji.hajiName})
                </h4>
                <p className="text-xs text-stone-500">
                  {expenseModalHaji.hajiType === 'hajj' ? 'মূল হজ প্যাকেজ ব্যয়' : 'ওমরাহ্ প্যাকেজ ব্যয়'}
                </p>
              </div>
              <button
                onClick={() => setExpenseModalHaji(null)}
                className="text-stone-400 hover:text-stone-700 text-lg cursor-pointer"
              >
                ✕
              </button>
            </div>

            <div className="overflow-y-auto pr-1 space-y-2.5 flex-1">
              {editedExpenses.length === 0 && (
                <div className="rounded-xl border border-dashed border-stone-300 bg-stone-50 px-4 py-6 text-center text-xs text-stone-500">
                  এই হাজীর এখনো কোনো ব্যয়ের খাত যুক্ত করা হয়নি (মোট ব্যয় ৳ ০)। নিচের বাটন থেকে নতুন ব্যয়ের খাত যোগ করুন।
                </div>
              )}
              {editedExpenses.map((exp) => (
                <div
                  key={exp.id}
                  className="bg-stone-50 p-3 rounded-xl border border-stone-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
                >
                  <div className="flex-1 min-w-[180px] space-y-1.5">
                    <input aria-label="খরচের খাতের নাম" value={exp.customCategoryName || exp.title} onChange={(e) => handleUpdateExpenseItem(exp.id, { title: e.target.value, customCategoryName: e.target.value })} placeholder="খরচের খাতের নাম" className="w-full rounded-lg border border-stone-300 bg-white px-2 py-1.5 text-xs font-bold text-stone-800" />
                    {exp.note && <span className="text-[10px] text-stone-400 block">{exp.note}</span>}
                    <div className="flex flex-wrap items-center gap-2 text-[10px]">
                      <label className="cursor-pointer text-emerald-800 underline">মানি রিসিট যোগ / বদলান
                        <input type="file" accept="image/jpeg,image/png,image/webp,application/pdf" className="sr-only" onChange={(e) => { const file = e.currentTarget.files?.[0] || null; e.currentTarget.value = ''; void handleExpenseItemReceiptUpload(exp.id, file); }} />
                      </label>
                      {isSafeManualReceiptDataUrl(exp.receiptDataUrl) && <a href={exp.receiptDataUrl} download={exp.receiptFileName || 'money-receipt'} className="text-emerald-800 underline">{exp.receiptFileName || 'রসিদ ডাউনলোড'}</a>}
                      {exp.receiptDataUrl && <button type="button" onClick={() => handleUpdateExpenseItem(exp.id, { receiptDataUrl: undefined, receiptFileName: undefined, receiptMimeType: undefined })} className="text-rose-700 underline">রসিদ বাদ দিন</button>}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      type="date"
                      aria-label="খরচের তারিখ"
                      value={exp.date || ''}
                      onChange={(e) => handleUpdateExpenseItem(exp.id, { date: e.target.value })}
                      className="px-2 py-1 text-[11px] font-mono rounded-lg border border-stone-300 bg-white text-stone-700 focus:outline-none focus:ring-1 focus:ring-[#0B3D2E]"
                    />
                    <span className="text-stone-500 font-medium">৳</span>
                    <input
                      type="number"
                      min="0"
                      value={exp.amount}
                      onChange={(e) => handleUpdateExpenseItemAmount(exp.id, Number(e.target.value))}
                      className="w-28 px-2.5 py-1 text-xs font-bold rounded-lg border border-stone-300 bg-white text-right focus:outline-none focus:ring-1 focus:ring-[#0B3D2E]"
                    />
                    <button
                      type="button"
                      onClick={() => handleRemoveExpenseItem(exp.id)}
                      className="text-stone-300 hover:text-rose-500 p-1 cursor-pointer transition-colors"
                      title="মুছে ফেলুন"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}

              <button
                type="button"
                onClick={handleAddCustomExpenseItem}
                className="w-full py-2 bg-stone-100 hover:bg-stone-200 text-stone-700 font-semibold rounded-xl text-xs flex items-center justify-center gap-1.5 transition-colors cursor-pointer border border-dashed border-stone-300"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>নতুন ব্যয়ের খাত যোগ করুন</span>
              </button>
            </div>

            <div className="pt-4 mt-3 border-t border-stone-200 flex items-center justify-between shrink-0">
              <div>
                <span className="text-xs text-stone-500 block">সংশোধিত মোট ব্যয়:</span>
                <span className="text-lg font-black text-rose-600">
                  {formatBDT(editedExpenses.reduce((s, e) => s + e.amount, 0))}
                </span>
              </div>

              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setExpenseModalHaji(null)}
                  className="px-4 py-2 bg-stone-100 hover:bg-stone-200 text-stone-700 rounded-xl text-xs font-bold transition-colors cursor-pointer"
                >
                  বাতিল
                </button>
                <button
                  type="button"
                  onClick={handleSaveEditedExpenses}
                  className="px-5 py-2 bg-[#0B3D2E] hover:bg-[#0B3D2E] text-[#C9A24B] font-bold rounded-xl text-xs transition-colors cursor-pointer shadow-sm"
                >
                  খরচ সংরক্ষণ করুন
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {isManualPilgrimExpenseModalOpen && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
          <div role="dialog" aria-modal="true" aria-labelledby="manual-pilgrim-expense-title" className="bg-white rounded-3xl p-6 max-w-lg w-full shadow-2xl border border-stone-200 max-h-[90vh] overflow-y-auto">
            <div className="flex justify-between items-center mb-4 pb-3 border-b border-stone-100">
              <div>
                <h4 id="manual-pilgrim-expense-title" className="font-extrabold text-stone-900 text-base">হাজীর খরচ ম্যানুয়ালি যোগ</h4>
                <p className="text-xs text-stone-500 mt-1">
                  {pilgrimExpenseType === 'hajj'
                    ? 'মূল হজ হাজীর খরচের খাত'
                    : pilgrimExpenseType === 'umrah'
                    ? 'ওমরাহ্ হজ হাজীর খরচের খাত'
                    : 'সকল হজ ও ওমরাহ্ হাজীর খরচের খাত'}
                </p>
              </div>
              <button type="button" onClick={() => setIsManualPilgrimExpenseModalOpen(false)} disabled={isAnyManualReceiptUploading} aria-label="বন্ধ করুন" className="text-stone-400 hover:text-stone-700 text-lg cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed">✕</button>
            </div>

            <form onSubmit={handleSaveManualPilgrimExpense} className="space-y-3.5">
              <div>
                <label htmlFor="manual-expense-pilgrim" className="block text-xs font-bold text-stone-700 mb-1">হাজী নির্বাচন করুন *</label>
                <select id="manual-expense-pilgrim" required value={manualExpenseRecordId} onChange={(e) => setManualExpenseRecordId(e.target.value)} className="w-full px-3 py-2 text-xs rounded-xl border border-stone-300 bg-stone-50">
                  <option value="">হাজীর নাম / রেজিস্ট্রেশন নম্বর নির্বাচন করুন</option>
                  {manualExpenseCandidates.map((record) => (
                    <option key={record.id} value={record.id}>{record.hajiNameBn || record.hajiName} · {getUnifiedHajiId(record)} · {record.yearSeason}</option>
                  ))}
                </select>
                <p className="mt-1 text-[11px] text-stone-500">বর্তমান রিপোর্টের সেশন অনুযায়ী হাজীর তালিকা দেখানো হচ্ছে।</p>
              </div>

              {!isEmployee && canSubAdminEdit('finance') && <section className="rounded-xl border border-amber-200 bg-amber-50/70 p-3 space-y-2" aria-label="খরচের খাত পরিচালনা">
                <p className="text-xs font-extrabold text-amber-950">খরচের খাত যোগ / বাদ দিন</p>
                <div className="flex gap-2">
                  <input value={newPilgrimExpenseCategory} onChange={(e) => setNewPilgrimExpenseCategory(e.target.value)} maxLength={60} placeholder="নতুন খাতের নাম লিখুন" className="min-w-0 flex-1 rounded-lg border border-amber-200 bg-white px-2.5 py-2 text-xs" />
                  <button type="button" onClick={() => {
                    const name = newPilgrimExpenseCategory.trim();
                    const existingNames = [...PILGRIM_EXPENSE_CATEGORIES.map((category) => PILGRIM_EXPENSE_CATEGORY_LABELS[category]), ...customPilgrimExpenseCategories].map((item) => item.toLocaleLowerCase());
                    if (!name) { showToast('খাতের নাম লিখুন।'); return; }
                    if (existingNames.includes(name.toLocaleLowerCase())) { showToast('এই খাতটি আগে থেকেই রয়েছে।'); return; }
                    if (customPilgrimExpenseCategories.length >= 30) { showToast('সর্বোচ্চ ৩০টি নিজস্ব খাত যোগ করা যাবে।'); return; }
                    savePilgrimExpenseCategorySettings([...customPilgrimExpenseCategories, name], hiddenPilgrimExpenseCategories);
                    setNewPilgrimExpenseCategory('');
                  }} className="shrink-0 rounded-lg bg-[#0B3D2E] px-3 py-2 text-xs font-bold text-[#C9A24B]">যোগ</button>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {customPilgrimExpenseCategories.map((name) => (
                    <span key={name} className="inline-flex items-center gap-1 rounded-full border border-amber-200 bg-white px-2 py-1 text-[10px] text-stone-700">{name}<button type="button" aria-label={`${name} খাত মুছুন`} onClick={() => savePilgrimExpenseCategorySettings(customPilgrimExpenseCategories.filter((item) => item !== name), hiddenPilgrimExpenseCategories)} className="font-black text-rose-700">×</button></span>
                  ))}
                  {PILGRIM_EXPENSE_CATEGORIES.filter((category) => !hiddenPilgrimExpenseCategories.includes(category)).map((category) => (
                    <span key={category} className="inline-flex items-center gap-1 rounded-full border border-stone-200 bg-white px-2 py-1 text-[10px] text-stone-600">{PILGRIM_EXPENSE_CATEGORY_LABELS[category]}<button type="button" aria-label={`${PILGRIM_EXPENSE_CATEGORY_LABELS[category]} খাত তালিকা থেকে বাদ দিন`} onClick={() => savePilgrimExpenseCategorySettings(customPilgrimExpenseCategories, [...hiddenPilgrimExpenseCategories, category])} className="font-black text-rose-700">×</button></span>
                  ))}
                  {hiddenPilgrimExpenseCategories.map((category) => (
                    <button key={category} type="button" onClick={() => savePilgrimExpenseCategorySettings(customPilgrimExpenseCategories, hiddenPilgrimExpenseCategories.filter((item) => item !== category))} className="rounded-full border border-stone-200 bg-white px-2 py-1 text-[10px] text-emerald-800">+ {PILGRIM_EXPENSE_CATEGORY_LABELS[category]} ফিরিয়ে আনুন</button>
                  ))}
                </div>
              </section>}

              <div className="space-y-2">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <p className="text-xs text-stone-600">যে যে খাতে খরচ হয়েছে, প্রতিটির পাশে টাকার পরিমাণ লিখুন। ফাঁকা বা ০ টাকা দেওয়া খাত সংরক্ষণ হবে না।</p>
                  <button type="button" onClick={handleAddCustomManualExpenseLine} disabled={manualCustomCategoryCount >= 10} className="shrink-0 inline-flex items-center justify-center gap-1 rounded-lg border border-dashed border-rose-300 bg-rose-50 px-3 py-2 text-[11px] font-bold text-rose-800 hover:bg-rose-100 disabled:opacity-50 disabled:cursor-not-allowed"><Plus className="h-3.5 w-3.5" />নিজস্ব নতুন খাত যোগ</button>
                </div>
                <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
                  {PILGRIM_EXPENSE_CATEGORIES.filter((category) => !hiddenPilgrimExpenseCategories.includes(category)).map((category) => {
                    const inputId = `manual-expense-amount-${category}`;
                    const line = manualExpenseLines[category];
                    return (
                      <div key={category} className="rounded-xl border border-stone-200 bg-stone-50 px-3 py-2 space-y-2">
                        <div className="grid grid-cols-[minmax(0,1fr)_140px] sm:grid-cols-[minmax(0,1fr)_180px] items-center gap-3">
                          <label htmlFor={inputId} className="text-xs font-semibold text-stone-800">{PILGRIM_EXPENSE_CATEGORY_LABELS[category]}</label>
                          <div className="relative">
                            <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-xs text-stone-500">৳</span>
                            <input
                              id={inputId}
                              aria-label={`${PILGRIM_EXPENSE_CATEGORY_LABELS[category]} খরচের পরিমাণ`}
                              type="number"
                              min="0"
                              step="1"
                              value={line.amount || ''}
                              onChange={(e) => updateManualExpenseLine(category, { amount: Number(e.target.value) || 0 })}
                              placeholder="০"
                              className="w-full pl-7 pr-2.5 py-2 text-sm font-bold rounded-lg border border-stone-300 bg-white text-right focus:outline-none focus:ring-1 focus:ring-[#0B3D2E]"
                            />
                          </div>
                        </div>
                        {line.amount > 0 && (
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 border-t border-stone-200 pt-2">
                            <div>
                              <label htmlFor={`manual-expense-voucher-${category}`} className="block text-[11px] font-semibold text-stone-600 mb-1">ভাউচার নং (ঐচ্ছিক)</label>
                              <input
                                id={`manual-expense-voucher-${category}`}
                                type="text"
                                maxLength={60}
                                value={line.voucherNo}
                                onChange={(e) => updateManualExpenseLine(category, { voucherNo: e.target.value })}
                                placeholder="যেমন: VCH-102"
                                className="w-full px-2.5 py-2 text-xs rounded-lg border border-stone-300 bg-white"
                              />
                            </div>
                            <div>
                              <label htmlFor={`manual-expense-receipt-${category}`} className="block text-[11px] font-semibold text-stone-600 mb-1">মানি রিসিট (ঐচ্ছিক)</label>
                              <input
                                id={`manual-expense-receipt-${category}`}
                                type="file"
                                accept="image/jpeg,image/png,image/webp,application/pdf"
                                disabled={line.isReceiptUploading}
                                onChange={(e) => {
                                  const file = e.currentTarget.files?.[0] || null;
                                  e.currentTarget.value = '';
                                  void handleManualExpenseReceiptUpload(category, file);
                                }}
                                className="w-full text-[11px] file:mr-2 file:px-2 file:py-1.5 file:rounded-md file:border-0 file:bg-white file:text-stone-700 file:font-semibold"
                              />
                              {line.isReceiptUploading ? (
                                <p className="mt-1 text-[10px] text-amber-700">রসিদ প্রস্তুত হচ্ছে...</p>
                              ) : line.receiptDataUrl ? (
                                <div className="mt-1 flex items-center justify-between gap-2 text-[10px]">
                                  <a href={line.receiptDataUrl} download={line.receiptFileName || 'money-receipt'} className="truncate text-emerald-800 underline">{line.receiptFileName || 'রসিদ ডাউনলোড করুন'}</a>
                                  <button type="button" onClick={() => handleRemoveManualExpenseReceipt(category)} className="shrink-0 text-rose-700 underline">বাদ দিন</button>
                                </div>
                              ) : (
                                <p className="mt-1 text-[10px] text-stone-500">JPG/PNG/WEBP: ৮ MB পর্যন্ত, সংকুচিত হবে; PDF: ৭০০ KB পর্যন্ত। সব রসিদ মিলিয়ে ২ MB সীমা।</p>
                              )}
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                  {Object.entries(manualExpenseLines).filter(([lineKey]) => lineKey.startsWith('custom:') || lineKey.startsWith('saved:')).map(([lineKey, line]) => renderManualExpenseLine(lineKey, line, lineKey.startsWith('custom:')))}
                </div>
                <div className="flex items-center justify-between rounded-xl bg-rose-50 px-3 py-2 text-sm font-bold text-rose-800">
                  <span>এই ফর্মের মোট</span>
                  <span>{formatBDT(Object.values(manualExpenseLines).reduce((sum, line) => sum + Math.max(0, Number(line.amount) || 0), 0))}</span>
                </div>
              </div>

              <div>
                <label htmlFor="manual-expense-date" className="block text-xs font-bold text-stone-700 mb-1">তারিখ *</label>
                <input id="manual-expense-date" required type="date" value={manualExpenseDate} onChange={(e) => setManualExpenseDate(e.target.value)} className="w-full px-3 py-2 text-xs rounded-xl border border-stone-300 bg-stone-50" />
              </div>

              <div>
                <label htmlFor="manual-expense-note" className="block text-xs font-bold text-stone-700 mb-1">সব যোগ করা খরচের নোট (ঐচ্ছিক)</label>
                <input id="manual-expense-note" type="text" maxLength={300} value={manualExpenseNote} onChange={(e) => setManualExpenseNote(e.target.value)} placeholder="খরচ সম্পর্কে অতিরিক্ত তথ্য" className="w-full px-3 py-2 text-xs rounded-xl border border-stone-300" />
              </div>

              <div className="pt-2 flex gap-2">
                <button type="button" onClick={() => setIsManualPilgrimExpenseModalOpen(false)} disabled={isAnyManualReceiptUploading} className="flex-1 py-2.5 bg-stone-100 hover:bg-stone-200 text-stone-700 rounded-xl text-xs font-bold cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed">বাতিল</button>
                <button type="submit" disabled={isAnyManualReceiptUploading} className="flex-1 py-2.5 bg-rose-700 hover:bg-rose-800 text-white rounded-xl text-xs font-bold cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed">{isAnyManualReceiptUploading ? 'রসিদ প্রস্তুত হচ্ছে...' : 'খরচগুলো সংরক্ষণ করুন'}</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ======================================================== */}
      {/* MODAL 3: নতুন হাজী হিসাব যোগ (Add New Pilgrim Record)     */}
      {/* ======================================================== */}
      {isAddPilgrimModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
          <div className="bg-white rounded-3xl p-6 max-w-lg w-full shadow-2xl border border-stone-200 max-h-[90vh] overflow-y-auto">
            <div className="flex justify-between items-center mb-4 pb-3 border-b border-stone-100">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-lg bg-[#C9A24B]/20 text-[#0B3D2E] flex items-center justify-center font-bold">
                  <Plus className="w-4 h-4" />
                </div>
                <div>
                  <h4 className="font-extrabold text-stone-900 text-sm">নতুন হাজী / ওমরাহ্ হিসাব তৈরি</h4>
                  <p className="text-[11px] text-stone-500">যাত্রীর নাম, প্যাকেজ রেট ও খরচ বিবরণী</p>
                </div>
              </div>
              <button
                onClick={() => setIsAddPilgrimModalOpen(false)}
                className="text-stone-400 hover:text-stone-700 text-lg cursor-pointer"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleSaveNewPilgrim} className="space-y-3.5">
              <div>
                <label className="block text-xs font-bold text-stone-700 mb-1">ক্যাটাগরি নির্ধারণ *</label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setNewPilgrimType('hajj');
                      setNewPilgrimPrice(650000);
                      setNewPilgrimPackage('বেসরকারি ভিআইপি হজ্ব প্যাকেজ (৪০ দিন)');
                    }}
                    className={`py-2 text-xs font-bold rounded-xl border transition-all cursor-pointer ${
                      newPilgrimType === 'hajj'
                        ? 'bg-[#0B3D2E] text-[#C9A24B] border-[#0B3D2E]'
                        : 'bg-stone-50 text-stone-700 border-stone-200'
                    }`}
                  >
                    মূল হজ (Main Hajj)
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setNewPilgrimType('umrah');
                      setNewPilgrimPrice(165000);
                      setNewPilgrimPackage('পবিত্র ওমরাহ কাফেলা প্যাকেজ (১৫ দিন)');
                    }}
                    className={`py-2 text-xs font-bold rounded-xl border transition-all cursor-pointer ${
                      newPilgrimType === 'umrah'
                        ? 'bg-[#0B3D2E] text-[#C9A24B] border-[#0B3D2E]'
                        : 'bg-stone-50 text-stone-700 border-stone-200'
                    }`}
                  >
                    ওমরাহ্ হজ (Umrah)
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-stone-700 mb-1">হাজীর পূর্ণ নাম *</label>
                <input
                  type="text"
                  required
                  placeholder="যেমন: আলহাজ্ব মো: আব্দুস সামাদ"
                  value={newPilgrimName}
                  onChange={(e) => setNewPilgrimName(e.target.value)}
                  className="w-full px-3 py-2 text-xs font-bold rounded-xl border border-stone-300 focus:outline-none focus:ring-1 focus:ring-[#0B3D2E]"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-stone-700 mb-1">মোবাইল নম্বর *</label>
                  <input
                    type="text"
                    required
                    placeholder="01712-XXXXXX"
                    value={newPilgrimPhone}
                    onChange={(e) => setNewPilgrimPhone(e.target.value)}
                    className="w-full px-3 py-2 text-xs rounded-xl border border-stone-300"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-stone-700 mb-1">জেলা / ঠিকানা</label>
                  <input
                    type="text"
                    value={newPilgrimDistrict}
                    onChange={(e) => setNewPilgrimDistrict(e.target.value)}
                    className="w-full px-3 py-2 text-xs rounded-xl border border-stone-300"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-stone-700 mb-1">পাসপোর্ট নম্বর</label>
                  <input
                    type="text"
                    placeholder="A09876543"
                    value={newPilgrimPassport}
                    onChange={(e) => setNewPilgrimPassport(e.target.value)}
                    className="w-full px-3 py-2 text-xs font-mono rounded-xl border border-stone-300"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-stone-700 mb-1">এনআইডি নম্বর</label>
                  <input
                    type="text"
                    placeholder="জাতীয় পরিচয়পত্র নং"
                    value={newPilgrimNid}
                    onChange={(e) => setNewPilgrimNid(e.target.value)}
                    className="w-full px-3 py-2 text-xs font-mono rounded-xl border border-stone-300"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-stone-700 mb-1">প্যাকেজের নাম</label>
                <input
                  type="text"
                  value={newPilgrimPackage}
                  onChange={(e) => setNewPilgrimPackage(e.target.value)}
                  className="w-full px-3 py-2 text-xs rounded-xl border border-stone-300 bg-stone-50"
                />
              </div>

              <div className="grid grid-cols-3 gap-2.5">
                <div>
                  <label className="block text-xs font-bold text-stone-700 mb-1">প্যাকেজ মূল্য (৳)</label>
                  <input
                    type="number"
                    required
                    value={newPilgrimPrice}
                    onChange={(e) => setNewPilgrimPrice(Number(e.target.value))}
                    className="w-full px-2.5 py-1.5 text-xs font-bold rounded-xl border border-stone-300 text-right"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-stone-700 mb-1">বিশেষ ছাড় (৳)</label>
                  <input
                    type="number"
                    value={newPilgrimDiscount}
                    onChange={(e) => setNewPilgrimDiscount(Number(e.target.value))}
                    className="w-full px-2.5 py-1.5 text-xs font-bold rounded-xl border border-stone-300 text-right text-rose-600"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-stone-700 mb-1">প্রাথমিক জমা (৳)</label>
                  <input
                    type="number"
                    value={newPilgrimInitialDeposit}
                    onChange={(e) => setNewPilgrimInitialDeposit(Number(e.target.value))}
                    className="w-full px-2.5 py-1.5 text-xs font-bold rounded-xl border border-stone-300 text-right text-emerald-700"
                  />
                </div>
              </div>

              <p className="text-[11px] text-stone-400 bg-stone-50 p-2.5 rounded-xl border border-stone-200">
                💡 এন্ট্রি করার সাথে সাথে এই যাত্রীর জন্য বিমান টিকেট, ভিসা, মক্কা ও মদিনা হোটেল, মোয়াল্লেম ফি ও ক্যাটারিংয়ের স্বয়ংক্রিয় খরচের হিসাব রেডি হয়ে যাবে, যা আপনি পরবর্তীতে যে কোনো সময় কাস্টমাইজ করতে পারবেন।
              </p>

              <div className="pt-2 flex gap-2">
                <button
                  type="button"
                  onClick={() => setIsAddPilgrimModalOpen(false)}
                  className="flex-1 py-2.5 bg-stone-100 hover:bg-stone-200 text-stone-700 rounded-xl text-xs font-bold transition-colors cursor-pointer"
                >
                  বাতিল
                </button>
                <button
                  type="submit"
                  className="flex-1 py-2.5 bg-[#0B3D2E] hover:bg-[#0B3D2E] text-[#C9A24B] font-bold rounded-xl text-xs transition-colors cursor-pointer shadow-sm"
                >
                  হিসাব তৈরি করুন
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ======================================================== */}
      {/* MODAL 4: অন্যান্য আয় ও পরিচালন ব্যয় যোগ (Add Income/Expense) */}
      {/* ======================================================== */}
      {isOfficeExpModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
          <div className="bg-white rounded-3xl p-6 max-w-md w-full shadow-2xl border border-stone-200">
            <div className="flex justify-between items-center mb-4 pb-3 border-b border-stone-100">
              <div className="flex items-center gap-2">
                <div
                  className={`w-8 h-8 rounded-lg flex items-center justify-center font-bold ${
                    officeEntryType === 'income'
                      ? 'bg-emerald-100 text-emerald-800'
                      : 'bg-rose-100 text-rose-800'
                  }`}
                >
                  <Building2 className="w-4 h-4" />
                </div>
                <div>
                  <h4 className="font-extrabold text-stone-900 text-sm">
                    {editingOfficeExpense ? 'আয় / ব্যয় এন্ট্রি সম্পাদনা' : isOfficeOverheadEntry ? 'নতুন অফিস ওভারহেড ব্যয় যুক্ত করুন' : officeEntryType === 'income' ? 'নতুন আয় যুক্ত করুন' : 'নতুন পরিচালন ব্যয় যুক্ত করুন'}
                  </h4>
                  <p className="text-[11px] text-stone-500">
                    {isOfficeOverheadEntry
                      ? officeExpType === 'hajj_overhead' ? 'শুধু মূল হজের অফিস ওভারহেড হিসেবে সংরক্ষিত হবে' : 'শুধু ওমরাহ্ হজের অফিস ওভারহেড হিসেবে সংরক্ষিত হবে'
                      : officeEntryType === 'income'
                      ? 'সার্ভিস চার্জ, কনসালটেন্সি ফি, কমিশন বা অনুদান'
                      : 'ভাড়া, বেতন, ইউটিলিটি, লাইসেন্স বা প্রচারণা খরচ'}
                  </p>
                </div>
              </div>
              <button
                onClick={() => {
                  setIsOfficeExpModalOpen(false);
                  setIsOfficeOverheadEntry(false);
                }}
                className="text-stone-400 hover:text-stone-700 text-lg cursor-pointer"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleSaveOfficeExpense} className="space-y-3.5">
              {/* Income vs Expense Toggle */}
              <div>
                <label className="block text-xs font-bold text-stone-700 mb-1">এন্ট্রির ধরণ নির্ধারণ *</label>
                {isOfficeOverheadEntry ? (
                  <div className="py-2 text-xs font-bold rounded-xl border border-amber-200 bg-amber-50 text-amber-900 text-center">
                    − অফিস ওভারহেড ব্যয় · {officeExpType === 'hajj_overhead' ? 'মূল হজ' : 'ওমরাহ্ হজ'}
                  </div>
                ) : (
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setOfficeEntryType('income');
                      setOfficeExpType('general');
                      setOfficeExpCategory('consultancy_fee');
                      setOfficeExpPayer('মুত্তাকী ক্যাশিয়ার');
                    }}
                    className={`py-2 text-xs font-bold rounded-xl border transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
                      officeEntryType === 'income'
                        ? 'bg-emerald-700 text-white border-emerald-700 shadow-xs'
                        : 'bg-stone-50 text-stone-700 border-stone-200'
                    }`}
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>+ অন্যান্য আয় (Income)</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setOfficeEntryType('expense');
                      setOfficeExpCategory('rent');
                      setOfficeExpPayer('অফিস অ্যাকাউন্টস');
                    }}
                    className={`py-2 text-xs font-bold rounded-xl border transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
                      officeEntryType === 'expense'
                        ? 'bg-rose-700 text-white border-rose-700 shadow-xs'
                        : 'bg-stone-50 text-stone-700 border-stone-200'
                    }`}
                  >
                    <span>- পরিচালন ব্যয় (Expense)</span>
                  </button>
                </div>
                )}
              </div>

              <div>
                <label className="block text-xs font-bold text-stone-700 mb-1">
                  {officeEntryType === 'income' ? 'আয়ের বিবরণ / খাত *' : 'ব্যয়ের বিবরণ / টাইটেল *'}
                </label>
                <input
                  type="text"
                  required
                  placeholder={
                    officeEntryType === 'income'
                      ? 'যেমন: হজ গাইডেন্স ও কনসালটেন্সি ফি / এয়ার টিকিট সার্ভিস কমিশন'
                      : 'যেমন: অফিস ভাড়া - অক্টোবর / স্টাফ বেতন / বিদ্যুৎ বিল'
                  }
                  value={officeExpTitle}
                  onChange={(e) => setOfficeExpTitle(e.target.value)}
                  className="w-full px-3 py-2 text-xs font-bold rounded-xl border border-stone-300 focus:outline-none focus:ring-1 focus:ring-[#0B3D2E]"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-stone-700 mb-1">ক্যাটাগরি</label>
                  <select
                    value={officeExpCategory}
                    onChange={(e) => setOfficeExpCategory(e.target.value as any)}
                    className="w-full px-3 py-2 text-xs rounded-xl border border-stone-300 bg-stone-50"
                  >
                    {officeEntryType === 'income' ? (
                      <>
                        <option value="consultancy_fee">কনসালটেন্সি ফি</option>
                        <option value="service_charge">সার্ভিস ও প্রসেসিং চার্জ</option>
                        <option value="commission">কমিশন ও ইনসেন্টিভ</option>
                        <option value="donation_sponsor">অনুদান ও স্পন্সরশিপ</option>
                        <option value="other">অন্যান্য আয়</option>
                      </>
                    ) : (
                      <>
                        <option value="rent">অফিস ভাড়া</option>
                        <option value="salary">স্টাফ বেতন</option>
                        <option value="utility">বিদ্যুৎ ও ইন্টারনেট</option>
                        <option value="marketing">বিজ্ঞাপন ও প্রচারণা</option>
                        <option value="stationery">আপ্যায়ন ও স্টেশনারি</option>
                        <option value="legal_license">লাইসেন্স ও সরকারি ফি</option>
                        <option value="other">অন্যান্য ব্যয়</option>
                      </>
                    )}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-stone-700 mb-1">হিসাবের ধরন</label>
                  <select
                    value={officeExpType}
                    disabled={isOfficeOverheadEntry}
                    onChange={(e) => setOfficeExpType(e.target.value as any)}
                    className="w-full px-3 py-2 text-xs rounded-xl border border-stone-300 bg-stone-50 disabled:opacity-70"
                  >
                    <option value="general">সাধারণ কাফেলা হিসাব</option>
                    <option value="hajj_overhead">মূল হজ ওভারহেড</option>
                    <option value="umrah_overhead">ওমরাহ্ ওভারহেড</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-stone-700 mb-1">
                    টাকার পরিমাণ (৳ BDT) *
                  </label>
                  <input
                    type="number"
                    required
                    min="1"
                    placeholder="টাকার অংক"
                    value={officeExpAmount || ''}
                    onChange={(e) => setOfficeExpAmount(Number(e.target.value))}
                    className={`w-full px-3 py-2 text-xs font-bold rounded-xl border border-stone-300 text-right ${
                      officeEntryType === 'income' ? 'text-emerald-700' : 'text-rose-600'
                    }`}
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-stone-700 mb-1">তারিখ</label>
                  <input
                    type="date"
                    required
                    value={officeExpDate}
                    onChange={(e) => setOfficeExpDate(e.target.value)}
                    className="w-full px-3 py-2 text-xs rounded-xl border border-stone-300 bg-stone-50"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-stone-700 mb-1">ভাউচার / রসিদ নং</label>
                  <input
                    type="text"
                    placeholder={officeEntryType === 'income' ? 'REC-201' : 'VCH-102'}
                    value={officeExpVoucher}
                    onChange={(e) => setOfficeExpVoucher(e.target.value)}
                    className="w-full px-3 py-2 text-xs rounded-xl border border-stone-300 bg-stone-50"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-stone-700 mb-1">
                    {officeEntryType === 'income' ? 'গ্রহীতা / কর্মকর্তা' : 'পরিশোধকারী'}
                  </label>
                  <input
                    type="text"
                    value={officeExpPayer}
                    onChange={(e) => setOfficeExpPayer(e.target.value)}
                    className="w-full px-3 py-2 text-xs rounded-xl border border-stone-300 bg-stone-50"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-stone-700 mb-1">বিস্তারিত নোট</label>
                <input
                  type="text"
                  placeholder="অতিরিক্ত কোনো তথ্য"
                  value={officeExpNote}
                  onChange={(e) => setOfficeExpNote(e.target.value)}
                  className="w-full px-3 py-2 text-xs rounded-xl border border-stone-300 bg-stone-50"
                />
              </div>

              <div className="rounded-xl border border-stone-200 bg-stone-50 p-3">
                <label className="block text-xs font-bold text-stone-700 mb-1">এই আয় / ব্যয়ের মানি রিসিট</label>
                <input type="file" accept="image/jpeg,image/png,image/webp,application/pdf" disabled={isOfficeReceiptUploading} onChange={(e) => { const file = e.currentTarget.files?.[0] || null; e.currentTarget.value = ''; void handleOfficeReceiptUpload(file); }} className="w-full text-[11px] file:mr-2 file:px-2 file:py-1.5 file:rounded-md file:border-0 file:bg-white file:text-stone-700 file:font-semibold" />
                {isOfficeReceiptUploading ? <p className="mt-1 text-[10px] text-amber-700">রসিদ প্রস্তুত হচ্ছে...</p> : officeReceiptDataUrl ? <div className="mt-1 flex items-center justify-between gap-2 text-[10px]"><a href={officeReceiptDataUrl} download={officeReceiptFileName || 'money-receipt'} className="truncate text-emerald-800 underline">{officeReceiptFileName || 'রসিদ ডাউনলোড করুন'}</a><button type="button" onClick={() => { setOfficeReceiptDataUrl(''); setOfficeReceiptFileName(''); setOfficeReceiptMimeType(''); setIsOfficeReceiptRemoved(true); }} className="shrink-0 text-rose-700 underline">রসিদ বাদ দিন</button></div> : <p className="mt-1 text-[10px] text-stone-500">JPG/PNG/WEBP: ৮ MB পর্যন্ত (সংকুচিত হবে); PDF: ১.২ MB পর্যন্ত।</p>}
              </div>

              <div className="pt-2 flex gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setIsOfficeExpModalOpen(false);
                    setIsOfficeOverheadEntry(false);
                  }}
                  className="flex-1 py-2.5 bg-stone-100 hover:bg-stone-200 text-stone-700 rounded-xl text-xs font-bold transition-colors cursor-pointer"
                >
                  বাতিল
                </button>
                <button
                  type="submit"
                  disabled={isOfficeReceiptUploading}
                  className={`flex-1 py-2.5 text-white font-bold rounded-xl text-xs transition-colors cursor-pointer shadow-sm ${
                    officeEntryType === 'income'
                      ? 'bg-emerald-700 hover:bg-emerald-800'
                      : 'bg-[#0B3D2E] hover:bg-[#0B3D2E] text-[#C9A24B]'
                  }`}
                >
                  {isOfficeReceiptUploading ? 'রসিদ প্রস্তুত হচ্ছে...' : editingOfficeExpense ? 'পরিবর্তন সংরক্ষণ করুন' : officeEntryType === 'income' ? 'আয় সংরক্ষণ করুন' : 'খরচ সংরক্ষণ করুন'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ======================================================== */}
      {/* MODAL 5: পেশাদার A4 ডুয়াল মানি রিসিট ও পেমেন্ট প্রিন্ট    */}
      {/* ======================================================== */}
      {printPilgrim &&
        (() => {
          const livePrintPilgrim =
            hajiFinanceRecords.find((r) => r.id === printPilgrim.id) || printPilgrim;
          const liveInquiry = findLinkedInquiryForFinance(livePrintPilgrim);
          const hajiPhotoUrl =
            liveInquiry?.photoUrl?.trim() ||
            liveInquiry?.pilgrimPhoto?.trim() ||
            liveInquiry?.idCardData?.photoUrl?.trim() ||
            liveInquiry?.passportDocUrl;
          const paymentsList = getDisplayPaymentsForRecord(livePrintPilgrim);
          const selectedPayment =
            (printPaymentId ? paymentsList.find((p) => p.id === printPaymentId) : undefined) ||
            paymentsList[paymentsList.length - 1] ||
            null;

          const paymentMethodLabels: Record<string, string> = {
            bank: 'ব্যাংক ট্রান্সফার',
            cash: 'নগদ ক্যাশ',
            bkash: 'বিকাশ',
            nagad: 'নগদ',
            check: 'ব্যাংক চেক',
            other: 'অন্যান্য'
          };

          const resolvedGroup =
            liveInquiry?.selectedGroup ||
            extractItemGroup(livePrintPilgrim, inquiries, kafelaGroups) ||
            'নির্ধারিত নয়';
          const grossFee =
            Number(livePrintPilgrim.packagePrice || 0) ||
            Number(livePrintPilgrim.finalTotalAmount || 0) +
              Number(livePrintPilgrim.discountAmount || 0);

          const renderDualReceiptHalf = (copyBadge: string, copyKey: string) => (
            <div
              key={copyKey}
              className="haji-dual-receipt-half bg-white border border-stone-300 rounded-xl p-3 sm:p-4 flex flex-col justify-between gap-1.5"
            >
              {/* Mandatory Header: Left Haji Photo + Center Company Info + Right Copy Badge */}
              <div className="pb-1.5 border-b-2 border-stone-800 flex items-center gap-2.5">
                <div className="w-12 sm:w-14 print:w-[46px] shrink-0">
                  {hajiPhotoUrl ? (
                    <img
                      src={hajiPhotoUrl}
                      alt={livePrintPilgrim.hajiName}
                      className="w-12 sm:w-14 print:w-[46px] aspect-[7/9] object-contain bg-stone-50 border border-stone-300 rounded"
                    />
                  ) : (
                    <div className="w-12 sm:w-14 print:w-[46px] aspect-[7/9] border border-dashed border-stone-300 rounded flex items-center justify-center text-[8px] text-stone-400 text-center p-0.5">
                      ছবি
                    </div>
                  )}
                </div>

                <div className="flex-1 text-center leading-tight space-y-0.5">
                  <h2 className="text-base sm:text-lg print:text-[17px] font-extrabold text-[#0B3D2E] leading-tight">
                    {printSlipSiteName}
                  </h2>
                  <h3 className="text-[11px] sm:text-xs print:text-[10.5px] font-bold text-[#9a722c] print:text-stone-800">
                    হাজী পেমেন্ট জমা ও মানি রিসিট বিবরণী (
                    {livePrintPilgrim.hajiType === 'hajj' ? 'মূল হজ লেজার' : 'ওমরাহ্‌ লেজার'})
                  </h3>
                  <p className="text-[9.5px] print:text-[8.5px] text-stone-600 leading-tight">
                    হেড অফিস: {printSlipAddress}
                  </p>
                  <p className="text-[9.5px] print:text-[8.5px] font-semibold text-stone-700 leading-tight">
                    মোবাইল: {printSlipPhone}
                  </p>
                </div>

                <div className="w-20 sm:w-24 print:w-[82px] shrink-0 flex flex-col items-end justify-start">
                  <span className="inline-block px-2 py-0.5 rounded border border-[#0B3D2E] bg-[#0B3D2E] text-[#C9A24B] text-[9.5px] print:text-[8.5px] font-extrabold whitespace-nowrap">
                    {copyBadge}
                  </span>
                </div>
              </div>

              {/* Reference & Print Date Bar */}
              <div className="grid grid-cols-2 bg-stone-100 px-2.5 py-1 text-[10px] print:text-[9px] font-bold border border-stone-300 rounded">
                <span>
                  আইডি: {getUnifiedHajiId(livePrintPilgrim)}
                </span>
                <span className="text-right">
                  {selectedPayment
                    ? `সর্বশেষ জমার তারিখ: ${selectedPayment.date}`
                    : `তারিখ: ${new Date().toLocaleDateString('bn-BD')}`}
                </span>
              </div>

              {/* Pilgrim Info Rows (Side-by-Side Labels & Values) */}
              <div className="grid grid-cols-2 gap-x-5 gap-y-0.5 text-[10px] print:text-[9px]">
                <div className="flex items-baseline gap-1.5 border-b border-stone-200 py-0.5">
                  <span className="text-stone-500 shrink-0">হাজীর নাম:</span>
                  <span className="font-bold text-stone-900 truncate uppercase">
                    {getPilgrimEnglishName(livePrintPilgrim)}
                  </span>
                </div>
                <div className="flex items-baseline gap-1.5 border-b border-stone-200 py-0.5">
                  <span className="text-stone-500 shrink-0">মোবাইল নম্বর:</span>
                  <span className="font-mono font-bold text-stone-800">
                    {livePrintPilgrim.phone}
                  </span>
                </div>
                <div className="flex items-baseline gap-1.5 border-b border-stone-200 py-0.5">
                  <span className="text-stone-500 shrink-0">পাসপোর্ট নম্বর:</span>
                  <span className="font-mono text-stone-800">
                    {livePrintPilgrim.passportNo || liveInquiry?.passportNo || 'প্রক্রিয়াধীন'}
                  </span>
                </div>
                <div className="flex items-baseline gap-1.5 border-b border-stone-200 py-0.5">
                  <span className="text-stone-500 shrink-0">NID নম্বর:</span>
                  <span className="font-mono text-stone-800">
                    {livePrintPilgrim.nidNo || liveInquiry?.nidNo || liveInquiry?.passportOrNid || 'নেই'}
                  </span>
                </div>
                <div className="flex items-baseline gap-1.5 border-b border-stone-200 py-0.5">
                  <span className="text-stone-500 shrink-0">নির্বাচিত প্যাকেজ:</span>
                  <span className="font-semibold text-emerald-900 truncate">
                    {livePrintPilgrim.packageName}
                  </span>
                </div>
                <div className="flex items-baseline gap-1.5 border-b border-stone-200 py-0.5">
                  <span className="text-stone-500 shrink-0">কাফেলা গ্রুপ:</span>
                  <span className="font-semibold text-purple-900 truncate">{resolvedGroup}</span>
                </div>
              </div>

              {/* Financial Summary Bar (Package Fee, Discount, Net Total, Total Paid, Due) */}
              <div className="bg-stone-50 border border-stone-200 rounded-lg px-2.5 py-1 grid grid-cols-2 sm:grid-cols-4 gap-x-3 gap-y-0.5 text-[9.5px] print:text-[8.5px] text-stone-700">
                <div className="flex items-baseline gap-1">
                  <span className="shrink-0">প্যাকেজ ফি:</span>
                  <span className="font-mono font-bold text-stone-900">
                    {formatBDT(grossFee)}
                  </span>
                  {livePrintPilgrim.discountAmount > 0 && (
                    <span className="text-[8px] text-amber-700 font-semibold">
                      (-{formatBDT(livePrintPilgrim.discountAmount)})
                    </span>
                  )}
                </div>
                <div className="flex items-baseline gap-1">
                  <span className="shrink-0">মোট প্রদেয়:</span>
                  <span className="font-mono font-extrabold text-[#0B3D2E]">
                    {formatBDT(livePrintPilgrim.finalTotalAmount)}
                  </span>
                </div>
                <div className="flex items-baseline gap-1 text-emerald-800 font-bold">
                  <span className="shrink-0">সর্বমোট জমা:</span>
                  <span className="font-mono">{formatBDT(livePrintPilgrim.totalDeposited)}</span>
                </div>
                <div className="flex items-baseline gap-1 text-rose-700 font-bold">
                  <span className="shrink-0">বকেয়া (Due):</span>
                  <span className="font-mono">{formatBDT(livePrintPilgrim.dueAmount)}</span>
                </div>
              </div>

              {/* ALL Deposits List + Receipt Images Shown Together */}
              <div className="space-y-1">
                <div className="flex items-center justify-between text-[9px] print:text-[8px]">
                  <span className="font-extrabold text-stone-800">
                    সকল টাকা জমার লিস্ট ও মানি রসিদের ছবি (তারিখসহ):
                  </span>
                  <span className="text-stone-500 font-semibold">
                    মোট কিস্তি: {paymentsList.length}টি
                  </span>
                </div>

                {paymentsList.length === 0 ? (
                  <div className="text-stone-500 py-2 text-center font-medium text-[9.5px] border border-dashed border-stone-300 rounded-lg bg-stone-50/50">
                    এখনো কোনো পেমেন্ট কিস্তি জমা করা হয়নি
                  </div>
                ) : (
                  <div
                    className={`grid gap-1.5 ${
                      paymentsList.length === 1
                        ? 'grid-cols-1'
                        : paymentsList.length === 2
                        ? 'grid-cols-2'
                        : 'grid-cols-2 sm:grid-cols-3'
                    }`}
                  >
                    {paymentsList.map((pmt, idx) => {
                      const eff = getEffectivePaymentReceipt(pmt, idx, liveInquiry);
                      const isPdf = Boolean(
                        eff?.url &&
                          (eff.mimeType === 'application/pdf' ||
                            eff.url.startsWith('data:application/pdf'))
                      );
                      const isAdm =
                        idx === 0 &&
                        (!pmt.note ||
                          pmt.note.includes('রেজিস্ট্রেশন') ||
                          pmt.note.includes('অ্যাডমিশন'));
                      const isHighlighted = paymentsList.length > 1 && pmt.id === selectedPayment?.id;

                      return (
                        <div
                          key={pmt.id || idx}
                          className={`rounded-lg border p-1.5 flex items-center justify-between gap-2 ${
                            isHighlighted
                              ? 'bg-emerald-50/60 border-emerald-400'
                              : 'bg-white border-stone-300'
                          }`}
                        >
                          {/* Deposit Details */}
                          <div className="min-w-0 flex-1 space-y-0.5 text-[8.5px] print:text-[7.8px] leading-tight">
                            <div className="flex flex-wrap items-center gap-1">
                              <span className="px-1 py-0.2 rounded bg-[#0B3D2E] text-[#C9A24B] font-bold text-[8px] print:text-[7px]">
                                {isAdm ? '#১ অ্যাডমিশন' : `#${idx + 1}`}
                              </span>
                              <span className="font-mono font-bold text-stone-700">{pmt.date}</span>
                            </div>
                            <div className="font-mono font-black text-emerald-800 text-[10px] print:text-[9.5px]">
                              {formatBDT(pmt.amount)}
                            </div>
                            <div className="text-stone-600 truncate">
                              {paymentMethodLabels[pmt.method] || pmt.method}
                              {pmt.voucherNo ? ` • ${pmt.voucherNo}` : ''}
                            </div>
                            {pmt.status === 'pending' && (
                              <span className="inline-block text-[7.5px] font-bold text-amber-800">
                                (অপেক্ষমাণ)
                              </span>
                            )}
                          </div>

                          {/* Receipt Image or 'অফিসে জমা' */}
                          <div
                            className={`shrink-0 flex flex-col items-center justify-center rounded border bg-stone-50 overflow-hidden ${
                              paymentsList.length === 1
                                ? 'w-32 h-[72px] print:h-[68px]'
                                : 'w-16 h-12 print:w-[58px] print:h-[44px]'
                            } border-amber-300`}
                          >
                            {eff?.url ? (
                              isPdf ? (
                                <div className="flex flex-col items-center justify-center p-1 text-center">
                                  <FileText className="w-4 h-4 text-rose-600" />
                                  <span className="text-[7px] font-bold text-stone-700">PDF রসিদ</span>
                                </div>
                              ) : (
                                <img
                                  src={eff.url}
                                  alt={`রসিদ #${idx + 1}`}
                                  className="w-full h-full object-contain bg-white"
                                />
                              )
                            ) : (
                              <span className="px-1 py-0.5 text-center font-extrabold text-stone-700 text-[7.5px] print:text-[7px] leading-tight">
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

              {/* Mandatory Bottom Signatures */}
              <div className="pt-3 print:pt-4 flex justify-between items-end text-[9.5px] print:text-[8.5px] text-stone-600">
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

          const modalNode = (
            <div className="haji-print-slip-overlay fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
              <div className="bg-white rounded-3xl p-4 sm:p-6 max-w-3xl w-full shadow-2xl border-2 border-[#C9A24B] max-h-[94vh] overflow-y-auto print:border-0 print:rounded-none print:shadow-none print:p-0 print:max-w-full print:max-h-none print:overflow-visible">
                {/* Screen-Only Action & View Mode Bar */}
                <div className="print:hidden space-y-2.5 pb-3 mb-3 border-b border-stone-200">
                  <div className="flex flex-wrap justify-between items-center gap-2">
                    <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-stone-100 border border-stone-200">
                      <button
                        type="button"
                        onClick={() => setPrintReceiptViewMode('receipt')}
                        className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer transition-colors ${
                          printReceiptViewMode === 'receipt'
                            ? 'bg-[#0B3D2E] text-[#C9A24B] shadow-xs'
                            : 'text-stone-600 hover:text-[#0B3D2E]'
                        }`}
                      >
                        ১। পেমেন্ট রসিদ (A4 ডুয়াল)
                      </button>
                      <button
                        type="button"
                        onClick={() => setPrintReceiptViewMode('expenses')}
                        className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer transition-colors ${
                          printReceiptViewMode === 'expenses'
                            ? 'bg-[#0B3D2E] text-[#C9A24B] shadow-xs'
                            : 'text-stone-600 hover:text-[#0B3D2E]'
                        }`}
                      >
                        ২। খরচ ও হিসাব বিবরণী
                      </button>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => window.print()}
                        className="px-4 py-2 bg-[#0B3D2E] hover:bg-[#0B3D2E] text-[#C9A24B] font-bold rounded-xl text-xs flex items-center gap-1.5 transition-colors cursor-pointer shadow-sm"
                      >
                        <Printer className="w-3.5 h-3.5" />
                        <span>A4 প্রিন্ট / PDF সংরক্ষণ</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setPrintPilgrim(null);
                          setPrintPaymentId(null);
                        }}
                        className="p-2 text-stone-400 hover:text-stone-700 rounded-full hover:bg-stone-100 cursor-pointer"
                        aria-label="বন্ধ করুন"
                      >
                        <X className="w-5 h-5" />
                      </button>
                    </div>
                  </div>
                </div>

                {printReceiptViewMode === 'receipt' ? (
                  /* Printable A4 Dual Sheet (Top: ১। হাজির জন্য | Bottom: ২। অফিস কপি) */
                  <div className="haji-dual-receipt-card flex flex-col gap-2">
                    {renderDualReceiptHalf('১। হাজির জন্য', 'finance-haji-copy')}

                    {/* Dashed Cut Divider */}
                    <div className="haji-dual-cut-line flex items-center gap-2 my-1">
                      <div className="flex-1 border-t border-dashed border-stone-400" />
                      <span className="text-[9px] font-bold text-stone-400 tracking-wider select-none">
                        ✂ এখান থেকে কাটুন
                      </span>
                      <div className="flex-1 border-t border-dashed border-stone-400" />
                    </div>

                    {renderDualReceiptHalf('২। অফিস কপি', 'finance-office-copy')}
                  </div>
                ) : (
                  /* Printable Expense & Account Statement */
                  <div className="haji-print-slip-card p-6 bg-[#fffdf9] rounded-2xl border border-[#C9A24B]/30 space-y-5 text-stone-800 print:p-2 print:border-0">
                    <div className="text-center pb-4 border-b-2 border-[#0B3D2E]">
                      <h2 className="text-2xl font-black text-[#0B3D2E] tracking-wide">
                        {printSlipSiteName}
                      </h2>
                      <p className="text-xs text-stone-600 font-medium">
                        {printSlipAddress} | মোবাইল: {printSlipPhone}
                      </p>
                      <div className="inline-block mt-2 px-3 py-1 bg-[#0B3D2E] text-[#C9A24B] text-xs font-bold rounded-full uppercase tracking-wider">
                        মানি রিসিট ও হজযাত্রী ব্যয় বিবরণী
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-4 text-xs">
                      <div>
                        <span className="text-stone-400 block">হাজী আইডি:</span>
                        <span className="font-mono font-bold text-sm text-stone-900">
                          {getUnifiedHajiId(livePrintPilgrim)}
                        </span>
                      </div>
                      <div className="text-right">
                        <span className="text-stone-400 block">তারিখ:</span>
                        <span className="font-bold text-stone-800">
                          {new Date().toLocaleDateString('bn-BD')}
                        </span>
                      </div>
                      <div>
                        <span className="text-stone-400 block">যাত্রীর নাম:</span>
                        <span className="font-extrabold text-sm text-stone-900">
                          {livePrintPilgrim.hajiName}
                        </span>
                      </div>
                      <div className="text-right">
                        <span className="text-stone-400 block">মোবাইল নম্বর:</span>
                        <span className="font-bold text-stone-800">{livePrintPilgrim.phone}</span>
                      </div>
                      <div>
                        <span className="text-stone-400 block">পাসপোর্ট নং:</span>
                        <span className="font-mono font-bold text-stone-800">
                          {livePrintPilgrim.passportNo || 'প্রক্রিয়াধীন'}
                        </span>
                      </div>
                      <div className="text-right">
                        <span className="text-stone-400 block">প্যাকেজের বিবরণ:</span>
                        <span className="font-bold text-[#0B3D2E]">
                          {livePrintPilgrim.packageName}
                        </span>
                      </div>
                    </div>

                    <div className="bg-stone-50 p-4 rounded-xl border border-stone-200">
                      <div className="grid grid-cols-3 gap-2 text-center text-xs">
                        <div className="p-2 bg-white rounded-lg border border-stone-200">
                          <span className="text-[11px] text-stone-500 font-bold block mb-0.5">
                            ১. রেজিস্ট্রেশনকৃত টাকার পরিমাণ
                          </span>
                          <span className="font-black text-[#0B3D2E] text-sm">
                            {formatBDT(livePrintPilgrim.finalTotalAmount)}
                          </span>
                        </div>
                        <div className="p-2 bg-emerald-50/70 rounded-lg border border-emerald-200">
                          <span className="text-[11px] text-emerald-800 font-bold block mb-0.5">
                            ২. পরিশোধিত টাকার পরিমাণ
                          </span>
                          <span className="font-black text-emerald-700 text-sm">
                            {formatBDT(livePrintPilgrim.totalDeposited)}
                          </span>
                        </div>
                        <div className="p-2 bg-rose-50/70 rounded-lg border border-rose-200">
                          <span className="text-[11px] text-rose-800 font-bold block mb-0.5">
                            ৩. ডিউ টাকার পরিমাণ
                          </span>
                          <span className="font-black text-rose-600 text-sm">
                            {formatBDT(livePrintPilgrim.dueAmount)}
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* All Payment Deposits + Receipt Images */}
                    {paymentsList.length > 0 && (
                      <div>
                        <h5 className="font-bold text-xs text-stone-700 mb-2 uppercase tracking-wide">
                          টাকা জমার তালিকা ও মানি রসিদসমূহ (তারিখসহ):
                        </h5>
                        <div className="border border-stone-200 rounded-xl overflow-hidden bg-white">
                          <table className="w-full text-xs text-left">
                            <thead className="bg-stone-100 text-stone-600 font-bold">
                              <tr>
                                <th className="p-2">কিস্তি ও তারিখ</th>
                                <th className="p-2">মাধ্যম / ভাউচার</th>
                                <th className="p-2 text-right">পরিমাণ (৳)</th>
                                <th className="p-2 text-center">মানি রসিদ / ছবি</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-stone-100">
                              {paymentsList.map((pmt, idx) => {
                                const eff = getEffectivePaymentReceipt(pmt, idx, liveInquiry);
                                const isPdf = Boolean(
                                  eff?.url &&
                                    (eff.mimeType === 'application/pdf' ||
                                      eff.url.startsWith('data:application/pdf'))
                                );
                                return (
                                  <tr key={pmt.id || idx}>
                                    <td className="p-2">
                                      <span className="font-bold text-stone-800">
                                        {idx === 0 ? '#১ অ্যাডমিশন' : `#${idx + 1}`}
                                      </span>
                                      <div className="text-[11px] font-mono text-stone-500">
                                        {pmt.date}
                                      </div>
                                    </td>
                                    <td className="p-2 text-[11px] text-stone-700">
                                      <div>{paymentMethodLabels[pmt.method] || pmt.method}</div>
                                      {pmt.voucherNo && (
                                        <div className="font-mono text-stone-500">{pmt.voucherNo}</div>
                                      )}
                                    </td>
                                    <td className="p-2 text-right font-mono font-bold text-emerald-700">
                                      {formatBDT(pmt.amount)}
                                    </td>
                                    <td className="p-2 text-center">
                                      {eff?.url ? (
                                        isPdf ? (
                                          <span className="inline-block px-2 py-0.5 rounded bg-amber-50 border border-amber-200 text-amber-900 font-bold text-[10px]">
                                            PDF রসিদ
                                          </span>
                                        ) : (
                                          <img
                                            src={eff.url}
                                            alt={`রসিদ #${idx + 1}`}
                                            className="w-16 h-12 object-contain mx-auto rounded border border-amber-300 bg-white"
                                          />
                                        )
                                      ) : (
                                        <span className="inline-block px-2 py-0.5 rounded bg-stone-100 border border-stone-300 text-stone-700 font-bold text-[10px]">
                                          অফিসে জমা
                                        </span>
                                      )}
                                    </td>
                                  </tr>
                                );
                              })}
                            </tbody>
                          </table>
                        </div>
                      </div>
                    )}

                    <div>
                      <h5 className="font-bold text-xs text-stone-700 mb-2 uppercase tracking-wide">
                        ব্যয়ের খাতসমূহ (Cost Incurred per Haji):
                      </h5>
                      <div className="border border-stone-200 rounded-xl overflow-hidden">
                        <table className="w-full text-xs text-left">
                          <thead className="bg-stone-100 text-stone-600 font-bold">
                            <tr>
                              <th className="p-2.5">তারিখ</th>
                              <th className="p-2.5">খাতের বিবরণ</th>
                              <th className="p-2.5 text-right">পরিমাণ (৳)</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-stone-100">
                            {livePrintPilgrim.expenses.length === 0 ? (
                              <tr>
                                <td colSpan={3} className="p-3 text-center text-stone-500">
                                  এই হাজীর এখনো কোনো খরচের বিবরণ যুক্ত করা হয়নি।
                                </td>
                              </tr>
                            ) : (
                              livePrintPilgrim.expenses.map((e) => (
                                <tr key={e.id}>
                                  <td className="p-2.5 font-mono text-[11px] text-stone-600 whitespace-nowrap">
                                    {e.date || '—'}
                                  </td>
                                  <td className="p-2.5">
                                    <span className="font-semibold text-stone-800">{e.title}</span>
                                    {e.voucherNo && (
                                      <span className="ml-2 text-[10px] font-mono text-stone-500">
                                        (ভাউচার: {e.voucherNo})
                                      </span>
                                    )}
                                    {e.note && (
                                      <div className="text-[10px] text-stone-500">{e.note}</div>
                                    )}
                                  </td>
                                  <td className="p-2.5 text-right font-bold text-stone-800 whitespace-nowrap">
                                    {formatBDT(e.amount)}
                                  </td>
                                </tr>
                              ))
                            )}
                            <tr className="bg-stone-50 font-black">
                              <td colSpan={2} className="p-2.5 text-stone-900">মোট প্রতিজনে ব্যয়</td>
                              <td className="p-2.5 text-right text-rose-600 whitespace-nowrap">
                                {formatBDT(livePrintPilgrim.totalExpense)}
                              </td>
                            </tr>
                          </tbody>
                        </table>
                      </div>
                    </div>

                    <div className="pt-10 flex justify-between items-end text-xs text-stone-600">
                      <div className="text-center">
                        <div className="w-36 border-b border-stone-400 mb-1"></div>
                        <span>আবেদনকারী হাজীর স্বাক্ষর</span>
                      </div>
                      <div className="text-center">
                        <div className="w-36 border-b border-stone-400 mb-1"></div>
                        <span>কাফেলা পরিচালকের স্বাক্ষর ও সিল</span>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </div>
          );

          return typeof document !== 'undefined'
            ? createPortal(modalNode, document.body)
            : modalNode;
        })()}

      {/* ======================================================== */}
      {/* MODAL 4: হাজীর সম্পূর্ণ প্রোফাইল ও মানি রিসিট বিবরণী       */}
      {/* ======================================================== */}
      {profilePilgrim && (() => {
        const livePilgrim = hajiFinanceRecords.find((r) => r.id === profilePilgrim.id) || profilePilgrim;
        const liveInquiry =
          inquiries.find((i) => livePilgrim.inquiryId && i.id === livePilgrim.inquiryId) ||
          inquiries.find((i) => livePilgrim.registrationRef && i.registrationRef === livePilgrim.registrationRef) ||
          inquiries.find((i) => livePilgrim.hajiUserId && i.hajiUserId === livePilgrim.hajiUserId) ||
          inquiries.find((i) => !livePilgrim.inquiryId && i.phone === livePilgrim.phone);
        const photoUrl = liveInquiry?.photoUrl?.trim() || liveInquiry?.pilgrimPhoto?.trim() || liveInquiry?.idCardData?.photoUrl?.trim() || liveInquiry?.passportDocUrl;
        const pendingCount = livePilgrim.payments.filter((p) => p.status === 'pending').length;

        return (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/60 backdrop-blur-xs overflow-y-auto">
            <div className="bg-white rounded-3xl p-5 sm:p-7 max-w-4xl w-full shadow-2xl border border-stone-200 my-8 max-h-[92vh] flex flex-col">
              {/* Header */}
              <div className="flex justify-between items-start pb-4 border-b border-stone-100 shrink-0">
                <div className="flex items-center gap-3">
                  <div className="w-12 h-12 rounded-2xl bg-[#0B3D2E] text-[#C9A24B] flex items-center justify-center font-bold text-lg overflow-hidden shrink-0 shadow-xs">
                    {photoUrl ? (
                      <img src={photoUrl} alt={livePilgrim.hajiName} className="w-full h-full object-cover" />
                    ) : (
                      <User className="w-6 h-6" />
                    )}
                  </div>
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="font-black text-stone-900 text-lg sm:text-xl uppercase">
                        {getPilgrimEnglishName(livePilgrim)}
                      </h3>
                      <span
                        className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full ${
                          livePilgrim.hajiType === 'hajj'
                            ? 'bg-amber-100 text-amber-900 border border-amber-300'
                            : 'bg-emerald-100 text-emerald-900 border border-emerald-300'
                        }`}
                      >
                        {livePilgrim.hajiType === 'hajj' ? 'মূল হজ্ব' : 'ওমরাহ্ হজ্ব'}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 mt-1 text-xs text-stone-500">
                      <span className="font-mono bg-stone-100 px-2 py-0.5 rounded font-bold text-stone-700 border border-stone-200">
                        আইডি: {getUnifiedHajiId(livePilgrim)}
                      </span>
                      <span>•</span>
                      <span>রেজিঃ {liveInquiry?.registrationRef || livePilgrim.registrationRef || 'প্রক্রিয়াধীন'}</span>
                      {liveInquiry?.selectedGroup && (
                        <>
                          <span>•</span>
                          <span className="text-stone-700 font-semibold">গ্রুপ: {liveInquiry.selectedGroup}</span>
                        </>
                      )}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2 flex-wrap justify-end">
                  <EditLogBadge
                    targetId={livePilgrim.id}
                    secondaryIds={[livePilgrim.inquiryId, livePilgrim.registrationRef]}
                    targetTitle={livePilgrim.hajiName}
                    compact
                  />
                  {canEditRecord('finance', livePilgrim.isApproved !== false) && (
                    <button
                      type="button"
                      onClick={() => handleOpenFinanceEditModal(livePilgrim)}
                      className="px-3 py-2 bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-200 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-colors"
                      title="রেজিস্ট্রেশন ফি, ছাড় ও মোট জমার হিসাব এডিট করুন"
                    >
                      <Calculator className="w-4 h-4 text-amber-700" />
                      <span className="hidden sm:inline">হিসাব এডিট</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setPrintPaymentId(null);
                      setPrintReceiptViewMode('receipt');
                      setPrintPilgrim(livePilgrim);
                    }}
                    className="p-2 bg-stone-100 hover:bg-stone-200 text-stone-700 rounded-xl text-xs font-bold flex items-center gap-1 cursor-pointer transition-colors"
                    title="প্রিন্ট বা PDF রসিদ"
                  >
                    <Printer className="w-4 h-4" />
                    <span className="hidden sm:inline">প্রিন্ট</span>
                  </button>
                  <button
                    onClick={() => setProfilePilgrim(null)}
                    className="p-2 text-stone-400 hover:text-stone-700 rounded-xl hover:bg-stone-100 text-lg cursor-pointer transition-colors"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>
              </div>

              {/* Scrollable Content */}
              <div className="overflow-y-auto pr-1 space-y-6 pt-4 flex-1">
                {/* 3-Card Financial Metrics */}
                <div className="bg-stone-50 p-4 rounded-2xl border border-stone-200">
                  <div className="flex items-center justify-between mb-3">
                    <h4 className="font-black text-stone-800 text-sm flex items-center gap-1.5">
                      <Calculator className="w-4 h-4 text-emerald-700" />
                      <span>আর্থিক হিসাব ও জমার সার্বিক স্থিতি</span>
                    </h4>
                    <span className="text-[11px] text-stone-500 font-medium">
                      প্যাকেজ: <b className="text-stone-800">{livePilgrim.packageName}</b>
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-center">
                    <div className="bg-white p-3.5 rounded-xl border border-stone-200 shadow-2xs">
                      <span className="text-[11px] text-stone-500 font-bold block mb-1">
                        ১. রেজিস্ট্রেশনকৃত টাকার পরিমাণ
                      </span>
                      <span className="text-lg sm:text-xl font-black text-[#0B3D2E]">
                        {formatBDT(livePilgrim.finalTotalAmount)}
                      </span>
                      <span className="text-[10px] text-stone-400 block mt-0.5">চুক্তি অনুযায়ী মোট মূল্য</span>
                    </div>

                    <div className="bg-emerald-50/70 p-3.5 rounded-xl border border-emerald-200 shadow-2xs">
                      <span className="text-[11px] text-emerald-800 font-bold block mb-1">
                        ২. অনুমোদিত পরিশোধিত টাকা
                      </span>
                      <span className="text-lg sm:text-xl font-black text-emerald-700">
                        {formatBDT(livePilgrim.totalDeposited)}
                      </span>
                      <span className="text-[10px] text-emerald-600 block mt-0.5">অ্যাকাউন্টে গৃহীত মোট জমা</span>
                    </div>

                    <div className="bg-rose-50/70 p-3.5 rounded-xl border border-rose-200 shadow-2xs">
                      <span className="text-[11px] text-rose-800 font-bold block mb-1">
                        ৩. অবশিষ্ট ডিউ টাকার পরিমাণ
                      </span>
                      <span className={`text-lg sm:text-xl font-black ${livePilgrim.dueAmount > 0 ? 'text-rose-600' : 'text-stone-500'}`}>
                        {formatBDT(livePilgrim.dueAmount)}
                      </span>
                      <span className="text-[10px] text-rose-600 block mt-0.5">পরিশোধের জন্য বাকি বকেয়া</span>
                    </div>
                  </div>

                  <div className="mt-3 text-center text-xs font-semibold text-stone-600 bg-white py-1.5 px-3 rounded-lg border border-stone-200">
                    হিসাব সূত্র: <span className="font-bold text-stone-900">{formatBDT(livePilgrim.finalTotalAmount)}</span> − <span className="font-bold text-emerald-700">{formatBDT(livePilgrim.totalDeposited)}</span> = <span className="font-extrabold text-rose-700">{formatBDT(livePilgrim.dueAmount)}</span>
                  </div>
                </div>

                {/* Pending Approval Notification Banner */}
                {pendingCount > 0 && (
                  <div className="p-3.5 bg-amber-50 rounded-2xl border border-amber-300 flex items-center justify-between gap-3 text-xs text-amber-900">
                    <div className="flex items-center gap-2">
                      <Clock className="w-5 h-5 text-amber-700 shrink-0 animate-spin" />
                      <div>
                        <span className="font-extrabold block">
                          {pendingCount}টি পেমেন্ট জমা অনুমোদনের অপেক্ষায় রয়েছে!
                        </span>
                        <span className="text-[11px] text-amber-800">
                          হাজী পোর্টাল হতে জমা দেওয়া হয়েছে। নিচের তালিকা হতে মানি রিসিট দেখে অনুমোদন বা বাতিল করতে পারেন।
                        </span>
                      </div>
                    </div>
                  </div>
                )}

                {/* Pilgrim Information & Documents Grid */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {/* Basic & Passport Information */}
                  <div className="bg-stone-50 p-4 rounded-2xl border border-stone-200 space-y-3">
                    <h4 className="font-bold text-stone-900 text-xs sm:text-sm flex items-center gap-1.5 border-b border-stone-200 pb-2">
                      <User className="w-4 h-4 text-stone-600" />
                      <span>ব্যক্তিগত ও পাসপোর্ট তথ্য</span>
                    </h4>

                    <div className="grid grid-cols-2 gap-2.5 text-xs">
                      <div>
                        <span className="text-stone-400 block text-[11px]">পিতার নাম:</span>
                        <span className="font-semibold text-stone-800">
                          {liveInquiry?.fatherNameBn || 'উল্লেখ নেই'}
                        </span>
                      </div>
                      <div>
                        <span className="text-stone-400 block text-[11px]">মাতার নাম:</span>
                        <span className="font-semibold text-stone-800">
                          {liveInquiry?.motherNameBn || 'উল্লেখ নেই'}
                        </span>
                      </div>
                      <div>
                        <span className="text-stone-400 block text-[11px]">মোবাইল নম্বর:</span>
                        <a
                          href={`tel:${livePilgrim.phone}`}
                          className="font-bold text-emerald-700 hover:underline"
                        >
                          {livePilgrim.phone}
                        </a>
                      </div>
                      <div>
                        <span className="text-stone-400 block text-[11px]">পাসপোর্ট নম্বর:</span>
                        <span className="font-mono font-bold text-stone-900">
                          {livePilgrim.passportNo || liveInquiry?.passportNo || 'প্রক্রিয়াধীন'}
                        </span>
                      </div>
                      <div>
                        <span className="text-stone-400 block text-[11px]">জাতীয় পরিচয়পত্র (NID):</span>
                        <span className="font-mono text-stone-800">
                          {liveInquiry?.nidNo || liveInquiry?.passportOrNid || 'তথ্য নেই'}
                        </span>
                      </div>
                      <div>
                        <span className="text-stone-400 block text-[11px]">পাসপোর্ট মেয়াদ:</span>
                        <span className="font-mono text-stone-800">
                          {liveInquiry?.passportExpiryDate || 'তথ্য নেই'}
                        </span>
                      </div>
                      <div>
                        <span className="text-stone-400 block text-[11px]">জন্ম তারিখ:</span>
                        <span className="text-stone-800">
                          {liveInquiry?.dateOfBirth || 'তথ্য নেই'}
                        </span>
                      </div>
                      <div>
                        <span className="text-stone-400 block text-[11px]">রক্তের গ্রুপ:</span>
                        <span className="font-bold text-rose-700">
                          {liveInquiry?.bloodGroup || 'তথ্য নেই'}
                        </span>
                      </div>
                      <div className="col-span-2">
                        <span className="text-stone-400 block text-[11px]">স্থায়ী ঠিকানা:</span>
                        <span className="text-stone-800">
                          {liveInquiry?.permanentAddress || 'দুপচাঁচিয়া, বগুড়া'}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Logistics & Accommodations */}
                  <div className="bg-stone-50 p-4 rounded-2xl border border-stone-200 space-y-3">
                    <h4 className="font-bold text-stone-900 text-xs sm:text-sm flex items-center gap-1.5 border-b border-stone-200 pb-2">
                      <Building2 className="w-4 h-4 text-stone-600" />
                      <span>কাফেলা গ্রুপ, হোটেল ও ভ্রমণ তথ্য</span>
                    </h4>

                    <div className="grid grid-cols-2 gap-2.5 text-xs">
                      <div>
                        <span className="text-stone-400 block text-[11px]">রেজিস্ট্রেশন গ্রুপ:</span>
                        <span className="font-bold text-[#0B3D2E]">
                          {liveInquiry?.selectedGroup || extractItemGroup(livePilgrim, inquiries, kafelaGroups) || 'Group-DECEMBER 2026'}
                        </span>
                      </div>
                      <div>
                        <span className="text-stone-400 block text-[11px]">রেজিস্ট্রেশন সাল:</span>
                        <span className="font-bold text-stone-800">
                          {extractItemYear(livePilgrim) || '২০২৬'}
                        </span>
                      </div>
                      <div>
                        <span className="text-stone-400 block text-[11px]">মক্কা হোটেল রুম:</span>
                        <span className="text-stone-800 font-medium">
                          {liveInquiry?.roomPreference || '৪ সিট বিশিষ্ট শেয়ারিং রুম'}
                        </span>
                      </div>
                      <div>
                        <span className="text-stone-400 block text-[11px]">মদিনা হোটেল রুম:</span>
                        <span className="text-stone-800 font-medium">
                          {liveInquiry?.roomPreference || '৪ সিট বিশিষ্ট শেয়ারিং রুম'}
                        </span>
                      </div>
                      <div>
                        <span className="text-stone-400 block text-[11px]">এয়ারলাইন্স / টিকিট:</span>
                        <span className="text-stone-800 font-medium">
                          {liveInquiry?.airfareOption || 'সাউদিয়া এয়ারলাইন্স (প্রক্রিয়াধীন)'}
                        </span>
                      </div>
                      <div>
                        <span className="text-stone-400 block text-[11px]">জরুরি যোগাযোগ:</span>
                        <span className="text-stone-800">
                          {liveInquiry?.guardianPhone || liveInquiry?.alternatePhone || '০১৭৬৮-২৩২৫০১'}
                        </span>
                      </div>
                      <div className="col-span-2">
                        <span className="text-stone-400 block text-[11px]">ইউজার পোর্টাল লগইন:</span>
                        <span className="font-mono text-[11px] bg-white px-2 py-1 rounded border border-stone-200 block mt-0.5 text-stone-700">
                          ইউজার আইডি: <b>{getUnifiedHajiId(livePilgrim)}</b> | পাসওয়ার্ড: <b>{liveInquiry?.hajiPassword || 'নির্ধারিত'}</b>
                        </span>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Complete Deposit / Payment History & Receipts */}
                <div>
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-3">
                    <div>
                      <h4 className="font-black text-stone-900 text-sm sm:text-base flex items-center gap-2">
                        <Receipt className="w-4 h-4 text-emerald-700" />
                        <span>জমা হওয়া কিস্তিসমূহ ও মানি রিসিট স্টেটমেন্ট</span>
                      </h4>
                      <p className="text-[11px] text-stone-500">
                        হাজীর জমা দেওয়া প্রতিটি কিস্তির তারিখ, মাধ্যম, ভাউচার ও মানি রিসিট
                      </p>
                    </div>

                    {(canSubAdminAdd('finance') || (!isEmployee && canSubAdminEdit('finance'))) && (
                      <button
                        type="button"
                        onClick={() => handleOpenPaymentModal(livePilgrim)}
                        className="px-3 py-1.5 bg-emerald-700 hover:bg-emerald-800 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer shadow-xs self-start sm:self-auto"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>পেমেন্ট জমা ও রসিদ যোগ</span>
                      </button>
                    )}
                  </div>

                  {livePilgrim.payments.length === 0 ? (
                    <div className="p-8 bg-stone-50 rounded-2xl border border-stone-200 text-center text-xs text-stone-400 space-y-2">
                      <Receipt className="w-8 h-8 text-stone-300 mx-auto" />
                      <p>এই হাজীর নামে এখনো কোনো কিস্তির টাকা জমা রেকর্ড করা হয়নি।</p>
                      {(canSubAdminAdd('finance') || (!isEmployee && canSubAdminEdit('finance'))) && (
                        <button
                          onClick={() => handleOpenPaymentModal(livePilgrim)}
                          className="px-3 py-1.5 bg-emerald-600 text-white rounded-lg text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                        >
                          <CreditCard className="w-3.5 h-3.5" />
                          <span>প্রথম কিস্তি জমা নিন</span>
                        </button>
                      )}
                    </div>
                  ) : (
                    <div className="space-y-2.5">
                      {livePilgrim.payments.map((pmt, idx) => {
                        const effectiveReceipt = getEffectivePaymentReceipt(pmt, idx, liveInquiry);
                        const isReceiptPdf = Boolean(
                          effectiveReceipt &&
                            (effectiveReceipt.mimeType === 'application/pdf' ||
                              effectiveReceipt.url.startsWith('data:application/pdf'))
                        );
                        const isAdmissionDeposit =
                          idx === 0 &&
                          (!pmt.note ||
                            pmt.note.includes('রেজিস্ট্রেশন') ||
                            pmt.note.includes('অ্যাডমিশন'));

                        return (
                        <div
                          key={pmt.id}
                          className="bg-white p-3.5 rounded-2xl border border-stone-200 shadow-2xs flex flex-col md:flex-row md:items-center justify-between gap-3"
                        >
                          <div className="flex items-start gap-3">
                            <div className="w-7 h-7 rounded-lg bg-stone-100 text-stone-600 font-bold text-xs flex items-center justify-center shrink-0">
                              {idx + 1}
                            </div>
                            <div>
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="px-2 py-0.5 rounded bg-[#0B3D2E]/10 text-[#0B3D2E] text-[10px] font-bold">
                                  {isAdmissionDeposit ? 'অ্যাডমিশন জমা' : `কিস্তি #${idx + 1}`}
                                </span>
                                <span className="font-extrabold text-stone-900 text-xs sm:text-sm">
                                  {pmt.date}
                                </span>
                                <span className="px-2 py-0.5 bg-stone-100 text-stone-700 rounded text-[11px] font-bold border border-stone-200 uppercase">
                                  {pmt.method}
                                </span>
                                {pmt.voucherNo && (
                                  <span className="font-mono text-stone-600 text-[11px]">
                                    ভাউচার: <b>{pmt.voucherNo}</b>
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
                                    ? 'অনুমোদনের অপেক্ষায়'
                                    : pmt.status === 'rejected'
                                    ? 'বাতিল'
                                    : 'অনুমোদিত'}
                                </span>
                                {pmt.submittedBy === 'haji' && (
                                  <span className="px-2 py-0.5 rounded bg-blue-50 text-blue-700 text-[10px] font-medium border border-blue-200">
                                    হাজী পোর্টাল হতে দাখিলকৃত
                                  </span>
                                )}
                                {pmt.submittedBy === 'employee' && (
                                  <span className="px-2 py-0.5 rounded bg-sky-50 text-sky-800 text-[10px] font-medium border border-sky-200">
                                    কর্মচারী দাখিলকৃত
                                  </span>
                                )}
                              </div>
                              <div className="text-xs text-stone-500 mt-1 flex flex-wrap items-center gap-2">
                                {pmt.receivedBy && <span>গ্রহীতা: {pmt.receivedBy}</span>}
                                {pmt.note && <span className="text-stone-400 italic">({pmt.note})</span>}
                                {pmt.rejectionReason && (
                                  <span className="text-rose-600 font-medium">কারণ: {pmt.rejectionReason}</span>
                                )}
                              </div>
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center justify-between md:justify-end gap-2.5 pt-2 md:pt-0 border-t md:border-t-0 border-stone-100">
                            <span
                              className={`font-black text-base ${
                                pmt.status === 'pending'
                                  ? 'text-amber-700'
                                  : pmt.status === 'rejected'
                                  ? 'text-stone-400 line-through'
                                  : 'text-emerald-700'
                              }`}
                            >
                              +{formatBDT(pmt.amount)}
                            </span>

                            {effectiveReceipt ? (
                              <button
                                type="button"
                                onClick={() =>
                                  setReceiptViewer({
                                    url: effectiveReceipt.url,
                                    fileName: effectiveReceipt.fileName,
                                    title: `${livePilgrim.hajiName} - মানি রিসিট (${pmt.voucherNo || pmt.date})`,
                                    amount: pmt.amount,
                                    date: pmt.date
                                  })
                                }
                                className="px-2.5 py-1.5 bg-amber-50 hover:bg-amber-100 text-amber-900 rounded-lg text-xs font-bold border border-amber-200 flex items-center gap-1.5 cursor-pointer transition-colors"
                                title="মানি রিসিট বড় করে দেখুন"
                              >
                                {isReceiptPdf ? (
                                  <FileText className="w-4 h-4 text-rose-600 shrink-0" />
                                ) : (
                                  <img
                                    src={effectiveReceipt.url}
                                    alt="মানি রিসিট"
                                    className="w-8 h-8 object-cover rounded border border-amber-300 bg-white shrink-0"
                                  />
                                )}
                                <span>{isReceiptPdf ? 'রসিদ (PDF)' : 'মানি রিসিট'}</span>
                              </button>
                            ) : (
                              <span className="px-2.5 py-1.5 bg-stone-100 text-stone-700 rounded-lg text-xs font-bold border border-stone-300">
                                অফিসে জমা
                              </span>
                            )}

                            <button
                              type="button"
                              onClick={() => {
                                setPrintPaymentId(pmt.id);
                                setPrintReceiptViewMode('receipt');
                                setPrintPilgrim(livePilgrim);
                              }}
                              className="px-2.5 py-1.5 bg-stone-100 hover:bg-stone-200 text-stone-800 rounded-lg text-xs font-bold border border-stone-200 flex items-center gap-1.5 cursor-pointer transition-colors"
                              title="এই পেমেন্ট ও রসিদের A4 ডুয়াল কপি প্রিন্ট করুন"
                            >
                              <Printer className="w-3.5 h-3.5 text-stone-700" />
                              <span>প্রিন্ট</span>
                            </button>

                            {pmt.status === 'pending' && canApproveRecords && (
                              <div className="flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => approvePilgrimPayment(livePilgrim.id, pmt.id)}
                                  className="px-2.5 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-bold flex items-center gap-1 cursor-pointer transition-colors shadow-2xs"
                                  title="পেমেন্ট অনুমোদন করুন"
                                >
                                  <Check className="w-3.5 h-3.5" />
                                  <span>অনুমোদন</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setRejectPaymentReason('');
                                    setRejectPaymentTarget({
                                      recordId: livePilgrim.id,
                                      paymentId: pmt.id,
                                      hajiName: livePilgrim.hajiNameBn || livePilgrim.hajiName,
                                      amount: pmt.amount
                                    });
                                  }}
                                  className="px-2.5 py-1.5 bg-rose-50 hover:bg-rose-100 text-rose-700 rounded-lg text-xs font-bold flex items-center gap-1 cursor-pointer transition-colors border border-rose-200"
                                  title="পেমেন্ট বাতিল করুন"
                                >
                                  <X className="w-3.5 h-3.5" />
                                  <span>বাতিল</span>
                                </button>
                              </div>
                            )}

                            {(canApproveRecords || (isEmployee && (pmt.status === 'pending' || pmt.status === 'rejected') && canSubAdminDelete('finance'))) ? (
                              <button
                                onClick={() => {
                                  requestConfirm({
                                    title: 'পেমেন্ট ভাউচার মুছবেন?',
                                    message: `৳${pmt.amount} টাকার এই পেমেন্ট ভাউচারটি কি নিশ্চিতভাবে ডিলিট করবেন?`,
                                    onConfirm: () => deletePilgrimPayment(livePilgrim.id, pmt.id)
                                  });
                                }}
                                className="p-1.5 text-stone-300 hover:text-rose-500 cursor-pointer transition-colors rounded-lg"
                                title="ভাউচার বাতিল"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            ) : isEmployee ? (
                              <span className="p-1.5 text-stone-400" title="অ্যাডমিন অনুমোদিত পেমেন্ট ডিলিট করা যাবে না">
                                <Lock className="w-3.5 h-3.5" />
                              </span>
                            ) : null}
                          </div>
                        </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>

              {/* Footer with quick Edit / Add / Delete actions */}
              <div className="pt-4 border-t border-stone-100 flex flex-wrap justify-between items-center gap-2 shrink-0">
                <div className="flex flex-wrap items-center gap-2">
                  {canEditRecord('finance', Boolean(livePilgrim.isApproved)) && (
                    <button
                      type="button"
                      onClick={() => {
                        const linkedInq = findLinkedInquiry(livePilgrim);
                        setProfilePilgrim(null);
                        if (linkedInq) openInquiryModal(linkedInq);
                        else handleOpenFinanceEditModal(livePilgrim);
                      }}
                      className="px-3.5 py-2 bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-200 text-xs font-bold rounded-xl cursor-pointer transition-colors inline-flex items-center gap-1.5"
                    >
                      <Edit2 className="w-3.5 h-3.5" />
                      <span>সম্পূর্ণ তথ্য এডিট</span>
                    </button>
                  )}
                  {canSubAdminAdd('finance') && (
                    <button
                      type="button"
                      onClick={() => handleOpenPaymentModal(livePilgrim)}
                      className="px-3.5 py-2 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 text-xs font-bold rounded-xl cursor-pointer transition-colors inline-flex items-center gap-1.5"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>নতুন জমা যোগ</span>
                    </button>
                  )}
                  {canDeleteRecord('finance', Boolean(livePilgrim.isApproved)) && (
                    <button
                      type="button"
                      onClick={() => {
                        requestConfirm({
                          title: 'হাজীর হিসাব মুছুন',
                          message: `আপনি কি নিশ্চিতভাবে "${livePilgrim.hajiNameBn || livePilgrim.hajiName}" এর লেজার রেকর্ডটি মুছে ফেলতে চান?`,
                          confirmText: 'হ্যাঁ, মুছে ফেলুন',
                          onConfirm: () => {
                            setProfilePilgrim(null);
                            deleteHajiFinanceRecord(livePilgrim.id);
                          }
                        });
                      }}
                      className="px-3.5 py-2 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-xs font-bold rounded-xl cursor-pointer transition-colors inline-flex items-center gap-1.5"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>মুছে ফেলুন</span>
                    </button>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => setProfilePilgrim(null)}
                  className="px-5 py-2 bg-stone-900 hover:bg-stone-800 text-white text-xs font-bold rounded-xl cursor-pointer transition-colors"
                >
                  বন্ধ করুন
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* ======================================================== */}
      {/* MODAL 5: মানি রিসিট বড় করে দেখার লাইটবক্স (Receipt Lightbox) */}
      {/* ======================================================== */}
      {receiptViewer && (
        <div className="fixed inset-0 z-60 flex items-center justify-center p-3 sm:p-4 bg-black/80 backdrop-blur-sm animate-fade-in">
          <div className="bg-white rounded-3xl max-w-3xl w-full shadow-2xl border border-stone-200 overflow-hidden flex flex-col max-h-[92vh]">
            {/* Lightbox Header */}
            <div className="p-4 sm:p-5 bg-stone-900 text-white flex justify-between items-center shrink-0">
              <div className="flex items-center gap-2.5 overflow-hidden">
                <div className="w-8 h-8 rounded-lg bg-[#C9A24B]/20 text-[#C9A24B] flex items-center justify-center font-bold shrink-0">
                  <Receipt className="w-4 h-4" />
                </div>
                <div className="overflow-hidden">
                  <h4 className="font-bold text-sm text-white truncate">{receiptViewer.title}</h4>
                  <div className="flex items-center gap-2 text-[11px] text-stone-300">
                    {receiptViewer.amount && <span>পরিমাণ: ৳{receiptViewer.amount.toLocaleString('en-IN')}</span>}
                    {receiptViewer.date && <span>• তারিখ: {receiptViewer.date}</span>}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <a
                  href={receiptViewer.url}
                  download={receiptViewer.fileName || 'money-receipt'}
                  className="px-3 py-1.5 bg-[#C9A24B] hover:bg-[#c99f5e] text-stone-900 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-colors shadow-xs"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>ডাউনলোড</span>
                </a>
                <button
                  type="button"
                  onClick={() => setReceiptViewer(null)}
                  className="p-1.5 text-stone-400 hover:text-white rounded-xl hover:bg-stone-800 cursor-pointer transition-colors"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {/* Lightbox Content */}
            <div className="p-4 sm:p-6 bg-stone-100 flex-1 overflow-auto flex items-center justify-center min-h-[300px]">
              {receiptViewer.url.startsWith('data:application/pdf') ? (
                <iframe
                  src={receiptViewer.url}
                  className="w-full h-[65vh] rounded-xl border border-stone-300 bg-white shadow-sm"
                  title={receiptViewer.title}
                />
              ) : (
                <div className="max-h-[70vh] flex items-center justify-center">
                  <img
                    src={receiptViewer.url}
                    alt={receiptViewer.title}
                    className="max-h-[70vh] max-w-full object-contain rounded-xl border border-stone-300 shadow-md bg-white"
                  />
                </div>
              )}
            </div>

            {/* Lightbox Footer */}
            <div className="p-3 bg-stone-50 border-t border-stone-200 text-center text-xs text-stone-500 shrink-0">
              মুত্তাকী হজ্ব ও কন্সাল্টেন্সি • ডিজিটাল মানি রিসিট ভিউয়ার
            </div>
          </div>
        </div>
      )}

      {/* ======================================================== */}
      {/* MODAL 6: পেন্ডিং পেমেন্ট বাতিলের কারণ (Inline Reject Modal)  */}
      {/* ======================================================== */}
      {rejectPaymentTarget && (
        <div className="fixed inset-0 z-60 flex items-center justify-center p-4 bg-black/70 backdrop-blur-xs">
          <div className="bg-white rounded-3xl max-w-md w-full p-5 sm:p-6 shadow-2xl border-2 border-rose-200 space-y-4">
            <div className="flex items-start justify-between gap-2 border-b border-stone-100 pb-3">
              <div>
                <h4 className="font-extrabold text-base text-rose-800">পেমেন্টটি বাতিল করবেন?</h4>
                <p className="text-xs text-stone-500 mt-0.5">
                  হাজী: <strong className="text-stone-800">{rejectPaymentTarget.hajiName}</strong> • পরিমাণ:{' '}
                  <strong className="text-rose-700 font-mono">{formatBDT(rejectPaymentTarget.amount)}</strong>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setRejectPaymentTarget(null)}
                className="p-1 text-stone-400 hover:text-stone-700 rounded-full hover:bg-stone-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div>
              <label className="block text-xs font-bold text-stone-700 mb-1.5">
                বাতিলের কারণ লিখুন (হাজীর প্রোফাইলে প্রদর্শিত হবে — ঐচ্ছিক)
              </label>
              <input
                type="text"
                value={rejectPaymentReason}
                onChange={(e) => setRejectPaymentReason(e.target.value)}
                placeholder="যেমন: মানি রিসিট অস্পষ্ট অথবা ব্যাংক স্টেটমেন্টে মেলেনি"
                className="w-full px-3 py-2 text-xs rounded-xl border border-stone-300 focus:outline-none focus:ring-2 focus:ring-rose-300"
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-stone-100">
              <button
                type="button"
                onClick={() => setRejectPaymentTarget(null)}
                className="px-4 py-2 text-xs font-semibold text-stone-600 hover:bg-stone-100 rounded-xl cursor-pointer"
              >
                ফিরে যান
              </button>
              <button
                type="button"
                onClick={() => {
                  rejectPilgrimPayment(
                    rejectPaymentTarget.recordId,
                    rejectPaymentTarget.paymentId,
                    rejectPaymentReason.trim() || undefined
                  );
                  setRejectPaymentTarget(null);
                  setRejectPaymentReason('');
                }}
                className="px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold rounded-xl cursor-pointer shadow-xs"
              >
                নিশ্চিতভাবে বাতিল করুন
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
