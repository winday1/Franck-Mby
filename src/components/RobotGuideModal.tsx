import React, { useState, useEffect } from 'react';
import {
  Home,
  Trophy,
  Ticket,
  Crown,
  User,
  Bell,
  Calendar,
  Search,
  Heart,
  Share2,
  ArrowRight,
  ArrowLeft,
  X,
  CheckCircle2,
  Radio,
} from 'lucide-react';
import { motion, AnimatePresence, useReducedMotion } from 'motion/react';

interface RobotGuideModalProps {
  isOpen: boolean;
  onClose: () => void;
  onNavigateTab?: (tab: string) => void;
}

interface GuideStep {
  id: string;
  tabTarget?: string;
  title: string;
  speech: string;
  buttons: {
    icon: React.ReactNode;
    label: string;
    meaning: string;
  }[];
}

const GUIDE_STEPS: GuideStep[] = [
  {
    id: 'intro',
    tabTarget: 'accueil',
    title: 'Salut ! Je suis WinDay Bot',
    speech:
      'Bienvenue sur WinDay ! Comme c’est ta première visite, je vais te montrer rapidement chaque bouton et fonctionnalité de l’application pour que tu maîtrises tout en 30 secondes.',
    buttons: [
      {
        icon: <Home size={16} className="text-[#FF7A00]" />,
        label: 'Navigation du bas',
        meaning: 'Accède en un clic à Accueil, Scores, Coupons, VIP et Profil.',
      },
      {
        icon: <Bell size={16} className="text-[#FF7A00]" />,
        label: 'Barre fixe en haut',
        meaning: 'Reste toujours visible en haut pendant le défilement.',
      },
    ],
  },
  {
    id: 'header',
    tabTarget: 'accueil',
    title: 'La barre du haut (toujours fixe)',
    speech:
      'Même quand tu fais défiler les matchs, la barre du haut reste accrochée pour te garder connecté aux alertes.',
    buttons: [
      {
        icon: <Bell size={16} className="text-[#FF7A00]" />,
        label: 'Cloche de Notifications',
        meaning: 'Affiche les nouveaux pronostics, scores et combinés publiés.',
      },
      {
        icon: <Crown size={16} className="text-amber-400" />,
        label: 'Badge VIP (si abonné)',
        meaning: 'Confirme que ton abonnement VIP est actif et vérifié.',
      },
    ],
  },
  {
    id: 'accueil',
    tabTarget: 'accueil',
    title: 'Accueil : Matchs & Filtres du jour',
    speech:
      'Ici tu trouves tous les pronostics du jour, les matchs en direct et les matchs à venir.',
    buttons: [
      {
        icon: <Calendar size={16} className="text-[#FF7A00]" />,
        label: 'Calendrier & Jours',
        meaning: 'Choisis une date précise pour voir les matchs passés, d’aujourd’hui ou à venir.',
      },
      {
        icon: <Search size={16} className="text-zinc-300" />,
        label: 'Recherche rapide',
        meaning: 'Tape le nom d’une équipe, d’une ligue ou d’un sport pour le trouver instantanément.',
      },
      {
        icon: <Heart size={16} className="text-[#FF2D00]" />,
        label: 'Bouton Cœur (Favoris)',
        meaning: 'Ajoute ou retire un match de tes favoris pour le suivre en priorité.',
      },
      {
        icon: <Radio size={16} className="text-[#FF2D00]" />,
        label: 'Badges En Direct / Avant-match / Fin',
        meaning: 'Indiquent si le match est en cours, pas encore commencé ou déjà terminé.',
      },
    ],
  },
  {
    id: 'scores',
    tabTarget: 'scores',
    title: 'Scores : Résultats & Scores Exacts',
    speech:
      'Dans l’onglet Scores, suis les scores exacts pronostiqués et vérifie les résultats validés.',
    buttons: [
      {
        icon: <Trophy size={16} className="text-[#FF7A00]" />,
        label: 'Onglet Scores',
        meaning: 'Regroupe les scores en direct, avant-match (Score Exact) et les matchs finis.',
      },
      {
        icon: <CheckCircle2 size={16} className="text-[#00C853]" />,
        label: 'Statut Gagné / Perdu',
        meaning: 'Affiche l’issue officielle validée avec la date et l’heure exactes de validation.',
      },
    ],
  },
  {
    id: 'coupons',
    tabTarget: 'coupons',
    title: 'Coupons : Combinés & Partage Image',
    speech:
      'Découvre les tickets combinés préparés avec la cote totale et partage-les facilement !',
    buttons: [
      {
        icon: <Ticket size={16} className="text-[#FF7A00]" />,
        label: 'Onglet Coupons',
        meaning: 'Liste les paris combinés avec tous leurs matchs, cotes et points cumulés.',
      },
      {
        icon: <Share2 size={16} className="text-white" />,
        label: 'Partager le Coupon (Image / Lien)',
        meaning: 'Génère une belle image PNG du coupon prête à poster sur tes réseaux sociaux.',
      },
    ],
  },
  {
    id: 'vip',
    tabTarget: 'vip',
    title: 'VIP : Pronostics Exclusifs & Chaîne',
    speech:
      'Passe au niveau supérieur avec nos analyses VIP haute confiance et les scores exacts réservés.',
    buttons: [
      {
        icon: <Crown size={16} className="text-amber-400" />,
        label: 'Onglet VIP',
        meaning: 'Choisis ton Pass (Jour, Semaine ou Mois) et soumets ta preuve Mobile Money.',
      },
      {
        icon: <CheckCircle2 size={16} className="text-[#00C853]" />,
        label: 'Accès Chaîne Privée',
        meaning: 'Débloqué automatiquement dès que l’administrateur valide ton abonnement VIP.',
      },
    ],
  },
  {
    id: 'profil',
    tabTarget: 'profil',
    title: 'Profil : Statistiques & Paramètres',
    speech:
      'Gère tes infos personnelles, ton code promo et suis les performances sur 7 jours !',
    buttons: [
      {
        icon: <User size={16} className="text-[#FF7A00]" />,
        label: 'Onglet Profil',
        meaning: 'Modifie ton nom, pays (avec drapeau), numéro WhatsApp et Code Promo.',
      },
      {
        icon: <Trophy size={16} className="text-[#00C853]" />,
        label: 'Graphique 7 jours',
        meaning: 'Visualise en un coup d’œil le taux de réussite des pronostics de la semaine.',
      },
    ],
  },
];

