import React from 'react';
import { PageId } from '../types';
import { useAdmin } from '../context/AdminContext';
import { useSite } from '../context/SiteContext';
import { Phone, Mail, MapPin, Compass, Heart, ArrowUp, Lock, ShieldCheck } from 'lucide-react';
import { FacebookIcon, YoutubeIcon } from './BrandIcons';
import { VisitorTrafficMonitor } from './VisitorTrafficMonitor';
import { toTelHref } from '../utils/phone';

interface FooterProps {
  setCurrentPage: (page: PageId) => void;
  onOpenLogin?: () => void;
}

export const Footer: React.FC<FooterProps> = ({ setCurrentPage, onOpenLogin }) => {
  const { companyInfo, isAdminLoggedIn } = useAdmin();
  const { siteSettings, developerCredit } = useSite();
  const f = siteSettings.footer;

  const handleNavClick = (page: PageId) => {
    setCurrentPage(page);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const scrollToTop = () => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <footer className="bg-[#0B3D2E] text-stone-200 pt-16 pb-8 border-t border-[#C9A24B]/25" style={{ fontFamily: 'var(--font-footer)' }}>
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-10 pb-12 border-b border-white/10">
          {/* 1. Brand & Mission + Alhamdulillah Quote */}
          <div className="space-y-5">
            <div className="space-y-3">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-full bg-[#C9A24B] flex items-center justify-center text-[#0B3D2E] shrink-0">
                  <Compass className="w-5 h-5" />
                </div>
                <span className="text-lg font-bold text-white leading-snug">
                  {siteSettings.siteNameBn}
                </span>
              </div>
              <p className="text-sm text-stone-300 leading-relaxed">
                {f.intro}
              </p>
            </div>

            <div className="pt-1">
              <h3 className="text-white text-base font-semibold mb-3 pb-2 border-b border-white/10">
                আলহামদুলিল্লাহ
              </h3>
              <div className="bg-[#0B3D2E] p-5 rounded-xl border border-[#C9A24B]/25">
                <p className="text-sm text-stone-100 leading-relaxed">
                  &ldquo;হজ্ব শুধু মাইল দূরত্বের যাত্রা নয়; এটি হৃদয়ের যাত্রা, বিশ্বাসের যাত্রা এবং আত্মার রূপান্তর।&rdquo;
                </p>
                <div className="mt-3 pt-3 border-t border-white/10 text-xs text-[#C9A24B] font-medium text-right">
                  — মুত্তাকী কাফেলা পরিবার
                </div>
              </div>
            </div>
          </div>

          {/* 2. Quick Links + Office Hours */}
          <div className="flex flex-col">
            <h3 className="text-white text-base font-semibold mb-4 pb-2 border-b border-white/10">
              দ্রুত লিংক
            </h3>
            <ul className="space-y-2 text-sm">
              <li>
                <button
                  onClick={() => handleNavClick('home')}
                  className="hover:text-[#C9A24B] transition-colors flex items-center gap-2 cursor-pointer"
                >
                  <span className="text-[#C9A24B]">›</span> হোম পেইজ
                </button>
              </li>
              <li>
                <button
                  onClick={() => handleNavClick('services')}
                  className="hover:text-[#C9A24B] transition-colors flex items-center gap-2 cursor-pointer"
                >
                  <span className="text-[#C9A24B]">›</span> আমাদের সেবাসমূহ
                </button>
              </li>
              <li>
                <button
                  onClick={() => handleNavClick('gallery')}
                  className="hover:text-[#C9A24B] transition-colors flex items-center gap-2 cursor-pointer"
                >
                  <span className="text-[#C9A24B]">›</span> ফটো গ্যালারি
                </button>
              </li>
              <li>
                <button
                  onClick={() => handleNavClick('about')}
                  className="hover:text-[#C9A24B] transition-colors flex items-center gap-2 cursor-pointer"
                >
                  <span className="text-[#C9A24B]">›</span> আমাদের সম্পর্কে ও পরিচালনা পর্ষদ
                </button>
              </li>
              <li>
                <button
                  onClick={() => handleNavClick('contact')}
                  className="hover:text-[#C9A24B] transition-colors flex items-center gap-2 cursor-pointer"
                >
                  <span className="text-[#C9A24B]">›</span> যোগাযোগ ও ঠিকানা
                </button>
              </li>
              {isAdminLoggedIn ? (
                <li>
                  <button
                    onClick={() => handleNavClick('admin')}
                    className="text-[#C9A24B] font-bold hover:underline flex items-center gap-2 cursor-pointer pt-1"
                  >
                    <ShieldCheck className="w-3.5 h-3.5" />
                    <span>এডমিন কন্ট্রোল সেন্টার</span>
                  </button>
                </li>
              ) : onOpenLogin ? (
                <li>
                  <button
                    onClick={onOpenLogin}
                    className="text-stone-400 hover:text-[#C9A24B] flex items-center gap-2 cursor-pointer pt-1 text-xs"
                  >
                    <Lock className="w-3 h-3 text-[#C9A24B]" />
                    <span>এডমিন লগইন</span>
                  </button>
                </li>
              ) : null}
            </ul>

            <div className="mt-6 p-4 rounded-xl bg-white/5 border border-white/10 text-xs">
              <span className="text-[#C9A24B] font-semibold block mb-1">অফিস সময়সূচী:</span>
              <p className="text-stone-300">{f.officeHours}</p>
              <p className="text-stone-400">শুক্রবার: জুম্মার পর থেকে সন্ধ্যা পর্যন্ত</p>
            </div>
          </div>

          {/* 3. Address & Contact + Useful Links */}
          <div className="flex flex-col">
            <h3 className="text-white text-base font-semibold mb-4 pb-2 border-b border-white/10">
              যোগাযোগ ও ঠিকানা
            </h3>
            <ul className="space-y-2.5 text-sm">
              <li>
                <a
                  href={toTelHref(companyInfo.phone1, companyInfo.phone1Display)}
                  className="flex items-start gap-2.5 hover:text-[#C9A24B] transition-colors"
                >
                  <Phone className="w-4 h-4 text-[#C9A24B] mt-0.5 shrink-0" />
                  <span>{f.phone || [companyInfo.phone1Display, companyInfo.phone2Display].filter(Boolean).join(' / ')}</span>
                </a>
              </li>
              <li>
                <a
                  href={`mailto:${companyInfo.email}`}
                  className="flex items-start gap-2.5 hover:text-[#C9A24B] transition-colors"
                >
                  <Mail className="w-4 h-4 text-[#C9A24B] mt-0.5 shrink-0" />
                  <span>{f.email || companyInfo.email}</span>
                </a>
              </li>
              <li className="flex items-start gap-2.5 text-stone-300">
                <MapPin className="w-4 h-4 text-[#C9A24B] mt-0.5 shrink-0" />
                <span>{f.address || companyInfo.address}</span>
              </li>
            </ul>

            <div className="mt-6 pt-4 border-t border-white/10">
              <span className="text-xs tracking-wide text-[#C9A24B] font-semibold block mb-2.5">
                দরকারী লিংক
              </span>
              <ul className="space-y-2 text-sm">
                <li>
                  <a
                    href={f.facebook || companyInfo.facebook}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center gap-2.5 hover:text-[#C9A24B] transition-colors"
                  >
                    <FacebookIcon className="w-4 h-4 text-blue-400" />
                    <span>ফেসবুক পেজ (মুত্তাকী কাফেলা)</span>
                  </a>
                </li>
                <li>
                  <a
                    href={f.youtube || companyInfo.youtube}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center gap-2.5 hover:text-[#C9A24B] transition-colors"
                  >
                    <YoutubeIcon className="w-4 h-4 text-red-400" />
                    <span>ইউটিউব চ্যানেল (@muttaqi.kafela)</span>
                  </a>
                </li>
                <li>
                  <a
                    href={f.whatsapp || companyInfo.whatsapp}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center gap-2.5 hover:text-emerald-400 transition-colors"
                  >
                    <Phone className="w-4 h-4 text-emerald-400" />
                    <span>সরাসরি হোয়াটসঅ্যাপে চ্যাট করুন</span>
                  </a>
                </li>
              </ul>
            </div>

            <div className="mt-5 pt-4 border-t border-white/10 flex items-center justify-between">
              <span className="text-xs text-stone-400">শীর্ষে ফিরে যান</span>
              <button
                onClick={scrollToTop}
                className="w-8 h-8 rounded-full bg-[#C9A24B] text-[#0B3D2E] flex items-center justify-center hover:bg-[#c99f5e] transition-colors cursor-pointer"
                aria-label="Scroll to top"
              >
                <ArrowUp className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>

        {/* Compact side-by-side row: Developer Credit (left) & Visitor Monitor (right) */}
        <div className="mt-6 grid grid-cols-1 min-[340px]:grid-cols-[minmax(0,1fr)_auto] gap-2.5 sm:gap-4 items-stretch">
          {(developerCredit.name || developerCredit.email || developerCredit.phone) && (
            <div className="p-2.5 sm:p-3.5 bg-white/5 border border-white/10 rounded-xl flex flex-col justify-between gap-2 text-[10px] sm:text-xs min-w-0">
              <div className="flex items-center gap-2 sm:gap-2.5 min-w-0">
                {developerCredit.photoUrl ? (
                  <img
                    src={developerCredit.photoUrl}
                    alt={developerCredit.name || 'Developer'}
                    className="w-8 h-8 sm:w-10 sm:h-10 object-cover rounded-full border border-[#C9A24B]/50 shadow-xs shrink-0"
                  />
                ) : (
                  <div className="w-8 h-8 sm:w-10 sm:h-10 rounded-full bg-[#C9A24B]/20 text-[#C9A24B] flex items-center justify-center font-bold text-xs shrink-0">
                    {(developerCredit.name || 'D').charAt(0).toUpperCase()}
                  </div>
                )}
                <div className="min-w-0 flex-1">
                  <p className="text-[9px] sm:text-[10px] uppercase tracking-wider text-[#C9A24B] font-bold leading-tight">
                    ওয়েবসাইট ডেভেলপার
                  </p>
                  <p className="text-white font-bold text-[11px] sm:text-sm truncate leading-snug">
                    {developerCredit.name || 'ওয়েবসাইট ডেভেলপার'}
                  </p>
                  <div className="text-stone-400 text-[9.5px] sm:text-[11px] leading-tight flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
                    {developerCredit.phone && <span className="whitespace-nowrap">{developerCredit.phone}</span>}
                    {developerCredit.phone && developerCredit.email && <span className="hidden sm:inline">•</span>}
                    {developerCredit.email && (
                      <a href={`mailto:${developerCredit.email}`} className="hover:text-[#C9A24B] truncate max-w-full">
                        {developerCredit.email}
                      </a>
                    )}
                  </div>
                  {developerCredit.address && (
                    <p className="text-stone-400 text-[9px] sm:text-[10.5px] leading-tight truncate mt-0.5">
                      {developerCredit.address}
                    </p>
                  )}
                </div>
              </div>

              {(developerCredit.whatsapp || developerCredit.facebook || developerCredit.youtube) && (
                <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-white/10">
                  {developerCredit.whatsapp && (
                    <a
                      href={developerCredit.whatsapp.startsWith('http') ? developerCredit.whatsapp : `https://wa.me/${developerCredit.whatsapp.replace(/[^0-9]/g, '')}`}
                      target="_blank"
                      rel="noreferrer"
                      className="px-2 py-0.5 bg-emerald-950/60 hover:bg-emerald-900 border border-emerald-500/30 text-emerald-300 rounded-md text-[9.5px] sm:text-[11px] font-semibold transition-colors whitespace-nowrap"
                    >
                      হোয়াটসঅ্যাপ
                    </a>
                  )}
                  {developerCredit.facebook && (
                    <a
                      href={developerCredit.facebook}
                      target="_blank"
                      rel="noreferrer"
                      className="px-2 py-0.5 bg-blue-950/60 hover:bg-blue-900 border border-blue-500/30 text-blue-300 rounded-md text-[9.5px] sm:text-[11px] font-semibold transition-colors whitespace-nowrap"
                    >
                      ফেসবুক
                    </a>
                  )}
                  {developerCredit.youtube && (
                    <a
                      href={developerCredit.youtube}
                      target="_blank"
                      rel="noreferrer"
                      className="px-2 py-0.5 bg-red-950/60 hover:bg-red-900 border border-red-500/30 text-red-300 rounded-md text-[9.5px] sm:text-[11px] font-semibold transition-colors whitespace-nowrap"
                    >
                      ইউটিউব
                    </a>
                  )}
                </div>
              )}
            </div>
          )}

          <div className="flex justify-end items-stretch min-w-0">
            <VisitorTrafficMonitor />
          </div>
        </div>
        <p className="text-[11px] text-stone-500 mt-2">{siteSettings.domain}</p>

        {/* Bottom copyright info */}
        <div className="pt-6 flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-5 text-xs text-stone-400">
          <p>
            © {new Date().getFullYear()} {f.copyright || siteSettings.siteNameEn}. সর্বস্বত্ব সংরক্ষিত।
          </p>
          <div className="flex items-center gap-1 text-stone-400">
            <span>পবিত্রতা ও বিশ্বস্ততার সাথে পরিচালিত</span>
            <Heart className="w-3.5 h-3.5 text-rose-400 fill-rose-400 inline mx-0.5" />
            <span>বাংলাদেশ</span>
          </div>
        </div>
      </div>
    </footer>
  );
};
