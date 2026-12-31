// ============================================================
// LSC ExamHub - Dynamic Contact Page & Google Map (Superuser CMS Enabled)
// ============================================================

'use client';

import React, { useState } from 'react';
import PublicNavbar from '../../components/layout/PublicNavbar';
import PublicFooter from '../../components/layout/PublicFooter';
import Button from '../../components/ui/Button';
import Input from '../../components/ui/Input';
import Card from '../../components/ui/Card';
import Badge from '../../components/ui/Badge';
import { Mail, Phone, MapPin, Send, Clock, CheckCircle, Navigation, AlertCircle } from 'lucide-react';
import { useSiteConfig } from '../../context/SiteConfigContext';
import api from '../../lib/api';

const EMPTY_INQUIRY_FORM = {
  fullName: '',
  email: '',
  mobile: '',
  subject: '',
  message: '',
};

export default function ContactPage() {
  const { config } = useSiteConfig();
  const [submitted, setSubmitted] = useState(false);
  const [submittedCode, setSubmittedCode] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const [formData, setFormData] = useState(EMPTY_INQUIRY_FORM);

  const showHeader = config.show_contact_header !== 'false' && config.show_contact_header !== false;
  const showInfo = config.show_contact_info !== 'false' && config.show_contact_info !== false;
  const showUpi = config.show_contact_upi !== 'false' && config.show_contact_upi !== false;
  const showForm = config.show_contact_form !== 'false' && config.show_contact_form !== false;
  const showMap = config.show_contact_map !== 'false' && config.show_contact_map !== false;

  const rawEmbedUrl = String(config.contact_map_embed_url || '').trim();
  const extractedEmbedUrl = /<iframe/i.test(rawEmbedUrl)
    ? (rawEmbedUrl.match(/\bsrc\s*=\s*["']([^"']+)["']/i)?.[1] || '').trim()
    : rawEmbedUrl;
  const mapSrc = extractedEmbedUrl
    ? extractedEmbedUrl
    : `https://maps.google.com/maps?q=${encodeURIComponent(config.contact_map_query || config.address || 'Kolkata, West Bengal')}&t=&z=14&ie=UTF8&iwloc=&output=embed`;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSubmitError('');

    const cleanMobile = String(formData.mobile || '').replace(/\D/g, '');
    if (cleanMobile.length < 10) {
      setSubmitError('Please enter a valid 10-digit mobile number.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await api.post('/inquiries', {
        fullName: formData.fullName.trim(),
        email: formData.email.trim(),
        mobile: cleanMobile,
        subject: formData.subject.trim(),
        message: formData.message.trim(),
      });

      if (res?.success) {
        setSubmittedCode(res.data?.inquiryCode || '');
        setFormData({ ...EMPTY_INQUIRY_FORM });
        setSubmitted(true);
      } else {
        setSubmitError(res?.message || 'Unable to submit inquiry. Please try again.');
      }
    } catch (err) {
      setSubmitError(err?.message || 'Failed to send inquiry. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleResetForAnotherInquiry = () => {
    setFormData({ ...EMPTY_INQUIRY_FORM });
    setSubmitError('');
    setSubmittedCode('');
    setSubmitted(false);
  };

  return (
    <div className="min-h-screen flex flex-col bg-canvas">
      <PublicNavbar />

      <main className="flex-1 py-8 sm:py-16">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-12">
          {/* Header */}
          {showHeader && (
            <div className="text-center max-w-3xl mx-auto">
              <Badge variant="info" size="md" className="mb-3">
                {config.contact_badge || 'CAMPUS & SUPPORT'}
              </Badge>
              <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight" style={{ color: 'var(--text-heading, #0f172a)' }}>
                {config.contact_title || 'Get in Touch with Our Academic Team'}
              </h1>
              <p className="mt-4 text-base text-gray-600">
                {config.contact_subtitle || 'Have questions regarding admissions, subscription verification, examination schedules, or offline payment? We are here to assist.'}
              </p>
            </div>
          )}

          {/* Contact Details & Inquiry Form Grid */}
          {(showInfo || showUpi || showForm) && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-10">
              {/* Contact Details Column */}
              {(showInfo || showUpi) && (
                <div className={`${showForm ? 'lg:col-span-5' : 'lg:col-span-12'} space-y-6`}>
                  {showInfo && (
                    <Card className="border-gray-200">
                      <h3 className="text-lg font-bold text-gray-900 mb-6">Contact Information</h3>

                      <div className="space-y-5 text-sm text-gray-600">
                        <div className="flex items-start gap-4">
                          <div className="w-9 h-9 rounded-lg bg-emerald-100 text-emerald-700 flex items-center justify-center flex-shrink-0">
                            <MapPin className="w-5 h-5" />
                          </div>
                          <div>
                            <p className="font-semibold text-gray-900">Main Campus</p>
                            <p className="text-xs text-gray-500 mt-0.5">
                              {config.address || 'Learn Study Center Campus, Knowledge Park, Kolkata, West Bengal'}
                            </p>
                          </div>
                        </div>

                        <div className="flex items-start gap-4">
                          <div className="w-9 h-9 rounded-lg bg-blue-100 text-blue-700 flex items-center justify-center flex-shrink-0">
                            <Phone className="w-5 h-5" />
                          </div>
                          <div>
                            <p className="font-semibold text-gray-900">Phone Support</p>
                            <p className="text-xs text-gray-500 mt-0.5">
                              {config.support_phone || '+91 98765 43210'}
                            </p>
                            <p className="text-[11px] text-gray-400">
                              <strong className="font-semibold text-gray-600">{config.contact_hours_title || 'Working Hours'}:</strong>{' '}
                              {config.contact_hours_text || 'Mon - Sat: 9:00 AM to 7:00 PM'}
                            </p>
                          </div>
                        </div>

                        <div className="flex items-start gap-4">
                          <div className="w-9 h-9 rounded-lg bg-purple-100 text-purple-700 flex items-center justify-center flex-shrink-0">
                            <Mail className="w-5 h-5" />
                          </div>
                          <div>
                            <p className="font-semibold text-gray-900">Email Inquiries</p>
                            <p className="text-xs text-gray-500 mt-0.5">
                              {config.support_email || 'support@learnstudycenter.com'}
                            </p>
                          </div>
                        </div>
                      </div>
                    </Card>
                  )}

                  {/* UPI QR & Bank Instructions */}
                  {showUpi && (
                    <Card className="border-gray-200 bg-emerald-950 text-white">
                      <div className="flex items-center gap-2 text-emerald-400 text-xs font-bold uppercase mb-2">
                        <Clock className="w-4 h-4" />
                        <span>Manual Payment Details</span>
                      </div>
                      <p className="text-sm font-semibold mb-1">Official UPI ID for Subscriptions:</p>
                      <code className="text-xs bg-emerald-900/80 text-emerald-200 px-3 py-1.5 rounded block font-mono mb-3">
                        {config.upi_id || 'learnstudycenter@oksbi'}
                      </code>
                      <p className="text-xs text-gray-300 leading-relaxed">
                        {config.payment_instructions || 'After paying offline, please upload the screenshot and bank transaction ID in your student portal for rapid activation.'}
                      </p>
                    </Card>
                  )}
                </div>
              )}

              {/* Inquiry Form Column */}
              {showForm && (
                <div className={`${(showInfo || showUpi) ? 'lg:col-span-7' : 'lg:col-span-12'}`}>
                  <Card className="border-gray-200 p-5 sm:p-8">
                    {submitted ? (
                      <div className="py-12 text-center space-y-4">
                        <div className="w-14 h-14 bg-emerald-100 text-emerald-700 rounded-full flex items-center justify-center mx-auto">
                          <CheckCircle className="w-8 h-8" />
                        </div>
                        <h3 className="text-xl font-bold text-gray-900">Inquiry Received!</h3>
                        {submittedCode && (
                          <p className="text-xs font-mono font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 inline-block px-3 py-1 rounded-full">
                            Reference ID: {submittedCode}
                          </p>
                        )}
                        <p className="text-sm text-gray-600 max-w-md mx-auto">
                          Thank you for contacting {config.organization_name || 'Learn Study Center'}. A member of our academic admissions office will reach out within 24 hours.
                        </p>
                        <Button variant="outline" size="sm" onClick={handleResetForAnotherInquiry}>
                          Send Another Message
                        </Button>
                      </div>
                    ) : (
                      <form
                        onSubmit={handleSubmit}
                        toolname="submit_contact_inquiry"
                        tooldescription="Submit an academic admission, course, or support inquiry to Learn Study Center."
                        className="space-y-4"
                      >
                        <h3 className="text-lg font-bold text-gray-900 mb-2">Send an Inquiry</h3>

                        {submitError && (
                          <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700 flex items-center gap-2">
                            <AlertCircle className="w-4 h-4 flex-shrink-0" />
                            <span>{submitError}</span>
                          </div>
                        )}

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                          <Input
                            label="Full Name"
                            required
                            placeholder="Rahul Das"
                            value={formData.fullName}
                            onChange={(e) => setFormData({ ...formData, fullName: e.target.value })}
                          />
                          <Input
                            label="Email Address"
                            type="email"
                            required
                            placeholder="rahul@example.com"
                            value={formData.email}
                            onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                          />
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                          <Input
                            label="Mobile Number"
                            required
                            placeholder="9876543210"
                            value={formData.mobile}
                            onChange={(e) => setFormData({ ...formData, mobile: e.target.value })}
                          />
                          <Input
                            label="Subject / Topic"
                            required
                            placeholder="Admission or payment inquiry"
                            value={formData.subject}
                            onChange={(e) => setFormData({ ...formData, subject: e.target.value })}
                          />
                        </div>

                        <div>
                          <label className="block text-sm font-medium text-gray-700 mb-1.5">
                            Your Message / Question <span className="text-red-500">*</span>
                          </label>
                          <textarea
                            required
                            rows={4}
                            placeholder="How can we assist you?"
                            className="w-full rounded-lg border border-gray-300 p-3 text-base md:text-sm focus:outline-none focus:ring-1 focus:ring-emerald-600"
                            value={formData.message}
                            onChange={(e) => setFormData({ ...formData, message: e.target.value })}
                          />
                        </div>

                        <div className="pt-2">
                          <Button type="submit" size="md" loading={submitting} className="w-full sm:w-auto">
                            <Send className="w-4 h-4 mr-2" />
                            {submitting ? 'Sending Inquiry...' : 'Submit Inquiry'}
                          </Button>
                        </div>
                      </form>
                    )}
                  </Card>
                </div>
              )}
            </div>
          )}

          {/* Interactive Google Map Section */}
          {showMap && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-lg font-bold text-gray-900 flex items-center gap-2">
                    <Navigation className="w-5 h-5 text-emerald-600" />
                    Campus Location & Directions
                  </h3>
                  <p className="text-xs text-gray-500 mt-0.5">
                    Find us on Google Maps: {config.contact_map_query || config.address || 'Kolkata, West Bengal'}
                  </p>
                </div>
                <a
                  href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(config.contact_map_query || config.address || 'Kolkata, West Bengal')}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-xs font-semibold text-emerald-700 hover:text-emerald-800 underline flex items-center gap-1"
                >
                  Open in Google Maps ↗
                </a>
              </div>

              <div className="w-full h-96 rounded-2xl overflow-hidden shadow-subtle border border-gray-200 bg-gray-100">
                <iframe
                  title="Campus Location Map"
                  src={mapSrc}
                  width="100%"
                  height="100%"
                  style={{ border: 0 }}
                  allowFullScreen=""
                  loading="lazy"
                  referrerPolicy="no-referrer-when-downgrade"
                  className="w-full h-full"
                ></iframe>
              </div>
            </div>
          )}
        </div>
      </main>

      <PublicFooter />
    </div>
  );
}
