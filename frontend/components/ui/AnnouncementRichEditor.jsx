'use client';

import React, { useState, useRef, useEffect, useCallback } from 'react';
import {
  Bold,
  Italic,
  Underline,
  Highlighter,
  Palette,
  Type,
  AlignLeft,
  AlignCenter,
  AlignRight,
  RemoveFormatting,
  Eye,
  Edit3,
} from 'lucide-react';
import AnnouncementRichContent from './AnnouncementRichContent';

const FONT_SIZE_OPTIONS = [
  { label: '12px (Small)', value: '12px' },
  { label: '14px (Normal)', value: '14px' },
  { label: '16px (Medium)', value: '16px' },
  { label: '18px (Large)', value: '18px' },
  { label: '20px (XL)', value: '20px' },
  { label: '24px (Heading)', value: '24px' },
  { label: '28px (Banner)', value: '28px' },
  { label: '32px (Display)', value: '32px' },
  { label: '36px (Hero)', value: '36px' },
];

const FONT_STYLE_OPTIONS = [
  { label: 'Sans Serif (Inter)', value: 'Inter, Arial, sans-serif' },
  { label: 'Classic Serif (Georgia)', value: 'Georgia, serif' },
  { label: 'Formal Serif (Times)', value: "'Times New Roman', Times, serif" },
  { label: 'Monospace (Code)', value: "'JetBrains Mono', monospace" },
  { label: 'Clean Display (Trebuchet)', value: "'Trebuchet MS', sans-serif" },
  { label: 'Casual / Cursive', value: "'Comic Sans MS', cursive, sans-serif" },
];

const TEXT_COLOR_PRESETS = ['#111827', '#dc2626', '#047857', '#1d4ed8', '#b45309', '#7c3aed', '#ffffff'];
const HIGHLIGHT_PRESETS = [
  { color: '#fef08a', label: 'Yellow Highlight' },
  { color: '#bbf7d0', label: 'Green Highlight' },
  { color: '#bae6fd', label: 'Blue Highlight' },
  { color: '#fbcfe8', label: 'Pink Highlight' },
  { color: '#fed7aa', label: 'Orange Highlight' },
  { color: 'transparent', label: 'Clear Highlight' },
];

