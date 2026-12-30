import React, { useState, useEffect } from 'react';
import { Users, TrendingUp, Calendar, ChevronDown, ChevronUp, Globe, Activity } from 'lucide-react';
import { SupabaseService } from '../services/supabaseService';
import { VisitorTrafficStats } from '../types';

// Convert English numerals to Bengali digits
export const toBengaliNumber = (num: number | string): string => {
  const bengaliDigits = ['০', '১', '২', '৩', '৪', '৫', '৬', '৭', '৮', '৯'];
  const formatted = typeof num === 'number' ? num.toLocaleString('en-US') : String(num);
  return formatted.replace(/[0-9]/g, (digit) => bengaliDigits[parseInt(digit, 10)]);
};

export const VisitorTrafficMonitor: React.FC = () => {
  const [isMinimized, setIsMinimized] = useState<boolean>(false);
  const [stats, setStats] = useState<VisitorTrafficStats>(() => {
    const now = new Date();
    const todayDate = now.toISOString().split('T')[0];
    const monthKey = todayDate.substring(0, 7);
    const day = now.getDay();
    const diff = now.getDate() - day + (day === 0 ? -6 : 1);
    const monday = new Date(now.getTime());
    monday.setDate(diff);
    const weekStart = monday.toISOString().split('T')[0];

    const fallbackStats: VisitorTrafficStats = {
      todayDate,
      todayCount: 0,
      weekStart,
      weekCount: 0,
      monthKey,
      monthCount: 0,
      totalCount: 0,
      lastUpdated: new Date().toISOString()
    };

    try {
      const cached = localStorage.getItem('muttaqi_traffic_stats_cache');
      if (cached) {
        const parsed = JSON.parse(cached);
        if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
          return {
            ...fallbackStats,
            ...parsed,
            todayCount: Number(parsed.todayCount) || 0,
            weekCount: Number(parsed.weekCount) || 0,
            monthCount: Number(parsed.monthCount) || 0,
            totalCount: Number(parsed.totalCount) || 0
          };
        }
      }
    } catch {}

    return fallbackStats;
  });

  useEffect(() => {
    let isMounted = true;

    const recordOrFetch = async () => {
      try {
        let hasSessionHit: string | null = null;
        try {
          hasSessionHit = sessionStorage.getItem('muttaqi_visitor_recorded');
        } catch {}
        let currentStats: VisitorTrafficStats | null = null;

        if (!hasSessionHit) {
          // New visit in this browser session -> record hit
          currentStats = await SupabaseService.recordVisitorTraffic();
          try {
            sessionStorage.setItem('muttaqi_visitor_recorded', 'true');
          } catch {}
        } else {
          // Already counted this session -> fetch latest counts
          currentStats = await SupabaseService.fetchVisitorTraffic();
        }

        if (isMounted && currentStats) {
          setStats(currentStats);
          try {
            localStorage.setItem('muttaqi_traffic_stats_cache', JSON.stringify(currentStats));
          } catch {}
        }
      } catch (err) {
        console.warn('Visitor monitor sync error:', err);
      }
    };

    recordOrFetch();

    // Poll every 5 minutes only while tab is visible to conserve Supabase egress quota
    const interval = setInterval(async () => {
      if (document.visibilityState !== 'visible') return;
      try {
        const latest = await SupabaseService.fetchVisitorTraffic();
        if (isMounted && latest) {
          setStats(latest);
          try {
            localStorage.setItem('muttaqi_traffic_stats_cache', JSON.stringify(latest));
          } catch {}
        }
      } catch {}
    }, 5 * 60 * 1000);

    return () => {
      isMounted = false;
      clearInterval(interval);
    };
  }, []);

  return (
    <div
      className="flex h-full transition-all duration-300 font-sans"
      style={{ fontFamily: 'var(--font-body)' }}
    >
      <div className="bg-[#081713]/95 backdrop-blur-md text-white border border-[#C9A24B]/45 rounded-xl shadow-md shadow-black/30 overflow-hidden transition-all hover:border-[#C9A24B]/80 w-[148px] sm:w-[232px] flex flex-col justify-between">
        {/* Compact Header Bar */}
        <div className="px-2 sm:px-2.5 py-1 bg-black/30 border-b border-[#C9A24B]/20 flex items-center justify-between gap-1.5">
          <div className="flex items-center gap-1 min-w-0">
            <span className="relative flex h-1.5 w-1.5 sm:h-2 sm:w-2 shrink-0">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
              <span className="relative inline-flex rounded-full h-1.5 w-1.5 sm:h-2 sm:w-2 bg-emerald-500"></span>
            </span>
            <span className="text-[9px] sm:text-[10px] font-bold text-[#C9A24B] tracking-wide flex items-center gap-1 whitespace-nowrap truncate">
              <Activity className="w-2.5 h-2.5 sm:w-3 sm:h-3 text-emerald-400 shrink-0" />
              <span>ভিজিটর মনিটর</span>
            </span>
          </div>

          <button
            type="button"
            onClick={() => setIsMinimized(!isMinimized)}
            className="p-0.5 text-stone-300 hover:text-white rounded hover:bg-white/10 transition-colors cursor-pointer shrink-0"
            title={isMinimized ? 'মনিটর বড় করুন' : 'মনিটর ছোট করুন'}
            aria-label="Toggle visitor monitor"
          >
            {isMinimized ? (
              <ChevronDown className="w-3 h-3 text-[#C9A24B]" />
            ) : (
              <ChevronUp className="w-3 h-3 text-[#C9A24B]" />
            )}
          </button>
        </div>

        {/* Minimized Compact Strip */}
        {isMinimized ? (
          <div
            onClick={() => setIsMinimized(false)}
            className="px-2 sm:px-2.5 py-1.5 flex flex-wrap items-center justify-center gap-x-1.5 gap-y-0.5 text-[9px] sm:text-[10px] cursor-pointer hover:bg-white/5 transition-colors flex-1"
          >
            <span className="text-stone-300 whitespace-nowrap">
              দিন: <strong className="text-emerald-300">{toBengaliNumber(stats.todayCount)}</strong>
            </span>
            <span className="text-stone-600 hidden sm:inline">•</span>
            <span className="text-stone-300 whitespace-nowrap">
              সপ্তাহ: <strong className="text-[#C9A24B]">{toBengaliNumber(stats.weekCount)}</strong>
            </span>
            <span className="text-stone-600 hidden sm:inline">•</span>
            <span className="text-stone-300 whitespace-nowrap">
              মাস: <strong className="text-teal-200">{toBengaliNumber(stats.monthCount)}</strong>
            </span>
          </div>
        ) : (
          /* Compact Expanded Monitor View */
          <div className="p-1.5 sm:p-2 space-y-1 sm:space-y-1.5 flex-1 flex flex-col justify-between">
            <div className="grid grid-cols-3 gap-1 sm:gap-1.5 text-center">
              {/* সারাদিন */}
              <div className="bg-white/5 px-1 sm:px-1.5 py-1 rounded-lg border border-emerald-500/25 flex flex-col items-center">
                <span className="flex items-center gap-0.5 text-[8px] sm:text-[9px] text-emerald-300 font-semibold leading-tight whitespace-nowrap">
                  <Users className="w-2 h-2 sm:w-2.5 sm:h-2.5 shrink-0 hidden sm:inline" />
                  <span>আজ</span>
                </span>
                <span className="text-[11px] sm:text-xs font-extrabold text-white leading-tight mt-0.5">
                  {toBengaliNumber(stats.todayCount)}
                </span>
              </div>

              {/* এসপ্তাহে */}
              <div className="bg-white/5 px-1 sm:px-1.5 py-1 rounded-lg border border-[#C9A24B]/25 flex flex-col items-center">
                <span className="flex items-center gap-0.5 text-[8px] sm:text-[9px] text-[#C9A24B] font-semibold leading-tight whitespace-nowrap">
                  <Calendar className="w-2 h-2 sm:w-2.5 sm:h-2.5 shrink-0 hidden sm:inline" />
                  <span>সপ্তাহ</span>
                </span>
                <span className="text-[11px] sm:text-xs font-extrabold text-[#C9A24B] leading-tight mt-0.5">
                  {toBengaliNumber(stats.weekCount)}
                </span>
              </div>

              {/* মাসে */}
              <div className="bg-white/5 px-1 sm:px-1.5 py-1 rounded-lg border border-teal-500/25 flex flex-col items-center">
                <span className="flex items-center gap-0.5 text-[8px] sm:text-[9px] text-teal-300 font-semibold leading-tight whitespace-nowrap">
                  <TrendingUp className="w-2 h-2 sm:w-2.5 sm:h-2.5 shrink-0 hidden sm:inline" />
                  <span>মাস</span>
                </span>
                <span className="text-[11px] sm:text-xs font-extrabold text-teal-200 leading-tight mt-0.5">
                  {toBengaliNumber(stats.monthCount)}
                </span>
              </div>
            </div>

            {/* Tiny status bar */}
            <div className="pt-1 border-t border-white/10 flex items-center justify-between text-[8.5px] sm:text-[9px] text-stone-400 px-0.5">
              <span className="flex items-center gap-1 whitespace-nowrap">
                <Globe className="w-2.5 h-2.5 text-emerald-400 shrink-0" />
                <span>মোট:</span>
                <strong className="text-stone-200 font-bold">
                  {toBengaliNumber(stats.totalCount)} জন
                </strong>
              </span>
              <span className="text-[8px] text-emerald-400/90 font-semibold">লাইভ</span>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
