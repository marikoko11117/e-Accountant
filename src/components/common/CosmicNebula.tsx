import React from 'react';
import { useTheme } from '../../context/ThemeContext';

export const CosmicNebula: React.FC = () => {
  const { appearance, isDark, effectsActive } = useTheme();
  const isAmber = appearance.preset === 'neomorph-amber';

  return (
    <div className="fixed inset-0 pointer-events-none -z-10 overflow-hidden">
      {/* Matte neomorphic base canvas */}
      <div
        className="absolute inset-0 transition-colors duration-300"
        style={{
          backgroundColor: 'var(--neo-bg, #f4f6fa)',
        }}
      />

      {/* Decorative architectural geometric facets (omitted when background effects are disabled or reduced motion is active) */}
      {effectsActive && (
        <svg
          viewBox="0 0 1440 900"
          preserveAspectRatio="xMidYMid slice"
          className="absolute inset-0 w-full h-full"
          aria-hidden="true"
        >
          <defs>
            <filter id="neoFacetShadow" x="-15%" y="-15%" width="130%" height="130%">
              <feDropShadow
                dx="14"
                dy="18"
                stdDeviation="24"
                floodColor={isDark ? '#060110' : isAmber ? '#9c4c00' : '#b7c2d6'}
                floodOpacity={isDark ? '0.45' : isAmber ? '0.18' : '0.22'}
              />
            </filter>
          </defs>

          <polygon
            points="-40,180 420,-40 240,420"
            fill={isDark ? '#1e0d42' : isAmber ? '#f99a28' : '#ffffff'}
            fillOpacity={isDark ? '0.55' : isAmber ? '0.28' : '0.68'}
            filter="url(#neoFacetShadow)"
          />
          <polygon
            points="1520,120 980,460 1500,820"
            fill={isDark ? '#23104c' : isAmber ? '#ffaa3b' : '#ffffff'}
            fillOpacity={isDark ? '0.42' : isAmber ? '0.22' : '0.62'}
            filter="url(#neoFacetShadow)"
          />
          <polygon
            points="260,940 760,560 980,940"
            fill={isDark ? '#1b0b3b' : isAmber ? '#e8800c' : '#fcfdff'}
            fillOpacity={isDark ? '0.48' : isAmber ? '0.24' : '0.58'}
            filter="url(#neoFacetShadow)"
          />
        </svg>
      )}
    </div>
  );
};
