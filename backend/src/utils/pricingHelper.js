// ============================================================
// LSC ExamHub - Shared Course & Subscription Pricing Helper
// Handles validation, parsing, and runtime schema syncing for:
// - Active selling price (`price`)
// - Strikethrough / MRP price (`originalPrice`)
// - Optional custom labeled price (`customPriceLabel`, `customPriceAmount`, `showCustomPrice`)
// ============================================================

const prisma = require('../config/database');

let pricingSchemaReadyPromise = null;

/**
 * Safely ensure strikethrough & custom pricing columns exist on MySQL DB
 * so upgraded deployments never fail even before manual db push.
 */
async function ensurePricingSchema() {
  if (pricingSchemaReadyPromise) return pricingSchemaReadyPromise;

  pricingSchemaReadyPromise = (async () => {
    const tables = ['courses', 'subscription_plans'];
    for (const table of tables) {
      const existingCols = await prisma.$queryRawUnsafe(
        `SELECT COLUMN_NAME
         FROM INFORMATION_SCHEMA.COLUMNS
         WHERE TABLE_SCHEMA = DATABASE()
           AND TABLE_NAME = ?
           AND COLUMN_NAME IN ('originalPrice', 'customPriceLabel', 'customPriceAmount', 'showCustomPrice', 'features')`,
        table
      );

      const present = new Set((existingCols || []).map((row) => row.COLUMN_NAME));

      if (!present.has('originalPrice')) {
        await prisma.$executeRawUnsafe(
          `ALTER TABLE \`${table}\` ADD COLUMN \`originalPrice\` DECIMAL(10, 2) NULL`
        );
      }
      if (!present.has('customPriceLabel')) {
        await prisma.$executeRawUnsafe(
          `ALTER TABLE \`${table}\` ADD COLUMN \`customPriceLabel\` VARCHAR(191) NULL`
        );
      }
      if (!present.has('customPriceAmount')) {
        await prisma.$executeRawUnsafe(
          `ALTER TABLE \`${table}\` ADD COLUMN \`customPriceAmount\` DECIMAL(10, 2) NULL`
        );
      }
      if (!present.has('showCustomPrice')) {
        await prisma.$executeRawUnsafe(
          `ALTER TABLE \`${table}\` ADD COLUMN \`showCustomPrice\` TINYINT(1) NOT NULL DEFAULT 0`
        );
      }
      if (table === 'courses' && !present.has('features')) {
        await prisma.$executeRawUnsafe(
          `ALTER TABLE \`courses\` ADD COLUMN \`features\` TEXT NULL`
        );
      }
    }
  })().catch((err) => {
    pricingSchemaReadyPromise = null;
    console.warn('Pricing schema check warning:', err.message);
  });

  return pricingSchemaReadyPromise;
}

function parseBoolFlag(val, defaultVal = false) {
  if (val === undefined || val === null || val === '') return defaultVal;
  if (typeof val === 'boolean') return val;
  if (typeof val === 'number') return val !== 0;
  const s = String(val).trim().toLowerCase();
  if (['true', '1', 'yes', 'y', 'on'].includes(s)) return true;
  if (['false', '0', 'no', 'n', 'off'].includes(s)) return false;
  return defaultVal;
}

function parseOptionalNonNegativeDecimal(rawValue, fieldName) {
  if (rawValue === undefined) return { provided: false, value: undefined };
  if (rawValue === null || String(rawValue).trim() === '') {
    return { provided: true, value: null };
  }
  const parsed = Number(rawValue);
  if (!Number.isFinite(parsed) || parsed < 0) {
    return {
      provided: true,
      error: `${fieldName} must be a valid non-negative number.`,
    };
  }
  return { provided: true, value: Math.round(parsed * 100) / 100 };
}

/**
 * Parse and validate strikethrough + optional custom labeled price fields.
 * Supports partial updates cleanly by checking effective merged state against `existing`.
 */
function parseExtendedPricing(body = {}, existing = null) {
  const result = {};

  if (body.originalPrice !== undefined) {
    const orig = parseOptionalNonNegativeDecimal(body.originalPrice, 'Strikethrough price');
    if (orig.error) return { error: orig.error };
    result.originalPrice = orig.value;
  }

  if (body.customPriceLabel !== undefined) {
    const rawLabel = body.customPriceLabel === null ? '' : String(body.customPriceLabel).trim();
    if (rawLabel.length > 80) {
      return { error: 'Additional price label must be 80 characters or fewer.' };
    }
    result.customPriceLabel = rawLabel || null;
  }

  if (body.customPriceAmount !== undefined) {
    const customAmt = parseOptionalNonNegativeDecimal(body.customPriceAmount, 'Additional price amount');
    if (customAmt.error) return { error: customAmt.error };
    result.customPriceAmount = customAmt.value;
  }

  if (body.showCustomPrice !== undefined) {
    result.showCustomPrice = parseBoolFlag(body.showCustomPrice, false);
  }

  const effectiveShow =
    result.showCustomPrice !== undefined
      ? result.showCustomPrice
      : Boolean(existing?.showCustomPrice);

  const effectiveLabel =
    result.customPriceLabel !== undefined
      ? result.customPriceLabel
      : (existing?.customPriceLabel ?? null);

  const effectiveAmount =
    result.customPriceAmount !== undefined
      ? result.customPriceAmount
      : (existing?.customPriceAmount !== undefined && existing?.customPriceAmount !== null
          ? Number(existing.customPriceAmount)
          : null);

  if (effectiveShow) {
    if (!effectiveLabel) {
      return {
        error: 'Please enter a label for the additional price before enabling its display.',
      };
    }
    if (effectiveAmount === null || effectiveAmount === undefined) {
      return {
        error: 'Please enter a valid non-negative amount for the additional price before enabling its display.',
      };
    }
  }

  return { data: result };
}

module.exports = {
  ensurePricingSchema,
  parseBoolFlag,
  parseOptionalNonNegativeDecimal,
  parseExtendedPricing,
};
