import React, { useState, useEffect, useMemo, useRef } from 'react';
import { PageId } from '../types';
import { useAdmin } from '../context/AdminContext';
import { useSite, DEFAULT_HAJJ_FLIGHT_TICKETS_CONFIG } from '../context/SiteContext';
import { useLiquidIndicator } from '../utils/liquidMotion';
import { ALL_VISA_PORTALS, PASSPORT_PORTALS } from './VisaCheckPortal';
import { normalizeWhatsAppDigits, toCallHrefFromWhatsApp, toWhatsAppDisplayPhone } from '../utils/phone';
import {
  Phone,
  Menu,
  X,
  Compass,
  Lock,
  UserCheck,
  LogOut,
  ShieldCheck,
  Globe,
  User,
  Users,
  ChevronDown,
  ExternalLink,
  Search,
  Plane,
  BookOpenCheck
} from 'lucide-react';
import { WhatsAppIcon } from './BrandIcons';

interface NavbarProps {
  currentPage: PageId;
  setCurrentPage: (page: PageId) => void;
  onOpenInquiry: (serviceId?: string) => void;
  onOpenLogin: () => void;
  onOpenHajiProfile?: () => void;
}

export const Navbar: React.FC<NavbarProps> = ({
  currentPage,
  setCurrentPage,
  onOpenInquiry,
  onOpenLogin,
  onOpenHajiProfile
}) => {
  const { isAdminLoggedIn, logout, companyInfo, activeHajiSession, hajiLogout, hajiFinanceRecords } = useAdmin();
  const { siteSettings, developerLogout } = useSite();
  const handleLogout = () => {
    developerLogout();
    logout();
    setMobileMenuOpen(false);
  };
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [isPortalMenuOpen, setIsPortalMenuOpen] = useState(false);
  const [isMobilePortalOpen, setIsMobilePortalOpen] = useState(false);
  const [portalActiveTab, setPortalActiveTab] = useState<'visa' | 'passport' | 'flight'>('visa');
  const [portalSearch, setPortalSearch] = useState('');
  const portalDropdownRef = useRef<HTMLDivElement | null>(null);

  const flightConfig = siteSettings.hajjFlightTickets || DEFAULT_HAJJ_FLIGHT_TICKETS_CONFIG;
  const activeFlightLinks = useMemo(
    () => (flightConfig.links || []).filter((link) => link.isActive !== false),
    [flightConfig.links]
  );

  const filteredVisaPortals = useMemo(() => {
    const q = portalSearch.trim().toLowerCase();
    if (!q) return ALL_VISA_PORTALS;
    return ALL_VISA_PORTALS.filter(
      (item) =>
        item.countryBn.toLowerCase().includes(q) ||
        item.countryEn.toLowerCase().includes(q) ||
        item.keywords.toLowerCase().includes(q) ||
        item.domain.toLowerCase().includes(q)
    );
  }, [portalSearch]);

  const filteredFlightLinks = useMemo(() => {
    const q = portalSearch.trim().toLowerCase();
    if (!q) return activeFlightLinks;
    return activeFlightLinks.filter(
      (link) =>
        (link.airlineName || '').toLowerCase().includes(q) ||
        (link.route || '').toLowerCase().includes(q) ||
        (link.note || '').toLowerCase().includes(q)
    );
  }, [activeFlightLinks, portalSearch]);

  useEffect(() => {
    if (!isPortalMenuOpen) return;
    const handleClickOutside = (event: MouseEvent) => {
      if (
        portalDropdownRef.current &&
        !portalDropdownRef.current.contains(event.target as Node)
      ) {
        setIsPortalMenuOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsPortalMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isPortalMenuOpen]);
  const { containerRef: navPillContainerRef, pillRef: navPillRef } =
    useLiquidIndicator<HTMLDivElement>(
      ['home', 'services', 'gallery', 'about', 'contact'].includes(currentPage)
        ? currentPage
        : null,
      { radius: 10 }
    );
  const { containerRef: mobileNavContainerRef, pillRef: mobileNavPillRef } =
    useLiquidIndicator<HTMLDivElement>(
      mobileMenuOpen &&
        ['home', 'services', 'gallery', 'about', 'contact'].includes(currentPage)
        ? currentPage
        : null,
      { radius: 10 }
    );

  const activeHajiPendingPayments = activeHajiSession
    ? (
        hajiFinanceRecords.find(
          (f) =>
            (activeHajiSession.id && f.inquiryId === activeHajiSession.id) ||
            (activeHajiSession.registrationRef && f.registrationRef === activeHajiSession.registrationRef) ||
            (activeHajiSession.hajiUserId && f.hajiUserId === activeHajiSession.hajiUserId)
        )?.payments || []
      ).filter((p) => p.status === 'pending').length
    : 0;

  const handleOpenProfile = () => {
    if (onOpenHajiProfile) {
      onOpenHajiProfile();
    } else {
      onOpenLogin();
    }
  };

  const navLinks: { id: PageId; label: string }[] = [
    { id: 'home', label: 'হোম' },
    { id: 'services', label: 'সেবাসমূহ' },
    { id: 'gallery', label: 'গ্যালারি' },
    { id: 'about', label: 'আমাদের সম্পর্কে' },
    { id: 'contact', label: 'যোগাযোগ' }
  ];

  const handleNavClick = (id: PageId) => {
    setCurrentPage(id);
    setMobileMenuOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleOpenPortalTab = (tab: 'visa' | 'passport' | 'flight') => {
    setPortalActiveTab(tab);
    setPortalSearch('');
    setIsPortalMenuOpen(true);
  };

  const handleJumpToDirectors = () => {
    setMobileMenuOpen(false);
    if (currentPage !== 'about') {
      setCurrentPage('about');
      setTimeout(() => {
        const el = document.getElementById('about-board-of-directors');
        if (el) el.scrollIntoView({ behavior: 'smooth' });
      }, 150);
    } else {
      const el = document.getElementById('about-board-of-directors');
      if (el) el.scrollIntoView({ behavior: 'smooth' });
    }
  };

  return (
    <header className="sticky top-0 z-50 bg-white/70 backdrop-blur-xl border-b border-white/60 shadow-[0_4px_18px_rgba(9,42,32,0.05)]" style={{ fontFamily: 'var(--font-header)' }}>
      {/* Main Navbar */}
      <div className="w-full max-w-7xl mx-auto px-3.5 sm:px-6 lg:px-8">
        <div className="flex justify-between items-center h-[78px] gap-2.5 sm:gap-4">
          {/* Logo Branding */}
          <button
            onClick={() => handleNavClick('home')}
            className="flex items-center gap-2 sm:gap-3 text-left group focus:outline-none cursor-pointer min-w-0 flex-1 lg:flex-initial lg:shrink-0"
          >
            {siteSettings.logoUrl ? (
              <img src={siteSettings.logoUrl} alt={siteSettings.siteNameBn || 'logo'} className="w-9 h-9 sm:w-10 sm:h-10 object-contain rounded-full bg-white border border-[#E3E7E2] shrink-0" />
            ) : (
              <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-full bg-[#0B3D2E] border border-[#C9A24B]/60 flex items-center justify-center text-[#C9A24B] shrink-0">
                <Compass className="w-5 h-5" />
              </div>
            )}
            <div className="min-w-0 lg:shrink-0">
              <span className="block text-[15px] sm:text-base lg:text-lg font-extrabold tracking-tight text-[#0B3D2E] leading-tight truncate lg:whitespace-nowrap">
                {siteSettings.siteNameBn || 'মুত্তাকী হজ্ব ও কন্সাল্টেন্সি'}
              </span>
              <span className="block text-[10px] font-medium text-[#4F5D57] tracking-wide truncate lg:whitespace-nowrap mt-0.5">
                {siteSettings.siteNameEn || 'Muttaqi Hajj & Consultancy'}
              </span>
            </div>
          </button>

          {/* Desktop Navigation */}
          <nav className="hidden lg:flex items-center gap-1.5 xl:gap-2 min-w-0" aria-label="প্রধান নেভিগেশন">
            <div
              ref={navPillContainerRef}
              className="relative flex items-center gap-0.5 xl:gap-1 p-1 rounded-xl bg-[#F2F4F0] border border-[#E3E7E2]"
            >
              <span
                ref={navPillRef}
                aria-hidden="true"
                className="liquid-pill-bg bg-[#0B3D2E]"
              />
              {navLinks.map((link) => {
                const isActive = currentPage === link.id;
                return (
                  <button
                    key={link.id}
                    type="button"
                    data-liquid-active={isActive ? 'true' : undefined}
                    onClick={() => handleNavClick(link.id)}
                    className={`relative z-10 px-2.5 xl:px-3.5 py-2 text-[0.86rem] xl:text-sm font-medium rounded-lg transition-colors duration-150 cursor-pointer whitespace-nowrap shrink-0 ${
                      isActive
                        ? 'text-white font-semibold'
                        : 'text-[#31403A] hover:text-[#0B3D2E]'
                    }`}
                  >
                    {link.label}
                  </button>
                );
              })}
            </div>

            {/* Header Dropdown: Visa Check, Passport Apply & Plane Schedule */}
            <div ref={portalDropdownRef} className="relative">
              <button
                type="button"
                aria-expanded={isPortalMenuOpen}
                onClick={() => setIsPortalMenuOpen((prev) => !prev)}
                className={`px-2.5 xl:px-3.5 py-2 text-[0.86rem] xl:text-sm font-medium rounded-lg transition-colors flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 border ${
                  isPortalMenuOpen
                    ? 'bg-[#0B3D2E] text-white border-[#0B3D2E]'
                    : 'text-[#0B3D2E] bg-[#EEF4F0] hover:bg-[#E1ECE5] border-[#CFE0D5]'
                }`}
              >
                <Globe className={`w-4 h-4 shrink-0 ${isPortalMenuOpen ? 'text-[#C9A24B]' : 'text-[#8B6B23]'}`} />
                <span>ভিসা চেক</span>
                <ChevronDown
                  className={`w-3.5 h-3.5 shrink-0 transition-transform duration-150 ${
                    isPortalMenuOpen ? 'rotate-180 text-[#C9A24B]' : 'text-[#4F5D57]'
                  }`}
                />
              </button>

              {isPortalMenuOpen && (
                <div className="absolute right-0 mt-2 w-[380px] xl:w-[420px] rounded-2xl bg-white border border-[#CFE0D5] shadow-2xl overflow-hidden z-[60] animate-in fade-in slide-in-from-top-2 duration-150">
                  {/* 3 Category Tabs */}
                  <div className="grid grid-cols-3 gap-1 p-1.5 bg-[#F2F5F3] border-b border-[#E3E7E2]">
                    <button
                      type="button"
                      onClick={() => handleOpenPortalTab('visa')}
                      className={`py-2 px-2 rounded-lg text-xs font-bold flex items-center justify-center gap-1 transition-colors cursor-pointer ${
                        portalActiveTab === 'visa'
                          ? 'bg-[#0B3D2E] text-[#C9A24B] shadow-xs'
                          : 'text-[#31403A] hover:bg-white'
                      }`}
                    >
                      <Globe className="w-3.5 h-3.5 shrink-0" />
                      <span>ভিসা চেক</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleOpenPortalTab('passport')}
                      className={`py-2 px-2 rounded-lg text-xs font-bold flex items-center justify-center gap-1 transition-colors cursor-pointer ${
                        portalActiveTab === 'passport'
                          ? 'bg-[#0B3D2E] text-[#C9A24B] shadow-xs'
                          : 'text-[#31403A] hover:bg-white'
                      }`}
                    >
                      <BookOpenCheck className="w-3.5 h-3.5 shrink-0" />
                      <span>পাসপোর্ট আবেদন</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleOpenPortalTab('flight')}
                      className={`py-2 px-2 rounded-lg text-xs font-bold flex items-center justify-center gap-1 transition-colors cursor-pointer ${
                        portalActiveTab === 'flight'
                          ? 'bg-[#0B3D2E] text-[#C9A24B] shadow-xs'
                          : 'text-[#31403A] hover:bg-white'
                      }`}
                    >
                      <Plane className="w-3.5 h-3.5 shrink-0" />
                      <span>ফ্লাইট শিডিউল</span>
                    </button>
                  </div>

                  {/* Quick Search (Visa & Flight tabs) */}
                  {portalActiveTab !== 'passport' && (
                    <div className="p-2.5 border-b border-stone-100 bg-white">
                      <div className="relative">
                        <Search className="w-3.5 h-3.5 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                          type="text"
                          value={portalSearch}
                          onChange={(e) => setPortalSearch(e.target.value)}
                          placeholder={
                            portalActiveTab === 'visa'
                              ? 'দেশ খুঁজুন... (সৌদি, দুবাই, USA)'
                              : 'এয়ারলাইন্স বা রুট খুঁজুন...'
                          }
                          className="w-full pl-8 pr-7 py-1.5 text-xs rounded-lg border border-stone-200 bg-stone-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#C9A24B]"
                        />
                        {portalSearch && (
                          <button
                            type="button"
                            onClick={() => setPortalSearch('')}
                            className="absolute right-2 top-1/2 -translate-y-1/2 text-stone-400 hover:text-stone-700 cursor-pointer"
                            aria-label="সার্চ মুছুন"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  )}

                  {/* Dropdown Link List */}
                  <div className="max-h-[340px] overflow-y-auto p-2 space-y-1 bg-white">
                    {portalActiveTab === 'visa' &&
                      (filteredVisaPortals.length === 0 ? (
                        <p className="py-6 text-center text-xs text-stone-500">
                          কোনো ভিসা পোর্টাল পাওয়া যায়নি।
                        </p>
                      ) : (
                        filteredVisaPortals.map((item) => (
                          <a
                            key={item.id}
                            href={item.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            onClick={() => setIsPortalMenuOpen(false)}
                            className={`flex items-center justify-between gap-2.5 px-3 py-2 rounded-xl border transition-colors ${
                              item.hajjUmrah
                                ? 'bg-[#EEF5F1] border-[#CFE0D5] hover:bg-[#E1ECE5]'
                                : 'bg-white border-stone-100 hover:bg-stone-50 hover:border-stone-200'
                            }`}
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              <span className="text-lg leading-none shrink-0">{item.flag}</span>
                              <div className="min-w-0">
                                <span className="block text-xs font-bold text-[#0B3D2E] truncate">
                                  {item.countryBn}
                                </span>
                                <span className="block text-[10.5px] text-stone-500 truncate">
                                  {item.domain}
                                </span>
                              </div>
                            </div>
                            <ExternalLink className="w-3.5 h-3.5 text-[#8B6B23] shrink-0" />
                          </a>
                        ))
                      ))}

                    {portalActiveTab === 'passport' &&
                      PASSPORT_PORTALS.map((item) => (
                        <a
                          key={item.id}
                          href={item.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={() => setIsPortalMenuOpen(false)}
                          className="flex items-center justify-between gap-2.5 px-3 py-2.5 rounded-xl bg-[#EEF5F1] hover:bg-[#E1ECE5] border border-[#CFE0D5] transition-colors"
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <span className="text-lg leading-none shrink-0">{item.flag}</span>
                            <div className="min-w-0">
                              <span className="block text-xs font-bold text-[#0B3D2E]">
                                {item.countryBn}
                              </span>
                              <span className="block text-[10.5px] text-stone-600 line-clamp-2 mt-0.5">
                                {item.noteBn}
                              </span>
                            </div>
                          </div>
                          <ExternalLink className="w-3.5 h-3.5 text-[#8B6B23] shrink-0" />
                        </a>
                      ))}

                    {portalActiveTab === 'flight' &&
                      (filteredFlightLinks.length === 0 ? (
                        <p className="py-6 text-center text-xs text-stone-500">
                          কোনো ফ্লাইট শিডিউল লিংক পাওয়া যায়নি।
                        </p>
                      ) : (
                        filteredFlightLinks.map((link) => (
                          <a
                            key={link.id}
                            href={link.websiteUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            onClick={() => setIsPortalMenuOpen(false)}
                            className="flex items-center justify-between gap-2.5 px-3 py-2 rounded-xl bg-white hover:bg-[#F8F9F7] border border-stone-100 hover:border-[#CFE0D5] transition-colors"
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              <div className="w-7 h-7 rounded-lg bg-[#0B3D2E] text-[#C9A24B] flex items-center justify-center shrink-0">
                                <Plane className="w-3.5 h-3.5" />
                              </div>
                              <div className="min-w-0">
                                <div className="flex items-center gap-1.5">
                                  <span className="text-xs font-bold text-[#0B3D2E] truncate">
                                    {link.airlineName}
                                  </span>
                                  <span className="text-[9.5px] font-bold px-1.5 py-0.5 rounded bg-amber-50 border border-amber-200 text-amber-900 shrink-0">
                                    {link.flightType === 'direct'
                                      ? 'ডাইরেক্ট'
                                      : link.flightType === 'transit'
                                        ? 'ট্রানজিট'
                                        : 'ডাইরেক্ট/ট্রানজিট'}
                                  </span>
                                </div>
                                <span className="block text-[10.5px] text-stone-500 truncate">
                                  {link.route || link.websiteUrl}
                                </span>
                              </div>
                            </div>
                            <ExternalLink className="w-3.5 h-3.5 text-[#8B6B23] shrink-0" />
                          </a>
                        ))
                      ))}
                  </div>
                </div>
              )}
            </div>

            {/* Admin page link if logged in (hidden inside admin panel header) */}
            {isAdminLoggedIn && currentPage !== 'admin' && (
              <button
                onClick={() => handleNavClick('admin')}
                className="px-2.5 xl:px-3.5 py-2 text-[0.86rem] xl:text-sm font-semibold rounded-lg transition-colors flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 bg-[#C9A24B]/15 text-[#0B3D2E] hover:bg-[#C9A24B]/25 border border-[#C9A24B]/40"
              >
                <ShieldCheck className="w-4 h-4 text-[#8B6B23] shrink-0" />
                <span>এডমিন প্যানেল</span>
              </button>
            )}
          </nav>

          {/* Header Action Buttons (WhatsApp, Call, Login, Mobile Menu) */}
          <div className="flex items-center gap-[6px] shrink-0">
            {/* Hide WhatsApp & Call icons when logged into Admin Panel; visible again on logout/homepage */}
            {!isAdminLoggedIn && (
              <>
                {/* 1. WhatsApp Button (হোয়াটস অ্যাপ বাটন) */}
                <a
                  href={`https://wa.me/${normalizeWhatsAppDigits(
                    siteSettings.footer?.whatsapp || companyInfo.whatsapp || companyInfo.phone1
                  )}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex h-[32px] w-[32px] items-center justify-center p-0 text-white bg-[#1FA855] hover:bg-[#198E47] rounded-full transition-colors cursor-pointer shrink-0"
                  title="হোয়াটসঅ্যাপে চ্যাট করুন"
                  aria-label="হোয়াটসঅ্যাপে চ্যাট করুন"
                >
                  <WhatsAppIcon className="w-[16px] h-[16px] text-white shrink-0" />
                </a>

                {/* 2. Call Button (কল করুন — uses exact WhatsApp number) */}
                <a
                  href={toCallHrefFromWhatsApp(
                    siteSettings.footer?.whatsapp || companyInfo.whatsapp,
                    companyInfo.phone1 || companyInfo.phone1Display
                  )}
                  className="hidden md:inline-flex h-[32px] items-center gap-[5px] px-[10px] text-[13px] font-medium text-white bg-[#0B3D2E] hover:bg-[#0B3D2E] rounded-lg transition-colors whitespace-nowrap shrink-0 leading-none"
                  title="সরাসরি কল করুন"
                >
                  <Phone className="w-[13px] h-[13px] text-[#C9A24B] shrink-0" />
                  <span>কল করুন</span>
                </a>
              </>
            )}

            {/* 3. Login / Profile Button (হাজী প্রোফাইল ও এডমিন লগইন) */}
            {activeHajiSession ? (
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={handleOpenProfile}
                  className="px-2 sm:px-3 py-1.5 text-xs font-bold text-[#0B3D2E] bg-emerald-50 hover:bg-emerald-100 border border-emerald-400 rounded-full shadow-xs flex items-center gap-1.5 transition-all cursor-pointer relative"
                  title="আমার প্রোফাইল ও জমার হিস্টোরি দেখুন"
                >
                  {activeHajiSession.photoUrl ? (
                    <img
                      src={activeHajiSession.photoUrl}
                      alt={activeHajiSession.nameBn || activeHajiSession.name}
                      className="w-5 h-5 rounded-full object-cover border border-[#C9A24B] shrink-0"
                    />
                  ) : (
                    <span className="w-5 h-5 rounded-full bg-[#0B3D2E] text-[#C9A24B] flex items-center justify-center shrink-0">
                      <User className="w-3 h-3" />
                    </span>
                  )}
                  <span className="max-w-[78px] sm:max-w-[130px] truncate">
                    {activeHajiSession.nameBn || activeHajiSession.name}
                  </span>
                  <span className="hidden sm:inline text-[10px] font-bold text-emerald-800 bg-emerald-200/70 px-1.5 py-0.5 rounded">
                    প্রোফাইল
                  </span>
                  {activeHajiPendingPayments > 0 && (
                    <span className="inline-flex items-center justify-center min-w-[16px] h-4 px-1 text-[10px] font-extrabold bg-amber-500 text-white rounded-full">
                      {activeHajiPendingPayments}
                    </span>
                  )}
                </button>
                <button
                  type="button"
                  onClick={hajiLogout}
                  className="p-1.5 text-stone-500 hover:text-rose-600 rounded-full hover:bg-stone-100 transition-colors cursor-pointer"
                  title="হাজী লগআউট"
                >
                  <LogOut className="w-3.5 h-3.5" />
                </button>
              </div>
            ) : isAdminLoggedIn ? (
              <div className="flex items-center gap-1 shrink-0">
                <button
                  onClick={() => handleNavClick('admin')}
                  className="px-2.5 sm:px-3 py-1.5 text-xs font-bold text-[#0B3D2E] bg-[#C9A24B] hover:bg-[#c99f5e] rounded-full shadow-xs flex items-center gap-1.5 transition-all cursor-pointer whitespace-nowrap"
                  title="এডমিন ড্যাশবোর্ড"
                >
                  <UserCheck className="w-3.5 h-3.5 shrink-0" />
                  <span className="hidden sm:inline">এডমিন</span>
                </button>
                <button
                  onClick={handleLogout}
                  className="p-1.5 text-stone-500 hover:text-rose-600 rounded-full hover:bg-stone-100 transition-colors cursor-pointer"
                  title="এডমিন লগআউট"
                >
                  <LogOut className="w-3.5 h-3.5" />
                </button>
              </div>
            ) : (
              <button
                onClick={onOpenLogin}
                className="inline-flex h-[32px] w-[32px] items-center justify-center p-0 font-bold text-[#0B3D2E] bg-[#C9A24B]/18 hover:bg-[#C9A24B]/32 border border-[#C9A24B]/65 rounded-full transition-colors cursor-pointer shrink-0"
                title="লগইন করুন"
                aria-label="লগইন করুন"
              >
                <Lock className="w-[14px] h-[14px] text-[#8B6B23]" />
              </button>
            )}

            {/* 4. Mobile Hamburger Menu Toggle */}
            <button
              onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
              className="lg:hidden inline-flex h-[32px] w-[32px] items-center justify-center rounded-lg text-[#0B3D2E] hover:bg-stone-100 focus:outline-none cursor-pointer shrink-0"
              aria-label="Toggle navigation menu"
            >
              {mobileMenuOpen ? (
                <X className="w-[19px] h-[19px] text-[#0B3D2E]" />
              ) : (
                <Menu className="w-[19px] h-[19px] text-[#0B3D2E]" />
              )}
            </button>
          </div>
        </div>
      </div>

      {/* Mobile Drawer Menu */}
      {mobileMenuOpen && (
        <div className="lg:hidden bg-white border-b border-[#E3E7E2] px-4 pt-3 pb-6 shadow-lg animate-in slide-in-from-top-4 duration-200">
          <div className="space-y-1 motion-tab-enter">
            <div ref={mobileNavContainerRef} className="relative space-y-1 p-1 rounded-xl bg-[#F4F6F3] border border-[#E3E7E2]">
              <span
                ref={mobileNavPillRef}
                aria-hidden="true"
                className="liquid-pill-bg bg-[#0B3D2E]"
              />
              {navLinks.map((link) => {
                const isActive = currentPage === link.id;
                return (
                  <button
                    key={link.id}
                    type="button"
                    data-liquid-active={isActive ? 'true' : undefined}
                    onClick={() => handleNavClick(link.id)}
                    className={`relative z-10 w-full text-left px-4 py-3 rounded-lg text-base font-semibold transition-colors duration-200 cursor-pointer ${
                      isActive
                        ? 'text-[#C9A24B]'
                        : 'text-[#2D3A34] hover:text-[#0B3D2E]'
                    }`}
                  >
                    {link.label}
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              onClick={handleJumpToDirectors}
              className="w-full text-left px-4 py-3 rounded-lg text-base font-semibold text-[#0B3D2E] hover:bg-[#F4F6F3] flex items-center gap-2 cursor-pointer"
            >
              <Users className="w-5 h-5 text-[#8B6B23]" />
              <span>পরিচালনা পর্ষদ</span>
            </button>

            {/* Mobile Expandable Dropdown: Visa Check, Passport Apply & Plane Schedule */}
            <div className="rounded-xl border border-[#C9D8CF] bg-[#EEF4F0] overflow-hidden">
              <button
                type="button"
                aria-expanded={isMobilePortalOpen}
                onClick={() => setIsMobilePortalOpen((prev) => !prev)}
                className="w-full text-left px-4 py-3 text-base font-semibold text-[#0B3D2E] flex items-center justify-between gap-2 cursor-pointer"
              >
                <span className="flex items-center gap-2">
                  <Globe className="w-5 h-5 text-[#8B6B23] shrink-0" />
                  <span>ভিসা চেক, পাসপোর্ট ও ফ্লাইট</span>
                </span>
                <ChevronDown
                  className={`w-4 h-4 text-[#0B3D2E] transition-transform duration-150 ${
                    isMobilePortalOpen ? 'rotate-180' : ''
                  }`}
                />
              </button>

              {isMobilePortalOpen && (
                <div className="bg-white border-t border-[#C9D8CF] p-2.5 space-y-2.5">
                  <div className="grid grid-cols-3 gap-1 p-1 rounded-lg bg-[#F2F5F3]">
                    <button
                      type="button"
                      onClick={() => {
                        setPortalActiveTab('visa');
                        setPortalSearch('');
                      }}
                      className={`py-1.5 px-1 rounded-md text-[11px] font-bold cursor-pointer ${
                        portalActiveTab === 'visa'
                          ? 'bg-[#0B3D2E] text-[#C9A24B]'
                          : 'text-[#31403A]'
                      }`}
                    >
                      ভিসা চেক
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setPortalActiveTab('passport');
                        setPortalSearch('');
                      }}
                      className={`py-1.5 px-1 rounded-md text-[11px] font-bold cursor-pointer ${
                        portalActiveTab === 'passport'
                          ? 'bg-[#0B3D2E] text-[#C9A24B]'
                          : 'text-[#31403A]'
                      }`}
                    >
                      পাসপোর্ট
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setPortalActiveTab('flight');
                        setPortalSearch('');
                      }}
                      className={`py-1.5 px-1 rounded-md text-[11px] font-bold cursor-pointer ${
                        portalActiveTab === 'flight'
                          ? 'bg-[#0B3D2E] text-[#C9A24B]'
                          : 'text-[#31403A]'
                      }`}
                    >
                      ফ্লাইট
                    </button>
                  </div>

                  {portalActiveTab !== 'passport' && (
                    <div className="relative">
                      <Search className="w-3.5 h-3.5 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        type="text"
                        value={portalSearch}
                        onChange={(e) => setPortalSearch(e.target.value)}
                        placeholder={
                          portalActiveTab === 'visa'
                            ? 'দেশ খুঁজুন...'
                            : 'এয়ারলাইন্স খুঁজুন...'
                        }
                        className="w-full pl-8 pr-7 py-1.5 text-xs rounded-lg border border-stone-200 bg-stone-50 focus:outline-none focus:ring-2 focus:ring-[#C9A24B]"
                      />
                      {portalSearch && (
                        <button
                          type="button"
                          onClick={() => setPortalSearch('')}
                          className="absolute right-2 top-1/2 -translate-y-1/2 text-stone-400 cursor-pointer"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  )}

                  <div className="max-h-60 overflow-y-auto space-y-1">
                    {portalActiveTab === 'visa' &&
                      filteredVisaPortals.map((item) => (
                        <a
                          key={item.id}
                          href={item.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={() => setMobileMenuOpen(false)}
                          className="flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg bg-stone-50 border border-stone-100 text-xs font-bold text-[#0B3D2E]"
                        >
                          <span className="truncate">
                            {item.flag} {item.countryBn}
                          </span>
                          <ExternalLink className="w-3.5 h-3.5 text-[#8B6B23] shrink-0" />
                        </a>
                      ))}

                    {portalActiveTab === 'passport' &&
                      PASSPORT_PORTALS.map((item) => (
                        <a
                          key={item.id}
                          href={item.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={() => setMobileMenuOpen(false)}
                          className="flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg bg-[#EEF5F1] border border-[#CFE0D5] text-xs font-bold text-[#0B3D2E]"
                        >
                          <span className="truncate">
                            {item.flag} {item.countryBn}
                          </span>
                          <ExternalLink className="w-3.5 h-3.5 text-[#8B6B23] shrink-0" />
                        </a>
                      ))}

                    {portalActiveTab === 'flight' &&
                      filteredFlightLinks.map((link) => (
                        <a
                          key={link.id}
                          href={link.websiteUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={() => setMobileMenuOpen(false)}
                          className="flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg bg-stone-50 border border-stone-100 text-xs font-bold text-[#0B3D2E]"
                        >
                          <span className="truncate flex items-center gap-1.5">
                            <Plane className="w-3.5 h-3.5 text-[#8B6B23] shrink-0" />
                            <span className="truncate">{link.airlineName}</span>
                          </span>
                          <ExternalLink className="w-3.5 h-3.5 text-[#8B6B23] shrink-0" />
                        </a>
                      ))}
                  </div>
                </div>
              )}
            </div>

            {/* Mobile Admin Link */}
            {isAdminLoggedIn && currentPage !== 'admin' && (
              <button
                onClick={() => handleNavClick('admin')}
                className="w-full text-left px-4 py-3 rounded-lg text-base font-semibold bg-[#0B3D2E] text-[#C9A24B] flex items-center justify-between"
              >
                <span>এডমিন ড্যাশবোর্ড</span>
                <ShieldCheck className="w-4 h-4" />
              </button>
            )}
          </div>

          <div className="mt-4 pt-4 border-t border-[#E3E7E2] flex flex-col gap-2.5">
            {activeHajiSession ? (
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    handleOpenProfile();
                  }}
                  className="flex-1 py-2.5 px-4 bg-[#EEF4F0] hover:bg-[#E1ECE5] text-[#0B3D2E] font-semibold rounded-lg text-center text-sm flex items-center justify-center gap-1.5 border border-[#C9D8CF] cursor-pointer"
                >
                  <User className="w-4 h-4 text-[#0B3D2E]" />
                  <span className="truncate">আমার প্রোফাইল ({activeHajiSession.nameBn || activeHajiSession.name})</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    hajiLogout();
                    setMobileMenuOpen(false);
                  }}
                  className="py-2.5 px-4 bg-rose-50 text-rose-700 font-semibold rounded-lg text-center text-sm cursor-pointer"
                >
                  লগআউট
                </button>
              </div>
            ) : isAdminLoggedIn ? (
              <div className="flex gap-2">
                <button
                  onClick={() => handleNavClick('admin')}
                  className="flex-1 py-2.5 px-4 bg-[#0B3D2E] text-[#C9A24B] font-semibold rounded-lg text-center text-sm"
                >
                  এডমিন প্যানেল
                </button>
                <button
                  onClick={() => {
                    handleLogout();
                    setMobileMenuOpen(false);
                  }}
                  className="py-2.5 px-4 bg-rose-50 text-rose-700 font-semibold rounded-lg text-center text-sm"
                >
                  লগআউট
                </button>
              </div>
            ) : (
              <button
                onClick={() => {
                  setMobileMenuOpen(false);
                  onOpenLogin();
                }}
                className="w-full py-2.5 px-4 bg-[#F4F6F3] hover:bg-[#E8ECE8] text-[#0B3D2E] font-semibold rounded-lg text-center flex items-center justify-center gap-2 text-sm border border-[#E3E7E2]"
              >
                <Lock className="w-4 h-4 text-[#8B6B23]" />
                <span>লগইন (হাজী ও এডমিন পোর্টাল)</span>
              </button>
            )}

            <button
              onClick={() => {
                setMobileMenuOpen(false);
                onOpenInquiry();
              }}
              className="w-full py-2.5 px-4 bg-[#C9A24B] hover:bg-[#B58E38] text-[#0B3D2E] font-semibold rounded-lg text-center shadow-xs"
            >
              প্যাকেজ অনুসন্ধান করুন
            </button>

            {!isAdminLoggedIn && (
              <>
                <a
                  href={`https://wa.me/${normalizeWhatsAppDigits(
                    siteSettings.footer?.whatsapp || companyInfo.whatsapp || companyInfo.phone1
                  )}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full py-2.5 px-4 bg-[#1FA855] hover:bg-[#199147] text-white font-semibold rounded-lg text-center flex items-center justify-center gap-2 text-sm shadow-xs transition-colors"
                >
                  <WhatsAppIcon className="w-4 h-4 text-white shrink-0" />
                  <span>হোয়াটসঅ্যাপে চ্যাট করুন</span>
                </a>

                <a
                  href={toCallHrefFromWhatsApp(
                    siteSettings.footer?.whatsapp || companyInfo.whatsapp,
                    companyInfo.phone1 || companyInfo.phone1Display
                  )}
                  className="w-full py-2.5 px-4 bg-[#0B3D2E] hover:bg-[#0B3D2E] text-white font-medium rounded-lg text-center flex items-center justify-center gap-2 text-sm"
                >
                  <Phone className="w-4 h-4 text-[#C9A24B]" />
                  <span>
                    সরাসরি কল:{' '}
                    {toWhatsAppDisplayPhone(
                      siteSettings.footer?.whatsapp || companyInfo.whatsapp,
                      companyInfo.phone1Display
                    )}
                  </span>
                </a>
              </>
            )}
          </div>
        </div>
      )}
    </header>
  );
};
