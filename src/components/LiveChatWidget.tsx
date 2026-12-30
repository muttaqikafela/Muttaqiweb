import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  CheckCheck,
  MessageCircle,
  Phone,
  RotateCcw,
  Send,
  User,
  X
} from 'lucide-react';
import { useAdmin } from '../context/AdminContext';
import { useSite } from '../context/SiteContext';
import { WhatsAppIcon } from './BrandIcons';
import { toCallHrefFromWhatsApp, toWhatsAppDigits } from '../utils/phone';

interface ChatMessage {
  id: string;
  sender: 'visitor' | 'agent';
  text: string;
  time: string;
  whatsappText?: string;
}

const MESSAGES_STORAGE_KEY = 'muttaqi_live_chat_messages_v1';
const VISITOR_STORAGE_KEY = 'muttaqi_live_chat_visitor_v1';
const SESSION_STORAGE_KEY = 'muttaqi_live_chat_session_v1';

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

const QUICK_TOPICS = [
  'হজ্জ প্যাকেজ সম্পর্কে জানতে চাই',
  'ওমরাহ প্যাকেজ ও খরচ জানতে চাই',
  'ভিসা প্রসেসিং সম্পর্কে জানতে চাই',
  'বিমান টিকেট ও হোটেল বুকিং'
];

const getNowTime = (): string => {
  try {
    return new Date().toLocaleTimeString('bn-BD', { hour: '2-digit', minute: '2-digit' });
  } catch {
    return new Date().toTimeString().slice(0, 5);
  }
};

const getWhatsAppNumber = (raw?: string, fallback?: string): string => {
  const digits = toWhatsAppDigits(raw, toWhatsAppDigits(fallback, '8801768232501'));
  if (digits.startsWith('01') && digits.length === 11) return `88${digits}`;
  return digits;
};

const buildWelcomeMessage = (): ChatMessage => ({
  id: 'welcome',
  sender: 'agent',
  text: 'আসসালামু আলাইকুম! মুত্তাকী হজ্ব ও কন্সাল্টেন্সিতে স্বাগতম। আপনার প্রশ্ন এখানে লিখুন বা সরাসরি হোয়াটসঅ্যাপে আমাদের সাথে লাইভ চ্যাট করুন।',
  time: getNowTime()
});

