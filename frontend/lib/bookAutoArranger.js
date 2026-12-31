// ============================================================
// LSC ExamHub - Academic Books & Materials Auto-Arranger Engine
// Auto-organizes materials and questions into structured Books & Parts
// ============================================================

const PART_COLOR_THEMES = [
  {
    badgeBg: 'bg-emerald-50',
    badgeText: 'text-emerald-800',
    badgeBorder: 'border-emerald-200',
    accentBorder: 'border-emerald-500',
    gradient: 'from-emerald-500/10 via-teal-500/5 to-transparent',
    iconColor: 'text-emerald-700',
    buttonBg: 'bg-emerald-700 hover:bg-emerald-800 text-white',
  },
  {
    badgeBg: 'bg-blue-50',
    badgeText: 'text-blue-800',
    badgeBorder: 'border-blue-200',
    accentBorder: 'border-blue-500',
    gradient: 'from-blue-500/10 via-indigo-500/5 to-transparent',
    iconColor: 'text-blue-700',
    buttonBg: 'bg-blue-700 hover:bg-blue-800 text-white',
  },
  {
    badgeBg: 'bg-purple-50',
    badgeText: 'text-purple-800',
    badgeBorder: 'border-purple-200',
    accentBorder: 'border-purple-500',
    gradient: 'from-purple-500/10 via-pink-500/5 to-transparent',
    iconColor: 'text-purple-700',
    buttonBg: 'bg-purple-700 hover:bg-purple-800 text-white',
  },
  {
    badgeBg: 'bg-amber-50',
    badgeText: 'text-amber-800',
    badgeBorder: 'border-amber-200',
    accentBorder: 'border-amber-500',
    gradient: 'from-amber-500/10 via-orange-500/5 to-transparent',
    iconColor: 'text-amber-700',
    buttonBg: 'bg-amber-700 hover:bg-amber-800 text-white',
  },
  {
    badgeBg: 'bg-indigo-50',
    badgeText: 'text-indigo-800',
    badgeBorder: 'border-indigo-200',
    accentBorder: 'border-indigo-500',
    gradient: 'from-indigo-500/10 via-sky-500/5 to-transparent',
    iconColor: 'text-indigo-700',
    buttonBg: 'bg-indigo-700 hover:bg-indigo-800 text-white',
  },
];

/**
 * Extract or derive clean Part information from an item (Material or Question)
 */
function derivePartInfo(item, index, totalItems) {
  const textToScan = `${item.topic || ''} ${item.chapter?.title || ''} ${item.title || item.questionText || ''}`;
  
  // Check for explicit "Part X" pattern
  const partMatch = textToScan.match(/Part\s*(\d+)[:\s-]*(.*)/i);
  if (partMatch) {
    const num = parseInt(partMatch[1], 10);
    const subTitle = partMatch[2]?.trim().split(/[\.\n]/)[0] || item.topic || `Module ${num}`;
    return {
      partNumber: num,
      partKey: `part-${num}`,
      partTitle: `Part ${num}: ${subTitle}`,
      topic: item.topic || subTitle,
    };
  }

  // Check for explicit "Chapter X" pattern
  const chapterMatch = textToScan.match(/Chapter\s*(\d+)[:\s-]*(.*)/i);
  if (chapterMatch) {
    const num = parseInt(chapterMatch[1], 10);
    const subTitle = chapterMatch[2]?.trim().split(/[\.\n]/)[0] || item.topic || `Chapter ${num}`;
    return {
      partNumber: num,
      partKey: `part-${num}`,
      partTitle: `Part ${num}: ${subTitle}`,
      topic: item.topic || subTitle,
    };
  }

  // If topic exists, use topic as distinct part
  if (item.topic && item.topic.trim()) {
    const cleanTopic = item.topic.trim();
    return {
      partNumber: null, // will be mapped by unique topic sequence
      partKey: `topic-${cleanTopic.toLowerCase().replace(/[^a-z0-9]/g, '-')}`,
      partTitle: cleanTopic,
      topic: cleanTopic,
    };
  }

  // Fallback: Group chronologically into balanced parts (3-4 items per part)
  const itemsPerPart = Math.max(2, Math.ceil(totalItems / 3));
  const calculatedPart = Math.floor(index / itemsPerPart) + 1;
  const defaultLabels = [
    'Foundational Principles & Core Concepts',
    'Applied Methodology & Systems Architecture',
    'Advanced Problem Solving & Evaluation',
    'Specialized Topics & Exam Review',
  ];
  const partDesc = defaultLabels[(calculatedPart - 1) % defaultLabels.length];

  return {
    partNumber: calculatedPart,
    partKey: `part-${calculatedPart}`,
    partTitle: `Part ${calculatedPart}: ${partDesc}`,
    topic: partDesc,
  };
}

/**
 * Auto-arrange study materials and student books into Books -> Parts -> Items
 */
