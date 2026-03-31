import { useState, useEffect } from 'react';

const REACTIONS = ['😂', '🔥', '😭', '💀', '🤯'];

export default function Reactions({ onReact, hasReacted, incomingReaction }) {
  const [floating, setFloating] = useState([]);

  // Show incoming reaction from opponent as floating emoji
  useEffect(() => {
    if (incomingReaction) {
      const id = Date.now();
      setFloating((prev) => [...prev, { id, emoji: incomingReaction }]);
      setTimeout(() => {
        setFloating((prev) => prev.filter((f) => f.id !== id));
      }, 1800);
    }
  }, [incomingReaction]);

  return (
    <div style={styles.wrapper}>
      {/* Floating incoming reactions */}
      <div style={styles.floatingArea} aria-hidden>
        {floating.map((f) => (
          <span key={f.id} style={styles.floatingEmoji}>
            {f.emoji}
          </span>
        ))}
      </div>

      {/* Reaction buttons */}
      <div style={styles.buttons}>
        {REACTIONS.map((emoji) => (
          <button
            key={emoji}
            style={{
              ...styles.btn,
              opacity: hasReacted ? 0.35 : 1,
              cursor: hasReacted ? 'not-allowed' : 'pointer',
            }}
            onClick={() => !hasReacted && onReact(emoji)}
            disabled={hasReacted}
            title={hasReacted ? 'One reaction per hint' : 'React'}
          >
            {emoji}
          </button>
        ))}
        {hasReacted && <span style={styles.usedLabel}>Used</span>}
      </div>

      <style>{`
        @keyframes floatUp {
          0%  { opacity: 1; transform: translateY(0) scale(1); }
          80% { opacity: .8; transform: translateY(-60px) scale(1.4); }
          100%{ opacity: 0; transform: translateY(-80px) scale(1.1); }
        }
      `}</style>
    </div>
  );
}

const styles = {
  wrapper: { position: 'relative' },
  floatingArea: {
    position: 'absolute', top: '-80px', left: '50%',
    transform: 'translateX(-50%)',
    pointerEvents: 'none', zIndex: 50,
  },
  floatingEmoji: {
    fontSize: '36px', display: 'block',
    animation: 'floatUp 1.8s ease forwards',
  },
  buttons: {
    display: 'flex', gap: '8px', alignItems: 'center',
    padding: '8px 12px',
    background: 'rgba(255,255,255,0.04)',
    borderRadius: '40px',
    border: '1px solid rgba(255,255,255,0.08)',
  },
  btn: {
    fontSize: '20px', background: 'none',
    border: 'none', padding: '4px 6px',
    borderRadius: '8px',
    transition: 'transform 0.15s ease, opacity 0.2s',
    lineHeight: 1,
  },
  usedLabel: {
    fontSize: '10px', color: 'rgba(255,255,255,0.3)',
    marginLeft: '4px',
  },
};