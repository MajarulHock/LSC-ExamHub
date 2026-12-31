// ============================================================
// LSC ExamHub - Pure JS Question Formatter & Nested LaTeX Engine
// Supports balanced nested braces (\frac{\sqrt{x^2+1}}{a+b}),
// binomials, nth roots, superscripts/subscripts, chemistry equations,
// Markdown tables, and strict XSS sanitization.
// ============================================================

const MATH_SYMBOL_MAP = {
  '\\leftrightarrow': '↔',
  '\\rightarrow': '→',
  '\\leftarrow': '←',
  '\\Rightarrow': '⇒',
  '\\subseteq': '⊆',
  '\\supseteq': '⊇',
  '\\notin': '∉',
  '\\approx': '≈',
  '\\propto': '∝',
  '\\therefore': '∴',
  '\\because': '∵',
  '\\parallel': '∥',
  '\\partial': '∂',
  '\\lambda': 'λ',
  '\\forall': '∀',
  '\\exists': '∃',
  '\\subset': '⊂',
  '\\supset': '⊃',
  '\\infty': '∞',
  '\\alpha': 'α',
  '\\gamma': 'γ',
  '\\delta': 'δ',
  '\\Delta': 'Δ',
  '\\theta': 'θ',
  '\\sigma': 'σ',
  '\\Sigma': 'Σ',
  '\\omega': 'ω',
  '\\Omega': 'Ω',
  '\\nabla': '∇',
  '\\angle': '∠',
  '\\times': '×',
  '\\equiv': '≡',
  '\\beta': 'β',
  '\\zeta': 'ζ',
  '\\eta': 'η',
  '\\rho': 'ρ',
  '\\tau': 'τ',
  '\\phi': 'φ',
  '\\psi': 'ψ',
  '\\cdot': '·',
  '\\perp': '⊥',
  '\\circ': '°',
  '\\leq': '≤',
  '\\geq': '≥',
  '\\neq': '≠',
  '\\div': '÷',
  '\\sum': '∑',
  '\\int': '∫',
  '\\cup': '∪',
  '\\cap': '∩',
  '\\deg': '°',
  '\\pi': 'π',
  '\\mu': 'μ',
  '\\pm': '±',
  '\\in': '∈',
  '\\to': '→',
};

const SORTED_SYMBOL_ENTRIES = Object.entries(MATH_SYMBOL_MAP).sort(
  (a, b) => b[0].length - a[0].length
);

