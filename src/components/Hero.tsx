import React, { useEffect, useMemo, useState } from 'react';
import { PageId } from '../types';
import { useAdmin } from '../context/AdminContext';
import { useSite } from '../context/SiteContext';
import { PrimaryHajiRegistrationModal } from './PrimaryHajiRegistrationModal';
import { FALLBACK_SLIDES } from './HomeImageSlider';
import { Moon, UserCheck, Phone, ChevronLeft, ChevronRight } from 'lucide-react';
import { toTelHref } from '../utils/phone';

interface HeroProps {
  setCurrentPage: (page: PageId) => void;
  onOpenInquiry?: (serviceId?: string) => void;
}

const getImageIdentity = (image: string) => {
  const source = image.trim();
  try {
    const url = new URL(source, 'https://muttaqi.com.bd');
    ['w', 'width', 'h', 'height', 'q', 'quality', 'fit', 'auto', 'format', 'fm'].forEach((key) =>
      url.searchParams.delete(key)
    );
    url.searchParams.sort();
    return url.href;
  } catch {
    return source;
  }
};

export const Hero: React.FC<HeroProps> = () => {
  const { companyInfo, galleryItems } = useAdmin();
  const { siteSettings } = useSite();
  const [isPrimaryRegOpen, setIsPrimaryRegOpen] = useState(false);
  const [activeSlideIndex, setActiveSlideIndex] = useState(0);
  const [isPaused, setIsPaused] = useState(false);

  const slides = useMemo(() => {
    const seen = new Set<string>();
    const uploaded = galleryItems.filter((item) => {
      if (item.isApproved === false || !(item.image || '').trim()) return false;
      const key = getImageIdentity(item.image);
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
    return uploaded.length > 0 ? uploaded : FALLBACK_SLIDES;
  }, [galleryItems]);

  useEffect(() => {
    setActiveSlideIndex((prev) => (slides.length > 0 ? prev % slides.length : 0));
  }, [slides.length]);

  useEffect(() => {
    if (isPaused || slides.length <= 1) return;
    const timer = window.setInterval(() => {
      setActiveSlideIndex((prev) => (prev + 1) % slides.length);
    }, 4500);
    return () => window.clearInterval(timer);
  }, [isPaused, slides.length]);

  const handlePrev = () => {
    if (slides.length <= 1) return;
    setActiveSlideIndex((prev) => (prev - 1 + slides.length) % slides.length);
  };

  const handleNext = () => {
    if (slides.length <= 1) return;
    setActiveSlideIndex((prev) => (prev + 1) % slides.length);
  };

  return (
    <section
      className="relative overflow-hidden bg-[#071f17] text-white pt-16 sm:pt-24 lg:pt-28 pb-28 sm:pb-36 lg:pb-40 border-b border-[#C9A24B]/30 group"
      onMouseEnter={() => setIsPaused(true)}
      onMouseLeave={() => setIsPaused(false)}
    >
      {/* Full-bleed Single-Image Slideshow Background */}
      <div className="absolute inset-0 pointer-events-none select-none">
        {slides.map((slide, idx) => (
          <img
            key={slide.id || idx}
            src={slide.image}
            alt={slide.title || 'মুত্তাকী হজ্ব ও কনসালটেন্সি'}
            loading={idx === 0 ? 'eager' : 'lazy'}
            className={`absolute inset-0 w-full h-full object-cover object-center transition-opacity duration-1000 ease-in-out ${
              idx === activeSlideIndex ? 'opacity-100 scale-100' : 'opacity-0 scale-105'
            }`}
            style={{ transitionProperty: 'opacity, transform' }}
          />
        ))}
        {/* Clean dark scrim so text & CTA remain crisp over any uploaded photo */}
        <div className="absolute inset-0 bg-gradient-to-b from-black/55 via-black/40 to-black/65" />
      </div>

      {/* Subtle Prev / Next Slide Controls */}
      {slides.length > 1 && (
        <>
          <button
            type="button"
            onClick={handlePrev}
            aria-label="পূর্ববর্তী ছবি"
            className="hidden sm:flex absolute left-4 top-1/2 -translate-y-1/2 z-20 w-9 h-9 rounded-full bg-black/35 hover:bg-black/60 border border-white/25 text-white items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer"
          >
            <ChevronLeft className="w-5 h-5" />
          </button>
          <button
            type="button"
            onClick={handleNext}
            aria-label="পরবর্তী ছবি"
            className="hidden sm:flex absolute right-4 top-1/2 -translate-y-1/2 z-20 w-9 h-9 rounded-full bg-black/35 hover:bg-black/60 border border-white/25 text-white items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer"
          >
            <ChevronRight className="w-5 h-5" />
          </button>
        </>
      )}

      {/* Centered Hero Content */}
      <div className="relative z-10 max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 text-center">
        {/* Arabic Dua Line */}
        {companyInfo.taglineAr && (
          <div className="inline-flex items-center gap-2.5 px-5 py-2 rounded-full bg-black/35 backdrop-blur-xs border border-[#C9A24B]/55 text-[#F1D88A] mb-6 shadow-sm">
            <Moon className="w-4 h-4 text-[#C9A24B] shrink-0" />
            <span className="font-arabic text-lg sm:text-xl tracking-wide font-normal">
              {companyInfo.taglineAr}
            </span>
          </div>
        )}

        {/* Main Headline */}
        <h1 className="text-4xl sm:text-5xl lg:text-[3.75rem] font-extrabold tracking-tight text-white drop-shadow-[0_2px_12px_rgba(0,0,0,0.65)] mb-5 max-w-4xl mx-auto leading-[1.12]">
          {siteSettings.body.heroTitle}
        </h1>

        {/* Subtitle */}
        <p className="max-w-2xl mx-auto text-base sm:text-lg text-white/95 drop-shadow-[0_1px_8px_rgba(0,0,0,0.65)] leading-relaxed mb-9 font-normal">
          {siteSettings.body.heroText}
        </p>

        {/* Primary Registration CTA & Direct Contact Numbers */}
        <div className="flex flex-col items-center gap-3">
          <button
            type="button"
            onClick={() => setIsPrimaryRegOpen(true)}
            className="px-7 py-3.5 bg-[#C9A24B] hover:bg-[#D5B25F] text-[#0B3D2E] font-bold text-sm sm:text-base rounded-xl shadow-lg transition-colors flex items-center gap-2.5 cursor-pointer whitespace-nowrap"
          >
            <UserCheck className="w-5 h-5 shrink-0" />
            <span>হাজী প্রাথমিক রেজিস্ট্রেশন</span>
          </button>

          {(() => {
            const firstPhone = (companyInfo.phone1Display || companyInfo.phone1 || '').trim();
            const secondPhone = (companyInfo.phone2Display || companyInfo.phone2 || '').trim();
            if (!firstPhone && !secondPhone) return null;
            return (
              <div className="flex flex-wrap justify-center items-center gap-2.5 sm:gap-3">
                {firstPhone && (
                  <a
                    href={toTelHref(companyInfo.phone1, firstPhone)}
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-black/45 hover:bg-[#0B3D2E]/85 backdrop-blur-sm border border-[#C9A24B]/60 text-white hover:text-[#F1D88A] font-bold text-xs sm:text-sm tabular-nums shadow-md transition-colors whitespace-nowrap"
                  >
                    <Phone className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-[#C9A24B] shrink-0" />
                    <span>{firstPhone}</span>
                  </a>
                )}
                {secondPhone && (
                  <a
                    href={toTelHref(companyInfo.phone2, secondPhone)}
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-black/45 hover:bg-[#0B3D2E]/85 backdrop-blur-sm border border-[#C9A24B]/60 text-white hover:text-[#F1D88A] font-bold text-xs sm:text-sm tabular-nums shadow-md transition-colors whitespace-nowrap"
                  >
                    <Phone className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-[#C9A24B] shrink-0" />
                    <span>{secondPhone}</span>
                  </a>
                )}
              </div>
            );
          })()}
        </div>
      </div>

      {/* Bottom Slide Indicator Dots */}
      {slides.length > 1 && (
        <div className="relative z-10 mt-10 flex items-center justify-center gap-1.5 px-4">
          {slides.slice(0, 12).map((slide, idx) => (
            <button
              key={slide.id || idx}
              type="button"
              onClick={() => setActiveSlideIndex(idx)}
              aria-label={`স্লাইড ${idx + 1}`}
              className={`h-1.5 rounded-full transition-all duration-300 cursor-pointer ${
                idx === activeSlideIndex % Math.min(slides.length, 12)
                  ? 'w-6 bg-[#C9A24B]'
                  : 'w-1.5 bg-white/50 hover:bg-white/80'
              }`}
            />
          ))}
        </div>
      )}

      <PrimaryHajiRegistrationModal
        isOpen={isPrimaryRegOpen}
        onClose={() => setIsPrimaryRegOpen(false)}
      />
    </section>
  );
};
