'use client';

import React from 'react';
import { Trash2, CheckSquare, Square, X } from 'lucide-react';
import Button from './Button';

/**
 * Shared responsive multi-select & bulk deletion bar for admin panels
 */
export default function BulkActionBar({
  totalCount = 0,
  selectedCount = 0,
  allSelected = false,
  onToggleSelectAll,
  onClearSelection,
  onDeleteSelected,
  itemLabel = 'items',
  loading = false,
  extraActions = null,
}) {
  if (totalCount === 0) return null;

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 bg-white border border-gray-200 rounded-xl shadow-xs text-xs">
      <div className="flex items-center gap-3 flex-wrap">
        <button
          type="button"
          onClick={onToggleSelectAll}
          className="inline-flex items-center gap-1.5 font-semibold text-gray-700 hover:text-emerald-800 transition-colors"
        >
          {allSelected ? (
            <CheckSquare className="w-4 h-4 text-emerald-700" />
          ) : (
            <Square className="w-4 h-4 text-gray-400" />
          )}
          <span>{allSelected ? `Deselect All (${totalCount})` : `Select All (${totalCount})`}</span>
        </button>

        {selectedCount > 0 && (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200 font-bold">
            {selectedCount} {itemLabel} selected
          </span>
        )}
      </div>

      {selectedCount > 0 && (
        <div className="flex items-center gap-2 flex-wrap">
          {extraActions}
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={onClearSelection}
            disabled={loading}
            className="text-gray-600"
          >
            <X className="w-3.5 h-3.5 mr-1" />
            Clear
          </Button>
          <Button
            type="button"
            size="sm"
            onClick={onDeleteSelected}
            loading={loading}
            className="bg-red-600 hover:bg-red-700 text-white border-red-600"
          >
            <Trash2 className="w-3.5 h-3.5 mr-1.5" />
            Delete Selected ({selectedCount})
          </Button>
        </div>
      )}
    </div>
  );
}
