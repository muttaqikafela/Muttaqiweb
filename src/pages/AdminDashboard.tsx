import React, { useState, useEffect, useRef } from 'react';
import html2canvas from 'html2canvas';
import { jsPDF } from 'jspdf';
import { useAdmin } from '../context/AdminContext';
import { useLiquidIndicator } from '../utils/liquidMotion';
import {
  PageId,
  ServiceItem,
  TeamMember,
  GalleryItem,
  PrayerTime,
  InquiryItem,
  ReviewItem,
  SubAdminApprovalRequest
} from '../types';
import {
  Settings,
  Clock,
  Briefcase,
  Image as ImageIcon,
  Users,
  BarChart3,
  Inbox,
  LogOut,
  Save,
  Plus,
  Trash2,
  Edit2,
  CheckCircle,
  ExternalLink,
  RotateCcw,
  CheckCircle2,
  XCircle,
  Eye,
  EyeOff,
  ShieldCheck,
  Star,
  MessageSquareQuote,
  CheckCheck,
  Compass,
  BadgePercent,
  Database,
  Calculator,
  UserCheck,
  ShieldAlert,
  Edit3,
  Receipt,
  KeyRound,
  FileCheck,
  Printer,
  X,
  FileText,
  Phone,
  Mail,
  Calendar,
  MapPin,
  Bell,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Check,
  AlertTriangle,
  AlertCircle,
  History,
  ArrowLeft,
  ArrowRight,
  Download,
  Lock,
  Camera,
  User,
  Upload,
  Copy
} from 'lucide-react';
import { compressProfilePhoto } from '../utils/profileImage';
import { AdminHajiRegistrations } from '../components/AdminHajiRegistrations';
import { AdminPricingManager } from '../components/AdminPricingManager';
import { AdminFinanceManager } from '../components/AdminFinanceManager';
import { AdminSubAdminManager } from '../components/AdminSubAdminManager';
import { AdminSettings } from '../components/AdminSettings';
import { AdminNoticeManager } from '../components/AdminNoticeManager';
import { AdminRecycleBin } from '../components/AdminRecycleBin';
import { EditLogBadge } from '../components/EditLogBadge';
import { DeveloperPanel } from '../components/DeveloperPanel';
import { AdminPasswordRecoveryPanel } from '../components/AdminPasswordRecoveryPanel';
import { useSite, DEFAULT_SITE_SETTINGS } from '../context/SiteContext';

interface AdminDashboardProps {
  setCurrentPage: (page: PageId) => void;
  onGoBack?: () => void;
}

type TabType =
  | 'approvals'
  | 'finance'
  | 'haji-registrations'
  | 'notices'
  | 'recycle-bin'
  | 'sub-admins'
  | 'pricing'
  | 'general'
  | 'prayers'
  | 'services'
  | 'gallery'
  | 'team'
  | 'stats'
  | 'inquiries'
  | 'reviews';

