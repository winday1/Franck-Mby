import React, { useState } from 'react';
import {
  Crown,
  Smartphone,
  Eye,
  EyeOff,
  Copy,
  Check,
  Lock,
  ShieldCheck,
  Upload,
  ImagePlus,
  Clock,
  X,
  ExternalLink,
  AlertCircle,
  UserPlus,
  LogIn,
} from 'lucide-react';
import { UserProfile, VipPaymentRequest } from '../types';
import { copyToClipboard } from '../utils/couponLink';
import { VIP_CHANNEL_URL, compressScreenshot } from '../utils/vipChannel';
import { useToast } from '../components/ToastProvider';

interface VIPTabProps {
  user: UserProfile;
  vipRequests: VipPaymentRequest[];
  isDemo?: boolean;
  onRequestAuth?: (mode: 'login' | 'signup') => void;
  onSubmitPaymentProof: (payload: {
    plan: 'Jour' | 'Semaine' | 'Mois';
    amount: string;
    provider: 'Orange Money' | 'Airtel Money';
    paymentPhone: string;
    screenshots: string[];
  }) => void;
}

type PaymentProvider = 'Orange Money' | 'Airtel Money' | 'M-Pesa';

const PAYMENT_PROVIDERS: Record<
  PaymentProvider,
  {
    available: boolean;
    rawNumber?: string;
    maskedNumber?: string;
    accent: string;
  }
> = {
  'Orange Money': {
    available: true,
    rawNumber: '+243854107787',
    maskedNumber: '+243 85• ••• •87',
    accent: 'text-[#FF7A00]',
  },
  'Airtel Money': {
    available: true,
    rawNumber: '+243978029199',
    maskedNumber: '+243 97• ••• •99',
    accent: 'text-[#FF2D00]',
  },
  'M-Pesa': {
    available: false,
    accent: 'text-zinc-500',
  },
};

