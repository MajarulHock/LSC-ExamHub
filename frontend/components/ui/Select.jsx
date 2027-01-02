// ============================================================
// LSC ExamHub - Reusable Select Component
// ============================================================

import React from 'react';

export default function Select({
  label,
  id,
  name,
  value,
  onChange,
  options = [],
  placeholder = 'Select an option',
  error,
  helperText,
  required = false,
  disabled = false,
  disablePlaceholder,
  className = '',
  ...props
}) {
  const allowedValues = new Set((options || []).map((opt) => String(opt.value)));
  const isPlaceholderDisabled = disablePlaceholder !== undefined ? disablePlaceholder : Boolean(required);

  const handleSelectChange = (e) => {
    const nextVal = e.target.value;
    if (required && (!nextVal || !allowedValues.has(String(nextVal)))) {
      return;
    }
    if (nextVal !== '' && options.length > 0 && !allowedValues.has(String(nextVal))) {
      return;
    }
    if (onChange) onChange(e);
  };

  return (
    <div className="w-full min-w-0">
      {label && (
        <label htmlFor={id || name} className="block text-sm font-medium text-gray-700 mb-1.5">
          {label} {required && <span className="text-red-500">*</span>}
        </label>
      )}
      <select
        id={id || name}
        name={name}
        value={value}
        onChange={handleSelectChange}
        disabled={disabled}
        required={required}
        aria-invalid={error ? 'true' : 'false'}
        className={`block w-full max-w-full min-w-0 box-border rounded-lg border text-base md:text-sm min-h-[44px] md:min-h-[40px] py-2.5 px-3.5 bg-white transition-colors ${
          error
            ? 'border-red-400 bg-red-50/30 text-red-900 focus:ring-red-500 focus:border-red-500'
            : 'border-gray-300 text-gray-900 focus:ring-emerald-600 focus:border-emerald-600'
        } ${disabled ? 'bg-gray-50 text-gray-500 cursor-not-allowed' : ''} ${className}`}
        {...props}
      >
        {placeholder && (
          <option value="" disabled={isPlaceholderDisabled}>
            {placeholder}
          </option>
        )}
        {options.map((opt) => (
          <option key={opt.value} value={opt.value} disabled={opt.disabled}>
            {opt.label}
          </option>
        ))}
      </select>
      {error ? (
        <p className="mt-1.5 text-xs text-red-600 font-medium">{error}</p>
      ) : helperText ? (
        <p className="mt-1.5 text-xs text-gray-500">{helperText}</p>
      ) : null}
    </div>
  );
}
