import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, Plus, Search, Trash2, User, Users, X } from 'lucide-react';
import { useAdmin } from '../context/AdminContext';
import { stripUntouchedDefaultExpenses } from '../data/defaultFinanceData';
import { SupabaseService } from '../services/supabaseService';
import { resolveEffectiveLinkedCompanions } from '../utils/companionHelpers';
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
  const [searchQuery, setSearchQuery] = useState('');
  const [expenseMode, setExpenseMode] = useState<'individual' | 'group'>('individual');
  const [groupSplitMode, setGroupSplitMode] = useState<'same' | 'split'>('same');
  const [checkedMemberIds, setCheckedMemberIds] = useState<string[]>([]);
  const [extraMemberInquiryIds, setExtraMemberInquiryIds] = useState<string[]>([]);
  const [addMemberSelectId, setAddMemberSelectId] = useState('');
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

  const normalizePhone = (val?: string) => (val || '').replace(/\D+/g, '').trim();
  const normalizeName = (val?: string) => (val || '').trim().toLowerCase().replace(/\s+/g, ' ');

  const findLinkedFinance = (haji: InquiryItem): HajiFinanceRecord | undefined => {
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

  const findLinkedInquiry = (record?: HajiFinanceRecord): InquiryItem | undefined => {
    if (!record) return undefined;
    if (record.inquiryId) {
      const byId = inquiries.find((i) => i.id === record.inquiryId);
      if (byId) return byId;
    }
    if (record.registrationRef) {
      const byRef = inquiries.find(
        (i) => i.registrationRef && i.registrationRef === record.registrationRef
      );
      if (byRef) return byRef;
    }
    if (record.hajiUserId) {
      const byUserId = inquiries.find((i) => i.hajiUserId && i.hajiUserId === record.hajiUserId);
      if (byUserId) return byUserId;
    }
    const byDirect = inquiries.find((i) => record.id === i.id || record.id === `fin-inq-${i.id}`);
    if (byDirect) return byDirect;

    const recPhone = normalizePhone(record.phone);
    if (!recPhone) return undefined;
    const recName = normalizeName(record.hajiNameBn || record.hajiName);
    return inquiries.find((inq) => {
      const inqPhone = normalizePhone(inq.phone);
      if (!inqPhone || inqPhone !== recPhone) return false;
      const inqName = normalizeName(inq.nameBn || inq.name);
      if (!recName || !inqName) return true;
      return recName === inqName || recName.includes(inqName) || inqName.includes(recName);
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
    setSearchQuery('');
    setExpenseMode('individual');
    setGroupSplitMode('same');
    setExtraMemberInquiryIds([]);
    setAddMemberSelectId('');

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
    return (
      effectiveCandidates.find((r) => r.id === selectedRecordId) ||
      hajiFinanceRecords.find((r) => r.id === selectedRecordId)
    );
  }, [selectedRecordId, effectiveCandidates, hajiFinanceRecords, inquiries, preselectedInquiry]);

  const activeInquiry = useMemo(() => {
    if (!selectedRecordId) return undefined;
    if (selectedRecordId.startsWith('inq:')) {
      const inqId = selectedRecordId.slice(4);
      return inquiries.find((i) => i.id === inqId) || preselectedInquiry || undefined;
    }
    return findLinkedInquiry(activeTargetRecord);
  }, [selectedRecordId, activeTargetRecord, inquiries, preselectedInquiry]);

  type SelectableHajiOption = {
    value: string;
    name: string;
    displayId: string;
    groupLabel: string;
    phone: string;
    passport: string;
    companionCount: number;
    searchBlob: string;
  };

  const allSelectableOptions = useMemo<SelectableHajiOption[]>(() => {
    const items: SelectableHajiOption[] = [];
    const seenValues = new Set<string>();
    const seenInquiryIds = new Set<string>();

    const pushFromInquiry = (inq: InquiryItem, value: string, groupLabel?: string) => {
      if (seenValues.has(value)) return;
      seenValues.add(value);
      seenInquiryIds.add(inq.id);
      const name = inq.nameBn || inq.name || 'হাজী';
      const displayId = inq.hajiUserId || inq.registrationRef || inq.id;
      const phone = inq.phone || '';
      const passport = inq.passportNo || inq.passportOrNid || '';
      const label = groupLabel || inq.selectedGroup || '';
      const companionCount = resolveEffectiveLinkedCompanions(inq, inquiries).length;
      items.push({
        value,
        name,
        displayId,
        groupLabel: label,
        phone,
        passport,
        companionCount,
        searchBlob: `${name} ${inq.name || ''} ${displayId} ${inq.hajiUserId || ''} ${inq.registrationRef || ''} ${phone} ${passport} ${label} ${inq.selectedGroup || ''}`.toLowerCase()
      });
    };

    if (preselectedInquiry && !findLinkedFinance(preselectedInquiry)) {
      pushFromInquiry(preselectedInquiry, `inq:${preselectedInquiry.id}`);
    }

    effectiveCandidates.forEach((record) => {
      if (seenValues.has(record.id)) return;
      seenValues.add(record.id);
      const linkedInq = findLinkedInquiry(record);
      if (linkedInq) seenInquiryIds.add(linkedInq.id);
      const name = record.hajiNameBn || record.hajiName || 'হাজী';
      const displayId = getDisplayId(record);
      const phone = record.phone || linkedInq?.phone || '';
      const passport = record.passportNo || linkedInq?.passportNo || linkedInq?.passportOrNid || '';
      const groupLabel = linkedInq?.selectedGroup || record.yearSeason || '';
      const companionCount = linkedInq
        ? resolveEffectiveLinkedCompanions(linkedInq, inquiries).length
        : 0;
      items.push({
        value: record.id,
        name,
        displayId,
        groupLabel,
        phone,
        passport,
        companionCount,
        searchBlob: `${name} ${record.hajiName || ''} ${displayId} ${record.hajiUserId || ''} ${record.registrationRef || ''} ${phone} ${passport} ${record.yearSeason || ''} ${groupLabel}`.toLowerCase()
      });
    });

    // When opened from হাজী লিস্ট or হাজী নিবন্ধন, also allow searching any other registered inquiry
    if (preselectedInquiry) {
      inquiries.forEach((inq) => {
        if (seenInquiryIds.has(inq.id)) return;
        const isPilgrim =
          inq.registrationType === 'haji' ||
          inq.registrationType === 'umrah' ||
          inq.serviceId === 'haji-full-registration';
        if (!isPilgrim) return;
        const linkedFin = findLinkedFinance(inq);
        pushFromInquiry(inq, linkedFin ? linkedFin.id : `inq:${inq.id}`);
      });
    }

    return items;
  }, [effectiveCandidates, preselectedInquiry, inquiries, hajiFinanceRecords, getDisplayId]);

  const filteredSelectableOptions = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return allSelectableOptions;
    const tokens = q.split(/\s+/).filter(Boolean);
    return allSelectableOptions.filter((opt) =>
      tokens.every((token) => opt.searchBlob.includes(token))
    );
  }, [allSelectableOptions, searchQuery]);

  type GroupMemberItem = {
    key: string;
    role: 'main' | 'companion' | 'extra';
    name: string;
    displayId: string;
    groupLabel?: string;
    inquiry?: InquiryItem;
    financeRecord?: HajiFinanceRecord;
    existingExpenseTotal: number;
  };

  const linkedCompanions = useMemo(
    () => (activeInquiry ? resolveEffectiveLinkedCompanions(activeInquiry, inquiries) : []),
    [activeInquiry, inquiries]
  );

  const groupMembers = useMemo<GroupMemberItem[]>(() => {
    if (!selectedRecordId) return [];
    const members: GroupMemberItem[] = [];
    const addedKeys = new Set<string>();

    const mainKey = activeInquiry ? `inq:${activeInquiry.id}` : `rec:${activeTargetRecord?.id || selectedRecordId}`;
    const mainExpenses = activeTargetRecord ? stripUntouchedDefaultExpenses(activeTargetRecord.expenses) : [];
    const mainTotal = mainExpenses.reduce((sum, item) => sum + (Number(item.amount) || 0), 0);
    members.push({
      key: mainKey,
      role: 'main',
      name: activeInquiry?.nameBn || activeInquiry?.name || activeTargetRecord?.hajiNameBn || activeTargetRecord?.hajiName || 'মূল হাজী',
      displayId:
        activeInquiry?.hajiUserId ||
        activeInquiry?.registrationRef ||
        (activeTargetRecord ? getDisplayId(activeTargetRecord) : selectedRecordId),
      groupLabel: activeInquiry?.selectedGroup || activeTargetRecord?.yearSeason,
      inquiry: activeInquiry,
      financeRecord: activeTargetRecord,
      existingExpenseTotal: mainTotal
    });
    addedKeys.add(mainKey);

    linkedCompanions.forEach((comp) => {
      const compKey = `inq:${comp.id}`;
      if (addedKeys.has(compKey)) return;
      const compInq = inquiries.find((i) => i.id === comp.id);
      const compFin = compInq ? findLinkedFinance(compInq) : undefined;
      const compExpenses = compFin ? stripUntouchedDefaultExpenses(compFin.expenses) : [];
      const compTotal = compExpenses.reduce((sum, item) => sum + (Number(item.amount) || 0), 0);
      members.push({
        key: compKey,
        role: 'companion',
        name: compInq?.nameBn || compInq?.name || comp.name,
        displayId: compInq?.hajiUserId || compInq?.registrationRef || comp.hajiUserId,
        groupLabel: compInq?.selectedGroup || comp.group,
        inquiry: compInq,
        financeRecord: compFin,
        existingExpenseTotal: compTotal
      });
      addedKeys.add(compKey);
    });

    extraMemberInquiryIds.forEach((inqId) => {
      const extraKey = `inq:${inqId}`;
      if (addedKeys.has(extraKey)) return;
      const extraInq = inquiries.find((i) => i.id === inqId);
      if (!extraInq) return;
      const extraFin = findLinkedFinance(extraInq);
      const extraExpenses = extraFin ? stripUntouchedDefaultExpenses(extraFin.expenses) : [];
      const extraTotal = extraExpenses.reduce((sum, item) => sum + (Number(item.amount) || 0), 0);
      members.push({
        key: extraKey,
        role: 'extra',
        name: extraInq.nameBn || extraInq.name || 'হাজী',
        displayId: extraInq.hajiUserId || extraInq.registrationRef || extraInq.id,
        groupLabel: extraInq.selectedGroup || extraFin?.yearSeason,
        inquiry: extraInq,
        financeRecord: extraFin,
        existingExpenseTotal: extraTotal
      });
      addedKeys.add(extraKey);
    });

    return members;
  }, [
    selectedRecordId,
    activeInquiry,
    activeTargetRecord,
    linkedCompanions,
    extraMemberInquiryIds,
    inquiries,
    hajiFinanceRecords,
    getDisplayId
  ]);

  // Auto-reset group members & pre-check main Haji + all linked companions whenever selected Haji changes
  useEffect(() => {
    setExtraMemberInquiryIds([]);
    setAddMemberSelectId('');
    if (!selectedRecordId) {
      setCheckedMemberIds([]);
      return;
    }
    const initialKeys: string[] = [];
    const mainKey = activeInquiry
      ? `inq:${activeInquiry.id}`
      : `rec:${activeTargetRecord?.id || selectedRecordId}`;
    initialKeys.push(mainKey);
    linkedCompanions.forEach((comp) => {
      const compKey = `inq:${comp.id}`;
      if (!initialKeys.includes(compKey)) initialKeys.push(compKey);
    });
    setCheckedMemberIds(initialKeys);
  }, [selectedRecordId, activeInquiry?.id, linkedCompanions.map((c) => c.id).join(',')]);

  const checkedGroupMembers = useMemo(
    () => groupMembers.filter((m) => checkedMemberIds.includes(m.key)),
    [groupMembers, checkedMemberIds]
  );

  const availableExtraInquiries = useMemo(() => {
    const existingInqIds = new Set(
      groupMembers.map((m) => m.inquiry?.id).filter((id): id is string => Boolean(id))
    );
    const mainGroup = activeInquiry?.selectedGroup?.trim().toLowerCase() || '';
    return inquiries
      .filter((inq) => {
        if (existingInqIds.has(inq.id)) return false;
        return (
          inq.registrationType === 'haji' ||
          inq.registrationType === 'umrah' ||
          inq.serviceId === 'haji-full-registration'
        );
      })
      .sort((a, b) => {
        const aSame = mainGroup && (a.selectedGroup || '').trim().toLowerCase() === mainGroup ? 0 : 1;
        const bSame = mainGroup && (b.selectedGroup || '').trim().toLowerCase() === mainGroup ? 0 : 1;
        if (aSame !== bSame) return aSame - bSame;
        return (a.nameBn || a.name || '').localeCompare(b.nameBn || b.name || '', 'bn');
      });
  }, [inquiries, groupMembers, activeInquiry?.selectedGroup]);

  const activeExistingExpenses = useMemo(
    () => (activeTargetRecord ? stripUntouchedDefaultExpenses(activeTargetRecord.expenses) : []),
    [activeTargetRecord]
  );
  const activeExistingTotal = useMemo(
    () => activeExistingExpenses.reduce((sum, item) => sum + (Number(item.amount) || 0), 0),
    [activeExistingExpenses]
  );

  const groupExistingExpenseEntries = useMemo(() => {
    if (expenseMode !== 'group') return [];
    const entries: Array<{
      expense: PilgrimExpenseItem;
      memberName: string;
      memberId: string;
      financeRecord: HajiFinanceRecord;
    }> = [];
    groupMembers.forEach((m) => {
      if (!m.financeRecord) return;
      const list = stripUntouchedDefaultExpenses(m.financeRecord.expenses);
      list.forEach((expense) => {
        entries.push({
          expense,
          memberName: m.name,
          memberId: m.displayId,
          financeRecord: m.financeRecord!
        });
      });
    });
    return entries.sort((a, b) => (b.expense.date || '').localeCompare(a.expense.date || ''));
  }, [expenseMode, groupMembers]);
  const groupExistingTotal = useMemo(
    () => groupExistingExpenseEntries.reduce((sum, e) => sum + (Number(e.expense.amount) || 0), 0),
    [groupExistingExpenseEntries]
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

  const toggleGroupMember = (memberKey: string) => {
    setCheckedMemberIds((prev) =>
      prev.includes(memberKey) ? prev.filter((k) => k !== memberKey) : [...prev, memberKey]
    );
  };

  const handleAddExtraMember = (inqId: string) => {
    if (!inqId) return;
    setExtraMemberInquiryIds((prev) => (prev.includes(inqId) ? prev : [...prev, inqId]));
    const newKey = `inq:${inqId}`;
    setCheckedMemberIds((prev) => (prev.includes(newKey) ? prev : [...prev, newKey]));
    setAddMemberSelectId('');
  };

  const handleRemoveExtraMember = (inqId: string) => {
    setExtraMemberInquiryIds((prev) => prev.filter((id) => id !== inqId));
    setCheckedMemberIds((prev) => prev.filter((k) => k !== `inq:${inqId}`));
  };

  const splitIntegerAmount = (total: number, count: number): number[] => {
    if (count <= 0) return [];
    const rounded = Math.round(total);
    const base = Math.floor(rounded / count);
    const remainder = rounded - base * count;
    return Array.from({ length: count }, (_, idx) => base + (idx < remainder ? 1 : 0));
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedRecordId) {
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

    const positiveEntries = Object.entries(manualExpenseLines).flatMap(([lineKey, line]) => {
      const amount = Number(line.amount);
      if (!Number.isFinite(amount) || amount <= 0) return [];
      const customCategoryName = lineKey.startsWith('custom:')
        ? line.customCategoryName.trim()
        : lineKey.startsWith('saved:')
          ? line.customCategoryName
          : '';
      return [
        {
          lineKey,
          line,
          amount,
          customCategoryName,
          title: customCategoryName || PILGRIM_EXPENSE_CATEGORY_LABELS[line.category]
        }
      ];
    });

    if (positiveEntries.length === 0) {
      showToast('কমপক্ষে একটি খরচের খাতে শূন্যের বেশি টাকার পরিমাণ দিন।');
      return;
    }

    const timestamp = Date.now();

    // INDIVIDUAL MODE
    if (expenseMode === 'individual') {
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

      const manualExpenses: PilgrimExpenseItem[] = positiveEntries.map(({ line, amount, customCategoryName, title }) => ({
        id: `exp-manual-${timestamp}-${Math.random().toString(36).slice(2, 7)}`,
        category: line.category,
        title,
        customCategoryName: customCategoryName || undefined,
        amount,
        date: manualExpenseDate,
        note: manualExpenseNote.trim() || undefined,
        voucherNo: line.voucherNo.trim() || undefined,
        receiptDataUrl: line.receiptDataUrl || undefined,
        receiptFileName: line.receiptFileName || undefined,
        receiptMimeType: line.receiptMimeType || undefined
      }));

      const existing = stripUntouchedDefaultExpenses(target.expenses);
      updatePilgrimExpenses(target.id, [...existing, ...manualExpenses]);
      onClose();
      return;
    }

    // GROUP / COMPANION MODE
    if (checkedGroupMembers.length === 0) {
      showToast('গ্রুপ খরচের জন্য কমপক্ষে একজন হাজী/সঙ্গী নির্বাচন করুন।');
      return;
    }

    const memberCount = checkedGroupMembers.length;
    const totalReceiptChars = positiveEntries.reduce(
      (sum, entry) => sum + (entry.line.receiptDataUrl?.length || 0),
      0
    );
    const duplicateReceiptsOnAll = totalReceiptChars === 0 || totalReceiptChars * memberCount <= 2_500_000;
    const mainName = groupMembers[0]?.name || 'মূল হাজী';
    const noteBase = manualExpenseNote.trim();
    const splitLabel =
      groupSplitMode === 'split'
        ? `গ্রুপ সমান ভাগ: ${mainName} (${memberCount} জন)`
        : `গ্রুপ খরচ: ${mainName} (${memberCount} জন)`;

    let savedCount = 0;
    checkedGroupMembers.forEach((member, memberIdx) => {
      let target: HajiFinanceRecord | undefined = member.financeRecord;
      if (!target && member.inquiry) {
        target = importInquiryToFinance(member.inquiry.id, getInquiryType(member.inquiry)) || undefined;
      }
      if (!target) return;

      const memberExpenses: PilgrimExpenseItem[] = positiveEntries.flatMap(
        ({ line, amount, customCategoryName, title }) => {
          const memberAmount =
            groupSplitMode === 'split'
              ? splitIntegerAmount(amount, memberCount)[memberIdx]
              : amount;
          if (!Number.isFinite(memberAmount) || memberAmount <= 0) return [];
          const attachReceipt = duplicateReceiptsOnAll || memberIdx === 0;
          const receiptNote =
            !attachReceipt && line.receiptDataUrl
              ? ` · রসিদ মূল কপি: ${checkedGroupMembers[0].name}`
              : '';
          const finalNote = `${noteBase ? `${noteBase} · ` : ''}${splitLabel}${receiptNote}`;
          return [
            {
              id: `exp-manual-${timestamp}-${memberIdx}-${Math.random().toString(36).slice(2, 7)}`,
              category: line.category,
              title,
              customCategoryName: customCategoryName || undefined,
              amount: memberAmount,
              date: manualExpenseDate,
              note: finalNote,
              voucherNo: line.voucherNo.trim() || undefined,
              receiptDataUrl: attachReceipt ? line.receiptDataUrl || undefined : undefined,
              receiptFileName: line.receiptFileName || undefined,
              receiptMimeType: attachReceipt ? line.receiptMimeType || undefined : undefined
            }
          ];
        }
      );

      if (memberExpenses.length === 0) return;
      const existing = stripUntouchedDefaultExpenses(target.expenses);
      updatePilgrimExpenses(target.id, [...existing, ...memberExpenses]);
      savedCount += 1;
    });

    if (savedCount === 0) {
      showToast('নির্বাচিত হাজী বা সঙ্গীদের কারও লেজার পাওয়া যায়নি।');
      return;
    }

    showToast(`${savedCount} জনের প্রোফাইলে গ্রুপ খরচ সফলভাবে সংরক্ষিত হয়েছে!`);
    onClose();
  };

  const handleDeleteExisting = (
    expense: PilgrimExpenseItem,
    targetRecord: HajiFinanceRecord | undefined = activeTargetRecord
  ) => {
    if (!targetRecord) return;
    requestConfirm({
      title: 'খরচটি মুছে ফেলবেন?',
      message: `"${expense.title}" (${formatBDT(expense.amount)}) স্থায়ীভাবে মুছে ফেলতে চান?`,
      confirmText: 'হ্যাঁ, মুছে ফেলুন',
      onConfirm: () => {
        const nextExpenses = stripUntouchedDefaultExpenses(targetRecord.expenses).filter(
          (item) => item.id !== expense.id
        );
        updatePilgrimExpenses(targetRecord.id, nextExpenses);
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

  const checkedCount = checkedGroupMembers.length;
  const grandTotalForSave =
    expenseMode === 'group' && groupSplitMode === 'same'
      ? formTotal * checkedCount
      : formTotal;
  const perMemberPreview =
    checkedCount > 0
      ? groupSplitMode === 'split'
        ? Math.round(formTotal / checkedCount)
        : formTotal
      : 0;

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
        className="bg-white rounded-3xl p-5 sm:p-6 max-w-xl w-full shadow-2xl border border-stone-200 max-h-[92vh] overflow-y-auto"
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
          {/* Search bar at the top of the expense form */}
          <div className="space-y-1.5">
            <label
              htmlFor="manual-expense-search"
              className="block text-xs font-bold text-stone-700"
            >
              হাজী খুঁজুন (নাম, আইডি, পাসপোর্ট, মোবাইল বা গ্রুপ)
            </label>
            <div className="relative">
              <Search className="w-4 h-4 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id="manual-expense-search"
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="নাম, আইডি, পাসপোর্ট, মোবাইল বা গ্রুপ দিয়ে খুঁজুন..."
                className="w-full pl-9 pr-8 py-2 text-xs rounded-xl border border-emerald-300 bg-emerald-50/40 text-stone-900 placeholder:text-stone-400 focus:outline-none focus:ring-2 focus:ring-[#0B3D2E]/30 focus:bg-white"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="সার্চ মুছুন"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-stone-400 hover:text-stone-700 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
            {searchQuery.trim() !== '' && (
              <div className="rounded-xl border border-emerald-200 bg-white shadow-sm overflow-hidden">
                <div className="px-2.5 py-1 bg-emerald-50 border-b border-emerald-100 text-[10px] font-bold text-emerald-900 flex items-center justify-between">
                  <span>সার্চ ফলাফল: {filteredSelectableOptions.length} জন</span>
                  <span className="text-emerald-700 font-normal">ক্লিক করে নির্বাচন করুন</span>
                </div>
                {filteredSelectableOptions.length === 0 ? (
                  <p className="px-3 py-2 text-[11px] text-stone-500">
                    “{searchQuery}” অনুযায়ী কোনো হাজী পাওয়া যায়নি।
                  </p>
                ) : (
                  <div className="max-h-36 overflow-y-auto divide-y divide-stone-100">
                    {filteredSelectableOptions.slice(0, 25).map((opt) => {
                      const isActive = opt.value === selectedRecordId;
                      return (
                        <button
                          key={opt.value}
                          type="button"
                          onClick={() => {
                            setSelectedRecordId(opt.value);
                            setSearchQuery('');
                          }}
                          className={`w-full px-3 py-2 text-left flex items-center justify-between gap-2 text-xs transition-colors cursor-pointer ${
                            isActive ? 'bg-emerald-50 text-[#0B3D2E]' : 'hover:bg-stone-50 text-stone-800'
                          }`}
                        >
                          <div className="min-w-0">
                            <p className="font-bold truncate flex items-center gap-1.5">
                              {isActive && <Check className="w-3.5 h-3.5 text-emerald-700 shrink-0" />}
                              <span className="truncate">{opt.name}</span>
                            </p>
                            <p className="text-[10px] text-stone-500 truncate">
                              {opt.displayId}
                              {opt.groupLabel ? ` · ${opt.groupLabel}` : ''}
                              {opt.phone ? ` · ${opt.phone}` : ''}
                            </p>
                          </div>
                          {opt.companionCount > 0 && (
                            <span className="shrink-0 inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-900 border border-emerald-200 text-[10px] font-bold">
                              <Users className="w-2.5 h-2.5" />
                              +{opt.companionCount} সঙ্গী
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </div>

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
              {filteredSelectableOptions.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.name} · {opt.displayId}
                  {opt.groupLabel ? ` · ${opt.groupLabel}` : ''}
                  {opt.companionCount > 0 ? ` (+${opt.companionCount} সঙ্গী)` : ''}
                </option>
              ))}
            </select>
            <p className="mt-1 text-[11px] text-stone-500">
              {preselectedInquiry
                ? 'সার্চ বা তালিকা থেকে যেকোনো হাজী পরিবর্তন করা যাবে।'
                : 'বর্তমান রিপোর্টের সেশন অনুযায়ী হাজীর তালিকা দেখানো হচ্ছে।'}
            </p>
          </div>

          {/* Individual vs Group/Companion Mode Toggle */}
          {selectedRecordId && (
            <div className="space-y-2">
              <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-stone-100 border border-stone-200">
                <button
                  type="button"
                  onClick={() => setExpenseMode('individual')}
                  className={`flex items-center justify-center gap-1.5 py-2 px-2.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                    expenseMode === 'individual'
                      ? 'bg-[#0B3D2E] text-[#C9A24B] shadow-sm'
                      : 'text-stone-600 hover:bg-white/70'
                  }`}
                >
                  <User className="w-3.5 h-3.5 shrink-0" />
                  <span>একক প্রোফাইল</span>
                </button>
                <button
                  type="button"
                  onClick={() => setExpenseMode('group')}
                  className={`flex items-center justify-center gap-1.5 py-2 px-2.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                    expenseMode === 'group'
                      ? 'bg-[#0B3D2E] text-[#C9A24B] shadow-sm'
                      : 'text-stone-600 hover:bg-white/70'
                  }`}
                >
                  <Users className="w-3.5 h-3.5 shrink-0" />
                  <span>গ্রুপ / সঙ্গীসহ</span>
                  <span
                    className={`px-1.5 py-0.5 rounded-full text-[10px] font-mono leading-none ${
                      expenseMode === 'group'
                        ? 'bg-[#C9A24B] text-[#0B3D2E]'
                        : linkedCompanions.length > 0
                          ? 'bg-emerald-700 text-white'
                          : 'bg-stone-300 text-stone-700'
                    }`}
                  >
                    {groupMembers.length}
                  </span>
                </button>
              </div>

              {expenseMode === 'group' && (
                <section
                  className="rounded-xl border border-emerald-300 bg-emerald-50/70 p-3 space-y-2.5"
                  aria-label="গ্রুপ ও সঙ্গী তালিকা"
                >
                  <div className="flex flex-wrap items-center justify-between gap-1.5">
                    <p className="text-xs font-extrabold text-[#0B3D2E] flex items-center gap-1.5">
                      <Users className="w-3.5 h-3.5 text-emerald-700" />
                      কাফেলা গ্রুপ ও সঙ্গী তালিকা ({checkedCount}/{groupMembers.length} জন নির্বাচিত)
                    </p>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => setCheckedMemberIds(groupMembers.map((m) => m.key))}
                        className="text-[10px] font-bold text-emerald-800 underline cursor-pointer"
                      >
                        সব নির্বাচন
                      </button>
                      <span className="text-stone-400 text-[10px]">·</span>
                      <button
                        type="button"
                        onClick={() => setCheckedMemberIds(groupMembers[0] ? [groupMembers[0].key] : [])}
                        className="text-[10px] font-bold text-stone-600 underline cursor-pointer"
                      >
                        শুধু মূল হাজী
                      </button>
                    </div>
                  </div>

                  {/* Distribution mode */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                    <button
                      type="button"
                      onClick={() => setGroupSplitMode('same')}
                      className={`py-1.5 px-2.5 rounded-lg text-[11px] font-bold border transition-colors cursor-pointer ${
                        groupSplitMode === 'same'
                          ? 'bg-white border-emerald-600 text-[#0B3D2E] shadow-xs'
                          : 'bg-emerald-100/50 border-emerald-200 text-stone-600 hover:bg-white/70'
                      }`}
                    >
                      প্রত্যেকের জন্য একই খরচ
                    </button>
                    <button
                      type="button"
                      onClick={() => setGroupSplitMode('split')}
                      className={`py-1.5 px-2.5 rounded-lg text-[11px] font-bold border transition-colors cursor-pointer ${
                        groupSplitMode === 'split'
                          ? 'bg-white border-emerald-600 text-[#0B3D2E] shadow-xs'
                          : 'bg-emerald-100/50 border-emerald-200 text-stone-600 hover:bg-white/70'
                      }`}
                    >
                      মোট খরচ সমান ভাগ করুন
                    </button>
                  </div>

                  {/* Member checklist */}
                  <div className="space-y-1.5 max-h-44 overflow-y-auto pr-0.5">
                    {groupMembers.map((member) => {
                      const isChecked = checkedMemberIds.includes(member.key);
                      const checkedIdx = checkedGroupMembers.findIndex((m) => m.key === member.key);
                      const memberAddedAmount =
                        !isChecked || formTotal <= 0
                          ? 0
                          : groupSplitMode === 'split'
                            ? splitIntegerAmount(formTotal, checkedCount)[checkedIdx] || 0
                            : formTotal;
                      return (
                        <div
                          key={member.key}
                          className={`flex items-center justify-between gap-2 rounded-lg border px-2.5 py-2 text-xs transition-colors ${
                            isChecked
                              ? 'bg-white border-emerald-400'
                              : 'bg-white/50 border-stone-200 opacity-75'
                          }`}
                        >
                          <label className="flex items-center gap-2 min-w-0 flex-1 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={isChecked}
                              onChange={() => toggleGroupMember(member.key)}
                              className="w-4 h-4 rounded accent-[#0B3D2E] shrink-0 cursor-pointer"
                            />
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <span className="font-bold text-stone-900 truncate">{member.name}</span>
                                <span
                                  className={`px-1.5 py-0.5 rounded text-[9px] font-bold leading-none ${
                                    member.role === 'main'
                                      ? 'bg-[#0B3D2E] text-[#C9A24B]'
                                      : member.role === 'companion'
                                        ? 'bg-emerald-100 text-emerald-800 border border-emerald-200'
                                        : 'bg-amber-100 text-amber-800 border border-amber-200'
                                  }`}
                                >
                                  {member.role === 'main'
                                    ? 'মূল'
                                    : member.role === 'companion'
                                      ? 'সঙ্গী'
                                      : 'অতিরিক্ত'}
                                </span>
                              </div>
                              <p className="text-[10px] text-stone-500 truncate">
                                আইডি: {member.displayId}
                                {member.groupLabel ? ` · ${member.groupLabel}` : ''}
                                {member.existingExpenseTotal > 0
                                  ? ` · আগে খরচ: ${formatBDT(member.existingExpenseTotal)}`
                                  : ''}
                              </p>
                            </div>
                          </label>
                          <div className="flex items-center gap-1.5 shrink-0">
                            {isChecked && memberAddedAmount > 0 && (
                              <span className="text-[10px] font-mono font-bold text-rose-700 bg-rose-50 border border-rose-200 px-1.5 py-0.5 rounded">
                                + {formatBDT(memberAddedAmount)}
                              </span>
                            )}
                            {member.role === 'extra' && member.inquiry && (
                              <button
                                type="button"
                                onClick={() => handleRemoveExtraMember(member.inquiry!.id)}
                                title="তালিকা থেকে বাদ দিন"
                                className="p-0.5 text-rose-600 hover:bg-rose-50 rounded cursor-pointer"
                              >
                                <X className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                    {linkedCompanions.length === 0 && extraMemberInquiryIds.length === 0 && (
                      <p className="text-[11px] text-emerald-900/80 italic px-1">
                        এই হাজীর প্রোফাইলে কোনো সঙ্গী যুক্ত নেই। চাইলে নিচ থেকে অন্য হাজী যোগ করুন।
                      </p>
                    )}
                  </div>

                  {/* Optionally include another Haji into this group expense */}
                  <div className="flex items-center gap-1.5 pt-1 border-t border-emerald-200/80">
                    <select
                      value={addMemberSelectId}
                      onChange={(e) => setAddMemberSelectId(e.target.value)}
                      className="min-w-0 flex-1 px-2.5 py-1.5 text-[11px] rounded-lg border border-emerald-200 bg-white"
                    >
                      <option value="">+ একই গ্রুপ বা অন্য হাজী যোগ করুন (ঐচ্ছিক)</option>
                      {availableExtraInquiries.map((inq) => (
                        <option key={inq.id} value={inq.id}>
                          {inq.nameBn || inq.name} · {inq.hajiUserId || inq.registrationRef || inq.id}
                          {inq.selectedGroup ? ` · ${inq.selectedGroup}` : ''}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      disabled={!addMemberSelectId}
                      onClick={() => handleAddExtraMember(addMemberSelectId)}
                      className="shrink-0 px-2.5 py-1.5 rounded-lg bg-[#0B3D2E] text-[#C9A24B] text-[11px] font-bold disabled:opacity-40 cursor-pointer"
                    >
                      যোগ
                    </button>
                  </div>
                </section>
              )}
            </div>
          )}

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
            <div className="flex flex-wrap items-center justify-between gap-1 rounded-xl bg-rose-50 px-3 py-2 text-sm font-bold text-rose-800">
              <span>
                {expenseMode === 'group' && checkedCount > 0
                  ? groupSplitMode === 'split'
                    ? `মোট খরচ (${checkedCount} জনে সমান ভাগ)`
                    : `মোট খরচ (${checkedCount} জন × ${formatBDT(formTotal)})`
                  : 'এই ফর্মের মোট'}
              </span>
              <span className="text-right">
                {formatBDT(grandTotalForSave)}
                {expenseMode === 'group' && checkedCount > 0 && groupSplitMode === 'split' && formTotal > 0 && (
                  <span className="block text-[10px] font-semibold text-rose-700">
                    জনপ্রতি প্রায় {formatBDT(perMemberPreview)}
                  </span>
                )}
              </span>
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
              disabled={
                isAnyManualReceiptUploading ||
                (expenseMode === 'group' && checkedCount === 0)
              }
              className="flex-1 py-2.5 bg-rose-700 hover:bg-rose-800 text-white rounded-xl text-xs font-bold cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {isAnyManualReceiptUploading
                ? 'রসিদ প্রস্তুত হচ্ছে...'
                : expenseMode === 'group' && checkedCount > 0
                  ? `${checkedCount} জনের খরচ সংরক্ষণ করুন`
                  : 'খরচগুলো সংরক্ষণ করুন'}
            </button>
          </div>
        </form>

        {/* Existing saved expenses for the selected Haji or checked Group/Companions */}
        {expenseMode === 'group' && groupExistingExpenseEntries.length > 0 && (
          <div className="mt-4 pt-3 border-t border-stone-200 space-y-2">
            <div className="flex items-center justify-between text-xs font-bold text-stone-800">
              <span>গ্রুপের আগে যুক্ত করা খরচ ({groupExistingExpenseEntries.length}টি)</span>
              <span className="font-mono text-rose-700">{formatBDT(groupExistingTotal)}</span>
            </div>
            <div className="space-y-1.5 max-h-44 overflow-y-auto pr-0.5">
              {groupExistingExpenseEntries.map(({ expense: item, memberName, financeRecord }) => (
                <div
                  key={`${financeRecord.id}-${item.id}`}
                  className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-stone-50 border border-stone-200 text-xs"
                >
                  <div className="min-w-0">
                    <p className="font-semibold text-stone-800 truncate flex items-center gap-1.5">
                      <span className="truncate">{item.title}</span>
                      <span className="shrink-0 px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-900 text-[9px] font-bold">
                        {memberName}
                      </span>
                    </p>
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
                        onClick={() => handleDeleteExisting(item, financeRecord)}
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

        {expenseMode === 'individual' && activeTargetRecord && activeExistingExpenses.length > 0 && (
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
                        onClick={() => handleDeleteExisting(item, activeTargetRecord)}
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