export function autoArrangeMaterials(materials = []) {
  if (!materials || materials.length === 0) {
    return { books: [], totalParts: 0, totalItems: 0 };
  }

  // 1. Group by Book (Course or General Curriculum)
  const bookMap = new Map();

  materials.forEach((mat, idx) => {
    const bookTitle = mat.course?.name || 'General Academic Curriculum';
    const bookCode = mat.course?.code || 'GEN-BOOK';
    const bookId = mat.courseId || 0;

    if (!bookMap.has(bookTitle)) {
      bookMap.set(bookTitle, {
        bookId,
        bookCode,
        bookTitle,
        course: mat.course,
        classLevel: mat.classLevel || 'Class 5',
        partsMap: new Map(),
      });
    }

    const book = bookMap.get(bookTitle);
    const partInfo = derivePartInfo(mat, idx, materials.length);

    // Track in partsMap
    const partKey = partInfo.partKey;
    if (!book.partsMap.has(partKey)) {
      book.partsMap.set(partKey, {
        rawPartNumber: partInfo.partNumber,
        partKey,
        partTitle: partInfo.partTitle,
        topic: partInfo.topic,
        items: [],
      });
    }

    book.partsMap.get(partKey).items.push(mat);
  });

  // 2. Format Books and sort Parts sequentially
  let globalPartCount = 0;
  const books = Array.from(bookMap.values()).map((book) => {
    let partIndex = 1;
    const parts = Array.from(book.partsMap.values()).map((p) => {
      const partNumber = (p.rawPartNumber && p.rawPartNumber > 0) ? p.rawPartNumber : partIndex;
      partIndex++;
      globalPartCount++;

      const safeIdx = Math.abs(partNumber - 1) % PART_COLOR_THEMES.length;
      const theme = PART_COLOR_THEMES[safeIdx] || PART_COLOR_THEMES[0];
      const totalSize = p.items.reduce((acc, it) => acc + (it.fileSize || 0), 0);

      // Clean title if not already starting with "Part"
      let displayTitle = p.partTitle;
      if (!displayTitle.toLowerCase().startsWith('part')) {
        displayTitle = `Part ${partNumber}: ${displayTitle}`;
      }

      return {
        partId: `book-${book.bookId}-part-${partNumber}`,
        partNumber,
        partBadge: `PART ${String(partNumber).padStart(2, '0')}`,
        partTitle: displayTitle,
        topic: p.topic,
        items: p.items,
        itemCount: p.items.length,
        totalSizeFormatted: totalSize > 0 ? `${(totalSize / 1024 / 1024).toFixed(1)} MB` : 'Digital Notes',
        theme,
      };
    });

    // Sort parts by partNumber
    parts.sort((a, b) => a.partNumber - b.partNumber);

    return {
      bookId: book.bookId,
      bookCode: book.bookCode,
      bookTitle: book.bookTitle,
      classLevel: book.classLevel,
      course: book.course,
      totalItems: book.partsMap.size > 0 ? parts.reduce((acc, pt) => acc + pt.itemCount, 0) : 0,
      parts,
    };
  });

  return {
    books,
    totalParts: globalPartCount,
    totalItems: materials.length,
  };
}

/**
 * Auto-arrange questions into Question Books -> Parts -> Question Items
 */
export function autoArrangeQuestions(questions = []) {
  if (!questions || questions.length === 0) {
    return { books: [], totalParts: 0, totalItems: 0 };
  }

  // 1. Group by Question Book (Course or Curriculum)
  const bookMap = new Map();

  questions.forEach((q, idx) => {
    const bookTitle = q.course?.name || 'Comprehensive Examination Question Book';
    const bookCode = q.course?.code || 'Q-BOOK';
    const bookId = q.courseId || 0;

    if (!bookMap.has(bookTitle)) {
      bookMap.set(bookTitle, {
        bookId,
        bookCode,
        bookTitle,
        course: q.course,
        classLevel: q.classLevel || 'Class 5',
        partsMap: new Map(),
      });
    }

    const book = bookMap.get(bookTitle);
    const partInfo = derivePartInfo(q, idx, questions.length);

    const partKey = partInfo.partKey;
    if (!book.partsMap.has(partKey)) {
      book.partsMap.set(partKey, {
        rawPartNumber: partInfo.partNumber,
        partKey,
        partTitle: partInfo.partTitle,
        topic: partInfo.topic,
        items: [],
      });
    }

    book.partsMap.get(partKey).items.push(q);
  });

  // 2. Format Parts with marks and question statistics
  let globalPartCount = 0;
  const books = Array.from(bookMap.values()).map((book) => {
    let partIndex = 1;
    const parts = Array.from(book.partsMap.values()).map((p) => {
      const partNumber = (p.rawPartNumber && p.rawPartNumber > 0) ? p.rawPartNumber : partIndex;
      partIndex++;
      globalPartCount++;

      const safeIdx = Math.abs(partNumber - 1) % PART_COLOR_THEMES.length;
      const theme = PART_COLOR_THEMES[safeIdx] || PART_COLOR_THEMES[0];
      const totalMarks = p.items.reduce((acc, q) => acc + parseFloat(q.marks || 1), 0);

      let displayTitle = p.partTitle;
      if (!displayTitle.toLowerCase().startsWith('part')) {
        displayTitle = `Part ${partNumber}: ${displayTitle}`;
      }

      return {
        partId: `qbook-${book.bookId}-part-${partNumber}`,
        partNumber,
        partBadge: `PART ${String(partNumber).padStart(2, '0')}`,
        partTitle: displayTitle,
        topic: p.topic,
        items: p.items,
        itemCount: p.items.length,
        totalMarks: Number(totalMarks.toFixed(1)),
        theme,
      };
    });

    parts.sort((a, b) => a.partNumber - b.partNumber);

    return {
      bookId: book.bookId,
      bookCode: book.bookCode,
      bookTitle: book.bookTitle,
      classLevel: book.classLevel,
      course: book.course,
      totalItems: parts.reduce((acc, pt) => acc + pt.itemCount, 0),
      parts,
    };
  });

  return {
    books,
    totalParts: globalPartCount,
    totalItems: questions.length,
  };
}
