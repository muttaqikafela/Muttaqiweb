import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Plus, Trash2 } from 'lucide-react';
import { useAdmin } from '../context/AdminContext';
import { stripUntouchedDefaultExpenses } from '../data/defaultFinanceData';
import { SupabaseService } from '../services/supabaseService';
import { extractItemType } from '../utils/drillDownHelpers';
import type {
  HajiFinanceRecord,
  HajjType,
  InquiryItem,
  PilgrimExpenseCategory,
  PilgrimExpenseItem
} from '../types';

export const PILGRIM_EXPENSE_CATEGORY_LABELS: Record<PilgrimExpenseCategory, string> = {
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

export const PILGRIM_EXPENSE_CATEGORIES = Object.keys(
  PILGRIM_EXPENSE_CATEGORY_LABELS
) as PilgrimExpenseCategory[];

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
  Object.fromEntries(
    PILGRIM_EXPENSE_CATEGORIES.map((category) => [category, createEmptyManualExpenseLine(category)])
  );

const MAX_MANUAL_RECEIPT_DATA_URL_CHARS = 1_000_000;
const MAX_MANUAL_RECEIPTS_TOTAL_CHARS = 2_000_000;

const formatBDT = (amount: number): string =>
  `৳ ${Math.round(amount || 0).toLocaleString('en-IN')}`;

const readBlobAsDataUrl = (blob: Blob): Promise<string> =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('ফাইলটি পড়া যায়নি।'));
    reader.onload = () =>
      typeof reader.result === 'string'
        ? resolve(reader.result)
        : reject(new Error('ফাইলটি পড়া যায়নি।'));
    reader.readAsDataURL(blob);
  });

const prepareManualReceiptFile = async (
  file: File
): Promise<{ dataUrl: string; fileName: string; mimeType: string }> => {
  const allowedImageTypes = ['image/jpeg', 'image/png', 'image/webp'];
  if (file.type !== 'application/pdf' && !allowedImageTypes.includes(file.type)) {
    throw new Error('শুধু JPG, PNG, WEBP ছবি অথবা PDF রসিদ আপলোড করা যাবে।');
  }
  if (file.size > 8 * 1024 * 1024) {
    throw new Error('রসিদের ছবির ফাইল ৮ MB-এর মধ্যে রাখুন।');
  }
  if (file.type === 'application/pdf') {
    if (file.size > 700 * 1024) {
      throw new Error('PDF রসিদ ৭০০ KB-এর মধ্যে রাখুন।');
    }
    return {
      dataUrl: await readBlobAsDataUrl(file),
      fileName: file.name,
      mimeType: file.type
    };
  }

  const sourceUrl = await readBlobAsDataUrl(file);
  const image = await new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () =>
      reject(new Error('ছবিটি খোলা যায়নি। JPG, PNG বা WEBP ছবি ব্যবহার করুন।'));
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
  if (dataUrl.length > MAX_MANUAL_RECEIPT_DATA_URL_CHARS) {
    throw new Error('সংকুচিত ছবিটি ১ MB-এর মধ্যে রাখা যাচ্ছে না।');
  }
  const baseName = file.name.replace(/\.[^.]+$/, '') || 'money-receipt';
  return { dataUrl, fileName: `${baseName}.jpg`, mimeType: 'image/jpeg' };
};

export interface ManualPilgrimExpenseModalProps {
  isOpen: boolean;
  onClose: () => void;
  /** Optional subtitle context from আয়-ব্যয় */
  pilgrimExpenseType?: HajjType | null;
  /** Optional candidate finance records (defaults to all hajiFinanceRecords) */
  candidates?: HajiFinanceRecord[];
  /** Optional pre-selected inquiry when opened from হাজী লিস্ট or হাজী নিবন্ধন */
  preselectedInquiry?: InquiryItem | null;
  /** Optional custom ID formatter for candidate dropdown options */
  getDisplayId?: (record: HajiFinanceRecord) => string;
  /** Optional callback to sync custom/hidden category changes back to parent */
  onCategoriesChange?: (custom: string[], hidden: PilgrimExpenseCategory[]) => void;
}

