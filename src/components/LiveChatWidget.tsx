import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  parseAppHash,
  setModalQueryOnCurrentRoute,
  clearModalIfActive,
  ROUTE_CHANGE_EVENT
} from '../utils/adminRoutes';
import { createPortal } from 'react-dom';
import {
  ArrowLeft,
  CheckCheck,
  MessageCircle,
  Phone,
  RefreshCw,
  RotateCcw,
  Send,
  User,
  X
} from 'lucide-react';
import { useAdmin } from '../context/AdminContext';
import { useSite } from '../context/SiteContext';
import { WhatsAppIcon } from './BrandIcons';
import { toCallHrefFromWhatsApp, toTelHref, toWhatsAppDigits } from '../utils/phone';

interface ChatMessage {
  id: string;
  sender: 'visitor' | 'agent';
  text: string;
  time: string;
  timestamp?: string;
  whatsappText?: string;
}

interface AdminThread {
  sessionId: string;
  visitorName: string;
  visitorPhone: string;
  updatedAt: string;
  unreadCount: number;
  messages: {
    id: string;
    sender: 'visitor' | 'agent';
    text: string;
    timestamp: string;
  }[];
  inquiryId?: string;
  inquiryStatus?: 'pending' | 'approved' | 'contacted' | 'rejected';
}

const MESSAGES_STORAGE_KEY = 'muttaqi_live_chat_messages_v1';
const VISITOR_STORAGE_KEY = 'muttaqi_live_chat_visitor_v1';
const SESSION_STORAGE_KEY = 'muttaqi_live_chat_session_v1';

const QUICK_TOPICS = [
  'হজ্জ প্যাকেজ সম্পর্কে জানতে চাই',
  'ওমরাহ প্যাকেজ ও খরচ জানতে চাই',
  'ভিসা প্রসেসিং সম্পর্কে জানতে চাই',
  'বিমান টিকেট ও হোটেল বুকিং'
];

const formatTime = (iso?: string): string => {
  try {
    const d = iso ? new Date(iso) : new Date();
    if (Number.isNaN(d.getTime())) return '';
    return d.toLocaleTimeString('bn-BD', { hour: '2-digit', minute: '2-digit' });
  } catch {
    return new Date().toTimeString().slice(0, 5);
  }
};

const getOrCreateSessionId = (): string => {
  try {
    const saved = localStorage.getItem(SESSION_STORAGE_KEY);
    if (saved && /^[a-zA-Z0-9_-]{12,64}$/.test(saved)) return saved;
  } catch {
    // ignore storage errors
  }
  const randomPart =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().replace(/-/g, '')
      : `${Date.now()}${Math.random().toString(36).slice(2, 12)}`;
  const id = `mc_${randomPart}`.slice(0, 32);
  try {
    localStorage.setItem(SESSION_STORAGE_KEY, id);
  } catch {
    // ignore storage errors
  }
  return id;
};

const getWhatsAppNumber = (raw?: string, fallback?: string): string => {
  const digits = toWhatsAppDigits(raw, toWhatsAppDigits(fallback, '8801768232501'));
  if (digits.startsWith('01') && digits.length === 11) return `88${digits}`;
  return digits;
};