function escapeMathHtml(raw) {
  return String(raw || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function readBracedGroup(str, openBraceIdx) {
  if (str[openBraceIdx] !== '{') return null;
  let depth = 0;
  for (let i = openBraceIdx; i < str.length; i++) {
    if (str[i] === '{') depth++;
    else if (str[i] === '}') {
      depth--;
      if (depth === 0) {
        return { content: str.slice(openBraceIdx + 1, i), endIdx: i };
      }
    }
  }
  return null;
}

function skipWs(str, idx) {
  let i = idx;
  while (i < str.length && /\s/.test(str[i])) i++;
  return i;
}

function transformMathTree(rawExpr) {
  let out = '';
  let i = 0;
  const src = String(rawExpr || '');

  while (i < src.length) {
    if (src.startsWith('\\frac', i) || src.startsWith('\\dfrac', i) || src.startsWith('\\tfrac', i)) {
      const cmdLen = src.startsWith('\\frac', i) ? 5 : 6;
      const g1 = readBracedGroup(src, skipWs(src, i + cmdLen));
      if (g1) {
        const g2 = readBracedGroup(src, skipWs(src, g1.endIdx + 1));
        if (g2) {
          out += `<span class="math-frac"><span class="math-num">${transformMathTree(g1.content)}</span><span class="math-den">${transformMathTree(g2.content)}</span></span>`;
          i = g2.endIdx + 1;
          continue;
        }
      }
    }

    if (src.startsWith('\\binom', i)) {
      const g1 = readBracedGroup(src, skipWs(src, i + 6));
      if (g1) {
        const g2 = readBracedGroup(src, skipWs(src, g1.endIdx + 1));
        if (g2) {
          out += `<span class="math-binom inline-flex items-center align-middle"><span class="text-base leading-none">(</span><span class="math-frac"><span class="math-num">${transformMathTree(g1.content)}</span><span class="math-den">${transformMathTree(g2.content)}</span></span><span class="text-base leading-none">)</span></span>`;
          i = g2.endIdx + 1;
          continue;
        }
      }
    }

    if (src.startsWith('\\sqrt', i)) {
      let cursor = skipWs(src, i + 5);
      let rootSup = '';
      if (src[cursor] === '[') {
        const closeBracket = src.indexOf(']', cursor + 1);
        if (closeBracket !== -1) {
          rootSup = `<sup class="text-[0.65em] mr-0.5">${transformMathTree(src.slice(cursor + 1, closeBracket))}</sup>`;
          cursor = skipWs(src, closeBracket + 1);
        }
      }
      const grp = readBracedGroup(src, cursor);
      if (grp) {
        out += `<span class="math-sqrt">${rootSup}&radic;<span class="math-radicand">${transformMathTree(grp.content)}</span></span>`;
        i = grp.endIdx + 1;
        continue;
      }
    }

    const textCmd = ['\\text', '\\mathrm', '\\mathbf', '\\operatorname'].find((c) => src.startsWith(c, i));
    if (textCmd) {
      const grp = readBracedGroup(src, skipWs(src, i + textCmd.length));
      if (grp) {
        const inner = transformMathTree(grp.content);
        out += textCmd === '\\mathbf' ? `<b>${inner}</b>` : `<span class="not-italic font-sans">${inner}</span>`;
        i = grp.endIdx + 1;
        continue;
      }
    }

    const accentCmd = ['\\vec', '\\bar', '\\hat'].find((c) => src.startsWith(c, i));
    if (accentCmd) {
      const grp = readBracedGroup(src, skipWs(src, i + accentCmd.length));
      if (grp) {
        const accentChar = accentCmd === '\\vec' ? '&#8407;' : accentCmd === '\\bar' ? '&#772;' : '&#770;';
        out += `<span class="inline-block">${transformMathTree(grp.content)}${accentChar}</span>`;
        i = grp.endIdx + 1;
        continue;
      }
    }

    let matchedSym = null;
    for (const [cmd, ch] of SORTED_SYMBOL_ENTRIES) {
      if (src.startsWith(cmd, i)) {
        const nextChar = src[i + cmd.length];
        if (!nextChar || !/[A-Za-z]/.test(nextChar)) {
          matchedSym = [cmd, ch];
          break;
        }
      }
    }
    if (matchedSym) {
      out += matchedSym[1];
      i += matchedSym[0].length;
      continue;
    }

    if (src[i] === '^' || src[i] === '_') {
      const tag = src[i] === '^' ? 'sup' : 'sub';
      const nextIdx = skipWs(src, i + 1);
      if (src[nextIdx] === '{') {
        const grp = readBracedGroup(src, nextIdx);
        if (grp) {
          out += `<${tag}>${transformMathTree(grp.content)}</${tag}>`;
          i = grp.endIdx + 1;
          continue;
        }
      } else {
        const tokenMatch = src.slice(nextIdx).match(/^(\\[A-Za-z]+|[A-Za-z0-9+\-]+)/);
        if (tokenMatch) {
          out += `<${tag}>${transformMathTree(tokenMatch[1])}</${tag}>`;
          i = nextIdx + tokenMatch[1].length;
          continue;
        }
      }
    }

    out += escapeMathHtml(src[i]);
    i += 1;
  }

  return out;
}

export function renderMathSegment(rawExpr) {
  const rendered = transformMathTree(String(rawExpr || '').trim());
  return `<span class="math-expr">${rendered}</span>`;
}

export function formatQuestionHtml(rawText) {
  if (!rawText) return '';
  let str = String(rawText);

  str = str.replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, '');
  str = str.replace(/<iframe\b[^<]*(?:(?!<\/iframe>)<[^<]*)*<\/iframe>/gi, '');
  str = str.replace(/<object\b[^<]*(?:(?!<\/object>)<[^<]*)*<\/object>/gi, '');
  str = str.replace(/<embed\b[^<]*(?:(?!<\/embed>)<[^<]*)*<\/embed>/gi, '');
  str = str.replace(/\son\w+\s*=\s*(?:'[^']*'|"[^"]*"|[^\s>]+)/gi, '');
  str = str.replace(/href\s*=\s*['"]javascript:[^'"]*['"]/gi, '');

  str = str.replace(/\$\$([\s\S]+?)\$\$/g, (_, inner) => `<div class="my-1.5 text-center">${renderMathSegment(inner)}</div>`);
  str = str.replace(/\\\[([\s\S]+?)\\\]/g, (_, inner) => `<div class="my-1.5 text-center">${renderMathSegment(inner)}</div>`);
  str = str.replace(/\\\((.+?)\\\)/g, (_, inner) => renderMathSegment(inner));
  str = str.replace(/\$([^$\n]+?)\$/g, (_, inner) => renderMathSegment(inner));

  str = str.replace(/\*\*(.*?)\*\*/g, '<b>$1</b>');
  str = str.replace(/(?<!\*)\*(?!\*)(.*?)(?<!\*)\*(?!\*)/g, '<i>$1</i>');

  const mdTablePattern = /(\|[^\n]+\|\r?\n\|(?:\s*:?-+:?\s*\|)+\r?\n(?:\|[^\n]+\|\r?\n?)+)/g;
  str = str.replace(mdTablePattern, (match) => {
    const rawLines = match.trim().split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    if (rawLines.length < 2) return match;
    const headerCells = rawLines[0].split('|').slice(1, -1).map((c) => c.trim());
    const dataRows = rawLines.slice(2);
    let tableHtml = '<div class="table-responsive-wrapper my-2.5 overflow-x-auto rounded-lg border border-gray-300 shadow-sm"><table class="exam-table w-full text-xs text-left border-collapse"><thead><tr class="bg-gray-100/90 text-gray-800 font-bold border-b border-gray-300">';
    headerCells.forEach((h) => {
      tableHtml += `<th class="px-3 py-2 border-r border-gray-300 last:border-r-0">${h}</th>`;
    });
    tableHtml += '</tr></thead><tbody class="divide-y divide-gray-200 bg-white">';
    dataRows.forEach((row) => {
      const cells = row.split('|').slice(1, -1).map((c) => c.trim());
      tableHtml += '<tr class="hover:bg-gray-50/80 transition-colors">';
      cells.forEach((c) => {
        tableHtml += `<td class="px-3 py-2 border-r border-gray-200 last:border-r-0 text-gray-700">${c}</td>`;
      });
      tableHtml += '</tr>';
    });
    tableHtml += '</tbody></table></div>';
    return tableHtml;
  });

  str = str.replace(/(<div class="table-responsive-wrapper[^>]*>)?(<table[\s\S]*?<\/table>)(<\/div>)?/gi, (match, openWrapper, tableHtml) => {
    let enhanced = tableHtml;
    if (!enhanced.includes('exam-table')) {
      enhanced = enhanced.replace(/<table/i, '<table class="exam-table w-full text-xs text-left border-collapse"');
    }
    return `<div class="table-responsive-wrapper my-2.5 overflow-x-auto rounded-lg border border-gray-300 shadow-sm">${enhanced}</div>`;
  });

  if (!str.includes('<div class="table-responsive-wrapper')) {
    str = str.replace(/\r?\n/g, '<br />');
  } else {
    const parts = str.split(/(<div class="table-responsive-wrapper[\s\S]*?<\/div>)/gi);
    str = parts
      .map((part) => {
        if (!part) return '';
        if (part.startsWith('<div class="table-responsive-wrapper')) return part;
        return part.replace(/\r?\n/g, '<br />');
      })
      .join('');
  }

  return str;
}

export function stripToPlainText(rawText) {
  if (!rawText) return '';
  let str = String(rawText);
  str = str.replace(/<table[\s\S]*?<\/table>/gi, ' [Table] ');
  str = str.replace(/\|[^\n]+\|\r?\n\|(?:\s*:?-+:?\s*\|)+\r?\n(?:\|[^\n]+\|\r?\n?)+/g, ' [Table] ');
  str = str.replace(/\$\$?([^$\n]+?)\$\$?/g, '$1');
  str = str.replace(/\\\((.+?)\\\)/g, '$1');
  str = str.replace(/<\/?[^>]+(>|$)/g, ' ');
  return str.replace(/\s+/g, ' ').trim();
}
