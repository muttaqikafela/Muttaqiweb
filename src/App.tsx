import React, { useState, useEffect } from 'react';
import { PageId, ServiceItem } from './types';
import { AdminProvider, useAdmin } from './context/AdminContext';
import { SiteProvider, useSite } from './context/SiteContext';
import { AdRenderer } from './components/AdRenderer';
import { Navbar } from './components/Navbar';
import { Footer } from './components/Footer';
import { HomePage } from './pages/HomePage';
import { ServicesPage } from './pages/ServicesPage';
import { AboutPage } from './pages/AboutPage';
import { GalleryPage } from './pages/GalleryPage';
import { ContactPage } from './pages/ContactPage';
import { AdminDashboard } from './pages/AdminDashboard';
import { ServiceInquiryModal } from './components/ServiceInquiryModal';
import { ServiceDetailModal } from './components/ServiceDetailModal';
import { AdminLoginModal } from './components/AdminLoginModal';
import { ConfirmDeleteModal } from './components/ConfirmDeleteModal';
import { ServiceEditModal } from './components/ServiceEditModal';
import { GalleryEditModal } from './components/GalleryEditModal';
import { TeamEditModal } from './components/TeamEditModal';
import { ReviewEditModal } from './components/ReviewEditModal';
import { InquiryEditModal } from './components/InquiryEditModal';
import { HajiPortalModal } from './components/HajiPortalModal';
import { ScrollNavigationButtons } from './components/ScrollNavigationButtons';
import { LiveChatWidget } from './components/LiveChatWidget';
import { Button, Toaster, TooltipProvider } from '@/components/ui';
import { CheckCircle, AlertTriangle, RotateCcw, Home, User, Receipt, ArrowLeft } from 'lucide-react';
import {
  parseAppHash,
  navigateToHash,
  setPendingAdminRoute,
  consumePendingAdminRoute,
  ROUTE_CHANGE_EVENT
} from './utils/adminRoutes';

interface ErrorBoundaryState {
  hasError: boolean;
  error: Error | null;
}

class AppErrorBoundary extends React.Component<{ children: React.ReactNode }, ErrorBoundaryState> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { hasError: true, error };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo) {
    console.error('Muttaqi App Runtime Error:', error, info);
  }

  handleResetLocalCacheAndReload = () => {
    try {
      const keysToRemove: string[] = [];
      for (let i = 0; i < window.localStorage.length; i++) {
        const k = window.localStorage.key(i);
        if (k && k.startsWith('muttaqi_')) {
          keysToRemove.push(k);
        }
      }
      keysToRemove.forEach((k) => window.localStorage.removeItem(k));
    } catch {}
    try {
      window.sessionStorage.clear();
    } catch {}
    try {
      window.location.hash = 'home';
    } catch {}
    window.location.reload();
  };

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#F8F9F7] text-[#0B3D2E] flex items-center justify-center p-4">
          <div className="max-w-md w-full bg-white rounded-2xl p-6 sm:p-8 shadow-sm border border-[#E3E7E2] text-center space-y-4">
            <div className="w-14 h-14 rounded-xl bg-[#FBF6EA] text-[#8B6B23] flex items-center justify-center mx-auto border border-[#E6D3A3]">
              <AlertTriangle className="w-7 h-7" />
            </div>
            <div className="space-y-1.5">
              <h1 className="text-xl font-bold text-[#0B3D2E]">পেইজ লোড করতে সমস্যা হয়েছে</h1>
              <p className="text-xs sm:text-sm text-[#4F5D57] leading-relaxed">
                ব্রাউজারের পুরোনো ক্যাশ অথবা সাময়িক ত্রুটির কারণে পেইজটি প্রদর্শিত হতে পারেনি। নিচের বাটনে ক্লিক করে পুনরায় লোড করুন।
              </p>
            </div>
            {this.state.error?.message && (
              <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-[11px] font-mono text-rose-800 break-words text-left">
                {this.state.error.message}
              </div>
            )}
            <div className="flex flex-col gap-2.5 pt-2">
              <Button
                type="button"
                onClick={() => window.location.reload()}
                className="w-full"
              >
                <RotateCcw className="w-4 h-4" />
                <span>পুনরায় রিফ্রেশ করুন</span>
              </Button>
              <Button
                type="button"
                variant="outline"
                onClick={this.handleResetLocalCacheAndReload}
                className="w-full"
              >
                <Home className="w-4 h-4" />
                <span>লোকাল ক্যাশ রিসেট করে হোমে ফিরুন</span>
              </Button>
            </div>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

