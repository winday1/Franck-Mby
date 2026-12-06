import React, { useEffect, useState } from 'react';
import { X, ShieldCheck } from 'lucide-react';
import { useToast } from './ToastProvider';

interface AdminLoginModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
}

export function AdminLoginModal({ isOpen, onClose, onSuccess }: AdminLoginModalProps) {
  const [digits, setDigits] = useState(['', '', '', '']);
  const [error, setError] = useState(false);
  const { showToast } = useToast();

  useEffect(() => {
    if (isOpen) {
      setDigits(['', '', '', '']);
      setError(false);
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const validatePin = (fullPin: string) => {
    if (fullPin === '2008') {
      setError(false);
      setDigits(['', '', '', '']);
      showToast({
        title: 'Accès Admin déverrouillé',
        type: 'success',
        duration: 2500,
      });
      onSuccess();
    } else {
      setError(true);
      setDigits(['', '', '', '']);
      showToast({
        title: 'Code PIN incorrect',
        message: 'Veuillez vérifier votre code PIN Admin.',
        type: 'error',
      });
      setTimeout(() => {
        document.getElementById('admin-pin-0')?.focus();
      }, 20);
    }
  };

  const applyDigits = (startIndex: number, rawValue: string, isPaste = false) => {
    const cleanDigits = rawValue.replace(/\D/g, '');
    if (!cleanDigits) {
      if (rawValue === '') {
        const next = [...digits];
        next[startIndex] = '';
        setDigits(next);
        setError(false);
      }
      return;
    }

    const next = [...digits];
    let lastFilled = startIndex;

    if (isPaste || cleanDigits.length >= 3) {
      for (let offset = 0; offset < cleanDigits.length && startIndex + offset < 4; offset++) {
        next[startIndex + offset] = cleanDigits[offset];
        lastFilled = startIndex + offset;
      }
    } else {
      const current = digits[startIndex];
      const nextDigit =
        cleanDigits.length === 2 && current
          ? cleanDigits.startsWith(current)
            ? cleanDigits.slice(1)
            : cleanDigits.slice(0, 1)
          : cleanDigits.slice(-1);
      next[startIndex] = nextDigit;
      lastFilled = startIndex;
    }

    setDigits(next);
    setError(false);

    if (next.every((d) => d.length === 1)) {
      validatePin(next.join(''));
    } else if (lastFilled < 3) {
      document.getElementById(`admin-pin-${lastFilled + 1}`)?.focus();
    }
  };

  const handleKeyDown = (index: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Backspace' && !digits[index] && index > 0) {
      document.getElementById(`admin-pin-${index - 1}`)?.focus();
    }
  };

  return (
    <div className="fixed inset-0 bg-black/90 backdrop-blur-md z-50 flex items-center justify-center p-4">
      <div className="bg-[#141414] border border-zinc-800 w-full max-w-sm rounded-3xl p-6 shadow-2xl relative space-y-5">
        <div className="flex justify-between items-center">
          <div className="flex items-center space-x-2">
            <div className="p-2 rounded-xl bg-gradient-to-r from-[#0284C7] to-[#38BDF8] text-white">
              <ShieldCheck size={20} />
            </div>
            <h3 className="text-sm font-bold text-white">Accès Admin Sécurisé</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer"
            className="p-2 rounded-full bg-zinc-800 text-zinc-400 hover:text-white"
          >
            <X size={16} />
          </button>
        </div>

        <p className="text-xs text-[#A0A0A0]">
          Cet espace est strictement réservé à l'administrateur. Entrez votre code PIN secret pour continuer.
        </p>

        <div className="space-y-3">
          <label className="text-[11px] text-[#A0A0A0] block text-center">Code PIN Admin</label>
          <div className="flex justify-center space-x-3">
            {digits.map((digit, index) => (
              <input
                key={index}
                id={`admin-pin-${index}`}
                type="password"
                inputMode="numeric"
                pattern="[0-9]*"
                maxLength={4}
                value={digit}
                onChange={(e) => applyDigits(index, e.target.value, false)}
                onPaste={(e) => {
                  e.preventDefault();
                  const pasted = e.clipboardData.getData('text');
                  if (pasted) applyDigits(index, pasted, true);
                }}
                onKeyDown={(e) => handleKeyDown(index, e)}
                className={`w-12 h-14 bg-zinc-900 border ${
                  error ? 'border-red-500' : 'border-zinc-700 focus:border-[#38BDF8]'
                } text-white rounded-2xl outline-none text-center font-mono text-xl font-black`}
                autoFocus={index === 0}
              />
            ))}
          </div>

          {error ? (
            <p className="text-red-500 text-xs text-center font-medium">Code PIN incorrect.</p>
          ) : (
            <p className="text-[11px] text-[#A0A0A0] text-center">
              Validation automatique dès le dernier chiffre saisi
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
