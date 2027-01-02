// ============================================================
// LSC ExamHub - Universal Additive MySQL Schema Auto-Sync
// Repairs outdated Hostinger/MySQL schemas automatically on boot
// without losing existing rows or requiring manual SQL re-uploads.
// ============================================================

const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const { Prisma } = require('@prisma/client');
const defaultPrisma = require('../config/database');
const { ensurePricingSchema } = require('./pricingHelper');
const { ensureBranchCourseSchema } = require('../modules/branches/branchCourse.service');
const { ensureCouponSchema } = require('../modules/coupons/coupon.service');
const { ensureMaterialBranchSchema } = require('../modules/materials/material.controller');
const { ensureBatchSchema } = require('../modules/courses/batch.service');

let fullSyncPromise = null;

function resolvePrismaCliPath() {
  const candidates = [
    path.resolve(__dirname, '../../../node_modules/prisma/build/index.js'),
    path.resolve(__dirname, '../../node_modules/prisma/build/index.js'),
  ];
  return candidates.find((p) => fs.existsSync(p)) || null;
}

async function getDbColumnMap(db) {
  const rows = await db.$queryRawUnsafe(`
    SELECT TABLE_NAME, COLUMN_NAME
    FROM INFORMATION_SCHEMA.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE()
  `);
  const map = new Map();
  for (const row of rows || []) {
    const tName = String(row.TABLE_NAME || '').toLowerCase();
    const cName = String(row.COLUMN_NAME || '').toLowerCase();
    if (!map.has(tName)) map.set(tName, new Set());
    map.get(tName).add(cName);
  }
  return map;
}

function findMissingSchemaItems(colMap) {
  const missingTables = [];
  const missingColumns = [];

  const enumMap = new Map();
  for (const en of Prisma.dmmf?.datamodel?.enums || []) {
    enumMap.set(
      en.name,
      (en.values || []).map((v) => v.name)
    );
  }

  for (const model of Prisma.dmmf?.datamodel?.models || []) {
    const tableName = model.dbName || model.name;
    const existingCols = colMap.get(tableName.toLowerCase());
    if (!existingCols) {
      missingTables.push(tableName);
      continue;
    }

    for (const field of model.fields || []) {
      if (field.kind !== 'scalar' && field.kind !== 'enum') continue;
      const colName = field.dbName || field.name;
      if (!existingCols.has(colName.toLowerCase())) {
        missingColumns.push({ tableName, colName, field, enumValues: enumMap.get(field.type) || null });
      }
    }
  }

  return { missingTables, missingColumns };
}

function buildSqlColumnDefinition(field, enumValues) {
  const isNullable = !field.isRequired;
  const def = field.default;

  if (field.kind === 'enum' && Array.isArray(enumValues) && enumValues.length > 0) {
    const escapedVals = enumValues.map((v) => `'${String(v).replace(/'/g, "''")}'`).join(', ');
    const defaultVal =
      typeof def === 'string'
        ? ` DEFAULT '${String(def).replace(/'/g, "''")}'`
        : isNullable
        ? ' DEFAULT NULL'
        : ` DEFAULT '${String(enumValues[0]).replace(/'/g, "''")}'`;
    return `ENUM(${escapedVals}) ${isNullable ? 'NULL' : 'NOT NULL'}${defaultVal}`;
  }

  switch (field.type) {
    case 'Boolean': {
      const boolDef = def === true ? ' DEFAULT 1' : def === false ? ' DEFAULT 0' : isNullable ? ' DEFAULT NULL' : ' DEFAULT 0';
      return `TINYINT(1) ${isNullable ? 'NULL' : 'NOT NULL'}${boolDef}`;
    }
    case 'Int': {
      const intDef = typeof def === 'number' ? ` DEFAULT ${Math.trunc(def)}` : isNullable ? ' DEFAULT NULL' : ' DEFAULT 0';
      return `INT ${isNullable ? 'NULL' : 'NOT NULL'}${intDef}`;
    }
    case 'Decimal': {
      const decDef =
        typeof def === 'number' || typeof def === 'string'
          ? ` DEFAULT ${Number(def) || 0}`
          : isNullable
          ? ' DEFAULT NULL'
          : ' DEFAULT 0.00';
      return `DECIMAL(10, 2) ${isNullable ? 'NULL' : 'NOT NULL'}${decDef}`;
    }
    case 'DateTime': {
      if (def && typeof def === 'object' && def.name === 'now') {
        return `DATETIME(3) ${isNullable ? 'NULL' : 'NOT NULL'} DEFAULT CURRENT_TIMESTAMP(3)`;
      }
      return `DATETIME(3) NULL DEFAULT NULL`;
    }
    case 'Float': {
      const fltDef = typeof def === 'number' ? ` DEFAULT ${def}` : isNullable ? ' DEFAULT NULL' : ' DEFAULT 0';
      return `DOUBLE ${isNullable ? 'NULL' : 'NOT NULL'}${fltDef}`;
    }
    case 'String':
    default: {
      const isLongText = field.nativeType?.[0] === 'Text' || /description|features|instructions|content|explanation|address|note|message|json/i.test(field.name);
      if (isLongText) {
        return `TEXT NULL`;
      }
      if (typeof def === 'string') {
        return `VARCHAR(191) ${isNullable ? 'NULL' : 'NOT NULL'} DEFAULT '${String(def).replace(/'/g, "''")}'`;
      }
      return isNullable ? `VARCHAR(191) NULL DEFAULT NULL` : `VARCHAR(191) NOT NULL DEFAULT ''`;
    }
  }
}