function AppContent() {
  const { isAdminLoggedIn, toastMessage, activeHajiSession, hajiLogout, hajiFinanceRecords } = useAdmin();
  const { siteSettings } = useSite();
  const [currentPage, setCurrentPage] = useState<PageId>('home');
  const [pageHistory, setPageHistory] = useState<PageId[]>([]);
  const [selectedService, setSelectedService] = useState<ServiceItem | null>(null);
  const [inquiryModalOpen, setInquiryModalOpen] = useState<boolean>(false);
  const [inquiryServiceId, setInquiryServiceId] = useState<string | undefined>(undefined);
  const [loginModalOpen, setLoginModalOpen] = useState<boolean>(false);
  const [hajiProfileOpen, setHajiProfileOpen] = useState<boolean>(false);

  // Hash-based router listener (supports nested #admin/<tab>/<subTab>?modal=..., #login, #profile)
  useEffect(() => {
    const syncFromHash = () => {
      const parsed = parseAppHash();

      if (parsed.isLoginRoute) {
        setCurrentPage('home');
        setLoginModalOpen(true);
        return;
      }

      if (parsed.isHajiProfileRoute) {
        setCurrentPage('home');
        if (activeHajiSession) {
          setHajiProfileOpen(true);
        } else {
          setLoginModalOpen(true);
        }
        return;
      }

      if (parsed.page === 'admin') {
        const fullHash = window.location.hash || '#admin/approvals';
        if (!isAdminLoggedIn) {
          // Keep intended deep route so login lands directly on the requested page/modal
          setPendingAdminRoute(fullHash);
          setCurrentPage('admin');
          setLoginModalOpen(true);
          return;
        }
        setCurrentPage('admin');
        return;
      }

      setCurrentPage(parsed.page);
    };

    syncFromHash();
    window.addEventListener('hashchange', syncFromHash);
    window.addEventListener(ROUTE_CHANGE_EVENT, syncFromHash);
    return () => {
      window.removeEventListener('hashchange', syncFromHash);
      window.removeEventListener(ROUTE_CHANGE_EVENT, syncFromHash);
    };
  }, [isAdminLoggedIn, activeHajiSession]);

  // Direct silent redirect to homepage on any logout (admin or haji)
  useEffect(() => {
    const handleSilentLogoutRedirect = () => {
      setPendingAdminRoute(null);
      setLoginModalOpen(false);
      setHajiProfileOpen(false);
      setSelectedService(null);
      setInquiryModalOpen(false);
      setPageHistory([]);
      setCurrentPage('home');
      navigateToHash('#home', 'replace');
      window.scrollTo({ top: 0, behavior: 'auto' });
    };

    window.addEventListener('muttaqi_admin_logout', handleSilentLogoutRedirect);
    window.addEventListener('muttaqi_haji_logout', handleSilentLogoutRedirect);
    return () => {
      window.removeEventListener('muttaqi_admin_logout', handleSilentLogoutRedirect);
      window.removeEventListener('muttaqi_haji_logout', handleSilentLogoutRedirect);
    };
  }, []);

  const handlePageChange = (page: PageId) => {
    if (page !== currentPage) {
      setPageHistory((prev) => [...prev.slice(-19), currentPage]);
    }
    setCurrentPage(page);
    if (page === 'admin') {
      const parsed = parseAppHash();
      if (parsed.page === 'admin' && parsed.adminTab) {
        // Keep existing deep admin route
        navigateToHash(window.location.hash, 'push');
      } else {
        navigateToHash('#admin/dashboard', 'push');
      }
    } else {
      navigateToHash(`#${page}`, 'push');
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleGoBack = () => {
    if (pageHistory.length > 0) {
      const prevPage = pageHistory[pageHistory.length - 1];
      setPageHistory((prev) => prev.slice(0, -1));
      setCurrentPage(prevPage);
      navigateToHash(prevPage === 'admin' ? '#admin/dashboard' : `#${prevPage}`, 'push');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } else if (currentPage !== 'home') {
      setCurrentPage('home');
      navigateToHash('#home', 'push');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } else if (window.history.length > 1) {
      window.history.back();
    }
  };

  const handleOpenInquiry = (serviceId?: string) => {
    setInquiryServiceId(serviceId);
    setInquiryModalOpen(true);
  };

  const handleSelectService = (service: ServiceItem) => {
    setSelectedService(service);
  };

  const handleLoginSuccess = () => {
    setLoginModalOpen(false);
    const pendingRoute = consumePendingAdminRoute();
    setCurrentPage('admin');
    if (pendingRoute) {
      navigateToHash(pendingRoute, 'replace');
    } else {
      navigateToHash('#admin/approvals', 'push');
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleHajiLoginSuccess = () => {
    setHajiProfileOpen(false);
    handlePageChange('home');
  };

  const activeHajiFinance = activeHajiSession
    ? hajiFinanceRecords.find(
        (f) =>
          (activeHajiSession.id && f.inquiryId === activeHajiSession.id) ||
          (activeHajiSession.registrationRef && f.registrationRef === activeHajiSession.registrationRef) ||
          (activeHajiSession.hajiUserId && f.hajiUserId === activeHajiSession.hajiUserId)
      )
    : undefined;
  const activeHajiPendingCount = activeHajiFinance
    ? (activeHajiFinance.payments || []).filter((p) => p.status === 'pending').length
    : 0;

  const themeText = siteSettings?.theme?.text || '#0B3D2E';

  return (
    <div className="min-h-screen flex flex-col relative overflow-x-clip" style={{ color: themeText, fontFamily: 'var(--font-body)' }}>
      {/* Global animated frosted glass color canvas (homepage, public pages & admin panel) */}
      <div className="frosted-animated-backdrop" aria-hidden="true">
        <div className="frosted-aurora-base" />
        <div className="frosted-orb frosted-orb-1" />
        <div className="frosted-orb frosted-orb-2" />
        <div className="frosted-orb frosted-orb-3" />
        <div className="frosted-orb frosted-orb-4" />
        <div className="frosted-glass-veil" />
      </div>

      {/* Navigation Header with Login & Admin Controls */}
      <div className="relative z-10 flex flex-col flex-1 min-h-screen">
      <Navbar
        currentPage={currentPage}
        setCurrentPage={handlePageChange}
        onOpenInquiry={handleOpenInquiry}
        onOpenLogin={() => {
          setLoginModalOpen(true);
          navigateToHash('#login', 'push');
        }}
        onOpenHajiProfile={() => {
          setHajiProfileOpen(true);
          navigateToHash('#profile', 'push');
        }}
      />

      {/* Slim Logged-in Haji Profile Bar on Homepage & Public Pages */}
      {activeHajiSession && currentPage !== 'admin' && (
        <div className="bg-[#0B3D2E] text-white border-b border-[#C9A24B]/40">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-2.5 flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex items-center gap-2.5 min-w-0">
              {activeHajiSession.photoUrl ? (
                <img
                  src={activeHajiSession.photoUrl}
                  alt={activeHajiSession.nameBn || activeHajiSession.name}
                  className="w-8 h-8 rounded-full object-cover border border-[#C9A24B] shrink-0"
                />
              ) : (
                <div className="w-8 h-8 rounded-full bg-[#C9A24B]/20 text-[#C9A24B] border border-[#C9A24B]/50 flex items-center justify-center shrink-0">
                  <User className="w-4 h-4" />
                </div>
              )}
              <div className="min-w-0">
                <p className="text-xs sm:text-sm font-semibold text-white truncate">
                  আসসালামু আলাইকুম, <span className="text-[#C9A24B]">{activeHajiSession.nameBn || activeHajiSession.name}</span>
                </p>
                <p className="text-[11px] text-emerald-100/75 truncate tabular-nums">
                  আইডি: {activeHajiSession.hajiUserId || activeHajiSession.registrationRef || activeHajiSession.phone}
                  {activeHajiPendingCount > 0 && (
                    <span className="ml-2 text-[#C9A24B] font-semibold">
                      • {activeHajiPendingCount}টি পেমেন্ট অনুমোদনের অপেক্ষায়
                    </span>
                  )}
                </p>
              </div>
            </div>

            <Button
              type="button"
              variant="gold"
              size="sm"
              onClick={() => setHajiProfileOpen(true)}
            >
              <Receipt className="w-3.5 h-3.5" />
              <span>প্রোফাইল হিস্টোরি ও টাকা জমা</span>
            </Button>
          </div>
        </div>
      )}

      {/* Top Sponsored Ad (if configured for top) */}
      {currentPage !== 'admin' && (
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-2 w-full">
          <AdRenderer page={currentPage} position="top" />
        </div>
      )}

      {/* Global Back Arrow Bar on Sub-Pages (and Home when navigated from another page) */}
      {currentPage !== 'admin' && (currentPage !== 'home' || pageHistory.length > 0) && (
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-3 w-full">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={handleGoBack}
            aria-label="পিছনে যান"
            className="text-primary border-border hover:bg-muted"
          >
            <ArrowLeft className="w-3.5 h-3.5 text-gold-ink" />
            <span>পিছনে যান</span>
          </Button>
        </div>
      )}

      {/* Main Page View */}
      <main className="flex-1" style={{ fontFamily: 'var(--font-body)' }}>
        <div key={currentPage} className="motion-page-enter">
          {currentPage === 'home' && (
            <HomePage
              setCurrentPage={handlePageChange}
              onSelectService={handleSelectService}
              onOpenInquiry={handleOpenInquiry}
              onOpenLogin={() => setLoginModalOpen(true)}
            />
          )}
          {currentPage === 'services' && (
            <ServicesPage
              setCurrentPage={handlePageChange}
              onSelectService={handleSelectService}
              onOpenInquiry={handleOpenInquiry}
            />
          )}
          {currentPage === 'about' && (
            <AboutPage
              setCurrentPage={handlePageChange}
              onOpenInquiry={handleOpenInquiry}
            />
          )}
          {currentPage === 'gallery' && (
            <GalleryPage
              setCurrentPage={handlePageChange}
            />
          )}
          {currentPage === 'contact' && (
            <ContactPage
              setCurrentPage={handlePageChange}
            />
          )}
          {currentPage === 'admin' && (
            <AdminDashboard
              setCurrentPage={handlePageChange}
              onGoBack={handleGoBack}
            />
          )}
        </div>
      </main>

      {/* Bottom Sponsored Ad (if configured for bottom or all) */}
      {currentPage !== 'admin' && (
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4 w-full">
          <AdRenderer page={currentPage} position="bottom" />
        </div>
      )}

      {/* Footer */}
      <Footer
        setCurrentPage={handlePageChange}
        onOpenLogin={() => setLoginModalOpen(true)}
      />
      </div>

      {/* Service Detail Modal */}
      <ServiceDetailModal
        service={selectedService}
        onClose={() => setSelectedService(null)}
        onInquire={handleOpenInquiry}
      />

      {/* Inquiry Form Modal */}
      <ServiceInquiryModal
        isOpen={inquiryModalOpen}
        onClose={() => setInquiryModalOpen(false)}
        defaultServiceId={inquiryServiceId}
      />

      {/* Admin & Haji Login Modal */}
      <AdminLoginModal
        isOpen={loginModalOpen}
        onClose={() => {
          setLoginModalOpen(false);
          const parsed = parseAppHash();
          if (parsed.isLoginRoute) {
            navigateToHash('#home', 'replace');
          } else if (parsed.page === 'admin' && !isAdminLoggedIn) {
            setPendingAdminRoute(null);
            setCurrentPage('home');
            navigateToHash('#home', 'replace');
          }
        }}
        onSuccess={handleLoginSuccess}
        onHajiSuccess={handleHajiLoginSuccess}
      />

      {/* Haji Portal Modal (Opens when logged-in Haji clicks their Profile) */}
      {activeHajiSession && hajiProfileOpen && (
        <HajiPortalModal
          haji={activeHajiSession}
          onClose={() => {
            setHajiProfileOpen(false);
            const parsed = parseAppHash();
            if (parsed.isHajiProfileRoute) {
              navigateToHash('#home', 'replace');
            }
          }}
          onLogout={() => {
            setHajiProfileOpen(false);
            hajiLogout();
          }}
        />
      )}

      {/* Global Admin Modals (Usable from any page or dashboard) */}
      <ServiceEditModal />
      <GalleryEditModal />
      <TeamEditModal />
      <ReviewEditModal />
      <InquiryEditModal />
      <ConfirmDeleteModal />

      {/* Global Toast Notification */}
      {toastMessage && (
        <div className="fixed top-24 right-6 z-[90] bg-[#0B3D2E] text-white px-5 py-3 rounded-xl shadow-lg border border-[#C9A24B] flex items-center gap-3 animate-in fade-in slide-in-from-top-4 duration-200">
          <CheckCircle className="w-5 h-5 text-[#C9A24B] shrink-0" />
          <span className="text-xs sm:text-sm font-semibold">{toastMessage}</span>
        </div>
      )}

      {/* Global Transparent Float-up Scroll Navigation Buttons */}
      <ScrollNavigationButtons
        bottomOffsetClass={
          currentPage === 'home' || isAdminLoggedIn
            ? 'bottom-[5.25rem] sm:bottom-[5.75rem]'
            : 'bottom-6 sm:bottom-8'
        }
      />

      {/* Live Chat Widget (Homepage for visitors + Admin Chat Inbox when signed in) */}
      {(currentPage === 'home' || isAdminLoggedIn) && <LiveChatWidget />}
    </div>
  );
}

export function App() {
  return (
    <AppErrorBoundary>
      <TooltipProvider>
        <AdminProvider>
          <SiteProvider>
            <AppErrorBoundary>
              <AppContent />
              <Toaster />
            </AppErrorBoundary>
          </SiteProvider>
        </AdminProvider>
      </TooltipProvider>
    </AppErrorBoundary>
  );
}

export default App;
