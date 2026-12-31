// ============================================================
// LSC ExamHub - Reusable Deletion Modal with Time Options
// Supports Immediate & Scheduled Time Windows for Authoritative Deletions
// ============================================================

'use client';

import React, { useState, useEffect, useMemo } from 'react';
import {
  Trash2,
  ShieldAlert,
  Clock,
  Calendar,
  AlertTriangle,
  Zap,
  Check,
  X,
} from 'lucide-react';
import Modal from './Modal';
import Button from './Button';
import Badge from './Badge';

export const TIME_OPTIONS = [
  {
    id: 'IMMEDIATE',
    label: 'Delete Immediately (Now)',
    description: 'Permanent execution right now with authoritative audit log',
    icon: Zap,
    color: 'text-red-600',
    badge: 'Immediate',
  },
  {
    id: 'IN_1_HOUR',
    label: 'Schedule in 1 Hour',
    description: 'Delayed execution with 1-hour grace window',
    icon: Clock,
    color: 'text-amber-600',
    badge: '1 Hour',
  },
  {
    id: 'IN_24_HOURS',
    label: 'Schedule in 24 Hours (1 Day)',
    description: 'Standard 24-hour administrative retention grace period',
    icon: Clock,
    color: 'text-blue-600',
    badge: '24 Hours',
  },
  {
    id: 'IN_7_DAYS',
    label: 'Schedule in 7 Days',
    description: 'Extended 7-day institutional archival buffer',
    icon: Calendar,
    color: 'text-purple-600',
    badge: '7 Days',
  },
  {
    id: 'CUSTOM',
    label: 'Custom Scheduled Date & Time',
    description: 'Specify an exact future timestamp for execution',
    icon: Calendar,
    color: 'text-gray-700',
    badge: 'Custom',
  },
];