function WinDayRobotMascot({ reduceMotion }: { reduceMotion: boolean | null }) {
  return (
    <motion.div
      animate={reduceMotion ? undefined : { y: [0, -5, 0] }}
      transition={{ repeat: Infinity, duration: 2.4, ease: 'easeInOut' }}
      className="relative w-28 h-32 mx-auto flex flex-col items-center select-none"
      aria-hidden="true"
    >
      {/* Glowing Antenna */}
      <div className="flex flex-col items-center">
        <motion.div
          animate={reduceMotion ? undefined : { scale: [1, 1.25, 1], opacity: [0.75, 1, 0.75] }}
          transition={{ repeat: Infinity, duration: 1.5 }}
          className="w-3 h-3 rounded-full bg-gradient-to-tr from-[#FF2D00] to-[#FF7A00] shadow-[0_0_12px_rgba(255,122,0,0.9)]"
        />
        <div className="w-1 h-2.5 bg-zinc-600" />
      </div>

      {/* Robot Head */}
      <div className="w-16 h-11 rounded-2xl bg-gradient-to-b from-zinc-800 to-zinc-900 border-2 border-[#FF7A00]/80 shadow-lg flex flex-col items-center justify-center relative">
        {/* Ear pods */}
        <div className="absolute -left-2 top-3 w-1.5 h-5 rounded-l-md bg-[#FF2D00]" />
        <div className="absolute -right-2 top-3 w-1.5 h-5 rounded-r-md bg-[#FF2D00]" />

        {/* Visor / Eyes */}
        <div className="w-12 h-6 rounded-lg bg-[#0A0A0A] border border-zinc-700 flex items-center justify-around px-2">
          <motion.span
            animate={reduceMotion ? undefined : { scaleY: [1, 0.2, 1] }}
            transition={{ repeat: Infinity, repeatDelay: 3.2, duration: 0.2 }}
            className="w-2.5 h-2.5 rounded-full bg-[#FF7A00] shadow-[0_0_8px_#FF7A00]"
          />
          <motion.span
            animate={reduceMotion ? undefined : { scaleY: [1, 0.2, 1] }}
            transition={{ repeat: Infinity, repeatDelay: 3.2, duration: 0.2 }}
            className="w-2.5 h-2.5 rounded-full bg-[#FF7A00] shadow-[0_0_8px_#FF7A00]"
          />
        </div>
      </div>

      {/* Neck */}
      <div className="w-5 h-1.5 bg-zinc-700" />

      {/* Robot Torso with Official WinDay Logo */}
      <div className="relative w-20 h-14 rounded-2xl bg-gradient-to-b from-zinc-800 to-zinc-950 border-2 border-[#FF2D00]/80 shadow-xl shadow-[#FF2D00]/25 flex items-center justify-center">
        {/* Left & Right waving arms */}
        <motion.div
          animate={reduceMotion ? undefined : { rotate: [-8, 12, -8] }}
          transition={{ repeat: Infinity, duration: 1.8, ease: 'easeInOut' }}
          style={{ transformOrigin: 'top center' }}
          className="absolute -left-3.5 top-1.5 w-2.5 h-9 rounded-full bg-gradient-to-b from-zinc-700 to-zinc-800 border border-zinc-600"
        />
        <motion.div
          animate={reduceMotion ? undefined : { rotate: [10, -24, 10] }}
          transition={{ repeat: Infinity, duration: 1.4, ease: 'easeInOut' }}
          style={{ transformOrigin: 'top center' }}
          className="absolute -right-3.5 top-1.5 w-2.5 h-9 rounded-full bg-gradient-to-b from-[#FF2D00] to-[#FF7A00] border border-[#FF7A00]"
        />

        {/* Chest WinDay Logo Screen */}
        <div className="w-11 h-11 rounded-xl overflow-hidden border border-[#FF7A00]/80 shadow-md shadow-[#FF2D00]/40 bg-black">
          <img
            src="/assets/aistudio/IMG-20261130-WA1460_cdd03570.jpg"
            alt="Logo WinDay sur le robot"
            className="w-full h-full object-cover"
          />
        </div>
      </div>
    </motion.div>
  );
}

