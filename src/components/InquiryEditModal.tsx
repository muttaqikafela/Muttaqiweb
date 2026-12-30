import React, { useState, useEffect, useMemo, useRef } from 'react';
import { useAdmin } from '../context/AdminContext';
import { InquiryItem, PaymentMethod, GroupPaymentEntry } from '../types';
import {
  getAllGroupsOccupancy,
  MOALLIM_PACKAGE_VALUE,
  MOALLIM_PACKAGE_LABEL,
  isMoallimPackageName,
  isMoallimInquiry
} from '../data/kafelaGroups';
import { resolveEffectiveLinkedCompanions } from '../utils/companionHelpers';
import {
  X,
  Save,
  CheckCircle2,
  Phone,
  User,
  Home,
  FileText,
  Shield,
  Link as LinkIcon,
  Image as ImageIcon,
  ExternalLink,
  Users,
  KeyRound,
  Lock,
  BadgePercent,
  Receipt,
  CreditCard,
  Wallet,
  Upload,
  Trash2,
  Plus,
  Calendar,
  Mail,
  MapPin,
  Check,
  Clock,
  Sparkles,
  Eye,
  EyeOff,
  Loader2,
  ScanText,
  AlertCircle
} from 'lucide-react';
import {
  extractPassportDetailsFromFile,
  preloadPassportOcr,
  PASSPORT_FIELD_LABELS_BN
} from '../utils/passportOcr';

