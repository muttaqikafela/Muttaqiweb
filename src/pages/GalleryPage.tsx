import React, { useState } from 'react';
import { PageId, GalleryItem } from '../types';
import { useAdmin } from '../context/AdminContext';
import { useSite, DEFAULT_SITE_SETTINGS } from '../context/SiteContext';
import {
  Button,
  Input,
  Label,
  PageHeader,
  PageSection,
  Textarea,
} from '@/components/ui';
import {
  X,
  ChevronLeft,
  ChevronRight,
  ZoomIn,
  Eye,
  CheckCircle2,
  EyeOff,
  Edit2,
  Trash2,
  Plus,
  Check
} from 'lucide-react';

interface GalleryPageProps {
  setCurrentPage: (page: PageId) => void;
}

export const GalleryPage: React.FC<GalleryPageProps> = ({ setCurrentPage }) => {
  const {
    galleryItems,
    isAdminLoggedIn,
    canSubAdminAdd,
    canEditRecord,
    canDeleteRecord,
    canApproveRecords,
    isSubAdmin,
    toggleGalleryApproval,
    canSubAdminEdit,
    openGalleryModal,
    deleteGalleryItem,
    requestConfirm,
    showToast
  } = useAdmin();
  const { siteSettings, saveSiteSettings } = useSite();

  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [activeImageIndex, setActiveImageIndex] = useState<number | null>(null);
  const [isEditingHeader, setIsEditingHeader] = useState(false);
  const [galleryTitleInput, setGalleryTitleInput] = useState(
    siteSettings.body.galleryTitle || DEFAULT_SITE_SETTINGS.body.galleryTitle || ''
  );
  const [galleryTextInput, setGalleryTextInput] = useState(
    siteSettings.body.galleryText || DEFAULT_SITE_SETTINGS.body.galleryText || ''
  );
  const [isSavingHeader, setIsSavingHeader] = useState(false);

  const canEditGalleryText = canSubAdminEdit('gallery') || canSubAdminEdit('general');

  const handleOpenHeaderEditor = () => {
    setGalleryTitleInput(
      siteSettings.body.galleryTitle || DEFAULT_SITE_SETTINGS.body.galleryTitle || ''
    );
    setGalleryTextInput(
      siteSettings.body.galleryText || DEFAULT_SITE_SETTINGS.body.galleryText || ''
    );
    setIsEditingHeader((prev) => !prev);
  };

  const handleSaveGalleryHeader = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanTitle = galleryTitleInput.trim();
    const cleanText = galleryTextInput.trim();
    if (!cleanTitle) {
      showToast('গ্যালারির শিরোনাম খালি রাখা যাবে না!');
      return;
    }
    setIsSavingHeader(true);
    try {
      await saveSiteSettings({
        ...siteSettings,
        body: {
          ...siteSettings.body,
          galleryTitle: cleanTitle,
          galleryText: cleanText || DEFAULT_SITE_SETTINGS.body.galleryText || ''
        }
      });
      setIsEditingHeader(false);
      showToast('ফটো গ্যালারির শিরোনাম ও বিবরণ সফলভাবে আপডেট হয়েছে!');
    } finally {
      setIsSavingHeader(false);
    }
  };

  const categories = [
    { id: 'all', label: 'সব ছবি' },
    { id: 'holysites', label: 'পবিত্র স্থানসমূহ (মক্কা ও মদিনা)' },
    { id: 'hajj', label: 'পবিত্র হজ্ব কাফেলা' },
    { id: 'umrah', label: 'ওমরাহ ও জিয়ারত' },
    { id: 'groups', label: 'কাফেলা ও প্রশিক্ষণ' }
  ];

  // If public visitor, only show approved gallery items
  const baseItems = isAdminLoggedIn
    ? galleryItems
    : galleryItems.filter((g) => g.isApproved !== false);

  const filteredItems = selectedCategory === 'all'
    ? baseItems
    : baseItems.filter((item) => item.category === selectedCategory);

  const openLightbox = (index: number) => {
    setActiveImageIndex(index);
  };

  const closeLightbox = () => {
    setActiveImageIndex(null);
  };

  const showNext = () => {
    if (activeImageIndex !== null) {
      setActiveImageIndex((activeImageIndex + 1) % filteredItems.length);
    }
  };

  const showPrev = () => {
    if (activeImageIndex !== null) {
      setActiveImageIndex((activeImageIndex - 1 + filteredItems.length) % filteredItems.length);
    }
  };

  const handleDeleteItem = (item: GalleryItem) => {
    requestConfirm({
      title: 'ছবি মুছে ফেলার নিশ্চিতকরণ',
      message: `আপনি কি "${item.title}" ছবিটি গ্যালারি থেকে স্থায়ীভাবে মুছে ফেলতে চান?`,
      confirmText: 'হ্যাঁ, মুছে ফেলুন',
      onConfirm: () => deleteGalleryItem(item.id)
    });
  };

  return (
    <div className="bg-transparent min-h-screen">
      <PageHeader
        title="ফটো গ্যালারি"
        description={
          siteSettings.body.galleryText ||
          DEFAULT_SITE_SETTINGS.body.galleryText ||
          'আমাদের সম্মানিত হাজীদের সফল হজ্ব ও ওমরাহ যাত্রা, হারামাইন শরীফাইনের মনোমুগ্ধকর দৃশ্য এবং কাফেলার কিছু খণ্ডচিত্র।'
        }
        currentLabel="গ্যালারি"
        onHomeClick={() => {
          setCurrentPage('home');
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }}
      />

      {/* Gallery Section */}
      <PageSection muted>
        <div className="text-center max-w-2xl mx-auto mb-8 space-y-1.5">
          <span className="text-xs font-semibold text-gold-ink tracking-wide block">
            {siteSettings.siteNameBn || 'মুত্তাকী হজ্ব ও কন্সাল্টেন্সি'}
          </span>
          <h2 className="text-2xl sm:text-4xl font-bold text-primary">
            {siteSettings.body.galleryTitle ||
              DEFAULT_SITE_SETTINGS.body.galleryTitle ||
              'পবিত্র তীর্থযাত্রার স্মরণীয় মুহূর্তসমূহ'}
          </h2>
        </div>

          {/* Admin Add Photo Banner + Quick Text Edit */}
          {isAdminLoggedIn && (canSubAdminAdd('gallery') || canEditGalleryText) && (
            <div className="mb-8 p-4 bg-[#EEF4F0] border border-[#CFE0D5] rounded-xl space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <span className="text-xs sm:text-sm font-semibold text-[#0B3D2E]">
                  গ্যালারি প্রশাসন · মোট {galleryItems.length}টি ছবি (ড্রাফট সহ)
                </span>

                <div className="flex flex-wrap items-center gap-2">
                  {canEditGalleryText && (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={handleOpenHeaderEditor}
                    >
                      <Edit2 className="w-3.5 h-3.5 text-gold-ink" />
                      <span>{isEditingHeader ? 'এডিট বন্ধ করুন' : 'শিরোনাম ও বিবরণ এডিট করুন'}</span>
                    </Button>
                  )}

                  {canSubAdminAdd('gallery') && (
                    <Button
                      type="button"
                      size="sm"
                      onClick={() => openGalleryModal('new')}
                    >
                      <Plus className="w-4 h-4 text-accent" />
                      <span>নতুন ছবি যোগ করুন</span>
                    </Button>
                  )}
                </div>
              </div>

              {isEditingHeader && canEditGalleryText && (
                <form
                  onSubmit={handleSaveGalleryHeader}
                  className="pt-3 border-t border-border grid grid-cols-1 gap-3"
                >
                  <div className="space-y-1.5">
                    <Label htmlFor="gallery-title-input">গ্যালারির মূল শিরোনাম *</Label>
                    <Input
                      id="gallery-title-input"
                      type="text"
                      required
                      value={galleryTitleInput}
                      onChange={(e) => setGalleryTitleInput(e.target.value)}
                      placeholder="যেমন: পবিত্র তীর্থযাত্রার স্মরণীয় মুহূর্তসমূহ"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="gallery-text-input">গ্যালারির বিবরণ / সাবটাইটেল</Label>
                    <Textarea
                      id="gallery-text-input"
                      rows={2}
                      value={galleryTextInput}
                      onChange={(e) => setGalleryTextInput(e.target.value)}
                      placeholder="ফটো গ্যালারির সংক্ষিপ্ত বিবরণ লিখুন..."
                    />
                  </div>
                  <div className="flex items-center justify-end gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => setIsEditingHeader(false)}
                    >
                      বাতিল
                    </Button>
                    <Button type="submit" size="sm" disabled={isSavingHeader}>
                      <Check className="w-3.5 h-3.5" />
                      <span>{isSavingHeader ? 'সংরক্ষণ হচ্ছে...' : 'সংরক্ষণ করুন'}</span>
                    </Button>
                  </div>
                </form>
              )}
            </div>
          )}

          {/* Filter Tabs */}
          <div className="flex flex-wrap items-center justify-center gap-2 mb-10">
            {categories.map((cat) => (
              <Button
                key={cat.id}
                type="button"
                variant={selectedCategory === cat.id ? 'default' : 'outline'}
                size="sm"
                onClick={() => setSelectedCategory(cat.id)}
              >
                {cat.label}
              </Button>
            ))}
          </div>

          {/* Grid of Images */}
          {filteredItems.length === 0 ? (
            <div className="text-center py-12 text-stone-400 text-sm">
              এই ক্যাটাগরিতে কোনো ছবি পাওয়া যায়নি।
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
              {filteredItems.map((item, index) => (
                <div
                  key={item.id}
                  className={`group relative bg-white rounded-2xl overflow-hidden shadow-xs hover:shadow-xl transition-all duration-300 border flex flex-col justify-between ${
                    item.isApproved === false ? 'border-amber-400 bg-amber-50/20' : 'border-stone-200'
                  }`}
                >
                  <div className="relative aspect-4/3 overflow-hidden bg-stone-100">
                    <img
                      src={item.image}
                      alt={item.title}
                      onClick={() => openLightbox(index)}
                      className="w-full h-full object-cover group-hover:scale-108 transition-transform duration-500 cursor-pointer"
                      loading="lazy"
                    />

                    {/* Admin top action badges */}
                    <div className="absolute top-2 left-2 flex items-center gap-1">
                      {isAdminLoggedIn && item.isApproved === false && (
                        <span className="text-[10px] bg-amber-600 text-white font-bold px-2 py-0.5 rounded-md shadow">
                          অননুমোদিত
                        </span>
                      )}
                      {isAdminLoggedIn && item.isApproved !== false && (
                        <span className="text-[10px] bg-emerald-600 text-white font-bold px-2 py-0.5 rounded-md shadow">
                          অনুমোদিত
                        </span>
                      )}
                    </div>

                    {/* Admin Edit / Delete Floating Buttons */}
                    {isAdminLoggedIn &&
                      (canEditRecord('gallery', item.isApproved !== false) ||
                        canDeleteRecord('gallery', item.isApproved !== false)) && (
                      <div className="absolute top-2 right-2 flex items-center gap-1 z-10">
                        {canEditRecord('gallery', item.isApproved !== false) && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              openGalleryModal(item);
                            }}
                            className="p-1.5 bg-white/95 hover:bg-white text-stone-800 rounded-lg shadow-md cursor-pointer transition-transform hover:scale-110"
                            title="সম্পাদন করুন"
                          >
                            <Edit2 className="w-3.5 h-3.5 text-stone-700" />
                          </button>
                        )}
                        {canDeleteRecord('gallery', item.isApproved !== false) && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleDeleteItem(item);
                            }}
                            className="p-1.5 bg-rose-600 hover:bg-rose-700 text-white rounded-lg shadow-md cursor-pointer transition-transform hover:scale-110"
                            title="মুছে ফেলুন"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    )}

                    <div
                      onClick={() => openLightbox(index)}
                      className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center cursor-pointer pointer-events-none"
                    >
                      <div className="w-11 h-11 rounded-full bg-white/90 text-[#0B3D2E] flex items-center justify-center shadow-lg transform scale-75 group-hover:scale-100 transition-transform">
                        <ZoomIn className="w-5 h-5 text-[#0B3D2E]" />
                      </div>
                    </div>
                  </div>

                  <div className="p-4 flex-1 flex flex-col justify-between bg-white">
                    <div>
                      <h3 className="text-sm font-bold text-stone-800 line-clamp-1 group-hover:text-[#0B3D2E] transition-colors">
                        {item.title}
                      </h3>
                      {item.description && (
                        <p className="text-xs text-stone-500 mt-1 line-clamp-2">
                          {item.description}
                        </p>
                      )}
                    </div>

                    <div className="mt-3 pt-2 border-t flex items-center justify-between">
                      <button
                        onClick={() => openLightbox(index)}
                        className="text-[11px] font-semibold text-[#C9A24B] inline-flex items-center gap-1 cursor-pointer hover:underline"
                      >
                        <Eye className="w-3 h-3" />
                        <span>বড় করে দেখুন</span>
                      </button>

                      {/* Admin / Sub-Admin inline approval toggle */}
                      {isAdminLoggedIn && (canApproveRecords || isSubAdmin) && (
                        <button
                          onClick={() => toggleGalleryApproval(item.id)}
                          className={`text-[11px] font-bold px-2 py-0.5 rounded cursor-pointer ${
                            item.isApproved === false
                              ? 'bg-emerald-100 text-emerald-800 hover:bg-emerald-200'
                              : 'text-stone-500 hover:text-amber-800'
                          }`}
                        >
                          {item.isApproved === false ? '✓ অনুমোদন দিন' : 'ড্রাফট করুন'}
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
      </PageSection>

      {/* Fullscreen Lightbox Modal */}
      {activeImageIndex !== null && filteredItems[activeImageIndex] && (
        <div className="fixed inset-0 z-50 bg-black/90 backdrop-blur-md flex items-center justify-center p-4">
          <button
            onClick={closeLightbox}
            className="absolute top-4 right-4 p-2 text-white/80 hover:text-white rounded-full bg-white/10 hover:bg-white/20 transition-colors z-50 cursor-pointer"
            aria-label="Close lightbox"
          >
            <X className="w-6 h-6" />
          </button>

          <button
            onClick={showPrev}
            className="absolute left-4 top-1/2 -translate-y-1/2 p-3 text-white/80 hover:text-white rounded-full bg-white/10 hover:bg-white/20 transition-colors cursor-pointer"
            aria-label="Previous image"
          >
            <ChevronLeft className="w-6 h-6" />
          </button>

          <button
            onClick={showNext}
            className="absolute right-4 top-1/2 -translate-y-1/2 p-3 text-white/80 hover:text-white rounded-full bg-white/10 hover:bg-white/20 transition-colors cursor-pointer"
            aria-label="Next image"
          >
            <ChevronRight className="w-6 h-6" />
          </button>

          <div className="max-w-4xl w-full flex flex-col items-center max-h-[85vh]">
            <img
              src={filteredItems[activeImageIndex].image}
              alt={filteredItems[activeImageIndex].title}
              className="max-h-[70vh] w-auto max-w-full rounded-2xl object-contain shadow-2xl mb-4 border border-white/10"
            />
            <div className="text-center text-white px-4">
              <h3 className="text-lg font-bold">
                {filteredItems[activeImageIndex].title}
              </h3>
              {filteredItems[activeImageIndex].description && (
                <p className="text-xs text-stone-300 mt-1 max-w-lg mx-auto">
                  {filteredItems[activeImageIndex].description}
                </p>
              )}
              <span className="text-[11px] text-[#C9A24B] mt-2 block font-mono">
                ছবি {activeImageIndex + 1} / {filteredItems.length}
              </span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
