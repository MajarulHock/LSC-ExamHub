// ============================================================
// LSC ExamHub - Branch Controller
// REST Endpoints for Multi-Branch System
// ============================================================

const branchService = require('./branch.service');
const branchRequestService = require('./branchRequest.service');
const branchCourseService = require('./branchCourse.service');
const { getAuthoritativeBranchId } = require('../../middleware/branchScope');

async function listBranches(req, res, next) {
  try {
    const result = await branchService.listBranches(req.query, req.user);
    return res.status(200).json({
      success: true,
      data: result.items,
      meta: result.meta,
    });
  } catch (error) {
    next(error);
  }
}

async function getPublicBranches(req, res, next) {
  try {
    const branches = await branchService.getPublicBranches();
    return res.status(200).json({
      success: true,
      data: branches,
    });
  } catch (error) {
    next(error);
  }
}

async function createBranch(req, res, next) {
  try {
    const branch = await branchService.createBranch(req.body, req.user, req);
    return res.status(201).json({
      success: true,
      message: `Branch '${branch.name}' (${branch.branchCode}) created successfully.`,
      data: branch,
    });
  } catch (error) {
    next(error);
  }
}

async function getBranch(req, res, next) {
  try {
    const branch = await branchService.getBranchById(req.params.id, req.user);
    if (!branch) {
      return res.status(404).json({
        success: false,
        message: 'Branch not found.',
        code: 'BRANCH_NOT_FOUND',
      });
    }
    return res.status(200).json({
      success: true,
      data: branch,
    });
  } catch (error) {
    next(error);
  }
}

async function getCurrentBranch(req, res, next) {
  try {
    const branch = await branchService.getCurrentBranch(req.user);
    if (!branch) {
      return res.status(404).json({
        success: false,
        message: 'No branch associated with current user or system.',
        code: 'BRANCH_NOT_FOUND',
      });
    }

    let metrics = null;
    let performance = null;
    let recentPosts = [];
    let notifications = [];
    let pendingItems = { students: [], payments: [], retakes: [] };
    try {
      const dbMetrics = await branchService.getBranchDashboardMetrics(branch.id, req.user);
      metrics = dbMetrics?.metrics || dbMetrics;
      performance = dbMetrics?.performance || null;
      recentPosts = dbMetrics?.recentPosts || [];
      notifications = dbMetrics?.notifications || [];
      pendingItems = dbMetrics?.pendingItems || metrics?.pendingItems || { students: [], payments: [], retakes: [] };
    } catch (e) {}

    return res.status(200).json({
      success: true,
      data: {
        branch,
        metrics,
        performance,
        pendingItems,
        recentPosts,
        notifications,
        ...branch,
      },
    });
  } catch (error) {
    next(error);
  }
}

async function updateBranch(req, res, next) {
  try {
    const branch = await branchService.updateBranch(req.params.id, req.body, req.user, req);
    return res.status(200).json({
      success: true,
      message: `Branch '${branch.name}' updated successfully.`,
      data: branch,
    });
  } catch (error) {
    next(error);
  }
}

async function updateBranchStatus(req, res, next) {
  try {
    const { status } = req.body;
    if (!status) {
      return res.status(400).json({
        success: false,
        message: 'Status parameter is required.',
      });
    }
    const branch = await branchService.updateBranchStatus(req.params.id, status, req.user, req);
    return res.status(200).json({
      success: true,
      message: `Branch status changed to ${branch.status}.`,
      data: branch,
    });
  } catch (error) {
    next(error);
  }
}

async function assignBranchAdmin(req, res, next) {
  try {
    const userId = req.body.userId || req.body.adminUserId;
    if (!userId) {
      return res.status(400).json({
        success: false,
        message: 'userId is required to assign Branch Admin.',
      });
    }
    const result = await branchService.assignBranchAdmin(req.params.id, userId, req.user, req);
    return res.status(200).json({
      success: true,
      message: `Branch Admin assigned successfully.`,
      data: result,
    });
  } catch (error) {
    next(error);
  }
}

async function getBranchOverview(req, res, next) {
  try {
    const overview = await branchService.getBranchOverview(req.params.id, req.user);
    return res.status(200).json({
      success: true,
      data: overview,
    });
  } catch (error) {
    next(error);
  }
}

