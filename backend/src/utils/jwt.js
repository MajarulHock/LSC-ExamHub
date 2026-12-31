// ============================================================
// LSC ExamHub - JWT Token Utility
// ============================================================

const jwt = require('jsonwebtoken');
const env = require('../config/env');

function generateTokens(payload) {
  const accessToken = jwt.sign(payload, env.jwt.accessSecret, {
    expiresIn: env.jwt.accessExpiresIn,
  });

  const refreshToken = jwt.sign(payload, env.jwt.refreshSecret, {
    expiresIn: env.jwt.refreshExpiresIn,
  });

  return { accessToken, refreshToken };
}

function verifyAccessToken(token) {
  try {
    return jwt.verify(token, env.jwt.accessSecret);
  } catch (error) {
    return null;
  }
}

function verifyRefreshToken(token) {
  try {
    return jwt.verify(token, env.jwt.refreshSecret);
  } catch (error) {
    return null;
  }
}

function generatePasswordResetToken(payload) {
  return jwt.sign(payload, env.jwt.accessSecret, { expiresIn: '15m' });
}

module.exports = {
  generateTokens,
  verifyAccessToken,
  verifyRefreshToken,
  generatePasswordResetToken,
};
