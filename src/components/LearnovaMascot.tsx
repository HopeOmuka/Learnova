import React from 'react';

export function LearnovaMascot({ size = 180, mood = 'wave' as 'wave' | 'think' }) {
  return (
    <svg width={size} height={size} viewBox="0 0 220 220" role="img" aria-label="Learnova mascot" className={'mascot mascot-' + mood}>
      <defs>
        <linearGradient id="mBody" x1="0" x2="1"><stop offset="0%" stopColor="#05BFDB"/><stop offset="100%" stopColor="#0A4D68"/></linearGradient>
        <linearGradient id="mGlow" x1="0" x2="1"><stop offset="0%" stopColor="#FFB4A2"/><stop offset="100%" stopColor="#FF6B4A"/></linearGradient>
      </defs>
      <ellipse cx="110" cy="190" rx="58" ry="12" fill="#0A4D68" opacity=".12" />
      <circle cx="110" cy="96" r="62" fill="url(#mBody)" />
      <circle cx="110" cy="96" r="62" fill="none" stroke="#B8F2FF" strokeOpacity=".45" />
      <path d="M72 92c10-18 28-28 48-24 14 3 26 13 32 26" fill="none" stroke="#D8FBFF" strokeWidth="3" strokeLinecap="round"/>
      <circle cx="92" cy="96" r="7" fill="#F7FAFC"/><circle cx="128" cy="96" r="7" fill="#F7FAFC"/>
      <circle cx="94" cy="98" r="3.5" fill="#1A202C"/><circle cx="130" cy="98" r="3.5" fill="#1A202C"/>
      <path d="M96 122c10 8 22 8 32 0" fill="none" stroke="#F7FAFC" strokeWidth="3" strokeLinecap="round"/>
      <rect x="73" y="148" width="74" height="44" rx="22" fill="#F7FAFC" stroke="#D7EEF3"/>
      <path d="M92 158h36M92 168h24" stroke="#8AA7B3" strokeWidth="3" strokeLinecap="round"/>
      <circle cx="152" cy="168" r="10" fill="url(#mGlow)" className="mascot-badge"/>
      <path d="M148 168l3 3 6-7" fill="none" stroke="#fff" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"/>
      {mood === 'wave' ? (
        <g className="mascot-arm"><path d="M52 132c-10 2-18 10-20 20" fill="none" stroke="#0A4D68" strokeWidth="10" strokeLinecap="round"/><circle cx="30" cy="156" r="8" fill="#05BFDB"/></g>
      ) : (
        <g className="mascot-arm-think"><path d="M58 142c-8 8-10 18-6 28" fill="none" stroke="#0A4D68" strokeWidth="10" strokeLinecap="round"/><circle cx="56" cy="172" r="8" fill="#05BFDB"/></g>
      )}
      <g className="mascot-sparkles">
        <path d="M170 52l3 7 7 3-7 3-3 7-3-7-7-3 7-3z" fill="#FFB4A2"/>
        <path d="M42 54l2 5 5 2-5 2-2 5-2-5-5-2 5-2z" fill="#7FDCEC"/>
      </g>
    </svg>
  );
}
