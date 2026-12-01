import React, { useState } from 'react';
import { Phone, User, ArrowRight, Trophy, LogIn, UserPlus, Globe, ChevronRight } from 'lucide-react';
import { motion } from 'motion/react';
import { UserProfile, RegisteredUserRecord } from '../types';
import { Country } from '../data/countries';
import { CountryPickerModal } from './CountryPickerModal';
import { OtpVerificationModal } from './OtpVerificationModal';
import { isRestrictedAccountName, RESTRICTED_NAME_ERROR } from '../utils/restrictedNames';
import { useToast } from './ToastProvider';

interface AuthScreenProps {
  initialMode?: 'login' | 'signup';
  registeredUsers?: RegisteredUserRecord[];
  onLogin: (profile: UserProfile, authType: 'signup' | 'login' | 'demo') => void;
}

export function AuthScreen({ initialMode = 'signup', registeredUsers = [], onLogin }: AuthScreenProps) {
  const [authMode, setAuthMode] = useState<'login' | 'signup'>(initialMode);
  const [name, setName] = useState('');
  const [whatsapp, setWhatsapp] = useState('');
  const [promoCode, setPromoCode] = useState('');
  const [selectedCountry, setSelectedCountry] = useState<Country | null>(null);
  const [isCountryPickerOpen, setIsCountryPickerOpen] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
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
  const [pendingProfile, setPendingProfile] = useState<UserProfile | null>(null);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (!name.trim()) {
      const msg = 'Veuillez entrer votre nom ou pseudo.';
      setFormError(msg);
      showToast({ title: 'Nom requis', message: msg, type: 'warning' });
      return;
    }

    if (isRestrictedAccountName(name)) {
      setFormError(RESTRICTED_NAME_ERROR);
      showToast({ title: 'Nom refusé', message: RESTRICTED_NAME_ERROR, type: 'error' });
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

    const profile: UserProfile = {
      name: name.trim(),
      whatsapp: whatsapp.trim(),
      country: selectedCountry?.name,
      countryCode: selectedCountry?.code,
      avatar: '',
      isDemo: false,
      isVip: false,
      vipStatus: 'none',
      plan: null,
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
        isVip: false,
        vipStatus: 'none',
        plan: null,
      },
      'demo'
    );
  };

  return (
    <>
      <div className="min-h-[100dvh] w-full bg-[#0A0A0A] text-white flex flex-col justify-between pb-6 px-5 relative overflow-hidden selection:bg-[#FF2D00] selection:text-white">
        {/* Orange Top Status-Bar Accent */}
        <div
          className="fixed top-0 left-0 right-0 w-full bg-gradient-to-r from-[#FF2D00] to-[#FF7A00] z-20"
          style={{ height: 'max(env(safe-area-inset-top, 0px), 3px)' }}
        />

        {/* Background Glows */}
        <div className="absolute -top-32 -left-32 w-64 h-64 bg-[#FF2D00]/20 rounded-full blur-3xl pointer-events-none" />
        <div className="absolute -bottom-32 -right-32 w-64 h-64 bg-[#FF7A00]/20 rounded-full blur-3xl pointer-events-none" />

        {/* Top Brand: WinDay Name Only (Logo Removed) with Assembly & Lamp Animation */}
        <div className="pt-10 pb-2 text-center space-y-2 z-10 relative">
          {/* Lamp lighting beam spotlight effect */}
          <motion.div
            initial={{ opacity: 0, scale: 0.5 }}
            animate={{ opacity: [0, 0.75, 0.45], scale: [0.8, 1.15, 1] }}
            transition={{ duration: 1.2, ease: 'easeOut' }}
            className="absolute top-4 left-1/2 -translate-x-1/2 w-56 h-24 bg-gradient-to-b from-[#FF7A00]/35 via-[#FF2D00]/15 to-transparent rounded-full blur-2xl pointer-events-none"
          />

          <div className="relative inline-flex items-center justify-center">
            <h1 className="text-4xl font-black tracking-tight font-sans flex items-center select-none">
              <motion.span
                initial={{ x: -36, opacity: 0, rotate: -8 }}
                animate={{ x: 0, opacity: 1, rotate: 0 }}
                transition={{ duration: 0.6, ease: [0.16, 1, 0.3, 1] }}
                className="text-white"
              >
                Win
              </motion.span>
              <motion.span
                initial={{ x: 36, opacity: 0, rotate: 8 }}
                animate={{ x: 0, opacity: 1, rotate: 0 }}
                transition={{ duration: 0.6, delay: 0.08, ease: [0.16, 1, 0.3, 1] }}
                className="text-transparent bg-clip-text bg-gradient-to-r from-[#FF2D00] to-[#FF7A00]"
              >
                Day
              </motion.span>
            </h1>

            {/* Little character holding lamp lighting up the WinDay name */}
            <motion.div
              initial={{ x: 30, y: 12, opacity: 0, scale: 0.5 }}
              animate={{ x: 0, y: -6, opacity: 1, scale: 1 }}
              transition={{ duration: 0.5, delay: 0.45, type: 'spring' }}
              className="ml-2 relative flex items-center"
              title="Électricien WinDay"
            >
              <div className="w-6 h-6 rounded-full bg-gradient-to-tr from-[#FF2D00] to-[#FF7A00] border border-white flex items-center justify-center text-[10px] font-black shadow-lg shadow-[#FF2D00]/80">
                ⚡
              </div>
              <motion.div
                animate={{ opacity: [0.55, 1, 0.55], scale: [0.95, 1.08, 0.95] }}
                transition={{ repeat: Infinity, duration: 1.8 }}
                className="absolute -left-14 -top-4 w-16 h-10 bg-amber-300/30 rounded-full blur-xl pointer-events-none"
              />
            </motion.div>
          </div>

          <motion.p
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ delay: 0.45, duration: 0.5 }}
            className="text-[11px] text-[#FF7A00] font-semibold tracking-wide uppercase"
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
                  ? 'bg-gradient-to-r from-[#FF2D00] to-[#FF7A00] text-white shadow'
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
                  ? 'bg-gradient-to-r from-[#FF2D00] to-[#FF7A00] text-white shadow'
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
                  className="w-full bg-zinc-900 border border-zinc-700 text-white rounded-xl pl-10 pr-4 py-3 text-xs focus:border-[#FF2D00] outline-none"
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
                  className="w-full bg-zinc-900 border border-zinc-700 hover:border-[#FF7A00] text-left rounded-xl pl-3.5 pr-3 py-3 text-xs flex items-center justify-between transition-colors"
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
                  className="w-full bg-zinc-900 border border-zinc-700 text-white rounded-xl pl-10 pr-4 py-3 text-xs focus:border-[#FF2D00] outline-none tabular-nums"
                  required
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="text-[11px] text-[#A0A0A0] font-medium block">
                Code Promo / Code Parrain <span className="text-zinc-500">(Optionnel)</span>
              </label>
              <div className="relative">
                <Trophy size={16} className="absolute left-3.5 top-3.5 text-[#FF7A00]" />
                <input
                  type="text"
                  value={promoCode}
                  onChange={(e) => setPromoCode(e.target.value)}
                  placeholder="Ex: WINDAY2026"
                  className="w-full bg-zinc-900 border border-zinc-700 text-white rounded-xl pl-10 pr-4 py-3 text-xs focus:border-[#FF2D00] uppercase outline-none"
                />
              </div>
            </div>

            {formError && (
              <p className="text-xs text-[#FF2D00] bg-[#FF2D00]/10 border border-[#FF2D00]/30 rounded-xl px-3 py-2 font-medium">
                {formError}
              </p>
            )}

            <button
              type="submit"
              className="w-full py-3.5 bg-gradient-to-r from-[#FF2D00] to-[#FF7A00] text-white text-xs font-bold rounded-xl shadow-lg shadow-[#FF2D00]/40 hover:opacity-95 transition-all flex items-center justify-center space-x-2 uppercase tracking-wider"
            >
              <span>{authMode === 'login' ? 'Connexion' : 'Créer mon compte'}</span>
              <ArrowRight size={16} />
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
            <Trophy size={16} className="text-[#FF7A00]" />
            <span>Mode Démo (Vide)</span>
          </button>
        </motion.div>

        {/* Footer info */}
        <div className="text-center pb-4 text-[10px] text-[#A0A0A0] z-10">
          <p>Pronostics professionnels & scores exacts vérifiés.</p>
          <p className="mt-0.5 text-zinc-600">WinDay © 2026 • Tous droits réservés</p>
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
          if (pendingProfile) {
            onLogin(pendingProfile, 'signup');
          }
        }}
        onCancel={() => {
          setShowOtpModal(false);
          setPendingProfile(null);
        }}
      />
    </>
  );
}
