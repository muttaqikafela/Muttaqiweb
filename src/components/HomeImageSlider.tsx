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

// Truly screen-responsive circular geometry: fits circle + thumbnails + caption + controls inside one viewport
const getOrbitMetrics = (
  containerWidth: number,
  viewportHeight: number,
  viewportWidth: number,
  itemCount: number
) => {
  const isMobile = viewportWidth < 640;
  const isTablet = viewportWidth >= 640 && viewportWidth < 1024;

  // Reserve room for fixed navbar (78px) + section padding + slide title + control bar
  const reservedHeight = isMobile ? 165 : isTablet ? 190 : 210;
  const availableHeight = Math.max(250, viewportHeight - reservedHeight);
  const availableWidth = Math.max(250, containerWidth - (isMobile ? 12 : 48));
  const maxStageCap = isMobile ? 390 : isTablet ? 520 : 580;

  const stage = Math.round(Math.max(260, Math.min(availableWidth, availableHeight, maxStageCap)));

  const thumbRatio = itemCount > 8 ? 0.105 : 0.118;
  const thumb = Math.round(Math.max(30, Math.min(62, stage * thumbRatio)));
  const activeExtra = Math.round(Math.max(5, Math.min(10, thumb * 0.16)));
  const maxThumbHalf = (thumb + activeExtra) / 2;
  const edgePad = isMobile ? 4 : 6;
  const radius = Math.floor(stage / 2 - maxThumbHalf - edgePad);
  const thumbGap = isMobile ? 7 : 11;
  const center = Math.max(140, Math.floor((radius - maxThumbHalf - thumbGap) * 2));

  return { stage, center, radius, thumb, activeExtra };
};

const MAX_ORBIT_THUMBS = 10;
const AUTO_ROTATE_MS = 3200;

interface MiniOrbitCircleProps {
  slides: GalleryItem[];
  centerIndex: number;
  stageSize: number;
  orbitSteps: number;
  directionFactor?: 1 | -1;
  showCaption?: boolean;
  onSelectSlide: (slideIdx: number) => void;
  onHoverChange: (hovering: boolean) => void;
}

