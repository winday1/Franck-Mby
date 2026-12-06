import React, { useState, useEffect } from 'react';
import {
  Home,
  Trophy,
  Ticket,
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
    title: 'Salut ! Je suis WeScore Bot',
    speech:
      'Bienvenue sur WeScore ! Comme c’est ta première visite, je vais te montrer rapidement chaque bouton et fonctionnalité de l’application pour que tu maîtrises tout en 30 secondes.',
    buttons: [
      {
        icon: <Home size={16} className="text-[#38BDF8]" />,
        label: 'Navigation du bas',
        meaning: 'Accède en un clic à Accueil, Scores, Coupons et Profil.',
      },
      {
        icon: <Bell size={16} className="text-[#38BDF8]" />,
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
        icon: <Bell size={16} className="text-[#38BDF8]" />,
        label: 'Cloche de Notifications',
        meaning: 'Affiche les nouveaux pronostics, scores et combinés publiés.',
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
        icon: <Calendar size={16} className="text-[#38BDF8]" />,
        label: 'Calendrier & Jours',
        meaning: 'Choisis une date précise pour voir les matchs passés, d’aujourd’hui ou à venir.',
      },
      {
        icon: <Search size={16} className="text-zinc-300" />,
        label: 'Recherche rapide',
        meaning: 'Tape le nom d’une équipe, d’une ligue ou d’un sport pour le trouver instantanément.',
      },
      {
        icon: <Heart size={16} className="text-[#38BDF8]" />,
        label: 'Bouton Cœur (Favoris)',
        meaning: 'Ajoute ou retire un match de tes favoris pour le suivre en priorité.',
      },
      {
        icon: <Radio size={16} className="text-[#38BDF8]" />,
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
        icon: <Trophy size={16} className="text-[#38BDF8]" />,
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
        icon: <Ticket size={16} className="text-[#38BDF8]" />,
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
    id: 'profil',
    tabTarget: 'profil',
    title: 'Profil : Statistiques & Paramètres',
    speech:
      'Gère tes infos personnelles, ton code promo et suis les performances sur 7 jours !',
    buttons: [
      {
        icon: <User size={16} className="text-[#38BDF8]" />,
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

function WeScoreRobotMascot({ reduceMotion }: { reduceMotion: boolean | null }) {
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
          className="w-3 h-3 rounded-full bg-gradient-to-tr from-[#0284C7] to-[#38BDF8] shadow-[0_0_12px_rgba(56,189,248,0.9)]"
        />
        <div className="w-1 h-2.5 bg-zinc-600" />
      </div>

      {/* Robot Head */}
      <div className="w-16 h-11 rounded-2xl bg-gradient-to-b from-zinc-800 to-zinc-900 border-2 border-[#38BDF8]/80 shadow-lg flex flex-col items-center justify-center relative">
        {/* Ear pods */}
        <div className="absolute -left-2 top-3 w-1.5 h-5 rounded-l-md bg-[#0EA5E9]" />
        <div className="absolute -right-2 top-3 w-1.5 h-5 rounded-r-md bg-[#0EA5E9]" />

        {/* Visor / Eyes */}
        <div className="w-12 h-6 rounded-lg bg-[#0A0A0A] border border-zinc-700 flex items-center justify-around px-2">
          <motion.span
            animate={reduceMotion ? undefined : { scaleY: [1, 0.2, 1] }}
            transition={{ repeat: Infinity, repeatDelay: 3.2, duration: 0.2 }}
            className="w-2.5 h-2.5 rounded-full bg-[#38BDF8] shadow-[0_0_8px_#38BDF8]"
          />
          <motion.span
            animate={reduceMotion ? undefined : { scaleY: [1, 0.2, 1] }}
            transition={{ repeat: Infinity, repeatDelay: 3.2, duration: 0.2 }}
            className="w-2.5 h-2.5 rounded-full bg-[#38BDF8] shadow-[0_0_8px_#38BDF8]"
          />
        </div>
      </div>

      {/* Neck */}
      <div className="w-5 h-1.5 bg-zinc-700" />

      {/* Robot Torso with Official WeScore Logo */}
      <div className="relative w-20 h-14 rounded-2xl bg-gradient-to-b from-zinc-800 to-zinc-950 border-2 border-[#0EA5E9]/80 shadow-xl shadow-[#0EA5E9]/25 flex items-center justify-center">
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
          className="absolute -right-3.5 top-1.5 w-2.5 h-9 rounded-full bg-gradient-to-b from-[#0284C7] to-[#38BDF8] border border-[#38BDF8]"
        />

        {/* Chest WeScore Logo Screen */}
        <div className="w-11 h-11 rounded-xl overflow-hidden border border-[#38BDF8]/80 shadow-md shadow-[#0EA5E9]/40 bg-black">
          <img
            src="/assets/aistudio/IMG-20261130-WA1460_cdd03570.jpg"
            alt="Logo WeScore sur le robot"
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
            className="bg-[#141414] border border-[#38BDF8]/50 w-full max-w-md rounded-3xl p-5 shadow-2xl shadow-[#0EA5E9]/25 relative overflow-hidden max-h-[90dvh] flex flex-col"
          >
            {/* Ambient Glow */}
            <div className="absolute -top-24 -right-24 w-48 h-48 bg-[#0EA5E9]/20 rounded-full blur-3xl pointer-events-none" />

            {/* Top bar */}
            <div className="flex items-center justify-between mb-2 relative z-10">
              <span className="text-[11px] font-bold text-[#38BDF8] tabular-nums">
                Guide WeScore Bot · {stepIndex + 1} / {GUIDE_STEPS.length}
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

            {/* Robot Mascot with WeScore Logo */}
            <div className="mb-2 relative z-10">
              <WeScoreRobotMascot reduceMotion={shouldReduceMotion} />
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
                        ? 'w-6 bg-gradient-to-r from-[#0284C7] to-[#38BDF8]'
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
                  className="flex-1 min-h-[44px] py-2.5 px-4 bg-gradient-to-r from-[#0284C7] to-[#38BDF8] text-white text-xs font-bold rounded-xl shadow-lg shadow-[#0EA5E9]/35 hover:opacity-95 transition-all flex items-center justify-center space-x-1.5 whitespace-nowrap shrink-0"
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