export const LiveChatWidget: React.FC = () => {
  const { companyInfo, addInquiry } = useAdmin();
  const { siteSettings } = useSite();

  const [isOpen, setIsOpen] = useState(false);
  const [draft, setDraft] = useState('');
  const [showContactBar, setShowContactBar] = useState(false);
  const [cloudApiActive, setCloudApiActive] = useState(false);
  const [sessionId] = useState<string>(() => getOrCreateSessionId());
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

  useEffect(() => {
    try {
      localStorage.setItem(MESSAGES_STORAGE_KEY, JSON.stringify(messages.slice(-40)));
    } catch {
      // ignore quota errors
    }
  }, [messages]);

  useEffect(() => {
    try {
      localStorage.setItem(
        VISITOR_STORAGE_KEY,
        JSON.stringify({ name: visitorName, phone: visitorPhone })
      );
    } catch {
      // ignore storage errors
    }
  }, [visitorName, visitorPhone]);

  useEffect(() => {
    if (!isOpen) return;
    scrollEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    const t = setTimeout(() => inputRef.current?.focus(), 180);
    return () => clearTimeout(t);
  }, [isOpen, messages.length]);

  useEffect(() => {
    if (!isOpen) return;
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
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen || !cloudApiActive) return;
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
              time: m.timestamp
                ? (() => {
                    try {
                      return new Date(m.timestamp).toLocaleTimeString('bn-BD', {
                        hour: '2-digit',
                        minute: '2-digit'
                      });
                    } catch {
                      return getNowTime();
                    }
                  })()
                : getNowTime()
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
  }, [isOpen, cloudApiActive, sessionId]);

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

  const sendMessage = (rawText: string) => {
    const text = rawText.trim();
    if (!text) return;

    const now = getNowTime();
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
        ? 'জাযাকাল্লাহু খাইর! আপনার বার্তাটি আমাদের হোয়াটসঅ্যাপ ও ইনবক্সে পাঠানো হয়েছে। উত্তর এখানেই দেখতে পাবেন, অথবা নিচের বাটনে সরাসরি হোয়াটসঅ্যাপেও কথা বলতে পারেন।'
        : 'জাযাকাল্লাহু খাইর! আপনার বার্তাটি আমাদের ইনবক্সে সংরক্ষিত হয়েছে। তাৎক্ষণিক লাইভ রিপ্লাই পেতে নিচের বাটনে ক্লিক করে সরাসরি হোয়াটসঅ্যাপে পাঠিয়ে দিন।',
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
      message: text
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
      // direct WhatsApp link remains available as fallback
    });
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    sendMessage(draft);
  };

  const handleResetChat = () => {
    const fresh = [buildWelcomeMessage()];
    setMessages(fresh);
    setDraft('');
  };

  if (typeof document === 'undefined') return null;

  return createPortal(
    <div className="fixed right-4 sm:right-6 bottom-5 sm:bottom-7 z-[65] flex flex-col items-end gap-3">
      {/* Chat Window */}
      {isOpen && (
        <div
          role="dialog"
          aria-label="মুত্তাকী লাইভ চ্যাট"
          className="w-[calc(100vw-2rem)] sm:w-[375px] max-h-[min(560px,calc(100vh-6.5rem))] bg-white rounded-3xl shadow-[0_20px_60px_rgba(7,31,23,0.32)] border border-[#C9A24B]/45 overflow-hidden flex flex-col animate-in fade-in slide-in-from-bottom-4 duration-200"
        >
          {/* Header */}
          <div className="bg-gradient-to-r from-[#072119] via-[#0B3D2E] to-[#0F4C3A] text-white px-4 py-3.5 flex items-center justify-between gap-2.5 border-b border-[#C9A24B]/40 shrink-0">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="relative w-10 h-10 rounded-full bg-white p-0.5 shrink-0 ring-2 ring-[#C9A24B]/70 flex items-center justify-center">
                {logoSrc ? (
                  <img
                    src={logoSrc}
                    alt={siteTitle}
                    className="w-full h-full rounded-full object-contain"
                  />
                ) : (
                  <div className="w-full h-full rounded-full bg-[#0B3D2E] flex items-center justify-center text-[#E5C97B]">
                    <MessageCircle className="w-5 h-5" />
                  </div>
                )}
                <span className="absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full bg-[#25D366] ring-2 ring-[#0B3D2E]" />
              </div>
              <div className="min-w-0">
                <h3 className="text-sm font-black text-white leading-tight truncate">
                  মুত্তাকী লাইভ চ্যাট
                </h3>
                <p className="text-[11px] text-[#E5C97B] font-semibold flex items-center gap-1 mt-0.5">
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
                onClick={() => setIsOpen(false)}
                title="বন্ধ করুন"
                aria-label="চ্যাট বন্ধ করুন"
                className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Optional Visitor Contact Info Toggle */}
          <div className="bg-[#FAF8F5] border-b border-stone-200 px-3.5 py-2 shrink-0">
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
                    onClick={() => sendMessage(topic)}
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
            <form onSubmit={handleSubmit} className="flex items-center gap-2">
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
                className="w-9 h-9 rounded-full bg-[#0B3D2E] hover:bg-[#0F4C3A] disabled:opacity-45 text-[#DCB473] flex items-center justify-center transition-colors cursor-pointer shrink-0 shadow-xs"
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
        </div>
      )}

      {/* Floating Launcher Pill */}
      <button
        type="button"
        onClick={() => setIsOpen((v) => !v)}
        aria-expanded={isOpen}
        aria-label={isOpen ? 'লাইভ চ্যাট বন্ধ করুন' : 'লাইভ চ্যাট খুলুন'}
        className="group relative flex items-center gap-2 px-4 py-3 rounded-full bg-gradient-to-r from-[#1FA855] to-[#168A44] hover:from-[#1b994c] hover:to-[#127739] text-white font-bold text-xs sm:text-sm shadow-[0_10px_28px_rgba(31,168,85,0.42)] hover:shadow-[0_14px_34px_rgba(31,168,85,0.52)] border-2 border-white/85 transition-all duration-200 hover:-translate-y-0.5 active:scale-95 cursor-pointer"
      >
        {!isOpen && (
          <span
            aria-hidden="true"
            className="absolute -top-0.5 -right-0.5 w-3.5 h-3.5 rounded-full bg-[#DCB473] ring-2 ring-white animate-pulse"
          />
        )}
        {isOpen ? (
          <X className="w-5 h-5 shrink-0" />
        ) : (
          <WhatsAppIcon className="w-5 h-5 text-white shrink-0" />
        )}
        <span className="whitespace-nowrap">
          {isOpen ? 'বন্ধ করুন' : 'লাইভ চ্যাট'}
        </span>
        {!isOpen && <MessageCircle className="w-4 h-4 opacity-90 hidden sm:inline-block" />}
      </button>
    </div>,
    document.body
  );
};
