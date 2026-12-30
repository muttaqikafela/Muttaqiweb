import React, { useEffect, useRef, useState } from 'react';
import { normalizePhoneForDial, toWhatsAppDigits } from '../utils/phone';
import { useSite, DEFAULT_SITE_SETTINGS, DEFAULT_TYPOGRAPHY, type SiteSettings } from '../context/SiteContext';
import { useAdmin } from '../context/AdminContext';
import {
  KeyRound,
  Eye,
  EyeOff,
  ShieldCheck,
  Type,
  Landmark,
  Plane,
  MessageCircle,
  Copy,
  Check
} from 'lucide-react';
import {
  DEFAULT_GOVT_HAJJ_NOTICE_CONFIG,
  DEFAULT_HAJJ_FLIGHT_TICKETS_CONFIG
} from '../context/SiteContext';
import { EditLogBadge } from './EditLogBadge';

const inputCls = 'w-full px-3.5 py-2.5 text-sm rounded-xl border border-stone-300';
const labelCls = 'block text-xs font-bold text-stone-700 mb-1.5';

export const AdminSettings: React.FC = () => {
  const { siteSettings, saveSiteSettings, resetSiteSettings } = useSite();
  const { companyInfo, updateCompanyInfo, showToast, isSubAdmin, isEmployee, adminCredentials, updateAdminCredentials, canSubAdminEdit } = useAdmin();
  const canGeneralEdit = canSubAdminEdit('general');
  const canEditSuperAdminCreds = !isSubAdmin && !isEmployee;
  const [form, setForm] = useState<SiteSettings>(siteSettings);
  const [companyForm, setCompanyForm] = useState(companyInfo);
  const companyDirtyRef = useRef(false);

  useEffect(() => {
    setForm(siteSettings);
  }, [siteSettings]);

  useEffect(() => {
    if (!companyDirtyRef.current) {
      setCompanyForm(companyInfo);
    }
  }, [companyInfo]);

  // Admin login credentials state
  const [adminEmailInput, setAdminEmailInput] = useState(adminCredentials?.email || '');
  const [adminPassInput, setAdminPassInput] = useState('');
  const [adminPassConfirm, setAdminPassConfirm] = useState('');
  const [showAdminPass, setShowAdminPass] = useState(false);

  // WhatsApp Number & Live Chat API status (read-only status; no secrets in UI)
  const extractInitialWaNumber = (rawUrl?: string, fallback?: string): string => {
    const digits = toWhatsAppDigits(rawUrl || fallback, '');
    return digits || '';
  };
  const [whatsappNumberInput, setWhatsappNumberInput] = useState(() =>
    extractInitialWaNumber(siteSettings.footer?.whatsapp, companyInfo.whatsapp || companyInfo.phone1)
  );
  const [waApiStatus, setWaApiStatus] = useState<{
    checked: boolean;
    configured: boolean;
    webhookPath: string;
  }>({ checked: false, configured: false, webhookPath: '/api/whatsapp/webhook' });
  const [copiedWebhook, setCopiedWebhook] = useState(false);

  useEffect(() => {
    let active = true;
    fetch('/api/whatsapp/status')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!active || !data) return;
        setWaApiStatus({
          checked: true,
          configured: Boolean(data.configured),
          webhookPath: typeof data.webhookPath === 'string' ? data.webhookPath : '/api/whatsapp/webhook'
        });
      })
      .catch(() => {
        if (active) setWaApiStatus((prev) => ({ ...prev, checked: true }));
      });
    return () => {
      active = false;
    };
  }, []);

  const toWhatsAppUrlFromInput = (raw: string): string => {
    const digits = toWhatsAppDigits(raw, '');
    if (!digits) return '';
    const normalized = digits.startsWith('01') && digits.length === 11 ? `88${digits}` : digits;
    return `https://wa.me/${normalized}`;
  };

  const handleWhatsappNumberChange = (raw: string) => {
    setWhatsappNumberInput(raw);
    const waUrl = toWhatsAppUrlFromInput(raw);
    companyDirtyRef.current = true;
    setForm((prev) => ({
      ...prev,
      footer: { ...prev.footer, whatsapp: waUrl }
    }));
    setCompanyForm((prev) => ({
      ...prev,
      whatsapp: waUrl
    }));
  };

  useEffect(() => {
    if (!companyDirtyRef.current) {
      setWhatsappNumberInput(
        extractInitialWaNumber(siteSettings.footer?.whatsapp, companyInfo.whatsapp || companyInfo.phone1)
      );
    }
  }, [siteSettings.footer?.whatsapp, companyInfo.whatsapp, companyInfo.phone1]);

  const fileToDataUrl = (file: File, cb: (url: string) => void) => {
    const r = new FileReader();
    r.onload = () => cb(String(r.result));
    r.readAsDataURL(file);
  };

  const setBody = (k: keyof SiteSettings['body'], v: string) =>
    setForm({ ...form, body: { ...form.body, [k]: v } });
  const setFooter = (k: keyof SiteSettings['footer'], v: string | SiteSettings['footer']['quickLinks']) =>
    setForm({ ...form, footer: { ...form.footer, [k]: v } as SiteSettings['footer'] });
  const setTheme = (k: keyof SiteSettings['theme'], v: string) =>
    setForm({ ...form, theme: { ...form.theme, [k]: v } });
  const setTypography = (k: keyof SiteSettings['typography'], v: string) =>
    setForm({ ...form, typography: { ...(form.typography || DEFAULT_TYPOGRAPHY), [k]: v } });

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canGeneralEdit) {
      showToast('এই একাউন্ট থেকে সাধারণ সেটিংস পরিবর্তন বা সংরক্ষণ করা যাবে না!');
      return;
    }
    await saveSiteSettings(form);
    const normalizedCompanyForm = {
      ...companyForm,
      phone1: normalizePhoneForDial(companyForm.phone1 || companyForm.phone1Display) || companyForm.phone1,
      phone2: normalizePhoneForDial(companyForm.phone2 || companyForm.phone2Display) || companyForm.phone2
    };
    companyDirtyRef.current = false;
    setCompanyForm(normalizedCompanyForm);
    updateCompanyInfo(normalizedCompanyForm);
    showToast('সাধারণ সেটিংস সফলভাবে সংরক্ষিত হয়েছে');
  };

  const handleSaveAdminCredentials = (e: React.MouseEvent) => {
    e.preventDefault();
    if (isSubAdmin || isEmployee) {
      showToast('সাব-এডমিন বা কর্মচারী একাউন্ট থেকে এডমিন লগইন তথ্য পরিবর্তন করা যাবে না!');
      return;
    }
    const cleanEmail = adminEmailInput.trim();
    if (!cleanEmail) {
      showToast('ইউজার আইডি বা ইমেইল খালি রাখা যাবে না!');
      return;
    }
    if (adminPassInput) {
      if (adminPassInput.length < 6) {
        showToast('পাসওয়ার্ড কমপক্ষে ৬ অক্ষরের হতে হবে!');
        return;
      }
      if (adminPassInput !== adminPassConfirm) {
        showToast('নতুন পাসওয়ার্ড ও কনফার্ম পাসওয়ার্ড মিলছে না!');
        return;
      }
      updateAdminCredentials({ email: cleanEmail, password: adminPassInput });
      setAdminPassInput('');
      setAdminPassConfirm('');
    } else {
      updateAdminCredentials({ email: cleanEmail, password: adminCredentials.password });
    }
  };

  const themeFields: [keyof SiteSettings['theme'], string][] = [
    ['primary', 'Primary'],
    ['accent', 'Accent'],
    ['headerBg', 'Header'],
    ['footerBg', 'Footer'],
    ['buttonBg', 'Button'],
    ['background', 'Background'],
    ['text', 'Text']
  ];

  return (
    <form onSubmit={handleSave} className="bg-white rounded-3xl p-6 sm:p-8 border border-stone-200 shadow-sm space-y-8">
      <div className="flex flex-wrap justify-between items-center gap-3 border-b pb-4">
        <div>
          <h2 className="text-xl font-bold text-[#0f2922]">সাধারণ সেটিংস</h2>
          <p className="text-xs text-stone-500">সব সেটিংস একসাথে সংরক্ষণ করুন — সংরক্ষণের সাথে সাথে পাবলিক সাইটে প্রযোজ্য হবে।</p>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <EditLogBadge targetId="company_info" targetTitle={companyInfo.name || 'সাধারণ তথ্য'} />
          {!canGeneralEdit && (
            <span className="px-3.5 py-1.5 rounded-xl bg-amber-50 text-amber-800 border border-amber-300 text-xs font-bold">
              রিড-অনলি মোড (এডিট অনুমোদিত নয়)
            </span>
          )}
        </div>
      </div>

      {!canGeneralEdit && (
        <div className="p-4 rounded-2xl bg-amber-50 border border-amber-300 text-amber-900 text-xs font-medium">
          এই একাউন্ট থেকে সাধারণ সেটিংস, লোগো, ডিজাইন রঙ বা এডমিনের লগইন তথ্য পরিবর্তন করা যাবে না।
        </div>
      )}

      <fieldset disabled={!canGeneralEdit} className="space-y-8 disabled:opacity-80">

      {/* ADMIN LOGIN CREDENTIALS MANAGEMENT (Super Admin & Developer Only) */}
      {canEditSuperAdminCreds && (
        <section className="bg-gradient-to-r from-[#0f2922]/5 to-[#164438]/10 border-2 border-[#DCB473]/50 rounded-2xl p-5 sm:p-6 space-y-4">
          <div className="flex items-center gap-2.5 pb-2 border-b border-stone-200">
            <div className="w-8 h-8 rounded-xl bg-[#0f2922] text-[#DCB473] flex items-center justify-center font-bold">
              <KeyRound className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-base font-bold text-[#0f2922]">এডমিন ইউজার আইডি ও পাসওয়ার্ড পরিবর্তন</h3>
              <p className="text-xs text-stone-500">
                আপনি আপনার এডমিন লগইন ইমেইল/ইউজার আইডি ও পাসওয়ার্ড যেকোনো সময় পরিবর্তন করতে পারবেন
              </p>
            </div>
          </div>

          <div className="grid sm:grid-cols-3 gap-3.5">
            <div>
              <label className={labelCls}>এডমিন ইউজার আইডি / ইমেইল</label>
              <input
                type="text"
                value={adminEmailInput}
                onChange={(e) => setAdminEmailInput(e.target.value)}
                placeholder="এডমিন ইমেইল বা আইডি"
                className={inputCls}
              />
              <p className="text-[11px] text-stone-500 mt-1">
                বর্তমান আইডি: <strong className="font-mono text-[#0f2922]">{adminCredentials.email}</strong>
              </p>
            </div>

            <div>
              <label className={labelCls}>নতুন পাসওয়ার্ড (পরিবর্তন করতে চাইলে)</label>
              <div className="relative">
                <input
                  type={showAdminPass ? 'text' : 'password'}
                  value={adminPassInput}
                  onChange={(e) => setAdminPassInput(e.target.value)}
                  placeholder="নতুন পাসওয়ার্ড (কমপক্ষে ৬ অক্ষর)"
                  className={inputCls}
                />
                <button
                  type="button"
                  onClick={() => setShowAdminPass(!showAdminPass)}
                  className="absolute right-3 top-2.5 text-stone-400 hover:text-stone-700 cursor-pointer"
                >
                  {showAdminPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <div>
              <label className={labelCls}>নতুন পাসওয়ার্ড পুনরায় লিখুন</label>
              <input
                type={showAdminPass ? 'text' : 'password'}
                value={adminPassConfirm}
                onChange={(e) => setAdminPassConfirm(e.target.value)}
                placeholder="পাসওয়ার্ড কনফার্ম করুন"
                className={inputCls}
              />
            </div>
          </div>

          <div className="flex justify-end pt-2">
            <button
              type="button"
              onClick={handleSaveAdminCredentials}
              className="px-5 py-2.5 bg-[#0f2922] hover:bg-[#163c32] text-[#DCB473] font-bold rounded-xl text-xs sm:text-sm flex items-center gap-1.5 transition-all shadow-sm cursor-pointer"
            >
              <ShieldCheck className="w-4 h-4" />
              <span>এডমিন আইডি ও পাসওয়ার্ড সংরক্ষণ করুন</span>
            </button>
          </div>
        </section>
      )}

      <section className="space-y-3">
        <h3 className="font-bold">১. হেডার ও লোগো</h3>
        <div className="grid sm:grid-cols-2 gap-3">
          <div>
            <label className={labelCls}>সাইটের নাম (বাংলা)</label>
            <input value={form.siteNameBn} onChange={(e) => setForm({ ...form, siteNameBn: e.target.value })} className={inputCls} />
          </div>
          <div>
            <label className={labelCls}>Site name (English)</label>
            <input value={form.siteNameEn} onChange={(e) => setForm({ ...form, siteNameEn: e.target.value })} className={inputCls} />
          </div>
          <div className="sm:col-span-2">
            <label className={labelCls}>ট্যাগলাইন</label>
            <input value={form.tagline} onChange={(e) => setForm({ ...form, tagline: e.target.value })} className={inputCls} />
          </div>
        </div>
        <div className="flex gap-2 items-center flex-wrap">
          <input type="file" accept="image/*" onChange={(e) => { const f = e.target.files?.[0]; if (f) fileToDataUrl(f, (u) => setForm({ ...form, logoUrl: u })); }} className="text-xs" />
          {form.logoUrl && (
            <>
              <img src={form.logoUrl} alt="logo preview" className="w-12 h-12 object-contain border rounded" />
              {canGeneralEdit && (
                <button type="button" onClick={() => setForm({ ...form, logoUrl: '' })} className="text-xs font-bold text-rose-600">লোগো সরান</button>
              )}
            </>
          )}
        </div>
        <div className="p-4 rounded-2xl border" style={{ background: form.theme.headerBg, color: '#fff' }}>
          <p className="text-xs text-stone-300">লাইভ হেডার প্রিভিউ</p>
          <p className="font-bold">{form.siteNameBn} <span className="font-normal text-sm">— {form.tagline}</span></p>
        </div>
      </section>

      <section className="space-y-3">
        <h3 className="font-bold">২. ডোমেইন ও ফেভিকন</h3>
        <div>
          <label className={labelCls}>ডোমেইন</label>
          <input value={form.domain} onChange={(e) => setForm({ ...form, domain: e.target.value })} className={inputCls} />
          <p className="text-xs text-stone-500 mt-1">হেডার, ফুটার ও যোগাযোগ পাতায় এই ডোমেইন দেখানো হবে।</p>
        </div>
        <div className="flex gap-2 items-center flex-wrap">
          <input type="file" accept="image/*" onChange={(e) => { const f = e.target.files?.[0]; if (f) fileToDataUrl(f, (u) => setForm({ ...form, faviconUrl: u })); }} className="text-xs" />
          {form.faviconUrl && (
            <>
              <img src={form.faviconUrl} alt="favicon preview" className="w-8 h-8 object-contain border rounded" />
              {canGeneralEdit && (
                <button type="button" onClick={() => setForm({ ...form, faviconUrl: '' })} className="text-xs font-bold text-rose-600">ফেভিকন সরান</button>
              )}
            </>
          )}
        </div>
      </section>

      <section className="space-y-3">
        <h3 className="font-bold">৩. বডি কনটেন্ট</h3>
        <div className="grid sm:grid-cols-2 gap-3">
          {(Object.keys(form.body) as (keyof SiteSettings['body'])[]).map((k) => {
            const bodyFieldLabels: Record<keyof SiteSettings['body'], string> = {
              heroTitle: 'হিরো শিরোনাম',
              heroText: 'হিরো বিবরণ',
              aboutTitle: 'আমাদের সম্পর্কে শিরোনাম',
              aboutText: 'আমাদের সম্পর্কে বিবরণ',
              packagesTitle: 'প্যাকেজ সেকশন শিরোনাম',
              packagesText: 'প্যাকেজ সেকশন বিবরণ',
              servicesTitle: 'সেবাসমূহ শিরোনাম',
              servicesText: 'সেবাসমূহ বিবরণ',
              reviewsTitle: 'হাজীদের মতামত শিরোনাম',
              reviewsText: 'হাজীদের মতামত বিবরণ',
              galleryTitle: 'ফটো গ্যালারি শিরোনাম',
              galleryText: 'ফটো গ্যালারি বিবরণ',
              ctaTitle: 'প্রাক-নিবন্ধন কল-টু-অ্যাকশন শিরোনাম',
              ctaText: 'প্রাক-নিবন্ধন কল-টু-অ্যাকশন বিবরণ'
            };
            return (
              <div key={k}>
                <label className={labelCls}>{bodyFieldLabels[k] || k}</label>
                <input value={form.body[k] || ''} onChange={(e) => setBody(k, e.target.value)} className={inputCls} />
              </div>
            );
          })}
        </div>
      </section>

      <section className="space-y-3">
        <h3 className="font-bold">৪. ফুটার সেটআপ</h3>
        <div className="grid sm:grid-cols-2 gap-3">
          <div className="sm:col-span-2">
            <label className={labelCls}>পরিচিতি (Intro)</label>
            <textarea value={form.footer.intro} onChange={(e) => setFooter('intro', e.target.value)} rows={2} className={inputCls} />
          </div>
          <div>
            <label className={labelCls}>ঠিকানা</label>
            <input value={form.footer.address} onChange={(e) => setFooter('address', e.target.value)} className={inputCls} />
          </div>
          <div>
            <label className={labelCls}>ফোন / ইমেইল</label>
            <input value={form.footer.phone || companyForm.phone1Display} onChange={(e) => setFooter('phone', e.target.value)} className={inputCls} placeholder="ফোন" />
          </div>
          <div>
            <label className={labelCls}>ফেসবুক লিংক</label>
            <input value={form.footer.facebook} onChange={(e) => setFooter('facebook', e.target.value)} className={inputCls} />
          </div>
          <div>
            <label className={labelCls}>ইউটিউব লিংক</label>
            <input value={form.footer.youtube} onChange={(e) => setFooter('youtube', e.target.value)} className={inputCls} />
          </div>
          <div>
            <label className={labelCls}>হোয়াটসঅ্যাপ লিংক</label>
            <input value={form.footer.whatsapp} onChange={(e) => setFooter('whatsapp', e.target.value)} className={inputCls} />
          </div>
          <div>
            <label className={labelCls}>অফিস সময়</label>
            <input value={form.footer.officeHours} onChange={(e) => setFooter('officeHours', e.target.value)} className={inputCls} />
          </div>
          <div>
            <label className={labelCls}>উক্তি (Quote)</label>
            <input value={form.footer.quote} onChange={(e) => setFooter('quote', e.target.value)} className={inputCls} />
          </div>
          <div>
            <label className={labelCls}>কপিরাইট লাইন</label>
            <input value={form.footer.copyright} onChange={(e) => setFooter('copyright', e.target.value)} className={inputCls} placeholder="খালি থাকলে ডিফল্ট কপিরাইট দেখাবে" />
          </div>
        </div>
        <div>
          <label className={labelCls}>কুইক লিংক (প্রতি লাইনে একটি: লেবেল)</label>
          <textarea
            value={form.footer.quickLinks.map((q) => q.label).join('\n')}
            onChange={(e) =>
              setFooter(
                'quickLinks',
                e.target.value.split('\n').filter(Boolean).map((label, i) => ({
                  label,
                  page: form.footer.quickLinks[i]?.page || 'home'
                }))
              )
            }
            rows={5}
            className={inputCls}
          />
        </div>
        <div className="p-4 rounded-2xl border text-sm" style={{ background: form.theme.footerBg, color: '#e7e5e4' }}>
          <p className="text-xs text-stone-400">লাইভ ফুটার প্রিভিউ</p>
          <p className="font-bold text-white">{form.siteNameBn}</p>
          <p>{form.footer.intro}</p>
          <p>{form.footer.address} • {form.footer.officeHours}</p>
          <p className="italic">{form.footer.quote}</p>
        </div>
        <div className="grid sm:grid-cols-3 gap-3 border-t pt-4">
          <div>
            <label className={labelCls}>মোবাইল নম্বর ১ (হোমপেজ ও যোগাযোগ)</label>
            <input
              value={companyForm.phone1Display}
              onChange={(e) => {
                companyDirtyRef.current = true;
                setCompanyForm({
                  ...companyForm,
                  phone1Display: e.target.value,
                  phone1: normalizePhoneForDial(e.target.value) || e.target.value
                });
              }}
              placeholder="যেমন: ০১৭৬৮-২৩২৫০১"
              className={inputCls}
            />
          </div>
          <div>
            <label className={labelCls}>মোবাইল নম্বর ২ (হোমপেজ ও যোগাযোগ)</label>
            <input
              value={companyForm.phone2Display || ''}
              onChange={(e) => {
                companyDirtyRef.current = true;
                setCompanyForm({
                  ...companyForm,
                  phone2Display: e.target.value,
                  phone2: normalizePhoneForDial(e.target.value) || e.target.value
                });
              }}
              placeholder="যেমন: ০১৭৪৬-৯০০৫১৩"
              className={inputCls}
            />
          </div>
          <div>
            <label className={labelCls}>যোগাযোগ ইমেইল (কোম্পানি তথ্য)</label>
            <input
              value={companyForm.email}
              onChange={(e) => {
                companyDirtyRef.current = true;
                setCompanyForm({ ...companyForm, email: e.target.value });
              }}
              className={inputCls}
            />
          </div>
        </div>
      </section>

      <section className="space-y-3">
        <h3 className="font-bold">৫. ডিজাইন রঙ</h3>
        <div className="grid sm:grid-cols-2 gap-3">
          {themeFields.map(([k, label]) => (
            <div key={k} className="flex items-center gap-2">
              <input type="color" value={form.theme[k]} onChange={(e) => setTheme(k, e.target.value)} className="w-10 h-10 p-0 border rounded cursor-pointer" />
              <div className="flex-1">
                <label className={labelCls}>{label}</label>
                <input value={form.theme[k]} onChange={(e) => setTheme(k, e.target.value)} className={inputCls} />
              </div>
            </div>
          ))}
        </div>
        <div className="p-4 rounded-2xl border" style={{ background: form.theme.background, color: form.theme.text }}>
          <p className="font-bold" style={{ color: form.theme.primary }}>কম্বাইন্ড লাইভ প্রিভিউ</p>
          <p>হেডার/বাটন/ফুটার রঙ এখানে দেখা যাবে।</p>
          <button type="button" className="mt-2 px-4 py-2 rounded-xl text-white font-bold text-xs" style={{ background: form.theme.buttonBg }}>
            বাটন প্রিভিউ
          </button>
        </div>
        {canGeneralEdit && (
          <button type="button" onClick={() => setForm({ ...form, theme: DEFAULT_SITE_SETTINGS.theme })} className="text-xs font-bold text-stone-600 underline">
            রঙ ডিফল্টে ফিরিয়ে আনুন
          </button>
        )}
      </section>

      {/* Section 6: Manual Font Customization for Header, Body, and Footer */}
      <section className="space-y-5 pt-4 border-t border-stone-200">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h3 className="font-bold text-base text-[#0f2922] flex items-center gap-2">
              <Type className="w-5 h-5 text-[#DCB473]" />
              <span>৬. হেডার, বডি ও ফুটারের লেখার ফন্ট ম্যানুয়ালি নির্বাচন</span>
            </h3>
            <p className="text-xs text-stone-500 mt-0.5">
              হেডার মেনু, বডি কনটেন্ট এবং ফুটারের বাংলা লেখার জন্য আপনার পছন্দের ফন্ট স্টাইল নির্বাচন করুন।
            </p>
          </div>
          {canGeneralEdit && (
            <button
              type="button"
              onClick={() => setForm({ ...form, typography: DEFAULT_TYPOGRAPHY })}
              className="text-xs font-bold text-[#b88e44] hover:underline self-start sm:self-auto cursor-pointer"
            >
              ফন্ট ডিফল্টে ফিরিয়ে আনুন
            </button>
          )}
        </div>

        {/* 3 Font Selectors Grid */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          {/* Header Font Selector */}
          <div className="p-4 rounded-2xl border border-stone-200 bg-stone-50/50 space-y-3">
            <div className="flex items-center justify-between">
              <label className="text-xs font-bold text-[#0B3D2E]">
                হেডার লেখার ফন্ট (Header)
              </label>
              <span className="text-[11px] text-[#C9A24B] font-semibold bg-[#0B3D2E] px-2.5 py-0.5 rounded-md">
                মেনু ও লোগো
              </span>
            </div>
            <select
              value={form.typography?.headerFont || DEFAULT_TYPOGRAPHY.headerFont}
              onChange={(e) => setTypography('headerFont', e.target.value)}
              className="w-full px-3 py-2.5 text-sm rounded-xl border border-stone-300 bg-white font-medium focus:outline-none focus:ring-2 focus:ring-[#0B3D2E]/30 focus:border-[#0B3D2E]"
            >
              <option value="'Anek Bangla', 'Hind Siliguri', 'Inter', system-ui, sans-serif">Anek Bangla (ডিফল্ট — কি লাগবে স্টাইল)</option>
              <option value="'Inter', 'Hind Siliguri', 'Noto Sans Bengali', system-ui, sans-serif">Hind Siliguri + Inter</option>
              <option value="'Inter', 'Noto Sans Bengali', 'Hind Siliguri', system-ui, sans-serif">Noto Sans Bengali + Inter</option>
              <option value="'Hind Siliguri', 'Inter', sans-serif">Hind Siliguri (বাংলা প্রাধান্য)</option>
              <option value="'Noto Sans Bengali', 'Inter', sans-serif">Noto Sans Bengali (বাংলা প্রাধান্য)</option>
              <option value="system-ui, -apple-system, sans-serif">সিস্টেম ডিফল্ট (System UI)</option>
            </select>
            <div
              className="p-3 rounded-xl bg-white border border-stone-200 text-xs"
              style={{ fontFamily: form.typography?.headerFont || DEFAULT_TYPOGRAPHY.headerFont }}
            >
              <p className="font-bold text-[#0B3D2E] text-sm">মুত্তাকী হজ্ব ও কন্সাল্টেন্সি</p>
              <p className="text-[#4F5D57] text-xs mt-0.5">হোম • প্যাকেজ • সেবাসমূহ • গ্যালারি</p>
            </div>
          </div>

          {/* Body Font Selector */}
          <div className="p-4 rounded-2xl border border-stone-200 bg-[#F8F9F7] space-y-3">
            <div className="flex items-center justify-between">
              <label className="text-xs font-semibold text-[#0B3D2E] flex items-center gap-1.5">
                <span>বডি লেখার ফন্ট (Body Content)</span>
              </label>
              <span className="text-[11px] text-[#0B3D2E] font-semibold bg-emerald-100/80 px-2.5 py-0.5 rounded-md">
                মূল পেইজ ও লেখা
              </span>
            </div>
            <select
              value={form.typography?.bodyFont || DEFAULT_TYPOGRAPHY.bodyFont}
              onChange={(e) => setTypography('bodyFont', e.target.value)}
              className="w-full px-3 py-2.5 text-sm rounded-xl border border-stone-300 bg-white font-medium focus:outline-none focus:ring-2 focus:ring-[#0B3D2E]/30 focus:border-[#0B3D2E]"
            >
              <option value="'Anek Bangla', 'Hind Siliguri', 'Inter', system-ui, sans-serif">Anek Bangla (ডিফল্ট — কি লাগবে স্টাইল)</option>
              <option value="'Inter', 'Hind Siliguri', 'Noto Sans Bengali', system-ui, sans-serif">Hind Siliguri + Inter</option>
              <option value="'Inter', 'Noto Sans Bengali', 'Hind Siliguri', system-ui, sans-serif">Noto Sans Bengali + Inter</option>
              <option value="'Hind Siliguri', 'Inter', sans-serif">Hind Siliguri (বাংলা প্রাধান্য)</option>
              <option value="'Noto Sans Bengali', 'Inter', sans-serif">Noto Sans Bengali (বাংলা প্রাধান্য)</option>
              <option value="system-ui, -apple-system, sans-serif">সিস্টেম ডিফল্ট (System UI)</option>
            </select>
            <div
              className="p-3 rounded-xl bg-white border border-stone-200 text-xs"
              style={{ fontFamily: form.typography?.bodyFont || DEFAULT_TYPOGRAPHY.bodyFont }}
            >
              <p className="font-semibold text-[#1F2925]">পবিত্র হজ্ব ও ওমরাহ সেবায় বিশ্বস্ত কাফেলা</p>
              <p className="text-[#4F5D57] text-xs mt-0.5 leading-relaxed">
                অভিজ্ঞ আলেম ও মোয়াল্লিমদের সার্বক্ষণিক দিকনির্দেশনায় পবিত্র সফর সম্পন্ন করুন।
              </p>
            </div>
          </div>

          {/* Footer Font Selector */}
          <div className="p-4 rounded-2xl border border-stone-200 bg-[#F8F9F7] space-y-3">
            <div className="flex items-center justify-between">
              <label className="text-xs font-semibold text-[#0B3D2E] flex items-center gap-1.5">
                <span>ফুটার লেখার ফন্ট (Footer)</span>
              </label>
              <span className="text-[11px] text-[#8B6B23] font-semibold bg-[#C9A24B]/15 px-2.5 py-0.5 rounded-md">
                নিচের অংশ
              </span>
            </div>
            <select
              value={form.typography?.footerFont || DEFAULT_TYPOGRAPHY.footerFont}
              onChange={(e) => setTypography('footerFont', e.target.value)}
              className="w-full px-3 py-2.5 text-sm rounded-xl border border-stone-300 bg-white font-medium focus:outline-none focus:ring-2 focus:ring-[#0B3D2E]/30 focus:border-[#0B3D2E]"
            >
              <option value="'Anek Bangla', 'Hind Siliguri', 'Inter', system-ui, sans-serif">Anek Bangla (ডিফল্ট — কি লাগবে স্টাইল)</option>
              <option value="'Inter', 'Hind Siliguri', 'Noto Sans Bengali', system-ui, sans-serif">Hind Siliguri + Inter</option>
              <option value="'Inter', 'Noto Sans Bengali', 'Hind Siliguri', system-ui, sans-serif">Noto Sans Bengali + Inter</option>
              <option value="'Hind Siliguri', 'Inter', sans-serif">Hind Siliguri (বাংলা প্রাধান্য)</option>
              <option value="'Noto Sans Bengali', 'Inter', sans-serif">Noto Sans Bengali (বাংলা প্রাধান্য)</option>
              <option value="system-ui, -apple-system, sans-serif">সিস্টেম ডিফল্ট (System UI)</option>
            </select>
            <div
              className="p-3 rounded-xl bg-[#072119] text-white border border-white/10 text-xs"
              style={{ fontFamily: form.typography?.footerFont || DEFAULT_TYPOGRAPHY.footerFont }}
            >
              <p className="font-semibold text-[#C9A24B]">আল্লাহর ঘরের মেহমানদের সেবাই আমাদের ইবাদত</p>
              <p className="text-stone-300 text-xs mt-0.5">মদিনা শপিং কমপ্লেক্স, দুপচাঁচিয়া, বগুড়া</p>
            </div>
          </div>
        </div>
      </section>


      {/* Section 7: Government Hajj Website Link Setup */}
      <section className="space-y-4 pt-4 border-t border-stone-200">
        <div>
          <h3 className="font-bold text-base text-[#0f2922] flex items-center gap-2">
            <Landmark className="w-5 h-5 text-[#DCB473]" />
            <span>৭. সরকারি হজ ওয়েবসাইট লিংক (হোমপেজ নোটিশ বোর্ডের পাশে লাইভ প্যানেল)</span>
          </h3>
          <p className="text-xs text-stone-500 mt-0.5">
            ধর্ম বিষয়ক মন্ত্রণালয়ের সরকারি হজ ওয়েবসাইট (hajj.gov.bd) অথবা অনুমোদিত সরকারি পোর্টালের লিংক সেটাপ করুন।
          </p>
        </div>

        <label className="flex items-center gap-2.5 text-xs sm:text-sm font-bold text-stone-800 bg-stone-50 p-3 rounded-xl border border-stone-200 cursor-pointer">
          <input
            type="checkbox"
            checked={(form.govtHajjNotice?.enabled ?? DEFAULT_GOVT_HAJJ_NOTICE_CONFIG.enabled) !== false}
            onChange={(e) =>
              setForm({
                ...form,
                govtHajjNotice: {
                  ...DEFAULT_GOVT_HAJJ_NOTICE_CONFIG,
                  ...(form.govtHajjNotice || {}),
                  enabled: e.target.checked
                }
              })
            }
            className="w-4 h-4 rounded border-stone-300 text-[#0f2922]"
          />
          <span>হোমপেজের নোটিশ বোর্ডের পাশে সরকারি হজ ওয়েবসাইটের নোটিশ প্রদর্শন করুন</span>
        </label>

        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div>
            <label className={labelCls}>পোর্টালের নাম</label>
            <input
              value={form.govtHajjNotice?.portalName ?? DEFAULT_GOVT_HAJJ_NOTICE_CONFIG.portalName}
              onChange={(e) =>
                setForm({
                  ...form,
                  govtHajjNotice: {
                    ...DEFAULT_GOVT_HAJJ_NOTICE_CONFIG,
                    ...(form.govtHajjNotice || {}),
                    portalName: e.target.value
                  }
                })
              }
              className={inputCls}
            />
          </div>
          <div className="lg:col-span-2">
            <label className={labelCls}>সরকারি ওয়েবসাইট লিংক (URL)</label>
            <input
              type="url"
              value={form.govtHajjNotice?.portalUrl ?? DEFAULT_GOVT_HAJJ_NOTICE_CONFIG.portalUrl}
              onChange={(e) =>
                setForm({
                  ...form,
                  govtHajjNotice: {
                    ...DEFAULT_GOVT_HAJJ_NOTICE_CONFIG,
                    ...(form.govtHajjNotice || {}),
                    portalUrl: e.target.value
                  }
                })
              }
              placeholder="https://www.hajj.gov.bd/"
              className={inputCls}
            />
          </div>
          <div>
            <label className={labelCls}>সরকারি হেল্পলাইন</label>
            <input
              value={form.govtHajjNotice?.helpline ?? DEFAULT_GOVT_HAJJ_NOTICE_CONFIG.helpline}
              onChange={(e) =>
                setForm({
                  ...form,
                  govtHajjNotice: {
                    ...DEFAULT_GOVT_HAJJ_NOTICE_CONFIG,
                    ...(form.govtHajjNotice || {}),
                    helpline: e.target.value
                  }
                })
              }
              placeholder="১৬১৩৬"
              className={inputCls}
            />
          </div>
        </div>
      </section>

      {/* Section 8: Saudi Arabia Hajj Direct & Transit Flight Tickets Panel */}
      <section className="space-y-4 pt-4 border-t border-stone-200">
        <div>
          <h3 className="font-bold text-base text-[#0f2922] flex items-center gap-2">
            <Plane className="w-5 h-5 text-[#DCB473]" />
            <span>৮. সৌদি আরব হজ বিমান টিকিট লিংক (ডাইরেক্ট ও ট্রানজিট ফ্লাইট)</span>
          </h3>
          <p className="text-xs text-stone-500 mt-0.5">
            হোমপেজের নোটিশ বোর্ডের নিচে ডাইরেক্ট ও ট্রানজিট এয়ারলাইন্স টিকিটের আপডেট লিংক প্যানেল নিয়ন্ত্রণ করুন (এয়ারলাইন্স লিংক যোগ/মুছতে &quot;নোটিশ বোর্ড&quot; ট্যাব ব্যবহার করুন)।
          </p>
        </div>

        <label className="flex items-center gap-2.5 text-xs sm:text-sm font-bold text-stone-800 bg-stone-50 p-3 rounded-xl border border-stone-200 cursor-pointer">
          <input
            type="checkbox"
            checked={(form.hajjFlightTickets?.enabled ?? DEFAULT_HAJJ_FLIGHT_TICKETS_CONFIG.enabled) !== false}
            onChange={(e) =>
              setForm({
                ...form,
                hajjFlightTickets: {
                  ...DEFAULT_HAJJ_FLIGHT_TICKETS_CONFIG,
                  ...(form.hajjFlightTickets || {}),
                  enabled: e.target.checked
                }
              })
            }
            className="w-4 h-4 rounded border-stone-300 text-[#0f2922]"
          />
          <span>হোমপেজ নোটিশ বোর্ডের নিচে ডাইরেক্ট ও ট্রানজিট বিমান টিকিটের লিংক প্যানেল প্রদর্শন করুন</span>
        </label>

        <div className="grid sm:grid-cols-2 gap-3">
          <div>
            <label className={labelCls}>প্যানেলের শিরোনাম</label>
            <input
              value={form.hajjFlightTickets?.sectionTitle ?? DEFAULT_HAJJ_FLIGHT_TICKETS_CONFIG.sectionTitle}
              onChange={(e) =>
                setForm({
                  ...form,
                  hajjFlightTickets: {
                    ...DEFAULT_HAJJ_FLIGHT_TICKETS_CONFIG,
                    ...(form.hajjFlightTickets || {}),
                    sectionTitle: e.target.value
                  }
                })
              }
              className={inputCls}
            />
          </div>
          <div>
            <label className={labelCls}>সংক্ষিপ্ত বিবরণ</label>
            <input
              value={form.hajjFlightTickets?.sectionSubtitle ?? DEFAULT_HAJJ_FLIGHT_TICKETS_CONFIG.sectionSubtitle}
              onChange={(e) =>
                setForm({
                  ...form,
                  hajjFlightTickets: {
                    ...DEFAULT_HAJJ_FLIGHT_TICKETS_CONFIG,
                    ...(form.hajjFlightTickets || {}),
                    sectionSubtitle: e.target.value
                  }
                })
              }
              className={inputCls}
            />
          </div>
        </div>
      </section>

      {/* Section 9: WhatsApp Number & Live Chat Settings */}
      <section className="space-y-4 pt-4 border-t border-stone-200">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="font-bold text-base text-[#0f2922] flex items-center gap-2">
              <MessageCircle className="w-5 h-5 text-[#1FA855]" />
              <span>৯. হোয়াটসঅ্যাপ নাম্বার ও লাইভ চ্যাট সেটিংস</span>
            </h3>
            <p className="text-xs text-stone-500 mt-0.5">
              এখানে দেওয়া হোয়াটসঅ্যাপ নম্বরটি হোমপেজ লাইভ চ্যাট, হেডার, ফুটার ও সব হোয়াটসঅ্যাপ বাটনে সাথে সাথে আপডেট হবে।
            </p>
          </div>
          {waApiStatus.checked && (
            <span
              className={`px-3 py-1 rounded-full text-[11px] font-bold border ${
                waApiStatus.configured
                  ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                  : 'bg-amber-50 text-amber-800 border-amber-200'
              }`}
            >
              {waApiStatus.configured ? 'WhatsApp Cloud API সক্রিয়' : 'ডাইরেক্ট লিংক মোড'}
            </span>
          )}
        </div>

        <div className="grid sm:grid-cols-2 gap-4 bg-emerald-50/40 p-4 rounded-2xl border border-emerald-200/80">
          <div>
            <label className={labelCls}>হোয়াটসঅ্যাপ নম্বর (দেশের কোডসহ বা 01XXXXXXXXX)</label>
            <input
              type="text"
              value={whatsappNumberInput}
              onChange={(e) => handleWhatsappNumberChange(e.target.value)}
              placeholder="যেমন: 8801768232501 বা 01768-232501"
              className={`${inputCls} bg-white font-mono`}
            />
            <p className="text-[11px] text-stone-500 mt-1">
              লিংক প্রিভিউ:{' '}
              <strong className="font-mono text-[#0f2922]">
                {toWhatsAppUrlFromInput(whatsappNumberInput) || 'নম্বর দেওয়া হয়নি'}
              </strong>
            </p>
          </div>

          <div>
            <label className={labelCls}>Webhook URL (Meta WhatsApp Cloud API)</label>
            <div className="flex items-center gap-2">
              <input
                type="text"
                readOnly
                value={
                  typeof window !== 'undefined'
                    ? `${window.location.origin}${waApiStatus.webhookPath}`
                    : waApiStatus.webhookPath
                }
                className={`${inputCls} bg-white/80 font-mono text-xs text-stone-700`}
              />
              <button
                type="button"
                onClick={() => {
                  const full =
                    typeof window !== 'undefined'
                      ? `${window.location.origin}${waApiStatus.webhookPath}`
                      : waApiStatus.webhookPath;
                  navigator.clipboard?.writeText(full).catch(() => {});
                  setCopiedWebhook(true);
                  setTimeout(() => setCopiedWebhook(false), 2000);
                  showToast('Webhook URL কপি হয়েছে');
                }}
                className="px-3 py-2.5 rounded-xl bg-[#0f2922] hover:bg-[#163c32] text-[#DCB473] text-xs font-bold flex items-center gap-1 shrink-0 cursor-pointer"
              >
                {copiedWebhook ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                <span>{copiedWebhook ? 'কপিড' : 'কপি'}</span>
              </button>
            </div>
            <p className="text-[11px] text-stone-500 mt-1">
              টু-ওয়ে লাইভ চ্যাটের API টোকেন ও সিক্রেট নিরাপত্তার জন্য সার্ভার এনভায়রনমেন্টে (Settings / Secrets) সেট করুন।
            </p>
          </div>
        </div>
      </section>

      </fieldset>

      {canGeneralEdit && (
        <div className="flex justify-between items-center border-t pt-4">
          <button type="button" onClick={() => { resetSiteSettings(); setForm(DEFAULT_SITE_SETTINGS); }} className="text-xs text-stone-500 hover:text-rose-600 font-bold">
            সব সেটিংস ডিফল্টে রিসেট করুন
          </button>
          <button type="submit" className="px-6 py-2.5 bg-[#0f2922] text-white font-bold rounded-xl text-sm">
            সব সেটিংস সংরক্ষণ করুন
          </button>
        </div>
      )}
    </form>
  );
};
