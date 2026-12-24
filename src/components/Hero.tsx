import React from 'react';
import { PageId } from '../types';
import { useAdmin } from '../context/AdminContext';
import { useSite } from '../context/SiteContext';
import {
  Phone,
  Sparkles,
  Moon,
  ShieldCheck,
  HeartHandshake,
  Award,
  UserCheck,
  Globe
} from 'lucide-react';

interface HeroProps {
  setCurrentPage: (page: PageId) => void;
  onOpenInquiry?: (serviceId?: string) => void;
}

export const Hero: React.FC<HeroProps> = ({ setCurrentPage }) => {
  const { companyInfo } = useAdmin();
  const { siteSettings } = useSite();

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
        <p className="max-w-2xl mx-auto text-base sm:text-lg text-emerald-50/90 leading-relaxed mb-10 font-normal">
          {siteSettings.body.heroText}
        </p>

        {/* Action Buttons */}
        <div className="flex flex-wrap justify-center items-center gap-3 sm:gap-4 mb-14">
          <a
            href="#haji-registration-section"
            onClick={(e) => {
              e.preventDefault();
              const el = document.getElementById('haji-registration-section');
              if (el) {
                el.scrollIntoView({ behavior: 'smooth' });
              }
            }}
            className="px-6 py-3 bg-[#C9A24B] hover:bg-[#B58E38] text-[#072119] font-semibold text-sm sm:text-base rounded-lg shadow-sm transition-colors flex items-center gap-2 cursor-pointer whitespace-nowrap"
          >
            <UserCheck className="w-4 h-4 shrink-0" />
            <span>হাজী প্রাথমিক রেজিস্ট্রেশন</span>
          </a>

          <a
            href="#visa-check-portal"
            onClick={(e) => {
              e.preventDefault();
              const el = document.getElementById('visa-check-portal');
              if (el) {
                el.scrollIntoView({ behavior: 'smooth' });
              }
            }}
            className="px-6 py-3 bg-[#0F4C3A] hover:bg-[#145C46] text-white font-medium text-sm sm:text-base rounded-lg border border-white/20 transition-colors flex items-center gap-2 cursor-pointer whitespace-nowrap"
          >
            <Globe className="w-4 h-4 text-[#C9A24B] shrink-0" />
            <span>ভিসা চেক ও পাসপোর্ট</span>
          </a>

          <button
            onClick={() => {
              setCurrentPage('services');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            className="px-6 py-3 bg-white/10 hover:bg-white/15 text-white font-medium text-sm sm:text-base rounded-lg border border-white/25 transition-colors cursor-pointer whitespace-nowrap"
          >
            প্যাকেজ ও সেবাসমূহ
          </button>

          <a
            href={`tel:${companyInfo.phone1}`}
            className="px-5 py-3 text-emerald-50 hover:text-[#E5C97B] font-medium text-sm sm:text-base rounded-lg transition-colors flex items-center gap-2 whitespace-nowrap tabular-nums"
          >
            <Phone className="w-4 h-4 text-[#C9A24B] shrink-0" />
            <span>{companyInfo.phone1Display || companyInfo.phone1}</span>
          </a>
        </div>

        {/* Trust Grid */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4 max-w-5xl mx-auto pt-8 border-t border-white/15 text-left">
          <div className="flex items-start gap-3 p-4 rounded-xl bg-white/[0.06] border border-white/10">
            <ShieldCheck className="w-5 h-5 text-[#C9A24B] shrink-0 mt-0.5" />
            <div>
              <h4 className="text-sm font-semibold text-white">সরকারি অনুমোদিত</h4>
              <p className="text-xs text-emerald-100/80 mt-0.5">১০০% নিরাপদ ও নির্ভরযোগ্য</p>
            </div>
          </div>

          <div className="flex items-start gap-3 p-4 rounded-xl bg-white/[0.06] border border-white/10">
            <HeartHandshake className="w-5 h-5 text-[#C9A24B] shrink-0 mt-0.5" />
            <div>
              <h4 className="text-sm font-semibold text-white">বিজ্ঞ মোয়াল্লিম গাইড</h4>
              <p className="text-xs text-emerald-100/80 mt-0.5">মক্কা-মদিনায় সার্বক্ষণিক সেবা</p>
            </div>
          </div>

          <div className="flex items-start gap-3 p-4 rounded-xl bg-white/[0.06] border border-white/10">
            <Award className="w-5 h-5 text-[#C9A24B] shrink-0 mt-0.5" />
            <div>
              <h4 className="text-sm font-semibold text-white">কাছের হোটেল</h4>
              <p className="text-xs text-emerald-100/80 mt-0.5">হারাম শরীফের অতি নিকটে</p>
            </div>
          </div>

          <div className="flex items-start gap-3 p-4 rounded-xl bg-white/[0.06] border border-white/10">
            <Phone className="w-5 h-5 text-[#C9A24B] shrink-0 mt-0.5" />
            <div>
              <h4 className="text-sm font-semibold text-white">২৪/৭ জরুরি হেল্প</h4>
              <p className="text-xs text-emerald-100/80 mt-0.5">যেকোনো তথ্যে সার্বক্ষণিক পাশে</p>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
