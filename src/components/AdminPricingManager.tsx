import React, { useState, useMemo, useEffect, useRef } from 'react';
import {
  parseAppHash,
  buildAdminHash,
  navigateToHash,
  setModalQueryOnCurrentRoute,
  clearModalIfActive,
  ROUTE_CHANGE_EVENT,
  PRICING_SUB_TABS
} from '../utils/adminRoutes';
import { useAdmin } from '../context/AdminContext';
import { PricingCategory, PricingItem, KafelaGroup } from '../types';
import { getAllGroupsOccupancy, MAX_PILGRIMS_PER_GROUP } from '../data/kafelaGroups';
import { DEFAULT_PACKAGE_FEATURES } from '../data/packageFeatures';
import { EditLogBadge } from './EditLogBadge';
import {
  BadgePercent,
  Plus,
  Trash2,
  Edit2,
  CheckCircle2,
  RotateCcw,
  Building,
  Plane,
  Receipt,
  Layers,
  Search,
  Sparkles,
  HelpCircle,
  X,
  Save,
  Check,
  AlertCircle,
  Users,
  Calendar,
  Compass,
  ShieldCheck,
  UserCheck,
  Clock,
  MapPin,
  Tag,
  ArrowRight
} from 'lucide-react';

const PACKAGE_FEATURE_COUNT = DEFAULT_PACKAGE_FEATURES.length;

const getPackageFeatureDraft = (features?: string[]): string[] =>
  Array.from({ length: PACKAGE_FEATURE_COUNT }, (_, index) =>
    features === undefined ? DEFAULT_PACKAGE_FEATURES[index] : (features[index] ?? '')
  );

const normalizePackageFeatures = (features?: string[]): string[] =>
  getPackageFeatureDraft(features).map((feature) => feature.trim());

export type PricingTab = PricingCategory | 'group';