export default function AnnouncementRichEditor({
  value = '',
  onChange,
  placeholder = 'Write formatted announcement text here (select any text to change font size, style, color, bold, italic, underline, or highlight)...',
}) {
  const [mode, setMode] = useState('visual'); // 'visual' | 'preview'
  const [fontSize, setFontSize] = useState('14px');
  const [fontFamily, setFontFamily] = useState('Inter, Arial, sans-serif');
  const [textColor, setTextColor] = useState('#111827');
  const [highlightColor, setHighlightColor] = useState('#fef08a');

  const editorRef = useRef(null);
  const savedRangeRef = useRef(null);
  const isInternalChangeRef = useRef(false);

  useEffect(() => {
    if (editorRef.current && mode === 'visual') {
      if (isInternalChangeRef.current) {
        isInternalChangeRef.current = false;
        return;
      }
      if (editorRef.current.innerHTML !== (value || '')) {
        editorRef.current.innerHTML = value || '';
      }
    }
  }, [value, mode]);

  const emitChange = useCallback(
    (nextHtml) => {
      isInternalChangeRef.current = true;
      if (onChange) onChange(nextHtml);
    },
    [onChange]
  );

  const handleInput = () => {
    if (editorRef.current) {
      emitChange(editorRef.current.innerHTML);
    }
  };

  const saveSelection = useCallback(() => {
    if (typeof window === 'undefined' || !editorRef.current) return;
    if (document.activeElement !== editorRef.current) return;
    const sel = window.getSelection();
    if (sel && sel.rangeCount > 0) {
      const range = sel.getRangeAt(0);
      if (editorRef.current.contains(range.commonAncestorContainer)) {
        savedRangeRef.current = range.cloneRange();
      }
    }
  }, []);

  useEffect(() => {
    if (typeof document === 'undefined') return;
    const onSelChange = () => saveSelection();
    document.addEventListener('selectionchange', onSelChange);
    return () => document.removeEventListener('selectionchange', onSelChange);
  }, [saveSelection]);

  const restoreSelection = () => {
    if (typeof window === 'undefined' || !editorRef.current) return null;
    editorRef.current.focus();
    const sel = window.getSelection();
    if (savedRangeRef.current && sel) {
      sel.removeAllRanges();
      sel.addRange(savedRangeRef.current);
      return sel;
    }
    return sel;
  };

  const runExecCommand = (cmd, val = null, { useCss = true } = {}) => {
    if (mode !== 'visual' || !editorRef.current) return;
    restoreSelection();
    try {
      document.execCommand('styleWithCSS', false, useCss);
    } catch (e) {}
    document.execCommand(cmd, false, val);
    saveSelection();
    handleInput();
  };

  const insertStyledCaretSpan = (styleObj) => {
    const sel = restoreSelection();
    if (!sel || sel.rangeCount === 0) return false;
    const range = sel.getRangeAt(0);
    if (!range.collapsed) return false;

    const span = document.createElement('span');
    Object.assign(span.style, styleObj);
    const zwsp = document.createTextNode('\u200B');
    span.appendChild(zwsp);
    range.insertNode(span);

    const newRange = document.createRange();
    newRange.setStart(zwsp, 1);
    newRange.collapse(true);
    sel.removeAllRanges();
    sel.addRange(newRange);
    savedRangeRef.current = newRange.cloneRange();
    handleInput();
    return true;
  };

  const handleFontSizeChange = (nextSize) => {
    setFontSize(nextSize);
    if (mode !== 'visual' || !editorRef.current) return;
    const sel = restoreSelection();
    if (sel && sel.rangeCount > 0 && sel.getRangeAt(0).collapsed) {
      insertStyledCaretSpan({ fontSize: nextSize });
      return;
    }

    try {
      document.execCommand('styleWithCSS', false, false);
    } catch (e) {}
    document.execCommand('fontSize', false, '7');

    const tempEls = editorRef.current.querySelectorAll('font[size="7"], span[style*="xxx-large"], span[style*="-webkit-xxx-large"]');
    let lastSpan = null;
    tempEls.forEach((el) => {
      const span = document.createElement('span');
      span.style.fontSize = nextSize;
      while (el.firstChild) {
        span.appendChild(el.firstChild);
      }
      el.parentNode.replaceChild(span, el);
      lastSpan = span;
    });

    if (lastSpan && sel) {
      const newRange = document.createRange();
      newRange.selectNodeContents(lastSpan);
      sel.removeAllRanges();
      sel.addRange(newRange);
      savedRangeRef.current = newRange.cloneRange();
    }
    handleInput();
  };

  const handleFontFamilyChange = (nextFamily) => {
    setFontFamily(nextFamily);
    if (mode !== 'visual' || !editorRef.current) return;
    const sel = restoreSelection();
    if (sel && sel.rangeCount > 0 && sel.getRangeAt(0).collapsed) {
      insertStyledCaretSpan({ fontFamily: nextFamily });
      return;
    }

    try {
      document.execCommand('styleWithCSS', false, true);
    } catch (e) {}
    document.execCommand('fontName', false, nextFamily);

    // Normalize any <font face="..."> tags to CSS spans
    editorRef.current.querySelectorAll('font[face]').forEach((el) => {
      const span = document.createElement('span');
      span.style.fontFamily = el.getAttribute('face') || nextFamily;
      while (el.firstChild) span.appendChild(el.firstChild);
      el.parentNode.replaceChild(span, el);
    });

    saveSelection();
    handleInput();
  };

  const handleTextColorChange = (color) => {
    setTextColor(color);
    if (mode !== 'visual' || !editorRef.current) return;
    const sel = restoreSelection();
    if (sel && sel.rangeCount > 0 && sel.getRangeAt(0).collapsed) {
      insertStyledCaretSpan({ color });
      return;
    }
    runExecCommand('foreColor', color, { useCss: true });
  };

  const handleHighlightChange = (bgColor) => {
    setHighlightColor(bgColor);
    if (mode !== 'visual' || !editorRef.current) return;
    const sel = restoreSelection();
    if (sel && sel.rangeCount > 0 && sel.getRangeAt(0).collapsed) {
      insertStyledCaretSpan({ backgroundColor: bgColor });
      return;
    }
    restoreSelection();
    try {
      document.execCommand('styleWithCSS', false, true);
    } catch (e) {}
    const applied = document.execCommand('hiliteColor', false, bgColor);
    if (!applied) {
      document.execCommand('backColor', false, bgColor);
    }
    saveSelection();
    handleInput();
  };

  return (
    <div className="border border-gray-300 rounded-xl overflow-hidden bg-white shadow-xs focus-within:ring-2 focus-within:ring-emerald-600 focus-within:border-emerald-600 transition-all">
      {/* Formatting Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 bg-gray-50 border-b border-gray-200">
        <div className="flex flex-wrap items-center gap-1.5">
          {/* Font Style / Family */}
          <div className="flex items-center gap-1 bg-white border border-gray-300 rounded-lg px-1.5 py-0.5">
            <Type className="w-3.5 h-3.5 text-gray-500 flex-shrink-0" />
            <select
              value={fontFamily}
              onMouseDown={saveSelection}
              onFocus={saveSelection}
              onChange={(e) => handleFontFamilyChange(e.target.value)}
              disabled={mode !== 'visual'}
              className="text-[11px] font-medium text-gray-800 bg-transparent focus:outline-none py-0.5 max-w-[140px]"
              title="Font Style / Family"
            >
              {FONT_STYLE_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          {/* Font Size */}
          <select
            value={fontSize}
            onMouseDown={saveSelection}
            onFocus={saveSelection}
            onChange={(e) => handleFontSizeChange(e.target.value)}
            disabled={mode !== 'visual'}
            className="text-[11px] font-semibold text-gray-800 bg-white border border-gray-300 rounded-lg px-2 py-1 focus:outline-none"
            title="Font Size"
          >
            {FONT_SIZE_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>

          <span className="h-4 w-px bg-gray-300 mx-0.5" />

          {/* Bold, Italic, Underline */}
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => runExecCommand('bold', null, { useCss: false })}
            disabled={mode !== 'visual'}
            className="p-1.5 rounded-lg bg-white border border-gray-200 hover:bg-emerald-50 hover:text-emerald-800 text-gray-700 disabled:opacity-40"
            title="Bold (Select text)"
          >
            <Bold className="w-3.5 h-3.5 stroke-[2.5]" />
          </button>
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => runExecCommand('italic', null, { useCss: false })}
            disabled={mode !== 'visual'}
            className="p-1.5 rounded-lg bg-white border border-gray-200 hover:bg-emerald-50 hover:text-emerald-800 text-gray-700 disabled:opacity-40"
            title="Italic (Select text)"
          >
            <Italic className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => runExecCommand('underline', null, { useCss: false })}
            disabled={mode !== 'visual'}
            className="p-1.5 rounded-lg bg-white border border-gray-200 hover:bg-emerald-50 hover:text-emerald-800 text-gray-700 disabled:opacity-40"
            title="Underline (Select text)"
          >
            <Underline className="w-3.5 h-3.5" />
          </button>

          <span className="h-4 w-px bg-gray-300 mx-0.5" />

          {/* Alignment */}
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => runExecCommand('justifyLeft')}
            disabled={mode !== 'visual'}
            className="p-1.5 rounded-lg bg-white border border-gray-200 hover:bg-gray-100 text-gray-700 disabled:opacity-40"
            title="Align Left"
          >
            <AlignLeft className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => runExecCommand('justifyCenter')}
            disabled={mode !== 'visual'}
            className="p-1.5 rounded-lg bg-white border border-gray-200 hover:bg-gray-100 text-gray-700 disabled:opacity-40"
            title="Align Center"
          >
            <AlignCenter className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => runExecCommand('justifyRight')}
            disabled={mode !== 'visual'}
            className="p-1.5 rounded-lg bg-white border border-gray-200 hover:bg-gray-100 text-gray-700 disabled:opacity-40"
            title="Align Right"
          >
            <AlignRight className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Mode Toggle */}
        <div className="flex items-center bg-gray-200/80 p-0.5 rounded-lg text-[11px]">
          <button
            type="button"
            onClick={() => {
              if (editorRef.current && mode === 'visual') emitChange(editorRef.current.innerHTML);
              setMode('visual');
            }}
            className={`px-2 py-1 rounded-md font-semibold flex items-center gap-1 ${
              mode === 'visual' ? 'bg-white text-gray-900 shadow-xs' : 'text-gray-600'
            }`}
          >
            <Edit3 className="w-3 h-3 text-emerald-700" />
            <span>Edit</span>
          </button>
          <button
            type="button"
            onClick={() => {
              if (editorRef.current && mode === 'visual') emitChange(editorRef.current.innerHTML);
              setMode('preview');
            }}
            className={`px-2 py-1 rounded-md font-semibold flex items-center gap-1 ${
              mode === 'preview' ? 'bg-white text-emerald-800 shadow-xs' : 'text-gray-600'
            }`}
          >
            <Eye className="w-3 h-3" />
            <span>Preview</span>
          </button>
        </div>
      </div>

      {/* Second Toolbar Row: Text Colour + Highlight Part + Clear */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-1.5 bg-gray-50/60 border-b border-gray-200 text-[11px]">
        {/* Text Color */}
        <div className="flex items-center gap-1.5 flex-wrap">
          <span className="flex items-center gap-1 font-semibold text-gray-600">
            <Palette className="w-3.5 h-3.5 text-gray-500" />
            Text Colour:
          </span>
          <input
            type="color"
            value={textColor}
            onMouseDown={saveSelection}
            onFocus={saveSelection}
            onChange={(e) => handleTextColorChange(e.target.value)}
            disabled={mode !== 'visual'}
            className="w-6 h-5 p-0 border border-gray-300 rounded cursor-pointer"
            title="Pick Custom Text Colour"
          />
          {TEXT_COLOR_PRESETS.map((c) => (
            <button
              key={c}
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => handleTextColorChange(c)}
              disabled={mode !== 'visual'}
              className="w-4 h-4 rounded-full border border-gray-300 hover:scale-110 transition-transform"
              style={{ backgroundColor: c }}
              title={`Set Text Colour ${c}`}
            />
          ))}
        </div>

        {/* Highlight Color */}
        <div className="flex items-center gap-1.5 flex-wrap">
          <span className="flex items-center gap-1 font-semibold text-gray-600">
            <Highlighter className="w-3.5 h-3.5 text-amber-600" />
            Highlight:
          </span>
          <input
            type="color"
            value={highlightColor === 'transparent' ? '#fef08a' : highlightColor}
            onMouseDown={saveSelection}
            onFocus={saveSelection}
            onChange={(e) => handleHighlightChange(e.target.value)}
            disabled={mode !== 'visual'}
            className="w-6 h-5 p-0 border border-gray-300 rounded cursor-pointer"
            title="Pick Custom Highlight Colour"
          />
          {HIGHLIGHT_PRESETS.map((h) => (
            <button
              key={h.color}
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => handleHighlightChange(h.color)}
              disabled={mode !== 'visual'}
              className={`h-4 rounded border border-gray-300 hover:scale-105 transition-transform flex items-center justify-center ${
                h.color === 'transparent' ? 'px-1.5 text-[9px] font-bold bg-white text-gray-600' : 'w-4 rounded-full'
              }`}
              style={h.color !== 'transparent' ? { backgroundColor: h.color } : undefined}
              title={h.label}
            >
              {h.color === 'transparent' ? 'None' : ''}
            </button>
          ))}

          <span className="h-4 w-px bg-gray-300 mx-0.5" />

          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => runExecCommand('removeFormat', null, { useCss: false })}
            disabled={mode !== 'visual'}
            className="px-1.5 py-0.5 rounded border border-gray-300 bg-white hover:bg-gray-100 text-gray-600 flex items-center gap-1"
            title="Clear Formatting on Selected Text"
          >
            <RemoveFormatting className="w-3 h-3" />
            <span>Clear</span>
          </button>
        </div>
      </div>

      {/* Editor Surface */}
      {mode === 'visual' ? (
        <div
          ref={editorRef}
          contentEditable
          suppressContentEditableWarning
          onInput={handleInput}
          onKeyUp={saveSelection}
          onMouseUp={saveSelection}
          data-placeholder={placeholder}
          className="announcement-rich-content w-full p-3.5 text-sm leading-relaxed focus:outline-none min-h-[140px] max-h-80 overflow-y-auto bg-white text-gray-900 empty:before:content-[attr(data-placeholder)] empty:before:text-gray-400 empty:before:pointer-events-none"
        />
      ) : (
        <div className="p-4 min-h-[140px] max-h-80 overflow-y-auto bg-gray-50/70">
          {value && value.trim() ? (
            <AnnouncementRichContent html={value} />
          ) : (
            <p className="text-gray-400 italic text-xs text-center py-6">
              Nothing typed yet. Switch to Edit to compose formatted text.
            </p>
          )}
        </div>
      )}
    </div>
  );
}