export function VIPTab({
  user,
  vipRequests,
  isDemo = false,
  onRequestAuth,
  onSubmitPaymentProof,
}: VIPTabProps) {
  const [selectedPlan, setSelectedPlan] = useState<'Jour' | 'Semaine' | 'Mois'>('Semaine');
  const [paymentMethod, setPaymentMethod] = useState<'Orange Money' | 'Airtel Money'>('Orange Money');
  const [phone, setPhone] = useState(
    user.whatsapp && user.whatsapp.trim().startsWith('+243') ? user.whatsapp : ''
  );
  const [screenshots, setScreenshots] = useState<string[]>([]);
  const [isProcessingImages, setIsProcessingImages] = useState(false);
  const [showMerchantNumber, setShowMerchantNumber] = useState(false);
  const [copiedNumber, setCopiedNumber] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const { showToast } = useToast();
  const [loading, setLoading] = useState(false);

  if (isDemo) {
    return (
      <div className="h-full w-full overflow-y-auto overscroll-y-contain scrollbar-none pb-24 pt-4 px-4 sm:px-6 space-y-5">
        <div className="bg-gradient-to-r from-[#FF2D00] to-[#FF7A00] rounded-3xl p-5 text-white shadow-xl relative overflow-hidden">
          <div className="absolute -right-6 -bottom-6 opacity-20">
            <Crown size={120} />
          </div>
          <span className="bg-white/20 backdrop-blur-md px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider inline-block mb-2">
            Club VIP WinDay
          </span>
          <h2 className="text-xl font-black uppercase tracking-tight">Accès restreint</h2>
          <p className="text-xs text-white/90 mt-1 leading-relaxed">
            La section VIP est réservée uniquement aux utilisateurs disposant d'un compte personnel.
          </p>
        </div>

        <div className="bg-[#1A1A1A] border border-zinc-800 rounded-3xl p-6 text-center space-y-4 shadow-2xl">
          <div className="w-16 h-16 rounded-2xl bg-gradient-to-tr from-[#FF2D00]/20 to-[#FF7A00]/20 border border-[#FF7A00]/40 flex items-center justify-center mx-auto text-[#FF7A00]">
            <Lock size={30} />
          </div>

          <div className="space-y-1.5">
            <h3 className="text-base font-black text-white">
              Compte Démo sans accès VIP
            </h3>
            <p className="text-xs text-[#A0A0A0] leading-relaxed max-w-sm mx-auto">
              Les comptes démo n'ont pas accès à la section VIP. Veuillez créer un compte ou vous connecter pour accéder aux abonnements et pronostics VIP.
            </p>
          </div>

          <div className="space-y-2.5 pt-2 max-w-xs mx-auto">
            <button
              type="button"
              onClick={() => onRequestAuth?.('signup')}
              className="w-full py-3.5 bg-gradient-to-r from-[#FF2D00] to-[#FF7A00] text-white text-xs font-bold rounded-xl shadow-lg shadow-[#FF2D00]/30 hover:opacity-95 transition-all flex items-center justify-center space-x-2 uppercase tracking-wider"
            >
              <UserPlus size={16} />
              <span>Créer un compte</span>
            </button>

            <button
              type="button"
              onClick={() => onRequestAuth?.('login')}
              className="w-full py-3 bg-zinc-900 border border-zinc-700 hover:border-[#FF7A00] text-white text-xs font-bold rounded-xl transition-all flex items-center justify-center space-x-2"
            >
              <LogIn size={16} className="text-[#FF7A00]" />
              <span>Se connecter</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  const plans = [
    { id: 'Jour', name: 'Pass Jour', price: '5,000 CDF', duration: '24 Heures', popular: false },
    { id: 'Semaine', name: 'Pass Semaine', price: '20,000 CDF', duration: '7 Jours', popular: true },
    { id: 'Mois', name: 'Pass Mois', price: '65,000 CDF', duration: '30 Jours', popular: false },
  ] as const;

  const activeProvider = PAYMENT_PROVIDERS[paymentMethod];
  const latestPendingRequest = vipRequests.find((r) => r.status === 'pending');
  const isPendingVerification =
    !user.isVip && (user.vipStatus === 'pending' || Boolean(latestPendingRequest));

  const handleCopyMerchantNumber = async () => {
    if (!activeProvider.rawNumber) return;
    await copyToClipboard(activeProvider.rawNumber);
    setCopiedNumber(true);
    showToast({
      title: `Numéro ${paymentMethod} copié !`,
      message: activeProvider.rawNumber,
      type: 'success',
      duration: 2800,
    });
    setTimeout(() => setCopiedNumber(false), 2000);
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    setErrorMsg(null);
    setIsProcessingImages(true);
    try {
      const compressedList = await Promise.all(
        Array.from(files).slice(0, 4).map((file) => compressScreenshot(file))
      );
      setScreenshots((prev) => [...prev, ...compressedList].slice(0, 4));
      showToast({
        title: 'Capture ajoutée !',
        message: `${compressedList.length} preuve(s) prête(s) à être envoyée(s).`,
        type: 'success',
        duration: 2600,
      });
    } catch {
      const msg = "Impossible d'importer cette image. Veuillez réessayer.";
      setErrorMsg(msg);
      showToast({ title: 'Erreur image', message: msg, type: 'error' });
    } finally {
      setIsProcessingImages(false);
      e.target.value = '';
    }
  };

  const handleRemoveScreenshot = (idx: number) => {
    setScreenshots((prev) => prev.filter((_, i) => i !== idx));
  };

  const isCongolesePhone = (value: string) => {
    const cleaned = value.replace(/[\s\-().]/g, '');
    if (cleaned.startsWith('+')) {
      return /^\+243[0-9]{9}$/.test(cleaned);
    }
    if (cleaned.startsWith('243')) {
      return /^243[0-9]{9}$/.test(cleaned);
    }
    if (cleaned.startsWith('0')) {
      return /^0[0-9]{9}$/.test(cleaned);
    }
    return false;
  };

  const handlePayment = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (!phone.trim()) {
      const msg = 'Veuillez entrer votre numéro Mobile Money congolais (+243).';
      setErrorMsg(msg);
      showToast({ title: 'Numéro requis', message: msg, type: 'warning' });
      return;
    }

    if (!isCongolesePhone(phone)) {
      const msg = 'Service réservé uniquement aux numéros congolais (RDC +243).';
      setErrorMsg(msg);
      showToast({ title: 'Numéro invalide', message: msg, type: 'error' });
      return;
    }

    if (screenshots.length === 0) {
      const msg = "Veuillez ajouter au moins une capture d'écran de votre paiement avant d'envoyer.";
      setErrorMsg(msg);
      showToast({ title: 'Capture requise', message: msg, type: 'warning' });
      return;
    }

    const planObj = plans.find((p) => p.id === selectedPlan) || plans[1];
    setLoading(true);
    setTimeout(() => {
      setLoading(false);
      onSubmitPaymentProof({
        plan: selectedPlan,
        amount: planObj.price,
        provider: paymentMethod,
        paymentPhone: phone.trim(),
        screenshots,
      });
      setScreenshots([]);
    }, 600);
  };

  const showPaymentForm = !user.isVip && !isPendingVerification;

  return (
    <div className="h-full w-full flex flex-col relative overflow-hidden">
      <div
        className={`flex-1 w-full overflow-y-auto overscroll-y-contain scrollbar-none pt-3 px-4 sm:px-6 space-y-5 ${
          showPaymentForm ? 'pb-5' : 'pb-24'
        }`}
      >
      {/* Header banner */}
      <div className="bg-gradient-to-r from-[#FF2D00] to-[#FF7A00] rounded-3xl p-5 text-white shadow-xl relative overflow-hidden">
        <div className="absolute -right-6 -bottom-6 opacity-20">
          <Crown size={120} />
        </div>
        <div className="flex items-center flex-wrap gap-2 mb-2">
          <span className="bg-white/20 backdrop-blur-md px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider">
            Club VIP WinDay
          </span>
          <span className="bg-black/30 backdrop-blur-md px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider">
            Rien que pour les Congolais (RDC · CDF)
          </span>
        </div>
        <h2 className="text-xl font-black uppercase tracking-tight">Passez au niveau supérieur</h2>
        <p className="text-xs text-white/90 mt-1 leading-relaxed">
          Accédez à 100% des pronostics VIP, paris combinés exclusifs et à notre chaîne VIP privée après vérification.
        </p>
      </div>

      {/* Approved VIP Status + Hidden Channel Redirect */}
      {user.isVip && (
        <div className="bg-gradient-to-b from-[#00C853]/15 to-[#141414] border border-[#00C853] rounded-3xl p-5 space-y-4 shadow-xl">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center space-x-3">
              <div className="p-2.5 rounded-xl bg-gradient-to-tr from-amber-500 to-amber-300 text-black shadow-lg shadow-amber-500/30">
                <Crown size={22} className="fill-black" />
              </div>
              <div>
                <div className="flex items-center space-x-2">
                  <p className="text-sm font-black text-white">Compte VIP Vérifié</p>
                  <span className="text-[10px] font-black bg-gradient-to-r from-amber-400 to-[#FF7A00] text-black px-2 py-0.5 rounded-full uppercase">
                    VIP
                  </span>
                </div>
                <p className="text-[11px] text-[#A0A0A0]">
                  Pass {user.plan || 'Actif'} · Badge VIP activé sur votre profil
                </p>
              </div>
            </div>
            <span className="text-xs font-bold text-[#00C853] bg-[#00C853]/20 px-2.5 py-1 rounded-lg">
              ACTIF
            </span>
          </div>

          <a
            href={VIP_CHANNEL_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="w-full py-3.5 bg-gradient-to-r from-[#FF2D00] to-[#FF7A00] text-white text-xs font-bold rounded-xl shadow-lg shadow-[#FF2D00]/30 hover:opacity-95 transition-all flex items-center justify-center space-x-2 uppercase tracking-wider"
          >
            <ExternalLink size={16} />
            <span>Rejoindre la chaîne VIP privée</span>
          </a>
        </div>
      )}

      {/* Pending Verification Card */}
      {isPendingVerification && (
        <div className="bg-[#1A1A1A] border border-amber-500/60 rounded-3xl p-5 space-y-4 shadow-xl">
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center space-x-3">
              <div className="p-2.5 rounded-xl bg-amber-500/20 border border-amber-500/40 text-amber-400">
                <Clock size={22} className="animate-pulse" />
              </div>
              <div>
                <h3 className="text-sm font-black text-white">Paiement en vérification</h3>
                <p className="text-[11px] text-amber-400 font-semibold">
                  En attente d'approbation par l'Admin
                </p>
              </div>
            </div>
            <span className="text-[10px] font-bold bg-amber-500/20 text-amber-300 px-2.5 py-1 rounded-full uppercase">
              En vérification
            </span>
          </div>

          <p className="text-xs text-zinc-300 leading-relaxed">
            Vos captures de paiement ont bien été enregistrées. L'Admin vérifie votre transfert avant d'activer votre badge VIP et de débloquer la redirection vers la chaîne VIP.
          </p>

          {latestPendingRequest && (
            <div className="bg-zinc-900/90 border border-zinc-800 rounded-2xl p-3 space-y-2.5">
              <div className="flex justify-between text-[11px]">
                <span className="text-[#A0A0A0]">Formule :</span>
                <span className="text-white font-bold">
                  Pass {latestPendingRequest.plan} ({latestPendingRequest.amount})
                </span>
              </div>
              <div className="flex justify-between text-[11px]">
                <span className="text-[#A0A0A0]">Moyen & Numéro :</span>
                <span className="text-white font-bold tabular-nums">
                  {latestPendingRequest.provider} · {latestPendingRequest.paymentPhone}
                </span>
              </div>
              {latestPendingRequest.screenshots.length > 0 && (
                <div className="pt-1">
                  <p className="text-[10px] text-[#A0A0A0] mb-1.5 font-semibold">
                    Capture(s) stockée(s) ({latestPendingRequest.screenshots.length}) :
                  </p>
                  <div className="grid grid-cols-3 gap-2">
                    {latestPendingRequest.screenshots.map((src, i) => (
                      <img
                        key={i}
                        src={src}
                        alt={`Preuve ${i + 1}`}
                        className="w-full h-20 object-cover rounded-xl border border-zinc-700"
                      />
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Rejected notice */}
      {!user.isVip && !isPendingVerification && user.vipStatus === 'rejected' && (
        <div className="bg-[#FF2D00]/10 border border-[#FF2D00]/50 rounded-2xl p-3.5 flex items-start space-x-2.5">
          <AlertCircle size={18} className="text-[#FF2D00] flex-shrink-0 mt-0.5" />
          <div>
            <p className="text-xs font-bold text-white">Preuve refusée par l'Admin</p>
            <p className="text-[11px] text-zinc-300 mt-0.5">
              Veuillez vérifier votre transaction Mobile Money et renvoyer une capture claire du paiement.
            </p>
          </div>
        </div>
      )}

      {/* Plans + Payment Form (shown when not pending verification and not already VIP) */}
      {!user.isVip && !isPendingVerification && (
        <>
          {/* Plans selector (CDF) */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-bold text-[#A0A0A0] uppercase tracking-wider">
                Choisissez votre pass (CDF)
              </h3>
              <span className="text-[10px] text-[#FF7A00] font-bold">Franc Congolais</span>
            </div>
            <div className="grid grid-cols-3 gap-2.5">
              {plans.map((plan) => {
                const isSelected = selectedPlan === plan.id;
                return (
                  <div
                    key={plan.id}
                    onClick={() => setSelectedPlan(plan.id)}
                    className={`cursor-pointer rounded-2xl p-3 border text-center transition-all relative ${
                      isSelected
                        ? 'bg-gradient-to-b from-[#1C1615] to-[#1A1A1A] border-[#FF2D00] shadow-lg shadow-[#FF2D00]/20'
                        : 'bg-[#1A1A1A] border-zinc-800 hover:border-zinc-700'
                    }`}
                  >
                    {plan.popular && (
                      <span className="absolute -top-2.5 left-1/2 -translate-x-1/2 bg-gradient-to-r from-[#FF2D00] to-[#FF7A00] text-white text-[9px] font-bold px-2 py-0.5 rounded-full uppercase">
                        Populaire
                      </span>
                    )}
                    <p className="text-[11px] font-bold text-[#A0A0A0]">{plan.name}</p>
                    <p className="text-sm font-black text-white mt-1 tabular-nums">{plan.price}</p>
                    <p className="text-[10px] text-[#FF7A00] font-semibold mt-0.5">{plan.duration}</p>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Payment + Proof Upload Form (RDC only) */}
          <form
            id="vip-payment-form"
            noValidate
            onSubmit={handlePayment}
            className="bg-[#1A1A1A] border border-zinc-800 rounded-2xl p-4 space-y-4 shadow-xl"
          >
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-xs font-bold text-white flex items-center space-x-1.5">
                <Smartphone size={16} className="text-[#FF7A00]" />
                <span>1. Paiement Mobile Money (RDC)</span>
              </h3>
              <span className="text-[10px] bg-zinc-900 border border-zinc-700 text-zinc-300 px-2 py-0.5 rounded-md font-semibold">
                +243 uniquement
              </span>
            </div>

            {/* Provider buttons */}
            <div className="grid grid-cols-3 gap-2">
              {(['Orange Money', 'Airtel Money', 'M-Pesa'] as const).map((method) => {
                const provider = PAYMENT_PROVIDERS[method];
                const isSelected = paymentMethod === method;

                if (!provider.available) {
                  return (
                    <div
                      key={method}
                      aria-disabled="true"
                      className="py-2 px-1.5 rounded-xl border border-zinc-800/80 bg-zinc-950/80 text-center opacity-60 cursor-not-allowed flex flex-col items-center justify-center"
                    >
                      <span className="text-[11px] font-bold text-zinc-500 line-through">{method}</span>
                      <span className="text-[9px] text-red-400 font-semibold mt-0.5">Pas disponible</span>
                    </div>
                  );
                }

                return (
                  <button
                    key={method}
                    type="button"
                    onClick={() => {
                      setPaymentMethod(method as 'Orange Money' | 'Airtel Money');
                      setShowMerchantNumber(false);
                      setCopiedNumber(false);
                      setErrorMsg(null);
                    }}
                    className={`py-2 px-1.5 text-[11px] font-bold rounded-xl border transition-all flex flex-col items-center justify-center ${
                      isSelected
                        ? 'bg-zinc-800 border-[#FF2D00] text-white shadow'
                        : 'bg-zinc-900 border-zinc-800 text-[#A0A0A0] hover:text-white'
                    }`}
                  >
                    <span>{method}</span>
                    <span className="text-[9px] text-[#00C853] font-semibold mt-0.5">Disponible</span>
                  </button>
                );
              })}
            </div>

            {/* Hidden / Masked Recipient Number Box */}
            <div className="bg-zinc-900/80 border border-zinc-800 rounded-xl p-3 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[10px] text-[#A0A0A0] uppercase font-bold flex items-center space-x-1">
                  <Lock size={11} className="text-[#FF7A00]" />
                  <span>Numéro {paymentMethod} (Caché)</span>
                </span>
                <div className="flex items-center space-x-1.5">
                  <button
                    type="button"
                    onClick={() => setShowMerchantNumber((prev) => !prev)}
                    className="text-[10px] bg-zinc-800 hover:bg-zinc-700 text-zinc-200 px-2 py-1 rounded-lg font-semibold flex items-center space-x-1 transition-colors"
                  >
                    {showMerchantNumber ? <EyeOff size={11} /> : <Eye size={11} />}
                    <span>{showMerchantNumber ? 'Cacher' : 'Afficher'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleCopyMerchantNumber}
                    className={`text-[10px] px-2 py-1 rounded-lg font-semibold flex items-center space-x-1 transition-colors ${
                      copiedNumber
                        ? 'bg-[#00C853] text-white'
                        : 'bg-zinc-800 hover:bg-zinc-700 text-[#FF7A00]'
                    }`}
                  >
                    {copiedNumber ? <Check size={11} /> : <Copy size={11} />}
                    <span>{copiedNumber ? 'Copié' : 'Copier'}</span>
                  </button>
                </div>
              </div>

              <div className="bg-zinc-950 border border-zinc-800 rounded-lg px-3 py-2 flex items-center justify-between">
                <span className={`text-sm font-black tracking-wider tabular-nums ${activeProvider.accent}`}>
                  {showMerchantNumber ? activeProvider.rawNumber : activeProvider.maskedNumber}
                </span>
                <span className="text-[10px] text-zinc-400 font-medium">RDC (+243)</span>
              </div>
            </div>

            {/* User Congolese phone number input */}
            <div>
              <label className="text-[11px] text-[#A0A0A0] block mb-1.5">
                Votre numéro {paymentMethod} utilisé (Congolais +243)
              </label>
              <input
                type="tel"
                value={phone}
                onChange={(e) => {
                  setPhone(e.target.value);
                  if (errorMsg) setErrorMsg(null);
                }}
                placeholder="+243 85 000 0000"
                className="w-full bg-zinc-900 border border-zinc-700 text-white rounded-xl p-3 text-xs focus:border-[#FF2D00] outline-none tabular-nums"
                required
              />
            </div>

            {/* Step 2: Payment Proof Screenshot Upload */}
            <div className="pt-2 border-t border-zinc-800 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-white flex items-center space-x-1.5">
                  <ImagePlus size={16} className="text-[#FF7A00]" />
                  <span>2. Capture d'écran du paiement</span>
                </span>
                <span className="text-[10px] text-[#FF7A00] font-semibold">Obligatoire</span>
              </div>

              <label className="block border-2 border-dashed border-zinc-700 hover:border-[#FF7A00] bg-zinc-900/60 rounded-2xl p-4 text-center cursor-pointer transition-colors">
                <input
                  type="file"
                  accept="image/*"
                  multiple
                  onChange={handleFileChange}
                  className="hidden"
                />
                <Upload size={22} className="mx-auto text-[#FF7A00] mb-1.5" />
                <p className="text-xs font-bold text-white">
                  {isProcessingImages
                    ? 'Chargement de la capture...'
                    : 'Déposer ou choisir la capture de paiement'}
                </p>
                <p className="text-[10px] text-[#A0A0A0] mt-0.5">
                  Envoyez la photo du SMS / reçu de transfert (max 4 photos)
                </p>
              </label>

              {screenshots.length > 0 && (
                <div className="grid grid-cols-3 gap-2">
                  {screenshots.map((src, idx) => (
                    <div key={idx} className="relative group">
                      <img
                        src={src}
                        alt={`Capture ${idx + 1}`}
                        className="w-full h-24 object-cover rounded-xl border border-zinc-700"
                      />
                      <button
                        type="button"
                        onClick={() => handleRemoveScreenshot(idx)}
                        aria-label="Supprimer cette capture"
                        className="absolute top-1 right-1 p-1 rounded-full bg-black/80 text-white hover:bg-[#FF2D00] transition-colors"
                      >
                        <X size={12} />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {errorMsg && (
              <p className="text-xs text-[#FF2D00] bg-[#FF2D00]/10 border border-[#FF2D00]/30 rounded-xl px-3 py-2 font-medium">
                {errorMsg}
              </p>
            )}

            <p className="text-[10px] text-[#A0A0A0] text-center leading-relaxed flex items-center justify-center space-x-1.5">
              <ShieldCheck size={13} className="text-[#00C853] flex-shrink-0" />
              <span>
                Après envoi, votre paiement passe en vérification Admin. Dès validation, vous recevez le badge VIP et l'accès à la chaîne.
              </span>
            </p>
          </form>
        </>
      )}
      </div>

      {/* Pinned Bottom Action Bar (stays fixed above Navbar while scrolling) */}
      {showPaymentForm && (
        <div
          className="flex-shrink-0 w-full bg-[#0A0A0A]/92 backdrop-blur-md border-t border-zinc-800/80 pt-3 px-4 sm:px-6 z-20"
          style={{ paddingBottom: 'calc(max(env(safe-area-inset-bottom, 0px), 10px) + 68px)' }}
        >
          <button
            type="submit"
            form="vip-payment-form"
            disabled={loading || isProcessingImages}
            className="w-full py-3.5 bg-gradient-to-r from-[#FF2D00] to-[#FF7A00] text-white text-xs font-bold rounded-xl shadow-lg shadow-[#FF2D00]/40 hover:opacity-95 transition-all flex items-center justify-center space-x-2 uppercase tracking-wider disabled:opacity-60"
          >
            {loading ? (
              <span>Envoi de la preuve...</span>
            ) : (
              <>
                <Crown size={16} />
                <span>
                  Envoyer ma preuve ({plans.find((p) => p.id === selectedPlan)?.price})
                </span>
              </>
            )}
          </button>
        </div>
      )}
    </div>
  );
}
