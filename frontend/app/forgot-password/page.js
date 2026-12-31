// ============================================================
// LSC ExamHub - Forgot Password (3-Step Security Question Flow)
// ============================================================

'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import PublicNavbar from '../../components/layout/PublicNavbar';
import PublicFooter from '../../components/layout/PublicFooter';
import Button from '../../components/ui/Button';
import Input from '../../components/ui/Input';
import Card from '../../components/ui/Card';
import Badge from '../../components/ui/Badge';
import api from '../../lib/api';
import { ShieldCheck, Lock, CheckCircle, ArrowRight, ArrowLeft, KeyRound } from 'lucide-react';

export default function ForgotPasswordPage() {
  const [step, setStep] = useState(1);
  const [identifier, setIdentifier] = useState('');
  const [studentId, setStudentId] = useState('');
  const [securityQuestion, setSecurityQuestion] = useState('');
  const [securityAnswer, setSecurityAnswer] = useState('');
  const [resetToken, setResetToken] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [success, setSuccess] = useState(false);

  // Step 1: Lookup identifier & fetch question
  const handleLookup = async (e) => {
    e.preventDefault();
    setErrorMsg('');
    setLoading(true);

    try {
      const res = await api.post('/auth/forgot-password', { identifier });
      if (res.success && res.data) {
        setStudentId(res.data.studentId);
        setSecurityQuestion(res.data.securityQuestion);
        setStep(2);
      }
    } catch (err) {
      setErrorMsg(err.message || 'Account not found with provided identifier.');
    } finally {
      setLoading(false);
    }
  };

  // Step 2: Verify security answer
  const handleVerifyAnswer = async (e) => {
    e.preventDefault();
    setErrorMsg('');
    setLoading(true);

    try {
      const res = await api.post('/auth/verify-security', {
        studentId,
        securityAnswer,
      });
      if (res.success && res.data) {
        setResetToken(res.data.resetToken);
        setStep(3);
      }
    } catch (err) {
      setErrorMsg(err.message || 'Incorrect answer to security question.');
    } finally {
      setLoading(false);
    }
  };

  // Step 3: Set new password
  const handleResetPassword = async (e) => {
    e.preventDefault();
    setErrorMsg('');

    if (newPassword.length < 6) {
      setErrorMsg('Password must be at least 6 characters.');
      return;
    }

    if (newPassword !== confirmPassword) {
      setErrorMsg('Passwords do not match.');
      return;
    }

    setLoading(true);
    try {
      const res = await api.post('/auth/reset-password', {
        resetToken,
        newPassword,
      });
      if (res.success) {
        setSuccess(true);
      }
    } catch (err) {
      setErrorMsg(err.message || 'Failed to update password.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-canvas">
      <PublicNavbar />

      <main className="flex-1 py-8 sm:py-16">
        <div className="max-w-md mx-auto px-4 sm:px-6">
          <Card className="border-gray-200 p-5 sm:p-8 shadow-subtle bg-white">
            <div className="text-center mb-6">
              <div className="w-12 h-12 bg-emerald-100 text-emerald-800 rounded-xl flex items-center justify-center mx-auto mb-3">
                <KeyRound className="w-6 h-6" />
              </div>
              <h1 className="text-xl font-bold text-gray-900">Account Password Recovery</h1>
              <p className="text-xs text-gray-500 mt-1">
                Recover your access securely using your registered security question
              </p>
            </div>

            {errorMsg && (
              <div className="mb-5 p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700 font-medium">
                {errorMsg}
              </div>
            )}

            {success ? (
              <div className="text-center space-y-4 py-4">
                <div className="w-12 h-12 bg-emerald-100 text-emerald-700 rounded-full flex items-center justify-center mx-auto">
                  <CheckCircle className="w-7 h-7" />
                </div>
                <h3 className="text-base font-bold text-gray-900">Password Updated!</h3>
                <p className="text-xs text-gray-500">
                  Your new password has been set and all previous sessions have been securely invalidated.
                </p>
                <Link href="/login">
                  <Button className="w-full mt-2">Proceed to Sign In</Button>
                </Link>
              </div>
            ) : (
              <>
                {/* Step 1: Identifier Entry */}
                {step === 1 && (
                  <form onSubmit={handleLookup} className="space-y-4">
                    <Input
                      label="Student ID or Registered Email"
                      required
                      placeholder="e.g. LSC2026-000001"
                      value={identifier}
                      onChange={(e) => setIdentifier(e.target.value)}
                      helperText="Enter the identifier registered with Learn Study Center."
                    />
                    <Button type="submit" loading={loading} className="w-full">
                      Verify Account
                      <ArrowRight className="w-4 h-4 ml-2" />
                    </Button>
                  </form>
                )}

                {/* Step 2: Answer Security Question */}
                {step === 2 && (
                  <form onSubmit={handleVerifyAnswer} className="space-y-4">
                    <div className="p-3 bg-emerald-50 rounded-lg border border-emerald-100 text-xs">
                      <span className="font-bold text-emerald-900 block mb-1">Registered Question:</span>
                      <p className="text-gray-800 font-medium">{securityQuestion}</p>
                    </div>

                    <Input
                      label="Your Security Answer"
                      required
                      placeholder="Enter the secret answer"
                      value={securityAnswer}
                      onChange={(e) => setSecurityAnswer(e.target.value)}
                    />

                    <div className="flex flex-col-reverse sm:flex-row gap-3">
                      <Button type="button" variant="outline" size="sm" onClick={() => setStep(1)} className="w-full sm:w-auto">
                        <ArrowLeft className="w-4 h-4 mr-1" /> Back
                      </Button>
                      <Button type="submit" loading={loading} size="sm" className="w-full sm:flex-1">
                        Verify Answer
                      </Button>
                    </div>
                  </form>
                )}

                {/* Step 3: New Password */}
                {step === 3 && (
                  <form onSubmit={handleResetPassword} className="space-y-4">
                    <Input
                      label="New Password"
                      type="password"
                      required
                      placeholder="At least 6 characters"
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                    />
                    <Input
                      label="Confirm New Password"
                      type="password"
                      required
                      placeholder="Re-enter password"
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                    />
                    <Button type="submit" loading={loading} className="w-full">
                      Set New Password
                      <Lock className="w-4 h-4 ml-2" />
                    </Button>
                  </form>
                )}
              </>
            )}

            <div className="mt-6 pt-4 border-t border-gray-100 text-center">
              <Link href="/login" className="text-xs font-semibold text-emerald-700 hover:underline">
                Return to Login
              </Link>
            </div>
          </Card>
        </div>
      </main>

      <PublicFooter />
    </div>
  );
}
