import React, { useState, useEffect } from 'react';
import { ShieldCheck, Unlock } from 'lucide-react';
import { NeomorphicPinPad } from '../common/NeomorphicPinPad';
import { CosmicNebula } from '../common/CosmicNebula';

const MOBILE_PIN_KEY = 'e_accountant_mobile_pin';
const MOBILE_PIN_LOCKED_SESSION_KEY = 'e_accountant_mobile_pin_unlocked';
export const MOBILE_PIN_EVENT = 'e-accountant:mobile-pin-updated';

export function getSavedMobilePin(): string | null {
  try {
    const val = localStorage.getItem(MOBILE_PIN_KEY);
    return val && /^\d{4}$/.test(val) ? val : null;
  } catch {
    return null;
  }
}

export function setSavedMobilePin(pin: string | null): void {
  try {
    if (pin && /^\d{4}$/.test(pin)) {
      localStorage.setItem(MOBILE_PIN_KEY, pin);
    } else {
      localStorage.removeItem(MOBILE_PIN_KEY);
      sessionStorage.removeItem(MOBILE_PIN_LOCKED_SESSION_KEY);
    }
    window.dispatchEvent(new CustomEvent(MOBILE_PIN_EVENT));
  } catch {
    // ignore storage errors
  }
}

export function lockMobileSessionNow(): void {
  try {
    sessionStorage.removeItem(MOBILE_PIN_LOCKED_SESSION_KEY);
    window.dispatchEvent(new CustomEvent(MOBILE_PIN_EVENT, { detail: { forceLock: true } }));
  } catch {
    // ignore
  }
}

export const MobilePinLockOverlay: React.FC = () => {
  const [savedPin, setSavedPin] = useState<string | null>(() => getSavedMobilePin());
  const [unlocked, setUnlocked] = useState<boolean>(() => {
    try {
      return sessionStorage.getItem(MOBILE_PIN_LOCKED_SESSION_KEY) === '1';
    } catch {
      return false;
    }
  });
  const [entered, setEntered] = useState('');
  const [errorShake, setErrorShake] = useState(false);

  useEffect(() => {
    const sync = (ev?: Event) => {
      const custom = ev as CustomEvent<{ forceLock?: boolean }> | undefined;
      const pin = getSavedMobilePin();
      setSavedPin(pin);
      if (custom?.detail?.forceLock) {
        setUnlocked(false);
        setEntered('');
      }
    };

    const onMsg = (event: MessageEvent) => {
      if (event.origin !== window.location.origin) return;
      const data = event.data as { type?: string; pin?: string | null } | null;
      if (data?.type === 'E_ACCOUNTANT_LOCK_MOBILE_PIN') {
        if (data.pin && /^\d{4}$/.test(data.pin)) {
          setSavedMobilePin(data.pin);
          setSavedPin(data.pin);
        }
        try {
          sessionStorage.removeItem(MOBILE_PIN_LOCKED_SESSION_KEY);
        } catch {
          // ignore
        }
        setUnlocked(false);
        setEntered('');
      } else if (data?.type === 'E_ACCOUNTANT_CLEAR_MOBILE_PIN') {
        setSavedMobilePin(null);
        setSavedPin(null);
        setUnlocked(true);
        setEntered('');
      }
    };

    window.addEventListener(MOBILE_PIN_EVENT, sync);
    window.addEventListener('message', onMsg);
    return () => {
      window.removeEventListener(MOBILE_PIN_EVENT, sync);
      window.removeEventListener('message', onMsg);
    };
  }, []);

  if (!savedPin || unlocked) {
    return null;
  }

  const handleDigit = (digit: string) => {
    if (entered.length >= 4) return;
    const next = `${entered}${digit}`;
    setEntered(next);
    setErrorShake(false);

    if (next.length === 4) {
      if (next === savedPin) {
        try {
          sessionStorage.setItem(MOBILE_PIN_LOCKED_SESSION_KEY, '1');
        } catch {
          // ignore
        }
        setUnlocked(true);
        setEntered('');
      } else {
        setErrorShake(true);
        setTimeout(() => {
          setEntered('');
          setErrorShake(false);
        }, 420);
      }
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Mobile Screen Lock"
      className="fixed inset-0 z-lock bg-[var(--neo-bg)] flex flex-col items-center justify-center p-5 text-[var(--neo-text-primary)]"
    >
      <CosmicNebula />

      <div className="w-full max-w-[340px] neo-card rounded-[2.25rem] px-6 py-10">
        <NeomorphicPinPad
          title="Enter PIN"
          subtitle="Enter your 4-digit passcode to open books"
          value={entered}
          error={errorShake ? 'Incorrect PIN — try again' : null}
          shake={errorShake}
          onDigit={handleDigit}
          onBackspace={() => setEntered((prev) => prev.slice(0, -1))}
          leftAction={{
            label: 'Reset',
            title: 'Disable mobile PIN lock',
            icon: <Unlock className="w-3.5 h-3.5 mb-0.5" />,
            onClick: () => {
              setSavedMobilePin(null);
              setUnlocked(true);
            },
          }}
          footerNote={
            <p className="inline-flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-[#a99bc9]">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
              <span>On-device mobile security lock</span>
            </p>
          }
        />
      </div>
    </div>
  );
};
