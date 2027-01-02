// ============================================================
// LSC ExamHub - Comprehensive Student Admission Registration Wizard
// 3-Section Admission Flow:
// Section 1: Personal Details (Full name, Father's name, Mother's name,
//            DOB, Gender, Residential address, Email, Mobile [10 digits],
//            Aadhaar No [12 digits], and Account Password Credentials)
// Section 2: Course Selection (Branch, Enrolled Class, Program/Course
//            filtered by Enrolled Class, Batch preference)
// Section 3: Payment Section (1. Full Admission + Online Exams with 10% Instant Discount,
//            2. Course Fees Only, 3. Online Exam Fees Only)
// ============================================================

'use client';

import React, { useState, useEffect, useMemo } from 'react';
import Link from 'next/link';
import PublicNavbar from '../../components/layout/PublicNavbar';
import PublicFooter from '../../components/layout/PublicFooter';
import Button from '../../components/ui/Button';
import Input from '../../components/ui/Input';
import Select from '../../components/ui/Select';
import Card from '../../components/ui/Card';
import Badge from '../../components/ui/Badge';
import PriceDisplay from '../../components/ui/PriceDisplay';
import { formatPriceOptionText, hasCustomPrice, hasStrikethroughPrice } from '../../lib/pricing';
import api, { resolveBackendAssetUrl } from '../../lib/api';
import UpiQrCode from '../../components/ui/UpiQrCode';
import UpiPayButton from '../../components/ui/UpiPayButton';
import { compressDocumentFile, formatBytesCompact } from '../../lib/imageCompressor';
import {
  CheckCircle,
  Copy,
  ArrowRight,
  ArrowLeft,
  ShieldCheck,
  User,
  BookOpen,
  Lock,
  CreditCard,
  Check,
  AlertCircle,
  FileText,
  QrCode,
  Upload,
  Layers,
  HelpCircle,
  Building2,
  Tag,
  GraduationCap,
  Percent,
  Search,
  Printer,
} from 'lucide-react';