const getDefaultDisplayId = (record: HajiFinanceRecord): string =>
  record.hajiUserId?.trim() || record.registrationRef?.trim() || record.id;

export const ManualPilgrimExpenseModal: React.FC<ManualPilgrimExpenseModalProps> = ({
  isOpen,
  onClose,
  pilgrimExpenseType = null,
  candidates,
  preselectedInquiry = null,
  getDisplayId = getDefaultDisplayId,
  onCategoriesChange
}) => {
  const {
    inquiries,
    hajiFinanceRecords,
    updatePilgrimExpenses,
    importInquiryToFinance,
    requestConfirm,
    showToast,
    isEmployee,
    canSubAdminEdit,
    canEditRecord
  } = useAdmin();

  const [selectedRecordId, setSelectedRecordId] = useState('');
  const [manualExpenseLines, setManualExpenseLines] = useState<Record<string, ManualExpenseLineDraft>>(
    createEmptyManualExpenseLines
  );
  const manualExpenseLinesRef = useRef(manualExpenseLines);
  manualExpenseLinesRef.current = manualExpenseLines;

  const [manualExpenseDate, setManualExpenseDate] = useState(() =>
    new Date().toISOString().split('T')[0]
  );
  const [manualExpenseNote, setManualExpenseNote] = useState('');
  const [customCategories, setCustomCategories] = useState<string[]>([]);
  const [hiddenCategories, setHiddenCategories] = useState<PilgrimExpenseCategory[]>([]);
  const [newCategoryName, setNewCategoryName] = useState('');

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

  const getInquiryType = (haji: InquiryItem): HajjType =>
    extractItemType(haji) === 'umrah' ? 'umrah' : 'hajj';

  // Load saved custom/hidden categories whenever modal opens
  useEffect(() => {
    if (!isOpen) return;
    let active = true;
    let loadedCustom: string[] = [];
    let loadedHidden: PilgrimExpenseCategory[] = [];

    try {
      const localSaved = window.localStorage.getItem('muttaqi_finance_pilgrim_expense_categories');
      if (localSaved) {
        const parsed = JSON.parse(localSaved);
        if (Array.isArray(parsed?.custom)) loadedCustom = parsed.custom.slice(0, 30);
        if (Array.isArray(parsed?.hidden)) {
          loadedHidden = parsed.hidden.filter((category: PilgrimExpenseCategory) =>
            PILGRIM_EXPENSE_CATEGORIES.includes(category)
          );
        }
      }
    } catch {}

    setCustomCategories(loadedCustom);
    setHiddenCategories(loadedHidden);

    const buildFreshLines = (customList: string[]) => ({
      ...createEmptyManualExpenseLines(),
      ...Object.fromEntries(
        customList.map((name) => [
          `saved:${encodeURIComponent(name)}`,
          { ...createEmptyManualExpenseLine('misc'), customCategoryName: name }
        ])
      )
    });

    const initialLines = buildFreshLines(loadedCustom);
    manualExpenseLinesRef.current = initialLines;
    setManualExpenseLines(initialLines);
    setManualExpenseDate(new Date().toISOString().split('T')[0]);
    setManualExpenseNote('');
    setNewCategoryName('');

    if (preselectedInquiry) {
      const linked = findLinkedFinance(preselectedInquiry);
      setSelectedRecordId(linked?.id || `inq:${preselectedInquiry.id}`);
    } else {
      setSelectedRecordId('');
    }

    SupabaseService.getAppStorageItem<
      { custom?: string[]; hidden?: PilgrimExpenseCategory[] } | string[]
    >('finance_pilgrim_expense_categories').then((saved) => {
      if (!active || !saved) return;
      const nextCustom = Array.isArray(saved)
        ? saved.filter((name) => typeof name === 'string').slice(0, 30)
        : Array.isArray(saved.custom)
          ? saved.custom.slice(0, 30)
          : [];
      const nextHidden = Array.isArray(saved)
        ? []
        : Array.isArray(saved.hidden)
          ? saved.hidden.filter((category) => PILGRIM_EXPENSE_CATEGORIES.includes(category))
          : [];
      setCustomCategories(nextCustom);
      setHiddenCategories(nextHidden);
      setManualExpenseLines((prev) => {
        const merged = { ...prev };
        nextCustom.forEach((name) => {
          const lineKey = `saved:${encodeURIComponent(name)}`;
          if (!merged[lineKey]) {
            merged[lineKey] = { ...createEmptyManualExpenseLine('misc'), customCategoryName: name };
          }
        });
        manualExpenseLinesRef.current = merged;
        return merged;
      });
    });

    return () => {
      active = false;
    };
  }, [isOpen, preselectedInquiry?.id]);

  const saveCategorySettings = (categories: string[], hidden: PilgrimExpenseCategory[]) => {
    const uniqueCategories = Array.from(
      new Set(categories.map((name) => name.trim()).filter(Boolean))
    ).slice(0, 30);
    const uniqueHidden = Array.from(new Set(hidden));
    setCustomCategories(uniqueCategories);
    setHiddenCategories(uniqueHidden);
    onCategoriesChange?.(uniqueCategories, uniqueHidden);
    const settings = { custom: uniqueCategories, hidden: uniqueHidden };
    try {
      window.localStorage.setItem(
        'muttaqi_finance_pilgrim_expense_categories',
        JSON.stringify(settings)
      );
    } catch {}
    SupabaseService.saveAppStorageItem('finance_pilgrim_expense_categories', settings);

    // Sync newly added custom saved lines inside the live form immediately
    setManualExpenseLines((prev) => {
      const next = { ...prev };
      uniqueCategories.forEach((name) => {
        const lineKey = `saved:${encodeURIComponent(name)}`;
        if (!next[lineKey]) {
          next[lineKey] = { ...createEmptyManualExpenseLine('misc'), customCategoryName: name };
        }
      });
      Object.keys(next).forEach((key) => {
        if (key.startsWith('saved:')) {
          const decoded = decodeURIComponent(key.slice(6));
          if (!uniqueCategories.includes(decoded)) {
            delete next[key];
          }
        }
      });
      manualExpenseLinesRef.current = next;
      return next;
    });
  };

  const updateManualExpenseLine = (lineKey: string, patch: Partial<ManualExpenseLineDraft>) => {
    const next = {
      ...manualExpenseLinesRef.current,
      [lineKey]: { ...manualExpenseLinesRef.current[lineKey], ...patch }
    };
    manualExpenseLinesRef.current = next;
    setManualExpenseLines(next);
  };

  const manualCustomCategoryCount = Object.keys(manualExpenseLines).filter((key) =>
    key.startsWith('custom:')
  ).length;
  const isAnyManualReceiptUploading = Object.values(manualExpenseLines).some(
    (line) => line.isReceiptUploading
  );

  const effectiveCandidates = useMemo(() => {
    const baseList = candidates ?? hajiFinanceRecords;
    if (!preselectedInquiry) return baseList;
    const linked = findLinkedFinance(preselectedInquiry);
    if (linked && baseList.some((rec) => rec.id === linked.id)) return baseList;
    if (linked) return [linked, ...baseList];
    return baseList;
  }, [candidates, hajiFinanceRecords, preselectedInquiry]);

  const activeTargetRecord = useMemo(() => {
    if (!selectedRecordId) return undefined;
    if (selectedRecordId.startsWith('inq:')) {
      const inqId = selectedRecordId.slice(4);
      const inq = inquiries.find((i) => i.id === inqId) || preselectedInquiry;
      return inq ? findLinkedFinance(inq) : undefined;
    }
    return effectiveCandidates.find((r) => r.id === selectedRecordId) ||
      hajiFinanceRecords.find((r) => r.id === selectedRecordId);
  }, [selectedRecordId, effectiveCandidates, hajiFinanceRecords, inquiries, preselectedInquiry]);

  const activeExistingExpenses = useMemo(
    () => (activeTargetRecord ? stripUntouchedDefaultExpenses(activeTargetRecord.expenses) : []),
    [activeTargetRecord]
  );
  const activeExistingTotal = useMemo(
    () => activeExistingExpenses.reduce((sum, item) => sum + (Number(item.amount) || 0), 0),
    [activeExistingExpenses]
  );

  const canManageCategories =
    !isEmployee &&
    (canSubAdminEdit('finance') || canEditRecord('finance', false) || canEditRecord('haji-registrations', false));

  const handleManualExpenseReceiptUpload = async (lineKey: string, file: File | null) => {
    if (!file) return;
    updateManualExpenseLine(lineKey, { isReceiptUploading: true });
    try {
      const receipt = await prepareManualReceiptFile(file);
      const otherReceiptSize = Object.entries(manualExpenseLinesRef.current).reduce(
        (total, [key, line]) => total + (key === lineKey ? 0 : line.receiptDataUrl.length),
        0
      );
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
    updateManualExpenseLine(lineKey, {
      receiptDataUrl: '',
      receiptFileName: '',
      receiptMimeType: ''
    });
  };

  const handleAddCustomManualExpenseLine = () => {
    if (manualCustomCategoryCount >= 10) {
      showToast('একবারে সর্বোচ্চ ১০টি নতুন খাত যোগ করা যাবে।');
      return;
    }
    const lineKey = `custom:${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const next = {
      ...manualExpenseLinesRef.current,
      [lineKey]: createEmptyManualExpenseLine('misc')
    };
    manualExpenseLinesRef.current = next;
    setManualExpenseLines(next);
  };

  const handleRemoveCustomManualExpenseLine = (lineKey: string) => {
    if (!lineKey.startsWith('custom:') || manualExpenseLinesRef.current[lineKey]?.isReceiptUploading) {
      return;
    }
    const next = { ...manualExpenseLinesRef.current };
    delete next[lineKey];
    manualExpenseLinesRef.current = next;
    setManualExpenseLines(next);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedRecordId) {
      showToast('অনুগ্রহ করে সঠিক হাজী নির্বাচন করুন।');
      return;
    }

    let target: HajiFinanceRecord | undefined = activeTargetRecord;
    if (!target && selectedRecordId.startsWith('inq:')) {
      const inqId = selectedRecordId.slice(4);
      const inq = inquiries.find((i) => i.id === inqId) || preselectedInquiry;
      if (inq) {
        target = importInquiryToFinance(inq.id, getInquiryType(inq)) || undefined;
      }
    }

    if (!target) {
      showToast('অনুগ্রহ করে সঠিক হাজী নির্বাচন করুন।');
      return;
    }
    if (isAnyManualReceiptUploading) {
      showToast('রসিদ ফাইল প্রস্তুত হওয়া পর্যন্ত অপেক্ষা করুন।');
      return;
    }

    const activeCustomLines = Object.entries(manualExpenseLines).filter(
      ([key, line]) => key.startsWith('custom:') && Number(line.amount) > 0
    );
    if (activeCustomLines.some(([, line]) => !line.customCategoryName.trim())) {
      showToast('পরিমাণ দেওয়া প্রতিটি নতুন খাতের নাম লিখুন।');
      return;
    }
    const customNames = activeCustomLines.map(([, line]) =>
      line.customCategoryName.trim().toLocaleLowerCase()
    );
    if (new Set(customNames).size !== customNames.length) {
      showToast('একই ফর্মে নতুন খাতের নাম আলাদা করে লিখুন।');
      return;
    }

    const timestamp = Date.now();
    const manualExpenses: PilgrimExpenseItem[] = Object.entries(manualExpenseLines).flatMap(
      ([lineKey, line]) => {
        const amount = Number(line.amount);
        if (!Number.isFinite(amount) || amount <= 0) return [];
        const customCategoryName = lineKey.startsWith('custom:')
          ? line.customCategoryName.trim()
          : lineKey.startsWith('saved:')
            ? line.customCategoryName
            : '';
        return [
          {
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
          }
        ];
      }
    );

    if (manualExpenses.length === 0) {
      showToast('কমপক্ষে একটি খরচের খাতে শূন্যের বেশি টাকার পরিমাণ দিন।');
      return;
    }

    const existing = stripUntouchedDefaultExpenses(target.expenses);
    updatePilgrimExpenses(target.id, [...existing, ...manualExpenses]);
    onClose();
  };

  const handleDeleteExisting = (expense: PilgrimExpenseItem) => {
    if (!activeTargetRecord) return;
    requestConfirm({
      title: 'খরচটি মুছে ফেলবেন?',
      message: `"${expense.title}" (${formatBDT(expense.amount)}) স্থায়ীভাবে মুছে ফেলতে চান?`,
      confirmText: 'হ্যাঁ, মুছে ফেলুন',
      onConfirm: () => {
        const nextExpenses = stripUntouchedDefaultExpenses(activeTargetRecord.expenses).filter(
          (item) => item.id !== expense.id
        );
        updatePilgrimExpenses(activeTargetRecord.id, nextExpenses);
      }
    });
  };

  const renderExpenseLine = (lineKey: string, line: ManualExpenseLineDraft, isCustom = false) => {
    const safeKey = lineKey.replace(/[^a-zA-Z0-9_-]/g, '-');
    const amountInputId = `manual-expense-amount-${safeKey}`;
    const categoryLabel =
      isCustom || lineKey.startsWith('saved:')
        ? line.customCategoryName.trim() || 'নতুন খরচের খাত'
        : PILGRIM_EXPENSE_CATEGORY_LABELS[line.category];

    return (
      <div key={lineKey} className="rounded-xl border border-stone-200 bg-stone-50 px-3 py-2 space-y-2">
        <div className="grid grid-cols-[minmax(0,1fr)_140px] sm:grid-cols-[minmax(0,1fr)_180px] items-center gap-3">
          {isCustom ? (
            <div>
              <label
                htmlFor={`manual-expense-name-${safeKey}`}
                className="block text-[11px] font-semibold text-stone-600 mb-1"
              >
                নতুন খাতের নাম *
              </label>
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
            <label htmlFor={amountInputId} className="text-xs font-semibold text-stone-800">
              {categoryLabel}
            </label>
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
              onChange={(e) =>
                updateManualExpenseLine(lineKey, { amount: Number(e.target.value) || 0 })
              }
              placeholder="০"
              className="w-full pl-7 pr-2.5 py-2 text-sm font-bold rounded-lg border border-stone-300 bg-white text-right focus:outline-none focus:ring-1 focus:ring-[#0B3D2E]"
            />
          </div>
        </div>
        {isCustom && (
          <button
            type="button"
            disabled={line.isReceiptUploading}
            onClick={() => handleRemoveCustomManualExpenseLine(lineKey)}
            className="text-[10px] text-rose-700 underline disabled:opacity-50 cursor-pointer"
          >
            নতুন খাতটি বাদ দিন
          </button>
        )}
        {line.amount > 0 && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 border-t border-stone-200 pt-2">
            <div>
              <label
                htmlFor={`manual-expense-voucher-${safeKey}`}
                className="block text-[11px] font-semibold text-stone-600 mb-1"
              >
                ভাউচার নং (ঐচ্ছিক)
              </label>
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
              <label
                htmlFor={`manual-expense-receipt-${safeKey}`}
                className="block text-[11px] font-semibold text-stone-600 mb-1"
              >
                মানি রিসিট (ঐচ্ছিক)
              </label>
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
                  <a
                    href={line.receiptDataUrl}
                    download={line.receiptFileName || 'money-receipt'}
                    className="truncate text-emerald-800 underline"
                  >
                    {line.receiptFileName || 'রসিদ ডাউনলোড করুন'}
                  </a>
                  <button
                    type="button"
                    onClick={() => handleRemoveManualExpenseReceipt(lineKey)}
                    className="shrink-0 text-rose-700 underline cursor-pointer"
                  >
                    বাদ দিন
                  </button>
                </div>
              ) : (
                <p className="mt-1 text-[10px] text-stone-500">
                  JPG/PNG/WEBP: ৮ MB পর্যন্ত, সংকুচিত হবে; PDF: ৭০০ KB পর্যন্ত। সব রসিদ মিলিয়ে ২ MB সীমা।
                </p>
              )}
            </div>
          </div>
        )}
      </div>
    );
  };

  if (!isOpen || typeof document === 'undefined') return null;

  const formTotal = Object.values(manualExpenseLines).reduce(
    (sum, line) => sum + Math.max(0, Number(line.amount) || 0),
    0
  );

  const effectiveSubtitle =
    pilgrimExpenseType === 'hajj'
      ? 'মূল হজ হাজীর খরচের খাত'
      : pilgrimExpenseType === 'umrah'
        ? 'ওমরাহ্ হজ হাজীর খরচের খাত'
        : 'সকল হজ ও ওমরাহ্ হাজীর খরচের খাত';

  const hasUnlinkedPreselected =
    preselectedInquiry && !findLinkedFinance(preselectedInquiry);

  return createPortal(
    <div
      className="fixed inset-0 z-[130] flex items-center justify-center p-3 sm:p-4 bg-black/65 backdrop-blur-xs"
      onClick={() => {
        if (!isAnyManualReceiptUploading) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="manual-pilgrim-expense-title"
        className="bg-white rounded-3xl p-5 sm:p-6 max-w-lg w-full shadow-2xl border border-stone-200 max-h-[92vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex justify-between items-center mb-4 pb-3 border-b border-stone-100">
          <div>
            <h4
              id="manual-pilgrim-expense-title"
              className="font-extrabold text-stone-900 text-base"
            >
              হাজীর খরচ ম্যানুয়ালি যোগ
            </h4>
            <p className="text-xs text-stone-500 mt-1">{effectiveSubtitle}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={isAnyManualReceiptUploading}
            aria-label="বন্ধ করুন"
            className="text-stone-400 hover:text-stone-700 text-lg cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
          >
            ✕
          </button>
        </div>

        <form onSubmit={handleSave} className="space-y-3.5">
          <div>
            <label
              htmlFor="manual-expense-pilgrim"
              className="block text-xs font-bold text-stone-700 mb-1"
            >
              হাজী নির্বাচন করুন *
            </label>
            <select
              id="manual-expense-pilgrim"
              required
              value={selectedRecordId}
              onChange={(e) => setSelectedRecordId(e.target.value)}
              className="w-full px-3 py-2 text-xs rounded-xl border border-stone-300 bg-stone-50"
            >
              <option value="">হাজীর নাম / রেজিস্ট্রেশন নম্বর নির্বাচন করুন</option>
              {hasUnlinkedPreselected && preselectedInquiry && (
                <option value={`inq:${preselectedInquiry.id}`}>
                  {preselectedInquiry.nameBn || preselectedInquiry.name} ·{' '}
                  {preselectedInquiry.hajiUserId || preselectedInquiry.registrationRef || preselectedInquiry.id}
                </option>
              )}
              {effectiveCandidates.map((record) => (
                <option key={record.id} value={record.id}>
                  {record.hajiNameBn || record.hajiName} · {getDisplayId(record)} · {record.yearSeason}
                </option>
              ))}
            </select>
            <p className="mt-1 text-[11px] text-stone-500">
              বর্তমান রিপোর্টের সেশন অনুযায়ী হাজীর তালিকা দেখানো হচ্ছে।
            </p>
          </div>

          {canManageCategories && (
            <section
              className="rounded-xl border border-amber-200 bg-amber-50/70 p-3 space-y-2"
              aria-label="খরচের খাত পরিচালনা"
            >
              <p className="text-xs font-extrabold text-amber-950">খরচের খাত যোগ / বাদ দিন</p>
              <div className="flex gap-2">
                <input
                  value={newCategoryName}
                  onChange={(e) => setNewCategoryName(e.target.value)}
                  maxLength={60}
                  placeholder="নতুন খাতের নাম লিখুন"
                  className="min-w-0 flex-1 rounded-lg border border-amber-200 bg-white px-2.5 py-2 text-xs"
                />
                <button
                  type="button"
                  onClick={() => {
                    const name = newCategoryName.trim();
                    const existingNames = [
                      ...PILGRIM_EXPENSE_CATEGORIES.map(
                        (category) => PILGRIM_EXPENSE_CATEGORY_LABELS[category]
                      ),
                      ...customCategories
                    ].map((item) => item.toLocaleLowerCase());
                    if (!name) {
                      showToast('খাতের নাম লিখুন।');
                      return;
                    }
                    if (existingNames.includes(name.toLocaleLowerCase())) {
                      showToast('এই খাতটি আগে থেকেই রয়েছে।');
                      return;
                    }
                    if (customCategories.length >= 30) {
                      showToast('সর্বোচ্চ ৩০টি নিজস্ব খাত যোগ করা যাবে।');
                      return;
                    }
                    saveCategorySettings([...customCategories, name], hiddenCategories);
                    setNewCategoryName('');
                  }}
                  className="shrink-0 rounded-lg bg-[#0B3D2E] px-3 py-2 text-xs font-bold text-[#C9A24B] cursor-pointer"
                >
                  যোগ
                </button>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {customCategories.map((name) => (
                  <span
                    key={name}
                    className="inline-flex items-center gap-1 rounded-full border border-amber-200 bg-white px-2 py-1 text-[10px] text-stone-700"
                  >
                    {name}
                    <button
                      type="button"
                      aria-label={`${name} খাত মুছুন`}
                      onClick={() =>
                        saveCategorySettings(
                          customCategories.filter((item) => item !== name),
                          hiddenCategories
                        )
                      }
                      className="font-black text-rose-700 cursor-pointer"
                    >
                      ×
                    </button>
                  </span>
                ))}
                {PILGRIM_EXPENSE_CATEGORIES.filter(
                  (category) => !hiddenCategories.includes(category)
                ).map((category) => (
                  <span
                    key={category}
                    className="inline-flex items-center gap-1 rounded-full border border-stone-200 bg-white px-2 py-1 text-[10px] text-stone-600"
                  >
                    {PILGRIM_EXPENSE_CATEGORY_LABELS[category]}
                    <button
                      type="button"
                      aria-label={`${PILGRIM_EXPENSE_CATEGORY_LABELS[category]} খাত তালিকা থেকে বাদ দিন`}
                      onClick={() =>
                        saveCategorySettings(customCategories, [...hiddenCategories, category])
                      }
                      className="font-black text-rose-700 cursor-pointer"
                    >
                      ×
                    </button>
                  </span>
                ))}
                {hiddenCategories.map((category) => (
                  <button
                    key={category}
                    type="button"
                    onClick={() =>
                      saveCategorySettings(
                        customCategories,
                        hiddenCategories.filter((item) => item !== category)
                      )
                    }
                    className="rounded-full border border-stone-200 bg-white px-2 py-1 text-[10px] text-emerald-800 cursor-pointer"
                  >
                    + {PILGRIM_EXPENSE_CATEGORY_LABELS[category]} ফিরিয়ে আনুন
                  </button>
                ))}
              </div>
            </section>
          )}

          <div className="space-y-2">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <p className="text-xs text-stone-600">
                যে যে খাতে খরচ হয়েছে, প্রতিটির পাশে টাকার পরিমাণ লিখুন। ফাঁকা বা ০ টাকা দেওয়া খাত সংরক্ষণ হবে না।
              </p>
              <button
                type="button"
                onClick={handleAddCustomManualExpenseLine}
                disabled={manualCustomCategoryCount >= 10}
                className="shrink-0 inline-flex items-center justify-center gap-1 rounded-lg border border-dashed border-rose-300 bg-rose-50 px-3 py-2 text-[11px] font-bold text-rose-800 hover:bg-rose-100 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" />
                নিজস্ব নতুন খাত যোগ
              </button>
            </div>
            <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
              {PILGRIM_EXPENSE_CATEGORIES.filter(
                (category) => !hiddenCategories.includes(category)
              ).map((category) =>
                renderExpenseLine(
                  category,
                  manualExpenseLines[category] || createEmptyManualExpenseLine(category),
                  false
                )
              )}
              {Object.entries(manualExpenseLines)
                .filter(([lineKey]) => lineKey.startsWith('custom:') || lineKey.startsWith('saved:'))
                .map(([lineKey, line]) =>
                  renderExpenseLine(lineKey, line, lineKey.startsWith('custom:'))
                )}
            </div>
            <div className="flex items-center justify-between rounded-xl bg-rose-50 px-3 py-2 text-sm font-bold text-rose-800">
              <span>এই ফর্মের মোট</span>
              <span>{formatBDT(formTotal)}</span>
            </div>
          </div>

          <div>
            <label
              htmlFor="manual-expense-date"
              className="block text-xs font-bold text-stone-700 mb-1"
            >
              তারিখ *
            </label>
            <input
              id="manual-expense-date"
              required
              type="date"
              value={manualExpenseDate}
              onChange={(e) => setManualExpenseDate(e.target.value)}
              className="w-full px-3 py-2 text-xs rounded-xl border border-stone-300 bg-stone-50"
            />
          </div>

          <div>
            <label
              htmlFor="manual-expense-note"
              className="block text-xs font-bold text-stone-700 mb-1"
            >
              সব যোগ করা খরচের নোট (ঐচ্ছিক)
            </label>
            <input
              id="manual-expense-note"
              type="text"
              maxLength={300}
              value={manualExpenseNote}
              onChange={(e) => setManualExpenseNote(e.target.value)}
              placeholder="খরচ সম্পর্কে অতিরিক্ত তথ্য"
              className="w-full px-3 py-2 text-xs rounded-xl border border-stone-300"
            />
          </div>

          <div className="pt-2 flex gap-2">
            <button
              type="button"
              onClick={onClose}
              disabled={isAnyManualReceiptUploading}
              className="flex-1 py-2.5 bg-stone-100 hover:bg-stone-200 text-stone-700 rounded-xl text-xs font-bold cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
            >
              বাতিল
            </button>
            <button
              type="submit"
              disabled={isAnyManualReceiptUploading}
              className="flex-1 py-2.5 bg-rose-700 hover:bg-rose-800 text-white rounded-xl text-xs font-bold cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {isAnyManualReceiptUploading ? 'রসিদ প্রস্তুত হচ্ছে...' : 'খরচগুলো সংরক্ষণ করুন'}
            </button>
          </div>
        </form>

        {/* Existing saved expenses for the selected Haji (so users can still view/delete from all 3 sheets) */}
        {preselectedInquiry && activeTargetRecord && activeExistingExpenses.length > 0 && (
          <div className="mt-4 pt-3 border-t border-stone-200 space-y-2">
            <div className="flex items-center justify-between text-xs font-bold text-stone-800">
              <span>আগে যুক্ত করা খরচ ({activeExistingExpenses.length}টি)</span>
              <span className="font-mono text-rose-700">{formatBDT(activeExistingTotal)}</span>
            </div>
            <div className="space-y-1.5 max-h-40 overflow-y-auto pr-0.5">
              {activeExistingExpenses.map((item) => (
                <div
                  key={item.id}
                  className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-stone-50 border border-stone-200 text-xs"
                >
                  <div className="min-w-0">
                    <p className="font-semibold text-stone-800 truncate">{item.title}</p>
                    <p className="text-[10px] text-stone-500">
                      {item.date}
                      {item.voucherNo ? ` · ${item.voucherNo}` : ''}
                      {item.receiptDataUrl && (
                        <a
                          href={item.receiptDataUrl}
                          download={item.receiptFileName || 'money-receipt'}
                          className="ml-1.5 text-emerald-700 underline"
                        >
                          রসিদ
                        </a>
                      )}
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <span className="font-mono font-bold text-rose-700">
                      {formatBDT(item.amount)}
                    </span>
                    {canManageCategories && (
                      <button
                        type="button"
                        onClick={() => handleDeleteExisting(item)}
                        className="p-1 text-rose-600 hover:bg-rose-50 rounded cursor-pointer"
                        title="খরচটি মুছে ফেলুন"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>,
    document.body
  );
};
