import React, { useState, useEffect } from 'react';
import { useAdmin } from '../context/AdminContext';
import { useSite } from '../context/SiteContext';
import { DEVELOPER_EMAIL } from '../lib/developerAuth';
import type { User as FirebaseUser } from 'firebase/auth';
import {
  X,
  Lock,
  Mail,
  ShieldAlert,
  KeyRound,
  Compass,
  User,
  Eye,
  EyeOff,
  Clock,
  CheckCircle2,
  Send,
  LogOut
} from 'lucide-react';
import { HajiRegistrationForm } from './HajiRegistrationForm';
import { SubAdminRegistrationForm } from './SubAdminRegistrationForm';
import { GoogleSignInButton } from './GoogleSignInButton';
import { LampFloorUnit, LAMP_THEMES, type LampThemePreset } from './LampFloorUnit';
import {
  subscribeGmailAuth,
  signInWithGmail,
  signOutGmail,
  getGmailAccessToken,
  getGmailAuthErrorMessage
} from '../lib/gmailAuth';
import {
  verifyOrSendForgetPassword,
  sendForgetPasswordViaGmail,
  submitAdminRecoveryRequest
} from '../lib/passwordRecoveryService';

interface AdminLoginModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
  onHajiSuccess?: () => void;
  initialMode?: 'login' | 'haji' | 'sub_admin';
  initialTab?: 'haji' | 'admin';
}

type StaggerStyle = React.CSSProperties & {
  '--in'?: number;
  '--out'?: number;
};

const stagger = (order: number): StaggerStyle => ({
  '--in': order,
  '--out': order
});

