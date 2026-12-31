import api from './api';

/**
 * Helper: toggle an ID inside a selected-IDs array
 */
export function toggleIdInList(list, id) {
  return list.includes(id) ? list.filter((item) => item !== id) : [...list, id];
}

/**
 * Helper: select all visible IDs if not all selected, else clear visible IDs
 */
export function toggleAllInList(currentSelected, visibleIds) {
  if (!visibleIds || visibleIds.length === 0) return [];
  const allSelected = visibleIds.every((id) => currentSelected.includes(id));
  if (allSelected) {
    return currentSelected.filter((id) => !visibleIds.includes(id));
  }
  return Array.from(new Set([...currentSelected, ...visibleIds]));
}

/**
 * Execute bulk deletion via authoritative POST /api/v1/bulk-delete
 */
export async function executeBulkDelete({
  entityType,
  ids,
  timeOption = 'IMMEDIATE',
  scheduledAt = null,
  reason = '',
  force = false,
}) {
  return api.post('/bulk-delete', {
    entityType,
    ids,
    timeOption,
    ...(scheduledAt ? { scheduledAt } : {}),
    ...(reason ? { reason } : {}),
    ...(force ? { force: true } : {}),
  });
}
