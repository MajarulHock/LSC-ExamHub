'use client';

import { useEffect } from 'react';
import api from '../../lib/api';

const REGISTERED_FLAG = '__lscExamHubWebMcpRegistered';

export default function WebMcpAgentBridge() {
  useEffect(() => {
    if (typeof window === 'undefined' || typeof navigator === 'undefined') return;
    if (window[REGISTERED_FLAG]) return;

    const modelContext = navigator.modelContext;
    if (!modelContext || typeof modelContext.registerTool !== 'function') return;

    const tools = [
      {
        name: 'get_institute_info',
        description:
          'Get official Learn Study Center (LSC ExamHub) institute details, campus address, support email, phone, and working hours.',
        inputSchema: {
          type: 'object',
          properties: {},
          additionalProperties: false,
        },
        execute: async () => {
          const res = await api.request('/settings', { method: 'GET', cache: 'no-store' });
          const cfg = res?.data || {};
          return {
            content: [
              {
                type: 'text',
                text: JSON.stringify(
                  {
                    systemName: cfg.system_name || 'LSC ExamHub',
                    organizationName: cfg.organization_name || 'Learn Study Center',
                    motto: cfg.site_motto || '',
                    address: cfg.address || '',
                    email: cfg.support_email || '',
                    phone: cfg.support_phone || '',
                    hours: cfg.contact_hours_text || '',
                  },
                  null,
                  2
                ),
              },
            ],
          };
        },
      },
      {
        name: 'list_courses',
        description: 'List active public academic courses offered by Learn Study Center (LSC ExamHub).',
        inputSchema: {
          type: 'object',
          properties: {
            query: {
              type: 'string',
              description: 'Optional keyword to filter courses by name or code',
            },
          },
          additionalProperties: false,
        },
        execute: async ({ query = '' } = {}) => {
          const res = await api.request('/courses?scope=GLOBAL', { method: 'GET', cache: 'no-store' });
          const list = Array.isArray(res?.data) ? res.data : [];
          const q = String(query || '').trim().toLowerCase();
          const filtered = q
            ? list.filter(
                (c) =>
                  String(c.name || '').toLowerCase().includes(q) ||
                  String(c.code || '').toLowerCase().includes(q)
              )
            : list;
          return {
            content: [{ type: 'text', text: JSON.stringify({ count: filtered.length, courses: filtered }, null, 2) }],
          };
        },
      },
      {
        name: 'list_subscription_plans',
        description: 'List active examination and study-material subscription plans.',
        inputSchema: {
          type: 'object',
          properties: {},
          additionalProperties: false,
        },
        execute: async () => {
          const res = await api.request('/subscription-plans', { method: 'GET', cache: 'no-store' });
          const plans = Array.isArray(res?.data) ? res.data : [];
          return {
            content: [{ type: 'text', text: JSON.stringify({ count: plans.length, plans }, null, 2) }],
          };
        },
      },
      {
        name: 'track_branch_request',
        description: 'Check live approval status of a branch affiliation application using its Temporary Tracking ID.',
        inputSchema: {
          type: 'object',
          properties: {
            trackingId: {
              type: 'string',
              description: 'Temporary Tracking ID issued when submitting Apply for Branch',
            },
          },
          required: ['trackingId'],
          additionalProperties: false,
        },
        execute: async ({ trackingId = '' } = {}) => {
          const clean = String(trackingId || '').trim().toUpperCase();
          if (!clean) {
            return { content: [{ type: 'text', text: 'Please provide a valid trackingId.' }] };
          }
          const res = await api.get(`/branches/requests/track?trackingId=${encodeURIComponent(clean)}`);
          return {
            content: [{ type: 'text', text: JSON.stringify(res?.data || res, null, 2) }],
          };
        },
      },
    ];

    try {
      for (const tool of tools) {
        modelContext.registerTool(tool);
      }
      window[REGISTERED_FLAG] = true;
    } catch (_) {
      // Non-fatal if browser environment limits WebMCP registration
    }
  }, []);

  return null;
}