// ============================================================
// Comprehensive Admission Confirmation & Details Slip
// Displays the full details of applicant information, center,
// course, and payment details (supports print & copy)
// ============================================================
function AdmissionDetailsSlip({ data, onReset, isTrackedView = false }) {
  const [copiedId, setCopiedId] = useState(false);
  const [copiedSub, setCopiedSub] = useState(false);

  if (!data) return null;

  const copyText = (text, type) => {
    if (!text) return;
    navigator.clipboard.writeText(text);
    if (type === 'student') {
      setCopiedId(true);
      setTimeout(() => setCopiedId(false), 3000);
    } else {
      setCopiedSub(true);
      setTimeout(() => setCopiedSub(false), 3000);
    }
  };

  const printSlip = () => {
    window.print();
  };

  const statusLabel =
    data.approvalStatus === 'ACTIVE' || data.userStatus === 'ACTIVE' || data.status === 'ACTIVE'
      ? 'Approved & Active'
      : data.approvalStatus === 'REJECTED'
      ? 'Admission Rejected'
      : data.approvalStatus === 'SUSPENDED'
      ? 'Account Suspended'
      : 'Pending Administrator Verification';

  const statusVariant =
    statusLabel === 'Approved & Active'
      ? 'success'
      : statusLabel === 'Admission Rejected' || statusLabel === 'Account Suspended'
      ? 'danger'
      : 'warning';

  const formattedDob = data.dateOfBirth
    ? new Date(data.dateOfBirth).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })
    : '—';

  const formattedRegDate = data.registeredAt
    ? new Date(data.registeredAt).toLocaleDateString('en-IN', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      })
    : new Date().toLocaleDateString('en-IN');

  const modeText =
    data.enrollmentType === 'FULL_ADMISSION_WITH_EXAMS' || data.planName || data.subscriptionPlan?.name
      ? 'Full Admission + Online Exams (10% Instant Discount Applied)'
      : data.enrollmentType === 'EXAM_ONLY'
      ? 'Online Examination Fees Only'
      : 'Course Curriculum Materials Only';

  return (
    <Card
      id="admission-slip-printable"
      className="border-emerald-300 p-6 sm:p-8 print:p-5 bg-white shadow-card rounded-2xl space-y-6 print:space-y-3 animate-fade-in print:border print:border-emerald-700 print:shadow-none text-left"
    >
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 print:pb-2.5 border-b border-gray-100 print:border-gray-300">
        <div className="flex items-center gap-3">
          <div className="w-12 h-12 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center font-bold text-xl shadow-xs">
            <CheckCircle className="w-7 h-7" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="text-xs font-bold text-emerald-800 uppercase tracking-wider">
                {data.branchName || data.branch?.name || 'Learn Study Center'}
              </span>
              <Badge variant={statusVariant} size="sm">
                {statusLabel}
              </Badge>
            </div>
            <h2 className="text-lg sm:text-xl font-extrabold text-gray-900 tracking-tight">
              Student Admission Confirmation & Information Slip
            </h2>
          </div>
        </div>
      </div>

      {/* Primary Identifiers Highlight Bar */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {/* Official Student ID */}
        <div className="p-3.5 bg-emerald-50/80 rounded-xl border border-emerald-200">
          <span className="text-[10px] font-bold text-emerald-800 uppercase tracking-wider block">
            Official Student ID
          </span>
          <div className="flex items-center justify-between gap-2 mt-0.5">
            <span className="text-lg font-mono font-extrabold text-emerald-950">
              {data.studentId}
            </span>
            <button
              type="button"
              onClick={() => copyText(data.studentId, 'student')}
              className="p-1 rounded bg-white border border-emerald-200 text-emerald-700 hover:bg-emerald-100 transition print:hidden"
              title="Copy Student ID"
            >
              {copiedId ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
            </button>
          </div>
          <span className="text-[10px] text-emerald-700 block mt-0.5">Use for portal sign in &amp; tracking</span>
        </div>

        {/* Registration Date & Ref */}
        <div className="p-3.5 bg-gray-50 rounded-xl border border-gray-200">
          <span className="text-[10px] font-bold text-gray-500 uppercase tracking-wider block">
            Payment Ref / Registered
          </span>
          <div className="font-mono text-xs font-bold text-gray-900 mt-0.5 truncate">
            {data.paymentReference || data.payment?.paymentReference || 'Direct Center Submission'}
          </div>
          <span className="text-[10px] text-gray-500 block mt-0.5">
            {formattedRegDate}
          </span>
        </div>
      </div>

      {/* SECTION 1: FULL APPLICANT PERSONAL INFORMATION */}
      <div className="rounded-xl border border-gray-200 overflow-hidden text-left">
        <div className="bg-gray-50 px-4 py-2.5 border-b border-gray-200 flex items-center justify-between">
          <div className="flex items-center gap-2 text-xs font-bold text-gray-800">
            <User className="w-4 h-4 text-emerald-700" />
            <span>Applicant Personal Information</span>
          </div>
          <span className="text-[10px] font-semibold text-gray-500">Official Records</span>
        </div>

        <div className="p-4 print:p-3 grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4 print:gap-2.5 text-xs">
          <div>
            <span className="text-[10px] font-bold text-gray-400 uppercase tracking-wider block">
              Full Name
            </span>
            <span className="font-bold text-gray-900 text-sm block mt-0.5">
              {data.fullName}
            </span>
          </div>

          <div>
            <span className="text-[10px] font-bold text-gray-400 uppercase tracking-wider block">
              Father's Name
            </span>
            <span className="font-semibold text-gray-800 block mt-0.5">
              {data.fatherName || '—'}
            </span>
          </div>

          <div>
            <span className="text-[10px] font-bold text-gray-400 uppercase tracking-wider block">
              Mother's Name
            </span>
            <span className="font-semibold text-gray-800 block mt-0.5">
              {data.motherName || '—'}
            </span>
          </div>

          <div>
            <span className="text-[10px] font-bold text-gray-400 uppercase tracking-wider block">
              Date of Birth
            </span>
            <span className="font-semibold text-gray-800 block mt-0.5">
              {formattedDob}
            </span>
          </div>

          <div>
            <span className="text-[10px] font-bold text-gray-400 uppercase tracking-wider block">
              Gender
            </span>
            <span className="font-semibold text-gray-800 block mt-0.5">
              {data.gender || '—'}
            </span>
          </div>

          <div>
            <span className="text-[10px] font-bold text-gray-400 uppercase tracking-wider block">
              Mobile Number (10 Digits)
            </span>
            <span className="font-mono font-bold text-gray-900 block mt-0.5">
              +91 {data.mobile}
            </span>
          </div>

          <div>
            <span className="text-[10px] font-bold text-gray-400 uppercase tracking-wider block">
              Aadhaar Card No (12 Digits)
            </span>
            <span className="font-mono font-bold text-emerald-900 block mt-0.5">
              {data.aadhaarNo ? `${data.aadhaarNo.slice(0, 4)} ${data.aadhaarNo.slice(4, 8)} ${data.aadhaarNo.slice(8, 12)}` : '—'}
            </span>
          </div>

          <div>
            <span className="text-[10px] font-bold text-gray-400 uppercase tracking-wider block">
              Email Address
            </span>
            <span className="font-semibold text-gray-800 block mt-0.5 break-all">
              {data.email}
            </span>
          </div>

          <div className="sm:col-span-2 md:col-span-1">
            <span className="text-[10px] font-bold text-gray-400 uppercase tracking-wider block">
              Residential Address
            </span>
            <span className="font-medium text-gray-700 block mt-0.5">
              {data.address || '—'}
            </span>
          </div>
        </div>
      </div>

      {/* SECTION 2: ACADEMIC PROGRAM & CENTER ALLOCATION */}
      <div className="rounded-xl border border-gray-200 overflow-hidden text-left">
        <div className="bg-gray-50 px-4 py-2 print:py-1.5 border-b border-gray-200 flex items-center justify-between">
          <div className="flex items-center gap-2 text-xs font-bold text-gray-800">
            <BookOpen className="w-4 h-4 text-emerald-700" />
            <span>Academic Program & Center Allocation</span>
          </div>
          <span className="text-[10px] font-semibold text-gray-500">Center Enrolled</span>
        </div>

        <div className="p-4 print:p-3 grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4 print:gap-2.5 text-xs">
          <div>
            <span className="text-[10px] font-bold text-gray-400 uppercase tracking-wider block">
              Center Branch
            </span>
            <span className="font-bold text-gray-900 block mt-0.5">
              {data.branchName || data.branch?.name || 'Selected Branch'}
            </span>
            {(data.branchCode || data.branch?.branchCode) && (
              <span className="text-[10px] text-gray-500">
                Code: {data.branchCode || data.branch?.branchCode}
              </span>
            )}
          </div>

          <div>
            <span className="text-[10px] font-bold text-gray-400 uppercase tracking-wider block">
              Enrolled Class / Grade
            </span>
            <span className="font-bold text-emerald-800 block mt-0.5">
              {data.classLevel || 'Class 10'}
            </span>
          </div>

          <div>
            <span className="text-[10px] font-bold text-gray-400 uppercase tracking-wider block">
              Enrolled Course / Program
            </span>
            <span className="font-bold text-gray-900 block mt-0.5">
              {data.courseName || data.course?.name || 'Comprehensive Course'}
            </span>
            {(data.courseCode || data.course?.code) && (
              <span className="text-[10px] text-gray-500">
                Code: {data.courseCode || data.course?.code}
              </span>
            )}
          </div>

          <div>
            <span className="text-[10px] font-bold text-gray-400 uppercase tracking-wider block">
              Batch Preference
            </span>
            <span className="font-semibold text-gray-800 block mt-0.5">
              {data.batchName || data.batch?.name || 'Regular Batch'}
            </span>
            {(data.batchSchedule || data.batch?.schedule) && (
              <span className="text-[10px] text-gray-500 block truncate">
                {data.batchSchedule || data.batch?.schedule}
              </span>
            )}
          </div>
        </div>
      </div>

      {/* SECTION 3: FEE PAYMENT & ADMISSION MODE SUMMARY */}
      <div className="rounded-xl border border-gray-200 overflow-hidden text-left">
        <div className="bg-gray-50 px-4 py-2 print:py-1.5 border-b border-gray-200 flex items-center justify-between">
          <div className="flex items-center gap-2 text-xs font-bold text-gray-800">
            <CreditCard className="w-4 h-4 text-emerald-700" />
            <span>Admission Mode & Fee Payment Summary</span>
          </div>
          <span className="text-[10px] font-semibold text-gray-500">Payment Record</span>
        </div>

        <div className="p-4 print:p-3 grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4 print:gap-2.5 text-xs">
          <div className="sm:col-span-2">
            <span className="text-[10px] font-bold text-gray-400 uppercase tracking-wider block">
              Selected Admission Mode
            </span>
            <span className="font-bold text-gray-900 block mt-0.5">
              {modeText}
            </span>
            {(data.planName || data.subscriptionPlan?.name) && (
              <span className="text-[10px] text-emerald-700 font-semibold block mt-0.5">
                Examination Plan: {data.planName || data.subscriptionPlan?.name}
              </span>
            )}
          </div>

          <div>
            <span className="text-[10px] font-bold text-gray-400 uppercase tracking-wider block">
              Total Amount Paid / Due
            </span>
            <span className="text-base font-extrabold text-emerald-800 block mt-0.5">
              ₹{data.amount || data.payment?.amount || '0'}
            </span>
            <span className="text-[10px] text-gray-500">Method: {data.paymentMethod || data.payment?.paymentMethod || 'UPI'}</span>
          </div>

          <div>
            <span className="text-[10px] font-bold text-gray-400 uppercase tracking-wider block">
              Transaction ID / UTR
            </span>
            <span className="font-mono font-bold text-gray-900 block mt-0.5 truncate">
              {data.transactionId || data.payment?.transactionId || 'Verification Pending'}
            </span>
            <span className="text-[10px] text-amber-700 font-medium">Status: {data.payment?.status || 'PENDING'}</span>
          </div>
        </div>
      </div>

      {/* Acknowledgment & Tracking Note */}
      <div className="p-4 print:p-2.5 bg-emerald-50/50 rounded-xl text-left text-xs text-gray-700 space-y-1.5 border border-emerald-100">
        <p className="font-bold text-emerald-950 flex items-center gap-1.5">
          <ShieldCheck className="w-4 h-4 text-emerald-700" />
          <span>Admission Acknowledgment & Tracking Information:</span>
        </p>
        <p className="text-[11px] text-gray-600">
          Your admission details have been saved under Official Student ID <strong>{data.studentId}</strong>. You can track your admission status at any time by entering either your 12-digit Aadhaar Card Number or Official Student ID.
        </p>
      </div>

      {/* Print-Only Official Signature Bar */}
      <div className="hidden print:flex items-end justify-between pt-8 px-2 text-[10px] text-gray-700">
        <div className="text-center">
          <div className="w-44 border-t border-gray-400 pt-1 font-semibold">Applicant / Guardian Signature</div>
        </div>
        <div className="text-center">
          <div className="w-48 border-t border-gray-400 pt-1 font-semibold">Authorized Center Signatory & Stamp</div>
        </div>
      </div>

      {/* Action Footer */}
      <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-4 border-t border-gray-100 print:hidden">
        {onReset ? (
          <Button
            type="button"
            variant="outline"
            size="md"
            onClick={onReset}
            className="w-full sm:w-auto"
          >
            {isTrackedView ? 'Track Another Record' : 'Register Another Student'}
          </Button>
        ) : (
          <div />
        )}

        <Button
          type="button"
          variant="primary"
          size="md"
          onClick={printSlip}
          className="w-full sm:w-auto sm:ml-auto"
        >
          <Printer className="w-4 h-4 mr-1.5" />
          Print Slip
        </Button>
      </div>
    </Card>
  );
}

export default function RegisterPage() {
  const [step, setStep] = useState(1);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [fieldErrors, setFieldErrors] = useState({});
  const wizardCardRef = React.useRef(null);
  const [copiedStudentId, setCopiedStudentId] = useState(false);
  const [copiedTempSubId, setCopiedTempSubId] = useState(false);
  const [copiedUpi, setCopiedUpi] = useState(false);
  const [registeredStudent, setRegisteredStudent] = useState(null);

  // Tracking state
  const [activeTab, setActiveTab] = useState('register'); // 'register' | 'track'
  const [trackIdentifier, setTrackIdentifier] = useState('');
  const [trackLoading, setTrackLoading] = useState(false);
  const [trackError, setTrackError] = useState('');
  const [trackedRecord, setTrackedRecord] = useState(null);

  // Dynamic datasets from API (strictly real backend records — no fabricated fallback data)
  const [branches, setBranches] = useState([]);
  const [allCourses, setAllCourses] = useState([]);
  const [academicClasses, setAcademicClasses] = useState([]);
  const [plans, setPlans] = useState([]);
  const [useGlobalSubscription, setUseGlobalSubscription] = useState(false);
  const [proofFile, setProofFile] = useState(null);
  const [proofMeta, setProofMeta] = useState(null);
  const [documentFile, setDocumentFile] = useState(null);
  const [documentMeta, setDocumentMeta] = useState(null);
  const [profileImageFile, setProfileImageFile] = useState(null);
  const [profileImageMeta, setProfileImageMeta] = useState(null);
  const [compressingDoc, setCompressingDoc] = useState(false);
  const [showBankDetails, setShowBankDetails] = useState(false);
  const [formResetKey, setFormResetKey] = useState(0);
  const [preselectedCourseName, setPreselectedCourseName] = useState('');

  // Payment institute accounts populated from live API settings
  const [paymentSettings, setPaymentSettings] = useState({
    payment_upi_id: '',
    payment_account_name: '',
    payment_bank_name: '',
    payment_branch: '',
    payment_account_number: '',
    payment_ifsc_code: '',
    payment_qr_code_url: '',
    payment_qr_code_enabled: 'true',
    payment_dynamic_qr_enabled: 'true',
    global_bundle_discount_percent: 10,
  });

  const [formData, setFormData] = useState({
    // Section 1: Personal Details
    fullName: '',
    fatherName: '',
    motherName: '',
    dateOfBirth: '',
    gender: 'Male',
    address: '',
    email: '',
    mobile: '',
    aadhaarNo: '',
    password: '',
    confirmPassword: '',
    securityQuestion: 'What was the name of your first school?',
    securityAnswer: '',

    // Section 2: Course Selection
    branchId: '',
    classLevel: 'Class 10',
    courseId: '',
    batchId: '',

    // Section 3: Payment Options
    // 'FULL_ADMISSION_WITH_EXAMS' | 'COURSE_ONLY' | 'EXAM_ONLY'
    enrollmentType: 'FULL_ADMISSION_WITH_EXAMS',
    planId: '',
    amount: '0',
    paymentMethod: 'UPI',
    transactionId: '',
    agreedToTerms: true,
  });

  const securityQuestions = [
    { value: 'What was the name of your first school?', label: 'What was the name of your first school?' },
    { value: 'What is your favorite subject?', label: 'What is your favorite subject?' },
    { value: 'What is your birth city?', label: 'What is your birth city?' },
    { value: 'What was your childhood nickname?', label: 'What was your childhood nickname?' },
  ];

  // Default fallback classes
  const defaultClasses = [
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

  // 1. Initial Data Fetching
  useEffect(() => {
    async function loadInitialData() {
      try {
        const [coursesRes, plansRes, settingsRes, branchesRes, classesRes] = await Promise.all([
          api.get('/courses').catch(() => ({ data: [] })),
          api.get('/subscriptions/plans').catch(() => ({ data: [] })),
          api.get('/settings').catch(() => ({ data: {} })),
          api.get('/branches/public').catch(() => ({ data: [] })),
          api.get('/curriculum/classes').catch(() => ({ data: [] })),
        ]);

        // Branches
        const branchList =
          branchesRes?.data && Array.isArray(branchesRes.data) && branchesRes.data.length > 0
            ? branchesRes.data
            : Array.isArray(branchesRes) && branchesRes.length > 0
            ? branchesRes
            : [];

        setBranches(branchList);

        // Academic Classes
        const resolvedClassNames =
          classesRes?.data && Array.isArray(classesRes.data) && classesRes.data.length > 0
            ? classesRes.data.map((c) => c.name)
            : defaultClasses;
        setAcademicClasses(resolvedClassNames);

        // Courses (real database courses only, honoring optional ?courseId= query parameter)
        const loadedCourses =
          coursesRes?.data && Array.isArray(coursesRes.data) && coursesRes.data.length > 0
            ? coursesRes.data
            : [];
        setAllCourses(loadedCourses);

        const urlCourseId =
          typeof window !== 'undefined' ? new URLSearchParams(window.location.search).get('courseId') : null;
        const requestedCourse = urlCourseId
          ? loadedCourses.find((c) => String(c.id) === String(urlCourseId))
          : null;

        if (requestedCourse) {
          setPreselectedCourseName(requestedCourse.name || '');
          let requestedBranchId = requestedCourse.branchId ? String(requestedCourse.branchId) : '';
          if (!requestedBranchId && requestedCourse.scope === 'GLOBAL') {
            const eligibleBranch = branchList.find(
              (b) =>
                b.restrictGlobalCourses === false ||
                (Array.isArray(requestedCourse.branchGlobalCourses) &&
                  requestedCourse.branchGlobalCourses.some((bg) => String(bg.branchId) === String(b.id)))
            );
            requestedBranchId = eligibleBranch?.id
              ? String(eligibleBranch.id)
              : branchList[0]?.id
              ? String(branchList[0].id)
              : '';
          } else if (!requestedBranchId && branchList[0]?.id) {
            requestedBranchId = String(branchList[0].id);
          }
          const subjectClassLevel = requestedCourse.subjects?.find(
            (s) => s.classLevel && s.classLevel.trim() && s.classLevel.toUpperCase() !== 'ALL'
          )?.classLevel;
          const requestedClassLevel =
            requestedCourse.classLevel &&
            requestedCourse.classLevel.trim() &&
            requestedCourse.classLevel.toUpperCase() !== 'ALL'
              ? requestedCourse.classLevel.trim()
              : subjectClassLevel?.trim() || resolvedClassNames[0] || '';
          const requestedBatchId = requestedCourse.batches?.[0]?.id
            ? String(requestedCourse.batches[0].id)
            : '';

          setFormData((prev) => ({
            ...prev,
            branchId: requestedBranchId || prev.branchId,
            classLevel: requestedClassLevel || prev.classLevel,
            courseId: String(requestedCourse.id),
            batchId: requestedBatchId,
          }));
        } else {
          setFormData((prev) => ({
            ...prev,
            branchId: prev.branchId || (branchList[0]?.id ? String(branchList[0].id) : ''),
            classLevel: prev.classLevel || resolvedClassNames[0] || '',
          }));
        }

        // Subscription Plans (honors optional ?planId= query parameter from /pricing)
        if (plansRes?.data && Array.isArray(plansRes.data) && plansRes.data.length > 0) {
          setPlans(plansRes.data);
          const urlPlanId = typeof window !== 'undefined' ? new URLSearchParams(window.location.search).get('planId') : null;
          const requestedPlan = urlPlanId ? plansRes.data.find((p) => String(p.id) === String(urlPlanId)) : null;
          if (requestedPlan && requestedPlan.scope !== 'BRANCH') {
            setUseGlobalSubscription(true);
          }
          if (requestedPlan) {
            setFormData((prev) => ({
              ...prev,
              planId: String(requestedPlan.id),
            }));
          }
        } else {
          setPlans([]);
          setFormData((prev) => ({
            ...prev,
            enrollmentType: 'COURSE_ONLY',
            planId: '',
          }));
        }

        // Payment Settings
        if (settingsRes?.data) {
          const s = settingsRes.data;
          const parsedGlobalDisc = Number(s.global_bundle_discount_percent);
          setPaymentSettings((prev) => ({
            ...prev,
            payment_upi_id: s.payment_upi_id || s.upi_id || prev.payment_upi_id,
            payment_account_name: s.payment_account_name || s.upi_account_name || prev.payment_account_name,
            payment_bank_name: s.payment_bank_name || prev.payment_bank_name,
            payment_branch: s.payment_branch || prev.payment_branch,
            payment_account_number: s.payment_account_number || prev.payment_account_number,
            payment_ifsc_code: s.payment_ifsc_code || prev.payment_ifsc_code,
            payment_qr_code_url: s.payment_qr_code_url || prev.payment_qr_code_url,
            payment_qr_code_enabled:
              s.payment_qr_code_enabled !== undefined ? String(s.payment_qr_code_enabled) : 'true',
            payment_dynamic_qr_enabled:
              s.payment_dynamic_qr_enabled !== undefined ? String(s.payment_dynamic_qr_enabled) : 'true',
            global_bundle_discount_percent: Number.isFinite(parsedGlobalDisc) ? parsedGlobalDisc : 10,
          }));
        }
      } catch (err) {
        console.error('Failed to load admission parameters:', err);
      }
    }

    loadInitialData();
  }, []);

  // 1b. Refresh authoritative branch-conducted courses when user changes Branch selection
  const [branchScopedCourses, setBranchScopedCourses] = useState(null);
  useEffect(() => {
    let active = true;
    if (!formData.branchId) {
      setBranchScopedCourses(null);
      return undefined;
    }
    api
      .get(`/courses?branchId=${encodeURIComponent(formData.branchId)}`)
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
  }, [formData.branchId]);

  // 2. Filter courses available strictly at the selected branch level (only branch's own + enabled Global courses)
  const branchLevelCourses = useMemo(() => {
    if (Array.isArray(branchScopedCourses)) return branchScopedCourses;
    if (!allCourses || allCourses.length === 0) return [];
    if (!formData.branchId) return allCourses;

    const selectedBr = branches.find((b) => String(b.id) === String(formData.branchId));
    const isRestricted = selectedBr ? selectedBr.restrictGlobalCourses !== false : true;

    return allCourses.filter((course) => {
      if (course.scope === 'BRANCH') {
        return Boolean(course.branchId && String(course.branchId) === String(formData.branchId));
      }
      if (!isRestricted) return true;
      return (
        Array.isArray(course.branchGlobalCourses) &&
        course.branchGlobalCourses.some((bg) => String(bg.branchId) === String(formData.branchId))
      );
    });
  }, [branchScopedCourses, allCourses, branches, formData.branchId]);

  // 3. Extract only those classes that are offered at this branch level
  const branchClasses = useMemo(() => {
    if (!branchLevelCourses || branchLevelCourses.length === 0) return [];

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
      // Sort in standard natural academic order
      return extracted.sort((a, b) => {
        const numA = parseInt(a.replace(/\D/g, ''), 10) || 999;
        const numB = parseInt(b.replace(/\D/g, ''), 10) || 999;
        if (numA !== numB) return numA - numB;
        return a.localeCompare(b);
      });
    }

    return academicClasses.length > 0 ? academicClasses : defaultClasses;
  }, [branchLevelCourses, academicClasses]);

  // 4. Synchronize selected class with available branch classes
  useEffect(() => {
    if (branchClasses.length > 0) {
      const isCurrentClassValid = branchClasses.includes(formData.classLevel);
      if (!isCurrentClassValid) {
        setFormData((prev) => ({
          ...prev,
          classLevel: branchClasses[0],
        }));
      }
    }
  }, [branchClasses, formData.classLevel]);

  // 5. Filter Programs / Courses Applicable for Selected Branch and Enrolled Class Level
  const applicableCourses = useMemo(() => {
    if (!branchLevelCourses || branchLevelCourses.length === 0) return [];
    if (!formData.classLevel) return branchLevelCourses;

    const targetClass = formData.classLevel.toLowerCase().trim();

    return branchLevelCourses.filter((course) => {
      // 1. Direct match on course.classLevel
      if (course.classLevel) {
        const cLevel = course.classLevel.toLowerCase().trim();
        if (cLevel === targetClass || cLevel === 'all' || cLevel === 'all classes') return true;
        if (cLevel.includes(targetClass) || targetClass.includes(cLevel)) return true;
      }

      // 2. Match on subjects linked to course
      if (course.subjects && Array.isArray(course.subjects)) {
        const hasMatchingSubject = course.subjects.some((s) => {
          if (!s.classLevel) return false;
          const sLevel = s.classLevel.toLowerCase().trim();
          return sLevel === targetClass || sLevel.includes(targetClass) || targetClass.includes(sLevel);
        });
        if (hasMatchingSubject) return true;
      }

      // 3. Fallback: if course has no class restriction or name includes class
      if (!course.classLevel && (!course.subjects || course.subjects.every((s) => !s.classLevel))) {
        if (course.name && course.name.toLowerCase().includes(targetClass)) return true;
        return true;
      }

      return false;
    });
  }, [branchLevelCourses, formData.classLevel]);

  // Selected entities
  const selectedCourseObj = useMemo(() => {
    return (
      applicableCourses.find((c) => String(c.id) === String(formData.courseId)) ||
      branchLevelCourses.find((c) => String(c.id) === String(formData.courseId)) ||
      applicableCourses[0] ||
      null
    );
  }, [applicableCourses, branchLevelCourses, formData.courseId]);

  // Filter batches strictly to active batches matching the chosen branch (plus global fallback)
  const branchMatchedBatches = useMemo(() => {
    const raw = selectedCourseObj?.batches || [];
    return raw.filter((b) => {
      if (b.status && b.status !== 'ACTIVE') return false;
      if (!formData.branchId) return true;
      return !b.branchId || String(b.branchId) === String(formData.branchId);
    });
  }, [selectedCourseObj, formData.branchId]);

  // Keep selected course and batch in sync when applicable courses OR branch batches change
  useEffect(() => {
    if (applicableCourses && applicableCourses.length > 0) {
      const isCurrentCourseValid = applicableCourses.some((c) => String(c.id) === String(formData.courseId));
      if (!isCurrentCourseValid) {
        const first = applicableCourses[0];
        const validBatches = (first.batches || []).filter(
          (b) => (!b.status || b.status === 'ACTIVE') && (!formData.branchId || !b.branchId || String(b.branchId) === String(formData.branchId))
        );
        const firstBatchId = validBatches[0]?.id ? String(validBatches[0].id) : '';
        setFormData((prev) => ({
          ...prev,
          courseId: String(first.id),
          batchId: firstBatchId,
        }));
        return;
      }

      const isCurrentBatchValid = branchMatchedBatches.some((b) => String(b.id) === String(formData.batchId));
      if (!isCurrentBatchValid) {
        const nextBatchId = branchMatchedBatches[0]?.id ? String(branchMatchedBatches[0].id) : '';
        if (formData.batchId !== nextBatchId) {
          setFormData((prev) => ({ ...prev, batchId: nextBatchId }));
        }
      }
    } else if (formData.courseId || formData.batchId) {
      setFormData((prev) => ({
        ...prev,
        courseId: '',
        batchId: '',
      }));
    }
  }, [applicableCourses, formData.courseId, formData.branchId, formData.batchId, branchMatchedBatches]);

  // Handle course dropdown change
  const handleCourseChange = (selectedCourseId) => {
    const selected = applicableCourses.find((c) => String(c.id) === String(selectedCourseId));
    const validBatches = (selected?.batches || []).filter(
      (b) => (!b.status || b.status === 'ACTIVE') && (!formData.branchId || !b.branchId || String(b.branchId) === String(formData.branchId))
    );
    const firstBatchId = validBatches[0]?.id ? String(validBatches[0].id) : '';
    setFormData((prev) => ({
      ...prev,
      courseId: selectedCourseId,
      batchId: firstBatchId,
    }));
  };

  const selectedBranchObj = useMemo(() => {
    return branches.find((b) => String(b.id) === String(formData.branchId)) || branches[0] || null;
  }, [branches, formData.branchId]);

  const branchPlans = useMemo(() => {
    if (!formData.branchId) return [];
    return plans.filter((p) => p.scope === 'BRANCH' && String(p.branchId) === String(formData.branchId));
  }, [plans, formData.branchId]);

  const globalPlans = useMemo(() => {
    return plans.filter((p) => p.scope !== 'BRANCH');
  }, [plans]);

  const visiblePlans = useMemo(() => {
    if (useGlobalSubscription && globalPlans.length > 0) return globalPlans;
    if (branchPlans.length > 0) return branchPlans;
    if (selectedCourseObj && selectedCourseObj.scope !== 'BRANCH' && globalPlans.length > 0) {
      return globalPlans;
    }
    return [];
  }, [useGlobalSubscription, branchPlans, globalPlans, selectedCourseObj]);

  const selectedPlanObj = useMemo(() => {
    return visiblePlans.find((p) => String(p.id) === String(formData.planId)) || visiblePlans[0] || null;
  }, [visiblePlans, formData.planId]);

  const selectedBatchObj = useMemo(() => {
    return branchMatchedBatches.find((b) => String(b.id) === String(formData.batchId)) || null;
  }, [branchMatchedBatches, formData.batchId]);

  const hasSubscriptionPlans = visiblePlans.length > 0;
  const effectiveEnrollmentType = hasSubscriptionPlans ? formData.enrollmentType : 'COURSE_ONLY';

  useEffect(() => {
    if (!hasSubscriptionPlans) {
      if (formData.enrollmentType !== 'COURSE_ONLY' || formData.planId !== '') {
        setFormData((prev) => ({ ...prev, enrollmentType: 'COURSE_ONLY', planId: '' }));
      }
    } else if (!visiblePlans.some((p) => String(p.id) === String(formData.planId))) {
      const def = visiblePlans.find((p) => p.code === 'PLAN-STANDARD') || visiblePlans[0];
      if (def) {
        setFormData((prev) => ({ ...prev, planId: String(def.id) }));
      }
    }
  }, [hasSubscriptionPlans, visiblePlans, formData.enrollmentType, formData.planId]);

  const bundleDiscountPercent = useMemo(() => {
    const raw =
      selectedBranchObj?.bundleDiscountPercent !== undefined && selectedBranchObj?.bundleDiscountPercent !== null
        ? Number(selectedBranchObj.bundleDiscountPercent)
        : Number(paymentSettings.global_bundle_discount_percent ?? 10);
    return Number.isFinite(raw) ? Math.max(0, Math.min(100, raw)) : 10;
  }, [selectedBranchObj, paymentSettings.global_bundle_discount_percent]);

  // Active Payment Coordinates: Branch UPI/Account ONLY when branch sets UPI; falls back to Global UPI otherwise
  const activePaymentSettings = useMemo(() => {
    const branchHasUpi = Boolean(selectedBranchObj?.paymentUpiId && selectedBranchObj.paymentUpiId.trim());
    const isGlobalOnlyExam = effectiveEnrollmentType === 'EXAM_ONLY' && selectedPlanObj?.scope !== 'BRANCH';
    if (branchHasUpi && !isGlobalOnlyExam) {
      return {
        isBranchAccount: true,
        scopeLabel: `${selectedBranchObj.name} UPI Account`,
        payment_upi_id: selectedBranchObj.paymentUpiId.trim(),
        payment_account_name: selectedBranchObj.paymentAccountName || selectedBranchObj.name || paymentSettings.payment_account_name,
        payment_bank_name: selectedBranchObj.paymentBankName || '',
        payment_branch: selectedBranchObj.paymentBankBranch || selectedBranchObj.city || selectedBranchObj.name || '',
        payment_account_number: selectedBranchObj.paymentAccountNumber || '',
        payment_ifsc_code: selectedBranchObj.paymentIfscCode || '',
        payment_qr_code_url: selectedBranchObj.paymentQrCodeUrl || '',
        payment_qr_code_enabled: 'true',
        payment_dynamic_qr_enabled: selectedBranchObj.paymentDynamicQrEnabled === false ? 'false' : 'true',
      };
    }
    return {
      isBranchAccount: false,
      scopeLabel: 'Global Institute UPI (Default)',
      ...paymentSettings,
    };
  }, [selectedBranchObj, effectiveEnrollmentType, selectedPlanObj, paymentSettings]);

  // 3. Calculation of Fees with Branch-Configured Instant Discount for Full Admission
  const feeCalculation = useMemo(() => {
    const coursePrice = selectedCourseObj ? parseFloat(selectedCourseObj.price) || 0 : 0;
    const examPlanPrice = hasSubscriptionPlans && selectedPlanObj ? parseFloat(selectedPlanObj.price) || 0 : 0;

    let subtotal = 0;
    let discountAmount = 0;
    let finalPayable = 0;

    if (effectiveEnrollmentType === 'FULL_ADMISSION_WITH_EXAMS') {
      // Full course access + Online exam access based on plan + branch instant discount
      subtotal = coursePrice + examPlanPrice;
      discountAmount = Math.round(subtotal * (bundleDiscountPercent / 100));
      finalPayable = Math.max(0, subtotal - discountAmount);
    } else if (effectiveEnrollmentType === 'COURSE_ONLY') {
      // Course fees only
      subtotal = coursePrice;
      discountAmount = 0;
      finalPayable = coursePrice;
    } else if (effectiveEnrollmentType === 'EXAM_ONLY') {
      // Online exam fees only
      subtotal = examPlanPrice;
      discountAmount = 0;
      finalPayable = examPlanPrice;
    }

    return {
      coursePrice,
      examPlanPrice,
      subtotal,
      discountAmount,
      finalPayable,
      discountPercent: bundleDiscountPercent,
    };
  }, [selectedCourseObj, selectedPlanObj, hasSubscriptionPlans, effectiveEnrollmentType, bundleDiscountPercent]);

  // Synchronize amount field
  useEffect(() => {
    setFormData((prev) => ({
      ...prev,
      amount: String(feeCalculation.finalPayable),
    }));
  }, [feeCalculation.finalPayable]);

  // Input Formatting Helpers
  const handleMobileChange = (e) => {
    const val = e.target.value.replace(/\D/g, '').slice(0, 10);
    setFormData((prev) => ({ ...prev, mobile: val }));
  };

  const handleAadhaarChange = (e) => {
    const val = e.target.value.replace(/\D/g, '').slice(0, 12);
    setFormData((prev) => ({ ...prev, aadhaarNo: val }));
  };

  const clearFieldError = (fieldKey) => {
    setFieldErrors((prev) => {
      if (!prev[fieldKey]) return prev;
      const next = { ...prev };
      delete next[fieldKey];
      return next;
    });
  };

  const focusAndHighlightField = (elementId) => {
    if (typeof document === 'undefined' || !elementId) return;
    setTimeout(() => {
      const el = document.getElementById(elementId);
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
        el.focus({ preventScroll: true });
      }
    }, 30);
  };

  const validateStepFields = (stepNum) => {
    const errs = {};
    let firstInvalidId = '';
    let firstMessage = '';
    const recordErr = (key, elId, msg) => {
      if (!errs[key]) errs[key] = msg;
      if (!firstInvalidId) {
        firstInvalidId = elId;
        firstMessage = msg;
      }
    };

    if (stepNum === 1) {
      if (!formData.fullName.trim()) recordErr('fullName', 'reg-full-name', 'Please enter your Full Name.');
      if (!formData.fatherName.trim()) recordErr('fatherName', 'reg-father-name', "Please enter your Father's Name.");
      if (!formData.motherName.trim()) recordErr('motherName', 'reg-mother-name', "Please enter your Mother's Name.");
      if (!formData.address.trim()) recordErr('address', 'reg-address', 'Please enter your Residential Address.');
      if (!formData.email.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(formData.email.trim())) {
        recordErr('email', 'reg-email', 'Please enter a valid Email Address.');
      }
      const cleanMobile = formData.mobile.replace(/\D/g, '');
      if (cleanMobile.length !== 10) {
        recordErr('mobile', 'reg-mobile', 'Mobile number must be exactly 10 digits.');
      }
      const cleanAadhaar = formData.aadhaarNo.replace(/\D/g, '');
      if (cleanAadhaar.length !== 12) {
        recordErr('aadhaarNo', 'reg-aadhaar', 'Aadhaar number must be exactly 12 digits.');
      }
      if (!formData.password || formData.password.length < 6) {
        recordErr('password', 'reg-password', 'Account Password must be at least 6 characters long.');
      }
      if (formData.password !== formData.confirmPassword || !formData.confirmPassword) {
        recordErr('confirmPassword', 'reg-confirm-password', 'Passwords do not match. Please verify your password confirmation.');
      }
      if (!formData.securityAnswer.trim()) {
        recordErr('securityAnswer', 'reg-sec-a', 'Please provide an answer to the account recovery security question.');
      }
      if (!documentFile) {
        recordErr('documentFile', 'reg-doc-file', 'Please upload your Aadhaar Card document (JPG, PNG, WebP, or PDF).');
      }
    }

    if (stepNum === 2) {
      if (!formData.branchId) recordErr('branchId', 'reg-branch-select', 'Please select your preferred Center / Branch.');
      if (!formData.classLevel) recordErr('classLevel', 'reg-class-select', 'Please select your Enrolled Class / Grade Level.');
      if (!formData.courseId) recordErr('courseId', 'reg-course-select', 'Please select a Program / Course.');
    }

    if (stepNum === 3) {
      if (feeCalculation.finalPayable > 0) {
        if (!formData.transactionId || !formData.transactionId.trim()) {
          recordErr('transactionId', 'reg-transaction-id', 'Please enter your Bank / UPI Transaction ID or UTR Reference Number.');
        }
        if (!proofFile) {
          recordErr('paymentProof', 'reg-payment-proof', 'Please upload your payment receipt / screenshot image (JPG, PNG, or WebP).');
        }
      }
      if (!formData.agreedToTerms) {
        recordErr('agreedToTerms', 'terms', 'Please accept the admission confirmation statement to proceed.');
      }
    }

    return {
      valid: Object.keys(errs).length === 0,
      errors: errs,
      firstMessage,
      firstInvalidId,
    };
  };

  // Section Validation & Step Navigation
  const handleNext = () => {
    setErrorMsg('');
    const result = validateStepFields(step);
    if (!result.valid) {
      setFieldErrors((prev) => ({ ...prev, ...result.errors }));
      setErrorMsg(result.firstMessage);
      focusAndHighlightField(result.firstInvalidId);
      return;
    }

    setFieldErrors({});
    setStep((prev) => {
      const nextStep = Math.min(3, prev + 1);
      setTimeout(() => {
        wizardCardRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 30);
      return nextStep;
    });
  };

  const handleBack = () => {
    setErrorMsg('');
    setFieldErrors({});
    setStep((prev) => {
      const prevStep = Math.max(1, prev - 1);
      setTimeout(() => {
        wizardCardRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 30);
      return prevStep;
    });
  };

  const isSupportedImageOnly = (file) => {
    const name = (file.name || '').toLowerCase();
    const mime = (file.type || '').toLowerCase();
    return (
      ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'].includes(mime) ||
      /\.(jpg|jpeg|png|webp)$/i.test(name)
    );
  };

  const isSupportedDocOrImage = (file) => {
    if (isSupportedImageOnly(file)) return true;
    const name = (file.name || '').toLowerCase();
    const mime = (file.type || '').toLowerCase();
    return mime === 'application/pdf' || /\.pdf$/i.test(name);
  };

  const handleSelectCompressedFile = async (e, kind) => {
    const inputEl = e.target;
    const picked = inputEl.files?.[0];
    if (!picked) return;
    setErrorMsg('');
    clearFieldError(kind);

    if (kind === 'documentFile' && !isSupportedDocOrImage(picked)) {
      const msg = `Unsupported file "${picked.name}" was discarded. Aadhaar Card only accepts JPG, PNG, WebP images or PDF files.`;
      inputEl.value = '';
      setDocumentFile(null);
      setDocumentMeta(null);
      setFieldErrors((prev) => ({ ...prev, documentFile: msg }));
      setErrorMsg(msg);
      focusAndHighlightField('reg-doc-file');
      return;
    }

    if (kind === 'profileImage' && !isSupportedImageOnly(picked)) {
      const msg = `Unsupported file "${picked.name}" was discarded. Student Photograph only accepts JPG, PNG, or WebP images.`;
      inputEl.value = '';
      setProfileImageFile(null);
      setProfileImageMeta(null);
      setFieldErrors((prev) => ({ ...prev, profileImage: msg }));
      setErrorMsg(msg);
      focusAndHighlightField('reg-photo-file');
      return;
    }

    if (kind === 'paymentProof' && !isSupportedImageOnly(picked)) {
      const msg = `Unsupported file "${picked.name}" was discarded. Payment Receipt only accepts JPG, PNG, or WebP image files.`;
      inputEl.value = '';
      setProofFile(null);
      setProofMeta(null);
      setFieldErrors((prev) => ({ ...prev, paymentProof: msg }));
      setErrorMsg(msg);
      focusAndHighlightField('reg-payment-proof');
      return;
    }

    setCompressingDoc(true);
    try {
      const result = await compressDocumentFile(picked);
      if (kind === 'documentFile') {
        setDocumentFile(result.file);
        setDocumentMeta(result);
        clearFieldError('documentFile');
      } else if (kind === 'profileImage') {
        setProfileImageFile(result.file);
        setProfileImageMeta(result);
        clearFieldError('profileImage');
      } else if (kind === 'paymentProof') {
        setProofFile(result.file);
        setProofMeta(result);
        clearFieldError('paymentProof');
      }
    } catch (err) {
      const msg = err.message || 'Unable to process selected file within 200 KB.';
      inputEl.value = '';
      if (kind === 'documentFile') {
        setDocumentFile(null);
        setDocumentMeta(null);
        setFieldErrors((prev) => ({ ...prev, documentFile: msg }));
      } else if (kind === 'profileImage') {
        setProfileImageFile(null);
        setProfileImageMeta(null);
        setFieldErrors((prev) => ({ ...prev, profileImage: msg }));
      } else if (kind === 'paymentProof') {
        setProofFile(null);
        setProofMeta(null);
        setFieldErrors((prev) => ({ ...prev, paymentProof: msg }));
      }
      setErrorMsg(msg);
    } finally {
      setCompressingDoc(false);
    }
  };

  // Form Submission
  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrorMsg('');

    const step1Check = validateStepFields(1);
    if (!step1Check.valid) {
      setStep(1);
      setFieldErrors(step1Check.errors);
      setErrorMsg(step1Check.firstMessage);
      focusAndHighlightField(step1Check.firstInvalidId);
      return;
    }

    const step2Check = validateStepFields(2);
    if (!step2Check.valid) {
      setStep(2);
      setFieldErrors(step2Check.errors);
      setErrorMsg(step2Check.firstMessage);
      focusAndHighlightField(step2Check.firstInvalidId);
      return;
    }

    const step3Check = validateStepFields(3);
    if (!step3Check.valid) {
      setFieldErrors(step3Check.errors);
      setErrorMsg(step3Check.firstMessage);
      focusAndHighlightField(step3Check.firstInvalidId);
      return;
    }

    setLoading(true);

    try {
      const dataPayload = new FormData();
      Object.keys(formData).forEach((key) => {
        dataPayload.append(key, formData[key]);
      });

      if (proofFile) {
        dataPayload.append('paymentProof', proofFile);
      }
      if (documentFile) {
        dataPayload.append('documentFile', documentFile);
      }
      if (profileImageFile) {
        dataPayload.append('profileImage', profileImageFile);
      }

      const res = await api.post('/auth/register', dataPayload);
      if (res.success && res.data) {
        setRegisteredStudent({
          ...formData,
          ...res.data,
          branchName: res.data.branchName || selectedBranchObj?.name || '—',
          branchCode: res.data.branchCode || selectedBranchObj?.branchCode || null,
          courseName: res.data.courseName || selectedCourseObj?.name || null,
          courseCode: res.data.courseCode || selectedCourseObj?.code || null,
          batchName: res.data.batchName || selectedBatchObj?.name || '—',
          batchSchedule: res.data.batchSchedule || selectedBatchObj?.schedule || null,
        });
      }
    } catch (err) {
      setErrorMsg(err.message || 'Registration failed. Please review your information and try again.');
    } finally {
      setLoading(false);
    }
  };

  // Admission Tracking Handler
  const handleTrackAdmission = async (e) => {
    if (e) e.preventDefault();
    const cleanId = trackIdentifier.trim();
    if (!cleanId) {
      setTrackError('Please enter your 12-digit Aadhaar Card Number or Official Student ID.');
      return;
    }
    setTrackLoading(true);
    setTrackError('');
    setTrackedRecord(null);
    try {
      const res = await api.get(`/auth/track?identifier=${encodeURIComponent(cleanId)}`);
      if (res?.success && res?.data) {
        setTrackedRecord(res.data);
      } else {
        setTrackError(res?.message || 'No admission record found for this identifier.');
      }
    } catch (err) {
      setTrackError(
        err.response?.data?.message || err.message || 'No admission record found. Please verify your details.'
      );
    } finally {
      setTrackLoading(false);
    }
  };

  // Clipboard Utilities
  const copyStudentId = () => {
    if (registeredStudent?.studentId) {
      navigator.clipboard.writeText(registeredStudent.studentId);
      setCopiedStudentId(true);
      setTimeout(() => setCopiedStudentId(false), 3000);
    }
  };

  const copyTempSubId = () => {
    if (registeredStudent?.tempSubscriptionId) {
      navigator.clipboard.writeText(registeredStudent.tempSubscriptionId);
      setCopiedTempSubId(true);
      setTimeout(() => setCopiedTempSubId(false), 3000);
    }
  };

  const copyUpiId = () => {
    navigator.clipboard.writeText(activePaymentSettings.payment_upi_id);
    setCopiedUpi(true);
    setTimeout(() => setCopiedUpi(false), 3000);
  };

  const resetRegistrationForm = () => {
    const defaultBranch = branches[0]?.id ? String(branches[0].id) : '';
    const defaultClass = academicClasses[0] || 'Class 10';
    const defaultPlanObj =
      plans.find((p) => p.code === 'PLAN-STANDARD') || plans[0] || null;
    const defaultBranchCourses = defaultBranch
      ? allCourses.filter((c) => !c.branchId || String(c.branchId) === defaultBranch)
      : allCourses;
    const matchingCourse =
      defaultBranchCourses.find(
        (c) => !c.classLevel || c.classLevel.toUpperCase() === 'ALL' || c.classLevel === defaultClass
      ) ||
      defaultBranchCourses[0] ||
      null;
    const defaultBatchId = matchingCourse?.batches?.[0]?.id
      ? String(matchingCourse.batches[0].id)
      : '';

    setFormData({
      fullName: '',
      fatherName: '',
      motherName: '',
      dateOfBirth: '',
      gender: 'Male',
      address: '',
      email: '',
      mobile: '',
      aadhaarNo: '',
      password: '',
      confirmPassword: '',
      securityQuestion: 'What was the name of your first school?',
      securityAnswer: '',
      branchId: defaultBranch,
      classLevel: defaultClass,
      courseId: matchingCourse ? String(matchingCourse.id) : '',
      batchId: defaultBatchId,
      enrollmentType: plans.length > 0 ? 'FULL_ADMISSION_WITH_EXAMS' : 'COURSE_ONLY',
      planId: defaultPlanObj ? String(defaultPlanObj.id) : '',
      amount: '0',
      paymentMethod: 'UPI',
      transactionId: '',
      agreedToTerms: true,
    });
    setProofFile(null);
    setProofMeta(null);
    setDocumentFile(null);
    setDocumentMeta(null);
    setProfileImageFile(null);
    setProfileImageMeta(null);
    setErrorMsg('');
    setFieldErrors({});
    setShowBankDetails(false);
    setRegisteredStudent(null);
    setStep(1);
    setActiveTab('register');
    setFormResetKey((k) => k + 1);
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-canvas text-gray-900">
      <PublicNavbar />

      <main className="flex-1 py-4 sm:py-10 print:py-0">
        <div className="max-w-3xl mx-auto px-4 sm:px-6">
          {/* Page Title & Subtitle */}
          <div className="text-center mb-4 sm:mb-8 print:hidden">
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-50 text-emerald-800 text-xs font-semibold mb-1.5 border border-emerald-200 shadow-xs">
              <span>Official Student Portal Registration</span>
            </div>
            <h1 className="text-xl sm:text-3xl font-extrabold text-gray-900 tracking-tight">
              Student Admission Registration
            </h1>
            <p className="text-xs sm:text-sm text-gray-600 mt-1 max-w-xl mx-auto">
              Join Learn Study Center. Complete your personal details, select your academic program, and choose your preferred fee payment option.
            </p>
          </div>

          {/* Tabs: New Registration vs Track Status */}
          {!registeredStudent && (
            <div className="flex justify-center mb-4 sm:mb-6 print:hidden">
              <div className="grid grid-cols-2 sm:inline-flex gap-2 p-1.5 bg-gray-100/90 rounded-xl border border-gray-200 shadow-2xs w-full sm:w-auto">
                <button
                  type="button"
                  id="tab-new-registration"
                  onClick={() => {
                    setActiveTab('register');
                    setTrackError('');
                  }}
                  className={`px-3 sm:px-4 py-2.5 min-h-[42px] text-xs font-bold rounded-lg transition-all text-center ${
                    activeTab === 'register'
                      ? 'bg-white text-emerald-800 shadow-xs'
                      : 'text-gray-600 hover:text-gray-900'
                  }`}
                >
                  New Student Admission
                </button>
                <button
                  type="button"
                  id="tab-track-status"
                  onClick={() => {
                    setActiveTab('track');
                    setTrackError('');
                  }}
                  className={`px-3 sm:px-4 py-2.5 min-h-[42px] text-xs font-bold rounded-lg transition-all flex items-center justify-center gap-1.5 ${
                    activeTab === 'track'
                      ? 'bg-white text-emerald-800 shadow-xs'
                      : 'text-gray-600 hover:text-gray-900'
                  }`}
                >
                  <Search className="w-3.5 h-3.5 flex-shrink-0" />
                  <span>Track Admission Status</span>
                </button>
              </div>
            </div>
          )}

          {/* 1. Track Status Mode */}
          {activeTab === 'track' && !registeredStudent && (
            <div className="space-y-6">
              {!trackedRecord ? (
                <Card className="border-emerald-200 p-6 sm:p-8 bg-white shadow-subtle rounded-2xl space-y-5 animate-fade-in text-left">
                  <div className="flex items-center gap-3 border-b border-gray-100 pb-3">
                    <div className="w-10 h-10 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center font-bold">
                      <Search className="w-5 h-5" />
                    </div>
                    <div>
                      <h3 className="text-base font-bold text-gray-900">
                        Track Admission Application Status
                      </h3>
                      <p className="text-xs text-gray-500">
                        Check your admission and fee verification status using your 12-digit Aadhaar Card Number OR Official Student ID.
                      </p>
                    </div>
                  </div>

                  <form onSubmit={handleTrackAdmission} className="space-y-4">
                    <div className="space-y-1.5">
                      <label className="text-xs font-semibold text-gray-700 flex items-center gap-1.5">
                        <span>Official Student ID or 12-Digit Aadhaar Card Number</span>
                        <span className="text-red-500">*</span>
                      </label>
                      <div className="flex flex-col sm:flex-row gap-3">
                        <div className="relative flex-1">
                          <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
                          <input
                            id="track-identifier-input"
                            type="text"
                            required
                            value={trackIdentifier}
                            onChange={(e) => setTrackIdentifier(e.target.value)}
                            placeholder="e.g. 123456789012 or LSC2027-000001"
                            className="w-full pl-9 pr-3 py-2.5 min-h-[44px] md:min-h-[38px] text-base md:text-xs bg-white border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:border-transparent font-medium"
                          />
                        </div>
                        <Button
                          id="btn-track-submit"
                          type="submit"
                          disabled={trackLoading}
                          className="w-full sm:w-auto"
                        >
                          {trackLoading ? 'Searching...' : 'Track Admission'}
                        </Button>
                      </div>
                      <p className="text-[11px] text-gray-500">
                        Enter your 12-digit Aadhaar card number or your Official Student ID (e.g. LSC2027-000001) to look up your details.
                      </p>
                    </div>

                    {trackError && (
                      <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700 font-medium flex items-center gap-2 animate-fade-in">
                        <AlertCircle className="w-4 h-4 flex-shrink-0" />
                        <span>{trackError}</span>
                      </div>
                    )}
                  </form>
                </Card>
              ) : (
                <AdmissionDetailsSlip
                  data={trackedRecord}
                  onReset={() => {
                    setTrackedRecord(null);
                    setTrackIdentifier('');
                    setTrackError('');
                  }}
                  isTrackedView={true}
                />
              )}
            </div>
          )}

          {/* 2. Registered Student Post-Payment Full Details Screen */}
          {registeredStudent ? (
            <AdmissionDetailsSlip
              data={registeredStudent}
              onReset={resetRegistrationForm}
              isTrackedView={false}
            />
          ) : activeTab === 'register' ? (
            /* Multi-Step 3-Section Stepper Wizard */
            <div ref={wizardCardRef} className="scroll-mt-4">
            <Card key={formResetKey} className="border-gray-200 p-4 sm:p-8 bg-white shadow-subtle rounded-2xl overflow-hidden w-full min-w-0">
              {/* Stepper Navigation (Responsive Horizontal 3-Column Stepper) */}
              <div className="grid grid-cols-3 gap-1.5 sm:gap-4 mb-6 sm:mb-8 pb-4 sm:pb-5 border-b border-gray-100">
                {[
                  { num: 1, label: 'Section 1', shortTitle: 'Personal', title: 'Personal Details' },
                  { num: 2, label: 'Section 2', shortTitle: 'Program', title: 'Course Selection' },
                  { num: 3, label: 'Section 3', shortTitle: 'Payment', title: 'Payment Options' },
                ].map((s) => {
                  const isNextTarget = s.num === step + 1;
                  const isPrevTarget = s.num < step;
                  return (
                  <button
                    key={s.num}
                    type="button"
                    disabled={s.num > step + 1 || s.num === step}
                    aria-current={step === s.num ? 'step' : undefined}
                    onClick={() => {
                      if (isPrevTarget) {
                        setErrorMsg('');
                        setFieldErrors({});
                        setStep(s.num);
                      } else if (isNextTarget) {
                        handleNext();
                      }
                    }}
                    className={`flex flex-col sm:flex-row items-center justify-center sm:justify-start gap-1.5 sm:gap-2.5 p-2 rounded-xl transition-all text-center sm:text-left min-w-0 ${
                      step === s.num
                        ? 'bg-emerald-50/70 sm:bg-transparent'
                        : isPrevTarget || isNextTarget
                        ? 'cursor-pointer hover:bg-emerald-50/40'
                        : 'cursor-default opacity-75'
                    }`}
                  >
                    <div
                      className={`w-7 h-7 sm:w-8 sm:h-8 rounded-full flex items-center justify-center text-xs font-bold flex-shrink-0 transition-all shadow-xs ${
                        step === s.num
                          ? 'bg-emerald-700 text-white ring-4 ring-emerald-100'
                          : step > s.num
                          ? 'bg-emerald-100 text-emerald-800'
                          : 'bg-gray-100 text-gray-500'
                      }`}
                    >
                      {step > s.num ? '✓' : s.num}
                    </div>
                    <div className="min-w-0 w-full sm:w-auto">
                      <span className="hidden sm:block text-[10px] font-bold text-gray-400 uppercase tracking-wider">
                        {s.label}
                      </span>
                      <span
                        className={`sm:hidden text-[11px] leading-tight block truncate ${
                          step === s.num ? 'text-emerald-900 font-extrabold' : 'text-gray-600 font-semibold'
                        }`}
                      >
                        {s.shortTitle}
                      </span>
                      <span
                        className={`hidden sm:block text-xs font-bold ${
                          step === s.num ? 'text-gray-900 font-extrabold' : 'text-gray-500'
                        }`}
                      >
                        {s.title}
                      </span>
                    </div>
                  </button>
                  );
                })}
              </div>

              {preselectedCourseName && (
                <div
                  data-testid="preselected-course-banner"
                  className="mb-5 p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-900 flex items-center justify-between gap-2"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <BookOpen className="w-4 h-4 text-emerald-700 flex-shrink-0" />
                    <span className="truncate">
                      Selected Course: <strong className="text-emerald-950">{preselectedCourseName}</strong>
                    </span>
                  </div>
                  <Badge variant="success" size="sm">Auto-Selected</Badge>
                </div>
              )}

              {errorMsg && (
                <div className="mb-6 p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700 font-medium flex items-center gap-2 animate-fade-in">
                  <AlertCircle className="w-4 h-4 flex-shrink-0" />
                  <span>{errorMsg}</span>
                </div>
              )}

              <form onSubmit={handleSubmit} noValidate className="space-y-6">
                {/* ======================================================== */}
                {/* SECTION 1: PERSONAL DETAILS */}
                {/* ======================================================== */}
                {step === 1 && (
                  <div className="space-y-5 animate-fade-in">
                    <div className="flex items-center gap-2 border-b border-gray-100 pb-2.5">
                      <User className="w-5 h-5 text-emerald-700" />
                      <div>
                        <h3 className="text-base font-bold text-gray-900">Personal Details</h3>
                      </div>
                    </div>

                    {/* Full Name */}
                    <Input
                      id="reg-full-name"
                      label="Full Name"
                      required
                      placeholder="e.g. Rahul Das"
                      value={formData.fullName}
                      error={fieldErrors.fullName}
                      onChange={(e) => {
                        clearFieldError('fullName');
                        setFormData({ ...formData, fullName: e.target.value });
                      }}
                    />

                    {/* Father's Name & Mother's Name */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <Input
                        id="reg-father-name"
                        label="Father's Name"
                        required
                        placeholder="e.g. Subhash Das"
                        value={formData.fatherName}
                        error={fieldErrors.fatherName}
                        onChange={(e) => {
                          clearFieldError('fatherName');
                          setFormData({ ...formData, fatherName: e.target.value });
                        }}
                      />
                      <Input
                        id="reg-mother-name"
                        label="Mother's Name"
                        required
                        placeholder="e.g. Anjali Das"
                        value={formData.motherName}
                        error={fieldErrors.motherName}
                        onChange={(e) => {
                          clearFieldError('motherName');
                          setFormData({ ...formData, motherName: e.target.value });
                        }}
                      />
                    </div>

                    {/* Date of Birth & Gender */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <Input
                        id="reg-dob"
                        label="Date of Birth"
                        type="date"
                        value={formData.dateOfBirth}
                        onChange={(e) => setFormData({ ...formData, dateOfBirth: e.target.value })}
                      />
                      <Select
                        id="reg-gender"
                        label="Gender"
                        value={formData.gender}
                        onChange={(e) => setFormData({ ...formData, gender: e.target.value })}
                        options={[
                          { value: 'Male', label: 'Male' },
                          { value: 'Female', label: 'Female' },
                          { value: 'Other', label: 'Other' },
                        ]}
                      />
                    </div>

                    {/* Residential Address */}
                    <Input
                      id="reg-address"
                      label="Residential Address"
                      required
                      placeholder="House No., Street / Village, City, District, State, PIN"
                      value={formData.address}
                      error={fieldErrors.address}
                      onChange={(e) => {
                        clearFieldError('address');
                        setFormData({ ...formData, address: e.target.value });
                      }}
                    />

                    {/* Email ID & Mobile Number (10 Digits) */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <Input
                        id="reg-email"
                        label="Email ID"
                        type="email"
                        required
                        placeholder="e.g. rahul@example.com"
                        value={formData.email}
                        error={fieldErrors.email}
                        onChange={(e) => {
                          clearFieldError('email');
                          setFormData({ ...formData, email: e.target.value });
                        }}
                      />

                      <div className="space-y-1 min-w-0">
                        <Input
                          id="reg-mobile"
                          label="Mobile Number (Must be 10 Digits)"
                          type="tel"
                          required
                          maxLength={10}
                          placeholder="e.g. 9876543210"
                          value={formData.mobile}
                          error={fieldErrors.mobile}
                          onChange={(e) => {
                            clearFieldError('mobile');
                            handleMobileChange(e);
                          }}
                          helperText={`${formData.mobile.length}/10 digits${
                            formData.mobile.length === 10 ? ' ✓ Valid' : ' (numbers only)'
                          }`}
                        />
                      </div>
                    </div>

                    {/* Aadhaar Number (12 Digits) */}
                    <div className="space-y-1 min-w-0">
                      <Input
                        id="reg-aadhaar"
                        label="Aadhaar No (Must be 12 Digits)"
                        type="text"
                        required
                        maxLength={12}
                        placeholder="e.g. 123456789012"
                        value={formData.aadhaarNo}
                        error={fieldErrors.aadhaarNo}
                        onChange={(e) => {
                          clearFieldError('aadhaarNo');
                          handleAadhaarChange(e);
                        }}
                        helperText={`${formData.aadhaarNo.length}/12 digits${
                          formData.aadhaarNo.length === 12 ? ' ✓ Valid Aadhaar' : ' (numeric only)'
                        }`}
                      />
                    </div>

                    {/* Account Security Subsection */}
                    <div className="pt-4 border-t border-gray-100 space-y-4">
                      <div className="flex items-center gap-1.5 text-xs font-bold text-gray-800 uppercase tracking-wider">
                        <Lock className="w-3.5 h-3.5 text-emerald-700" />
                        <span>Student Portal Password & Recovery Question</span>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <Input
                          id="reg-password"
                          label="Create Password"
                          type="password"
                          required
                          placeholder="Minimum 6 characters"
                          value={formData.password}
                          error={fieldErrors.password}
                          onChange={(e) => {
                            clearFieldError('password');
                            setFormData({ ...formData, password: e.target.value });
                          }}
                        />
                        <Input
                          id="reg-confirm-password"
                          label="Confirm Password"
                          type="password"
                          required
                          placeholder="Re-enter password"
                          value={formData.confirmPassword}
                          error={fieldErrors.confirmPassword}
                          onChange={(e) => {
                            clearFieldError('confirmPassword');
                            setFormData({ ...formData, confirmPassword: e.target.value });
                          }}
                        />
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <Select
                          id="reg-sec-q"
                          label="Security Question"
                          required
                          value={formData.securityQuestion}
                          onChange={(e) => setFormData({ ...formData, securityQuestion: e.target.value })}
                          options={securityQuestions}
                        />
                        <Input
                          id="reg-sec-a"
                          label="Security Answer"
                          required
                          placeholder="Your secret answer"
                          value={formData.securityAnswer}
                          error={fieldErrors.securityAnswer}
                          onChange={(e) => {
                            clearFieldError('securityAnswer');
                            setFormData({ ...formData, securityAnswer: e.target.value });
                          }}
                        />
                      </div>

                      {/* Identity Document & Photo Upload */}
                      <div className="p-3.5 bg-emerald-50/50 rounded-xl border border-emerald-200 space-y-3 min-w-0 overflow-hidden">
                        <div className="flex items-center justify-between gap-2 min-w-0">
                          <span className="text-xs font-bold text-emerald-900 flex items-center gap-1.5">
                            <Upload className="w-3.5 h-3.5 text-emerald-700 flex-shrink-0" />
                            <span>Identity / Admission Document &amp; Student Photo</span>
                          </span>
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 min-w-0">
                          <div className="min-w-0">
                            <label htmlFor="reg-doc-file" className="block text-xs font-semibold text-gray-700 mb-1">
                              Aadhaar Card <span className="text-red-500">*</span>
                            </label>
                            <div
                              className={`border rounded-lg p-1.5 w-full max-w-full min-w-0 overflow-hidden shadow-2xs transition-colors ${
                                fieldErrors.documentFile ? 'border-red-400 bg-red-50/50 ring-1 ring-red-300' : 'border-gray-300 bg-white'
                              }`}
                            >
                              <input
                                id="reg-doc-file"
                                type="file"
                                required
                                aria-invalid={fieldErrors.documentFile ? 'true' : 'false'}
                                accept=".jpg,.jpeg,.png,.webp,.pdf,image/jpeg,image/png,image/webp,application/pdf"
                                onChange={(e) => handleSelectCompressedFile(e, 'documentFile')}
                                className="block w-full max-w-full min-w-0 text-xs text-gray-600 file:mr-2.5 file:py-1.5 file:px-3 file:rounded-md file:border-0 file:text-xs file:font-semibold file:bg-emerald-50 file:text-emerald-700 hover:file:bg-emerald-100 cursor-pointer"
                              />
                            </div>
                            <p className="text-[10px] text-gray-500 mt-1">Supported: JPG, PNG, WebP, PDF</p>
                            {fieldErrors.documentFile && (
                              <p role="alert" className="text-[11px] text-red-600 font-semibold mt-1">
                                {fieldErrors.documentFile}
                              </p>
                            )}
                            {documentMeta && (
                              <p className="text-[11px] text-emerald-800 font-semibold mt-1 break-words">
                                ✓ {documentFile?.name} ({formatBytesCompact(documentMeta.finalSize)}
                                {documentMeta.wasCompressed ? ` compressed from ${formatBytesCompact(documentMeta.originalSize)}` : ''})
                              </p>
                            )}
                          </div>
                          <div className="min-w-0">
                            <label htmlFor="reg-photo-file" className="block text-xs font-semibold text-gray-700 mb-1">
                              Student Photograph (Optional)
                            </label>
                            <div
                              className={`border rounded-lg p-1.5 w-full max-w-full min-w-0 overflow-hidden shadow-2xs transition-colors ${
                                fieldErrors.profileImage ? 'border-red-400 bg-red-50/50 ring-1 ring-red-300' : 'border-gray-300 bg-white'
                              }`}
                            >
                              <input
                                id="reg-photo-file"
                                type="file"
                                aria-invalid={fieldErrors.profileImage ? 'true' : 'false'}
                                accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
                                onChange={(e) => handleSelectCompressedFile(e, 'profileImage')}
                                className="block w-full max-w-full min-w-0 text-xs text-gray-600 file:mr-2.5 file:py-1.5 file:px-3 file:rounded-md file:border-0 file:text-xs file:font-semibold file:bg-emerald-50 file:text-emerald-700 hover:file:bg-emerald-100 cursor-pointer"
                              />
                            </div>
                            <p className="text-[10px] text-gray-500 mt-1">Supported: JPG, PNG, WebP</p>
                            {fieldErrors.profileImage && (
                              <p role="alert" className="text-[11px] text-red-600 font-semibold mt-1">
                                {fieldErrors.profileImage}
                              </p>
                            )}
                            {profileImageMeta && (
                              <p className="text-[11px] text-emerald-800 font-semibold mt-1 break-words">
                                ✓ {profileImageFile?.name} ({formatBytesCompact(profileImageMeta.finalSize)}
                                {profileImageMeta.wasCompressed ? ` compressed from ${formatBytesCompact(profileImageMeta.originalSize)}` : ''})
                              </p>
                            )}
                          </div>
                        </div>
                        {compressingDoc && (
                          <p className="text-[11px] text-amber-700 font-semibold">Compressing uploaded file cleanly within 200 KB...</p>
                        )}
                      </div>
                    </div>
                  </div>
                )}

                {/* ======================================================== */}
                {/* SECTION 2: COURSE SELECTION */}
                {/* ======================================================== */}
                {step === 2 && (
                  <div className="space-y-5 animate-fade-in">
                    <div className="flex items-center gap-2 border-b border-gray-100 pb-2.5">
                      <BookOpen className="w-5 h-5 text-emerald-700" />
                      <div>
                        <h3 className="text-base font-bold text-gray-900">Course & Branch Selection</h3>
                      </div>
                    </div>

                    {/* 1. Branch Selection */}
                    <div className="space-y-1.5">
                      <label htmlFor="reg-branch-select" className="text-xs font-semibold text-gray-700 flex items-center gap-1.5">
                        <Building2 className="w-3.5 h-3.5 text-emerald-700" />
                        Select Preferred Branch / Center <span className="text-red-500">*</span>
                      </label>
                      <select
                        id="reg-branch-select"
                        required
                        aria-invalid={fieldErrors.branchId ? 'true' : 'false'}
                        value={String(formData.branchId || '')}
                        onChange={(e) => {
                          clearFieldError('branchId');
                          setFormData({ ...formData, branchId: e.target.value });
                        }}
                        className={`w-full px-3 py-2.5 min-h-[44px] md:min-h-[38px] text-base md:text-xs rounded-lg focus:outline-none focus:ring-2 transition ${
                          fieldErrors.branchId
                            ? 'border border-red-400 bg-red-50/40 focus:ring-red-500'
                            : 'bg-white border border-gray-300 focus:ring-emerald-500 focus:border-transparent'
                        }`}
                      >
                        <option value="" disabled>Select Center Branch...</option>
                        {branches.map((b) => (
                          <option key={b.id} value={String(b.id)}>
                            {b.name} ({b.city || 'Center'}{b.district ? `, ${b.district}` : ''}) — Code: {b.branchCode}
                          </option>
                        ))}
                      </select>
                      {fieldErrors.branchId && (
                        <p role="alert" className="text-xs text-red-600 font-semibold">{fieldErrors.branchId}</p>
                      )}
                      <p className="text-[11px] text-gray-500">
                        Primary branch where you will attend classes and appear for scheduled center examinations.
                      </p>
                    </div>

                    {/* 2. Enroll Class Selection */}
                    <div className="space-y-1.5">
                      <label htmlFor="reg-class-select" className="text-xs font-semibold text-gray-700 flex items-center gap-1.5">
                        <GraduationCap className="w-3.5 h-3.5 text-emerald-700" />
                        Select Enroll Class / Grade Level <span className="text-red-500">*</span>
                      </label>
                      <select
                        id="reg-class-select"
                        required
                        aria-invalid={fieldErrors.classLevel ? 'true' : 'false'}
                        value={formData.classLevel}
                        onChange={(e) => {
                          clearFieldError('classLevel');
                          setFormData({ ...formData, classLevel: e.target.value });
                        }}
                        className={`w-full px-3 py-2.5 min-h-[44px] md:min-h-[38px] text-base md:text-xs rounded-lg focus:outline-none focus:ring-2 transition font-semibold text-emerald-900 ${
                          fieldErrors.classLevel
                            ? 'border border-red-400 bg-red-50/40 focus:ring-red-500'
                            : 'bg-white border border-gray-300 focus:ring-emerald-500 focus:border-transparent'
                        }`}
                      >
                        {branchClasses.length > 0 ? (
                          branchClasses.map((clsName) => (
                            <option key={clsName} value={clsName}>
                              {clsName}
                            </option>
                          ))
                        ) : (
                          <option value="" disabled>No classes available for this branch</option>
                        )}
                      </select>
                      {fieldErrors.classLevel && (
                        <p role="alert" className="text-xs text-red-600 font-semibold">{fieldErrors.classLevel}</p>
                      )}
                      <p className="text-[11px] text-emerald-700 font-medium">
                        Showing classes offered at {selectedBranchObj?.name || 'this branch'}. Selecting this class filters available courses.
                      </p>
                    </div>

                    {/* 3. Program / Course Selection (Filtered by Enrolled Class) */}
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between">
                        <label htmlFor="reg-course-select" className="text-xs font-semibold text-gray-700 flex items-center gap-1.5">
                          <BookOpen className="w-3.5 h-3.5 text-emerald-700" />
                          Select Program / Course <span className="text-red-500">*</span>
                        </label>
                        <span className="text-[10px] bg-emerald-100 text-emerald-800 font-bold px-2 py-0.5 rounded-full">
                          {applicableCourses.length} Course{applicableCourses.length === 1 ? '' : 's'} Applicable
                        </span>
                      </div>

                      <select
                        id="reg-course-select"
                        required
                        aria-invalid={fieldErrors.courseId ? 'true' : 'false'}
                        value={formData.courseId}
                        onChange={(e) => {
                          clearFieldError('courseId');
                          handleCourseChange(e.target.value);
                        }}
                        className={`w-full px-3 py-2.5 min-h-[44px] md:min-h-[38px] text-base md:text-xs rounded-lg focus:outline-none focus:ring-2 transition font-medium ${
                          fieldErrors.courseId
                            ? 'border border-red-400 bg-red-50/40 focus:ring-red-500'
                            : 'bg-white border border-gray-300 focus:ring-emerald-500 focus:border-transparent'
                        }`}
                      >
                        {applicableCourses.length > 0 ? (
                          applicableCourses.map((c) => (
                            <option key={c.id} value={String(c.id)}>
                              {c.code || 'CRS'}: {c.name} {c.classLevel ? `[${c.classLevel}]` : ''} — Fee: {formatPriceOptionText(c)}
                            </option>
                          ))
                        ) : (
                          <option value="" disabled>No courses available for selected branch and class</option>
                        )}
                      </select>
                      {fieldErrors.courseId && (
                        <p role="alert" className="text-xs text-red-600 font-semibold">{fieldErrors.courseId}</p>
                      )}

                      {/* Course summary badge */}
                      {applicableCourses.length === 0 && (
                        <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl text-[11px] text-amber-900 mt-2">
                          No courses are currently enabled for <strong>{selectedBranchObj?.name || 'this branch'}</strong>. Only courses offered by the selected branch are shown here.
                        </div>
                      )}

                      {selectedCourseObj && (
                        <div className="p-3 bg-emerald-50/60 rounded-xl border border-emerald-100 text-xs text-emerald-900 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 mt-2 min-w-0">
                          <div className="min-w-0 flex-1">
                            <span className="font-bold block text-emerald-950 break-words">
                              {selectedCourseObj.name}
                            </span>
                            <span className="text-[11px] text-emerald-700 block mt-0.5">
                              Duration: {selectedCourseObj.duration || 'Full Session'} • Applicable Class: {selectedCourseObj.classLevel || formData.classLevel}
                            </span>
                          </div>
                          <div className="bg-white px-2.5 py-1.5 rounded-lg border border-emerald-200 shadow-2xs self-start sm:self-center flex-shrink-0">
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

                    {/* 4. Batch Preference Selection */}
                    <div className="space-y-1.5">
                      <label className="text-xs font-semibold text-gray-700 flex items-center gap-1.5">
                        <Layers className="w-3.5 h-3.5 text-emerald-700" />
                        Select Batch Preference
                      </label>
                      <select
                        id="reg-batch-select"
                        value={formData.batchId}
                        onChange={(e) => setFormData({ ...formData, batchId: e.target.value })}
                        className="w-full px-3 py-2.5 min-h-[44px] md:min-h-[38px] text-base md:text-xs bg-white border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:border-transparent transition"
                      >
                        {branchMatchedBatches.length > 0 ? (
                          branchMatchedBatches.map((b) => (
                            <option key={b.id} value={String(b.id)}>
                              {b.name} — {b.schedule || 'Regular Timing'}{b.instructor ? ` (${b.instructor})` : ''}
                            </option>
                          ))
                        ) : (
                          <option value="">No branch batch configured yet (Optional)</option>
                        )}
                      </select>
                      {selectedBatchObj?.schedule && (
                        <div className="px-3 py-2 rounded-lg bg-emerald-50/70 border border-emerald-200 text-[11px] text-emerald-900 flex flex-wrap items-center justify-between gap-2">
                          <span className="font-semibold">
                            Class Timing: <strong>{selectedBatchObj.schedule}</strong>
                          </span>
                          {selectedBatchObj.instructor && (
                            <span className="text-emerald-700 font-medium">
                              Instructor: {selectedBatchObj.instructor}
                            </span>
                          )}
                        </div>
                      )}
                      <p className="text-[11px] text-gray-500">
                        Choose your primary batch timing preference for classes and teacher interactions.
                      </p>
                    </div>
                  </div>
                )}

                {/* ======================================================== */}
                {/* SECTION 3: PAYMENT SECTION (3 OPTIONS) */}
                {/* ======================================================== */}
                {step === 3 && (
                  <div className="space-y-6 animate-fade-in">
                    <div className="flex items-center gap-2 border-b border-gray-100 pb-2.5">
                      <CreditCard className="w-5 h-5 text-emerald-700" />
                      <div>
                        <h3 className="text-base font-bold text-gray-900">Payment Options</h3>
                      </div>
                    </div>

                    {/* Payment Options Cards: Show Online Exam options ONLY when subscription plans are given */}
                    <div className={`grid grid-cols-1 ${hasSubscriptionPlans ? 'md:grid-cols-3' : 'md:grid-cols-1'} gap-3.5`}>
                      {/* 1st Option: Full Admission with Online Exam Fees (Shown only if subscription plans exist) */}
                      {hasSubscriptionPlans && (
                        <div
                          id="option-full-admission"
                          onClick={() => setFormData({ ...formData, enrollmentType: 'FULL_ADMISSION_WITH_EXAMS' })}
                          className={`p-4 rounded-xl border-2 cursor-pointer transition-all flex flex-col justify-between ${
                            effectiveEnrollmentType === 'FULL_ADMISSION_WITH_EXAMS'
                              ? 'border-emerald-600 bg-emerald-50/60 shadow-md ring-1 ring-emerald-500'
                              : 'border-gray-200 bg-white hover:border-emerald-300 hover:bg-gray-50/50'
                          }`}
                        >
                          <div>
                            <div className="flex items-center justify-between mb-2">
                              {feeCalculation.discountPercent > 0 ? (
                                <span className="text-[10px] bg-emerald-700 text-white font-extrabold px-2 py-0.5 rounded shadow-2xs">
                                  {feeCalculation.discountPercent}% INSTANT DISCOUNT
                                </span>
                              ) : (
                                <span className="text-[10px] bg-emerald-100 text-emerald-800 font-bold px-2 py-0.5 rounded">
                                  FULL BUNDLE
                                </span>
                              )}
                              {effectiveEnrollmentType === 'FULL_ADMISSION_WITH_EXAMS' && (
                                <CheckCircle className="w-4 h-4 text-emerald-700" />
                              )}
                            </div>
                            <h4 className="font-extrabold text-sm text-gray-900 leading-snug">
                              1. Full Admission + Online Exams
                            </h4>
                            <p className="text-[11px] text-gray-600 mt-1.5 leading-relaxed">
                              {feeCalculation.discountPercent > 0 ? (
                                <>
                                  Full course access + online exam plan with an <strong>instant {feeCalculation.discountPercent}% discount</strong>.
                                </>
                              ) : (
                                <>Full course access + complete online examination access based on plan.</>
                              )}
                            </p>
                          </div>

                          <div className="mt-3 pt-2.5 border-t border-emerald-200/60">
                            <div className="text-[10px] text-emerald-800 font-bold flex items-center gap-1">
                              <Percent className="w-3 h-3 text-emerald-700" />
                              <span>Course + Online Exams</span>
                            </div>
                            <span className="text-[10px] text-emerald-700 font-semibold block mt-0.5">
                              Course + Online Exam Access
                            </span>
                          </div>
                        </div>
                      )}

                      {/* 2nd Option: Course Fees Only */}
                      <div
                        id="option-course-only"
                        onClick={() => setFormData({ ...formData, enrollmentType: 'COURSE_ONLY' })}
                        className={`p-4 rounded-xl border-2 cursor-pointer transition-all flex flex-col justify-between ${
                          effectiveEnrollmentType === 'COURSE_ONLY'
                            ? 'border-emerald-600 bg-emerald-50/60 shadow-md ring-1 ring-emerald-500'
                            : 'border-gray-200 bg-white hover:border-emerald-300 hover:bg-gray-50/50'
                        }`}
                      >
                        <div>
                          <div className="flex items-center justify-between mb-2">
                            <span className="text-[10px] bg-blue-100 text-blue-800 font-bold px-2 py-0.5 rounded">
                              COURSE FEES
                            </span>
                            {effectiveEnrollmentType === 'COURSE_ONLY' && (
                              <CheckCircle className="w-4 h-4 text-emerald-700" />
                            )}
                          </div>
                          <h4 className="font-extrabold text-sm text-gray-900 leading-snug">
                            {hasSubscriptionPlans ? '2. Course Fees Only' : 'Course Admission Fees'}
                          </h4>
                          <p className="text-[11px] text-gray-600 mt-1.5 leading-relaxed">
                            Pay course fees for full access to study materials, PDFs, and lectures.
                          </p>
                        </div>

                        <div className="mt-3 pt-2.5 border-t border-gray-200">
                          <div className="text-[10px] text-gray-700 font-semibold flex items-center gap-1 mb-1">
                            <Check className="w-3 h-3 text-gray-500" />
                            <span>Curriculum Materials Access</span>
                          </div>
                          <PriceDisplay
                            item={selectedCourseObj || { price: feeCalculation.coursePrice }}
                            size="xs"
                            priceClassName="text-gray-800"
                          />
                        </div>
                      </div>

                      {/* 3rd Option: Online Exam Fees Only (Shown only if subscription plans exist) */}
                      {hasSubscriptionPlans && (
                        <div
                          id="option-exam-only"
                          onClick={() => setFormData({ ...formData, enrollmentType: 'EXAM_ONLY' })}
                          className={`p-4 rounded-xl border-2 cursor-pointer transition-all flex flex-col justify-between ${
                            effectiveEnrollmentType === 'EXAM_ONLY'
                              ? 'border-emerald-600 bg-emerald-50/60 shadow-md ring-1 ring-emerald-500'
                              : 'border-gray-200 bg-white hover:border-emerald-300 hover:bg-gray-50/50'
                          }`}
                        >
                          <div>
                            <div className="flex items-center justify-between mb-2">
                              <span className="text-[10px] bg-purple-100 text-purple-800 font-bold px-2 py-0.5 rounded">
                                EXAMS ONLY
                              </span>
                              {effectiveEnrollmentType === 'EXAM_ONLY' && (
                                <CheckCircle className="w-4 h-4 text-emerald-700" />
                              )}
                            </div>
                            <h4 className="font-extrabold text-sm text-gray-900 leading-snug">
                              3. Online Exam Fees Only
                            </h4>
                            <p className="text-[11px] text-gray-600 mt-1.5 leading-relaxed">
                              Pay only online examination fees for timed tests, automated scoring, AI assessments, and OMR generator.
                            </p>
                          </div>

                          <div className="mt-3 pt-2.5 border-t border-gray-200">
                            <div className="text-[10px] text-purple-800 font-semibold flex items-center gap-1 mb-1">
                              <Check className="w-3 h-3 text-purple-600" />
                              <span>Full Online Examination Portal</span>
                            </div>
                            <PriceDisplay
                              item={selectedPlanObj || { price: feeCalculation.examPlanPrice }}
                              size="xs"
                              priceClassName="text-purple-900"
                            />
                          </div>
                        </div>
                      )}
                    </div>

                    {/* Optional Global Subscription Switch (when Global plans exist & student wants global plan) */}
                    {globalPlans.length > 0 && (branchPlans.length === 0 || useGlobalSubscription) && (
                      <div className="p-3.5 rounded-xl border border-indigo-200 bg-indigo-50/50 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div className="text-xs">
                          <p className="font-bold text-indigo-950">
                            {useGlobalSubscription
                              ? 'Global Examination Subscription Plans Enabled'
                              : `${selectedBranchObj?.name || 'This branch'} has no branch-specific subscription plan configured`}
                          </p>
                          <p className="text-[11px] text-indigo-700 mt-0.5">
                            {useGlobalSubscription
                              ? 'You can pick any Global Subscription Plan below or revert to course-only admission.'
                              : 'Subscription plans are hidden by default. If needed, you can opt in to take a Global Exam Subscription.'}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            const nextVal = !useGlobalSubscription;
                            setUseGlobalSubscription(nextVal);
                            if (nextVal && globalPlans[0]) {
                              setFormData((prev) => ({
                                ...prev,
                                enrollmentType: 'FULL_ADMISSION_WITH_EXAMS',
                                planId: String(globalPlans[0].id),
                              }));
                            } else {
                              setFormData((prev) => ({ ...prev, enrollmentType: 'COURSE_ONLY', planId: '' }));
                            }
                          }}
                          className={`px-3.5 py-2 rounded-lg text-xs font-bold border transition-all flex-shrink-0 cursor-pointer ${
                            useGlobalSubscription
                              ? 'bg-white text-indigo-900 border-indigo-300 hover:bg-indigo-100'
                              : 'bg-indigo-700 text-white border-indigo-700 hover:bg-indigo-800'
                          }`}
                        >
                          {useGlobalSubscription ? 'Hide Global Subscription Plans' : 'Add Global Subscription Plan'}
                        </button>
                      </div>
                    )}

                    {/* Examination Plan Selector (Shown only when subscription plans are given and an exam mode is selected) */}
                    {hasSubscriptionPlans &&
                      (effectiveEnrollmentType === 'FULL_ADMISSION_WITH_EXAMS' ||
                        effectiveEnrollmentType === 'EXAM_ONLY') && (
                      <div className="space-y-3 p-4 bg-gray-50 rounded-xl border border-gray-200 animate-fade-in">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <label className="block text-xs font-bold text-gray-800 uppercase tracking-wider">
                            Select Online Examination Subscription Plan:
                          </label>
                          {branchPlans.length > 0 && globalPlans.length > 0 && (
                            <button
                              type="button"
                              onClick={() => setUseGlobalSubscription((prev) => !prev)}
                              className="text-[11px] font-bold text-emerald-700 hover:underline cursor-pointer"
                            >
                              {useGlobalSubscription ? 'Switch back to Branch Plans' : 'Switch to Global Subscription Plans'}
                            </button>
                          )}
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                          {visiblePlans.map((p) => {
                            const isSelected = String(p.id) === String(formData.planId);
                            return (
                              <div
                                key={p.id}
                                onClick={() => setFormData({ ...formData, planId: String(p.id) })}
                                className={`p-3 rounded-lg border-2 cursor-pointer text-left transition-all ${
                                  isSelected
                                    ? 'border-emerald-700 bg-white shadow-xs'
                                    : 'border-gray-200 bg-white/70 hover:border-gray-300'
                                }`}
                              >
                                <div className="flex items-center justify-between gap-1">
                                  <h5 className="text-xs font-bold text-gray-900">{p.name}</h5>
                                  {isSelected && <Check className="w-3.5 h-3.5 text-emerald-700" />}
                                </div>
                                <span
                                  className={`inline-block mt-1 text-[9px] font-bold px-1.5 py-0.5 rounded border ${
                                    p.scope === 'BRANCH'
                                      ? 'bg-purple-50 text-purple-800 border-purple-200'
                                      : 'bg-blue-50 text-blue-800 border-blue-200'
                                  }`}
                                >
                                  {p.scope === 'BRANCH' ? 'Branch Plan' : 'Global Plan'}
                                </span>
                                <div className="my-1.5">
                                  <PriceDisplay item={p} size="sm" priceClassName="text-emerald-800" />
                                </div>
                                <div className="text-[10px] text-gray-500">
                                  Valid for {p.durationDays} Days • {p.maxExams || 50} Exams
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    {/* Fee Calculation Breakdown Card */}
                    <div className="p-4 bg-emerald-50/50 rounded-xl border border-emerald-200 space-y-2">
                      <div className="flex items-center justify-between border-b border-emerald-200/60 pb-2">
                        <span className="text-xs font-bold text-gray-800 flex items-center gap-1.5">
                          <Tag className="w-3.5 h-3.5 text-emerald-700" />
                          <span>Admission Fee Breakdown:</span>
                        </span>
                        <span className="text-xs text-gray-600 font-medium">
                          Selected Mode:{' '}
                          <strong className="text-gray-900">
                            {effectiveEnrollmentType === 'FULL_ADMISSION_WITH_EXAMS'
                              ? 'Full Admission + Exams'
                              : effectiveEnrollmentType === 'COURSE_ONLY'
                              ? 'Course Fees Only'
                              : 'Online Exams Only'}
                          </strong>
                        </span>
                      </div>

                      {effectiveEnrollmentType === 'FULL_ADMISSION_WITH_EXAMS' && (
                        <>
                          <div className="flex justify-between text-xs text-gray-600">
                            <span>Course Fee ({selectedCourseObj?.name || 'Selected Program'}):</span>
                            <span>
                              {hasStrikethroughPrice(selectedCourseObj) && (
                                <del className="text-gray-400 mr-1.5">₹{Number(selectedCourseObj.originalPrice).toLocaleString('en-IN')}</del>
                              )}
                              ₹{feeCalculation.coursePrice}
                            </span>
                          </div>
                          {hasCustomPrice(selectedCourseObj) && (
                            <div className="flex justify-between text-[11px] text-gray-600 pl-2">
                              <span>{selectedCourseObj.customPriceLabel} (Course):</span>
                              <span className="font-semibold text-gray-800">₹{Number(selectedCourseObj.customPriceAmount || 0).toLocaleString('en-IN')}</span>
                            </div>
                          )}
                          <div className="flex justify-between text-xs text-gray-600">
                            <span>Online Exam Plan ({selectedPlanObj?.name || 'Exam Plan'}):</span>
                            <span>
                              {hasStrikethroughPrice(selectedPlanObj) && (
                                <del className="text-gray-400 mr-1.5">₹{Number(selectedPlanObj.originalPrice).toLocaleString('en-IN')}</del>
                              )}
                              ₹{feeCalculation.examPlanPrice}
                            </span>
                          </div>
                          {hasCustomPrice(selectedPlanObj) && (
                            <div className="flex justify-between text-[11px] text-gray-600 pl-2">
                              <span>{selectedPlanObj.customPriceLabel} (Plan):</span>
                              <span className="font-semibold text-gray-800">₹{Number(selectedPlanObj.customPriceAmount || 0).toLocaleString('en-IN')}</span>
                            </div>
                          )}
                          <div className="flex justify-between text-xs text-gray-500 border-t border-emerald-100 pt-1">
                            <span>Subtotal:</span>
                            <span>₹{feeCalculation.subtotal}</span>
                          </div>
                          <div className="flex justify-between text-xs font-bold text-emerald-800 bg-emerald-100/70 p-1.5 rounded">
                            <span>Discount:</span>
                            <span>-₹{feeCalculation.discountAmount}</span>
                          </div>
                        </>
                      )}

                      {effectiveEnrollmentType === 'COURSE_ONLY' && (
                        <>
                          <div className="flex justify-between text-xs text-gray-600">
                            <span>Course Enrollment Fee ({selectedCourseObj?.name || 'Selected Program'}):</span>
                            <span className="font-bold text-gray-900">
                              {hasStrikethroughPrice(selectedCourseObj) && (
                                <del className="text-gray-400 font-normal mr-1.5">₹{Number(selectedCourseObj.originalPrice).toLocaleString('en-IN')}</del>
                              )}
                              ₹{feeCalculation.coursePrice}
                            </span>
                          </div>
                          {hasCustomPrice(selectedCourseObj) && (
                            <div className="flex justify-between text-[11px] text-gray-600 pl-2">
                              <span>{selectedCourseObj.customPriceLabel}:</span>
                              <span className="font-semibold text-gray-800">₹{Number(selectedCourseObj.customPriceAmount || 0).toLocaleString('en-IN')}</span>
                            </div>
                          )}
                        </>
                      )}

                      {effectiveEnrollmentType === 'EXAM_ONLY' && (
                        <>
                          <div className="flex justify-between text-xs text-gray-600">
                            <span>Online Exam Fee ({selectedPlanObj?.name || 'Exam Plan'}):</span>
                            <span className="font-bold text-gray-900">
                              {hasStrikethroughPrice(selectedPlanObj) && (
                                <del className="text-gray-400 font-normal mr-1.5">₹{Number(selectedPlanObj.originalPrice).toLocaleString('en-IN')}</del>
                              )}
                              ₹{feeCalculation.examPlanPrice}
                            </span>
                          </div>
                          {hasCustomPrice(selectedPlanObj) && (
                            <div className="flex justify-between text-[11px] text-gray-600 pl-2">
                              <span>{selectedPlanObj.customPriceLabel}:</span>
                              <span className="font-semibold text-gray-800">₹{Number(selectedPlanObj.customPriceAmount || 0).toLocaleString('en-IN')}</span>
                            </div>
                          )}
                        </>
                      )}

                      <div className="flex justify-between items-center pt-2 border-t border-emerald-200">
                        <span className="text-sm font-extrabold text-gray-900">Total Payable Amount:</span>
                        <span className="text-xl font-extrabold text-emerald-800">
                          ₹{feeCalculation.finalPayable}
                        </span>
                      </div>
                    </div>

                    {/* Official Institute / Branch Payment Information & UTR Input */}
                    {feeCalculation.finalPayable > 0 && (() => {
                      const isQrVisible = activePaymentSettings.payment_qr_code_enabled !== 'false';
                      const isDynamicQr =
                        isQrVisible &&
                        activePaymentSettings.payment_dynamic_qr_enabled === 'true' &&
                        Boolean(activePaymentSettings.payment_upi_id);
                      const isStaticQr =
                        isQrVisible && !isDynamicQr && Boolean(activePaymentSettings.payment_qr_code_url);
                      const paymentNote =
                        effectiveEnrollmentType === 'COURSE_ONLY'
                          ? selectedCourseObj?.name || 'Course Admission'
                          : effectiveEnrollmentType === 'EXAM_ONLY'
                          ? selectedPlanObj?.name || 'Exam Subscription'
                          : `${selectedCourseObj?.code || 'Course'} + ${selectedPlanObj?.name || 'Plan'}`;

                      return (
                      <div className="p-4 bg-white rounded-xl border border-gray-200 space-y-4 shadow-2xs min-w-0 overflow-hidden">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-xs font-bold text-gray-900 flex items-center gap-1.5 flex-wrap">
                            <QrCode className="w-4 h-4 text-emerald-700 flex-shrink-0" />
                            <span>
                              {activePaymentSettings.isBranchAccount
                                ? `Branch Payment Gateway — ${selectedBranchObj?.name || 'Branch'}`
                                : 'Global Institute Payment Gateway (Default)'}
                            </span>
                            <Badge variant={activePaymentSettings.isBranchAccount ? 'success' : 'info'} size="sm">
                              {activePaymentSettings.isBranchAccount ? 'Branch UPI' : 'Global UPI Fallback'}
                            </Badge>
                          </span>
                          <span className="text-xs font-extrabold text-emerald-800">
                            Pay: ₹{feeCalculation.finalPayable}
                          </span>
                        </div>

                        {(isDynamicQr || isStaticQr) && (
                          <div className="p-4 bg-emerald-50/70 rounded-xl border border-emerald-200 flex flex-col sm:flex-row items-center gap-4 min-w-0 overflow-hidden">
                            <div className="w-40 h-40 sm:w-44 sm:h-44 p-2 bg-white border-2 border-dashed border-emerald-300 rounded-xl flex items-center justify-center flex-shrink-0 shadow-xs">
                              {isDynamicQr ? (
                                <UpiQrCode
                                  upiId={activePaymentSettings.payment_upi_id}
                                  payeeName={activePaymentSettings.payment_account_name}
                                  amount={feeCalculation.finalPayable}
                                  note={paymentNote}
                                  size={168}
                                />
                              ) : (
                                <img
                                  src={resolveBackendAssetUrl(activePaymentSettings.payment_qr_code_url)}
                                  alt="Payment QR Code"
                                  className="w-full h-full object-contain rounded-lg"
                                />
                              )}
                            </div>

                            <div className="flex-1 min-w-0 w-full space-y-2 text-center sm:text-left">
                              <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2">
                                <Badge variant="success" size="sm">
                                  {isDynamicQr ? 'Dynamic UPI QR Active' : 'Static QR Active'}
                                </Badge>
                                <span className="text-xs font-extrabold text-emerald-900">
                                  Amount: ₹{feeCalculation.finalPayable}
                                </span>
                              </div>
                              <p className="text-xs font-bold text-gray-900">
                                {isDynamicQr
                                  ? 'Scan or select your UPI app below — amount fills automatically'
                                  : 'Scan QR Code with any UPI app to pay'}
                              </p>
                              <p className="text-[11px] text-gray-600">
                                {isDynamicQr
                                  ? `No manual amount entry needed. ₹${Number(feeCalculation.finalPayable).toFixed(2)} for your selected ${
                                      effectiveEnrollmentType === 'COURSE_ONLY'
                                        ? 'course'
                                        : effectiveEnrollmentType === 'EXAM_ONLY'
                                        ? 'subscription plan'
                                        : 'course & subscription'
                                    } is embedded inside this QR.`
                                  : `Please enter exact payable amount ₹${feeCalculation.finalPayable} after scanning.`}
                              </p>
                              {activePaymentSettings.payment_upi_id && (
                                <div className="pt-1 flex flex-col items-center sm:items-start w-full min-w-0">
                                  <UpiPayButton
                                    upiId={activePaymentSettings.payment_upi_id}
                                    payeeName={activePaymentSettings.payment_account_name}
                                    amount={feeCalculation.finalPayable}
                                    note={paymentNote}
                                    label={`Select UPI App & Pay ₹${feeCalculation.finalPayable}`}
                                  />
                                </div>
                              )}
                            </div>
                          </div>
                        )}

                        {!(isDynamicQr || isStaticQr) && activePaymentSettings.payment_upi_id && (
                          <div className="w-full min-w-0">
                            <UpiPayButton
                              upiId={activePaymentSettings.payment_upi_id}
                              payeeName={activePaymentSettings.payment_account_name}
                              amount={feeCalculation.finalPayable}
                              note={paymentNote}
                              label={`Select UPI App & Pay ₹${feeCalculation.finalPayable}`}
                            />
                          </div>
                        )}

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs min-w-0">
                          {/* UPI Payment */}
                          <div className="p-3 bg-gray-50 rounded-lg border border-gray-200 space-y-1 min-w-0 overflow-hidden">
                            <span className="text-[10px] text-gray-500 font-bold uppercase block">
                              {activePaymentSettings.isBranchAccount ? 'Branch UPI ID' : 'Global Institute UPI ID'}
                            </span>
                            <div className="flex items-center justify-between gap-2 min-w-0">
                              <span className="font-mono font-bold text-gray-900 break-all min-w-0">
                                {activePaymentSettings.payment_upi_id}
                              </span>
                              <button
                                type="button"
                                onClick={copyUpiId}
                                className="text-emerald-700 hover:text-emerald-900 p-1.5 flex-shrink-0"
                                title="Copy UPI ID"
                              >
                                {copiedUpi ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                              </button>
                            </div>
                            <p className="text-[10px] text-gray-500">Google Pay, PhonePe, Paytm, or BHIM</p>
                          </div>

                          {/* Bank Transfer */}
                          <div className="p-3 bg-gray-50 rounded-lg border border-gray-200 space-y-1 min-w-0 overflow-hidden">
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-[10px] text-gray-500 font-bold uppercase block">
                                Bank Transfer (NEFT/IMPS)
                              </span>
                              <button
                                type="button"
                                onClick={() => setShowBankDetails(!showBankDetails)}
                                className="text-[10px] text-emerald-700 font-semibold underline flex-shrink-0"
                              >
                                {showBankDetails ? 'Hide Details' : 'View Account'}
                              </button>
                            </div>
                            <span className="font-medium text-gray-800 block break-words">
                              {activePaymentSettings.payment_account_name}{' '}
                              {activePaymentSettings.payment_bank_name ? `(${activePaymentSettings.payment_bank_name})` : ''}
                            </span>
                            {showBankDetails && (
                              <div className="text-[10px] font-mono text-gray-700 pt-1 space-y-0.5 border-t border-gray-200 break-all">
                                <p>A/C: {activePaymentSettings.payment_account_number || 'Use UPI ID above'}</p>
                                <p>IFSC: {activePaymentSettings.payment_ifsc_code || 'N/A'}</p>
                                <p>Branch: {activePaymentSettings.payment_branch || selectedBranchObj?.name || 'Main'}</p>
                              </div>
                            )}
                          </div>
                        </div>

                        {/* Transaction ID and Proof Upload */}
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1 min-w-0">
                          <Input
                            id="reg-transaction-id"
                            label="Transaction ID / UTR Reference Number"
                            required
                            placeholder="e.g. UPI-202612345678"
                            value={formData.transactionId}
                            error={fieldErrors.transactionId}
                            onChange={(e) => {
                              clearFieldError('transactionId');
                              setFormData({ ...formData, transactionId: e.target.value });
                            }}
                            helperText="Enter 12-digit UPI reference or bank transaction ID."
                          />

                          <div className="min-w-0">
                            <label htmlFor="reg-payment-proof" className="block text-sm font-medium text-gray-700 mb-1.5">
                              Payment Receipt / Screenshot Image <span className="text-red-500">*</span>
                            </label>
                            <div
                              className={`border rounded-lg p-1.5 min-h-[44px] md:min-h-[40px] flex items-center w-full max-w-full min-w-0 overflow-hidden shadow-sm transition-colors ${
                                fieldErrors.paymentProof ? 'border-red-400 bg-red-50/50 ring-1 ring-red-300' : 'border-gray-300 bg-white'
                              }`}
                            >
                              <input
                                id="reg-payment-proof"
                                type="file"
                                accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
                                required={feeCalculation.finalPayable > 0}
                                aria-invalid={fieldErrors.paymentProof ? 'true' : 'false'}
                                onChange={(e) => handleSelectCompressedFile(e, 'paymentProof')}
                                className="block w-full max-w-full min-w-0 text-xs text-gray-600 file:mr-2.5 file:py-1.5 file:px-3 file:rounded-md file:border-0 file:text-xs file:font-semibold file:bg-emerald-50 file:text-emerald-700 hover:file:bg-emerald-100 cursor-pointer"
                              />
                            </div>
                            {fieldErrors.paymentProof ? (
                              <p role="alert" className="text-xs text-red-600 font-semibold mt-1">
                                {fieldErrors.paymentProof}
                              </p>
                            ) : proofMeta ? (
                              <p className="text-[11px] text-emerald-800 font-semibold mt-1 break-words">
                                ✓ {proofFile?.name} ({formatBytesCompact(proofMeta.finalSize)}
                                {proofMeta.wasCompressed ? ` compressed from ${formatBytesCompact(proofMeta.originalSize)}` : ''})
                              </p>
                            ) : (
                              <p className="text-xs text-gray-500 mt-1">Supported: JPG, PNG, WebP image only.</p>
                            )}
                          </div>
                        </div>
                      </div>
                      );
                    })()}

                    {/* Summary & Terms Checkbox */}
                    <div className="p-4 bg-gray-50 rounded-xl border border-gray-200 text-xs space-y-2 min-w-0 overflow-hidden">
                      <div className="flex items-start justify-between gap-3 border-b border-gray-200 pb-1.5">
                        <span className="text-gray-500 flex-shrink-0">Applicant:</span>
                        <span className="font-bold text-gray-900 text-right break-words min-w-0">{formData.fullName}</span>
                      </div>
                      <div className="flex items-start justify-between gap-3 border-b border-gray-200 pb-1.5">
                        <span className="text-gray-500 flex-shrink-0">Father's Name / Mother's Name:</span>
                        <span className="font-bold text-gray-900 text-right break-words min-w-0">
                          {formData.fatherName} / {formData.motherName}
                        </span>
                      </div>
                      <div className="flex items-start justify-between gap-3 border-b border-gray-200 pb-1.5">
                        <span className="text-gray-500 flex-shrink-0">Mobile / Aadhaar:</span>
                        <span className="font-bold text-gray-900 text-right break-all min-w-0">
                          {formData.mobile} / {formData.aadhaarNo}
                        </span>
                      </div>
                      <div className="flex items-start justify-between gap-3 border-b border-gray-200 pb-1.5">
                        <span className="text-gray-500 flex-shrink-0">Preferred Branch:</span>
                        <span className="font-bold text-emerald-800 text-right break-words min-w-0">
                          {selectedBranchObj?.name || 'Selected Center Branch'}
                        </span>
                      </div>
                      <div className="flex items-start justify-between gap-3 border-b border-gray-200 pb-1.5">
                        <span className="text-gray-500 flex-shrink-0">Enrolled Class:</span>
                        <span className="font-bold text-emerald-800 text-right break-words min-w-0">{formData.classLevel}</span>
                      </div>
                      <div className="flex items-start justify-between gap-3 border-b border-gray-200 pb-1.5">
                        <span className="text-gray-500 flex-shrink-0">Selected Program:</span>
                        <span className="font-bold text-emerald-800 text-right break-words min-w-0">
                          {selectedCourseObj?.name || 'Selected Program'}
                        </span>
                      </div>
                      <div className="flex items-center justify-between gap-3">
                        <span className="text-gray-500 flex-shrink-0">Final Fee to Pay:</span>
                        <span className="font-extrabold text-emerald-800">₹{feeCalculation.finalPayable}</span>
                      </div>
                    </div>

                    <div className={`flex items-center gap-2 pt-1 text-xs ${fieldErrors.agreedToTerms ? 'text-red-700 font-semibold' : 'text-gray-700'}`}>
                      <input
                        type="checkbox"
                        id="terms"
                        required
                        aria-invalid={fieldErrors.agreedToTerms ? 'true' : 'false'}
                        checked={formData.agreedToTerms}
                        onChange={(e) => {
                          clearFieldError('agreedToTerms');
                          setFormData({ ...formData, agreedToTerms: e.target.checked });
                        }}
                        className="rounded text-emerald-700 focus:ring-emerald-600 h-4 w-4"
                      />
                      <label htmlFor="terms">
                        I confirm that the personal, academic, and fee payment details submitted above are authentic and accurate.
                      </label>
                    </div>
                    {fieldErrors.agreedToTerms && (
                      <p role="alert" className="text-xs text-red-600 font-semibold">{fieldErrors.agreedToTerms}</p>
                    )}
                  </div>
                )}

                {/* Wizard Navigation Buttons */}
                <div className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-between gap-3 pt-5 border-t border-gray-100">
                  {step > 1 ? (
                    <Button type="button" variant="outline" size="md" onClick={handleBack} className="w-full sm:w-auto">
                      <ArrowLeft className="w-4 h-4 mr-1" />
                      Previous Section
                    </Button>
                  ) : (
                    <div className="hidden sm:block"></div>
                  )}

                  {step < 3 ? (
                    <Button type="button" size="md" onClick={handleNext} className="w-full sm:w-auto">
                      Continue to Next Section
                      <ArrowRight className="w-4 h-4 ml-1" />
                    </Button>
                  ) : (
                    <Button type="submit" size="md" loading={loading} className="w-full sm:w-auto">
                      Complete Admission Registration
                      <CheckCircle className="w-4 h-4 ml-1.5" />
                    </Button>
                  )}
                </div>
              </form>
            </Card>
            </div>
          ) : null}

          <div className="text-center mt-6 text-xs text-gray-500 print:hidden">
            Already have an admission ID?{' '}
            <Link href="/login" className="font-bold text-emerald-700 hover:underline">
              Sign in to Portal
            </Link>
          </div>
        </div>
      </main>

      <PublicFooter />
    </div>
  );
}
