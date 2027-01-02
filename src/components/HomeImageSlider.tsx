import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import { useAdmin } from '../context/AdminContext';
import { PageId, GalleryItem } from '../types';
import { SocialShareButtons, getSharePageUrl } from './SocialShareButtons';
import { ChevronLeft, ChevronRight, Maximize2 } from 'lucide-react';

interface HomeImageSliderProps {
  setCurrentPage?: (page: PageId) => void;
}

export const FALLBACK_SLIDES: GalleryItem[] = [
  {
    id: 'f1',
    title: 'পবিত্র কাবা শরীফ - তাওয়াফ ও রূহানিয়াত',
    category: 'holysites',
    image: 'https://images.unsplash.com/photo-1591604129939-f1efa4d9f7fa?w=1200&auto=format&fit=crop&q=85',
    description: 'মসজিদুল হারামে কাবা শরীফ প্রদক্ষিণ ও মহান আল্লাহর দরবারে আকুল দোয়া ও প্রার্থনা।'
  },
  {
    id: 'f2',
    title: 'মসজিদে নববী - শান্তির আলয় মদিনা মুনাওয়ারা',
    category: 'holysites',
    image: 'https://images.unsplash.com/photo-1564769625905-50e93615e769?w=1200&auto=format&fit=crop&q=85',
    description: 'রাসুলে পাক (সা.)-এর পবিত্র রওজা মোবারক ও শান্তির সবুজ গম্বুজ প্রাঙ্গণ।'
  },
  {
    id: 'f3',
    title: 'আরাফাতের ময়দান - সমবেত দোয়া ও মোনাজাত',
    category: 'hajj',
    image: 'https://images.unsplash.com/photo-1565552645632-d725f8bfc19a?w=1200&auto=format&fit=crop&q=85',
    description: 'আরাফাতের ময়দানে ও মিনা প্রাঙ্গণে কাফেলার হাজীদের সুশৃঙ্খল কাফেলা দল।'
  },
  {
    id: 'f4',
    title: 'ওমরাহ কাফেলা ও পবিত্র মদিনা জিয়ারত',
    category: 'umrah',
    image: 'https://images.unsplash.com/photo-1580418827493-f2b22c0a76cb?w=1200&auto=format&fit=crop&q=85',
    description: 'মদিনা শরীফের ঐতিহাসিক উহুদ পাহাড়, মসজিদে কুবা ও খন্দক প্রান্তর জিয়ারত।'
  },
  {
    id: 'f5',
    title: 'মসজিদুল হারাম - কাবা চত্বরে রাতের আলোকচ্ছ্বটা',
    category: 'holysites',
    image: 'https://images.unsplash.com/photo-1542838132-92c53300491e?w=1200&auto=format&fit=crop&q=85',
    description: 'রাতের প্রহরে হারামে মক্কার অভূতপূর্ব দৃশ্য ও লাখো ধর্মপ্রাণ মানুষের তাওয়াফ।'
  },
  {
    id: 'f6',
    title: 'মদিনা শরীফ - মসজিদে কুবা প্রাঙ্গণ',
    category: 'holysites',
    image: 'https://images.unsplash.com/photo-1567157577867-05ccb1388e66?w=1200&auto=format&fit=crop&q=85',
    description: 'ইসলামের ইতিহাসের প্রথম মসজিদ - যেখানে দুই রাকাত নামাজ এক ওমরাহর সমতুল্য।'
  },
  {
    id: 'f7',
    title: 'ঐতিহাসিক জাবালে নূর ও হেরা গুহা',
    category: 'holysites',
    image: 'https://images.unsplash.com/photo-1519817650390-64a93db51149?w=1200&auto=format&fit=crop&q=85',
    description: 'যেখানে নাযিল হয়েছিল মহাগ্রন্থ আল-কোরআনের প্রথম বাণী - পবিত্র মক্কা মুকাররমা।'
  },
  {
    id: 'f8',
    title: 'মুত্তাকী কাফেলা - সুশৃঙ্খল হাজী ব্যবস্থাপনা',
    category: 'hajj',
    image: 'https://images.unsplash.com/photo-1548625361-16a9d0d38e21?w=1200&auto=format&fit=crop&q=85',
    description: 'দক্ষ গাইড ও অভিজ্ঞ আলেমদের তত্ত্বাবধানে প্রতিটি পদক্ষেপে পূর্ণ যত্ন ও দিকনির্দেশনা।'
  }
];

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

