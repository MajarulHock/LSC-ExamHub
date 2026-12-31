// ============================================================
// LSC ExamHub - Shared Frontend Pricing Utilities
// Uniform formatting, strikethrough & custom labeled price helpers
// ============================================================

export function toNumericPrice(value) {
  if (value === undefined || value === null || String(value).trim() === '') return null;
  const num = Number(value);
  return Number.isFinite(num) && num >= 0 ? num : null;
}

export function formatInrAmount(value, { freeLabel = 'Free' } = {}) {
  const num = toNumericPrice(value);
  if (num === null || num === 0) return freeLabel;
  return `₹${num.toLocaleString('en-IN')}`;
}

export function hasStrikethroughPrice(item) {
  if (!item) return false;
  const orig = toNumericPrice(item.originalPrice);
  const current = toNumericPrice(item.price) ?? 0;
  return orig !== null && orig > 0 && orig !== current;
}

export function hasCustomPrice(item) {
  if (!item) return false;
  const show = item.showCustomPrice === true || item.showCustomPrice === 'true' || item.showCustomPrice === 1;
  const label = typeof item.customPriceLabel === 'string' ? item.customPriceLabel.trim() : '';
  const amount = toNumericPrice(item.customPriceAmount);
  return show && Boolean(label) && amount !== null;
}

/**
 * Formats a concise single-line pricing label for native <option> dropdowns
 * where rich HTML (<del>) cannot be rendered.
 */
export function formatPriceOptionText(item, { freeLabel = 'Free' } = {}) {
  if (!item) return freeLabel;
  const parts = [formatInrAmount(item.price, { freeLabel })];
  if (hasStrikethroughPrice(item)) {
    parts.push(`MRP ₹${toNumericPrice(item.originalPrice).toLocaleString('en-IN')}`);
  }
  if (hasCustomPrice(item)) {
    parts.push(`${item.customPriceLabel.trim()}: ₹${toNumericPrice(item.customPriceAmount).toLocaleString('en-IN')}`);
  }
  if (parts.length === 1) return parts[0];
  return `${parts[0]} (${parts.slice(1).join(' • ')})`;
}

/**
 * Normalizes initial form fields from an existing Course or SubscriptionPlan record.
 */
export function getInitialPricingFields(entity = null, defaultPrice = '0') {
  return {
    price: entity?.price !== undefined && entity?.price !== null ? String(entity.price) : String(defaultPrice),
    originalPrice:
      entity?.originalPrice !== undefined && entity?.originalPrice !== null
        ? String(entity.originalPrice)
        : '',
    customPriceLabel: entity?.customPriceLabel || '',
    customPriceAmount:
      entity?.customPriceAmount !== undefined && entity?.customPriceAmount !== null
        ? String(entity.customPriceAmount)
        : '',
    showCustomPrice: Boolean(entity?.showCustomPrice),
  };
}

/**
 * Validates and prepares pricing payload fields before API POST / PUT submission.
 */
export function buildPricingPayload(fields = {}) {
  const showCustom = Boolean(fields.showCustomPrice);
  const label = typeof fields.customPriceLabel === 'string' ? fields.customPriceLabel.trim() : '';
  const amountStr = fields.customPriceAmount !== undefined && fields.customPriceAmount !== null
    ? String(fields.customPriceAmount).trim()
    : '';

  if (showCustom && (!label || amountStr === '')) {
    return {
      error: 'Please provide both the custom price label and amount when "Show Additional Price" is enabled.',
    };
  }

  return {
    payload: {
      price: fields.price === '' || fields.price === undefined || fields.price === null ? 0 : fields.price,
      originalPrice:
        fields.originalPrice !== undefined && fields.originalPrice !== null && String(fields.originalPrice).trim() !== ''
          ? String(fields.originalPrice).trim()
          : null,
      customPriceLabel: label || null,
      customPriceAmount: amountStr !== '' ? amountStr : null,
      showCustomPrice: showCustom,
    },
  };
}
