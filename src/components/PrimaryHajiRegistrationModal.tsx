import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { X, User, Phone, MapPin, CheckCircle2, AlertCircle, UserCheck, Send } from 'lucide-react';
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
  const { addInquiry, showToast } = useAdmin();

  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submittedRecord, setSubmittedRecord] = useState<{
    name: string;
    phone: string;
    address: string;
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

  const handleClose = () => {
    setError(null);
    setSubmittedRecord(null);
    setName('');
    setPhone('');
    setAddress('');
    onClose();
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const cleanName = name.trim();
    const cleanPhoneRaw = toAsciiDigits(phone.trim()).replace(/\s+/g, '');
    const phoneDigits = cleanPhoneRaw.replace(/[^0-9]/g, '');
    const cleanAddress = address.trim();

    if (!cleanName) {
      setError('অনুগ্রহ করে হাজীর নাম লিখুন।');
      return;
    }
    if (phoneDigits.length < 11) {
      setError('অনুগ্রহ করে সঠিক ১১ ডিজিটের মোবাইল নম্বর দিন (যেমন: 017xxxxxxxx)।');
      return;
    }
    if (!cleanAddress) {
      setError('অনুগ্রহ করে ঠিকানা লিখুন।');
      return;
    }

    setIsSubmitting(true);
    const ref = `PRIM-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`;

    addInquiry({
      name: cleanName,
      nameBn: cleanName,
      phone: phoneDigits,
      presentAddress: cleanAddress,
      serviceId: 'primary-haji-registration',
      serviceName: 'Primary Haji Registration',
      registrationType: 'primary_haji',
      registrationRef: ref,
      travelers: '1',
      status: 'pending',
      message: `হাজী প্রাথমিক রেজিস্ট্রেশন — ঠিকানা: ${cleanAddress}`
    });

    setTimeout(() => {
      setIsSubmitting(false);
      setSubmittedRecord({
        name: cleanName,
        phone: phone.trim(),
        address: cleanAddress,
        ref
      });
      setName('');
      setPhone('');
      setAddress('');
      showToast('আলহামদুলিল্লাহ! আপনার প্রাথমিক রেজিস্ট্রেশন সফলভাবে জমা হয়েছে।');
    }, 250);
  };

  const modalContent = (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center bg-black/65 backdrop-blur-xs p-4 animate-in fade-in duration-150"
      onClick={handleClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="primary-haji-modal-title"
    >
      <div
        className="bg-white rounded-2xl max-w-md w-full overflow-hidden shadow-2xl border border-[#C9A24B]/40 relative animate-in zoom-in-95 duration-150"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Emerald-Gold Header */}
        <div className="bg-gradient-to-r from-[#0B3D2E] via-[#0F4C3A] to-[#0B3D2E] px-5 py-4 text-white flex items-center justify-between gap-3 border-b-2 border-[#C9A24B]/60">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-[#C9A24B]/20 border border-[#C9A24B]/50 flex items-center justify-center shrink-0">
              <UserCheck className="w-5 h-5 text-[#E5C97B]" />
            </div>
            <div className="min-w-0">
              <h3 id="primary-haji-modal-title" className="text-lg font-bold text-white leading-tight truncate">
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

        <div className="p-5 sm:p-6">
          {submittedRecord ? (
            <div className="text-center py-2 space-y-4">
              <div className="w-14 h-14 rounded-full bg-emerald-50 border border-emerald-200 text-[#0B3D2E] flex items-center justify-center mx-auto">
                <CheckCircle2 className="w-8 h-8 text-[#0B3D2E]" />
              </div>

              <div>
                <h4 className="text-xl font-bold text-[#0B3D2E]">
                  আলহামদুলিল্লাহ! তথ্য জমা হয়েছে
                </h4>
                <p className="text-xs sm:text-sm text-[#4F5D57] mt-1">
                  আমাদের প্রতিনিধি শীঘ্রই আপনার সাথে যোগাযোগ করবেন।
                </p>
              </div>

              <div className="bg-[#FAFBF9] border border-[#E3E7E2] rounded-xl p-4 text-left space-y-2 text-xs sm:text-sm">
                <div className="flex items-center justify-between gap-2 pb-2 border-b border-[#E3E7E2]">
                  <span className="text-[#4F5D57]">রেফারেন্স আইডি</span>
                  <span className="font-mono font-bold text-[#0B3D2E]">{submittedRecord.ref}</span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[#4F5D57]">হাজীর নাম</span>
                  <span className="font-semibold text-[#1F2925] text-right">{submittedRecord.name}</span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[#4F5D57]">মোবাইল নম্বর</span>
                  <span className="font-mono font-semibold text-[#1F2925] tabular-nums">{submittedRecord.phone}</span>
                </div>
                <div className="flex items-start justify-between gap-3 pt-1 border-t border-[#E3E7E2]">
                  <span className="text-[#4F5D57] shrink-0">ঠিকানা</span>
                  <span className="font-medium text-[#1F2925] text-right">{submittedRecord.address}</span>
                </div>
              </div>

              <div className="flex items-center justify-center gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => setSubmittedRecord(null)}
                  className="px-4 py-2.5 rounded-xl border border-[#D8DED7] bg-white hover:bg-[#FAFBF9] text-[#1F2925] text-xs sm:text-sm font-semibold transition-colors cursor-pointer"
                >
                  আরেকটি নিবন্ধন
                </button>
                <button
                  type="button"
                  onClick={handleClose}
                  className="px-5 py-2.5 rounded-xl bg-[#0B3D2E] hover:bg-[#0F4C3A] text-[#E5C97B] text-xs sm:text-sm font-bold transition-colors cursor-pointer"
                >
                  ঠিক আছে
                </button>
              </div>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              {error && (
                <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-800 flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                  <span className="font-medium leading-relaxed">{error}</span>
                </div>
              )}

              <div>
                <label className="block text-xs font-bold text-[#1F2925] mb-1.5">
                  হাজীর নাম *
                </label>
                <div className="relative">
                  <User className="w-4 h-4 text-[#6B7872] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="পূর্ণ নাম লিখুন"
                    className="w-full pl-10 pr-3.5 py-2.5 text-sm rounded-xl border border-[#D8DED7] focus:outline-hidden focus:ring-2 focus:ring-[#C9A24B] focus:border-[#C9A24B] text-[#1F2925]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-[#1F2925] mb-1.5">
                  মোবাইল নম্বর *
                </label>
                <div className="relative">
                  <Phone className="w-4 h-4 text-[#6B7872] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="tel"
                    required
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="01XXXXXXXXX"
                    className="w-full pl-10 pr-3.5 py-2.5 text-sm rounded-xl border border-[#D8DED7] focus:outline-hidden focus:ring-2 focus:ring-[#C9A24B] focus:border-[#C9A24B] text-[#1F2925] tabular-nums"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-[#1F2925] mb-1.5">
                  ঠিকানা *
                </label>
                <div className="relative">
                  <MapPin className="w-4 h-4 text-[#6B7872] absolute left-3.5 top-3 pointer-events-none" />
                  <textarea
                    rows={3}
                    required
                    value={address}
                    onChange={(e) => setAddress(e.target.value)}
                    placeholder="গ্রাম/মহল্লা, থানা, জেলা লিখুন"
                    className="w-full pl-10 pr-3.5 py-2.5 text-sm rounded-xl border border-[#D8DED7] focus:outline-hidden focus:ring-2 focus:ring-[#C9A24B] focus:border-[#C9A24B] text-[#1F2925] resize-none"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={isSubmitting}
                className="w-full py-3 px-5 rounded-xl bg-[#0B3D2E] hover:bg-[#0F4C3A] disabled:opacity-60 text-[#E5C97B] font-bold text-sm flex items-center justify-center gap-2 shadow-sm transition-colors cursor-pointer"
              >
                <Send className="w-4 h-4" />
                <span>{isSubmitting ? 'জমা হচ্ছে...' : 'রেজিস্ট্রেশন জমা দিন'}</span>
              </button>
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
