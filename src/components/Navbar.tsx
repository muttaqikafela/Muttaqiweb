import React, { useState } from 'react';
import { PageId } from '../types';
import { useAdmin } from '../context/AdminContext';
import { useSite } from '../context/SiteContext';
import { useLiquidIndicator } from '../utils/liquidMotion';
import {
  Phone,
  Mail,
  MapPin,
  Menu,
  X,
  Compass,
  Lock,
  UserCheck,
  LogOut,
  Sparkles,
  ShieldCheck,
  Globe,
  User,
  Users
} from 'lucide-react';
import { FacebookIcon, YoutubeIcon, WhatsAppIcon } from './BrandIcons';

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
  const handleLogout = () => { developerLogout(); logout(); };
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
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

  const handleJumpToVisaPortal = () => {
    setMobileMenuOpen(false);
    if (currentPage !== 'home') {
      setCurrentPage('home');
      setTimeout(() => {
        const el = document.getElementById('visa-check-portal');
        if (el) el.scrollIntoView({ behavior: 'smooth' });
      }, 150);
    } else {
      const el = document.getElementById('visa-check-portal');
      if (el) el.scrollIntoView({ behavior: 'smooth' });
    }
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
    <header className="sticky top-0 z-50 bg-white/95 backdrop-blur-md shadow-sm border-b border-[#DCB473]/30" style={{ fontFamily: 'var(--font-header)' }}>
      {/* Main Navbar */}
      <div className="w-full max-w-full mx-auto px-3 sm:px-5 lg:px-6 xl:px-8">
        <div className="flex justify-between items-center h-20 gap-2 xl:gap-4">
          {/* Logo Branding */}
          <button
            onClick={() => handleNavClick('home')}
            className="flex items-center gap-2 sm:gap-2.5 text-left group focus:outline-none cursor-pointer min-w-0 flex-1 md:flex-initial md:shrink-0"
          >
            {siteSettings.logoUrl ? (
              <img src={siteSettings.logoUrl} alt="logo" className="w-9 h-9 sm:w-11 sm:h-11 object-contain rounded-full bg-white shrink-0" />
            ) : (
              <div className="w-9 h-9 sm:w-11 sm:h-11 rounded-full bg-gradient-to-br from-[#DCB473] to-[#997334] p-0.5 shadow-md group-hover:scale-105 transition-transform shrink-0">
                <div className="w-full h-full rounded-full bg-[#0f2922] flex items-center justify-center text-[#DCB473]">
                  <Compass className="w-5 h-5 sm:w-6 sm:h-6 animate-pulse" />
                </div>
              </div>
            )}
            <div className="min-w-0 md:shrink-0">
              <span className="block text-[13px] sm:text-base lg:text-[17px] xl:text-xl 2xl:text-2xl font-bold tracking-tight text-[#0f2922] leading-tight whitespace-nowrap">
                {siteSettings.siteNameBn || 'মুত্তাকী হজ্ব ও কন্সাল্টেন্সি'}
              </span>
              <span className="block text-[8.5px] sm:text-[10px] xl:text-[11px] font-medium text-stone-500 tracking-wider whitespace-nowrap">
                {(siteSettings.siteNameEn || 'Muttaqi Hajj & Consultancy').toUpperCase()}
              </span>
            </div>
          </button>

          {/* Desktop Navigation */}
          <nav className="hidden lg:flex items-center gap-1 xl:gap-2 min-w-0">
            <div
              ref={navPillContainerRef}
              className="relative flex items-center gap-0.5 xl:gap-1 p-1 rounded-xl bg-stone-100/70 border border-stone-200/70"
            >
              <span
                ref={navPillRef}
                aria-hidden="true"
                className="liquid-pill-bg bg-gradient-to-r from-[#0f2922] via-[#164035] to-[#0f2922]"
              />
              {navLinks.map((link) => {
                const isActive = currentPage === link.id;
                return (
                  <button
                    key={link.id}
                    type="button"
                    data-liquid-active={isActive ? 'true' : undefined}
                    onClick={() => handleNavClick(link.id)}
                    className={`relative z-10 px-2 xl:px-3 py-1.5 text-xs xl:text-[15px] font-semibold rounded-lg transition-colors duration-200 cursor-pointer whitespace-nowrap ${
                      isActive
                        ? 'text-[#DCB473]'
                        : 'text-stone-700 hover:text-[#0f2922]'
                    }`}
                  >
                    {link.label}
                  </button>
                );
              })}
            </div>

            {/* Direct Visa Check & Passport Link */}
            <button
              type="button"
              onClick={handleJumpToVisaPortal}
              className="px-2.5 xl:px-3 py-1.5 xl:py-2 text-xs xl:text-sm font-bold rounded-lg text-emerald-900 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 transition-all flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
            >
              <Globe className="w-3.5 h-3.5 xl:w-4 xl:h-4 text-[#b88e44] shrink-0" />
              <span>ভিসা চেক</span>
            </button>

            {/* Admin page link if logged in (hidden inside admin panel header) */}
            {isAdminLoggedIn && currentPage !== 'admin' && (
              <button
                onClick={() => handleNavClick('admin')}
                className="px-2.5 xl:px-3.5 py-1.5 xl:py-2 text-xs xl:text-sm font-bold rounded-xl transition-all flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 bg-[#DCB473]/20 text-[#0f2922] hover:bg-[#DCB473]/30 border border-[#DCB473]/40"
              >
                <ShieldCheck className="w-3.5 h-3.5 xl:w-4 xl:h-4 text-[#b88e44] shrink-0" />
                <span>এডমিন প্যানেল</span>
              </button>
            )}
          </nav>

          {/* Header Action Buttons (WhatsApp, Call, Login, Mobile Menu) */}
          <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
            {/* 1. WhatsApp Button (হোয়াটস অ্যাপ বাটন) */}
            <a
              href={
                companyInfo.whatsapp ||
                `https://wa.me/${(companyInfo.phone1 || '01768232501').replace(/[^0-9]/g, '')}`
              }
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex h-9 w-9 sm:h-10 sm:w-10 items-center justify-center p-0 text-white bg-[#25D366] hover:bg-[#20ba59] rounded-full shadow-xs transition-all hover:shadow active:scale-95 cursor-pointer shrink-0"
              title="হোয়াটসঅ্যাপে চ্যাট করুন"
              aria-label="হোয়াটসঅ্যাপে চ্যাট করুন"
            >
              <WhatsAppIcon className="w-5 h-5 sm:w-[22px] sm:h-[22px] text-white shrink-0" />
            </a>

            {/* 2. Call Button (কল করুন) */}
            <a
              href={`tel:${companyInfo.phone1}`}
              className="hidden md:inline-flex items-center gap-1.5 px-3.5 sm:px-4 py-2 text-xs sm:text-sm font-medium text-white bg-[#0f2922] hover:bg-[#183d34] rounded-full shadow-xs transition-all hover:shadow active:scale-95 border border-[#DCB473]/30 whitespace-nowrap shrink-0"
              title="সরাসরি কল করুন"
            >
              <Phone className="w-3.5 h-3.5 text-[#DCB473] shrink-0" />
              <span>কল করুন</span>
            </a>

            {/* 3. Login / Profile Button (হাজী প্রোফাইল ও এডমিন লগইন) */}
            {activeHajiSession ? (
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={handleOpenProfile}
                  className="px-2 sm:px-3 py-1.5 text-xs font-bold text-[#0f2922] bg-emerald-50 hover:bg-emerald-100 border border-emerald-400 rounded-full shadow-xs flex items-center gap-1.5 transition-all cursor-pointer relative"
                  title="আমার প্রোফাইল ও জমার হিস্টোরি দেখুন"
                >
                  {activeHajiSession.photoUrl ? (
                    <img
                      src={activeHajiSession.photoUrl}
                      alt={activeHajiSession.nameBn || activeHajiSession.name}
                      className="w-5 h-5 rounded-full object-cover border border-[#DCB473] shrink-0"
                    />
                  ) : (
                    <span className="w-5 h-5 rounded-full bg-[#0f2922] text-[#DCB473] flex items-center justify-center shrink-0">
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
                  className="px-2.5 sm:px-3 py-1.5 text-xs font-bold text-[#0f2922] bg-[#DCB473] hover:bg-[#c99f5e] rounded-full shadow-xs flex items-center gap-1.5 transition-all cursor-pointer whitespace-nowrap"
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
                className="inline-flex h-9 w-9 sm:h-10 sm:w-10 items-center justify-center p-0 font-bold text-[#0f2922] bg-[#DCB473]/20 hover:bg-[#DCB473]/35 border border-[#DCB473]/70 rounded-full transition-all shadow-xs hover:shadow active:scale-95 cursor-pointer shrink-0"
                title="লগইন করুন"
                aria-label="লগইন করুন"
              >
                <Lock className="w-4 h-4 text-[#8d6928]" />
              </button>
            )}

            {/* 4. Mobile Hamburger Menu Toggle */}
            <button
              onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
              className="lg:hidden p-2 rounded-lg text-stone-700 hover:text-stone-900 hover:bg-stone-100 focus:outline-none cursor-pointer"
              aria-label="Toggle navigation menu"
            >
              {mobileMenuOpen ? (
                <X className="w-6 h-6 text-[#0f2922]" />
              ) : (
                <Menu className="w-6 h-6 text-[#0f2922]" />
              )}
            </button>
          </div>
        </div>
      </div>

      {/* Mobile Drawer Menu */}
      {mobileMenuOpen && (
        <div className="lg:hidden bg-white border-b border-stone-200 px-4 pt-3 pb-6 shadow-xl animate-in slide-in-from-top-4 duration-200">
          <div className="space-y-1 motion-tab-enter">
            <div ref={mobileNavContainerRef} className="relative space-y-1 p-1 rounded-xl bg-stone-100/80 border border-stone-200/70">
              <span
                ref={mobileNavPillRef}
                aria-hidden="true"
                className="liquid-pill-bg bg-gradient-to-r from-[#0f2922] via-[#164035] to-[#0f2922]"
              />
              {navLinks.map((link) => {
                const isActive = currentPage === link.id;
                return (
                  <button
                    key={link.id}
                    type="button"
                    data-liquid-active={isActive ? 'true' : undefined}
                    onClick={() => handleNavClick(link.id)}
                    className={`relative z-10 w-full text-left px-4 py-3 rounded-lg text-lg font-semibold transition-colors duration-200 cursor-pointer ${
                      isActive
                        ? 'text-[#DCB473]'
                        : 'text-stone-700 hover:text-[#0f2922]'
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
              className="w-full text-left px-4 py-3 rounded-lg text-lg font-semibold text-[#0f2922] hover:bg-stone-50 flex items-center gap-2 cursor-pointer"
            >
              <Users className="w-5 h-5 text-[#b88e44]" />
              <span>পরিচালনা পর্ষদ</span>
            </button>

            <button
              type="button"
              onClick={handleJumpToVisaPortal}
              className="w-full text-left px-4 py-3 rounded-lg text-lg font-bold bg-emerald-50 text-[#0f2922] border border-emerald-200 flex items-center gap-2 cursor-pointer"
            >
              <Globe className="w-5 h-5 text-[#b88e44]" />
              <span>ভিসা চেক ও পাসপোর্ট আবেদন</span>
            </button>

            {/* Mobile Admin Link */}
            {isAdminLoggedIn && currentPage !== 'admin' && (
              <button
                onClick={() => handleNavClick('admin')}
                className="w-full text-left px-4 py-3 rounded-lg text-lg font-bold bg-[#0f2922] text-[#DCB473] flex items-center justify-between"
              >
                <span>এডমিন ড্যাশবোর্ড</span>
                <ShieldCheck className="w-4 h-4" />
              </button>
            )}
          </div>

          <div className="mt-4 pt-4 border-t border-stone-100 flex flex-col gap-2.5">
            {activeHajiSession ? (
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    handleOpenProfile();
                  }}
                  className="flex-1 py-2.5 px-4 bg-emerald-100 hover:bg-emerald-200 text-emerald-950 font-bold rounded-lg text-center text-sm flex items-center justify-center gap-1.5 border border-emerald-300 cursor-pointer"
                >
                  <User className="w-4 h-4 text-emerald-700" />
                  <span className="truncate">আমার প্রোফাইল ({activeHajiSession.nameBn || activeHajiSession.name})</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    hajiLogout();
                    setMobileMenuOpen(false);
                  }}
                  className="py-2.5 px-4 bg-rose-50 text-rose-600 font-semibold rounded-lg text-center text-sm cursor-pointer"
                >
                  লগআউট
                </button>
              </div>
            ) : isAdminLoggedIn ? (
              <div className="flex gap-2">
                <button
                  onClick={() => handleNavClick('admin')}
                  className="flex-1 py-2.5 px-4 bg-[#0f2922] text-[#DCB473] font-bold rounded-lg text-center text-sm"
                >
                  এডমিন প্যানেল
                </button>
                <button
                  onClick={() => {
                    handleLogout();
                    setMobileMenuOpen(false);
                  }}
                  className="py-2.5 px-4 bg-rose-50 text-rose-600 font-semibold rounded-lg text-center text-sm"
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
                className="w-full py-2.5 px-4 bg-stone-100 hover:bg-stone-200 text-[#0f2922] font-bold rounded-lg text-center flex items-center justify-center gap-2 text-sm border border-stone-200"
              >
                <Lock className="w-4 h-4 text-[#b88e44]" />
                <span>লগইন (হাজী ও এডমিন পোর্টাল)</span>
              </button>
            )}

            <button
              onClick={() => {
                setMobileMenuOpen(false);
                onOpenInquiry();
              }}
              className="w-full py-2.5 px-4 bg-[#DCB473] text-[#0f2922] font-semibold rounded-lg text-center shadow-sm"
            >
              প্যাকেজ অনুসন্ধান করুন
            </button>

            <a
              href={
                companyInfo.whatsapp ||
                `https://wa.me/${(companyInfo.phone1 || '01768232501').replace(/[^0-9]/g, '')}`
              }
              target="_blank"
              rel="noopener noreferrer"
              className="w-full py-2.5 px-4 bg-[#25D366] hover:bg-[#20ba59] text-white font-bold rounded-lg text-center flex items-center justify-center gap-2 text-sm shadow-xs transition-colors"
            >
              <WhatsAppIcon className="w-4 h-4 text-white shrink-0" />
              <span>হোয়াটসঅ্যাপে চ্যাট করুন</span>
            </a>

            <a
              href={`tel:${companyInfo.phone1}`}
              className="w-full py-2.5 px-4 bg-[#0f2922] text-white font-medium rounded-lg text-center flex items-center justify-center gap-2 text-sm"
            >
              <Phone className="w-4 h-4 text-[#DCB473]" />
              <span>সরাসরি কল: {companyInfo.phone1Display}</span>
            </a>
          </div>
        </div>
      )}
    </header>
  );
};
