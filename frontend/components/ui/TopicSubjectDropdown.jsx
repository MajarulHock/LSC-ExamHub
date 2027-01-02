// ============================================================
// LSC ExamHub - Reusable Topic / Subject Dropdown with Quick-Add
// Ensures all Topics & Subjects appear in the dropdown menu;
// if a subject is missing, user adds it first, then selects it.
// ============================================================

'use client';

import React, { useState, useMemo } from 'react';
import notify from '../../lib/notify';
import api from '../../lib/api';
import { Plus, Check, X } from 'lucide-react';

export default function TopicSubjectDropdown({
  label = 'Topic / Subject',
  value = '',
  onChange,
  subjects = [],
  onSubjectAdded,
  classLevel = '',
  courseId = '',
  availableClasses = [],
  existingTopics = [],
  required = false,
  allowAllOption = false,
  allOptionLabel = '-- General / Optional --',
  helperText,
  compact = false,
}) {
  const [showAddForm, setShowAddForm] = useState(false);
  const [newName, setNewName] = useState('');
  const [newClassLevel, setNewClassLevel] = useState(classLevel || '');
  const [saving, setSaving] = useState(false);

  // Merge curriculumSubjects + any existing topic names already used on items so nothing is missing
  const dropdownOptions = useMemo(() => {
    const map = new Map();

    // 1. Add all configured curriculum subjects
    (subjects || []).forEach((s) => {
      if (!s?.name) return;
      const key = s.name.trim().toLowerCase();
      if (!map.has(key)) {
        map.set(key, {
          name: s.name.trim(),
          subjectId: s.id,
          classLevel: s.classLevel || null,
          chapters: s.chapters || [],
        });
      }
    });

    // 2. Merge existing topics from items if not yet in curriculumSubjects
    (existingTopics || []).forEach((t) => {
      if (!t || !String(t).trim()) return;
      const trimmed = String(t).trim();
      const key = trimmed.toLowerCase();
      if (!map.has(key)) {
        map.set(key, {
          name: trimmed,
          subjectId: null,
          classLevel: null,
          chapters: [],
        });
      }
    });

    // 3. Ensure current value is visible in options if already set
    if (value && String(value).trim()) {
      const trimmed = String(value).trim();
      const key = trimmed.toLowerCase();
      if (!map.has(key)) {
        map.set(key, {
          name: trimmed,
          subjectId: null,
          classLevel: null,
          chapters: [],
        });
      }
    }

    return Array.from(map.values()).sort((a, b) => a.name.localeCompare(b.name));
  }, [subjects, existingTopics, value]);

  const handleSelectChange = (e) => {
    const selectedVal = e.target.value;
    if (selectedVal === '__ADD_NEW__') {
      setNewName('');
      setNewClassLevel(classLevel || '');
      setShowAddForm(true);
      return;
    }

    const matched = dropdownOptions.find((opt) => opt.name === selectedVal);
    onChange(selectedVal, matched || null);
  };

  const handleCreateSubject = async () => {
    const trimmed = newName.trim();
    if (!trimmed) {
      notify('Please enter a Subject / Topic name first.');
      return;
    }

    // If already exists in dropdown, select it immediately
    const existingMatch = dropdownOptions.find((o) => o.name.toLowerCase() === trimmed.toLowerCase());
    if (existingMatch) {
      onChange(existingMatch.name, existingMatch);
      setShowAddForm(false);
      setNewName('');
      return;
    }

    setSaving(true);
    try {
      const res = await api.post('/curriculum/subjects', {
        name: trimmed,
        classLevel: newClassLevel && newClassLevel !== 'ALL' ? newClassLevel : null,
        courseId: courseId ? parseInt(courseId, 10) : null,
        status: 'ACTIVE',
      });

      if (res?.success && res?.data) {
        const created = res.data;
        if (onSubjectAdded) {
          onSubjectAdded(created);
        }
        onChange(created.name, created);
        setShowAddForm(false);
        setNewName('');
      }
    } catch (err) {
      notify(err.message || 'Failed to add subject.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between gap-2">
        <label className={`block font-bold text-gray-700 ${compact ? 'text-[11px]' : 'text-xs'}`}>
          {label} {required && <span className="text-red-500">*</span>}
        </label>
        <button
          type="button"
          onClick={() => {
            setNewName('');
            setNewClassLevel(classLevel || '');
            setShowAddForm((prev) => !prev);
          }}
          className="inline-flex items-center gap-1 text-[10px] font-bold text-emerald-700 hover:text-emerald-900 bg-emerald-50 hover:bg-emerald-100 px-2 py-0.5 rounded border border-emerald-200 transition"
        >
          <Plus className="w-3 h-3" />
          <span>{showAddForm ? 'Close Add Subject' : 'Add Subject'}</span>
        </button>
      </div>

      <select
        required={required}
        value={value || ''}
        onChange={handleSelectChange}
        className={`w-full ${compact ? 'p-2 text-xs' : 'p-2.5 text-xs'} rounded-lg border border-gray-300 bg-white font-medium text-gray-900 focus:outline-none focus:ring-1 focus:ring-emerald-600`}
      >
        <option value="" disabled={!allowAllOption}>{allowAllOption ? allOptionLabel : '-- Select Topic / Subject --'}</option>
        {dropdownOptions.map((opt) => (
          <option key={opt.name} value={opt.name}>
            {opt.name}
            {opt.classLevel ? ` (${opt.classLevel})` : ''}
          </option>
        ))}
        <option value="__ADD_NEW__">Add New Subject / Topic...</option>
      </select>

      {/* Inline "1st Add Subject, Then Use It" Box */}
      {showAddForm && (
        <div className="p-2.5 bg-emerald-50/80 border border-emerald-200 rounded-xl space-y-2 animate-fade-in">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold text-emerald-950">
              Add New Subject / Topic to Dropdown
            </span>
            <button
              type="button"
              onClick={() => setShowAddForm(false)}
              className="text-gray-400 hover:text-gray-700"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <input
              type="text"
              placeholder="Enter new subject name (e.g. Physics)"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  handleCreateSubject();
                }
              }}
              className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-emerald-300 bg-white focus:outline-none focus:ring-1 focus:ring-emerald-600"
            />
            {availableClasses.length > 0 ? (
              <select
                value={newClassLevel}
                onChange={(e) => setNewClassLevel(e.target.value)}
                className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-emerald-300 bg-white"
              >
                <option value="">All Classes (General)</option>
                {availableClasses
                  .filter((c) => c.value !== 'ALL')
                  .map((c) => (
                    <option key={c.value} value={c.value}>
                      {c.label}
                    </option>
                  ))}
              </select>
            ) : (
              <input
                type="text"
                placeholder="Class (Optional, e.g. Class 10)"
                value={newClassLevel}
                onChange={(e) => setNewClassLevel(e.target.value)}
                className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-emerald-300 bg-white"
              />
            )}
          </div>
          <div className="flex justify-end gap-1.5">
            <button
              type="button"
              onClick={() => setShowAddForm(false)}
              className="px-2.5 py-1 text-[11px] font-semibold rounded-lg border border-gray-300 bg-white text-gray-700 hover:bg-gray-50"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={saving || !newName.trim()}
              onClick={handleCreateSubject}
              className="px-2.5 py-1 text-[11px] font-bold rounded-lg bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 text-white inline-flex items-center gap-1"
            >
              <Check className="w-3 h-3" />
              <span>{saving ? 'Adding...' : 'Add & Select'}</span>
            </button>
          </div>
        </div>
      )}

      {helperText && <p className="text-[11px] text-gray-500">{helperText}</p>}
    </div>
  );
}