export function RobotGuideModal({ isOpen, onClose, onNavigateTab }: RobotGuideModalProps) {
  const [stepIndex, setStepIndex] = useState(0);
  const shouldReduceMotion = useReducedMotion();

  useEffect(() => {
    if (isOpen) {
      setStepIndex(0);
    }
  }, [isOpen]);

  const currentStep = GUIDE_STEPS[stepIndex];
  const isLastStep = stepIndex === GUIDE_STEPS.length - 1;

  const goToStep = (nextIdx: number) => {
    setStepIndex(nextIdx);
    const nextStep = GUIDE_STEPS[nextIdx];
    if (nextStep?.tabTarget && onNavigateTab) {
      onNavigateTab(nextStep.tabTarget);
    }
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
          className="fixed inset-0 bg-black/85 backdrop-blur-md z-50 flex items-center justify-center p-4"
        >
          <motion.div
            initial={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, scale: 0.94, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, scale: 0.94, y: 12 }}
            transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
            className="bg-[#141414] border border-[#FF7A00]/50 w-full max-w-md rounded-3xl p-5 shadow-2xl shadow-[#FF2D00]/25 relative overflow-hidden max-h-[90dvh] flex flex-col"
          >
            {/* Ambient Glow */}
            <div className="absolute -top-24 -right-24 w-48 h-48 bg-[#FF2D00]/20 rounded-full blur-3xl pointer-events-none" />

            {/* Top bar */}
            <div className="flex items-center justify-between mb-2 relative z-10">
              <span className="text-[11px] font-bold text-[#FF7A00] tabular-nums">
                Guide WinDay Bot · {stepIndex + 1} / {GUIDE_STEPS.length}
              </span>
              <button
                type="button"
                onClick={onClose}
                aria-label="Fermer le guide"
                className="min-h-[44px] min-w-[44px] -mr-2 -mt-2 flex items-center justify-center rounded-full text-zinc-400 hover:text-white hover:bg-zinc-800/80 transition-colors"
              >
                <X size={18} />
              </button>
            </div>

            {/* Robot Mascot with WinDay Logo */}
            <div className="mb-2 relative z-10">
              <WinDayRobotMascot reduceMotion={shouldReduceMotion} />
            </div>

            {/* Step Content */}
            <div className="space-y-3 overflow-y-auto pr-1 flex-1 relative z-10">
              <div className="text-center space-y-1">
                <h2 className="text-base font-black text-white leading-snug text-balance">
                  {currentStep.title}
                </h2>
                <p className="text-xs text-[#A0A0A0] leading-relaxed">
                  {currentStep.speech}
                </p>
              </div>

              <div className="space-y-2 pt-1">
                {currentStep.buttons.map((btn) => (
                  <div
                    key={btn.label}
                    className="bg-zinc-900/90 border border-zinc-800 rounded-2xl p-3 flex items-start space-x-3"
                  >
                    <div className="w-9 h-9 rounded-xl bg-zinc-800 border border-zinc-700 flex items-center justify-center flex-shrink-0">
                      {btn.icon}
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-white leading-tight">{btn.label}</p>
                      <p className="text-[11px] text-[#A0A0A0] leading-snug mt-0.5">
                        {btn.meaning}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Step Dots */}
            <div className="flex items-center justify-center gap-1.5 my-4 relative z-10">
              {GUIDE_STEPS.map((step, idx) => (
                <button
                  key={step.id}
                  type="button"
                  onClick={() => goToStep(idx)}
                  aria-label={`Étape ${idx + 1}`}
                  className={`h-2 rounded-full transition-all ${
                    idx === stepIndex
                      ? 'w-6 bg-gradient-to-r from-[#FF2D00] to-[#FF7A00]'
                      : 'w-2 bg-zinc-700 hover:bg-zinc-500'
                  }`}
                />
              ))}
            </div>

            {/* Navigation Footer */}
            <div className="flex items-center justify-between gap-2.5 relative z-10">
              {stepIndex > 0 ? (
                <button
                  type="button"
                  onClick={() => goToStep(stepIndex - 1)}
                  className="min-h-[44px] px-4 py-2.5 bg-zinc-900 border border-zinc-700 hover:border-zinc-500 text-white text-xs font-bold rounded-xl flex items-center justify-center space-x-1.5 transition-colors whitespace-nowrap shrink-0"
                >
                  <ArrowLeft size={14} />
                  <span>Précédent</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={onClose}
                  className="min-h-[44px] px-4 py-2.5 bg-zinc-900 border border-zinc-800 text-zinc-400 hover:text-white text-xs font-bold rounded-xl transition-colors whitespace-nowrap shrink-0"
                >
                  Passer
                </button>
              )}

              <button
                type="button"
                onClick={() => {
                  if (isLastStep) {
                    onClose();
                  } else {
                    goToStep(stepIndex + 1);
                  }
                }}
                className="flex-1 min-h-[44px] py-2.5 px-4 bg-gradient-to-r from-[#FF2D00] to-[#FF7A00] text-white text-xs font-bold rounded-xl shadow-lg shadow-[#FF2D00]/35 hover:opacity-95 transition-all flex items-center justify-center space-x-1.5 whitespace-nowrap shrink-0"
              >
                <span>{isLastStep ? 'C’est parti !' : 'Suivant'}</span>
                <ArrowRight size={14} />
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
