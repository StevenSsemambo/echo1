import { useEffect, useRef } from 'react';

export default function BreathingOrb({ colors, isThinking, size = 120 }) {
  const canvasRef = useRef(null);
  const animRef = useRef(null);
  const stateRef = useRef({
    breathPhase: 0,
    particles: [],
    blobPoints: [],
    tick: 0,
  });

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const dpr = window.devicePixelRatio || 1;
    canvas.width = size * dpr;
    canvas.height = size * dpr;
    ctx.scale(dpr, dpr);

    const s = stateRef.current;
    const cx = size / 2, cy = size / 2;
    const numBlob = 8;

    // Init blob points
    s.blobPoints = Array.from({ length: numBlob }, (_, i) => ({
      angle: (i / numBlob) * Math.PI * 2,
      radiusOffset: (Math.random() - 0.5) * 10,
      speed: 0.005 + Math.random() * 0.005,
      phase: Math.random() * Math.PI * 2,
    }));

    // Init particles
    s.particles = Array.from({ length: 12 }, (_, i) => ({
      angle: (i / 12) * Math.PI * 2,
      radius: size * 0.45 + Math.random() * 10,
      size: 1.5 + Math.random() * 2,
      speed: 0.003 + Math.random() * 0.004,
      opacity: 0.3 + Math.random() * 0.5,
    }));

    function draw(timestamp) {
      s.tick = timestamp / 1000;
      ctx.clearRect(0, 0, size, size);

      // Breath scale
      const breathSpeed = isThinking ? 3 : 0.4;
      s.breathPhase = (s.tick * breathSpeed) % (Math.PI * 2);
      const breathScale = 1 + Math.sin(s.breathPhase) * (isThinking ? 0.06 : 0.04);

      // Blob outline
      const baseRadius = (size * 0.32) * breathScale;
      ctx.beginPath();
      for (let i = 0; i <= numBlob * 3; i++) {
        const idx = i % numBlob;
        const pt = s.blobPoints[idx];
        pt.phase += pt.speed;
        const r = baseRadius + pt.radiusOffset * Math.sin(pt.phase);
        const angle = (idx / numBlob) * Math.PI * 2;
        const x = cx + Math.cos(angle) * r;
        const y = cy + Math.sin(angle) * r;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.closePath();

      // Gradient fill
      const grad = ctx.createRadialGradient(cx, cy, 0, cx, cy, baseRadius);
      grad.addColorStop(0, colors.orb[0] + 'ff');
      grad.addColorStop(0.6, colors.orb[1] + 'cc');
      grad.addColorStop(1, colors.orb[1] + '44');
      ctx.fillStyle = grad;
      ctx.fill();

      // Glow
      ctx.shadowBlur = isThinking ? 30 : 20;
      ctx.shadowColor = colors.glow;
      ctx.fill();
      ctx.shadowBlur = 0;

      // Particles
      s.particles.forEach(p => {
        p.angle += p.speed * (isThinking ? 2 : 1);
        const px = cx + Math.cos(p.angle) * p.radius * breathScale;
        const py = cy + Math.sin(p.angle) * p.radius * breathScale;
        ctx.beginPath();
        ctx.arc(px, py, p.size, 0, Math.PI * 2);
        ctx.fillStyle = colors.accent + Math.floor(p.opacity * 255).toString(16).padStart(2, '0');
        ctx.fill();
      });

      // Inner light pulse
      const pulseOpacity = 0.1 + Math.sin(s.breathPhase * 2) * 0.05;
      const innerGrad = ctx.createRadialGradient(cx, cy, 0, cx, cy, baseRadius * 0.5);
      innerGrad.addColorStop(0, colors.accent + Math.floor(pulseOpacity * 255).toString(16).padStart(2,'0'));
      innerGrad.addColorStop(1, 'transparent');
      ctx.fillStyle = innerGrad;
      ctx.beginPath();
      ctx.arc(cx, cy, baseRadius * 0.5, 0, Math.PI * 2);
      ctx.fill();

      animRef.current = requestAnimationFrame(draw);
    }

    animRef.current = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(animRef.current);
  }, [colors, isThinking, size]);

  return (
    <canvas
      ref={canvasRef}
      style={{ width: size, height: size, display: 'block' }}
    />
  );
}