const MiniOrbitCircle: React.FC<MiniOrbitCircleProps> = ({
  slides,
  centerIndex,
  stageSize,
  orbitSteps,
  directionFactor = 1,
  showCaption = false,
  onSelectSlide,
  onHoverChange
}) => {
  const total = slides.length;
  if (total === 0) return null;

  const safeCenter = ((centerIndex % total) + total) % total;
  const activeSlide = slides[safeCenter];
  const thumbCount = Math.min(total, stageSize >= 175 ? 6 : 5);
  const stepDeg = 360 / thumbCount;

  const thumb = Math.round(Math.max(20, Math.min(34, stageSize * 0.145)));
  const edgePad = 3;
  const radius = Math.floor(stageSize / 2 - thumb / 2 - edgePad);
  const thumbGap = Math.max(5, Math.round(stageSize * 0.032));
  const center = Math.max(66, Math.floor((radius - thumb / 2 - thumbGap) * 2));
  const rotationDeg = orbitSteps * stepDeg * directionFactor * -1;

  const miniSlots = Array.from({ length: thumbCount }, (_, slotIdx) => {
    const slideIdx = ((safeCenter + slotIdx) % total + total) % total;
    return {
      slotIdx,
      slideIdx,
      slide: slides[slideIdx],
      angle: slotIdx * stepDeg
    };
  });

  return (
    <div className="flex flex-col items-center select-none">
      <div
        className="relative"
        style={{ width: stageSize, height: stageSize }}
        onMouseEnter={() => onHoverChange(true)}
        onMouseLeave={() => onHoverChange(false)}
      >
        {/* Outer golden orbital guide ring */}
        <div
          className="pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full border border-[#C9A24B]/45"
          style={{ width: radius * 2, height: radius * 2 }}
        />

        {/* Subtle inner emerald ring */}
        <div
          className="pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full border border-[#0B3D2E]/12"
          style={{
            width: center + (radius * 2 - center) * 0.48,
            height: center + (radius * 2 - center) * 0.48
          }}
        />

        {/* Rotating upright mini thumbnails */}
        <div
          className="absolute inset-0 z-20 pointer-events-none will-change-transform"
          style={{
            transform: `rotate(${rotationDeg}deg)`,
            transition: 'transform 900ms cubic-bezier(0.22, 1, 0.36, 1)'
          }}
        >
          {miniSlots.map((slot) => {
            const counterRotation = -slot.angle - rotationDeg;
            const isHighlighted = slot.slotIdx === 0;
            return (
              <button
                key={`mini-slot-${slot.slotIdx}`}
                type="button"
                onClick={() => onSelectSlide(slot.slideIdx)}
                title={slot.slide.title}
                aria-label={slot.slide.title}
                className="pointer-events-auto absolute left-1/2 top-1/2 rounded-full focus:outline-none focus-visible:ring-2 focus-visible:ring-[#C9A24B] cursor-pointer will-change-transform"
                style={{
                  width: thumb,
                  height: thumb,
                  marginLeft: -thumb / 2,
                  marginTop: -thumb / 2,
                  transform: `rotate(${slot.angle}deg) translateY(-${radius}px) rotate(${counterRotation}deg)`,
                  transition: 'transform 900ms cubic-bezier(0.22, 1, 0.36, 1)'
                }}
              >
                <span
                  className={`block w-full h-full rounded-full overflow-hidden bg-stone-200 transition-transform duration-300 hover:scale-110 ${
                    isHighlighted
                      ? 'ring-2 ring-[#C9A24B] shadow-[0_0_12px_rgba(201,162,75,0.65)]'
                      : 'ring-1.5 ring-white shadow-[0_3px_10px_rgba(11,61,46,0.2)]'
                  }`}
                >
                  <img
                    src={slot.slide.image}
                    alt={slot.slide.title}
                    className="w-full h-full object-cover"
                    loading="eager"
                    decoding="async"
                  />
                </span>
              </button>
            );
          })}
        </div>

        {/* Central mini circular photo viewport */}
        <div
          className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 z-10 rounded-full flex items-center justify-center"
          style={{ width: center + 10, height: center + 10 }}
        >
          <div
            className="pointer-events-none absolute inset-0 rounded-full orbit-idle-halo"
            style={{
              background:
                'conic-gradient(from 0deg, rgba(201,162,75,0.16), rgba(220,180,115,0.78), rgba(11,61,46,0.28), rgba(201,162,75,0.16))',
              padding: '2px',
              WebkitMask: 'linear-gradient(#000 0 0) content-box, linear-gradient(#000 0 0)',
              WebkitMaskComposite: 'xor',
              maskComposite: 'exclude'
            }}
          />
          <button
            type="button"
            onClick={() => onSelectSlide(safeCenter)}
            title={`${activeSlide.title} — বড় করে দেখুন`}
            aria-label={activeSlide.title}
            className="relative rounded-full overflow-hidden border-[3px] border-[#C9A24B]/90 bg-[#0B3D2E]/10 shadow-[0_12px_28px_rgba(11,61,46,0.22),0_0_18px_rgba(201,162,75,0.18)] cursor-pointer group/mini focus:outline-none focus-visible:ring-2 focus-visible:ring-[#C9A24B]"
            style={{ width: center, height: center }}
          >
            <img
              key={`mini-center-${activeSlide.id}`}
              src={activeSlide.image}
              alt={activeSlide.title}
              className="w-full h-full object-cover transition-transform duration-700 group-hover/mini:scale-110"
              loading="eager"
              decoding="async"
            />
            <div
              className="pointer-events-none absolute inset-0 rounded-full"
              style={{
                boxShadow:
                  'inset 0 2px 10px rgba(255,255,255,0.26), inset 0 -10px 18px rgba(7,33,25,0.26)'
              }}
            />
          </button>
        </div>
      </div>

      {showCaption && (
        <span
          className="mt-1.5 px-2.5 py-0.5 rounded-full bg-white/88 backdrop-blur-xs border border-[#C9A24B]/30 shadow-xs text-[10px] font-bold text-[#0B3D2E] truncate text-center"
          style={{ maxWidth: Math.max(110, stageSize - 10) }}
        >
          {activeSlide.title}
        </span>
      )}
    </div>
  );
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
  const [direction, setDirection] = useState<'next' | 'prev'>('next');
  const [transitionId, setTransitionId] = useState(0);
  const [orbitSteps, setOrbitSteps] = useState(0);
  const [isHoveringInteractive, setIsHoveringInteractive] = useState(false);
  const [viewport, setViewport] = useState<{ width: number; height: number; containerWidth: number }>(() =>
    typeof window !== 'undefined'
      ? {
          width: window.innerWidth,
          height: window.innerHeight,
          containerWidth: window.innerWidth
        }
      : { width: 1280, height: 760, containerWidth: 1280 }
  );

  const rootRef = useRef<HTMLDivElement | null>(null);
  const transitionTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const touchStartXRef = useRef<number | null>(null);
  const currentIndexRef = useRef(0);
  const totalRef = useRef(slides.length);

  currentIndexRef.current = currentIndex;
  totalRef.current = slides.length;

  useEffect(() => {
    const measure = () => {
      const vw = window.innerWidth;
      const vh = window.visualViewport?.height || window.innerHeight;
      const cw = rootRef.current?.clientWidth || vw;
      setViewport({ width: vw, height: vh, containerWidth: cw });
    };
    measure();
    window.addEventListener('resize', measure);
    window.addEventListener('orientationchange', measure);
    window.visualViewport?.addEventListener('resize', measure);

    let ro: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined' && rootRef.current) {
      ro = new ResizeObserver(measure);
      ro.observe(rootRef.current);
    }
    return () => {
      window.removeEventListener('resize', measure);
      window.removeEventListener('orientationchange', measure);
      window.visualViewport?.removeEventListener('resize', measure);
      ro?.disconnect();
    };
  }, []);

  // Preload all gallery slide images so center transitions are always instant & never blank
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
      setOrbitSteps(0);
    }
  }, [slides.length, currentIndex]);

  useEffect(() => {
    return () => {
      if (transitionTimerRef.current) clearTimeout(transitionTimerRef.current);
    };
  }, []);

  const total = slides.length;
  const orbitCount = Math.min(total, MAX_ORBIT_THUMBS);
  const stepDeg = orbitCount > 0 ? 360 / orbitCount : 0;

  const goToIndex = useCallback(
    (targetIdx: number, explicitDir?: 'next' | 'prev') => {
      const count = totalRef.current;
      const curr = currentIndexRef.current;
      if (count <= 1) return;
      const normalized = ((targetIdx % count) + count) % count;
      if (normalized === curr) return;

      const forwardDist = (normalized - curr + count) % count;
      const backwardDist = (curr - normalized + count) % count;
      const delta = explicitDir
        ? explicitDir === 'next'
          ? forwardDist || 1
          : -(backwardDist || 1)
        : forwardDist <= backwardDist
        ? forwardDist
        : -backwardDist;

      const nextDir: 'next' | 'prev' = explicitDir || (delta >= 0 ? 'next' : 'prev');

      currentIndexRef.current = normalized;
      setPrevIndex(curr);
      setCurrentIndex(normalized);
      setDirection(nextDir);
      setTransitionId((id) => id + 1);
      setOrbitSteps((steps) => steps + delta);

      if (transitionTimerRef.current) clearTimeout(transitionTimerRef.current);
      transitionTimerRef.current = setTimeout(() => {
        setPrevIndex(null);
      }, 900);
    },
    []
  );

  const handleNext = useCallback(() => {
    goToIndex(currentIndexRef.current + 1, 'next');
  }, [goToIndex]);

  const handlePrev = useCallback(() => {
    goToIndex(currentIndexRef.current - 1, 'prev');
  }, [goToIndex]);

  // Continuous, reliable auto-rotation (never resets timer on slide changes, never pauses on empty background hover)
  useEffect(() => {
    if (isHoveringInteractive || total <= 1) return;
    const timer = window.setInterval(() => {
      if (document.hidden) return;
      goToIndex(currentIndexRef.current + 1, 'next');
    }, AUTO_ROTATE_MS);
    return () => {
      window.clearInterval(timer);
    };
  }, [isHoveringInteractive, total, goToIndex]);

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
    setIsHoveringInteractive(true);
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    const startX = touchStartXRef.current;
    const endX = e.changedTouches[0]?.clientX ?? null;
    touchStartXRef.current = null;
    setIsHoveringInteractive(false);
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

  const metrics = getOrbitMetrics(viewport.containerWidth, viewport.height, viewport.width, orbitCount);
  const activeSlide = slides[currentIndex] || FALLBACK_SLIDES[0];
  const outgoingSlide = prevIndex !== null ? slides[prevIndex] : null;

  // Side mini orbital gallery circles fill the empty white spaces on both sides of the main circle
  const sideSpace = Math.max(0, (viewport.containerWidth - metrics.stage) / 2);
  const showPrimarySides = total > 1 && viewport.width >= 768 && sideSpace >= 152;
  const primaryMiniStage = showPrimarySides
    ? Math.round(Math.max(138, Math.min(232, sideSpace - 24, metrics.stage * 0.45)))
    : 0;
  const showSecondarySides = showPrimarySides && total > 3 && sideSpace >= 305;
  const secondaryMiniStage = showSecondarySides
    ? Math.round(Math.max(108, Math.min(144, sideSpace - primaryMiniStage - 36)))
    : 0;

  const leftPrimaryIdx = (currentIndex + Math.max(1, Math.floor(total / 4))) % total;
  const rightPrimaryIdx = (currentIndex + Math.max(2, Math.floor((total * 3) / 4))) % total;
  const leftSecondaryIdx = (currentIndex + Math.max(2, Math.floor(total / 2) - 1)) % total;
  const rightSecondaryIdx = (currentIndex + Math.max(3, Math.floor(total / 2) + 1)) % total;

  const ringSlots = useMemo(() => {
    if (total <= MAX_ORBIT_THUMBS) {
      return slides.map((slide, slideIdx) => ({
        slotKey: slide.id,
        slide,
        slideIdx,
        slotAngle: slideIdx * stepDeg
      }));
    }
    const half = Math.floor(orbitCount / 2);
    return Array.from({ length: orbitCount }, (_, s) => {
      const offset = s - half;
      const slideIdx = ((currentIndex + offset) % total + total) % total;
      const slotPosition = ((currentIndex + offset) % orbitCount + orbitCount) % orbitCount;
      return {
        slotKey: `slot-${slotPosition}`,
        slide: slides[slideIdx],
        slideIdx,
        slotAngle: slotPosition * stepDeg
      };
    });
  }, [slides, total, orbitCount, currentIndex, stepDeg]);

  const ringRotationDeg = -orbitSteps * stepDeg;

  const dotIndices = useMemo(() => {
    if (total <= 9) return Array.from({ length: total }, (_, i) => i);
    const windowSize = 9;
    let start = currentIndex - Math.floor(windowSize / 2);
    start = Math.max(0, Math.min(total - windowSize, start));
    return Array.from({ length: windowSize }, (_, i) => start + i);
  }, [total, currentIndex]);

  return (
    <div
      ref={rootRef}
      tabIndex={0}
      onKeyDown={handleKeyDown}
      onTouchStart={handleTouchStart}
      onTouchEnd={handleTouchEnd}
      className="relative z-10 w-full flex flex-col items-center justify-center outline-none focus-visible:ring-2 focus-visible:ring-[#C9A24B] rounded-3xl"
      aria-label="মুত্তাকী গ্যালারি অরবিটাল স্লাইডার"
    >
      {/* Full-width stage wrapper placing smaller orbital gallery circles in both empty side spaces */}
      <div
        className="relative w-full flex items-center justify-center"
        style={{ minHeight: metrics.stage }}
      >
        {/* Left side smaller orbital circle views */}
        {showPrimarySides && (
          <div
            className="hidden md:block absolute left-0 top-0 bottom-0 z-10 pointer-events-none"
            style={{ width: sideSpace }}
            aria-label="বাম পাশের ছোট গ্যালারি সার্কেল"
          >
            {showSecondarySides && (
              <div
                className="absolute pointer-events-auto"
                style={{
                  left: Math.max(6, Math.round((sideSpace - primaryMiniStage - secondaryMiniStage) * 0.28)),
                  top: Math.max(8, Math.round(metrics.stage * 0.05))
                }}
              >
                <MiniOrbitCircle
                  slides={slides}
                  centerIndex={leftSecondaryIdx}
                  stageSize={secondaryMiniStage}
                  orbitSteps={orbitSteps}
                  directionFactor={-1}
                  onSelectSlide={(idx) => goToIndex(idx)}
                  onHoverChange={setIsHoveringInteractive}
                />
              </div>
            )}
            <div
              className="absolute pointer-events-auto"
              style={{
                right: showSecondarySides ? 16 : Math.max(8, Math.round((sideSpace - primaryMiniStage) / 2)),
                top: showSecondarySides ? '58%' : '50%',
                transform: 'translateY(-50%)'
              }}
            >
              <MiniOrbitCircle
                slides={slides}
                centerIndex={leftPrimaryIdx}
                stageSize={primaryMiniStage}
                orbitSteps={orbitSteps}
                directionFactor={-1}
                showCaption={primaryMiniStage >= 165}
                onSelectSlide={(idx) => goToIndex(idx)}
                onHoverChange={setIsHoveringInteractive}
              />
            </div>
          </div>
        )}

        {/* Right side smaller orbital circle views */}
        {showPrimarySides && (
          <div
            className="hidden md:block absolute right-0 top-0 bottom-0 z-10 pointer-events-none"
            style={{ width: sideSpace }}
            aria-label="ডান পাশের ছোট গ্যালারি সার্কেল"
          >
            <div
              className="absolute pointer-events-auto"
              style={{
                left: showSecondarySides ? 16 : Math.max(8, Math.round((sideSpace - primaryMiniStage) / 2)),
                top: showSecondarySides ? '58%' : '50%',
                transform: 'translateY(-50%)'
              }}
            >
              <MiniOrbitCircle
                slides={slides}
                centerIndex={rightPrimaryIdx}
                stageSize={primaryMiniStage}
                orbitSteps={orbitSteps}
                directionFactor={1}
                showCaption={primaryMiniStage >= 165}
                onSelectSlide={(idx) => goToIndex(idx)}
                onHoverChange={setIsHoveringInteractive}
              />
            </div>
            {showSecondarySides && (
              <div
                className="absolute pointer-events-auto"
                style={{
                  right: Math.max(6, Math.round((sideSpace - primaryMiniStage - secondaryMiniStage) * 0.28)),
                  top: Math.max(8, Math.round(metrics.stage * 0.05))
                }}
              >
                <MiniOrbitCircle
                  slides={slides}
                  centerIndex={rightSecondaryIdx}
                  stageSize={secondaryMiniStage}
                  orbitSteps={orbitSteps}
                  directionFactor={1}
                  onSelectSlide={(idx) => goToIndex(idx)}
                  onHoverChange={setIsHoveringInteractive}
                />
              </div>
            )}
          </div>
        )}

        {/* Responsive Orbital Circular Stage (Main Hero Circle) */}
        <div
          className="relative z-20 select-none mx-auto max-w-full"
          style={{
            width: metrics.stage,
            height: metrics.stage
          }}
        >
        {/* Outer orbital guide track ring */}
        <div
          className="pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full border border-[#C9A24B]/50"
          style={{
            width: metrics.radius * 2,
            height: metrics.radius * 2
          }}
        />

        {/* Secondary concentric subtle ring */}
        <div
          className="pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full border border-[#0B3D2E]/15"
          style={{
            width: metrics.center + (metrics.radius * 2 - metrics.center) * 0.44,
            height: metrics.center + (metrics.radius * 2 - metrics.center) * 0.44
          }}
        />

        {/* Rotating Orbit Track with Upright Circular Thumbnails */}
        <div
          className="absolute inset-0 z-20 pointer-events-none will-change-transform"
          style={{
            transform: `rotate(${ringRotationDeg}deg)`,
            transition: 'transform 880ms cubic-bezier(0.22, 1, 0.36, 1)'
          }}
        >
          {ringSlots.map((slot) => {
            const isActive = slot.slideIdx === currentIndex;
            const thumbSize = isActive ? metrics.thumb + metrics.activeExtra : metrics.thumb;
            const counterRotation = -slot.slotAngle - ringRotationDeg;

            return (
              <button
                key={slot.slotKey}
                type="button"
                onClick={() => goToIndex(slot.slideIdx)}
                onMouseEnter={() => setIsHoveringInteractive(true)}
                onMouseLeave={() => setIsHoveringInteractive(false)}
                aria-label={slot.slide.title}
                title={slot.slide.title}
                className="pointer-events-auto absolute left-1/2 top-1/2 rounded-full focus:outline-none focus-visible:ring-2 focus-visible:ring-[#C9A24B] cursor-pointer will-change-transform"
                style={{
                  width: thumbSize,
                  height: thumbSize,
                  marginLeft: -thumbSize / 2,
                  marginTop: -thumbSize / 2,
                  transform: `rotate(${slot.slotAngle}deg) translateY(-${metrics.radius}px) rotate(${counterRotation}deg)`,
                  transition:
                    'transform 820ms cubic-bezier(0.22, 1, 0.36, 1), width 420ms ease, height 420ms ease, margin 420ms ease'
                }}
              >
                <span
                  className={`block w-full h-full rounded-full overflow-hidden transition-all duration-500 bg-stone-200 ${
                    isActive
                      ? 'ring-3 ring-[#C9A24B] shadow-[0_0_24px_rgba(201,162,75,0.85),0_10px_22px_rgba(11,61,46,0.3)] scale-100 opacity-100'
                      : 'ring-2 ring-white hover:ring-[#C9A24B] shadow-[0_6px_16px_rgba(11,61,46,0.22)] opacity-90 hover:opacity-100 scale-95 hover:scale-105'
                  }`}
                >
                  <img
                    src={slot.slide.image}
                    alt={slot.slide.title}
                    className="w-full h-full object-cover"
                    loading="eager"
                    decoding="async"
                  />
                </span>
              </button>
            );
          })}
        </div>

        {/* Central Giant Circular Photo Viewport */}
        <div
          className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 z-10 rounded-full flex items-center justify-center"
          style={{
            width: metrics.center + 20,
            height: metrics.center + 20
          }}
        >
          {/* Ambient golden conic halo */}
          <div
            className="pointer-events-none absolute inset-0 rounded-full orbit-idle-halo"
            style={{
              background:
                'conic-gradient(from 0deg, rgba(201,162,75,0.18), rgba(220,180,115,0.9), rgba(11,61,46,0.38), rgba(201,162,75,0.18))',
              padding: '3px',
              WebkitMask: 'linear-gradient(#000 0 0) content-box, linear-gradient(#000 0 0)',
              WebkitMaskComposite: 'xor',
              maskComposite: 'exclude'
            }}
          />

          {/* Luminous sweep ring triggered on every slide change */}
          <div
            key={`sweep-${transitionId}`}
            className={`pointer-events-none absolute -inset-1 rounded-full ${
              transitionId > 0
                ? direction === 'next'
                  ? 'orbit-bezel-sweep-next'
                  : 'orbit-bezel-sweep-prev'
                : 'opacity-0'
            }`}
            style={{
              background:
                'conic-gradient(from 0deg, transparent 0deg, rgba(220,180,115,1) 55deg, rgba(11,61,46,0.55) 115deg, transparent 175deg, transparent 360deg)',
              padding: '4px',
              WebkitMask: 'linear-gradient(#000 0 0) content-box, linear-gradient(#000 0 0)',
              WebkitMaskComposite: 'xor',
              maskComposite: 'exclude'
            }}
          />

          {/* Circular Main Image Button */}
          <button
            type="button"
            onClick={handleOpenGallery}
            onMouseEnter={() => setIsHoveringInteractive(true)}
            onMouseLeave={() => setIsHoveringInteractive(false)}
            title="সম্পূর্ণ গ্যালারি দেখতে ক্লিক করুন"
            className="relative rounded-full overflow-hidden border-[5px] sm:border-[6px] border-[#C9A24B] bg-[#0B3D2E]/10 shadow-[0_24px_55px_rgba(11,61,46,0.28),0_0_32px_rgba(201,162,75,0.22)] cursor-pointer group/center focus:outline-none focus-visible:ring-4 focus-visible:ring-[#C9A24B]/60"
            style={{
              width: metrics.center,
              height: metrics.center
            }}
          >
            {/* Always-visible base layer guarantees center circle is NEVER blank */}
            <img
              src={outgoingSlide?.image || activeSlide.image}
              alt={activeSlide.title}
              className="pointer-events-none absolute inset-0 w-full h-full object-cover"
              loading="eager"
              decoding="async"
            />

            {/* Outgoing swirling image */}
            {outgoingSlide && (
              <img
                key={`out-${transitionId}-${outgoingSlide.id}`}
                src={outgoingSlide.image}
                alt={outgoingSlide.title}
                className={`pointer-events-none absolute inset-0 w-full h-full object-cover ${
                  direction === 'next' ? 'orbit-slide-out-next' : 'orbit-slide-out-prev'
                }`}
                loading="eager"
                decoding="async"
              />
            )}

            {/* Incoming swirling active image */}
            <img
              key={`in-${transitionId}-${activeSlide.id}`}
              src={activeSlide.image}
              alt={activeSlide.title}
              className={`absolute inset-0 w-full h-full object-cover transition-transform duration-700 group-hover/center:scale-105 ${
                transitionId > 0
                  ? direction === 'next'
                    ? 'orbit-slide-in-next'
                    : 'orbit-slide-in-prev'
                  : ''
              }`}
              loading="eager"
              decoding="async"
            />

            {/* Subtle glass rim highlight */}
            <div
              className="pointer-events-none absolute inset-0 rounded-full"
              style={{
                boxShadow:
                  'inset 0 2px 18px rgba(255,255,255,0.28), inset 0 -18px 34px rgba(7,33,25,0.32)'
              }}
            />
          </button>
        </div>
      </div>
      </div>

      {/* Active Slide Title */}
      <div
        key={`cap-${transitionId}`}
        className="mt-2.5 max-w-xl text-center px-3 min-h-[28px] orbit-caption-in"
      >
        <h4 className="inline-block px-4 py-1 rounded-full bg-white/88 backdrop-blur-xs border border-[#C9A24B]/35 shadow-xs text-sm sm:text-base font-black text-[#0B3D2E] leading-snug line-clamp-1">
          {activeSlide.title}
        </h4>
      </div>

      {/* Compact Navigation Bar: <  • • • •  >  + Share + Full Gallery */}
      <div className="mt-2 flex flex-wrap items-center justify-center gap-3 sm:gap-4">
        {total > 1 && (
          <div className="flex items-center gap-2.5 sm:gap-3.5">
            <button
              type="button"
              onClick={handlePrev}
              aria-label="পূর্ববর্তী ছবি"
              className="flex h-10 w-10 items-center justify-center rounded-full border border-[#0B3D2E]/20 bg-white text-[#0B3D2E] shadow-sm transition-all hover:bg-[#0B3D2E] hover:text-[#DCB473] active:scale-95 cursor-pointer"
            >
              <ChevronLeft className="h-5 w-5" />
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
              className="flex h-10 w-10 items-center justify-center rounded-full border border-[#0B3D2E]/20 bg-white text-[#0B3D2E] shadow-sm transition-all hover:bg-[#0B3D2E] hover:text-[#DCB473] active:scale-95 cursor-pointer"
            >
              <ChevronRight className="h-5 w-5" />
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
              className="flex h-9 w-9 items-center justify-center rounded-full border border-[#0B3D2E]/20 bg-white text-[#0B3D2E] shadow-xs transition-colors hover:bg-[#C9A24B] hover:text-[#072119] hover:border-[#C9A24B] cursor-pointer"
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
