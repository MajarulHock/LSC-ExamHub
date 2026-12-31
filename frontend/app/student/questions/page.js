// ============================================================
// LSC ExamHub - Student Question Books & Practice Bank
// Auto-arranged into Question Books & Divided into Parts in Card Format
// ============================================================

'use client';

import React, { useState, useEffect, useMemo } from 'react';
import api from '../../../lib/api';
import { useAuth } from '../../../context/AuthContext';
import Card from '../../../components/ui/Card';
import Badge from '../../../components/ui/Badge';
import Button from '../../../components/ui/Button';
import FormattedQuestionText from '../../../components/ui/FormattedQuestionText';
import { autoArrangeQuestions } from '../../../lib/bookAutoArranger';
import {
  HelpCircle,
  CheckCircle,
  XCircle,
  Bookmark,
  GraduationCap,
  BookOpen,
  Search,
  RotateCcw,
  Check,
  ChevronDown,
  ChevronUp,
  Layers,
  BookMarked,
  Library,
  Award,
} from 'lucide-react';

export default function StudentQuestionsPage() {
  const { user } = useAuth();
  const [questions, setQuestions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedBookId, setSelectedBookId] = useState('ALL');
  const [selectedPartNumber, setSelectedPartNumber] = useState('ALL');
  const [selectedAnswers, setSelectedAnswers] = useState({});
  const [revealedExplanations, setRevealedExplanations] = useState({});
  const [collapsedParts, setCollapsedParts] = useState({});

  useEffect(() => {
    async function loadQuestions() {
      try {
        const res = await api.get('/questions');
        if (res.success && res.data) {
          setQuestions(res.data);
        }
      } catch (err) {
        console.error('Failed to load student questions:', err);
      } finally {
        setLoading(false);
      }
    }
    loadQuestions();
  }, []);

  const studentClass = user?.classLevel || user?.studentProfile?.classLevel || 'Class 5';
  const studentCourseName = user?.studentProfile?.course?.name || 'Computer Applications';

  const handleSelectOption = (questionId, optionKey) => {
    setSelectedAnswers((prev) => ({
      ...prev,
      [questionId]: optionKey,
    }));
  };

  const toggleExplanation = (questionId) => {
    setRevealedExplanations((prev) => ({
      ...prev,
      [questionId]: !prev[questionId],
    }));
  };

  const togglePartCollapse = (partId) => {
    setCollapsedParts((prev) => ({
      ...prev,
      [partId]: !prev[partId],
    }));
  };

  const handleResetPractice = () => {
    setSelectedAnswers({});
    setRevealedExplanations({});
  };

  // Filter raw questions by search first
  const searchedQuestions = useMemo(() => {
    if (!searchTerm.trim()) return questions;
    const s = searchTerm.toLowerCase();
    return questions.filter((q) => {
      return (
        q.questionText?.toLowerCase().includes(s) ||
        q.questionCode?.toLowerCase().includes(s) ||
        q.topic?.toLowerCase().includes(s) ||
        q.course?.name?.toLowerCase().includes(s)
      );
    });
  }, [questions, searchTerm]);

  // Auto-arrange all matching questions into Question Books and Parts
  const arranged = useMemo(() => {
    return autoArrangeQuestions(searchedQuestions);
  }, [searchedQuestions]);

  // Filter arranged books according to selected filters
  const displayBooks = useMemo(() => {
    let result = arranged.books;
    if (selectedBookId !== 'ALL') {
      result = result.filter((b) => String(b.bookId) === String(selectedBookId));
    }
    if (selectedPartNumber !== 'ALL') {
      result = result.map((b) => ({
        ...b,
        parts: b.parts.filter((p) => String(p.partNumber) === String(selectedPartNumber)),
      })).filter((b) => b.parts.length > 0);
    }
    return result;
  }, [arranged, selectedBookId, selectedPartNumber]);

  // Distinct Part Numbers available across all arranged books
  const availablePartNumbers = useMemo(() => {
    const set = new Set();
    arranged.books.forEach((b) => {
      b.parts.forEach((p) => set.add(p.partNumber));
    });
    return Array.from(set).sort((a, b) => a - b);
  }, [arranged]);

  // Calculate total practice statistics
  const answeredCount = Object.keys(selectedAnswers).length;
  const correctCount = questions.reduce((acc, q) => {
    const selected = selectedAnswers[q.id];
    if (!selected) return acc;
    const correctOpt = q.options?.find((o) => o.isCorrect);
    return correctOpt && correctOpt.optionKey === selected ? acc + 1 : acc;
  }, 0);

  return (
    <div className="space-y-6 max-w-6xl mx-auto">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <BookMarked className="w-6 h-6 text-emerald-700" />
            <h1 className="text-2xl font-bold text-gray-900 tracking-tight">
              Question Books & Practice Bank
            </h1>
          </div>
          <p className="text-xs text-gray-500 mt-0.5">
            Auto-arranged into curriculum question books and divided into sequential parts in card format
          </p>
        </div>

        {/* Search */}
        <div className="relative max-w-xs w-full">
          <input
            type="text"
            placeholder="Search questions or topic..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full pl-9 pr-4 py-2 text-xs bg-white border border-gray-300 rounded-lg focus:outline-none focus:ring-1 focus:ring-emerald-600 shadow-xs"
          />
          <Search className="w-4 h-4 text-gray-400 absolute left-3 top-2.5" />
        </div>
      </div>

      {/* Enrolled Academic Context & Performance Card */}
      <div className="p-4 bg-gradient-to-r from-emerald-950 to-gray-900 text-white rounded-2xl flex flex-col md:flex-row items-start md:items-center justify-between gap-4 shadow-sm">
        <div className="space-y-1.5">
          <div className="flex items-center gap-2">
            <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-400">
              Personalized Curriculum Scope
            </span>
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full font-bold text-[10px] bg-emerald-800 text-emerald-200 border border-emerald-700">
              <GraduationCap className="w-3 h-3" />
              {studentClass}
            </span>
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full font-bold text-[10px] bg-blue-900 text-blue-200 border border-blue-800">
              <BookOpen className="w-3 h-3" />
              {studentCourseName}
            </span>
          </div>
          <h2 className="text-lg font-bold text-white">
            Class Curriculum Question Books
          </h2>
          <p className="text-xs text-gray-300 max-w-xl">
            Questions are auto-divided into distinct Part Cards. Practice each part systematically and track your accuracy.
          </p>
        </div>

        {/* Practice Progress Pill */}
        <div className="flex items-center gap-4 bg-white/10 backdrop-blur rounded-xl p-3 border border-white/20 text-center flex-shrink-0">
          <div>
            <span className="text-[10px] text-emerald-300 uppercase block font-bold">Solved</span>
            <span className="text-lg font-extrabold text-white">
              {answeredCount} / {questions.length}
            </span>
          </div>
          <div className="h-8 w-px bg-white/20"></div>
          <div>
            <span className="text-[10px] text-emerald-300 uppercase block font-bold">Accuracy</span>
            <span className="text-lg font-extrabold text-emerald-400">
              {answeredCount > 0 ? `${Math.round((correctCount / answeredCount) * 100)}%` : '0%'}
            </span>
          </div>
          {answeredCount > 0 && (
            <button
              onClick={handleResetPractice}
              title="Reset Practice Answers"
              className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white transition-colors"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Book & Part Auto-Arrangement Filter Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-white p-3 rounded-xl border border-gray-200 shadow-xs">
        {/* Book Selector */}
        <div className="flex items-center gap-2">
          <BookMarked className="w-4 h-4 text-emerald-700 flex-shrink-0" />
          <span className="text-xs font-bold text-gray-700">Question Book:</span>
          <select
            value={selectedBookId}
            onChange={(e) => setSelectedBookId(e.target.value)}
            className="border border-gray-300 rounded-lg px-2.5 py-1 text-xs font-semibold bg-white text-gray-800 focus:ring-1 focus:ring-emerald-600"
          >
            <option value="ALL">All Question Books ({arranged.books.length})</option>
            {arranged.books.map((b) => (
              <option key={b.bookId} value={String(b.bookId)}>
                {b.bookTitle} ({b.parts.length} Parts)
              </option>
            ))}
          </select>
        </div>

        {/* Part Tabs */}
        <div className="flex items-center gap-1.5 overflow-x-auto text-xs">
          <span className="text-[11px] font-bold text-gray-400 uppercase mr-1">Parts:</span>
          <button
            onClick={() => setSelectedPartNumber('ALL')}
            className={`px-3 py-1 rounded-lg font-semibold transition-all ${
              selectedPartNumber === 'ALL'
                ? 'bg-emerald-700 text-white font-bold shadow-xs'
                : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
            }`}
          >
            All Parts ({arranged.totalParts})
          </button>
          {availablePartNumbers.map((num) => (
            <button
              key={num}
              onClick={() => setSelectedPartNumber(String(num))}
              className={`px-3 py-1 rounded-lg font-semibold transition-all whitespace-nowrap ${
                String(selectedPartNumber) === String(num)
                  ? 'bg-emerald-700 text-white font-bold shadow-xs'
                  : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
              }`}
            >
              Part {num}
            </button>
          ))}
        </div>
      </div>

      {/* Auto-Arranged Question Books & Parts in Card Format */}
      {loading ? (
        <div className="space-y-6">
          {[1, 2].map((n) => (
            <Card key={n} className="p-6 bg-white border-gray-200 animate-pulse space-y-4">
              <div className="h-6 w-1/3 bg-gray-200 rounded"></div>
              <div className="space-y-3">
                <div className="h-20 bg-gray-100 rounded-xl"></div>
                <div className="h-20 bg-gray-100 rounded-xl"></div>
              </div>
            </Card>
          ))}
        </div>
      ) : displayBooks.length === 0 ? (
        <Card className="p-12 text-center text-gray-500 bg-white border-dashed border-gray-300">
          <HelpCircle className="w-12 h-12 text-gray-400 mx-auto mb-3 opacity-60" />
          <h3 className="text-base font-bold text-gray-900">No Question Books Found</h3>
          <p className="text-xs text-gray-500 mt-1 max-w-md mx-auto">
            {searchTerm
              ? 'No question book parts match your search query.'
              : `Your instructors have not published questions for ${studentClass} yet.`}
          </p>
          {(searchTerm || selectedBookId !== 'ALL' || selectedPartNumber !== 'ALL') && (
            <div className="mt-4">
              <Button
                size="sm"
                variant="outline"
                onClick={() => {
                  setSearchTerm('');
                  setSelectedBookId('ALL');
                  setSelectedPartNumber('ALL');
                }}
              >
                Reset Filters
              </Button>
            </div>
          )}
        </Card>
      ) : (
        <div className="space-y-8">
          {displayBooks.map((book) => (
            <div key={book.bookId} className="space-y-6">
              {/* Question Book Title Banner */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2 border-b-2 border-emerald-700/20">
                <div className="flex items-center gap-2.5">
                  <span className="w-8 h-8 rounded-lg bg-emerald-800 text-white flex items-center justify-center font-extrabold text-xs shadow-xs">
                    {book.bookCode.slice(0, 3)}
                  </span>
                  <div>
                    <h2 className="text-lg font-extrabold text-gray-900 tracking-tight">
                      {book.bookTitle}
                    </h2>
                    <span className="text-[11px] text-gray-500">
                      Chapter Assessment Book • {book.parts.length} Sequential Part(s)
                    </span>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <Badge variant="purple" size="sm">
                    {book.classLevel}
                  </Badge>
                  <span className="text-xs text-emerald-800 font-bold bg-emerald-50 px-2.5 py-0.5 rounded-full border border-emerald-200">
                    {book.totalItems} Questions
                  </span>
                </div>
              </div>

              {/* Arranged Parts for This Book */}
              <div className="space-y-6">
                {book.parts.map((part) => {
                  const isCollapsed = Boolean(collapsedParts[part.partId]);
                  const partAnsweredCount = part.items.filter((q) => selectedAnswers[q.id]).length;
                  const partCorrectCount = part.items.filter((q) => {
                    const sel = selectedAnswers[q.id];
                    const opt = q.options?.find((o) => o.isCorrect);
                    return opt && opt.optionKey === sel;
                  }).length;

                  return (
                    <Card
                      key={part.partId}
                      className={`border-2 ${part.theme.accentBorder} bg-white shadow-xs overflow-hidden transition-all`}
                    >
                      {/* Part Card Header */}
                      <div
                        className={`p-4 sm:p-5 bg-gradient-to-r ${part.theme.gradient} border-b border-gray-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3`}
                      >
                        <div className="space-y-1">
                          <div className="flex items-center gap-2">
                            <span
                              className={`font-mono text-[11px] font-extrabold px-2.5 py-0.5 rounded border ${part.theme.badgeBg} ${part.theme.badgeText} ${part.theme.badgeBorder}`}
                            >
                              {part.partBadge}
                            </span>
                            <span className="text-[11px] text-gray-500 font-semibold">
                              Practice Booklet Part
                            </span>
                          </div>
                          <h3 className="text-base font-bold text-gray-900">{part.partTitle}</h3>
                          {part.topic && (
                            <div className="flex items-center gap-1.5 text-xs text-gray-600 pt-0.5">
                              <Bookmark className={`w-3.5 h-3.5 ${part.theme.iconColor}`} />
                              <span className="font-medium">Chapter Focus: {part.topic}</span>
                            </div>
                          )}
                        </div>

                        {/* Part Summary Stats & Collapse Trigger */}
                        <div className="flex items-center gap-3 flex-shrink-0">
                          <div className="text-right">
                            <span className="text-xs font-bold text-gray-900 block">
                              {part.itemCount} Questions • {part.totalMarks} Marks
                            </span>
                            <span className="text-[11px] text-emerald-700 font-semibold">
                              {partAnsweredCount}/{part.itemCount} Answered ({partCorrectCount} Correct)
                            </span>
                          </div>

                          <button
                            type="button"
                            onClick={() => togglePartCollapse(part.partId)}
                            className="p-1.5 rounded-lg border border-gray-200 bg-white hover:bg-gray-50 text-gray-600 transition-colors"
                            title={isCollapsed ? 'Expand Part' : 'Collapse Part'}
                          >
                            {isCollapsed ? (
                              <ChevronDown className="w-4 h-4" />
                            ) : (
                              <ChevronUp className="w-4 h-4" />
                            )}
                          </button>
                        </div>
                      </div>

                      {/* Part Card Body: Embedded Question Cards */}
                      {!isCollapsed && (
                        <div className="p-4 sm:p-6 bg-gray-50/50 space-y-4">
                          {part.items.map((q, qIndex) => {
                            const selectedOption = selectedAnswers[q.id];
                            const correctOption = q.options?.find((o) => o.isCorrect);
                            const hasAnswered = Boolean(selectedOption);
                            const isCorrect = hasAnswered && selectedOption === correctOption?.optionKey;
                            const showExplanation = Boolean(revealedExplanations[q.id]);

                            return (
                              <div
                                key={q.id}
                                className="bg-white rounded-xl p-5 border border-gray-200 shadow-xs space-y-3 transition-all hover:border-emerald-600"
                              >
                                {/* Question Top Bar */}
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                  <div className="flex items-center gap-2">
                                    <span className="font-mono text-xs font-bold text-emerald-800 bg-emerald-50 px-2.5 py-0.5 rounded border border-emerald-200">
                                      {q.questionCode || `Q-${q.id}`}
                                    </span>
                                    <span className="text-[11px] text-gray-400 font-medium">
                                      Question #{qIndex + 1} in {part.partBadge}
                                    </span>
                                    <Badge variant={q.questionType === 'MCQ_SINGLE' ? 'success' : 'info'} size="sm">
                                      {q.questionType}
                                    </Badge>
                                  </div>

                                  <div className="flex items-center gap-2 text-xs">
                                    <span className="text-emerald-700 font-bold">+{q.marks} Marks</span>
                                    <Badge variant="default" size="sm">{q.difficulty || 'MEDIUM'}</Badge>
                                  </div>
                                </div>

                                {/* Question Text */}
                                <FormattedQuestionText
                                  text={q.questionText}
                                  className="text-sm font-semibold text-gray-900 leading-snug"
                                />

                                {/* Options in Card Format */}
                                {q.options && q.options.length > 0 && (
                                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
                                    {q.options.map((opt) => {
                                      const isChosen = selectedOption === opt.optionKey;
                                      const isRight = hasAnswered && opt.isCorrect;
                                      const isWrongChoice = isChosen && !opt.isCorrect;

                                      let btnStyle = 'bg-gray-50 border-gray-200 text-gray-800 hover:bg-emerald-50/50 hover:border-emerald-300';
                                      if (isRight) {
                                        btnStyle = 'bg-emerald-50 border-emerald-500 text-emerald-950 font-bold ring-1 ring-emerald-500';
                                      } else if (isWrongChoice) {
                                        btnStyle = 'bg-red-50 border-red-400 text-red-950 font-bold ring-1 ring-red-400';
                                      } else if (isChosen) {
                                        btnStyle = 'bg-emerald-50 border-emerald-500 text-emerald-900 font-bold';
                                      }

                                      return (
                                        <button
                                          key={opt.id || opt.optionKey}
                                          type="button"
                                          onClick={() => handleSelectOption(q.id, opt.optionKey)}
                                          className={`p-3 rounded-xl border text-xs text-left flex items-center gap-3 transition-all ${btnStyle}`}
                                        >
                                          <span
                                            className={`w-6 h-6 rounded-full flex items-center justify-center font-bold text-[11px] flex-shrink-0 ${
                                              isRight
                                                ? 'bg-emerald-700 text-white'
                                                : isWrongChoice
                                                ? 'bg-red-600 text-white'
                                                : 'bg-gray-200 text-gray-700'
                                            }`}
                                          >
                                            {opt.optionKey}
                                          </span>
                                          <span className="flex-1">{opt.optionText}</span>
                                          {isRight && <Check className="w-4 h-4 text-emerald-600 ml-auto flex-shrink-0" />}
                                          {isWrongChoice && <XCircle className="w-4 h-4 text-red-500 ml-auto flex-shrink-0" />}
                                        </button>
                                      );
                                    })}
                                  </div>
                                )}

                                {/* Question Feedback & Explanation */}
                                <div className="pt-2 border-t border-gray-100 flex flex-wrap items-center justify-between gap-2 text-xs">
                                  <div>
                                    {hasAnswered && (
                                      <span
                                        className={`inline-flex items-center gap-1 font-bold ${
                                          isCorrect ? 'text-emerald-700' : 'text-red-600'
                                        }`}
                                      >
                                        {isCorrect ? (
                                          <>
                                            <CheckCircle className="w-4 h-4" /> Correct Answer!
                                          </>
                                        ) : (
                                          <>
                                            <XCircle className="w-4 h-4" /> Incorrect. Correct option is {correctOption?.optionKey}.
                                          </>
                                        )}
                                      </span>
                                    )}
                                  </div>

                                  {q.explanation && (
                                    <button
                                      type="button"
                                      onClick={() => toggleExplanation(q.id)}
                                      className="text-emerald-700 hover:text-emerald-900 font-semibold flex items-center gap-1 hover:underline text-[11px]"
                                    >
                                      <span>{showExplanation ? 'Hide Explanation' : 'View Pedagogical Explanation'}</span>
                                      {showExplanation ? (
                                        <ChevronUp className="w-3.5 h-3.5" />
                                      ) : (
                                        <ChevronDown className="w-3.5 h-3.5" />
                                      )}
                                    </button>
                                  )}
                                </div>

                                {showExplanation && q.explanation && (
                                  <div className="p-3 bg-emerald-50/70 border border-emerald-200 rounded-xl text-xs text-emerald-950 space-y-1">
                                    <span className="font-bold block uppercase text-[10px] tracking-wider text-emerald-800">
                                      Pedagogical Solution & Concept Breakdown:
                                    </span>
                                    <p className="leading-relaxed">{q.explanation}</p>
                                  </div>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </Card>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
