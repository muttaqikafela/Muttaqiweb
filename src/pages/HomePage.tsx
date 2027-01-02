import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useLiquidIndicator, useScrollReveal } from '../utils/liquidMotion';
import { PageId, ServiceItem, PricingItem } from '../types';
import { useAdmin } from '../context/AdminContext';
import { useSite } from '../context/SiteContext';
import { DEFAULT_PACKAGE_FEATURES } from '../data/packageFeatures';
import { Hero } from '../components/Hero';
import { NoticeBoard } from '../components/NoticeBoard';
import { HomeImageSlider } from '../components/HomeImageSlider';
import { PrayerTimes } from '../components/PrayerTimes';
import { AdRenderer } from '../components/AdRenderer';
import { PrimaryHajiRegistrationModal } from '../components/PrimaryHajiRegistrationModal';
import { normalizeWhatsAppDigits, toCallHrefFromWhatsApp, toTelHref } from '../utils/phone';
import {
  Badge,
  Button,
  Card,
  CardContent,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  Input,
  Label,
  Separator,
  Textarea,
} from '@/components/ui';
import {
  ArrowRight,
  CheckCircle2,
  Phone,
  Sparkles,
  Plane,
  FileCheck,
  Star,
  Plus,
  Compass,
  Building2,
  MapPin,
  Calendar,
  ShieldCheck,
  Award,
  Layers,
  ChevronRight,
  ChevronLeft,
  ChevronDown,
  ChevronUp,
  Eye,
  Info,
  X,
  MessageCircle,
  Clock,
  Utensils,
  Users,
  UserCheck,
  Moon,
  Coins,
  HeartHandshake
} from 'lucide-react';

const PACKAGE_FEATURE_ICONS = [Building2, Plane, Utensils, ShieldCheck];
const PACKAGE_FEATURE_ICON_COLORS = ['text-emerald-600', 'text-blue-600', 'text-amber-600', 'text-teal-600'];

interface HomePageProps {
  setCurrentPage: (page: PageId) => void;
  onSelectService: (service: ServiceItem) => void;
  onOpenInquiry: (serviceId?: string) => void;
  onOpenLogin?: () => void;
}

export const HOTEL_PACKAGE_OPTIONS = [
  {
    id: 'room-sharing',
    name: 'শেয়ারিং ইকোনমি রুম (৩★)',
    distance: 'হারাম ৫০০-৮০০ মিটার',
    extraPrice: 0,
    tag: 'মূল প্যাকেজে অন্তর্ভুক্ত'
  },
  {
    id: 'room-quad',
    name: '৪-বেড ফ্যামিলি রুম (৪★)',
    distance: 'হারাম ৩০০-৪০০ মিটার',
    extraPrice: 5000,
    tag: '+৳৫,০০০'
  },
  {
    id: 'room-triple',
    name: '৩-বেড ট্রিপল রুম (৪★)',
    distance: 'হারাম ২০০-৩৫০ মিটার',
    extraPrice: 15000,
    tag: '+৳১৫,০০০'
  },
  {
    id: 'room-double',
    name: '২-বেড কাপল / ডাবল রুম (৪★)',
    distance: 'হারাম ১৫০-৩০০ মিটার',
    extraPrice: 25000,
    tag: '+৳২৫,০০০'
  },
  {
    id: 'room-vip',
    name: '৫★ ভিআইপি হারামের সম্মুখের লাক্সারি',
    distance: 'হারামের সামনে ৫০-১০০ মি.',
    extraPrice: 65000,
    tag: '+৳৬৫,০০০'
  }
];

export const PLANE_PACKAGE_OPTIONS = [
  {
    id: 'plane-biman',
    name: 'বাংলাদেশ বিমান (সরাসরি ফ্লাইট)',
    route: 'ঢাকা ➔ জেদ্দা/মদিনা ডাইরেক্ট',
    extraPrice: 0,
    tag: 'মূল প্যাকেজে অন্তর্ভুক্ত'
  },
  {
    id: 'plane-saudia',
    name: 'সাউদিয়া এয়ারলাইন্স (প্রিমিয়াম ডাইরেক্ট)',
    route: 'ঢাকা ➔ মদিনা/জেদ্দা প্রিমিয়াম',
    extraPrice: 15000,
    tag: '+৳১৫,০০০'
  },
  {
    id: 'plane-transit',
    name: 'ট্রানজিট এয়ারলাইন্স (বাজেট সাশ্রয়ী)',
    route: 'সংক্ষিপ্ত ট্রানজিট সহ আন্তর্জাতিক',
    extraPrice: -10000,
    tag: '-৳১০,০০০ ছাড়'
  },
  {
    id: 'plane-business',
    name: 'ভিআইপি বিজনেস ক্লাস ফ্লাইট',
    route: 'লাক্সারি কেবিন ও বিজনেস লাউঞ্জ',
    extraPrice: 85000,
    tag: '+৳৮৫,০০০'
  }
];

