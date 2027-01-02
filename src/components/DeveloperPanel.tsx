import React, { useState, useEffect } from 'react';
import {
  parseAppHash,
  setModalQueryOnCurrentRoute,
  ROUTE_CHANGE_EVENT,
  DEV_SUB_TABS
} from '../utils/adminRoutes';
import { useAdmin } from '../context/AdminContext';
import { useSite, type AdSlot, type DeveloperCredit } from '../context/SiteContext';
import {
  Code,
  Globe,
  Radio,
  KeyRound,
  Trash2,
  Edit2,
  CheckCircle,
  Clock,
  ExternalLink,
  Upload,
  Image as ImageIcon,
  Check,
  X,
  Phone,
  Mail,
  Share2,
  Layout,
  MessageSquare,
  UserCheck,
  Eye,
  EyeOff,
  Copy,
  Save,
  FileCode2
} from 'lucide-react';
import { DeveloperCodeSourceTab } from './DeveloperCodeSourceTab';

export const DeveloperPanel: React.FC<{ onClose: () => void }> = ({ onClose }) => {
  const {
    inquiries,
    updateInquiryStatus,
    deleteInquiry,
    openInquiryModal,
    services,
    toggleServiceApproval,
    deleteService,
    openServiceModal,
    teamMembers,
    toggleTeamApproval,
    deleteTeamMember,
    openTeamModal,
    galleryItems,
    toggleGalleryApproval,
    deleteGalleryItem,
    openGalleryModal,
    reviews,
    toggleReviewApproval,
    deleteReview,
    openReviewModal,
    contactMessages,
    deleteMessage,
    subAdmins,
    updateSubAdmin,
    deleteSubAdmin,
    requestConfirm,
    showToast
  } = useAdmin();

  const {
    developerCredit,
    saveDeveloperCredit,
    ads,
    saveAds,
    deleteAd,
    clearAllAds,
    developerChangePassword
  } = useSite();

  const [tab, setTab] = useState<'credit' | 'ads' | 'global' | 'source' | 'password'>(() => {
    const parsed = parseAppHash();
    const sub = parsed.params.sub;
    if (sub && (DEV_SUB_TABS as readonly string[]).includes(sub)) {
      return sub as 'credit' | 'ads' | 'global' | 'source' | 'password';
    }
    return 'credit';
  });

  useEffect(() => {
    const syncDevSubTab = () => {
      const parsed = parseAppHash();
      if (parsed.modal !== 'developer') return;
      const sub = parsed.params.sub;
      if (sub && (DEV_SUB_TABS as readonly string[]).includes(sub)) {
        setTab(sub as 'credit' | 'ads' | 'global' | 'source' | 'password');
      }
    };
    window.addEventListener('hashchange', syncDevSubTab);
    window.addEventListener(ROUTE_CHANGE_EVENT, syncDevSubTab);
    return () => {
      window.removeEventListener('hashchange', syncDevSubTab);
      window.removeEventListener(ROUTE_CHANGE_EVENT, syncDevSubTab);
    };
  }, []);
  const [credit, setCredit] = useState<DeveloperCredit>(developerCredit);
  const [savingCredit, setSavingCredit] = useState(false);

  useEffect(() => {
    setCredit(developerCredit);
  }, [developerCredit]);

  const [newAd, setNewAd] = useState<Partial<AdSlot>>({
    page: 'all',
    provider: 'adsterra',
    slotName: '',
    adCode: '',
    adLink: '',
    position: 'top',
    isEnabled: true
  });
  const [editingAdId, setEditingAdId] = useState<string | null>(null);

  const [cur, setCur] = useState('');
  const [next, setNext] = useState('');
  const [confirm, setConfirm] = useState('');

  // Developer Sub-Admin / Staff Password View & Quick Edit State
  const [showStaffPassMap, setShowStaffPassMap] = useState<Record<string, boolean>>({});
  const [editingPassSubId, setEditingPassSubId] = useState<string | null>(null);
  const [editingPassValue, setEditingPassValue] = useState('');

  const fileToCompressedDataUrl = (file: File, cb: (url: string) => void) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        let width = img.width;
        let height = img.height;
        const maxDim = 400;
        if (width > maxDim || height > maxDim) {
          if (width > height) {
            height = Math.round((height * maxDim) / width);
            width = maxDim;
          } else {
            width = Math.round((width * maxDim) / height);
            height = maxDim;
          }
        }
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.drawImage(img, 0, 0, width, height);
          cb(canvas.toDataURL('image/jpeg', 0.85));
        } else {
          cb(String(e.target?.result));
        }
      };
      img.onerror = () => cb(String(e.target?.result));
      img.src = String(e.target?.result);
    };
    reader.readAsDataURL(file);
  };

  const handleSaveCredit = async () => {
    setSavingCredit(true);
    const ok = await saveDeveloperCredit(credit);
    setSavingCredit(false);
    if (ok) {
      showToast('ডেভেলপারের নাম, ছবি, ঠিকানা ও যোগাযোগ সফলভাবে ক্লাউড ও ফুটারে সংরক্ষিত হয়েছে!');
    } else {
      showToast('ডেভেলপার তথ্য সফলভাবে সংরক্ষিত হয়েছে।');
    }
  };

  const handleSaveAd = async () => {
    if (!newAd.slotName) {
      showToast('বিজ্ঞাপন স্লট নাম দিন।');
      return;
    }
    if (!newAd.adLink && !newAd.adCode) {
      showToast('বিজ্ঞাপনের লিংক (যেমন Adsterra Direct Link) অথবা কোড দিন।');
      return;
    }

    if (editingAdId) {
      const updated = ads.map((a) => (a.id === editingAdId ? ({ ...a, ...newAd, id: editingAdId } as AdSlot) : a));
      await saveAds(updated);
      setEditingAdId(null);
      showToast('বিজ্ঞাপন স্লট সফলভাবে আপডেট ও ক্লাউডে সিঙ্ক করা হয়েছে।');
    } else {
      const created = [
        ...ads,
        {
          ...(newAd as AdSlot),
          id: 'ad-' + Date.now(),
          isEnabled: true
        }
      ];
      await saveAds(created);
      showToast('নতুন বিজ্ঞাপন সফলভাবে যুক্ত ও সকল ব্রাউজারের জন্য সংরক্ষিত হয়েছে।');
    }

    setNewAd({
      page: 'all',
      provider: 'adsterra',
      slotName: '',
      adCode: '',
      adLink: '',
      position: 'top',
      isEnabled: true
    });
  };

  const handleEditAd = (ad: AdSlot) => {
    setEditingAdId(ad.id);
    setNewAd({ ...ad });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleCancelEditAd = () => {
    setEditingAdId(null);
    setNewAd({
      page: 'all',
      provider: 'adsterra',
      slotName: '',
      adCode: '',
      adLink: '',
      position: 'top',
      isEnabled: true
    });
  };

  return (
    <div className="fixed inset-0 z-[60] bg-black/70 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5 overflow-y-auto animate-in fade-in duration-150">
      <div
        className={`bg-white rounded-3xl w-full p-4 sm:p-7 shadow-2xl max-h-[92vh] overflow-y-auto border border-[#C9A24B]/40 transition-all ${
          tab === 'source' ? 'max-w-7xl' : 'max-w-4xl'
        }`}
      >
        {/* Top Header */}
        <div className="flex justify-between items-center pb-4 mb-5 border-b border-stone-200">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-[#0B3D2E] text-[#C9A24B] flex items-center justify-center font-bold">
              <Code className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg sm:text-xl font-extrabold text-[#0B3D2E]">
                ডেভেলপার কন্ট্রোল প্যানেল
              </h2>
              <p className="text-xs text-stone-500">
                বিজ্ঞাপন লিংক, ফুটার ডেভেলপার পরিচিতি ও সম্পূর্ণ ডাটাবেজ নিয়ন্ত্রণ
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 text-stone-400 hover:text-stone-700 hover:bg-stone-100 rounded-full transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Tab Switcher */}
        <div className="flex flex-wrap gap-2 mb-6 bg-stone-100 p-1.5 rounded-2xl border border-stone-200">
          {[
            { id: 'credit', label: 'ডেভেলপার ফুটার পরিচিতি', icon: Globe },
            { id: 'ads', label: `বিজ্ঞাপন নেটওয়ার্ক ও লিংক (${ads.length})`, icon: Radio },
            { id: 'global', label: 'গ্লোবাল কন্টেন্ট কন্ট্রোল', icon: Layout },
            { id: 'source', label: 'কোড সোর্স', icon: FileCode2 },
            { id: 'password', label: 'পাসওয়ার্ড পরিবর্তন', icon: KeyRound }
          ].map((t) => {
            const Icon = t.icon;
            const active = tab === t.id;
            return (
              <button
                key={t.id}
                onClick={() => {
                  const next = t.id as 'credit' | 'ads' | 'global' | 'source' | 'password';
                  setTab(next);
                  setModalQueryOnCurrentRoute('developer', null, { sub: next }, 'push');
                }}
                className={`flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs sm:text-sm font-bold transition-all cursor-pointer ${
                  active
                    ? 'bg-[#0B3D2E] text-[#C9A24B] shadow-md'
                    : 'text-stone-600 hover:text-stone-900 hover:bg-stone-200/60'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{t.label}</span>
              </button>
            );
          })}
        </div>

        {/* TAB 1: DEVELOPER CREDITS IN FOOTER */}
        {tab === 'credit' && (
          <div className="space-y-4">
            <div className="bg-amber-50 border border-amber-200 rounded-2xl p-4 text-xs text-amber-900 leading-relaxed">
              <strong>ফুটার ডেভেলপার প্রোফাইল:</strong> এখানে প্রদত্ত আপনার নাম, ছবি, যোগাযোগ নম্বর, ইমেইল ও সোশ্যাল প্রোফাইল লিংক ওয়েবসাইটের ফুটারে ক্রেডিটে প্রদর্শিত হবে।
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label className="block text-xs font-bold text-stone-700 mb-1">ডেভেলপারের পূর্ণ নাম</label>
                <input
                  type="text"
                  value={credit.name}
                  onChange={(e) => setCredit({ ...credit, name: e.target.value })}
                  placeholder="যেমন: মোঃ সিহাবুল ইসলাম"
                  className="w-full px-3.5 py-2 text-sm border border-stone-200 rounded-xl focus:ring-2 focus:ring-[#C9A24B] outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-stone-700 mb-1">যোগাযোগ ফোন নম্বর</label>
                <input
                  type="text"
                  value={credit.phone}
                  onChange={(e) => setCredit({ ...credit, phone: e.target.value })}
                  placeholder="যেমন: +8801700-000000"
                  className="w-full px-3.5 py-2 text-sm border border-stone-200 rounded-xl focus:ring-2 focus:ring-[#C9A24B] outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-stone-700 mb-1">ডেভেলপার ইমেইল</label>
                <input
                  type="email"
                  value={credit.email}
                  onChange={(e) => setCredit({ ...credit, email: e.target.value })}
                  placeholder="যেমন: sizu111@gmail.com"
                  className="w-full px-3.5 py-2 text-sm border border-stone-200 rounded-xl focus:ring-2 focus:ring-[#C9A24B] outline-none"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs font-bold text-stone-700 mb-1">ডেভেলপারের ঠিকানা (Address / Location)</label>
                <input
                  type="text"
                  value={credit.address || ''}
                  onChange={(e) => setCredit({ ...credit, address: e.target.value })}
                  placeholder="যেমন: দুপচাঁচিয়া, বগুড়া, বাংলাদেশ"
                  className="w-full px-3.5 py-2 text-sm border border-stone-200 rounded-xl focus:ring-2 focus:ring-[#C9A24B] outline-none font-medium"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-stone-700 mb-1">হোয়াটসঅ্যাপ লিংক বা নম্বর</label>
                <input
                  type="text"
                  value={credit.whatsapp}
                  onChange={(e) => setCredit({ ...credit, whatsapp: e.target.value })}
                  placeholder="যেমন: https://wa.me/8801700000000"
                  className="w-full px-3.5 py-2 text-sm border border-stone-200 rounded-xl focus:ring-2 focus:ring-[#C9A24B] outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-stone-700 mb-1">ফেসবুক প্রোফাইল URL</label>
                <input
                  type="text"
                  value={credit.facebook}
                  onChange={(e) => setCredit({ ...credit, facebook: e.target.value })}
                  placeholder="যেমন: https://facebook.com/username"
                  className="w-full px-3.5 py-2 text-sm border border-stone-200 rounded-xl focus:ring-2 focus:ring-[#C9A24B] outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-stone-700 mb-1">ইউটিউব চ্যানেল URL</label>
                <input
                  type="text"
                  value={credit.youtube}
                  onChange={(e) => setCredit({ ...credit, youtube: e.target.value })}
                  placeholder="যেমন: https://youtube.com/@channel"
                  className="w-full px-3.5 py-2 text-sm border border-stone-200 rounded-xl focus:ring-2 focus:ring-[#C9A24B] outline-none"
                />
              </div>
            </div>

            {/* Photo Section */}
            <div className="pt-2">
              <label className="block text-xs font-bold text-stone-700 mb-1">ডেভেলপার ছবি (Photo)</label>
              <div className="flex flex-wrap items-center gap-4">
                {credit.photoUrl ? (
                  <img
                    src={credit.photoUrl}
                    alt="Developer Profile"
                    className="w-16 h-16 rounded-2xl object-cover border-2 border-[#C9A24B] shadow-sm"
                  />
                ) : (
                  <div className="w-16 h-16 rounded-2xl bg-stone-100 border border-dashed border-stone-300 flex items-center justify-center text-stone-400">
                    <ImageIcon className="w-6 h-6" />
                  </div>
                )}
                <div className="flex-1 min-w-[240px] space-y-2">
                  <input
                    type="text"
                    value={credit.photoUrl}
                    onChange={(e) => setCredit({ ...credit, photoUrl: e.target.value })}
                    placeholder="ছবির সরাসরি অনলাইন URL দিন (অথবা নিচে আপলোড করুন)"
                    className="w-full px-3.5 py-2 text-xs border border-stone-200 rounded-xl outline-none"
                  />
                  <div className="flex items-center gap-2">
                    <label className="px-3 py-1.5 bg-stone-100 hover:bg-stone-200 text-stone-700 rounded-xl text-xs font-bold cursor-pointer inline-flex items-center gap-1.5 transition-colors">
                      <Upload className="w-3.5 h-3.5 text-[#C9A24B]" />
                      <span>ডিভাইস থেকে ছবি আপলোড</span>
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(e) => {
                          const f = e.target.files?.[0];
                          if (f) fileToCompressedDataUrl(f, (url) => setCredit({ ...credit, photoUrl: url }));
                        }}
                      />
                    </label>
                    {credit.photoUrl && (
                      <button
                        type="button"
                        onClick={() => setCredit({ ...credit, photoUrl: '' })}
                        className="text-xs text-rose-600 hover:underline"
                      >
                        ছবি সরান
                      </button>
                    )}
                  </div>
                </div>
              </div>
            </div>

            <div className="pt-3">
              <button
                type="button"
                onClick={handleSaveCredit}
                disabled={savingCredit}
                className="px-6 py-2.5 bg-[#0B3D2E] hover:bg-[#163c32] text-[#C9A24B] font-bold rounded-xl text-sm transition-all shadow-md cursor-pointer flex items-center gap-2 disabled:opacity-50"
              >
                <Check className="w-4 h-4" />
                <span>{savingCredit ? 'সংরক্ষণ ও ক্লাউডে সিঙ্ক হচ্ছে...' : 'ফুটার ক্রেডিট সংরক্ষণ করুন'}</span>
              </button>
            </div>
          </div>
        )}

        {/* TAB 2: ADS NETWORK & LINKS */}
        {tab === 'ads' && (
          <div className="space-y-6">
            {/* Form for new/editing ad */}
            <div className="bg-stone-50 border border-stone-200 rounded-2xl p-4 sm:p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="font-bold text-sm text-[#0B3D2E]">
                  {editingAdId ? 'বিজ্ঞাপন স্লট সম্পাদনা' : 'নতুন বিজ্ঞাপন স্লট / লিংক যুক্ত করুন'}
                </h3>
                {editingAdId && (
                  <button
                    onClick={handleCancelEditAd}
                    className="text-xs text-stone-500 hover:text-stone-800 underline"
                  >
                    বাতিল করুন
                  </button>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-stone-700 mb-1">বিজ্ঞাপনের নাম / শিরোনাম</label>
                  <input
                    value={newAd.slotName || ''}
                    onChange={(e) => setNewAd({ ...newAd, slotName: e.target.value })}
                    placeholder="যেমন: Adsterra ব্যানার / Google Ads শীর্ষ"
                    className="w-full px-3 py-2 text-sm border bg-white rounded-xl outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-stone-700 mb-1">প্রোভাইডার</label>
                  <select
                    value={newAd.provider || 'adsterra'}
                    onChange={(e) => setNewAd({ ...newAd, provider: e.target.value as AdSlot['provider'] })}
                    className="w-full px-3 py-2 text-sm border bg-white rounded-xl outline-none"
                  >
                    <option value="adsterra">Adsterra</option>
                    <option value="google_ads">Google AdSense / Ads</option>
                    <option value="custom">Custom Banner / Affiliate</option>
                    <option value="other">Other Network</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-stone-700 mb-1">কোন পেইজে দেখাবে</label>
                  <select
                    value={newAd.page || 'all'}
                    onChange={(e) => setNewAd({ ...newAd, page: e.target.value })}
                    className="w-full px-3 py-2 text-sm border bg-white rounded-xl outline-none"
                  >
                    <option value="all">সকল পেইজ (All Pages)</option>
                    <option value="home">হোম পেইজ (Home)</option>
                    <option value="services">সেবাসমূহ পেইজ (Services)</option>
                    <option value="about">আমাদের সম্পর্কে পেইজ (About)</option>
                    <option value="gallery">গ্যালারি পেইজ (Gallery)</option>
                    <option value="contact">যোগাযোগ পেইজ (Contact)</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-stone-700 mb-1">অবস্থান (Position)</label>
                  <select
                    value={newAd.position || 'top'}
                    onChange={(e) => setNewAd({ ...newAd, position: e.target.value })}
                    className="w-full px-3 py-2 text-sm border bg-white rounded-xl outline-none"
                  >
                    <option value="top">শীর্ষে (Top)</option>
                    <option value="middle">মাঝখানে (Middle)</option>
                    <option value="bottom">নিচে (Bottom)</option>
                  </select>
                </div>

                <div className="col-span-1 sm:col-span-2">
                  <label className="block text-xs font-bold text-stone-700 mb-1">ক্লিক লিংক URL (Ad Link)</label>
                  <input
                    value={newAd.adLink || ''}
                    onChange={(e) => setNewAd({ ...newAd, adLink: e.target.value })}
                    placeholder="যেমন: https://your-affiliate-or-adsterra-direct-link.com"
                    className="w-full px-3 py-2 text-sm border bg-white rounded-xl outline-none"
                  />
                </div>

                <div className="col-span-1 sm:col-span-2">
                  <label className="block text-xs font-bold text-stone-700 mb-1">বিজ্ঞাপন স্ক্রিপ্ট বা HTML কোড (ঐচ্ছিক)</label>
                  <textarea
                    value={newAd.adCode || ''}
                    onChange={(e) => setNewAd({ ...newAd, adCode: e.target.value })}
                    placeholder="Adsterra / Google AdSense স্ক্রিপ্ট বা আইফ্রেম কোড পেস্ট করুন"
                    rows={3}
                    className="w-full px-3 py-2 text-xs font-mono border bg-white rounded-xl outline-none"
                  />
                </div>
              </div>

              <button
                onClick={handleSaveAd}
                className="px-5 py-2.5 bg-[#0B3D2E] hover:bg-[#163c32] text-[#C9A24B] font-bold rounded-xl text-xs sm:text-sm cursor-pointer shadow-sm transition-all"
              >
                {editingAdId ? 'বিজ্ঞাপন স্লট আপডেট করুন' : '+ বিজ্ঞাপন স্লট যুক্ত করুন'}
              </button>
            </div>

            {/* List of active ads */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <h4 className="font-bold text-sm text-stone-800">
                  সংরক্ষিত বিজ্ঞাপন স্লটসমূহ ({ads.length})
                </h4>
                {ads.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      requestConfirm({
                        title: 'সকল বিজ্ঞাপন মুছে ফেলা',
                        message: 'আপনি কি নিশ্চিত যে সকল বিজ্ঞাপন মুছে ফেলতে চান? এতে ওয়েবসাইটে কোনো বিজ্ঞাপন প্রদর্শিত হবে না।',
                        confirmText: 'হ্যাঁ, সব সরান',
                        onConfirm: async () => {
                          await clearAllAds();
                          showToast('সকল বিজ্ঞাপন সফলভাবে মুছে ফেলা হয়েছে এবং ক্লাউডে আপডেট হয়েছে।');
                        }
                      });
                    }}
                    className="px-3 py-1 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 rounded-xl text-xs font-bold transition-colors cursor-pointer"
                  >
                    সব বিজ্ঞাপন সরান
                  </button>
                )}
              </div>

              {ads.length === 0 ? (
                <div className="p-6 text-center text-xs text-stone-500 bg-stone-50 rounded-2xl border border-stone-200">
                  এখন কোনো বিজ্ঞাপন স্লট নেই। ওয়েবসাইটে কোনো ব্যানার বিজ্ঞাপন প্রদর্শিত হবে না। চাইলে নতুন বিজ্ঞাপন স্লট যুক্ত করতে পারেন।
                </div>
              ) : (
                ads.map((ad) => (
                  <div
                    key={ad.id}
                    className="flex flex-col sm:flex-row justify-between sm:items-center p-3.5 border border-stone-200 rounded-2xl bg-white gap-3 shadow-xs"
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-sm text-[#0B3D2E]">{ad.slotName}</span>
                        <span
                          className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                            ad.isEnabled ? 'bg-emerald-100 text-emerald-800' : 'bg-stone-200 text-stone-600'
                          }`}
                        >
                          {ad.isEnabled ? 'সক্রিয় (Active)' : 'নিষ্ক্রিয়'}
                        </span>
                        <span className="text-[10px] bg-amber-100 text-amber-900 px-2 py-0.5 rounded-full font-semibold">
                          {ad.provider}
                        </span>
                      </div>
                      <p className="text-xs text-stone-500 mt-1">
                        পেইজ: <strong>{ad.page}</strong> | অবস্থান: <strong>{ad.position}</strong>
                        {ad.adLink && <span className="ml-2 text-blue-600 truncate max-w-xs inline-block align-bottom">{ad.adLink}</span>}
                      </p>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        onClick={async () => {
                          const updated = ads.map((x) => (x.id === ad.id ? { ...x, isEnabled: !x.isEnabled } : x));
                          await saveAds(updated);
                          showToast(ad.isEnabled ? 'বিজ্ঞাপনটি বন্ধ করা হয়েছে।' : 'বিজ্ঞাপনটি চালু করা হয়েছে।');
                        }}
                        className="px-2.5 py-1 bg-stone-100 hover:bg-stone-200 rounded-lg text-xs font-bold text-stone-700 cursor-pointer"
                      >
                        {ad.isEnabled ? 'বন্ধ করুন' : 'চালু করুন'}
                      </button>
                      <button
                        onClick={() => handleEditAd(ad)}
                        className="px-2.5 py-1 bg-amber-100 hover:bg-amber-200 text-amber-900 rounded-lg text-xs font-bold cursor-pointer"
                      >
                        এডিট
                      </button>
                      <button
                        onClick={async () => {
                          await deleteAd(ad.id);
                          showToast(`"${ad.slotName}" বিজ্ঞাপনটি মুছে ফেলা হয়েছে এবং ক্লাউডে আপডেট হয়েছে।`);
                        }}
                        className="px-2.5 py-1 bg-rose-100 hover:bg-rose-200 text-rose-700 rounded-lg text-xs font-bold cursor-pointer"
                      >
                        মুছুন
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        )}

        {/* TAB 3: GLOBAL DATA MANAGEMENT */}
        {tab === 'global' && (
          <div className="space-y-6 text-xs sm:text-sm">
            <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-4 text-xs text-emerald-950">
              <strong>ডেভেলপার গ্লোবাল ম্যানেজমেন্ট:</strong> আপনি ওয়েবসাইটের সকল ডাটা (সাব-এডমিন একাউন্ট, হাজী নিবন্ধন, সেবাসমূহ, টিম মেম্বার, ফটো গ্যালারি, রিভিউ ও যোগাযোগ বার্তা) সরাসরি অনুমোদন, পেন্ডিং, এডিট বা ডিলিট করতে পারবেন।
            </div>

            {/* Sub-Admins & Employees (Developer Can View/Edit Passwords & Delete Sub-Admins) */}
            <section className="bg-purple-50/70 border border-purple-200 p-4 rounded-2xl space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="font-bold text-sm text-[#0B3D2E] flex items-center gap-2">
                  <UserCheck className="w-4 h-4 text-purple-700" />
                  <span>সাব-এডমিন ও কর্মচারী আইডি ({subAdmins.length}) — পাসওয়ার্ড দেখা, এডিট ও ডিলিট</span>
                </h3>
                <span className="text-[11px] font-semibold text-purple-800 bg-purple-100 px-2.5 py-0.5 rounded-full">
                  ডেভেলপার পূর্ণ নিয়ন্ত্রণ (পাসওয়ার্ড দেখা, এডিট ও ডিলিট)
                </span>
              </div>
              {subAdmins.length === 0 ? (
                <p className="text-xs text-stone-500 bg-white p-3 rounded-xl border border-stone-200">
                  এখন কোনো সাব-এডমিন বা কর্মচারী আইডি নিবন্ধিত নেই।
                </p>
              ) : (
                <div className="max-h-72 overflow-y-auto space-y-2 pr-1">
                  {subAdmins.map((sub) => {
                    const isEmp = sub.role === 'employee' || String(sub.id || '').startsWith('emp-');
                    const actualPassword = sub.password || sub.initialPassword || '';
                    const isPassVisible = !!showStaffPassMap[sub.id];
                    const isEditingThisPass = editingPassSubId === sub.id;

                    return (
                      <div key={sub.id} className="bg-white border border-purple-200/80 rounded-xl p-3 text-xs space-y-2">
                        <div className="flex flex-wrap justify-between items-center gap-2">
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="font-bold text-stone-900">{sub.englishName}</span>
                              <span
                                className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                  isEmp ? 'bg-blue-100 text-blue-800' : 'bg-purple-100 text-purple-900'
                                }`}
                              >
                                {isEmp ? 'কর্মচারী আইডি' : 'সাব-এডমিন'}
                              </span>
                              {sub.isPasswordChanged && (
                                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-900">
                                  পাসওয়ার্ড পরিবর্তিত
                                </span>
                              )}
                            </div>
                            <p className="text-[11px] text-stone-500 mt-0.5">
                              ইউজার আইডি: <strong className="font-mono text-stone-700">{sub.username || sub.email}</strong> | ইমেইল: {sub.email} | তৈরি: {sub.createdAt || 'N/A'}
                            </p>
                          </div>

                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={() => {
                                if (isEditingThisPass) {
                                  setEditingPassSubId(null);
                                  setEditingPassValue('');
                                } else {
                                  setEditingPassSubId(sub.id);
                                  setEditingPassValue(actualPassword);
                                }
                              }}
                              className="px-2.5 py-1 bg-amber-100 hover:bg-amber-200 text-amber-950 rounded-lg font-bold flex items-center gap-1 cursor-pointer"
                            >
                              <Edit2 className="w-3.5 h-3.5" />
                              <span>{isEditingThisPass ? 'বাতিল' : 'পাসওয়ার্ড এডিট'}</span>
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                requestConfirm({
                                  title: isEmp ? 'কর্মচারী আইডি মুছে ফেলা' : 'সাব-এডমিন একাউন্ট মুছে ফেলা (ডেভেলপার)',
                                  message: `ডেভেলপার হিসেবে আপনি কি নিশ্চিতভাবে "${sub.englishName}" (${sub.username || sub.email}) একাউন্টটি ডিলিট করতে চান?`,
                                  confirmText: 'হ্যাঁ, ডিলিট করুন',
                                  onConfirm: () => deleteSubAdmin(sub.id)
                                })
                              }
                              className="px-2.5 py-1 bg-rose-100 hover:bg-rose-200 text-rose-700 rounded-lg font-bold flex items-center gap-1 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              <span>ডিলিট</span>
                            </button>
                          </div>
                        </div>

                        {/* Developer Password View & Inline Edit Bar */}
                        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-stone-100">
                          {isEditingThisPass ? (
                            <div className="flex flex-wrap items-center gap-2 w-full">
                              <div className="flex items-center gap-1.5 flex-1 min-w-[200px]">
                                <KeyRound className="w-3.5 h-3.5 text-amber-700 shrink-0" />
                                <input
                                  type="text"
                                  value={editingPassValue}
                                  onChange={(e) => setEditingPassValue(e.target.value)}
                                  placeholder="নতুন পাসওয়ার্ড লিখুন (কমপক্ষে ৬ অক্ষর)"
                                  className="flex-1 px-2.5 py-1.5 text-xs font-mono font-bold text-emerald-900 bg-stone-50 border border-amber-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-400"
                                />
                              </div>
                              <button
                                type="button"
                                onClick={() => {
                                  const trimmed = editingPassValue.trim();
                                  if (trimmed.length < 6) {
                                    showToast('পাসওয়ার্ড কমপক্ষে ৬ অক্ষরের হতে হবে।');
                                    return;
                                  }
                                  updateSubAdmin({
                                    ...sub,
                                    password: trimmed
                                  });
                                  setEditingPassSubId(null);
                                  setEditingPassValue('');
                                }}
                                className="px-3 py-1.5 bg-emerald-700 hover:bg-emerald-800 text-white rounded-lg font-bold flex items-center gap-1 cursor-pointer"
                              >
                                <Save className="w-3.5 h-3.5" />
                                <span>সংরক্ষণ</span>
                              </button>
                            </div>
                          ) : (
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-[11px] text-stone-500 font-semibold flex items-center gap-1">
                                <KeyRound className="w-3.5 h-3.5 text-purple-600" />
                                <span>বর্তমান পাসওয়ার্ড:</span>
                              </span>
                              <span className="font-mono font-bold text-emerald-900 bg-emerald-50 px-2.5 py-0.5 rounded-md border border-emerald-200">
                                {isPassVisible ? (actualPassword || 'নেই') : '••••••••'}
                              </span>
                              <button
                                type="button"
                                onClick={() =>
                                  setShowStaffPassMap((prev) => ({ ...prev, [sub.id]: !prev[sub.id] }))
                                }
                                className="p-1 text-stone-500 hover:text-stone-800 bg-stone-100 hover:bg-stone-200 rounded-md cursor-pointer"
                                title={isPassVisible ? 'পাসওয়ার্ড লুকান' : 'পাসওয়ার্ড দেখুন'}
                              >
                                {isPassVisible ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  if (!actualPassword) return;
                                  try {
                                    navigator.clipboard.writeText(actualPassword);
                                    showToast(`"${sub.englishName}" এর পাসওয়ার্ড কপি করা হয়েছে!`);
                                  } catch {
                                    showToast(`পাসওয়ার্ড: ${actualPassword}`);
                                  }
                                }}
                                className="p-1 text-stone-500 hover:text-stone-800 bg-stone-100 hover:bg-stone-200 rounded-md cursor-pointer"
                                title="পাসওয়ার্ড কপি করুন"
                              >
                                <Copy className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>

            {/* Inquiries / Haji */}
            <section className="bg-stone-50 border border-stone-200 p-4 rounded-2xl space-y-2">
              <h3 className="font-bold text-sm text-[#0B3D2E]">
                হাজী নিবন্ধন ও আবেদন ({inquiries.length})
              </h3>
              <div className="max-h-60 overflow-y-auto space-y-1.5 pr-1">
                {inquiries.slice(0, 30).map((i) => (
                  <div key={i.id} className="flex justify-between items-center bg-white border border-stone-200 rounded-xl p-2.5 text-xs">
                    <div>
                      <span className="font-bold text-stone-800">{i.name}</span>
                      <span className="text-stone-500 ml-2">({i.phone})</span>
                      <span className={`ml-2 px-1.5 py-0.5 rounded-full text-[10px] font-bold ${i.status === 'approved' ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'}`}>
                        {i.status}
                      </span>
                    </div>
                    <div className="flex gap-1 shrink-0">
                      <button onClick={() => updateInquiryStatus(i.id, 'approved')} className="px-2 py-1 bg-emerald-100 hover:bg-emerald-200 text-emerald-900 rounded-lg font-bold">Approve</button>
                      <button onClick={() => updateInquiryStatus(i.id, 'pending')} className="px-2 py-1 bg-amber-100 hover:bg-amber-200 text-amber-900 rounded-lg font-bold">Pending</button>
                      <button onClick={() => openInquiryModal(i)} className="px-2 py-1 bg-stone-100 hover:bg-stone-200 rounded-lg font-bold">Edit</button>
                      <button onClick={() => deleteInquiry(i.id)} className="px-2 py-1 bg-rose-100 hover:bg-rose-200 text-rose-700 rounded-lg font-bold">Delete</button>
                    </div>
                  </div>
                ))}
              </div>
            </section>

            {/* Services */}
            <section className="bg-stone-50 border border-stone-200 p-4 rounded-2xl space-y-2">
              <h3 className="font-bold text-sm text-[#0B3D2E]">
                সেবাসমূহ ({services.length})
              </h3>
              <div className="space-y-1.5">
                {services.map((s) => (
                  <div key={s.id} className="flex justify-between items-center bg-white border border-stone-200 rounded-xl p-2.5 text-xs">
                    <div>
                      <span className="font-bold text-stone-800">{s.title}</span>
                      <span className={`ml-2 px-1.5 py-0.5 rounded-full text-[10px] font-bold ${s.isApproved ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'}`}>
                        {s.isApproved ? 'Approved' : 'Pending'}
                      </span>
                    </div>
                    <div className="flex gap-1 shrink-0">
                      <button onClick={() => toggleServiceApproval(s.id)} className="px-2 py-1 bg-stone-100 hover:bg-stone-200 rounded-lg font-bold">
                        {s.isApproved ? 'Unapprove' : 'Approve'}
                      </button>
                      <button onClick={() => openServiceModal(s)} className="px-2 py-1 bg-stone-100 hover:bg-stone-200 rounded-lg font-bold">Edit</button>
                      <button onClick={() => deleteService(s.id)} className="px-2 py-1 bg-rose-100 hover:bg-rose-200 text-rose-700 rounded-lg font-bold">Delete</button>
                    </div>
                  </div>
                ))}
              </div>
            </section>

            {/* Team Members */}
            <section className="bg-stone-50 border border-stone-200 p-4 rounded-2xl space-y-2">
              <h3 className="font-bold text-sm text-[#0B3D2E]">
                পরিচালনা পর্ষদ ও সদস্য ({teamMembers.length})
              </h3>
              <div className="space-y-1.5">
                {teamMembers.map((m) => (
                  <div key={m.id} className="flex justify-between items-center bg-white border border-stone-200 rounded-xl p-2.5 text-xs">
                    <div>
                      <span className="font-bold text-stone-800">{m.name}</span>
                      <span className="text-stone-500 ml-1">({m.role})</span>
                      <span className={`ml-2 px-1.5 py-0.5 rounded-full text-[10px] font-bold ${m.isApproved ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'}`}>
                        {m.isApproved ? 'Approved' : 'Pending'}
                      </span>
                    </div>
                    <div className="flex gap-1 shrink-0">
                      <button onClick={() => toggleTeamApproval(m.id)} className="px-2 py-1 bg-stone-100 hover:bg-stone-200 rounded-lg font-bold">
                        {m.isApproved ? 'Unapprove' : 'Approve'}
                      </button>
                      <button onClick={() => openTeamModal(m)} className="px-2 py-1 bg-stone-100 hover:bg-stone-200 rounded-lg font-bold">Edit</button>
                      <button onClick={() => deleteTeamMember(m.id)} className="px-2 py-1 bg-rose-100 hover:bg-rose-200 text-rose-700 rounded-lg font-bold">Delete</button>
                    </div>
                  </div>
                ))}
              </div>
            </section>

            {/* Gallery Items */}
            <section className="bg-stone-50 border border-stone-200 p-4 rounded-2xl space-y-2">
              <h3 className="font-bold text-sm text-[#0B3D2E]">
                ফটো গ্যালারি ({galleryItems.length})
              </h3>
              <div className="space-y-1.5">
                {galleryItems.map((g) => (
                  <div key={g.id} className="flex justify-between items-center bg-white border border-stone-200 rounded-xl p-2.5 text-xs">
                    <div className="flex items-center gap-2">
                      {g.image && <img src={g.image} alt={g.title} className="w-8 h-8 rounded-lg object-cover" />}
                      <span className="font-bold text-stone-800">{g.title}</span>
                      <span className={`ml-1 px-1.5 py-0.5 rounded-full text-[10px] font-bold ${g.isApproved ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'}`}>
                        {g.isApproved ? 'Approved' : 'Pending'}
                      </span>
                    </div>
                    <div className="flex gap-1 shrink-0">
                      <button onClick={() => toggleGalleryApproval(g.id)} className="px-2 py-1 bg-stone-100 hover:bg-stone-200 rounded-lg font-bold">
                        {g.isApproved ? 'Unapprove' : 'Approve'}
                      </button>
                      <button onClick={() => openGalleryModal(g)} className="px-2 py-1 bg-stone-100 hover:bg-stone-200 rounded-lg font-bold">Edit</button>
                      <button onClick={() => deleteGalleryItem(g.id)} className="px-2 py-1 bg-rose-100 hover:bg-rose-200 text-rose-700 rounded-lg font-bold">Delete</button>
                    </div>
                  </div>
                ))}
              </div>
            </section>

            {/* Reviews */}
            <section className="bg-stone-50 border border-stone-200 p-4 rounded-2xl space-y-2">
              <h3 className="font-bold text-sm text-[#0B3D2E]">
                রিভিউ ও হাজীদের মন্তব্য ({reviews.length})
              </h3>
              <div className="space-y-1.5">
                {reviews.map((r) => (
                  <div key={r.id} className="flex justify-between items-center bg-white border border-stone-200 rounded-xl p-2.5 text-xs">
                    <div>
                      <span className="font-bold text-stone-800">{r.name}</span>
                      <span className={`ml-2 px-1.5 py-0.5 rounded-full text-[10px] font-bold ${r.isApproved ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'}`}>
                        {r.isApproved ? 'Approved' : 'Pending'}
                      </span>
                    </div>
                    <div className="flex gap-1 shrink-0">
                      <button onClick={() => toggleReviewApproval(r.id)} className="px-2 py-1 bg-stone-100 hover:bg-stone-200 rounded-lg font-bold">
                        {r.isApproved ? 'Unapprove' : 'Approve'}
                      </button>
                      <button onClick={() => openReviewModal(r)} className="px-2 py-1 bg-stone-100 hover:bg-stone-200 rounded-lg font-bold">Edit</button>
                      <button onClick={() => deleteReview(r.id)} className="px-2 py-1 bg-rose-100 hover:bg-rose-200 text-rose-700 rounded-lg font-bold">Delete</button>
                    </div>
                  </div>
                ))}
              </div>
            </section>

            {/* Messages */}
            <section className="bg-stone-50 border border-stone-200 p-4 rounded-2xl space-y-2">
              <h3 className="font-bold text-sm text-[#0B3D2E]">
                যোগাযোগ বার্তা ({contactMessages.length})
              </h3>
              <div className="space-y-1.5">
                {contactMessages.map((msg) => (
                  <div key={msg.id} className="flex justify-between items-center bg-white border border-stone-200 rounded-xl p-2.5 text-xs">
                    <div>
                      <span className="font-bold text-stone-800">{msg.name}</span>
                      <span className="text-stone-500 ml-2">({msg.phone || msg.email})</span>
                      <p className="text-stone-600 text-[11px] truncate max-w-sm">{msg.message}</p>
                    </div>
                    <div className="flex gap-1 shrink-0">
                      <button onClick={() => deleteMessage(msg.id)} className="px-2 py-1 bg-rose-100 hover:bg-rose-200 text-rose-700 rounded-lg font-bold">Delete</button>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          </div>
        )}

        {/* TAB 4: CODE SOURCE VIEWER & GITHUB SYNC */}
        {tab === 'source' && <DeveloperCodeSourceTab />}

        {/* TAB 5: PASSWORD CHANGE */}
        {tab === 'password' && (
          <div className="space-y-3.5 max-w-md">
            <p className="text-xs text-stone-500">
              ডেভেলপারের নতুন পাসওয়ার্ড সেট করতে নিচে বর্তমান পাসওয়ার্ড ও নতুন পাসওয়ার্ড দিন। শুধুমাত্র সল্টেড SHA-256 হ্যাশ সংরক্ষিত থাকে।
            </p>
            <div>
              <label className="block text-xs font-bold text-stone-700 mb-1">বর্তমান পাসওয়ার্ড</label>
              <input
                type="password"
                value={cur}
                onChange={(e) => setCur(e.target.value)}
                placeholder="বর্তমান পাসওয়ার্ড দিন"
                className="w-full px-3.5 py-2 text-sm border border-stone-200 rounded-xl outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-stone-700 mb-1">নতুন পাসওয়ার্ড</label>
              <input
                type="password"
                value={next}
                onChange={(e) => setNext(e.target.value)}
                placeholder="নতুন পাসওয়ার্ড (কমপক্ষে ৪ অক্ষর)"
                className="w-full px-3.5 py-2 text-sm border border-stone-200 rounded-xl outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-stone-700 mb-1">নতুন পাসওয়ার্ড নিশ্চিতকরণ</label>
              <input
                type="password"
                value={confirm}
                onChange={(e) => setConfirm(e.target.value)}
                placeholder="নতুন পাসওয়ার্ড পুনরায় লিখুন"
                className="w-full px-3.5 py-2 text-sm border border-stone-200 rounded-xl outline-none"
              />
            </div>
            <button
              onClick={async () => {
                if (next !== confirm || next.length < 4) {
                  showToast('নতুন পাসওয়ার্ড মিলছে না বা খুব ছোট (কমপক্ষে ৪ অক্ষর)।');
                  return;
                }
                const ok = await developerChangePassword(cur, next);
                showToast(ok ? 'পাসওয়ার্ড সফলভাবে পরিবর্তন হয়েছে।' : 'বর্তমান পাসওয়ার্ড ভুল হয়েছে।');
                if (ok) {
                  setCur('');
                  setNext('');
                  setConfirm('');
                }
              }}
              className="px-5 py-2.5 bg-[#0B3D2E] hover:bg-[#163c32] text-[#C9A24B] font-bold rounded-xl text-sm transition-all shadow-md cursor-pointer"
            >
              পাসওয়ার্ড পরিবর্তন করুন
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
