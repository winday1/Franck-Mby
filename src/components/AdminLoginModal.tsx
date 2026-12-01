import React, { useState } from 'react';
import { X, ShieldCheck } from 'lucide-react';

interface AdminLoginModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
}

export function AdminLoginModal({ isOpen, onClose, onSuccess }: AdminLoginModalProps) {
  const [pin, setPin] = useState('');
  const [error, setError] = useState(false);

  if (!isOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (pin.trim() === '2008') {
      setError(false);
      setPin('');
      onSuccess();
    } else {
      setError(true);
    }
  };

  return (
    <div className="fixed inset-0 bg-black/90 backdrop-blur-md z-50 flex items-center justify-center p-4">
      <div className="bg-[#141414] border border-zinc-800 w-full max-w-sm rounded-3xl p-6 shadow-2xl relative space-y-4">
        <div className="flex justify-between items-center">
          <div className="flex items-center space-x-2">
            <div className="p-2 rounded-xl bg-gradient-to-r from-[#FF2D00] to-[#FF7A00] text-white">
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

        <form onSubmit={handleSubmit} className="space-y-3">
          <div>
            <label className="text-[11px] text-[#A0A0A0] block mb-1">Code PIN Admin</label>
            <input
              type="password"
              inputMode="numeric"
              value={pin}
              onChange={(e) => {
                setPin(e.target.value);
                setError(false);
              }}
              placeholder="Entrez votre code PIN"
              className="w-full bg-zinc-900 border border-zinc-700 text-white rounded-xl p-3 focus:border-[#FF2D00] outline-none text-center tracking-widest font-mono text-base"
              autoFocus
              required
            />
            {error && <p className="text-red-500 text-[10px] mt-1 text-center">Code PIN incorrect.</p>}
          </div>

          <button
            type="submit"
            className="w-full py-3 bg-gradient-to-r from-[#FF2D00] to-[#FF7A00] text-white text-xs font-bold rounded-xl shadow-lg hover:opacity-95 transition-all uppercase tracking-wider"
          >
            Se connecter à l'Admin
          </button>
        </form>
      </div>
    </div>
  );
}
