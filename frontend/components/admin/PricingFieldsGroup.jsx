// ============================================================
// LSC ExamHub - Reusable Admin Price Section Editor
// Supports Selling Fee, Optional Strikethrough Price (<del>),
// and Optional Custom-Labeled Extra Price with Visibility Switch.
// ============================================================

'use client';

import React, { useId } from 'react';
import PriceDisplay from '../ui/PriceDisplay';
import { Tag } from 'lucide-react';

export default function PricingFieldsGroup({
  values,
  onChange,
  priceLabel = 'Selling Price (₹ INR)',
  priceRequired = false,
  suffix = '',
}) {
  const baseId = useId();
  const priceId = `${baseId}-price`;
  const origId = `${baseId}-original-price`;
  const switchId = `${baseId}-show-custom`;
  const labelId = `${baseId}-custom-label`;
  const amountId = `${baseId}-custom-amount`;

  const handleField = (key, val) => {
    onChange({ ...values, [key]: val });
  };

  const showCustom = Boolean(values.showCustomPrice);

  return (
    <fieldset className="p-3.5 rounded-xl bg-gray-50/90 border border-gray-200 space-y-3 text-xs">
      <legend className="px-1.5 text-[11px] font-bold text-gray-800 uppercase tracking-wider inline-flex items-center gap-1.5">
        <Tag className="w-3.5 h-3.5 text-emerald-700" />
        <span>Pricing &amp; Custom Price Display Settings</span>
      </legend>

      {/* Main Price + Strikethrough MRP */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div>
          <label htmlFor={priceId} className="block font-bold text-gray-700 mb-1">
            {priceLabel} {priceRequired && <span className="text-red-500">*</span>}
          </label>
          <input
            id={priceId}
            type="number"
            min="0"
            step="0.01"
            inputMode="decimal"
            required={priceRequired}
            placeholder="e.g. 1999"
            value={values.price ?? ''}
            onChange={(e) => handleField('price', e.target.value)}
            className="w-full p-2.5 rounded-lg border border-gray-300 bg-white text-xs font-bold focus:outline-none focus:ring-1 focus:ring-emerald-600 focus:border-emerald-600"
          />
          <p className="text-[10px] text-gray-500 mt-1">Active selling amount charged to students.</p>
        </div>

        <div>
          <label htmlFor={origId} className="block font-bold text-gray-700 mb-1">
            Strikethrough / MRP Price (₹ INR, Optional)
          </label>
          <input
            id={origId}
            type="number"
            min="0"
            step="0.01"
            inputMode="decimal"
            placeholder="e.g. 2999 (leave blank if none)"
            value={values.originalPrice ?? ''}
            onChange={(e) => handleField('originalPrice', e.target.value)}
            className="w-full p-2.5 rounded-lg border border-gray-300 bg-white text-xs font-medium focus:outline-none focus:ring-1 focus:ring-emerald-600 focus:border-emerald-600"
          />
          <p className="text-[10px] text-gray-500 mt-1">
            Displays crossed-out (<del>₹2,999</del>) beside the selling price.
          </p>
        </div>
      </div>

      {/* Optional Custom-Labeled Second Price + Visibility Switch */}
      <div className="p-3 rounded-xl bg-white border border-gray-200 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <label htmlFor={switchId} className="font-bold text-gray-900 cursor-pointer block">
              Show Another Custom Labeled Price (Optional)
            </label>
            <p className="text-[10px] text-gray-500">
              Define your own price label &amp; amount and toggle this switch whenever you want it displayed.
            </p>
          </div>

          <label className="inline-flex items-center gap-2 cursor-pointer select-none">
            <input
              id={switchId}
              type="checkbox"
              role="switch"
              aria-checked={showCustom}
              checked={showCustom}
              onChange={(e) => handleField('showCustomPrice', e.target.checked)}
              style={{ accentColor: 'var(--color-primary, #047857)' }}
              className="w-4 h-4 rounded border-gray-300 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700"
              {...{ switch: '' }}
            />
            <span
              className={`text-[11px] font-bold px-2 py-0.5 rounded-full border ${
                showCustom
                  ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                  : 'bg-gray-100 text-gray-600 border-gray-200'
              }`}
            >
              {showCustom ? 'Shown' : 'Hidden'}
            </span>
          </label>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label htmlFor={labelId} className="block font-semibold text-gray-700 mb-1">
              Custom Price Label {showCustom && <span className="text-red-500">*</span>}
            </label>
            <input
              id={labelId}
              type="text"
              maxLength={80}
              required={showCustom}
              placeholder="e.g. Exam Kit Fee, Offline Fee, Registration Fee"
              value={values.customPriceLabel ?? ''}
              onChange={(e) => handleField('customPriceLabel', e.target.value)}
              className="w-full p-2 rounded-lg border border-gray-300 bg-white text-xs focus:outline-none focus:ring-1 focus:ring-emerald-600 focus:border-emerald-600"
            />
          </div>

          <div>
            <label htmlFor={amountId} className="block font-semibold text-gray-700 mb-1">
              Custom Price Amount (₹ INR) {showCustom && <span className="text-red-500">*</span>}
            </label>
            <input
              id={amountId}
              type="number"
              min="0"
              step="0.01"
              inputMode="decimal"
              required={showCustom}
              placeholder="e.g. 499"
              value={values.customPriceAmount ?? ''}
              onChange={(e) => handleField('customPriceAmount', e.target.value)}
              className="w-full p-2 rounded-lg border border-gray-300 bg-white text-xs font-semibold focus:outline-none focus:ring-1 focus:ring-emerald-600 focus:border-emerald-600"
            />
          </div>
        </div>
      </div>

      {/* Live Preview */}
      <div className="p-2.5 rounded-lg bg-white border border-dashed border-emerald-200 flex flex-wrap items-center justify-between gap-2">
        <span className="text-[10px] font-bold text-emerald-800 uppercase tracking-wider">
          Live Price Section Preview
        </span>
        <PriceDisplay
          price={values.price}
          originalPrice={values.originalPrice}
          customPriceLabel={values.customPriceLabel}
          customPriceAmount={values.customPriceAmount}
          showCustomPrice={showCustom}
          suffix={suffix}
          size="md"
          align="right"
        />
      </div>
    </fieldset>
  );
}
