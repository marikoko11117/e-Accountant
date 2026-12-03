import React, { useState, useRef } from 'react';

interface SwipeAction {
  label: string;
  tone?: 'primary' | 'danger' | 'neutral';
  icon?: React.ReactNode;
  onClick: () => void;
}

interface SwipeActionCardProps {
  actions: SwipeAction[];
  children: React.ReactNode;
  className?: string;
  disabled?: boolean;
}

/**
 * Tactile swipe-to-reveal mobile card.
 * Swipe left on touchscreens (or tap the quick action button) to expose Edit / Attach / Void actions
 * without cluttering rows or relying on desktop hover.
 */
export const SwipeActionCard: React.FC<SwipeActionCardProps> = ({
  actions,
  children,
  className = '',
  disabled = false,
}) => {
  const [offsetX, setOffsetX] = useState(0);
  const [isOpen, setIsOpen] = useState(false);
  const touchStartX = useRef<number | null>(null);
  const touchStartY = useRef<number | null>(null);
  const swiping = useRef(false);

  const revealWidth = Math.min(220, Math.max(84, actions.length * 74));

  const handleTouchStart = (e: React.TouchEvent) => {
    if (disabled || actions.length === 0) return;
    const touch = e.touches[0];
    touchStartX.current = touch.clientX;
    touchStartY.current = touch.clientY;
    swiping.current = false;
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    if (disabled || touchStartX.current === null || touchStartY.current === null) return;
    const touch = e.touches[0];
    const dx = touch.clientX - touchStartX.current;
    const dy = touch.clientY - touchStartY.current;

    if (!swiping.current) {
      if (Math.abs(dy) > Math.abs(dx) && Math.abs(dy) > 8) {
        touchStartX.current = null;
        return;
      }
      if (Math.abs(dx) > 10) {
        swiping.current = true;
      } else {
        return;
      }
    }

    const baseOffset = isOpen ? -revealWidth : 0;
    const next = Math.max(-revealWidth - 16, Math.min(0, baseOffset + dx));
    setOffsetX(next);
  };

  const handleTouchEnd = () => {
    if (!swiping.current) {
      touchStartX.current = null;
      touchStartY.current = null;
      return;
    }
    const shouldOpen = offsetX < -(revealWidth * 0.42);
    setIsOpen(shouldOpen);
    setOffsetX(shouldOpen ? -revealWidth : 0);
    touchStartX.current = null;
    touchStartY.current = null;
    swiping.current = false;
  };

  const closeSwipe = () => {
    setIsOpen(false);
    setOffsetX(0);
  };

  return (
    <div className={`relative overflow-hidden rounded-2xl ${className}`}>
      {/* Revealed Action Buttons */}
      {actions.length > 0 && !disabled && (
        <div
          style={{ width: `${revealWidth}px` }}
          className="absolute inset-y-0 right-0 flex items-stretch gap-1 p-1.5 bg-[var(--neo-surface-subtle)]"
        >
          {actions.map((act) => {
            const toneClass =
              act.tone === 'danger'
                ? 'bg-rose-600 text-white'
                : act.tone === 'primary'
                ? 'bg-brand-600 text-white'
                : 'neo-btn text-slate-700 dark:text-slate-200';
            return (
              <button
                key={act.label}
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  closeSwipe();
                  act.onClick();
                }}
                className={`flex-1 min-h-[44px] min-w-[44px] flex flex-col items-center justify-center gap-1 rounded-xl px-2 text-[11px] font-bold transition-transform active:scale-95 ${toneClass}`}
              >
                {act.icon}
                <span className="truncate max-w-full">{act.label}</span>
              </button>
            );
          })}
        </div>
      )}

      {/* Foreground Card Content */}
      <div
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
        onClick={() => {
          if (isOpen) {
            closeSwipe();
          }
        }}
        style={{
          transform: `translate3d(${offsetX}px, 0, 0)`,
          transition: swiping.current ? 'none' : 'transform 180ms cubic-bezier(0.16, 1, 0.3, 1)',
        }}
        className="relative z-10 bg-[var(--neo-surface)]"
      >
        {children}
      </div>
    </div>
  );
};
