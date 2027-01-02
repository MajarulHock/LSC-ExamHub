// ============================================================
// LSC ExamHub - Admin Panel Student Registration Form
// Mirrors the 3-Section Front-End Admission Registration Form
// inside the Admin Panel with Extra Free / Pay Assignment Options
// ============================================================

'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Input from '../ui/Input';
import Select from '../ui/Select';
import Button from '../ui/Button';
import PriceDisplay from '../ui/PriceDisplay';
import { formatPriceOptionText, hasCustomPrice } from '../../lib/pricing';
import { compressDocumentFile, formatBytesCompact } from '../../lib/imageCompressor';
import {
  User,
  BookOpen,
  CreditCard,
  Lock,
  Building2,
  GraduationCap,
  Layers,
  CheckCircle,
  Check,
  Percent,
  Tag,
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Gift,
  Wallet,
  Upload,
} from 'lucide-react';

const DEFAULT_CLASSES = [
  'Class 5',
  'Class 6',
  'Class 7',
  'Class 8',
  'Class 9',
  'Class 10',
  'Class 11 Arts',
  'Class 11 Science',
  'Class 12',
  'Undergraduate',
  'Competitive Exam Prep',
];

const SECURITY_QUESTIONS = [
  { value: 'What was the name of your first school?', label: 'What was the name of your first school?' },
  { value: 'What is your favorite subject?', label: 'What is your favorite subject?' },
  { value: 'What is your birth city?', label: 'What is your birth city?' },
  { value: 'What was your childhood nickname?', label: 'What was your childhood nickname?' },
];

export function validateAdminStudentStep(stepNum, formData, isBranchAdmin) {
  if (stepNum === 1) {
    if (!formData.fullName?.trim()) return 'Please enter the student\'s Full Name.';
    if (!formData.fatherName?.trim()) return "Please enter Father's Name.";
    if (!formData.motherName?.trim()) return "Please enter Mother's Name.";
    if (!formData.email?.trim() || !formData.email.includes('@')) return 'Please enter a valid Email Address.';
    const cleanMobile = (formData.mobile || '').replace(/\D/g, '');
    if (cleanMobile.length !== 10) return 'Mobile number must be exactly 10 digits.';
    const cleanAadhaar = (formData.aadhaarNo || '').replace(/\D/g, '');
    if (cleanAadhaar.length !== 12) return 'Aadhaar number must be exactly 12 digits.';
    if (!formData.password || formData.password.length < 6) {
      return 'Account Password must be at least 6 characters long.';
    }
    if (formData.password !== formData.confirmPassword) {
      return 'Passwords do not match. Please verify password confirmation.';
    }
    if (!formData.securityAnswer?.trim()) {
      return 'Please provide an answer to the account recovery security question.';
    }
  }

  if (stepNum === 2) {
    if (!isBranchAdmin && (!formData.branchId || formData.branchId === 'GLOBAL')) {
      return 'Please select an Assigned Branch above before continuing.';
    }
    if (!formData.classLevel) {
      return 'Please select the Enrolled Class / Grade Level.';
    }
    if (
      (formData.enrollmentType === 'FULL_ADMISSION_WITH_EXAMS' || formData.enrollmentType === 'COURSE_ONLY') &&
      !formData.courseId
    ) {
      return 'Please select a Program / Course (or switch Admission Mode to Online Exam Plan Only if no course is offered).';
    }
  }

  return '';
}

