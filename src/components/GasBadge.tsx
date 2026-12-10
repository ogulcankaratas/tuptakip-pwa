import React from 'react';
import { GAS_SPECS, GasType } from '../types/cylinder';

interface GasBadgeProps {
  gasType: GasType;
  size?: 'sm' | 'md' | 'lg';
}

export const GasBadge: React.FC<GasBadgeProps> = ({ gasType, size = 'md' }) => {
  const spec = GAS_SPECS[gasType];
  const dims =
    size === 'sm'
      ? 'w-8 h-8 text-[11px] rounded-lg'
      : size === 'lg'
      ? 'w-14 h-14 text-base rounded-2xl'
      : 'w-11 h-11 text-xs rounded-xl';

  if (spec.striped) {
    return (
      <div
        className={`${dims} shrink-0 grid place-items-center font-mono font-extrabold border border-slate-300 shadow-inner text-white`}
        style={{
          background:
            'repeating-linear-gradient(-45deg, #f8fafc 0px, #f8fafc 7px, #0f172a 7px, #0f172a 14px)',
          textShadow: '0 1px 4px rgba(0,0,0,0.9)'
        }}
        title={spec.shoulderLabel}
      >
        {spec.formula}
      </div>
    );
  }

  return (
    <div
      className={`${dims} shrink-0 grid place-items-center font-mono font-extrabold border border-slate-300/90 shadow-inner`}
      style={{
        backgroundColor: spec.shoulderColor,
        color: spec.shoulderText
      }}
      title={spec.shoulderLabel}
    >
      {spec.formula}
    </div>
  );
};