export const AdminLoginModal: React.FC<AdminLoginModalProps> = ({
  isOpen,
  onClose,
  onSuccess,
  onHajiSuccess,
  initialMode = 'login',
  initialTab = 'haji'
}) => {
  const { login, hajiLogin, setIsAdminLoggedIn, showToast } = useAdmin();
  const { siteSettings, developerLogin, developerSetup, developerLogout } = useSite();
  const [devSetupMode, setDevSetupMode] = useState(false);
  const [devSetupPass, setDevSetupPass] = useState('');
  const [devSetupConfirm, setDevSetupConfirm] = useState('');
  const [viewMode, setViewMode] = useState<'login' | 'haji' | 'sub_admin'>(initialMode);
  const [loginTab, setLoginTab] = useState<'haji' | 'admin'>(initialTab);
  const [isLampOn, setIsLampOn] = useState(false);
  const [lampThemeId, setLampThemeId] = useState<LampThemePreset['id']>('gold');
  const activeLampTheme = LAMP_THEMES.find((t) => t.id === lampThemeId) || LAMP_THEMES[0];

  // Forget Password (User ID + Email -> Direct Email Inbox Delivery via Gmail / SMTP) state
  const [isForgotPassword, setIsForgotPassword] = useState(false);
  const [forgotUserId, setForgotUserId] = useState('');
  const [forgotEmail, setForgotEmail] = useState('');
  const [verifiedForgotAccount, setVerifiedForgotAccount] = useState<{
    userId: string;
    email: string;
    maskedEmail: string;
    accountType?: 'haji' | 'admin' | 'sub_admin' | 'employee';
    accountName?: string;
    roleLabel?: string;
    isGmailAddress: boolean;
  } | null>(null);
  const [forgotResult, setForgotResult] = useState<{
    maskedEmail: string;
    accountType?: 'haji' | 'admin' | 'sub_admin' | 'employee';
    accountName?: string;
    roleLabel?: string;
    sentAt?: string;
    queuedForAdmin?: boolean;
  } | null>(null);
  const [gmailUser, setGmailUser] = useState<FirebaseUser | null>(null);
  const [gmailToken, setGmailToken] = useState<string | null>(null);
  const [isConnectingGmail, setIsConnectingGmail] = useState(false);

  // Admin login states
  const [adminEmail, setAdminEmail] = useState('');
  const [adminPassword, setAdminPassword] = useState('');
  const [showAdminPass, setShowAdminPass] = useState(false);

  // Haji login states (User ID and Password)
  const [hajiUserId, setHajiUserId] = useState('');
  const [hajiPassword, setHajiPassword] = useState('');
  const [showHajiPass, setShowHajiPass] = useState(false);

  const [error, setError] = useState<string | null>(null);
  const [isPendingApproval, setIsPendingApproval] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    return subscribeGmailAuth(
      (user, token) => {
        setGmailUser(user);
        setGmailToken(token);
      },
      () => {
        setGmailUser(null);
        setGmailToken(null);
      }
    );
  }, []);

  useEffect(() => {
    // Purge all input state whenever modal is opened or closed or tab/mode changes
    setHajiUserId('');
    setHajiPassword('');
    setShowHajiPass(false);
    setAdminEmail('');
    setAdminPassword('');
    setShowAdminPass(false);
    setForgotUserId('');
    setForgotEmail('');
    setVerifiedForgotAccount(null);
    setForgotResult(null);
    setDevSetupPass('');
    setDevSetupConfirm('');
    if (isOpen) {
      setViewMode(initialMode);
      setLoginTab(initialTab);
      setError(null);
      setIsPendingApproval(false);
      setIsForgotPassword(false);
      setDevSetupMode(false);
      setIsLampOn(false);
      setLampThemeId('gold');
    }
  }, [isOpen, initialMode, initialTab]);

  // Allow Escape key to close the login stage cleanly
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  // Global logout listener: When any user logs out, purge all credentials immediately
  useEffect(() => {
    const purgeAllCredentials = () => {
      setHajiUserId('');
      setHajiPassword('');
      setShowHajiPass(false);
      setAdminEmail('');
      setAdminPassword('');
      setShowAdminPass(false);
      setForgotUserId('');
      setForgotEmail('');
      setVerifiedForgotAccount(null);
      setForgotResult(null);
      setError(null);
    };

    window.addEventListener('muttaqi_admin_logout', purgeAllCredentials);
    window.addEventListener('muttaqi_haji_logout', purgeAllCredentials);
    return () => {
      window.removeEventListener('muttaqi_admin_logout', purgeAllCredentials);
      window.removeEventListener('muttaqi_haji_logout', purgeAllCredentials);
    };
  }, []);

  if (!isOpen) return null;

  const switchLoginTab = (nextTab: 'haji' | 'admin') => {
    setLoginTab(nextTab);
    setError(null);
    setIsPendingApproval(false);
    setIsForgotPassword(false);
    setVerifiedForgotAccount(null);
    setForgotResult(null);
  };

  const openForgetPasswordView = (prefillValue?: string) => {
    const trimmed = prefillValue?.trim() || '';
    const looksLikeEmail = trimmed.includes('@');
    setIsForgotPassword(true);
    setForgotUserId(looksLikeEmail ? '' : trimmed);
    setForgotEmail(looksLikeEmail ? trimmed : '');
    setVerifiedForgotAccount(null);
    setForgotResult(null);
    setError(null);
    setIsPendingApproval(false);
  };

  // Handle Haji Login (User ID + Password)
  const handleHajiLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (hajiUserId.trim().toLowerCase() === DEVELOPER_EMAIL) {
      setLoginTab('admin');
      setAdminEmail(hajiUserId.trim());
      setError('ডেভেলপার লগইনের জন্য এডমিন ট্যাব ব্যবহার করুন।');
      return;
    }
    setError(null);
    setIsPendingApproval(false);
    setIsSubmitting(true);

    const targetUser = hajiUserId.trim();
    const targetPass = hajiPassword.trim();

    // Clear state inputs immediately so they never linger
    setHajiUserId('');
    setHajiPassword('');

    try {
      const res = await hajiLogin(targetUser, targetPass);
      setIsSubmitting(false);
      if (res && res.success && res.haji) {
        onHajiSuccess?.();
        onClose();
      } else {
        setIsPendingApproval(!!res?.isPendingApproval);
        setError(
          res?.error ||
            'ভুল হাজী ইউজার আইডি অথবা পাসওয়ার্ড। সঠিক ইউজার আইডি ও পাসওয়ার্ড দিন।'
        );
      }
    } catch {
      setIsSubmitting(false);
      setError('লগইন প্রক্রিয়ায় ত্রুটি হয়েছে। অনুগ্রহ করে পুনরায় চেষ্টা করুন।');
    }
  };

  // Handle Admin / Sub-Admin / Developer Login (same panel)
  const handleAdminLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const targetEmail = adminEmail.trim();
    const targetPass = adminPassword.trim();

    // Clear state inputs immediately
    setAdminEmail('');
    setAdminPassword('');

    if (targetEmail.toLowerCase() === DEVELOPER_EMAIL) {
      setIsSubmitting(true);
      const res = await developerLogin(targetEmail, targetPass);
      setIsSubmitting(false);
      if (res.needsSetup) {
        setDevSetupMode(true);
        setError('প্রথম ডেভেলপার লগইন: নিচে নতুন পাসওয়ার্ড সেট করুন। শুধুমাত্র হ্যাশ সংরক্ষিত হবে।');
        return;
      }
      if (res.ok) {
        setIsAdminLoggedIn(true);
        try {
          localStorage.setItem('muttaqi_admin_auth', 'true');
        } catch {
          // ignore
        }
        onSuccess();
        onClose();
      } else {
        setError('ভুল ইমেইল বা পাসওয়ার্ড। অনুগ্রহ করে সঠিক তথ্য দিয়ে পুনরায় চেষ্টা করুন।');
      }
      return;
    }

    // Normal Admin / Sub-Admin Login:
    developerLogout();

    setIsSubmitting(true);
    try {
      const success = await login(targetEmail, targetPass);
      setIsSubmitting(false);
      if (success) {
        onSuccess();
        onClose();
      } else {
        setError('ভুল ইমেইল বা পাসওয়ার্ড। অনুগ্রহ করে সঠিক তথ্য দিয়ে পুনরায় চেষ্টা করুন।');
      }
    } catch {
      setIsSubmitting(false);
      setError('লগইন প্রক্রিয়ায় ত্রুটি হয়েছে। অনুগ্রহ করে পুনরায় চেষ্টা করুন।');
    }
  };

  const handleDeveloperSetup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (devSetupPass.length < 4 || devSetupPass !== devSetupConfirm) {
      setError('পাসওয়ার্ড মিলছে না বা খুব ছোট (কমপক্ষে ৪ অক্ষর)।');
      return;
    }
    await developerSetup(devSetupPass);
    setIsAdminLoggedIn(true);
    try {
      localStorage.setItem('muttaqi_admin_auth', 'true');
    } catch {
      // ignore
    }
    onSuccess();
    onClose();
  };

  const handleForgotSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setForgotResult(null);
    setVerifiedForgotAccount(null);

    const cleanUid = forgotUserId.trim();
    const cleanEmail = forgotEmail.trim();

    if (!cleanUid) {
      setError('অনুগ্রহ করে আপনার ইউজার আইডি দিন।');
      return;
    }
    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setError('অনুগ্রহ করে আপনার সঠিক নিবন্ধিত ইমেইল ঠিকানা দিন।');
      return;
    }

    setIsSubmitting(true);
    try {
      const data = await verifyOrSendForgetPassword({
        userId: cleanUid,
        email: cleanEmail,
        scope: loginTab
      });
      setIsSubmitting(false);

      if (!data?.ok) {
        setError(
          data?.error ||
            'প্রদত্ত ইউজার আইডি ও ইমেইল মিলেনি! অনুগ্রহ করে নিবন্ধিত সঠিক তথ্য দিন।'
        );
        return;
      }

      if (data.deliveredToEmail) {
        setForgotResult({
          maskedEmail: data.maskedEmail || cleanEmail,
          accountType: data.accountType,
          accountName: data.accountName,
          roleLabel: data.roleLabel,
          sentAt: data.sentAt
        });
        setForgotUserId('');
        setForgotEmail('');
        showToast(`আপনার ইমেইল ইনবক্সে (${data.maskedEmail}) পূর্বের পাসওয়ার্ড পাঠানো হয়েছে!`);
        return;
      }

      if (data.requiresGmailAuth) {
        setVerifiedForgotAccount({
          userId: cleanUid,
          email: cleanEmail,
          maskedEmail: data.maskedEmail || cleanEmail,
          accountType: data.accountType,
          accountName: data.accountName,
          roleLabel: data.roleLabel,
          isGmailAddress: Boolean(data.isGmailAddress)
        });
        return;
      }

      setError('ইমেইল পাঠানোর প্রক্রিয়া সম্পূর্ণ হয়নি। অনুগ্রহ করে পুনরায় চেষ্টা করুন।');
    } catch {
      setIsSubmitting(false);
      setError('তথ্য যাচাই করতে সমস্যা হয়েছে। ইন্টারনেট সংযোগ পরীক্ষা করে পুনরায় চেষ্টা করুন।');
    }
  };

  const handleGoogleConnectForForgot = async () => {
    setError(null);
    setIsConnectingGmail(true);
    try {
      const res = await signInWithGmail(verifiedForgotAccount?.email);
      setGmailUser(res.user);
      setGmailToken(res.accessToken);
    } catch (err: unknown) {
      setError(getGmailAuthErrorMessage(err));
    } finally {
      setIsConnectingGmail(false);
    }
  };

  const handleConfirmSendViaGmail = async () => {
    if (!verifiedForgotAccount) return;
    const token = gmailToken || getGmailAccessToken();
    if (!token) {
      setError('ইমেইল পাঠাতে প্রথমে "Sign in with Google" করে আপনার Gmail যুক্ত করুন।');
      return;
    }

    setError(null);
    setIsSubmitting(true);
    try {
      const data = await sendForgetPasswordViaGmail({
        userId: verifiedForgotAccount.userId,
        email: verifiedForgotAccount.email,
        scope: loginTab,
        accessToken: token
      });
      setIsSubmitting(false);

      if (!data?.ok || !data?.deliveredToEmail) {
        if (data?.gmailAuthExpired) {
          await signOutGmail();
        }
        setError(data?.error || 'Gmail-এর মাধ্যমে ইমেইল পাঠানো যায়নি। অনুগ্রহ করে আবার চেষ্টা করুন।');
        return;
      }

      setForgotResult({
        maskedEmail: data.maskedEmail || verifiedForgotAccount.maskedEmail,
        accountType: data.accountType || verifiedForgotAccount.accountType,
        accountName: data.accountName || verifiedForgotAccount.accountName,
        roleLabel: data.roleLabel || verifiedForgotAccount.roleLabel,
        sentAt: data.sentAt
      });
      setVerifiedForgotAccount(null);
      setForgotUserId('');
      setForgotEmail('');
      showToast(`আপনার ইমেইল ইনবক্সে (${data.maskedEmail}) পূর্বের পাসওয়ার্ড পাঠানো হয়েছে!`);
    } catch {
      setIsSubmitting(false);
      setError('ইমেইল পাঠাতে সমস্যা হয়েছে। ইন্টারনেট সংযোগ পরীক্ষা করে পুনরায় চেষ্টা করুন।');
    }
  };

  const handleRequestAdminDispatch = async () => {
    if (!verifiedForgotAccount) return;
    setError(null);
    setIsSubmitting(true);
    try {
      const data = await submitAdminRecoveryRequest({
        userId: verifiedForgotAccount.userId,
        email: verifiedForgotAccount.email,
        scope: loginTab
      });
      setIsSubmitting(false);

      if (!data?.ok) {
        setError(data?.error || 'অনুরোধ পাঠানো যায়নি। অনুগ্রহ করে পুনরায় চেষ্টা করুন।');
        return;
      }

      setForgotResult({
        maskedEmail: data.maskedEmail || verifiedForgotAccount.maskedEmail,
        accountType: data.accountType || verifiedForgotAccount.accountType,
        accountName: data.accountName || verifiedForgotAccount.accountName,
        roleLabel: data.roleLabel || verifiedForgotAccount.roleLabel,
        sentAt: data.sentAt,
        queuedForAdmin: true
      });
      setVerifiedForgotAccount(null);
      setForgotUserId('');
      setForgotEmail('');
      showToast('অ্যাডমিনের কাছে পাসওয়ার্ড রিকভারি অনুরোধ পাঠানো হয়েছে!');
    } catch {
      setIsSubmitting(false);
      setError('অনুরোধ পাঠাতে সমস্যা হয়েছে। ইন্টারনেট সংযোগ পরীক্ষা করে পুনরায় চেষ্টা করুন।');
    }
  };

  const renderForgetPasswordPanel = (tabIdPrefix: 'haji' | 'admin') => (
    <div className="auth-anim space-y-3" style={stagger(2)}>
      {forgotResult ? (
        <div className="space-y-3">
          <div className="p-4 bg-emerald-500/15 border border-emerald-400/50 text-emerald-100 text-xs rounded-xl space-y-2.5">
            <div className="flex items-center gap-2 font-bold text-emerald-300 text-sm">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>
                {forgotResult.queuedForAdmin
                  ? 'রিকভারি অনুরোধ সফলভাবে জমা হয়েছে!'
                  : 'ইমেইলে পাসওয়ার্ড পাঠানো হয়েছে!'}
              </span>
            </div>
            {forgotResult.queuedForAdmin ? (
              <>
                <p className="leading-relaxed text-white/90">
                  আপনার একাউন্ট যাচাই সম্পন্ন হয়েছে এবং অ্যাডমিন প্যানেলে অনুরোধ পাঠানো হয়েছে।
                  অ্যাডমিন দ্রুত আপনার নিবন্ধিত ইমেইল{' '}
                  <strong className="text-[#EAC471] font-mono">{forgotResult.maskedEmail}</strong>-এ
                  পূর্বের পাসওয়ার্ড পাঠিয়ে দেবেন।
                </p>
                <p className="leading-relaxed text-white/80 text-[11px] bg-black/25 px-3 py-2 rounded-lg border border-white/10">
                  কিছুক্ষণ পর আপনার ইমেইলের <strong>Inbox</strong> (অথবা <strong>Spam / Junk</strong>{' '}
                  ফোল্ডার) চেক করুন।
                </p>
              </>
            ) : (
              <>
                <p className="leading-relaxed text-white/90">
                  আপনার নিবন্ধিত ইমেইল{' '}
                  <strong className="text-[#EAC471] font-mono">{forgotResult.maskedEmail}</strong>-এ
                  পূর্বের পাসওয়ার্ডের বার্তা সরাসরি পাঠিয়ে দেওয়া হয়েছে।
                </p>
                <p className="leading-relaxed text-white/80 text-[11px] bg-black/25 px-3 py-2 rounded-lg border border-white/10">
                  অনুগ্রহ করে আপনার ইমেইলের <strong>Inbox</strong> (অথবা <strong>Spam / Junk</strong>{' '}
                  ফোল্ডার) ওপেন করে পূর্বের পাসওয়ার্ডটি দেখে নিন।
                </p>
              </>
            )}
            {forgotResult.accountName && (
              <p className="text-[11px] text-white/75 pt-0.5">
                একাউন্ট: <strong className="text-white">{forgotResult.accountName}</strong> (
                {forgotResult.roleLabel})
              </p>
            )}
          </div>

          <button
            type="button"
            onClick={() => {
              const matchedTab = forgotResult.accountType === 'haji' ? 'haji' : 'admin';
              setIsForgotPassword(false);
              setVerifiedForgotAccount(null);
              setForgotResult(null);
              setError(null);
              if (forgotResult.accountType) {
                setLoginTab(matchedTab);
              }
            }}
            className="auth-neon-btn flex items-center justify-center gap-2 text-xs"
          >
            <KeyRound className="w-4 h-4" />
            <span>লগইন প্যানেলে ফিরে যান</span>
          </button>
        </div>
      ) : verifiedForgotAccount ? (
        <div className="space-y-3">
          <div className="p-3.5 rounded-xl bg-white/8 border border-[#EAC471]/50 text-xs space-y-2">
            <div className="flex items-center gap-2 text-[#EAC471] font-bold">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>একাউন্ট যাচাই সফল হয়েছে!</span>
            </div>
            <p className="text-white/90 leading-relaxed text-[11px]">
              <strong>{verifiedForgotAccount.accountName}</strong> ({verifiedForgotAccount.roleLabel})
              — নিবন্ধিত ইমেইল:{' '}
              <span className="font-mono text-[#EAC471]">{verifiedForgotAccount.maskedEmail}</span>
            </p>
          </div>

          {gmailUser && gmailToken ? (
            /* Mandatory explicit send confirmation before calling Gmail send API */
            <div className="p-3.5 rounded-xl bg-emerald-500/12 border border-emerald-400/50 space-y-3 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-bold text-emerald-300 truncate">
                  যুক্ত Gmail: {gmailUser.email}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    void signOutGmail();
                    setError(null);
                  }}
                  className="text-[10px] text-white/70 hover:text-white inline-flex items-center gap-1 cursor-pointer shrink-0"
                  title="অন্য Google একাউন্ট ব্যবহার করুন"
                >
                  <LogOut className="w-3 h-3" />
                  <span>পরিবর্তন</span>
                </button>
              </div>
              <p className="text-[11px] text-white/90 leading-relaxed">
                নিশ্চিতকরণ: আপনি কি Gmail-এর মাধ্যমে{' '}
                <strong className="font-mono text-[#EAC471]">
                  {verifiedForgotAccount.maskedEmail}
                </strong>{' '}
                ইনবক্সে পূর্বের পাসওয়ার্ডের বার্তা পাঠাতে চান?
              </p>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={isSubmitting}
                  onClick={handleConfirmSendViaGmail}
                  className="auth-neon-btn flex-1 text-xs flex items-center justify-center gap-1.5 disabled:opacity-50"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>{isSubmitting ? 'ইনবক্সে পাঠানো হচ্ছে...' : 'হ্যাঁ, ইনবক্সে পাঠান'}</span>
                </button>
                <button
                  type="button"
                  disabled={isSubmitting}
                  onClick={() => {
                    setVerifiedForgotAccount(null);
                    setError(null);
                  }}
                  className="px-3.5 h-[44px] rounded-full bg-white/10 hover:bg-white/20 text-white/90 text-xs font-bold transition-colors cursor-pointer shrink-0"
                >
                  বাতিল
                </button>
              </div>
              <button
                type="button"
                disabled={isSubmitting}
                onClick={handleRequestAdminDispatch}
                className="w-full py-2 px-3 rounded-lg bg-white/8 hover:bg-white/15 border border-white/15 text-[11px] font-semibold text-white/85 transition-colors cursor-pointer disabled:opacity-50"
              >
                অথবা অ্যাডমিনের মাধ্যমে ইমেইলে পাঠাতে অনুরোধ করুন
              </button>
            </div>
          ) : (
            <div className="space-y-2.5">
              <p className="text-[11px] text-white/80 leading-relaxed">
                সরাসরি আপনার ইমেইল ইনবক্সে পূর্বের পাসওয়ার্ড পেতে আপনার নিবন্ধিত Google একাউন্ট দিয়ে
                সাইন ইন করুন:
              </p>
              <GoogleSignInButton
                onClick={handleGoogleConnectForForgot}
                disabled={isConnectingGmail || isSubmitting}
                label={isConnectingGmail ? 'Google যাচাই হচ্ছে...' : 'Sign in with Google'}
                className="w-full"
              />
              <button
                type="button"
                disabled={isSubmitting}
                onClick={handleRequestAdminDispatch}
                className="w-full py-2.5 px-3 rounded-xl bg-white/8 hover:bg-white/15 border border-white/20 text-[11px] font-semibold text-white/90 transition-colors cursor-pointer disabled:opacity-50"
              >
                {isSubmitting
                  ? 'অনুরোধ পাঠানো হচ্ছে...'
                  : 'Gmail না থাকলে অ্যাডমিনের মাধ্যমে ইমেইলে পাঠাতে অনুরোধ করুন'}
              </button>
              <button
                type="button"
                onClick={() => {
                  setVerifiedForgotAccount(null);
                  setError(null);
                }}
                className="w-full py-1.5 text-[11px] text-white/65 hover:text-white transition-colors cursor-pointer"
              >
                ← তথ্য পরিবর্তন করুন
              </button>
            </div>
          )}
        </div>
      ) : (
        <form autoComplete="off" onSubmit={handleForgotSubmit} className="space-y-4">
          <div className={`auth-input-box ${forgotUserId ? 'has-value' : ''}`}>
            <input
              type="text"
              required
              id={`forgot_${tabIdPrefix}_userid`}
              autoComplete="off"
              data-lpignore="true"
              value={forgotUserId}
              onChange={(e) => setForgotUserId(e.target.value)}
            />
            <label htmlFor={`forgot_${tabIdPrefix}_userid`}>
              ইউজার আইডি (User ID / মোবাইল)
            </label>
            <User className="auth-input-icon w-4 h-4 pointer-events-none" />
          </div>

          <div className={`auth-input-box ${forgotEmail ? 'has-value' : ''}`}>
            <input
              type="email"
              required
              id={`forgot_${tabIdPrefix}_email`}
              autoComplete="off"
              data-lpignore="true"
              value={forgotEmail}
              onChange={(e) => setForgotEmail(e.target.value)}
            />
            <label htmlFor={`forgot_${tabIdPrefix}_email`}>নিবন্ধিত ইমেইল (Email)</label>
            <Mail className="auth-input-icon w-4 h-4 pointer-events-none" />
          </div>

          <div className="flex items-center gap-2 pt-2">
            <button
              type="submit"
              disabled={isSubmitting}
              className="auth-neon-btn flex-1 text-xs flex items-center justify-center gap-1.5 disabled:opacity-50"
            >
              {isSubmitting ? (
                <span>যাচাই করা হচ্ছে...</span>
              ) : (
                <>
                  <Send className="w-3.5 h-3.5" />
                  <span>কনফার্ম করুন</span>
                </>
              )}
            </button>
            <button
              type="button"
              onClick={() => {
                setIsForgotPassword(false);
                setVerifiedForgotAccount(null);
                setForgotResult(null);
                setError(null);
              }}
              className="px-4 h-[44px] rounded-full bg-white/10 hover:bg-white/20 text-white/90 text-xs font-bold transition-colors cursor-pointer shrink-0"
            >
              ফিরে যান
            </button>
          </div>
        </form>
      )}
    </div>
  );

  const isAdminActive = loginTab === 'admin';

  // View Mode 2 & 3: Registration Forms keep spacious light modal shell
  if (viewMode !== 'login') {
    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-xs p-4 animate-in fade-in duration-150">
        <div
          className={`bg-white rounded-3xl ${
            viewMode === 'haji' ? 'max-w-3xl' : 'max-w-xl'
          } w-full p-5 sm:p-7 shadow-2xl relative border border-[#C09663]/40 max-h-[92vh] overflow-y-auto transition-all`}
        >
          <button
            onClick={onClose}
            className="absolute top-4 right-4 p-2 text-stone-400 hover:text-stone-700 rounded-full hover:bg-stone-100 transition-colors z-10 cursor-pointer"
            aria-label="Close modal"
          >
            <X className="w-5 h-5" />
          </button>

          {viewMode === 'haji' && (
            <HajiRegistrationForm
              onBackToLogin={() => setViewMode('login')}
              onCloseModal={onClose}
            />
          )}

          {viewMode === 'sub_admin' && (
            <SubAdminRegistrationForm
              onBackToLogin={() => setViewMode('login')}
              onSuccessRedirectToLogin={() => {
                setViewMode('login');
                setLoginTab('admin');
              }}
            />
          )}
        </div>
      </div>
    );
  }

  // Shared Error Alert Banner (dark-obsidian themed)
  const renderErrorAlert = () =>
    error ? (
      <div
        className={`mb-3 p-2.5 rounded-xl text-[11px] flex items-start gap-2 border ${
          isPendingApproval
            ? 'bg-amber-500/15 border-amber-400/50 text-amber-200'
            : 'bg-rose-500/15 border-rose-400/50 text-rose-200'
        }`}
      >
        {isPendingApproval ? (
          <Clock className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
        ) : (
          <ShieldAlert className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
        )}
        <div className="leading-snug">
          <p className="font-bold">
            {isPendingApproval
              ? 'আবেদন অনুমোদনের অপেক্ষায় আছে (Pending Approval)'
              : isForgotPassword
              ? 'পাসওয়ার্ড রিকভারি ত্রুটি'
              : 'লগইন ত্রুটি'}
          </p>
          <p className="mt-0.5 opacity-95">{error}</p>
        </div>
      </div>
    ) : null;

  const talbiyahQuote =
    "লাব্বাইক আল্লাহুম্মা লাব্বাইক, লাব্বাইকা লা শারিকা লাকা লাব্বাইক, ইন্নাল হামদা ওয়ান নি'মাতা লাকা ওয়াল মুলক, লা শারিকা লাক।";
  const siteBrandBn = siteSettings.siteNameBn || 'মুত্তাকী হজ্ব ও কন্সাল্টেন্সি';
  const siteBrandEn = (siteSettings.siteNameEn || 'Muttaqi Hajj & Consultancy').toUpperCase();

  const renderWebsiteLogo = (sizeClass = 'w-11 h-11 md:w-20 md:h-20') =>
    siteSettings.logoUrl ? (
      <div
        className={`${sizeClass} rounded-full bg-white p-1 ring-2 ring-[#231F20]/30 shadow-[0_6px_20px_rgba(35,31,32,0.35)] flex items-center justify-center overflow-hidden shrink-0`}
      >
        <img
          src={siteSettings.logoUrl}
          alt={siteBrandBn}
          className="w-full h-full object-contain rounded-full"
        />
      </div>
    ) : (
      <div
        className={`${sizeClass} rounded-full bg-gradient-to-br from-[#EAC471] to-[#C09663] p-0.5 ring-2 ring-[#231F20]/35 shadow-[0_6px_20px_rgba(35,31,32,0.35)] shrink-0`}
      >
        <div className="w-full h-full rounded-full bg-[#231F20] flex items-center justify-center text-[#EAC471]">
          <Compass className="w-6 h-6 md:w-9 md:h-9" />
        </div>
      </div>
    );

  // View Mode 1: INTERACTIVE LAMP LOGIN STAGE + HARMONIZED DIAGONAL-SWEEP LOGIN PANEL
  const lampCssVars = {
    '--lamp-hex': activeLampTheme.hex,
    '--lamp-rgb': activeLampTheme.rgb
  } as React.CSSProperties;

  return (
    <div
      className="fixed inset-0 z-50 flex items-start lg:items-center justify-center p-3 sm:p-5 overflow-y-auto overflow-x-hidden transition-colors duration-700 animate-in fade-in"
      style={{
        backgroundColor: isLampOn ? '#0c0b0e' : '#06070a',
        ...lampCssVars
      }}
    >
      {/* Room ambient wall illumination radiating from the floor lamp */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 transition-opacity duration-700 ease-out"
        style={{
          opacity: isLampOn ? 1 : 0,
          background: `radial-gradient(ellipse 68% 68% at 22% 42%, rgba(${activeLampTheme.beamRgb}, 0.24) 0%, rgba(${activeLampTheme.beamRgb}, 0.08) 44%, rgba(8,8,11,0.92) 82%)`
        }}
      />

      {/* Diagonal soft light beam casting across the room onto the login card */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 hidden lg:block transition-opacity duration-700 ease-out"
        style={{
          opacity: isLampOn ? 0.55 : 0,
          background: `linear-gradient(112deg, rgba(${activeLampTheme.beamRgb}, 0.16) 8%, rgba(${activeLampTheme.beamRgb}, 0.05) 45%, transparent 72%)`
        }}
      />

      {/* Subtle room floor horizon line */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-x-0 bottom-0 h-[24vh] transition-opacity duration-700"
        style={{
          opacity: isLampOn ? 0.85 : 0.3,
          background: `linear-gradient(180deg, transparent 0%, rgba(${activeLampTheme.beamRgb}, ${isLampOn ? 0.05 : 0.01}) 28%, rgba(0,0,0,0.85) 100%)`
        }}
      />

      {/* Stage Close Button (always accessible whether lamp is ON or OFF) */}
      <button
        type="button"
        onClick={onClose}
        className="fixed top-4 right-4 z-40 w-9 h-9 rounded-full bg-white/10 hover:bg-white/20 border border-white/20 text-white/85 hover:text-white flex items-center justify-center backdrop-blur-md transition-all cursor-pointer"
        aria-label="Close modal"
        title="বন্ধ করুন"
      >
        <X className="w-4 h-4" />
      </button>

      {/* Main Responsive Lamp + Login Panel Stage */}
      <div className="relative z-10 my-auto w-full max-w-[1140px] flex flex-col lg:flex-row items-center justify-center gap-3 lg:gap-7 xl:gap-10 py-6 lg:py-2">
        {/* LEFT / TOP: Interactive Tripod Floor Lamp */}
        <div
          className={`lamp-column-shift relative z-30 flex flex-col items-center shrink-0 ${
            isLampOn
              ? 'lg:translate-x-0'
              : 'lg:translate-x-[390px] xl:translate-x-[405px]'
          }`}
        >
          {/* Minimal brand badge visible only while room is dark */}
          <div
            className={`text-center mb-2 transition-all duration-500 ${
              isLampOn
                ? 'opacity-0 -translate-y-2 max-h-0 overflow-hidden pointer-events-none'
                : 'opacity-100 translate-y-0 max-h-24'
            }`}
          >
            <p className="text-sm sm:text-base font-bold tracking-wide text-[#EAC471]">
              {siteBrandBn}
            </p>
            <p className="text-[11px] text-white/50 mt-0.5">
              লগইন প্যানেল খুলতে ল্যাম্পের সুইচ টানুন বা ক্লিক করুন
            </p>
          </div>

          <LampFloorUnit
            isOn={isLampOn}
            onToggle={() => setIsLampOn((prev) => !prev)}
            theme={activeLampTheme}
            onSelectTheme={setLampThemeId}
            compact={isLampOn}
          />
        </div>

        {/* RIGHT / BOTTOM: Existing Harmonized Diagonal-Sweep Login Panel */}
        <div
          aria-hidden={!isLampOn}
          className={`lamp-panel-reveal relative z-10 w-full max-w-[430px] md:max-w-[780px] ${
            isLampOn
              ? 'is-lit max-h-[1400px]'
              : 'is-dark max-h-0 lg:max-h-[1400px] overflow-hidden'
          }`}
        >
          <div
            className={`auth-neon-shell rounded-2xl w-full md:min-h-[580px] ${
              isAdminActive ? 'is-active' : ''
            }`}
          >
            {/* Subtle warm rim sheen illuminated from the left lamp */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 z-20 rounded-2xl transition-opacity duration-700"
              style={{
                opacity: isLampOn ? 1 : 0,
                background: `radial-gradient(circle at 0% 28%, rgba(${activeLampTheme.beamRgb}, 0.16) 0%, transparent 48%)`
              }}
            />

            {/* Panel Close Button */}
            <button
              type="button"
              onClick={onClose}
              className="absolute top-3 right-3 z-30 w-8 h-8 rounded-full bg-[#231F20]/80 hover:bg-[#231F20] border border-[#EAC471]/60 text-[#EAC471] hover:text-white flex items-center justify-center transition-colors cursor-pointer"
              aria-label="Close modal"
            >
              <X className="w-4 h-4" />
            </button>

        {/* Dual Diagonal Sweeping Curtains — Active on BOTH Mobile & Desktop */}
        <div className="auth-curved-shape" aria-hidden="true" />
        <div className="auth-curved-shape2" aria-hidden="true" />

        {/* ============================================================
            WELCOME PANEL (RIGHT / TOP OVER GOLD — Haji Mode)
           ============================================================ */}
        <div
          aria-hidden={isAdminActive}
          className={`auth-welcome-right absolute top-0 left-0 right-0 h-[184px] md:h-auto md:inset-y-0 md:left-auto md:right-0 md:w-1/2 z-10 flex flex-col justify-center md:justify-start items-start md:items-end text-left md:text-right pt-5 pb-3 pl-4 pr-12 md:pt-4 md:pb-8 md:pr-14 md:pl-10 ${
            isAdminActive ? 'pointer-events-none' : 'pointer-events-auto'
          }`}
        >
          {/* Website Logo & Brand Name */}
          <div
            className="auth-anim flex items-center md:flex-col md:items-end gap-2.5 md:gap-2 mb-2 md:mb-5"
            style={stagger(0)}
          >
            {renderWebsiteLogo()}
            <div className="min-w-0">
              <p className="text-[13px] md:text-lg font-extrabold text-[#231F20] leading-tight">
                {siteBrandBn}
              </p>
              <p className="text-[9px] md:text-[10px] font-bold tracking-[0.14em] uppercase text-[#231F20]/80 truncate mt-0.5">
                {siteBrandEn}
              </p>
            </div>
          </div>

          {/* Talbiyah Quote Block */}
          <blockquote
            className="auth-anim w-full md:max-w-[300px] bg-[#231F20]/90 backdrop-blur-xs border border-[#EAC471]/80 rounded-xl md:rounded-2xl px-3 py-2 md:px-4 md:py-3.5 shadow-lg"
            style={stagger(1)}
          >
            <div className="hidden md:block w-10 h-0.5 bg-gradient-to-r from-[#EAC471] to-[#C09663] rounded-full ml-auto mb-2" />
            <p className="text-[11px] md:text-[13.5px] font-semibold text-white leading-[1.48] md:leading-[1.72]">
              &ldquo;{talbiyahQuote}&rdquo;
            </p>
          </blockquote>

          <p
            className="auth-anim hidden md:block text-[11px] font-semibold text-[#231F20]/90 mt-3.5 max-w-[260px] leading-relaxed"
            style={stagger(2)}
          >
            আপনার ইউজার আইডি ও পাসওয়ার্ড দিয়ে হাজী প্রোফাইলে প্রবেশ করুন।
          </p>
        </div>

        {/* ============================================================
            WELCOME PANEL (LEFT / TOP OVER GOLD — Admin Mode)
           ============================================================ */}
        <div
          aria-hidden={!isAdminActive}
          className={`auth-welcome-left absolute top-0 left-0 right-0 h-[184px] md:h-auto md:inset-y-0 md:right-auto md:left-0 md:w-1/2 z-10 flex flex-col justify-center md:justify-start items-start text-left pt-5 pb-3 pl-4 pr-12 md:pt-4 md:pb-8 md:pl-9 md:pr-14 ${
            isAdminActive ? 'pointer-events-auto' : 'pointer-events-none'
          }`}
        >
          {/* Website Logo & Brand Name */}
          <div
            className="auth-anim flex items-center md:flex-col md:items-start gap-2.5 md:gap-2 mb-2 md:mb-5"
            style={stagger(0)}
          >
            {renderWebsiteLogo()}
            <div className="min-w-0">
              <p className="text-[13px] md:text-lg font-extrabold text-[#231F20] leading-tight">
                {siteBrandBn}
              </p>
              <p className="text-[9px] md:text-[10px] font-bold tracking-[0.14em] uppercase text-[#231F20]/80 truncate mt-0.5">
                {siteBrandEn}
              </p>
            </div>
          </div>

          {/* Talbiyah Quote Block */}
          <blockquote
            className="auth-anim w-full md:max-w-[300px] bg-[#231F20]/90 backdrop-blur-xs border border-[#EAC471]/80 rounded-xl md:rounded-2xl px-3 py-2 md:px-4 md:py-3.5 shadow-lg"
            style={stagger(1)}
          >
            <div className="hidden md:block w-10 h-0.5 bg-gradient-to-r from-[#EAC471] to-[#C09663] rounded-full mr-auto mb-2" />
            <p className="text-[11px] md:text-[13.5px] font-semibold text-white leading-[1.48] md:leading-[1.72]">
              &ldquo;{talbiyahQuote}&rdquo;
            </p>
          </blockquote>

          <p
            className="auth-anim hidden md:block text-[11px] font-semibold text-[#231F20]/90 mt-3.5 max-w-[260px] leading-relaxed"
            style={stagger(2)}
          >
            এডমিন ও সাব-এডমিন কন্ট্রোল প্যানেলে আপনাকে স্বাগতম।
          </p>
        </div>

        {/* Unified Grid Layer so BOTH forms stay mounted & animate smoothly on mobile + desktop */}
        <div className="grid grid-cols-1 md:block">
          {/* ============================================================
              PANEL 1 (LEFT SIDE): HAJI LOGIN FORM (Default active view)
             ============================================================ */}
          <div
            aria-hidden={isAdminActive}
            className={`auth-panel-left col-start-1 row-start-1 relative md:absolute md:inset-y-0 md:left-0 md:w-1/2 z-10 flex flex-col md:overflow-y-auto pt-[198px] pb-6 px-5 md:pt-7 md:pb-7 md:px-9 ${
              isAdminActive ? 'pointer-events-none' : 'pointer-events-auto'
            }`}
          >
            <div className="my-auto w-full">
              {/* Top role toggle bar */}
              <div
                className="auth-anim grid grid-cols-2 gap-1 p-1 mb-4 rounded-full bg-white/5 border border-white/15"
                style={stagger(0)}
              >
                <button
                  type="button"
                  onClick={() => switchLoginTab('haji')}
                  className="py-1.5 px-2.5 rounded-full text-[11px] font-extrabold flex items-center justify-center gap-1.5 bg-gradient-to-r from-[#EAC471] to-[#C09663] text-[#231F20] shadow-xs cursor-pointer whitespace-nowrap"
                >
                  <Compass className="w-3.5 h-3.5" />
                  <span>হাজী লগইন</span>
                </button>
                <button
                  type="button"
                  onClick={() => switchLoginTab('admin')}
                  className="py-1.5 px-2.5 rounded-full text-[11px] font-bold flex items-center justify-center gap-1.5 text-white/75 hover:text-white transition-colors cursor-pointer whitespace-nowrap"
                >
                  <Lock className="w-3.5 h-3.5" />
                  <span>এডমিন লগইন</span>
                </button>
              </div>

              <h2
                className="auth-anim text-2xl sm:text-[26px] font-extrabold text-center text-white tracking-tight mb-1"
                style={stagger(1)}
              >
                {isForgotPassword && !isAdminActive ? 'Forget password' : 'হাজী লগইন'}
              </h2>
              <p
                className="auth-anim text-[11px] text-center text-white/65 mb-4"
                style={stagger(1)}
              >
                {isForgotPassword && !isAdminActive
                  ? 'ইউজার আইডি ও ইমেইল কনফার্ম করলে সরাসরি ইমেইল ইনবক্সে পাসওয়ার্ড যাবে'
                  : 'Haji Portal Login · রেজিস্ট্রেশনের মোবাইল নম্বর বা ইউজার আইডি'}
              </p>

              {!isAdminActive && (
                <div className="auth-anim" style={stagger(2)}>
                  {renderErrorAlert()}
                </div>
              )}

              {isForgotPassword && !isAdminActive ? (
                renderForgetPasswordPanel('haji')
              ) : (
                <>
                  <form onSubmit={handleHajiLoginSubmit} autoComplete="off" className="space-y-4">
                    {/* Floating Input 1: Haji User ID / Mobile */}
                    <div
                      className={`auth-anim auth-input-box ${hajiUserId ? 'has-value' : ''}`}
                      style={stagger(2)}
                    >
                      <input
                        type="text"
                        required
                        name="haji_login_uid_nosave"
                        id="haji_login_uid_nosave"
                        autoComplete="off"
                        data-lpignore="true"
                        data-1p-ignore="true"
                        data-bwignore="true"
                        value={hajiUserId}
                        onChange={(e) => setHajiUserId(e.target.value)}
                      />
                      <label htmlFor="haji_login_uid_nosave">
                        মোবাইল নম্বর বা ইউজার আইডি (Mobile / User ID)
                      </label>
                      <User className="auth-input-icon w-4 h-4 pointer-events-none" />
                    </div>

                    {/* Floating Input 2: Haji Password */}
                    <div
                      className={`auth-anim auth-input-box ${hajiPassword ? 'has-value' : ''}`}
                      style={stagger(3)}
                    >
                      <input
                        type={showHajiPass ? 'text' : 'password'}
                        required
                        name="haji_login_pwd_nosave"
                        id="haji_login_pwd_nosave"
                        autoComplete="new-password"
                        data-lpignore="true"
                        data-1p-ignore="true"
                        data-bwignore="true"
                        value={hajiPassword}
                        onChange={(e) => setHajiPassword(e.target.value)}
                        className="font-mono"
                      />
                      <label htmlFor="haji_login_pwd_nosave">পাসওয়ার্ড (Password)</label>
                      <button
                        type="button"
                        onClick={() => setShowHajiPass(!showHajiPass)}
                        className="auth-input-icon cursor-pointer hover:text-[#EAC471]"
                        aria-label="Toggle password visibility"
                      >
                        {showHajiPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>

                    {/* Glossy Glowing Gold Submit Button */}
                    <div className="auth-anim pt-2" style={stagger(4)}>
                      <button
                        type="submit"
                        disabled={isSubmitting}
                        className="auth-neon-btn flex items-center justify-center gap-2 disabled:opacity-50"
                      >
                        {isSubmitting ? (
                          <span>যাচাই করা হচ্ছে...</span>
                        ) : (
                          <>
                            <KeyRound className="w-4 h-4" />
                            <span>হাজী পোর্টালে লগইন করুন</span>
                          </>
                        )}
                      </button>
                    </div>
                  </form>

                  <div
                    className="auth-anim flex items-center justify-between mt-3 text-[11px]"
                    style={stagger(4)}
                  >
                    <button
                      type="button"
                      onClick={() => openForgetPasswordView(hajiUserId)}
                      className="text-[#EAC471] hover:text-[#C09663] font-semibold underline underline-offset-2 transition-colors cursor-pointer"
                    >
                      Forget password
                    </button>
                    <span className="text-white/50">ইমেইলে পূর্বের পাসওয়ার্ড</span>
                  </div>
                </>
              )}

              {/* Bottom Switch & Haji Registration Links */}
              <div className="auth-anim mt-4 space-y-3 text-center" style={stagger(5)}>
                <p className="text-xs text-white/80">
                  এডমিন বা সাব-এডমিন হিসেবে প্রবেশ করতে চান?{' '}
                  <button
                    type="button"
                    onClick={() => switchLoginTab('admin')}
                    className="text-[#EAC471] hover:text-[#C09663] hover:underline font-bold cursor-pointer"
                  >
                    এডমিন লগইন
                  </button>
                </p>

                <div className="pt-3 border-t border-white/12">
                  <button
                    type="button"
                    onClick={() => setViewMode('haji')}
                    className="w-full py-2.5 px-3.5 rounded-xl bg-white/5 hover:bg-[#EAC471]/15 border border-[#C09663]/55 hover:border-[#EAC471] text-left transition-all cursor-pointer flex items-center justify-between gap-2 group"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className="w-8 h-8 rounded-lg bg-gradient-to-br from-[#EAC471]/25 to-[#C09663]/25 text-[#EAC471] flex items-center justify-center shrink-0">
                        <Compass className="w-4 h-4" />
                      </span>
                      <div className="min-w-0">
                        <span className="text-xs font-bold text-white block truncate">
                          Registration as &quot;A Haji&quot;
                        </span>
                        <span className="text-[10px] text-white/65 block truncate">
                          হাজী হিসেবে অনলাইন প্রাক-নিবন্ধন ফরম
                        </span>
                      </div>
                    </div>
                    <span className="text-[11px] font-bold text-[#EAC471] group-hover:translate-x-0.5 transition-transform whitespace-nowrap shrink-0">
                      আবেদন করুন →
                    </span>
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* ============================================================
              PANEL 2 (RIGHT SIDE): ADMIN & SUB-ADMIN LOGIN / RECOVERY
             ============================================================ */}
          <div
            aria-hidden={!isAdminActive}
            className={`auth-panel-right col-start-1 row-start-1 relative md:absolute md:inset-y-0 md:right-0 md:w-1/2 z-10 flex flex-col md:overflow-y-auto pt-[198px] pb-6 px-5 md:pt-11 md:pb-7 md:px-9 ${
              isAdminActive ? 'pointer-events-auto' : 'pointer-events-none'
            }`}
          >
            <div className="my-auto w-full">
              {/* Top role toggle bar */}
              <div
                className="auth-anim grid grid-cols-2 gap-1 p-1 mb-4 rounded-full bg-white/5 border border-white/15"
                style={stagger(0)}
              >
                <button
                  type="button"
                  onClick={() => switchLoginTab('haji')}
                  className="py-1.5 px-2.5 rounded-full text-[11px] font-bold flex items-center justify-center gap-1.5 text-white/75 hover:text-white transition-colors cursor-pointer whitespace-nowrap"
                >
                  <Compass className="w-3.5 h-3.5" />
                  <span>হাজী লগইন</span>
                </button>
                <button
                  type="button"
                  onClick={() => switchLoginTab('admin')}
                  className="py-1.5 px-2.5 rounded-full text-[11px] font-extrabold flex items-center justify-center gap-1.5 bg-gradient-to-r from-[#EAC471] to-[#C09663] text-[#231F20] shadow-xs cursor-pointer whitespace-nowrap"
                >
                  <Lock className="w-3.5 h-3.5" />
                  <span>এডমিন লগইন</span>
                </button>
              </div>

              <h2
                className="auth-anim text-2xl sm:text-[25px] font-extrabold text-center text-white tracking-tight mb-1"
                style={stagger(1)}
              >
                {isForgotPassword && isAdminActive ? 'Forget password' : 'এডমিন লগইন'}
              </h2>
              <p
                className="auth-anim text-[11px] text-center text-white/65 mb-4"
                style={stagger(1)}
              >
                {isForgotPassword && isAdminActive
                  ? 'ইউজার আইডি ও ইমেইল কনফার্ম করলে সরাসরি ইমেইল ইনবক্সে পাসওয়ার্ড যাবে'
                  : 'এডমিন ও সাব-এডমিন কন্ট্রোল প্যানেল'}
              </p>

              {isAdminActive && (
                <div className="auth-anim" style={stagger(2)}>
                  {renderErrorAlert()}
                </div>
              )}

              {isForgotPassword && isAdminActive ? (
                renderForgetPasswordPanel('admin')
              ) : (
                <>
                  <form onSubmit={handleAdminLoginSubmit} autoComplete="off" className="space-y-4">
                    <div
                      className={`auth-anim auth-input-box ${adminEmail ? 'has-value' : ''}`}
                      style={stagger(2)}
                    >
                      <input
                        type="text"
                        required
                        name="admin_login_user_nosave"
                        id="admin_login_user_nosave"
                        autoComplete="off"
                        data-lpignore="true"
                        data-1p-ignore="true"
                        data-bwignore="true"
                        value={adminEmail}
                        onChange={(e) => setAdminEmail(e.target.value)}
                      />
                      <label htmlFor="admin_login_user_nosave">
                        এডমিন / সাব-এডমিন ইউজার আইডি বা ইমেইল
                      </label>
                      <User className="auth-input-icon w-4 h-4 pointer-events-none" />
                    </div>

                    <div
                      className={`auth-anim auth-input-box ${adminPassword ? 'has-value' : ''}`}
                      style={stagger(3)}
                    >
                      <input
                        type={showAdminPass ? 'text' : 'password'}
                        required
                        name="admin_login_pass_nosave"
                        id="admin_login_pass_nosave"
                        autoComplete="new-password"
                        data-lpignore="true"
                        data-1p-ignore="true"
                        data-bwignore="true"
                        value={adminPassword}
                        onChange={(e) => setAdminPassword(e.target.value)}
                        className="font-mono"
                      />
                      <label htmlFor="admin_login_pass_nosave">পাসওয়ার্ড (Security Key)</label>
                      <button
                        type="button"
                        onClick={() => setShowAdminPass(!showAdminPass)}
                        className="auth-input-icon cursor-pointer hover:text-[#EAC471]"
                        aria-label="Toggle password visibility"
                      >
                        {showAdminPass ? (
                          <EyeOff className="w-4 h-4" />
                        ) : (
                          <Eye className="w-4 h-4" />
                        )}
                      </button>
                    </div>

                    <div className="auth-anim pt-2" style={stagger(4)}>
                      <button
                        type="submit"
                        disabled={isSubmitting}
                        className="auth-neon-btn flex items-center justify-center gap-2 disabled:opacity-50"
                      >
                        {isSubmitting ? (
                          <span>যাচাই করা হচ্ছে...</span>
                        ) : (
                          <>
                            <KeyRound className="w-4 h-4" />
                            <span>এডমিন প্যানেলে লগইন করুন</span>
                          </>
                        )}
                      </button>
                    </div>
                  </form>

                  <div
                    className="auth-anim flex items-center justify-between mt-3 text-[11px]"
                    style={stagger(5)}
                  >
                    <button
                      type="button"
                      onClick={() => openForgetPasswordView(adminEmail)}
                      className="text-[#EAC471] hover:text-[#C09663] font-semibold underline underline-offset-2 transition-colors cursor-pointer"
                    >
                      Forget password
                    </button>
                    <span className="text-white/50">ইমেইলে পূর্বের পাসওয়ার্ড</span>
                  </div>
                </>
              )}

              {devSetupMode && (
                <form
                  onSubmit={handleDeveloperSetup}
                  className="mt-3 space-y-2.5 border border-[#C09663]/60 rounded-xl p-3 bg-[#231F20]/80"
                >
                  <p className="text-[11px] font-bold text-[#EAC471]">
                    ডেভেলপার প্রথম লগইন — পাসওয়ার্ড সেট করুন
                  </p>
                  <input
                    type="password"
                    value={devSetupPass}
                    onChange={(e) => setDevSetupPass(e.target.value)}
                    placeholder="নতুন পাসওয়ার্ড"
                    className="w-full px-3 py-2 text-xs rounded-lg bg-white/5 border border-white/25 text-white placeholder:text-white/45"
                  />
                  <input
                    type="password"
                    value={devSetupConfirm}
                    onChange={(e) => setDevSetupConfirm(e.target.value)}
                    placeholder="পাসওয়ার্ড আবার"
                    className="w-full px-3 py-2 text-xs rounded-lg bg-white/5 border border-white/25 text-white placeholder:text-white/45"
                  />
                  <button type="submit" className="auth-neon-btn text-xs">
                    পাসওয়ার্ড সেট করে লগইন করুন
                  </button>
                </form>
              )}

              {/* Bottom Switch & Haji Registration Links */}
              <div className="auth-anim mt-4 space-y-2.5 text-center" style={stagger(6)}>
                <p className="text-xs text-white/80">
                  হাজী প্রোফাইলে প্রবেশ করতে চান?{' '}
                  <button
                    type="button"
                    onClick={() => switchLoginTab('haji')}
                    className="text-[#EAC471] hover:text-[#C09663] hover:underline font-bold cursor-pointer"
                  >
                    হাজী লগইন
                  </button>
                </p>

                <div className="pt-2.5 border-t border-white/12">
                  <button
                    type="button"
                    onClick={() => setViewMode('haji')}
                    className="w-full py-2 px-3 rounded-xl bg-white/5 hover:bg-[#EAC471]/15 border border-[#C09663]/55 hover:border-[#EAC471] text-left transition-all cursor-pointer flex items-center justify-between gap-2 group"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <Compass className="w-4 h-4 text-[#EAC471] shrink-0" />
                      <span className="text-[11px] font-bold text-white truncate">
                        Registration as &quot;A Haji&quot; (প্রাক-নিবন্ধন)
                      </span>
                    </div>
                    <span className="text-[11px] font-bold text-[#EAC471] whitespace-nowrap shrink-0">
                      আবেদন →
                    </span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
        </div>
        </div>
      </div>
    </div>
  );
};
