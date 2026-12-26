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
      className="scroll-mt-20"
    >
      <div className="bg-white rounded-2xl border border-[#E3E7E2] shadow-[0_2px_12px_rgba(9,42,32,0.05)] overflow-hidden">
        {/* Emerald-Gold Coordinated Header */}
        <div className="bg-gradient-to-r from-[#0B3D2E] via-[#0F4C3A] to-[#0B3D2E] text-white px-5 py-4 sm:px-6 sm:py-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b-2 border-[#C9A24B]/60">
          <div className="flex items-center gap-3.5 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-[#C9A24B]/20 border border-[#C9A24B]/50 flex items-center justify-center shrink-0">
              <Plane className="w-5 h-5 text-[#E5C97B]" />
            </div>
            <div className="min-w-0">
              <p className="text-[11px] font-semibold text-[#E5C97B] tracking-wide">
                সৌদি আরব হজ ও ওমরাহ বিমান টিকিট পোর্টাল
              </p>
              <h3 className="text-lg sm:text-2xl font-bold text-white leading-snug">
                {flightConfig.sectionTitle || DEFAULT_HAJJ_FLIGHT_TICKETS_CONFIG.sectionTitle}
              </h3>
              <p className="text-xs sm:text-sm text-emerald-100/85 mt-0.5 max-w-3xl">
                {flightConfig.sectionSubtitle || DEFAULT_HAJJ_FLIGHT_TICKETS_CONFIG.sectionSubtitle}
              </p>
            </div>
          </div>

          {/* Direct / Transit Filter Tabs */}
          <div className="flex items-center gap-1 bg-black/20 p-1 rounded-xl border border-white/15 self-start lg:self-auto shrink-0">
            <button
              type="button"
              onClick={() => setFlightFilter('all')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer whitespace-nowrap ${
                flightFilter === 'all'
                  ? 'bg-[#C9A24B] text-[#072119] shadow-sm'
                  : 'text-emerald-50 hover:bg-white/10'
              }`}
            >
              সবগুলো ({activeFlightLinks.length})
            </button>
            <button
              type="button"
              onClick={() => setFlightFilter('direct')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer whitespace-nowrap ${
                flightFilter === 'direct'
                  ? 'bg-[#C9A24B] text-[#072119] shadow-sm'
                  : 'text-emerald-50 hover:bg-white/10'
              }`}
            >
              ডাইরেক্ট ফ্লাইট
            </button>
            <button
              type="button"
              onClick={() => setFlightFilter('transit')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer whitespace-nowrap ${
                flightFilter === 'transit'
                  ? 'bg-[#C9A24B] text-[#072119] shadow-sm'
                  : 'text-emerald-50 hover:bg-white/10'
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
              className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 px-5 sm:px-6 py-3 bg-[#FAF7EE] border-b border-[#E9DFC6] text-xs text-[#2E2613]"
            >
              <div className="flex items-center gap-2.5 min-w-0 flex-1">
                <span className="font-bold text-[#8B6B23] shrink-0 whitespace-nowrap">
                  {currentSlide.badge} ·
                </span>
                {currentSlide.internalNotice ? (
                  <button
                    type="button"
                    onClick={() => setReadingNotice(currentSlide.internalNotice || null)}
                    className="font-semibold text-left truncate hover:text-[#0B3D2E] hover:underline cursor-pointer"
                  >
                    {currentSlide.title}
                  </button>
                ) : (
                  <a
                    href={currentSlide.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="font-semibold truncate hover:text-[#0B3D2E] hover:underline"
                  >
                    {currentSlide.title}
                  </a>
                )}
              </div>

              <div className="flex items-center justify-between sm:justify-end gap-3 shrink-0">
                {flightNoticeSlides.length > 1 && (
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={showPreviousFlightNotice}
                      aria-label="আগের ফ্লাইট নোটিশ"
                      className="w-7 h-7 rounded-lg bg-white border border-[#E5DABF] text-[#0B3D2E] hover:bg-[#0B3D2E] hover:text-[#E5C97B] flex items-center justify-center transition cursor-pointer"
                    >
                      <ChevronLeft className="w-3.5 h-3.5" />
                    </button>
                    <span className="text-xs font-semibold text-[#5E4A1C] px-1 tabular-nums">
                      {(flightNoticeSlideIndex % flightNoticeSlides.length) + 1}/{flightNoticeSlides.length}
                    </span>
                    <button
                      type="button"
                      onClick={showNextFlightNotice}
                      aria-label="পরের ফ্লাইট নোটিশ"
                      className="w-7 h-7 rounded-lg bg-white border border-[#E5DABF] text-[#0B3D2E] hover:bg-[#0B3D2E] hover:text-[#E5C97B] flex items-center justify-center transition cursor-pointer"
                    >
                      <ChevronRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}

                {currentSlide.internalNotice ? (
                  <button
                    type="button"
                    onClick={() => setReadingNotice(currentSlide.internalNotice || null)}
                    className="inline-flex items-center gap-1 font-bold text-[#0B3D2E] hover:text-[#8B6B23] cursor-pointer whitespace-nowrap"
                  >
                    <span>বিস্তারিত দেখুন →</span>
                  </button>
                ) : (
                  <a
                    href={currentSlide.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 font-bold text-[#0B3D2E] hover:text-[#8B6B23] whitespace-nowrap"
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
          className="p-4 sm:p-5"
          onMouseEnter={() => setIsFlightSliderPaused(true)}
          onMouseLeave={() => setIsFlightSliderPaused(false)}
          onFocusCapture={() => setIsFlightSliderPaused(true)}
          onBlurCapture={() => setIsFlightSliderPaused(false)}
        >
          {filteredFlightLinks.length === 0 ? (
            <div className="text-center py-8 text-xs text-[#4F5D57]">
              এই ক্যাটাগরিতে কোনো বিমান টিকিট লিংক যুক্ত করা হয়নি।
            </div>
          ) : (
            <div className="relative">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5 transition-all duration-300">
                {visibleFlightLinks.map((link) => {
                  const typeLabel =
                    link.flightType === 'direct'
                      ? { label: 'ডাইরেক্ট ফ্লাইট', cls: 'text-[#0B3D2E]' }
                      : link.flightType === 'transit'
                        ? { label: 'ট্রানজিট ফ্লাইট', cls: 'text-[#1D4E89]' }
                        : { label: 'ডাইরেক্ট ও ট্রানজিট', cls: 'text-[#8B6B23]' };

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
                      className="group rounded-xl border border-[#E3E7E2] hover:border-[#C9A24B]/80 bg-[#FAFBF9] hover:bg-white p-4 flex flex-col justify-between gap-3 transition-all hover:shadow-sm hover:-translate-y-0.5"
                    >
                      <div className="space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <span className={`text-[11px] font-semibold ${typeLabel.cls}`}>
                            {typeLabel.label}
                          </span>
                          <ExternalLink className="w-3.5 h-3.5 text-stone-400 group-hover:text-[#8B6B23] shrink-0" />
                        </div>

                        <h4 className="text-sm font-bold text-[#0B3D2E] leading-snug">
                          {link.airlineName}
                        </h4>

                        {link.route && (
                          <p className="text-xs font-medium text-[#2E5245] flex items-start gap-1.5">
                            <Plane className="w-3.5 h-3.5 shrink-0 mt-0.5 text-[#C9A24B]" />
                            <span>{link.route}</span>
                          </p>
                        )}

                        {link.note && (
                          <p className="text-xs text-[#4F5D57] leading-relaxed line-clamp-2">
                            {link.note}
                          </p>
                        )}
                      </div>

                      <div className="pt-2.5 border-t border-[#E6EAE4] flex items-center justify-between gap-2 text-xs">
                        <span className="text-[#5A6A63] font-mono text-[11px] truncate">{domainLabel}</span>
                        <span className="font-bold text-[#0B3D2E] group-hover:text-[#8B6B23] shrink-0 whitespace-nowrap">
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
                    className="absolute -left-2.5 top-1/2 z-10 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full border border-[#C9A24B]/70 bg-[#0B3D2E] text-[#E5C97B] shadow-md transition hover:bg-[#0F4C3A] cursor-pointer"
                  >
                    <ChevronLeft className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={showNextFlightSlide}
                    aria-label="পরের বিমান টিকিট স্লাইড"
                    className="absolute -right-2.5 top-1/2 z-10 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full border border-[#C9A24B]/70 bg-[#0B3D2E] text-[#E5C97B] shadow-md transition hover:bg-[#0F4C3A] cursor-pointer"
                  >
                    <ChevronRight className="h-4 w-4" />
                  </button>

                  <div className="mt-4 pt-3 border-t border-[#ECEFE9] flex flex-wrap items-center justify-center gap-2">
                    <div className="flex flex-wrap items-center justify-center gap-1.5">
                      {filteredFlightLinks.map((link, index) => (
                        <button
                          key={link.id}
                          type="button"
                          onClick={() => setFlightSlideIndex(index)}
                          aria-label={`বিমান টিকিট স্লাইড ${index + 1}`}
                          className={`h-1.5 rounded-full transition-all cursor-pointer ${
                            index === flightSlideIndex
                              ? 'w-6 bg-[#0B3D2E]'
                              : 'w-1.5 bg-[#CBD3CE] hover:bg-[#C9A24B]'
                          }`}
                        />
                      ))}
                    </div>
                    <span className="ml-1 text-xs font-semibold text-[#4F5D57] tabular-nums">
                      {flightSlideIndex + 1} / {filteredFlightLinks.length}
                    </span>
                  </div>
                </>
              )}
            </div>
          )}

          {/* Bottom Agency Support Bar */}
          <div className="mt-4 pt-3.5 border-t border-[#ECEFE9] flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-[#4F5D57]">
            <p>
              <strong className="text-[#0B3D2E]">টিকিট বুকিং সহায়তা:</strong> ডাইরেক্ট বা ট্রানজিট হজ/ওমরাহ এয়ার টিকিট ও গ্রুপ ফেয়ারের সর্বশেষ দাম জানতে সরাসরি আমাদের সাথে যোগাযোগ করুন।
            </p>
            {(companyInfo?.phone1 || siteSettings.footer.phone) && (
              <a
                href={`tel:${(companyInfo?.phone1 || siteSettings.footer.phone || '').replace(/\s+/g, '')}`}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#0B3D2E] hover:bg-[#0F4C3A] text-[#E5C97B] font-bold shrink-0 transition shadow-2xs whitespace-nowrap tabular-nums"
              >
                <PhoneCall className="w-3.5 h-3.5" />
                <span>কল করুন: {companyInfo?.phone1Display || companyInfo?.phone1 || siteSettings.footer.phone}</span>
              </a>
            )}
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
