// ============================================================
// LSC ExamHub - Secure File Upload Middleware
// ============================================================

const multer = require('multer');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const env = require('../config/env');

// Ensure base upload directories exist
const uploadDirs = [
  path.join(__dirname, '../../uploads'),
  path.join(__dirname, '../../uploads/materials'),
  path.join(__dirname, '../../uploads/payment-proofs'),
  path.join(__dirname, '../../uploads/omr-scans'),
  path.join(__dirname, '../../uploads/profiles'),
  path.join(__dirname, '../../uploads/student-documents'),
  path.join(__dirname, '../../uploads/branding'),
  path.join(__dirname, '../../uploads/certificates'),
  path.join(__dirname, '../../uploads/announcements'),
  path.join(__dirname, '../../uploads/questions'),
];

uploadDirs.forEach((dir) => {
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
});

const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    let targetFolder = 'materials';
    if (file.fieldname === 'paymentProof') {
      targetFolder = 'payment-proofs';
    } else if (file.fieldname === 'omrScan') {
      targetFolder = 'omr-scans';
    } else if (file.fieldname === 'profileImage') {
      targetFolder = 'profiles';
    } else if (file.fieldname === 'documentFile') {
      targetFolder = 'student-documents';
    } else if (file.fieldname === 'qrImage' || file.fieldname === 'paymentQr' || file.fieldname === 'logoImage' || file.fieldname === 'logo') {
      targetFolder = 'branding';
    } else if (file.fieldname === 'certificateImage') {
      targetFolder = 'certificates';
    } else if (file.fieldname === 'announcementImage') {
      targetFolder = 'announcements';
    } else if (file.fieldname === 'questionImage') {
      targetFolder = 'questions';
    }
    cb(null, path.join(__dirname, `../../uploads/${targetFolder}`));
  },
  filename: (req, file, cb) => {
    // Generate unpredictable secure filename
    const uniqueSuffix = `${Date.now()}-${crypto.randomBytes(8).toString('hex')}`;
    const ext = path.extname(file.originalname).toLowerCase();
    cb(null, `${file.fieldname}-${uniqueSuffix}${ext}`);
  },
});

const fileFilter = (req, file, cb) => {
  const allowedExtensions = ['.pdf', '.jpg', '.jpeg', '.png', '.webp', '.doc', '.docx'];
  const ext = path.extname(file.originalname).toLowerCase();

  if (!allowedExtensions.includes(ext)) {
    return cb(new Error(`File extension '${ext}' is not permitted for security reasons.`), false);
  }

  cb(null, true);
};

const upload = multer({
  storage,
  limits: {
    fileSize: env.maxFileSizeMb * 1024 * 1024,
    fieldNestingDepth: 5,
    fields: 100,
    files: 20,
  },
  fileFilter,
});

module.exports = upload;
