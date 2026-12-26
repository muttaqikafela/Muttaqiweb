import React, { useEffect, useState } from 'react';
import {
  Plane,
  ExternalLink,
  ChevronLeft,
  ChevronRight,
  PhoneCall,
  Calendar,
  X
} from 'lucide-react';
import { useAdmin } from '../context/AdminContext';
import {
  useSite,
  DEFAULT_GOVT_HAJJ_NOTICE_CONFIG,
  DEFAULT_HAJJ_FLIGHT_TICKETS_CONFIG
} from '../context/SiteContext';
import { NoticeItem } from '../types';

const getFlightItemsPerView = () => {
  if (typeof window === 'undefined') return 1;
  if (window.innerWidth >= 1024) return 4;
  if (window.innerWidth >= 640) return 2;
  return 1;
};

export const HajjFlightTicketsSection: React.FC = () => {
  const {
    notices,
    isAdminLoggedIn,
    isSubAdmin,
    isEmployee,
    companyInfo
  } = useAdmin();
  const { siteSettings } = useSite();

  const govtConfig = siteSettings.govtHajjNotice || DEFAULT_GOVT_HAJJ_NOTICE_CONFIG;
  const flightConfig = siteSettings.hajjFlightTickets || DEFAULT_HAJJ_FLIGHT_TICKETS_CONFIG;
  const activeFlightLinks = (flightConfig.links || []).filter((link) => link.isActive !== false);

  const [flightFilter, setFlightFilter] = useState<'all' | 'direct' | 'transit'>('all');
  const [flightItemsPerView, setFlightItemsPerView] = useState(getFlightItemsPerView);
  const [flightSlideIndex, setFlightSlideIndex] = useState(0);
  const [isFlightSliderPaused, setIsFlightSliderPaused] = useState(false);
  const [flightNoticeSlideIndex, setFlightNoticeSlideIndex] = useState(0);
  const [isFlightNoticePaused, setIsFlightNoticePaused] = useState(false);
  const [readingNotice, setReadingNotice] = useState<NoticeItem | null>(null);

  const canViewAllNotices = isAdminLoggedIn || isSubAdmin || isEmployee;
  const activeNotices = notices.filter(
    (n) => canViewAllNotices || (n.isActive !== false && n.isApproved !== false)
  );

  const filteredFlightLinks = activeFlightLinks.filter((link) => {
    if (flightFilter === 'all') return true;
    return link.flightType === flightFilter || link.flightType === 'both';
  });

  const flightNoticeSlides: Array<{
    id: string;
    badge: string;
    title: string;
    date?: string;
    url?: string;
    internalNotice?: NoticeItem;
  }> = [
    ...(govtConfig.notices || [])
      .filter((n) => /ফ্লাইট|বিমান|flight|airline|সৌদিয়া|জাজিরা|টিকিট/i.test(n.title || ''))
      .map((n) => ({
        id: `govt-flight-${n.id}`,
        badge: 'সরকারি ফ্লাইট আপডেট',
        title: n.title,
        date: n.date,
        url: n.url
      })),
    ...activeNotices
      .filter((n) => n.category === 'flight' && n.isActive !== false && (canViewAllNotices || n.isApproved !== false))
      .map((n) => ({
        id: `agency-flight-${n.id}`,
        badge: 'ফ্লাইট ও টিকিট নোটিশ',
        title: n.title,
        date: n.date,
        internalNotice: n
      })),
    ...filteredFlightLinks.map((link) => ({
      id: `portal-flight-${link.id}`,
      badge:
        link.flightType === 'direct'
          ? 'ডাইরেক্ট ফ্লাইট আপডেট'
          : link.flightType === 'transit'
            ? 'ট্রানজিট ফ্লাইট আপডেট'
            : 'ডাইরেক্ট ও ট্রানজিট টিকিট',
      title: `${link.airlineName}${link.route ? ` — ${link.route}` : ''}${link.note ? ` (${link.note})` : ''}`,
      url: link.websiteUrl
    }))
  ];

  const visibleFlightCount = Math.min(flightItemsPerView, filteredFlightLinks.length);
  const visibleFlightLinks = filteredFlightLinks.length
    ? Array.from(
        { length: visibleFlightCount },
        (_, offset) => filteredFlightLinks[(flightSlideIndex + offset) % filteredFlightLinks.length]
      )
    : [];

  useEffect(() => {
    const handleResize = () => {
      setFlightItemsPerView(getFlightItemsPerView());
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  useEffect(() => {
    setFlightSlideIndex(0);
  }, [flightFilter, filteredFlightLinks.length]);

  useEffect(() => {
    setFlightNoticeSlideIndex((index) =>
      flightNoticeSlides.length ? index % flightNoticeSlides.length : 0
    );
  }, [flightNoticeSlides.length]);

  useEffect(() => {
    if (isFlightSliderPaused || filteredFlightLinks.length <= visibleFlightCount || filteredFlightLinks.length <= 1) {
      return;
    }
    const timer = window.setInterval(() => {
      setFlightSlideIndex((index) => (index + 1) % filteredFlightLinks.length);
    }, 4500);
    return () => window.clearInterval(timer);
  }, [isFlightSliderPaused, filteredFlightLinks.length, visibleFlightCount]);

  useEffect(() => {
    if (isFlightNoticePaused || flightNoticeSlides.length <= 1) return;
    const timer = window.setInterval(() => {
      setFlightNoticeSlideIndex((index) => (index + 1) % flightNoticeSlides.length);
    }, 4000);
    return () => window.clearInterval(timer);
  }, [isFlightNoticePaused, flightNoticeSlides.length]);

  const showNextFlightSlide = () => {
    if (!filteredFlightLinks.length) return;
    setFlightSlideIndex((index) => (index + 1) % filteredFlightLinks.length);
  };

  const showPreviousFlightSlide = () => {
    if (!filteredFlightLinks.length) return;
    setFlightSlideIndex((index) => (index - 1 + filteredFlightLinks.length) % filteredFlightLinks.length);
  };

  const showNextFlightNotice = () => {
    if (!flightNoticeSlides.length) return;
    setFlightNoticeSlideIndex((index) => (index + 1) % flightNoticeSlides.length);
  };

  const showPreviousFlightNotice = () => {
    if (!flightNoticeSlides.length) return;
    setFlightNoticeSlideIndex(
      (index) => (index - 1 + flightNoticeSlides.length) % flightNoticeSlides.length
    );
  };

  if (flightConfig.enabled === false || activeFlightLinks.length === 0) {
    return null;
  }

  return (
    <section
      id="hajj-flight-tickets"
      className="py-10 sm:py-14 bg-white border-b border-[#E3E7E2] scroll-mt-20"
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="bg-white rounded-3xl border border-[#DCB473]/50 shadow-lg overflow-hidden">
          {/* Header */}
          <div className="bg-gradient-to-r from-[#0D3B2E] via-[#134e3d] to-[#0D3B2E] text-white p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-[#DCB473]/30">
            <div className="flex items-start gap-3.5">
              <div className="w-11 h-11 rounded-2xl bg-[#DCB473]/20 border border-[#DCB473]/40 flex items-center justify-center shrink-0 mt-0.5">
                <Plane className="w-5 h-5 text-[#DCB473]" />
              </div>
              <div>
                <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-white/10 text-[#DCB473] text-[10px] font-bold uppercase tracking-wider mb-1">
                  <span>সৌদি আরব হজ ও ওমরাহ বিমান টিকিট পোর্টাল</span>
                </div>
                <h3 className="text-lg sm:text-xl font-extrabold text-white leading-snug">
                  {flightConfig.sectionTitle || DEFAULT_HAJJ_FLIGHT_TICKETS_CONFIG.sectionTitle}
                </h3>
                <p className="text-xs sm:text-sm text-emerald-100/90 mt-1 max-w-3xl">
                  {flightConfig.sectionSubtitle || DEFAULT_HAJJ_FLIGHT_TICKETS_CONFIG.sectionSubtitle}
                </p>
              </div>
            </div>

            {/* Direct / Transit Filter Tabs */}
            <div className="flex items-center gap-1.5 bg-black/20 p-1 rounded-xl border border-white/15 self-start lg:self-auto shrink-0">
              <button
                type="button"
                onClick={() => setFlightFilter('all')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                  flightFilter === 'all'
                    ? 'bg-[#DCB473] text-[#0D3B2E] shadow-sm'
                    : 'text-emerald-100 hover:bg-white/10'
                }`}
              >
                সবগুলো ({activeFlightLinks.length})
              </button>
              <button
                type="button"
                onClick={() => setFlightFilter('direct')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                  flightFilter === 'direct'
                    ? 'bg-emerald-400 text-[#0D3B2E] shadow-sm'
                    : 'text-emerald-100 hover:bg-white/10'
                }`}
              >
                ডাইরেক্ট ফ্লাইট
              </button>
              <button
                type="button"
                onClick={() => setFlightFilter('transit')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                  flightFilter === 'transit'
                    ? 'bg-sky-300 text-[#0D3B2E] shadow-sm'
                    : 'text-emerald-100 hover:bg-white/10'
                }`}
              >
                ট্রানজিট ফ্লাইট
              </button>
            </div>
          </div>

          {/* Auto-Sliding Flight Ticket Update Notice Strip */}
          {flightNoticeSlides.length > 0 && (() => {
            const currentSlide = flightNoticeSlides[flightNoticeSlideIndex % flightNoticeSlides.length];
            return (
              <div
                onMouseEnter={() => setIsFlightNoticePaused(true)}
                onMouseLeave={() => setIsFlightNoticePaused(false)}
                className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 px-4 sm:px-5 py-3 bg-amber-50 border-b border-amber-200/80 text-xs text-amber-950"
              >
                <div className="flex items-center gap-2 min-w-0 flex-1">
                  <span className="px-2.5 py-0.5 rounded bg-amber-600 text-white text-[10px] font-bold shrink-0">
                    {currentSlide.badge}
                  </span>
                  {currentSlide.internalNotice ? (
                    <button
                      type="button"
                      onClick={() => setReadingNotice(currentSlide.internalNotice || null)}
                      className="font-semibold text-left truncate hover:text-[#0D3B2E] hover:underline cursor-pointer"
                    >
                      {currentSlide.title}
                    </button>
                  ) : (
                    <a
                      href={currentSlide.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="font-semibold truncate hover:text-[#0D3B2E] hover:underline"
                    >
                      {currentSlide.title}
                    </a>
                  )}
                </div>

                <div className="flex items-center justify-between sm:justify-end gap-2 shrink-0">
                  {flightNoticeSlides.length > 1 && (
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={showPreviousFlightNotice}
                        aria-label="আগের ফ্লাইট নোটিশ"
                        className="p-1 rounded-lg bg-white border border-amber-200 text-amber-900 hover:bg-amber-100 transition cursor-pointer"
                      >
                        <ChevronLeft className="w-3.5 h-3.5" />
                      </button>
                      <span className="text-[11px] font-bold text-amber-900 px-1 tabular-nums">
                        {(flightNoticeSlideIndex % flightNoticeSlides.length) + 1}/{flightNoticeSlides.length}
                      </span>
                      <button
                        type="button"
                        onClick={showNextFlightNotice}
                        aria-label="পরের ফ্লাইট নোটিশ"
                        className="p-1 rounded-lg bg-white border border-amber-200 text-amber-900 hover:bg-amber-100 transition cursor-pointer"
                      >
                        <ChevronRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}

                  {currentSlide.internalNotice ? (
                    <button
                      type="button"
                      onClick={() => setReadingNotice(currentSlide.internalNotice || null)}
                      className="inline-flex items-center gap-1 font-bold text-[#0D3B2E] hover:underline cursor-pointer"
                    >
                      <span>বিস্তারিত দেখুন</span>
                    </button>
                  ) : (
                    <a
                      href={currentSlide.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 font-bold text-[#0D3B2E] hover:underline"
                    >
                      <span>বিস্তারিত দেখুন</span>
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  )}
                </div>
              </div>
            );
          })()}

          {/* Airlines & Ticket Portals Carousel */}
          <div
            className="p-5 sm:p-6"
            onMouseEnter={() => setIsFlightSliderPaused(true)}
            onMouseLeave={() => setIsFlightSliderPaused(false)}
            onFocusCapture={() => setIsFlightSliderPaused(true)}
            onBlurCapture={() => setIsFlightSliderPaused(false)}
          >
            {filteredFlightLinks.length === 0 ? (
              <div className="text-center py-8 text-xs text-stone-500">
                এই ক্যাটাগরিতে কোনো বিমান টিকিট লিংক যুক্ত করা হয়নি।
              </div>
            ) : (
              <div className="relative">
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5 transition-all duration-300">
                  {visibleFlightLinks.map((link) => {
                    const typeBadge =
                      link.flightType === 'direct'
                        ? { label: 'ডাইরেক্ট ফ্লাইট', cls: 'bg-emerald-100 text-emerald-800 border-emerald-300' }
                        : link.flightType === 'transit'
                          ? { label: 'ট্রানজিট ফ্লাইট', cls: 'bg-sky-100 text-sky-800 border-sky-300' }
                          : { label: 'ডাইরেক্ট ও ট্রানজিট', cls: 'bg-amber-100 text-amber-900 border-amber-300' };

                    let domainLabel = '';
                    try {
                      domainLabel = new URL(link.websiteUrl).hostname.replace(/^www\./, '');
                    } catch {
                      domainLabel = link.websiteUrl;
                    }

                    return (
                      <a
                        key={`${link.id}-${flightSlideIndex}`}
                        href={link.websiteUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="group rounded-2xl border border-stone-200 hover:border-[#0D3B2E]/50 bg-stone-50/50 hover:bg-emerald-50/40 p-4 flex flex-col justify-between gap-3 transition-all hover:shadow-md animate-in fade-in duration-300"
                      >
                        <div className="space-y-2">
                          <div className="flex items-center justify-between gap-2">
                            <span className={`px-2 py-0.5 rounded-md text-[10px] font-bold border ${typeBadge.cls}`}>
                              {typeBadge.label}
                            </span>
                            <ExternalLink className="w-3.5 h-3.5 text-stone-400 group-hover:text-[#0D3B2E] shrink-0" />
                          </div>

                          <h4 className="text-sm font-extrabold text-stone-900 group-hover:text-[#0D3B2E] leading-snug">
                            {link.airlineName}
                          </h4>

                          {link.route && (
                            <p className="text-[11px] font-semibold text-emerald-800 flex items-start gap-1">
                              <Plane className="w-3 h-3 shrink-0 mt-0.5 text-[#b88e44]" />
                              <span>{link.route}</span>
                            </p>
                          )}

                          {link.note && (
                            <p className="text-[11px] text-stone-600 leading-relaxed line-clamp-2">
                              {link.note}
                            </p>
                          )}
                        </div>

                        <div className="pt-2.5 border-t border-stone-200/80 flex items-center justify-between gap-2 text-[11px]">
                          <span className="text-stone-500 font-mono truncate">{domainLabel}</span>
                          <span className="font-bold text-[#0D3B2E] group-hover:underline shrink-0">
                            টিকিট দেখুন →
                          </span>
                        </div>
                      </a>
                    );
                  })}
                </div>

                {filteredFlightLinks.length > visibleFlightCount && (
                  <>
                    <button
                      type="button"
                      onClick={showPreviousFlightSlide}
                      aria-label="আগের বিমান টিকিট স্লাইড"
                      className="absolute -left-2 sm:-left-3 top-1/2 z-10 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full border border-stone-200 bg-white/95 text-[#0D3B2E] shadow-md transition hover:bg-[#0D3B2E] hover:text-white cursor-pointer"
                    >
                      <ChevronLeft className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={showNextFlightSlide}
                      aria-label="পরের বিমান টিকিট স্লাইড"
                      className="absolute -right-2 sm:-right-3 top-1/2 z-10 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full border border-stone-200 bg-white/95 text-[#0D3B2E] shadow-md transition hover:bg-[#0D3B2E] hover:text-white cursor-pointer"
                    >
                      <ChevronRight className="h-4 w-4" />
                    </button>

                    <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
                      <div className="flex flex-wrap items-center justify-center gap-1.5">
                        {filteredFlightLinks.map((link, index) => (
                          <button
                            key={link.id}
                            type="button"
                            onClick={() => setFlightSlideIndex(index)}
                            aria-label={`বিমান টিকিট স্লাইড ${index + 1}`}
                            className={`h-2 rounded-full transition-all cursor-pointer ${
                              index === flightSlideIndex
                                ? 'w-6 bg-[#0D3B2E]'
                                : 'w-2 bg-stone-300 hover:bg-stone-400'
                            }`}
                          />
                        ))}
                      </div>
                      <span className="ml-1 text-xs font-medium text-stone-500 tabular-nums">
                        {flightSlideIndex + 1} / {filteredFlightLinks.length}
                      </span>
                    </div>
                  </>
                )}
              </div>
            )}

            {/* Bottom Agency Support Bar */}
            <div className="mt-5 pt-4 border-t border-stone-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-stone-600">
              <p>
                <strong className="text-[#0D3B2E]">টিকিট বুকিং সহায়তা:</strong> ডাইরেক্ট বা ট্রানজিট হজ/ওমরাহ এয়ার টিকিট ও গ্রুপ ফেয়ারের সর্বশেষ দাম জানতে অফিসিয়াল পোর্টালের পাশাপাশি সরাসরি আমাদের সাথে যোগাযোগ করুন।
              </p>
              {(companyInfo?.phone1 || siteSettings.footer.phone) && (
                <a
                  href={`tel:${(companyInfo?.phone1 || siteSettings.footer.phone || '').replace(/\s+/g, '')}`}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#0D3B2E] hover:bg-[#145240] text-[#DCB473] font-bold shrink-0 transition shadow-sm"
                >
                  <PhoneCall className="w-3.5 h-3.5" />
                  <span>কল করুন: {companyInfo?.phone1Display || companyInfo?.phone1 || siteSettings.footer.phone}</span>
                </a>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Internal Flight Notice Reader Modal */}
      {readingNotice && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm"
          onClick={() => setReadingNotice(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white w-full max-w-2xl rounded-3xl shadow-2xl overflow-hidden flex flex-col max-h-[88vh] border border-stone-200"
          >
            <div className="p-5 bg-[#0D3B2E] text-white flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="flex items-center gap-2 text-xs text-emerald-200 mb-1">
                  <Calendar className="w-3.5 h-3.5" />
                  <span>{readingNotice.date}</span>
                </div>
                <h3 className="text-base sm:text-lg font-bold text-white leading-snug">
                  {readingNotice.title}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setReadingNotice(null)}
                className="p-2 rounded-full bg-white/10 hover:bg-white/20 text-white transition cursor-pointer shrink-0"
                aria-label="বন্ধ করুন"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-5 sm:p-6 overflow-y-auto space-y-4">
              {readingNotice.imageUrl && (
                <img
                  src={readingNotice.imageUrl}
                  alt={readingNotice.title}
                  className="w-full max-h-80 object-cover rounded-2xl border border-stone-200"
                />
              )}
              <p className="text-sm text-stone-700 whitespace-pre-line leading-relaxed">
                {readingNotice.content}
              </p>
            </div>
          </div>
        </div>
      )}
    </section>
  );
};
