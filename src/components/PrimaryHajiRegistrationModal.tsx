import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import {
  X,
  User,
  Phone,
  Lock,
  Eye,
  EyeOff,
  Compass,
  Sparkles,
  ShieldCheck,
  CheckCircle2,
  AlertCircle,
  ArrowRight,
  UserCheck,
  Clock,
  MapPin
} from 'lucide-react';
import { useAdmin } from '../context/AdminContext';

interface PrimaryHajiRegistrationModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const toAsciiDigits = (val: string) =>
  val.replace(/[০-৯]/g, (d) => String('০১২৩৪৫৬৭৮৯'.indexOf(d)));

export const PrimaryHajiRegistrationModal: React.FC<PrimaryHajiRegistrationModalProps> = ({
  isOpen,
  onClose
}) => {
  const { inquiries, addInquiry, showToast } = useAdmin();

  const [packageType, setPackageType] = useState<'hajj' | 'umrah' | ''>('umrah');
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [address, setAddress] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submittedRecord, setSubmittedRecord] = useState<{
    name: string;
    phone: string;
    address: string;
    packageLabel: string;
    ref: string;
  } | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', handleEsc);
    return () => document.removeEventListener('keydown', handleEsc);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const resetForm = () => {
    setError(null);
    setName('');
    setPhone('');
    setPassword('');
    setAddress('');
    setPackageType('umrah');
    setShowPass(false);
  };

  const handleClose = () => {
    resetForm();
    setSubmittedRecord(null);
    onClose();
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const cleanName = name.trim();
    const cleanPhoneRaw = toAsciiDigits(phone.trim()).replace(/\s+/g, '');
    const phoneDigits = cleanPhoneRaw.replace(/[^0-9]/g, '');
    const cleanPass = password.trim();
    const cleanAddress = address.trim();

    if (!packageType) {
      setError('অনুগ্রহ করে নিবন্ধনের ধরণ (পবিত্র হজ্ব ২০২৬ অথবা পবিত্র ওমরাহ্) নির্বাচন করুন।');
      return;
    }
    if (!cleanName) {
      setError('অনুগ্রহ করে হাজীর পূর্ণ নাম লিখুন।');
      return;
    }
    if (phoneDigits.length < 11) {
      setError('অনুগ্রহ করে সঠিক ১১ ডিজিটের মোবাইল নম্বর দিন (যেমন: 017xxxxxxxx বা ০১৭৮৮...)।');
      return;
    }
    if (!cleanPass || cleanPass.length < 4) {
      setError('লগইন পাসওয়ার্ড কমপক্ষে ৪ অক্ষরের হতে হবে।');
      return;
    }

    const existing = inquiries.find((inq) => {
      const inqDigits = toAsciiDigits(inq.phone || '').replace(/[^0-9]/g, '');
      return inqDigits && phoneDigits && (inqDigits === phoneDigits || inq.phone === cleanPhoneRaw);
    });

    if (existing) {
      if (existing.status === 'approved') {
        setError(
          'এই মোবাইল নম্বরে ইতিমধ্যে একটি অনুমোদিত হাজী একাউন্ট রয়েছে! আপনি সরাসরি লগইন করতে পারেন।'
        );
      } else {
        setError(
          'এই মোবাইল নম্বরে ইতিমধ্যে একটি প্রাথমিক রেজিস্ট্রেশন জমা রয়েছে যা অ্যাডমিন অনুমোদনের অপেক্ষায় আছে।'
        );
      }
      return;
    }

    setIsSubmitting(true);
    const ref = `PRIM-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`;
    const packageLabel =
      packageType === 'umrah' ? 'পবিত্র ওমরাহ্ প্রাথমিক নিবন্ধন' : 'পবিত্র হজ্ব ২০২৬ প্রাথমিক নিবন্ধন';

    addInquiry({
      name: cleanName,
      nameBn: cleanName,
      phone: phoneDigits,
      email: `${phoneDigits}@muttaqi.haji`,
      presentAddress: cleanAddress || undefined,
      serviceId: 'primary-haji-registration',
      serviceName: packageLabel,
      registrationType: 'primary_haji',
      registrationRef: ref,
      hajiUserId: phoneDigits,
      hajiPassword: cleanPass,
      travelers: '1',
      status: 'pending',
      adminNotes: `হোমপেজ থেকে প্রাথমিক অনলাইন আবেদন। লগইন পাসওয়ার্ড: ${cleanPass}`,
      message: `হাজী প্রাথমিক রেজিস্ট্রেশন — সেবা: ${packageType === 'umrah' ? 'পবিত্র ওমরাহ্' : 'পবিত্র হজ্ব ২০২৬'}${cleanAddress ? ` | ঠিকানা: ${cleanAddress}` : ''}`
    });

    setTimeout(() => {
      setIsSubmitting(false);
      setSubmittedRecord({
        name: cleanName,
        phone: phone.trim(),
        address: cleanAddress,
        packageLabel: packageType === 'umrah' ? 'পবিত্র ওমরাহ্' : 'পবিত্র হজ্ব ২০২৬',
        ref
      });
      resetForm();
      showToast('আলহামদুলিল্লাহ! আপনার প্রাথমিক হাজী রেজিস্ট্রেশন সফলভাবে জমা হয়েছে।');
    }, 300);
  };

  const modalContent = (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center bg-black/65 backdrop-blur-xs p-3 sm:p-4 overflow-y-auto animate-in fade-in duration-150"
      onClick={handleClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="primary-haji-modal-title"
    >
      <div
        className="bg-white rounded-3xl max-w-2xl w-full overflow-hidden shadow-2xl border border-[#C9A24B]/40 relative my-auto animate-in zoom-in-95 duration-150"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Emerald-Gold Header */}
        <div className="bg-gradient-to-r from-[#0B3D2E] via-[#0B3D2E] to-[#0B3D2E] px-5 py-4 sm:px-6 text-white flex items-center justify-between gap-3 border-b-2 border-[#C9A24B]/60">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-[#C9A24B]/20 border border-[#C9A24B]/50 flex items-center justify-center shrink-0">
              <UserCheck className="w-5 h-5 text-[#C9A24B]" />
            </div>
            <div className="min-w-0">
              <h3 id="primary-haji-modal-title" className="text-lg sm:text-xl font-bold text-white leading-tight truncate">
                হাজী প্রাথমিক রেজিস্ট্রেশন
              </h3>
              <p className="text-xs text-emerald-100/80">
                Primary Haji Registration
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleClose}
            aria-label="বন্ধ করুন"
            className="p-2 rounded-full bg-white/10 hover:bg-white/20 text-white transition-colors cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 sm:p-7 max-h-[82vh] overflow-y-auto">
          {submittedRecord ? (
            <div className="text-center py-3 space-y-5">
              <div className="w-16 h-16 rounded-full bg-emerald-50 border border-emerald-200 text-[#0B3D2E] flex items-center justify-center mx-auto">
                <CheckCircle2 className="w-9 h-9 text-[#0B3D2E]" />
              </div>

              <div>
                <h4 className="text-2xl font-bold text-[#0B3D2E]">
                  আলহামদুলিল্লাহ! আপনার আবেদন জমা হয়েছে
                </h4>
                <p className="text-sm text-[#4F5D57] mt-1">
                  সম্মানিত হাজী <strong className="text-[#0B3D2E]">{submittedRecord.name}</strong>, আপনার প্রাথমিক তথ্য সফলভাবে গ্রহণ করা হয়েছে।
                </p>
              </div>

              <div className="bg-[#FAFBF9] border border-[#E3E7E2] rounded-2xl p-4 sm:p-5 text-left max-w-lg mx-auto space-y-2.5 text-xs sm:text-sm">
                <div className="flex items-center justify-between gap-2 pb-2 border-b border-[#E3E7E2]">
                  <span className="text-[#4F5D57]">ট্র্যাকিং রেফারেন্স</span>
                  <span className="font-mono font-bold text-[#0B3D2E] tabular-nums">{submittedRecord.ref}</span>
                </div>
                <div className="flex items-center justify-between gap-2 pb-2 border-b border-[#E3E7E2]">
                  <span className="text-[#4F5D57]">মোবাইল নম্বর (লগইন আইডি)</span>
                  <span className="font-mono font-semibold text-[#0B3D2E] tabular-nums">{submittedRecord.phone}</span>
                </div>
                <div className="flex items-center justify-between gap-2 pb-2 border-b border-[#E3E7E2]">
                  <span className="text-[#4F5D57]">নিবন্ধনের ধরণ</span>
                  <span className="font-semibold text-[#0B3D2E]">{submittedRecord.packageLabel}</span>
                </div>
                {submittedRecord.address && (
                  <div className="flex items-start justify-between gap-3 pb-2 border-b border-[#E3E7E2]">
                    <span className="text-[#4F5D57] shrink-0">ঠিকানা</span>
                    <span className="font-medium text-[#0B3D2E] text-right">{submittedRecord.address}</span>
                  </div>
                )}
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[#4F5D57]">বর্তমান স্ট্যাটাস</span>
                  <span className="font-semibold text-[#8B6B23] inline-flex items-center gap-1 text-xs">
                    <Clock className="w-3.5 h-3.5" />
                    অ্যাডমিন অনুমোদনের অপেক্ষায়
                  </span>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
                <button
                  type="button"
                  onClick={() => setSubmittedRecord(null)}
                  className="px-5 py-2.5 rounded-xl border border-[#D8DED7] bg-white hover:bg-[#FAFBF9] text-[#0B3D2E] text-xs sm:text-sm font-semibold transition-colors cursor-pointer"
                >
                  নতুন আরেকটি রেজিস্ট্রেশন
                </button>
                <button
                  type="button"
                  onClick={handleClose}
                  className="px-6 py-2.5 rounded-xl bg-[#0B3D2E] hover:bg-[#0B3D2E] text-[#C9A24B] text-xs sm:text-sm font-bold transition-colors cursor-pointer"
                >
                  ঠিক আছে
                </button>
              </div>
            </div>
          ) : (
            <form onSubmit={handleSubmit} autoComplete="off" className="space-y-4 sm:space-y-5">
              {error && (
                <div className="p-3.5 bg-rose-50 border border-rose-200 rounded-2xl text-xs text-rose-800 flex items-start gap-2.5">
                  <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                  <span className="leading-relaxed font-medium">{error}</span>
                </div>
              )}

              {/* Package Selection Segment */}
              <div>
                <label className="block text-xs font-bold text-stone-700 mb-1.5">
                  নিবন্ধনের ধরণ নির্বাচন করুন *
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => setPackageType('hajj')}
                    className={`p-3 rounded-2xl border text-left flex items-center gap-2.5 transition-all cursor-pointer ${
                      packageType === 'hajj'
                        ? 'border-emerald-600 bg-emerald-50/70 text-emerald-950 font-bold shadow-xs'
                        : 'border-stone-200 bg-stone-50 text-stone-600 hover:bg-stone-100'
                    }`}
                  >
                    <Compass className={`w-4 h-4 shrink-0 ${packageType === 'hajj' ? 'text-emerald-700' : 'text-stone-400'}`} />
                    <div className="min-w-0">
                      <div className="text-xs sm:text-sm leading-tight">পবিত্র হজ্ব ২০২৬</div>
                      <span className="text-[10px] text-stone-500 font-normal">হজ্ব কাফেলা বুকিং</span>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => setPackageType('umrah')}
                    className={`p-3 rounded-2xl border text-left flex items-center gap-2.5 transition-all cursor-pointer ${
                      packageType === 'umrah'
                        ? 'border-emerald-600 bg-emerald-50/70 text-emerald-950 font-bold shadow-xs'
                        : 'border-stone-200 bg-stone-50 text-stone-600 hover:bg-stone-100'
                    }`}
                  >
                    <Sparkles className={`w-4 h-4 shrink-0 ${packageType === 'umrah' ? 'text-emerald-700' : 'text-stone-400'}`} />
                    <div className="min-w-0">
                      <div className="text-xs sm:text-sm leading-tight">পবিত্র ওমরাহ্</div>
                      <span className="text-[10px] text-stone-500 font-normal">চলতি কাফেলা বুকিং</span>
                    </div>
                  </button>
                </div>
              </div>

              {/* Main Fields */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {/* 1. Full Name */}
                <div className="sm:col-span-2">
                  <label className="text-xs font-bold text-stone-700 mb-1 flex items-center justify-between gap-2">
                    <span>১. হাজীর পূর্ণ নাম (Full Name) *</span>
                    <span className="text-[10px] text-stone-400 font-normal">জাতীয় পরিচয়পত্র বা পাসপোর্ট অনুযায়ী</span>
                  </label>
                  <div className="relative">
                    <User className="w-4 h-4 text-stone-400 absolute left-3.5 top-3 pointer-events-none" />
                    <input
                      type="text"
                      required
                      name="haji_modal_fullname_nosave"
                      autoComplete="off"
                      data-lpignore="true"
                      data-1p-ignore="true"
                      data-bwignore="true"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="যেমন: মো: আব্দুল্লাহ বা Alhaj Md. Abdullah"
                      className="w-full pl-10 pr-3.5 py-2.5 text-xs sm:text-sm rounded-xl border border-stone-300 focus:outline-hidden focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 bg-white"
                    />
                  </div>
                </div>

                {/* 2. Mobile Number */}
                <div>
                  <label className="text-xs font-bold text-stone-700 mb-1 flex items-center justify-between gap-2">
                    <span>২. মোবাইল নম্বর (Mobile No.) *</span>
                    <span className="text-[10px] text-stone-400 font-normal">লগইন ইউজার আইডি</span>
                  </label>
                  <div className="relative">
                    <Phone className="w-4 h-4 text-stone-400 absolute left-3.5 top-3 pointer-events-none" />
                    <input
                      type="tel"
                      required
                      name="haji_modal_phone_nosave"
                      autoComplete="off"
                      data-lpignore="true"
                      data-1p-ignore="true"
                      data-bwignore="true"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="017xxxxxxxx বা ০১৭৮৮..."
                      className="w-full pl-10 pr-3.5 py-2.5 text-xs sm:text-sm rounded-xl border border-stone-300 focus:outline-hidden focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 bg-white font-mono"
                    />
                  </div>
                </div>

                {/* 3. Login Password */}
                <div>
                  <label className="text-xs font-bold text-stone-700 mb-1 flex items-center justify-between gap-2">
                    <span>৩. লগইন পাসওয়ার্ড (Password) *</span>
                    <span className="text-[10px] text-stone-400 font-normal">লগইনের জন্য মনে রাখুন</span>
                  </label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-stone-400 absolute left-3.5 top-3 pointer-events-none" />
                    <input
                      type={showPass ? 'text' : 'password'}
                      required
                      name="haji_modal_pwd_nosave"
                      autoComplete="new-password"
                      data-lpignore="true"
                      data-1p-ignore="true"
                      data-bwignore="true"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="কমপক্ষে ৪-৬ অক্ষর"
                      className="w-full pl-10 pr-10 py-2.5 text-xs sm:text-sm rounded-xl border border-stone-300 focus:outline-hidden focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 bg-white font-mono"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPass(!showPass)}
                      className="absolute right-3 top-2.5 text-stone-400 hover:text-stone-700 cursor-pointer"
                      title={showPass ? 'পাসওয়ার্ড লুকান' : 'পাসওয়ার্ড দেখুন'}
                    >
                      {showPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                {/* Optional Address Field (keeps admin address view useful too) */}
                <div className="sm:col-span-2">
                  <label className="text-xs font-bold text-stone-700 mb-1 flex items-center justify-between gap-2">
                    <span>৪. ঠিকানা (Address)</span>
                    <span className="text-[10px] text-stone-400 font-normal">ঐচ্ছিক</span>
                  </label>
                  <div className="relative">
                    <MapPin className="w-4 h-4 text-stone-400 absolute left-3.5 top-3 pointer-events-none" />
                    <input
                      type="text"
                      name="haji_modal_address_nosave"
                      autoComplete="off"
                      value={address}
                      onChange={(e) => setAddress(e.target.value)}
                      placeholder="গ্রাম/মহল্লা, থানা, জেলা"
                      className="w-full pl-10 pr-3.5 py-2.5 text-xs sm:text-sm rounded-xl border border-stone-300 focus:outline-hidden focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 bg-white"
                    />
                  </div>
                </div>
              </div>

              {/* Information Note */}
              <div className="p-3.5 bg-emerald-50/60 border border-emerald-200 rounded-2xl text-[11px] sm:text-xs text-emerald-950 flex items-start gap-2.5">
                <ShieldCheck className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
                <p className="leading-snug">
                  নিবন্ধন সফল হলে আবেদনটি অ্যাডমিন প্যানেলে জমা হবে। অ্যাডমিন <strong>যাচাই ও অনুমোদন (Approve)</strong> করার সাথে সাথে আপনি আপনার দেওয়া মোবাইল নম্বর ও পাসওয়ার্ড দিয়ে ওয়েবসাইটে লগইন করতে পারবেন।
                </p>
              </div>

              {/* Submit Button */}
              <div className="pt-1">
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="w-full py-3.5 px-6 bg-gradient-to-r from-[#0B3D2E] via-[#14372e] to-[#0B3D2E] hover:from-[#183d34] hover:to-[#183d34] disabled:opacity-60 text-[#C9A24B] font-bold text-sm sm:text-base rounded-2xl shadow-md transition-all active:scale-[0.99] cursor-pointer flex items-center justify-center gap-2 border border-[#C9A24B]/50"
                >
                  {isSubmitting ? (
                    <>
                      <div className="w-4 h-4 border-2 border-[#C9A24B] border-t-transparent rounded-full animate-spin" />
                      <span>আবেদন জমা হচ্ছে...</span>
                    </>
                  ) : (
                    <>
                      <CheckCircle2 className="w-5 h-5 text-[#C9A24B]" />
                      <span>প্রাথমিক রেজিস্ট্রেশন সম্পন্ন করুন</span>
                      <ArrowRight className="w-4 h-4" />
                    </>
                  )}
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );

  return typeof document !== 'undefined'
    ? createPortal(modalContent, document.body)
    : modalContent;
};
