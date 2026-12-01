import React, { useEffect, useState } from 'react';
import { ArrowLeft, ShieldCheck, RefreshCw } from 'lucide-react';
import { motion } from 'motion/react';
import { useToast } from './ToastProvider';

interface OtpVerificationModalProps {
  isOpen: boolean;
  phoneNumber: string;
  userName: string;
  onVerified: () => void;
  onCancel: () => void;
}

export function OtpVerificationModal({
  isOpen,
  phoneNumber,
  userName,
  onVerified,
  onCancel,
}: OtpVerificationModalProps) {
  const [code, setCode] = useState(['', '', '', '']);
  const [error, setError] = useState<string | null>(null);
  const [isVerifying, setIsVerifying] = useState(false);
  // Generate a strictly random 4-digit code each time (never 1234 or a fixed example)
  const [sentCode] = useState(() => Math.floor(1000 + Math.random() * 9000).toString());
  const { showToast } = useToast();

  useEffect(() => {
    if (isOpen) {
      setCode(['', '', '', '']);
      setError(null);
      setIsVerifying(false);
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const verifyEnteredCode = (entered: string) => {
    if (isVerifying || entered.length < 4) return;
    setIsVerifying(true);
    setTimeout(() => {
      setIsVerifying(false);
      // Strictly require the exact dynamically generated code
      if (entered === sentCode) {
        showToast({
          title: 'Numéro vérifié !',
          message: 'Votre compte WinDay est validé.',
          type: 'success',
        });
        onVerified();
      } else {
        const msg = 'Code de vérification incorrect. Veuillez vérifier le message reçu.';
        setError(msg);
        setCode(['', '', '', '']);
        showToast({ title: 'Code incorrect', message: msg, type: 'error' });
        setTimeout(() => {
          document.getElementById('otp-input-0')?.focus();
        }, 20);
      }
    }, 350);
  };

  const applyDigits = (startIndex: number, rawDigits: string, isPaste = false) => {
    if (isVerifying) return;
    const digitsOnly = rawDigits.replace(/\D/g, '');
    if (!digitsOnly) {
      if (rawDigits === '') {
        const newCode = [...code];
        newCode[startIndex] = '';
        setCode(newCode);
        setError(null);
      }
      return;
    }

    const newCode = [...code];
    let lastFilled = startIndex;

    if (isPaste || digitsOnly.length >= 3) {
      for (let offset = 0; offset < digitsOnly.length && startIndex + offset < 4; offset++) {
        newCode[startIndex + offset] = digitsOnly[offset];
        lastFilled = startIndex + offset;
      }
    } else {
      const current = code[startIndex];
      const nextDigit =
        digitsOnly.length === 2 && current
          ? digitsOnly.startsWith(current)
            ? digitsOnly.slice(1)
            : digitsOnly.slice(0, 1)
          : digitsOnly.slice(-1);
      newCode[startIndex] = nextDigit;
      lastFilled = startIndex;
    }

    setCode(newCode);
    setError(null);

    if (newCode.every((d) => d.length === 1)) {
      verifyEnteredCode(newCode.join(''));
    } else if (lastFilled < 3) {
      document.getElementById(`otp-input-${lastFilled + 1}`)?.focus();
    }
  };

  const handleChange = (index: number, value: string) => {
    applyDigits(index, value, false);
  };

  const handlePaste = (index: number, e: React.ClipboardEvent<HTMLInputElement>) => {
    e.preventDefault();
    const pasted = e.clipboardData.getData('text');
    if (pasted) {
      applyDigits(index, pasted, true);
    }
  };

  const handleKeyDown = (index: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Backspace' && !code[index] && index > 0) {
      const prevInput = document.getElementById(`otp-input-${index - 1}`);
      prevInput?.focus();
    }
  };

  const whatsappLink = `https://wa.me/?text=${encodeURIComponent(
    `*WinDay Verification* %0ABonjour ${userName}, votre code de validation de compte unique est : *${sentCode}*. Ne le partagez avec personne.`
  )}`;

  return (
    <div className="fixed inset-0 bg-black/90 backdrop-blur-md z-50 flex items-center justify-center p-4">
      <motion.div
        initial={{ scale: 0.9, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        exit={{ scale: 0.9, opacity: 0 }}
        className="bg-[#141414] border border-zinc-800 w-full max-w-sm rounded-3xl p-6 text-center shadow-2xl relative space-y-5"
      >
        <div className="flex justify-between items-center border-b border-zinc-800 pb-3">
          <button
            type="button"
            onClick={onCancel}
            className="p-2 rounded-xl bg-zinc-900 border border-zinc-800 text-zinc-300 hover:text-white"
          >
            <ArrowLeft size={16} />
          </button>
          <h3 className="text-xs font-bold text-white uppercase tracking-wider">Vérification SMS / WhatsApp</h3>
          <div className="w-8" />
        </div>

        <div className="space-y-2">
          <div className="w-14 h-14 rounded-2xl bg-[#FF2D00]/15 border border-[#FF2D00]/30 flex items-center justify-center mx-auto text-[#FF7A00]">
            <ShieldCheck size={28} />
          </div>
          <h4 className="text-base font-black text-white">Vérifiez votre numéro</h4>
          <p className="text-xs text-[#A0A0A0] leading-relaxed">
            Un code unique à 4 chiffres a été envoyé par WhatsApp au <span className="text-white font-bold">{phoneNumber}</span>.
          </p>
        </div>

        {/* WhatsApp Simulation Box */}
        <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-3 text-left space-y-1.5">
          <p className="text-[10px] text-amber-400 font-bold uppercase tracking-wider">Simulation Bot WhatsApp :</p>
          <p className="text-xs text-zinc-300">
            Votre code généré est : <span className="text-white font-black text-sm tracking-widest">{sentCode}</span>
          </p>
          <a
            href={whatsappLink}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-block text-[10px] text-[#FF7A00] font-semibold hover:underline pt-1"
          >
            ↗ Ouvrir le message WhatsApp simulé
          </a>
        </div>

        <div className="space-y-4">
          <div className="flex justify-center space-x-3">
            {code.map((digit, index) => (
              <input
                key={index}
                id={`otp-input-${index}`}
                type="text"
                inputMode="numeric"
                pattern="[0-9]*"
                autoComplete={index === 0 ? 'one-time-code' : 'off'}
                maxLength={4}
                disabled={isVerifying}
                value={digit}
                onChange={(e) => handleChange(index, e.target.value)}
                onPaste={(e) => handlePaste(index, e)}
                onKeyDown={(e) => handleKeyDown(index, e)}
                className="w-12 h-14 bg-zinc-900 border border-zinc-700 focus:border-[#FF2D00] text-white text-xl font-black rounded-2xl text-center outline-none tabular-nums disabled:opacity-60"
                autoFocus={index === 0}
              />
            ))}
          </div>

          {isVerifying ? (
            <div className="flex items-center justify-center space-x-2 text-xs text-[#FF7A00] font-semibold py-1">
              <RefreshCw size={14} className="animate-spin" />
              <span>Validation automatique...</span>
            </div>
          ) : (
            <p className="text-[11px] text-[#A0A0A0]">
              Validation automatique dès le dernier chiffre saisi
            </p>
          )}

          {error && (
            <p className="text-xs text-[#FF2D00] bg-[#FF2D00]/10 border border-[#FF2D00]/30 rounded-xl px-3 py-2 font-medium">
              {error}
            </p>
          )}
        </div>
      </motion.div>
    </div>
  );
}