export default function DeleteConfirmModal({
  isOpen,
  onClose,
  onConfirm,
  title = 'Confirm Deletion',
  itemName = '',
  itemType = 'item',
  warningText = '',
  loading = false,
}) {
  const [selectedTimeOption, setSelectedTimeOption] = useState('IMMEDIATE');
  const [customDateTime, setCustomDateTime] = useState('');
  const [reason, setReason] = useState('');

  // Reset state when modal opens
  useEffect(() => {
    if (isOpen) {
      setSelectedTimeOption('IMMEDIATE');
      const tomorrow = new Date();
      tomorrow.setHours(tomorrow.getHours() + 24);
      setCustomDateTime(tomorrow.toISOString().slice(0, 16));
      setReason('');
    }
  }, [isOpen]);

  // Compute calculated execution timestamp based on selection
  const calculatedExecutionTime = useMemo(() => {
    const now = new Date();
    if (selectedTimeOption === 'IMMEDIATE') {
      return now;
    }
    if (selectedTimeOption === 'IN_1_HOUR') {
      return new Date(now.getTime() + 60 * 60 * 1000);
    }
    if (selectedTimeOption === 'IN_24_HOURS') {
      return new Date(now.getTime() + 24 * 60 * 60 * 1000);
    }
    if (selectedTimeOption === 'IN_7_DAYS') {
      return new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);
    }
    if (selectedTimeOption === 'CUSTOM' && customDateTime) {
      return new Date(customDateTime);
    }
    return now;
  }, [selectedTimeOption, customDateTime]);

  const handleSubmit = (e) => {
    e.preventDefault();
    onConfirm({
      timeOption: selectedTimeOption,
      scheduledAt: calculatedExecutionTime.toISOString(),
      reason: reason.trim() || undefined,
    });
  };

  return (
    <Modal isOpen={isOpen} onClose={onClose} title={title} maxWidth="max-w-xl">
      <form onSubmit={handleSubmit} className="space-y-4 text-xs">
        {/* Warning Banner */}
        <div className="p-3 bg-red-50 border border-red-200 rounded-xl text-xs text-red-900 flex items-start gap-2.5">
          <ShieldAlert className="w-5 h-5 text-red-600 flex-shrink-0 mt-0.5" />
          <div>
            <p className="font-bold text-red-950">Destructive Deletion Confirmation</p>
            <p className="mt-0.5 leading-relaxed text-red-800">
              {warningText ||
                `You are about to delete this ${itemType}. This action is authoritatively recorded in the institutional audit ledger.`}
            </p>
          </div>
        </div>

        {/* Item Summary Card */}
        {itemName && (
          <div className="p-3 bg-gray-50 rounded-xl border border-gray-200 text-xs">
            <span className="text-[10px] font-bold text-gray-400 uppercase tracking-wider block mb-0.5">
              Target {itemType.toUpperCase()}
            </span>
            <p className="font-bold text-gray-900 text-sm">{itemName}</p>
          </div>
        )}

        {/* TIME OPTION SELECTOR (Mandatory Requirement) */}
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <label className="block font-bold text-gray-800 text-xs uppercase tracking-wider flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5 text-emerald-600" />
              Deletion Time Option *
            </label>
            <Badge variant="purple" size="sm">
              Time Selection Required
            </Badge>
          </div>

          <div className="space-y-1.5">
            {TIME_OPTIONS.map((opt) => {
              const Icon = opt.icon;
              const isSelected = selectedTimeOption === opt.id;
              return (
                <label
                  key={opt.id}
                  className={`flex items-start gap-3 p-2.5 rounded-xl border cursor-pointer transition-all ${
                    isSelected
                      ? 'bg-emerald-50/50 border-emerald-500 shadow-xs'
                      : 'bg-white border-gray-200 hover:border-gray-300 hover:bg-gray-50/50'
                  }`}
                >
                  <input
                    type="radio"
                    name="timeOption"
                    value={opt.id}
                    checked={isSelected}
                    onChange={() => setSelectedTimeOption(opt.id)}
                    className="mt-1 h-3.5 w-3.5 text-emerald-600 focus:ring-emerald-500 border-gray-300"
                  />
                  <div className="flex-1">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-gray-900 flex items-center gap-1.5">
                        <Icon className={`w-3.5 h-3.5 ${opt.color}`} />
                        {opt.label}
                      </span>
                      <span
                        className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${
                          isSelected
                            ? 'bg-emerald-700 text-white'
                            : 'bg-gray-100 text-gray-600'
                        }`}
                      >
                        {opt.badge}
                      </span>
                    </div>
                    <p className="text-[11px] text-gray-500 mt-0.5 leading-snug">
                      {opt.description}
                    </p>
                  </div>
                </label>
              );
            })}
          </div>
        </div>

        {/* Custom Datetime Input if CUSTOM selected */}
        {selectedTimeOption === 'CUSTOM' && (
          <div className="p-3 bg-gray-50 rounded-xl border border-gray-200 space-y-1.5 animate-fade-in">
            <label className="block font-semibold text-gray-700 text-xs">
              Specify Execution Date & Time *
            </label>
            <input
              type="datetime-local"
              required
              value={customDateTime}
              onChange={(e) => setCustomDateTime(e.target.value)}
              className="w-full px-3 py-2 text-xs border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500 bg-white"
            />
          </div>
        )}

        {/* Calculated Execution Timestamp Preview & Reason */}
        <div className="p-2.5 bg-slate-50 rounded-xl border border-gray-200 text-xs flex flex-wrap items-center justify-between gap-2">
          <span className="text-gray-600 font-medium">Scheduled Execution:</span>
          <span className="font-bold text-gray-950 font-mono">
            {selectedTimeOption === 'IMMEDIATE'
              ? '⚡ Immediate (Right Now)'
              : `🕒 ${calculatedExecutionTime.toLocaleString('en-IN', {
                  dateStyle: 'medium',
                  timeStyle: 'short',
                })}`}
          </span>
        </div>

        {/* Optional Reason / Administrative Note */}
        <div>
          <label className="block font-semibold text-gray-700 mb-1">
            Reason for Deletion (Optional)
          </label>
          <input
            type="text"
            placeholder="e.g. Obsolete curriculum, duplicate entry, candidate requested removal..."
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500"
          />
        </div>

        {/* Sticky Action Footer */}
        <div className="sticky bottom-0 z-10 -mx-1 px-1 pt-3 pb-1 bg-white/95 backdrop-blur-xs border-t border-gray-200 flex flex-wrap items-center justify-end gap-2">
          <Button
            variant="outline"
            size="sm"
            type="button"
            autoFocus
            disabled={loading}
            onClick={onClose}
          >
            Cancel
          </Button>
          <Button
            variant="primary"
            size="sm"
            type="submit"
            disabled={loading}
            className="bg-red-600 hover:bg-red-700 text-white"
          >
            <Trash2 className="w-3.5 h-3.5 mr-1.5" />
            {loading
              ? 'Processing Deletion...'
              : selectedTimeOption === 'IMMEDIATE'
              ? 'Delete Immediately'
              : `Schedule Deletion (${TIME_OPTIONS.find((o) => o.id === selectedTimeOption)?.badge})`}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
