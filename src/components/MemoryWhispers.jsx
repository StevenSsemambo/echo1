import { useMemo } from 'react';

export default function MemoryWhispers({ milestones, concepts, colors }) {
  const whispers = useMemo(() => {
    const items = [
      ...(milestones || []).map(m => m.text?.substring(0, 40)),
      ...(concepts || []).slice(0, 6),
    ].filter(Boolean).slice(0, 8);

    return items.map((text, i) => ({
      text,
      x: 5 + Math.random() * 80,
      y: 10 + (i / items.length) * 80,
      animDuration: 20 + Math.random() * 30,
      animDelay: Math.random() * -30,
      size: 9 + Math.random() * 3,
    }));
  }, [milestones, concepts]);

  if (!whispers.length) return null;

  return (
    <div style={{
      position: 'absolute', inset: 0, overflow: 'hidden',
      pointerEvents: 'none', zIndex: 0,
    }}>
      {whispers.map((w, i) => (
        <div
          key={i}
          style={{
            position: 'absolute',
            left: `${w.x}%`,
            top: `${w.y}%`,
            fontFamily: "'Cormorant Garamond', serif",
            fontStyle: 'italic',
            fontSize: w.size,
            color: colors.accent,
            opacity: 0,
            whiteSpace: 'nowrap',
            animation: `whisperFloat ${w.animDuration}s ${w.animDelay}s ease-in-out infinite`,
            maxWidth: '150px',
            overflow: 'hidden',
            textOverflow: 'ellipsis',
          }}
        >
          {w.text}
        </div>
      ))}
      <style>{`
        @keyframes whisperFloat {
          0%   { opacity: 0; transform: translateY(0px); }
          20%  { opacity: 0.06; }
          50%  { opacity: 0.1; transform: translateY(-8px); }
          80%  { opacity: 0.06; }
          100% { opacity: 0; transform: translateY(-16px); }
        }
      `}</style>
    </div>
  );
}