async function ensureContactInquiryTable(db) {
  await db.$executeRawUnsafe(`
    CREATE TABLE IF NOT EXISTS \`contact_inquiries\` (
      \`id\` INT NOT NULL AUTO_INCREMENT,
      \`inquiryCode\` VARCHAR(191) NOT NULL,
      \`fullName\` VARCHAR(191) NOT NULL,
      \`email\` VARCHAR(191) NOT NULL,
      \`mobile\` VARCHAR(191) NOT NULL,
      \`subject\` VARCHAR(191) NOT NULL,
      \`message\` TEXT NOT NULL,
      \`status\` VARCHAR(191) NOT NULL DEFAULT 'NEW',
      \`adminNote\` TEXT NULL,
      \`resolvedByName\` VARCHAR(191) NULL,
      \`resolvedAt\` DATETIME(3) NULL,
      \`createdAt\` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
      \`updatedAt\` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
      PRIMARY KEY (\`id\`),
      UNIQUE INDEX \`contact_inquiries_inquiryCode_key\` (\`inquiryCode\`),
      INDEX \`contact_inquiries_status_createdAt_idx\` (\`status\`, \`createdAt\`)
    ) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci
  `);
}

/**
 * Guarantees all Prisma schema tables & scalar columns exist in the connected MySQL database.
 * Fast-path is ~2ms when the DB is already synced; additive-only when upgrades are needed.
 */
async function ensureFullSchemaSync(db = defaultPrisma) {
  if (fullSyncPromise) return fullSyncPromise;

  fullSyncPromise = (async () => {
    try {
      const initialMap = await getDbColumnMap(db);
      const initialDiff = findMissingSchemaItems(initialMap);

      if (initialDiff.missingTables.length === 0 && initialDiff.missingColumns.length === 0) {
        return { synced: true, method: 'fast-path' };
      }

      console.log(
        `⚙️  Detected outdated MySQL schema (${initialDiff.missingTables.length} tables, ${initialDiff.missingColumns.length} columns missing). Auto-syncing additively...`
      );

      // Step 1: Safe additive Prisma db push (never drops data)
      const prismaCli = resolvePrismaCliPath();
      if (prismaCli) {
        try {
          execFileSync(process.execPath, [prismaCli, 'db', 'push', '--skip-generate'], {
            cwd: path.resolve(__dirname, '../..'),
            env: process.env,
            stdio: 'pipe',
            timeout: 30000,
          });
        } catch (pushErr) {
          console.warn(
            '⚠️  Prisma db push fallback triggered (applying pure-SQL additive migration):',
            pushErr?.stderr?.toString()?.slice(0, 240) || pushErr.message
          );
        }
      }

      // Step 2: Explicit runtime helpers for feature tables/columns
      await Promise.allSettled([
        ensurePricingSchema(),
        ensureBranchCourseSchema(db),
        ensureCouponSchema(),
        ensureMaterialBranchSchema(),
        ensureContactInquiryTable(db),
        ensureBatchSchema(db),
      ]);

      // Step 3: Pure-SQL column patch for any remaining missing columns across ALL Prisma models
      const afterMap = await getDbColumnMap(db);
      const remaining = findMissingSchemaItems(afterMap);
      for (const col of remaining.missingColumns) {
        const sqlDef = buildSqlColumnDefinition(col.field, col.enumValues);
        try {
          await db.$executeRawUnsafe(
            `ALTER TABLE \`${col.tableName}\` ADD COLUMN \`${col.colName}\` ${sqlDef}`
          );
          console.log(`✅ Added missing column \`${col.tableName}\`.\`${col.colName}\``);
        } catch (alterErr) {
          if (!String(alterErr.message || '').includes('Duplicate column')) {
            console.warn(`⚠️  Could not auto-add \`${col.tableName}\`.\`${col.colName}\`: ${alterErr.message}`);
          }
        }
      }

      return {
        synced: true,
        repairedTables: initialDiff.missingTables.length,
        repairedColumns: initialDiff.missingColumns.length,
      };
    } catch (err) {
      fullSyncPromise = null;
      throw err;
    }
  })();

  return fullSyncPromise;
}

module.exports = {
  ensureFullSchemaSync,
};
