// ============================================================
// LSC ExamHub - Authoritative Branch & Global Payment Routing Helper
// Resolves branch-exclusive UPI/account vs Global UPI fallback and
// branch-configured instant bundle discount percentages.
// ============================================================

const DEFAULT_GLOBAL_UPI = 'learnstudycenter@oksbi';
const DEFAULT_GLOBAL_ACCOUNT_NAME = 'Learn Study Center Educational Trust';

/**
 * Clamp and validate a discount percentage between 0 and 100.
 */
function parseDiscountPercent(value, fallback = 10) {
  if (value === undefined || value === null || value === '') return fallback;
  const num = Number(value);
  if (!Number.isFinite(num)) return null;
  if (num < 0 || num > 100) return null;
  return Math.round(num * 100) / 100;
}

/**
 * Read canonical global payment coordinates from SystemSetting.
 */
async function getGlobalPaymentSettings(prisma) {
  const keys = [
    'payment_upi_id',
    'upi_id',
    'payment_account_name',
    'upi_account_name',
    'payment_bank_name',
    'payment_branch',
    'payment_account_number',
    'payment_ifsc_code',
    'payment_qr_code_url',
    'payment_qr_code_enabled',
    'payment_dynamic_qr_enabled',
    'global_bundle_discount_percent',
  ];

  const rows = await prisma.systemSetting.findMany({
    where: { key: { in: keys } },
    select: { key: true, value: true },
  });
  const map = new Map(rows.map((r) => [r.key, r.value]));

  const globalUpi = (map.get('payment_upi_id') || map.get('upi_id') || DEFAULT_GLOBAL_UPI).trim();
  const globalAccName = (map.get('payment_account_name') || map.get('upi_account_name') || DEFAULT_GLOBAL_ACCOUNT_NAME).trim();
  const parsedGlobalDiscount = parseDiscountPercent(map.get('global_bundle_discount_percent'), 10);

  return {
    payment_upi_id: globalUpi,
    payment_account_name: globalAccName,
    payment_bank_name: map.get('payment_bank_name') || 'HDFC Bank',
    payment_branch: map.get('payment_branch') || 'College Street Branch',
    payment_account_number: map.get('payment_account_number') || '',
    payment_ifsc_code: map.get('payment_ifsc_code') || '',
    payment_qr_code_url: map.get('payment_qr_code_url') || '',
    payment_qr_code_enabled: map.get('payment_qr_code_enabled') !== 'false' ? 'true' : 'false',
    payment_dynamic_qr_enabled: map.get('payment_dynamic_qr_enabled') !== 'false' ? 'true' : 'false',
    global_bundle_discount_percent: parsedGlobalDiscount === null ? 10 : parsedGlobalDiscount,
  };
}

/**
 * Resolve effective payment coordinates for a branch.
 * - When `branch.paymentUpiId` is configured: ONLY the branch's UPI & account details are returned.
 * - When `branch.paymentUpiId` is blank/unset: automatically falls back to Global UPI & Global account details.
 */
function resolveBranchPaymentCoordinates(branch, globalSettings = {}) {
  const branchUpi = branch?.paymentUpiId ? String(branch.paymentUpiId).trim() : '';
  const globalUpi = (globalSettings.payment_upi_id || DEFAULT_GLOBAL_UPI).trim();

  const rawDiscount =
    branch?.bundleDiscountPercent !== undefined && branch?.bundleDiscountPercent !== null
      ? Number(branch.bundleDiscountPercent)
      : globalSettings.global_bundle_discount_percent ?? 10;
  const bundleDiscountPercent = Number.isFinite(rawDiscount)
    ? Math.max(0, Math.min(100, Math.round(rawDiscount * 100) / 100))
    : 10;

  if (branchUpi) {
    return {
      recipientScope: 'BRANCH',
      isBranchPaymentAccount: true,
      branchId: branch.id || null,
      branchName: branch.name || null,
      payment_upi_id: branchUpi,
      payment_account_name: (branch.paymentAccountName || branch.name || DEFAULT_GLOBAL_ACCOUNT_NAME).trim(),
      payment_bank_name: branch.paymentBankName || '',
      payment_branch: branch.paymentBankBranch || branch.city || branch.name || '',
      payment_account_number: branch.paymentAccountNumber || '',
      payment_ifsc_code: branch.paymentIfscCode || '',
      payment_qr_code_url: branch.paymentQrCodeUrl || '',
      payment_qr_code_enabled: 'true',
      payment_dynamic_qr_enabled: branch.paymentDynamicQrEnabled === false ? 'false' : 'true',
      bundleDiscountPercent,
    };
  }

  return {
    recipientScope: 'GLOBAL',
    isBranchPaymentAccount: false,
    branchId: branch?.id || null,
    branchName: branch?.name || null,
    payment_upi_id: globalUpi,
    payment_account_name: globalSettings.payment_account_name || DEFAULT_GLOBAL_ACCOUNT_NAME,
    payment_bank_name: globalSettings.payment_bank_name || '',
    payment_branch: globalSettings.payment_branch || '',
    payment_account_number: globalSettings.payment_account_number || '',
    payment_ifsc_code: globalSettings.payment_ifsc_code || '',
    payment_qr_code_url: globalSettings.payment_qr_code_url || '',
    payment_qr_code_enabled: globalSettings.payment_qr_code_enabled !== 'false' ? 'true' : 'false',
    payment_dynamic_qr_enabled: globalSettings.payment_dynamic_qr_enabled !== 'false' ? 'true' : 'false',
    bundleDiscountPercent,
  };
}

module.exports = {
  DEFAULT_GLOBAL_UPI,
  DEFAULT_GLOBAL_ACCOUNT_NAME,
  parseDiscountPercent,
  getGlobalPaymentSettings,
  resolveBranchPaymentCoordinates,
};