export const HomePage: React.FC<HomePageProps> = ({
  setCurrentPage,
  onSelectService,
  onOpenInquiry
}) => {
  const {
    companyInfo,
    pricingConfig,
    reviews,
    addReview,
    isAdminLoggedIn,
    toggleReviewApproval,
    openReviewModal,
    deleteReview,
    requestConfirm
  } = useAdmin();
  const { siteSettings } = useSite();

  const [reviewModalOpen, setReviewModalOpen] = useState(false);
  const [isPrimaryRegOpen, setIsPrimaryRegOpen] = useState(false);
  const [reviewSubmitted, setReviewSubmitted] = useState(false);
  const [reviewName, setReviewName] = useState('');
  const [reviewLocation, setReviewLocation] = useState('');
  const [reviewPackage, setReviewPackage] = useState('পবিত্র ওমরাহ প্যাকেজ');
  const [reviewRating, setReviewRating] = useState(5);
  const [reviewComment, setReviewComment] = useState('');
  
  // Package Selection & Customization (Hotel & Plane calculation on Homepage)
  const [packageCategoryTab, setPackageCategoryTab] = useState<'all' | 'hajj' | 'umrah'>('all');
  const pageRef = useRef<HTMLDivElement | null>(null);
  useScrollReveal(pageRef, [packageCategoryTab]);
  const { containerRef: pkgTabContainerRef, pillRef: pkgTabPillRef } =
    useLiquidIndicator<HTMLDivElement>(packageCategoryTab, { radius: 12 });
  const [packageCustomizations, setPackageCustomizations] = useState<
    Record<string, { hotelId: string; planeId: string; travelers: number }>
  >({});
  const [expandedPackageIds, setExpandedPackageIds] = useState<Record<string, boolean>>({});
  const togglePackageCurtain = (pkgId: string) => {
    setExpandedPackageIds((prev) => ({ ...prev, [pkgId]: !prev[pkgId] }));
  };
  const [selectedCustomizedPackage, setSelectedCustomizedPackage] = useState<{
    pkg: PricingItem;
    hotel: { id: string; name: string; distance: string; extraPrice: number; tag: string };
    plane: { id: string; name: string; route: string; extraPrice: number; tag: string };
    travelers: number;
    perPersonPrice: number;
    totalPrice: number;
  } | null>(null);

  // Backward compatibility modal state
  const [selectedPackage, setSelectedPackage] = useState<PricingItem | null>(null);

  // Interactive gallery-view state for Five Pillars of Islam
  const [activePillarIdx, setActivePillarIdx] = useState(0);
  const [isPillarHovered, setIsPillarHovered] = useState(false);

  useEffect(() => {
    if (isPillarHovered) return;
    const timer = window.setInterval(() => {
      if (document.hidden) return;
      setActivePillarIdx((prev) => (prev + 1) % 5);
    }, 4200);
    return () => window.clearInterval(timer);
  }, [isPillarHovered]);

  const getPackageCustom = (pkgId: string) => {
    return (
      packageCustomizations[pkgId] || {
        hotelId: 'room-sharing',
        planeId: 'plane-biman',
        travelers: 1
      }
    );
  };

  const updatePackageCustom = (
    pkgId: string,
    patch: Partial<{ hotelId: string; planeId: string; travelers: number }>
  ) => {
    setPackageCustomizations((prev) => ({
      ...prev,
      [pkgId]: {
        ...getPackageCustom(pkgId),
        ...patch
      }
    }));
  };

  // If public visitor, only show approved reviews. If admin, show all
  const displayReviews = isAdminLoggedIn
    ? reviews
    : reviews.filter((r) => r.isApproved);

  const handleReviewSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    addReview({
      name: reviewName.trim(),
      location: reviewLocation.trim() || 'বগুড়া',
      packageTaken: reviewPackage,
      rating: reviewRating,
      comment: reviewComment.trim()
    });
    setReviewSubmitted(true);
    setTimeout(() => {
      setReviewSubmitted(false);
      setReviewModalOpen(false);
      setReviewName('');
      setReviewLocation('');
      setReviewComment('');
    }, 2000);
  };

  return (
    <div ref={pageRef} className="space-y-0 bg-[#F8F9F7]">
      {/* 1. Hero Section */}
      <Hero setCurrentPage={setCurrentPage} onOpenInquiry={onOpenInquiry} />

      {/* 2. Live Pricing Packages Showcase (হজ ও ওমরাহ কাফেলা প্যাকেজ) — overlapping Hero slideshow bottom edge */}
      <section className="motion-reveal relative z-20 -mt-20 sm:-mt-28 lg:-mt-32 pb-5 sm:pb-7 border-b border-stone-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          {/* Compact Category Filter Tabs floating subtly above the 3 overlapping cards */}
          <div className="flex justify-center mb-4 sm:mb-5">
            <div
              ref={pkgTabContainerRef}
              className="relative inline-flex items-center justify-center gap-1 flex-wrap p-1 rounded-xl bg-[#071f17]/80 backdrop-blur-sm border border-[#C9A24B]/45 shadow-md"
            >
              <span
                ref={pkgTabPillRef}
                aria-hidden="true"
                className="liquid-pill-bg bg-[#C9A24B]"
              />
              <button
                type="button"
                data-liquid-active={packageCategoryTab === 'all' ? 'true' : undefined}
                onClick={() => setPackageCategoryTab('all')}
                className={`relative z-10 px-3.5 sm:px-4 py-1.5 rounded-lg text-xs sm:text-sm font-bold transition-colors duration-200 cursor-pointer ${
                  packageCategoryTab === 'all'
                    ? 'text-[#0B3D2E]'
                    : 'text-white/90 hover:text-[#F1D88A]'
                }`}
              >
                সকল প্যাকেজ
              </button>
              <button
                type="button"
                data-liquid-active={packageCategoryTab === 'hajj' ? 'true' : undefined}
                onClick={() => setPackageCategoryTab('hajj')}
                className={`relative z-10 px-3.5 sm:px-4 py-1.5 rounded-lg text-xs sm:text-sm font-bold transition-colors duration-200 cursor-pointer flex items-center gap-1.5 ${
                  packageCategoryTab === 'hajj'
                    ? 'text-[#0B3D2E]'
                    : 'text-white/90 hover:text-[#F1D88A]'
                }`}
              >
                <span>হজ্ব প্যাকেজ</span>
              </button>
              <button
                type="button"
                data-liquid-active={packageCategoryTab === 'umrah' ? 'true' : undefined}
                onClick={() => setPackageCategoryTab('umrah')}
                className={`relative z-10 px-3.5 sm:px-4 py-1.5 rounded-lg text-xs sm:text-sm font-bold transition-colors duration-200 cursor-pointer flex items-center gap-1.5 ${
                  packageCategoryTab === 'umrah'
                    ? 'text-[#0B3D2E]'
                    : 'text-white/90 hover:text-[#F1D88A]'
                }`}
              >
                <span>ওমরাহ প্যাকেজ</span>
              </button>
            </div>
          </div>

          <div
            key={packageCategoryTab}
            className="motion-stagger grid grid-cols-1 md:grid-cols-3 gap-6 lg:gap-8 items-start"
          >
            {(pricingConfig.packages || [])
              .filter((p) => {
                if (!p) return false;
                const title = String(p.title || '');
                if (packageCategoryTab === 'all') return true;
                if (packageCategoryTab === 'hajj') {
                  return title.includes('হজ্ব') || title.toLowerCase().includes('hajj');
                }
                return title.includes('ওমরাহ') || title.toLowerCase().includes('umrah');
              })
              .slice(0, packageCategoryTab === 'all' ? 3 : 6)
              .map((pkg, idx) => {
                const custom = getPackageCustom(pkg.id);
                const selectedHotel =
                  HOTEL_PACKAGE_OPTIONS.find((h) => h.id === custom.hotelId) || HOTEL_PACKAGE_OPTIONS[0];
                const selectedPlane =
                  PLANE_PACKAGE_OPTIONS.find((p) => p.id === custom.planeId) || PLANE_PACKAGE_OPTIONS[0];
                const basePrice = Number(pkg.price) || 0;
                const perPersonPrice = Math.max(0, basePrice + selectedHotel.extraPrice + selectedPlane.extraPrice);
                const travelers = custom.travelers || 1;
                const totalPrice = perPersonPrice * travelers;
                const isCurtainOpen = Boolean(expandedPackageIds[pkg.id]);

                return (
                  <Card
                    key={pkg.id}
                    className="group relative gap-0 rounded-2xl p-5 sm:p-6 border border-t-2 border-t-accent frosted-glass-card hover:border-accent/80 hover:shadow-[0_16px_38px_rgba(7,31,23,0.16)] transition-all duration-200"
                  >
                    {/* Initially visible section (Price Summary + Action Buttons) */}
                    <div>
                      <div className="mb-2.5 flex items-center justify-between gap-2">
                        <h3 className="text-sm sm:text-base font-bold text-primary truncate">
                          {pkg.title}
                        </h3>
                        {pkg.durationDays && (
                          <span className="text-xs font-medium text-muted-foreground shrink-0 tabular-nums">
                            {pkg.durationDays} দিন
                          </span>
                        )}
                      </div>

                      {/* Live Calculated Price Box */}
                      <div className="mb-3.5 bg-muted/60 p-3.5 rounded-xl border border-border">
                        <div className="flex items-baseline justify-between gap-2">
                          <div>
                            <span className="text-xs text-muted-foreground font-medium block">
                              আপনার নির্বাচনে সর্বমোট খরচ:
                            </span>
                            <div className="flex items-baseline gap-2 mt-0.5 flex-wrap">
                              <span className="text-2xl font-extrabold text-primary tabular-nums">
                                ৳{totalPrice.toLocaleString('bn-BD')}
                              </span>
                              {travelers > 1 && (
                                <span className="text-xs font-semibold text-primary">
                                  (মোট {travelers} জনের)
                                </span>
                              )}
                            </div>
                            <span className="text-xs text-muted-foreground block mt-0.5 tabular-nums">
                              জনপ্রতি: ৳{perPersonPrice.toLocaleString('bn-BD')}
                            </span>
                          </div>
                          <span className="text-xs text-primary font-semibold shrink-0 tabular-nums">
                            {travelers} জন হাজী
                          </span>
                        </div>
                      </div>

                      {/* Action Buttons: Details Button & Apply Button */}
                      <div className="grid grid-cols-2 gap-2">
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          className="h-10 text-xs font-bold"
                          onClick={() => {
                            setSelectedCustomizedPackage({
                              pkg,
                              hotel: selectedHotel,
                              plane: selectedPlane,
                              travelers,
                              perPersonPrice,
                              totalPrice
                            });
                          }}
                        >
                          <Eye className="w-3.5 h-3.5 text-gold-ink" />
                          <span>বিস্তারিত দেখুন</span>
                        </Button>

                        <Button
                          type="button"
                          size="sm"
                          className="h-10 text-xs font-bold text-accent"
                          onClick={() => {
                            onOpenInquiry('haji-full-registration');
                          }}
                        >
                          <span>আবেদন করুন</span>
                          <ChevronRight className="w-3.5 h-3.5 text-accent" />
                        </Button>
                      </div>
                    </div>

                    {/* Cloth-Curtain Animated Full Details Drawer */}
                    <div
                      className={`package-curtain-shell ${isCurtainOpen ? 'is-open' : ''}`}
                      aria-hidden={!isCurtainOpen}
                    >
                      <div className="package-curtain-inner">
                        <div className="package-curtain-fabric pt-4 mt-4 border-t border-dashed border-[#C9A24B]/60">
                          <div className="flex justify-between items-center mb-2.5 gap-2 text-xs">
                            <span className="font-semibold text-[#0B3D2E]">
                              {pkg.durationDays ? `${pkg.durationDays} দিনের সফর` : 'কাফেলা সফর'}
                              {idx === 0 ? ' · জনপ্রিয়' : ''}
                            </span>
                            <span className="text-[#4F5D57] font-medium">
                              {pkg.unit || 'জনপ্রতি'}
                            </span>
                          </div>

                          {pkg.subtitle && (
                            <p className="text-xs font-semibold text-[#8B6B23] mb-2.5 flex items-center gap-1.5">
                              <Compass className="w-3.5 h-3.5 text-[#C9A24B] shrink-0" />
                              <span>{pkg.subtitle}</span>
                            </p>
                          )}

                          <p className="text-xs text-stone-600 leading-relaxed mb-3.5">
                            {pkg.description}
                          </p>

                          {/* Inclusions Highlights */}
                          <div className="space-y-1.5 py-2.5 border-t border-b border-stone-200/70 my-3 text-xs text-stone-700 bg-white/70 p-3 rounded-2xl">
                            {(pkg.features ?? DEFAULT_PACKAGE_FEATURES).slice(0, 4).map((feature, featureIndex) => {
                              if (!feature?.trim()) return null;
                              const FeatureIcon = PACKAGE_FEATURE_ICONS[featureIndex] ?? CheckCircle2;
                              const iconColor = PACKAGE_FEATURE_ICON_COLORS[featureIndex] ?? 'text-stone-500';

                              return (
                                <div key={featureIndex} className="flex items-center gap-2">
                                  <FeatureIcon className={`w-3.5 h-3.5 ${iconColor} shrink-0`} />
                                  <span>{feature}</span>
                                </div>
                              );
                            })}
                          </div>

                          {/* Hotel & Plane Selection Box (কাস্টমাইজেশন ও লাইভ খরচ নির্বাচন) */}
                          <div className="mt-3 p-3 rounded-2xl bg-amber-50/50 border border-amber-200/60 text-xs">
                            <div className="flex items-center justify-between mb-2">
                              <span className="font-bold text-[#0B3D2E] flex items-center gap-1 text-[11px]">
                                <Sparkles className="w-3 h-3 text-amber-600" />
                                <span>হোটেল ও বিমান নির্বাচন করুন:</span>
                              </span>
                              <span className="text-[10px] text-amber-800 font-semibold bg-amber-100/70 px-2 py-0.5 rounded-full">
                                লাইভ খরচ গণনা
                              </span>
                            </div>

                            {/* Hotel Selection */}
                            <div className="mb-2.5">
                              <label className="text-[10px] font-bold text-stone-600 mb-1 flex items-center justify-between">
                                <span className="flex items-center gap-1">
                                  <Building2 className="w-3 h-3 text-emerald-700" />
                                  <span>হোটেল রুম:</span>
                                </span>
                                <span className="text-[10px] text-emerald-800 font-medium">{selectedHotel.distance}</span>
                              </label>
                              <select
                                value={custom.hotelId}
                                onChange={(e) => updatePackageCustom(pkg.id, { hotelId: e.target.value })}
                                className="w-full text-xs font-semibold text-stone-800 bg-white border border-stone-300 rounded-xl px-2.5 py-1.5 focus:outline-hidden focus:ring-1 focus:ring-emerald-600 transition-colors cursor-pointer"
                              >
                                {HOTEL_PACKAGE_OPTIONS.map((opt) => (
                                  <option key={opt.id} value={opt.id}>
                                    {opt.name} ({opt.tag})
                                  </option>
                                ))}
                              </select>
                            </div>

                            {/* Plane Selection */}
                            <div className="mb-2.5">
                              <label className="text-[10px] font-bold text-stone-600 mb-1 flex items-center justify-between">
                                <span className="flex items-center gap-1">
                                  <Plane className="w-3 h-3 text-blue-700" />
                                  <span>বিমান ও ফ্লাইট:</span>
                                </span>
                                <span className="text-[10px] text-blue-800 font-medium">{selectedPlane.route}</span>
                              </label>
                              <select
                                value={custom.planeId}
                                onChange={(e) => updatePackageCustom(pkg.id, { planeId: e.target.value })}
                                className="w-full text-xs font-semibold text-stone-800 bg-white border border-stone-300 rounded-xl px-2.5 py-1.5 focus:outline-hidden focus:ring-1 focus:ring-blue-600 transition-colors cursor-pointer"
                              >
                                {PLANE_PACKAGE_OPTIONS.map((opt) => (
                                  <option key={opt.id} value={opt.id}>
                                    {opt.name} ({opt.tag})
                                  </option>
                                ))}
                              </select>
                            </div>

                            {/* Travelers Counter */}
                            <div className="flex items-center justify-between pt-1">
                              <span className="text-[10px] font-bold text-stone-600 flex items-center gap-1">
                                <Users className="w-3 h-3 text-purple-700" />
                                <span>যাত্রী সংখ্যা:</span>
                              </span>
                              <div className="flex items-center gap-1 bg-white border border-stone-200 rounded-lg p-0.5">
                                <button
                                  type="button"
                                  onClick={() => updatePackageCustom(pkg.id, { travelers: Math.max(1, travelers - 1) })}
                                  className="w-6 h-6 rounded flex items-center justify-center text-xs font-bold text-stone-700 hover:bg-stone-100 transition-colors cursor-pointer"
                                  title="যাত্রী কমান"
                                >
                                  -
                                </button>
                                <span className="text-xs font-bold text-[#0B3D2E] px-2 min-w-8 text-center">
                                  {travelers} জন
                                </span>
                                <button
                                  type="button"
                                  onClick={() => updatePackageCustom(pkg.id, { travelers: Math.min(25, travelers + 1) })}
                                  className="w-6 h-6 rounded flex items-center justify-center text-xs font-bold text-stone-700 hover:bg-stone-100 transition-colors cursor-pointer"
                                  title="যাত্রী বাড়ান"
                                >
                                  +
                                </button>
                              </div>
                            </div>
                          </div>
                        </div>
                      </div>
                    </div>

                  </Card>
                );
              })}
          </div>

          <div className="mt-5 sm:mt-6 text-center">
            <Button
              variant="outline"
              size="lg"
              onClick={() => {
                setCurrentPage('services');
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              className="text-sm font-bold"
            >
              <span>সকল হজ্ব, ওমরাহ, হোটেল ও বিমান প্যাকেজ দেখুন</span>
              <ArrowRight className="w-4 h-4 text-gold-ink" />
            </Button>
          </div>
        </div>
      </section>

      {/* 3. Dynamic Gallery Picture Slider with clear full-view website logo background */}
      <section className="motion-reveal relative py-2 sm:py-3 frosted-glass-section-soft border-b border-white/60 overflow-hidden">
        {siteSettings.logoUrl && (
          <div
            aria-hidden="true"
            className="pointer-events-none select-none absolute inset-0 z-0 flex items-center justify-center p-1 sm:p-2 overflow-hidden"
          >
            <img
              src={siteSettings.logoUrl}
              alt=""
              draggable={false}
              decoding="sync"
              className="max-w-full max-h-full w-auto h-auto object-contain object-center opacity-100"
              style={{ imageRendering: 'auto', filter: 'contrast(1.06) saturate(1.08)' }}
            />
          </div>
        )}
        <div className="relative z-10 max-w-[1600px] mx-auto px-2 sm:px-4 lg:px-6">
          <div id="home-gallery" className="relative w-full">
            <HomeImageSlider setCurrentPage={setCurrentPage} />
          </div>
        </div>
      </section>

      {/* 4. Notice Board & Photo Announcements */}
      <div className="motion-reveal">
        <NoticeBoard />
      </div>



      {/* Middle Sponsored Ad (if configured for middle or home) */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-3">
        <AdRenderer page="home" position="middle" />
      </div>

      {/* 6. Approved Pilgrim Testimonials / Reviews Section */}
      <section className="motion-reveal py-16 sm:py-20 frosted-glass-section border-t border-white/60">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col sm:flex-row justify-between items-start sm:items-end gap-4 mb-10">
            <h2 className="text-2xl sm:text-4xl font-bold text-primary">
              হাজীদের <span className="text-gold-ink">মতামত</span>
            </h2>

            <Button onClick={() => setReviewModalOpen(true)}>
              <Plus className="w-4 h-4 text-accent" />
              <span>আপনার অভিজ্ঞতা জানান</span>
            </Button>
          </div>

          <div className="motion-stagger grid grid-cols-1 md:grid-cols-3 gap-6">
            {displayReviews.map((rev) => (
              <Card key={rev.id} className="justify-between gap-4 p-6">
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex text-accent gap-0.5" aria-label={`${rev.rating} স্টার রেটিং`}>
                      {[...Array(5)].map((_, i) => (
                        <Star
                          key={i}
                          className={`w-4 h-4 ${
                            i < rev.rating ? 'fill-accent text-accent' : 'text-stone-300'
                          }`}
                        />
                      ))}
                    </div>
                    <span className="text-xs text-muted-foreground tabular-nums">{rev.date}</span>
                  </div>

                  <p className="text-sm text-foreground/85 leading-relaxed">
                    &ldquo;{rev.comment}&rdquo;
                  </p>
                </div>

                <div>
                  <Separator className="mb-3" />
                  <h4 className="font-semibold text-sm text-foreground">{rev.name}</h4>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    {rev.location} {rev.packageTaken ? `· ${rev.packageTaken}` : ''}
                  </p>
                </div>
              </Card>
            ))}
          </div>
        </div>
      </section>

      {/* 7. Prayer Times Schedule */}
      <div className="motion-reveal">
        <PrayerTimes />
      </div>

      {/* 8. Five Pillars of Islam (ইসলামের পাঁচটি স্তম্ভ) — gallery mosaic view below Prayer Times */}
      {(() => {
        const pillars = [
          {
            num: '১',
            arabic: 'الشَّهَادَة',
            title: 'কালিমা (ঈমান)',
            shortDesc: 'আল্লাহর একত্ববাদ ও রাসূল (সা.)-এর রিসালাতের সাক্ষ্য',
            desc: 'আল্লাহ ছাড়া কোনো উপাস্য নেই এবং হযরত মুহাম্মদ (সা.) আল্লাহর রাসূল—অন্তরে দৃঢ় বিশ্বাস স্থাপন ও মুখে এই সাক্ষ্য দেওয়াই ইসলামের প্রথম ও সর্বপ্রধান ভিত্তি।',
            Icon: HeartHandshake
          },
          {
            num: '২',
            arabic: 'الصَّلَاة',
            title: 'নামাজ (সালাত)',
            shortDesc: 'দৈনিক পাঁচ ওয়াক্ত ফরজ নামাজ আদায়',
            desc: 'দৈনিক পাঁচ ওয়াক্ত ফরজ নামাজ যথাসময়ে, পবিত্রতা ও একাগ্রতার সাথে আদায় করা একজন মুমিনের সাথে আল্লাহর সরাসরি সংযোগ স্থাপন করে।',
            Icon: Clock
          },
          {
            num: '৩',
            arabic: 'الصَّوْم',
            title: 'রোজা (সাওম)',
            shortDesc: 'রমজান মাসে সিয়াম সাধনা ও আত্মশুদ্ধি',
            desc: 'পবিত্র রমজান মাসে সুবহে সাদিক থেকে সূর্যাস্ত পর্যন্ত পানাহার ও ইন্দ্রিয় ত্যাগের মাধ্যমে তাকওয়া, ধৈর্য ও আত্মশুদ্ধি অর্জন করা।',
            Icon: Moon
          },
          {
            num: '৪',
            arabic: 'الزَّكَاة',
            title: 'জাকাত',
            shortDesc: 'নিসাব সম্পদের নির্ধারিত অংশ দান',
            desc: 'নিসাব পরিমাণ সম্পদের মালিকদের জন্য প্রতি বছর নির্ধারিত অংশ অসহায়, দরিদ্র ও হকদারদের মাঝে বিতরণ করে সমাজে সাম্য প্রতিষ্ঠা করা।',
            Icon: Coins
          },
          {
            num: '৫',
            arabic: 'الحَجّ',
            title: 'হজ',
            shortDesc: 'পবিত্র মক্কায় বাইতুল্লাহর জিয়ারত ও হজ',
            desc: 'আর্থিক ও শারীরিকভাবে সামর্থ্যবান প্রত্যেক মুসলিমের জন্য জীবনে অন্তত একবার পবিত্র মক্কায় গিয়ে কাবা শরীফ তাওয়াফ ও হজের রুকনসমূহ পালন করা।',
            Icon: Compass
          }
        ];

        const activePillar = pillars[activePillarIdx] || pillars[0];
        const ActiveIcon = activePillar.Icon;
        const sidePillars = Array.from({ length: 4 }, (_, i) => {
          const idx = (activePillarIdx + i + 1) % pillars.length;
          return { idx, pillar: pillars[idx] };
        });

        return (
          <section className="motion-reveal py-10 sm:py-14 frosted-glass-section border-t border-white/60">
            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
              <div className="text-center max-w-2xl mx-auto mb-6 sm:mb-8 space-y-1.5">
                <p className="text-xs sm:text-sm font-bold text-[#8B6B23] tracking-wider">
                  أَرْكَانُ الإِسْلَامِ
                </p>
                <h2 className="text-2xl sm:text-4xl font-extrabold text-[#0B3D2E]">
                  ইসলামের পাঁচটি স্তম্ভ
                </h2>
                <p className="text-xs sm:text-sm text-[#4F5D57]">
                  যেকোনো ছোট কার্ডে ক্লিক করে বড় ভিউতে বিস্তারিত দেখুন।
                </p>
              </div>

              {/* Gallery-Style 1 Big + 2x2 Mosaic View */}
              <div
                className="grid grid-cols-1 lg:grid-cols-12 gap-3.5 sm:gap-4 items-stretch lg:h-[390px] xl:h-[420px]"
                onMouseEnter={() => setIsPillarHovered(true)}
                onMouseLeave={() => setIsPillarHovered(false)}
              >
                {/* Left: Large Featured Pillar Card */}
                <div
                  key={`pillar-main-${activePillar.num}`}
                  className="lg:col-span-7 relative bg-primary text-primary-foreground rounded-[24px] sm:rounded-[30px] p-6 sm:p-8 border-2 border-[#C9A24B]/65 shadow-[0_18px_42px_rgba(7,33,25,0.22)] flex flex-col justify-between overflow-hidden animate-in fade-in duration-500"
                >
                  <div className="flex items-start justify-between gap-4">
                    <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#C9A24B]/20 border border-[#C9A24B]/55 text-[#EAC471] text-xs font-bold">
                      স্তম্ভ {activePillar.num} / ৫
                    </span>
                    <div className="w-14 h-14 sm:w-16 sm:h-16 rounded-2xl bg-[#C9A24B]/20 border border-[#C9A24B]/55 text-[#EAC471] flex items-center justify-center shadow-inner shrink-0">
                      <ActiveIcon className="w-7 h-7 sm:w-8 sm:h-8" />
                    </div>
                  </div>

                  <div className="my-4 sm:my-0 space-y-2">
                    <p className="text-2xl sm:text-3xl font-bold text-[#EAC471] leading-none">
                      {activePillar.arabic}
                    </p>
                    <h3 className="text-2xl sm:text-4xl font-black text-white leading-tight">
                      {activePillar.title}
                    </h3>
                    <p className="text-xs sm:text-base text-emerald-50/90 leading-relaxed max-w-xl">
                      {activePillar.desc}
                    </p>
                  </div>

                  {/* Compact gallery navigation controls inside the featured card */}
                  <div className="flex items-center justify-between gap-3 pt-3 border-t border-white/15">
                    <div className="flex items-center gap-1.5">
                      {pillars.map((p, idx) => (
                        <button
                          key={p.num}
                          type="button"
                          onClick={() => setActivePillarIdx(idx)}
                          aria-label={p.title}
                          className={`h-2 rounded-full transition-all duration-300 cursor-pointer ${
                            idx === activePillarIdx
                              ? 'w-7 bg-[#EAC471] shadow-[0_0_8px_rgba(234,196,113,0.75)]'
                              : 'w-2 bg-white/35 hover:bg-white/60'
                          }`}
                        />
                      ))}
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setActivePillarIdx((prev) => (prev + 4) % 5)}
                        aria-label="পূর্ববর্তী স্তম্ভ"
                        className="w-8 h-8 rounded-full bg-white/10 hover:bg-[#C9A24B] text-white hover:text-[#072119] border border-white/25 flex items-center justify-center transition-colors cursor-pointer"
                      >
                        <ChevronLeft className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setActivePillarIdx((prev) => (prev + 1) % 5)}
                        aria-label="পরবর্তী স্তম্ভ"
                        className="w-8 h-8 rounded-full bg-white/10 hover:bg-[#C9A24B] text-white hover:text-[#072119] border border-white/25 flex items-center justify-center transition-colors cursor-pointer"
                      >
                        <ChevronRight className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                </div>

                {/* Right: 2x2 Gallery Grid of the other 4 Pillars */}
                <div className="lg:col-span-5 grid grid-cols-2 grid-rows-2 gap-3.5 sm:gap-4">
                  {sidePillars.map(({ idx, pillar }) => {
                    const SmallIcon = pillar.Icon;
                    return (
                      <div
                        key={`pillar-tile-${pillar.num}`}
                        role="button"
                        tabIndex={0}
                        onClick={() => setActivePillarIdx(idx)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            setActivePillarIdx(idx);
                          }
                        }}
                        className="group relative bg-primary text-primary-foreground rounded-[18px] sm:rounded-[22px] p-4 border border-[#C9A24B]/45 shadow-[0_10px_26px_rgba(7,33,25,0.16)] flex flex-col items-center justify-center text-center gap-1.5 cursor-pointer transition-all duration-300 hover:-translate-y-0.5 hover:border-[#F0C64D]"
                      >
                        <span className="absolute top-2.5 right-2.5 w-5 h-5 rounded-full bg-[#C9A24B]/20 border border-[#C9A24B]/50 text-[#EAC471] text-[10px] font-black flex items-center justify-center">
                          {pillar.num}
                        </span>
                        <div className="w-10 h-10 sm:w-11 sm:h-11 rounded-xl bg-[#C9A24B]/20 border border-[#C9A24B]/50 text-[#EAC471] flex items-center justify-center transition-transform duration-300 group-hover:scale-110">
                          <SmallIcon className="w-5 h-5" />
                        </div>
                        <p className="text-sm sm:text-base font-bold text-[#EAC471] leading-none mt-0.5">
                          {pillar.arabic}
                        </p>
                        <h4 className="text-sm sm:text-base font-extrabold text-white leading-tight">
                          {pillar.title}
                        </h4>
                        <p className="hidden sm:block text-[10.5px] text-emerald-50/85 leading-snug line-clamp-2">
                          {pillar.shortDesc}
                        </p>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </section>
        );
      })()}

      {/* 9. Call to Action (CTA) Banner — moved below Prayer Times */}
      <section className="motion-reveal py-16 bg-primary text-primary-foreground border-t border-accent/25">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 text-center space-y-5">
          <p className="text-xs sm:text-sm font-semibold text-accent tracking-wide">
            পবিত্র সফর ২০২৬–২০২৭ প্রাক-নিবন্ধন
          </p>

          <h2 className="text-2xl sm:text-4xl font-bold text-primary-foreground">
            {siteSettings.body.ctaTitle}
          </h2>

          <p className="max-w-2xl mx-auto text-primary-foreground/85 text-sm sm:text-base leading-relaxed">
            {siteSettings.body.ctaText}
          </p>

          {(() => {
            const firstPhone = (companyInfo.phone1Display || companyInfo.phone1 || '').trim();
            const secondPhone = (companyInfo.phone2Display || companyInfo.phone2 || '').trim();
            return (
              <div className="flex flex-wrap justify-center items-center gap-3 pt-3">
                {firstPhone && (
                  <Button asChild variant="gold" size="lg" className="tabular-nums">
                    <a href={toTelHref(companyInfo.phone1, firstPhone)}>
                      <Phone className="w-4 h-4 shrink-0" />
                      <span>{firstPhone}</span>
                    </a>
                  </Button>
                )}
                {secondPhone && (
                  <Button asChild variant="gold" size="lg" className="tabular-nums">
                    <a href={toTelHref(companyInfo.phone2, secondPhone)}>
                      <Phone className="w-4 h-4 shrink-0" />
                      <span>{secondPhone}</span>
                    </a>
                  </Button>
                )}
                <Button
                  type="button"
                  variant="outline"
                  size="lg"
                  onClick={() => setIsPrimaryRegOpen(true)}
                  className="bg-card text-primary border-accent/60 hover:bg-muted font-bold"
                >
                  <UserCheck className="w-4 h-4 shrink-0 text-primary" />
                  <span>হাজী প্রাথমিক রেজিস্ট্রেশন</span>
                </Button>
              </div>
            );
          })()}
        </div>
      </section>

      <PrimaryHajiRegistrationModal
        isOpen={isPrimaryRegOpen}
        onClose={() => setIsPrimaryRegOpen(false)}
      />

      {/* Review Submission Dialog (shadcn/ui) */}
      <Dialog open={reviewModalOpen} onOpenChange={setReviewModalOpen}>
        <DialogContent className="sm:max-w-md">
          {reviewSubmitted ? (
            <div className="text-center py-6 space-y-2">
              <CheckCircle2 className="w-12 h-12 text-emerald-600 mx-auto" />
              <h3 className="text-xl font-bold text-foreground">ধন্যবাদ!</h3>
              <p className="text-sm text-muted-foreground">
                আপনার মতামত সফলভাবে জমা হয়েছে। এডমিন অনুমোদনের পর তা ওয়েবসাইটে প্রদর্শিত হবে।
              </p>
            </div>
          ) : (
            <form onSubmit={handleReviewSubmit} className="space-y-4">
              <DialogHeader>
                <DialogTitle>আপনার মূল্যবান মতামত দিন</DialogTitle>
                <DialogDescription>
                  মুত্তাকী কাফেলার সাথে আপনার অভিজ্ঞতা অন্যদের সাথে শেয়ার করুন।
                </DialogDescription>
              </DialogHeader>

              <div className="space-y-1.5">
                <Label htmlFor="review-name">আপনার নাম *</Label>
                <Input
                  id="review-name"
                  type="text"
                  required
                  value={reviewName}
                  onChange={(e) => setReviewName(e.target.value)}
                  placeholder="উদাঃ মোঃ আব্দুল করিম"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label htmlFor="review-location">এলাকা / জেলা</Label>
                  <Input
                    id="review-location"
                    type="text"
                    value={reviewLocation}
                    onChange={(e) => setReviewLocation(e.target.value)}
                    placeholder="উদাঃ দুপচাঁচিয়া, বগুড়া"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="review-rating">রেটিং</Label>
                  <select
                    id="review-rating"
                    value={reviewRating}
                    onChange={(e) => setReviewRating(Number(e.target.value))}
                    className="flex h-10 w-full rounded-lg border border-input bg-background px-3 py-2 text-sm text-foreground focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/20 outline-none"
                  >
                    <option value={5}>★★★★★ (৫ স্টার)</option>
                    <option value={4}>★★★★☆ (৪ স্টার)</option>
                    <option value={3}>★★★☆☆ (৩ স্টার)</option>
                  </select>
                </div>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="review-package">গৃহীত সেবা / প্যাকেজ</Label>
                <Input
                  id="review-package"
                  type="text"
                  value={reviewPackage}
                  onChange={(e) => setReviewPackage(e.target.value)}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="review-comment">আপনার অভিজ্ঞতা লিখুন *</Label>
                <Textarea
                  id="review-comment"
                  rows={3}
                  required
                  value={reviewComment}
                  onChange={(e) => setReviewComment(e.target.value)}
                  placeholder="মুত্তাকী কাফেলার সাথে আপনার অভিজ্ঞতা কেমন ছিল..."
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setReviewModalOpen(false)}
                >
                  বাতিল
                </Button>
                <Button type="submit">মতামত জমা দিন</Button>
              </div>
            </form>
          )}
        </DialogContent>
      </Dialog>
      {/* Interactive Package Details Modal (বিস্তারিত বিবরণ ও নির্বাচিত খরচ মডাল) */}
      {(selectedCustomizedPackage || selectedPackage) && (
        (() => {
          const activePkg = selectedCustomizedPackage
            ? selectedCustomizedPackage.pkg
            : selectedPackage!;
          const hotel = selectedCustomizedPackage
            ? selectedCustomizedPackage.hotel
            : HOTEL_PACKAGE_OPTIONS[0];
          const plane = selectedCustomizedPackage
            ? selectedCustomizedPackage.plane
            : PLANE_PACKAGE_OPTIONS[0];
          const travelers = selectedCustomizedPackage
            ? selectedCustomizedPackage.travelers
            : 1;
          const perPersonPrice = selectedCustomizedPackage
            ? selectedCustomizedPackage.perPersonPrice
            : Number(activePkg.price) || 0;
          const totalPrice = selectedCustomizedPackage
            ? selectedCustomizedPackage.totalPrice
            : perPersonPrice * travelers;

          const closeModal = () => {
            setSelectedCustomizedPackage(null);
            setSelectedPackage(null);
          };

          if (typeof document === 'undefined') return null;

          return createPortal(
            <div
              role="dialog"
              aria-modal="true"
              className="fixed inset-0 z-[130] bg-black/75 backdrop-blur-xs flex items-center justify-center p-2.5 sm:p-4 animate-in fade-in duration-200"
              onClick={closeModal}
            >
              <div
                className="bg-white rounded-2xl sm:rounded-3xl max-w-3xl w-full p-4 sm:p-5 shadow-2xl border-2 border-[#C9A24B]/60 max-h-[94vh] overflow-y-auto relative animate-in zoom-in-95 duration-200 text-stone-800 space-y-3"
                onClick={(e) => e.stopPropagation()}
              >
                {/* Compact Header */}
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5 mb-1">
                      <span className="px-2.5 py-0.5 rounded-full bg-[#0B3D2E] text-[#C9A24B] text-[10px] font-bold">
                        {activePkg.durationDays ? `${activePkg.durationDays} দিনের সফর` : 'কাফেলা সফর'}
                      </span>
                      <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-bold border border-emerald-200">
                        মুত্তাকী প্রিমিয়াম কাফেলা
                      </span>
                      <span className="px-2 py-0.5 rounded-full bg-amber-50 text-amber-800 text-[10px] font-bold border border-amber-200">
                        {activePkg.unit || 'জনপ্রতি'}
                      </span>
                    </div>
                    <h3 className="text-lg sm:text-xl font-black text-[#0B3D2E] leading-tight">
                      {activePkg.title}
                    </h3>
                    {activePkg.subtitle && (
                      <p className="text-[11px] font-bold text-[#8d6928] mt-0.5 flex items-center gap-1">
                        <Compass className="w-3.5 h-3.5 text-[#C9A24B] shrink-0" />
                        <span>{activePkg.subtitle}</span>
                      </p>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={closeModal}
                    className="shrink-0 p-1.5 rounded-full bg-stone-100 hover:bg-stone-200 text-stone-600 transition-colors cursor-pointer"
                    title="বন্ধ করুন"
                    aria-label="বন্ধ করুন"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                {activePkg.description && (
                  <p className="text-xs text-stone-600 leading-snug line-clamp-2">
                    {activePkg.description}
                  </p>
                )}

                {/* Compact Selected Hotel & Flight + Price Row */}
                <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5 items-stretch">
                  <div className="md:col-span-7 p-2.5 rounded-xl bg-amber-50/75 border border-amber-200/90 space-y-1.5">
                    <span className="text-[10px] font-bold text-[#0B3D2E] flex items-center gap-1">
                      <Sparkles className="w-3 h-3 text-amber-600" />
                      <span>নির্বাচিত আবাসন ও বিমান বিবরণ</span>
                    </span>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-[11px]">
                      <div className="p-2 bg-white rounded-lg border border-stone-200">
                        <div className="flex items-center gap-1 font-bold text-stone-900">
                          <Building2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                          <span>হোটেল</span>
                        </div>
                        <p className="text-emerald-800 font-semibold leading-tight mt-0.5 line-clamp-1">{hotel.name}</p>
                        <span className="text-[10px] text-stone-500">দূরত্ব: {hotel.distance}</span>
                      </div>
                      <div className="p-2 bg-white rounded-lg border border-stone-200">
                        <div className="flex items-center gap-1 font-bold text-stone-900">
                          <Plane className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                          <span>বিমান</span>
                        </div>
                        <p className="text-blue-800 font-semibold leading-tight mt-0.5 line-clamp-1">{plane.name}</p>
                        <span className="text-[10px] text-stone-500">রুট: {plane.route}</span>
                      </div>
                    </div>
                    <div className="flex items-center justify-between text-[10.5px] text-stone-700 pt-0.5">
                      <span className="font-semibold flex items-center gap-1">
                        <Users className="w-3 h-3 text-purple-700" />
                        <span>যাত্রী: <strong>{travelers} জন</strong></span>
                      </span>
                      <span className="text-emerald-700 font-bold">
                        জনপ্রতি: ৳{perPersonPrice.toLocaleString('bn-BD')}
                      </span>
                    </div>
                  </div>

                  {/* Compact Pricing Summary Card */}
                  <div className="md:col-span-5 p-3 rounded-xl bg-gradient-to-r from-[#0B3D2E] to-[#0f3a2c] text-white flex flex-col justify-center shadow-sm border border-[#C9A24B]/45">
                    <span className="text-[10px] text-[#C9A24B] font-semibold">
                      মোট প্রাক্কলিত চুক্তি মূল্য
                    </span>
                    <div className="flex items-baseline gap-1.5 mt-0.5">
                      <span className="text-2xl sm:text-3xl font-extrabold text-white font-mono">
                        ৳{totalPrice.toLocaleString('bn-BD')}
                      </span>
                      <span className="text-[10.5px] text-stone-200">
                        {travelers > 1 ? `(${travelers} জন)` : `/ ${activePkg.unit || 'জনপ্রতি'}`}
                      </span>
                    </div>
                    <span className="text-[10px] text-emerald-300 font-bold mt-1">
                      ✓ কোনো গোপন চার্জ নেই · হোটেল, ফ্লাইট ও খাবারসহ
                    </span>
                  </div>
                </div>

                {/* Compact 3-column Inclusions Checklist (fits without scrolling on desktop) */}
                <div className="space-y-1.5">
                  <h4 className="font-extrabold text-xs text-[#0B3D2E] flex items-center gap-1.5 border-b border-stone-200 pb-1">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                    <span>প্যাকেজে অন্তর্ভুক্ত সুবিধাসমূহ</span>
                  </h4>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 text-[11px] text-stone-700">
                    <div className="flex items-start gap-2 p-2 rounded-lg bg-stone-50 border border-stone-200">
                      <Building2 className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />
                      <div>
                        <strong className="block text-stone-900 leading-tight">মানসম্মত হোটেল</strong>
                        <span className="text-[10px] leading-snug block">হারাম ও মসজিদে নববীর সন্নিকটে আবাসন।</span>
                      </div>
                    </div>

                    <div className="flex items-start gap-2 p-2 rounded-lg bg-stone-50 border border-stone-200">
                      <Plane className="w-3.5 h-3.5 text-blue-600 shrink-0 mt-0.5" />
                      <div>
                        <strong className="block text-stone-900 leading-tight">নিশ্চিত বিমান টিকিট</strong>
                        <span className="text-[10px] leading-snug block">কনফার্মড রিটার্ন এয়ার টিকিট।</span>
                      </div>
                    </div>

                    <div className="flex items-start gap-2 p-2 rounded-lg bg-stone-50 border border-stone-200">
                      <Utensils className="w-3.5 h-3.5 text-amber-600 shrink-0 mt-0.5" />
                      <div>
                        <strong className="block text-stone-900 leading-tight">৩ বেলা দেশীয় খাবার</strong>
                        <span className="text-[10px] leading-snug block">সকাল, দুপুর ও রাতে পুষ্টিকর খাবার।</span>
                      </div>
                    </div>

                    <div className="flex items-start gap-2 p-2 rounded-lg bg-stone-50 border border-stone-200">
                      <ShieldCheck className="w-3.5 h-3.5 text-teal-600 shrink-0 mt-0.5" />
                      <div>
                        <strong className="block text-stone-900 leading-tight">ভিসা ও ইনস্যুরেন্স</strong>
                        <span className="text-[10px] leading-snug block">বায়োমেট্রিক ভিসা ও স্বাস্থ্য বীমা।</span>
                      </div>
                    </div>

                    <div className="flex items-start gap-2 p-2 rounded-lg bg-stone-50 border border-stone-200">
                      <Compass className="w-3.5 h-3.5 text-purple-600 shrink-0 mt-0.5" />
                      <div>
                        <strong className="block text-stone-900 leading-tight">পবিত্র স্থান জিয়ারত</strong>
                        <span className="text-[10px] leading-snug block">মক্কা ও মদিনার ঐতিহাসিক স্থান দর্শন।</span>
                      </div>
                    </div>

                    <div className="flex items-start gap-2 p-2 rounded-lg bg-stone-50 border border-stone-200">
                      <Award className="w-3.5 h-3.5 text-amber-600 shrink-0 mt-0.5" />
                      <div>
                        <strong className="block text-stone-900 leading-tight">আলেম ও মোয়াল্লিম গাইড</strong>
                        <span className="text-[10px] leading-snug block">তাওয়াফ, সায়ী ও রুকনে পূর্ণ সহায়তা।</span>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Single-Row Compact Action Buttons */}
                <div className="flex flex-wrap sm:flex-nowrap items-center gap-2 pt-2 border-t border-stone-200">
                  <button
                    type="button"
                    onClick={() => {
                      closeModal();
                      onOpenInquiry('haji-full-registration');
                    }}
                    className="flex-1 min-w-[180px] py-2.5 px-4 bg-gradient-to-r from-[#0B3D2E] to-[#0a382a] hover:from-[#0a382a] hover:to-[#0f4634] text-[#C9A24B] font-bold rounded-xl text-xs sm:text-sm flex items-center justify-center gap-1.5 transition-all cursor-pointer shadow-md whitespace-nowrap"
                  >
                    <span>আজই প্রাক-নিবন্ধন করুন</span>
                    <ChevronRight className="w-4 h-4 shrink-0" />
                  </button>

                  <a
                    href={`https://wa.me/${normalizeWhatsAppDigits(
                      siteSettings.footer?.whatsapp || companyInfo.whatsapp || companyInfo.phone1
                    )}?text=${encodeURIComponent(
                      `আসসালামু আলাইকুম, আমি মুত্তাকী কাফেলার "${activePkg.title}" এর জন্য [হোটেল: ${hotel.name}], [বিমান: ${plane.name}], [যাত্রী: ${travelers} জন] পছন্দ করেছি। আনুমানিক মোট খরচ ৳${totalPrice.toLocaleString('bn-BD')}। আমি এই প্যাকেজে বিস্তারিত ও বুকিং করতে আগ্রহী।`
                    )}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="shrink-0 py-2.5 px-3 bg-[#25D366] hover:bg-[#20ba59] text-white font-bold rounded-xl text-xs flex items-center justify-center gap-1.5 transition-all cursor-pointer shadow-xs whitespace-nowrap"
                  >
                    <MessageCircle className="w-3.5 h-3.5 fill-white shrink-0" />
                    <span>হোয়াটসঅ্যাপ</span>
                  </a>

                  <a
                    href={toCallHrefFromWhatsApp(
                      siteSettings.footer?.whatsapp || companyInfo.whatsapp,
                      companyInfo.phone1
                    )}
                    className="shrink-0 py-2.5 px-3 bg-stone-100 hover:bg-stone-200 text-stone-800 font-bold rounded-xl text-xs flex items-center justify-center gap-1.5 transition-all cursor-pointer whitespace-nowrap"
                  >
                    <Phone className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                    <span>কল করুন</span>
                  </a>
                </div>
              </div>
            </div>,
            document.body
          );
        })()
      )}
    </div>
  );
};