export const InquiryEditModal: React.FC = () => {
  const {
    editingInquiryModal,
    closeInquiryModal,
    updateInquiry,
    addInquiry,
    inquiries,
    hajiFinanceRecords,
    kafelaGroups,
    pricingConfig,
    linkHajiCompanion,
    unlinkHajiCompanion,
    syncGroupPayments,
    addPilgrimPayment,
    isSubAdmin,
    isEmployee,
    canApproveRecords,
    canEditRecord,
    showToast
  } = useAdmin();

  const groupsOccupancy = useMemo(
    () => getAllGroupsOccupancy(kafelaGroups, inquiries),
    [kafelaGroups, inquiries]
  );

  useEffect(() => {
    if (!editingInquiryModal) return;
    const timer = window.setTimeout(() => preloadPassportOcr(), 1000);
    return () => window.clearTimeout(timer);
  }, [editingInquiryModal]);

  const isCreateMode = editingInquiryModal === 'new-haji';
  const initializedModalKeyRef = useRef<string | null>(null);
  const photoRemovedByUserRef = useRef<boolean>(false);
  const [form, setForm] = useState<InquiryItem | null>(null);
  const [modalCompanionSelect, setModalCompanionSelect] = useState<string>('');
  const [showNewGroupPaymentRow, setShowNewGroupPaymentRow] = useState<boolean>(false);
  const [newGroupPaymentAmount, setNewGroupPaymentAmount] = useState<string>('');
  const [newGroupPaymentDate, setNewGroupPaymentDate] = useState<string>(
    new Date().toISOString().split('T')[0]
  );
  const [groupInitialDate, setGroupInitialDate] = useState<string>(
    new Date().toISOString().split('T')[0]
  );
  const [companionDepositInputs, setCompanionDepositInputs] = useState<Record<string, string>>({});
  const [companionDiscountInputs, setCompanionDiscountInputs] = useState<Record<string, string>>({});
  const [selectedIncidentalIds, setSelectedIncidentalIds] = useState<string[]>([]);
  const [sameAsPresent, setSameAsPresent] = useState<boolean>(false);
  const [showPassword, setShowPassword] = useState<boolean>(false);
  const [isExtractingPassport, setIsExtractingPassport] = useState<boolean>(false);
  const [passportOcrStatus, setPassportOcrStatus] = useState<{
    type: 'success' | 'warning' | 'error';
    message: string;
    filledLabels?: string[];
  } | null>(null);

  // Client-side image compression helper to keep storage lightweight across all browsers
  const compressImage = (file: File, maxWidth = 800, quality = 0.72): Promise<string> => {
    return new Promise((resolve) => {
      const isPdf = file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');
      const looksLikeImage =
        file.type.startsWith('image/') ||
        /\.(jpe?g|png|webp|bmp|gif|avif)$/i.test(file.name) ||
        (!file.type && !isPdf);

      if (isPdf || !looksLikeImage) {
        const reader = new FileReader();
        reader.onload = () => resolve((reader.result as string) || '');
        reader.onerror = () => resolve('');
        reader.readAsDataURL(file);
        return;
      }

      const drawAndCompress = (img: HTMLImageElement, fallbackSrc?: string) => {
        const canvas = document.createElement('canvas');
        let width = img.naturalWidth || img.width;
        let height = img.naturalHeight || img.height;
        if (width > maxWidth || height > maxWidth) {
          if (width > height) {
            height = Math.round((height * maxWidth) / width);
            width = maxWidth;
          } else {
            width = Math.round((width * maxWidth) / height);
            height = maxWidth;
          }
        }
        canvas.width = Math.max(1, width);
        canvas.height = Math.max(1, height);
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          resolve(canvas.toDataURL('image/jpeg', quality));
        } else {
          resolve(fallbackSrc || '');
        }
      };

      const readViaDataUrl = () => {
        const reader = new FileReader();
        reader.onload = (e) => {
          const raw = (e.target?.result as string) || '';
          const img = new Image();
          img.onload = () => drawAndCompress(img, raw);
          img.onerror = () => resolve(raw);
          img.src = raw;
        };
        reader.onerror = () => resolve('');
        reader.readAsDataURL(file);
      };

      if (typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function') {
        try {
          const objUrl = URL.createObjectURL(file);
          const img = new Image();
          img.onload = () => {
            URL.revokeObjectURL(objUrl);
            drawAndCompress(img);
          };
          img.onerror = () => {
            URL.revokeObjectURL(objUrl);
            readViaDataUrl();
          };
          img.src = objUrl;
          return;
        } catch {
          readViaDataUrl();
          return;
        }
      }

      readViaDataUrl();
    });
  };

  const handleFileUpload = async (
    e: React.ChangeEvent<HTMLInputElement>,
    type: 'photo' | 'signature' | 'passport' | 'receipt'
  ) => {
    const file = e.target.files?.[0];
    if (!file || !form) return;
    e.target.value = '';

    try {
      const result = type === 'photo'
        ? await compressImage(file, 450, 0.78)
        : await compressImage(file, 800, 0.75);
      if (type === 'photo') {
        photoRemovedByUserRef.current = false;
        setForm((prev) => prev ? { ...prev, photoUrl: result, pilgrimPhoto: result } : null);
      } else if (type === 'signature') {
        setForm((prev) => prev ? { ...prev, signatureUrl: result } : null);
      } else if (type === 'passport') {
        setForm((prev) => prev ? { ...prev, passportDocUrl: result } : null);
      } else if (type === 'receipt') {
        setForm((prev) => prev ? { ...prev, paymentReceiptUrl: result, paymentReceiptName: file.name } : null);
      }
      if (type !== 'passport') {
        showToast('ফাইল সফলভাবে আপলোড করা হয়েছে!');
      }
    } catch {
      showToast('ফাইল আপলোড করতে সমস্যা হয়েছে!');
    }

    if (type === 'passport') {
      setIsExtractingPassport(true);
      setPassportOcrStatus(null);
      const ocrResult = await extractPassportDetailsFromFile(file);
      setIsExtractingPassport(false);

      if (!ocrResult.ok || !ocrResult.data) {
        setPassportOcrStatus({
          type: 'error',
          message:
            ocrResult.error ||
            'পাসপোর্ট থেকে তথ্য স্বয়ংক্রিয়ভাবে পড়া যায়নি। অনুগ্রহ করে হাতে তথ্য পূরণ করুন।'
        });
        showToast('পাসপোর্ট আপলোড হয়েছে, তবে অটো-স্ক্যান ব্যর্থ হয়েছে।');
        return;
      }

      const extracted = ocrResult.data;
      const filledLabels = PASSPORT_FIELD_LABELS_BN.filter(
        ({ key }) => Boolean(extracted[key]?.trim())
      ).map(({ label }) => label);

      setForm((prev) => {
        if (!prev) return null;
        const nextPresent = extracted.presentAddress || prev.presentAddress;
        const nextPostCode = extracted.postCode || prev.presentPostCode;
          const hasPermanentIdCardPhoto =
            prev.idCardData?.photoSource === 'id_card' && Boolean(prev.idCardData?.photoUrl?.trim());
          const nextPassportPhoto = extracted.photoUrl?.trim();
          return {
          ...prev,
          nameEn: extracted.nameEn || prev.nameEn,
          dateOfBirth: extracted.dateOfBirth || prev.dateOfBirth,
          nidNo: extracted.nidNo || prev.nidNo,
          passportNo: extracted.passportNo || prev.passportNo,
          guardianName: extracted.guardianName || prev.guardianName,
          guardianRelation: extracted.guardianRelation || prev.guardianRelation,
          guardianPhone: extracted.guardianPhone || prev.guardianPhone,
          fatherNameEn: extracted.fatherNameEn || prev.fatherNameEn,
          motherNameEn: extracted.motherNameEn || prev.motherNameEn,
          presentAddress: nextPresent,
          presentPostCode: nextPostCode,
          permanentAddress:
            sameAsPresent && extracted.presentAddress
              ? extracted.presentAddress
              : prev.permanentAddress,
          permanentPostCode:
            sameAsPresent && extracted.postCode
              ? extracted.postCode
              : prev.permanentPostCode,
          photoUrl: hasPermanentIdCardPhoto
            ? prev.idCardData!.photoUrl!.trim()
            : (nextPassportPhoto || prev.photoUrl),
          pilgrimPhoto: hasPermanentIdCardPhoto
            ? prev.idCardData!.photoUrl!.trim()
            : (nextPassportPhoto || prev.pilgrimPhoto || prev.photoUrl),
          signatureUrl: extracted.signatureUrl || prev.signatureUrl
        };
      });

      if (filledLabels.length > 0) {
        setPassportOcrStatus({
          type: 'success',
          message: `পাসপোর্ট থেকে ${filledLabels.length}টি তথ্য স্বয়ংক্রিয়ভাবে পূরণ করা হয়েছে!`,
          filledLabels
        });
        showToast(`পাসপোর্ট থেকে ${filledLabels.length}টি তথ্য অটো-পূরণ হয়েছে!`);
      } else {
        setPassportOcrStatus({
          type: 'warning',
          message:
            'পাসপোর্ট কপি সংযুক্ত হয়েছে, তবে স্পষ্ট লেখা পাওয়া যায়নি। অন্য পাতার স্পষ্ট ছবি দিন অথবা হাতে পূরণ করুন।'
        });
        showToast('পাসপোর্ট কপি সংযুক্ত হয়েছে।');
      }
    }
  };

  const clearFile = (type: 'photo' | 'signature' | 'passport' | 'receipt') => {
    if (!form) return;
    if (type === 'photo') {
      photoRemovedByUserRef.current = true;
      setForm((prev) => prev ? { ...prev, photoUrl: undefined, pilgrimPhoto: undefined } : null);
    } else if (type === 'signature') {
      setForm((prev) => prev ? { ...prev, signatureUrl: undefined } : null);
    } else if (type === 'passport') {
      setForm((prev) => prev ? { ...prev, passportDocUrl: undefined } : null);
      setPassportOcrStatus(null);
    } else if (type === 'receipt') {
      setForm((prev) => prev ? { ...prev, paymentReceiptUrl: undefined, paymentReceiptName: undefined } : null);
    }
  };

  // Partner count parser
  const getPartnerCount = (partnerStr?: string): number => {
    if (!partnerStr || partnerStr.includes('০ জন')) return 0;
    if (partnerStr.includes('১ জন')) return 1;
    if (partnerStr.includes('২ জন')) return 2;
    if (partnerStr.includes('৩ জন')) return 3;
    if (partnerStr.includes('৪ জন')) return 4;
    if (partnerStr.includes('৫ জন')) return 5;
    if (partnerStr.includes('৬+ জন')) return 6;
    const match = partnerStr.match(/\d+/);
    return match ? parseInt(match[0], 10) : 0;
  };

  // Initialize form once per opened modal session so background syncs never reset selectedGroup or typed edits
  useEffect(() => {
    if (!editingInquiryModal) {
      initializedModalKeyRef.current = null;
      photoRemovedByUserRef.current = false;
      setCompanionDepositInputs({});
      setCompanionDiscountInputs({});
      return;
    }
    const modalKey = editingInquiryModal === 'new-haji' ? 'new-haji' : editingInquiryModal.id;
    if (initializedModalKeyRef.current === modalKey) {
      return;
    }
    initializedModalKeyRef.current = modalKey;
    photoRemovedByUserRef.current = false;
    setCompanionDepositInputs({});
    setCompanionDiscountInputs({});

    if (editingInquiryModal === 'new-haji') {
      const room = pricingConfig.rooms[0];
      const air = pricingConfig.airfares[0];
      const incTotal = 0;
      const initialPerPerson = (room?.price || 0) + (air?.price || 0);
      const ref = `HAJI-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`;

      setForm({
        id: `inq-${Date.now()}`,
        name: '',
        nameBn: '',
        nameEn: '',
        phone: '',
        email: '',
        fatherNameBn: '',
        fatherNameEn: '',
        motherNameBn: '',
        motherNameEn: '',
        presentAddress: '',
        presentPostCode: '',
        permanentAddress: '',
        permanentPostCode: '',
        nidNo: '',
        passportNo: '',
        guardianName: '',
        guardianRelation: '',
        guardianPhone: '',
        dateOfBirth: '',
        totalHajPartner: '০ জন (একক হাজী)',
        hajPartnerIdLink: '',
        partnerDetails: '',
        serviceId: 'haji-full-registration',
        serviceName: '',
        selectedGroup: kafelaGroups[0]?.name || 'Group-A',
        roomPreference: room?.title || 'শেয়ারিং ইকোনমি রুম (৪-৫ জন)',
        airfareOption: air?.title || 'বাংলাদেশ বিমান / সাউদিয়া ডিরেক্ট ফ্লাইট (ইকোনমি)',
        travelers: '১ জন (নিবন্ধনকৃত)',
        travelersCount: 1,
        packageBasePrice: 0,
        roomPrice: room?.price || 0,
        airfarePrice: air?.price || 0,
        incidentalItems: [],
        incidentalPrice: incTotal,
        perPersonTotal: initialPerPerson,
        subtotalAmount: initialPerPerson,
        finalTotalAmount: initialPerPerson,
        discountPercent: 0,
        discountAmount: 0,
        paidAmount: 0,
        dueAmount: initialPerPerson,
        paymentDate: new Date().toISOString().split('T')[0],
        paymentMethod: 'ব্যাংক ডিপোজিট',
        registrationType: 'haji',
        registrationRef: ref,
        hajiUserId: ref,
        hajiPassword: 'Haji12',
        date: new Date().toLocaleDateString('bn-BD'),
        status: isEmployee ? 'pending' : 'approved',
        adminNotes: isEmployee
          ? 'কর্মচারী কর্তৃক দাখিলকৃত (অ্যাডমিন অনুমোদনের অপেক্ষায়)'
          : 'এডমিন কর্তৃক সরাসরি নিবন্ধিত'
      });
      setSelectedIncidentalIds([]);
      setSameAsPresent(false);
      setPassportOcrStatus(null);
      setShowNewGroupPaymentRow(false);
      setNewGroupPaymentAmount('');
      setNewGroupPaymentDate(new Date().toISOString().split('T')[0]);
      setGroupInitialDate(new Date().toISOString().split('T')[0]);
    } else if (editingInquiryModal) {
      const latest = inquiries.find((i) => i.id === editingInquiryModal.id) || editingInquiryModal;
      const normalizePhone = (val?: string) => (val || '').replace(/\D+/g, '').trim();
      const normalizeName = (val?: string) => (val || '').trim().toLowerCase().replace(/\s+/g, ' ');

      const linkedFinance =
        hajiFinanceRecords.find((rec) => rec.inquiryId && rec.inquiryId === latest.id) ||
        hajiFinanceRecords.find(
          (rec) =>
            (!rec.inquiryId || rec.inquiryId === latest.id) &&
            rec.registrationRef &&
            latest.registrationRef &&
            rec.registrationRef === latest.registrationRef
        ) ||
        hajiFinanceRecords.find(
          (rec) =>
            (!rec.inquiryId || rec.inquiryId === latest.id) &&
            rec.hajiUserId &&
            latest.hajiUserId &&
            rec.hajiUserId === latest.hajiUserId
        ) ||
        hajiFinanceRecords.find((rec) => rec.id === latest.id || rec.id === `fin-inq-${latest.id}`) ||
        hajiFinanceRecords.find((rec) => {
          if (rec.inquiryId && rec.inquiryId !== latest.id) return false;
          const pA = normalizePhone(rec.phone);
          const pB = normalizePhone(latest.phone);
          if (!pA || !pB || pA !== pB) return false;
          const nA = normalizeName(rec.hajiNameBn || rec.hajiName);
          const nB = normalizeName(latest.nameBn || latest.name);
          return !nA || !nB || nA === nB || nA.includes(nB) || nB.includes(nA);
        });

      const hydratedLatest: InquiryItem = linkedFinance && !isMoallimInquiry(latest)
        ? (() => {
            const sub =
              Number(linkedFinance.packagePrice || 0) ||
              (Number(linkedFinance.finalTotalAmount || 0) + Number(linkedFinance.discountAmount || 0)) ||
              Number(latest.subtotalAmount || 0);
            const discAmt = Math.max(0, Number(linkedFinance.discountAmount || 0));
            const finalAmt = Math.max(
              0,
              linkedFinance.finalTotalAmount !== undefined
                ? Number(linkedFinance.finalTotalAmount)
                : Math.max(0, sub - discAmt)
            );
            const paidAmt = Math.max(0, Number(linkedFinance.totalDeposited || 0));
            const dueAmt = Math.max(
              0,
              linkedFinance.dueAmount !== undefined ? Number(linkedFinance.dueAmount) : Math.max(0, finalAmt - paidAmt)
            );
            const discPct =
              latest.discountPercent !== undefined && Number(latest.discountAmount || 0) === discAmt
                ? Number(latest.discountPercent)
                : sub > 0
                  ? Math.round((discAmt / sub) * 100)
                  : 0;
            return {
              ...latest,
              subtotalAmount: sub > 0 ? sub : latest.subtotalAmount,
              discountAmount: discAmt,
              discountPercent: discPct,
              finalTotalAmount: finalAmt,
              paidAmount: paidAmt,
              dueAmount: dueAmt
            };
          })()
        : latest;

      setForm(hydratedLatest);
      if (hydratedLatest.incidentalItems && hydratedLatest.incidentalItems.length > 0) {
        setSelectedIncidentalIds(hydratedLatest.incidentalItems.map((i) => i.id));
      } else {
        setSelectedIncidentalIds([]);
      }
      setSameAsPresent(
        Boolean(
          hydratedLatest.presentAddress &&
          hydratedLatest.permanentAddress &&
          hydratedLatest.presentAddress === hydratedLatest.permanentAddress
        )
      );
      setPassportOcrStatus(null);
      setShowNewGroupPaymentRow(false);
      setNewGroupPaymentAmount('');
      setNewGroupPaymentDate(new Date().toISOString().split('T')[0]);
      setGroupInitialDate(new Date().toISOString().split('T')[0]);
    }
  }, [editingInquiryModal, inquiries, hajiFinanceRecords, pricingConfig, kafelaGroups, isEmployee]);

  // Keep linked companions & group payments live-synced while modal stays open (without resetting typed edits)
  useEffect(() => {
    if (!editingInquiryModal || editingInquiryModal === 'new-haji') return;
    const live = inquiries.find((i) => i.id === editingInquiryModal.id);
    if (!live) return;

    setForm((prev) => {
      if (!prev || prev.id !== live.id) return prev;
      const liveIds = Array.isArray(live.linkedCompanionIds) ? live.linkedCompanionIds : undefined;
      const liveComps = Array.isArray(live.linkedCompanions) ? live.linkedCompanions : undefined;
      const liveGroupPayments = Array.isArray(live.groupPayments) ? live.groupPayments : undefined;

      const sameIds = JSON.stringify(prev.linkedCompanionIds ?? null) === JSON.stringify(liveIds ?? null);
      const sameComps = JSON.stringify(prev.linkedCompanions ?? null) === JSON.stringify(liveComps ?? null);
      const sameGp =
        prev.groupPayments !== undefined
          ? true
          : JSON.stringify(prev.groupPayments ?? null) === JSON.stringify(liveGroupPayments ?? null);

      if (sameIds && sameComps && sameGp) return prev;

      return {
        ...prev,
        ...(sameIds ? {} : { linkedCompanionIds: liveIds }),
        ...(sameComps ? {} : { linkedCompanions: liveComps }),
        ...(sameGp ? {} : { groupPayments: liveGroupPayments })
      };
    });
  }, [editingInquiryModal, inquiries]);

  if (!editingInquiryModal || !form) return null;

  const effectiveLinkedCompanions = resolveEffectiveLinkedCompanions(form, inquiries);
  const effectiveLinkedCompanionIds = new Set(effectiveLinkedCompanions.map((c) => c.id));

  const isHajiOrUmrahForm =
    isCreateMode ||
    form.registrationType === 'haji' ||
    form.registrationType === 'umrah' ||
    form.serviceId === 'haji-full-registration' ||
    form.serviceId === 'hajj-umrah' ||
    /ওমরা|উমরা|umrah|হজ/i.test(`${form.serviceName || ''} ${form.serviceId || ''}`) ||
    Boolean(form.hajiUserId) ||
    Boolean(
      form.registrationRef &&
      (form.registrationRef.startsWith('HAJI-') ||
        form.registrationRef.startsWith('UMD') ||
        form.registrationRef.startsWith('MUT-'))
    );

  if (isSubAdmin && isHajiOrUmrahForm) return null;

  const isExistingApproved = !isCreateMode && form.status === 'approved';
  const canSubmitThisForm = isCreateMode
    ? !isSubAdmin
    : canEditRecord(isHajiOrUmrahForm ? 'haji-registrations' : 'approvals', isExistingApproved);

  const isMoallimForm = isMoallimPackageName(form.serviceName) || (Boolean(form.isMoallim) && !form.serviceName);

  // Selected package, room, airfare, incidentals
  const selectedPackage = form.serviceName
    ? pricingConfig.packages.find((p) => p.title === form.serviceName)
    : undefined;

  const selectedRoom =
    pricingConfig.rooms.find((r) => r.title === form.roomPreference) ||
    pricingConfig.rooms[0];

  const selectedAirfare =
    pricingConfig.airfares.find((a) => a.title === form.airfareOption) ||
    pricingConfig.airfares[0];

  const selectedIncidentals = pricingConfig.incidentals.filter((inc) =>
    selectedIncidentalIds.includes(inc.id)
  );

  const recalculateAmounts = (
    updatedFields: Partial<InquiryItem>,
    customIncidentalIds?: string[]
  ) => {
    const current = { ...form, ...updatedFields };
    const nextIsMoallim = isMoallimPackageName(current.serviceName);
    if (nextIsMoallim) {
      setSelectedIncidentalIds([]);
      setForm({
        ...current,
        isMoallim: true,
        packageBasePrice: 0,
        roomPrice: 0,
        airfarePrice: 0,
        incidentalItems: [],
        incidentalPrice: 0,
        perPersonTotal: 0,
        travelersCount: 1 + getPartnerCount(current.totalHajPartner),
        travelers: current.totalHajPartner && !current.totalHajPartner.includes('০ জন')
          ? `১+ (${current.totalHajPartner})`
          : '১ জন (মোয়াল্লিন)',
        subtotalAmount: 0,
        discountPercent: 0,
        discountAmount: 0,
        finalTotalAmount: 0,
        paidAmount: 0,
        dueAmount: 0
      });
      return;
    }

    const incIds = customIncidentalIds !== undefined ? customIncidentalIds : selectedIncidentalIds;
    const currentIncidentals = pricingConfig.incidentals.filter((inc) => incIds.includes(inc.id));
    const incTotal = currentIncidentals.reduce((sum, item) => sum + item.price, 0);

    const curPkg = current.serviceName
      ? pricingConfig.packages.find((p) => p.title === current.serviceName)
      : undefined;
    const curRoom = pricingConfig.rooms.find((r) => r.title === current.roomPreference) || selectedRoom;
    const curAir = pricingConfig.airfares.find((a) => a.title === current.airfareOption) || selectedAirfare;

    const pCount = getPartnerCount(current.totalHajPartner);
    const travelersCount = 1 + pCount;

    const pkgPrice = curPkg?.price || 0;
    const roomPrice = curRoom?.price || 0;
    const airPrice = curAir?.price || 0;

    const perPerson = pkgPrice + roomPrice + airPrice + incTotal;
    const subtotal = perPerson * travelersCount;

    const discAmt = Math.max(0, Math.min(subtotal, Math.round(Number(current.discountAmount) || 0)));
    const discPct = subtotal > 0 ? Number(((discAmt / subtotal) * 100).toFixed(2)) : 0;
    const finalTotal = Math.max(0, subtotal - discAmt);
    const paid = Math.max(0, Number(current.paidAmount) || 0);
    const due = Math.max(0, finalTotal - paid);

    setForm({
      ...current,
      isMoallim: false,
      packageBasePrice: pkgPrice,
      roomPrice,
      airfarePrice: airPrice,
      incidentalItems: currentIncidentals.map((i) => ({ id: i.id, title: i.title, price: i.price })),
      incidentalPrice: incTotal,
      perPersonTotal: perPerson,
      travelersCount,
      travelers: current.totalHajPartner && !current.totalHajPartner.includes('০ জন')
        ? `১+ (${current.totalHajPartner})`
        : '১ জন (নিবন্ধনকৃত)',
      subtotalAmount: subtotal,
      discountPercent: discPct,
      discountAmount: discAmt,
      finalTotalAmount: finalTotal,
      paidAmount: paid,
      dueAmount: due
    });
  };

  const handlePackageChange = (packageName: string) => {
    recalculateAmounts({ serviceName: packageName });
  };

  const handleRoomChange = (roomTitle: string) => {
    recalculateAmounts({ roomPreference: roomTitle });
  };

  const handleAirfareChange = (airTitle: string) => {
    recalculateAmounts({ airfareOption: airTitle });
  };

  const toggleIncidental = (incId: string) => {
    const next = selectedIncidentalIds.includes(incId)
      ? selectedIncidentalIds.filter((id) => id !== incId)
      : [...selectedIncidentalIds, incId];
    setSelectedIncidentalIds(next);
    recalculateAmounts({}, next);
  };

  const handleSameAddressToggle = (checked: boolean) => {
    setSameAsPresent(checked);
    if (checked && form) {
      setForm({
        ...form,
        permanentAddress: form.presentAddress,
        permanentPostCode: form.presentPostCode
      });
    }
  };

  const resolvePaymentMethod = (raw?: string): PaymentMethod => {
    const val = (raw || '').toLowerCase();
    if (/বিকাশ|bkash/.test(val)) return 'bkash';
    if (/নগদ|nagad/.test(val)) return 'nagad';
    if (/ব্যাংক|bank|ট্রান্সফার|transfer/.test(val)) return 'bank';
    if (/চেক|check|cheque/.test(val)) return 'check';
    return 'cash';
  };

  const findFinanceRecordForHaji = (target: InquiryItem) => {
    const normPhone = (val?: string) => (val || '').replace(/\D+/g, '').trim();
    const normName = (val?: string) => (val || '').trim().toLowerCase().replace(/\s+/g, ' ');
    return (
      hajiFinanceRecords.find((rec) => rec.inquiryId && rec.inquiryId === target.id) ||
      hajiFinanceRecords.find(
        (rec) =>
          (!rec.inquiryId || rec.inquiryId === target.id) &&
          ((target.hajiUserId && rec.hajiUserId && rec.hajiUserId === target.hajiUserId) ||
            (target.registrationRef && rec.registrationRef && rec.registrationRef === target.registrationRef))
      ) ||
      hajiFinanceRecords.find(
        (rec) =>
          (!rec.inquiryId || rec.inquiryId === target.id) &&
          normPhone(target.phone) &&
          normPhone(rec.phone) === normPhone(target.phone) &&
          normName(target.nameBn || target.name) === normName(rec.hajiName)
      )
    );
  };

  const getCompanionSummary = (companionId: string) => {
    const compInq = inquiries.find((i) => i.id === companionId);
    if (!compInq) return { gross: 0, discount: 0, finalTotal: 0, paid: 0, due: 0, isMoallim: false };
    if (isMoallimInquiry(compInq)) {
      return { gross: 0, discount: 0, finalTotal: 0, paid: 0, due: 0, isMoallim: true };
    }
    const compFin = findFinanceRecordForHaji(compInq);
    const gross = compFin
      ? Number(compFin.packagePrice || 0) ||
        (Number(compFin.finalTotalAmount || 0) + Number(compFin.discountAmount || 0)) ||
        Number(compInq.subtotalAmount || 0)
      : Number(compInq.subtotalAmount || 0) ||
        (Number(compInq.finalTotalAmount || 0) + Number(compInq.discountAmount || 0)) ||
        Number(compInq.packageBasePrice || 0);
    const discount = compFin
      ? Math.max(0, Number(compFin.discountAmount || 0))
      : Math.max(0, Number(compInq.discountAmount || 0));
    const finalTotal = Math.max(
      0,
      compFin?.finalTotalAmount !== undefined
        ? Number(compFin.finalTotalAmount)
        : Math.max(0, gross - discount)
    );
    const paid = compFin
      ? Math.max(0, Number(compFin.totalDeposited || 0))
      : Math.max(0, Number(compInq.paidAmount || 0));
    const due = Math.max(0, finalTotal - paid);
    return { gross, discount, finalTotal, paid, due, isMoallim: false };
  };

  const getCompanionPaidTotal = (companionId: string): number => {
    return getCompanionSummary(companionId).paid;
  };

  const applyDiscountToCompanionProfile = (target: InquiryItem, rawDiscount: number): { discAmt: number; finalTotal: number } | null => {
    if (isMoallimInquiry(target)) return null;
    const summary = getCompanionSummary(target.id);
    const cleanInput = Math.max(0, Math.round(Number(rawDiscount) || 0));
    const gross = summary.gross;
    const discAmt = gross > 0 ? Math.min(gross, cleanInput) : cleanInput;
    const finalTotal = Math.max(0, gross - discAmt);
    const discPct = gross > 0 ? Number(((discAmt / gross) * 100).toFixed(2)) : 0;
    const nextDue = Math.max(0, finalTotal - summary.paid);

    updateInquiry({
      ...target,
      subtotalAmount: gross > 0 ? gross : target.subtotalAmount,
      discountAmount: discAmt,
      discountPercent: discPct,
      finalTotalAmount: finalTotal,
      paidAmount: summary.paid,
      dueAmount: nextDue,
      discountNote: discAmt > 0 ? (target.discountNote || 'সঙ্গী বিশেষ ছাড়') : '',
      pricingUpdatedAt: new Date().toLocaleDateString('bn-BD')
    });

    return { discAmt, finalTotal };
  };

  const handleDiscountForCompanion = (companionId: string, rawVal: string, explicitLabel?: string) => {
    if (rawVal.trim() === '' || Number.isNaN(Number(rawVal)) || Number(rawVal) < 0) {
      showToast('অনুগ্রহ করে সঠিক বিশেষ ছাড়ের পরিমাণ লিখুন।');
      return;
    }
    const compInq = inquiries.find((i) => i.id === companionId);
    if (!compInq) {
      showToast('সঙ্গী হাজীর প্রোফাইল খুঁজে পাওয়া যায়নি।');
      return;
    }
    if (isMoallimInquiry(compInq)) {
      showToast('মোয়াল্লিন নিবন্ধনের জন্য কোনো আর্থিক ছাড় প্রযোজ্য নয়।');
      return;
    }
    const compName = explicitLabel || compInq.nameBn || compInq.name;
    const result = applyDiscountToCompanionProfile(compInq, Number(rawVal));
    if (!result) return;

    setCompanionDiscountInputs((prev) => ({ ...prev, [companionId]: '' }));
    showToast(
      result.discAmt > 0
        ? `${compName}-কে ৳${result.discAmt.toLocaleString('bn-BD')} বিশেষ ছাড় দেওয়া হয়েছে! মোট নির্ধারিত টাকা এখন ৳${result.finalTotal.toLocaleString('bn-BD')}।`
        : `${compName}-এর বিশেষ ছাড় বাতিল করা হয়েছে! মোট নির্ধারিত টাকা এখন ৳${result.finalTotal.toLocaleString('bn-BD')}।`
    );
  };

  const applyDepositToHajiProfile = (target: InquiryItem, amount: number, noteText: string) => {
    const todayDate = form.paymentDate || new Date().toISOString().split('T')[0];
    const method = resolvePaymentMethod(form.paymentMethod);
    const finRec = findFinanceRecordForHaji(target);

    if (finRec) {
      addPilgrimPayment(finRec.id, {
        amount,
        date: todayDate,
        method,
        note: noteText
      });
    } else {
      const prevPaid = Math.max(0, Number(target.paidAmount) || 0);
      const nextPaid = prevPaid + amount;
      const totalFee = Math.max(
        0,
        Number(target.finalTotalAmount ?? target.subtotalAmount ?? target.packageBasePrice) || 0
      );
      updateInquiry({
        ...target,
        paidAmount: nextPaid,
        dueAmount: Math.max(0, totalFee - nextPaid),
        paymentDate: todayDate
      });
    }
  };

  const getMergedGroupPayments = (targetForm: InquiryItem): GroupPaymentEntry[] => {
    const gpMap = new Map<string, GroupPaymentEntry>();
    const linkedList = resolveEffectiveLinkedCompanions(targetForm, inquiries);
    const inquiryRecord = inquiries.find((i) => i.id === targetForm.id);
    const sourceGroupPayments = Array.isArray(targetForm.groupPayments)
      ? targetForm.groupPayments
      : targetForm.groupPayments === undefined && Array.isArray(inquiryRecord?.groupPayments)
        ? inquiryRecord.groupPayments
        : [];
    sourceGroupPayments.forEach((gp) => {
      if (gp && gp.id && Number(gp.amount) > 0) gpMap.set(gp.id, gp);
    });
    if (targetForm.groupPayments === undefined) {
      linkedList.forEach((comp) => {
        const compInq = inquiries.find((i) => i.id === comp.id);
        const compGroupPayments = Array.isArray(compInq?.groupPayments)
          ? compInq.groupPayments
          : [];
        compGroupPayments.forEach((gp) => {
          if (gp && gp.id && Number(gp.amount) > 0 && !gpMap.has(gp.id)) {
            gpMap.set(gp.id, gp);
          }
        });
      });
    }
    return Array.from(gpMap.values()).sort((a, b) =>
      (a.date || '').localeCompare(b.date || '')
    );
  };

  const handleDepositForCompanion = (companionId: string, rawVal: string, explicitLabel?: string) => {
    const amount = Math.max(0, Math.round(Number(rawVal) || 0));
    if (amount <= 0) {
      showToast('অনুগ্রহ করে সঠিক জমার পরিমাণ লিখুন।');
      return;
    }
    const compInq = inquiries.find((i) => i.id === companionId);
    if (!compInq) {
      showToast('সঙ্গী হাজীর প্রোফাইল খুঁজে পাওয়া যায়নি।');
      return;
    }
    const compName = explicitLabel || compInq.nameBn || compInq.name;
    const parentName = form.nameBn || form.name || 'প্রধান হাজী';

    // Check Group Deposited Pool (Section 3) first, then Individual Paid Amount (Section 5)
    const currentGroupPayments = getMergedGroupPayments(form);
    const currentGroupPaid = currentGroupPayments.reduce(
      (acc, gp) => acc + Math.max(0, Number(gp.amount) || 0),
      0
    );
    const currentParentPaid = Math.max(0, Number(form.paidAmount) || 0);

    if (currentGroupPaid >= amount) {
      // 1. Add deposit to the linked companion's OWN Haji profile & finance ledger
      // Group deposited total (Section 3 `জমাকৃত টাকা (৳)`) intentionally remains unchanged
      applyDepositToHajiProfile(
        compInq,
        amount,
        `সঙ্গী হিসেবে জমা (${parentName}-এর গ্রুপ জমা হতে)`
      );

      setCompanionDepositInputs((prev) => ({ ...prev, [companionId]: '' }));
      showToast(
        `${compName}-এর প্রোফাইলে ৳${amount.toLocaleString('bn-BD')} জমা হয়েছে (গ্রুপের মোট জমা অপরিবর্তিত: ৳${currentGroupPaid.toLocaleString('bn-BD')})!`
      );
      return;
    }

    if (currentParentPaid >= amount) {
      const remainingParentPaid = Math.max(0, currentParentPaid - amount);
      const parentFinalTotal = Math.max(
        0,
        Number(form.finalTotalAmount ?? form.subtotalAmount) || 0
      );
      const nextParentDue = Math.max(0, parentFinalTotal - remainingParentPaid);

      // 1. Add deposit to the linked companion's OWN Haji profile & finance ledger
      applyDepositToHajiProfile(
        compInq,
        amount,
        `সঙ্গী হিসেবে জমা (${parentName}-এর জমা থেকে স্থানান্তর)`
      );

      // 2. Deduct the exact same amount from the parent Haji's form state AND persisted record/ledger
      const updatedParent: InquiryItem = {
        ...form,
        paidAmount: remainingParentPaid,
        dueAmount: nextParentDue
      };
      setForm(updatedParent);
      updateInquiry(updatedParent);

      setCompanionDepositInputs((prev) => ({ ...prev, [companionId]: '' }));
      showToast(
        `${compName}-এর প্রোফাইলে ৳${amount.toLocaleString('bn-BD')} যোগ হয়েছে (বর্তমান হাজীর অবশিষ্ট জমা: ৳${remainingParentPaid.toLocaleString('bn-BD')})!`
      );
      return;
    }

    showToast(
      `পর্যাপ্ত জমা নেই! বর্তমান গ্রুপ জমা: ৳${currentGroupPaid.toLocaleString('bn-BD')} ও নিজস্ব জমা: ৳${currentParentPaid.toLocaleString('bn-BD')}।`
    );
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSubmitThisForm) {
      showToast('অ্যাডমিন কর্তৃক অনুমোদিত তথ্য কর্মচারী সম্পাদনা করতে পারবেন না!');
      return;
    }
    if (!form.nameBn?.trim() && !form.name?.trim()) {
      showToast('অনুগ্রহ করে হাজীর নাম প্রদান করুন!');
      return;
    }
    if (!form.phone?.trim()) {
      showToast('অনুগ্রহ করে মোবাইল নম্বর প্রদান করুন!');
      return;
    }

    const finalName = form.nameBn?.trim() || form.name?.trim() || 'হাজী আবেদনকারী';
    const finalUserId = form.hajiUserId?.trim() || form.phone?.trim() || form.registrationRef;

    const isMoallimNow = isMoallimPackageName(form.serviceName);
    const exactSelectedGroup = (form.selectedGroup || '').trim() || undefined;
    const resolvedRegType: InquiryItem['registrationType'] = isMoallimNow
      ? (form.registrationType === 'umrah' ? 'umrah' : 'haji')
      : /ওমরা|উমরা|umra|omra/i.test(form.serviceName || '')
        ? 'umrah'
        : 'haji';

    // Process any un-submitted positive amounts typed inside companion deposit boxes on Save (skip for Moallim)
    const pendingEntries = isMoallimNow
      ? []
      : Object.entries(companionDepositInputs)
          .map(([cid, val]) => ({ cid, amount: Math.max(0, Math.round(Number(val) || 0)) }))
          .filter((entry) => entry.amount > 0);
    const pendingSumCheck = pendingEntries.reduce((sum, e) => sum + e.amount, 0);
    const basePaid = isMoallimNow ? 0 : Math.max(0, Number(form.paidAmount) || 0);
    const currentGroupPaymentsForSave = isMoallimNow ? [] : getMergedGroupPayments(form);
    const currentGroupPaidForSave = currentGroupPaymentsForSave.reduce(
      (acc, gp) => acc + Math.max(0, Number(gp.amount) || 0),
      0
    );

    const allocateFromGroupOnSave =
      !isCreateMode && !isMoallimNow && pendingSumCheck > 0 && currentGroupPaidForSave >= pendingSumCheck;

    if (
      !isCreateMode &&
      !isMoallimNow &&
      pendingSumCheck > 0 &&
      !allocateFromGroupOnSave &&
      pendingSumCheck > basePaid
    ) {
      showToast(
        `পর্যাপ্ত জমা নেই! সঙ্গীদের জন্য মোট বণ্টন (৳${pendingSumCheck.toLocaleString('bn-BD')}) — গ্রুপ জমা: ৳${currentGroupPaidForSave.toLocaleString('bn-BD')}, নিজস্ব জমা: ৳${basePaid.toLocaleString('bn-BD')}।`
      );
      return;
    }

    let pendingCompTotal = 0;
    const nextGroupPaymentsAfterSave: GroupPaymentEntry[] | undefined = form.groupPayments;
    if (!isCreateMode && !isMoallimNow && pendingEntries.length > 0) {
      let distributedTotal = 0;
      pendingEntries.forEach(({ cid, amount }) => {
        const compInq = inquiries.find((i) => i.id === cid);
        if (compInq) {
          applyDepositToHajiProfile(
            compInq,
            amount,
            allocateFromGroupOnSave
              ? `সঙ্গী হিসেবে জমা (${finalName}-এর গ্রুপ জমা হতে)`
              : `সঙ্গী হিসেবে জমা (${finalName}-এর জমা থেকে স্থানান্তর)`
          );
          distributedTotal += amount;
        }
      });

      // Group deposited total (Section 3 `জমাকৃত টাকা (৳)`) stays unchanged when allocating to companions
      if (!allocateFromGroupOnSave) {
        pendingCompTotal = distributedTotal;
      }
      setCompanionDepositInputs({});
    }

    // Apply any un-submitted companion special discount amounts typed before pressing Save
    if (!isCreateMode) {
      const pendingDiscounts = Object.entries(companionDiscountInputs)
        .filter(([, val]) => val.trim() !== '' && !Number.isNaN(Number(val)) && Number(val) >= 0);
      if (pendingDiscounts.length > 0) {
        pendingDiscounts.forEach(([cid, val]) => {
          const compInq = inquiries.find((i) => i.id === cid);
          if (compInq && !isMoallimInquiry(compInq)) {
            applyDiscountToCompanionProfile(compInq, Number(val));
          }
        });
        setCompanionDiscountInputs({});
      }
    }

    // Deduct allocated companion amounts from the current Haji's total deposited balance
    const mergedPaid = isMoallimNow ? 0 : Math.max(0, basePaid - pendingCompTotal);
    const finalFeeRef = isMoallimNow ? 0 : Math.max(0, Number(form.finalTotalAmount ?? form.subtotalAmount) || 0);
    const mergedDue = isMoallimNow ? 0 : Math.max(0, finalFeeRef - mergedPaid);

    const moallimZeroFields = isMoallimNow
      ? {
          isMoallim: true,
          packageBasePrice: 0,
          roomPrice: 0,
          airfarePrice: 0,
          incidentalItems: [] as { id: string; title: string; price: number }[],
          incidentalPrice: 0,
          perPersonTotal: 0,
          subtotalAmount: 0,
          discountPercent: 0,
          discountAmount: 0,
          finalTotalAmount: 0,
          paidAmount: 0,
          dueAmount: 0
        }
      : { isMoallim: false };

    if (isCreateMode) {
      const targetStatus = canApproveRecords ? (form.status || 'approved') : 'pending';
      addInquiry({
        ...form,
        ...moallimZeroFields,
        selectedGroup: exactSelectedGroup,
        name: finalName,
        nameBn: finalName,
        phone: form.phone.trim(),
        hajiUserId: finalUserId,
        hajiPassword: form.hajiPassword?.trim() || 'Haji12',
        registrationType: resolvedRegType,
        serviceId: 'haji-full-registration',
        status: targetStatus,
        approvedAt: targetStatus === 'approved' ? new Date().toLocaleDateString('bn-BD') : undefined
      });
    } else {
      const updatedStatus = canApproveRecords
        ? form.status
        : (form.status === 'rejected' ? 'rejected' : 'pending');
      const liveRecordBeforeSave = inquiries.find((i) => i.id === form.id);
      const preservedLinkedCompanionIds =
        liveRecordBeforeSave?.linkedCompanionIds !== undefined
          ? liveRecordBeforeSave.linkedCompanionIds
          : form.linkedCompanionIds;
      const preservedLinkedCompanions =
        liveRecordBeforeSave?.linkedCompanions !== undefined
          ? liveRecordBeforeSave.linkedCompanions
          : form.linkedCompanions;
      const mergedCard = liveRecordBeforeSave?.idCardData || form.idCardData;
      const hasPermanentIdCardPhoto =
        mergedCard?.photoSource === 'id_card' && Boolean(mergedCard?.photoUrl?.trim());
      const preservedPhotoUrl = hasPermanentIdCardPhoto
        ? mergedCard!.photoUrl!.trim()
        : photoRemovedByUserRef.current
          ? undefined
          : form.photoUrl?.trim() ||
            form.pilgrimPhoto?.trim() ||
            liveRecordBeforeSave?.photoUrl?.trim() ||
            liveRecordBeforeSave?.pilgrimPhoto?.trim() ||
            liveRecordBeforeSave?.idCardData?.photoUrl?.trim() ||
            undefined;
      updateInquiry({
        ...form,
        ...(mergedCard ? { idCardData: mergedCard } : {}),
        photoUrl: preservedPhotoUrl,
        pilgrimPhoto: preservedPhotoUrl,
        ...moallimZeroFields,
        selectedGroup: exactSelectedGroup,
        linkedCompanionIds: preservedLinkedCompanionIds,
        linkedCompanions: preservedLinkedCompanions,
        groupPayments: nextGroupPaymentsAfterSave,
        paidAmount: mergedPaid,
        dueAmount: mergedDue,
        name: finalName,
        nameBn: finalName,
        phone: form.phone.trim(),
        hajiUserId: finalUserId,
        registrationType: resolvedRegType,
        status: updatedStatus,
        approvedAt:
          updatedStatus === 'approved'
            ? form.approvedAt || new Date().toLocaleDateString('bn-BD')
            : undefined
      });
      if (nextGroupPaymentsAfterSave !== undefined) {
        syncGroupPayments(form.id, nextGroupPaymentsAfterSave);
      }
    }
    closeInquiryModal();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 animate-in fade-in duration-150 overflow-y-auto">
      <div className="bg-white rounded-3xl max-w-4xl w-full p-5 sm:p-7 shadow-2xl relative border-2 border-[#C9A24B] my-6 max-h-[92vh] overflow-y-auto">
        <button
          onClick={closeInquiryModal}
          className="absolute top-4 right-4 p-2 text-stone-400 hover:text-stone-700 rounded-full hover:bg-stone-100 transition-colors cursor-pointer"
          aria-label="Close"
        >
          <X className="w-5 h-5" />
        </button>

        {/* Modal Header Banner */}
        <div className="border-b pb-3 mb-4 pr-10">
          <h3 className="text-xl sm:text-2xl font-black text-[#0B3D2E]">
            {isCreateMode
              ? 'নতুন হাজী নিবন্ধন ও হিসাব তৈরি (Add New Haji)'
              : 'হাজীর বিস্তারিত তথ্য ও ডকুমেন্টস (Admin Edit Mode)'}
          </h3>
        </div>

        {isEmployee && (
          <div
            className={`mb-5 p-3.5 rounded-2xl border text-xs flex items-start gap-2.5 ${
              isExistingApproved
                ? 'bg-amber-50 border-amber-300 text-amber-950'
                : 'bg-blue-50 border-blue-200 text-blue-950'
            }`}
          >
            <Lock className="w-4 h-4 shrink-0 mt-0.5" />
            <div>
              {isExistingApproved ? (
                <span>
                  <strong>অ্যাডমিন অনুমোদিত তথ্য (লকড):</strong> এই হাজীর আবেদনটি অ্যাডমিন কর্তৃক অনুমোদিত হয়েছে। কর্মচারী প্যানেল থেকে আপনি তথ্যটি দেখতে পারবেন, তবে এডিট বা ডিলিট করতে পারবেন না।
                </span>
              ) : (
                <span>
                  <strong>কর্মচারী ইনপুট মোড:</strong> আপনার দাখিলকৃত তথ্য অ্যাডমিন কর্তৃক অনুমোদিত (Approve) না হওয়া পর্যন্ত পেন্ডিং অবস্থায় থাকবে এবং ততক্ষণ পর্যন্ত আপনি এটি এডিট ও ডিলিট করতে পারবেন।
                </span>
              )}
            </div>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-6">
          {/* SMART PASSPORT UPLOAD & AUTO-FILL CARD */}
          <div className="p-4 bg-gradient-to-br from-[#0B3D2E]/5 via-amber-50/60 to-emerald-50/70 rounded-2xl border-2 border-[#C9A24B]/80 space-y-2.5">
            {form.passportDocUrl && (
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() => clearFile('passport')}
                  className="text-[11px] font-bold text-rose-600 hover:underline cursor-pointer"
                >
                  পাসপোর্ট সরান ✕
                </button>
              </div>
            )}

            <div className="flex flex-col sm:flex-row sm:items-center gap-3">
              <label className="flex-1 border-2 border-dashed border-[#0B3D2E]/30 hover:border-[#0B3D2E] bg-white/90 hover:bg-white rounded-xl p-3 flex items-center justify-center gap-2.5 cursor-pointer transition-all">
                {isExtractingPassport ? (
                  <>
                    <Loader2 className="w-4 h-4 text-emerald-700 animate-spin shrink-0" />
                    <span className="text-xs font-bold text-emerald-900">
                      পাসপোর্ট স্ক্যান করে তথ্য পূরণ করা হচ্ছে...
                    </span>
                  </>
                ) : (
                  <>
                    <Upload className="w-4 h-4 text-[#C9A24B] shrink-0" />
                    <span className="text-xs font-bold text-[#0B3D2E]">
                      {form.passportDocUrl
                        ? 'নতুন পাসপোর্ট কপি / আরেকটি পাতা আপলোড করুন'
                        : 'এখানে পাসপোর্ট ছবি / PDF আপলোড করুন'}
                    </span>
                  </>
                )}
                <input
                  type="file"
                  accept="image/*,.pdf"
                  disabled={isExtractingPassport}
                  onChange={(e) => handleFileUpload(e, 'passport')}
                  className="hidden"
                />
              </label>
              {form.passportDocUrl && (
                <div className="flex items-center gap-2 bg-white px-2.5 py-1.5 rounded-xl border border-emerald-200 shrink-0">
                  {form.passportDocUrl.startsWith('data:application/pdf') ? (
                    <span className="text-[10px] font-bold px-2 py-1 rounded bg-purple-100 text-purple-800">PDF</span>
                  ) : (
                    <img
                      src={form.passportDocUrl}
                      alt="পাসপোর্ট"
                      className="w-11 h-8 object-cover rounded border border-emerald-300"
                    />
                  )}
                  <a
                    href={form.passportDocUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="text-[11px] font-bold text-blue-600 underline"
                  >
                    দেখুন
                  </a>
                </div>
              )}
            </div>

            {passportOcrStatus && (
              <div
                className={`p-2.5 rounded-xl border text-xs space-y-1 ${
                  passportOcrStatus.type === 'success'
                    ? 'bg-emerald-50 border-emerald-300 text-emerald-950'
                    : passportOcrStatus.type === 'warning'
                    ? 'bg-amber-50 border-amber-300 text-amber-950'
                    : 'bg-rose-50 border-rose-300 text-rose-900'
                }`}
              >
                <p className="font-bold flex items-center gap-1.5">
                  {passportOcrStatus.type === 'success' ? (
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                  ) : (
                    <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                  )}
                  <span>{passportOcrStatus.message}</span>
                </p>
                {passportOcrStatus.filledLabels && passportOcrStatus.filledLabels.length > 0 && (
                  <div className="flex flex-wrap gap-1 pt-0.5">
                    {passportOcrStatus.filledLabels.map((lbl) => (
                      <span
                        key={lbl}
                        className="text-[10px] font-semibold bg-white text-emerald-900 border border-emerald-200 px-2 py-0.5 rounded-md"
                      >
                        ✓ {lbl}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* ======================================================== */}
          {/* SECTION 1: ব্যক্তিগত তথ্য (Personal Information)          */}
          {/* ======================================================== */}
          <div className="p-4 bg-stone-50 rounded-2xl border border-stone-200 space-y-3">
            <h4 className="text-xs font-bold text-[#0B3D2E] uppercase tracking-wider flex items-center gap-1.5 pb-2 border-b border-stone-200">
              <User className="w-4 h-4 text-emerald-700" />
              ১. ব্যক্তিগত তথ্য (Personal Information)
            </h4>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-stone-700 mb-1">
                  যাত্রী / আবেদনকারীর পূর্ণ নাম (বাংলা) *
                </label>
                <input
                  type="text"
                  required
                  placeholder="যেমন: আলহাজ্ব মো: রফিকুল ইসলাম"
                  value={form.nameBn || form.name}
                  onChange={(e) => setForm({ ...form, nameBn: e.target.value, name: e.target.value })}
                  className="w-full px-3 py-2 text-xs rounded-xl border border-stone-300 bg-white focus:outline-none focus:ring-2 focus:ring-[#C9A24B]"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-stone-700 mb-1">
                  নাম (ইংরেজি / Passport Name)
                </label>
                <input
                  type="text"
                  placeholder="e.g. ALHAJ MD. RAFIQUL ISLAM"
                  value={form.nameEn || ''}
                  onChange={(e) => setForm({ ...form, nameEn: e.target.value })}
                  className="w-full px-3 py-2 text-xs rounded-xl border border-stone-300 bg-white font-mono focus:outline-none focus:ring-2 focus:ring-[#C9A24B]"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-stone-700 mb-1">
                  পিতার নাম (ইংরেজি)
                </label>
                <input
                  type="text"
                  placeholder="Father Name (English)"
                  value={form.fatherNameEn || ''}
                  onChange={(e) => setForm({ ...form, fatherNameEn: e.target.value })}
                  className="w-full px-3 py-2 text-xs rounded-xl border border-stone-300 bg-white font-mono focus:outline-none focus:ring-2 focus:ring-[#C9A24B]"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-stone-700 mb-1">
                  মাতার নাম (ইংরেজি)
                </label>
                <input
                  type="text"
                  placeholder="Mother Name (English)"
                  value={form.motherNameEn || ''}
                  onChange={(e) => setForm({ ...form, motherNameEn: e.target.value })}
                  className="w-full px-3 py-2 text-xs rounded-xl border border-stone-300 bg-white font-mono focus:outline-none focus:ring-2 focus:ring-[#C9A24B]"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-stone-700 mb-1">
                  মোবাইল নম্বর *
                </label>
                <input
                  type="text"
                  required
                  placeholder="01712-XXXXXX"
                  value={form.phone}
                  onChange={(e) => setForm({ ...form, phone: e.target.value })}
                  className="w-full px-3 py-2 text-xs rounded-xl border border-stone-300 bg-white font-mono font-bold focus:outline-none focus:ring-2 focus:ring-[#C9A24B]"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-stone-700 mb-1">
                  অভিভাবকের নাম (Guardian's Name)
                </label>
                <input
                  type="text"
                  placeholder="যেমন: MD TOZIMMAL HOSSAIN"
                  value={form.guardianName || ''}
                  onChange={(e) => setForm({ ...form, guardianName: e.target.value.toUpperCase() })}
                  className="w-full px-3 py-2 text-xs rounded-xl border border-stone-300 bg-white font-mono uppercase focus:outline-none focus:ring-2 focus:ring-[#C9A24B]"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-stone-700 mb-1">
                  সম্পর্ক (Relationship)
                </label>
                <input
                  type="text"
                  placeholder="যেমন: SON / WIFE / HUSBAND"
                  value={form.guardianRelation || ''}
                  onChange={(e) => setForm({ ...form, guardianRelation: e.target.value.toUpperCase() })}
                  className="w-full px-3 py-2 text-xs rounded-xl border border-stone-300 bg-white font-mono uppercase focus:outline-none focus:ring-2 focus:ring-[#C9A24B]"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-stone-700 mb-1">
                  অভিভাবক / জরুরি যোগাযোগের মোবাইল নং
                </label>
                <input
                  type="text"
                  placeholder="০১৭০০-০০০০০০"
                  value={form.guardianPhone || ''}
                  onChange={(e) => setForm({ ...form, guardianPhone: e.target.value })}
                  className="w-full px-3 py-2 text-xs rounded-xl border border-stone-300 bg-white font-mono focus:outline-none focus:ring-2 focus:ring-[#C9A24B]"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-stone-700 mb-1">
                  জাতীয় পরিচয়পত্র নম্বর (NID)
                </label>
                <input
                  type="text"
                  placeholder="NID নম্বর"
                  value={form.nidNo || ''}
                  onChange={(e) => setForm({ ...form, nidNo: e.target.value })}
                  className="w-full px-3 py-2 text-xs rounded-xl border border-stone-300 bg-white font-mono font-bold focus:outline-none focus:ring-2 focus:ring-[#C9A24B]"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-stone-700 mb-1">
                  পাসপোর্ট নম্বর
                </label>
                <input
                  type="text"
                  placeholder="পাসপোর্ট নম্বর"
                  value={form.passportNo || ''}
                  onChange={(e) => setForm({ ...form, passportNo: e.target.value })}
                  className="w-full px-3 py-2 text-xs rounded-xl border border-stone-300 bg-white font-mono font-bold focus:outline-none focus:ring-2 focus:ring-[#C9A24B]"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-stone-700 mb-1">
                  জন্ম তারিখ (DOB)
                </label>
                <input
                  type="date"
                  value={form.dateOfBirth || ''}
                  onChange={(e) => setForm({ ...form, dateOfBirth: e.target.value })}
                  className="w-full px-3 py-2 text-xs rounded-xl border border-stone-300 bg-white font-mono focus:outline-none focus:ring-2 focus:ring-[#C9A24B]"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-stone-700 mb-1">
                  ইমেইল ঠিকানা (Email)
                </label>
                <input
                  type="email"
                  placeholder="example@gmail.com"
                  value={form.email || ''}
                  onChange={(e) => setForm({ ...form, email: e.target.value })}
                  className="w-full px-3 py-2 text-xs rounded-xl border border-stone-300 bg-white font-mono focus:outline-none focus:ring-2 focus:ring-[#C9A24B]"
                />
              </div>
            </div>
          </div>

          {/* ======================================================== */}
          {/* SECTION 2: ঠিকানা বিবরণী (Address Information)           */}
          {/* ======================================================== */}
          <div className="p-4 bg-stone-50 rounded-2xl border border-stone-200 space-y-3">
            <div className="flex items-center justify-between pb-2 border-b border-stone-200">
              <h4 className="text-xs font-bold text-[#0B3D2E] uppercase tracking-wider flex items-center gap-1.5">
                <Home className="w-4 h-4 text-emerald-700" />
                ২. ঠিকানা বিবরণী (Address Information)
              </h4>
              <label className="flex items-center gap-1.5 text-xs font-bold text-stone-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={sameAsPresent}
                  onChange={(e) => handleSameAddressToggle(e.target.checked)}
                  className="rounded text-emerald-600 focus:ring-emerald-500"
                />
                <span>স্থায়ী ঠিকানা বর্তমান ঠিকানার অনুরূপ</span>
              </label>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-stone-700 mb-1">
                  বর্তমান ঠিকানা
                </label>
                <textarea
                  rows={2}
                  placeholder="গ্রাম / এলাকা, ডাকঘর, থানা ও জেলা"
                  value={form.presentAddress || ''}
                  onChange={(e) => {
                    const val = e.target.value;
                    setForm({
                      ...form,
                      presentAddress: val,
                      permanentAddress: sameAsPresent ? val : form.permanentAddress
                    });
                  }}
                  className="w-full px-3 py-1.5 text-xs rounded-xl border border-stone-300 bg-white focus:outline-none focus:ring-2 focus:ring-[#C9A24B]"
                />
                <div className="mt-1 flex items-center gap-2">
                  <span className="text-[11px] text-stone-500 font-medium">পোস্ট কোড:</span>
                  <input
                    type="text"
                    placeholder="৫৮০০"
                    value={form.presentPostCode || ''}
                    onChange={(e) => {
                      const val = e.target.value;
                      setForm({
                        ...form,
                        presentPostCode: val,
                        permanentPostCode: sameAsPresent ? val : form.permanentPostCode
                      });
                    }}
                    className="w-24 px-2 py-0.5 text-xs font-mono rounded border border-stone-300 bg-white"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-stone-700 mb-1">
                  স্থায়ী ঠিকানা
                </label>
                <textarea
                  rows={2}
                  disabled={sameAsPresent}
                  placeholder="স্থায়ী ঠিকানা লিখুন"
                  value={sameAsPresent ? form.presentAddress : (form.permanentAddress || '')}
                  onChange={(e) => setForm({ ...form, permanentAddress: e.target.value })}
                  className="w-full px-3 py-1.5 text-xs rounded-xl border border-stone-300 bg-white disabled:bg-stone-100 disabled:text-stone-500 focus:outline-none focus:ring-2 focus:ring-[#C9A24B]"
                />
                <div className="mt-1 flex items-center gap-2">
                  <span className="text-[11px] text-stone-500 font-medium">পোস্ট কোড:</span>
                  <input
                    type="text"
                    disabled={sameAsPresent}
                    placeholder="৫৮০০"
                    value={sameAsPresent ? form.presentPostCode : (form.permanentPostCode || '')}
                    onChange={(e) => setForm({ ...form, permanentPostCode: e.target.value })}
                    className="w-24 px-2 py-0.5 text-xs font-mono rounded border border-stone-300 bg-white disabled:bg-stone-100 disabled:text-stone-500"
                  />
                </div>
              </div>
            </div>
          </div>

          {/* ======================================================== */}
          {/* SECTION 3: কাফেলা গ্রুপ ও সহযাত্রী তথ্য                   */}
          {/* ======================================================== */}
          <div className="p-4 bg-emerald-50/50 rounded-2xl border border-emerald-200 space-y-3">
            <h4 className="text-xs font-bold text-[#0B3D2E] uppercase tracking-wider flex items-center gap-1.5 pb-2 border-b border-emerald-200">
              <Users className="w-4 h-4 text-emerald-700" />
              ৩. কাফেলা গ্রুপ ও সহযাত্রী তথ্য (Kafela & Companions)
            </h4>

            <div>
              <label className="block text-xs font-bold text-stone-700 mb-1 flex items-center justify-between">
                <span>কাফেলা গ্রুপ নির্বাচন *</span>
                <span className="text-[10px] text-emerald-800 font-semibold">(সর্বোচ্চ ৫০ জন প্রতি গ্রুপ)</span>
              </label>
              <select
                value={form.selectedGroup || ''}
                onChange={(e) => setForm({ ...form, selectedGroup: e.target.value })}
                className="w-full px-3 py-2 text-xs rounded-xl border border-stone-300 bg-white font-bold text-stone-800 focus:outline-none focus:ring-2 focus:ring-[#C9A24B]"
              >
                <option value="">গ্রুপ নির্ধারণ করা নেই</option>
                {form.selectedGroup &&
                  !groupsOccupancy.some((g) => g.group.name === form.selectedGroup) && (
                    <option value={form.selectedGroup}>{form.selectedGroup}</option>
                  )}
                {groupsOccupancy.map((g) => (
                  <option key={g.group.id} value={g.group.name}>
                    {g.group.name} — {g.currentCount}/{g.maxCapacity} জন {g.isFull ? '(পূর্ণ)' : `(${g.seatsLeft}টি আসন খালি)`}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold text-stone-700 mb-1">
                সহযাত্রীদের নাম ও পরিচিতি (আবেদনের তথ্য)
              </label>
              <textarea
                rows={2}
                placeholder="যেমন: সহধর্মিণী: মোসাঃ রাবেয়া বেগম (পাসপোর্ট: B12345678), ভাই: মো: আব্দুল্লাহ..."
                value={form.partnerDetails || ''}
                onChange={(e) => setForm({ ...form, partnerDetails: e.target.value })}
                className="w-full px-3 py-1.5 text-xs rounded-xl border border-stone-300 bg-white focus:outline-none focus:ring-2 focus:ring-[#C9A24B]"
              />
            </div>

            {/* Linked Haji Companions (for existing records) */}
            {!isCreateMode && (
              <div className="p-3 bg-white rounded-xl border border-emerald-300 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2 pb-1.5 border-b border-stone-100">
                  <span className="text-xs font-bold text-[#0B3D2E] flex items-center gap-1.5">
                    <LinkIcon className="w-3.5 h-3.5 text-emerald-700" />
                    কাফেলা নিবন্ধিত যুক্ত সঙ্গী হাজীদের তালিকা (Linked Companions)
                  </span>
                  <div className="flex items-center gap-1.5">
                    {(() => {
                      const compSum = effectiveLinkedCompanions.reduce(
                        (acc, c) => acc + getCompanionPaidTotal(c.id),
                        0
                      );
                      return compSum > 0 ? (
                        <span className="text-[10px] font-bold font-mono text-amber-900 bg-amber-50 px-2 py-0.5 rounded-full border border-amber-300">
                          সঙ্গীদের মোট জমা: ৳{compSum.toLocaleString('bn-BD')}
                        </span>
                      ) : null;
                    })()}
                    <span className="text-[10px] font-bold text-emerald-800 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-300">
                      {effectiveLinkedCompanions.length} জন সঙ্গী যুক্ত
                    </span>
                  </div>
                </div>

                {effectiveLinkedCompanions.length > 0 ? (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {effectiveLinkedCompanions.map((comp) => {
                      const compSummary = getCompanionSummary(comp.id);
                      const draftVal = companionDepositInputs[comp.id] || '';
                      const draftDiscountVal = companionDiscountInputs[comp.id] ?? '';
                      return (
                        <div
                          key={comp.id}
                          className="p-2.5 bg-emerald-50/60 rounded-xl border border-emerald-200 flex items-start justify-between gap-2 text-xs"
                        >
                          <div className="min-w-0 flex-1">
                            <div className="font-bold text-[#0B3D2E] truncate">{comp.name}</div>
                            <div className="text-[10.5px] text-stone-600 font-mono truncate">
                              আইডি: <strong>{comp.hajiUserId}</strong>
                            </div>
                            {compSummary.isMoallim ? (
                              <div className="text-[10.5px] font-bold text-amber-800 mt-0.5">
                                মোয়াল্লিন (লেজার মুক্ত)
                              </div>
                            ) : (
                              <>
                                <div className="text-[10.5px] font-mono font-bold text-[#0B3D2E] mt-0.5">
                                  মোট: ৳{compSummary.finalTotal.toLocaleString('bn-BD')}
                                </div>
                                <div className="flex flex-wrap items-center gap-1.5 mt-0.5">
                                  <span className="text-[10.5px] font-mono font-bold text-emerald-800">
                                    জমা: ৳{compSummary.paid.toLocaleString('bn-BD')}
                                  </span>
                                  {compSummary.discount > 0 && (
                                    <span className="text-[10px] font-mono font-bold text-amber-900 bg-amber-100 border border-amber-300 px-1.5 py-0.5 rounded leading-none">
                                      ছাড়: -৳{compSummary.discount.toLocaleString('bn-BD')}
                                    </span>
                                  )}
                                </div>
                              </>
                            )}
                          </div>

                          {/* Per-companion deposit & special discount inputs */}
                          {!isSubAdmin && (
                            <div className="flex flex-col items-end gap-1.5 shrink-0">
                              <div className="flex items-center gap-1">
                                <div className="relative">
                                  <span className="absolute left-2 top-1/2 -translate-y-1/2 text-[10.5px] font-bold text-emerald-800 pointer-events-none">
                                    ৳
                                  </span>
                                  <input
                                    type="number"
                                    min="0"
                                    step="any"
                                    placeholder="টাকা জমা"
                                    value={draftVal}
                                    onChange={(e) =>
                                      setCompanionDepositInputs((prev) => ({
                                        ...prev,
                                        [comp.id]: e.target.value
                                      }))
                                    }
                                    onKeyDown={(e) => {
                                      if (e.key === 'Enter' && Number(draftVal) > 0) {
                                        e.preventDefault();
                                        handleDepositForCompanion(comp.id, draftVal, comp.name);
                                      }
                                    }}
                                    className="w-[92px] sm:w-[104px] pl-5 pr-1.5 py-[4px] text-[11px] font-mono font-bold rounded-lg border border-emerald-300 bg-white text-stone-900 focus:outline-none focus:ring-2 focus:ring-[#C9A24B]"
                                  />
                                </div>
                                <button
                                  type="button"
                                  disabled={!draftVal || Number(draftVal) <= 0}
                                  onClick={() =>
                                    handleDepositForCompanion(comp.id, draftVal, comp.name)
                                  }
                                  className="px-[8px] py-[4px] text-[10.5px] font-bold rounded-lg bg-emerald-700 hover:bg-emerald-800 disabled:bg-stone-300 text-white transition-colors cursor-pointer whitespace-nowrap"
                                  title="বর্তমান হাজীর জমা থেকে বিয়োগ করে এই সঙ্গীর প্রোফাইলে যোগ করুন"
                                >
                                  জমা
                                </button>
                                <button
                                  type="button"
                                  onClick={() => unlinkHajiCompanion(form.id, comp.id)}
                                  className="p-1 hover:bg-rose-100 text-rose-600 rounded transition-colors cursor-pointer"
                                  title="সঙ্গী বাদ দিন"
                                >
                                  <X className="w-3.5 h-3.5" />
                                </button>
                              </div>

                              {!compSummary.isMoallim && (
                                <div className="flex items-center gap-1 pr-[26px]">
                                  <div className="relative">
                                    <span className="absolute left-2 top-1/2 -translate-y-1/2 text-[10.5px] font-bold text-amber-800 pointer-events-none">
                                      ৳
                                    </span>
                                    <input
                                      type="number"
                                      min="0"
                                      step="1"
                                      placeholder="বিশেষ ছাড়"
                                      value={draftDiscountVal}
                                      onChange={(e) =>
                                        setCompanionDiscountInputs((prev) => ({
                                          ...prev,
                                          [comp.id]: e.target.value
                                        }))
                                      }
                                      onKeyDown={(e) => {
                                        if (e.key === 'Enter' && draftDiscountVal.trim() !== '') {
                                          e.preventDefault();
                                          handleDiscountForCompanion(comp.id, draftDiscountVal, comp.name);
                                        }
                                      }}
                                      className="w-[92px] sm:w-[104px] pl-5 pr-1.5 py-[4px] text-[11px] font-mono font-bold rounded-lg border border-amber-300 bg-amber-50/70 text-stone-900 placeholder:text-amber-700/80 focus:outline-none focus:ring-2 focus:ring-[#C9A24B]"
                                    />
                                  </div>
                                  <button
                                    type="button"
                                    disabled={draftDiscountVal.trim() === '' || Number(draftDiscountVal) < 0}
                                    onClick={() =>
                                      handleDiscountForCompanion(comp.id, draftDiscountVal, comp.name)
                                    }
                                    className="px-[8px] py-[4px] text-[10.5px] font-bold rounded-lg bg-amber-600 hover:bg-amber-700 disabled:bg-stone-300 text-white transition-colors cursor-pointer whitespace-nowrap"
                                    title="এই সঙ্গীর মোট ধার্যকৃত টাকা থেকে বিশেষ ছাড় বাদ দিন"
                                  >
                                    ছাড়
                                  </button>
                                </div>
                              )}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <p className="text-[11px] text-stone-500 italic">বর্তমানে কোনো সঙ্গী হাজীর আইডি লিংক করা নেই।</p>
                )}

                {!isSubAdmin && (
                  <div className="flex flex-wrap sm:flex-nowrap items-center gap-2 pt-1.5 border-t border-stone-100">
                    <select
                      value={modalCompanionSelect}
                      onChange={(e) => setModalCompanionSelect(e.target.value)}
                      className="flex-1 min-w-[180px] px-2.5 py-1.5 text-xs rounded-xl border border-stone-300 bg-white font-medium"
                    >
                      <option value="">-- সঙ্গী হিসেবে যোগ করতে হাজী নির্বাচন করুন --</option>
                      {inquiries
                        .filter(
                          (other) =>
                            (other.registrationType === 'haji' || other.registrationType === 'umrah' || other.serviceId === 'haji-full-registration') &&
                            other.id !== form.id &&
                            !effectiveLinkedCompanionIds.has(other.id)
                        )
                        .map((other) => (
                          <option key={other.id} value={other.id}>
                            [{other.hajiUserId || other.registrationRef || other.id}] {other.nameBn || other.name} ({other.phone})
                          </option>
                        ))}
                    </select>
                    <button
                      type="button"
                      disabled={!modalCompanionSelect}
                      onClick={() => {
                        if (modalCompanionSelect) {
                          linkHajiCompanion(form.id, modalCompanionSelect);
                          setModalCompanionSelect('');
                        }
                      }}
                      className="px-3 py-1.5 bg-emerald-700 hover:bg-emerald-800 disabled:bg-stone-300 text-white font-bold rounded-xl text-xs transition-colors shrink-0 cursor-pointer"
                    >
                      + যোগ করুন
                    </button>
                  </div>
                )}
              </div>
            )}

            {/* 3-Box Group-Wise Summary (completely decoupled from Section 5 individual payment) */}
            {!isMoallimForm && (() => {
              const ownAssignedTotal = Math.max(
                0,
                Number(
                  form.finalTotalAmount !== undefined
                    ? form.finalTotalAmount
                    : form.subtotalAmount || 0
                )
              );
              const linkedList = effectiveLinkedCompanions;
              const linkedAssignedTotal = linkedList.reduce(
                (acc, comp) => acc + getCompanionSummary(comp.id).finalTotal,
                0
              );
              const combinedAssignedTotal = ownAssignedTotal + linkedAssignedTotal;

              // Collect group-wise payment history across form & any linked companion records
              const groupPaymentsList = getMergedGroupPayments(form);
              const groupPaidTotal = groupPaymentsList.reduce(
                (acc, gp) => acc + Math.max(0, Number(gp.amount) || 0),
                0
              );
              const groupDueTotal = Math.max(0, combinedAssignedTotal - groupPaidTotal);
              const latestGroupEntry =
                groupPaymentsList.length > 0
                  ? groupPaymentsList[groupPaymentsList.length - 1]
                  : undefined;

              const formatBnDate = (isoDate?: string) => {
                if (!isoDate) return '';
                if (!/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) return isoDate;
                return new Date(`${isoDate}T00:00:00`).toLocaleDateString('bn-BD', {
                  day: '2-digit',
                  month: 'long',
                  year: 'numeric'
                });
              };

              const activeSingleDate =
                groupPaymentsList.length === 1
                  ? groupPaymentsList[0].date || groupInitialDate
                  : groupInitialDate;

              const handleSingleGroupAmountChange = (raw: string) => {
                const amt = Math.max(0, Math.round(Number(raw) || 0));
                const nextEntries: GroupPaymentEntry[] =
                  amt > 0
                    ? [
                        {
                          id: groupPaymentsList[0]?.id || `gp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
                          amount: amt,
                          date: activeSingleDate || new Date().toISOString().split('T')[0],
                          addedAt: groupPaymentsList[0]?.addedAt || new Date().toISOString()
                        }
                      ]
                    : [];
                setForm({ ...form, groupPayments: nextEntries });
              };

              const handleSingleGroupDateChange = (nextDate: string) => {
                setGroupInitialDate(nextDate);
                if (groupPaymentsList.length === 1) {
                  const updated: GroupPaymentEntry[] = [
                    { ...groupPaymentsList[0], date: nextDate }
                  ];
                  setForm({ ...form, groupPayments: updated });
                }
              };

              const handleAddGroupInstallment = () => {
                const amt = Math.max(0, Math.round(Number(newGroupPaymentAmount) || 0));
                if (amt <= 0) {
                  showToast('অনুগ্রহ করে সঠিক নতুন জমার পরিমাণ লিখুন।');
                  return;
                }
                const entryDate = newGroupPaymentDate || new Date().toISOString().split('T')[0];
                const newEntry: GroupPaymentEntry = {
                  id: `gp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
                  amount: amt,
                  date: entryDate,
                  addedAt: new Date().toISOString()
                };
                const nextList = [...groupPaymentsList, newEntry].sort((a, b) =>
                  (a.date || '').localeCompare(b.date || '')
                );
                setForm({ ...form, groupPayments: nextList });
                if (!isCreateMode) {
                  syncGroupPayments(form.id, nextList);
                }
                setNewGroupPaymentAmount('');
                setNewGroupPaymentDate(new Date().toISOString().split('T')[0]);
                setShowNewGroupPaymentRow(false);
                showToast(
                  `গ্রুপ জমার নতুন কিস্তি ৳${amt.toLocaleString('bn-BD')} সংরক্ষিত হয়েছে ও সকল লিংকড হাজীতে সিঙ্ক করা হয়েছে।`
                );
              };

              const handleDeleteGroupInstallment = (entryId: string) => {
                const nextList = groupPaymentsList.filter((gp) => gp.id !== entryId);
                setForm({ ...form, groupPayments: nextList });
                if (!isCreateMode) {
                  syncGroupPayments(form.id, nextList);
                }
                showToast('গ্রুপ জমার কিস্তি মুছে ফেলা হয়েছে।');
              };

              return (
                <div className="space-y-2.5 pt-1">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    {/* 1. Combined Assigned Total (Registered Haji + Linked Partners) */}
                    <div className="p-3 bg-white rounded-xl border border-emerald-300 shadow-sm flex flex-col justify-between">
                      <span className="text-[11px] font-bold text-[#0B3D2E] flex items-center gap-1.5 mb-1">
                        <Receipt className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                        <span>মোট ধার্যকৃত টাকা {linkedList.length > 0 ? '(সঙ্গীসহ)' : ''}</span>
                      </span>
                      <div className="text-base font-mono font-black text-[#0B3D2E] leading-tight">
                        ৳ {combinedAssignedTotal.toLocaleString('bn-BD')}
                      </div>
                      <span className="text-[10px] font-mono text-stone-600 mt-1 leading-tight">
                        {linkedList.length > 0
                          ? `নিজ: ৳${ownAssignedTotal.toLocaleString('bn-BD')} + ${linkedList.length} জন সঙ্গী: ৳${linkedAssignedTotal.toLocaleString('bn-BD')}`
                          : 'একক হাজীর ধার্যকৃত মোট মূল্য'}
                      </span>
                    </div>

                    {/* 2. Group Deposited Amount (decoupled from Section 5 individual deposit) */}
                    <div className="p-3 bg-white rounded-xl border border-emerald-300 shadow-sm flex flex-col justify-between">
                      <label className="text-[11px] font-bold text-[#0B3D2E] flex items-center justify-between gap-1 mb-1">
                        <span className="flex items-center gap-1.5">
                          <Wallet className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                          <span>জমাকৃত টাকা (৳)</span>
                        </span>
                        {groupPaymentsList.length > 1 && (
                          <span className="text-[9.5px] font-bold text-emerald-800 bg-emerald-50 border border-emerald-200 px-1.5 py-0.5 rounded-full">
                            {groupPaymentsList.length} কিস্তি
                          </span>
                        )}
                      </label>

                      {groupPaymentsList.length <= 1 ? (
                        <div className="relative">
                          <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-xs font-bold text-emerald-800 pointer-events-none">
                            ৳
                          </span>
                          <input
                            type="number"
                            min="0"
                            disabled={isSubAdmin}
                            value={groupPaymentsList[0]?.amount ?? ''}
                            onChange={(e) => handleSingleGroupAmountChange(e.target.value)}
                            placeholder="গ্রুপ জমার পরিমাণ লিখুন"
                            className="w-full pl-6 pr-2.5 py-1.5 text-sm font-mono font-black rounded-lg border border-emerald-300 bg-emerald-50/50 text-emerald-900 disabled:bg-stone-100 focus:outline-none focus:ring-2 focus:ring-[#C9A24B]"
                          />
                        </div>
                      ) : (
                        <div className="py-1 px-2.5 rounded-lg border border-emerald-200 bg-emerald-50/70 text-sm font-mono font-black text-emerald-900">
                          ৳ {groupPaidTotal.toLocaleString('bn-BD')}
                        </div>
                      )}

                      <span
                        className={`text-[10.5px] font-mono font-bold mt-1 leading-tight ${
                          groupDueTotal === 0 && combinedAssignedTotal > 0
                            ? 'text-emerald-700'
                            : 'text-rose-700'
                        }`}
                      >
                        {groupDueTotal === 0 && combinedAssignedTotal > 0
                          ? 'বাকি টাকা: ৳০ (পরিশোধিত)'
                          : `বাকি টাকা: ৳${groupDueTotal.toLocaleString('bn-BD')}`}
                      </span>
                    </div>

                    {/* 3. Group Deposit Date */}
                    <div className="p-3 bg-white rounded-xl border border-emerald-300 shadow-sm flex flex-col justify-between">
                      <label className="text-[11px] font-bold text-[#0B3D2E] flex items-center gap-1.5 mb-1">
                        <Calendar className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                        <span>টাকা জমার তারিখ</span>
                      </label>
                      {groupPaymentsList.length <= 1 ? (
                        <input
                          type="date"
                          disabled={isSubAdmin}
                          value={activeSingleDate}
                          onChange={(e) => handleSingleGroupDateChange(e.target.value)}
                          className="w-full px-2.5 py-1.5 text-xs font-mono font-bold rounded-lg border border-emerald-300 bg-emerald-50/50 text-[#0B3D2E] disabled:bg-stone-100 focus:outline-none focus:ring-2 focus:ring-[#C9A24B]"
                        />
                      ) : (
                        <div className="py-1.5 px-2.5 rounded-lg border border-emerald-200 bg-emerald-50/70 text-xs font-mono font-bold text-[#0B3D2E]">
                          {latestGroupEntry?.date || '—'}
                        </div>
                      )}
                      <span className="text-[10px] font-semibold text-emerald-800 mt-1 leading-tight truncate">
                        {latestGroupEntry?.date
                          ? `${groupPaymentsList.length > 1 ? 'সর্বশেষ জমা: ' : 'তারিখ: '}${formatBnDate(latestGroupEntry.date)}`
                          : activeSingleDate
                            ? `তারিখ: ${formatBnDate(activeSingleDate)}`
                            : 'কোনো তারিখ নির্ধারিত নেই'}
                      </span>
                    </div>
                  </div>

                  {/* '+' Icon Button right below Box 3 to add new deposit from remaining due */}
                  {!isSubAdmin && (
                    <div className="flex items-center justify-end">
                      <button
                        type="button"
                        onClick={() => setShowNewGroupPaymentRow((prev) => !prev)}
                        className="inline-flex items-center justify-center w-7 h-7 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white shadow-sm transition-colors cursor-pointer"
                        title="বাকি টাকা থেকে নতুন জমা ও তারিখ যোগ করুন"
                        aria-label="নতুন গ্রুপ জমা যোগ করুন"
                      >
                        <Plus
                          className={`w-4 h-4 transition-transform ${showNewGroupPaymentRow ? 'rotate-45' : ''}`}
                        />
                      </button>
                    </div>
                  )}

                  {/* Inline New Installment Form (opened by '+' icon) */}
                  {showNewGroupPaymentRow && !isSubAdmin && (
                    <div className="p-3 bg-white rounded-xl border-2 border-[#C9A24B] shadow-sm space-y-2">
                      <div className="flex items-center justify-between text-[11px] font-bold text-[#0B3D2E]">
                        <span>নতুন গ্রুপ জমা (বাকি টাকা থেকে)</span>
                        <span className="font-mono text-rose-700">
                          বাকি: ৳{groupDueTotal.toLocaleString('bn-BD')}
                        </span>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 items-end">
                        <div>
                          <label className="block text-[10.5px] font-bold text-stone-700 mb-1">
                            জমাকৃত টাকা (৳)
                          </label>
                          <div className="relative">
                            <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-xs font-bold text-emerald-800 pointer-events-none">
                              ৳
                            </span>
                            <input
                              type="number"
                              min="1"
                              placeholder={groupDueTotal > 0 ? `বাকি ${groupDueTotal}` : 'পরিমাণ লিখুন'}
                              value={newGroupPaymentAmount}
                              onChange={(e) => setNewGroupPaymentAmount(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') {
                                  e.preventDefault();
                                  handleAddGroupInstallment();
                                }
                              }}
                              className="w-full pl-6 pr-2.5 py-1.5 text-xs font-mono font-bold rounded-lg border border-emerald-300 bg-emerald-50/40 text-stone-900 focus:outline-none focus:ring-2 focus:ring-[#C9A24B]"
                            />
                          </div>
                        </div>
                        <div>
                          <label className="block text-[10.5px] font-bold text-stone-700 mb-1">
                            টাকা জমার তারিখ
                          </label>
                          <input
                            type="date"
                            value={newGroupPaymentDate}
                            onChange={(e) => setNewGroupPaymentDate(e.target.value)}
                            className="w-full px-2.5 py-1.5 text-xs font-mono font-bold rounded-lg border border-emerald-300 bg-emerald-50/40 text-stone-900 focus:outline-none focus:ring-2 focus:ring-[#C9A24B]"
                          />
                        </div>
                        <button
                          type="button"
                          onClick={handleAddGroupInstallment}
                          className="w-full px-3 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold transition-colors cursor-pointer"
                        >
                          ✓ জমা যোগ করুন
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Group Payment History (synced & visible on ALL linked hajis) */}
                  {groupPaymentsList.length > 0 && (
                    <div className="p-2.5 bg-white/90 rounded-xl border border-emerald-200 space-y-1.5">
                      <div className="flex items-center justify-between text-[10.5px] font-bold text-[#0B3D2E] pb-1 border-b border-emerald-100">
                        <span>গ্রুপ টাকা জমার ইতিহাস ({groupPaymentsList.length}টি)</span>
                        <span className="text-emerald-700 font-medium">
                          সকল লিংকড হাজীতে দৃশ্যমান
                        </span>
                      </div>
                      <div className="space-y-1 max-h-36 overflow-y-auto pr-0.5">
                        {groupPaymentsList.map((gp, idx) => (
                          <div
                            key={gp.id}
                            className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-emerald-50/70 border border-emerald-100 text-[11px]"
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              <span className="w-5 h-5 rounded-full bg-emerald-700 text-white font-mono text-[10px] font-bold flex items-center justify-center shrink-0">
                                {idx + 1}
                              </span>
                              <span className="font-mono font-black text-emerald-900 shrink-0">
                                ৳ {Math.round(Number(gp.amount) || 0).toLocaleString('bn-BD')}
                              </span>
                              <span className="text-stone-600 truncate">
                                • {formatBnDate(gp.date)}
                              </span>
                            </div>
                            {!isSubAdmin && (
                              <button
                                type="button"
                                onClick={() => handleDeleteGroupInstallment(gp.id)}
                                className="p-1 text-rose-600 hover:bg-rose-100 rounded transition-colors cursor-pointer shrink-0"
                                title="এই জমার কিস্তি মুছে ফেলুন"
                              >
                                <Trash2 className="w-3 h-3" />
                              </button>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              );
            })()}
          </div>

          {/* ======================================================== */}
          {/* SECTION 4: প্যাকেজ, রুম, বিমান ও আনুষঙ্গিক সেবা         */}
          {/* ======================================================== */}
          <div className="p-4 bg-stone-900 text-white rounded-2xl border border-[#C9A24B]/50 space-y-4">
            <div className="flex items-center justify-between pb-2 border-b border-white/10">
              <h4 className="text-xs font-bold text-[#C9A24B] uppercase tracking-wider flex items-center gap-1.5">
                <Receipt className="w-4 h-4 text-[#C9A24B]" />
                ৪. প্যাকেজ, রুম, বিমান ও আনুষঙ্গিক সেবা (Package & Real-Time Cost)
              </h4>
              <span className="text-[10px] text-stone-300">
                যাত্রী সংখ্যা: {1 + getPartnerCount(form.totalHajPartner)} জন
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
              <div>
                <label className="block text-[11px] font-bold text-stone-300 mb-1">
                  প্যাকেজ নির্বাচন *
                </label>
                <select
                  required
                  value={form.serviceName || ''}
                  onChange={(e) => handlePackageChange(e.target.value)}
                  className="w-full px-2.5 py-2 rounded-xl border border-stone-700 bg-stone-800 text-white font-bold focus:outline-none focus:ring-2 focus:ring-[#C9A24B]"
                >
                  <option value="">-- প্যাকেজ নির্বাচন করুন --</option>
                  {pricingConfig.packages.map((pkg) => (
                    <option key={pkg.id} value={pkg.title}>
                      {pkg.title} (৳{pkg.price.toLocaleString('bn-BD')})
                    </option>
                  ))}
                  {!pricingConfig.packages.some((pkg) => isMoallimPackageName(pkg.title)) && (
                    <option value={MOALLIM_PACKAGE_VALUE}>
                      {MOALLIM_PACKAGE_LABEL}
                    </option>
                  )}
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-stone-300 mb-1">
                  রুমের ধরন *
                </label>
                <select
                  value={form.roomPreference || ''}
                  onChange={(e) => handleRoomChange(e.target.value)}
                  className="w-full px-2.5 py-2 rounded-xl border border-stone-700 bg-stone-800 text-white font-bold focus:outline-none focus:ring-2 focus:ring-[#C9A24B]"
                >
                  {pricingConfig.rooms.map((room) => (
                    <option key={room.id} value={room.title}>
                      {room.title} {room.price > 0 ? `(+৳${room.price.toLocaleString('bn-BD')})` : ''}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-stone-300 mb-1">
                  বিমান টিকিট ও ফ্লাইট অপশন *
                </label>
                <select
                  value={form.airfareOption || ''}
                  onChange={(e) => handleAirfareChange(e.target.value)}
                  className="w-full px-2.5 py-2 rounded-xl border border-stone-700 bg-stone-800 text-white font-bold focus:outline-none focus:ring-2 focus:ring-[#C9A24B]"
                >
                  {pricingConfig.airfares.map((air) => (
                    <option key={air.id} value={air.title}>
                      {air.title} {air.price > 0 ? `(+৳${air.price.toLocaleString('bn-BD')})` : ''}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {isMoallimForm ? (
              <div className="p-3.5 rounded-xl bg-amber-500/15 border border-amber-400/50 text-amber-100 text-xs flex items-start gap-2.5">
                <Shield className="w-4 h-4 text-[#C9A24B] shrink-0 mt-0.5" />
                <div>
                  <strong className="block text-[#C9A24B]">মোয়াল্লিন হিসাবে নিবন্ধন (আয়-ব্যয় লেজার মুক্ত)</strong>
                  <span>
                    এই নিবন্ধনটি নির্বাচিত কাফেলা গ্রুপে <b>মোয়াল্লিন</b> হিসাবে যুক্ত হবে। এর জন্য কোনো প্যাকেজ ফি বা আর্থিক হিসাব <b>"হাজী আয়-ব্যয়"</b> লেজারে যুক্ত হবে না।
                  </span>
                </div>
              </div>
            ) : (
              <>
            {/* Incidentals checklist */}
            <div>
              <span className="block text-[11px] font-bold text-stone-300 mb-1.5">
                আনুষঙ্গিক সেবাসমূহ (Incidentals Services):
              </span>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                {pricingConfig.incidentals.map((inc) => {
                  const isChecked = selectedIncidentalIds.includes(inc.id);
                  return (
                    <label
                      key={inc.id}
                      className={`flex items-center justify-between p-2 rounded-xl border transition-colors cursor-pointer ${
                        isChecked
                          ? 'bg-emerald-950/70 border-emerald-500/60 text-white'
                          : 'bg-stone-800/80 border-stone-700 text-stone-400'
                      }`}
                    >
                      <div className="flex items-center gap-2">
                        <input
                          type="checkbox"
                          checked={isChecked}
                          onChange={() => toggleIncidental(inc.id)}
                          className="rounded text-emerald-500 focus:ring-emerald-400"
                        />
                        <span className="text-[11px] font-bold">{inc.title}</span>
                      </div>
                      <span className="text-[10px] font-mono text-[#C9A24B]">
                        +৳{inc.price.toLocaleString('bn-BD')}
                      </span>
                    </label>
                  );
                })}
              </div>
            </div>

            {/* Dynamic Calculations & Discount Controls */}
            <div className="p-3 bg-white/5 rounded-xl border border-white/10 space-y-3">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-center text-xs">
                <div className="p-2 bg-black/30 rounded-lg">
                  <span className="text-[10px] text-stone-400 block">জনপ্রতি সর্বমোট:</span>
                  <span className="font-mono font-bold text-[#C9A24B]">
                    ৳{(form.perPersonTotal || 0).toLocaleString('bn-BD')}
                  </span>
                </div>
                <div className="p-2 bg-black/30 rounded-lg">
                  <span className="text-[10px] text-stone-400 block">মোট যাত্রী:</span>
                  <span className="font-mono font-bold text-white">
                    {1 + getPartnerCount(form.totalHajPartner)} জন
                  </span>
                </div>
                <div className="p-2 bg-black/30 rounded-lg">
                  <span className="text-[10px] text-stone-400 block">মূল খরচ (Subtotal):</span>
                  <span className="font-mono font-bold text-white">
                    ৳{(form.subtotalAmount || 0).toLocaleString('bn-BD')}
                  </span>
                </div>
                <div className="p-2 bg-emerald-950/60 rounded-lg border border-emerald-500/40">
                  <span className="text-[10px] text-emerald-300 block">চূড়ান্ত মূল্য (Net Total):</span>
                  <span className="font-mono font-black text-emerald-400">
                    ৳{(form.finalTotalAmount || form.subtotalAmount || 0).toLocaleString('bn-BD')}
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs pt-2 border-t border-white/10">
                <div>
                  <label className="block text-[11px] font-bold text-stone-300 mb-1">
                    নির্ধারিত মূল ফি (৳ BDT):
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={form.subtotalAmount ?? 0}
                    onChange={(e) => {
                      const nextSub = Math.max(0, Math.round(Number(e.target.value) || 0));
                      const discAmt = Math.max(0, Math.min(nextSub, Math.round(Number(form.discountAmount) || 0)));
                      const discPct = nextSub > 0 ? Number(((discAmt / nextSub) * 100).toFixed(2)) : 0;
                      const finalTotal = Math.max(0, nextSub - discAmt);
                      const paid = Math.max(0, Number(form.paidAmount) || 0);
                      setForm({
                        ...form,
                        subtotalAmount: nextSub,
                        discountPercent: discPct,
                        discountAmount: discAmt,
                        finalTotalAmount: finalTotal,
                        dueAmount: Math.max(0, finalTotal - paid)
                      });
                    }}
                    className="w-full px-3 py-1.5 text-xs font-mono font-bold rounded-lg border border-stone-600 bg-stone-800 text-white focus:outline-none focus:ring-2 focus:ring-[#C9A24B]"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-stone-300 mb-1 flex items-center justify-between gap-2">
                    <span>বিশেষ ছাড় / টাকা কমানো (৳):</span>
                    <span className="text-[#C9A24B] font-mono font-bold shrink-0">
                      -৳{(form.discountAmount || 0).toLocaleString('bn-BD')}
                    </span>
                  </label>
                  <input
                    type="number"
                    min="0"
                    max={Number(form.subtotalAmount || 0) > 0 ? Number(form.subtotalAmount) : undefined}
                    step="1"
                    placeholder="কত টাকা কমাবেন লিখুন"
                    value={form.discountAmount || 0}
                    onChange={(e) => {
                      const baseSub = Math.max(0, Math.round(Number(form.subtotalAmount || 0)));
                      const rawAmt = Math.max(0, Math.round(Number(e.target.value) || 0));
                      const discAmt = baseSub > 0 ? Math.min(baseSub, rawAmt) : rawAmt;
                      const discPct = baseSub > 0 ? Number(((discAmt / baseSub) * 100).toFixed(2)) : 0;
                      const finalTotal = Math.max(0, baseSub - discAmt);
                      const paid = Math.max(0, Number(form.paidAmount) || 0);
                      setForm({
                        ...form,
                        discountAmount: discAmt,
                        discountPercent: discPct,
                        finalTotalAmount: finalTotal,
                        dueAmount: Math.max(0, finalTotal - paid)
                      });
                    }}
                    className="w-full px-3 py-1.5 text-xs font-mono font-bold rounded-lg border border-stone-600 bg-stone-800 text-white focus:outline-none focus:ring-2 focus:ring-[#C9A24B]"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-stone-300 mb-1">
                    ছাড়ের কারণ / নোট:
                  </label>
                  <input
                    type="text"
                    placeholder="যেমন: বিশেষ কর্পোরেট কোটা, পারিবারিক ছাড়..."
                    value={form.discountNote || ''}
                    onChange={(e) => setForm({ ...form, discountNote: e.target.value })}
                    className="w-full px-3 py-1.5 text-xs rounded-lg border border-stone-600 bg-stone-800 text-white focus:outline-none focus:ring-2 focus:ring-[#C9A24B]"
                  />
                </div>
              </div>
            </div>
              </>
            )}
          </div>

          {/* ======================================================== */}
          {/* SECTION 5: টাকা জমা ও অবশিষ্ট বকেয়া লেজার                */}
          {/* ======================================================== */}
          {!isMoallimForm && (() => {
            const netTotalVal = form.finalTotalAmount || form.subtotalAmount || 0;
            const grossPaidVal = Math.max(0, Number(form.paidAmount) || 0);
            const displayPaidVal = grossPaidVal;
            const displayDueVal = Math.max(0, netTotalVal - displayPaidVal);
            return (
          <div className="p-4 bg-emerald-950 text-white rounded-2xl border border-emerald-500/40 space-y-3">
            <div className="flex items-center justify-between pb-2 border-b border-emerald-800">
              <h4 className="text-xs font-bold text-emerald-300 uppercase tracking-wider flex items-center gap-1.5">
                <Wallet className="w-4 h-4 text-[#C9A24B]" />
                ৫. টাকা জমা ও অবশিষ্ট বকেয়া লেজার (Payment & Due Balance)
              </h4>
              <span className="text-[10px] font-mono font-bold">
                {displayPaidVal >= netTotalVal && netTotalVal > 0 ? (
                  <span className="text-emerald-300 bg-emerald-900/80 px-2 py-0.5 rounded border border-emerald-500/50">
                    ✓ সম্পূর্ণ পরিশোধিত
                  </span>
                ) : (
                  <span className="text-amber-300 bg-amber-950/80 px-2 py-0.5 rounded border border-amber-500/50">
                    বকেয়া রয়েছে
                  </span>
                )}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
              <div>
                <label className="block text-[11px] font-bold text-emerald-200 mb-1">
                  টাকা জমার তারিখ:
                </label>
                <input
                  type="date"
                  value={form.paymentDate || ''}
                  onChange={(e) => setForm({ ...form, paymentDate: e.target.value })}
                  className="w-full px-3 py-1.5 text-xs font-mono font-bold rounded-lg border border-emerald-700 bg-emerald-900/60 text-white focus:outline-none focus:ring-2 focus:ring-[#C9A24B]"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-emerald-200 mb-1">
                  জমা টাকার পরিমাণ (৳):
                </label>
                <input
                  type="number"
                  min="0"
                  value={form.paidAmount ?? 0}
                  onChange={(e) => {
                    const paid = Math.max(0, Number(e.target.value) || 0);
                    const netTotal =
                      form.finalTotalAmount !== undefined
                        ? form.finalTotalAmount
                        : form.subtotalAmount || 0;
                    setForm({
                      ...form,
                      paidAmount: paid,
                      dueAmount: Math.max(0, netTotal - paid)
                    });
                  }}
                  className="w-full px-3 py-1.5 text-xs font-mono font-bold rounded-lg border border-emerald-700 bg-emerald-900/60 text-emerald-300 focus:outline-none focus:ring-2 focus:ring-[#C9A24B]"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-emerald-200 mb-1">
                  টাকা জমার মাধ্যম:
                </label>
                <select
                  value={form.paymentMethod || 'ব্যাংক ডিপোজিট'}
                  onChange={(e) => setForm({ ...form, paymentMethod: e.target.value })}
                  className="w-full px-3 py-1.5 text-xs font-medium rounded-lg border border-emerald-700 bg-emerald-900/60 text-white focus:outline-none focus:ring-2 focus:ring-[#C9A24B]"
                >
                  <option value="ব্যাংক ডিপোজিট">ব্যাংক ডিপোজিট (Bank Deposit)</option>
                  <option value="অনলাইন ট্রান্সফার">অনলাইন ট্রান্সফার (Online Transfer)</option>
                  <option value="ক্যাশ / নগদ">ক্যাশ / নগদ কাউন্টার (Cash)</option>
                  <option value="বিকাশ / নগদ (MFS)">বিকাশ / নগদ (Mobile Banking)</option>
                  <option value="চেক / পে-অর্ডার">চেক / পে-অর্ডার (Cheque)</option>
                </select>
              </div>
            </div>

            {/* Real-time Calculation Ledger */}
            <div className="grid grid-cols-3 gap-2 pt-1 border-t border-emerald-800/80 text-center text-xs">
              <div className="bg-white/5 p-2 rounded-lg">
                <span className="text-[10px] text-stone-300 block">মোট খরচ (Net Total):</span>
                <span className="font-mono font-bold text-white text-xs sm:text-sm">
                  ৳ {netTotalVal.toLocaleString('bn-BD')}
                </span>
              </div>
              <div className="bg-emerald-900/50 p-2 rounded-lg border border-emerald-500/30">
                <span className="text-[10px] text-emerald-300 block">জমা করা টাকা:</span>
                <span className="font-mono font-bold text-emerald-400 text-xs sm:text-sm">
                  ৳ {displayPaidVal.toLocaleString('bn-BD')}
                </span>
              </div>
              <div className="bg-amber-950/40 p-2 rounded-lg border border-amber-500/40">
                <span className="text-[10px] text-amber-300 block">অবশিষ্ট বকেয়া (Due):</span>
                <span className="font-mono font-bold text-[#C9A24B] text-xs sm:text-sm">
                  ৳ {displayDueVal.toLocaleString('bn-BD')}
                </span>
              </div>
            </div>
          </div>
            );
          })()}

          {/* ======================================================== */}
          {/* SECTION 6: ছবি ও ডকুমেন্টস সরাসরি ডিভাইস থেকে আপলোড      */}
          {/* ======================================================== */}
          <div className="p-4 bg-stone-50 rounded-2xl border border-stone-200 space-y-3">
            <h4 className="text-xs font-bold text-[#0B3D2E] uppercase tracking-wider flex items-center gap-1.5 pb-2 border-b border-stone-200">
              <Upload className="w-4 h-4 text-emerald-700" />
              ৬. ছবি ও ডকুমেন্টস সরাসরি ডিভাইস থেকে আপলোড ও প্রিভিউ (Direct Device Uploads)
            </h4>
            <p className="text-[11px] text-stone-500">
              যেকোনো মোবাইল বা কম্পিউটার থেকে সরাসরি ছবি, স্বাক্ষর ও জমার রশিদ আপলোড অথবা পরিবর্তন করতে পারবেন।
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {/* Photo Upload */}
              <div className="p-3 bg-white rounded-xl border border-stone-200 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-stone-800">১. পাসপোর্ট সাইজ ছবি</span>
                  {form.photoUrl && (
                    <button
                      type="button"
                      onClick={() => clearFile('photo')}
                      className="text-[10px] text-rose-600 hover:underline font-bold"
                    >
                      মুছুন ✕
                    </button>
                  )}
                </div>
                {form.photoUrl ? (
                  <div className="flex items-center gap-3">
                    <img
                      src={form.photoUrl}
                      alt="ছবি"
                      className="w-20 aspect-[7/9] object-contain bg-stone-50 rounded-xl border border-stone-300 shrink-0"
                    />
                    <a
                      href={form.photoUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="text-xs text-blue-600 underline font-bold"
                    >
                      বড় করে দেখুন
                    </a>
                  </div>
                ) : (
                  <div className="w-full h-16 rounded-lg border border-dashed border-stone-300 bg-stone-50 flex items-center justify-center text-xs text-stone-400">
                    ছবি সংযুক্ত নেই
                  </div>
                )}
                <label className="block w-full py-1.5 bg-stone-100 hover:bg-stone-200 text-stone-800 text-xs font-bold text-center rounded-lg border border-stone-300 cursor-pointer transition-colors">
                  <span>{form.photoUrl ? 'ছবি পরিবর্তন করুন' : 'ডিভাইস থেকে ছবি আপলোড'}</span>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={(e) => handleFileUpload(e, 'photo')}
                    className="hidden"
                  />
                </label>
              </div>

              {/* Signature Upload */}
              <div className="p-3 bg-white rounded-xl border border-stone-200 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-stone-800">২. আবেদনকারীর স্বাক্ষর</span>
                  {form.signatureUrl && (
                    <button
                      type="button"
                      onClick={() => clearFile('signature')}
                      className="text-[10px] text-rose-600 hover:underline font-bold"
                    >
                      মুছুন ✕
                    </button>
                  )}
                </div>
                {form.signatureUrl ? (
                  <div className="flex items-center gap-3">
                    <img
                      src={form.signatureUrl}
                      alt="স্বাক্ষর"
                      className="w-28 h-14 object-contain bg-stone-50 rounded-lg border border-stone-300 p-0.5 shrink-0"
                    />
                    <a
                      href={form.signatureUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="text-xs text-blue-600 underline font-bold"
                    >
                      বড় করে দেখুন
                    </a>
                  </div>
                ) : (
                  <div className="w-full h-16 rounded-lg border border-dashed border-stone-300 bg-stone-50 flex items-center justify-center text-xs text-stone-400">
                    স্বাক্ষর সংযুক্ত নেই
                  </div>
                )}
                <label className="block w-full py-1.5 bg-stone-100 hover:bg-stone-200 text-stone-800 text-xs font-bold text-center rounded-lg border border-stone-300 cursor-pointer transition-colors">
                  <span>{form.signatureUrl ? 'স্বাক্ষর পরিবর্তন করুন' : 'ডিভাইস থেকে স্বাক্ষর আপলোড'}</span>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={(e) => handleFileUpload(e, 'signature')}
                    className="hidden"
                  />
                </label>
              </div>

              {/* Money Receipt Upload */}
              <div className="p-3 bg-white rounded-xl border border-stone-200 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-stone-800">৩. টাকা জমার ব্যাংক স্লিপ / মানি রিসিট</span>
                  {form.paymentReceiptUrl && (
                    <button
                      type="button"
                      onClick={() => clearFile('receipt')}
                      className="text-[10px] text-rose-600 hover:underline font-bold"
                    >
                      মুছুন ✕
                    </button>
                  )}
                </div>
                {form.paymentReceiptUrl ? (
                  <div className="flex items-center gap-3">
                    <img
                      src={form.paymentReceiptUrl}
                      alt="টাকার রসিদ"
                      className="w-16 h-16 object-cover rounded-lg border border-emerald-300"
                    />
                    <div>
                      <span className="text-xs font-bold text-emerald-800 block">
                        {form.paymentReceiptName || 'ব্যাংক রসিদ ফাইল'}
                      </span>
                      <a
                        href={form.paymentReceiptUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="text-xs text-blue-600 underline font-bold mt-1 inline-block"
                      >
                        রসিদ বড় করে দেখুন
                      </a>
                    </div>
                  </div>
                ) : (
                  <div className="w-full h-16 rounded-lg border border-dashed border-stone-300 bg-stone-50 flex items-center justify-center text-xs text-stone-400">
                    রসিদ সংযুক্ত নেই
                  </div>
                )}
                <label className="block w-full py-1.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-900 text-xs font-bold text-center rounded-lg border border-emerald-300 cursor-pointer transition-colors">
                  <span>{form.paymentReceiptUrl ? 'রসিদ ফাইল পরিবর্তন করুন' : 'ডিভাইস থেকে ব্যাংক রসিদ আপলোড'}</span>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={(e) => handleFileUpload(e, 'receipt')}
                    className="hidden"
                  />
                </label>
              </div>
            </div>
          </div>

          {/* ======================================================== */}
          {/* SECTION 7: হাজী লগইন একাউন্ট তথ্য (Credentials)           */}
          {/* ======================================================== */}
          <div className="p-4 bg-emerald-50/50 rounded-2xl border border-emerald-200 space-y-3">
            <h4 className="text-xs font-bold text-[#0B3D2E] uppercase tracking-wider flex items-center gap-1.5 pb-2 border-b border-emerald-200">
              <KeyRound className="w-4 h-4 text-emerald-700" />
              ৭. হাজী পোর্টাল লগইন একাউন্ট তথ্য (Haji Login Credentials)
            </h4>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div>
                <label className="block text-xs font-bold text-stone-700 mb-1">
                  হাজী ইউজার আইডি (User ID)
                </label>
                <input
                  type="text"
                  placeholder="e.g. UMD26-BELAL বা মোবাইল নম্বর"
                  value={form.hajiUserId || form.registrationRef || ''}
                  onChange={(e) => setForm({ ...form, hajiUserId: e.target.value })}
                  className="w-full px-3 py-2 text-xs rounded-xl border border-stone-300 bg-white font-mono font-bold focus:outline-none focus:ring-2 focus:ring-[#C9A24B]"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-stone-700 mb-1">
                  লগইন পাসওয়ার্ড (Password)
                </label>
                <div className="relative">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    placeholder="কমপক্ষে ৬ অক্ষর"
                    value={form.hajiPassword || ''}
                    onChange={(e) => setForm({ ...form, hajiPassword: e.target.value })}
                    className="w-full px-3 py-2 text-xs rounded-xl border border-stone-300 bg-white font-mono focus:outline-none focus:ring-2 focus:ring-[#C9A24B] pr-10"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-3 top-2.5 text-stone-400 hover:text-stone-700"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* ======================================================== */}
          {/* SECTION 8: স্ট্যাটাস ও এডমিন নোট                         */}
          {/* ======================================================== */}
          <div className="p-4 bg-stone-50 rounded-2xl border border-stone-200 space-y-3">
            <h4 className="text-xs font-bold text-[#0B3D2E] uppercase tracking-wider flex items-center gap-1.5 pb-2 border-b border-stone-200">
              <CheckCircle2 className="w-4 h-4 text-emerald-700" />
              ৮. অনুমোদন স্ট্যাটাস ও এডমিন মন্তব্য
            </h4>

            <div>
              <label className="block text-xs font-bold text-stone-700 mb-1">
                বর্তমান অবস্থা (Status) *
              </label>
              {canApproveRecords ? (
                <select
                  value={form.status}
                  onChange={(e) => setForm({ ...form, status: e.target.value as any })}
                  className="w-full px-3.5 py-2 text-xs rounded-xl border border-stone-300 bg-white font-bold text-stone-800 focus:outline-none focus:ring-2 focus:ring-[#C9A24B]"
                >
                  <option value="approved">✓ অনুমোদিত (Approved — হাজী পোর্টালে লগইন করতে পারবেন)</option>
                  <option value="pending">⏳ অননুমোদিত (অপেক্ষমাণ / Pending)</option>
                  <option value="contacted">📞 যোগাযোগ সম্পন্ন (Contacted)</option>
                  <option value="rejected">✕ বাতিল / ক্লোজড (Closed)</option>
                </select>
              ) : (
                <div className="w-full px-3.5 py-2.5 text-xs rounded-xl border border-amber-300 bg-amber-50 font-bold text-amber-900">
                  {form.status === 'approved'
                    ? '✓ অনুমোদিত (অ্যাডমিন কর্তৃক অনুমোদিত — পরিবর্তনযোগ্য নয়)'
                    : '⏳ অপেক্ষমাণ / Pending (শুধুমাত্র অ্যাডমিন অনুমোদন দিতে পারবেন)'}
                </div>
              )}
            </div>

            <div>
              <label className="block text-xs font-bold text-stone-700 mb-1">
                এডমিন নোট / ব্যক্তিগত মন্তব্য
              </label>
              <textarea
                rows={2}
                value={form.adminNotes || ''}
                disabled={!canSubmitThisForm}
                onChange={(e) => setForm({ ...form, adminNotes: e.target.value })}
                placeholder="যেমন: পাসপোর্ট ও প্রয়োজনীয় ডকুমেন্টস যাচাই সম্পন্ন, টিকিট কনফার্ম..."
                className="w-full px-3.5 py-2 text-xs rounded-xl border border-stone-300 bg-white focus:outline-none focus:ring-2 focus:ring-[#C9A24B] disabled:bg-stone-100"
              />
            </div>
          </div>

          {/* Submit / Cancel Buttons */}
          <div className="pt-3 border-t border-stone-200 flex items-center justify-end gap-[8px]">
            <button
              type="button"
              onClick={closeInquiryModal}
              className="px-[14px] py-[6px] text-[12.5px] font-semibold text-stone-600 hover:text-stone-900 hover:bg-stone-100 border border-stone-200 rounded-lg transition-colors cursor-pointer"
            >
              বাতিল
            </button>
            {canSubmitThisForm && (
              <button
                type="submit"
                className="px-[16px] py-[6px] bg-[#0B3D2E] hover:bg-[#0B3D2E] text-[#C9A24B] font-bold rounded-lg text-[12.5px] flex items-center gap-[5px] shadow-xs transition-colors cursor-pointer"
              >
                <Save className="w-[14px] h-[14px]" />
                <span>{isCreateMode ? 'সংরক্ষণ করুন' : 'তথ্য সংরক্ষণ করুন'}</span>
              </button>
            )}
          </div>
        </form>
      </div>
    </div>
  );
};