async function getBranchDashboard(req, res, next) {
  try {
    // If branch ID specified in URL, use it; otherwise use authoritative branch ID from user session
    let targetBranchId = req.params.id;
    if (!targetBranchId || targetBranchId === 'current' || targetBranchId === 'my') {
      targetBranchId = getAuthoritativeBranchId(req.user);
    }

    if (!targetBranchId) {
      return res.status(400).json({
        success: false,
        message: 'No branch identified for dashboard metrics.',
      });
    }

    const dashboard = await branchService.getBranchDashboardMetrics(targetBranchId, req.user);
    return res.status(200).json({
      success: true,
      data: dashboard,
    });
  } catch (error) {
    next(error);
  }
}

async function getBranchReports(req, res, next) {
  try {
    let targetBranchId = req.params.id;
    if (!targetBranchId || targetBranchId === 'current' || targetBranchId === 'my') {
      targetBranchId = getAuthoritativeBranchId(req.user);
    }
    const reportType = req.query.type || 'student';
    const report = await branchService.getBranchReports(targetBranchId, reportType, req.query, req.user);
    return res.status(200).json({
      success: true,
      data: report,
    });
  } catch (error) {
    next(error);
  }
}

async function deleteBranch(req, res, next) {
  try {
    const branchId = parseInt(req.params.id, 10);
    const timeOption = req.body?.timeOption || req.query?.timeOption || 'IMMEDIATE';
    const scheduledAt = req.body?.scheduledAt || req.query?.scheduledAt || null;
    const reason = req.body?.reason || req.query?.reason || 'Super Admin requested branch deletion';

    const result = await branchService.deleteBranch(branchId, { timeOption, scheduledAt, reason }, req.user, req);
    return res.status(200).json({
      success: true,
      message: result.message,
      data: result,
    });
  } catch (error) {
    next(error);
  }
}

async function submitBranchRequest(req, res, next) {
  try {
    const record = await branchRequestService.submitPublicBranchRequest(req.body, req);
    return res.status(201).json({
      success: true,
      message: `Branch request submitted! Your Temporary Tracking ID is ${record.trackingId}.`,
      data: record,
    });
  } catch (error) {
    next(error);
  }
}

async function trackBranchRequest(req, res, next) {
  try {
    const trackingId = req.query.trackingId || req.query.id || req.body?.trackingId;
    const record = await branchRequestService.trackBranchRequest(trackingId);
    return res.status(200).json({
      success: true,
      data: record,
    });
  } catch (error) {
    next(error);
  }
}

async function listBranchRequests(req, res, next) {
  try {
    const result = await branchRequestService.listBranchRequests(req.query);
    return res.status(200).json({
      success: true,
      data: result.items,
      meta: result.meta,
    });
  } catch (error) {
    next(error);
  }
}

async function processBranchRequest(req, res, next) {
  try {
    const updated = await branchRequestService.processBranchRequest(
      req.params.requestId,
      req.body,
      req.user,
      req
    );
    return res.status(200).json({
      success: true,
      message:
        updated.status === 'APPROVED'
          ? `Branch '${updated.branch?.name}' created with Registration ID ${updated.registrationId}.`
          : updated.status === 'REJECTED'
          ? 'Branch request rejected.'
          : 'Branch request updated.',
      data: updated,
    });
  } catch (error) {
    next(error);
  }
}

async function getBranchGlobalCourses(req, res, next) {
  try {
    let targetBranchId = req.params.id;
    if (!targetBranchId || targetBranchId === 'current' || targetBranchId === 'my') {
      targetBranchId = getAuthoritativeBranchId(req.user);
    }
    const result = await branchCourseService.getBranchGlobalCourseCatalog(targetBranchId, req.user);
    return res.status(200).json({
      success: true,
      data: result,
    });
  } catch (error) {
    next(error);
  }
}

async function updateBranchGlobalCourses(req, res, next) {
  try {
    let targetBranchId = req.params.id;
    if (!targetBranchId || targetBranchId === 'current' || targetBranchId === 'my') {
      targetBranchId = getAuthoritativeBranchId(req.user);
    }
    const result = await branchCourseService.syncBranchGlobalCourses(
      targetBranchId,
      req.body || {},
      req.user,
      req
    );
    return res.status(200).json({
      success: true,
      message: `Updated conducted global courses for '${result.branch.name}'.`,
      data: result,
    });
  } catch (error) {
    next(error);
  }
}

module.exports = {
  listBranches,
  getPublicBranches,
  createBranch,
  getBranch,
  getCurrentBranch,
  updateBranch,
  updateBranchStatus,
  assignBranchAdmin,
  getBranchOverview,
  getBranchDashboard,
  getBranchReports,
  deleteBranch,
  submitBranchRequest,
  trackBranchRequest,
  listBranchRequests,
  processBranchRequest,
  getBranchGlobalCourses,
  updateBranchGlobalCourses,
};
