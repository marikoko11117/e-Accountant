import React, { useState, useEffect, useRef } from 'react';
import { useTheme } from '../../context/ThemeContext';

interface NeomorphicPinPadProps {
  title: string;
  subtitle: string;
  value: string;
  length?: number;
  error?: string | null;
  shake?: boolean;
  disabled?: boolean;
  onDigit: (digit: string) => void;
  onBackspace: () => void;
  leftAction?: {
    label: string;
    onClick: () => void;
    title?: string;
    icon?: React.ReactNode;
  };
  footerNote?: React.ReactNode;
  compact?: boolean;
}

/**
 * Custom pointed-tag backspace icon matching the neomorphic PIN reference design.
 */
const TagBackspaceIcon: React.FC<{ className?: string }> = ({ className = 'w-5 h-5' }) => (
  <svg
    viewBox="0 0 28 20"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={className}
    aria-hidden="true"
  >
    <path
      d="M9.2 2.5C9.7 1.9 10.4 1.5 11.2 1.5H24.5C25.6 1.5 26.5 2.4 26.5 3.5V16.5C26.5 17.6 25.6 18.5 24.5 18.5H11.2C10.4 18.5 9.7 18.1 9.2 17.5L2.4 10.7C2.0 10.3 2.0 9.7 2.4 9.3L9.2 2.5Z"
      stroke="currentColor"
      strokeWidth="1.65"
      strokeLinejoin="round"
    />
    <path
      d="M15 7.2L20.6 12.8M20.6 7.2L15 12.8"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
    />
  </svg>
);

export const NeomorphicPinPad: React.FC<NeomorphicPinPadProps> = ({
  title,
  subtitle,
  value,
  length = 4,
  error = null,
  shake = false,
  disabled = false,
  onDigit,
  onBackspace,
  leftAction,
  footerNote,
  compact = false,
}) => {
  const { appearance } = useTheme();
  const [pressedDigit, setPressedDigit] = useState<string | null>(null);
  const pressTimerRef = useRef<number | null>(null);

  const isAmberTheme = appearance.preset === 'neomorph-amber';

  useEffect(() => {
    return () => {
      if (pressTimerRef.current) {
        window.clearTimeout(pressTimerRef.current);
      }
    };
  }, []);

  const triggerDigitPress = (digit: string) => {
    if (disabled) return;
    setPressedDigit(digit);
    if (pressTimerRef.current) {
      window.clearTimeout(pressTimerRef.current);
    }
    pressTimerRef.current = window.setTimeout(() => {
      setPressedDigit(null);
    }, 190);
    onDigit(digit);
  };

  const buttonSize = compact ? 'w-12 h-12 text-lg' : 'w-14 h-14 sm:w-16 sm:h-16 text-xl';
  const gridWidth = compact ? 'max-w-[208px] gap-3' : 'max-w-[244px] gap-4';

  return (
    <div
      className={`w-full text-center select-none ${
        shake ? 'animate-[shake_0.35s_ease-in-out]' : ''
      }`}
    >
      {/* Header */}
      <div className="space-y-1">
        <h2
          className={`${compact ? 'text-lg' : 'text-xl sm:text-2xl'} font-display font-bold tracking-tight ${
            isAmberTheme ? 'text-white' : 'text-slate-900 dark:text-[#f7f5ff]'
          }`}
        >
          {title}
        </h2>
        <p
          className={`text-xs font-medium ${
            error
              ? isAmberTheme
                ? 'text-[#170933] font-bold'
                : 'text-rose-600 dark:text-rose-400 font-semibold'
              : isAmberTheme
              ? 'text-white/90'
              : 'text-slate-500 dark:text-[#a99bc9]'
          }`}
        >
          {error || subtitle}
        </p>
      </div>

      {/* Dot Indicator Strip */}
      <div
        className={`flex items-center justify-center ${compact ? 'gap-2.5 my-4' : 'gap-3 my-6'}`}
        aria-label={`PIN progress: ${value.length} of ${length} digits entered`}
      >
        {Array.from({ length }).map((_, slot) => {
          const filled = value.length > slot;
          return (
            <span
              key={slot}
              className={`w-2.5 h-2.5 rounded-full transition-all duration-150 ${
                filled
                  ? error
                    ? 'bg-rose-500 scale-110'
                    : isAmberTheme
                    ? 'bg-white scale-110 shadow-[0_0_10px_rgba(255,255,255,0.65)]'
                    : 'bg-brand-500 scale-110 shadow-[0_0_10px_rgba(var(--brand-primary-rgb,247,147,30),0.55)]'
                  : isAmberTheme
                  ? 'bg-amber-900/35'
                  : 'border border-slate-300 dark:border-[#4c387a] bg-slate-200/70 dark:bg-[#13062b]'
              }`}
            />
          );
        })}
      </div>

      {/* 3x4 Circular Neomorphic Keypad */}
      <div className={`grid grid-cols-3 mx-auto place-items-center ${gridWidth}`}>
        {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((digit) => {
          const isActive = pressedDigit === digit;
          return (
            <button
              key={digit}
              type="button"
              disabled={disabled}
              onClick={() => triggerDigitPress(digit)}
              className={`neo-keypad-btn ${buttonSize} font-display font-semibold tabular-nums disabled:opacity-50 ${
                isActive ? 'neo-keypad-btn-active' : ''
              }`}
            >
              {digit}
            </button>
          );
        })}

        {/* Bottom-left slot: optional action or spacer */}
        {leftAction ? (
          <button
            type="button"
            disabled={disabled}
            onClick={leftAction.onClick}
            title={leftAction.title || leftAction.label}
            className={`${buttonSize} rounded-full flex flex-col items-center justify-center text-[11px] font-semibold transition-colors ${
              isAmberTheme
                ? 'text-white/90 hover:bg-white/15'
                : 'text-slate-500 dark:text-[#a99bc9] hover:text-brand-600 dark:hover:text-brand-400'
            }`}
          >
            {leftAction.icon}
            <span>{leftAction.label}</span>
          </button>
        ) : (
          <div aria-hidden="true" className={buttonSize} />
        )}

        {/* Bottom-center slot: 0 */}
        <button
          type="button"
          disabled={disabled}
          onClick={() => triggerDigitPress('0')}
          className={`neo-keypad-btn ${buttonSize} font-display font-semibold tabular-nums disabled:opacity-50 ${
            pressedDigit === '0' ? 'neo-keypad-btn-active' : ''
          }`}
        >
          0
        </button>

        {/* Bottom-right slot: Capsule Tag Backspace */}
        <button
          type="button"
          disabled={disabled || value.length === 0}
          onClick={onBackspace}
          aria-label="Backspace"
          className={`${compact ? 'w-12 h-10' : 'w-14 h-11'} rounded-xl flex items-center justify-center transition-all active:scale-95 disabled:opacity-45 ${
            isAmberTheme
              ? 'bg-amber-900/20 text-[#170933] hover:bg-amber-900/30'
              : 'neo-btn text-slate-600 dark:text-[#b7aad8]'
          }`}
        >
          <TagBackspaceIcon className="w-6 h-4" />
        </button>
      </div>

      {footerNote && <div className="mt-5">{footerNote}</div>}
    </div>
  );
};
