// ============================================================
// LSC ExamHub - Student Profile & Course Purchase Portal
// ============================================================

'use client';

import React, { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import { useAuth } from '../../../context/AuthContext';
import api from '../../../lib/api';
import Card from '../../../components/ui/Card';
import Button from '../../../components/ui/Button';
import Input from '../../../components/ui/Input';
import Badge from '../../../components/ui/Badge';
import CoursePurchaseModal from '../../../components/student/CoursePurchaseModal';
import PriceDisplay from '../../../components/ui/PriceDisplay';
import {
  ShieldCheck,
  CheckCircle,
  BookOpen,
  ShoppingCart,
  Clock,
  Ticket,
  ArrowRight,
  Building2,
} from 'lucide-react';

export default function StudentProfilePage() {
  const { user, refreshUser } = useAuth();
  const [profile, setProfile] = useState(null);
  const [availableCourses, setAvailableCourses] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [successMsg, setSuccessMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [purchaseCourse, setPurchaseCourse] = useState(null);

  const [formData, setFormData] = useState({
    mobile: '',
    address: '',
  });

  const loadProfileAndCourses = useCallback(async () => {
    try {
      if (!user?.studentProfile?.id) return;
      const [profileRes, coursesRes] = await Promise.all([
        api.get(`/students/${user.studentProfile.id}`),
        api.get('/courses').catch(() => ({ data: [] })),
      ]);

      if (profileRes?.success && profileRes.data) {
        setProfile(profileRes.data);
        setFormData({
          mobile: profileRes.data.mobile || '',
          address: profileRes.data.address || '',
        });
      }
      if (coursesRes?.success && Array.isArray(coursesRes.data)) {
        setAvailableCourses(coursesRes.data);
      }
    } catch (err) {
      console.error('Error fetching profile:', err);
    } finally {
      setLoading(false);
    }
  }, [user?.studentProfile?.id]);

  useEffect(() => {
    loadProfileAndCourses();
  }, [loadProfileAndCourses]);

  const handleUpdate = async (e) => {
    e.preventDefault();
    setSaving(true);
    setSuccessMsg('');
    setErrorMsg('');

    try {
      const res = await api.put(`/students/${profile.id}`, formData);
      if (res.success) {
        setSuccessMsg('Profile contact information updated successfully.');
        await refreshUser();
      }
    } catch (err) {
      setErrorMsg(err.message || 'Failed to update profile.');
    } finally {
      setSaving(false);
    }
  };

  const enrolledCourseIds = new Set(
    [
      ...(profile?.enrollments || []).filter((e) => e.status === 'ACTIVE').map((e) => e.courseId),
      profile?.courseId,
    ].filter(Boolean)
  );
  const pendingCoursePayments = (profile?.payments || []).filter(
    (p) => p.courseId && p.status === 'PENDING'
  );
  const pendingCourseMap = new Map(pendingCoursePayments.map((p) => [p.courseId, p]));
  const coursesToBuy = availableCourses.filter((c) => !enrolledCourseIds.has(c.id));

  return (
    <div className="max-w-5xl mx-auto space-y-8">
      <div>
        <h1 className="text-2xl font-bold text-gray-900 tracking-tight">Student Academic Profile</h1>
        <p className="text-xs text-gray-500 mt-0.5">
          Official enrollment records, verified contact details, and course purchases with discount coupons
        </p>
      </div>

      {successMsg && (
        <div role="status" aria-live="polite" className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-800 font-medium flex items-center gap-2">
          <CheckCircle className="w-4 h-4 text-emerald-600 flex-shrink-0" />
          <span>{successMsg}</span>
        </div>
      )}

      {errorMsg && (
        <div role="alert" className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700 font-medium">
          {errorMsg}
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-12 gap-8">
        {/* Left Column: ID Card Visual */}
        <div className="md:col-span-4 space-y-6">
          <Card className="text-center p-6 bg-white border-gray-200">
            <div className="w-24 h-24 rounded-full bg-emerald-800 text-white flex items-center justify-center font-bold text-3xl mx-auto mb-4 shadow-sm">
              {profile?.fullName ? profile.fullName.charAt(0).toUpperCase() : 'S'}
            </div>
            <h2 className="text-lg font-bold text-gray-900">{profile?.fullName || user?.name}</h2>
            <p className="font-mono text-xs font-extrabold text-emerald-800 bg-emerald-50 py-1 px-3 rounded-full inline-block mt-2">
              {profile?.studentId || user?.studentId || '—'}
            </p>
            {profile?.branch?.name && (
              <p className="text-[11px] font-semibold text-purple-700 mt-2 flex items-center justify-center gap-1">
                <Building2 className="w-3.5 h-3.5" />
                <span>{profile.branch.name}</span>
              </p>
            )}
            <div className="mt-4 pt-4 border-t border-gray-100 flex items-center justify-center gap-2">
              <Badge variant={profile?.approvalStatus || 'ACTIVE'} size="sm">
                Status: {profile?.approvalStatus || 'ACTIVE'}
              </Badge>
            </div>
          </Card>

          <Card className="bg-gray-50 border-gray-200 p-5 space-y-3 text-xs text-gray-600">
            <div className="flex items-center gap-2 font-bold text-gray-800">
              <ShieldCheck className="w-4 h-4 text-emerald-700" />
              <span>Identity Verification</span>
            </div>
            <p className="leading-relaxed">
              Your Student ID is permanently registered in the Learn Study Center central academic registry. Official transcripts and certificates will bear this identifier.
            </p>
          </Card>
        </div>

        {/* Right Column: Academic & Contact Records */}
        <div className="md:col-span-8 space-y-6">
          <Card className="bg-white border-gray-200 p-6 space-y-6">
            <h3 className="text-base font-bold text-gray-900 border-b border-gray-100 pb-3 flex items-center gap-2">
              <BookOpen className="w-4 h-4 text-emerald-700" />
              <span>Academic Enrollment Details</span>
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
              <div className="p-3.5 bg-gray-50 rounded-xl border border-gray-100">
                <span className="text-gray-400 font-bold uppercase text-[10px] block">Primary Course</span>
                <span className="font-bold text-gray-900 text-sm mt-0.5 block">
                  {profile?.course?.name || 'Not Assigned'}
                </span>
                {profile?.course?.code && (
                  <span className="text-emerald-700 font-mono text-[11px]">
                    {profile.course.code}
                  </span>
                )}
              </div>

              <div className="p-3.5 bg-gray-50 rounded-xl border border-gray-100">
                <span className="text-gray-400 font-bold uppercase text-[10px] block">Assigned Batch</span>
                <span className="font-bold text-gray-900 text-sm mt-0.5 block">
                  {profile?.batch?.name || 'Not Assigned'}
                </span>
                {profile?.batch?.schedule && (
                  <span className="text-gray-500 text-[11px]">
                    {profile.batch.schedule}
                  </span>
                )}
              </div>
            </div>

            {profile?.enrollments?.length > 0 && (
              <div className="space-y-2 text-xs">
                <span className="text-gray-500 font-bold uppercase text-[10px] block">
                  All Active Course Enrollments ({profile.enrollments.length})
                </span>
                <div className="flex flex-wrap gap-2">
                  {profile.enrollments.map((enr) => (
                    <span
                      key={enr.id}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-900 font-semibold"
                    >
                      <CheckCircle className="w-3.5 h-3.5 text-emerald-700" />
                      <span>{enr.course?.name || `Course #${enr.courseId}`}</span>
                    </span>
                  ))}
                </div>
              </div>
            )}

            <h3 className="text-base font-bold text-gray-900 border-b border-gray-100 pb-3 pt-2">
              Editable Contact Information
            </h3>

            <form onSubmit={handleUpdate} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <Input
                  label="Registered Email"
                  disabled
                  value={profile?.user?.email || user?.email || ''}
                  helperText="Primary email cannot be changed without admin request."
                />
                <Input
                  label="Mobile Number"
                  required
                  value={formData.mobile}
                  onChange={(e) => setFormData({ ...formData, mobile: e.target.value })}
                />
              </div>

              <Input
                label="Mailing Address"
                value={formData.address}
                onChange={(e) => setFormData({ ...formData, address: e.target.value })}
              />

              <div className="pt-2">
                <Button type="submit" loading={saving} size="sm">
                  Save Contact Changes
                </Button>
              </div>
            </form>
          </Card>

          {/* Purchase Courses Directly Inside Student Profile (with Coupon Support) */}
          <Card className="bg-white border-gray-200 p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-gray-100 pb-3">
              <div>
                <h3 className="text-base font-bold text-gray-900 flex items-center gap-2">
                  <ShoppingCart className="w-4 h-4 text-emerald-700" />
                  <span>Purchase Additional Courses &amp; Apply Coupons</span>
                </h3>
                <p className="text-xs text-gray-500 mt-0.5">
                  Enroll in Global or Branch courses directly from your profile and redeem course coupon codes.
                </p>
              </div>
              <Link href="/student/courses" className="text-xs font-bold text-emerald-700 hover:underline flex items-center gap-1">
                <span>View Full Catalog</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>

            {loading ? (
              <p className="text-xs text-gray-500 py-4 text-center">Loading available courses...</p>
            ) : coursesToBuy.length === 0 ? (
              <div className="p-4 rounded-xl bg-emerald-50/50 border border-emerald-200 text-xs text-emerald-900 font-medium text-center">
                You are currently enrolled in all active courses available for your profile.
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {coursesToBuy.map((c) => {
                  const pendingPmt = pendingCourseMap.get(c.id);
                  return (
                    <div
                      key={c.id}
                      className="p-4 rounded-xl border border-gray-200 bg-gray-50/60 flex flex-col justify-between gap-3"
                    >
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between gap-2 flex-wrap">
                          <span className="font-mono text-[10px] font-bold text-emerald-800 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded">
                            {c.code}
                          </span>
                          {c.scope === 'BRANCH' && c.branch ? (
                            <Badge variant="purple" size="sm">{c.branch.name}</Badge>
                          ) : (
                            <Badge variant="success" size="sm">Global Course</Badge>
                          )}
                        </div>
                        <h4 className="text-sm font-bold text-gray-900">{c.name}</h4>
                        {c.description && (
                          <p className="text-[11px] text-gray-500 line-clamp-2">{c.description}</p>
                        )}
                      </div>

                      <div className="pt-2 border-t border-gray-200/80 flex items-center justify-between gap-2">
                        <div>
                          <span className="text-[10px] text-gray-400 uppercase font-bold block">Fee</span>
                          <PriceDisplay item={c} size="sm" priceClassName="text-gray-900" />
                        </div>

                        {pendingPmt ? (
                          <Badge variant="warning" size="sm">
                            <Clock className="w-3 h-3 mr-1" />
                            Pending Verify
                          </Badge>
                        ) : (
                          <Button
                            type="button"
                            size="sm"
                            onClick={() => setPurchaseCourse(c)}
                          >
                            <Ticket className="w-3.5 h-3.5 mr-1" />
                            {Number(c.price || 0) > 0 ? 'Purchase / Coupon' : 'Enroll Free'}
                          </Button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </Card>
        </div>
      </div>

      <CoursePurchaseModal
        isOpen={Boolean(purchaseCourse)}
        onClose={() => setPurchaseCourse(null)}
        course={purchaseCourse}
        onSuccess={async (res) => {
          setSuccessMsg(res.message || 'Course purchase submitted successfully.');
          await Promise.all([loadProfileAndCourses(), refreshUser()]);
        }}
      />
    </div>
  );
}