export const AdminPricingManager: React.FC = () => {
  const {
    pricingConfig,
    addPricingItem,
    updatePricingItem,
    deletePricingItem,
    resetPricingToDefaults,
    kafelaGroups,
    addKafelaGroup,
    updateKafelaGroup,
    deleteKafelaGroup,
    resetKafelaGroups,
    inquiries,
    requestConfirm,
    showToast,
    isSubAdmin,
    isEmployee,
    canSubAdminAdd,
    canEditRecord,
    canDeleteRecord,
    canApproveRecords
  } = useAdmin();

  const [activeTab, setActiveTab] = useState<PricingTab>(() => {
    const parsed = parseAppHash();
    if (parsed.adminTab === 'pricing' && parsed.subTab && (PRICING_SUB_TABS as readonly string[]).includes(parsed.subTab)) {
      return parsed.subTab as PricingTab;
    }
    return 'package';
  });
  const [searchTerm, setSearchTerm] = useState('');

  // Editing state for pricing items modal
  const [editingItem, setEditingItem] = useState<PricingItem | null>(null);
  const [isNewItemModalOpen, setIsNewItemModalOpen] = useState(false);

  // Group Management states
  const [isGroupModalOpen, setIsGroupModalOpen] = useState(false);
  const [editingGroup, setEditingGroup] = useState<KafelaGroup | null>(null);
  const [groupFilterType, setGroupFilterType] = useState<'all' | 'hajj' | 'umrah' | 'both'>('all');

  const [groupForm, setGroupForm] = useState({
    name: '',
    type: 'both' as 'hajj' | 'umrah' | 'both',
    category: 'হজ্ব ও ওমরাহ কাফেলা',
    leader: '',
    maxCapacity: MAX_PILGRIMS_PER_GROUP,
    departureDate: '',
    departureMonth: ''
  });

  // Form for new pricing item
  const [newItemForm, setNewItemForm] = useState({
    title: '',
    category: 'package' as PricingCategory,
    price: 0,
    subtitle: '',
    description: '',
    unit: 'জনপ্রতি',
    durationDays: 15,
    features: [...DEFAULT_PACKAGE_FEATURES]
  });

  // Calculate live occupancy for all kafela groups
  const groupsOccupancy = useMemo(
    () => getAllGroupsOccupancy(kafelaGroups, inquiries),
    [kafelaGroups, inquiries]
  );

  const totalGroupCapacity = useMemo(
    () => groupsOccupancy.reduce((sum, g) => sum + g.maxCapacity, 0),
    [groupsOccupancy]
  );

  const totalRegisteredInGroups = useMemo(
    () => groupsOccupancy.reduce((sum, g) => sum + g.currentCount, 0),
    [groupsOccupancy]
  );

  const totalSeatsLeftInGroups = useMemo(
    () => groupsOccupancy.reduce((sum, g) => sum + g.seatsLeft, 0),
    [groupsOccupancy]
  );

  const getCategoryItems = (cat: PricingCategory): PricingItem[] => {
    switch (cat) {
      case 'package':
        return pricingConfig.packages;
      case 'room':
        return pricingConfig.rooms;
      case 'airfare':
        return pricingConfig.airfares;
      case 'incidental':
        return pricingConfig.incidentals;
      default:
        return [];
    }
  };

  const currentItems = activeTab !== 'group' ? getCategoryItems(activeTab as PricingCategory) : [];

  const filteredItems = currentItems.filter((item) => {
    if (!searchTerm.trim()) return true;
    const q = searchTerm.toLowerCase();
    return (
      item.title.toLowerCase().includes(q) ||
      (item.subtitle && item.subtitle.toLowerCase().includes(q)) ||
      (item.description && item.description.toLowerCase().includes(q))
    );
  });

  const filteredGroupsOccupancy = groupsOccupancy.filter(({ group }) => {
    if (groupFilterType !== 'all') {
      if (groupFilterType === 'both' && group.type !== 'both') return false;
      if (groupFilterType === 'hajj' && group.type !== 'hajj' && group.type !== 'both') return false;
      if (groupFilterType === 'umrah' && group.type !== 'umrah' && group.type !== 'both') return false;
    }
    if (!searchTerm.trim()) return true;
    const q = searchTerm.toLowerCase();
    return (
      group.name.toLowerCase().includes(q) ||
      group.leader.toLowerCase().includes(q) ||
      (group.departureDate && group.departureDate.toLowerCase().includes(q)) ||
      (group.category && group.category.toLowerCase().includes(q))
    );
  });

  const tabMeta: Record<
    PricingTab,
    { label: string; icon: React.ComponentType<{ className?: string }>; count: number }
  > = {
    package: {
      label: 'হজ ও ওমরাহ্',
      icon: Layers,
      count: pricingConfig.packages.length
    },
    room: {
      label: 'হোটেল রুম',
      icon: Building,
      count: pricingConfig.rooms.length
    },
    airfare: {
      label: 'বিমান ও টিকিট',
      icon: Plane,
      count: pricingConfig.airfares.length
    },
    incidental: {
      label: 'আনুষঙ্গিক খরচ',
      icon: Receipt,
      count: pricingConfig.incidentals.length
    },
    group: {
      label: 'গ্রুপ তৈরি',
      icon: Users,
      count: kafelaGroups.length
    }
  };

  const handleOpenNewModal = () => {
    if (activeTab === 'group') {
      handleOpenCreateGroup();
      return;
    }

    const cat = activeTab as PricingCategory;
    const defaultUnit =
      cat === 'package'
        ? 'জনপ্রতি'
        : cat === 'room'
        ? 'জনপ্রতি অতিরিক্ত'
        : cat === 'airfare'
        ? 'জনপ্রতি টিকিট'
        : 'জনপ্রতি চার্জ';

    setNewItemForm({
      title: '',
      category: cat,
      price: cat === 'package' ? 150000 : cat === 'airfare' ? 85000 : 15000,
      subtitle: '',
      description: '',
      unit: defaultUnit,
      durationDays: cat === 'package' ? 15 : (undefined as any),
      features: cat === 'package' ? [...DEFAULT_PACKAGE_FEATURES] : []
    });
    setIsNewItemModalOpen(true);
    setModalQueryOnCurrentRoute('pricing-edit', 'new', { category: cat }, 'push');
  };

  const handleSaveNewItem = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newItemForm.title.trim()) {
      showToast('অনুগ্রহ করে আইটেমের নাম/শিরোনাম লিখুন!');
      return;
    }

    addPricingItem({
      title: newItemForm.title.trim(),
      category: newItemForm.category,
      price: Math.max(0, Number(newItemForm.price) || 0),
      subtitle: newItemForm.subtitle.trim() || undefined,
      description: newItemForm.description.trim() || undefined,
      unit: newItemForm.unit.trim() || undefined,
      durationDays: newItemForm.category === 'package' ? Number(newItemForm.durationDays) || undefined : undefined,
      features: newItemForm.category === 'package' ? normalizePackageFeatures(newItemForm.features) : undefined
    });

    setIsNewItemModalOpen(false);
    clearModalIfActive('pricing-edit', 'replace');
  };

  const handleSaveEdit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingItem || !editingItem.title.trim()) return;

    updatePricingItem({
      ...editingItem,
      title: editingItem.title.trim(),
      price: Math.max(0, Number(editingItem.price) || 0),
      features: editingItem.category === 'package' ? normalizePackageFeatures(editingItem.features) : undefined
    });
    setEditingItem(null);
    clearModalIfActive('pricing-edit', 'replace');
  };

  const handleDeleteItem = (item: PricingItem) => {
    requestConfirm({
      title: 'মূল্য আইটেম মুছে ফেলা',
      message: `আপনি কি নিশ্চিতভাবে "${item.title}" তালিকা থেকে মুছে ফেলতে চান?`,
      confirmText: 'হ্যাঁ, মুছে ফেলুন',
      onConfirm: () => {
        deletePricingItem(item.id, item.category);
      }
    });
  };

  const handleResetDefaults = () => {
    requestConfirm({
      title: 'ডিফল্ট মূল্যে রিসেট',
      message: 'আপনি কি নিশ্চিত যে হজ্ব, হোটেল, বিমান ও আনুসঙ্গিক খরচের সকল রেট পূর্বনির্ধারিত ফ্যাক্টরি মানে রিসেট করতে চান?',
      confirmText: 'হ্যাঁ, রিসেট করুন',
      onConfirm: () => {
        resetPricingToDefaults();
      }
    });
  };

  // Group Handlers
  const handleOpenCreateGroup = () => {
    const nextLetter = String.fromCharCode(65 + (kafelaGroups.length % 26));
    setEditingGroup(null);
    setGroupForm({
      name: `Group-${nextLetter}`,
      type: 'both',
      category: 'হজ্ব ও ওমরাহ কাফেলা',
      leader: '',
      maxCapacity: MAX_PILGRIMS_PER_GROUP,
      departureDate: 'রমজান ও হজ ২০২৬',
      departureMonth: `কাফেলা গ্রুপ - ${nextLetter} (Group-${nextLetter})`
    });
    setIsGroupModalOpen(true);
    setModalQueryOnCurrentRoute('group-edit', 'new', undefined, 'push');
  };

  const handleOpenEditGroup = (group: KafelaGroup) => {
    setEditingGroup(group);
    setGroupForm({
      name: group.name,
      type: group.type,
      category: group.category || 'হজ্ব ও ওমরাহ কাফেলা',
      leader: group.leader,
      maxCapacity: group.maxCapacity || MAX_PILGRIMS_PER_GROUP,
      departureDate: group.departureDate || '',
      departureMonth: group.departureMonth || ''
    });
    setIsGroupModalOpen(true);
    setModalQueryOnCurrentRoute('group-edit', group.id, undefined, 'push');
  };

  const syncedPricingRouteRef = useRef<string>('');
  useEffect(() => {
    const syncPricingFromRoute = () => {
      const parsed = parseAppHash();
      if (parsed.page !== 'admin' || parsed.adminTab !== 'pricing') return;
      if (parsed.subTab && (PRICING_SUB_TABS as readonly string[]).includes(parsed.subTab)) {
        setActiveTab(parsed.subTab as PricingTab);
      }

      if (parsed.modal === 'pricing-edit') {
        const key = `${parsed.modal}:${parsed.modalId || 'new'}`;
        if (!parsed.modalId || parsed.modalId === 'new') {
          if (syncedPricingRouteRef.current !== key || !isNewItemModalOpen) {
            syncedPricingRouteRef.current = key;
            const cat = (parsed.params.category as PricingCategory) || (activeTab !== 'group' ? (activeTab as PricingCategory) : 'package');
            setNewItemForm((prev) => ({ ...prev, category: cat }));
            setEditingItem(null);
            setIsNewItemModalOpen(true);
          }
        } else {
          const allItems = [
            ...pricingConfig.packages,
            ...pricingConfig.rooms,
            ...pricingConfig.airfares,
            ...pricingConfig.incidentals
          ];
          const found = allItems.find((i) => i.id === parsed.modalId);
          if (found && syncedPricingRouteRef.current !== key) {
            syncedPricingRouteRef.current = key;
            setIsNewItemModalOpen(false);
            setEditingItem({ ...found });
          }
        }
      } else if (parsed.modal === 'group-edit') {
        const key = `${parsed.modal}:${parsed.modalId || 'new'}`;
        if (!parsed.modalId || parsed.modalId === 'new') {
          if (syncedPricingRouteRef.current !== key || !isGroupModalOpen) {
            syncedPricingRouteRef.current = key;
            setEditingGroup(null);
            setIsGroupModalOpen(true);
          }
        } else {
          const foundGroup = kafelaGroups.find((g) => g.id === parsed.modalId);
          if (foundGroup && syncedPricingRouteRef.current !== key) {
            syncedPricingRouteRef.current = key;
            setEditingGroup(foundGroup);
            setGroupForm({
              name: foundGroup.name,
              type: foundGroup.type,
              category: foundGroup.category || 'হজ্ব ও ওমরাহ কাফেলা',
              leader: foundGroup.leader,
              maxCapacity: foundGroup.maxCapacity || MAX_PILGRIMS_PER_GROUP,
              departureDate: foundGroup.departureDate || '',
              departureMonth: foundGroup.departureMonth || ''
            });
            setIsGroupModalOpen(true);
          }
        }
      } else {
        syncedPricingRouteRef.current = '';
        if (isNewItemModalOpen) setIsNewItemModalOpen(false);
        if (editingItem) setEditingItem(null);
        if (isGroupModalOpen) {
          setIsGroupModalOpen(false);
          setEditingGroup(null);
        }
      }
    };

    syncPricingFromRoute();
    window.addEventListener('hashchange', syncPricingFromRoute);
    window.addEventListener(ROUTE_CHANGE_EVENT, syncPricingFromRoute);
    return () => {
      window.removeEventListener('hashchange', syncPricingFromRoute);
      window.removeEventListener(ROUTE_CHANGE_EVENT, syncPricingFromRoute);
    };
  }, [pricingConfig, kafelaGroups, isNewItemModalOpen, editingItem, isGroupModalOpen, activeTab]);

  const handleSaveGroup = (e: React.FormEvent) => {
    e.preventDefault();
    if (!groupForm.name.trim()) {
      showToast('অনুগ্রহ করে গ্রুপের নাম লিখুন (যেমন: Group-D)!');
      return;
    }
    if (!groupForm.leader.trim()) {
      showToast('অনুগ্রহ করে প্রধান মোয়াল্লেম বা কাফেলা পরিচালকের নাম লিখুন!');
      return;
    }

    const cleanName = groupForm.name.trim();
    const duplicate = kafelaGroups.find(
      (g) =>
        g.id !== editingGroup?.id &&
        g.name.toLowerCase().trim() === cleanName.toLowerCase()
    );
    if (duplicate) {
      showToast(`"${cleanName}" নামের গ্রুপ ইতিমধ্যে আছে।`);
      return;
    }

    if (editingGroup) {
      updateKafelaGroup({
        ...editingGroup,
        name: cleanName,
        type: groupForm.type,
        category: groupForm.category.trim() || undefined,
        leader: groupForm.leader.trim(),
        maxCapacity: Math.max(1, Number(groupForm.maxCapacity) || MAX_PILGRIMS_PER_GROUP),
        departureDate: groupForm.departureDate.trim() || undefined,
        departureMonth: groupForm.departureMonth.trim() || undefined
      });
    } else {
      addKafelaGroup({
        name: cleanName,
        type: groupForm.type,
        category: groupForm.category.trim() || undefined,
        leader: groupForm.leader.trim(),
        maxCapacity: Math.max(1, Number(groupForm.maxCapacity) || MAX_PILGRIMS_PER_GROUP),
        departureDate: groupForm.departureDate.trim() || undefined,
        departureMonth: groupForm.departureMonth.trim() || undefined
      });
    }
    setEditingGroup(null);
    setIsGroupModalOpen(false);
    clearModalIfActive('group-edit', 'replace');
  };

  const handleDeleteGroup = (group: KafelaGroup) => {
    const occ = groupsOccupancy.find((g) => g.group.id === group.id);
    const pilgrimCount = occ ? occ.currentCount : 0;

    requestConfirm({
      title: 'কাফেলা গ্রুপ মুছে ফেলা',
      message:
        pilgrimCount > 0
          ? `সতর্কতা: "${group.name}" গ্রুপে বর্তমানে ${pilgrimCount} জন হাজী নিবন্ধিত আছেন! আপনি কি নিশ্চিতভাবে এই গ্রুপটি মুছে ফেলতে চান?`
          : `আপনি কি নিশ্চিতভাবে "${group.name}" গ্রুপটি মুছে ফেলতে চান?`,
      confirmText: 'হ্যাঁ, মুছে ফেলুন',
      onConfirm: () => {
        deleteKafelaGroup(group.id);
      }
    });
  };

  const handleResetGroups = () => {
    requestConfirm({
      title: 'ডিফল্ট গ্রুপ রিসেট',
      message:
        'আপনি কি নিশ্চিত যে সকল কাফেলা গ্রুপ পূর্বনির্ধারিত ডিফল্ট তালিকায় (Group-A, B, C ও DEC 2026) রিসেট করতে চান?',
      confirmText: 'হ্যাঁ, রিসেট করুন',
      onConfirm: () => {
        resetKafelaGroups();
      }
    });
  };

  return (
    <div className="space-y-6 animate-in fade-in duration-200">
      {/* 1. Action Controls & Category Summary Cards */}
      <div className="bg-gradient-to-r from-[#0b1f1a] via-[#12362c] to-[#0B3D2E] text-white p-4 sm:p-5 rounded-3xl shadow-sm border border-[#C9A24B]/30 space-y-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-2">
            {canSubAdminAdd('pricing') && !isEmployee ? (
              <>
                <button
                  onClick={handleOpenNewModal}
                  className="px-4 py-2 bg-[#C9A24B] hover:bg-[#c9a05e] text-[#0B3D2E] font-bold text-xs rounded-xl flex items-center gap-1.5 shadow-sm transition-all cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  <span>{activeTab === 'group' ? 'নতুন গ্রুপ' : 'নতুন মূল্য'}</span>
                </button>
                <button
                  onClick={activeTab === 'group' ? handleResetGroups : handleResetDefaults}
                  className="px-3 py-2 bg-white/10 hover:bg-white/20 text-stone-200 font-semibold text-xs rounded-xl flex items-center gap-1.5 transition-colors cursor-pointer border border-white/10"
                >
                  <RotateCcw className="w-3.5 h-3.5 text-stone-300" />
                  <span>রিসেট</span>
                </button>
              </>
            ) : (
              <span className="px-3 py-1.5 bg-white/15 text-[#C9A24B] font-bold text-xs rounded-xl border border-white/20">
                রিড-অনলি
              </span>
            )}
          </div>

          {/* Search Input */}
          <div className="relative w-full sm:w-64">
            <Search className="w-3.5 h-3.5 text-stone-300 absolute left-3 top-2.5 pointer-events-none" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder={activeTab === 'group' ? 'গ্রুপ খুঁজুন...' : 'খুঁজুন...'}
              className="w-full pl-8 pr-7 py-1.5 text-xs rounded-xl border border-white/20 bg-white/10 text-white placeholder:text-stone-300 focus:outline-none focus:ring-2 focus:ring-[#C9A24B]"
            />
            {searchTerm && (
              <button
                type="button"
                onClick={() => setSearchTerm('')}
                className="absolute right-2.5 top-2 text-stone-300 hover:text-white text-xs cursor-pointer"
              >
                ✕
              </button>
            )}
          </div>
        </div>

        {/* 5 Clean Category Cards */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5 pt-3 border-t border-white/10">
          {(Object.keys(tabMeta) as PricingTab[]).map((tab) => {
            const meta = tabMeta[tab];
            const Icon = meta.icon;
            const isSelected = activeTab === tab;
            return (
              <button
                key={tab}
                onClick={() => {
                  setActiveTab(tab);
                  navigateToHash(buildAdminHash({ tab: 'pricing', subTab: tab }), 'push');
                }}
                className={`text-left px-3.5 py-3 rounded-2xl transition-all cursor-pointer border flex items-center justify-between gap-2 ${
                  isSelected
                    ? 'bg-white/20 border-[#C9A24B] text-white shadow-sm ring-1 ring-[#C9A24B]/50'
                    : 'bg-white/5 border-white/10 text-stone-200 hover:bg-white/10'
                }`}
              >
                <div className="flex items-center gap-2 min-w-0">
                  <Icon className={`w-4 h-4 shrink-0 ${isSelected ? 'text-[#C9A24B]' : 'text-stone-300'}`} />
                  <span className="text-xs font-bold truncate text-white">{meta.label}</span>
                </div>
                <span className="font-mono text-[11px] font-bold px-2 py-0.5 rounded-full bg-black/25 text-[#C9A24B] shrink-0">
                  {meta.count}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* 3. MAIN CONTENT: GROUP MANAGEMENT or PRICING ITEMS */}
      {activeTab === 'group' ? (
        <div className="space-y-6">
          {/* Group Capacity Stats Strip */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="bg-white p-4 rounded-2xl border border-stone-200 shadow-2xs">
              <div className="flex items-center justify-between text-xs text-stone-500 font-semibold mb-1">
                <span>মোট গ্রুপ</span>
                <Users className="w-4 h-4 text-[#C9A24B]" />
              </div>
              <div className="text-xl font-bold text-stone-900 font-mono">
                {kafelaGroups.length} টি
              </div>
            </div>

            <div className="bg-white p-4 rounded-2xl border border-stone-200 shadow-2xs">
              <div className="flex items-center justify-between text-xs text-stone-500 font-semibold mb-1">
                <span>মোট আসন</span>
                <Compass className="w-4 h-4 text-emerald-600" />
              </div>
              <div className="text-xl font-bold text-emerald-700 font-mono">
                {totalGroupCapacity} জন
              </div>
            </div>

            <div className="bg-white p-4 rounded-2xl border border-stone-200 shadow-2xs">
              <div className="flex items-center justify-between text-xs text-stone-500 font-semibold mb-1">
                <span>নিবন্ধিত</span>
                <UserCheck className="w-4 h-4 text-blue-600" />
              </div>
              <div className="text-xl font-bold text-blue-700 font-mono">
                {totalRegisteredInGroups} জন
              </div>
            </div>

            <div className="bg-white p-4 rounded-2xl border border-stone-200 shadow-2xs">
              <div className="flex items-center justify-between text-xs text-stone-500 font-semibold mb-1">
                <span>খালি আসন</span>
                <ShieldCheck className="w-4 h-4 text-amber-600" />
              </div>
              <div className="text-xl font-bold text-amber-700 font-mono">
                {totalSeatsLeftInGroups} টি
              </div>
            </div>
          </div>

          {/* Group Filter Sub-bar */}
          <div className="bg-white rounded-3xl border border-stone-200 shadow-xs overflow-hidden">
            <div className="p-4 sm:p-5 border-b border-stone-200 bg-stone-50/60 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <h3 className="text-sm font-bold text-stone-900 flex items-center gap-2">
                <Users className="w-4 h-4 text-[#C9A24B]" />
                <span>কাফেলা গ্রুপ ({filteredGroupsOccupancy.length})</span>
              </h3>

              <div className="flex items-center gap-2 shrink-0">
                <div className="flex items-center bg-stone-100 p-0.5 rounded-xl border border-stone-200 text-xs font-semibold">
                  <button
                    onClick={() => setGroupFilterType('all')}
                    className={`px-2.5 py-1 rounded-lg transition-colors cursor-pointer ${
                      groupFilterType === 'all'
                        ? 'bg-white text-stone-900 shadow-2xs'
                        : 'text-stone-500 hover:text-stone-800'
                    }`}
                  >
                    সব ({groupsOccupancy.length})
                  </button>
                  <button
                    onClick={() => setGroupFilterType('hajj')}
                    className={`px-2.5 py-1 rounded-lg transition-colors cursor-pointer ${
                      groupFilterType === 'hajj'
                        ? 'bg-white text-stone-900 shadow-2xs'
                        : 'text-stone-500 hover:text-stone-800'
                    }`}
                  >
                    মূল হজ
                  </button>
                  <button
                    onClick={() => setGroupFilterType('umrah')}
                    className={`px-2.5 py-1 rounded-lg transition-colors cursor-pointer ${
                      groupFilterType === 'umrah'
                        ? 'bg-white text-stone-900 shadow-2xs'
                        : 'text-stone-500 hover:text-stone-800'
                    }`}
                  >
                    ওমরাহ্ হজ
                  </button>
                  <button
                    onClick={() => setGroupFilterType('both')}
                    className={`px-2.5 py-1 rounded-lg transition-colors cursor-pointer ${
                      groupFilterType === 'both'
                        ? 'bg-white text-stone-900 shadow-2xs'
                        : 'text-stone-500 hover:text-stone-800'
                    }`}
                  >
                    উভয়
                  </button>
                </div>

              </div>
            </div>

            {filteredGroupsOccupancy.length === 0 ? (
              <div className="p-12 text-center text-stone-500">
                <Users className="w-8 h-8 text-stone-400 mx-auto mb-2" />
                <p className="text-sm font-bold text-stone-700">কোনো কাফেলা গ্রুপ পাওয়া যায়নি</p>
                <p className="text-xs text-stone-500 mt-1">
                  {searchTerm ? 'অনুসন্ধানের সাথে কোনো গ্রুপ মেলেনি।' : 'নতুন একটি কাফেলা গ্রুপ তৈরি করুন।'}
                </p>
                {(canSubAdminAdd('pricing') || canSubAdminAdd('haji-registrations')) && (
                  <button
                    onClick={handleOpenCreateGroup}
                    className="mt-4 px-4 py-2 bg-[#C9A24B] text-[#0B3D2E] text-xs font-bold rounded-xl cursor-pointer"
                  >
                    + নতুন গ্রুপ তৈরি করুন
                  </button>
                )}
              </div>
            ) : (
              <div className="divide-y divide-stone-100">
                {filteredGroupsOccupancy.map(({ group, currentCount, maxCapacity, seatsLeft, isFull, progressPercent }, idx) => (
                  <div
                    key={group.id}
                    className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-stone-50/70 transition-colors"
                  >
                    <div className="space-y-1.5 min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-xs font-mono font-bold text-stone-400">
                          {idx + 1}.
                        </span>
                        <span className="text-sm font-black text-[#0B3D2E]">
                          {group.name}
                        </span>
                        <span
                          className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${
                            group.type === 'hajj'
                              ? 'bg-amber-50 text-amber-800 border-amber-200'
                              : group.type === 'umrah'
                              ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                              : 'bg-stone-100 text-stone-700 border-stone-200'
                          }`}
                        >
                          {group.type === 'hajj' ? 'হজ' : group.type === 'umrah' ? 'ওমরাহ্' : 'উভয়'}
                        </span>
                        <span
                          className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${
                            isFull
                              ? 'bg-rose-50 text-rose-700 border-rose-200'
                              : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                          }`}
                        >
                          {isFull ? 'পূর্ণ' : `${seatsLeft} খালি`}
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-stone-600">
                        <span>{group.leader}</span>
                        {group.departureDate && (
                          <span className="inline-flex items-center gap-1 text-stone-500">
                            <Calendar className="w-3 h-3 text-stone-400" />
                            {group.departureDate}
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-2.5 max-w-sm">
                        <div className="flex-1 bg-stone-100 rounded-full h-1.5 overflow-hidden">
                          <div
                            className={`h-full rounded-full transition-all duration-300 ${
                              isFull
                                ? 'bg-rose-500'
                                : progressPercent > 70
                                ? 'bg-amber-500'
                                : 'bg-emerald-500'
                            }`}
                            style={{ width: `${progressPercent}%` }}
                          />
                        </div>
                        <span className="text-[11px] font-bold text-stone-600 tabular-nums shrink-0">
                          {currentCount}/{maxCapacity}
                        </span>
                      </div>
                    </div>

                    {(() => {
                      const groupIsApproved = group.isApproved !== false;
                      const canEditGrp = canEditRecord('pricing', groupIsApproved) || canEditRecord('haji-registrations', groupIsApproved);
                      const canDelGrp = canDeleteRecord('pricing', groupIsApproved) || canDeleteRecord('haji-registrations', groupIsApproved);
                      return (
                        <div className="flex items-center gap-1.5 shrink-0">
                          <EditLogBadge targetId={group.id} targetTitle={group.name} compact />
                          {group.isApproved === false && (
                            <span className="text-[10px] font-bold bg-amber-100 text-amber-800 px-2 py-0.5 rounded border border-amber-300">
                              পেন্ডিং
                            </span>
                          )}
                          {(canApproveRecords || isSubAdmin) && group.isApproved === false && (
                            <button
                              onClick={() => updateKafelaGroup({ ...group, isApproved: true })}
                              className="px-2 py-1 text-[10px] font-bold bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg cursor-pointer"
                            >
                              অনুমোদন
                            </button>
                          )}
                          {canEditGrp && (
                            <button
                              onClick={() => handleOpenEditGroup(group)}
                              className="p-2 text-stone-600 hover:text-stone-900 bg-stone-100 hover:bg-stone-200 rounded-xl transition-colors cursor-pointer"
                              title="সম্পাদনা"
                            >
                              <Edit2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                          {canDelGrp && (
                            <button
                              onClick={() => handleDeleteGroup(group)}
                              className="p-2 text-stone-400 hover:text-rose-600 hover:bg-rose-50 rounded-xl transition-colors cursor-pointer"
                              title="মুছে ফেলুন"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      );
                    })()}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      ) : (
        /* 4. PRICING ITEMS LIST (Package, Room, Airfare, Incidental) */
        <div className="bg-white rounded-3xl border border-stone-200 shadow-xs overflow-hidden">
          <div className="p-4 sm:p-5 border-b border-stone-200 bg-stone-50/60 flex items-center justify-between">
            <h3 className="text-sm font-bold text-stone-900 flex items-center gap-2">
              <span>{tabMeta[activeTab].label} ({filteredItems.length})</span>
            </h3>

            {!isEmployee && canSubAdminAdd('pricing') && (
              <button
                onClick={handleOpenNewModal}
                className="px-3 py-1.5 bg-[#0B3D2E] hover:bg-[#153a30] text-[#C9A24B] text-xs font-bold rounded-xl flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>নতুন যোগ করুন</span>
              </button>
            )}
          </div>

          {filteredItems.length === 0 ? (
            <div className="p-12 text-center text-stone-500">
              <AlertCircle className="w-8 h-8 text-stone-400 mx-auto mb-2" />
              <p className="text-sm font-bold text-stone-700">কোনো আইটেম পাওয়া যায়নি</p>
              <p className="text-xs text-stone-500 mt-1">
                {searchTerm ? 'অনুসন্ধানের সাথে কোনো ফলাফল মেলেনি।' : 'এই ক্যাটাগরিতে এখনো কোনো আইটেম যোগ করা হয়নি।'}
              </p>
              {!isEmployee && canSubAdminAdd('pricing') && (
                <button
                  onClick={handleOpenNewModal}
                  className="mt-4 px-4 py-2 bg-[#C9A24B] text-[#0B3D2E] text-xs font-bold rounded-xl cursor-pointer"
                >
                  নতুন আইটেম যোগ করুন
                </button>
              )}
            </div>
          ) : (
            <div className="divide-y divide-stone-100">
              {filteredItems.map((item, idx) => (
                <div
                  key={item.id}
                  className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-stone-50/70 transition-colors"
                >
                  <div className="space-y-1 min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs font-mono font-bold text-stone-400">
                        #{idx + 1}
                      </span>
                      <h4 className="text-sm font-bold text-stone-900">{item.title}</h4>
                      {item.durationDays && (
                        <span className="text-[10px] font-bold bg-amber-50 text-amber-800 border border-amber-200 px-2 py-0.5 rounded-full">
                          {item.durationDays} দিন
                        </span>
                      )}
                      {item.price === 0 && (
                        <span className="text-[10px] font-bold bg-emerald-50 text-emerald-800 border border-emerald-200 px-2 py-0.5 rounded-full">
                          প্যাকেজে অন্তর্ভুক্ত (বিনামূল্যে)
                        </span>
                      )}
                    </div>

                    {item.subtitle && (
                      <p className="text-xs font-medium text-[#C9A24B]">{item.subtitle}</p>
                    )}

                    {item.description && (
                      <p className="text-xs text-stone-600 line-clamp-2">{item.description}</p>
                    )}
                  </div>

                  <div className="flex items-center justify-between sm:justify-end gap-5 shrink-0 pt-2 sm:pt-0 border-t sm:border-t-0 border-stone-100">
                    {/* Price Tag */}
                    <div className="text-right">
                      <div className="text-base sm:text-lg font-bold text-[#0B3D2E] font-mono tabular-nums">
                        {item.price === 0 ? '৳ ০ (০ টাকা)' : `৳ ${item.price.toLocaleString('bn-BD')}`}
                      </div>
                      <div className="text-[11px] text-stone-500 font-medium">
                        {item.unit || 'জনপ্রতি'}
                      </div>
                    </div>

                    {/* Actions */}
                    <div className="flex items-center gap-1.5 flex-wrap justify-end">
                      <EditLogBadge targetId={item.id} targetTitle={item.title} compact />
                      {!isEmployee && (canEditRecord('pricing', true) || canDeleteRecord('pricing', true)) ? (
                        <>
                          {canEditRecord('pricing', true) && (
                            <button
                              onClick={() => {
                                setEditingItem({ ...item });
                                setModalQueryOnCurrentRoute('pricing-edit', item.id, undefined, 'push');
                              }}
                              className="p-2 text-stone-600 hover:text-stone-900 bg-stone-100 hover:bg-stone-200 rounded-xl transition-colors cursor-pointer"
                              title="মূল্য ও তথ্য সম্পাদনা"
                            >
                              <Edit2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                          {canDeleteRecord('pricing', true) && (
                            <button
                              onClick={() => handleDeleteItem(item)}
                              className="p-2 text-stone-400 hover:text-rose-600 hover:bg-rose-50 rounded-xl transition-colors cursor-pointer"
                              title="মুছে ফেলুন"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </>
                      ) : (
                        <span className="text-[11px] font-semibold text-stone-400 px-2 py-1 bg-stone-100 rounded-lg">
                          রিড-অনলি
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* MODAL: Create or Edit Kafela Group */}
      {isGroupModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 animate-in fade-in duration-150">
          <div className="bg-white rounded-3xl max-w-lg w-full p-6 sm:p-8 shadow-2xl relative border-2 border-[#C9A24B]">
            <button
              onClick={() => {
                setIsGroupModalOpen(false);
                setEditingGroup(null);
                clearModalIfActive('group-edit', 'replace');
              }}
              className="absolute top-4 right-4 p-2 text-stone-400 hover:text-stone-700 rounded-full hover:bg-stone-100 transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="border-b pb-3 mb-4">
              <h3 className="text-lg font-bold text-[#0B3D2E]">
                {editingGroup ? `${editingGroup.name} — এডিট` : 'নতুন গ্রুপ'}
              </h3>
            </div>

            <form onSubmit={handleSaveGroup} className="space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-stone-700 mb-1">
                    গ্রুপের নাম (Group Name) *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="যেমন: Group-D"
                    value={groupForm.name}
                    onChange={(e) => setGroupForm({ ...groupForm, name: e.target.value })}
                    className="w-full px-3 py-2 text-xs rounded-xl border border-stone-300 focus:outline-none focus:ring-2 focus:ring-[#C9A24B] font-semibold"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-stone-700 mb-1">
                    কাফেলার ধরন *
                  </label>
                  <select
                    value={groupForm.type}
                    onChange={(e) =>
                      setGroupForm({
                        ...groupForm,
                        type: e.target.value as 'hajj' | 'umrah' | 'both'
                      })
                    }
                    className="w-full px-3 py-2 text-xs rounded-xl border border-stone-300 bg-white focus:outline-none focus:ring-2 focus:ring-[#C9A24B]"
                  >
                    <option value="both">উভয় (হজ্ব ও ওমরাহ কাফেলা)</option>
                    <option value="hajj">মূল হজ্ব কাফেলা (Hajj)</option>
                    <option value="umrah">পবিত্র ওমরাহ কাফেলা (Umrah)</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-stone-700 mb-1">
                  প্রধান মোয়াল্লেম / কাফেলা পরিচালক *
                </label>
                <input
                  type="text"
                  required
                  placeholder="যেমন: মাওলানা আব্দুল হক (প্রধান মোয়াল্লেম)"
                  value={groupForm.leader}
                  onChange={(e) => setGroupForm({ ...groupForm, leader: e.target.value })}
                  className="w-full px-3 py-2 text-xs rounded-xl border border-stone-300 focus:outline-none focus:ring-2 focus:ring-[#C9A24B]"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-stone-700 mb-1">
                    সর্বোচ্চ আসন সংখ্যা (Capacity)
                  </label>
                  <input
                    type="number"
                    min="1"
                    max="100"
                    required
                    value={groupForm.maxCapacity}
                    onChange={(e) =>
                      setGroupForm({
                        ...groupForm,
                        maxCapacity: Number(e.target.value) || MAX_PILGRIMS_PER_GROUP
                      })
                    }
                    className="w-full px-3 py-2 text-xs rounded-xl border border-stone-300 font-mono focus:outline-none focus:ring-2 focus:ring-[#C9A24B]"
                  />
                  <span className="text-[10px] text-stone-400 mt-0.5 block">ডিফল্ট: ৫০ জন প্রতি গ্রুপ</span>
                </div>

                <div>
                  <label className="block text-xs font-bold text-stone-700 mb-1">
                    ক্যাটাগরি / ট্যাগ
                  </label>
                  <input
                    type="text"
                    value={groupForm.category}
                    onChange={(e) => setGroupForm({ ...groupForm, category: e.target.value })}
                    placeholder="হজ্ব ও ওমরাহ কাফেলা"
                    className="w-full px-3 py-2 text-xs rounded-xl border border-stone-300 focus:outline-none focus:ring-2 focus:ring-[#C9A24B]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-stone-700 mb-1">
                  সম্ভাব্য সফর বা ফ্লাইটের সময়কাল
                </label>
                <input
                  type="text"
                  placeholder="যেমন: রমজান ও শীতকালীন কাফেলা ২০২৬ বা জিলহজ ১৪৪৭ হি."
                  value={groupForm.departureDate}
                  onChange={(e) => setGroupForm({ ...groupForm, departureDate: e.target.value })}
                  className="w-full px-3 py-2 text-xs rounded-xl border border-stone-300 focus:outline-none focus:ring-2 focus:ring-[#C9A24B]"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-stone-700 mb-1">
                  ড্রপডাউন প্রদর্শনী লেবেল (ঐচ্ছিক)
                </label>
                <input
                  type="text"
                  placeholder={`কাফেলা গ্রুপ - ${groupForm.name}`}
                  value={groupForm.departureMonth}
                  onChange={(e) => setGroupForm({ ...groupForm, departureMonth: e.target.value })}
                  className="w-full px-3 py-2 text-xs rounded-xl border border-stone-300 focus:outline-none focus:ring-2 focus:ring-[#C9A24B]"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t">
                <button
                  type="button"
                  onClick={() => {
                    setIsGroupModalOpen(false);
                    setEditingGroup(null);
                    clearModalIfActive('group-edit', 'replace');
                  }}
                  className="px-4 py-2 text-xs font-semibold text-stone-600 hover:bg-stone-100 rounded-xl cursor-pointer"
                >
                  বাতিল
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-[#0B3D2E] text-[#C9A24B] text-xs font-bold rounded-xl flex items-center gap-1.5 shadow-sm cursor-pointer"
                >
                  {editingGroup ? <Save className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
                  <span>{editingGroup ? 'আপডেট করুন' : 'তৈরি করুন'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: Edit Existing Pricing Item */}
      {editingItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 animate-in fade-in duration-150">
          <div className="bg-white rounded-3xl max-w-lg w-full p-6 sm:p-8 shadow-2xl relative border-2 border-[#C9A24B] max-h-[calc(100vh-2rem)] overflow-y-auto">
            <button
              onClick={() => {
                setEditingItem(null);
                clearModalIfActive('pricing-edit', 'replace');
              }}
              className="absolute top-4 right-4 p-2 text-stone-400 hover:text-stone-700 rounded-full hover:bg-stone-100 transition-colors"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="border-b pb-3 mb-4">
              <span className="text-[10px] font-bold text-[#C9A24B] uppercase tracking-wider">
                মূল্য নির্ধারণ ও তথ্য সম্পাদনা
              </span>
              <h3 className="text-lg font-bold text-[#0B3D2E]">
                {editingItem.title}
              </h3>
            </div>

            <form onSubmit={handleSaveEdit} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-stone-700 mb-1">
                  শিরোনাম / প্যাকেজের নাম *
                </label>
                <input
                  type="text"
                  required
                  value={editingItem.title}
                  onChange={(e) => setEditingItem({ ...editingItem, title: e.target.value })}
                  className="w-full px-3 py-2 text-xs rounded-xl border border-stone-300 focus:outline-none focus:ring-2 focus:ring-[#C9A24B]"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-stone-700 mb-1">
                    নির্ধারিত মূল্য (BDT ৳) *
                  </label>
                  <input
                    type="number"
                    min="0"
                    required
                    value={editingItem.price}
                    onChange={(e) =>
                      setEditingItem({ ...editingItem, price: Number(e.target.value) || 0 })
                    }
                    className="w-full px-3 py-2 text-xs rounded-xl border border-stone-300 font-mono tabular-nums focus:outline-none focus:ring-2 focus:ring-[#C9A24B]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-stone-700 mb-1">
                    একক (Unit)
                  </label>
                  <input
                    type="text"
                    value={editingItem.unit || ''}
                    onChange={(e) => setEditingItem({ ...editingItem, unit: e.target.value })}
                    placeholder="যেমন: জনপ্রতি"
                    className="w-full px-3 py-2 text-xs rounded-xl border border-stone-300 focus:outline-none focus:ring-2 focus:ring-[#C9A24B]"
                  />
                </div>
              </div>

              {editingItem.category === 'package' && (
                <div>
                  <label className="block text-xs font-bold text-stone-700 mb-1">
                    সফরের স্থায়িত্বকাল (Duration in Days)
                  </label>
                  <input
                    type="number"
                    min="1"
                    value={editingItem.durationDays || ''}
                    onChange={(e) =>
                      setEditingItem({
                        ...editingItem,
                        durationDays: Number(e.target.value) || undefined
                      })
                    }
                    placeholder="যেমন: ১৫ বা ৪০"
                    className="w-full px-3 py-2 text-xs rounded-xl border border-stone-300 font-mono focus:outline-none focus:ring-2 focus:ring-[#C9A24B]"
                  />
                </div>
              )}

              <div>
                <label className="block text-xs font-bold text-stone-700 mb-1">
                  উপ-শিরোনাম (Subtitle / Key Feature)
                </label>
                <input
                  type="text"
                  value={editingItem.subtitle || ''}
                  onChange={(e) => setEditingItem({ ...editingItem, subtitle: e.target.value })}
                  placeholder="সংক্ষিপ্ত বৈশিষ্ট্য"
                  className="w-full px-3 py-2 text-xs rounded-xl border border-stone-300 focus:outline-none focus:ring-2 focus:ring-[#C9A24B]"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-stone-700 mb-1">
                  বিস্তারিত বিবরণ (Description)
                </label>
                <textarea
                  rows={3}
                  value={editingItem.description || ''}
                  onChange={(e) => setEditingItem({ ...editingItem, description: e.target.value })}
                  placeholder="প্যাকেজ বা খরচের সুযোগ-সুবিধা লিখুন..."
                  className="w-full px-3 py-2 text-xs rounded-xl border border-stone-300 focus:outline-none focus:ring-2 focus:ring-[#C9A24B]"
                />
              </div>

              {editingItem.category === 'package' && (
                <div className="space-y-2">
                  <div>
                    <label className="block text-xs font-bold text-stone-700 mb-1">
                      হোমপেজ কার্ডের ৪টি সুবিধা (লাল দাগযুক্ত অপশন)
                    </label>
                    <p className="text-[11px] text-stone-500">
                      এখানে লেখা লাইনগুলো এই প্যাকেজের হোমপেজ কার্ডে দেখাবে। কোনো লাইন ফাঁকা রাখলে সেটি কার্ডে দেখাবে না।
                    </p>
                  </div>
                  {Array.from({ length: PACKAGE_FEATURE_COUNT }, (_, index) => (
                    <div key={index} className="flex items-center gap-2">
                      <span className="w-5 text-xs text-stone-400 font-mono">{index + 1}.</span>
                      <input
                        type="text"
                        maxLength={180}
                        value={editingItem.features === undefined ? DEFAULT_PACKAGE_FEATURES[index] : (editingItem.features[index] ?? '')}
                        onChange={(e) => {
                          const features = getPackageFeatureDraft(editingItem.features);
                          features[index] = e.target.value;
                          setEditingItem({ ...editingItem, features });
                        }}
                        placeholder={`প্যাকেজ সুবিধা ${index + 1}`}
                        className="flex-1 px-3 py-2 text-xs rounded-xl border border-stone-300 focus:outline-none focus:ring-2 focus:ring-[#C9A24B]"
                      />
                    </div>
                  ))}
                </div>
              )}

              <div className="flex items-center justify-end gap-2 pt-3 border-t">
                <button
                  type="button"
                  onClick={() => {
                    setEditingItem(null);
                    clearModalIfActive('pricing-edit', 'replace');
                  }}
                  className="px-4 py-2 text-xs font-semibold text-stone-600 hover:bg-stone-100 rounded-xl"
                >
                  বাতিল
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-[#0B3D2E] text-[#C9A24B] hover:bg-[#0B3D2E] text-xs font-bold rounded-xl flex items-center gap-1.5 shadow-sm"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>পরিবর্তন সংরক্ষণ করুন</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: Create New Pricing Item */}
      {isNewItemModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 animate-in fade-in duration-150">
          <div className="bg-white rounded-3xl max-w-lg w-full p-6 sm:p-8 shadow-2xl relative border-2 border-[#C9A24B] max-h-[calc(100vh-2rem)] overflow-y-auto">
            <button
              onClick={() => {
                setIsNewItemModalOpen(false);
                clearModalIfActive('pricing-edit', 'replace');
              }}
              className="absolute top-4 right-4 p-2 text-stone-400 hover:text-stone-700 rounded-full hover:bg-stone-100 transition-colors"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="border-b pb-3 mb-4">
              <span className="text-[10px] font-bold text-[#C9A24B] uppercase tracking-wider">
                নতুন মূল্য সংযোজন
              </span>
              <h3 className="text-lg font-bold text-[#0B3D2E]">
                {tabMeta[newItemForm.category].label} তৈরি করুন
              </h3>
            </div>

            <form onSubmit={handleSaveNewItem} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-stone-700 mb-1">
                  ক্যাটাগরি নির্বাচন *
                </label>
                <select
                  value={newItemForm.category}
                  onChange={(e) => {
                    const category = e.target.value as PricingCategory;
                    setNewItemForm({
                      ...newItemForm,
                      category,
                      features:
                        category === 'package' && newItemForm.features.length === 0
                          ? [...DEFAULT_PACKAGE_FEATURES]
                          : newItemForm.features
                    });
                  }}
                  className="w-full px-3 py-2 text-xs rounded-xl border border-stone-300 bg-white focus:outline-none focus:ring-2 focus:ring-[#C9A24B]"
                >
                  <option value="package">হজ ও ওমরাহ্ প্যাকেজ (Package)</option>
                  <option value="room">হোটেল রুম প্যাকেজ (Hotel Room)</option>
                  <option value="airfare">বিমান ও টিকিট (Airfare)</option>
                  <option value="incidental">আনুষঙ্গিক খরচ (Incidental Expenses)</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-stone-700 mb-1">
                  শিরোনাম / আইটেমের নাম *
                </label>
                <input
                  type="text"
                  required
                  placeholder="যেমন: এক্সক্লুসিভ ওমরাহ প্যাকেজ (১২ দিন)"
                  value={newItemForm.title}
                  onChange={(e) => setNewItemForm({ ...newItemForm, title: e.target.value })}
                  className="w-full px-3 py-2 text-xs rounded-xl border border-stone-300 focus:outline-none focus:ring-2 focus:ring-[#C9A24B]"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-stone-700 mb-1">
                    নির্ধারিত মূল্য (BDT ৳) *
                  </label>
                  <input
                    type="number"
                    min="0"
                    required
                    value={newItemForm.price}
                    onChange={(e) =>
                      setNewItemForm({ ...newItemForm, price: Number(e.target.value) || 0 })
                    }
                    className="w-full px-3 py-2 text-xs rounded-xl border border-stone-300 font-mono tabular-nums focus:outline-none focus:ring-2 focus:ring-[#C9A24B]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-stone-700 mb-1">
                    একক (Unit)
                  </label>
                  <input
                    type="text"
                    value={newItemForm.unit}
                    onChange={(e) => setNewItemForm({ ...newItemForm, unit: e.target.value })}
                    placeholder="যেমন: জনপ্রতি"
                    className="w-full px-3 py-2 text-xs rounded-xl border border-stone-300 focus:outline-none focus:ring-2 focus:ring-[#C9A24B]"
                  />
                </div>
              </div>

              {newItemForm.category === 'package' && (
                <div>
                  <label className="block text-xs font-bold text-stone-700 mb-1">
                    স্থায়িত্বকাল (দিন)
                  </label>
                  <input
                    type="number"
                    min="1"
                    value={newItemForm.durationDays || ''}
                    onChange={(e) =>
                      setNewItemForm({
                        ...newItemForm,
                        durationDays: Number(e.target.value) || 15
                      })
                    }
                    placeholder="১৫"
                    className="w-full px-3 py-2 text-xs rounded-xl border border-stone-300 font-mono focus:outline-none focus:ring-2 focus:ring-[#C9A24B]"
                  />
                </div>
              )}

              <div>
                <label className="block text-xs font-bold text-stone-700 mb-1">
                  সংক্ষিপ্ত উপ-শিরোনাম
                </label>
                <input
                  type="text"
                  value={newItemForm.subtitle}
                  onChange={(e) => setNewItemForm({ ...newItemForm, subtitle: e.target.value })}
                  placeholder="যেমন: ৫ তারকা হোটেল ও এক্সক্লুসিভ সুবিধা"
                  className="w-full px-3 py-2 text-xs rounded-xl border border-stone-300 focus:outline-none focus:ring-2 focus:ring-[#C9A24B]"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-stone-700 mb-1">
                  বিস্তারিত বিবরণ
                </label>
                <textarea
                  rows={3}
                  value={newItemForm.description}
                  onChange={(e) => setNewItemForm({ ...newItemForm, description: e.target.value })}
                  placeholder="এই ফি বা প্যাকেজের মধ্যে কী কী অন্তর্ভুক্ত রয়েছে..."
                  className="w-full px-3 py-2 text-xs rounded-xl border border-stone-300 focus:outline-none focus:ring-2 focus:ring-[#C9A24B]"
                />
              </div>

              {newItemForm.category === 'package' && (
                <div className="space-y-2">
                  <div>
                    <label className="block text-xs font-bold text-stone-700 mb-1">
                      হোমপেজ কার্ডের ৪টি সুবিধা (লাল দাগযুক্ত অপশন)
                    </label>
                    <p className="text-[11px] text-stone-500">
                      এখানে লেখা লাইনগুলো এই প্যাকেজের হোমপেজ কার্ডে দেখাবে। কোনো লাইন ফাঁকা রাখলে সেটি কার্ডে দেখাবে না।
                    </p>
                  </div>
                  {Array.from({ length: PACKAGE_FEATURE_COUNT }, (_, index) => (
                    <div key={index} className="flex items-center gap-2">
                      <span className="w-5 text-xs text-stone-400 font-mono">{index + 1}.</span>
                      <input
                        type="text"
                        maxLength={180}
                        value={newItemForm.features[index] ?? ''}
                        onChange={(e) => {
                          const features = getPackageFeatureDraft(newItemForm.features);
                          features[index] = e.target.value;
                          setNewItemForm({ ...newItemForm, features });
                        }}
                        placeholder={`প্যাকেজ সুবিধা ${index + 1}`}
                        className="flex-1 px-3 py-2 text-xs rounded-xl border border-stone-300 focus:outline-none focus:ring-2 focus:ring-[#C9A24B]"
                      />
                    </div>
                  ))}
                </div>
              )}

              <div className="flex items-center justify-end gap-2 pt-3 border-t">
                <button
                  type="button"
                  onClick={() => {
                    setIsNewItemModalOpen(false);
                    clearModalIfActive('pricing-edit', 'replace');
                  }}
                  className="px-4 py-2 text-xs font-semibold text-stone-600 hover:bg-stone-100 rounded-xl"
                >
                  বাতিল
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-[#0B3D2E] text-[#C9A24B] hover:bg-[#0B3D2E] text-xs font-bold rounded-xl flex items-center gap-1.5 shadow-sm"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>তালিকাভুক্ত করুন</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
