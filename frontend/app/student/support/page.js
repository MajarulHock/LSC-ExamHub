// ============================================================
// LSC ExamHub - Student Help & Retake Requests
// ============================================================

'use client';

import React, { useState, useEffect } from 'react';
import api from '../../../lib/api';
import Card from '../../../components/ui/Card';
import Badge from '../../../components/ui/Badge';
import Button from '../../../components/ui/Button';
import Input from '../../../components/ui/Input';
import Select from '../../../components/ui/Select';
import { HelpCircle, RefreshCw, CheckCircle, Clock, AlertTriangle } from 'lucide-react';

export default function StudentSupportPage() {
  const [retakes, setRetakes] = useState([]);
  const [exams, setExams] = useState([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [successMsg, setSuccessMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  const [form, setForm] = useState({
    examId: '',
    reason: '',
  });

  const loadData = async () => {
    try {
      const [retakesRes, examsRes] = await Promise.all([
        api.get('/retakes'),
        api.get('/exams'),
      ]);
      if (retakesRes.data) setRetakes(retakesRes.data);
      if (examsRes.data) {
        setExams(examsRes.data);
        if (examsRes.data.length > 0 && !form.examId) {
          setForm(prev => ({ ...prev, examId: String(examsRes.data[0].id) }));
        }
      }
    } catch (err) {
      console.error('Error fetching retake data:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleRequestRetake = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    setSuccessMsg('');
    setErrorMsg('');

    try {
      const res = await api.post('/retakes/request', {
        examId: form.examId,
        reason: form.reason,
      });

      if (res.success) {
        setSuccessMsg('Retake request submitted to the Examination Controller.');
        setForm({ ...form, reason: '' });
        loadData();
      }
    } catch (err) {
      setErrorMsg(err.message || 'Failed to submit retake request.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-5xl mx-auto space-y-8">
      <div>
        <h1 className="text-2xl font-bold text-gray-900 tracking-tight">Support & Retake Requests</h1>
        <p className="text-xs text-gray-500 mt-0.5">
          Request authorization to re-attempt an examination in case of genuine technical problems or medical circumstances
        </p>
      </div>

      {successMsg && (
        <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-800 font-medium flex items-center gap-2">
          <CheckCircle className="w-5 h-5 text-emerald-600 flex-shrink-0" />
          <span>{successMsg}</span>
        </div>
      )}

      {errorMsg && (
        <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700 font-medium">
          {errorMsg}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        {/* Request Form */}
        <div className="lg:col-span-6">
          <Card className="bg-white border-gray-200 p-6">
            <h3 className="text-base font-bold text-gray-900 mb-2 flex items-center gap-2">
              <RefreshCw className="w-5 h-5 text-emerald-700" />
              <span>Submit Retake Request</span>
            </h3>
            <p className="text-xs text-gray-500 mb-6">
              Only requests with valid academic or technical explanations will be granted by the Controller.
            </p>

            <form onSubmit={handleRequestRetake} className="space-y-4">
              <Select
                label="Select Examination"
                required
                value={form.examId}
                onChange={(e) => setForm({ ...form, examId: e.target.value })}
                options={exams.map(e => ({ value: String(e.id), label: `${e.title} (${e.examCode})` }))}
              />

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1.5">
                  Detailed Reason for Retake <span className="text-red-500">*</span>
                </label>
                <textarea
                  required
                  rows={4}
                  placeholder="Explain why a retake is necessary (e.g. power failure, browser crash, emergency)..."
                  value={form.reason}
                  onChange={(e) => setForm({ ...form, reason: e.target.value })}
                  className="w-full rounded-lg border border-gray-300 p-3 text-xs focus:outline-none focus:ring-1 focus:ring-emerald-600"
                />
              </div>

              <Button type="submit" loading={submitting} className="w-full">
                Submit for Controller Review
              </Button>
            </form>
          </Card>
        </div>

        {/* Retake History */}
        <div className="lg:col-span-6">
          <Card className="bg-white border-gray-200 p-6">
            <h3 className="text-base font-bold text-gray-900 mb-4">Your Retake Requests</h3>

            {retakes.length === 0 ? (
              <p className="text-xs text-gray-500 py-6 text-center">No retake requests submitted.</p>
            ) : (
              <div className="space-y-3">
                {retakes.map((r) => (
                  <div key={r.id} className="p-3.5 bg-gray-50 rounded-xl border border-gray-200 text-xs space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-gray-900">{r.exam?.title}</span>
                      <Badge variant={r.status} size="sm">{r.status}</Badge>
                    </div>
                    <p className="text-gray-600 italic text-[11px]">&quot;{r.reason}&quot;</p>
                    {r.adminComment && (
                      <p className="text-emerald-800 text-[11px] font-medium bg-emerald-50 p-2 rounded border border-emerald-100">
                        Officer note: {r.adminComment}
                      </p>
                    )}
                    <span className="text-[10px] text-gray-400 block">
                      Submitted: {new Date(r.requestedAt).toLocaleDateString()}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>
      </div>
    </div>
  );
}
