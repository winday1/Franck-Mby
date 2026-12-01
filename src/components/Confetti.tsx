import confetti from 'canvas-confetti';

export function triggerConfetti() {
  confetti({
    particleCount: 100,
    spread: 70,
    origin: { y: 0.6 },
    colors: ['#FF2D00', '#FF7A00', '#00C853', '#FFFFFF']
  });
}
