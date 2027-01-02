// ============================================================
// LSC ExamHub - Staff & Exam Controller Assignment Controller
// Assign Teachers to Students, Controllers to Students & Exams
// ============================================================

const prisma = require('../../config/database');
const { recordAudit } = require('../../services/auditService');

/**
 * Assign a Teacher or Exam Controller to one or more students
 * Accessible by SUPER_ADMIN and ADMIN
 */
async function assignStaffToStudents(req, res, next) {
  try {
    const { staffId, studentIds, notes } = req.body;

    const parsedStaffId = parseInt(staffId, 10);
    if (!parsedStaffId || isNaN(parsedStaffId)) {
      return res.status(400).json({
        success: false,
        message: 'Valid staff member ID is required.',
        code: 'VALIDATION_ERROR',
      });
    }

    // Verify staff exists and is a TEACHER or EXAM_CONTROLLER
    const staffUser = await prisma.user.findUnique({
      where: { id: parsedStaffId },
      include: {
        teacherProfile: { select: { fullName: true } },
        adminProfile: { select: { fullName: true } },
      },
    });

    if (!staffUser || !['TEACHER', 'EXAM_CONTROLLER'].includes(staffUser.role)) {
      return res.status(400).json({
        success: false,
        message: 'Selected staff member must be an active Teacher or Exam Controller.',
        code: 'INVALID_STAFF_ROLE',
      });
    }

    if (req.user.role === 'BRANCH_ADMIN') {
      if (staffUser.branchId !== req.user.branchId) {
        return res.status(403).json({
          success: false,
          message: 'Access denied. You can only assign staff belonging to your branch.',
          code: 'CROSS_BRANCH_DENIED',
        });
      }
    }

    const staffName =
      staffUser.teacherProfile?.fullName ||
      staffUser.adminProfile?.fullName ||
      staffUser.email;

    const studentIdList = Array.isArray(studentIds)
      ? studentIds.map((id) => parseInt(id, 10)).filter((id) => !isNaN(id))
      : [parseInt(studentIds, 10)].filter((id) => !isNaN(id));

    if (studentIdList.length === 0) {
      return res.status(400).json({
        success: false,
        message: 'At least one student must be selected for assignment.',
        code: 'NO_STUDENTS_SELECTED',
      });
    }

    const eligibleStudents = await prisma.studentProfile.findMany({
      where: {
        id: { in: studentIdList },
        ...(req.user.role === 'BRANCH_ADMIN' ? { branchId: req.user.branchId } : {}),
      },
      select: { id: true },
    });

    if (eligibleStudents.length === 0) {
      return res.status(400).json({
        success: false,
        message: 'No valid eligible students selected for assignment.',
        code: 'NO_STUDENTS_SELECTED',
      });
    }

    const trimmedNotes = notes ? notes.trim() : null;
    const now = new Date();
    const createdAssignments = await prisma.$transaction(
      eligibleStudents.map((st) =>
        prisma.staffStudentAssignment.upsert({
          where: {
            staffId_studentId: {
              staffId: parsedStaffId,
              studentId: st.id,
            },
          },
          update: {
            assignedById: req.user.id,
            assignedAt: now,
            notes: trimmedNotes,
          },
          create: {
            staffId: parsedStaffId,
            studentId: st.id,
            assignedById: req.user.id,
            notes: trimmedNotes,
          },
        })
      )
    );

    // Notify the assigned staff member
    await prisma.notification.create({
      data: {
        userId: parsedStaffId,
        title: 'New Student Assignment',
        message: `You have been assigned ${createdAssignments.length} student(s) by ${req.user.name || 'Administration'}.`,
        type: 'INFO',
        link: '/admin/students',
      },
    });

    // Record audit
    await recordAudit({
      actorId: req.user.id,
      actorName: req.user.name || 'Admin',
      actorRole: req.user.role,
      action: 'STAFF_ASSIGNED_TO_STUDENTS',
      entityType: 'STAFF_ASSIGNMENT',
      entityId: String(parsedStaffId),
      afterState: {
        staffId: parsedStaffId,
        staffName,
        staffRole: staffUser.role,
        studentCount: createdAssignments.length,
        studentIds: studentIdList,
      },
      req,
    });

    return res.status(201).json({
      success: true,
      message: `Successfully assigned ${createdAssignments.length} student(s) to ${staffName} (${staffUser.role}).`,
      data: {
        count: createdAssignments.length,
        staff: { id: staffUser.id, name: staffName, role: staffUser.role },
      },
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Get all staff-student assignments with filtering
 * Accessible by SUPER_ADMIN and ADMIN
 */
async function getStaffStudentAssignments(req, res, next) {
  try {
    const staffId = req.query.staffId ? parseInt(req.query.staffId, 10) : undefined;
    const studentId = req.query.studentId ? parseInt(req.query.studentId, 10) : undefined;
    const staffRole = req.query.role || undefined;

    const where = {
      ...(staffId ? { staffId } : {}),
      ...(studentId ? { studentId } : {}),
      ...(staffRole ? { staff: { role: staffRole } } : {}),
      ...(req.user.role === 'BRANCH_ADMIN' ? { student: { branchId: req.user.branchId } } : {}),
    };

    const assignments = await prisma.staffStudentAssignment.findMany({
      where,
      orderBy: { assignedAt: 'desc' },
      include: {
        staff: {
          select: {
            id: true,
            email: true,
            role: true,
            teacherProfile: { select: { fullName: true, designation: true, department: true } },
            adminProfile: { select: { fullName: true, roleTitle: true } },
          },
        },
        student: {
          select: {
            id: true,
            studentId: true,
            fullName: true,
            mobile: true,
            course: { select: { id: true, name: true, code: true } },
            batch: { select: { id: true, name: true, code: true } },
          },
        },
        assignedBy: {
          select: {
            id: true,
            email: true,
            role: true,
            adminProfile: { select: { fullName: true } },
          },
        },
      },
    });

    const formatted = assignments.map((a) => {
      const staffProfile = a.staff?.teacherProfile || a.staff?.adminProfile || {};
      const assignerProfile = a.assignedBy?.adminProfile || {};
      return {
        id: a.id,
        assignedAt: a.assignedAt,
        notes: a.notes,
        student: {
          id: a.student.id,
          studentId: a.student.studentId,
          fullName: a.student.fullName,
          mobile: a.student.mobile,
          course: a.student.course?.name || null,
          batch: a.student.batch?.name || null,
        },
        staff: {
          id: a.staff.id,
          email: a.staff.email,
          role: a.staff.role,
          name: staffProfile.fullName || a.staff.email,
          designation: staffProfile.designation || staffProfile.roleTitle || a.staff.role,
        },
        assignedBy: {
          id: a.assignedBy.id,
          email: a.assignedBy.email,
          role: a.assignedBy.role,
          name: assignerProfile.fullName || a.assignedBy.email,
        },
      };
    });

    return res.status(200).json({
      success: true,
      data: formatted,
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Remove a staff-student assignment
 * Accessible by SUPER_ADMIN and ADMIN
 */
async function removeStaffStudentAssignment(req, res, next) {
  try {
    const id = parseInt(req.params.id, 10);
    if (!id || isNaN(id)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid assignment ID.',
        code: 'VALIDATION_ERROR',
      });
    }

    const assignment = await prisma.staffStudentAssignment.findUnique({
      where: { id },
      include: {
        student: { select: { fullName: true, branchId: true } },
        staff: { select: { email: true, branchId: true } },
      },
    });

    if (!assignment) {
      return res.status(404).json({
        success: false,
        message: 'Assignment record not found.',
        code: 'NOT_FOUND',
      });
    }

    if (req.user.role === 'BRANCH_ADMIN') {
      if (assignment.student?.branchId !== req.user.branchId) {
        return res.status(403).json({
          success: false,
          message: 'Access denied. You can only remove assignments for your branch students.',
          code: 'CROSS_BRANCH_DENIED',
        });
      }
    }

    await prisma.staffStudentAssignment.delete({ where: { id } });

    // Record audit
    await recordAudit({
      actorId: req.user.id,
      actorName: req.user.name || 'Admin',
      actorRole: req.user.role,
      action: 'STAFF_STUDENT_ASSIGNMENT_REMOVED',
      entityType: 'STAFF_ASSIGNMENT',
      entityId: String(id),
      beforeState: { id, staffId: assignment.staffId, studentId: assignment.studentId },
      req,
    });

    return res.status(200).json({
      success: true,
      message: 'Student assignment removed successfully.',
      data: { id },
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Assign an Exam Controller to one or more exams
 * Accessible by SUPER_ADMIN and ADMIN
 */
async function assignControllerToExams(req, res, next) {
  try {
    const { controllerId, examIds, notes } = req.body;

    const parsedControllerId = parseInt(controllerId, 10);
    if (!parsedControllerId || isNaN(parsedControllerId)) {
      return res.status(400).json({
        success: false,
        message: 'Valid Exam Controller ID is required.',
        code: 'VALIDATION_ERROR',
      });
    }

    // Verify controller exists and is an EXAM_CONTROLLER
    const controllerUser = await prisma.user.findUnique({
      where: { id: parsedControllerId },
      include: {
        adminProfile: { select: { fullName: true } },
      },
    });

    if (!controllerUser || controllerUser.role !== 'EXAM_CONTROLLER') {
      return res.status(400).json({
        success: false,
        message: 'Selected user must have the role EXAM_CONTROLLER.',
        code: 'INVALID_CONTROLLER_ROLE',
      });
    }

    if (req.user.role === 'BRANCH_ADMIN') {
      if (controllerUser.branchId !== req.user.branchId) {
        return res.status(403).json({
          success: false,
          message: 'Access denied. Exam controller belongs to another branch.',
          code: 'CROSS_BRANCH_DENIED',
        });
      }
    }

    const controllerName = controllerUser.adminProfile?.fullName || controllerUser.email;

    const examIdList = Array.isArray(examIds)
      ? examIds.map((id) => parseInt(id, 10)).filter((id) => !isNaN(id))
      : [parseInt(examIds, 10)].filter((id) => !isNaN(id));

    if (examIdList.length === 0) {
      return res.status(400).json({
        success: false,
        message: 'At least one examination must be selected.',
        code: 'NO_EXAMS_SELECTED',
      });
    }

    const eligibleExams = await prisma.exam.findMany({
      where: {
        id: { in: examIdList },
        ...(req.user.role === 'BRANCH_ADMIN' ? { branchId: req.user.branchId } : {}),
      },
      select: { id: true },
    });

    if (eligibleExams.length === 0) {
      return res.status(400).json({
        success: false,
        message: 'No valid eligible examinations selected for assignment.',
        code: 'NO_EXAMS_SELECTED',
      });
    }

    const trimmedNotes = notes ? notes.trim() : null;
    const now = new Date();
    const createdAssignments = await prisma.$transaction(
      eligibleExams.map((ex) =>
        prisma.examControllerAssignment.upsert({
          where: {
            controllerId_examId: {
              controllerId: parsedControllerId,
              examId: ex.id,
            },
          },
          update: {
            assignedById: req.user.id,
            assignedAt: now,
            notes: trimmedNotes,
          },
          create: {
            controllerId: parsedControllerId,
            examId: ex.id,
            assignedById: req.user.id,
            notes: trimmedNotes,
          },
        })
      )
    );

    // Notify Exam Controller
    await prisma.notification.create({
      data: {
        userId: parsedControllerId,
        title: 'New Examination Assignments',
        message: `You have been assigned as the controller for ${createdAssignments.length} examination(s) by ${req.user.name || 'Administration'}.`,
        type: 'INFO',
        link: '/admin/exams',
      },
    });

    // Record audit
    await recordAudit({
      actorId: req.user.id,
      actorName: req.user.name || 'Admin',
      actorRole: req.user.role,
      action: 'EXAM_CONTROLLER_ASSIGNED_TO_EXAMS',
      entityType: 'EXAM_ASSIGNMENT',
      entityId: String(parsedControllerId),
      afterState: {
        controllerId: parsedControllerId,
        controllerName,
        examCount: createdAssignments.length,
        examIds: examIdList,
      },
      req,
    });

    return res.status(201).json({
      success: true,
      message: `Successfully assigned ${createdAssignments.length} examination(s) to Exam Controller '${controllerName}'.`,
      data: {
        count: createdAssignments.length,
        controller: { id: controllerUser.id, name: controllerName },
      },
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Get all exam controller assignments with filtering
 * Accessible by SUPER_ADMIN and ADMIN
 */
async function getExamControllerAssignments(req, res, next) {
  try {
    const controllerId = req.query.controllerId ? parseInt(req.query.controllerId, 10) : undefined;
    const examId = req.query.examId ? parseInt(req.query.examId, 10) : undefined;

    const where = {
      ...(controllerId ? { controllerId } : {}),
      ...(examId ? { examId } : {}),
      ...(req.user.role === 'BRANCH_ADMIN' ? { exam: { branchId: req.user.branchId } } : {}),
    };

    const assignments = await prisma.examControllerAssignment.findMany({
      where,
      orderBy: { assignedAt: 'desc' },
      include: {
        controller: {
          select: {
            id: true,
            email: true,
            role: true,
            adminProfile: { select: { fullName: true } },
          },
        },
        exam: {
          select: {
            id: true,
            examCode: true,
            title: true,
            status: true,
            durationMinutes: true,
            totalMarks: true,
            course: { select: { name: true } },
          },
        },
        assignedBy: {
          select: {
            id: true,
            email: true,
            role: true,
            adminProfile: { select: { fullName: true } },
          },
        },
      },
    });

    const formatted = assignments.map((a) => {
      const controllerProfile = a.controller?.adminProfile || {};
      const assignerProfile = a.assignedBy?.adminProfile || {};
      return {
        id: a.id,
        assignedAt: a.assignedAt,
        notes: a.notes,
        exam: {
          id: a.exam.id,
          examCode: a.exam.examCode,
          title: a.exam.title,
          status: a.exam.status,
          durationMinutes: a.exam.durationMinutes,
          totalMarks: a.exam.totalMarks,
          courseName: a.exam.course?.name || null,
        },
        controller: {
          id: a.controller.id,
          email: a.controller.email,
          role: a.controller.role,
          name: controllerProfile.fullName || a.controller.email,
        },
        assignedBy: {
          id: a.assignedBy.id,
          email: a.assignedBy.email,
          role: a.assignedBy.role,
          name: assignerProfile.fullName || a.assignedBy.email,
        },
      };
    });

    return res.status(200).json({
      success: true,
      data: formatted,
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Remove an exam controller assignment
 * Accessible by SUPER_ADMIN and ADMIN
 */
async function removeExamControllerAssignment(req, res, next) {
  try {
    const id = parseInt(req.params.id, 10);
    if (!id || isNaN(id)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid assignment ID.',
        code: 'VALIDATION_ERROR',
      });
    }

    const assignment = await prisma.examControllerAssignment.findUnique({
      where: { id },
      include: {
        exam: { select: { title: true, branchId: true } },
        controller: { select: { email: true, branchId: true } },
      },
    });

    if (!assignment) {
      return res.status(404).json({
        success: false,
        message: 'Exam assignment not found.',
        code: 'NOT_FOUND',
      });
    }

    if (req.user.role === 'BRANCH_ADMIN') {
      if (assignment.exam?.branchId !== req.user.branchId) {
        return res.status(403).json({
          success: false,
          message: 'Access denied. You can only remove assignments for your branch exams.',
          code: 'CROSS_BRANCH_DENIED',
        });
      }
    }

    await prisma.examControllerAssignment.delete({ where: { id } });

    // Record audit
    await recordAudit({
      actorId: req.user.id,
      actorName: req.user.name || 'Admin',
      actorRole: req.user.role,
      action: 'EXAM_CONTROLLER_ASSIGNMENT_REMOVED',
      entityType: 'EXAM_ASSIGNMENT',
      entityId: String(id),
      beforeState: { id, controllerId: assignment.controllerId, examId: assignment.examId },
      req,
    });

    return res.status(200).json({
      success: true,
      message: 'Examination assignment removed successfully.',
      data: { id },
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Query current logged-in staff member's assigned students and exams with assignedBy details
 * Accessible by TEACHER and EXAM_CONTROLLER
 */
async function getMyAssignments(req, res, next) {
  try {
    const userId = req.user.id;

    const [studentAssignments, examAssignments] = await Promise.all([
      prisma.staffStudentAssignment.findMany({
        where: { staffId: userId },
        include: {
          student: {
            include: {
              course: { select: { id: true, name: true, code: true } },
              batch: { select: { id: true, name: true, code: true } },
            },
          },
          assignedBy: {
            select: {
              id: true,
              email: true,
              role: true,
              adminProfile: { select: { fullName: true } },
            },
          },
        },
      }),
      prisma.examControllerAssignment.findMany({
        where: { controllerId: userId },
        include: {
          exam: {
            include: {
              course: { select: { id: true, name: true, code: true } },
              subject: { select: { id: true, name: true, code: true } },
            },
          },
          assignedBy: {
            select: {
              id: true,
              email: true,
              role: true,
              adminProfile: { select: { fullName: true } },
            },
          },
        },
      }),
    ]);

    const formattedStudents = studentAssignments.map((a) => {
      const assigner = a.assignedBy?.adminProfile?.fullName || a.assignedBy?.email || 'Administrator';
      return {
        assignmentId: a.id,
        assignedAt: a.assignedAt,
        notes: a.notes,
        assignedBy: {
          id: a.assignedBy.id,
          name: assigner,
          role: a.assignedBy.role,
          email: a.assignedBy.email,
        },
        student: {
          id: a.student.id,
          studentId: a.student.studentId,
          fullName: a.student.fullName,
          mobile: a.student.mobile,
          course: a.student.course?.name || null,
          batch: a.student.batch?.name || null,
        },
      };
    });

    const formattedExams = examAssignments.map((a) => {
      const assigner = a.assignedBy?.adminProfile?.fullName || a.assignedBy?.email || 'Administrator';
      return {
        assignmentId: a.id,
        assignedAt: a.assignedAt,
        notes: a.notes,
        assignedBy: {
          id: a.assignedBy.id,
          name: assigner,
          role: a.assignedBy.role,
          email: a.assignedBy.email,
        },
        exam: {
          id: a.exam.id,
          examCode: a.exam.examCode,
          title: a.exam.title,
          status: a.exam.status,
          course: a.exam.course?.name || null,
          subject: a.exam.subject?.name || null,
        },
      };
    });

    return res.status(200).json({
      success: true,
      data: {
        assignedStudents: formattedStudents,
        assignedExams: formattedExams,
      },
    });
  } catch (error) {
    next(error);
  }
}

module.exports = {
  assignStaffToStudents,
  getStaffStudentAssignments,
  removeStaffStudentAssignment,
  assignControllerToExams,
  getExamControllerAssignments,
  removeExamControllerAssignment,
  getMyAssignments,
};
