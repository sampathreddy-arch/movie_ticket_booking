const asyncHandler = require('../utils/asyncHandler');
const { getDashboardStats, getReports } = require('../services/adminService');

/** Y. Navadeep (252U1R7100) - admin-only dashboard data. */
const getDashboard = asyncHandler(async (_req, res) => {
  const stats = await getDashboardStats();
  res.status(200).json({ success: true, stats });
});

const getAdminReports = asyncHandler(async (_req, res) => {
  const reports = await getReports();
  res.status(200).json({ success: true, reports });
});

module.exports = { getDashboard, getAdminReports };
