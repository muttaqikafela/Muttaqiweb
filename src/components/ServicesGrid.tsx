import React from 'react';
import { useAdmin } from '../context/AdminContext';
import { ServiceItem } from '../types';
import {
  Compass,
  Plane,
  FileCheck,
  BookUser,
  Users,
  Globe,
  Sparkles,
  ArrowRight,
  Check,
  CheckCircle2,
  EyeOff,
  Eye,
  Edit2,
  Trash2,
  Plus
} from 'lucide-react';

interface ServicesGridProps {
  onSelectService: (service: ServiceItem) => void;
  onInquire: (serviceId: string) => void;
}

export const ServicesGrid: React.FC<ServicesGridProps> = ({
  onSelectService,
  onInquire
}) => {
  const {
    services,
    isAdminLoggedIn,
    canSubAdminAdd,
    canEditRecord,
    canDeleteRecord,
    canApproveRecords,
    toggleServiceApproval,
    openServiceModal,
    deleteService,
    requestConfirm
  } = useAdmin();

  // If public visitor, only show approved services. If admin, show all
  const displayServices = isAdminLoggedIn
    ? services
    : services.filter((s) => s.isApproved !== false);

  const getIcon = (name: string) => {
    switch (name) {
      case 'Plane':
        return <Plane className="w-6 h-6 text-[#b88e44]" />;
      case 'Compass':
        return <Compass className="w-6 h-6 text-[#b88e44]" />;
      case 'FileCheck':
        return <FileCheck className="w-6 h-6 text-[#b88e44]" />;
      case 'BookUser':
        return <BookUser className="w-6 h-6 text-[#b88e44]" />;
      case 'Users':
        return <Users className="w-6 h-6 text-[#b88e44]" />;
      case 'Globe':
        return <Globe className="w-6 h-6 text-[#b88e44]" />;
      case 'Kaaba':
      default:
        return <Sparkles className="w-6 h-6 text-[#b88e44]" />;
    }
  };

  const handleDeleteService = (svc: ServiceItem) => {
    requestConfirm({
      title: 'সেবা মুছে ফেলার নিশ্চিতকরণ',
      message: `আপনি কি নিশ্চিতভাবে "${svc.title}" সেবাটি মুছে ফেলতে চান?`,
      confirmText: 'হ্যাঁ, মুছে ফেলুন',
      onConfirm: () => deleteService(svc.id)
    });
  };

  return (
    <div className="space-y-6">
      {/* Admin Quick Add Bar */}
      {isAdminLoggedIn && canSubAdminAdd('services') && (
        <div className="p-4 bg-[#EEF4F0] border border-[#CFE0D5] rounded-xl flex flex-wrap items-center justify-between gap-3">
          <span className="text-xs sm:text-sm font-semibold text-[#0B3D2E]">
            এডমিন সেবা নিয়ন্ত্রণ · মোট {services.length}টি সেবা তালিকাভুক্ত
          </span>

          <button
            onClick={() => openServiceModal('new')}
            className="px-4 py-2 bg-[#0B3D2E] hover:bg-[#0F4C3A] text-white font-medium rounded-lg text-xs sm:text-sm flex items-center gap-1.5 cursor-pointer transition-colors"
          >
            <Plus className="w-4 h-4 text-[#C9A24B]" />
            <span>নতুন সেবা যোগ করুন</span>
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {displayServices.map((service) => (
          <div
            key={service.id}
            className={`bg-white rounded-2xl p-6 sm:p-7 border transition-all duration-200 flex flex-col justify-between group relative ${
              service.isApproved === false
                ? 'border-amber-300 bg-amber-50/20'
                : 'border-[#E3E7E2] shadow-[0_1px_2px_rgba(9,42,32,0.04)] hover:border-[#C9A24B]/70 hover:shadow-[0_10px_28px_rgba(9,42,32,0.07)]'
            }`}
          >

            {/* Admin control bar on each card */}
            {isAdminLoggedIn && (
              <div className="mb-4 p-2.5 bg-stone-50 border border-stone-200 rounded-xl flex items-center justify-between gap-2 text-xs">
                {service.isApproved === false ? (
                  <span className="flex items-center gap-1 text-amber-800 font-bold text-[11px]">
                    <EyeOff className="w-3.5 h-3.5 text-amber-600" />
                    <span>লুকানো</span>
                  </span>
                ) : (
                  <span className="flex items-center gap-1 text-emerald-800 font-bold text-[11px]">
                    <Eye className="w-3.5 h-3.5 text-emerald-600" />
                    <span>লাইভ</span>
                  </span>
                )}

                <div className="flex items-center gap-1">
                  {canApproveRecords && (
                    <button
                      onClick={() => toggleServiceApproval(service.id)}
                      className={`px-2 py-0.5 rounded-md text-[11px] font-bold cursor-pointer transition-colors ${
                        service.isApproved === false
                          ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
                          : 'bg-stone-200 hover:bg-amber-100 text-stone-700'
                      }`}
                      title={service.isApproved === false ? 'অনুমোদন দিন' : 'লুকিয়ে রাখুন'}
                    >
                      {service.isApproved === false ? 'অনুমোদন দিন' : 'ড্রাফট'}
                    </button>
                  )}

                  {canEditRecord('services', service.isApproved !== false) && (
                    <button
                      onClick={() => openServiceModal(service)}
                      className="p-1 bg-stone-200 hover:bg-stone-300 text-stone-800 rounded-md transition-colors cursor-pointer"
                      title="সম্পাদন করুন"
                    >
                      <Edit2 className="w-3.5 h-3.5" />
                    </button>
                  )}

                  {canDeleteRecord('services', service.isApproved !== false) && (
                    <button
                      onClick={() => handleDeleteService(service)}
                      className="p-1 bg-rose-100 hover:bg-rose-200 text-rose-700 rounded-md transition-colors cursor-pointer"
                      title="মুছে ফেলুন"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}

                  {!canApproveRecords &&
                    !canEditRecord('services', service.isApproved !== false) &&
                    !canDeleteRecord('services', service.isApproved !== false) && (
                      <span className="text-[10px] font-bold text-stone-500 px-1.5">
                        {service.isApproved !== false ? 'অনুমোদিত (শুধু ভিউ)' : 'শুধু ভিউ'}
                      </span>
                    )}
                </div>
              </div>
            )}

            {service.badge && (
              <span className="inline-block self-start text-[11px] font-semibold text-[#8B6B23] mb-3">
                {service.badge}
              </span>
            )}

            <div>
              <div className="w-12 h-12 rounded-xl bg-[#EEF4F0] border border-[#DCE6DF] group-hover:bg-[#0B3D2E] group-hover:border-[#0B3D2E] flex items-center justify-center transition-colors duration-200 mb-5">
                <div className="group-hover:text-[#C9A24B] transition-colors">
                  {getIcon(service.iconName)}
                </div>
              </div>

              <h3 className="text-lg sm:text-xl font-semibold text-[#1F2925] group-hover:text-[#0B3D2E] transition-colors mb-1.5">
                {service.title}
              </h3>

              {service.subtitle && (
                <p className="text-xs font-medium text-[#8B6B23] mb-3">
                  {service.subtitle}
                </p>
              )}

              <p className="text-sm text-[#4F5D57] leading-relaxed mb-5">
                {service.shortDesc}
              </p>

              {/* Feature bullets snippet */}
              <ul className="space-y-2 mb-6 text-xs sm:text-[13px] text-[#3B4943]">
                {service.features.slice(0, 3).map((f, i) => (
                  <li key={i} className="flex items-start gap-2">
                    <Check className="w-4 h-4 text-[#0B3D2E] mt-0.5 shrink-0" />
                    <span className="line-clamp-1">{f}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="pt-4 border-t border-[#ECEFE9] flex items-center justify-between gap-3">
              <button
                onClick={() => onSelectService(service)}
                className="text-sm font-semibold text-[#0B3D2E] hover:text-[#8B6B23] transition-colors flex items-center gap-1 group/btn cursor-pointer"
              >
                <span>বিস্তারিত দেখুন</span>
                <ArrowRight className="w-4 h-4 group-hover/btn:translate-x-0.5 transition-transform" />
              </button>

              <button
                onClick={() => onInquire(service.id)}
                className="px-4 py-2 text-xs font-semibold bg-[#C9A24B] hover:bg-[#B58E38] text-[#072119] rounded-lg transition-colors cursor-pointer whitespace-nowrap"
              >
                পরামর্শ নিন
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
