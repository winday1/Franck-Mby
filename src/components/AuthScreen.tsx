import React, { useState } from 'react';
import { Phone, User, ArrowRight, Trophy, LogIn, UserPlus, Globe, ChevronRight, Loader2 } from 'lucide-react';
import { motion } from 'motion/react';
import { UserProfile, RegisteredUserRecord } from '../types';
import { Country } from '../data/countries';
import { CountryPickerModal } from './CountryPickerModal';
import { OtpVerificationModal } from './OtpVerificationModal';
import { ProfilePhotoVerifyModal } from './ProfilePhotoVerifyModal';
import {
  checkRestrictedAccountName,
  verifyAccountNameWithServer,
} from '../utils/restrictedNames';
import { useToast } from './ToastProvider';
import wescoreLogo from '../assets/images/wescore_pro_logo_1796545791626.jpg';

interface AuthScreenProps {
  initialMode?: 'login' | 'signup';
  registeredUsers?: RegisteredUserRecord[];
  extraKnownClubs?: string[];
  extraKnownPlayers?: string[];
  onLogin: (profile: UserProfile, authType: 'signup' | 'login' | 'demo') => void;
}

export function AuthScreen({
  initialMode = 'signup',
  registeredUsers = [],
  extraKnownClubs = [],
  extraKnownPlayers = [],
  onLogin,
}: AuthScreenProps) {
  const [authMode, setAuthMode] = useState<'login' | 'signup'>(initialMode);
  const [name, setName] = useState('');
  const [whatsapp, setWhatsapp] = useState('');
  const [promoCode, setPromoCode] = useState('');
  const [selectedCountry, setSelectedCountry] = useState<Country | null>(null);
  const [isCountryPickerOpen, setIsCountryPickerOpen] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [isCheckingName, setIsCheckingName] = useState(false);
  const { showToast } = useToast();

  const handleSelectCountry = (country: Country) => {
    setSelectedCountry(country);
    setIsCountryPickerOpen(false);
    setFormError(null);
    if (!whatsapp.trim() || whatsapp.trim().startsWith('+')) {
      const currentDigits = whatsapp.replace(/^\+\d+(?:-\d+)?\s*/, '').trim();
      setWhatsapp(currentDigits ? `${country.dialCode} ${currentDigits}` : `${country.dialCode} `);
    }
  };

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
      promoCode: promoCode.trim() ? promoCode.trim().toUpperCase() : undefined,
    };

    if (authMode === 'signup') {
      // Trigger OTP verification before final signup login
      setPendingProfile(profile);
      setShowOtpModal(true);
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
      <div className="min-h-[100dvh] w-full bg-[#0A0A0A] text-white flex flex-col justify-between pb-6 px-5 relative overflow-hidden selection:bg-[#0EA5E9] selection:text-white">
        {/* Sky-Blue Top Status-Bar Accent */}
        <div
          className="fixed top-0 left-0 right-0 w-full bg-gradient-to-r from-[#0284C7] via-[#0EA5E9] to-[#38BDF8] z-20"
          style={{ height: 'max(env(safe-area-inset-top, 0px), 3px)' }}
        />

        {/* Background Glows */}
        <div className="absolute -top-32 -left-32 w-64 h-64 bg-[#0EA5E9]/20 rounded-full blur-3xl pointer-events-none" />
        <div className="absolute -bottom-32 -right-32 w-64 h-64 bg-[#38BDF8]/20 rounded-full blur-3xl pointer-events-none" />

        {/* Top Brand: WeScore Name Only (Logo Removed) with Assembly & Lamp Animation */}
        <div className="pt-10 pb-2 text-center space-y-2 z-10 relative">
          {/* Lamp lighting beam spotlight effect */}
          <motion.div
            initial={{ opacity: 0, scale: 0.5 }}
            animate={{ opacity: [0, 0.75, 0.45], scale: [0.8, 1.15, 1] }}
            transition={{ duration: 1.2, ease: 'easeOut' }}
            className="absolute top-4 left-1/2 -translate-x-1/2 w-56 h-24 bg-gradient-to-b from-[#38BDF8]/35 via-[#0EA5E9]/15 to-transparent rounded-full blur-2xl pointer-events-none"
          />

          <div className="relative flex flex-col items-center justify-center space-y-2.5">
            <motion.div
              initial={{ opacity: 0, scale: 0.9 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ duration: 0.4 }}
              className="w-20 h-20 rounded-2xl bg-white p-1 border border-[#38BDF8]/60 shadow-xl shadow-[#0EA5E9]/30 overflow-hidden"
            >
              <img
                src={wescoreLogo}
                alt="Logo WeScore"
                referrerPolicy="no-referrer"
                className="w-full h-full object-contain"
              />
            </motion.div>
            <h1 className="text-4xl font-black tracking-tight font-sans flex items-center select-none text-white">
              <span>WeSc</span>
              <span className="inline-block mx-0.5 text-3xl" role="img" aria-label="ballon">⚽</span>
              <span className="text-transparent bg-clip-text bg-gradient-to-r from-[#38BDF8] to-[#7DD3FC]">re</span>
            </h1>
          </div>

          <motion.p
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ delay: 0.45, duration: 0.5 }}
            className="text-[11px] text-[#38BDF8] font-semibold tracking-wide uppercase"
          >
            Prêt pour les pronostics ?
          </motion.p>
        </div>

        {/* Form Card */}
        <motion.div
          initial={{ y: 20, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          transition={{ delay: 0.2, duration: 0.5 }}
          className="w-full max-w-md mx-auto bg-[#141414] border border-zinc-800 rounded-3xl p-6 shadow-2xl space-y-5 z-10 my-auto"
        >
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
              <label className="text-[11px] text-[#A0A0A0] font-medium block">
                Code Promo / Code Parrain <span className="text-zinc-500">(Optionnel)</span>
              </label>
              <div className="relative">
                <Trophy size={16} className="absolute left-3.5 top-3.5 text-[#38BDF8]" />
                <input
                  type="text"
                  value={promoCode}
                  onChange={(e) => setPromoCode(e.target.value)}
                  placeholder="Ex: WESCORE2026"
                  className="w-full bg-zinc-900 border border-zinc-700 text-white rounded-xl pl-10 pr-4 py-3 text-xs focus:border-[#38BDF8] uppercase outline-none"
                />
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
        <div className="text-center pb-4 text-[10px] text-[#A0A0A0] z-10">
          <p>Pronostics professionnels & scores exacts vérifiés.</p>
          <p className="mt-0.5 text-zinc-600">WeScore © 2026 • Tous droits réservés</p>
        </div>
      </div>

      {/* Full-Screen Sub-page for Country Selection */}
      <CountryPickerModal
        isOpen={isCountryPickerOpen}
        selectedCountryName={selectedCountry?.name}
        onSelect={handleSelectCountry}
        onClose={() => setIsCountryPickerOpen(false)}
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
