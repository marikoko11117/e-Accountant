import React, { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';

const FOCUSABLE_SELECTOR = [
  'a[href]',
  'button:not([disabled])',
  'textarea:not([disabled])',
  'input:not([disabled]):not([type="hidden"])',
  'select:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
].join(', ');

// Track stacked open modals so Escape closes only top-most and body scroll locks safely
let openModalCount = 0;
let previousBodyOverflow: string | null = null;
const activeModalStack: symbol[] = [];

export interface ModalProps {
  isOpen: boolean;
  onClose: () => void;
  titleId?: string;
  ariaLabel?: string;
  children: React.ReactNode;
  zIndexClass?: 'z-modal' | 'z-popover';
  backdropClassName?: string;
  overlayClassName?: string;
  panelClassName?: string;
  closeOnBackdrop?: boolean;
  closeOnEscape?: boolean;
  /** Pass container style/class hooks to support non-centered positioning like command palette */
  alignClassName?: string;
}

export const Modal: React.FC<ModalProps> = ({
  isOpen,
  onClose,
  titleId,
  ariaLabel,
  children,
  zIndexClass = 'z-modal',
  backdropClassName = 'bg-black/60 backdrop-blur-sm',
  overlayClassName = '',
  panelClassName = 'w-full max-w-lg',
  closeOnBackdrop = true,
  closeOnEscape = true,
  alignClassName = 'items-center justify-center',
}) => {
  const panelRef = useRef<HTMLDivElement | null>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);
  const mouseDownOnBackdropRef = useRef(false);
  const onCloseRef = useRef(onClose);
  const closeOnEscapeRef = useRef(closeOnEscape);
  const modalIdRef = useRef<symbol | null>(null);

  onCloseRef.current = onClose;
  closeOnEscapeRef.current = closeOnEscape;

  // Manage body scroll lock and focus restoration
  useEffect(() => {
    if (!isOpen) return;

    const modalSymbol = Symbol('modal');
    modalIdRef.current = modalSymbol;
    activeModalStack.push(modalSymbol);

    if (openModalCount === 0) {
      previousBodyOverflow = document.body.style.overflow;
      document.body.style.overflow = 'hidden';
    }
    openModalCount += 1;

    previousFocusRef.current = document.activeElement as HTMLElement | null;

    // Move focus inside modal on mount if not already inside
    const focusTimer = window.setTimeout(() => {
      const panel = panelRef.current;
      if (!panel) return;
      if (panel.contains(document.activeElement)) return;

      const focusable = Array.from(panel.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)).filter(
        (el) => el.offsetParent !== null || el.getClientRects().length > 0
      );
      if (focusable.length > 0) {
        focusable[0].focus({ preventScroll: true });
      } else {
        panel.focus({ preventScroll: true });
      }
    }, 0);

    const handleKeyDown = (e: KeyboardEvent) => {
      const topModal = activeModalStack[activeModalStack.length - 1];
      if (topModal !== modalSymbol) return;

      if (e.key === 'Escape') {
        if (closeOnEscapeRef.current) {
          e.preventDefault();
          e.stopPropagation();
          onCloseRef.current();
        }
        return;
      }

      if (e.key === 'Tab') {
        const panel = panelRef.current;
        if (!panel) return;

        const focusable = Array.from(panel.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)).filter(
          (el) => !el.hasAttribute('disabled') && (el.offsetParent !== null || el.getClientRects().length > 0)
        );

        if (focusable.length === 0) {
          e.preventDefault();
          panel.focus();
          return;
        }

        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        const active = document.activeElement as HTMLElement | null;

        if (e.shiftKey) {
          if (!active || active === first || !panel.contains(active)) {
            e.preventDefault();
            last.focus();
          }
        } else {
          if (!active || active === last || !panel.contains(active)) {
            e.preventDefault();
            first.focus();
          }
        }
      }
    };

    document.addEventListener('keydown', handleKeyDown, true);

    return () => {
      window.clearTimeout(focusTimer);
      document.removeEventListener('keydown', handleKeyDown, true);

      const idx = activeModalStack.lastIndexOf(modalSymbol);
      if (idx !== -1) {
        activeModalStack.splice(idx, 1);
      }

      openModalCount = Math.max(0, openModalCount - 1);
      if (openModalCount === 0) {
        document.body.style.overflow = previousBodyOverflow ?? '';
        previousBodyOverflow = null;
      }

      const prev = previousFocusRef.current;
      if (prev && typeof prev.focus === 'function' && document.contains(prev)) {
        window.requestAnimationFrame(() => {
          prev.focus({ preventScroll: true });
        });
      }
    };
  }, [isOpen]);

  if (!isOpen || typeof document === 'undefined') return null;

  // Rendered through a portal on <body>: a `fixed inset-0` overlay is only viewport-sized when none of
  // its ancestors creates a stacking context / containing block (transforms, filters, animations).
  // Inside the page layout the sticky top bar and sidebar could sit above the blur or the blur could
  // stop short of the screen edges. On <body> the overlay always covers the whole screen. Theme classes
  // and CSS variables live on <html>, so styling is unaffected.
  return createPortal(
    <div
      onMouseDown={(e) => {
        mouseDownOnBackdropRef.current = e.target === e.currentTarget;
      }}
      onClick={(e) => {
        if (closeOnBackdrop && mouseDownOnBackdropRef.current && e.target === e.currentTarget) {
          onClose();
        }
        mouseDownOnBackdropRef.current = false;
      }}
      className={`fixed inset-0 ${zIndexClass} flex ${alignClassName} ${backdropClassName} px-3 sm:px-4 pt-[max(0.75rem,env(safe-area-inset-top))] pb-[max(1rem,env(safe-area-inset-bottom))] overflow-y-auto ${overlayClassName}`}
    >
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-label={!titleId ? ariaLabel : undefined}
        tabIndex={-1}
        onClick={(e) => e.stopPropagation()}
        className={`focus:outline-none ${panelClassName}`}
      >
        {children}
      </div>
    </div>,
    document.body
  );
};

export default Modal;
