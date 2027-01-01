'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import {
  Mail,
  Phone,
  MapPin,
  Shield,
  CheckCircle,
  Building2,
  Send,
  Search,
  Copy,
  Check,
  AlertCircle,
  Clock,
  Award,
  ChevronDown,
  Download,
  Monitor,
  Smartphone,
  Share,
} from 'lucide-react';
import api from '../../lib/api';
import { useSiteConfig } from '../../context/SiteConfigContext';
import { usePwaInstall } from '../providers/PwaInstallProvider';
import Modal from '../ui/Modal';

export default function PublicFooter() {
  const { config } = useSiteConfig();
  const {
    canNativePrompt,
    isInstalled,
    platform,
    installModalOpen,
    setInstallModalOpen,
    triggerInstall,
  } = usePwaInstall();
  const [guideTab, setGuideTab] = useState(platform || 'desktop');

  const [branchTab, setBranchTab] = useState('APPLY'); // 'APPLY' | 'TRACK'
  const [reqForm, setReqForm] = useState({
    applicantName: '',
    email: '',
    mobile: '',
    branchOption: 'PHYSICAL',
  });
  const [submittingReq, setSubmittingReq] = useState(false);
  const [reqError, setReqError] = useState('');
  const [submittedRecord, setSubmittedRecord] = useState(null);
  const [copiedTracking, setCopiedTracking] = useState(false);

  const [trackInput, setTrackInput] = useState('');
  const [trackingLoading, setTrackingLoading] = useState(false);
  const [trackError, setTrackError] = useState('');
  const [trackedResult, setTrackedResult] = useState(null);

  // Mobile Collapse Group state (each footer category toggles independently on mobile viewports)
  const [mobileGroups, setMobileGroups] = useState({
    brand: false,
    links: false,
    features: false,
    contact: false,
    branch: false,
  });

  const toggleMobileGroup = (groupKey) => {
    setMobileGroups((prev) => ({
      ...prev,
      [groupKey]: !prev[groupKey],
    }));
  };

  const handleBranchRequestSubmit = async (e) => {
    e.preventDefault();
    setReqError('');
    const cleanMobile = (reqForm.mobile || '').replace(/\D/g, '');
    if (!reqForm.applicantName.trim()) {
      setReqError('Please enter the applicant full name.');
      return;
    }
    if (!reqForm.email.trim() || !reqForm.email.includes('@')) {
      setReqError('Please enter a valid Email ID.');
      return;
    }
    if (cleanMobile.length !== 10) {
      setReqError('Mobile number must be exactly 10 digits.');
      return;
    }

    setSubmittingReq(true);
    try {
      const res = await api.post('/branches/requests/public', {
        applicantName: reqForm.applicantName.trim(),
        email: reqForm.email.trim(),
        mobile: cleanMobile,
        branchOption: reqForm.branchOption,
      });
      if (res?.success && res?.data) {
        setSubmittedRecord(res.data);
        setTrackInput(res.data.trackingId);
        setReqForm({ applicantName: '', email: '', mobile: '', branchOption: 'PHYSICAL' });
      }
    } catch (err) {
      setReqError(err.message || 'Unable to submit branch request.');
    } finally {
      setSubmittingReq(false);
    }
  };

  const handleCopyTrackingId = (idText) => {
    if (!idText) return;
    navigator.clipboard.writeText(idText);
    setCopiedTracking(true);
    setTimeout(() => setCopiedTracking(false), 2000);
  };

  const runTrackLookup = async (idToLookup) => {
    const cleanId = (idToLookup || '').trim().toUpperCase();
    if (!cleanId) {
      setTrackError('Please enter your Temporary Tracking ID.');
      return;
    }
    setTrackingLoading(true);
    setTrackError('');
    setTrackedResult(null);
    try {
      const res = await api.get(`/branches/requests/track?trackingId=${encodeURIComponent(cleanId)}`);
      if (res?.success && res?.data) {
        setTrackedResult(res.data);
      }
    } catch (err) {
      setTrackError(err.message || 'Tracking ID not found.');
    } finally {
      setTrackingLoading(false);
    }
  };

  const handleTrackSubmit = (e) => {
    e.preventDefault();
    runTrackLookup(trackInput);
  };

  const showBrand = config.show_footer_brand !== 'false' && config.show_footer_brand !== false;
  const showLinks = config.show_footer_links !== 'false' && config.show_footer_links !== false;
  const showFeatures = config.show_footer_features !== 'false' && config.show_footer_features !== false;
  const showContact = config.show_footer_contact !== 'false' && config.show_footer_contact !== false;
  const showCopyright = config.show_footer_copyright !== 'false' && config.show_footer_copyright !== false;

  const footerLogo = config.footer_logo_url || config.logo_url || '/logo/logo.png';

  return (
    <footer className="text-gray-300 pt-10 md:pt-16 pb-10 md:pb-12 border-t border-gray-800 transition-colors overflow-x-clip" style={{ backgroundColor: 'var(--footer-bg, #111827)' }}>
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-0 md:gap-8 lg:gap-10 divide-y divide-gray-800 md:divide-y-0">
          {/* Brand Column (Compact Brand Header + Collapsible About Group on Mobile) */}
          {showBrand && (
            <div className="md:col-span-1 min-w-0 pb-3 md:pb-0">
              <div className="flex items-center gap-3 min-w-0 mb-2 md:mb-4">
                <div className="bg-white rounded-lg p-1 w-11 h-11 flex-shrink-0 flex items-center justify-center">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={footerLogo}
                    alt="Logo"
                    loading="lazy"
                    decoding="async"
                    className="max-h-9 max-w-9 object-contain"
                  />
                </div>
                <div className="min-w-0">
                  <span className="font-extrabold text-white text-base sm:text-lg tracking-tight block break-words">
                    {config.organization_name || 'LEARN STUDY CENTER'}
                  </span>
                  <span className="text-[10px] text-emerald-400 font-semibold tracking-wider uppercase">
                    {config.system_name || 'LSC ExamHub'}
                  </span>
                </div>
              </div>

              <h4 className="md:hidden text-xs font-semibold text-gray-200 tracking-wider uppercase mt-1">
                <button
                  type="button"
                  onClick={() => toggleMobileGroup('brand')}
                  aria-expanded={mobileGroups.brand}
                  aria-controls="footer-group-brand"
                  data-footer-group="brand"
                  className="w-full min-h-[44px] flex items-center justify-between gap-3 py-2 text-left rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400"
                >
                  <span>About Institute</span>
                  <ChevronDown
                    className={`w-4 h-4 text-gray-400 flex-shrink-0 transition-transform duration-200 motion-reduce:transition-none ${
                      mobileGroups.brand ? 'rotate-180 text-emerald-400' : ''
                    }`}
                    aria-hidden="true"
                  />
                </button>
              </h4>

              <div
                id="footer-group-brand"
                className={`space-y-3 md:space-y-4 ${mobileGroups.brand ? 'block pb-2 pt-1 md:py-0' : 'hidden md:block'}`}
              >
                <p className="text-xs text-gray-400 italic">
                  &quot;{config.site_motto || 'Your education is an investment in yourself and your future.'}&quot;
                </p>
                <p className="text-xs text-gray-400 leading-relaxed">
                  {config.footer_about_text || 'Premier academic coaching & computer education institution dedicated to conceptual mastery and examination excellence.'}
                </p>
                <div className="flex items-center gap-2 text-xs text-emerald-400 pt-1">
                  <Shield className="w-4 h-4 flex-shrink-0" />
                  <span>{config.footer_registered_badge || 'Government Registered Educational Institute'}</span>
                </div>
              </div>
            </div>
          )}

          {/* Quick Links Collapse Group */}
          {showLinks && (
            <div className="min-w-0 py-1 md:py-0">
              <h4 className="text-sm font-semibold text-white tracking-wider uppercase md:mb-4">
                <span className="hidden md:block">Academic Portal</span>
                <button
                  type="button"
                  onClick={() => toggleMobileGroup('links')}
                  aria-expanded={mobileGroups.links}
                  aria-controls="footer-group-links"
                  data-footer-group="links"
                  className="md:hidden w-full min-h-[44px] flex items-center justify-between gap-3 py-2.5 text-left rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400"
                >
                  <span>Academic Portal</span>
                  <ChevronDown
                    className={`w-4 h-4 text-gray-400 flex-shrink-0 transition-transform duration-200 motion-reduce:transition-none ${
                      mobileGroups.links ? 'rotate-180 text-emerald-400' : ''
                    }`}
                    aria-hidden="true"
                  />
                </button>
              </h4>
              <div
                id="footer-group-links"
                className={mobileGroups.links ? 'block pb-3 pt-1 md:py-0' : 'hidden md:block'}
              >
                <ul className="space-y-2.5 text-sm">
                  <li>
                    <Link href="/courses" prefetch={false} className="hover:text-emerald-400 transition-colors inline-block py-0.5">
                      All Courses &amp; Batches
                    </Link>
                  </li>
                  <li>
                    <Link href="/pricing" prefetch={false} className="hover:text-emerald-400 transition-colors inline-block py-0.5">
                      Subscription Plans
                    </Link>
                  </li>
                  <li>
                    <Link href="/login" prefetch={false} className="hover:text-emerald-400 transition-colors inline-block py-0.5">
                      Student Examination Portal
                    </Link>
                  </li>
                  <li>
                    <Link href="/register" prefetch={false} className="hover:text-emerald-400 transition-colors inline-block py-0.5">
                      Online Registration
                    </Link>
                  </li>
                  <li>
                    <Link href="/about" prefetch={false} className="hover:text-emerald-400 transition-colors inline-block py-0.5">
                      About Us
                    </Link>
                  </li>
                  <li>
                    <Link href="/contact" prefetch={false} className="hover:text-emerald-400 transition-colors inline-block py-0.5">
                      Contact &amp; Support
                    </Link>
                  </li>
                </ul>
              </div>
            </div>
          )}

          {/* Examination & OMR Collapse Group */}
          {showFeatures && (
            <div className="min-w-0 py-1 md:py-0">
              <h4 className="text-sm font-semibold text-white tracking-wider uppercase md:mb-4">
                <span className="hidden md:block">Platform Features</span>
                <button
                  type="button"
                  onClick={() => toggleMobileGroup('features')}
                  aria-expanded={mobileGroups.features}
                  aria-controls="footer-group-features"
                  data-footer-group="features"
                  className="md:hidden w-full min-h-[44px] flex items-center justify-between gap-3 py-2.5 text-left rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400"
                >
                  <span>Platform Features</span>
                  <ChevronDown
                    className={`w-4 h-4 text-gray-400 flex-shrink-0 transition-transform duration-200 motion-reduce:transition-none ${
                      mobileGroups.features ? 'rotate-180 text-emerald-400' : ''
                    }`}
                    aria-hidden="true"
                  />
                </button>
              </h4>
              <div
                id="footer-group-features"
                className={mobileGroups.features ? 'block pb-3 pt-1 md:py-0' : 'hidden md:block'}
              >
                <ul className="space-y-2.5 text-sm">
                  <li className="flex items-center gap-2">
                    <CheckCircle className="w-4 h-4 text-emerald-500 flex-shrink-0" />
                    <span>Online Exam Engine</span>
                  </li>
                  <li className="flex items-center gap-2">
                    <CheckCircle className="w-4 h-4 text-emerald-500 flex-shrink-0" />
                    <span>Automated MCQ Evaluation</span>
                  </li>
                  <li className="flex items-center gap-2">
                    <CheckCircle className="w-4 h-4 text-emerald-500 flex-shrink-0" />
                    <span>Printable A4 OMR Sheets</span>
                  </li>
                  <li className="flex items-center gap-2">
                    <CheckCircle className="w-4 h-4 text-emerald-500 flex-shrink-0" />
                    <span>Digital Notes &amp; Materials</span>
                  </li>
                </ul>
              </div>
            </div>
          )}

          {/* Contact Information Collapse Group */}
          {showContact && (
            <div className="min-w-0 py-1 md:py-0">
              <h4 className="text-sm font-semibold text-white tracking-wider uppercase md:mb-4">
                <span className="hidden md:block">Campus Contact</span>
                <button
                  type="button"
                  onClick={() => toggleMobileGroup('contact')}
                  aria-expanded={mobileGroups.contact}
                  aria-controls="footer-group-contact"
                  data-footer-group="contact"
                  className="md:hidden w-full min-h-[44px] flex items-center justify-between gap-3 py-2.5 text-left rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400"
                >
                  <span>Campus Contact</span>
                  <ChevronDown
                    className={`w-4 h-4 text-gray-400 flex-shrink-0 transition-transform duration-200 motion-reduce:transition-none ${
                      mobileGroups.contact ? 'rotate-180 text-emerald-400' : ''
                    }`}
                    aria-hidden="true"
                  />
                </button>
              </h4>
              <div
                id="footer-group-contact"
                className={mobileGroups.contact ? 'block pb-3 pt-1 md:py-0' : 'hidden md:block'}
              >
                <ul className="space-y-3 text-sm text-gray-400">
                  <li className="flex items-start gap-2.5 min-w-0">
                    <MapPin className="w-4 h-4 text-emerald-400 mt-1 flex-shrink-0" />
                    <span className="break-words">{config.address || 'Learn Study Center Campus, Knowledge Park, Kolkata, West Bengal'}</span>
                  </li>
                  <li className="flex items-center gap-2.5 min-w-0">
                    <Phone className="w-4 h-4 text-emerald-400 flex-shrink-0" />
                    <span className="break-words">{config.support_phone || '+91 98765 43210'}</span>
                  </li>
                  <li className="flex items-center gap-2.5 min-w-0">
                    <Mail className="w-4 h-4 text-emerald-400 flex-shrink-0" />
                    <span className="break-all">{config.support_email || 'support@learnstudycenter.com'}</span>
                  </li>
                </ul>
              </div>
            </div>
          )}
        </div>

        {/* Physical / Virtual Branch Request & Temporary Tracking Portal (Collapse Group on Mobile) */}
        <div className="mt-6 md:mt-12 rounded-2xl bg-gray-800/80 border border-gray-700 p-4 sm:p-6">
          <button
            type="button"
            onClick={() => toggleMobileGroup('branch')}
            aria-expanded={mobileGroups.branch}
            aria-controls="footer-group-branch"
            data-footer-group="branch"
            className="md:hidden w-full min-h-[44px] flex items-center justify-between gap-3 text-left rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400"
          >
            <span className="flex items-center gap-2.5 min-w-0">
              <Building2 className="w-5 h-5 text-emerald-400 flex-shrink-0" />
              <span className="min-w-0">
                <span className="text-sm font-bold text-white tracking-tight block">
                  Apply for Branch
                </span>
                <span className="text-[11px] text-gray-400 block truncate">
                  Submit request or track application status
                </span>
              </span>
            </span>
            <ChevronDown
              className={`w-4 h-4 text-gray-400 flex-shrink-0 transition-transform duration-200 motion-reduce:transition-none ${
                mobileGroups.branch ? 'rotate-180 text-emerald-400' : ''
              }`}
              aria-hidden="true"
            />
          </button>

          <div
            id="footer-group-branch"
            className={mobileGroups.branch ? 'block pt-4 mt-3 border-t border-gray-700 md:border-t-0 md:pt-0 md:mt-0' : 'hidden md:block'}
          >
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-gray-700 pb-4 mb-5">
              <div className="hidden md:block">
                <div className="flex items-center gap-2">
                  <Building2 className="w-5 h-5 text-emerald-400" />
                  <h4 className="text-sm sm:text-base font-bold text-white tracking-tight">
                    Apply for Branch
                  </h4>
                </div>
                <p className="text-xs text-gray-400 mt-1">
                  Submit your branch request to get a Temporary Tracking ID and track application approval live.
                </p>
              </div>

              <div className="grid grid-cols-2 sm:inline-flex rounded-lg bg-gray-900 border border-gray-700 p-1 w-full sm:w-auto text-xs">
                <button
                  type="button"
                  onClick={() => setBranchTab('APPLY')}
                  className={`px-3 py-2 sm:py-1.5 rounded-md font-semibold transition-colors ${
                    branchTab === 'APPLY'
                      ? 'bg-emerald-600 text-white shadow-xs'
                      : 'text-gray-400 hover:text-white'
                  }`}
                >
                  Request Branch
                </button>
                <button
                  type="button"
                  onClick={() => setBranchTab('TRACK')}
                  className={`px-3 py-2 sm:py-1.5 rounded-md font-semibold transition-colors ${
                    branchTab === 'TRACK'
                      ? 'bg-emerald-600 text-white shadow-xs'
                      : 'text-gray-400 hover:text-white'
                  }`}
                >
                  Track Request Status
                </button>
              </div>
            </div>

          {branchTab === 'APPLY' ? (
            <div className="space-y-4">
              {submittedRecord && (
                <div className="p-4 rounded-xl bg-emerald-950/70 border border-emerald-500/50 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="space-y-1 text-xs">
                    <div className="flex items-center gap-2 text-emerald-300 font-bold">
                      <CheckCircle className="w-4 h-4" />
                      <span>Branch Request Submitted Successfully!</span>
                    </div>
                    <p className="text-gray-300">
                      Save your Temporary Tracking ID:{' '}
                      <span className="font-mono font-extrabold text-white bg-emerald-800/80 px-2 py-0.5 rounded">
                        {submittedRecord.trackingId}
                      </span>
                    </p>
                    <p className="text-[11px] text-gray-400">
                      Applicant: {submittedRecord.applicantName} • Type:{' '}
                      {submittedRecord.branchOption === 'VIRTUAL' ? 'Virtual Branch' : 'Physical Branch'}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleCopyTrackingId(submittedRecord.trackingId)}
                      className="px-3 py-1.5 rounded-lg bg-gray-900 border border-emerald-500/40 text-emerald-300 hover:text-white text-xs font-semibold inline-flex items-center gap-1.5"
                    >
                      {copiedTracking ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                      <span>{copiedTracking ? 'Copied' : 'Copy ID'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setBranchTab('TRACK');
                        runTrackLookup(submittedRecord.trackingId);
                      }}
                      className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold inline-flex items-center gap-1.5"
                    >
                      <Search className="w-3.5 h-3.5" />
                      <span>Check Status</span>
                    </button>
                  </div>
                </div>
              )}

              {reqError && (
                <div className="p-3 rounded-lg bg-red-950/70 border border-red-500/50 text-xs text-red-200 flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 flex-shrink-0" />
                  <span>{reqError}</span>
                </div>
              )}

              <form
                onSubmit={handleBranchRequestSubmit}
                toolname="apply_for_branch"
                tooldescription="Submit an authorized physical or virtual branch application request and receive a Temporary Tracking ID."
                className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 items-end"
              >
                <div>
                  <label className="block text-[11px] font-semibold text-gray-300 mb-1">
                    Applicant Name <span className="text-red-400">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="Your Full Name"
                    value={reqForm.applicantName}
                    onChange={(e) => setReqForm({ ...reqForm, applicantName: e.target.value })}
                    className="w-full px-3 py-2 text-xs rounded-lg bg-gray-900 border border-gray-700 text-white placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-gray-300 mb-1">
                    Email ID <span className="text-red-400">*</span>
                  </label>
                  <input
                    type="email"
                    required
                    placeholder="you@example.com"
                    value={reqForm.email}
                    onChange={(e) => setReqForm({ ...reqForm, email: e.target.value })}
                    className="w-full px-3 py-2 text-xs rounded-lg bg-gray-900 border border-gray-700 text-white placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-gray-300 mb-1">
                    Mobile Number <span className="text-red-400">*</span>
                  </label>
                  <input
                    type="tel"
                    required
                    maxLength={10}
                    placeholder="10-digit Mobile"
                    value={reqForm.mobile}
                    onChange={(e) => setReqForm({ ...reqForm, mobile: e.target.value.replace(/\D/g, '').slice(0, 10) })}
                    className="w-full px-3 py-2 text-xs rounded-lg bg-gray-900 border border-gray-700 text-white placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-gray-300 mb-1">
                    Existing / Desired Branch Option <span className="text-red-400">*</span>
                  </label>
                  <select
                    value={reqForm.branchOption}
                    onChange={(e) => setReqForm({ ...reqForm, branchOption: e.target.value })}
                    className="w-full px-3 py-2 text-xs rounded-lg bg-gray-900 border border-gray-700 text-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  >
                    <option value="PHYSICAL">Physical Branch</option>
                    <option value="VIRTUAL">Virtual Branch</option>
                  </select>
                </div>

                <div>
                  <button
                    type="submit"
                    disabled={submittingReq}
                    className="w-full px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 text-white font-bold text-xs inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>{submittingReq ? 'Submitting...' : 'Submit Request'}</span>
                  </button>
                </div>
              </form>
            </div>
          ) : (
            <div className="space-y-4">
              <form
                onSubmit={handleTrackSubmit}
                toolname="track_branch_request"
                tooldescription="Track the live approval status of a branch affiliation application using its Temporary Tracking ID."
                className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-end max-w-xl"
              >
                <div className="flex-1">
                  <label className="block text-[11px] font-semibold text-gray-300 mb-1">
                    Temporary Tracking ID
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. BRREQ-2026-000001"
                    value={trackInput}
                    onChange={(e) => setTrackInput(e.target.value.toUpperCase())}
                    className="w-full px-3 py-2.5 text-base md:text-xs min-h-[44px] md:min-h-[38px] font-mono rounded-lg bg-gray-900 border border-gray-700 text-white placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                </div>
                <button
                  type="submit"
                  disabled={trackingLoading}
                  className="min-h-[44px] md:min-h-[38px] px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 text-white font-bold text-sm md:text-xs inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                >
                  <Search className="w-3.5 h-3.5" />
                  <span>{trackingLoading ? 'Checking...' : 'Track Request'}</span>
                </button>
              </form>

              {trackError && (
                <div className="p-3 rounded-lg bg-red-950/70 border border-red-500/50 text-xs text-red-200 flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 flex-shrink-0" />
                  <span>{trackError}</span>
                </div>
              )}

              {trackedResult && (
                <div className="p-4 rounded-xl bg-gray-900 border border-gray-700 text-xs space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-gray-800 pb-2.5">
                    <div>
                      <span className="text-[10px] uppercase tracking-wider text-gray-400 font-bold block">
                        Tracking ID
                      </span>
                      <span className="font-mono font-extrabold text-sm text-emerald-400">
                        {trackedResult.trackingId}
                      </span>
                    </div>
                    <span
                      className={`px-2.5 py-1 rounded-full text-[11px] font-bold ${
                        trackedResult.status === 'APPROVED'
                          ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                          : trackedResult.status === 'REJECTED'
                          ? 'bg-red-500/20 text-red-300 border border-red-500/40'
                          : 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
                      }`}
                    >
                      {trackedResult.status}
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <span className="text-[10px] text-gray-400 uppercase block">Applicant</span>
                      <span className="font-semibold text-white">{trackedResult.applicantName}</span>
                    </div>
                    <div>
                      <span className="text-[10px] text-gray-400 uppercase block">Branch Type Option</span>
                      <span className="font-semibold text-white">
                        {trackedResult.branchOption === 'VIRTUAL' ? 'Virtual Branch' : 'Physical Branch'}
                      </span>
                    </div>
                    <div>
                      <span className="text-[10px] text-gray-400 uppercase block">Applied On</span>
                      <span className="font-semibold text-white">
                        {new Date(trackedResult.createdAt).toLocaleDateString()}
                      </span>
                    </div>
                  </div>

                  {trackedResult.status === 'APPROVED' && trackedResult.branch && (
                    <div className="p-3 rounded-lg bg-emerald-950/60 border border-emerald-600/40 space-y-1.5">
                      <div className="flex items-center gap-1.5 text-emerald-300 font-bold">
                        <Award className="w-4 h-4" />
                        <span>Branch Approved & Registered!</span>
                      </div>
                      <p className="text-gray-200">
                        Branch Name: <strong>{trackedResult.branch.name}</strong> ({trackedResult.branch.branchCode})
                      </p>
                      <p className="text-gray-200">
                        Unique Registration ID:{' '}
                        <span className="font-mono font-bold text-emerald-300">
                          {trackedResult.registrationId || trackedResult.branch.registrationId}
                        </span>
                      </p>
                      {trackedResult.processedByName && (
                        <p className="text-[11px] text-gray-400">
                          Processed & Created By: {trackedResult.processedByName}
                        </p>
                      )}
                    </div>
                  )}

                  {trackedResult.status === 'REJECTED' && trackedResult.rejectionReason && (
                    <p className="text-red-300 bg-red-950/50 border border-red-700/40 px-3 py-2 rounded-lg">
                      Reason: {trackedResult.rejectionReason}
                    </p>
                  )}

                  {['PENDING', 'UNDER_REVIEW'].includes(trackedResult.status) && (
                    <p className="text-amber-200/90 flex items-center gap-1.5 text-[11px]">
                      <Clock className="w-3.5 h-3.5" />
                      <span>
                        {trackedResult.reviewNotes || 'Your branch request is awaiting for processing.'}
                      </span>
                    </p>
                  )}
                </div>
              )}
            </div>
          )}
          </div>
        </div>

        {/* Cross-Platform Web App Download / Install Bar (Computer, Tablet, iOS & Android) */}
        <div className="mt-6 md:mt-8 rounded-2xl bg-gradient-to-r from-emerald-950/90 via-gray-900 to-gray-900 border border-emerald-700/40 p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start sm:items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-emerald-500/15 border border-emerald-400/30 text-emerald-300 flex items-center justify-center flex-shrink-0">
              <Download className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h4 className="text-sm font-bold text-white tracking-tight">
                Download {config.system_name || 'LSC ExamHub'} Web App
              </h4>
              <p className="text-xs text-gray-300 mt-0.5 leading-relaxed">
                Install for fast app-like access on Windows/Mac computers, Android phones &amp; tablets, and iPhone / iPad (iOS).
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 flex-shrink-0">
            <button
              type="button"
              data-testid="footer-install-app-btn"
              onClick={() => {
                setGuideTab(platform || 'desktop');
                triggerInstall();
              }}
              className="w-full sm:w-auto min-h-[42px] px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold inline-flex items-center justify-center gap-2 shadow-sm transition-colors cursor-pointer"
            >
              <Download className="w-4 h-4 flex-shrink-0" />
              <span>
                {isInstalled
                  ? 'App Installed (Open Guide)'
                  : canNativePrompt
                  ? 'Install Web App Now'
                  : 'Download Web App'}
              </span>
            </button>
          </div>
        </div>

        {/* Bottom copyright & legal links */}
        {showCopyright && (
          <div className="mt-8 md:mt-10 pt-6 border-t border-gray-800 text-xs text-gray-500 flex flex-col sm:flex-row items-center justify-between gap-3">
            <p className="text-center sm:text-left">
              {config.footer_copyright || `© ${new Date().getFullYear()} Learn Study Center (LSC ExamHub). All rights reserved.`}
            </p>
            <div className="flex flex-wrap items-center justify-center gap-4">
              <Link href="/about" prefetch={false} className="hover:text-emerald-400 transition-colors">
                About Us
              </Link>
              <Link href="/contact" prefetch={false} className="hover:text-emerald-400 transition-colors">
                Contact
              </Link>
              <Link href="/privacy-policy" prefetch={false} className="hover:text-emerald-400 transition-colors">
                Privacy Policy
              </Link>
              <Link href="/terms" prefetch={false} className="hover:text-emerald-400 transition-colors">
                Terms &amp; Conditions
              </Link>
            </div>
          </div>
        )}
      </div>

      {/* Cross-Platform App Installation Guide Modal */}
      <Modal
        isOpen={installModalOpen}
        onClose={() => setInstallModalOpen(false)}
        title={`Install ${config.system_name || 'LSC ExamHub'} App`}
        maxWidth="max-w-lg"
      >
        <div className="space-y-4 text-xs text-gray-700">
          <p className="text-gray-600 leading-relaxed">
            Use {config.system_name || 'LSC ExamHub'} as a standalone app with instant launch from your home screen, desktop, or dock on any device.
          </p>

          <div className="grid grid-cols-3 gap-1.5 p-1 bg-gray-100 rounded-xl">
            <button
              type="button"
              onClick={() => setGuideTab('android')}
              className={`py-2 px-2 rounded-lg font-bold inline-flex items-center justify-center gap-1.5 transition-colors ${
                guideTab === 'android' ? 'bg-white text-emerald-800 shadow-2xs' : 'text-gray-600 hover:text-gray-900'
              }`}
            >
              <Smartphone className="w-3.5 h-3.5 flex-shrink-0" />
              <span>Android</span>
            </button>
            <button
              type="button"
              onClick={() => setGuideTab('ios')}
              className={`py-2 px-2 rounded-lg font-bold inline-flex items-center justify-center gap-1.5 transition-colors ${
                guideTab === 'ios' ? 'bg-white text-emerald-800 shadow-2xs' : 'text-gray-600 hover:text-gray-900'
              }`}
            >
              <Share className="w-3.5 h-3.5 flex-shrink-0" />
              <span>iOS / iPad</span>
            </button>
            <button
              type="button"
              onClick={() => setGuideTab('desktop')}
              className={`py-2 px-2 rounded-lg font-bold inline-flex items-center justify-center gap-1.5 transition-colors ${
                guideTab === 'desktop' ? 'bg-white text-emerald-800 shadow-2xs' : 'text-gray-600 hover:text-gray-900'
              }`}
            >
              <Monitor className="w-3.5 h-3.5 flex-shrink-0" />
              <span>Computer</span>
            </button>
          </div>

          {guideTab === 'android' && (
            <div className="p-4 rounded-xl bg-emerald-50/70 border border-emerald-200 space-y-2">
              <p className="font-bold text-emerald-950">Android Phone &amp; Tablet (Chrome / Edge / Brave)</p>
              <ol className="list-decimal list-inside space-y-1.5 text-gray-700 leading-relaxed">
                <li>Open this website in <strong>Chrome</strong> or <strong>Microsoft Edge</strong> on your Android phone or tablet.</li>
                <li>Tap the <strong>Menu (⋮)</strong> icon in the top-right corner of your browser.</li>
                <li>Select <strong>Install App</strong> or <strong>Add to Home screen</strong> and tap <strong>Install</strong>.</li>
              </ol>
            </div>
          )}

          {guideTab === 'ios' && (
            <div className="p-4 rounded-xl bg-blue-50/70 border border-blue-200 space-y-2">
              <p className="font-bold text-blue-950">iPhone &amp; iPad (iOS / iPadOS Safari)</p>
              <ol className="list-decimal list-inside space-y-1.5 text-gray-700 leading-relaxed">
                <li>Open this website in <strong>Safari</strong> on your iPhone or iPad.</li>
                <li>Tap the <strong>Share</strong> icon (square with upward arrow) in the Safari toolbar.</li>
                <li>Scroll down and tap <strong>Add to Home Screen</strong>, then confirm with <strong>Add</strong>.</li>
              </ol>
            </div>
          )}

          {guideTab === 'desktop' && (
            <div className="p-4 rounded-xl bg-gray-50 border border-gray-200 space-y-2">
              <p className="font-bold text-gray-900">Windows, Mac &amp; Chromebook Desktop</p>
              <ol className="list-decimal list-inside space-y-1.5 text-gray-700 leading-relaxed">
                <li>Open this website in <strong>Google Chrome</strong>, <strong>Microsoft Edge</strong>, or <strong>macOS Safari</strong>.</li>
                <li>Click the <strong>Install app icon</strong> in the right side of the address bar (or open Browser Menu → <strong>Install / Save page as app</strong> / <strong>Add to Dock</strong>).</li>
                <li>Click <strong>Install</strong> to create a desktop app shortcut.</li>
              </ol>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-gray-100">
            {canNativePrompt && (
              <button
                type="button"
                onClick={async () => {
                  const res = await triggerInstall();
                  if (res?.outcome === 'accepted') setInstallModalOpen(false);
                }}
                className="px-4 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white font-bold inline-flex items-center gap-1.5"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Install Now</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => setInstallModalOpen(false)}
              className="px-4 py-2 rounded-lg border border-gray-300 bg-white text-gray-700 font-semibold hover:bg-gray-50"
            >
              Close
            </button>
          </div>
        </div>
      </Modal>
    </footer>
  );
}