const extractSessionFromNotes = (notes?: string): string | null => {
  if (!notes) return null;
  const m = notes.match(/\[#([a-zA-Z0-9_-]{12,64})\]/);
  return m ? m[1] : null;
};

const parseInquiryReplies = (notes?: string): { id: string; text: string; timestamp: string }[] => {
  if (!notes) return [];
  const lines = notes.split('\n');
  const out: { id: string; text: string; timestamp: string }[] = [];
  lines.forEach((line, idx) => {
    const m = line.match(/^অ্যাডমিন উত্তর:\s*(.+)$/);
    if (m && m[1]?.trim()) {
      out.push({
        id: `inq-reply-${idx}`,
        text: m[1].trim(),
        timestamp: ''
      });
    }
  });
  return out;
};

const buildWelcomeMessage = (): ChatMessage => ({
  id: 'welcome',
  sender: 'agent',
  text: 'আসসালামু আলাইকুম! মুত্তাকী হজ্ব ও কন্সাল্টেন্সিতে স্বাগতম। আপনার প্রশ্ন এখানে লিখুন বা সরাসরি হোয়াটসঅ্যাপে আমাদের সাথে লাইভ চ্যাট করুন।',
  time: formatTime()
});

export const LiveChatWidget: React.FC = () => {
  const {
    companyInfo,
    addInquiry,
    isAdminLoggedIn,
    inquiries,
    updateInquiryStatus,
    showToast
  } = useAdmin();
  const { siteSettings } = useSite();

  const [isOpen, setIsOpen] = useState(false);

  useEffect(() => {
    const syncChatRoute = () => {
      if (!isAdminLoggedIn) return;
      const parsed = parseAppHash();
      if (parsed.page === 'admin' && parsed.modal === 'chat-inbox') {
        setIsOpen(true);
      }
    };
    syncChatRoute();
    window.addEventListener('hashchange', syncChatRoute);
    window.addEventListener(ROUTE_CHANGE_EVENT, syncChatRoute);
    return () => {
      window.removeEventListener('hashchange', syncChatRoute);
      window.removeEventListener(ROUTE_CHANGE_EVENT, syncChatRoute);
    };
  }, [isAdminLoggedIn]);
  const [draft, setDraft] = useState('');
  const [showContactBar, setShowContactBar] = useState(false);
  const [cloudApiActive, setCloudApiActive] = useState(false);
  const [sessionId] = useState<string>(() => getOrCreateSessionId());

  // Visitor state
  const [visitorName, setVisitorName] = useState(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(VISITOR_STORAGE_KEY) || '{}');
      return typeof saved.name === 'string' ? saved.name : '';
    } catch {
      return '';
    }
  });
  const [visitorPhone, setVisitorPhone] = useState(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(VISITOR_STORAGE_KEY) || '{}');
      return typeof saved.phone === 'string' ? saved.phone : '';
    } catch {
      return '';
    }
  });
  const [messages, setMessages] = useState<ChatMessage[]>(() => {
    try {
      const raw = localStorage.getItem(MESSAGES_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch {
      // ignore storage errors
    }
    return [buildWelcomeMessage()];
  });

  // Admin inbox state
  const [serverThreads, setServerThreads] = useState<AdminThread[]>([]);
  const [selectedSessionId, setSelectedSessionId] = useState<string | null>(null);
  const [adminReplyDraft, setAdminReplyDraft] = useState('');
  const [sendingReply, setSendingReply] = useState(false);
  const [loadingThreads, setLoadingThreads] = useState(false);

  const scrollEndRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const waDigits = useMemo(
    () =>
      getWhatsAppNumber(
        siteSettings.footer?.whatsapp || companyInfo.whatsapp,
        siteSettings.footer?.phone || companyInfo.phone1
      ),
    [siteSettings.footer?.whatsapp, siteSettings.footer?.phone, companyInfo.whatsapp, companyInfo.phone1]
  );

  const telHref = useMemo(
    () =>
      toCallHrefFromWhatsApp(
        siteSettings.footer?.whatsapp || companyInfo.whatsapp,
        siteSettings.footer?.phone || companyInfo.phone1
      ),
    [siteSettings.footer?.whatsapp, siteSettings.footer?.phone, companyInfo.whatsapp, companyInfo.phone1]
  );

  const siteTitle = siteSettings.siteNameBn || companyInfo.name || 'মুত্তাকী হজ্ব ও কন্সাল্টেন্সি';
  const logoSrc = siteSettings.logoUrl || '';

  // Persist visitor messages locally
  useEffect(() => {
    if (isAdminLoggedIn) return;
    try {
      localStorage.setItem(MESSAGES_STORAGE_KEY, JSON.stringify(messages.slice(-40)));
    } catch {
      // ignore quota errors
    }
  }, [messages, isAdminLoggedIn]);

  useEffect(() => {
    if (isAdminLoggedIn) return;
    try {
      localStorage.setItem(
        VISITOR_STORAGE_KEY,
        JSON.stringify({ name: visitorName, phone: visitorPhone })
      );
    } catch {
      // ignore storage errors
    }
  }, [visitorName, visitorPhone, isAdminLoggedIn]);

  // Reset open thread view when auth mode flips
  useEffect(() => {
    setSelectedSessionId(null);
    setAdminReplyDraft('');
  }, [isAdminLoggedIn]);

  useEffect(() => {
    if (!isOpen) return;
    scrollEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    const t = setTimeout(() => inputRef.current?.focus(), 180);
    return () => clearTimeout(t);
  }, [isOpen, messages.length, selectedSessionId, serverThreads.length]);

  // Check WhatsApp Cloud API status
  useEffect(() => {
    if (!isOpen || isAdminLoggedIn) return;
    let active = true;
    fetch('/api/whatsapp/status')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!active || !data) return;
        setCloudApiActive(Boolean(data.configured));
      })
      .catch(() => {
        if (active) setCloudApiActive(false);
      });
    return () => {
      active = false;
    };
  }, [isOpen, isAdminLoggedIn]);

  // Visitor live polling (works both for Admin Panel replies AND Meta Cloud API replies!)
  useEffect(() => {
    if (!isOpen || isAdminLoggedIn) return;
    let active = true;
    const poll = () => {
      fetch(`/api/whatsapp/messages?sessionId=${encodeURIComponent(sessionId)}`)
        .then((res) => (res.ok ? res.json() : null))
        .then((data) => {
          if (!active || !data || !Array.isArray(data.messages)) return;
          const serverReplies: ChatMessage[] = data.messages
            .filter((m: { sender?: string; text?: string }) => m.sender === 'agent' && m.text)
            .map((m: { id: string; text: string; timestamp?: string }) => ({
              id: m.id,
              sender: 'agent' as const,
              text: m.text,
              time: formatTime(m.timestamp),
              timestamp: m.timestamp
            }));
          if (serverReplies.length === 0) return;
          setMessages((prev) => {
            const existingIds = new Set(prev.map((m) => m.id));
            const newOnes = serverReplies.filter((m) => !existingIds.has(m.id));
            return newOnes.length > 0 ? [...prev, ...newOnes] : prev;
          });
        })
        .catch(() => {
          // ignore transient polling failure
        });
    };
    poll();
    const timer = setInterval(poll, 5000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [isOpen, isAdminLoggedIn, sessionId]);

  // Admin: fetch all live chat threads from server
  const fetchAdminThreads = useCallback(async (showSpinner = false) => {
    if (showSpinner) setLoadingThreads(true);
    try {
      const res = await fetch('/api/whatsapp/threads');
      if (!res.ok) return;
      const data = await res.json();
      if (Array.isArray(data?.threads)) {
        setServerThreads(data.threads);
      }
    } catch {
      // gracefully fall back to Supabase-synced inquiries
    } finally {
      if (showSpinner) setLoadingThreads(false);
    }
  }, []);

  useEffect(() => {
    if (!isAdminLoggedIn) return;
    fetchAdminThreads(false);
    const timer = setInterval(() => fetchAdminThreads(false), isOpen ? 5000 : 12000);
    return () => clearInterval(timer);
  }, [isAdminLoggedIn, isOpen, fetchAdminThreads]);

  // Merge live server threads with Supabase-persisted live-chat inquiries
  const mergedAdminThreads = useMemo<AdminThread[]>(() => {
    const byId = new Map<string, AdminThread>();

    serverThreads.forEach((t) => {
      byId.set(t.sessionId, { ...t, messages: [...(t.messages || [])] });
    });

    inquiries
      .filter((inq) => inq.serviceId === 'live-chat')
      .forEach((inq) => {
        const sid = extractSessionFromNotes(inq.adminNotes) || `inq_${inq.id}`;
        const existing = byId.get(sid);
        const inquiryMsgText = (inq.message || '').trim();
        const inquiryReplies = parseInquiryReplies(inq.adminNotes);

        if (existing) {
          existing.inquiryId = inq.id;
          existing.inquiryStatus = inq.status;
          if (!existing.visitorName && inq.name && inq.name !== 'লাইভ চ্যাট দর্শক') {
            existing.visitorName = inq.name;
          }
          if (!existing.visitorPhone && inq.phone && inq.phone !== 'প্রদান করা হয়নি') {
            existing.visitorPhone = inq.phone;
          }
          if (
            inquiryMsgText &&
            !existing.messages.some((m) => m.sender === 'visitor' && m.text === inquiryMsgText)
          ) {
            existing.messages.unshift({
              id: `inq-v-${inq.id}`,
              sender: 'visitor',
              text: inquiryMsgText,
              timestamp: inq.date || existing.updatedAt
            });
          }
          inquiryReplies.forEach((rep) => {
            if (!existing.messages.some((m) => m.sender === 'agent' && m.text === rep.text)) {
              existing.messages.push({
                id: `${inq.id}-${rep.id}`,
                sender: 'agent',
                text: rep.text,
                timestamp: inq.date || existing.updatedAt
              });
            }
          });
          return;
        }

        const fallbackMsgs: AdminThread['messages'] = [];
        if (inquiryMsgText) {
          fallbackMsgs.push({
            id: `inq-v-${inq.id}`,
            sender: 'visitor',
            text: inquiryMsgText,
            timestamp: inq.date || ''
          });
        }
        inquiryReplies.forEach((rep) => {
          fallbackMsgs.push({
            id: `${inq.id}-${rep.id}`,
            sender: 'agent',
            text: rep.text,
            timestamp: inq.date || ''
          });
        });

        byId.set(sid, {
          sessionId: sid,
          visitorName: inq.name || 'লাইভ চ্যাট দর্শক',
          visitorPhone: inq.phone && inq.phone !== 'প্রদান করা হয়নি' ? inq.phone : '',
          updatedAt: inq.date || new Date(0).toISOString(),
          unreadCount: inq.status === 'pending' ? 1 : 0,
          messages: fallbackMsgs,
          inquiryId: inq.id,
          inquiryStatus: inq.status
        });
      });

    return Array.from(byId.values()).sort((a, b) =>
      String(b.updatedAt || '').localeCompare(String(a.updatedAt || ''))
    );
  }, [serverThreads, inquiries]);

  const totalUnread = useMemo(
    () => mergedAdminThreads.reduce((sum, t) => sum + (t.unreadCount > 0 ? t.unreadCount : 0), 0),
    [mergedAdminThreads]
  );

  const activeAdminThread = useMemo(
    () => mergedAdminThreads.find((t) => t.sessionId === selectedSessionId) || null,
    [mergedAdminThreads, selectedSessionId]
  );

  const handleSelectAdminThread = (thread: AdminThread) => {
    setSelectedSessionId(thread.sessionId);
    setAdminReplyDraft('');
    if (!thread.sessionId.startsWith('inq_')) {
      fetch(`/api/whatsapp/threads/${encodeURIComponent(thread.sessionId)}/read`, {
        method: 'POST'
      })
        .then(() => {
          setServerThreads((prev) =>
            prev.map((t) =>
              t.sessionId === thread.sessionId ? { ...t, unreadCount: 0 } : t
            )
          );
        })
        .catch(() => {});
    }
  };

  const handleAdminSendReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeAdminThread) return;
    const text = adminReplyDraft.trim();
    if (!text || sendingReply) return;

    setSendingReply(true);
    try {
      const targetSession = activeAdminThread.sessionId;
      let waDelivered = false;

      if (!targetSession.startsWith('inq_')) {
        const res = await fetch('/api/whatsapp/reply', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            sessionId: targetSession,
            text,
            visitorName: activeAdminThread.visitorName,
            visitorPhone: activeAdminThread.visitorPhone
          })
        });
        if (res.ok) {
          const data = await res.json();
          waDelivered = Boolean(data?.whatsappDelivered);
          if (data?.message) {
            setServerThreads((prev) => {
              const idx = prev.findIndex((t) => t.sessionId === targetSession);
              if (idx < 0) {
                return [
                  {
                    ...activeAdminThread,
                    unreadCount: 0,
                    updatedAt: data.message.timestamp,
                    messages: [...activeAdminThread.messages, data.message]
                  },
                  ...prev
                ];
              }
              return prev.map((t) =>
                t.sessionId === targetSession
                  ? {
                      ...t,
                      unreadCount: 0,
                      updatedAt: data.message.timestamp,
                      messages: [...t.messages, data.message]
                    }
                  : t
              );
            });
          }
        }
      }

      // Persist reply to Supabase-synced inquiry record
      if (activeAdminThread.inquiryId) {
        const inq = inquiries.find((i) => i.id === activeAdminThread.inquiryId);
        const prevNotes = (inq?.adminNotes || '').trim();
        const nextNotes = `${prevNotes ? `${prevNotes}\n` : ''}অ্যাডমিন উত্তর: ${text}`;
        updateInquiryStatus(activeAdminThread.inquiryId, 'contacted', nextNotes);
      }

      setAdminReplyDraft('');
      showToast(
        waDelivered
          ? 'উত্তর পাঠানো হয়েছে (ওয়েবসাইট ও হোয়াটসঅ্যাপে পৌঁছেছে)!'
          : 'উত্তর সফলভাবে পাঠানো হয়েছে!'
      );
    } catch {
      showToast('উত্তর পাঠানো যায়নি, আবার চেষ্টা করুন।');
    } finally {
      setSendingReply(false);
    }
  };

  const makeWhatsAppHref = (text?: string): string => {
    const cleanText = (text || '').trim();
    const header = visitorName.trim() ? `নাম: ${visitorName.trim()}\n` : '';
    const phoneLine = visitorPhone.trim() ? `মোবাইল: ${visitorPhone.trim()}\n` : '';
    const body = cleanText
      ? cleanText
      : 'আসসালামু আলাইকুম, আমি মুত্তাকী হজ্ব ও কন্সাল্টেন্সি ওয়েবসাইট থেকে লাইভ চ্যাট করতে চাই।';
    return `https://wa.me/${waDigits}?text=${encodeURIComponent(`${header}${phoneLine}${body}`)}`;
  };

  const latestVisitorText = useMemo(() => {
    const visitorMsgs = messages.filter((m) => m.sender === 'visitor');
    if (visitorMsgs.length === 0) return draft.trim();
    return visitorMsgs.slice(-3).map((m) => m.text).join('\n');
  }, [messages, draft]);

  const sendVisitorMessage = (rawText: string) => {
    const text = rawText.trim();
    if (!text) return;

    const now = formatTime();
    const userMsg: ChatMessage = {
      id: `v-${Date.now()}`,
      sender: 'visitor',
      text,
      time: now
    };

    const replyMsg: ChatMessage = {
      id: `a-${Date.now() + 1}`,
      sender: 'agent',
      text: cloudApiActive
        ? 'জাযাকাল্লাহু খাইর! আপনার বার্তাটি আমাদের অ্যাডমিন প্যানেল ও হোয়াটসঅ্যাপে পাঠানো হয়েছে। উত্তর এখানেই দেখতে পাবেন।'
        : 'জাযাকাল্লাহু খাইর! আপনার বার্তাটি আমাদের অ্যাডমিন ইনবক্সে পাঠানো হয়েছে। আমাদের প্রতিনিধি উত্তর দিলে এখানেই দেখতে পাবেন, অথবা নিচের বাটনে সরাসরি হোয়াটসঅ্যাপেও কথা বলতে পারেন।',
      time: now,
      whatsappText: text
    };

    setMessages((prev) => [...prev, userMsg, replyMsg]);
    setDraft('');

    addInquiry({
      name: visitorName.trim() || 'লাইভ চ্যাট দর্শক',
      phone: visitorPhone.trim() || 'প্রদান করা হয়নি',
      serviceId: 'live-chat',
      serviceName: 'ওয়েবসাইট লাইভ চ্যাট',
      registrationType: 'general',
      travelers: '১ জন',
      message: text,
      adminNotes: `[#${sessionId}]`
    });

    fetch('/api/whatsapp/send', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        sessionId,
        text,
        visitorName: visitorName.trim(),
        visitorPhone: visitorPhone.trim()
      })
    }).catch(() => {
      // direct WhatsApp link and Admin Inbox remain available as fallback
    });
  };

  const handleVisitorSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    sendVisitorMessage(draft);
  };

  const handleResetChat = () => {
    setMessages([buildWelcomeMessage()]);
    setDraft('');
  };

  if (typeof document === 'undefined') return null;

  return createPortal(
    <div className="fixed right-4 sm:right-6 bottom-5 sm:bottom-7 z-[65] flex flex-col items-end gap-3">
      {/* Chat Window */}
      {isOpen && (
        <div
          role="dialog"
          aria-label={isAdminLoggedIn ? 'অ্যাডমিন চ্যাট ইনবক্স' : 'মুত্তাকী লাইভ চ্যাট'}
          className="w-[calc(100vw-2rem)] sm:w-[385px] max-h-[min(570px,calc(100vh-6.5rem))] bg-white rounded-3xl shadow-[0_20px_60px_rgba(7,31,23,0.32)] border border-[#C9A24B]/45 overflow-hidden flex flex-col animate-in fade-in slide-in-from-bottom-4 duration-200"
        >
          {/* ADMIN INBOX MODE */}
          {isAdminLoggedIn ? (
            <>
              {/* Admin Header */}
              <div className="bg-gradient-to-r from-[#0B3D2E] via-[#0B3D2E] to-[#0B3D2E] text-white px-4 py-3.5 flex items-center justify-between gap-2.5 border-b border-[#C9A24B]/40 shrink-0">
                <div className="flex items-center gap-2.5 min-w-0">
                  {activeAdminThread ? (
                    <button
                      type="button"
                      onClick={() => setSelectedSessionId(null)}
                      className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 text-[#C9A24B] flex items-center justify-center cursor-pointer shrink-0"
                      aria-label="তালিকায় ফিরুন"
                    >
                      <ArrowLeft className="w-4 h-4" />
                    </button>
                  ) : (
                    <div className="w-9 h-9 rounded-full bg-[#C9A24B] text-[#0B3D2E] flex items-center justify-center shrink-0">
                      <MessageCircle className="w-5 h-5" />
                    </div>
                  )}
                  <div className="min-w-0">
                    <h3 className="text-sm font-black text-white leading-tight truncate">
                      {activeAdminThread
                        ? activeAdminThread.visitorName || 'লাইভ চ্যাট দর্শক'
                        : `চ্যাট ইনবক্স (${mergedAdminThreads.length})`}
                    </h3>
                    <p className="text-[11px] text-[#C9A24B] font-semibold truncate mt-0.5">
                      {activeAdminThread
                        ? activeAdminThread.visitorPhone || 'মোবাইল নম্বর দেওয়া হয়নি'
                        : totalUnread > 0
                        ? `${totalUnread}টি অপঠিত বার্তা`
                        : 'দর্শকদের বার্তা ও সরাসরি উত্তর'}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  {activeAdminThread && activeAdminThread.visitorPhone && (
                    <>
                      <a
                        href={`https://wa.me/${getWhatsAppNumber(activeAdminThread.visitorPhone)}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        title="হোয়াটসঅ্যাপে চ্যাট"
                        className="w-8 h-8 rounded-full bg-[#25D366] hover:bg-[#1fa855] text-white flex items-center justify-center"
                      >
                        <WhatsAppIcon className="w-4 h-4 text-white" />
                      </a>
                      <a
                        href={toTelHref(activeAdminThread.visitorPhone)}
                        title="কল করুন"
                        className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 text-[#C9A24B] flex items-center justify-center"
                      >
                        <Phone className="w-3.5 h-3.5" />
                      </a>
                    </>
                  )}
                  {!activeAdminThread && (
                    <button
                      type="button"
                      onClick={() => fetchAdminThreads(true)}
                      title="রিফ্রেশ"
                      aria-label="রিফ্রেশ"
                      className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center cursor-pointer"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${loadingThreads ? 'animate-spin' : ''}`} />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setIsOpen(false);
                      clearModalIfActive('chat-inbox', 'replace');
                    }}
                    title="বন্ধ করুন"
                    aria-label="চ্যাট বন্ধ করুন"
                    className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {/* Admin Conversation List */}
              {!activeAdminThread ? (
                <div className="flex-1 overflow-y-auto divide-y divide-stone-100 bg-white min-h-[260px]">
                  {mergedAdminThreads.length === 0 ? (
                    <div className="py-12 px-5 text-center space-y-2">
                      <div className="w-12 h-12 rounded-2xl bg-emerald-50 text-emerald-700 flex items-center justify-center mx-auto">
                        <MessageCircle className="w-6 h-6" />
                      </div>
                      <p className="text-sm font-bold text-stone-700">এখনো কোনো চ্যাট বার্তা আসেনি</p>
                      <p className="text-xs text-stone-400">
                        হোমপেজ থেকে কোনো দর্শক মেসেজ দিলে সাথে সাথে এখানে দেখা যাবে।
                      </p>
                    </div>
                  ) : (
                    mergedAdminThreads.map((thread) => {
                      const lastMsg = thread.messages[thread.messages.length - 1];
                      return (
                        <button
                          key={thread.sessionId}
                          type="button"
                          onClick={() => handleSelectAdminThread(thread)}
                          className="w-full p-3.5 flex items-start gap-3 hover:bg-emerald-50/60 transition-colors text-left cursor-pointer"
                        >
                          <div className="w-10 h-10 rounded-full bg-[#0B3D2E] text-[#C9A24B] flex items-center justify-center font-bold text-sm shrink-0">
                            <User className="w-4 h-4" />
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-xs font-extrabold text-stone-900 truncate">
                                {thread.visitorName || 'লাইভ চ্যাট দর্শক'}
                              </span>
                              <span className="text-[10px] text-stone-400 shrink-0">
                                {formatTime(thread.updatedAt)}
                              </span>
                            </div>
                            {thread.visitorPhone && (
                              <p className="text-[11px] font-mono text-emerald-700 truncate">
                                {thread.visitorPhone}
                              </p>
                            )}
                            <p className="text-xs text-stone-600 truncate mt-0.5">
                              {lastMsg
                                ? `${lastMsg.sender === 'agent' ? 'আপনি: ' : ''}${lastMsg.text}`
                                : 'নতুন কথোপকথন'}
                            </p>
                          </div>
                          {thread.unreadCount > 0 && (
                            <span className="px-2 py-0.5 rounded-full bg-rose-600 text-white text-[10px] font-black shrink-0">
                              {thread.unreadCount}
                            </span>
                          )}
                        </button>
                      );
                    })
                  )}
                </div>
              ) : (
                <>
                  {/* Admin Thread Messages */}
                  <div className="flex-1 overflow-y-auto px-3.5 py-3 space-y-2.5 bg-[#EFEAE2] min-h-[240px]">
                    {activeAdminThread.messages.length === 0 ? (
                      <p className="text-center text-xs text-stone-500 py-8">কোনো বার্তা নেই</p>
                    ) : (
                      activeAdminThread.messages.map((msg) => {
                        const isAgent = msg.sender === 'agent';
                        return (
                          <div
                            key={msg.id}
                            className={`flex ${isAgent ? 'justify-end' : 'justify-start'}`}
                          >
                            <div
                              className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed shadow-2xs ${
                                isAgent
                                  ? 'bg-[#DCF8C6] text-stone-900 rounded-br-sm border border-[#bde6a0]'
                                  : 'bg-white text-stone-800 rounded-bl-sm border border-stone-200/80'
                              }`}
                            >
                              <p className="whitespace-pre-wrap break-words">{msg.text}</p>
                              <div className="mt-1 flex items-center justify-end gap-1 text-[10px] text-stone-500">
                                <span>{formatTime(msg.timestamp)}</span>
                                {isAgent && <CheckCheck className="w-3.5 h-3.5 text-sky-600" />}
                              </div>
                            </div>
                          </div>
                        );
                      })
                    )}
                    <div ref={scrollEndRef} />
                  </div>

                  {/* Admin Reply Composer */}
                  <form
                    onSubmit={handleAdminSendReply}
                    className="bg-white border-t border-stone-200 p-3 flex items-center gap-2 shrink-0"
                  >
                    <input
                      ref={inputRef}
                      type="text"
                      value={adminReplyDraft}
                      onChange={(e) => setAdminReplyDraft(e.target.value)}
                      placeholder="দর্শকের উত্তর লিখুন..."
                      className="flex-1 px-3.5 py-2 rounded-full border border-stone-300 bg-stone-50 focus:bg-white text-xs text-stone-900 placeholder:text-stone-400 focus:outline-none focus:ring-2 focus:ring-[#1FA855]/35"
                    />
                    <button
                      type="submit"
                      disabled={!adminReplyDraft.trim() || sendingReply}
                      aria-label="উত্তর পাঠান"
                      className="w-9 h-9 rounded-full bg-[#0B3D2E] hover:bg-[#0B3D2E] disabled:opacity-45 text-[#C9A24B] flex items-center justify-center transition-colors cursor-pointer shrink-0 shadow-xs"
                    >
                      <Send className="w-4 h-4" />
                    </button>
                  </form>
                </>
              )}
            </>
          ) : (
            /* VISITOR LIVE CHAT MODE */
            <>
              {/* Header */}
              <div className="bg-gradient-to-r from-[#0B3D2E] via-[#0B3D2E] to-[#0B3D2E] text-white px-4 py-3.5 flex items-center justify-between gap-2.5 border-b border-[#C9A24B]/40 shrink-0">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="relative w-10 h-10 rounded-full bg-white p-0.5 shrink-0 ring-2 ring-[#C9A24B]/70 flex items-center justify-center">
                    {logoSrc ? (
                      <img
                        src={logoSrc}
                        alt={siteTitle}
                        className="w-full h-full rounded-full object-contain"
                      />
                    ) : (
                      <div className="w-full h-full rounded-full bg-[#0B3D2E] flex items-center justify-center text-[#C9A24B]">
                        <MessageCircle className="w-5 h-5" />
                      </div>
                    )}
                    <span className="absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full bg-[#25D366] ring-2 ring-[#0B3D2E]" />
                  </div>
                  <div className="min-w-0">
                    <h3 className="text-sm font-black text-white leading-tight truncate">
                      মুত্তাকী লাইভ চ্যাট
                    </h3>
                    <p className="text-[11px] text-[#C9A24B] font-semibold flex items-center gap-1 mt-0.5">
                      <span className="w-1.5 h-1.5 rounded-full bg-[#25D366] inline-block animate-pulse" />
                      <span className="truncate">অনলাইন · সরাসরি ও হোয়াটসঅ্যাপ</span>
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  <a
                    href={makeWhatsAppHref(latestVisitorText)}
                    target="_blank"
                    rel="noopener noreferrer"
                    title="হোয়াটসঅ্যাপে খুলুন"
                    aria-label="হোয়াটসঅ্যাপে খুলুন"
                    className="w-8 h-8 rounded-full bg-[#25D366] hover:bg-[#1fa855] text-white flex items-center justify-center transition-colors shadow-xs"
                  >
                    <WhatsAppIcon className="w-4 h-4 text-white" />
                  </a>
                  <button
                    type="button"
                    onClick={handleResetChat}
                    title="নতুন চ্যাট"
                    aria-label="নতুন চ্যাট"
                    className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center transition-colors cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setIsOpen(false);
                      clearModalIfActive('chat-inbox', 'replace');
                    }}
                    title="বন্ধ করুন"
                    aria-label="চ্যাট বন্ধ করুন"
                    className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center transition-colors cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {/* Optional Visitor Contact Info Toggle */}
              <div className="bg-[#F8F9F7] border-b border-stone-200 px-3.5 py-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setShowContactBar((v) => !v)}
                  className="w-full flex items-center justify-between text-[11px] font-bold text-[#0B3D2E] cursor-pointer"
                >
                  <span className="inline-flex items-center gap-1.5 truncate">
                    <User className="w-3.5 h-3.5 text-[#C9A24B]" />
                    <span>
                      {visitorName.trim() || visitorPhone.trim()
                        ? `${visitorName.trim() || 'নাম নেই'}${visitorPhone.trim() ? ` · ${visitorPhone.trim()}` : ''}`
                        : 'আপনার নাম ও মোবাইল দিন (ঐচ্ছিক)'}
                    </span>
                  </span>
                  <span className="text-[#8B6B23] shrink-0">
                    {showContactBar ? 'লুকান' : 'লিখুন'}
                  </span>
                </button>

                {showContactBar && (
                  <div className="grid grid-cols-2 gap-2 mt-2">
                    <input
                      type="text"
                      value={visitorName}
                      onChange={(e) => setVisitorName(e.target.value)}
                      placeholder="আপনার নাম"
                      className="px-2.5 py-1.5 rounded-lg border border-stone-300 bg-white text-xs text-stone-900 focus:outline-none focus:ring-1 focus:ring-[#0B3D2E]"
                    />
                    <input
                      type="tel"
                      value={visitorPhone}
                      onChange={(e) => setVisitorPhone(e.target.value)}
                      placeholder="মোবাইল নম্বর"
                      className="px-2.5 py-1.5 rounded-lg border border-stone-300 bg-white text-xs text-stone-900 focus:outline-none focus:ring-1 focus:ring-[#0B3D2E]"
                    />
                  </div>
                )}
              </div>

              {/* Messages Stream */}
              <div className="flex-1 overflow-y-auto px-3.5 py-3 space-y-2.5 bg-[#EFEAE2]">
                {messages.map((msg) => {
                  const isVisitor = msg.sender === 'visitor';
                  return (
                    <div
                      key={msg.id}
                      className={`flex ${isVisitor ? 'justify-end' : 'justify-start'}`}
                    >
                      <div
                        className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed shadow-2xs ${
                          isVisitor
                            ? 'bg-[#DCF8C6] text-stone-900 rounded-br-sm border border-[#bde6a0]'
                            : 'bg-white text-stone-800 rounded-bl-sm border border-stone-200/80'
                        }`}
                      >
                        <p className="whitespace-pre-wrap break-words">{msg.text}</p>

                        {msg.whatsappText && (
                          <a
                            href={makeWhatsAppHref(msg.whatsappText)}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="mt-2 w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#1FA855] hover:bg-[#198E47] text-white font-bold text-[11px] transition-colors shadow-2xs"
                          >
                            <WhatsAppIcon className="w-3.5 h-3.5 text-white shrink-0" />
                            <span>হোয়াটসঅ্যাপে পাঠান</span>
                          </a>
                        )}

                        <div
                          className={`mt-1 flex items-center gap-1 text-[10px] ${
                            isVisitor ? 'justify-end text-emerald-800/75' : 'justify-end text-stone-400'
                          }`}
                        >
                          <span>{msg.time}</span>
                          {isVisitor && <CheckCheck className="w-3.5 h-3.5 text-sky-600" />}
                        </div>
                      </div>
                    </div>
                  );
                })}

                {/* Quick Topic Chips */}
                {messages.length <= 1 && (
                  <div className="pt-1 flex flex-wrap gap-1.5">
                    {QUICK_TOPICS.map((topic) => (
                      <button
                        key={topic}
                        type="button"
                        onClick={() => sendVisitorMessage(topic)}
                        className="px-2.5 py-1.5 rounded-xl bg-white hover:bg-[#E7F6EC] text-[#0B3D2E] border border-[#C9A24B]/50 text-[11px] font-bold shadow-2xs transition-colors cursor-pointer"
                      >
                        {topic}
                      </button>
                    ))}
                  </div>
                )}

                <div ref={scrollEndRef} />
              </div>

              {/* Composer + WhatsApp Bridge Footer */}
              <div className="bg-white border-t border-stone-200 p-3 space-y-2 shrink-0">
                <form onSubmit={handleVisitorSubmit} className="flex items-center gap-2">
                  <input
                    ref={inputRef}
                    type="text"
                    value={draft}
                    onChange={(e) => setDraft(e.target.value)}
                    placeholder="আপনার বার্তা লিখুন..."
                    className="flex-1 px-3.5 py-2 rounded-full border border-stone-300 bg-stone-50 focus:bg-white text-xs text-stone-900 placeholder:text-stone-400 focus:outline-none focus:ring-2 focus:ring-[#1FA855]/35"
                  />
                  <button
                    type="submit"
                    disabled={!draft.trim()}
                    aria-label="বার্তা পাঠান"
                    className="w-9 h-9 rounded-full bg-[#0B3D2E] hover:bg-[#0B3D2E] disabled:opacity-45 text-[#C9A24B] flex items-center justify-center transition-colors cursor-pointer shrink-0 shadow-xs"
                  >
                    <Send className="w-4 h-4" />
                  </button>
                </form>

                <div className="grid grid-cols-2 gap-2">
                  <a
                    href={makeWhatsAppHref(draft.trim() || latestVisitorText)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="py-2 px-2.5 rounded-xl bg-[#1FA855] hover:bg-[#198E47] text-white font-bold text-[11px] flex items-center justify-center gap-1.5 transition-colors shadow-2xs"
                  >
                    <WhatsAppIcon className="w-3.5 h-3.5 text-white shrink-0" />
                    <span>হোয়াটসঅ্যাপে চ্যাট</span>
                  </a>

                  <a
                    href={telHref}
                    className="py-2 px-2.5 rounded-xl bg-stone-100 hover:bg-stone-200 text-[#0B3D2E] border border-stone-200 font-bold text-[11px] flex items-center justify-center gap-1.5 transition-colors"
                  >
                    <Phone className="w-3.5 h-3.5 text-[#0B3D2E] shrink-0" />
                    <span>কল করুন</span>
                  </a>
                </div>
              </div>
            </>
          )}
        </div>
      )}

      {/* Floating Launcher Pill */}
      <button
        type="button"
        onClick={() => {
          const next = !isOpen;
          setIsOpen(next);
          if (isAdminLoggedIn) {
            if (next) setModalQueryOnCurrentRoute('chat-inbox', null, undefined, 'push');
            else clearModalIfActive('chat-inbox', 'replace');
          }
        }}
        aria-expanded={isOpen}
        aria-label={
          isAdminLoggedIn
            ? isOpen
              ? 'চ্যাট ইনবক্স বন্ধ করুন'
              : 'চ্যাট ইনবক্স খুলুন'
            : isOpen
            ? 'লাইভ চ্যাট বন্ধ করুন'
            : 'লাইভ চ্যাট খুলুন'
        }
        className={`group relative flex items-center gap-2 px-4 py-3 rounded-full text-white font-bold text-xs sm:text-sm border-2 border-white/85 transition-all duration-200 hover:-translate-y-0.5 active:scale-95 cursor-pointer ${
          isAdminLoggedIn
            ? 'bg-gradient-to-r from-[#0B3D2E] to-[#0B3D2E] hover:from-[#0B3D2E] hover:to-[#136049] shadow-[0_10px_28px_rgba(11,61,46,0.45)]'
            : 'bg-gradient-to-r from-[#1FA855] to-[#168A44] hover:from-[#1b994c] hover:to-[#127739] shadow-[0_10px_28px_rgba(31,168,85,0.42)] hover:shadow-[0_14px_34px_rgba(31,168,85,0.52)]'
        }`}
      >
        {!isOpen && isAdminLoggedIn && totalUnread > 0 && (
          <span className="absolute -top-1.5 -right-1.5 min-w-[22px] h-[22px] px-1.5 rounded-full bg-rose-600 text-white text-[11px] font-black flex items-center justify-center ring-2 ring-white animate-pulse">
            {totalUnread}
          </span>
        )}
        {!isOpen && !isAdminLoggedIn && (
          <span
            aria-hidden="true"
            className="absolute -top-0.5 -right-0.5 w-3.5 h-3.5 rounded-full bg-[#C9A24B] ring-2 ring-white animate-pulse"
          />
        )}
        {isOpen ? (
          <X className="w-5 h-5 shrink-0" />
        ) : isAdminLoggedIn ? (
          <MessageCircle className="w-5 h-5 text-[#C9A24B] shrink-0" />
        ) : (
          <WhatsAppIcon className="w-5 h-5 text-white shrink-0" />
        )}
        <span className="whitespace-nowrap">
          {isOpen ? 'বন্ধ করুন' : isAdminLoggedIn ? 'চ্যাট ইনবক্স' : 'লাইভ চ্যাট'}
        </span>
        {!isOpen && !isAdminLoggedIn && (
          <MessageCircle className="w-4 h-4 opacity-90 hidden sm:inline-block" />
        )}
      </button>
    </div>,
    document.body
  );
};
