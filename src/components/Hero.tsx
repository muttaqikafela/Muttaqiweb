import React, { useState } from 'react';
import { PageId } from '../types';
import { useAdmin } from '../context/AdminContext';
import { useSite } from '../context/SiteContext';
import { PrimaryHajiRegistrationModal } from './PrimaryHajiRegistrationModal';
import { Moon, UserCheck } from 'lucide-react';

interface HeroProps {
  setCurrentPage: (page: PageId) => void;
  onOpenInquiry?: (serviceId?: string) => void;
}

export const Hero: React.FC<HeroProps> = () => {
  const { companyInfo } = useAdmin();
  const { siteSettings } = useSite();
  const [isPrimaryRegOpen, setIsPrimaryRegOpen] = useState(false);

  return (
    <section className="relative overflow-hidden bg-[#0B3D2E] text-white py-16 sm:py-24 lg:py-28 border-b border-[#C9A24B]/25">
      {/* Subtle geometric dot texture */}
      <div className="absolute inset-0 opacity-15 bg-[radial-gradient(#C9A24B_1px,transparent_1px)] [background-size:28px_28px] pointer-events-none" />

      <div className="relative max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 text-center">
        {/* Arabic Dua Line */}
        {companyInfo.taglineAr && (
          <div className="inline-flex items-center gap-2.5 px-5 py-2 rounded-full bg-white/8 border border-[#C9A24B]/35 text-[#E5C97B] mb-7">
            <Moon className="w-4 h-4 text-[#C9A24B] shrink-0" />
            <span className="font-arabic text-lg sm:text-xl tracking-wide font-normal">
              {companyInfo.taglineAr}
            </span>
          </div>
        )}

        {/* Main Headline */}
        <h1 className="text-4xl sm:text-5xl lg:text-[3.75rem] font-extrabold tracking-tight text-white mb-5 max-w-4xl mx-auto leading-[1.12]">
          {siteSettings.body.heroTitle}
        </h1>

        {/* Subtitle */}
        <p className="max-w-2xl mx-auto text-base sm:text-lg text-emerald-50/90 leading-relaxed mb-9 font-normal">
          {siteSettings.body.heroText}
        </p>

        {/* Primary Registration CTA */}
        <div className="flex justify-center">
          <button
            type="button"
            onClick={() => setIsPrimaryRegOpen(true)}
            className="px-7 py-3.5 bg-[#C9A24B] hover:bg-[#D5B25F] text-[#072119] font-bold text-sm sm:text-base rounded-xl shadow-md transition-colors flex items-center gap-2.5 cursor-pointer whitespace-nowrap"
          >
            <UserCheck className="w-5 h-5 shrink-0" />
            <span>হাজী প্রাথমিক রেজিস্ট্রেশন</span>
          </button>
        </div>
      </div>

      <PrimaryHajiRegistrationModal
        isOpen={isPrimaryRegOpen}
        onClose={() => setIsPrimaryRegOpen(false)}
      />
    </section>
  );
};