export const AdminDashboard: React.FC<AdminDashboardProps> = ({ setCurrentPage, onGoBack }) => {
  const {
    isAdminLoggedIn,
    logout,
    companyInfo,
    updateCompanyInfo,
    prayerSchedule,
    updatePrayerTimes,
    services,
    deleteService,
    toggleServiceApproval,
    teamMembers,
    deleteTeamMember,
    toggleTeamApproval,
    galleryItems,
    deleteGalleryItem,
    toggleGalleryApproval,
    stats,
    updateStats,
    inquiries,
    updateInquiryStatus,
    deleteInquiry,
    contactMessages,
    deleteMessage,
    reviews,
    deleteReview,
    toggleReviewApproval,
    openServiceModal,
    openGalleryModal,
    openTeamModal,
    openReviewModal,
    openInquiryModal,
    requestConfirm,
    showToast,
    syncAllWithSupabase,
    hajiFinanceRecords,
    resetToDefaults,
    subAdmins,
    isSubAdmin,
    isEmployee,
    canEdit,
    activeSubAdmin,
    kafelaGroups,
    assignHajiGroup,
    adminCredentials,
    updateAdminProfile,
    updateOwnSubAdminProfile,
    notices,
    hasPermission,
    subAdminApprovalRequests,
    approveAdminAction,
    rejectAdminAction,
    subAdminChangePassword,
    getSubAdminModuleRole,
    canSubAdminAdd,
    canSubAdminEdit,
    canSubAdminDelete,
    canEditRecord,
    canDeleteRecord,
    canApproveRecords,
    officeExpenses,
    approveHajiFinanceRecord,
    approveOfficeExpense,
    deleteOfficeExpense,
    deleteHajiFinanceRecord,
    toggleNoticeApproval,
    deleteNotice,
    approvePilgrimPayment,
    rejectPilgrimPayment,
    recycleBin,
    editLogs
  } = useAdmin();
  const {
    siteSettings,
    saveSiteSettings,
    isDeveloper,
    developerEmail,
    developerLogout,
    syncStatus,
    setSyncStatus,
    syncSiteData
  } = useSite();
  const [showDevPanel, setShowDevPanel] = useState(false);

  const [galleryTitleDraft, setGalleryTitleDraft] = useState(
    siteSettings.body.galleryTitle || DEFAULT_SITE_SETTINGS.body.galleryTitle || ''
  );
  const [galleryTextDraft, setGalleryTextDraft] = useState(
    siteSettings.body.galleryText || DEFAULT_SITE_SETTINGS.body.galleryText || ''
  );
  const [isSavingGalleryHeader, setIsSavingGalleryHeader] = useState(false);

  useEffect(() => {
    setGalleryTitleDraft(
      siteSettings.body.galleryTitle || DEFAULT_SITE_SETTINGS.body.galleryTitle || ''
    );
    setGalleryTextDraft(
      siteSettings.body.galleryText || DEFAULT_SITE_SETTINGS.body.galleryText || ''
    );
  }, [siteSettings.body.galleryTitle, siteSettings.body.galleryText]);

  const handleSaveGalleryHeaderTexts = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSubAdminEdit('gallery') && !canSubAdminEdit('general')) {
      showToast('গ্যালারির লেখা সম্পাদনার অনুমতি নেই!');
      return;
    }
    const cleanTitle = galleryTitleDraft.trim();
    const cleanText = galleryTextDraft.trim();
    if (!cleanTitle) {
      showToast('গ্যালারির শিরোনাম খালি রাখা যাবে না!');
      return;
    }
    setIsSavingGalleryHeader(true);
    try {
      await saveSiteSettings({
        ...siteSettings,
        body: {
          ...siteSettings.body,
          galleryTitle: cleanTitle,
          galleryText: cleanText || DEFAULT_SITE_SETTINGS.body.galleryText || ''
        }
      });
      showToast('ফটো গ্যালারির শিরোনাম ও বিবরণ সংরক্ষিত হয়েছে!');
    } finally {
      setIsSavingGalleryHeader(false);
    }
  };

  const [activeTab, setActiveTab] = useState<TabType>('approvals');
  const [tabHistory, setTabHistory] = useState<TabType[]>([]);
  const isGoingBackRef = useRef(false);
  const prevTabRef = useRef<TabType>('approvals');
  const [isSidebarOpen, setIsSidebarOpen] = useState(true);

  useEffect(() => {
    const prev = prevTabRef.current;
    if (prev !== activeTab) {
      if (!isGoingBackRef.current) {
        setTabHistory((h) => [...h.slice(-19), prev]);
      } else {
        isGoingBackRef.current = false;
      }
      prevTabRef.current = activeTab;
    }
  }, [activeTab]);

  const handleAdminBack = () => {
    if (tabHistory.length > 0) {
      const prevTab = tabHistory[tabHistory.length - 1];
      setTabHistory((h) => h.slice(0, -1));
      isGoingBackRef.current = true;
      setActiveTab(prevTab);
    } else if (onGoBack) {
      onGoBack();
    } else {
      setCurrentPage('home');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };
  const { containerRef: adminTabsContainerRef, pillRef: adminTabsPillRef } =
    useLiquidIndicator<HTMLDivElement>(activeTab, { radius: 12 });
  const { containerRef: adminSidebarContainerRef, pillRef: adminSidebarPillRef } =
    useLiquidIndicator<HTMLDivElement>(isSidebarOpen ? activeTab : null, { radius: 12 });

  useEffect(() => {
    const strip = adminTabsContainerRef.current;
    if (!strip || strip.offsetWidth === 0) return;
    const activeBtn = strip.querySelector<HTMLElement>('[data-liquid-active="true"]');
    if (activeBtn && typeof activeBtn.scrollIntoView === 'function') {
      activeBtn.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'nearest' });
    }
  }, [activeTab, adminTabsContainerRef]);

  const [previewDoc, setPreviewDoc] = useState<{ url: string; title: string; hajiName: string } | null>(null);
  const [isExportingDashboardPdf, setIsExportingDashboardPdf] = useState(false);

  // Sub-Admin Approval Inspection Modal & Action State
  const [inspectingApprovalRequest, setInspectingApprovalRequest] = useState<SubAdminApprovalRequest | null>(null);
  const [reviewNoteInput, setReviewNoteInput] = useState('');
  const [showApprovalHistory, setShowApprovalHistory] = useState(false);

  // Sub-Admin Password Change Modal state
  const [showSubAdminPassModal, setShowSubAdminPassModal] = useState(false);
  const [subAdminNewPass, setSubAdminNewPass] = useState('');
  const [subAdminConfirmPass, setSubAdminConfirmPass] = useState('');
  const [subAdminPassError, setSubAdminPassError] = useState<string | null>(null);
  const [showCurrentSubPass, setShowCurrentSubPass] = useState(false);
  const [showNewSubPass, setShowNewSubPass] = useState(false);

  // Profile & Profile Photo Upload Modal state (Admin, Sub-Admin & Employee)
  const [showProfileModal, setShowProfileModal] = useState(false);
  const [profileForm, setProfileForm] = useState<{
    name: string;
    englishName: string;
    username: string;
    email: string;
    phone: string;
    designation: string;
    photoUrl: string;
    password: string;
  }>({
    name: '',
    englishName: '',
    username: '',
    email: '',
    phone: '',
    designation: '',
    photoUrl: '',
    password: ''
  });
  const [showProfilePassword, setShowProfilePassword] = useState(false);
  const [profileError, setProfileError] = useState<string | null>(null);
  const [isUploadingPhoto, setIsUploadingPhoto] = useState(false);

  const currentUserPhotoUrl =
    isSubAdmin || isEmployee ? activeSubAdmin?.photoUrl : adminCredentials.photoUrl;

  const openProfileModal = () => {
    setProfileError(null);
    setShowProfilePassword(false);
    if (isSubAdmin || isEmployee) {
      setProfileForm({
        name: activeSubAdmin?.englishName || '',
        englishName: activeSubAdmin?.englishName || '',
        username: activeSubAdmin?.username || '',
        email: activeSubAdmin?.email || '',
        phone: activeSubAdmin?.phone || '',
        designation: activeSubAdmin?.designation || '',
        photoUrl: activeSubAdmin?.photoUrl || '',
        password: activeSubAdmin?.password || activeSubAdmin?.initialPassword || ''
      });
    } else {
      setProfileForm({
        name: adminCredentials.name || 'Super Admin',
        englishName: adminCredentials.name || 'Super Admin',
        username: '',
        email: adminCredentials.email || '',
        phone: '',
        designation: isDeveloper ? 'ওয়েবসাইট ডেভেলপার' : 'সুপার এডমিন',
        photoUrl: adminCredentials.photoUrl || '',
        password: ''
      });
    }
    setShowProfileModal(true);
  };

  const handleProfilePhotoChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setProfileError(null);
    setIsUploadingPhoto(true);
    try {
      const compressed = await compressProfilePhoto(file, 360, 0.82);
      setProfileForm((prev) => ({ ...prev, photoUrl: compressed }));
    } catch (err) {
      setProfileError(err instanceof Error ? err.message : 'ছবি আপলোড করতে সমস্যা হয়েছে।');
    } finally {
      setIsUploadingPhoto(false);
      e.target.value = '';
    }
  };

  const handleSaveProfile = (e: React.FormEvent) => {
    e.preventDefault();
    setProfileError(null);
    if (isSubAdmin) {
      const res = updateOwnSubAdminProfile({
        englishName: profileForm.englishName,
        username: profileForm.username,
        email: profileForm.email,
        phone: profileForm.phone,
        designation: profileForm.designation,
        photoUrl: profileForm.photoUrl,
        password: profileForm.password
      });
      if (!res.ok) {
        setProfileError(res.error || 'প্রোফাইল আপডেট করা যায়নি।');
        return;
      }
      setShowProfileModal(false);
    } else if (isEmployee) {
      const res = updateOwnSubAdminProfile({
        photoUrl: profileForm.photoUrl
      });
      if (!res.ok) {
        setProfileError(res.error || 'প্রোফাইল ছবি আপডেট করা যায়নি।');
        return;
      }
      setShowProfileModal(false);
    } else {
      updateAdminProfile({
        name: profileForm.name,
        photoUrl: profileForm.photoUrl
      });
      setShowProfileModal(false);
    }
  };

  // General Settings Form state
  const [generalForm, setGeneralForm] = useState(companyInfo);

  // Prayers Form state
  const [prayersForm, setPrayersForm] = useState<PrayerTime[]>(prayerSchedule);

  // Stats Form state
  const [statsForm, setStatsForm] = useState(stats);

  const isPrimaryHajiItem = (i: Partial<InquiryItem>) =>
    i.registrationType === 'primary_haji' ||
    i.serviceId === 'primary-haji-registration' ||
    (!!i.registrationRef && i.registrationRef.startsWith('PRIM-'));

  // Haji & Umrah registrations (সম্পূর্ণ যাচাইকৃত ফিল্টার)
  const isHajiOrUmrahItem = (i: Partial<InquiryItem>) =>
    !isPrimaryHajiItem(i) &&
    (i.registrationType === 'haji' ||
      i.registrationType === 'umrah' ||
      i.serviceId === 'haji-full-registration' ||
      i.serviceId === 'hajj-umrah' ||
      /ওমরা|উমরা|umrah|হজ/i.test(`${i.serviceName || ''} ${i.serviceId || ''}`) ||
      !!i.hajiUserId ||
      (!!i.registrationRef && (i.registrationRef.startsWith('HAJI-') || i.registrationRef.startsWith('UMD') || i.registrationRef.startsWith('MUT-'))));

  const primaryHajiRegistrations = inquiries.filter(isPrimaryHajiItem);
  const pendingPrimaryHajiCount = primaryHajiRegistrations.filter((h) => h.status === 'pending').length;

  const hajiRegistrations = inquiries.filter(isHajiOrUmrahItem);
  const pendingHajis = hajiRegistrations.filter((h) => h.status === 'pending');
  const pendingHajiCount = pendingHajis.length + pendingPrimaryHajiCount;

  // Non-Haji general booking inquiries
  const generalPendingInquiries = inquiries.filter(
    (i) => i.status === 'pending' && !isHajiOrUmrahItem(i) && !isPrimaryHajiItem(i)
  );

  // Pending Haji Portal Payments & Money Receipts (Requirement #4)
  const pendingHajiPayments = hajiFinanceRecords.flatMap((rec) =>
    (rec.payments || [])
      .filter((p) => p.status === 'pending')
      .map((p) => ({ record: rec, payment: p }))
  );

  // Admin dual-approval modification/delete queue
  const pendingAdminActionRequests = subAdminApprovalRequests.filter((r) => r.status === 'pending');
  const pendingAdminActionCount = pendingAdminActionRequests.length;
  const reviewedAdminActionRequests = subAdminApprovalRequests.filter((r) => r.status !== 'pending');

  // Pending counts for badge
  const pendingInquiriesCount = inquiries.filter((i) => i.status === 'pending').length;
  const pendingReviewsCount = reviews.filter((r) => !r.isApproved).length;
  const unapprovedGalleryCount = galleryItems.filter((g) => g.isApproved === false).length;
  const unapprovedServicesCount = services.filter((s) => s.isApproved === false).length;
  const unapprovedTeamCount = teamMembers.filter((t) => t.isApproved === false).length;
  const pendingFinanceRecords = hajiFinanceRecords.filter((r) => r.isApproved === false);
  const pendingOfficeExpensesList = officeExpenses.filter((e) => e.isApproved === false);
  const pendingNoticesList = notices.filter((n) => n.isApproved === false);
  const totalPendingCount =
    pendingAdminActionCount +
    pendingHajiPayments.length +
    pendingInquiriesCount +
    pendingReviewsCount +
    unapprovedGalleryCount +
    unapprovedServicesCount +
    unapprovedTeamCount +
    pendingFinanceRecords.length +
    pendingOfficeExpensesList.length +
    pendingNoticesList.length;

  const handleExportSectionPdf = async () => {
    const target = document.getElementById('admin-dashboard-export-area');
    if (!target) {
      window.print();
      return;
    }
    setIsExportingDashboardPdf(true);
    try {
      const canvas = await html2canvas(target, {
        scale: 1.5,
        useCORS: true,
        logging: false,
        backgroundColor: '#f5f5f4'
      });
      const imgData = canvas.toDataURL('image/png');
      const pdf = new jsPDF({
        orientation: 'portrait',
        unit: 'mm',
        format: 'a4'
      });
      const pdfWidth = pdf.internal.pageSize.getWidth();
      const pageHeight = pdf.internal.pageSize.getHeight();
      const imgHeight = (canvas.height * pdfWidth) / canvas.width;
      let heightLeft = imgHeight;
      let position = 0;

      pdf.addImage(imgData, 'PNG', 0, position, pdfWidth, imgHeight);
      heightLeft -= pageHeight;

      while (heightLeft > 0) {
        position = heightLeft - imgHeight;
        pdf.addPage();
        pdf.addImage(imgData, 'PNG', 0, position, pdfWidth, imgHeight);
        heightLeft -= pageHeight;
      }

      pdf.save(`Muttaqi_${activeTab}_${new Date().toISOString().slice(0, 10)}.pdf`);
      showToast('বর্তমান সেকশনের সম্পূর্ণ তথ্য PDF আকারে ডাউনলোড হয়েছে!');
    } catch (err) {
      console.error('Admin PDF export error:', err);
      window.print();
    } finally {
      setIsExportingDashboardPdf(false);
    }
  };

  // Employee tab access control (Sub-Admin can access all tabs including Employee ID management)
  useEffect(() => {
    if (isEmployee && !isDeveloper) {
      const allowed = activeSubAdmin?.permissions || [];
      if (activeTab === 'sub-admins' || (!allowed.includes('all') && !allowed.includes(activeTab))) {
        const fallback = (allowed.find((p) => p !== 'sub-admins') as TabType) || 'haji-registrations';
        setActiveTab(fallback);
      }
    }
  }, [isSubAdmin, isEmployee, isDeveloper, activeSubAdmin, activeTab]);

  const handleSaveGeneral = (e: React.FormEvent) => {
    e.preventDefault();
    if (isEmployee && !isDeveloper) {
      showToast('এই একাউন্ট থেকে সাধারণ সেটিংস পরিবর্তন বা সংরক্ষণ করা যাবে না!');
      return;
    }
    updateCompanyInfo(generalForm);
  };

  const handleSavePrayers = (e: React.FormEvent) => {
    e.preventDefault();
    if (isEmployee && !isDeveloper) {
      showToast('এই একাউন্ট থেকে নামাজের সময় পরিবর্তন করা যাবে না!');
      return;
    }
    updatePrayerTimes(prayersForm);
  };

  const handleSaveStats = (e: React.FormEvent) => {
    e.preventDefault();
    if (isEmployee && !isDeveloper) {
      showToast('এই একাউন্ট থেকে পরিসংখ্যান পরিবর্তন করা যাবে না!');
      return;
    }
    updateStats(statsForm);
  };

  if (!isAdminLoggedIn && !isDeveloper) {
    return (
      <div className="min-h-screen bg-stone-100 flex items-center justify-center p-4">
        <div className="bg-white p-8 rounded-3xl max-w-md w-full shadow-xl text-center border border-stone-200">
          <div className="w-16 h-16 bg-rose-100 text-rose-600 rounded-full flex items-center justify-center mx-auto mb-4">
            <Settings className="w-8 h-8" />
          </div>
          <h2 className="text-2xl font-bold text-stone-900 mb-2">প্রবেশাধিকার সংরক্ষিত</h2>
          <p className="text-sm text-stone-600 mb-6">
            এই ড্যাশবোর্ডটি অ্যাক্সেস করার জন্য আপনাকে এডমিন হিসেবে লগইন করতে হবে।
          </p>
          <button
            onClick={() => setCurrentPage('home')}
            className="w-full py-2.5 bg-[#0f2922] text-[#DCB473] font-semibold rounded-xl"
          >
            হোম পেইজে ফিরে যান
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-stone-100/90 text-stone-800 pb-20">
      {/* Admin Header Bar */}
      <div className="bg-[#0b1f1a] text-white border-b border-[#DCB473]/30 sticky top-10 z-30">
        <div className="w-full max-w-full mx-auto px-4 sm:px-6 lg:px-8 2xl:px-12 py-4 flex flex-wrap justify-between items-center gap-4">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={handleAdminBack}
              title={tabHistory.length > 0 ? 'আগের ট্যাবে ফিরে যান' : 'পিছনের পেইজে ফিরে যান'}
              aria-label="পিছনে যান"
              className="w-9 h-9 rounded-xl bg-white/10 hover:bg-[#DCB473] text-[#DCB473] hover:text-[#0f2922] border border-[#DCB473]/35 flex items-center justify-center transition-colors shrink-0 cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={openProfileModal}
              className="relative group w-11 h-11 rounded-xl bg-[#DCB473] text-[#0f2922] flex items-center justify-center font-bold overflow-hidden border-2 border-[#DCB473]/70 shadow-sm shrink-0 cursor-pointer"
              title={isSubAdmin ? 'প্রোফাইল ও ছবি আপডেট করুন' : 'প্রোফাইল ছবি আপলোড / পরিবর্তন করুন'}
            >
              {currentUserPhotoUrl ? (
                <img
                  src={currentUserPhotoUrl}
                  alt="প্রোফাইল ছবি"
                  className="w-full h-full object-cover"
                />
              ) : isEmployee ? (
                <Briefcase className="w-5 h-5" />
              ) : (
                <ShieldCheck className="w-5 h-5" />
              )}
              <span className="absolute inset-0 bg-black/50 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                <Camera className="w-4 h-4 text-white" />
              </span>
            </button>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h1 className="text-lg font-bold text-white">মুত্তাকী এডমিন কন্ট্রোল সেন্টার</h1>
                {isEmployee ? (
                  <span className="bg-blue-500/25 text-blue-300 text-[10px] font-bold px-2.5 py-0.5 rounded-full border border-blue-400/40 flex items-center gap-1">
                    <Briefcase className="w-2.5 h-2.5 text-blue-300" />
                    <span>কর্মচারী আইডি ({activeSubAdmin?.designation || 'স্টাফ'})</span>
                  </span>
                ) : isSubAdmin ? (
                  <span className="bg-emerald-500/20 text-emerald-300 text-[10px] font-bold px-2.5 py-0.5 rounded-full border border-emerald-500/40 flex items-center gap-1">
                    <ShieldCheck className="w-2.5 h-2.5 text-[#DCB473]" />
                    <span>সাব-এডমিন</span>
                  </span>
                ) : (
                  <span className="bg-emerald-500/20 text-emerald-300 text-[10px] font-bold px-2 py-0.5 rounded-full border border-emerald-500/30 flex items-center gap-1">
                    <CheckCircle2 className="w-2.5 h-2.5" />
                    <span>{isDeveloper ? 'ডেভেলপার কন্ট্রোল' : 'সুপার এডমিন (সম্পূর্ণ নিয়ন্ত্রণ)'}</span>
                  </span>
                )}
              </div>
              <p className="text-xs text-stone-300">
                {isEmployee ? (
                  <>
                    কর্মচারী: <span className="font-semibold text-white">{activeSubAdmin?.englishName}</span> ({activeSubAdmin?.designation || 'কর্মচারী'}) | ইউজার আইডি: <span className="font-mono text-[#DCB473]">{activeSubAdmin?.username || activeSubAdmin?.employeeId || activeSubAdmin?.email}</span>
                  </>
                ) : isSubAdmin ? (
                  <>
                    সাব-এডমিন: <span className="font-semibold text-white">{activeSubAdmin?.englishName}</span>{activeSubAdmin?.designation ? ` (${activeSubAdmin.designation})` : ''} | ইউজার আইডি: <span className="font-mono text-[#DCB473]">{activeSubAdmin?.username || activeSubAdmin?.email}</span>
                  </>
                ) : isDeveloper ? (
                  <>
                    ডেভেলপার আইডি: <span className="font-mono text-amber-300">{developerEmail}</span>
                  </>
                ) : (
                  <>
                    এডমিন: <span className="font-semibold text-white">{adminCredentials.name}</span> | আইডি: <span className="font-mono text-[#DCB473]">{adminCredentials.email}</span>
                  </>
                )}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              onClick={() => {
                setCurrentPage('home');
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              className="px-4 py-2 bg-white/10 hover:bg-white/20 text-white rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span>ওয়েবসাইটে দেখুন</span>
            </button>

            {syncStatus.lastSyncTime && (
              <span className="text-[11px] text-stone-300">শেষ সিঙ্ক: {syncStatus.lastSyncTime}{syncStatus.lastResult === 'success' ? ' — সফল হয়েছে' : syncStatus.lastResult === 'failed' ? ' — ব্যর্থ হয়েছে' : ''}</span>
            )}
            <button
              onClick={async () => {
                setSyncStatus({ ...syncStatus, pending: true });
                const ok = await syncAllWithSupabase();
                await syncSiteData();
                setSyncStatus({ lastSyncTime: new Date().toLocaleTimeString('bn-BD'), lastResult: ok ? 'success' : 'failed', pending: false });
              }}
              disabled={syncStatus.pending}
              className="px-4 py-2 bg-[#DCB473] hover:bg-[#c99f5e] text-[#0f2922] rounded-xl text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50"
            >
              <span>সব ডাটা সিঙ্ক করুন</span>
            </button>
            <button
              type="button"
              onClick={handleExportSectionPdf}
              disabled={isExportingDashboardPdf}
              className="px-4 py-2 bg-white/10 hover:bg-white/20 text-white border border-white/20 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-60"
              title="বর্তমান বিভাগের সকল তথ্য পিডিএফ (PDF) আকারে ডাউনলোড করুন"
            >
              <Download className={`w-3.5 h-3.5 text-[#DCB473] ${isExportingDashboardPdf ? 'animate-bounce' : ''}`} />
              <span>{isExportingDashboardPdf ? 'PDF তৈরি হচ্ছে...' : 'PDF ডাউনলোড'}</span>
            </button>
            <button
              type="button"
              onClick={openProfileModal}
              className="px-4 py-2 bg-white/10 hover:bg-white/20 text-white border border-[#DCB473]/50 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer shadow-xs"
              title={isSubAdmin ? 'নিজের প্রোফাইল তথ্য ও ছবি এডিট করুন' : 'প্রোফাইল ছবি আপলোড ও প্রোফাইল দেখুন'}
            >
              {isSubAdmin ? (
                <User className="w-3.5 h-3.5 text-[#DCB473]" />
              ) : (
                <Camera className="w-3.5 h-3.5 text-[#DCB473]" />
              )}
              <span>{isSubAdmin ? 'প্রোফাইল এডিট' : 'প্রোফাইল ছবি'}</span>
            </button>
            {(isSubAdmin || isEmployee) && (
              <button
                type="button"
                onClick={() => {
                  setSubAdminNewPass('');
                  setSubAdminConfirmPass('');
                  setSubAdminPassError(null);
                  setShowCurrentSubPass(false);
                  setShowNewSubPass(false);
                  setShowSubAdminPassModal(true);
                }}
                className="px-4 py-2 bg-emerald-700 hover:bg-emerald-800 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer shadow-xs border border-emerald-500/40"
                title={isEmployee ? 'নিজের পাসওয়ার্ড পরিবর্তন করুন' : 'নিজের গোপন পাসওয়ার্ড পরিবর্তন করুন'}
              >
                <KeyRound className="w-3.5 h-3.5 text-[#DCB473]" />
                <span>পাসওয়ার্ড পরিবর্তন</span>
              </button>
            )}
            {isDeveloper && (
              <button
                onClick={() => setShowDevPanel(true)}
                className="px-4 py-2 bg-amber-500 hover:bg-amber-600 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <span>ডেভেলপার প্যানেল</span>
              </button>
            )}
            <button
              onClick={() => {
                developerLogout();
                logout();
                setCurrentPage('home');
              }}
              className="px-4 py-2 bg-rose-600/80 hover:bg-rose-600 text-white rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>লগআউট</span>
            </button>
          </div>
        </div>
      </div>

      <div id="admin-dashboard-export-area" className="w-full max-w-full mx-auto px-4 sm:px-6 lg:px-8 2xl:px-12 pt-6 sm:pt-8">
        {/* Navigation Dropdown System */}
        {(() => {
          const adminTabsList = [
            {
              id: 'approvals' as TabType,
              label: 'অনুমোদন কেন্দ্র',
              count: totalPendingCount,
              badgeText: totalPendingCount > 0 ? `${totalPendingCount}` : null,
              icon: ShieldCheck,
              highlight: totalPendingCount > 0,
              desc: ''
            },
            {
              id: 'finance' as TabType,
              label: 'আয়-ব্যয়',
              count: pendingHajiPayments.length > 0 ? pendingHajiPayments.length : hajiFinanceRecords.length,
              badgeText: pendingHajiPayments.length > 0
                ? `${pendingHajiPayments.length}`
                : `${hajiFinanceRecords.length}`,
              icon: Calculator,
              highlight: true,
              desc: ''
            },
            {
              id: 'haji-registrations' as TabType,
              label: 'হাজী নিবন্ধন',
              count: hajiRegistrations.length,
              badgeText: pendingHajiCount > 0 ? `${pendingHajiCount} নতুন` : `${hajiRegistrations.length}`,
              icon: Compass,
              highlight: pendingHajiCount > 0,
              desc: ''
            },
            {
              id: 'notices' as TabType,
              label: 'নোটিশ বোর্ড',
              count: notices.length,
              badgeText: `${notices.length}`,
              icon: Bell,
              highlight: notices.some((n) => n.isPinned),
              desc: ''
            },
            {
              id: 'inquiries' as TabType,
              label: 'বার্তা ও অনুসন্ধান',
              count: contactMessages.length + generalPendingInquiries.length,
              badgeText: `${contactMessages.length + inquiries.length}`,
              icon: Inbox,
              highlight: contactMessages.length > 0 || generalPendingInquiries.length > 0,
              desc: ''
            },
            {
              id: 'recycle-bin' as TabType,
              label: 'রিসাইকেল বিন',
              count: recycleBin.length,
              badgeText: `${recycleBin.length}`,
              icon: Trash2,
              highlight: recycleBin.length > 0,
              desc: ''
            },
            {
              id: 'sub-admins' as TabType,
              label: 'সাব-এডমিন ও স্টাফ',
              count: subAdmins.length,
              badgeText: `${subAdmins.length}`,
              icon: UserCheck,
              desc: ''
            },
            {
              id: 'pricing' as TabType,
              label: 'মূল্য নির্ধারণ',
              count: null,
              badgeText: null,
              icon: BadgePercent,
              desc: ''
            },
            {
              id: 'services' as TabType,
              label: 'সেবাসমূহ',
              count: services.length,
              badgeText: `${services.length}`,
              icon: Briefcase,
              desc: ''
            },
            {
              id: 'gallery' as TabType,
              label: 'গ্যালারি',
              count: galleryItems.length,
              badgeText: `${galleryItems.length}`,
              icon: ImageIcon,
              desc: ''
            },
            {
              id: 'team' as TabType,
              label: 'পরিচালনা পর্ষদ',
              count: teamMembers.length,
              badgeText: `${teamMembers.length}`,
              icon: Users,
              desc: ''
            },
            {
              id: 'reviews' as TabType,
              label: 'রিভিউ',
              count: reviews.length,
              badgeText: `${reviews.length}`,
              icon: MessageSquareQuote,
              desc: ''
            },
            {
              id: 'prayers' as TabType,
              label: 'নামাজের সময়',
              count: null,
              badgeText: null,
              icon: Clock,
              desc: ''
            },
            {
              id: 'stats' as TabType,
              label: 'পরিসংখ্যান',
              count: null,
              badgeText: null,
              icon: BarChart3,
              desc: ''
            },
            {
              id: 'general' as TabType,
              label: 'সেটিংস',
              count: null,
              badgeText: null,
              icon: Settings,
              desc: ''
            }
          ];

          const permittedTabs = adminTabsList.filter((tab) => {
            if (isDeveloper) return true; // Developer has unrestricted access to all modules and tabs
            if (tab.id === 'sub-admins') {
              return !isEmployee; // সাব-এডমিন কর্মচারী আইডি তৈরি, এডিট ও ডিলিট করতে পারবেন (কর্মচারী ট্যাবটি দেখতে পাবেন না)
            }
            if (isEmployee) {
              const perms = activeSubAdmin?.permissions || [];
              return perms.includes('all') || perms.includes(tab.id);
            }
            return true;
          });

          const currentTab = permittedTabs.find((t) => t.id === activeTab) || permittedTabs[0];
          const CurrentIcon = currentTab?.icon || ShieldCheck;

          return (
            <div className={`flex flex-col lg:flex-row lg:items-start transition-all duration-300 ${isSidebarOpen ? 'lg:gap-4' : 'lg:gap-2.5'}`}>
              {/* Desktop Vertical Dark Sidebar with Smooth Arrow Hide/Show Toggle */}
              <div className="hidden lg:block sticky top-[86px] shrink-0 relative z-20">
                {isSidebarOpen ? (
                  <aside className="w-[236px] bg-[#0d221c] text-stone-200 rounded-2xl p-[10px] border border-[#DCB473]/25 shadow-lg max-h-[calc(100vh-5.75rem)] overflow-y-auto liquid-scroll-strip motion-tab-enter">
                    <div className="px-[8px] pt-[3px] pb-[8px] mb-[6px] border-b border-white/10 flex items-center justify-between gap-2">
                      <span className="text-[13.5px] font-extrabold tracking-wide text-[#DCB473] truncate">
                        ড্যাশবোর্ড মেনু
                      </span>
                      <div className="flex items-center gap-[6px] shrink-0">
                        <span className="text-[11.5px] font-mono text-stone-400">
                          {permittedTabs.length}
                        </span>
                        <button
                          type="button"
                          onClick={() => setIsSidebarOpen(false)}
                          title="সাইডবার হাইড করুন"
                          aria-label="সাইডবার হাইড করুন"
                          className="w-[24px] h-[24px] rounded-md bg-white/10 hover:bg-[#DCB473] text-[#DCB473] hover:text-[#0a1d17] border border-[#DCB473]/30 flex items-center justify-center transition-all duration-200 cursor-pointer"
                        >
                          <ChevronLeft className="w-[14px] h-[14px]" />
                        </button>
                      </div>
                    </div>
                    <div
                      ref={adminSidebarContainerRef}
                      className="relative flex flex-col gap-[3px]"
                      role="tablist"
                      aria-orientation="vertical"
                      aria-label="অ্যাডমিন সাইডবার নেভিগেশন"
                    >
                      <span
                        ref={adminSidebarPillRef}
                        aria-hidden="true"
                        className="liquid-pill-bg liquid-pill-glow"
                      />
                      {permittedTabs.map((tab) => {
                        const TabIcon = tab.icon;
                        const isActive = tab.id === activeTab;
                        return (
                          <button
                            key={tab.id}
                            type="button"
                            role="tab"
                            aria-selected={isActive}
                            data-liquid-active={isActive ? 'true' : undefined}
                            onClick={() => setActiveTab(tab.id as TabType)}
                            className={`relative z-10 w-full flex items-center justify-between gap-[6px] px-[10px] py-[8px] rounded-xl text-left text-[14px] font-bold transition-colors duration-200 cursor-pointer leading-snug ${
                              isActive
                                ? 'text-[#0a1d17]'
                                : 'text-stone-200/90 hover:text-white'
                            }`}
                          >
                            <span className="flex items-center gap-[8px] min-w-0">
                              <TabIcon
                                className={`w-[16px] h-[16px] shrink-0 transition-colors duration-200 ${
                                  isActive ? 'text-[#0a1d17]' : 'text-[#DCB473]/85'
                                }`}
                              />
                              <span className="truncate">{tab.label}</span>
                            </span>
                            {tab.count !== null && tab.count !== undefined && (
                              <span
                                className={`text-[11.5px] font-mono font-extrabold px-[6px] py-[2px] rounded-full leading-none shrink-0 transition-colors duration-200 ${
                                  isActive
                                    ? 'bg-[#0a1d17]/15 text-[#0a1d17]'
                                    : 'bg-white/10 text-stone-200'
                                }`}
                              >
                                {tab.count}
                              </span>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </aside>
                ) : (
                  <button
                    type="button"
                    onClick={() => setIsSidebarOpen(true)}
                    title="সাইডবার ওপেন করুন"
                    aria-label="সাইডবার ওপেন করুন"
                    className="w-[32px] h-[38px] rounded-xl bg-[#0d221c] hover:bg-[#163a30] text-[#DCB473] border border-[#DCB473]/40 shadow-md flex items-center justify-center transition-all duration-200 cursor-pointer"
                  >
                    <ChevronRight className="w-[16px] h-[16px]" />
                  </button>
                )}
              </div>

              {/* Main Admin Workspace Column */}
              <div className="flex-1 min-w-0">
                <div className="mb-5 relative lg:hidden">
                  {/* Mobile/Tablet Compact Navigation Bar */}
                  <div className="bg-white rounded-2xl shadow-sm border border-stone-200/90 p-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  {/* Left Label & Current Selection Indicator */}
                  <div className="flex items-center gap-3">
                    <div className="w-11 h-11 rounded-xl bg-gradient-to-br from-[#0f2922] to-[#164438] text-[#DCB473] flex items-center justify-center shadow-inner shrink-0">
                      <CurrentIcon className="w-5 h-5 text-[#DCB473]" />
                    </div>
                    <div>
                      <div className="text-[11px] font-bold text-stone-600 uppercase tracking-wider flex items-center gap-1.5">
                        <span>বিভাগ</span>
                        {currentTab?.badgeText && (
                          <span className="bg-[#DCB473]/20 text-[#0f2922] font-black text-[10px] px-2 py-0.5 rounded-full border border-[#DCB473]/40">
                            {currentTab.badgeText}
                          </span>
                        )}
                      </div>
                      <h2 className="text-base sm:text-lg font-black text-[#0f2922] leading-tight">
                        {currentTab?.label}
                      </h2>
                    </div>
                  </div>

                  {/* Dropdown Action Controls */}
                  <div className="flex items-center gap-2 w-full sm:w-auto">
                    {/* Native Select (super fast on mobile/touch screens) */}
                    <div className="relative flex-1 sm:w-64">
                      <select
                        aria-label="অ্যাডমিন বিভাগ নির্বাচন করুন"
                        value={activeTab}
                        onChange={(e) => {
                          setActiveTab(e.target.value as TabType);
                        }}
                        className="w-full appearance-none bg-stone-50 hover:bg-stone-100 text-stone-800 text-xs sm:text-sm font-bold py-2.5 pl-3.5 pr-10 rounded-xl border border-stone-300 focus:outline-none focus:ring-2 focus:ring-[#0f2922] focus:border-[#0f2922] cursor-pointer transition-colors"
                      >
                        {permittedTabs.map((tab) => (
                          <option key={tab.id} value={tab.id} className="py-1">
                            {tab.label} {tab.count !== null && tab.count !== undefined ? `(${tab.count})` : ''}
                          </option>
                        ))}
                      </select>
                      <div className="pointer-events-none absolute inset-y-0 right-0 flex items-center px-3 text-stone-500">
                        <ChevronDown className="w-4 h-4" />
                      </div>
                    </div>
                  </div>
                </div>

                {/* Horizontal Elastic Liquid-Pill Quick-Tab Bar (Mobile & Tablet) */}
                <div className="mt-3 pt-3 border-t border-stone-100 lg:hidden">
                  <div className="liquid-scroll-strip overflow-x-auto rounded-2xl bg-[#0d221c] p-1 border border-[#DCB473]/25">
                    <div
                      ref={adminTabsContainerRef}
                      className="relative inline-flex items-center gap-1 min-w-max"
                      role="tablist"
                      aria-label="অ্যাডমিন কুইক ট্যাব"
                    >
                      <span
                        ref={adminTabsPillRef}
                        aria-hidden="true"
                        className="liquid-pill-bg liquid-pill-glow"
                      />
                      {permittedTabs.map((tab) => {
                        const TabIcon = tab.icon;
                        const isActive = tab.id === activeTab;
                        return (
                          <button
                            key={tab.id}
                            type="button"
                            role="tab"
                            aria-selected={isActive}
                            data-liquid-active={isActive ? 'true' : undefined}
                            onClick={() => setActiveTab(tab.id as TabType)}
                            className={`relative z-10 inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold whitespace-nowrap shrink-0 transition-colors duration-200 cursor-pointer ${
                              isActive
                                ? 'text-[#0a1d17]'
                                : 'text-stone-200/90 hover:text-white'
                            }`}
                          >
                            <TabIcon
                              className={`w-3.5 h-3.5 shrink-0 transition-colors duration-200 ${
                                isActive ? 'text-[#0a1d17]' : 'text-[#DCB473]/85'
                              }`}
                            />
                            <span>{tab.label}</span>
                            {tab.count !== null && tab.count !== undefined && (
                              <span
                                className={`text-[10px] font-mono font-extrabold px-1.5 py-0.5 rounded-full leading-none transition-colors duration-200 ${
                                  isActive
                                    ? 'bg-[#0a1d17]/15 text-[#0a1d17]'
                                    : 'bg-white/10 text-stone-200'
                                }`}
                              >
                                {tab.count}
                              </span>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              </div>
            </div>

        {/* DUAL-CONTROL / SUB-ADMIN APPROVAL REQUESTS BANNER (Requirement 2) */}
        {(() => {
          const pendingRequests = subAdminApprovalRequests.filter((r) => r.status === 'pending');
          if (pendingRequests.length === 0) return null;

          return (
            <div className="mb-6 bg-gradient-to-r from-[#191e1d] to-[#122822] rounded-3xl p-5 sm:p-6 border-2 border-[#DCB473] shadow-lg animate-in fade-in duration-150 text-white">
              <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 pb-3 border-b border-stone-700 mb-4">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-2xl bg-[#DCB473] text-[#0f2922] flex items-center justify-center font-black shrink-0">
                    <ShieldAlert className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="font-extrabold text-base sm:text-lg text-[#DCB473] flex items-center gap-2">
                      <span>{isSubAdmin ? '🚨 অ্যাডমিন প্রেরিত অনুমোদনের অপেক্ষমাণ অনুরোধ' : '⏳ সাব-এডমিনের অনুমোদনের অপেক্ষমাণ অনুরোধসমূহ'}</span>
                      <span className="bg-rose-600 text-white text-xs px-2.5 py-0.5 rounded-full font-mono font-bold">
                        {pendingRequests.length}টি পেন্ডিং
                      </span>
                    </h3>
                    <p className="text-xs text-stone-300">
                      {isSubAdmin
                        ? 'সুপার অ্যাডমিন কর্তৃক পূর্বে অনুমোদিত তথ্য ডিলিট বা সম্পাদনা করার জন্য আপনার অনুমোদন চাওয়া হয়েছে।'
                        : 'অনুমোদিত হাজী বা হিসাব ডিলিট/পরিবর্তনের অনুরোধ সাব-এডমিনের কাছে সিদ্ধান্তের জন্য পাঠানো হয়েছে।'}
                    </p>
                  </div>
                </div>
              </div>

              <div className="space-y-3">
                {pendingRequests.map((req) => (
                  <div
                    key={req.id}
                    className="p-4 bg-white/10 backdrop-blur-xs rounded-2xl border border-white/20 flex flex-col md:flex-row items-start md:items-center justify-between gap-4"
                  >
                    <div className="space-y-1.5 flex-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span
                          className={`text-[11px] font-bold px-2.5 py-0.5 rounded-md ${
                            req.action === 'delete' ? 'bg-rose-600 text-white' : 'bg-blue-600 text-white'
                          }`}
                        >
                          {req.action === 'delete' ? '🗑️ মুছে ফেলার (Delete) অনুমোদন' : '✏️ তথ্য পরিবর্তনের (Edit) অনুমোদন'}
                        </span>
                        <span className="text-[11px] font-semibold bg-white/20 text-stone-200 px-2 py-0.5 rounded-md">
                          বিভাগ: {req.targetType === 'haji' ? 'হাজী ডাটাবেজ' : req.targetType === 'finance' ? 'হজ-ওমরাহ আয়-ব্যয়' : 'অফিস খরচ'}
                        </span>
                        <span className="text-[11px] text-[#DCB473] font-mono">তারিখ: {req.requestedAt}</span>
                      </div>

                      <h4 className="font-bold text-white text-sm sm:text-base leading-snug">{req.targetTitle}</h4>
                      <p className="text-xs text-stone-300">
                        অনুরোধকারী: <strong className="text-white">{req.requestedBy}</strong>
                      </p>
                      {req.details?.summary && (
                        <p className="text-xs text-amber-300 bg-black/30 p-2 rounded-xl font-mono leading-relaxed">
                          পরিবর্তনের সারসংক্ষেপ: {req.details.summary}
                        </p>
                      )}
                    </div>

                    {isSubAdmin || isDeveloper ? (
                      <div className="flex items-center gap-2 shrink-0 w-full md:w-auto">
                        <button
                          type="button"
                          onClick={() => approveAdminAction(req.id)}
                          className="flex-1 md:flex-none px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-xl text-xs flex items-center justify-center gap-1.5 shadow-md cursor-pointer transition-colors"
                        >
                          <CheckCircle className="w-4 h-4" />
                          <span>অনুমোদন করুন</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => rejectAdminAction(req.id)}
                          className="flex-1 md:flex-none px-3.5 py-2 bg-rose-600 hover:bg-rose-700 text-white font-bold rounded-xl text-xs flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                        >
                          <XCircle className="w-4 h-4" />
                          <span>প্রত্যাখ্যান</span>
                        </button>
                      </div>
                    ) : (
                      <div className="px-3.5 py-1.5 rounded-xl bg-amber-500/20 text-amber-300 border border-amber-400/40 text-xs font-bold shrink-0">
                        ⏳ সাব-এডমিনের সিদ্ধান্তের অপেক্ষায়
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          );
        })()}

        {/* Global Employee Access Level Banner */}
        {isEmployee && (
          <div className="mb-6 p-4 rounded-2xl bg-gradient-to-r from-[#0f2922] via-[#123846] to-[#0f2922] border-2 border-sky-400/50 text-white flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 shadow-md">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-sky-400/20 text-sky-200 border border-sky-300/40 flex items-center justify-center shrink-0">
                <Briefcase className="w-5 h-5 text-sky-300" />
              </div>
              <div>
                <span className="font-extrabold text-sm sm:text-base text-white">
                  কর্মচারী প্যানেল ({activeSubAdmin?.designation || 'স্টাফ'})
                </span>
              </div>
            </div>
          </div>
        )}

        {/* ======================================================== */}
        {/* ACTIVE ADMIN TAB VIEWPORT (Smooth Motion Transition)     */}
        {/* ======================================================== */}
        <div key={activeTab} className="motion-tab-enter">
        {/* ======================================================== */}
        {/* TAB 0: APPROVAL CENTER (অনুমোদন কেন্দ্র)                 */}
        {/* ======================================================== */}
        {activeTab === 'approvals' && (
          <div className="space-y-8 motion-stagger">
            {/* Summary Banner */}
            <div className="bg-gradient-to-r from-[#0f2922] to-[#164438] text-white p-5 sm:p-6 rounded-3xl shadow-sm border border-[#DCB473]/30 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
              <h2 className="text-xl sm:text-2xl font-bold">অনুমোদন কেন্দ্র</h2>

              <div className="bg-white/10 px-5 py-2.5 rounded-2xl border border-white/20 text-center shrink-0">
                <span className="block text-2xl font-extrabold text-[#DCB473]">{totalPendingCount}</span>
                <span className="text-[11px] text-stone-200">অপেক্ষমাণ</span>
              </div>
            </div>

            {((!isSubAdmin && !isEmployee) || isDeveloper) && (
              <AdminPasswordRecoveryPanel
                adminEmailHint={adminCredentials.email}
                compactWhenEmpty
                onToast={showToast}
              />
            )}

            {/* 0. DEDICATED ADMIN MODIFICATION & DELETION APPROVALS QUEUE (Requirement #5) */}
            <div className="bg-white rounded-3xl p-6 sm:p-8 border-2 border-amber-400 shadow-md space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-4 border-b border-stone-200 gap-3">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-2xl bg-amber-500/15 text-amber-700 border border-amber-300 flex items-center justify-center font-bold shrink-0">
                    <ShieldAlert className="w-5 h-5 text-amber-700" />
                  </div>
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <h3 className="text-base sm:text-lg font-bold text-[#0f2922]">
                        পরিবর্তন ও ডিলিট অনুমোদন
                      </h3>
                      <span className={`text-xs font-bold px-2.5 py-0.5 rounded-full border ${pendingAdminActionCount > 0 ? 'bg-amber-100 text-amber-900 border-amber-300' : 'bg-stone-100 text-stone-600 border-stone-200'}`}>
                        {pendingAdminActionCount}
                      </span>
                    </div>
                  </div>
                </div>

                {reviewedAdminActionRequests.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setShowApprovalHistory(!showApprovalHistory)}
                    className="px-3.5 py-1.5 bg-stone-100 hover:bg-stone-200 text-stone-700 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer self-start sm:self-auto"
                  >
                    <History className="w-3.5 h-3.5 text-stone-500" />
                    <span>{showApprovalHistory ? 'হিস্টোরি লুকান' : `অনুমোদন হিস্টোরি (${reviewedAdminActionRequests.length})`}</span>
                  </button>
                )}
              </div>

              {pendingAdminActionRequests.length === 0 ? (
                <div className="p-6 bg-emerald-50/50 rounded-2xl border border-emerald-200 text-center">
                  <div className="w-10 h-10 rounded-full bg-emerald-100 text-emerald-700 flex items-center justify-center mx-auto mb-2 shadow-2xs">
                    <CheckCircle2 className="w-5 h-5" />
                  </div>
                  <h4 className="font-bold text-sm text-emerald-950">কোনো অপেক্ষমাণ অনুমোদন নেই</h4>
                </div>
              ) : (
                <div className="space-y-3.5">
                  {pendingAdminActionRequests.map((req) => (
                    <div
                      key={req.id}
                      className="p-4 sm:p-5 rounded-2xl border-2 border-amber-300 bg-amber-50/40 hover:bg-amber-50/70 transition-all flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-xs"
                    >
                      <div className="space-y-1.5 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${
                              req.action === 'delete'
                                ? 'bg-rose-100 text-rose-800 border-rose-300'
                                : 'bg-blue-100 text-blue-800 border-blue-300'
                            }`}
                          >
                            {req.action === 'delete' ? 'মুছে ফেলার আবেদন (Delete)' : 'তথ্য সম্পাদনার আবেদন (Edit)'}
                          </span>
                          <span className="text-[10px] font-bold bg-white text-stone-700 px-2 py-0.5 rounded-full border border-stone-200">
                            বিভাগ: {req.targetDepartment || req.targetType}
                          </span>
                          <span className="text-[10px] text-stone-500">
                            আবেদনের তারিখ: {req.requestedAt} | প্রেরক: {req.requestedBy}
                          </span>
                        </div>

                        <h4 className="text-sm sm:text-base font-bold text-[#0f2922]">
                          {req.targetTitle}
                        </h4>

                        {req.reason && (
                          <div className="text-xs text-amber-950 bg-white/80 p-2 rounded-xl border border-amber-200 inline-block">
                            <strong>কারণ:</strong> {req.reason}
                          </div>
                        )}

                        {req.diffs && req.diffs.length > 0 && (
                          <span className="text-[11px] text-stone-500 block">
                            মোট {req.diffs.length}টি ফিল্ডে পরিবর্তন করা হয়েছে (বিস্তারিত দেখতে বাটনে ক্লিক করুন)
                          </span>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0 self-end sm:self-center">
                        <button
                          type="button"
                          onClick={() => {
                            setInspectingApprovalRequest(req);
                            setReviewNoteInput('');
                          }}
                          className="px-3.5 py-2 bg-[#0f2922] hover:bg-[#164438] text-[#DCB473] font-bold text-xs rounded-xl flex items-center gap-1.5 transition-colors cursor-pointer shadow-xs"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          <span>হিস্টোরি ও পরিবর্তন দেখুন</span>
                        </button>
                        {(isSubAdmin || isDeveloper) ? (
                          <>
                            <button
                              type="button"
                              onClick={() => approveAdminAction(req.id, 'সাব-এডমিন কর্তৃক অনুমোদিত')}
                              className="px-3.5 py-2 bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-xs rounded-xl flex items-center gap-1 cursor-pointer transition-colors shadow-xs"
                            >
                              <Check className="w-3.5 h-3.5" />
                              <span>অনুমোদন</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => rejectAdminAction(req.id, 'সাব-এডমিন কর্তৃক বাতিল করা হয়েছে')}
                              className="px-3 py-2 bg-rose-50 hover:bg-rose-100 text-rose-700 font-bold text-xs rounded-xl flex items-center gap-1 cursor-pointer transition-colors border border-rose-200"
                            >
                              <X className="w-3.5 h-3.5" />
                              <span>প্রত্যাখ্যান</span>
                            </button>
                          </>
                        ) : (
                          <span className="px-3 py-2 bg-amber-100 text-amber-900 font-bold text-xs rounded-xl border border-amber-300">
                            ⏳ সাব-এডমিনের অনুমোদনের অপেক্ষায়
                          </span>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {/* Approval History Drawer/Accordion */}
              {showApprovalHistory && reviewedAdminActionRequests.length > 0 && (
                <div className="mt-4 pt-4 border-t border-stone-200 space-y-2.5">
                  <h4 className="text-xs font-bold text-stone-700 flex items-center gap-1.5">
                    <History className="w-3.5 h-3.5 text-stone-500" />
                    <span>পূর্ববর্তী পর্যালোচনা অডিট লগ ({reviewedAdminActionRequests.length}টি):</span>
                  </h4>
                  <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
                    {reviewedAdminActionRequests.map((r) => (
                      <div
                        key={r.id}
                        className={`p-3 rounded-xl border text-xs flex items-center justify-between gap-3 ${
                          r.status === 'approved'
                            ? 'bg-emerald-50/60 border-emerald-200'
                            : 'bg-rose-50/60 border-rose-200'
                        }`}
                      >
                        <div className="space-y-0.5">
                          <div className="flex items-center gap-2">
                            <span
                              className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                                r.status === 'approved'
                                  ? 'bg-emerald-200 text-emerald-900'
                                  : 'bg-rose-200 text-rose-900'
                              }`}
                            >
                              {r.status === 'approved' ? 'অনুমোদিত' : 'প্রত্যাখ্যাত'}
                            </span>
                            <span className="font-bold text-stone-800">{r.targetTitle}</span>
                          </div>
                          <p className="text-[11px] text-stone-500">
                            পর্যালোচক: {r.reviewedBy || 'সাব-এডমিন'} | সময়: {r.reviewedAt} {r.reviewNote ? `| মন্তব্য: ${r.reviewNote}` : ''}
                          </p>
                        </div>
                        <span className="text-[10px] font-mono text-stone-400">{r.action === 'delete' ? 'ডিলিট' : 'এডিট'}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* 1. DEDICATED PENDING HAJI REGISTRATIONS SECTION */}
            <div className="bg-white rounded-3xl p-6 sm:p-8 border-2 border-[#DCB473]/60 shadow-md space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-4 border-b border-stone-200 gap-3">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-2xl bg-amber-500/15 text-amber-700 border border-amber-300 flex items-center justify-center font-bold shrink-0">
                    <Compass className="w-5 h-5 text-amber-700" />
                  </div>
                  <div className="flex items-center gap-2">
                    <h3 className="text-base sm:text-lg font-bold text-[#0f2922]">
                      পেন্ডিং হাজী নিবন্ধন
                    </h3>
                    <span className="text-xs font-bold bg-amber-100 text-amber-900 border border-amber-300 px-2.5 py-0.5 rounded-full">
                      {pendingHajiCount}
                    </span>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setActiveTab('haji-registrations')}
                  className="px-4 py-2 bg-gradient-to-r from-[#0f2922] to-[#1a4438] hover:from-[#14352c] hover:to-[#225749] text-[#DCB473] font-bold rounded-xl text-xs flex items-center gap-1.5 transition-all cursor-pointer shadow-xs shrink-0 self-start sm:self-auto"
                >
                  <Compass className="w-3.5 h-3.5" />
                  <span>সম্পূর্ণ হাজী রেজিস্ট্রি প্যানেল</span>
                  <ExternalLink className="w-3 h-3 text-stone-300" />
                </button>
              </div>

              {pendingHajis.length === 0 ? (
                <div className="p-8 bg-emerald-50/50 rounded-2xl border border-emerald-200 text-center">
                  <div className="w-12 h-12 rounded-full bg-emerald-100 text-emerald-700 flex items-center justify-center mx-auto mb-2 shadow-2xs">
                    <CheckCircle2 className="w-6 h-6" />
                  </div>
                  <h4 className="font-bold text-sm text-emerald-950">কোনো পেন্ডিং হাজী আবেদন নেই</h4>
                </div>
              ) : (
                <div className="space-y-4">
                  {pendingHajis.map((haji) => {
                    const displayUserId = haji.hajiUserId || haji.registrationRef || haji.phone;
                    const calculatedSubtotal = haji.subtotalAmount || haji.finalTotalAmount || 0;
                    const paid = Number(haji.paidAmount) || 0;
                    const due = haji.dueAmount !== undefined ? Number(haji.dueAmount) : Math.max(0, calculatedSubtotal - paid);

                    return (
                      <div
                        key={haji.id}
                        className="p-5 rounded-3xl bg-amber-50/40 border-2 border-amber-300/80 shadow-xs hover:shadow-md transition-all space-y-4"
                      >
                        {/* Top Bar: Photo, Name, Status, and Credentials */}
                        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-4 border-b border-amber-200/80">
                          <div className="flex items-start sm:items-center gap-3.5">
                            {haji.photoUrl ? (
                              <button
                                type="button"
                                onClick={() =>
                                  setPreviewDoc({
                                    url: haji.photoUrl!,
                                    title: 'হাজীর পাসপোর্ট সাইজ ছবি',
                                    hajiName: haji.nameBn || haji.name
                                  })
                                }
                                className="relative group cursor-pointer shrink-0"
                                title="ছবি বড় করে দেখুন"
                              >
                                <img
                                  src={haji.photoUrl}
                                  alt="হাজীর ছবি"
                                  className="w-14 aspect-[7/9] rounded-xl object-contain bg-stone-50 border-2 border-[#DCB473] shadow-xs group-hover:opacity-90 transition-opacity"
                                />
                                <span className="absolute inset-0 rounded-2xl bg-black/30 opacity-0 group-hover:opacity-100 flex items-center justify-center transition-opacity text-white text-[10px] font-bold">
                                  জুম
                                </span>
                              </button>
                            ) : (
                              <div className="w-14 h-14 rounded-2xl bg-[#0f2922] text-[#DCB473] flex items-center justify-center font-bold text-lg shadow-xs shrink-0">
                                <Compass className="w-7 h-7" />
                              </div>
                            )}

                            <div>
                              <div className="flex flex-wrap items-center gap-2">
                                <h4 className="text-base sm:text-lg font-bold text-[#0f2922]">
                                  {haji.nameBn || haji.name}
                                </h4>
                                {haji.nameEn && (
                                  <span className="text-xs font-mono font-semibold text-stone-600 bg-white px-2 py-0.5 rounded border border-stone-200">
                                    {haji.nameEn}
                                  </span>
                                )}
                                <span className="text-xs font-bold px-3 py-0.5 rounded-full bg-amber-100 text-amber-900 border border-amber-300 flex items-center gap-1 shadow-2xs">
                                  <Clock className="w-3.5 h-3.5 text-amber-700" />
                                  <span>পেন্ডিং (অনুমোদনের অপেক্ষায়)</span>
                                </span>
                              </div>

                              <div className="flex flex-wrap items-center gap-2 mt-1 text-xs text-stone-600">
                                <span className="font-semibold text-emerald-950 bg-emerald-100/70 px-2 py-0.5 rounded">
                                  {haji.serviceName || 'ওমরাহ/হজ্ব কাফেলা'}
                                </span>
                                {haji.selectedGroup && (
                                  <span className="font-semibold text-purple-900 bg-purple-100 px-2 py-0.5 rounded border border-purple-200">
                                    গ্রুপ: {haji.selectedGroup}
                                  </span>
                                )}
                                <span className="text-stone-400">•</span>
                                <span>আবেদনের তারিখ: {haji.date}</span>
                              </div>
                            </div>
                          </div>

                          {/* Login Credentials Box */}
                          <div className="bg-white p-3 rounded-2xl border border-stone-200 shadow-2xs flex flex-wrap items-center gap-3 shrink-0">
                            <div>
                              <span className="text-[10px] font-bold text-stone-500 block uppercase">হাজী ইউজার আইডি:</span>
                              <span className="font-mono font-bold text-emerald-900 text-xs sm:text-sm">
                                {displayUserId}
                              </span>
                            </div>
                            <div className="border-l border-stone-200 pl-3">
                              <span className="text-[10px] font-bold text-stone-500 block uppercase">পাসওয়ার্ড:</span>
                              <span className="font-mono font-bold text-stone-800 text-xs sm:text-sm">
                                {haji.hajiPassword || 'Haji12'}
                              </span>
                            </div>
                            {haji.registrationRef && (
                              <div className="border-l border-stone-200 pl-3">
                                <span className="text-[10px] font-bold text-stone-500 block uppercase">রেজিস্ট্রেশন রেফ:</span>
                                <span className="font-mono font-semibold text-[#b88e44] text-xs">
                                  {haji.registrationRef}
                                </span>
                              </div>
                            )}
                          </div>
                        </div>

                        {/* 4-Column Grid: Comprehensive Info */}
                        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
                          {/* Col 1: Contact */}
                          <div className="p-3 bg-white rounded-2xl border border-stone-200 space-y-1.5">
                            <span className="font-bold text-[#0f2922] block border-b border-stone-100 pb-1">
                              ১. ব্যক্তিগত ও যোগাযোগ
                            </span>
                            <div>
                              <span className="text-stone-500 block">মোবাইল নম্বর:</span>
                              <span className="font-mono font-bold text-stone-900">{haji.phone}</span>
                            </div>
                            {haji.guardianName && (
                              <div>
                                <span className="text-stone-500 block">অভিভাবকের নাম:</span>
                                <span className="font-semibold text-stone-800">
                                  {haji.guardianName}
                                  {haji.guardianRelation ? ` (${haji.guardianRelation})` : ''}
                                </span>
                              </div>
                            )}
                            {haji.guardianPhone && (
                              <div>
                                <span className="text-stone-500 block">অভিভাবকের মোবাইল:</span>
                                <span className="font-mono font-semibold text-stone-800">{haji.guardianPhone}</span>
                              </div>
                            )}
                            {haji.email && (
                              <div>
                                <span className="text-stone-500 block">ইমেইল:</span>
                                <span className="text-stone-800 truncate block">{haji.email}</span>
                              </div>
                            )}
                            {haji.dateOfBirth && (
                              <div>
                                <span className="text-stone-500 block">জন্ম তারিখ:</span>
                                <span className="font-mono text-stone-800">{haji.dateOfBirth}</span>
                              </div>
                            )}
                          </div>

                          {/* Col 2: Parents */}
                          <div className="p-3 bg-white rounded-2xl border border-stone-200 space-y-1.5">
                            <span className="font-bold text-[#0f2922] block border-b border-stone-100 pb-1">
                              ২. পিতা ও মাতার নাম
                            </span>
                            <div>
                              <span className="text-stone-500 block">পিতার নাম (বাংলা):</span>
                              <span className="font-semibold text-stone-900">{haji.fatherNameBn || 'দেওয়া হয়নি'}</span>
                            </div>
                            {haji.fatherNameEn && (
                              <div>
                                <span className="text-stone-500 block">পিতার নাম (ইংরেজি):</span>
                                <span className="font-mono text-stone-800">{haji.fatherNameEn}</span>
                              </div>
                            )}
                            <div>
                              <span className="text-stone-500 block">মাতার নাম (বাংলা):</span>
                              <span className="font-semibold text-stone-900">{haji.motherNameBn || 'দেওয়া হয়নি'}</span>
                            </div>
                            {haji.motherNameEn && (
                              <div>
                                <span className="text-stone-500 block">মাতার নাম (ইংরেজি):</span>
                                <span className="font-mono text-stone-800">{haji.motherNameEn}</span>
                              </div>
                            )}
                          </div>

                          {/* Col 3: Addresses & Identity */}
                          <div className="p-3 bg-white rounded-2xl border border-stone-200 space-y-1.5">
                            <span className="font-bold text-[#0f2922] block border-b border-stone-100 pb-1">
                              ৩. ঠিকানা ও পরিচয়পত্র
                            </span>
                            <div>
                              <span className="text-stone-500 block">বর্তমান ঠিকানা:</span>
                              <span className="text-stone-800 leading-tight block">
                                {haji.presentAddress || haji.district || 'দেওয়া হয়নি'}
                                {haji.presentPostCode && ` (পোস্ট: ${haji.presentPostCode})`}
                              </span>
                            </div>
                            {haji.permanentAddress && (
                              <div>
                                <span className="text-stone-500 block">স্থায়ী ঠিকানা:</span>
                                <span className="text-stone-700 leading-tight block">
                                  {haji.permanentAddress}
                                  {haji.permanentPostCode && ` (পোস্ট: ${haji.permanentPostCode})`}
                                </span>
                              </div>
                            )}
                            <div className="pt-1 border-t border-stone-100">
                              <span className="text-stone-500 block">NID নম্বর:</span>
                              <span className="font-mono font-bold text-stone-900">{haji.nidNo || 'নেই'}</span>
                            </div>
                            <div>
                              <span className="text-stone-500 block">পাসপোর্ট নম্বর:</span>
                              <span className="font-mono font-bold text-stone-900">{haji.passportNo || 'নেই'}</span>
                            </div>
                          </div>

                          {/* Col 4: Kafela Group Selection & Partners */}
                          <div className="p-3 bg-purple-50/60 rounded-2xl border border-purple-200 space-y-2">
                            <span className="font-bold text-purple-950 block border-b border-purple-200 pb-1">
                              ৪. কাফেলা গ্রুপ বরাদ্দ (Group Selection)
                            </span>

                            {/* Group Dropdown */}
                            <div>
                              <label className="text-[11px] font-bold text-stone-700 block mb-1">
                                কাফেলা গ্রুপ নির্বাচন করুন:
                              </label>
                              <select
                                value={haji.selectedGroup || ''}
                                disabled={!canEditRecord('approvals', haji.status === 'approved') && !canEditRecord('haji-registrations', haji.status === 'approved')}
                                onChange={(e) => assignHajiGroup(haji.id, e.target.value)}
                                className="w-full px-2.5 py-1.5 text-xs rounded-xl border border-purple-300 bg-white font-bold text-purple-950 focus:outline-none focus:ring-2 focus:ring-[#DCB473] cursor-pointer disabled:opacity-75 disabled:cursor-not-allowed shadow-2xs"
                              >
                                <option value="">-- গ্রুপ বরাদ্দ করুন --</option>
                                {kafelaGroups.map((grp) => (
                                  <option key={grp.id} value={grp.name}>
                                    {grp.name} ({grp.category || 'কাফেলা'})
                                  </option>
                                ))}
                              </select>
                              {haji.selectedGroup ? (
                                <span className="text-[10px] text-purple-900 font-bold mt-1 inline-block bg-purple-200/80 px-2 py-0.5 rounded border border-purple-300">
                                  ✓ নির্ধারিত: {haji.selectedGroup}
                                </span>
                              ) : (
                                <span className="text-[10px] text-amber-800 font-semibold mt-1 inline-block">
                                  ⚠️ এখনও কোনো গ্রুপ বরাদ্দ করা হয়নি
                                </span>
                              )}
                            </div>

                            <div>
                              <span className="text-stone-500 block">আবেদনে উল্লিখিত সহযাত্রী:</span>
                              <span className="font-bold text-stone-800">{haji.totalHajPartner || '০ জন (একক)'}</span>
                            </div>
                            {haji.partnerDetails && (
                              <div>
                                <span className="text-stone-500 block">সহযাত্রীদের নাম:</span>
                                <p className="text-[11px] text-stone-700 bg-white p-1.5 rounded border border-purple-200 leading-snug">
                                  {haji.partnerDetails}
                                </p>
                              </div>
                            )}
                          </div>
                        </div>

                        {/* Package & Payment Financial Bar */}
                        <div className="p-3.5 rounded-2xl bg-stone-900 text-white flex flex-col md:flex-row md:items-center justify-between gap-3 text-xs">
                          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                            <span className="text-[#DCB473] font-bold">প্যাকেজ: {haji.serviceName}</span>
                            {haji.roomPreference && <span>• রুম: {haji.roomPreference}</span>}
                            {haji.airfareOption && <span>• ফ্লাইট: {haji.airfareOption}</span>}
                            <span>• যাত্রী: {haji.travelersCount || 1} জন</span>
                          </div>

                          <div className="flex flex-wrap items-center gap-3 shrink-0 pt-2 md:pt-0 border-t md:border-t-0 border-stone-800">
                            <div>
                              <span className="text-[10px] text-stone-400 block">মোট প্রাক্কলিত খরচ:</span>
                              <span className="font-mono font-bold text-sm text-stone-100">
                                ৳ {calculatedSubtotal.toLocaleString('bn-BD')}
                              </span>
                            </div>
                            <div>
                              <span className="text-[10px] text-emerald-400 block">জমা দেওয়া হয়েছে:</span>
                              <span className="font-mono font-bold text-sm text-emerald-400">
                                ৳ {paid.toLocaleString('bn-BD')}
                              </span>
                            </div>
                            <div>
                              <span className="text-[10px] text-amber-400 block">অবশিষ্ট বকেয়া (Due):</span>
                              <span className="font-mono font-bold text-sm text-amber-300">
                                ৳ {due.toLocaleString('bn-BD')}
                              </span>
                            </div>
                            {haji.paymentReceiptUrl ? (
                              <button
                                type="button"
                                onClick={() =>
                                  setPreviewDoc({
                                    url: haji.paymentReceiptUrl!,
                                    title: 'টাকা জমার ব্যাংক স্লিপ / মানি রিসিট',
                                    hajiName: haji.nameBn || haji.name
                                  })
                                }
                                className="px-3 py-1.5 bg-emerald-700 hover:bg-emerald-800 text-white rounded-xl text-xs font-bold flex items-center gap-1 cursor-pointer transition-all shadow-xs"
                              >
                                <Receipt className="w-3.5 h-3.5 text-emerald-200" />
                                <span>টাকার রসিদ দেখুন</span>
                              </button>
                            ) : paid > 0 ? (
                              <span className="px-2.5 py-1 bg-stone-800 text-amber-200 border border-stone-700 rounded-xl text-xs font-bold">
                                অফিসে জমা
                              </span>
                            ) : null}
                          </div>
                        </div>

                        {/* Uploaded Documents Strip */}
                        {(haji.photoUrl || haji.signatureUrl || haji.nidDocUrl || haji.passportDocUrl || haji.paymentReceiptUrl) && (
                          <div className="p-2.5 bg-white rounded-2xl border border-stone-200 flex flex-wrap items-center gap-2 text-xs">
                            <span className="font-bold text-stone-700 flex items-center gap-1 mr-1">
                              <FileCheck className="w-3.5 h-3.5 text-emerald-700" />
                              সংযুক্ত ডকুমেন্টস:
                            </span>

                            {haji.photoUrl && (
                              <button
                                type="button"
                                onClick={() =>
                                  setPreviewDoc({
                                    url: haji.photoUrl!,
                                    title: 'হাজীর পাসপোর্ট সাইজ ছবি',
                                    hajiName: haji.nameBn || haji.name
                                  })
                                }
                                className="px-2.5 py-1 bg-stone-50 hover:bg-emerald-50 text-emerald-900 rounded-lg border border-emerald-200 font-medium flex items-center gap-1 cursor-pointer"
                              >
                                <Eye className="w-3 h-3 text-emerald-600" />
                                <span>ছবি</span>
                              </button>
                            )}

                            {haji.signatureUrl && (
                              <button
                                type="button"
                                onClick={() =>
                                  setPreviewDoc({
                                    url: haji.signatureUrl!,
                                    title: 'আবেদনকারীর স্বাক্ষর',
                                    hajiName: haji.nameBn || haji.name
                                  })
                                }
                                className="px-2.5 py-1 bg-stone-50 hover:bg-blue-50 text-blue-900 rounded-lg border border-blue-200 font-medium flex items-center gap-1 cursor-pointer"
                              >
                                <Eye className="w-3 h-3 text-blue-600" />
                                <span>স্বাক্ষর</span>
                              </button>
                            )}

                            {haji.nidDocUrl && (
                              <button
                                type="button"
                                onClick={() =>
                                  setPreviewDoc({
                                    url: haji.nidDocUrl!,
                                    title: 'জাতীয় পরিচয়পত্র (NID)',
                                    hajiName: haji.nameBn || haji.name
                                  })
                                }
                                className="px-2.5 py-1 bg-stone-50 hover:bg-amber-50 text-amber-900 rounded-lg border border-amber-200 font-medium flex items-center gap-1 cursor-pointer"
                              >
                                <Eye className="w-3 h-3 text-amber-600" />
                                <span>NID স্ক্যান</span>
                              </button>
                            )}

                            {haji.passportDocUrl && (
                              <button
                                type="button"
                                onClick={() =>
                                  setPreviewDoc({
                                    url: haji.passportDocUrl!,
                                    title: 'পাসপোর্ট স্ক্যান কপি',
                                    hajiName: haji.nameBn || haji.name
                                  })
                                }
                                className="px-2.5 py-1 bg-stone-50 hover:bg-purple-50 text-purple-900 rounded-lg border border-purple-200 font-medium flex items-center gap-1 cursor-pointer"
                              >
                                <Eye className="w-3 h-3 text-purple-600" />
                                <span>পাসপোর্ট স্ক্যান</span>
                              </button>
                            )}
                          </div>
                        )}

                        {/* Action Buttons: Approve, Edit, Delete */}
                        <div className="p-3 bg-white rounded-2xl border border-stone-200 flex flex-wrap items-center justify-between gap-3">
                          <div className="flex flex-wrap items-center gap-2">
                            {canApproveRecords ? (
                              <button
                                type="button"
                                onClick={() => updateInquiryStatus(haji.id, 'approved')}
                                className="px-4 py-2 bg-emerald-700 hover:bg-emerald-800 text-white font-bold rounded-xl text-xs flex items-center gap-1.5 transition-all shadow-sm cursor-pointer"
                              >
                                <CheckCircle2 className="w-4 h-4 text-emerald-200" />
                                <span>অনুমোদন করুন (Approve)</span>
                              </button>
                            ) : (
                              <span className="text-xs font-semibold text-amber-800 bg-amber-50 border border-amber-200 px-3 py-1.5 rounded-xl flex items-center gap-1">
                                <Clock className="w-3.5 h-3.5" />
                                <span>{isEmployee ? 'অ্যাডমিন অনুমোদনের অপেক্ষায়' : 'রিড-অনলি (শুধু দেখার অনুমতি)'}</span>
                              </span>
                            )}

                            <span className="text-[11px] text-stone-500">
                              💡 অনুমোদন করার সাথে সাথে হাজী তার ইউজার আইডি ও পাসওয়ার্ড দিয়ে ওয়েবসাইটে প্রবেশ করতে পারবেন।
                            </span>
                          </div>

                          <div className="flex items-center gap-2">
                            {canEditRecord('haji-registrations', false) && (
                              <button
                                type="button"
                                onClick={() => openInquiryModal(haji)}
                                className="px-3.5 py-2 bg-[#0f2922] hover:bg-[#184236] text-[#DCB473] font-bold rounded-xl text-xs flex items-center gap-1.5 cursor-pointer shadow-xs transition-colors"
                                title="সম্পূর্ণ তথ্য সম্পাদনা করুন"
                              >
                                <Edit3 className="w-3.5 h-3.5" />
                                <span>সম্পাদনা (Edit)</span>
                              </button>
                            )}
                            {canDeleteRecord('haji-registrations', false) && (
                              <button
                                type="button"
                                onClick={() => {
                                  requestConfirm({
                                    title: 'হাজী প্রাক-নিবন্ধন মুছে ফেলা',
                                    message: `আপনি কি নিশ্চিতভাবে "${haji.nameBn || haji.name}" এর আবেদনটি মুছে ফেলতে চান?`,
                                    confirmText: 'হ্যাঁ, মুছে ফেলুন',
                                    onConfirm: () => deleteInquiry(haji.id)
                                  });
                                }}
                                className="px-3 py-2 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 font-semibold rounded-xl text-xs flex items-center gap-1.5 cursor-pointer transition-colors"
                                title="আবেদন মুছে ফেলুন"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                                <span>মুছুন (Delete)</span>
                              </button>
                            )}
                            {!canEditRecord('haji-registrations', false) && !canDeleteRecord('haji-registrations', false) && (
                              <span className="text-[11px] text-stone-400">রিড-অনলি</span>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* 1.5. DEDICATED PENDING HAJI ONLINE PAYMENTS & MONEY RECEIPTS (Requirement #4) */}
            <div className="bg-white rounded-3xl p-6 sm:p-8 border-2 border-emerald-300/80 shadow-md space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-4 border-b border-stone-200 gap-3">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-2xl bg-emerald-500/15 text-emerald-700 border border-emerald-300 flex items-center justify-center font-bold shrink-0">
                    <Receipt className="w-5 h-5 text-emerald-700" />
                  </div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <h3 className="text-base sm:text-lg font-bold text-[#0f2922]">
                      পেন্ডিং পেমেন্ট অনুমোদন
                    </h3>
                    <span
                      className={`text-xs font-bold px-2.5 py-0.5 rounded-full border ${
                        pendingHajiPayments.length > 0
                          ? 'bg-amber-100 text-amber-900 border-amber-300'
                          : 'bg-stone-100 text-stone-600 border-stone-200'
                      }`}
                    >
                      {pendingHajiPayments.length}
                    </span>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setActiveTab('finance')}
                  className="px-4 py-2 bg-emerald-800 hover:bg-emerald-900 text-white font-bold rounded-xl text-xs flex items-center gap-1.5 transition-all cursor-pointer shadow-xs shrink-0 self-start sm:self-auto"
                >
                  <Calculator className="w-3.5 h-3.5 text-[#DCB473]" />
                  <span>হজ ও ওমরাহ্ আয়-ব্যয় লেজার</span>
                </button>
              </div>

              {pendingHajiPayments.length === 0 ? (
                <div className="p-6 bg-emerald-50/40 rounded-2xl border border-emerald-200 text-center">
                  <CheckCircle2 className="w-8 h-8 text-emerald-600 mx-auto mb-1.5" />
                  <p className="text-sm font-bold text-emerald-950">কোনো পেন্ডিং পেমেন্ট নেই</p>
                </div>
              ) : (
                <div className="space-y-3">
                  {pendingHajiPayments.map(({ record, payment }) => (
                    <div
                      key={`${record.id}-${payment.id}`}
                      className="p-4 sm:p-5 rounded-2xl border-2 border-amber-300 bg-amber-50/40 flex flex-col md:flex-row md:items-center justify-between gap-4 shadow-xs"
                    >
                      <div className="space-y-1.5 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-bold text-sm sm:text-base text-[#0f2922]">
                            {record.hajiNameBn || record.hajiName}
                          </span>
                          <span className="text-[11px] font-mono font-bold bg-white text-emerald-900 px-2 py-0.5 rounded border border-emerald-200">
                            {record.hajiUserId || record.registrationRef || record.phone}
                          </span>
                          <span className="text-[10px] font-bold px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-900 border border-amber-300">
                            ⏳ অ্যাপ্রুভালের অপেক্ষায় (Pending)
                          </span>
                        </div>
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-stone-600">
                          <span>
                            জমার পরিমাণ: <strong className="text-emerald-800 font-mono text-sm">৳ {Number(payment.amount || 0).toLocaleString('bn-BD')}</strong>
                          </span>
                          <span>• মাধ্যম: <strong className="uppercase">{payment.method}</strong></span>
                          <span>• তারিখ: <strong className="font-mono">{payment.date}</strong></span>
                          {payment.voucherNo && (
                            <span>• ভাউচার/ট্রিএক্স: <strong className="font-mono">{payment.voucherNo}</strong></span>
                          )}
                        </div>
                        {payment.note && (
                          <p className="text-xs text-stone-500 italic">মন্তব্য: {payment.note}</p>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        {payment.receiptDataUrl ? (
                          <button
                            type="button"
                            onClick={() =>
                              setPreviewDoc({
                                url: payment.receiptDataUrl!,
                                title: `মানি রিসিট (৳${Number(payment.amount || 0).toLocaleString('bn-BD')} • ${payment.voucherNo || payment.date})`,
                                hajiName: record.hajiNameBn || record.hajiName
                              })
                            }
                            className="px-3 py-2 bg-amber-100 hover:bg-amber-200 text-amber-950 font-bold rounded-xl text-xs flex items-center gap-1.5 border border-amber-300 cursor-pointer transition-colors"
                          >
                            <Eye className="w-3.5 h-3.5" />
                            <span>মানি রিসিট দেখুন</span>
                          </button>
                        ) : (
                          <span className="px-3 py-2 bg-stone-100 text-stone-700 border border-stone-300 rounded-xl text-xs font-bold">
                            অফিসে জমা
                          </span>
                        )}

                        {canApproveRecords ? (
                          <>
                            <button
                              type="button"
                              onClick={() => approvePilgrimPayment(record.id, payment.id)}
                              className="px-4 py-2 bg-emerald-700 hover:bg-emerald-800 text-white font-bold rounded-xl text-xs flex items-center gap-1.5 shadow-sm cursor-pointer transition-colors"
                            >
                              <Check className="w-3.5 h-3.5" />
                              <span>অনুমোদন করুন</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                rejectPilgrimPayment(record.id, payment.id, 'অ্যাডমিন কর্তৃক বাতিলকৃত');
                              }}
                              className="px-3.5 py-2 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 font-bold rounded-xl text-xs flex items-center gap-1 cursor-pointer transition-colors"
                            >
                              <X className="w-3.5 h-3.5" />
                              <span>বাতিল</span>
                            </button>
                          </>
                        ) : (
                          <span className="text-xs text-amber-800 bg-amber-50 border border-amber-200 px-3 py-1.5 rounded-xl font-semibold">
                            {isEmployee ? 'অ্যাডমিন অনুমোদনের অপেক্ষায়' : 'রিড-অনলি'}
                          </span>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* 2. GENERAL PENDING INQUIRIES SECTION (Non-Haji bookings) */}
            <div className="bg-white rounded-3xl p-6 sm:p-8 border border-stone-200 shadow-sm space-y-4">
              <div className="flex justify-between items-center border-b pb-3">
                <h3 className="font-bold text-lg text-[#0f2922] flex items-center gap-2">
                  <span>সাধারণ বুকিং ও অন্যান্য অনুসন্ধানসমূহ</span>
                  <span className="text-xs font-bold bg-amber-100 text-amber-800 px-2 py-0.5 rounded-full">
                    {generalPendingInquiries.length}
                  </span>
                </h3>
              </div>

              {generalPendingInquiries.length === 0 ? (
                <p className="text-xs text-stone-500 py-3">বর্তমানে কোনো সাধারণ বুকিং অনুরোধ অনুমোদনের অপেক্ষায় নেই।</p>
              ) : (
                <div className="space-y-3">
                  {generalPendingInquiries.map((inq) => (
                    <div
                      key={inq.id}
                      className="p-4 rounded-2xl bg-amber-50/60 border border-amber-300 flex flex-col md:flex-row justify-between items-start md:items-center gap-4"
                    >
                      <div className="space-y-1">
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-sm text-stone-900">{inq.name}</span>
                          <span className="font-mono text-xs font-bold text-[#0f2922] bg-white px-2 py-0.5 rounded-md border">
                            {inq.phone}
                          </span>
                          <span className="text-xs text-stone-400">({inq.date})</span>
                        </div>
                        <p className="text-xs text-stone-700">
                          <strong>সেবা:</strong> {inq.serviceName} | <strong>যাত্রী:</strong> {inq.travelers}
                        </p>
                        {inq.message && (
                          <p className="text-xs text-stone-600 bg-white p-2 rounded-lg border border-amber-200 max-w-xl">
                            &ldquo;{inq.message}&rdquo;
                          </p>
                        )}
                        {inq.adminNotes && (
                          <p className="text-[11px] text-emerald-800 bg-emerald-50 px-2 py-1 rounded border border-emerald-200">
                            <strong>এডমিন নোট:</strong> {inq.adminNotes}
                          </p>
                        )}
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        {(canApproveRecords || isSubAdmin) && (
                          <button
                            onClick={() => {
                              updateInquiryStatus(inq.id, 'approved');
                            }}
                            className="px-3.5 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-xl text-xs flex items-center gap-1 shadow-xs cursor-pointer"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>অনুমোদন করুন</span>
                          </button>
                        )}
                        {canEditRecord('approvals', false) && (
                          <button
                            onClick={() => openInquiryModal(inq)}
                            className="px-3 py-1.5 bg-stone-100 hover:bg-stone-200 text-stone-800 font-semibold rounded-xl text-xs flex items-center gap-1 cursor-pointer"
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                            <span>সম্পাদন</span>
                          </button>
                        )}
                        {canDeleteRecord('approvals', false) && (
                          <button
                            onClick={() => {
                              requestConfirm({
                                title: 'বুকিং মুছে ফেলা',
                                message: `আপনি কি "${inq.name}" এর বুকিং অনুরোধটি মুছে ফেলতে চান?`,
                                confirmText: 'হ্যাঁ, মুছে ফেলুন',
                                onConfirm: () => deleteInquiry(inq.id)
                              });
                            }}
                            className="p-1.5 bg-rose-50 hover:bg-rose-100 text-rose-600 rounded-xl cursor-pointer"
                            title="মুছুন"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                        {!(canApproveRecords || isSubAdmin) && !canEditRecord('approvals', false) && !canDeleteRecord('approvals', false) && (
                          <span className="text-xs font-semibold text-stone-400 bg-stone-100 px-3 py-1.5 rounded-xl">
                            রিড-অনলি মোড
                          </span>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Pending Reviews Section */}
            <div className="bg-white rounded-3xl p-6 sm:p-8 border border-stone-200 shadow-sm space-y-4">
              <div className="flex justify-between items-center border-b pb-3">
                <h3 className="font-bold text-lg text-[#0f2922] flex items-center gap-2">
                  <span>অনুমোদনের অপেক্ষায় গ্রাহক মতামত / রিভিউ</span>
                  <span className="text-xs font-bold bg-amber-100 text-amber-800 px-2 py-0.5 rounded-full">
                    {pendingReviewsCount}
                  </span>
                </h3>
              </div>

              {reviews.filter((r) => !r.isApproved).length === 0 ? (
                <p className="text-xs text-stone-500 py-3">বর্তমানে কোনো রিভিউ অনুমোদনের অপেক্ষায় নেই।</p>
              ) : (
                <div className="space-y-3">
                  {reviews
                    .filter((r) => !r.isApproved)
                    .map((rev) => (
                      <div
                        key={rev.id}
                        className="p-4 rounded-2xl bg-amber-50/60 border border-amber-300 flex flex-col md:flex-row justify-between items-start md:items-center gap-4"
                      >
                        <div className="space-y-1">
                          <div className="flex items-center gap-2">
                            <span className="font-bold text-sm text-stone-900">{rev.name}</span>
                            <span className="text-xs text-stone-500">({rev.location})</span>
                            <span className="text-xs text-amber-600 font-bold flex items-center">
                              ★ {rev.rating}/৫
                            </span>
                          </div>
                          <p className="text-xs text-stone-600">
                            <strong>প্যাকেজ:</strong> {rev.packageTaken}
                          </p>
                          <p className="text-xs text-stone-700 bg-white p-2 rounded-lg border border-amber-200 max-w-xl">
                            &ldquo;{rev.comment}&rdquo;
                          </p>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          {(canApproveRecords || isSubAdmin) && (
                            <button
                              onClick={() => {
                                toggleReviewApproval(rev.id);
                              }}
                              className="px-3.5 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-xl text-xs flex items-center gap-1 shadow-xs cursor-pointer"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              <span>অনুমোদন ও লাইভ করুন</span>
                            </button>
                          )}
                          {canEditRecord('reviews', false) && (
                            <button
                              onClick={() => openReviewModal(rev)}
                              className="px-3 py-1.5 bg-stone-100 hover:bg-stone-200 text-stone-800 font-semibold rounded-xl text-xs flex items-center gap-1 cursor-pointer"
                            >
                              <Edit2 className="w-3.5 h-3.5" />
                              <span>সম্পাদন</span>
                            </button>
                          )}
                          {canDeleteRecord('reviews', false) && (
                            <button
                              onClick={() => {
                                requestConfirm({
                                  title: 'রিভিউ মুছে ফেলা',
                                  message: `আপনি কি "${rev.name}" এর রিভিউটি মুছে ফেলতে চান?`,
                                  confirmText: 'হ্যাঁ, মুছে ফেলুন',
                                  onConfirm: () => deleteReview(rev.id)
                                });
                              }}
                              className="p-1.5 bg-rose-50 hover:bg-rose-100 text-rose-600 rounded-xl cursor-pointer"
                              title="মুছুন"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )}
                          {!(canApproveRecords || isSubAdmin) && !canEditRecord('reviews', false) && !canDeleteRecord('reviews', false) && (
                            <span className="text-xs font-semibold text-stone-400 bg-stone-100 px-3 py-1.5 rounded-xl">
                              রিড-অনলি মোড
                            </span>
                          )}
                        </div>
                      </div>
                    ))}
                </div>
              )}
            </div>

            {/* Unapproved / Hidden Services & Gallery Images */}
            {(unapprovedGalleryCount > 0 || unapprovedServicesCount > 0 || unapprovedTeamCount > 0) && (
              <div className="bg-white rounded-3xl p-6 sm:p-8 border border-stone-200 shadow-sm space-y-4">
                <h3 className="font-bold text-lg text-[#0f2922]">
                  অন্যান্য ড্রাফট / লুকানো আইটেম
                </h3>

                {unapprovedServicesCount > 0 && (
                  <div className="p-4 bg-stone-50 rounded-2xl border space-y-2">
                    <span className="text-xs font-bold text-stone-700">ড্রাফট সেবাসমূহ:</span>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {services
                        .filter((s) => s.isApproved === false)
                        .map((s) => (
                          <div
                            key={s.id}
                            className="p-3 bg-white border rounded-xl text-xs flex items-center justify-between gap-2 shadow-2xs"
                          >
                            <span className="font-semibold text-stone-900">{s.title}</span>
                            <div className="flex items-center gap-1.5">
                              {(canApproveRecords || isSubAdmin) && (
                                <button
                                  onClick={() => toggleServiceApproval(s.id)}
                                  className="px-2.5 py-1 bg-emerald-600 text-white rounded-lg font-bold text-[11px] cursor-pointer"
                                >
                                  অনুমোদন
                                </button>
                              )}
                              {canEditRecord('services', false) && (
                                <button
                                  onClick={() => openServiceModal(s)}
                                  className="p-1 bg-stone-100 text-stone-700 rounded-lg cursor-pointer"
                                  title="সম্পাদন"
                                >
                                  <Edit2 className="w-3.5 h-3.5" />
                                </button>
                              )}
                              {canDeleteRecord('services', false) && (
                                <button
                                  onClick={() => {
                                    requestConfirm({
                                      title: 'সেবা মুছে ফেলা',
                                      message: `আপনি কি "${s.title}" সেবাটি মুছে ফেলতে চান?`,
                                      confirmText: 'হ্যাঁ, মুছে ফেলুন',
                                      onConfirm: () => deleteService(s.id)
                                    });
                                  }}
                                  className="p-1 bg-rose-50 text-rose-600 rounded-lg cursor-pointer"
                                  title="মুছুন"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              )}
                              {!(canApproveRecords || isSubAdmin) && !canEditRecord('services', false) && !canDeleteRecord('services', false) && (
                                <span className="text-[10px] text-stone-400 font-semibold">রিড-অনলি</span>
                              )}
                            </div>
                          </div>
                        ))}
                    </div>
                  </div>
                )}

                {unapprovedGalleryCount > 0 && (
                  <div className="p-4 bg-stone-50 rounded-2xl border space-y-2">
                    <span className="text-xs font-bold text-stone-700">ড্রাফট গ্যালারি ছবি:</span>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {galleryItems
                        .filter((g) => g.isApproved === false)
                        .map((g) => (
                          <div
                            key={g.id}
                            className="p-3 bg-white border rounded-xl text-xs flex items-center justify-between gap-2 shadow-2xs"
                          >
                            <div className="flex items-center gap-2">
                              <img src={g.image} alt="" className="w-8 h-8 rounded-lg object-cover" />
                              <span className="font-semibold text-stone-900 line-clamp-1">{g.title}</span>
                            </div>
                            <div className="flex items-center gap-1.5">
                              {(canApproveRecords || isSubAdmin) && (
                                <button
                                  onClick={() => toggleGalleryApproval(g.id)}
                                  className="px-2.5 py-1 bg-emerald-600 text-white rounded-lg font-bold text-[11px] cursor-pointer"
                                >
                                  অনুমোদন
                                </button>
                              )}
                              {canEditRecord('gallery', false) && (
                                <button
                                  onClick={() => openGalleryModal(g)}
                                  className="p-1 bg-stone-100 text-stone-700 rounded-lg cursor-pointer"
                                >
                                  <Edit2 className="w-3.5 h-3.5" />
                                </button>
                              )}
                              {canDeleteRecord('gallery', false) && (
                                <button
                                  onClick={() => {
                                    requestConfirm({
                                      title: 'ছবি মুছে ফেলা',
                                      message: `আপনি কি "${g.title}" ছবিটি মুছে ফেলতে চান?`,
                                      confirmText: 'হ্যাঁ, মুছে ফেলুন',
                                      onConfirm: () => deleteGalleryItem(g.id)
                                    });
                                  }}
                                  className="p-1 bg-rose-50 text-rose-600 rounded-lg cursor-pointer"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              )}
                              {!(canApproveRecords || isSubAdmin) && !canEditRecord('gallery', false) && !canDeleteRecord('gallery', false) && (
                                <span className="text-[10px] text-stone-400 font-semibold">রিড-অনলি</span>
                              )}
                            </div>
                          </div>
                        ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Employee-Submitted Pending Finance Records, Office Expenses & Notices */}
            {(pendingFinanceRecords.length > 0 || pendingOfficeExpensesList.length > 0 || pendingNoticesList.length > 0) && (
              <div className="bg-white rounded-3xl p-6 sm:p-8 border-2 border-sky-300/70 shadow-sm space-y-5">
                <div className="flex items-center justify-between border-b pb-3">
                  <h3 className="font-bold text-lg text-[#0f2922] flex items-center gap-2">
                    <Clock className="w-5 h-5 text-sky-700" />
                    <span>কর্মচারীর দাখিলকৃত পেন্ডিং হিসাব ও নোটিশ অনুমোদন</span>
                    <span className="text-xs font-bold bg-amber-100 text-amber-900 px-2.5 py-0.5 rounded-full">
                      {pendingFinanceRecords.length + pendingOfficeExpensesList.length + pendingNoticesList.length} টি
                    </span>
                  </h3>
                </div>

                {pendingFinanceRecords.length > 0 && (
                  <div className="space-y-2">
                    <p className="text-xs font-bold text-stone-700">পেন্ডিং হাজী আয়-ব্যয় রেকর্ড ({pendingFinanceRecords.length}):</p>
                    <div className="space-y-2">
                      {pendingFinanceRecords.map((rec) => (
                        <div key={rec.id} className="p-3.5 bg-amber-50/50 border border-amber-200 rounded-2xl flex flex-wrap items-center justify-between gap-3 text-xs">
                          <div>
                            <span className="font-bold text-stone-900 text-sm">{rec.hajiNameBn || rec.hajiName}</span>
                            <span className="ml-2 px-2 py-0.5 rounded-full bg-white border border-stone-200 text-[10px] font-bold">
                              {rec.hajiType === 'umrah' ? 'ওমরাহ্' : 'মূল হজ'}
                            </span>
                            <div className="text-stone-600 mt-0.5">
                              ফোন: <b>{rec.phone}</b> · প্যাকেজ: ৳{Number(rec.finalTotalAmount || 0).toLocaleString('en-IN')}
                            </div>
                          </div>
                          <div className="flex items-center gap-2">
                            {canApproveRecords && (
                              <button
                                type="button"
                                onClick={() => approveHajiFinanceRecord(rec.id)}
                                className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-xl text-xs cursor-pointer"
                              >
                                অনুমোদন দিন
                              </button>
                            )}
                            {canDeleteRecord('finance', false) && (
                              <button
                                type="button"
                                onClick={() =>
                                  requestConfirm({
                                    title: 'পেন্ডিং হিসাব মুছবেন?',
                                    message: `আপনি কি "${rec.hajiName}" এর পেন্ডিং হিসাবটি মুছে ফেলতে চান?`,
                                    onConfirm: () => deleteHajiFinanceRecord(rec.id)
                                  })
                                }
                                className="p-1.5 bg-rose-50 hover:bg-rose-100 text-rose-600 rounded-xl cursor-pointer"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {pendingOfficeExpensesList.length > 0 && (
                  <div className="space-y-2">
                    <p className="text-xs font-bold text-stone-700">পেন্ডিং অন্যান্য আয় / অফিস ব্যয় ({pendingOfficeExpensesList.length}):</p>
                    <div className="space-y-2">
                      {pendingOfficeExpensesList.map((exp) => (
                        <div key={exp.id} className="p-3.5 bg-amber-50/50 border border-amber-200 rounded-2xl flex flex-wrap items-center justify-between gap-3 text-xs">
                          <div>
                            <span className="font-bold text-stone-900 text-sm">{exp.title}</span>
                            <span className={`ml-2 px-2 py-0.5 rounded-full text-[10px] font-bold ${exp.entryType === 'income' ? 'bg-emerald-100 text-emerald-800' : 'bg-rose-100 text-rose-800'}`}>
                              {exp.entryType === 'income' ? 'আয়' : 'ব্যয়'} · ৳{Number(exp.amount || 0).toLocaleString('en-IN')}
                            </span>
                            <div className="text-stone-500 mt-0.5">তারিখ: {exp.date} {exp.voucherNo ? `· ভাউচার: ${exp.voucherNo}` : ''}</div>
                          </div>
                          <div className="flex items-center gap-2">
                            {canApproveRecords && (
                              <button
                                type="button"
                                onClick={() => approveOfficeExpense(exp.id)}
                                className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-xl text-xs cursor-pointer"
                              >
                                অনুমোদন দিন
                              </button>
                            )}
                            {canDeleteRecord('finance', false) && (
                              <button
                                type="button"
                                onClick={() =>
                                  requestConfirm({
                                    title: 'পেন্ডিং এন্ট্রি মুছবেন?',
                                    message: `আপনি কি "${exp.title}" মুছে ফেলতে চান?`,
                                    onConfirm: () => deleteOfficeExpense(exp.id)
                                  })
                                }
                                className="p-1.5 bg-rose-50 hover:bg-rose-100 text-rose-600 rounded-xl cursor-pointer"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {pendingNoticesList.length > 0 && (
                  <div className="space-y-2">
                    <p className="text-xs font-bold text-stone-700">পেন্ডিং নোটিশ ও বিজ্ঞপ্তি ({pendingNoticesList.length}):</p>
                    <div className="space-y-2">
                      {pendingNoticesList.map((n) => (
                        <div key={n.id} className="p-3.5 bg-amber-50/50 border border-amber-200 rounded-2xl flex flex-wrap items-center justify-between gap-3 text-xs">
                          <div>
                            <span className="font-bold text-stone-900 text-sm">{n.title}</span>
                            <div className="text-stone-500 mt-0.5">তারিখ: {n.date} · {n.category}</div>
                          </div>
                          <div className="flex items-center gap-2">
                            {(canApproveRecords || isSubAdmin) && (
                              <button
                                type="button"
                                onClick={() => toggleNoticeApproval(n.id)}
                                className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-xl text-xs cursor-pointer"
                              >
                                অনুমোদন ও প্রকাশ করুন
                              </button>
                            )}
                            {canDeleteRecord('notices', false) && (
                              <button
                                type="button"
                                onClick={() =>
                                  requestConfirm({
                                    title: 'নোটিশ মুছবেন?',
                                    message: `আপনি কি "${n.title}" নোটিশটি মুছে ফেলতে চান?`,
                                    onConfirm: () => deleteNotice(n.id)
                                  })
                                }
                                className="p-1.5 bg-rose-50 hover:bg-rose-100 text-rose-600 rounded-xl cursor-pointer"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {/* ======================================================== */}
        {/* TAB: HAJJ & UMRAH INCOME & EXPENSE FINANCIAL LEDGER     */}
        {/* ======================================================== */}
        {activeTab === 'finance' && (
          <AdminFinanceManager />
        )}

        {/* ======================================================== */}
        {/* TAB: HAJI REGISTRATIONS MANAGEMENT                     */}
        {/* ======================================================== */}
        {activeTab === 'haji-registrations' && (
          <AdminHajiRegistrations />
        )}

        {/* ======================================================== */}
        {/* TAB: SUB-ADMINS MANAGEMENT                               */}
        {/* ======================================================== */}
        {activeTab === 'sub-admins' && (
          <AdminSubAdminManager />
        )}

        {/* ======================================================== */}
        {/* TAB: PRICING MANAGEMENT (Packages, Rooms, Flights, Etc.) */}
        {/* ======================================================== */}
        {activeTab === 'pricing' && (
          <AdminPricingManager />
        )}

        {/* ======================================================== */}
        {/* TAB 1: SERVICES MANAGEMENT (Approve, Edit, Delete)       */}
        {/* ======================================================== */}
        {activeTab === 'services' && (
          <div className="space-y-6">
            <div className="bg-white p-6 rounded-3xl border border-stone-200 shadow-sm flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
              <h2 className="text-xl font-bold text-[#0f2922]">সেবাসমূহ ({services.length})</h2>
              {canSubAdminAdd('services') && (
                <button
                  onClick={() => openServiceModal('new')}
                  className="px-4 py-2.5 bg-[#0f2922] text-[#DCB473] hover:bg-[#184236] font-bold rounded-xl text-xs sm:text-sm flex items-center gap-2 shadow-sm cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  <span>নতুন সেবা যুক্ত করুন</span>
                </button>
              )}
            </div>

            {/* List of Services with Approval, Edit, Delete */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {services.map((svc) => (
                <div
                  key={svc.id}
                  className={`bg-white p-5 rounded-2xl border shadow-xs flex flex-col justify-between transition-all ${
                    svc.isApproved === false ? 'border-amber-300 bg-amber-50/20' : 'border-stone-200'
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between mb-2">
                      <div className="flex items-center gap-2 flex-wrap">
                        <h3 className="font-bold text-stone-900 text-base">{svc.title}</h3>
                        {svc.isApproved === false ? (
                          <span className="text-[10px] bg-amber-100 text-amber-800 font-bold px-2 py-0.5 rounded-full flex items-center gap-1">
                            <EyeOff className="w-2.5 h-2.5" />
                            <span>অননুমোদিত (ড্রাফট)</span>
                          </span>
                        ) : (
                          <span className="text-[10px] bg-emerald-100 text-emerald-800 font-bold px-2 py-0.5 rounded-full flex items-center gap-1">
                            <Eye className="w-2.5 h-2.5" />
                            <span>অনুমোদিত ও লাইভ</span>
                          </span>
                        )}
                        <EditLogBadge targetId={svc.id} targetTitle={svc.title} compact />
                      </div>
                      {svc.badge && (
                        <span className="text-[10px] bg-[#DCB473]/20 text-[#0f2922] font-bold px-2 py-0.5 rounded-full">
                          {svc.badge}
                        </span>
                      )}
                    </div>

                    {svc.subtitle && <p className="text-xs text-[#b88e44] font-semibold mb-2">{svc.subtitle}</p>}
                    <p className="text-xs text-stone-600 line-clamp-2 mb-3">{svc.shortDesc}</p>
                    <ul className="text-[11px] text-stone-500 space-y-1 mb-4">
                      {svc.features.slice(0, 3).map((f, i) => (
                        <li key={i}>• {f}</li>
                      ))}
                    </ul>
                  </div>

                  {/* Action Controls: Approve, Edit, Delete */}
                  {((canApproveRecords || isSubAdmin) || canEditRecord('services', svc.isApproved !== false) || canDeleteRecord('services', svc.isApproved !== false)) ? (
                    <div className="pt-3 border-t flex items-center justify-between gap-2">
                      {(canApproveRecords || isSubAdmin) ? (
                        <button
                          onClick={() => toggleServiceApproval(svc.id)}
                          className={`px-3 py-1.5 text-xs font-bold rounded-lg flex items-center gap-1 cursor-pointer ${
                            svc.isApproved === false
                              ? 'bg-emerald-600 text-white hover:bg-emerald-700'
                              : 'bg-stone-100 text-stone-700 hover:bg-amber-100 hover:text-amber-900'
                          }`}
                        >
                          {svc.isApproved === false ? (
                            <>
                              <CheckCircle2 className="w-3 h-3" />
                              <span>অনুমোদন দিন</span>
                            </>
                          ) : (
                            <>
                              <EyeOff className="w-3 h-3" />
                              <span>ড্রাফট করুন</span>
                            </>
                          )}
                        </button>
                      ) : <span />}

                      <div className="flex gap-2">
                        {canEditRecord('services', svc.isApproved !== false) && (
                          <button
                            onClick={() => openServiceModal(svc)}
                            className="px-3 py-1.5 text-xs font-semibold bg-stone-100 hover:bg-stone-200 text-stone-700 rounded-lg flex items-center gap-1 cursor-pointer"
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                            <span>সম্পাদন</span>
                          </button>
                        )}

                        {canDeleteRecord('services', svc.isApproved !== false) && (
                          <button
                            onClick={() => {
                              requestConfirm({
                                title: 'সেবা মুছে ফেলা',
                                message: `আপনি কি "${svc.title}" সেবাটি মুছে ফেলতে চান?`,
                                confirmText: 'হ্যাঁ, মুছে ফেলুন',
                                onConfirm: () => deleteService(svc.id)
                              });
                            }}
                            className="px-3 py-1.5 text-xs font-semibold bg-rose-50 hover:bg-rose-100 text-rose-600 rounded-lg flex items-center gap-1 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span>মুছুন</span>
                          </button>
                        )}
                      </div>
                    </div>
                  ) : (
                    <div className="pt-3 border-t text-right">
                      <span className="text-xs font-semibold text-stone-500 bg-stone-100 px-2.5 py-1 rounded-lg inline-flex items-center gap-1">
                        <Lock className="w-3 h-3" />
                        <span>{isEmployee && svc.isApproved !== false ? 'অ্যাডমিন অনুমোদিত (শুধু ভিউ)' : 'সাব-এডমিন (রিড-অনলি)'}</span>
                      </span>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        {/* ======================================================== */}
        {/* TAB 2: GALLERY MANAGEMENT (Approve, Edit, Delete)        */}
        {/* ======================================================== */}
        {activeTab === 'gallery' && (
          <div className="space-y-6">
            <div className="bg-white p-6 rounded-3xl border border-stone-200 shadow-sm flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
              <h2 className="text-xl font-bold text-[#0f2922]">গ্যালারি ({galleryItems.length})</h2>

              {canSubAdminAdd('gallery') && (
                <button
                  onClick={() => openGalleryModal('new')}
                  className="px-4 py-2.5 bg-[#0f2922] text-[#DCB473] hover:bg-[#184236] font-bold rounded-xl text-xs sm:text-sm flex items-center gap-2 shadow-sm cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  <span>নতুন ছবি যোগ করুন</span>
                </button>
              )}
            </div>

            {/* Editable Photo Gallery Page Title & Subtitle */}
            <form
              onSubmit={handleSaveGalleryHeaderTexts}
              className="bg-white p-5 sm:p-6 rounded-3xl border border-stone-200 shadow-sm space-y-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-stone-100">
                <div>
                  <h3 className="text-base font-bold text-[#0f2922] flex items-center gap-2">
                    <Edit2 className="w-4 h-4 text-[#DCB473]" />
                    <span>ফটো গ্যালারি পাতার শিরোনাম ও বিবরণ এডিট করুন</span>
                  </h3>
                  <p className="text-xs text-stone-500 mt-0.5">
                    এখানে পরিবর্তন করে সংরক্ষণ করলে ওয়েবসাইটের ফটো গ্যালারি পাতার উপরের লেখাগুলো সরাসরি আপডেট হয়ে যাবে।
                  </p>
                </div>
                {(canSubAdminEdit('gallery') || canSubAdminEdit('general')) && (
                  <button
                    type="submit"
                    disabled={isSavingGalleryHeader}
                    className="px-4 py-2 bg-[#0f2922] hover:bg-[#184236] text-[#DCB473] font-bold rounded-xl text-xs flex items-center gap-1.5 shadow-sm cursor-pointer disabled:opacity-60"
                  >
                    <Check className="w-4 h-4" />
                    <span>{isSavingGalleryHeader ? 'সংরক্ষণ হচ্ছে...' : 'লেখা সংরক্ষণ করুন'}</span>
                  </button>
                )}
              </div>

              <div className="grid grid-cols-1 gap-3.5">
                <div>
                  <label className="block text-xs font-bold text-stone-700 mb-1.5">
                    গ্যালারির মূল শিরোনাম (Heading)
                  </label>
                  <input
                    type="text"
                    required
                    disabled={!canSubAdminEdit('gallery') && !canSubAdminEdit('general')}
                    value={galleryTitleDraft}
                    onChange={(e) => setGalleryTitleDraft(e.target.value)}
                    placeholder="যেমন: পবিত্র তীর্থযাত্রার স্মরণীয় মুহূর্তসমূহ"
                    className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-stone-300 focus:outline-none focus:ring-2 focus:ring-[#DCB473] disabled:bg-stone-50"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-stone-700 mb-1.5">
                    গ্যালারির বিবরণ (Subtitle / Description)
                  </label>
                  <textarea
                    rows={2}
                    disabled={!canSubAdminEdit('gallery') && !canSubAdminEdit('general')}
                    value={galleryTextDraft}
                    onChange={(e) => setGalleryTextDraft(e.target.value)}
                    placeholder="ফটো গ্যালারির সংক্ষিপ্ত বিবরণ লিখুন..."
                    className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-stone-300 focus:outline-none focus:ring-2 focus:ring-[#DCB473] disabled:bg-stone-50"
                  />
                </div>
              </div>
            </form>

            {/* Gallery Grid with Approve/Unapprove, Edit, Delete */}
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
              {galleryItems.map((item) => (
                <div
                  key={item.id}
                  className={`bg-white rounded-2xl overflow-hidden border shadow-xs group relative flex flex-col justify-between transition-all ${
                    item.isApproved === false ? 'border-amber-300 bg-amber-50/20' : 'border-stone-200'
                  }`}
                >
                  <div className="relative aspect-4/3 overflow-hidden bg-stone-100">
                    <img src={item.image} alt={item.title} className="w-full h-full object-cover" />

                    <div className="absolute top-2 left-2 flex gap-1">
                      {item.isApproved === false ? (
                        <span className="text-[10px] bg-amber-600 text-white font-bold px-2 py-0.5 rounded-md shadow">
                          অননুমোদিত
                        </span>
                      ) : (
                        <span className="text-[10px] bg-emerald-600 text-white font-bold px-2 py-0.5 rounded-md shadow">
                          অনুমোদিত
                        </span>
                      )}
                    </div>

                    {(canEditRecord('gallery', item.isApproved !== false) || canDeleteRecord('gallery', item.isApproved !== false)) && (
                      <div className="absolute top-2 right-2 flex items-center gap-1">
                        {canEditRecord('gallery', item.isApproved !== false) && (
                          <button
                            onClick={() => openGalleryModal(item)}
                            className="p-1.5 bg-white/90 hover:bg-white text-stone-800 rounded-lg shadow-md cursor-pointer"
                            title="সম্পাদন করুন"
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                          </button>
                        )}

                        {canDeleteRecord('gallery', item.isApproved !== false) && (
                          <button
                            onClick={() => {
                              requestConfirm({
                                title: 'ছবি মুছে ফেলা',
                                message: `আপনি কি "${item.title}" ছবিটি মুছে ফেলতে চান?`,
                                confirmText: 'হ্যাঁ, মুছে ফেলুন',
                                onConfirm: () => deleteGalleryItem(item.id)
                              });
                            }}
                            className="p-1.5 bg-rose-600 hover:bg-rose-700 text-white rounded-lg shadow-md cursor-pointer"
                            title="মুছুন"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    )}
                  </div>

                  <div className="p-3">
                    <div className="flex items-center justify-between gap-1.5">
                      <h4 className="font-bold text-xs text-stone-800 line-clamp-1">{item.title}</h4>
                      <EditLogBadge targetId={item.id} targetTitle={item.title} compact />
                    </div>
                    <div className="flex items-center justify-between mt-1">
                      <span className="text-[10px] text-[#b88e44] font-medium">{item.category}</span>
                      {(canApproveRecords || isSubAdmin) ? (
                        <button
                          onClick={() => toggleGalleryApproval(item.id)}
                          className="text-[11px] font-bold text-stone-600 hover:text-[#0f2922] underline cursor-pointer"
                        >
                          {item.isApproved === false ? 'অনুমোদন দিন' : 'লুকিয়ে রাখুন'}
                        </button>
                      ) : (
                        <span className="text-[10px] text-stone-400 font-semibold inline-flex items-center gap-1">
                          <Lock className="w-2.5 h-2.5" />
                          <span>{isEmployee && item.isApproved !== false ? 'অনুমোদিত' : 'রিড-অনলি'}</span>
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* ======================================================== */}
        {/* TAB 3: TEAM MANAGEMENT (Approve, Edit, Delete)           */}
        {/* ======================================================== */}
        {activeTab === 'team' && (
          <div className="space-y-6">
            <div className="bg-white p-6 rounded-3xl border border-stone-200 shadow-sm flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
              <h2 className="text-xl font-bold text-[#0f2922]">পরিচালনা পর্ষদ ({teamMembers.length})</h2>
              {canSubAdminAdd('team') && (
                <button
                  onClick={() => openTeamModal('new')}
                  className="px-4 py-2.5 bg-[#0f2922] text-[#DCB473] hover:bg-[#184236] font-bold rounded-xl text-xs sm:text-sm flex items-center gap-2 shadow-sm cursor-pointer shrink-0"
                >
                  <Plus className="w-4 h-4" />
                  <span>নতুন সদস্য যুক্ত করুন</span>
                </button>
              )}
            </div>

            {/* Team Grid with Message Preview, Approve, Edit, Delete */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {teamMembers.map((member) => {
                const directorMsg = (member.message ?? member.bio ?? '').trim();
                const canToggleVisibility = canApproveRecords || isSubAdmin;
                return (
                  <div
                    key={member.id}
                    className={`bg-white rounded-2xl p-4 border shadow-xs flex flex-col justify-between gap-3 ${
                      member.isApproved === false ? 'border-amber-300 bg-amber-50/20' : 'border-stone-200'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <img
                          src={member.image}
                          alt={member.name}
                          referrerPolicy="no-referrer"
                          className="w-14 h-14 rounded-xl object-cover object-top border border-stone-200 shrink-0"
                        />
                        <div className="min-w-0">
                          <h4 className="font-bold text-sm text-stone-900 truncate">{member.name}</h4>
                          <p className="text-xs text-[#b88e44] font-semibold truncate">{member.role}</p>
                          <div className="flex items-center gap-2 flex-wrap mt-0.5 text-[11px] text-stone-500">
                            <span>{member.isApproved === false ? 'ড্রাফট / লুকানো' : 'অনুমোদিত'}</span>
                            {member.phone && (
                              <span className="font-mono text-stone-600 truncate">• {member.phone}</span>
                            )}
                            <EditLogBadge targetId={member.id} targetTitle={member.name} compact />
                          </div>
                        </div>
                      </div>

                      {(canToggleVisibility || canEditRecord('team', member.isApproved !== false) || canDeleteRecord('team', member.isApproved !== false)) ? (
                        <div className="flex items-center gap-1 shrink-0">
                          {canToggleVisibility && (
                            <button
                              onClick={() => toggleTeamApproval(member.id)}
                              className="p-2 rounded-lg text-stone-500 hover:bg-emerald-50 hover:text-emerald-700 cursor-pointer transition-colors"
                              title={member.isApproved === false ? 'দৃশ্যমান করুন' : 'লুকান'}
                            >
                              {member.isApproved === false ? (
                                <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                              ) : (
                                <EyeOff className="w-4 h-4" />
                              )}
                            </button>
                          )}
                          {canEditRecord('team', member.isApproved !== false) && (
                            <button
                              onClick={() => openTeamModal(member)}
                              className="p-2 rounded-lg text-stone-600 hover:bg-stone-100 hover:text-[#0f2922] cursor-pointer transition-colors"
                              title="তথ্য ও বার্তা সম্পাদন"
                            >
                              <Edit2 className="w-4 h-4" />
                            </button>
                          )}
                          {canDeleteRecord('team', member.isApproved !== false) && (
                            <button
                              onClick={() => {
                                requestConfirm({
                                  title: 'সদস্য মুছে ফেলা',
                                  message: `আপনি কি "${member.name}" কে পরিচালনা পর্ষদ থেকে মুছে ফেলতে চান?`,
                                  confirmText: 'হ্যাঁ, মুছে ফেলুন',
                                  onConfirm: () => deleteTeamMember(member.id)
                                });
                              }}
                              className="p-2 rounded-lg text-rose-500 hover:bg-rose-50 hover:text-rose-700 cursor-pointer transition-colors"
                              title="মুছুন"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                      ) : (
                        <span className="text-[10px] text-stone-400 font-semibold inline-flex items-center gap-1 shrink-0">
                          <Lock className="w-3 h-3" />
                          <span>{isEmployee && member.isApproved !== false ? 'অনুমোদিত' : 'রিড-অনলি'}</span>
                        </span>
                      )}
                    </div>

                    {/* Director Message ("বার্তা") Preview */}
                    <div className="rounded-xl bg-[#FAF8F5] border border-stone-200/80 px-3 py-2.5">
                      <span className="block text-[10px] font-bold uppercase tracking-wider text-[#a67c33] mb-1">
                        পরিচালকের বার্তা
                      </span>
                      {directorMsg ? (
                        <p className="text-xs text-stone-700 leading-relaxed line-clamp-2">
                          {directorMsg}
                        </p>
                      ) : (
                        <p className="text-xs text-stone-400 italic">
                          কোনো বার্তা যুক্ত করা হয়নি — সম্পাদন করে বার্তা লিখুন
                        </p>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* ======================================================== */}
        {/* TAB 4: REVIEWS & TESTIMONIALS (Approve, Edit, Delete)     */}
        {/* ======================================================== */}
        {activeTab === 'reviews' && (
          <div className="space-y-6">
            <div className="bg-white p-6 rounded-3xl border border-stone-200 shadow-sm flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
              <h2 className="text-xl font-bold text-[#0f2922]">রিভিউ ({reviews.length})</h2>
              {canSubAdminAdd('reviews') && (
                <button
                  onClick={() => openReviewModal('new')}
                  className="px-4 py-2.5 bg-[#0f2922] text-[#DCB473] hover:bg-[#184236] font-bold rounded-xl text-xs sm:text-sm flex items-center gap-2 cursor-pointer shadow-sm"
                >
                  <Plus className="w-4 h-4" />
                  <span>নতুন রিভিউ যোগ করুন</span>
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {reviews.map((rev) => (
                <div
                  key={rev.id}
                  className={`bg-white p-5 rounded-2xl border shadow-xs flex flex-col justify-between ${
                    rev.isApproved ? 'border-stone-200' : 'border-amber-400 bg-amber-50/25'
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between gap-2 flex-wrap mb-2">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-bold text-sm text-stone-900">{rev.name}</span>
                        <EditLogBadge targetId={rev.id} targetTitle={rev.name} compact />
                      </div>
                      <span className="text-xs text-amber-500 font-bold">★ {rev.rating}/৫</span>
                    </div>
                    <p className="text-xs text-stone-500 mb-1">{rev.location} | {rev.packageTaken}</p>
                    <p className="text-xs text-stone-700 bg-stone-50 p-3 rounded-xl border mb-3">
                      &ldquo;{rev.comment}&rdquo;
                    </p>
                  </div>

                  {((canApproveRecords || isSubAdmin) || canEditRecord('reviews', rev.isApproved) || canDeleteRecord('reviews', rev.isApproved)) ? (
                    <div className="pt-3 border-t flex items-center justify-between">
                      {(canApproveRecords || isSubAdmin) ? (
                        <button
                          onClick={() => toggleReviewApproval(rev.id)}
                          className="text-xs font-bold text-stone-700 hover:text-emerald-700 flex items-center gap-1 cursor-pointer"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>{rev.isApproved ? 'লুকিয়ে রাখুন' : 'অনুমোদন দিন'}</span>
                        </button>
                      ) : <span />}

                      <div className="flex gap-2">
                        {canEditRecord('reviews', rev.isApproved) && (
                          <button
                            onClick={() => openReviewModal(rev)}
                            className="p-1.5 text-xs text-stone-600 hover:text-stone-900 border rounded-lg cursor-pointer"
                            title="সম্পাদন"
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                        {canDeleteRecord('reviews', rev.isApproved) && (
                          <button
                            onClick={() => {
                              requestConfirm({
                                title: 'রিভিউ মুছে ফেলা',
                                message: `আপনি কি "${rev.name}" এর রিভিউটি মুছে ফেলতে চান?`,
                                confirmText: 'হ্যাঁ, মুছে ফেলুন',
                                onConfirm: () => deleteReview(rev.id)
                              });
                            }}
                            className="p-1.5 text-xs text-rose-600 hover:text-rose-800 bg-rose-50 rounded-lg cursor-pointer"
                            title="মুছুন"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  ) : (
                    <div className="pt-3 border-t text-right">
                      <span className="text-xs font-semibold text-stone-500 bg-stone-100 px-2.5 py-1 rounded-lg inline-flex items-center gap-1">
                        <Lock className="w-3 h-3" />
                        <span>{isEmployee && rev.isApproved ? 'অ্যাডমিন অনুমোদিত (শুধু ভিউ)' : 'সাব-এডমিন (রিড-অনলি)'}</span>
                      </span>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        {/* ======================================================== */}
        {/* TAB 5: INBOX (INQUIRIES & CONTACT MESSAGES)              */}
        {/* ======================================================== */}
        {activeTab === 'inquiries' && (
          <div className="space-y-8">
            {((!isSubAdmin && !isEmployee) || isDeveloper) && (
              <AdminPasswordRecoveryPanel
                adminEmailHint={adminCredentials.email}
                onToast={showToast}
              />
            )}

            {/* Inquiries */}
            <div className="bg-white p-6 sm:p-8 rounded-3xl border border-stone-200 shadow-sm space-y-4">
              <div className="flex justify-between items-center border-b pb-4">
                <h2 className="text-xl font-bold text-[#0f2922]">
                  অনুসন্ধান তালিকা ({inquiries.length})
                </h2>
              </div>

              {inquiries.length === 0 ? (
                <p className="text-center py-6 text-stone-400 text-sm">কোনো অনুসন্ধান অনুরোধ নেই।</p>
              ) : (
                <div className="space-y-3">
                  {inquiries.map((inq) => (
                    <div
                      key={inq.id}
                      className={`p-4 rounded-2xl border flex flex-col md:flex-row justify-between items-start md:items-center gap-4 ${
                        inq.status === 'pending'
                          ? 'border-amber-300 bg-amber-50/40'
                          : inq.status === 'approved'
                          ? 'border-emerald-300 bg-emerald-50/30'
                          : 'border-stone-200 bg-stone-50'
                      }`}
                    >
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-bold text-sm text-stone-900">{inq.name}</span>
                          <span className="font-mono text-xs font-bold text-[#0f2922] bg-white px-2 py-0.5 rounded-md border">
                            {inq.phone}
                          </span>
                          <span className="text-xs text-stone-400">({inq.date})</span>

                          {/* Registration Type Badges */}
                          {inq.registrationType === 'haji' && (
                            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-700 text-white shadow-xs">
                              হাজী নিবন্ধন
                            </span>
                          )}
                          {inq.registrationType === 'umrah' && (
                            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-teal-700 text-white shadow-xs">
                              ওমরাহ্ নিবন্ধন
                            </span>
                          )}
                          {inq.registrationType === 'partner' && (
                            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#0f2922] text-[#DCB473] shadow-xs">
                              পার্টনার নিবন্ধন
                            </span>
                          )}

                          <span
                            className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                              inq.status === 'approved'
                                ? 'bg-emerald-100 text-emerald-800'
                                : inq.status === 'contacted'
                                ? 'bg-blue-100 text-blue-800'
                                : inq.status === 'pending'
                                ? 'bg-amber-100 text-amber-800'
                                : 'bg-stone-200 text-stone-700'
                            }`}
                          >
                            {inq.status === 'approved'
                              ? 'অনুমোদিত'
                              : inq.status === 'contacted'
                              ? 'যোগাযোগ সম্পন্ন'
                              : inq.status === 'pending'
                              ? 'অপেক্ষমাণ'
                              : 'সম্পন্ন'}
                          </span>
                          <EditLogBadge
                            targetId={inq.id}
                            secondaryIds={[inq.registrationRef, `fin-inq-${inq.id}`]}
                            targetTitle={inq.nameBn || inq.name}
                            compact
                          />
                        </div>
                        <p className="text-xs text-stone-600">
                          <strong>সেবা/ক্যাটাগরি:</strong> {inq.serviceName} | <strong>যাত্রী/ভলিউম:</strong> {inq.travelers}
                          {inq.registrationRef && (
                            <span className="ml-2 font-mono text-[11px] bg-stone-100 px-1.5 py-0.5 rounded text-stone-700">
                              রেফ: {inq.registrationRef}
                            </span>
                          )}
                        </p>
                        {/* Haji/Partner extra details badge row */}
                        {(inq.photoUrl || inq.hajiUserId || inq.totalHajPartner || inq.hajPartnerIdLink || inq.passportNo || inq.nidNo) && (
                          <div className="flex flex-wrap items-center gap-2 pt-1">
                            {inq.photoUrl && (
                              <img
                                src={inq.photoUrl}
                                alt="হাজীর ছবি"
                                className="w-10 aspect-[7/9] rounded-lg object-contain bg-stone-50 border border-emerald-400 shadow-xs"
                                title="হাজীর পাসপোর্ট সাইজ ছবি"
                              />
                            )}
                            {inq.hajiUserId && (
                              <span className="text-[10px] font-mono bg-emerald-100 text-emerald-900 px-2 py-0.5 rounded border border-emerald-300 font-bold">
                                🔑 আইডি: {inq.hajiUserId}
                              </span>
                            )}
                            {inq.totalHajPartner && !inq.totalHajPartner.includes('০ জন') && (
                              <span className="text-[10px] font-bold bg-amber-100 text-amber-900 px-2 py-0.5 rounded border border-amber-300">
                                👥 মোট পার্টনার: {inq.totalHajPartner}
                              </span>
                            )}
                            {inq.passportNo && (
                              <span className="text-[10px] font-mono bg-purple-50 text-purple-800 px-2 py-0.5 rounded border border-purple-200">
                                পাসপোর্ট: {inq.passportNo}
                              </span>
                            )}
                            {inq.nidNo && (
                              <span className="text-[10px] font-mono bg-amber-50 text-amber-800 px-2 py-0.5 rounded border border-amber-200">
                                NID: {inq.nidNo}
                              </span>
                            )}
                            {inq.hajPartnerIdLink && (
                              <span className="text-[10px] font-semibold bg-[#DCB473]/20 text-[#0f2922] px-2 py-0.5 rounded border border-[#DCB473]/40">
                                পার্টনার/সঙ্গী আইডি: {inq.hajPartnerIdLink}
                              </span>
                            )}
                            {(inq.signatureUrl || inq.nidDocUrl || inq.passportDocUrl) && (
                              <span className="text-[10px] text-emerald-800 font-semibold bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
                                📎 ডকুমেন্টস সংযুক্ত
                              </span>
                            )}
                          </div>
                        )}

                        {inq.message && (
                          <p className="text-xs text-stone-700 bg-white p-2 rounded-lg border max-w-xl">
                            &ldquo;{inq.message}&rdquo;
                          </p>
                        )}
                        {inq.adminNotes && (
                          <p className="text-[11px] text-emerald-800 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200 inline-block">
                            নোট: {inq.adminNotes}
                          </p>
                        )}
                      </div>

                      {(() => {
                        const isHajiInq = isHajiOrUmrahItem(inq);
                        const inqModuleKey = isHajiInq ? 'haji-registrations' : 'approvals';
                        const canApproveThis = isHajiInq ? canApproveRecords : (canApproveRecords || isSubAdmin);
                        const canEditThis = canEditRecord(inqModuleKey, inq.status === 'approved');
                        const canDeleteThis = canDeleteRecord(inqModuleKey, inq.status === 'approved');
                        return (
                          <div className="flex items-center gap-2 shrink-0">
                            {canApproveThis && inq.status !== 'approved' && (
                              <button
                                onClick={() => updateInquiryStatus(inq.id, 'approved')}
                                className="px-3 py-1.5 bg-emerald-600 text-white font-bold rounded-xl text-xs flex items-center gap-1 cursor-pointer"
                              >
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                <span>অনুমোদন</span>
                              </button>
                            )}
                            {canEditThis && (
                              <button
                                onClick={() => openInquiryModal(inq)}
                                className="px-3 py-1.5 bg-white border border-stone-200 text-stone-800 font-semibold rounded-xl text-xs flex items-center gap-1 cursor-pointer"
                              >
                                <Edit2 className="w-3.5 h-3.5" />
                                <span>সম্পাদন</span>
                              </button>
                            )}
                            {canDeleteThis && (
                              <button
                                onClick={() => {
                                  requestConfirm({
                                    title: 'অনুরোধ মুছে ফেলা',
                                    message: `আপনি কি "${inq.name}" এর অনুরোধটি মুছে ফেলতে চান?`,
                                    confirmText: 'হ্যাঁ, মুছে ফেলুন',
                                    onConfirm: () => deleteInquiry(inq.id)
                                  });
                                }}
                                className="p-1.5 text-rose-600 hover:bg-rose-50 rounded-xl cursor-pointer"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            )}
                            {!canApproveThis && !canEditThis && !canDeleteThis && (
                              <span className="text-xs font-semibold text-stone-500 bg-stone-100 px-3 py-1.5 rounded-xl inline-flex items-center gap-1">
                                <Lock className="w-3 h-3" />
                                <span>{isEmployee && inq.status === 'approved' ? 'অনুমোদিত (শুধু ভিউ)' : 'রিড-অনলি মোড'}</span>
                              </span>
                            )}
                          </div>
                        );
                      })()}
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Contact Messages */}
            <div className="bg-white p-6 sm:p-8 rounded-3xl border border-stone-200 shadow-sm space-y-4">
              <div className="border-b pb-4">
                <h2 className="text-xl font-bold text-[#0f2922]">
                  যোগাযোগ পাতা থেকে প্রাপ্ত বার্তা ({contactMessages.length})
                </h2>
              </div>

              {contactMessages.length === 0 ? (
                <p className="text-center py-6 text-stone-400 text-sm">কোনো বার্তা নেই।</p>
              ) : (
                <div className="space-y-3">
                  {contactMessages.map((msg) => (
                    <div
                      key={msg.id}
                      className="p-4 rounded-2xl border border-stone-200 bg-stone-50 flex flex-col justify-between"
                    >
                      <div className="flex justify-between items-center mb-2">
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-sm text-stone-900">{msg.name}</span>
                          <span className="font-mono text-xs font-bold text-[#0f2922] bg-white px-2 py-0.5 rounded-md border">
                            {msg.phone}
                          </span>
                          {msg.email && <span className="text-xs text-stone-500">{msg.email}</span>}
                          <EditLogBadge targetId={msg.id} targetTitle={msg.subject || msg.name} compact />
                        </div>
                        {(canDeleteRecord('inquiries', msg.status === 'approved') || canDeleteRecord('approvals', true)) && (
                          <button
                            onClick={() => {
                              requestConfirm({
                                title: 'বার্তা মুছে ফেলা',
                                message: `আপনি কি "${msg.name}" এর বার্তাটি মুছে ফেলতে চান?`,
                                confirmText: 'হ্যাঁ, মুছে ফেলুন',
                                onConfirm: () => deleteMessage(msg.id)
                              });
                            }}
                            className="text-rose-500 hover:text-rose-700 p-1 cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                      <p className="text-xs text-[#0f2922] font-bold">বিষয়: {msg.subject}</p>
                      <p className="text-xs text-stone-700 bg-white p-2 rounded-lg border mt-1">{msg.message}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* ======================================================== */}
        {/* TAB 6: PRAYER TIMES                                      */}
        {/* ======================================================== */}
        {activeTab === 'prayers' && (
          <form onSubmit={handleSavePrayers} className="bg-white rounded-3xl p-6 sm:p-8 border border-stone-200 shadow-sm space-y-6">
            <div className="border-b border-stone-100 pb-4 flex justify-between items-center">
              <h2 className="text-xl font-bold text-[#0f2922]">নামাজের সময়সূচী</h2>
              <div className="flex items-center gap-2 flex-wrap">
                <EditLogBadge targetId="prayer_schedule" targetTitle="নামাজের সময়সূচী" />
                {!isEmployee && canSubAdminEdit('prayers') ? (
                  <button
                    type="submit"
                    className="px-5 py-2.5 bg-[#DCB473] hover:bg-[#c99f5e] text-[#0f2922] font-bold rounded-xl text-xs sm:text-sm flex items-center gap-2 cursor-pointer shadow-sm"
                  >
                    <Save className="w-4 h-4" />
                    <span>সময়সূচী সংরক্ষণ করুন</span>
                  </button>
                ) : (
                  <span className="px-4 py-2 bg-stone-100 text-stone-500 font-semibold rounded-xl text-xs inline-flex items-center gap-1">
                    <Lock className="w-3.5 h-3.5" />
                    <span>{isEmployee ? 'অ্যাডমিন নিয়ন্ত্রিত (শুধু ভিউ)' : 'রিড-অনলি'}</span>
                  </span>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
              {prayersForm.map((prayer, index) => (
                <div key={prayer.nameEn} className="p-4 bg-stone-50 rounded-2xl border border-stone-200 flex flex-col justify-between">
                  <div className="flex items-center justify-between mb-3">
                    <span className="font-bold text-base text-[#0f2922]">{prayer.nameBn}</span>
                    <span className="text-xs text-stone-400 font-mono uppercase">{prayer.nameEn}</span>
                  </div>
                  <div>
                    <label className="block text-xs text-stone-500 mb-1 font-semibold">ওয়াক্তের সময়:</label>
                    <input
                      type="text"
                      disabled={isEmployee || !canSubAdminEdit('prayers')}
                      value={prayer.time}
                      onChange={(e) => {
                        const updated = [...prayersForm];
                        updated[index] = { ...updated[index], time: e.target.value };
                        setPrayersForm(updated);
                      }}
                      className="w-full px-3.5 py-2 bg-white font-mono font-bold text-sm rounded-xl border border-stone-300 focus:outline-none focus:ring-2 focus:ring-[#DCB473] disabled:bg-stone-100 disabled:cursor-not-allowed"
                    />
                  </div>
                </div>
              ))}
            </div>
          </form>
        )}

        {/* ======================================================== */}
        {/* TAB 7: STATS                                             */}
        {/* ======================================================== */}
        {activeTab === 'stats' && (
          <form onSubmit={handleSaveStats} className="bg-white rounded-3xl p-6 sm:p-8 border border-stone-200 shadow-sm space-y-6">
            <div className="border-b border-stone-100 pb-4 flex justify-between items-center">
              <h2 className="text-xl font-bold text-[#0f2922]">পরিসংখ্যান</h2>
              <div className="flex items-center gap-2 flex-wrap">
                <EditLogBadge targetId="site_stats" targetTitle="পরিসংখ্যান ও মাইলফলক" />
                {!isEmployee && canSubAdminEdit('stats') ? (
                  <button
                    type="submit"
                    className="px-5 py-2.5 bg-[#DCB473] hover:bg-[#c99f5e] text-[#0f2922] font-bold rounded-xl text-xs sm:text-sm flex items-center gap-2 cursor-pointer"
                  >
                    <Save className="w-4 h-4" />
                    <span>সংরক্ষণ করুন</span>
                  </button>
                ) : (
                  <span className="px-4 py-2 bg-stone-100 text-stone-500 font-semibold rounded-xl text-xs inline-flex items-center gap-1">
                    <Lock className="w-3.5 h-3.5" />
                    <span>{isEmployee ? 'অ্যাডমিন নিয়ন্ত্রিত (শুধু ভিউ)' : 'রিড-অনলি'}</span>
                  </span>
                )}
              </div>
            </div>

            <div className="motion-stagger grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
              {statsForm.map((st, index) => (
                <div key={index} className="p-4 bg-stone-50 rounded-2xl border border-stone-200 space-y-3">
                  <div>
                    <label className="block text-xs font-bold text-stone-700 mb-1">মান / সংখ্যা *</label>
                    <input
                      type="text"
                      disabled={isEmployee || !canSubAdminEdit('stats')}
                      value={st.value}
                      onChange={(e) => {
                        const updated = [...statsForm];
                        updated[index] = { ...updated[index], value: e.target.value };
                        setStatsForm(updated);
                      }}
                      className="w-full px-3 py-2 font-mono font-bold text-sm rounded-xl border border-stone-300 disabled:bg-stone-100 disabled:cursor-not-allowed"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-stone-700 mb-1">লেবেল *</label>
                    <input
                      type="text"
                      disabled={isEmployee || !canSubAdminEdit('stats')}
                      value={st.label}
                      onChange={(e) => {
                        const updated = [...statsForm];
                        updated[index] = { ...updated[index], label: e.target.value };
                        setStatsForm(updated);
                      }}
                      className="w-full px-3 py-2 text-xs rounded-xl border border-stone-300 disabled:bg-stone-100 disabled:cursor-not-allowed"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-stone-700 mb-1">ছোট বিবরণ</label>
                    <input
                      type="text"
                      disabled={isEmployee || !canSubAdminEdit('stats')}
                      value={st.sub}
                      onChange={(e) => {
                        const updated = [...statsForm];
                        updated[index] = { ...updated[index], sub: e.target.value };
                        setStatsForm(updated);
                      }}
                      className="w-full px-3 py-2 text-xs rounded-xl border border-stone-300 disabled:bg-stone-100 disabled:cursor-not-allowed"
                    />
                  </div>
                </div>
              ))}
            </div>
          </form>
        )}

        {/* ======================================================== */}
        {/* TAB: NOTICES & CIRCULARS (নোটিশ বোর্ড ও ফটো বিজ্ঞপ্তি)    */}
        {/* ======================================================== */}
        {activeTab === 'notices' && <AdminNoticeManager />}

        {/* ======================================================== */}
        {/* TAB: RECYCLE BIN & PERMANENT EDIT LOG HISTORY            */}
        {/* ======================================================== */}
        {activeTab === 'recycle-bin' && <AdminRecycleBin />}

        {/* ======================================================== */}
        {/* TAB 8: GENERAL SETTINGS                                  */}
        {/* ======================================================== */}
        {activeTab === 'general' && (<AdminSettings />)}
        </div>
              </div>
            </div>
          );
        })()}
      </div>

            {isDeveloper && showDevPanel && (<DeveloperPanel onClose={() => setShowDevPanel(false)} />)}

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
                <h4 className="font-bold text-[#0f2922] text-sm sm:text-base">{previewDoc.title}</h4>
                <p className="text-xs text-stone-500">হাজী: {previewDoc.hajiName}</p>
              </div>
            </div>
            <div className="flex items-center justify-center bg-stone-900 rounded-2xl p-2 min-h-[300px] max-h-[60vh] overflow-hidden">
              {previewDoc.url.startsWith('data:application/pdf') ? (
                <iframe
                  src={previewDoc.url}
                  title={previewDoc.title}
                  className="w-full h-[55vh] rounded-xl bg-white"
                />
              ) : (
                <img
                  src={previewDoc.url}
                  alt={previewDoc.title}
                  className="max-h-[58vh] max-w-full object-contain rounded-xl"
                />
              )}
            </div>
            <div className="flex justify-between items-center pt-2">
              <a
                href={previewDoc.url}
                download="document.jpg"
                target="_blank"
                rel="noreferrer"
                className="text-xs text-emerald-700 font-bold hover:underline flex items-center gap-1"
              >
                <span>ডকুমেন্ট ডাউনলোড বা নতুন ট্যাবে খুলুন</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
              <button
                type="button"
                onClick={() => setPreviewDoc(null)}
                className="px-4 py-1.5 bg-stone-100 hover:bg-stone-200 text-stone-700 font-semibold rounded-xl text-xs cursor-pointer"
              >
                বন্ধ করুন
              </button>
            </div>
          </div>
        </div>
      )}

      {/* SUB-ADMIN PASSWORD CHANGE MODAL */}
      {showSubAdminPassModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-xs p-4 animate-in fade-in duration-150">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl relative border-2 border-[#DCB473] space-y-4">
            <button
              onClick={() => setShowSubAdminPassModal(false)}
              className="absolute top-4 right-4 p-2 text-stone-400 hover:text-stone-700 rounded-full hover:bg-stone-100 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="flex items-center gap-3 pb-3 border-b border-stone-100">
              <div className="w-10 h-10 rounded-2xl bg-[#0f2922] text-[#DCB473] flex items-center justify-center">
                <KeyRound className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-base font-bold text-[#0f2922]">
                  {isEmployee ? 'কর্মচারী পাসওয়ার্ড পরিবর্তন' : 'সাব-এডমিন পাসওয়ার্ড পরিবর্তন'}
                </h3>
                <p className="text-xs text-stone-500">
                  {isEmployee ? 'আপনার নতুন লগইন পাসওয়ার্ড নির্ধারণ করুন' : 'আপনার ব্যক্তিগত ও গোপনীয় পাসওয়ার্ড নির্ধারণ করুন'}
                </p>
              </div>
            </div>

            {isEmployee ? (
              <div className="p-3 bg-blue-50 border border-blue-200 rounded-2xl text-xs text-blue-950 leading-relaxed">
                ℹ️ <strong>নীতিমালা:</strong> কর্মচারী হিসেবে আপনি পাসওয়ার্ড পরিবর্তন করলে অ্যাডমিন প্যানেল থেকেও আপনার পরিবর্তিত পাসওয়ার্ড দেখা যাবে (গোপনীয়তা লক শুধুমাত্র সাব-এডমিনের জন্য প্রযোজ্য)।
              </div>
            ) : (
              <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-2xl text-xs text-emerald-900 leading-relaxed">
                🔒 <strong>গোপনীয়তার নিশ্চয়তা:</strong> আপনি এই পাসওয়ার্ডটি পরিবর্তন করার পর মূল সুপার এডমিন আর কখনোই এটি দেখতে বা পরিবর্তন করতে পারবেন না।
              </div>
            )}

            {/* Current Password Preview Box (View & Copy Own Password) */}
            {activeSubAdmin && (
              <div className="p-3 bg-stone-50 border border-stone-200 rounded-2xl flex items-center justify-between gap-2 text-xs">
                <span className="font-bold text-stone-600 flex items-center gap-1.5">
                  <KeyRound className="w-3.5 h-3.5 text-[#b88e44]" />
                  <span>বর্তমান পাসওয়ার্ড:</span>
                </span>
                <div className="flex items-center gap-1.5">
                  <span className="font-mono font-bold text-[#0f2922] bg-white px-2.5 py-1 rounded-lg border border-stone-200">
                    {showCurrentSubPass
                      ? (activeSubAdmin.password || activeSubAdmin.initialPassword || 'নেই')
                      : '••••••••'}
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowCurrentSubPass((prev) => !prev)}
                    className="p-1.5 text-stone-500 hover:text-stone-800 bg-white border border-stone-200 rounded-lg cursor-pointer"
                    title={showCurrentSubPass ? 'পাসওয়ার্ড লুকান' : 'বর্তমান পাসওয়ার্ড দেখুন'}
                  >
                    {showCurrentSubPass ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const pass = activeSubAdmin.password || activeSubAdmin.initialPassword || '';
                      if (!pass) return;
                      try {
                        navigator.clipboard.writeText(pass);
                        showToast('বর্তমান পাসওয়ার্ড কপি করা হয়েছে!');
                      } catch {
                        showToast(`বর্তমান পাসওয়ার্ড: ${pass}`);
                      }
                    }}
                    className="p-1.5 text-stone-500 hover:text-stone-800 bg-white border border-stone-200 rounded-lg cursor-pointer"
                    title="পাসওয়ার্ড কপি করুন"
                  >
                    <Copy className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            )}

            {subAdminPassError && (
              <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-700 font-semibold">
                {subAdminPassError}
              </div>
            )}

            <form
              onSubmit={(e) => {
                e.preventDefault();
                setSubAdminPassError(null);
                if (subAdminNewPass.trim().length < 6) {
                  setSubAdminPassError('পাসওয়ার্ড কমপক্ষে ৬ অক্ষরের হতে হবে।');
                  return;
                }
                if (subAdminNewPass !== subAdminConfirmPass) {
                  setSubAdminPassError('পাসওয়ার্ড দুটি মিলছে না! পুনরায় সতর্কতার সাথে টাইপ করুন।');
                  return;
                }
                const ok = subAdminChangePassword(subAdminNewPass);
                if (ok) {
                  setShowSubAdminPassModal(false);
                }
              }}
              className="space-y-3"
            >
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="block text-xs font-bold text-stone-700">
                    নতুন গোপন পাসওয়ার্ড (কমপক্ষে ৬ অক্ষর) *
                  </label>
                  <button
                    type="button"
                    onClick={() => setShowNewSubPass((prev) => !prev)}
                    className="text-[11px] font-bold text-emerald-700 hover:underline flex items-center gap-1 cursor-pointer"
                  >
                    {showNewSubPass ? <EyeOff className="w-3 h-3" /> : <Eye className="w-3 h-3" />}
                    <span>{showNewSubPass ? 'লুকান' : 'পাসওয়ার্ড দেখুন'}</span>
                  </button>
                </div>
                <input
                  type={showNewSubPass ? 'text' : 'password'}
                  required
                  value={subAdminNewPass}
                  onChange={(e) => setSubAdminNewPass(e.target.value)}
                  placeholder="••••••••"
                  className="w-full px-3.5 py-2 text-xs sm:text-sm rounded-xl border border-stone-300 font-mono focus:outline-none focus:ring-2 focus:ring-[#DCB473]"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-stone-700 mb-1">
                  নতুন পাসওয়ার্ড নিশ্চিত করুন *
                </label>
                <input
                  type={showNewSubPass ? 'text' : 'password'}
                  required
                  value={subAdminConfirmPass}
                  onChange={(e) => setSubAdminConfirmPass(e.target.value)}
                  placeholder="••••••••"
                  className="w-full px-3.5 py-2 text-xs sm:text-sm rounded-xl border border-stone-300 font-mono focus:outline-none focus:ring-2 focus:ring-[#DCB473]"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowSubAdminPassModal(false)}
                  className="px-4 py-2 bg-stone-100 hover:bg-stone-200 text-stone-700 rounded-xl text-xs font-semibold cursor-pointer"
                >
                  বাতিল
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-[#0f2922] hover:bg-[#184236] text-[#DCB473] font-bold rounded-xl text-xs flex items-center gap-1.5 shadow-sm cursor-pointer"
                >
                  <Save className="w-4 h-4" />
                  <span>পাসওয়ার্ড সংরক্ষণ করুন</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* PROFILE & PHOTO UPLOAD MODAL (Admin, Sub-Admin & Employee) */}
      {showProfileModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-xs p-4 animate-in fade-in duration-150">
          <div className="bg-white rounded-3xl max-w-lg w-full p-6 shadow-2xl relative border-2 border-[#DCB473] max-h-[92vh] overflow-y-auto space-y-4">
            <button
              type="button"
              onClick={() => setShowProfileModal(false)}
              className="absolute top-4 right-4 p-2 text-stone-400 hover:text-stone-700 rounded-full hover:bg-stone-100 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="flex items-center gap-3 pb-3 border-b border-stone-100">
              <div className="w-10 h-10 rounded-2xl bg-[#0f2922] text-[#DCB473] flex items-center justify-center shrink-0">
                <User className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-base font-bold text-[#0f2922]">
                  {isSubAdmin
                    ? 'সাব-অ্যাডমিন প্রোফাইল ও ছবি এডিট'
                    : isEmployee
                    ? 'কর্মচারী প্রোফাইল ছবি আপলোড'
                    : 'অ্যাডমিন প্রোফাইল ও ছবি'}
                </h3>
                <p className="text-xs text-stone-500">
                  {isSubAdmin
                    ? 'আপনার নাম, ইউজার আইডি, ইমেইল, মোবাইল, পদবী, পাসওয়ার্ড এবং প্রোফাইল ছবি দেখুন ও এডিট করুন'
                    : isEmployee
                    ? 'আপনার প্যানেলের জন্য প্রোফাইল ছবি আপলোড বা পরিবর্তন করুন'
                    : 'আপনার প্রোফাইল নাম ও ছবি আপলোড বা পরিবর্তন করুন'}
                </p>
              </div>
            </div>

            {profileError && (
              <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-700 font-semibold flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{profileError}</span>
              </div>
            )}

            <form onSubmit={handleSaveProfile} className="space-y-4">
              {/* Profile Photo Upload Block (Available for Admin, Sub-Admin & Employee) */}
              <div className="p-4 bg-stone-50 rounded-2xl border border-stone-200 flex flex-col sm:flex-row items-center gap-4">
                <div className="w-24 h-24 rounded-2xl bg-[#0f2922]/10 border-2 border-[#DCB473] overflow-hidden flex items-center justify-center shrink-0 shadow-xs">
                  {profileForm.photoUrl ? (
                    <img
                      src={profileForm.photoUrl}
                      alt="প্রোফাইল প্রিভিউ"
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <User className="w-10 h-10 text-stone-400" />
                  )}
                </div>

                <div className="flex-1 text-center sm:text-left space-y-2">
                  <span className="block text-xs font-bold text-stone-800">
                    প্রোফাইল ছবি (JPG / PNG / WebP)
                  </span>
                  <p className="text-[11px] text-stone-500">
                    ছবিটি স্বয়ংক্রিয়ভাবে বর্গাকার আকারে ক্রপ ও অপ্টিমাইজ হয়ে সংরক্ষিত হবে।
                  </p>
                  <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2 pt-1">
                    <label className="px-3.5 py-2 bg-[#0f2922] hover:bg-[#184236] text-[#DCB473] rounded-xl text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer shadow-xs transition-colors">
                      <Upload className="w-3.5 h-3.5" />
                      <span>{isUploadingPhoto ? 'প্রসেস হচ্ছে...' : profileForm.photoUrl ? 'ছবি পরিবর্তন করুন' : 'ছবি আপলোড করুন'}</span>
                      <input
                        type="file"
                        accept="image/*"
                        onChange={handleProfilePhotoChange}
                        disabled={isUploadingPhoto}
                        className="hidden"
                      />
                    </label>
                    {profileForm.photoUrl && (
                      <button
                        type="button"
                        onClick={() => setProfileForm((prev) => ({ ...prev, photoUrl: '' }))}
                        className="px-3 py-2 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 rounded-xl text-xs font-bold cursor-pointer transition-colors"
                      >
                        ছবি মুছুন
                      </button>
                    )}
                  </div>
                </div>
              </div>

              {/* Sub-Admin Full Self-Profile Form */}
              {isSubAdmin && (
                <div className="space-y-3 text-xs">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block font-bold text-stone-700 mb-1">পূর্ণ নাম *</label>
                      <input
                        type="text"
                        required
                        value={profileForm.englishName}
                        onChange={(e) => setProfileForm({ ...profileForm, englishName: e.target.value })}
                        placeholder="আপনার পূর্ণ নাম"
                        className="w-full px-3.5 py-2 text-xs sm:text-sm rounded-xl border border-stone-300 focus:outline-none focus:ring-2 focus:ring-[#DCB473]"
                      />
                    </div>
                    <div>
                      <label className="block font-bold text-stone-700 mb-1">লগইন ইউজার আইডি (Username) *</label>
                      <input
                        type="text"
                        required
                        value={profileForm.username}
                        onChange={(e) =>
                          setProfileForm({
                            ...profileForm,
                            username: e.target.value.toLowerCase().replace(/\s+/g, '.')
                          })
                        }
                        placeholder="subadmin"
                        className="w-full px-3.5 py-2 text-xs sm:text-sm rounded-xl border border-stone-300 font-mono font-bold focus:outline-none focus:ring-2 focus:ring-[#DCB473]"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block font-bold text-stone-700 mb-1">ইমেইল ঠিকানা *</label>
                      <input
                        type="email"
                        required
                        value={profileForm.email}
                        onChange={(e) => setProfileForm({ ...profileForm, email: e.target.value })}
                        placeholder="email@example.com"
                        className="w-full px-3.5 py-2 text-xs sm:text-sm rounded-xl border border-stone-300 focus:outline-none focus:ring-2 focus:ring-[#DCB473]"
                      />
                    </div>
                    <div>
                      <label className="block font-bold text-stone-700 mb-1">মোবাইল নম্বর</label>
                      <input
                        type="text"
                        value={profileForm.phone}
                        onChange={(e) => setProfileForm({ ...profileForm, phone: e.target.value })}
                        placeholder="017xxxxxxxx"
                        className="w-full px-3.5 py-2 text-xs sm:text-sm rounded-xl border border-stone-300 font-mono focus:outline-none focus:ring-2 focus:ring-[#DCB473]"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block font-bold text-stone-700 mb-1">পদবী / দায়িত্ব</label>
                    <input
                      type="text"
                      value={profileForm.designation}
                      onChange={(e) => setProfileForm({ ...profileForm, designation: e.target.value })}
                      placeholder="সাব-এডমিন"
                      className="w-full px-3.5 py-2 text-xs sm:text-sm rounded-xl border border-stone-300 focus:outline-none focus:ring-2 focus:ring-[#DCB473]"
                    />
                  </div>

                  {/* Sub-Admin Own Password View & Edit */}
                  <div className="p-3.5 bg-emerald-50/70 border border-emerald-200 rounded-2xl space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <label className="font-bold text-emerald-950 flex items-center gap-1.5">
                        <KeyRound className="w-3.5 h-3.5 text-emerald-700" />
                        <span>লগইন পাসওয়ার্ড (দেখুন ও এডিট করুন) *</span>
                      </label>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setShowProfilePassword((prev) => !prev)}
                          className="px-2 py-1 bg-white hover:bg-emerald-100 text-emerald-900 border border-emerald-200 rounded-lg text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                        >
                          {showProfilePassword ? <EyeOff className="w-3 h-3" /> : <Eye className="w-3 h-3" />}
                          <span>{showProfilePassword ? 'লুকান' : 'দেখুন'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            if (!profileForm.password) return;
                            try {
                              navigator.clipboard.writeText(profileForm.password);
                              showToast('পাসওয়ার্ড কপি করা হয়েছে!');
                            } catch {
                              showToast(`পাসওয়ার্ড: ${profileForm.password}`);
                            }
                          }}
                          className="p-1.5 bg-white hover:bg-emerald-100 text-emerald-900 border border-emerald-200 rounded-lg cursor-pointer"
                          title="পাসওয়ার্ড কপি করুন"
                        >
                          <Copy className="w-3 h-3" />
                        </button>
                      </div>
                    </div>
                    <input
                      type={showProfilePassword ? 'text' : 'password'}
                      required
                      minLength={6}
                      value={profileForm.password}
                      onChange={(e) => setProfileForm({ ...profileForm, password: e.target.value })}
                      placeholder="কমপক্ষে ৬ অক্ষরের পাসওয়ার্ড"
                      className="w-full px-3.5 py-2 text-xs sm:text-sm rounded-xl border border-emerald-300 bg-white font-mono font-bold text-emerald-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                    />
                    <p className="text-[11px] text-emerald-800">
                      চোখ আইকনে ক্লিক করে আপনার বর্তমান পাসওয়ার্ড দেখতে পারবেন এবং এখান থেকেই সরাসরি নতুন পাসওয়ার্ড লিখে সংরক্ষণ করতে পারবেন।
                    </p>
                  </div>
                </div>
              )}

              {/* Employee Read-Only Identity Summary */}
              {isEmployee && (
                <div className="p-3.5 bg-blue-50/70 border border-blue-200 rounded-2xl text-xs space-y-1.5 text-stone-700">
                  <div className="flex justify-between">
                    <span className="text-stone-500">কর্মচারীর নাম:</span>
                    <span className="font-bold text-stone-900">{activeSubAdmin?.englishName}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-stone-500">পদবী:</span>
                    <span className="font-semibold text-stone-800">{activeSubAdmin?.designation || 'কর্মচারী'}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-stone-500">ইউজার আইডি:</span>
                    <span className="font-mono font-bold text-blue-900">{activeSubAdmin?.username || activeSubAdmin?.employeeId}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-stone-500">ইমেইল:</span>
                    <span className="font-mono text-stone-700">{activeSubAdmin?.email}</span>
                  </div>
                </div>
              )}

              {/* Super Admin / Developer Profile Name Field */}
              {!isSubAdmin && !isEmployee && (
                <div className="space-y-3 text-xs">
                  <div>
                    <label className="block font-bold text-stone-700 mb-1">অ্যাডমিন প্রদর্শিত নাম *</label>
                    <input
                      type="text"
                      required
                      value={profileForm.name}
                      onChange={(e) => setProfileForm({ ...profileForm, name: e.target.value })}
                      placeholder="Super Admin"
                      className="w-full px-3.5 py-2 text-xs sm:text-sm rounded-xl border border-stone-300 focus:outline-none focus:ring-2 focus:ring-[#DCB473]"
                    />
                  </div>
                  <div className="p-3 bg-stone-50 border border-stone-200 rounded-xl flex items-center justify-between">
                    <span className="text-stone-500">লগইন ইমেইল:</span>
                    <span className="font-mono font-bold text-[#0f2922]">{adminCredentials.email}</span>
                  </div>
                </div>
              )}

              <div className="flex flex-wrap items-center justify-end gap-2 pt-3 border-t border-stone-100">
                <button
                  type="button"
                  onClick={() => setShowProfileModal(false)}
                  className="px-4 py-2 bg-stone-100 hover:bg-stone-200 text-stone-700 rounded-xl text-xs font-semibold cursor-pointer"
                >
                  বাতিল
                </button>
                <button
                  type="submit"
                  disabled={isUploadingPhoto}
                  className="px-5 py-2 bg-[#0f2922] hover:bg-[#184236] text-[#DCB473] font-bold rounded-xl text-xs flex items-center gap-1.5 shadow-sm cursor-pointer disabled:opacity-50"
                >
                  <Save className="w-4 h-4" />
                  <span>সংরক্ষণ করুন</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* SUB-ADMIN APPROVAL INSPECTION & HISTORY MODAL */}
      {inspectingApprovalRequest && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-3 sm:p-4 animate-in fade-in duration-150">
          <div className="bg-white rounded-3xl max-w-2xl w-full p-5 sm:p-7 shadow-2xl relative border-2 border-amber-300 max-h-[92vh] overflow-y-auto space-y-4">
            <button
              type="button"
              onClick={() => setInspectingApprovalRequest(null)}
              className="absolute top-4 right-4 p-2 text-stone-400 hover:text-stone-700 rounded-full hover:bg-stone-100 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>

            {/* Modal Header */}
            <div className="border-b border-stone-200 pb-3 space-y-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <span
                  className={`text-[10px] font-bold px-2.5 py-0.5 rounded-full border ${
                    inspectingApprovalRequest.action === 'delete'
                      ? 'bg-rose-100 text-rose-800 border-rose-300'
                      : 'bg-blue-100 text-blue-800 border-blue-300'
                  }`}
                >
                  {inspectingApprovalRequest.action === 'delete' ? 'মুছে ফেলার আবেদন (Delete Request)' : 'তথ্য পরিবর্তনের আবেদন (Edit Request)'}
                </span>
                <span className="text-[10px] font-bold bg-stone-100 text-stone-700 px-2.5 py-0.5 rounded-full border border-stone-300">
                  {inspectingApprovalRequest.targetDepartment || inspectingApprovalRequest.targetType}
                </span>
              </div>
              <h3 className="text-lg sm:text-xl font-bold text-[#0f2922]">
                {inspectingApprovalRequest.targetTitle}
              </h3>
              <p className="text-xs text-stone-500">
                প্রেরক: <strong className="text-stone-800">{inspectingApprovalRequest.requestedBy}</strong> | আবেদনের তারিখ: {inspectingApprovalRequest.requestedAt}
              </p>
            </div>

            {/* Reason Box */}
            <div className="p-3.5 bg-amber-50 rounded-2xl border border-amber-200 text-xs space-y-1">
              <span className="font-bold text-amber-950 flex items-center gap-1.5">
                <AlertTriangle className="w-4 h-4 text-amber-700" />
                <span>পরিবর্তন বা ডিলিট করার কারণ:</span>
              </span>
              <p className="text-stone-700 pl-5 leading-relaxed font-medium">
                {inspectingApprovalRequest.reason || inspectingApprovalRequest.details?.reason || 'অ্যাডমিন কর্তৃক পরিবর্তন/ডিলিটের আবেদন'}
              </p>
            </div>

            {/* Diff Comparison Table for Edit Actions */}
            {inspectingApprovalRequest.action === 'edit' && (
              <div className="space-y-2">
                <h4 className="text-xs font-bold text-stone-800 flex items-center gap-1">
                  <History className="w-4 h-4 text-purple-700" />
                  <span>পরিবর্তিত তথ্যের ফিল্ডভিত্তিক হিস্টোরি (Old vs New):</span>
                </h4>

                {inspectingApprovalRequest.diffs && inspectingApprovalRequest.diffs.length > 0 ? (
                  <div className="border border-stone-200 rounded-2xl overflow-hidden text-xs">
                    <table className="w-full text-left divide-y divide-stone-200">
                      <thead className="bg-stone-50 text-[11px] font-bold text-stone-600">
                        <tr>
                          <th className="p-2.5">ফিল্ড / বিষয়</th>
                          <th className="p-2.5 text-rose-800 bg-rose-50/60">পূর্বের মান (Old)</th>
                          <th className="p-2.5 text-emerald-800 bg-emerald-50/60">সংশোধিত নতুন মান (New)</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-stone-100 bg-white">
                        {inspectingApprovalRequest.diffs.map((d, idx) => (
                          <tr key={idx} className="hover:bg-stone-50/50">
                            <td className="p-2.5 font-semibold text-stone-800">{d.label}</td>
                            <td className="p-2.5 text-rose-700 bg-rose-50/20 font-mono text-[11px] line-through">{d.oldVal || '-'}</td>
                            <td className="p-2.5 text-emerald-700 bg-emerald-50/20 font-mono font-bold text-[11px]">{d.newVal || '-'}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <div className="p-3 bg-stone-50 rounded-xl border border-stone-200 text-xs text-stone-600">
                    {inspectingApprovalRequest.details?.summary || 'বিস্তারিত তথ্য আপডেট করা হয়েছে।'}
                  </div>
                )}
              </div>
            )}

            {/* Warning for Delete Actions */}
            {inspectingApprovalRequest.action === 'delete' && (
              <div className="p-3.5 bg-rose-50 rounded-2xl border border-rose-200 text-xs text-rose-900 space-y-1">
                <span className="font-bold flex items-center gap-1 text-rose-950">
                  <AlertCircle className="w-4 h-4 text-rose-700" />
                  <span>সতর্কবার্তা: স্থায়ীভাবে মুছে ফেলার আবেদন</span>
                </span>
                <p className="text-[11px] leading-relaxed text-rose-800">
                  সাব-এডমিন কর্তৃক এই অনুরোধটি অনুমোদন করা হলে ডাটাবেজ থেকে এই রেকর্ডটি স্থায়ীভাবে মুছে যাবে। আর প্রত্যাখ্যান করলে রেকর্ডটি মূল তালিকায় অক্ষত অবস্থায় ফিরে আসবে।
                </p>
              </div>
            )}

            {/* Review Note Input */}
            <div className="space-y-1">
              <label className="block text-xs font-bold text-stone-700">
                সাব-এডমিন মন্তব্য / পর্যালোচনা নোট (ঐচ্ছিক):
              </label>
              <input
                type="text"
                value={reviewNoteInput}
                onChange={(e) => setReviewNoteInput(e.target.value)}
                placeholder="e.g. কাগজপত্র ও রশিদ যাচাই করে অনুমোদন দেওয়া হলো"
                className="w-full px-3.5 py-2 text-xs rounded-xl border border-stone-300 focus:outline-none focus:ring-2 focus:ring-[#DCB473]"
              />
            </div>

            {/* Modal Actions */}
            <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-stone-200">
              <button
                type="button"
                onClick={() => setInspectingApprovalRequest(null)}
                className="px-4 py-2 bg-stone-100 hover:bg-stone-200 text-stone-700 rounded-xl text-xs font-semibold cursor-pointer"
              >
                বন্ধ করুন
              </button>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    rejectAdminAction(inspectingApprovalRequest.id, reviewNoteInput || 'সাব-এডমিন কর্তৃক বাতিল');
                    setInspectingApprovalRequest(null);
                  }}
                  className="px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white font-bold rounded-xl text-xs flex items-center gap-1.5 shadow-sm cursor-pointer"
                >
                  <X className="w-4 h-4" />
                  <span>প্রত্যাখ্যান / বাতিল</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    approveAdminAction(inspectingApprovalRequest.id, reviewNoteInput || 'সাব-এডমিন কর্তৃক অনুমোদিত');
                    setInspectingApprovalRequest(null);
                  }}
                  className="px-5 py-2 bg-emerald-700 hover:bg-emerald-800 text-white font-bold rounded-xl text-xs flex items-center gap-1.5 shadow-sm cursor-pointer"
                >
                  <Check className="w-4 h-4" />
                  <span>অনুমোদন করুন (Approve)</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {showDevPanel && isDeveloper && <DeveloperPanel onClose={() => setShowDevPanel(false)} />}
    </div>
  );
};
