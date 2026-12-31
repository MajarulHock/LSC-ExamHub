// ============================================================
// LSC ExamHub - Uniform Price Display Component
// Renders current fee, optional <del> strikethrough price, and
// optional admin-labeled extra price when toggled visible.
// ============================================================

'use client';

import React from 'react';
import {
  toNumericPrice,
  formatInrAmount,
  hasStrikethroughPrice,
  hasCustomPrice,
} from '../../lib/pricing';

const SIZE_CLASSES = {
  xs: {
    main: 'text-xs font-extrabold',
    del: 'text-[10px]',
    suffix: 'text-[10px]',
    custom: 'text-[10px]',
  },
  sm: {
    main: 'text-sm font-extrabold',
    del: 'text-xs',
    suffix: 'text-[11px]',
    custom: 'text-[11px]',
  },
  md: {
    main: 'text-base sm:text-lg font-extrabold',
    del: 'text-xs',
    suffix: 'text-xs',
    custom: 'text-[11px]',
  },
  lg: {
    main: 'text-xl sm:text-2xl font-extrabold',
    del: 'text-sm',
    suffix: 'text-xs',
    custom: 'text-xs',
  },
  xl: {
    main: 'text-3xl sm:text-4xl font-extrabold tracking-tight',
    del: 'text-base sm:text-lg',
    suffix: 'text-xs',
    custom: 'text-xs',
  },
};

export default function PriceDisplay({
  item,
  price,
  originalPrice,
  customPriceLabel,
  customPriceAmount,
  showCustomPrice,
  suffix = '',
  freeLabel = 'Free',
  size = 'md',
  align = 'left',
  className = '',
  priceClassName = 'text-gray-900',
  customTone = 'emerald',
}) {
  const data = item || {
    price,
    originalPrice,
    customPriceLabel,
    customPriceAmount,
    showCustomPrice,
  };

  const styles = SIZE_CLASSES[size] || SIZE_CLASSES.md;
  const showStrike = hasStrikethroughPrice(data);
  const showExtra = hasCustomPrice(data);
  const origNum = toNumericPrice(data.originalPrice);
  const extraNum = toNumericPrice(data.customPriceAmount);

  const alignClass =
    align === 'right'
      ? 'items-end text-right'
      : align === 'center'
      ? 'items-center text-center'
      : 'items-start text-left';

  const justifyClass =
    align === 'right'
      ? 'justify-end'
      : align === 'center'
      ? 'justify-center'
      : 'justify-start';

  const extraToneClass =
    customTone === 'dark'
      ? 'bg-white/10 text-emerald-200 border-white/20'
      : 'bg-emerald-50 text-emerald-900 border-emerald-200';

  return (
    <div className={`flex flex-col ${alignClass} gap-1 ${className}`}>
      <div className={`flex flex-wrap items-baseline ${justifyClass} gap-x-2 gap-y-0.5`}>
        {showStrike && (
          <del className={`${styles.del} text-gray-400 line-through font-semibold tabular-nums`}>
            <span className="sr-only">Original price: </span>
            ₹{origNum.toLocaleString('en-IN')}
          </del>
        )}

        <span className={`${styles.main} ${priceClassName} tabular-nums`}>
          {formatInrAmount(data.price, { freeLabel })}
        </span>

        {suffix && (
          <span className={`${styles.suffix} text-gray-500 font-medium`}>{suffix}</span>
        )}
      </div>

      {showExtra && (
        <div
          className={`inline-flex flex-wrap items-center gap-1.5 px-2 py-0.5 rounded-md border ${extraToneClass} ${styles.custom} leading-tight`}
        >
          <span className="font-semibold">{data.customPriceLabel.trim()}:</span>
          <span className="font-extrabold tabular-nums">
            {extraNum === 0 ? freeLabel : `₹${extraNum.toLocaleString('en-IN')}`}
          </span>
        </div>
      )}
    </div>
  );
}
