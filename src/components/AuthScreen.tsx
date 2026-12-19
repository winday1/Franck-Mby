import React, { useEffect, useState } from 'react';
import { Phone, User, ArrowRight, Trophy, LogIn, UserPlus, Globe, ChevronRight, Loader2, RefreshCw, Lock } from 'lucide-react';
import { motion, useReducedMotion } from 'motion/react';
import { UserProfile, RegisteredUserRecord } from '../types';
import { Country } from '../data/countries';
import { CountryPickerModal } from './CountryPickerModal';
import { OtpVerificationModal } from './OtpVerificationModal';
import { ProfilePhotoVerifyModal } from './ProfilePhotoVerifyModal';
import { MelbetSignupPage, WESCORE_LOCKED_PROMO_CODE } from './MelbetSignupPage';
import {
  checkRestrictedAccountName,
  verifyAccountNameWithServer,
} from '../utils/restrictedNames';
import { useToast } from './ToastProvider';
import { CustomLogo } from './CustomLogo';
import christmasAuthBackdrop from '../assets/images/christmas_auth_backdrop_1796652492538.jpg';

const AUTH_TWINKLE_LIGHTS = [
  { id: 'al-1', left: '10%', top: '24%', color: '#FDE047', delay: 0 },
  { id: 'al-2', left: '18%', top: '42%', color: '#F87171', delay: 0.4 },
  { id: 'al-3', left: '84%', top: '22%', color: '#FDE047', delay: 0.8 },
  { id: 'al-4', left: '90%', top: '40%', color: '#86EFAC', delay: 0.2 },
  { id: 'al-5', left: '12%', top: '76%', color: '#FBBF24', delay: 0.6 },
  { id: 'al-6', left: '86%', top: '74%', color: '#FCA5A5', delay: 1.0 },
  { id: 'al-7', left: '50%', top: '14%', color: '#FDE047', delay: 0.5 },
];

const AUTH_SNOWFLAKES = [
  { id: 'as-1', left: '7%', size: 5, duration: 7.2, delay: 0 },
  { id: 'as-2', left: '16%', size: 4, duration: 6.4, delay: 1.1 },
  { id: 'as-3', left: '28%', size: 6, duration: 8.1, delay: 0.5 },
  { id: 'as-4', left: '39%', size: 4, duration: 6.8, delay: 2.0 },
  { id: 'as-5', left: '52%', size: 5, duration: 7.5, delay: 0.8 },
  { id: 'as-6', left: '64%', size: 4.5, duration: 6.9, delay: 1.7 },
  { id: 'as-7', left: '77%', size: 5.5, duration: 7.9, delay: 0.3 },
  { id: 'as-8', left: '88%', size: 4, duration: 6.5, delay: 1.4 },
  { id: 'as-9', left: '94%', size: 5, duration: 7.4, delay: 2.2 },
];

interface AuthScreenProps {
  initialMode?: 'login' | 'signup';
  showUpdateNotice?: boolean;
  prefillName?: string;
  prefillWhatsapp?: string;
  registeredUsers?: RegisteredUserRecord[];
  extraKnownClubs?: string[];
  extraKnownPlayers?: string[];
  onLogin: (profile: UserProfile, authType: 'signup' | 'login' | 'demo') => void;
}

