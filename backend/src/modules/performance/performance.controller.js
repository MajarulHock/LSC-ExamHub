// ============================================================
// LSC ExamHub - Performance Analytics Controller
// Computes metrics and chart datasets for Students & Admins
// ============================================================

const prisma = require('../../config/database');

/**
 * Student Personal Performance Metrics & Chart Data
 */
async function getStudentPerformance(req, res, next) {
  try {
    let studentId = req.student?.id;

    // If staff is requesting a specific student's performance, enforce branch & assignment scoping:
    if (['SUPER_ADMIN', 'ADMIN', 'BRANCH_ADMIN', 'EXAM_CONTROLLER', 'TEACHER'].includes(req.user.role) && req.query.studentId) {
      const requestedStudentId = parseInt(req.query.studentId, 10);
      if (!requestedStudentId || isNaN(requestedStudentId)) {
        return res.status(400).json({ success: false, message: 'Invalid student ID.' });
      }
      if (!['SUPER_ADMIN', 'ADMIN'].includes(req.user.role)) {
        const userBranchId = req.user.branchId || req.user.adminProfile?.branchId || req.user.teacherProfile?.branchId;
        const targetStudent = await prisma.studentProfile.findUnique({
          where: { id: requestedStudentId },
          select: { id: true, branchId: true },
        });
        if (!targetStudent) {
          return res.status(404).json({ success: false, message: 'Student not found.' });
        }
        if (!userBranchId || targetStudent.branchId !== userBranchId) {
          return res.status(403).json({
            success: false,
            message: 'Access denied. You cannot view performance for a student of another branch.',
            code: 'CROSS_BRANCH_DENIED',
          });
        }
        if (['TEACHER', 'EXAM_CONTROLLER'].includes(req.user.role)) {
          const assignment = await prisma.staffStudentAssignment.findUnique({
            where: { staffId_studentId: { staffId: req.user.id, studentId: requestedStudentId } },
          });
          if (!assignment) {
            return res.status(403).json({
              success: false,
              message: 'Access denied. You are not assigned to this student.',
              code: 'STUDENT_NOT_ASSIGNED',
            });
          }
        }
      }
      studentId = requestedStudentId;
    }

    if (!studentId) {
      return res.status(400).json({ success: false, message: 'Student ID required.' });
    }

    // Fetch all published results for this student
    const results = await prisma.result.findMany({
      where: { studentId, isPublished: true },
      include: {
        exam: {
          include: {
            subject: true,
          },
        },
      },
      orderBy: { createdAt: 'asc' },
    });

    const totalExams = results.length;
    let passedExams = 0;
    let failedExams = 0;
    let totalScoreObtained = 0;
    let totalMaxMarks = 0;
    let highestScore = 0;
    let highestExamTitle = '';
    let lowestScore = totalExams > 0 ? 100 : 0;
    let totalCorrect = 0;
    let totalWrong = 0;
    let totalUnanswered = 0;

    // Subject aggregation
    const subjectMap = {};

    // Performance trend array (for Recharts LineChart)
    const trendData = results.map((r, idx) => {
      const score = parseFloat(r.obtainedMarks);
      const total = parseFloat(r.totalMarks);
      const pct = parseFloat(r.percentage);

      totalScoreObtained += score;
      totalMaxMarks += total;
      totalCorrect += r.correctCount;
      totalWrong += r.wrongCount;
      totalUnanswered += r.unansweredCount;

      if (r.resultStatus === 'PASSED') passedExams++;
      else failedExams++;

      if (pct > highestScore || (highestScore === 0 && !highestExamTitle)) {
        highestScore = pct;
        highestExamTitle = r.exam?.title || '';
      }
      if (pct < lowestScore) lowestScore = pct;

      // Subject tracking
      const subjectName = r.exam.subject?.name || 'General';
      if (!subjectMap[subjectName]) {
        subjectMap[subjectName] = { totalPct: 0, count: 0 };
      }
      subjectMap[subjectName].totalPct += pct;
      subjectMap[subjectName].count++;

      return {
        examName: r.exam.title.length > 20 ? `${r.exam.title.substring(0, 18)}...` : r.exam.title,
        date: new Date(r.createdAt).toLocaleDateString('en-GB', { day: '2-digit', month: 'short' }),
        percentage: Number(pct.toFixed(1)),
        score,
        totalMarks: total,
      };
    });

    const averagePercentage = totalMaxMarks > 0 ? (totalScoreObtained / totalMaxMarks) * 100 : 0;
    const totalQuestions = totalCorrect + totalWrong + totalUnanswered;
    const accuracy = totalQuestions > 0 ? (totalCorrect / totalQuestions) * 100 : 0;

    // Subject Performance Array (for Recharts BarChart)
    const subjectPerformance = Object.keys(subjectMap).map((subj) => ({
      subject: subj,
      average: Number((subjectMap[subj].totalPct / subjectMap[subj].count).toFixed(1)),
      examsCount: subjectMap[subj].count,
    }));

    // Question Accuracy Data (for Recharts Doughnut / PieChart)
    const accuracyBreakdown = [
      { name: 'Correct', value: totalCorrect, color: '#16A34A' },
      { name: 'Wrong', value: totalWrong, color: '#DC2626' },
      { name: 'Unanswered', value: totalUnanswered, color: '#9CA3AF' },
    ];

    const passingRatio = totalExams > 0 ? Math.round((passedExams / totalExams) * 100) : 0;

    return res.status(200).json({
      success: true,
      data: {
        summary: {
          totalExams,
          passedExams,
          failedExams,
          averageScore: Number(averagePercentage.toFixed(1)),
          accuracy: Number(accuracy.toFixed(1)),
          highestScore: Number(highestScore.toFixed(1)),
          highestExamTitle,
          passingRatio,
          lowestScore: Number(lowestScore.toFixed(1)),
          attemptRate: totalExams > 0 ? '100%' : '0%',
        },
        trendData,
        subjectPerformance,
        accuracyBreakdown,
      },
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Admin Executive Dashboard Performance Overview
 */
async function getAdminPerformanceOverview(req, res, next) {
  try {
    const role = req.user.role;
    const isExamController = role === 'EXAM_CONTROLLER';
    const isTeacher = role === 'TEACHER';
    const isBranchStaff = role === 'BRANCH_STAFF';
    const userBranchId =
      req.user.branchId ||
      req.user.teacherProfile?.branchId ||
      req.user.staffProfile?.branchId ||
      req.user.adminProfile?.branchId ||
      null;

    if (isTeacher) {
      const studentWhere = {
        staffAssignments: {
          some: { staffId: req.user.id },
        },
      };
      const [
        totalStudents,
        activeStudents,
        totalMaterials,
        totalQuestions,
        totalClasses,
        totalResults,
        passedResults,
        recentAuditLogs,
      ] = await Promise.all([
        prisma.studentProfile.count({ where: studentWhere }),
        prisma.studentProfile.count({ where: { ...studentWhere, approvalStatus: 'ACTIVE' } }),
        prisma.courseMaterial.count({
          where: {
            OR: [
              { uploadedBy: req.user.id },
              ...(userBranchId ? [{ course: { branchId: userBranchId } }] : []),
            ],
          },
        }),
        prisma.question.count({ where: { createdBy: req.user.id, status: 'ACTIVE' } }),
        prisma.onlineClass.count({ where: { createdBy: req.user.id } }),
        prisma.result.count({ where: { student: studentWhere } }),
        prisma.result.count({ where: { student: studentWhere, resultStatus: 'PASSED' } }),
        prisma.auditLog.findMany({
          take: 8,
          where: { actorId: req.user.id },
          orderBy: { createdAt: 'desc' },
          select: {
            id: true,
            actorName: true,
            actorRole: true,
            action: true,
            entityType: true,
            entityId: true,
            createdAt: true,
          },
        }),
      ]);

      const passPercentage = totalResults > 0 ? (passedResults / totalResults) * 100 : 0;

      return res.status(200).json({
        success: true,
        data: {
          role: 'TEACHER',
          isTeacherScoped: true,
          branchId: userBranchId,
          stats: {
            totalStudents,
            activeStudents,
            totalMaterials,
            totalQuestions,
            totalClasses,
            passPercentage: Number(passPercentage.toFixed(1)),
          },
          recentActivity: recentAuditLogs,
        },
      });
    }

    if (isBranchStaff) {
      const branchScopeFilter = userBranchId
        ? { OR: [{ scope: 'GLOBAL' }, { branchId: userBranchId }] }
        : {};
      const studentFilter = userBranchId ? { branchId: userBranchId } : {};

      const [
        totalStudents,
        activeStudents,
        pendingStudents,
        totalCourses,
        totalExams,
        liveExams,
        totalMaterials,
        totalClasses,
        recentAuditLogs,
      ] = await Promise.all([
        prisma.studentProfile.count({ where: studentFilter }),
        prisma.studentProfile.count({ where: { ...studentFilter, approvalStatus: 'ACTIVE' } }),
        prisma.studentProfile.count({ where: { ...studentFilter, approvalStatus: 'PENDING' } }),
        prisma.course.count({ where: { status: 'ACTIVE', ...branchScopeFilter } }),
        prisma.exam.count({ where: branchScopeFilter }),
        prisma.exam.count({ where: { status: 'LIVE', ...branchScopeFilter } }),
        prisma.courseMaterial.count({
          where: userBranchId ? { course: branchScopeFilter } : {},
        }),
        prisma.onlineClass.count({
          where: userBranchId ? { OR: [{ branchId: null }, { branchId: userBranchId }] } : {},
        }),
        prisma.auditLog.findMany({
          take: 8,
          where: { actorId: req.user.id },
          orderBy: { createdAt: 'desc' },
          select: {
            id: true,
            actorName: true,
            actorRole: true,
            action: true,
            entityType: true,
            entityId: true,
            createdAt: true,
          },
        }),
      ]);

      return res.status(200).json({
        success: true,
        data: {
          role: 'BRANCH_STAFF',
          isStaffScoped: true,
          branchId: userBranchId,
          stats: {
            totalStudents,
            activeStudents,
            pendingStudents,
            totalCourses,
            totalExams,
            liveExams,
            totalMaterials,
            totalClasses,
          },
          recentActivity: recentAuditLogs,
        },
      });
    }

    if (isExamController) {
      // Scoped specifically to allocated students and allocated exams
      const studentWhere = {
        staffAssignments: {
          some: {
            staffId: req.user.id,
          },
        },
      };

      const examWhere = {
        controllerAssignments: {
          some: {
            controllerId: req.user.id,
          },
        },
      };

      const resultsWhere = {
        student: studentWhere,
      };

      const [
        totalStudents,
        activeStudents,
        totalExams,
        liveExams,
        pendingRetakes,
        totalResults,
        passedResults,
      ] = await Promise.all([
        prisma.studentProfile.count({ where: studentWhere }),
        prisma.studentProfile.count({ where: { ...studentWhere, approvalStatus: 'ACTIVE' } }),
        prisma.exam.count({ where: examWhere }),
        prisma.exam.count({ where: { ...examWhere, status: 'LIVE' } }),
        prisma.retakeRequest.count({
          where: {
            status: 'PENDING',
            student: studentWhere,
          },
        }),
        prisma.result.count({ where: resultsWhere }),
        prisma.result.count({ where: { ...resultsWhere, resultStatus: 'PASSED' } }),
      ]);

      const passPercentage = totalResults > 0 ? (passedResults / totalResults) * 100 : 0;

      // Scoped activity timeline
      const recentAuditLogs = await prisma.auditLog.findMany({
        take: 8,
        where: {
          OR: [
            { actorId: req.user.id },
            { actorRole: 'EXAM_CONTROLLER' },
          ],
        },
        orderBy: { createdAt: 'desc' },
        select: {
          id: true,
          actorName: true,
          actorRole: true,
          action: true,
          entityType: true,
          entityId: true,
          createdAt: true,
        },
      });

      return res.status(200).json({
        success: true,
        data: {
          role: 'EXAM_CONTROLLER',
          isControllerScoped: true,
          stats: {
            totalStudents,
            activeStudents,
            totalExams,
            liveExams,
            pendingRetakes,
            passPercentage: Number(passPercentage.toFixed(1)),
            // Strictly exclude payment stats
          },
          pendingActions: {
            retakeRequests: pendingRetakes,
          },
          recentActivity: recentAuditLogs,
        },
      });
    }

    const [
      totalStudents,
      activeStudents,
      pendingStudents,
      totalExams,
      liveExams,
      pendingPayments,
      verifiedPayments,
      verifiedRevenueAgg,
      pendingRetakes,
      totalResults,
      passedResults,
      pendingBranchRequests,
      pendingUserRequests,
      pendingDeletionRequests,
      unreadNotifications,
      recentAuditLogs,
    ] = await Promise.all([
      prisma.studentProfile.count(),
      prisma.studentProfile.count({ where: { approvalStatus: 'ACTIVE' } }),
      prisma.studentProfile.count({ where: { approvalStatus: 'PENDING' } }),
      prisma.exam.count(),
      prisma.exam.count({ where: { status: 'LIVE' } }),
      prisma.payment.count({ where: { status: 'PENDING' } }),
      prisma.payment.count({ where: { status: 'VERIFIED' } }),
      prisma.payment.aggregate({
        where: { status: 'VERIFIED' },
        _sum: { amount: true },
      }),
      prisma.retakeRequest.count({ where: { status: 'PENDING' } }),
      prisma.result.count(),
      prisma.result.count({ where: { resultStatus: 'PASSED' } }),
      prisma.branchRequest.count({ where: { status: { in: ['PENDING', 'UNDER_REVIEW'] } } }),
      prisma.userCreationRequest.count({ where: { status: 'PENDING' } }),
      prisma.contentDeletionRequest.count({ where: { status: 'PENDING' } }),
      prisma.notification.findMany({
        where: { userId: req.user.id, isRead: false },
        orderBy: { createdAt: 'desc' },
        take: 15,
      }),
      prisma.auditLog.findMany({
        take: 8,
        orderBy: { createdAt: 'desc' },
        select: {
          id: true,
          actorName: true,
          actorRole: true,
          action: true,
          entityType: true,
          entityId: true,
          createdAt: true,
        },
      }),
    ]);

    const totalRevenue = parseFloat(verifiedRevenueAgg?._sum?.amount || 0);
    const passPercentage = totalResults > 0 ? (passedResults / totalResults) * 100 : 0;

    return res.status(200).json({
      success: true,
      data: {
        role: req.user.role,
        isControllerScoped: false,
        stats: {
          totalStudents,
          activeStudents,
          pendingStudents,
          totalExams,
          liveExams,
          pendingPayments,
          verifiedPayments,
          totalRevenue,
          pendingRetakes,
          pendingBranchRequests,
          pendingUserRequests,
          pendingDeletionRequests,
          passPercentage: Number(passPercentage.toFixed(1)),
        },
        pendingActions: {
          studentApprovals: pendingStudents,
          paymentVerifications: pendingPayments,
          retakeRequests: pendingRetakes,
          branchRequests: pendingBranchRequests,
          userRequests: pendingUserRequests,
          deletionRequests: pendingDeletionRequests,
        },
        pendingNotifications: unreadNotifications,
        recentActivity: recentAuditLogs,
      },
    });
  } catch (error) {
    next(error);
  }
}

module.exports = {
  getStudentPerformance,
  getAdminPerformanceOverview,
};
