// ============================================================
// LSC ExamHub - Student Courses, Catalog Purchase & Curriculum View
// ============================================================

'use client';

import React, { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import api, { resolveBackendAssetUrl } from '../../../lib/api';
import { useAuth } from '../../../context/AuthContext';
import { isSafeUrlForUse } from '../../../lib/linkSafety';
import Card from '../../../components/ui/Card';
import Badge from '../../../components/ui/Badge';
import Button from '../../../components/ui/Button';
import Modal from '../../../components/ui/Modal';
import ConfirmModal from '../../../components/ui/ConfirmModal';
import CoursePurchaseModal from '../../../components/student/CoursePurchaseModal';
import PriceDisplay from '../../../components/ui/PriceDisplay';
import CourseHighlightsPanel from '../../../components/courses/CourseHighlightsPanel';
import {
  BookOpen,
  CheckCircle,
  ArrowRight,
  Layers,
  Award,
  Eye,
  ExternalLink,
  ShoppingCart,
  Ticket,
  Clock,
} from 'lucide-react';

function resolveAssetUrl(url) {
  return resolveBackendAssetUrl(url);
}

export default function StudentCoursesPage() {
  const { user, refreshUser } = useAuth();
  const [courses, setCourses] = useState([]);
  const [enrolledIds, setEnrolledIds] = useState(new Set());
  const [pendingPaymentsByCourse, setPendingPaymentsByCourse] = useState(new Map());
  const [certificates, setCertificates] = useState([]);
  const [previewCert, setPreviewCert] = useState(null);
  const [purchaseCourse, setPurchaseCourse] = useState(null);
  const [statusMessage, setStatusMessage] = useState('');
  const [cancelCourseTarget, setCancelCourseTarget] = useState(null);
  const [cancellingCourse, setCancellingCourse] = useState(false);
  const [loading, setLoading] = useState(true);

  const loadCoursesData = useCallback(async () => {
    try {
      const profileId = user?.studentProfile?.id;
      const [res, certRes, profileRes, paymentsRes] = await Promise.all([
        api.get('/courses', {}, { bypassCache: true }),
        api.get('/certificates', {}, { bypassCache: true }).catch(() => ({ data: [] })),
        profileId ? api.get(`/students/${profileId}`, {}, { bypassCache: true }).catch(() => ({ data: null })) : Promise.resolve(null),
        api.get('/subscriptions/payments/my', {}, { bypassCache: true }).catch(() => ({ data: [] })),
      ]);

      if (res?.success && Array.isArray(res.data)) {
        setCourses(res.data);
      }
      if (certRes?.success && Array.isArray(certRes.data)) {
        setCertificates(certRes.data);
      }

      const idSet = new Set();
      if (profileRes?.success && profileRes.data) {
        const sp = profileRes.data;
        const inactiveCourseIds = new Set(
          (sp.enrollments || []).filter((e) => e.status !== 'ACTIVE').map((e) => e.courseId)
        );
        if (sp.courseId && !inactiveCourseIds.has(sp.courseId)) idSet.add(sp.courseId);
        (sp.enrollments || []).forEach((enr) => {
          if (enr.status === 'ACTIVE') idSet.add(enr.courseId);
        });
      } else if (user?.studentProfile?.courseId) {
        idSet.add(user.studentProfile.courseId);
      }
      setEnrolledIds(idSet);

      const pendingMap = new Map();
      const myPmts = paymentsRes?.success && Array.isArray(paymentsRes.data) ? paymentsRes.data : [];
      myPmts.forEach((p) => {
        if (p.courseId && p.status === 'PENDING') {
          pendingMap.set(p.courseId, p);
        }
      });
      setPendingPaymentsByCourse(pendingMap);
    } catch (err) {
      console.error('Failed to load student courses:', err);
    } finally {
      setLoading(false);
    }
  }, [user?.studentProfile?.id, user?.studentProfile?.courseId]);

  useEffect(() => {
    loadCoursesData();
  }, [loadCoursesData]);

  const handleConfirmCancelCourse = async () => {
    if (!cancelCourseTarget) return;
    setCancellingCourse(true);
    try {
      const res = await api.post(`/courses/${cancelCourseTarget.id}/cancel`);
      if (res?.success) {
        setStatusMessage(res.message || `Cancelled enrollment in "${cancelCourseTarget.name}".`);
        setCancelCourseTarget(null);
        await Promise.all([loadCoursesData(), refreshUser()]);
      }
    } catch (err) {
      setStatusMessage(err?.message || 'Unable to cancel course enrollment.');
    } finally {
      setCancellingCourse(false);
    }
  };

  const enrolledCourses = courses.filter((c) => enrolledIds.has(c.id));
  const availableCourses = courses.filter((c) => !enrolledIds.has(c.id));

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-gray-900 tracking-tight">My Courses &amp; Course Catalog</h1>
        <p className="text-xs text-gray-500 mt-0.5">
          Access your enrolled academic programs or purchase additional Global &amp; Branch courses with coupon codes
        </p>
      </div>

      {statusMessage && (
        <div role="status" aria-live="polite" className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-900 font-semibold flex items-center gap-2">
          <CheckCircle className="w-4 h-4 text-emerald-700 flex-shrink-0" />
          <span>{statusMessage}</span>
        </div>
      )}

      {/* Course Completion Certificates Section */}
      {certificates.length > 0 && (
        <Card className="border-purple-200 p-6 sm:p-8 bg-gradient-to-br from-purple-50/60 to-white space-y-4">
          <div className="flex items-center justify-between border-b border-purple-100 pb-3">
            <div className="flex items-center gap-2.5">
              <div className="w-10 h-10 rounded-xl bg-purple-100 text-purple-700 flex items-center justify-center">
                <Award className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-lg font-extrabold text-gray-900">Final Course Completion Certificates</h2>
                <p className="text-xs text-gray-500">Official completion certificates issued by your academy</p>
              </div>
            </div>
            <Badge variant="purple" size="sm">{certificates.length} Issued</Badge>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {certificates.map((cert) => {
              const certUrlSafe = !cert.blockedUnsafeLink && isSafeUrlForUse(cert.certificateUrl);
              const imgUrl = certUrlSafe ? resolveAssetUrl(cert.certificateUrl) : '';
              return (
                <div key={cert.id} className="p-4 rounded-xl bg-white border border-purple-200 shadow-xs space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <span className="text-[10px] font-mono font-bold text-purple-700 bg-purple-50 px-2 py-0.5 rounded border border-purple-200">
                        {cert.certificateCode}
                      </span>
                      <h3 className="text-sm font-bold text-gray-900 mt-1">{cert.title}</h3>
                      {cert.course && (
                        <p className="text-xs text-emerald-700 font-medium">{cert.course.name}</p>
                      )}
                      {cert.remarks && (
                        <p className="text-[11px] text-gray-500 mt-0.5">{cert.remarks}</p>
                      )}
                    </div>
                    <span className="text-[10px] text-gray-400">
                      {new Date(cert.issuedAt).toLocaleDateString()}
                    </span>
                  </div>

                  {/* Thumbnail Preview */}
                  <div
                    onClick={() => certUrlSafe && setPreviewCert(cert)}
                    className={`rounded-lg border border-gray-200 bg-gray-50 overflow-hidden h-44 flex items-center justify-center transition ${
                      certUrlSafe ? 'cursor-pointer hover:border-purple-400' : 'cursor-not-allowed'
                    }`}
                  >
                    {certUrlSafe && imgUrl ? (
                      <img
                        src={imgUrl}
                        alt={cert.title}
                        className="max-h-44 w-full object-contain"
                        onError={(e) => {
                          e.currentTarget.style.display = 'none';
                        }}
                      />
                    ) : (
                      <span className="text-xs font-semibold text-red-600 px-3 text-center">
                        Certificate link blocked by safety filter
                      </span>
                    )}
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-1">
                    {certUrlSafe ? (
                      <>
                        <Button size="sm" variant="primary" onClick={() => setPreviewCert(cert)}>
                          <Eye className="w-3.5 h-3.5 mr-1.5" />
                          Preview Certificate
                        </Button>
                        <a
                          href={imgUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-xs font-bold text-emerald-700 hover:underline"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                          Open Link
                        </a>
                      </>
                    ) : (
                      <span className="text-xs font-semibold text-red-600">External link blocked</span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </Card>
      )}

      {/* Certificate Full Preview Modal */}
      {previewCert && (
        <Modal
          isOpen={!!previewCert}
          onClose={() => setPreviewCert(null)}
          title={`${previewCert.title} (${previewCert.certificateCode})`}
          maxWidth="max-w-3xl"
        >
          <div className="space-y-4 text-xs">
            <div className="bg-gray-50 p-3 rounded-xl border border-gray-200 flex items-center justify-center min-h-[280px]">
              {isSafeUrlForUse(previewCert.certificateUrl) ? (
                <img
                  src={resolveAssetUrl(previewCert.certificateUrl)}
                  alt={previewCert.title}
                  className="max-h-[65vh] w-auto object-contain rounded-lg shadow-sm"
                />
              ) : (
                <span className="text-xs font-semibold text-red-600">Preview blocked: Unsafe URL detected</span>
              )}
            </div>
            <div className="flex items-center justify-between pt-2 border-t border-gray-100">
              {isSafeUrlForUse(previewCert.certificateUrl) ? (
                <a
                  href={resolveAssetUrl(previewCert.certificateUrl)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 text-emerald-700 font-bold hover:underline"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  Open / Download Full Certificate
                </a>
              ) : (
                <span className="text-xs font-semibold text-red-600">External link blocked</span>
              )}
              <Button size="sm" variant="outline" onClick={() => setPreviewCert(null)}>
                Close Preview
              </Button>
            </div>
          </div>
        </Modal>
      )}

      {/* Section 1: My Enrolled Courses */}
      <div className="space-y-4">
        <h2 className="text-base font-extrabold text-gray-900 flex items-center gap-2">
          <BookOpen className="w-4 h-4 text-emerald-700" />
          <span>My Enrolled Courses ({enrolledCourses.length})</span>
        </h2>

        {loading ? (
          <Card className="p-6 text-center text-xs text-gray-500">Loading your enrolled courses...</Card>
        ) : enrolledCourses.length === 0 ? (
          <Card className="p-6 text-center text-xs text-gray-500">
            You do not have any active course enrollments yet. Browse available courses below to purchase or enroll.
          </Card>
        ) : (
          <div className="space-y-6">
            {enrolledCourses.map((course) => (
              <Card key={course.id} className="border-gray-200 p-6 sm:p-8 bg-white">
                <div className="flex flex-col md:flex-row justify-between md:items-center gap-4 pb-6 border-b border-gray-100">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-mono text-xs font-bold text-emerald-800 bg-emerald-50 px-2.5 py-1 rounded">
                        {course.code}
                      </span>
                      <Badge variant="success" size="sm">Active Enrollment</Badge>
                      {course.scope === 'BRANCH' && course.branch && (
                        <Badge variant="purple" size="sm">{course.branch.name}</Badge>
                      )}
                    </div>
                    <h3 className="text-xl font-bold text-gray-900 mt-1">{course.name}</h3>
                    <p className="text-xs text-gray-500">{course.description}</p>
                    {course.features && (
                      <div className="pt-2">
                        <CourseHighlightsPanel
                          features={course.features}
                          title="Course Highlights"
                          maxItems={4}
                        />
                      </div>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2 flex-shrink-0">
                    <Link href="/student/materials">
                      <Button size="sm">
                        Open Study Materials
                        <ArrowRight className="w-4 h-4 ml-1.5" />
                      </Button>
                    </Link>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => setCancelCourseTarget(course)}
                      className="border-red-200 text-red-700 hover:bg-red-50"
                    >
                      Cancel Course
                    </Button>
                  </div>
                </div>

                {/* Subject Breakdown Grid */}
                <div className="mt-6">
                  <h4 className="text-xs font-bold text-gray-400 uppercase tracking-wider mb-4 flex items-center gap-2">
                    <Layers className="w-4 h-4 text-emerald-700" />
                    <span>Curriculum Subjects &amp; Modules:</span>
                  </h4>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {course.subjects?.map((subj) => (
                      <div key={subj.id} className="p-4 rounded-xl bg-gray-50 border border-gray-100 flex items-start gap-3">
                        <div className="w-8 h-8 rounded-lg bg-emerald-100 text-emerald-800 flex items-center justify-center flex-shrink-0 font-bold text-xs">
                          {subj.code ? subj.code.slice(-2) : '01'}
                        </div>
                        <div>
                          <h5 className="text-sm font-bold text-gray-900">{subj.name}</h5>
                          <p className="text-xs text-gray-500 mt-0.5">
                            {subj._count?.chapters || 0} Chapters • Practice Tests Included
                          </p>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </Card>
            ))}
          </div>
        )}
      </div>

      {/* Section 2: Available Courses to Purchase & Apply Coupons */}
      {availableCourses.length > 0 && (
        <div className="space-y-4 pt-2">
          <div>
            <h2 className="text-base font-extrabold text-gray-900 flex items-center gap-2">
              <ShoppingCart className="w-4 h-4 text-emerald-700" />
              <span>Available Courses to Purchase ({availableCourses.length})</span>
            </h2>
            <p className="text-xs text-gray-500 mt-0.5">
              Enroll in additional courses and apply course-specific coupon codes during checkout
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {availableCourses.map((c) => {
              const pendingPmt = pendingPaymentsByCourse.get(c.id);
              return (
                <Card key={c.id} className="border-gray-200 p-5 bg-white flex flex-col justify-between gap-4">
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <span className="font-mono text-[11px] font-bold text-emerald-800 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded">
                        {c.code}
                      </span>
                      {c.scope === 'BRANCH' && c.branch ? (
                        <Badge variant="purple" size="sm">{c.branch.name}</Badge>
                      ) : (
                        <Badge variant="success" size="sm">Global Course</Badge>
                      )}
                    </div>
                    <h3 className="text-base font-bold text-gray-900">{c.name}</h3>
                    {c.description && <p className="text-xs text-gray-500 line-clamp-2">{c.description}</p>}
                    {c.features && (
                      <CourseHighlightsPanel
                        features={c.features}
                        title="Course Highlights"
                        maxItems={3}
                      />
                    )}
                  </div>

                  <div className="pt-3 border-t border-gray-100 flex items-center justify-between gap-3">
                    <div>
                      <span className="text-[10px] text-gray-400 font-bold uppercase block">Course Fee</span>
                      <PriceDisplay item={c} size="md" priceClassName="text-gray-900" />
                    </div>

                    {pendingPmt ? (
                      <Badge variant="warning" size="sm">
                        <Clock className="w-3.5 h-3.5 mr-1" />
                        Payment Pending ({pendingPmt.paymentReference})
                      </Badge>
                    ) : (
                      <Button size="sm" onClick={() => setPurchaseCourse(c)}>
                        <Ticket className="w-3.5 h-3.5 mr-1.5" />
                        {Number(c.price || 0) > 0 ? 'Purchase / Apply Coupon' : 'Enroll Free'}
                      </Button>
                    )}
                  </div>
                </Card>
              );
            })}
          </div>
        </div>
      )}

      <CoursePurchaseModal
        isOpen={Boolean(purchaseCourse)}
        onClose={() => setPurchaseCourse(null)}
        course={purchaseCourse}
        onSuccess={async (res) => {
          setStatusMessage(res.message || 'Course purchase completed.');
          await Promise.all([loadCoursesData(), refreshUser()]);
        }}
      />

      <ConfirmModal
        isOpen={Boolean(cancelCourseTarget)}
        onClose={() => !cancellingCourse && setCancelCourseTarget(null)}
        onConfirm={handleConfirmCancelCourse}
        title="Cancel Course Enrollment"
        message={`Cancel your enrollment in "${cancelCourseTarget?.name || ''}"? You can re-enroll or be re-assigned once cancelled.`}
        confirmLabel="Confirm Cancellation"
        tone="danger"
        loading={cancellingCourse}
      />
    </div>
  );
}
