import React from 'react';
import { triggerHaptic } from '../../utils/haptics';

interface StepperNumericInputProps {
  label: string;
  value: number;
  onChange: (value: number) => void;
  step?: number;
  min?: number;
  max?: number;
  unit?: string;
  quickChips?: number[];
  decimal?: boolean;
  inputId?: string;
}

export const StepperNumericInput: React.FC<StepperNumericInputProps> = ({
  label,
  value,
  onChange,
  step = 100,
  min = 0,
  max = 999999,
  unit = '',
  quickChips,
  decimal = false,
  inputId,
}) => {
  const clamp = (v: number) => {
    const rounded = decimal ? Math.round(v * 10) / 10 : Math.round(v);
    return Math.min(max, Math.max(min, rounded));
  };

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <label htmlFor={inputId} className="text-sm font-semibold text-secondary-classic">
          {label}
        </label>
        {unit && <span className="font-mono-tabular text-xs text-muted-classic">{unit}</span>}
      </div>

      <div className="flex items-stretch gap-2">
        <button
          type="button"
          aria-label={`Restar ${step} ${label}`}
          onClick={() => {
            triggerHaptic(15);
            onChange(clamp(value - step));
          }}
          className="btn-classic btn-secondary w-12 shrink-0 text-xl font-mono-tabular"
        >
          −
        </button>

        <input
          id={inputId}
          type="number"
          inputMode={decimal ? 'decimal' : 'numeric'}
          step={decimal ? '0.1' : '1'}
          value={value}
          onChange={(e) => {
            const parsed = Number(e.target.value);
            onChange(Number.isFinite(parsed) ? clamp(parsed) : min);
          }}
          className="input-classic w-full text-center font-mono-tabular text-xl font-bold"
        />

        <button
          type="button"
          aria-label={`Sumar ${step} ${label}`}
          onClick={() => {
            triggerHaptic(15);
            onChange(clamp(value + step));
          }}
          className="btn-classic btn-secondary w-12 shrink-0 text-xl font-mono-tabular"
        >
          +
        </button>
      </div>

      {quickChips && quickChips.length > 0 && (
        <div className="flex flex-wrap gap-1.5 pt-1">
          {quickChips.map((chip) => {
            const active = Math.abs(value - chip) < 0.05;
            return (
              <button
                key={chip}
                type="button"
                onClick={() => {
                  triggerHaptic(10);
                  onChange(chip);
                }}
                className={`px-3 py-1.5 rounded-md font-mono-tabular text-xs font-semibold border transition cursor-pointer ${
                  active
                    ? 'btn-primary'
                    : 'bg-[var(--bg-subtle)] text-secondary-classic border-[var(--border-default)] hover:bg-[var(--bg-muted)]'
                }`}
              >
                {chip}
                {unit}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};
