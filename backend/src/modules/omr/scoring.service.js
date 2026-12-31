// ============================================================
// LSC ExamHub - OMR Authoritative Server-Side Scoring Service
// Evaluates detected/verified OMR answers against answer keys
// ============================================================

/**
 * Calculates authoritative OMR exam score
 * @param {Object} params
 * @param {Array|Object} params.answerKey - Map or array of { questionNumber, correctOption, marks, negativeMarks }
 * @param {Array} params.detectedAnswers - Array of { questionNumber, detectedOption, verifiedOption, status, isBlank, isMultiple }
 * @param {Object} [params.markingRules] - Configurable scoring rules
 * @returns {Object} Comprehensive evaluation metrics
 */
function calculateOMRScore({ answerKey = {}, detectedAnswers = [], markingRules = {} }) {
  const defaultMarks = Number(markingRules.defaultMarks ?? 1.0);
  const defaultNegativeMarks = Number(markingRules.defaultNegativeMarks ?? 0.25);
  const multipleMarkRule = markingRules.multipleMarkRule || 'NEGATIVE'; // 'NEGATIVE', 'ZERO', 'INVALID'
  const blankRule = markingRules.blankRule || 'ZERO'; // 'ZERO', 'NEGATIVE'

  // Normalize answer key into lookup map { [qNum]: { correctOption, marks, negativeMarks } }
  const keyMap = {};
  if (Array.isArray(answerKey)) {
    answerKey.forEach((item) => {
      keyMap[item.questionNumber] = {
        correctOption: (item.correctOption || '').toUpperCase().trim(),
        marks: item.marks !== undefined ? Number(item.marks) : defaultMarks,
        negativeMarks: item.negativeMarks !== undefined ? Number(item.negativeMarks) : defaultNegativeMarks,
      };
    });
  } else {
    Object.keys(answerKey).forEach((qNum) => {
      const val = answerKey[qNum];
      if (typeof val === 'string') {
        keyMap[qNum] = {
          correctOption: val.toUpperCase().trim(),
          marks: defaultMarks,
          negativeMarks: defaultNegativeMarks,
        };
      } else if (val && typeof val === 'object') {
        keyMap[qNum] = {
          correctOption: (val.correctOption || '').toUpperCase().trim(),
          marks: val.marks !== undefined ? Number(val.marks) : defaultMarks,
          negativeMarks: val.negativeMarks !== undefined ? Number(val.negativeMarks) : defaultNegativeMarks,
        };
      }
    });
  }

  const totalQuestions = detectedAnswers.length || Object.keys(keyMap).length || 50;

  let correctAnswers = 0;
  let wrongAnswers = 0;
  let unanswered = 0;
  let multipleMarks = 0;
  let invalidAnswers = 0;
  let positiveMarks = 0;
  let negativeMarks = 0;

  const questionAnalysis = [];

  detectedAnswers.forEach((ans) => {
    const qNum = ans.questionNumber;
    const rule = keyMap[qNum] || {
      correctOption: null,
      marks: defaultMarks,
      negativeMarks: defaultNegativeMarks,
    };

    // Use verifiedOption when manual review verified, otherwise detectedOption
    const isVerified = Boolean(ans.isManualVerified);
    const chosenOption = (ans.verifiedOption || ans.detectedOption || '').toUpperCase().trim() || null;
    const isBlank = (isVerified ? false : Boolean(ans.isBlank)) || !chosenOption || chosenOption === 'BLANK' || chosenOption === 'NULL';
    const isMultiple = isVerified ? false : (ans.isMultiple || ans.status === 'MULTIPLE_MARK');

    let marksAwarded = 0;
    let isCorrect = false;
    let isWrong = false;

    if (isMultiple) {
      multipleMarks++;
      if (multipleMarkRule === 'NEGATIVE') {
        negativeMarks += rule.negativeMarks;
        marksAwarded = -rule.negativeMarks;
        isWrong = true;
      } else {
        marksAwarded = 0;
      }
    } else if (isBlank) {
      unanswered++;
      if (blankRule === 'NEGATIVE') {
        negativeMarks += rule.negativeMarks;
        marksAwarded = -rule.negativeMarks;
      } else {
        marksAwarded = 0;
      }
    } else if (rule.correctOption) {
      if (chosenOption === rule.correctOption) {
        correctAnswers++;
        positiveMarks += rule.marks;
        marksAwarded = rule.marks;
        isCorrect = true;
      } else {
        wrongAnswers++;
        negativeMarks += rule.negativeMarks;
        marksAwarded = -rule.negativeMarks;
        isWrong = true;
      }
    } else {
      // No key configured for this question
      invalidAnswers++;
      marksAwarded = 0;
    }

    questionAnalysis.push({
      questionNumber: qNum,
      correctOption: rule.correctOption,
      chosenOption,
      isCorrect,
      isWrong,
      isBlank,
      isMultiple,
      marksAwarded: Number(marksAwarded.toFixed(2)),
      confidence: ans.confidence !== undefined ? Number(ans.confidence) : 1.0,
    });
  });

  const rawFinal = positiveMarks - negativeMarks;
  const finalMarks = Number(Math.max(0, rawFinal).toFixed(2)); // Scores don't drop below 0 by default
  const maxPossibleMarks = Object.values(keyMap).reduce((sum, r) => sum + r.marks, 0) || totalQuestions * defaultMarks;
  const percentage = maxPossibleMarks > 0 ? Number(((finalMarks / maxPossibleMarks) * 100).toFixed(2)) : 0.0;

  return {
    totalQuestions,
    correctAnswers,
    wrongAnswers,
    unanswered,
    multipleMarks,
    invalidAnswers,
    positiveMarks: Number(positiveMarks.toFixed(2)),
    negativeMarks: Number(negativeMarks.toFixed(2)),
    finalMarks,
    maxPossibleMarks: Number(maxPossibleMarks.toFixed(2)),
    percentage,
    questionAnalysis,
  };
}

module.exports = {
  calculateOMRScore,
};
