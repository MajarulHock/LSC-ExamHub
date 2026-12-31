// ============================================================
// LSC ExamHub - Unified Bulk Upload & Template Controller
// ============================================================

const bulkImportService = require('./bulkImport.service');

/**
 * List sections eligible for bulk upload for the logged-in user
 * GET /api/v1/bulk/sections
 */
async function listBulkSections(req, res, next) {
  try {
    const sections = bulkImportService.getSectionsForRole(req.user.role);
    return res.status(200).json({
      success: true,
      message: 'Bulk upload sections retrieved.',
      data: sections,
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Download Blank or Sample Excel (.xlsx) / CSV (.csv) template
 * GET /api/v1/bulk/templates/:entityType?format=xlsx|csv&mode=blank|sample
 */
async function downloadTemplate(req, res, next) {
  try {
    const { entityType } = req.params;
    const def = bulkImportService.getSectionDefinition(entityType);
    if (!def) {
      return res.status(404).json({
        success: false,
        message: `Template for section '${entityType}' not found.`,
      });
    }
    if (!def.roles.includes(req.user.role)) {
      return res.status(403).json({
        success: false,
        message: `Role '${req.user.role}' is not authorized for '${def.label}' bulk templates.`,
      });
    }

    const { buffer, contentType, filename } = bulkImportService.buildSectionTemplate({
      entityType,
      format: req.query.format || 'xlsx',
      mode: req.query.mode || 'blank',
    });

    res.setHeader('Content-Type', contentType);
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.setHeader('Cache-Control', 'no-store');
    return res.status(200).send(buffer);
  } catch (error) {
    next(error);
  }
}

/**
 * Pre-upload validation preview (returns exact detected row count + issues)
 * POST /api/v1/bulk/preview
 */
async function previewImport(req, res, next) {
  try {
    const entityType = req.body?.entityType || req.query?.entityType;
    const def = bulkImportService.getSectionDefinition(entityType);
    if (!def) {
      return res.status(400).json({
        success: false,
        message: `Unsupported section '${entityType}'.`,
      });
    }
    if (!def.roles.includes(req.user.role)) {
      return res.status(403).json({
        success: false,
        message: `Role '${req.user.role}' cannot preview '${def.label}'.`,
      });
    }

    const uploadedFile = req.file || req.files?.file?.[0] || req.files?.csvFile?.[0] || null;
    const preview = bulkImportService.previewBulkRows({
      entityType,
      buffer: uploadedFile?.buffer || null,
      fileName: uploadedFile?.originalname || '',
      fallbackText: req.body?.csvText || '',
      defaults: req.body,
    });

    return res.status(200).json({
      success: true,
      message: `Analyzed ${preview.totalRows} row(s): ${preview.validCount} ready, ${preview.errorCount} issue(s).`,
      data: preview,
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Execute systematic bulk import for any registered section
 * POST /api/v1/bulk/import/:entityType
 */
async function importSection(req, res, next) {
  try {
    const entityType = req.params.entityType || req.body?.entityType;
    const uploadedFile = req.file || req.files?.file?.[0] || req.files?.csvFile?.[0] || null;

    let explicitRows = req.body?.rows || req.body?.questions || req.body?.items || null;
    if (typeof explicitRows === 'string') {
      try {
        explicitRows = JSON.parse(explicitRows);
      } catch {
        explicitRows = null;
      }
    }

    const result = await bulkImportService.executeBulkImport({
      entityType,
      buffer: uploadedFile?.buffer || null,
      fileName: uploadedFile?.originalname || '',
      fallbackText: req.body?.csvText || '',
      explicitRows: Array.isArray(explicitRows) ? explicitRows : undefined,
      defaults: req.body || {},
      user: req.user,
      req,
    });

    return res.status(201).json({
      success: true,
      message: `Uploaded ${result.importedCount} ${result.sectionLabel} record(s) out of ${result.totalRows} row(s)${result.skippedCount > 0 ? ` (${result.skippedCount} skipped)` : ''}.`,
      data: result,
    });
  } catch (error) {
    next(error);
  }
}

module.exports = {
  listBulkSections,
  downloadTemplate,
  previewImport,
  importSection,
};