export default function AdminStudentRegistrationForm({
  formData,
  setFormData,
  branches = [],
  courses = [],
  plans = [],
  academicClasses = [],
  isBranchAdmin = false,
  effectiveBranchId = '',
  step = 1,
  setStep,
  errorMsg = '',
  setErrorMsg,
  actionLoading = false,
  onCancel,
  documentFile = null,
  onDocumentFileChange,
  profileImageFile = null,
  onProfileImageFileChange,
}) {
  const [docMeta, setDocMeta] = useState(null);
  const [photoMeta, setPhotoMeta] = useState(null);
  const [compressingFiles, setCompressingFiles] = useState(false);

  const isSupportedImg = (file) => {
    const name = (file?.name || '').toLowerCase();
    const mime = (file?.type || '').toLowerCase();
    return ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'].includes(mime) || /\.(jpg|jpeg|png|webp)$/i.test(name);
  };
  const isSupportedDoc = (file) => {
    if (isSupportedImg(file)) return true;
    const name = (file?.name || '').toLowerCase();
    const mime = (file?.type || '').toLowerCase();
    return mime === 'application/pdf' || /\.pdf$/i.test(name);
  };

  const handleFilePick = async (e, kind) => {
    const picked = e.target.files?.[0];
    if (!picked) return;
    setErrorMsg && setErrorMsg('');
    if (kind === 'doc' && !isSupportedDoc(picked)) {
      setErrorMsg && setErrorMsg(`Unsupported file "${picked.name}" discarded. Only JPG, PNG, WebP, or PDF files are supported.`);
      e.target.value = '';
      setDocMeta(null);
      onDocumentFileChange && onDocumentFileChange(null);
      return;
    }
    if (kind === 'photo' && !isSupportedImg(picked)) {
      setErrorMsg && setErrorMsg(`Unsupported file "${picked.name}" discarded. Student Photo only accepts JPG, PNG, or WebP images.`);
      e.target.value = '';
      setPhotoMeta(null);
      onProfileImageFileChange && onProfileImageFileChange(null);
      return;
    }
    setCompressingFiles(true);
    try {
      const result = await compressDocumentFile(picked);
      if (kind === 'doc') {
        setDocMeta(result);
        onDocumentFileChange && onDocumentFileChange(result.file);
      } else {
        setPhotoMeta(result);
        onProfileImageFileChange && onProfileImageFileChange(result.file);
      }
    } catch (err) {
      setErrorMsg && setErrorMsg(err.message || 'Unable to process selected file within 200 KB.');
      e.target.value = '';
    } finally {
      setCompressingFiles(false);
    }
  };
  // Refresh authoritative branch-conducted courses & batches when effectiveBranchId changes
  const [branchScopedCourses, setBranchScopedCourses] = useState(null);
  useEffect(() => {
    let active = true;
    if (!effectiveBranchId || effectiveBranchId === 'GLOBAL') {
      setBranchScopedCourses(null);
      return undefined;
    }
    api
      .get(`/courses?branchId=${encodeURIComponent(effectiveBranchId)}`)
      .then((res) => {
        if (!active) return;
        if (res?.success && Array.isArray(res.data)) {
          setBranchScopedCourses(res.data);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [effectiveBranchId]);

  // 1. Filter courses available strictly at the selected branch level
  const branchLevelCourses = useMemo(() => {
    if (Array.isArray(branchScopedCourses)) return branchScopedCourses;
    if (!courses || courses.length === 0) return [];
    if (!effectiveBranchId) return courses;

    return courses.filter((course) => {
      if (course.branchId && String(course.branchId) !== String(effectiveBranchId)) {
        return false;
      }
      return true;
    });
  }, [branchScopedCourses, courses, effectiveBranchId]);

  // 2. Extract offered classes for the branch
  const branchClasses = useMemo(() => {
    const classSet = new Set();
    branchLevelCourses.forEach((c) => {
      if (c.classLevel && c.classLevel.trim() && c.classLevel.toUpperCase() !== 'ALL') {
        classSet.add(c.classLevel.trim());
      }
      if (c.subjects && Array.isArray(c.subjects)) {
        c.subjects.forEach((s) => {
          if (s.classLevel && s.classLevel.trim() && s.classLevel.toUpperCase() !== 'ALL') {
            classSet.add(s.classLevel.trim());
          }
        });
      }
    });

    const extracted = Array.from(classSet);
    if (extracted.length > 0) {
      return extracted.sort((a, b) => {
        const numA = parseInt(a.replace(/\D/g, ''), 10) || 999;
        const numB = parseInt(b.replace(/\D/g, ''), 10) || 999;
        if (numA !== numB) return numA - numB;
        return a.localeCompare(b);
      });
    }
    return academicClasses.length > 0 ? academicClasses : DEFAULT_CLASSES;
  }, [branchLevelCourses, academicClasses]);

  // Sync selected classLevel when branchClasses change
  useEffect(() => {
    if (branchClasses.length > 0 && !branchClasses.includes(formData.classLevel)) {
      setFormData((prev) => ({
        ...prev,
        classLevel: branchClasses[0],
      }));
    }
  }, [branchClasses, formData.classLevel, setFormData]);

  // 3. Filter Programs / Courses applicable for selected branch and classLevel
  const applicableCourses = useMemo(() => {
    if (!branchLevelCourses || branchLevelCourses.length === 0) return [];
    if (!formData.classLevel) return branchLevelCourses;

    const targetClass = formData.classLevel.toLowerCase().trim();
    return branchLevelCourses.filter((course) => {
      if (course.classLevel) {
        const cLevel = course.classLevel.toLowerCase().trim();
        if (cLevel === targetClass || cLevel === 'all' || cLevel === 'all classes') return true;
        if (cLevel.includes(targetClass) || targetClass.includes(cLevel)) return true;
      }
      if (course.subjects && Array.isArray(course.subjects)) {
        const hasMatch = course.subjects.some((s) => {
          if (!s.classLevel) return false;
          const sLevel = s.classLevel.toLowerCase().trim();
          return sLevel === targetClass || sLevel.includes(targetClass) || targetClass.includes(sLevel);
        });
        if (hasMatch) return true;
      }
      if (!course.classLevel && (!course.subjects || course.subjects.every((s) => !s.classLevel))) {
        return true;
      }
      return false;
    });
  }, [branchLevelCourses, formData.classLevel]);

  const selectedCourseObj = useMemo(() => {
    return (
      applicableCourses.find((c) => String(c.id) === String(formData.courseId)) ||
      branchLevelCourses.find((c) => String(c.id) === String(formData.courseId)) ||
      null
    );
  }, [applicableCourses, branchLevelCourses, formData.courseId]);

  const branchMatchedBatches = useMemo(() => {
    const raw = selectedCourseObj?.batches || [];
    return raw.filter((b) => {
      if (b.status && b.status !== 'ACTIVE') return false;
      if (!effectiveBranchId || effectiveBranchId === 'GLOBAL') return true;
      return !b.branchId || String(b.branchId) === String(effectiveBranchId);
    });
  }, [selectedCourseObj, effectiveBranchId]);

  // Keep courseId and batchId in sync when applicableCourses or branch batches change
  useEffect(() => {
    if (applicableCourses.length > 0) {
      const valid = applicableCourses.some((c) => String(c.id) === String(formData.courseId));
      if (!valid) {
        const first = applicableCourses[0];
        const validBatches = (first.batches || []).filter(
          (b) => (!b.status || b.status === 'ACTIVE') && (!effectiveBranchId || !b.branchId || String(b.branchId) === String(effectiveBranchId))
        );
        const firstBatchId = validBatches[0]?.id ? String(validBatches[0].id) : '';
        setFormData((prev) => ({
          ...prev,
          courseId: String(first.id),
          batchId: firstBatchId,
        }));
        return;
      }

      const batchValid = branchMatchedBatches.some((b) => String(b.id) === String(formData.batchId));
      if (!batchValid) {
        const nextBatchId = branchMatchedBatches[0]?.id ? String(branchMatchedBatches[0].id) : '';
        if (formData.batchId !== nextBatchId) {
          setFormData((prev) => ({ ...prev, batchId: nextBatchId }));
        }
      }
    } else if (formData.courseId !== '' || formData.batchId !== '') {
      setFormData((prev) => ({
        ...prev,
        courseId: '',
        batchId: '',
      }));
    }
  }, [applicableCourses, formData.courseId, formData.batchId, effectiveBranchId, branchMatchedBatches, setFormData]);

  const selectedPlanObj = useMemo(() => {
    return plans.find((p) => String(p.id) === String(formData.planId)) || plans[0] || null;
  }, [plans, formData.planId]);

  const selectedBranchObj = useMemo(() => {
    return branches.find((b) => String(b.id) === String(effectiveBranchId)) || null;
  }, [branches, effectiveBranchId]);

  // Fee Calculation with Extra Admin Free vs Pay options
  const feeCalculation = useMemo(() => {
    const rawCoursePrice = selectedCourseObj ? parseFloat(selectedCourseObj.price) || 0 : 0;
    const rawPlanPrice = selectedPlanObj ? parseFloat(selectedPlanObj.price) || 0 : 0;

    const wantsCourse =
      formData.enrollmentType === 'FULL_ADMISSION_WITH_EXAMS' ||
      formData.enrollmentType === 'COURSE_ONLY';
    const wantsPlan =
      formData.enrollmentType === 'FULL_ADMISSION_WITH_EXAMS' ||
      formData.enrollmentType === 'EXAM_ONLY';

    const isCourseFree = formData.courseBillingType === 'FREE';
    const isPlanFree = formData.planBillingType === 'FREE';

    const coursePayable = wantsCourse && !isCourseFree ? rawCoursePrice : 0;
    const planPayable = wantsPlan && !isPlanFree ? rawPlanPrice : 0;

    const subtotal = coursePayable + planPayable;
    const discountAmount =
      wantsCourse && wantsPlan && !isCourseFree && !isPlanFree
        ? Math.round(subtotal * 0.1)
        : 0;
    const finalPayable = Math.max(0, subtotal - discountAmount);

    return {
      rawCoursePrice,
      rawPlanPrice,
      wantsCourse,
      wantsPlan,
      isCourseFree,
      isPlanFree,
      coursePayable,
      planPayable,
      subtotal,
      discountAmount,
      finalPayable,
    };
  }, [
    selectedCourseObj,
    selectedPlanObj,
    formData.enrollmentType,
    formData.courseBillingType,
    formData.planBillingType,
  ]);

  // Ensure a default plan is selected when plans load
  useEffect(() => {
    if (plans.length > 0 && !plans.some((p) => String(p.id) === String(formData.planId))) {
      const def = plans.find((p) => p.code === 'PLAN-STANDARD') || plans[0];
      if (def) {
        setFormData((prev) => ({ ...prev, planId: String(def.id) }));
      }
    }
  }, [plans, formData.planId, setFormData]);

  const handleCourseChange = (newCourseId) => {
    const selected = applicableCourses.find((c) => String(c.id) === String(newCourseId));
    const validBatches = (selected?.batches || []).filter(
      (b) => (!b.status || b.status === 'ACTIVE') && (!effectiveBranchId || !b.branchId || String(b.branchId) === String(effectiveBranchId))
    );
    const firstBatchId = validBatches[0]?.id ? String(validBatches[0].id) : '';
    setFormData((prev) => ({
      ...prev,
      courseId: newCourseId,
      batchId: firstBatchId,
    }));
  };

  const handleMobileChange = (e) => {
    const val = e.target.value.replace(/\D/g, '').slice(0, 10);
    setFormData((prev) => ({ ...prev, mobile: val }));
  };

  const handleAadhaarChange = (e) => {
    const val = e.target.value.replace(/\D/g, '').slice(0, 12);
    setFormData((prev) => ({ ...prev, aadhaarNo: val }));
  };

  const handleNextSection = () => {
    setErrorMsg('');
    const err = validateAdminStudentStep(step, formData, isBranchAdmin);
    if (err) {
      setErrorMsg(err);
      return;
    }
    setStep((prev) => Math.min(3, prev + 1));
  };

  const handlePrevSection = () => {
    setErrorMsg('');
    setStep((prev) => Math.max(1, prev - 1));
  };

  return (
    <div className="space-y-4">
      {/* 3-Section Stepper Navigation */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 p-2 bg-gray-50 rounded-xl border border-gray-200">
        {[
          { num: 1, label: 'Section 1', title: 'Personal Details' },
          { num: 2, label: 'Section 2', title: 'Course Selection' },
          { num: 3, label: 'Section 3', title: 'Plan & Free / Pay' },
        ].map((s) => (
          <button
            key={s.num}
            type="button"
            onClick={() => {
              setErrorMsg('');
              setStep(s.num);
            }}
            className={`flex items-center gap-2 p-2 rounded-lg text-left transition-all ${
              step === s.num
                ? 'bg-white shadow-xs border border-emerald-200'
                : 'hover:bg-white/60'
            }`}
          >
            <div
              className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold flex-shrink-0 ${
                step === s.num
                  ? 'bg-emerald-700 text-white'
                  : step > s.num
                  ? 'bg-emerald-100 text-emerald-800'
                  : 'bg-gray-200 text-gray-500'
              }`}
            >
              {step > s.num ? '✓' : s.num}
            </div>
            <div className="min-w-0">
              <span className="text-[10px] font-bold text-gray-400 uppercase block leading-none">
                {s.label}
              </span>
              <span
                className={`text-xs font-bold block truncate mt-0.5 ${
                  step === s.num ? 'text-gray-900' : 'text-gray-500'
                }`}
              >
                {s.title}
              </span>
            </div>
          </button>
        ))}
      </div>

      {/* Inline Validation / API Error Banner inside Modal */}
      {errorMsg && (
        <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700 font-medium flex items-center gap-2">
          <AlertCircle className="w-4 h-4 flex-shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* ============================================================ */}
      {/* SECTION 1: STUDENT PERSONAL DETAILS & PORTAL CREDENTIALS     */}
      {/* ============================================================ */}
      {step === 1 && (
        <div className="space-y-4 animate-fade-in">
          <div className="flex items-center gap-2 border-b border-gray-100 pb-2">
            <User className="w-4 h-4 text-emerald-700" />
            <h4 className="text-sm font-bold text-gray-900">Section 1: Student Personal Details</h4>
          </div>

          <Input
            label="Full Name"
            required
            placeholder="e.g. Rahul Das"
            value={formData.fullName}
            onChange={(e) => setFormData({ ...formData, fullName: e.target.value })}
          />

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Input
              label="Father's Name"
              required
              placeholder="e.g. Subhash Das"
              value={formData.fatherName}
              onChange={(e) => setFormData({ ...formData, fatherName: e.target.value })}
            />
            <Input
              label="Mother's Name"
              required
              placeholder="e.g. Anjali Das"
              value={formData.motherName}
              onChange={(e) => setFormData({ ...formData, motherName: e.target.value })}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Input
              label="Date of Birth"
              type="date"
              value={formData.dateOfBirth}
              onChange={(e) => setFormData({ ...formData, dateOfBirth: e.target.value })}
            />
            <Select
              label="Gender"
              value={formData.gender}
              onChange={(e) => setFormData({ ...formData, gender: e.target.value })}
              placeholder=""
              options={[
                { value: 'Male', label: 'Male' },
                { value: 'Female', label: 'Female' },
                { value: 'Other', label: 'Other' },
              ]}
            />
          </div>

          <Input
            label="Residential Address"
            placeholder="House No., Street / Village, City, District, State, PIN"
            value={formData.address}
            onChange={(e) => setFormData({ ...formData, address: e.target.value })}
          />

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Input
              label="Email ID"
              type="email"
              required
              placeholder="e.g. rahul@example.com"
              value={formData.email}
              onChange={(e) => setFormData({ ...formData, email: e.target.value })}
            />

            <Input
              label="Mobile Number (Must be 10 Digits)"
              type="tel"
              required
              maxLength={10}
              placeholder="e.g. 9876543210"
              value={formData.mobile}
              onChange={handleMobileChange}
              helperText={`${(formData.mobile || '').length}/10 digits${
                (formData.mobile || '').length === 10 ? ' ✓ Valid' : ' (numbers only)'
              }`}
            />
          </div>

          <Input
            label="Aadhaar No (Must be 12 Digits)"
            type="text"
            required
            maxLength={12}
            placeholder="e.g. 123456789012"
            value={formData.aadhaarNo}
            onChange={handleAadhaarChange}
            helperText={`${(formData.aadhaarNo || '').length}/12 digits${
              (formData.aadhaarNo || '').length === 12 ? ' ✓ Valid Aadhaar' : ' (numeric only)'
            }`}
          />

          <div className="pt-3 border-t border-gray-100 space-y-3">
            <div className="flex items-center gap-1.5 text-xs font-bold text-gray-800 uppercase tracking-wider">
              <Lock className="w-3.5 h-3.5 text-emerald-700" />
              <span>Student Portal Password & Recovery Question</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Input
                label="Create Password (min 6 chars)"
                type="password"
                required
                placeholder="Minimum 6 characters"
                value={formData.password}
                onChange={(e) => setFormData({ ...formData, password: e.target.value })}
              />
              <Input
                label="Confirm Password"
                type="password"
                required
                placeholder="Re-enter password"
                value={formData.confirmPassword}
                onChange={(e) => setFormData({ ...formData, confirmPassword: e.target.value })}
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Select
                label="Security Question"
                required
                placeholder=""
                value={formData.securityQuestion}
                onChange={(e) => setFormData({ ...formData, securityQuestion: e.target.value })}
                options={SECURITY_QUESTIONS}
              />
              <Input
                label="Security Answer"
                required
                placeholder="Secret recovery answer"
                value={formData.securityAnswer}
                onChange={(e) => setFormData({ ...formData, securityAnswer: e.target.value })}
              />
            </div>
          </div>

          {/* Document & Photo Upload (Auto-compressed <= 200 KB) */}
          <div className="p-3 bg-emerald-50/50 rounded-xl border border-emerald-200 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold text-emerald-900 flex items-center gap-1.5">
                <Upload className="w-3.5 h-3.5 text-emerald-700" />
                Identity Document & Photograph
              </span>
              <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-emerald-100 text-emerald-800">
                Auto-compressed ≤ 200 KB
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-semibold text-gray-700 mb-1">
                  Admission / Aadhaar Document (Optional)
                </label>
                <input
                  type="file"
                  accept=".jpg,.jpeg,.png,.webp,.pdf,image/jpeg,image/png,image/webp,application/pdf"
                  onChange={(e) => handleFilePick(e, 'doc')}
                  className="block w-full text-xs text-gray-500 file:mr-2 file:py-1.5 file:px-2.5 file:rounded-lg file:border-0 file:text-[11px] file:font-semibold file:bg-white file:text-emerald-700 hover:file:bg-emerald-100 cursor-pointer border border-gray-200 rounded-lg bg-white"
                />
                {(docMeta || documentFile) && (
                  <p className="text-[11px] text-emerald-800 font-semibold mt-1">
                    ✓ {(documentFile || docMeta?.file)?.name} ({formatBytesCompact(docMeta?.finalSize || documentFile?.size)}
                    {docMeta?.wasCompressed ? ` from ${formatBytesCompact(docMeta.originalSize)}` : ''})
                  </p>
                )}
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-gray-700 mb-1">
                  Student Photo (Optional)
                </label>
                <input
                  type="file"
                  accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
                  onChange={(e) => handleFilePick(e, 'photo')}
                  className="block w-full text-xs text-gray-500 file:mr-2 file:py-1.5 file:px-2.5 file:rounded-lg file:border-0 file:text-[11px] file:font-semibold file:bg-white file:text-emerald-700 hover:file:bg-emerald-100 cursor-pointer border border-gray-200 rounded-lg bg-white"
                />
                {(photoMeta || profileImageFile) && (
                  <p className="text-[11px] text-emerald-800 font-semibold mt-1">
                    ✓ {(profileImageFile || photoMeta?.file)?.name} ({formatBytesCompact(photoMeta?.finalSize || profileImageFile?.size)}
                    {photoMeta?.wasCompressed ? ` from ${formatBytesCompact(photoMeta.originalSize)}` : ''})
                  </p>
                )}
              </div>
            </div>
            {compressingFiles && (
              <p className="text-[11px] text-amber-700 font-semibold">Compressing uploaded file cleanly to ≤ 200 KB...</p>
            )}
          </div>
        </div>
      )}

      {/* ============================================================ */}
      {/* SECTION 2: COURSE, CLASS & BRANCH SELECTION                  */}
      {/* ============================================================ */}
      {step === 2 && (
        <div className="space-y-4 animate-fade-in">
          <div className="flex items-center gap-2 border-b border-gray-100 pb-2">
            <BookOpen className="w-4 h-4 text-emerald-700" />
            <h4 className="text-sm font-bold text-gray-900">Section 2: Course & Branch Selection</h4>
          </div>

          {/* Assigned Branch Indicator */}
          <div className="p-3 bg-gray-50 rounded-xl border border-gray-200 flex items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2">
              <Building2 className="w-4 h-4 text-emerald-700 flex-shrink-0" />
              <div>
                <span className="font-bold text-gray-700 block">Selected Center / Branch:</span>
                <span className="text-emerald-900 font-extrabold">
                  {selectedBranchObj
                    ? `${selectedBranchObj.name} (${selectedBranchObj.branchCode})`
                    : isBranchAdmin
                    ? 'Your Assigned Branch'
                    : 'No Branch Selected — Please pick a branch above'}
                </span>
              </div>
            </div>
            {!effectiveBranchId && !isBranchAdmin && (
              <span className="text-[11px] font-bold text-red-600 bg-red-50 px-2 py-0.5 rounded border border-red-200">
                Required
              </span>
            )}
          </div>

          {/* Enrolled Class / Grade Level */}
          <div className="space-y-1">
            <label className="text-xs font-semibold text-gray-700 flex items-center gap-1.5">
              <GraduationCap className="w-3.5 h-3.5 text-emerald-700" />
              Select Enroll Class / Grade Level <span className="text-red-500">*</span>
            </label>
            <select
              required
              value={formData.classLevel}
              onChange={(e) => setFormData({ ...formData, classLevel: e.target.value })}
              className="w-full px-3 py-2 text-xs bg-white border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500 font-semibold text-emerald-900"
            >
              {branchClasses.length > 0 ? (
                branchClasses.map((clsName) => (
                  <option key={clsName} value={clsName}>
                    {clsName}
                  </option>
                ))
              ) : (
                <option value="">No classes available for this branch</option>
              )}
            </select>
            <p className="text-[11px] text-emerald-700 font-medium">
              Showing classes offered at {selectedBranchObj?.name || 'this branch'}. Selecting this class filters available courses.
            </p>
          </div>

          {/* Program / Course Selection */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label className="text-xs font-semibold text-gray-700 flex items-center gap-1.5">
                <BookOpen className="w-3.5 h-3.5 text-emerald-700" />
                Select Program / Course <span className="text-red-500">*</span>
              </label>
              <span className="text-[10px] bg-emerald-100 text-emerald-800 font-bold px-2 py-0.5 rounded-full">
                {applicableCourses.length} Course{applicableCourses.length === 1 ? '' : 's'} Applicable
              </span>
            </div>

            <select
              value={formData.courseId}
              onChange={(e) => handleCourseChange(e.target.value)}
              className="w-full px-3 py-2.5 text-xs bg-white border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500 font-medium"
            >
              {applicableCourses.length > 0 ? (
                applicableCourses.map((c) => (
                  <option key={c.id} value={String(c.id)}>
                    {c.code || 'CRS'}: {c.name} {c.classLevel ? `[${c.classLevel}]` : ''} — Fee: {formatPriceOptionText(c)}
                  </option>
                ))
              ) : (
                <option value="">No courses available for selected branch and class</option>
              )}
            </select>

            {selectedCourseObj && (
              <div className="p-3 bg-emerald-50/60 rounded-xl border border-emerald-100 text-xs text-emerald-900 flex items-center justify-between gap-2">
                <div>
                  <span className="font-bold block text-emerald-950">{selectedCourseObj.name}</span>
                  <span className="text-[11px] text-emerald-700">
                    Duration: {selectedCourseObj.duration || 'Full Session'} • Class: {selectedCourseObj.classLevel || formData.classLevel}
                  </span>
                </div>
                <div className="bg-white px-2.5 py-1.5 rounded-lg border border-emerald-200">
                  <PriceDisplay
                    item={selectedCourseObj}
                    size="xs"
                    align="right"
                    priceClassName="text-emerald-800"
                  />
                </div>
              </div>
            )}
          </div>

          {/* Batch Preference Selection */}
          <div className="space-y-1">
            <label className="text-xs font-semibold text-gray-700 flex items-center gap-1.5">
              <Layers className="w-3.5 h-3.5 text-emerald-700" />
              Select Batch Preference
            </label>
            <select
              value={formData.batchId}
              onChange={(e) => setFormData({ ...formData, batchId: e.target.value })}
              className="w-full px-3 py-2 text-xs bg-white border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500"
            >
              {branchMatchedBatches.length > 0 ? (
                branchMatchedBatches.map((b) => (
                  <option key={b.id} value={String(b.id)}>
                    {b.name} — {b.schedule || 'Regular Timing'}{b.instructor ? ` (${b.instructor})` : ''}
                  </option>
                ))
              ) : (
                <option value="">Default Regular Batch (Auto-Assigned)</option>
              )}
            </select>
          </div>
        </div>
      )}

      {/* ============================================================ */}
      {/* SECTION 3: COURSE / PLAN ASSIGNMENT & EXTRA FREE / PAY OPTION*/}
      {/* ============================================================ */}
      {step === 3 && (
        <div className="space-y-4 animate-fade-in">
          <div className="flex items-center gap-2 border-b border-gray-100 pb-2">
            <CreditCard className="w-4 h-4 text-emerald-700" />
            <h4 className="text-sm font-bold text-gray-900">
              Section 3: Admission Mode, Subscription Plan & Free / Pay Assignment
            </h4>
          </div>

          {/* 3 Admission Modes */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            {/* Option 1 */}
            <div
              onClick={() => setFormData({ ...formData, enrollmentType: 'FULL_ADMISSION_WITH_EXAMS' })}
              className={`p-3 rounded-xl border-2 cursor-pointer transition-all flex flex-col justify-between ${
                formData.enrollmentType === 'FULL_ADMISSION_WITH_EXAMS'
                  ? 'border-emerald-600 bg-emerald-50/70 shadow-xs'
                  : 'border-gray-200 bg-white hover:border-emerald-300'
              }`}
            >
              <div>
                <div className="flex items-center justify-between mb-1">
                  <span className="text-[10px] bg-emerald-700 text-white font-extrabold px-1.5 py-0.5 rounded">
                    COURSE + EXAMS
                  </span>
                  {formData.enrollmentType === 'FULL_ADMISSION_WITH_EXAMS' && (
                    <CheckCircle className="w-4 h-4 text-emerald-700" />
                  )}
                </div>
                <h5 className="font-bold text-xs text-gray-900">1. Full Admission + Online Exams</h5>
                <p className="text-[11px] text-gray-500 mt-1">
                  Course access + exam plan (10% discount when both paid).
                </p>
              </div>
            </div>

            {/* Option 2 */}
            <div
              onClick={() => setFormData({ ...formData, enrollmentType: 'COURSE_ONLY' })}
              className={`p-3 rounded-xl border-2 cursor-pointer transition-all flex flex-col justify-between ${
                formData.enrollmentType === 'COURSE_ONLY'
                  ? 'border-emerald-600 bg-emerald-50/70 shadow-xs'
                  : 'border-gray-200 bg-white hover:border-emerald-300'
              }`}
            >
              <div>
                <div className="flex items-center justify-between mb-1">
                  <span className="text-[10px] bg-blue-100 text-blue-800 font-bold px-1.5 py-0.5 rounded">
                    COURSE ONLY
                  </span>
                  {formData.enrollmentType === 'COURSE_ONLY' && (
                    <CheckCircle className="w-4 h-4 text-emerald-700" />
                  )}
                </div>
                <h5 className="font-bold text-xs text-gray-900">2. Course Fees Only</h5>
                <p className="text-[11px] text-gray-500 mt-1">
                  Study materials, PDFs & lectures without exam plan.
                </p>
              </div>
            </div>

            {/* Option 3 */}
            <div
              onClick={() => setFormData({ ...formData, enrollmentType: 'EXAM_ONLY' })}
              className={`p-3 rounded-xl border-2 cursor-pointer transition-all flex flex-col justify-between ${
                formData.enrollmentType === 'EXAM_ONLY'
                  ? 'border-emerald-600 bg-emerald-50/70 shadow-xs'
                  : 'border-gray-200 bg-white hover:border-emerald-300'
              }`}
            >
              <div>
                <div className="flex items-center justify-between mb-1">
                  <span className="text-[10px] bg-purple-100 text-purple-800 font-bold px-1.5 py-0.5 rounded">
                    PLAN ONLY
                  </span>
                  {formData.enrollmentType === 'EXAM_ONLY' && (
                    <CheckCircle className="w-4 h-4 text-emerald-700" />
                  )}
                </div>
                <h5 className="font-bold text-xs text-gray-900">3. Subscription Plan Only</h5>
                <p className="text-[11px] text-gray-500 mt-1">
                  Online examinations, AI scoring & OMR portal access.
                </p>
              </div>
            </div>
          </div>

          {/* Subscription Plan Selector */}
          {feeCalculation.wantsPlan && (
            <div className="space-y-2 p-3 bg-gray-50 rounded-xl border border-gray-200">
              <label className="block text-[11px] font-bold text-gray-800 uppercase tracking-wider">
                Select Online Examination Subscription Plan:
              </label>
              {plans.length > 0 ? (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  {plans.map((p) => {
                    const isSelected = String(p.id) === String(selectedPlanObj?.id);
                    return (
                      <div
                        key={p.id}
                        onClick={() => setFormData({ ...formData, planId: String(p.id) })}
                        className={`p-2.5 rounded-lg border-2 cursor-pointer transition-all ${
                          isSelected
                            ? 'border-emerald-700 bg-white shadow-xs'
                            : 'border-gray-200 bg-white/70 hover:border-gray-300'
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-bold text-gray-900 truncate">{p.name}</span>
                          {isSelected && <Check className="w-3.5 h-3.5 text-emerald-700 flex-shrink-0" />}
                        </div>
                        <div className="mt-1 mb-0.5">
                          <PriceDisplay item={p} size="sm" priceClassName="text-emerald-800" />
                        </div>
                        <div className="text-[10px] text-gray-500">
                          {p.durationDays} Days • {p.maxExams || 50} Exams
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <p className="text-xs text-amber-700">No active subscription plans found.</p>
              )}
            </div>
          )}

          {/* EXTRA ADMIN OPTION: GIVE COURSE OR SUBSCRIPTION PLAN FOR FREE OR FOR PAY */}
          <div className="p-3.5 bg-purple-50/70 rounded-xl border border-purple-200 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-extrabold text-purple-950 flex items-center gap-1.5">
                <Gift className="w-4 h-4 text-purple-700" />
                Admin Fee Control — Assign Course & Plan For Free or For Pay
              </span>
              <span className="text-[10px] font-bold bg-purple-100 text-purple-800 px-2 py-0.5 rounded-full">
                Extra Admin Option
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {/* Course Billing Option */}
              {feeCalculation.wantsCourse && (
                <div className="bg-white p-2.5 rounded-lg border border-purple-200/80 space-y-2">
                  <span className="text-[11px] font-bold text-gray-700 block">
                    Course Access ({selectedCourseObj?.name || 'Course'}):
                  </span>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setFormData({ ...formData, courseBillingType: 'PAY' })}
                      className={`py-2 px-2.5 rounded-lg border text-xs font-bold flex items-center justify-center gap-1.5 transition-all ${
                        formData.courseBillingType !== 'FREE'
                          ? 'bg-emerald-700 text-white border-emerald-700 shadow-xs'
                          : 'bg-gray-50 text-gray-700 border-gray-200 hover:bg-gray-100'
                      }`}
                    >
                      <Wallet className="w-3.5 h-3.5" />
                      Pay (₹{feeCalculation.rawCoursePrice})
                    </button>
                    <button
                      type="button"
                      onClick={() => setFormData({ ...formData, courseBillingType: 'FREE' })}
                      className={`py-2 px-2.5 rounded-lg border text-xs font-bold flex items-center justify-center gap-1.5 transition-all ${
                        formData.courseBillingType === 'FREE'
                          ? 'bg-purple-700 text-white border-purple-700 shadow-xs'
                          : 'bg-gray-50 text-gray-700 border-gray-200 hover:bg-gray-100'
                      }`}
                    >
                      <Gift className="w-3.5 h-3.5" />
                      Free (₹0)
                    </button>
                  </div>
                </div>
              )}

              {/* Subscription Plan Billing Option */}
              {feeCalculation.wantsPlan && (
                <div className="bg-white p-2.5 rounded-lg border border-purple-200/80 space-y-2">
                  <span className="text-[11px] font-bold text-gray-700 block">
                    Subscription Plan ({selectedPlanObj?.name || 'Exam Plan'}):
                  </span>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setFormData({ ...formData, planBillingType: 'PAY' })}
                      className={`py-2 px-2.5 rounded-lg border text-xs font-bold flex items-center justify-center gap-1.5 transition-all ${
                        formData.planBillingType !== 'FREE'
                          ? 'bg-emerald-700 text-white border-emerald-700 shadow-xs'
                          : 'bg-gray-50 text-gray-700 border-gray-200 hover:bg-gray-100'
                      }`}
                    >
                      <Wallet className="w-3.5 h-3.5" />
                      Pay (₹{feeCalculation.rawPlanPrice})
                    </button>
                    <button
                      type="button"
                      onClick={() => setFormData({ ...formData, planBillingType: 'FREE' })}
                      className={`py-2 px-2.5 rounded-lg border text-xs font-bold flex items-center justify-center gap-1.5 transition-all ${
                        formData.planBillingType === 'FREE'
                          ? 'bg-purple-700 text-white border-purple-700 shadow-xs'
                          : 'bg-gray-50 text-gray-700 border-gray-200 hover:bg-gray-100'
                      }`}
                    >
                      <Gift className="w-3.5 h-3.5" />
                      Free (₹0)
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Fee Calculation Breakdown Card */}
          <div className="p-3.5 bg-emerald-50/50 rounded-xl border border-emerald-200 space-y-1.5 text-xs">
            <div className="flex items-center justify-between border-b border-emerald-200/60 pb-1.5">
              <span className="font-bold text-gray-800 flex items-center gap-1.5">
                <Tag className="w-3.5 h-3.5 text-emerald-700" />
                Admission Fee Breakdown
              </span>
              <span className="text-[11px] font-bold text-emerald-800">
                {feeCalculation.finalPayable === 0 ? 'Complimentary Free Access' : 'Paid Enrollment'}
              </span>
            </div>

            {feeCalculation.wantsCourse && (
              <div className="flex justify-between text-gray-700">
                <span>Course ({selectedCourseObj?.name || 'Course'}):</span>
                {feeCalculation.isCourseFree ? (
                  <span className="font-bold text-purple-700">
                    <span className="line-through text-gray-400 mr-1.5">₹{feeCalculation.rawCoursePrice}</span>
                    FREE (₹0)
                  </span>
                ) : (
                  <span className="font-semibold">₹{feeCalculation.coursePayable}</span>
                )}
              </div>
            )}

            {feeCalculation.wantsCourse && selectedCourseObj && hasCustomPrice(selectedCourseObj) && (
              <div className="flex justify-between text-[11px] text-gray-600 pl-2">
                <span>{selectedCourseObj.customPriceLabel} (Course):</span>
                <span className="font-semibold text-gray-800">₹{Number(selectedCourseObj.customPriceAmount || 0).toLocaleString('en-IN')}</span>
              </div>
            )}

            {feeCalculation.wantsPlan && (
              <div className="flex justify-between text-gray-700">
                <span>Subscription Plan ({selectedPlanObj?.name || 'Exam Plan'}):</span>
                {feeCalculation.isPlanFree ? (
                  <span className="font-bold text-purple-700">
                    <span className="line-through text-gray-400 mr-1.5">₹{feeCalculation.rawPlanPrice}</span>
                    FREE (₹0)
                  </span>
                ) : (
                  <span className="font-semibold">₹{feeCalculation.planPayable}</span>
                )}
              </div>
            )}

            {feeCalculation.wantsPlan && selectedPlanObj && hasCustomPrice(selectedPlanObj) && (
              <div className="flex justify-between text-[11px] text-gray-600 pl-2">
                <span>{selectedPlanObj.customPriceLabel} (Plan):</span>
                <span className="font-semibold text-gray-800">₹{Number(selectedPlanObj.customPriceAmount || 0).toLocaleString('en-IN')}</span>
              </div>
            )}

            {feeCalculation.discountAmount > 0 && (
              <div className="flex justify-between font-bold text-emerald-800 bg-emerald-100/70 px-2 py-1 rounded">
                <span className="flex items-center gap-1">
                  <Percent className="w-3 h-3" /> 10% Full Admission Discount:
                </span>
                <span>-₹{feeCalculation.discountAmount}</span>
              </div>
            )}

            <div className="flex justify-between items-center pt-1.5 border-t border-emerald-200">
              <span className="font-extrabold text-gray-900">Total Payable Amount:</span>
              <span className="text-lg font-extrabold text-emerald-800">
                ₹{feeCalculation.finalPayable}{' '}
                {feeCalculation.finalPayable === 0 && (
                  <span className="text-xs font-bold text-purple-700">(FREE GRANT)</span>
                )}
              </span>
            </div>
          </div>

          {/* Payment Details when Payable > 0 */}
          {feeCalculation.finalPayable > 0 ? (
            <div className="p-3 bg-white rounded-xl border border-gray-200 grid grid-cols-1 sm:grid-cols-3 gap-3">
              <Select
                label="Payment Method"
                placeholder=""
                value={formData.paymentMethod}
                onChange={(e) => setFormData({ ...formData, paymentMethod: e.target.value })}
                options={[
                  { value: 'CASH', label: 'Cash at Branch Counter' },
                  { value: 'UPI', label: 'UPI / QR Transfer' },
                  { value: 'BANK_TRANSFER', label: 'Bank Transfer (NEFT/IMPS)' },
                  { value: 'CARD', label: 'Debit / Credit Card' },
                ]}
              />
              <Select
                label="Payment Verification"
                placeholder=""
                value={formData.paymentStatus}
                onChange={(e) => setFormData({ ...formData, paymentStatus: e.target.value })}
                options={[
                  { value: 'VERIFIED', label: 'Paid & Verified Immediately' },
                  { value: 'PENDING', label: 'Pending Verification' },
                ]}
              />
              <Input
                label="Transaction / Receipt No (Optional)"
                placeholder="e.g. REC-2026-001"
                value={formData.transactionId}
                onChange={(e) => setFormData({ ...formData, transactionId: e.target.value })}
              />
            </div>
          ) : (
            <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl text-xs text-emerald-900 flex items-center gap-2">
              <CheckCircle className="w-4 h-4 text-emerald-700 flex-shrink-0" />
              <span>
                Complimentary Free Access selected: Course / Subscription Plan will be activated immediately at <strong>₹0</strong> without payment verification required.
              </span>
            </div>
          )}
        </div>
      )}

      {/* Navigation Footer Buttons */}
      <div className="flex items-center justify-between gap-2 pt-3 border-t border-gray-100">
        <div>
          {step > 1 ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={actionLoading}
              onClick={handlePrevSection}
            >
              <ArrowLeft className="w-3.5 h-3.5 mr-1" />
              Previous Section
            </Button>
          ) : (
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={actionLoading}
              onClick={onCancel}
            >
              Cancel
            </Button>
          )}
        </div>

        <div className="flex items-center gap-2">
          {step > 1 && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={actionLoading}
              onClick={onCancel}
            >
              Cancel
            </Button>
          )}

          {step < 3 ? (
            <Button
              type="button"
              variant="primary"
              size="sm"
              onClick={handleNextSection}
              className="bg-emerald-700 hover:bg-emerald-800 text-white"
            >
              Continue to Next Section
              <ArrowRight className="w-3.5 h-3.5 ml-1" />
            </Button>
          ) : (
            <Button
              type="submit"
              variant="primary"
              size="sm"
              disabled={
                actionLoading ||
                (!isBranchAdmin && (!formData.branchId || formData.branchId === 'GLOBAL'))
              }
            >
              {actionLoading ? 'Provisioning Student...' : 'Provision Student Account'}
              <CheckCircle className="w-3.5 h-3.5 ml-1.5" />
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}