export function AuthScreen({
  initialMode = 'signup',
  showUpdateNotice = false,
  prefillName = '',
  prefillWhatsapp = '',
  registeredUsers = [],
  extraKnownClubs = [],
  extraKnownPlayers = [],
  onLogin,
}: AuthScreenProps) {
  const shouldReduceMotion = useReducedMotion();
  const [authMode, setAuthMode] = useState<'login' | 'signup'>(initialMode);
  const [name, setName] = useState(prefillName);
  const [whatsapp, setWhatsapp] = useState(prefillWhatsapp);
  const [promoCode, setPromoCode] = useState(WESCORE_LOCKED_PROMO_CODE);
  const [selectedCountry, setSelectedCountry] = useState<Country | null>(null);
  const [isCountryPickerOpen, setIsCountryPickerOpen] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [isCheckingName, setIsCheckingName] = useState(false);
  const { showToast } = useToast();

  useEffect(() => {
    setAuthMode(initialMode);
  }, [initialMode]);

  useEffect(() => {
    if (prefillName) {
      setName((prev) => prev || prefillName);
    }
  }, [prefillName]);

  useEffect(() => {
    if (prefillWhatsapp) {
      setWhatsapp((prev) => prev || prefillWhatsapp);
    }
  }, [prefillWhatsapp]);

  const handleSelectCountry = (country: Country) => {
    setSelectedCountry(country);
    setIsCountryPickerOpen(false);
    setFormError(null);
    if (!whatsapp.trim() || whatsapp.trim().startsWith('+')) {
      const currentDigits = whatsapp.replace(/^\+\d+(?:-\d+)?\s*/, '').trim();
      setWhatsapp(currentDigits ? `${country.dialCode} ${currentDigits}` : `${country.dialCode} `);
    }
  };

  const [showMelbetPage, setShowMelbetPage] = useState(false);
  const [showOtpModal, setShowOtpModal] = useState(false);
  const [showPhotoVerifyModal, setShowPhotoVerifyModal] = useState(false);
  const [pendingProfile, setPendingProfile] = useState<UserProfile | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isCheckingName) return;
    setFormError(null);

    if (!name.trim()) {
      const msg = 'Veuillez entrer votre nom ou pseudo.';
      setFormError(msg);
      showToast({ title: 'Nom requis', message: msg, type: 'warning' });
      return;
    }

    const localNameCheck = checkRestrictedAccountName(name, {
      checkSportsNames: authMode === 'signup',
      extraKnownClubs,
      extraKnownPlayers,
    });
    if (localNameCheck.blocked) {
      const msg = localNameCheck.message || 'Ce nom est refusé pour créer un compte.';
      setFormError(msg);
      showToast({ title: 'Nom refusé', message: msg, type: 'error' });
      return;
    }

    if (authMode === 'signup' && !selectedCountry) {
      const msg = 'Veuillez sélectionner votre pays.';
      setFormError(msg);
      showToast({ title: 'Pays requis', message: msg, type: 'warning' });
      return;
    }

    if (!whatsapp.trim()) {
      const msg = 'Veuillez remplir votre numéro WhatsApp.';
      setFormError(msg);
      showToast({ title: 'Numéro requis', message: msg, type: 'warning' });
      return;
    }

    const cleanInputPhone = whatsapp.replace(/\s+/g, '').replace(/[^+\d]/g, '');

    // 1. Validate number belongs to selected country dial code if in signup mode
    if (authMode === 'signup' && selectedCountry) {
      const dialDigits = selectedCountry.dialCode.replace(/\s+/g, '');
      if (!cleanInputPhone.startsWith(dialDigits)) {
        const msg = `Le numéro WhatsApp ne correspond pas à l'indicatif de votre pays (${selectedCountry.name} : ${selectedCountry.dialCode}).`;
        setFormError(msg);
        showToast({ title: 'Pays incompatible', message: msg, type: 'error' });
        return;
      }
      if (cleanInputPhone.replace('+', '').length < 8) {
        const msg = 'Le numéro de téléphone entré est trop court ou invalide.';
        setFormError(msg);
        showToast({ title: 'Numéro invalide', message: msg, type: 'error' });
        return;
      }
    }

    // 2. Check if number is already registered
    const existingUser = registeredUsers.find(u => u.whatsapp.replace(/\s+/g, '').replace(/[^+\d]/g, '') === cleanInputPhone);
    if (authMode === 'signup' && existingUser) {
      const msg = 'Ce numéro WhatsApp est déjà utilisé par un autre compte. Veuillez vous connecter.';
      setFormError(msg);
      showToast({ title: 'Numéro déjà utilisé', message: msg, type: 'error' });
      return;
    }

    if (authMode === 'login' && registeredUsers.length > 0 && !existingUser && cleanInputPhone !== '+243000000000') {
      const msg = 'Aucun compte enregistré avec ce numéro. Veuillez vérifier ou vous inscrire.';
      setFormError(msg);
      showToast({ title: 'Compte introuvable', message: msg, type: 'error' });
      return;
    }

    // 3. Server-side check against real players & clubs on signup
    if (authMode === 'signup') {
      setIsCheckingName(true);
      try {
        const remoteCheck = await verifyAccountNameWithServer(name, {
          extraKnownClubs,
          extraKnownPlayers,
        });
        if (remoteCheck.blocked) {
          const msg =
            remoteCheck.message ||
            "Nom refusé : vous ne pouvez pas utiliser le nom d'un joueur ou d'un club.";
          setFormError(msg);
          showToast({ title: 'Nom refusé', message: msg, type: 'error' });
          return;
        }
      } finally {
        setIsCheckingName(false);
      }
    }

    const profile: UserProfile = {
      name: name.trim(),
      whatsapp: whatsapp.trim(),
      country: selectedCountry?.name,
      countryCode: selectedCountry?.code,
      avatar: '',
      isDemo: false,
      promoCode: authMode === 'signup'
        ? WESCORE_LOCKED_PROMO_CODE
        : promoCode.trim()
        ? promoCode.trim().toUpperCase()
        : undefined,
    };

    if (authMode === 'signup') {
      // Show dedicated MelBet signup page right after filling in registration info
      setPendingProfile(profile);
      setShowMelbetPage(true);
    } else {
      onLogin(profile, authMode);
    }
  };

  const handleQuickDemo = () => {
    onLogin(
      {
        name: 'Utilisateur Démo',
        whatsapp: '+243 000 000 000',
        country: 'République démocratique du Congo',
        countryCode: 'CD',
        avatar: '',
        isDemo: true,
      },
      'demo'
    );
  };

  return (
    <>
      <div className="min-h-[100dvh] w-full bg-[#06101E] text-white flex flex-col justify-between pb-6 px-5 relative overflow-hidden selection:bg-[#0EA5E9] selection:text-white">
        {/* Sky-Blue & Turf-Green Top Status-Bar Accent */}
        <div
          className="fixed top-0 left-0 right-0 w-full bg-gradient-to-r from-[#0284C7] via-[#0EA5E9] to-[#16A34A] z-20"
          style={{ height: 'max(env(safe-area-inset-top, 0px), 3px)' }}
        />

        {/* Full-bleed Christmas Trees, Santa Sleigh & Festive Props Backdrop */}
        <div
          aria-hidden="true"
          className="fixed inset-0 pointer-events-none z-0 overflow-hidden"
        >
          <img
            src={christmasAuthBackdrop}
            alt=""
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover object-center opacity-95"
          />

          {/* Soft golden holiday glow */}
          {!shouldReduceMotion && (
            <motion.div
              animate={{ opacity: [0.22, 0.48, 0.22] }}
              transition={{ repeat: Infinity, duration: 3.4, ease: 'easeInOut' }}
              className="absolute inset-0 bg-[radial-gradient(circle_at_50%_22%,rgba(253,224,71,0.24),transparent_58%)]"
            />
          )}

          {/* Measured contrast scrim */}
          <div className="absolute inset-0 bg-gradient-to-b from-[#040B18]/45 via-[#071324]/30 to-[#040B18]/75" />

          {/* Animated twinkling fairy lights across surrounding trees */}
          {!shouldReduceMotion &&
            AUTH_TWINKLE_LIGHTS.map((light) => (
              <motion.span
                key={light.id}
                animate={{
                  opacity: [0.25, 1, 0.3],
                  scale: [0.85, 1.35, 0.85],
                }}
                transition={{
                  repeat: Infinity,
                  duration: 1.9,
                  delay: light.delay,
                  ease: 'easeInOut',
                }}
                style={{
                  left: light.left,
                  top: light.top,
                  backgroundColor: light.color,
                  boxShadow: `0 0 10px 3px ${light.color}`,
                }}
                className="absolute w-2 h-2 rounded-full"
              />
            ))}

          {/* Gentle falling Christmas snow */}
          {!shouldReduceMotion &&
            AUTH_SNOWFLAKES.map((flake) => (
              <motion.span
                key={flake.id}
                initial={{ y: '-5vh', opacity: 0 }}
                animate={{ y: '105vh', opacity: [0, 0.9, 0.9, 0] }}
                transition={{
                  repeat: Infinity,
                  duration: flake.duration,
                  delay: flake.delay,
                  ease: 'linear',
                }}
                style={{
                  left: flake.left,
                  width: `${flake.size}px`,
                  height: `${flake.size}px`,
                }}
                className="absolute rounded-full bg-white/90 shadow-[0_0_6px_rgba(255,255,255,0.85)]"
              />
            ))}
        </div>

        {/* Top Brand: WeScore Logo with Santa Hat on S */}
        <div className="pt-10 pb-2 text-center space-y-2 z-10 relative">
          <div className="relative flex flex-col items-center justify-center space-y-2.5 overflow-visible">
            <motion.div
              initial={{ opacity: 0, scale: 0.9 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ duration: 0.4 }}
              className="w-full max-w-[248px] p-2.5 rounded-2xl bg-[#0B121E]/85 backdrop-blur-md border border-amber-300/45 shadow-2xl flex items-center justify-center overflow-hidden"
            >
              <CustomLogo height="52px" width="auto" className="rounded-xl overflow-hidden" />
            </motion.div>
          </div>

          <motion.p
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ delay: 0.45, duration: 0.5 }}
            className="text-[11px] text-[#7DD3FC] font-bold tracking-wide uppercase drop-shadow"
          >
            Prêt pour les pronostics ?
          </motion.p>
        </div>

        {/* Form Card */}
        <motion.div
          initial={{ y: 20, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          transition={{ delay: 0.2, duration: 0.5 }}
          className="w-full max-w-md mx-auto bg-[#0B121E]/88 backdrop-blur-md border border-amber-200/30 rounded-3xl p-6 shadow-2xl space-y-5 z-10 my-auto"
        >
          {showUpdateNotice && (
            <div className="flex items-start space-x-2.5 bg-[#0284C7]/15 border border-[#38BDF8]/40 rounded-2xl px-3.5 py-2.5 text-left">
              <RefreshCw size={15} className="text-[#38BDF8] flex-shrink-0 mt-0.5" />
              <div className="min-w-0">
                <p className="text-[11px] font-bold text-[#7DD3FC]">
                  Mise à jour WeScore appliquée
                </p>
                <p className="text-[10px] text-slate-300 leading-snug">
                  La plateforme a été actualisée avec les dernières nouveautés. Veuillez vous reconnecter.
                </p>
              </div>
            </div>
          )}

          {/* Top Toggle: Se connecter / S'inscrire */}
          <div className="grid grid-cols-2 gap-2 bg-zinc-900 p-1.5 rounded-2xl border border-zinc-800">
            <button
              type="button"
              onClick={() => {
                setAuthMode('login');
                setFormError(null);
              }}
              className={`py-2 text-xs font-bold rounded-xl transition-all flex items-center justify-center space-x-1.5 ${
                authMode === 'login'
                  ? 'bg-gradient-to-r from-[#0284C7] to-[#38BDF8] text-white shadow'
                  : 'text-[#A0A0A0] hover:text-white'
              }`}
            >
              <LogIn size={14} />
              <span>Se connecter</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setAuthMode('signup');
                setFormError(null);
              }}
              className={`py-2 text-xs font-bold rounded-xl transition-all flex items-center justify-center space-x-1.5 ${
                authMode === 'signup'
                  ? 'bg-gradient-to-r from-[#0284C7] to-[#38BDF8] text-white shadow'
                  : 'text-[#A0A0A0] hover:text-white'
              }`}
            >
              <UserPlus size={14} />
              <span>S'inscrire</span>
            </button>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <label className="text-[11px] text-[#A0A0A0] font-medium block">Nom ou Pseudo</label>
              <div className="relative">
                <User size={16} className="absolute left-3.5 top-3.5 text-[#A0A0A0]" />
                <input
                  type="text"
                  value={name}
                  onChange={(e) => {
                    setName(e.target.value);
                    if (formError) setFormError(null);
                  }}
                  placeholder="Ex: Alex Kabongo"
                  className="w-full bg-zinc-900 border border-zinc-700 text-white rounded-xl pl-10 pr-4 py-3 text-xs focus:border-[#38BDF8] outline-none"
                  required
                />
              </div>
            </div>

            {authMode === 'signup' && (
              <div className="space-y-1.5">
                <label className="text-[11px] text-[#A0A0A0] font-medium block">Pays</label>
                <button
                  type="button"
                  onClick={() => setIsCountryPickerOpen(true)}
                  className="w-full bg-zinc-900 border border-zinc-700 hover:border-[#38BDF8] text-left rounded-xl pl-3.5 pr-3 py-3 text-xs flex items-center justify-between transition-colors"
                >
                  <div className="flex items-center space-x-2.5 min-w-0">
                    {selectedCountry ? (
                      <>
                        <span className="text-base flex-shrink-0" role="img" aria-label={selectedCountry.name}>
                          {selectedCountry.flag}
                        </span>
                        <span className="text-white font-semibold truncate">
                          {selectedCountry.name}
                        </span>
                      </>
                    ) : (
                      <>
                        <Globe size={16} className="text-[#A0A0A0] flex-shrink-0" />
                        <span className="text-zinc-400">Sélectionner votre pays</span>
                      </>
                    )}
                  </div>
                  <ChevronRight size={16} className="text-[#A0A0A0] flex-shrink-0" />
                </button>
              </div>
            )}

            <div className="space-y-1.5">
              <label className="text-[11px] text-[#A0A0A0] font-medium block">Numéro WhatsApp</label>
              <div className="relative">
                <Phone size={16} className="absolute left-3.5 top-3.5 text-[#A0A0A0]" />
                <input
                  type="tel"
                  value={whatsapp}
                  onChange={(e) => {
                    setWhatsapp(e.target.value);
                    if (formError) setFormError(null);
                  }}
                  placeholder={selectedCountry ? `${selectedCountry.dialCode} ...` : '+243 ... / +33 ...'}
                  className="w-full bg-zinc-900 border border-zinc-700 text-white rounded-xl pl-10 pr-4 py-3 text-xs focus:border-[#38BDF8] outline-none tabular-nums"
                  required
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="text-[11px] text-[#A0A0A0] font-medium flex items-center justify-between">
                <span>
                  Code Promo {authMode === 'signup' ? '' : '/ Code Parrain '}
                  {authMode !== 'signup' && <span className="text-zinc-500">(Optionnel)</span>}
                </span>
                {authMode === 'signup' && (
                  <span className="inline-flex items-center space-x-1 text-[10px] font-bold text-amber-400">
                    <Lock size={10} />
                    <span>Non modifiable</span>
                  </span>
                )}
              </label>
              <div className="relative">
                <Trophy size={16} className="absolute left-3.5 top-3.5 text-amber-400" />
                <input
                  type="text"
                  value={authMode === 'signup' ? WESCORE_LOCKED_PROMO_CODE : promoCode}
                  readOnly={authMode === 'signup'}
                  aria-readonly={authMode === 'signup'}
                  onChange={(e) => {
                    if (authMode !== 'signup') {
                      setPromoCode(e.target.value);
                    }
                  }}
                  placeholder={authMode === 'signup' ? WESCORE_LOCKED_PROMO_CODE : 'Ex: WE243'}
                  className={`w-full rounded-xl pl-10 pr-10 py-3 text-xs uppercase outline-none font-bold tracking-wider ${
                    authMode === 'signup'
                      ? 'bg-zinc-900/90 border border-amber-400/50 text-amber-300 cursor-not-allowed select-all'
                      : 'bg-zinc-900 border border-zinc-700 text-white focus:border-[#38BDF8]'
                  }`}
                />
                {authMode === 'signup' && (
                  <Lock size={14} className="absolute right-3.5 top-3.5 text-amber-400/80 pointer-events-none" />
                )}
              </div>
            </div>

            {formError && (
              <p className="text-xs text-red-400 bg-red-500/10 border border-red-500/30 rounded-xl px-3 py-2 font-medium">
                {formError}
              </p>
            )}

            <button
              type="submit"
              disabled={isCheckingName}
              className="w-full py-3.5 bg-gradient-to-r from-[#0284C7] to-[#38BDF8] text-white text-xs font-bold rounded-xl shadow-lg shadow-[#0EA5E9]/35 hover:opacity-95 disabled:opacity-60 transition-all flex items-center justify-center space-x-2 uppercase tracking-wider"
            >
              {isCheckingName ? (
                <>
                  <Loader2 size={16} className="animate-spin" />
                  <span>Vérification du nom...</span>
                </>
              ) : (
                <>
                  <span>{authMode === 'login' ? 'Connexion' : 'Créer mon compte'}</span>
                  <ArrowRight size={16} />
                </>
              )}
            </button>
          </form>

          <div className="relative flex py-1 items-center">
            <div className="flex-grow border-t border-zinc-800"></div>
            <span className="flex-shrink mx-4 text-[#A0A0A0] text-[10px] uppercase">ou</span>
            <div className="flex-grow border-t border-zinc-800"></div>
          </div>

          <button
            type="button"
            onClick={handleQuickDemo}
            className="w-full py-3 bg-zinc-900 border border-zinc-700 hover:border-zinc-500 text-white text-xs font-bold rounded-xl transition-all flex items-center justify-center space-x-2"
          >
            <Trophy size={16} className="text-[#38BDF8]" />
            <span>Mode Démo (Vide)</span>
          </button>
        </motion.div>

        {/* Footer info */}
        <div className="text-center pb-4 text-[10px] text-slate-200/90 z-10 drop-shadow">
          <p>Pronostics professionnels & scores exacts vérifiés.</p>
          <p className="mt-0.5 text-slate-300/75">WeScore © 2026 • Tous droits réservés</p>
        </div>
      </div>

      {/* Full-Screen Sub-page for Country Selection */}
      <CountryPickerModal
        isOpen={isCountryPickerOpen}
        selectedCountryName={selectedCountry?.name}
        onSelect={handleSelectCountry}
        onClose={() => setIsCountryPickerOpen(false)}
      />

      {/* Dedicated MelBet Account Creation Step after submitting signup info */}
      <MelbetSignupPage
        isOpen={showMelbetPage}
        userName={pendingProfile?.name || name}
        onBack={() => {
          setShowMelbetPage(false);
          setPendingProfile(null);
        }}
        onContinue={() => {
          setShowMelbetPage(false);
          setShowOtpModal(true);
        }}
      />

      {/* OTP Verification Modal for WhatsApp / SMS verification */}
      <OtpVerificationModal
        isOpen={showOtpModal}
        phoneNumber={whatsapp}
        userName={name}
        onVerified={() => {
          setShowOtpModal(false);
          setShowPhotoVerifyModal(true);
        }}
        onCancel={() => {
          setShowOtpModal(false);
          setPendingProfile(null);
        }}
      />

      {/* Profile Photo AI Verification Modal */}
      <ProfilePhotoVerifyModal
        isOpen={showPhotoVerifyModal}
        userName={name}
        onVerified={(avatarUrl) => {
          setShowPhotoVerifyModal(false);
          if (pendingProfile) {
            onLogin({ ...pendingProfile, avatar: avatarUrl }, 'signup');
          }
        }}
        onCancel={() => {
          setShowPhotoVerifyModal(false);
          setPendingProfile(null);
        }}
      />
    </>
  );
}