const AUTO_ROTATE_MS = 4000;

const HERO_ANIM_CLASSES = [
  'mosaic-anim-iris',
  'mosaic-anim-orbit-cw',
  'mosaic-anim-iris-tr',
  'mosaic-anim-orbit-ccw',
  'mosaic-anim-zoom',
  'mosaic-anim-iris-bl',
  'mosaic-anim-arc'
] as const;

const TILE_ANIM_CLASSES = [
  'mosaic-tile-iris',
  'mosaic-tile-swirl-cw',
  'mosaic-tile-swirl-ccw',
  'mosaic-tile-drift'
] as const;

const pickNextHeroAnim = (prevAnim: string): string => {
  const candidates = HERO_ANIM_CLASSES.filter((c) => c !== prevAnim);
  return candidates[Math.floor(Math.random() * candidates.length)] || HERO_ANIM_CLASSES[0];
};

const buildTileMotionPlan = () => {
  const order = [0, 1, 2, 3];
  for (let i = order.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  const anims = [...TILE_ANIM_CLASSES];
  for (let i = anims.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [anims[i], anims[j]] = [anims[j], anims[i]];
  }
  return Array.from({ length: 4 }, (_, slot) => ({
    animClass: anims[slot],
    delayMs: order[slot] * 95
  }));
};

export const HomeImageSlider: React.FC<HomeImageSliderProps> = ({ setCurrentPage }) => {
  const { galleryItems, showToast } = useAdmin();

  const slides: GalleryItem[] = useMemo(() => {
    const seenImages = new Set<string>();
    const approvedItems = galleryItems.filter((item) => {
      if (item.isApproved === false || !(item.image || '').trim()) return false;
      const imageIdentity = getImageIdentity(item.image);
      if (seenImages.has(imageIdentity)) return false;
      seenImages.add(imageIdentity);
      return true;
    });
    return approvedItems.length > 0 ? approvedItems : FALLBACK_SLIDES;
  }, [galleryItems]);

  const [currentIndex, setCurrentIndex] = useState(0);
  const [prevIndex, setPrevIndex] = useState<number | null>(null);
  const [transitionId, setTransitionId] = useState(0);
  const [heroAnimClass, setHeroAnimClass] = useState<string>(HERO_ANIM_CLASSES[0]);
  const [tileMotionPlan, setTileMotionPlan] = useState(() => buildTileMotionPlan());
  const [isPaused, setIsPaused] = useState(false);

  const transitionTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const touchStartXRef = useRef<number | null>(null);
  const currentIndexRef = useRef(0);
  const totalRef = useRef(slides.length);
  const heroAnimRef = useRef<string>(HERO_ANIM_CLASSES[0]);

  currentIndexRef.current = currentIndex;
  totalRef.current = slides.length;
  heroAnimRef.current = heroAnimClass;

  useEffect(() => {
    slides.forEach((s) => {
      const img = new Image();
      img.src = s.image;
    });
  }, [slides]);

  useEffect(() => {
    if (currentIndex >= slides.length) {
      setCurrentIndex(0);
      setPrevIndex(null);
    }
  }, [slides.length, currentIndex]);

  useEffect(() => {
    return () => {
      if (transitionTimerRef.current) clearTimeout(transitionTimerRef.current);
    };
  }, []);

  const total = slides.length;

  const goToIndex = useCallback((targetIdx: number) => {
    const count = totalRef.current;
    const curr = currentIndexRef.current;
    if (count <= 1) return;
    const normalized = ((targetIdx % count) + count) % count;
    if (normalized === curr) return;

    const nextHeroAnim = pickNextHeroAnim(heroAnimRef.current);
    currentIndexRef.current = normalized;
    heroAnimRef.current = nextHeroAnim;

    setPrevIndex(curr);
    setCurrentIndex(normalized);
    setHeroAnimClass(nextHeroAnim);
    setTileMotionPlan(buildTileMotionPlan());
    setTransitionId((id) => id + 1);

    if (transitionTimerRef.current) clearTimeout(transitionTimerRef.current);
    transitionTimerRef.current = setTimeout(() => {
      setPrevIndex(null);
    }, 1150);
  }, []);

  const handleNext = useCallback(() => {
    goToIndex(currentIndexRef.current + 1);
  }, [goToIndex]);

  const handlePrev = useCallback(() => {
    goToIndex(currentIndexRef.current - 1);
  }, [goToIndex]);

  useEffect(() => {
    if (isPaused || total <= 1) return;
    const timer = window.setInterval(() => {
      if (document.hidden) return;
      goToIndex(currentIndexRef.current + 1);
    }, AUTO_ROTATE_MS);
    return () => window.clearInterval(timer);
  }, [isPaused, total, goToIndex]);

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowRight') {
      e.preventDefault();
      handleNext();
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      handlePrev();
    }
  };

  const handleTouchStart = (e: React.TouchEvent) => {
    touchStartXRef.current = e.touches[0]?.clientX ?? null;
    setIsPaused(true);
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    const startX = touchStartXRef.current;
    const endX = e.changedTouches[0]?.clientX ?? null;
    touchStartXRef.current = null;
    setIsPaused(false);
    if (startX === null || endX === null) return;
    const diff = startX - endX;
    if (Math.abs(diff) > 36) {
      if (diff > 0) handleNext();
      else handlePrev();
    }
  };

  const handleOpenGallery = () => {
    if (setCurrentPage) {
      setCurrentPage('gallery');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const activeSlide = slides[currentIndex] || FALLBACK_SLIDES[0];
  const outgoingSlide = prevIndex !== null ? slides[prevIndex] : null;

  // 4 distinct side preview photos arranged in a crisp 2x2 grid next to the big rounded feature photo
  const sideTiles = useMemo(() => {
    if (total <= 1) return [];
    const tileCount = Math.min(4, total - 1);
    return Array.from({ length: tileCount }, (_, i) => {
      const idx = (currentIndex + i + 1) % total;
      const prevIdxForSlot = prevIndex !== null ? (prevIndex + i + 1) % total : null;
      return {
        slot: i,
        slideIdx: idx,
        slide: slides[idx],
        prevSlide: prevIdxForSlot !== null ? slides[prevIdxForSlot] : null
      };
    });
  }, [slides, total, currentIndex, prevIndex]);

  const dotIndices = useMemo(() => {
    if (total <= 9) return Array.from({ length: total }, (_, i) => i);
    const windowSize = 9;
    let start = currentIndex - Math.floor(windowSize / 2);
    start = Math.max(0, Math.min(total - windowSize, start));
    return Array.from({ length: windowSize }, (_, i) => start + i);
  }, [total, currentIndex]);

  const kenBurnsClass = transitionId % 2 === 0 ? 'mosaic-ken-burns-a' : 'mosaic-ken-burns-b';

  return (
    <div
      tabIndex={0}
      onKeyDown={handleKeyDown}
      onTouchStart={handleTouchStart}
      onTouchEnd={handleTouchEnd}
      className="relative z-10 w-full max-w-[1440px] mx-auto px-1 sm:px-2 outline-none focus-visible:ring-2 focus-visible:ring-[#C9A24B] rounded-3xl"
      aria-label="মুত্তাকী গ্যালারি লাইভ ভিউ"
    >
      {/* 1 Big Softly Rounded Featured Photo + 2x2 Grid of 4 Smaller Live Photos */}
      <div
        className="grid grid-cols-1 lg:grid-cols-12 gap-3 sm:gap-4 items-stretch lg:h-[440px] xl:h-[500px] 2xl:h-[540px]"
        onMouseEnter={() => setIsPaused(true)}
        onMouseLeave={() => setIsPaused(false)}
      >
        {/* Left: Large Featured Image with softly rounded corners & golden orbital ring sweep */}
        <div
          className={`${
            sideTiles.length > 0 ? 'lg:col-span-7 xl:col-span-7' : 'lg:col-span-12'
          } relative p-[3px] rounded-[27px] sm:rounded-[33px] overflow-hidden shadow-[0_18px_42px_rgba(7,33,25,0.22)] bg-[#C9A24B]/45`}
        >
          {/* Rotating golden halo sweep on every slide change (circle-view signature effect) */}
          <div
            key={`hero-halo-${transitionId}`}
            aria-hidden="true"
            className="pointer-events-none absolute -inset-[45%] mosaic-golden-ring-sweep"
          />

          <button
            type="button"
            onClick={handleOpenGallery}
            title="সম্পূর্ণ গ্যালারি দেখতে ক্লিক করুন"
            className="relative block w-full h-[250px] sm:h-[340px] lg:h-full rounded-[24px] sm:rounded-[30px] overflow-hidden bg-[#0B3D2E]/15 group cursor-pointer text-left focus:outline-none focus-visible:ring-4 focus-visible:ring-[#C9A24B]/60"
          >
            {/* Base persistent layer guarantees zero blank flash */}
            <img
              src={outgoingSlide?.image || activeSlide.image}
              alt={activeSlide.title}
              referrerPolicy="no-referrer"
              className="pointer-events-none absolute inset-0 w-full h-full object-cover"
              loading="eager"
              decoding="async"
            />

            {/* Incoming active hero image with random circular/orbital transition */}
            <div
              key={`mosaic-in-${transitionId}-${activeSlide.id}`}
              className={`absolute inset-0 ${transitionId > 0 ? heroAnimClass : ''}`}
            >
              <img
                src={activeSlide.image}
                alt={activeSlide.title}
                referrerPolicy="no-referrer"
                className={`absolute inset-0 w-full h-full object-cover transition-transform duration-700 ease-out group-hover:scale-[1.04] ${
                  isPaused ? '' : kenBurnsClass
                }`}
                loading="eager"
                decoding="async"
              />
            </div>

            {/* Subtle bottom gradient for clean readable caption */}
            <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/75 via-black/30 to-transparent px-4 sm:px-6 pt-14 pb-4 sm:pb-5 flex items-end justify-between gap-3">
              <div
                key={`mosaic-caption-${transitionId}-${activeSlide.id}`}
                className={`min-w-0 ${transitionId > 0 ? 'mosaic-caption-enter' : ''}`}
              >
                <h4 className="text-white font-black text-sm sm:text-lg leading-snug drop-shadow-sm line-clamp-1">
                  {activeSlide.title}
                </h4>
                {activeSlide.description && (
                  <p className="hidden sm:block text-white/85 text-xs mt-0.5 line-clamp-1">
                    {activeSlide.description}
                  </p>
                )}
              </div>
              <span className="shrink-0 px-2.5 py-1 rounded-full bg-white/20 backdrop-blur-md border border-white/30 text-white text-[10px] sm:text-[11px] font-bold tabular-nums">
                {currentIndex + 1} / {total}
              </span>
            </div>
          </button>
        </div>

        {/* Right: 2x2 Grid of 4 Smaller Gallery Live Photos with staggered random orbital animations */}
        {sideTiles.length > 0 && (
          <div className="lg:col-span-5 xl:col-span-5 grid grid-cols-2 grid-rows-2 gap-3 sm:gap-4 h-[230px] sm:h-[300px] lg:h-full">
            {sideTiles.map(({ slot, slideIdx, slide, prevSlide }) => {
              const motion = tileMotionPlan[slot] || {
                animClass: TILE_ANIM_CLASSES[slot % TILE_ANIM_CLASSES.length],
                delayMs: slot * 95
              };
              return (
                <button
                  key={`side-tile-slot-${slot}`}
                  type="button"
                  onClick={() => goToIndex(slideIdx)}
                  title={`${slide.title} — বড় করে দেখুন`}
                  aria-label={slide.title}
                  className="relative w-full h-full rounded-[16px] sm:rounded-[20px] overflow-hidden border border-white/80 bg-[#0B3D2E]/10 shadow-[0_10px_26px_rgba(7,33,25,0.14)] group/tile cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#C9A24B]"
                >
                  {/* Persistent base layer so each tile cross-transitions without flashing */}
                  <img
                    src={prevSlide?.image || slide.image}
                    alt={slide.title}
                    referrerPolicy="no-referrer"
                    className="pointer-events-none absolute inset-0 w-full h-full object-cover"
                    loading="eager"
                    decoding="async"
                  />

                  {/* Incoming tile layer with staggered random iris/swirl/drift animation */}
                  <img
                    key={`side-img-${slot}-${transitionId}-${slide.id}`}
                    src={slide.image}
                    alt={slide.title}
                    referrerPolicy="no-referrer"
                    style={transitionId > 0 ? { animationDelay: `${motion.delayMs}ms` } : undefined}
                    className={`absolute inset-0 w-full h-full object-cover transition-transform duration-500 ease-out group-hover/tile:scale-105 ${
                      transitionId > 0 ? motion.animClass : ''
                    }`}
                    loading="eager"
                    decoding="async"
                  />

                  <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/70 via-black/20 to-transparent px-2.5 py-2 opacity-0 group-hover/tile:opacity-100 transition-opacity duration-200">
                    <p className="text-white text-[10px] sm:text-[11px] font-bold line-clamp-1">
                      {slide.title}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Compact Navigation Bar: <  • • • •  >  + Share + Full Gallery */}
      <div className="mt-3 flex flex-wrap items-center justify-center gap-3 sm:gap-4">
        {total > 1 && (
          <div className="flex items-center gap-2.5 sm:gap-3.5">
            <button
              type="button"
              onClick={handlePrev}
              aria-label="পূর্ববর্তী ছবি"
              className="flex h-9 w-9 items-center justify-center rounded-full border border-[#0B3D2E]/20 bg-white/90 text-[#0B3D2E] shadow-sm transition-all hover:bg-[#0B3D2E] hover:text-[#DCB473] active:scale-95 cursor-pointer"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>

            <div className="flex items-center gap-1.5 px-3 py-2 rounded-full bg-white/90 border border-[#C9A24B]/35 shadow-xs">
              {dotIndices.map((dotIdx) => {
                const active = dotIdx === currentIndex;
                return (
                  <button
                    key={dotIdx}
                    type="button"
                    onClick={() => goToIndex(dotIdx)}
                    aria-label={`ছবি ${dotIdx + 1} দেখুন`}
                    className={`h-2 rounded-full transition-all duration-300 cursor-pointer ${
                      active
                        ? 'w-6 bg-[#C9A24B] shadow-[0_0_8px_rgba(201,162,75,0.7)]'
                        : 'w-2 bg-stone-300 hover:bg-stone-400'
                    }`}
                  />
                );
              })}
            </div>

            <button
              type="button"
              onClick={handleNext}
              aria-label="পরবর্তী ছবি"
              className="flex h-9 w-9 items-center justify-center rounded-full border border-[#0B3D2E]/20 bg-white/90 text-[#0B3D2E] shadow-sm transition-all hover:bg-[#0B3D2E] hover:text-[#DCB473] active:scale-95 cursor-pointer"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        )}

        <div className="flex items-center gap-2" onClick={(e) => e.stopPropagation()}>
          <SocialShareButtons
            compact
            content={{
              title: activeSlide.title,
              text: activeSlide.description,
              url: getSharePageUrl('home-gallery'),
              imageUrl: activeSlide.image
            }}
            onMessage={showToast}
          />

          {setCurrentPage && (
            <button
              type="button"
              onClick={handleOpenGallery}
              className="flex h-9 w-9 items-center justify-center rounded-full border border-[#0B3D2E]/20 bg-white/90 text-[#0B3D2E] shadow-xs transition-colors hover:bg-[#C9A24B] hover:text-[#072119] hover:border-[#C9A24B] cursor-pointer"
              title="সম্পূর্ণ গ্যালারি দেখুন"
              aria-label="সম্পূর্ণ গ্যালারি দেখুন"
            >
              <Maximize2 className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
