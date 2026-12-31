'use client';

import React, { useState, useRef, useEffect, useCallback } from 'react';
import { Bold, Italic, Underline, Superscript, Subscript, Sigma, Table as TableIcon, Eye, Edit3, Code, X, Plus } from 'lucide-react';
import FormattedQuestionText from './FormattedQuestionText';

/**
 * QuestionRichEditor
 * Rich WYSIWYG editor supporting Visual formatting (normal bold, underline, italic, and editable tables),
 * as well as raw HTML Tags view and Live Preview.
 */
export default function QuestionRichEditor({
  value = '',
  onChange,
  placeholder = 'Type question statement here...',
  rows = 4,
  required = false,
  id,
  className = '',
}) {
  const [mode, setMode] = useState('visual'); // 'visual' | 'code' | 'preview'
  const [showTableModal, setShowTableModal] = useState(false);
  const [showMathMenu, setShowMathMenu] = useState(false);
  const [tableRows, setTableRows] = useState(2);
  const [tableCols, setTableCols] = useState(2);
  const [includeHeader, setIncludeHeader] = useState(true);

  const visualEditorRef = useRef(null);
  const codeTextareaRef = useRef(null);
  const isInternalChangeRef = useRef(false);

  // Synchronize external value to visual editor when changed externally
  useEffect(() => {
    if (visualEditorRef.current) {
      if (isInternalChangeRef.current) {
        isInternalChangeRef.current = false;
        return;
      }
      if (visualEditorRef.current.innerHTML !== value) {
        visualEditorRef.current.innerHTML = value || '';
      }
    }
  }, [value, mode]);

  const emitChange = useCallback((newHtml) => {
    isInternalChangeRef.current = true;
    if (onChange) onChange(newHtml);
  }, [onChange]);

  // Handle user typing inside visual editor
  const handleVisualInput = () => {
    if (visualEditorRef.current) {
      const html = visualEditorRef.current.innerHTML;
      emitChange(html);
    }
  };

  /**
   * Formatting actions in Visual mode vs Code mode
   */
  const handleBold = () => {
    if (mode === 'visual' && visualEditorRef.current) {
      visualEditorRef.current.focus();
      document.execCommand('bold', false, null);
      handleVisualInput();
    } else if (mode === 'code' && codeTextareaRef.current) {
      wrapCodeSelection('<b>', '</b>', 'Bold Text');
    }
  };

  const handleUnderline = () => {
    if (mode === 'visual' && visualEditorRef.current) {
      visualEditorRef.current.focus();
      document.execCommand('underline', false, null);
      handleVisualInput();
    } else if (mode === 'code' && codeTextareaRef.current) {
      wrapCodeSelection('<u>', '</u>', 'Underlined Text');
    }
  };

  const handleItalic = () => {
    if (mode === 'visual' && visualEditorRef.current) {
      visualEditorRef.current.focus();
      document.execCommand('italic', false, null);
      handleVisualInput();
    } else if (mode === 'code' && codeTextareaRef.current) {
      wrapCodeSelection('<i>', '</i>', 'Italic Text');
    }
  };

  const handleSuperscript = () => {
    if (mode === 'visual' && visualEditorRef.current) {
      visualEditorRef.current.focus();
      document.execCommand('superscript', false, null);
      handleVisualInput();
    } else if (mode === 'code' && codeTextareaRef.current) {
      wrapCodeSelection('<sup>', '</sup>', '2');
    }
  };

  const handleSubscript = () => {
    if (mode === 'visual' && visualEditorRef.current) {
      visualEditorRef.current.focus();
      document.execCommand('subscript', false, null);
      handleVisualInput();
    } else if (mode === 'code' && codeTextareaRef.current) {
      wrapCodeSelection('<sub>', '</sub>', '2');
    }
  };

  const insertSnippet = (snippet) => {
    if (mode === 'visual' && visualEditorRef.current) {
      visualEditorRef.current.focus();
      document.execCommand('insertText', false, snippet);
      handleVisualInput();
    } else if (mode === 'code' && codeTextareaRef.current) {
      const textarea = codeTextareaRef.current;
      const start = textarea.selectionStart ?? value.length;
      const end = textarea.selectionEnd ?? value.length;
      const nextVal = value.substring(0, start) + snippet + value.substring(end);
      emitChange(nextVal);
      setTimeout(() => {
        textarea.focus();
        textarea.setSelectionRange(start + snippet.length, start + snippet.length);
      }, 10);
    } else {
      emitChange((value || '') + snippet);
    }
    setShowMathMenu(false);
  };

  const wrapCodeSelection = (openTag, closeTag, defaultText = 'Text') => {
    const textarea = codeTextareaRef.current;
    if (!textarea) return;
    const start = textarea.selectionStart ?? 0;
    const end = textarea.selectionEnd ?? 0;
    const selected = value.substring(start, end);
    const rep = selected ? `${openTag}${selected}${closeTag}` : `${openTag}${defaultText}${closeTag}`;
    const nextVal = value.substring(0, start) + rep + value.substring(end);
    emitChange(nextVal);
    setTimeout(() => {
      textarea.focus();
      const s = start + openTag.length;
      const e = s + (selected ? selected.length : defaultText.length);
      textarea.setSelectionRange(s, e);
    }, 10);
  };

  const switchMode = (newMode) => {
    if (newMode === mode) return;
    if (mode === 'visual' && visualEditorRef.current) {
      emitChange(visualEditorRef.current.innerHTML);
    } else if (mode === 'code' && codeTextareaRef.current) {
      emitChange(codeTextareaRef.current.value);
    }
    setMode(newMode);
  };

  /**
   * Insert Table (builds full HTML table with styled classes and editable cells)
   */
  const handleInsertTable = () => {
    const numRows = Math.max(1, Math.min(15, parseInt(tableRows, 10) || 2));
    const numCols = Math.max(1, Math.min(8, parseInt(tableCols, 10) || 2));

    let html = '<table class="exam-table w-full border border-gray-300 text-xs text-left border-collapse my-2">\n';
    if (includeHeader) {
      html += '  <thead>\n    <tr class="bg-gray-100">\n';
      for (let c = 1; c <= numCols; c++) {
        html += `      <th class="border border-gray-300 px-3 py-2 font-bold text-gray-800">Header ${c}</th>\n`;
      }
      html += '    </tr>\n  </thead>\n';
    }

    html += '  <tbody>\n';
    for (let r = 1; r <= numRows; r++) {
      html += '    <tr class="border-b border-gray-200 hover:bg-gray-50">\n';
      for (let c = 1; c <= numCols; c++) {
        html += `      <td class="border border-gray-300 px-3 py-2 text-gray-700">Item ${r}.${c}</td>\n`;
      }
      html += '    </tr>\n';
    }
    html += '  </tbody>\n</table>\n<p><br></p>\n';

    if (mode === 'visual' && visualEditorRef.current) {
      visualEditorRef.current.focus();
      // Insert HTML at current caret position inside contentEditable
      const sel = window.getSelection();
      if (sel && sel.rangeCount > 0 && visualEditorRef.current.contains(sel.anchorNode)) {
        const range = sel.getRangeAt(0);
        range.deleteContents();
        const wrapper = document.createElement('div');
        wrapper.innerHTML = html;
        const frag = document.createDocumentFragment();
        let node, lastNode;
        while ((node = wrapper.firstChild)) {
          lastNode = frag.appendChild(node);
        }
        range.insertNode(frag);
        if (lastNode) {
          range.setStartAfter(lastNode);
          range.collapse(true);
          sel.removeAllRanges();
          sel.addRange(range);
        }
      } else {
        visualEditorRef.current.innerHTML += html;
      }
      handleVisualInput();
    } else if (mode === 'code' && codeTextareaRef.current) {
      const textarea = codeTextareaRef.current;
      const start = textarea.selectionStart ?? value.length;
      const end = textarea.selectionEnd ?? value.length;
      const nextVal = value.substring(0, start) + html + value.substring(end);
      emitChange(nextVal);
    } else {
      // Default append
      emitChange((value || '') + '\n' + html);
    }

    setShowTableModal(false);
  };

  /**
   * Keyboard shortcuts for Bold, Underline, Italic
   */
  const handleKeyDown = (e) => {
    if (e.ctrlKey || e.metaKey) {
      const k = e.key.toLowerCase();
      if (k === 'b') {
        e.preventDefault();
        handleBold();
      } else if (k === 'u') {
        e.preventDefault();
        handleUnderline();
      } else if (k === 'i') {
        e.preventDefault();
        handleItalic();
      }
    }
  };

  return (
    <div className={`rounded-xl border border-gray-300 bg-white shadow-xs focus-within:ring-2 focus-within:ring-emerald-500/30 focus-within:border-emerald-600 transition-all ${className}`}>
      {/* Editor Top Toolbar */}
      <div className="flex items-center justify-between px-3 py-2 bg-gray-50/90 border-b border-gray-200 select-none flex-wrap gap-2">
        <div className="flex items-center gap-1.5 flex-wrap">
          {/* Bold Button */}
          <button
            type="button"
            onClick={handleBold}
            disabled={mode === 'preview'}
            title="Bold (Ctrl+B)"
            className="p-1.5 rounded-md hover:bg-gray-200 text-gray-700 active:bg-gray-300 transition-colors disabled:opacity-40 disabled:cursor-not-allowed flex items-center justify-center font-bold text-xs"
          >
            <Bold className="w-3.5 h-3.5" />
          </button>

          {/* Underline Button */}
          <button
            type="button"
            onClick={handleUnderline}
            disabled={mode === 'preview'}
            title="Underline (Ctrl+U)"
            className="p-1.5 rounded-md hover:bg-gray-200 text-gray-700 active:bg-gray-300 transition-colors disabled:opacity-40 disabled:cursor-not-allowed flex items-center justify-center text-xs"
          >
            <Underline className="w-3.5 h-3.5" />
          </button>

          {/* Italic Button */}
          <button
            type="button"
            onClick={handleItalic}
            disabled={mode === 'preview'}
            title="Italic (Ctrl+I)"
            className="p-1.5 rounded-md hover:bg-gray-200 text-gray-700 active:bg-gray-300 transition-colors disabled:opacity-40 disabled:cursor-not-allowed flex items-center justify-center text-xs"
          >
            <Italic className="w-3.5 h-3.5" />
          </button>

          {/* Superscript & Subscript Buttons */}
          <button
            type="button"
            onClick={handleSuperscript}
            disabled={mode === 'preview'}
            title="Superscript (x²)"
            className="p-1.5 rounded-md hover:bg-gray-200 text-gray-700 active:bg-gray-300 transition-colors disabled:opacity-40 disabled:cursor-not-allowed flex items-center justify-center text-xs"
          >
            <Superscript className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={handleSubscript}
            disabled={mode === 'preview'}
            title="Subscript (H₂O)"
            className="p-1.5 rounded-md hover:bg-gray-200 text-gray-700 active:bg-gray-300 transition-colors disabled:opacity-40 disabled:cursor-not-allowed flex items-center justify-center text-xs"
          >
            <Subscript className="w-3.5 h-3.5" />
          </button>

          {/* Math & Scientific Equation Picker */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setShowMathMenu((v) => !v)}
              disabled={mode === 'preview'}
              title="Insert Scientific Symbols or LaTeX Equation ($...$)"
              className="px-2 py-1 rounded-md text-xs font-semibold flex items-center gap-1 transition-colors bg-white hover:bg-gray-100 text-gray-800 border border-gray-300 disabled:opacity-40"
            >
              <Sigma className="w-3.5 h-3.5 text-emerald-700" />
              <span>Math</span>
            </button>
            {showMathMenu && mode !== 'preview' && (
              <div className="absolute left-0 top-full mt-1.5 z-30 w-64 bg-white border border-gray-200 rounded-xl shadow-lg p-2.5 space-y-2">
                <p className="text-[10px] font-bold text-gray-500 uppercase">Scientific Symbols</p>
                <div className="grid grid-cols-6 gap-1">
                  {['π', '√', '∑', '∫', 'θ', 'α', 'β', 'Δ', 'Ω', '±', '×', '÷', '≤', '≥', '≠', '≈', '→', '°'].map((sym) => (
                    <button
                      key={sym}
                      type="button"
                      onClick={() => insertSnippet(sym)}
                      className="h-7 rounded border border-gray-200 hover:bg-emerald-50 hover:border-emerald-300 font-bold text-xs text-gray-800"
                    >
                      {sym}
                    </button>
                  ))}
                </div>
                <p className="text-[10px] font-bold text-gray-500 uppercase pt-1 border-t border-gray-100">Quick Formulas</p>
                <div className="grid grid-cols-2 gap-1 text-[10px]">
                  <button
                    type="button"
                    onClick={() => insertSnippet('$\\frac{a}{b}$')}
                    className="px-2 py-1 rounded bg-emerald-50 hover:bg-emerald-100 text-emerald-900 font-mono text-left"
                  >
                    Fraction a/b
                  </button>
                  <button
                    type="button"
                    onClick={() => insertSnippet('$\\sqrt{x}$')}
                    className="px-2 py-1 rounded bg-emerald-50 hover:bg-emerald-100 text-emerald-900 font-mono text-left"
                  >
                    Square Root
                  </button>
                  <button
                    type="button"
                    onClick={() => insertSnippet('$x^{2} + y^{2}$')}
                    className="px-2 py-1 rounded bg-emerald-50 hover:bg-emerald-100 text-emerald-900 font-mono text-left"
                  >
                    Power x²+y²
                  </button>
                  <button
                    type="button"
                    onClick={() => insertSnippet('$\\frac{\\sqrt{x^{2}+1}}{a+b}$')}
                    className="px-2 py-1 rounded bg-emerald-50 hover:bg-emerald-100 text-emerald-900 font-mono text-left"
                  >
                    Nested √/Frac
                  </button>
                  <button
                    type="button"
                    onClick={() => insertSnippet('$\\binom{n}{k}$')}
                    className="px-2 py-1 rounded bg-emerald-50 hover:bg-emerald-100 text-emerald-900 font-mono text-left"
                  >
                    Binomial C(n,k)
                  </button>
                  <button
                    type="button"
                    onClick={() => insertSnippet('$\\sqrt[3]{x}$')}
                    className="px-2 py-1 rounded bg-emerald-50 hover:bg-emerald-100 text-emerald-900 font-mono text-left"
                  >
                    nth Root ∛x
                  </button>
                  <button
                    type="button"
                    onClick={() => insertSnippet('$2H_{2} + O_{2} \\rightarrow 2H_{2}O$')}
                    className="px-2 py-1 rounded bg-emerald-50 hover:bg-emerald-100 text-emerald-900 font-mono text-left"
                  >
                    Chem Reaction
                  </button>
                </div>
              </div>
            )}
          </div>

          <span className="w-px h-4 bg-gray-300 mx-1" />

          {/* Insert Table Button */}
          <button
            type="button"
            onClick={() => setShowTableModal(true)}
            disabled={mode === 'preview'}
            title="Insert Table into Question Statement"
            className="px-2.5 py-1 rounded-md text-xs font-semibold flex items-center gap-1.5 transition-colors bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-300/80 disabled:opacity-40"
          >
            <TableIcon className="w-3.5 h-3.5 text-emerald-700" />
            <span>Insert Table</span>
          </button>
        </div>

        {/* View Switcher: Visual (Normal) | HTML Tags | Live Preview */}
        <div className="flex items-center bg-gray-200/80 p-0.5 rounded-lg text-[11px]">
          <button
            type="button"
            onClick={() => switchMode('visual')}
            className={`px-2.5 py-1 rounded-md font-semibold flex items-center gap-1 transition-all ${
              mode === 'visual'
                ? 'bg-white text-gray-900 shadow-xs'
                : 'text-gray-600 hover:text-gray-900'
            }`}
            title="Visual WYSIWYG mode — displays text and tables normally as formatted"
          >
            <Edit3 className="w-3 h-3 text-emerald-700" />
            <span>Normal View</span>
          </button>

          <button
            type="button"
            onClick={() => switchMode('code')}
            className={`px-2.5 py-1 rounded-md font-semibold flex items-center gap-1 transition-all ${
              mode === 'code'
                ? 'bg-white text-gray-900 shadow-xs'
                : 'text-gray-600 hover:text-gray-900'
            }`}
            title="HTML Tags mode — view and edit raw tags like <b>, <u>, <table>"
          >
            <Code className="w-3 h-3 text-blue-700" />
            <span>&lt;&gt; Tag Form</span>
          </button>

          <button
            type="button"
            onClick={() => switchMode('preview')}
            className={`px-2.5 py-1 rounded-md font-semibold flex items-center gap-1 transition-all ${
              mode === 'preview'
                ? 'bg-white text-emerald-800 shadow-xs'
                : 'text-gray-600 hover:text-gray-900'
            }`}
            title="Final student-facing exam preview"
          >
            <Eye className="w-3 h-3" />
            <span>Preview</span>
          </button>
        </div>
      </div>

      {/* Editor Body */}
      {mode === 'visual' ? (
        <div
          ref={visualEditorRef}
          contentEditable
          suppressContentEditableWarning
          onInput={handleVisualInput}
          onKeyDown={handleKeyDown}
          id={id}
          data-placeholder={placeholder}
          className="question-formatted-content w-full p-3.5 text-xs leading-relaxed focus:outline-none min-h-[120px] max-h-96 overflow-y-auto bg-white text-gray-900 empty:before:content-[attr(data-placeholder)] empty:before:text-gray-400 empty:before:pointer-events-none"
        />
      ) : mode === 'code' ? (
        <textarea
          ref={codeTextareaRef}
          rows={rows}
          required={required}
          placeholder={placeholder}
          value={value}
          onChange={(e) => emitChange(e.target.value)}
          onKeyDown={handleKeyDown}
          className="w-full p-3 text-xs font-mono leading-relaxed focus:outline-none bg-gray-50 text-gray-900 resize-y"
        />
      ) : (
        <div className="p-3.5 text-xs min-h-[120px] max-h-96 overflow-y-auto bg-gray-50/50">
          {value && value.trim() ? (
            <FormattedQuestionText text={value} />
          ) : (
            <p className="text-gray-400 italic text-center py-4">
              Enter question text above to see live preview with formatting and tables.
            </p>
          )}
        </div>
      )}

      {/* Footer Hint */}
      <div className="px-3 py-1.5 bg-gray-50 border-t border-gray-100 flex items-center justify-between text-[10px] text-gray-500">
        <span>
          {mode === 'visual'
            ? 'Normal WYSIWYG mode active: bold, underline, italic, and tables display as normal formatted content.'
            : mode === 'code'
            ? 'Tag Form active: raw HTML tags (<b>, <u>, <i>, <table>) are visible for direct editing.'
            : 'Preview mode active: showing final student perspective.'}
        </span>
        <span className="font-mono">{value ? value.length : 0} chars</span>
      </div>

      {/* FIXED CENTERING MODAL: CONFIGURE & INSERT TABLE (NEVER CLIPPED) */}
      {showTableModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Configure and Insert Table"
          tabIndex={-1}
          onKeyDown={(e) => {
            if (e.key === 'Escape') {
              e.stopPropagation();
              setShowTableModal(false);
            }
          }}
          onClick={() => setShowTableModal(false)}
          className="fixed inset-0 z-[9999] flex items-center justify-center p-4 bg-slate-900/55 backdrop-blur-xs animate-in fade-in overscroll-contain"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-2xl shadow-2xl border border-gray-200 p-5 w-full max-w-sm animate-in fade-in zoom-in-95"
          >
            <div className="flex items-center justify-between pb-3 border-b border-gray-100 mb-3.5">
              <span className="font-bold text-gray-900 flex items-center gap-2 text-sm">
                <TableIcon className="w-4 h-4 text-emerald-700" />
                Configure &amp; Insert Table
              </span>
              <button
                type="button"
                aria-label="Close table configuration"
                title="Close (Esc)"
                onClick={() => setShowTableModal(false)}
                className="w-8 h-8 inline-flex items-center justify-center text-gray-500 hover:text-red-600 hover:bg-red-50 border border-gray-200 rounded-lg transition"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3 mb-3">
              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">
                  Rows (Data)
                </label>
                <input
                  type="number"
                  autoFocus
                  min="1"
                  max="15"
                  value={tableRows}
                  onChange={(e) => setTableRows(e.target.value)}
                  className="w-full p-2 border border-gray-300 rounded-lg text-xs font-bold focus:outline-none focus:ring-2 focus:ring-emerald-600 bg-white"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">
                  Columns
                </label>
                <input
                  type="number"
                  min="1"
                  max="8"
                  value={tableCols}
                  onChange={(e) => setTableCols(e.target.value)}
                  className="w-full p-2 border border-gray-300 rounded-lg text-xs font-bold focus:outline-none focus:ring-2 focus:ring-emerald-600 bg-white"
                />
              </div>
            </div>

            <label className="flex items-center gap-2 mb-4 text-xs text-gray-700 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={includeHeader}
                onChange={(e) => setIncludeHeader(e.target.checked)}
                className="rounded text-emerald-600 focus:ring-emerald-500 w-4 h-4"
              />
              <span className="font-medium">Include column headers row</span>
            </label>

            <div className="flex items-center gap-2 pt-3 border-t border-gray-100">
              <button
                type="button"
                onClick={() => setShowTableModal(false)}
                className="flex-1 py-2 border border-gray-300 hover:bg-gray-100 text-gray-700 rounded-lg font-semibold text-xs transition text-center"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleInsertTable}
                className="flex-1 py-2 bg-emerald-700 hover:bg-emerald-800 text-white rounded-lg font-bold text-xs transition flex items-center justify-center gap-1.5 shadow-sm text-center"
              >
                <Plus className="w-4 h-4" />
                <span>Insert Table</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
