// ============================================================
// LSC ExamHub - Global System Configuration & Customizer (Superuser)
// ============================================================

'use client';

import React, { useState, useEffect } from 'react';
import notify from '../../../lib/notify';
import Link from 'next/link';
import api from '../../../lib/api';
import Card from '../../../components/ui/Card';
import Button from '../../../components/ui/Button';
import Badge from '../../../components/ui/Badge';
import ConfirmModal from '../../../components/ui/ConfirmModal';
import PriceDisplay from '../../../components/ui/PriceDisplay';
import {
  Settings,
  Building,
  Shield,
  CreditCard,
  Palette,
  Type,
  Save,
  CheckCircle2,
  RotateCcw,
  Eye,
  EyeOff,
  ArrowRight,
  BookOpen,
  MapPin,
  Compass,
  LayoutTemplate,
  ToggleLeft,
  Check,
  X,
  ExternalLink,
  Upload,
  Clock,
  ShieldCheck,
} from 'lucide-react';
import { useSiteConfig, DEFAULT_SITE_CONFIG } from '../../../context/SiteConfigContext';
import { analyzeLinkSafety, inspectTextForVulgarLinks } from '../../../lib/linkSafety';

// 1-Click Theme Presets
const THEME_PRESETS = [
  {
    name: 'Emerald Trust (Default)',
    colors: {
      color_primary: '#047857',
      color_primary_hover: '#065f46',
      color_secondary: '#2563eb',
      color_btn_primary_bg: '#047857',
      color_btn_primary_text: '#ffffff',
      color_btn_primary_hover: '#065f46',
      color_btn_secondary_bg: '#ffffff',
      color_btn_secondary_text: '#374151',
      color_bg_canvas: '#F7F8FA',
      color_bg_hero: '#f0fdf4',
      color_bg_navbar: '#ffffff',
      color_bg_footer: '#111827',
      color_text_heading: '#0f172a',
      color_text_body: '#475569',
      top_announcement_bg: '#065f46',
      top_announcement_text_color: '#ffffff',
    },
  },
  {
    name: 'Royal Blue Tech',
    colors: {
      color_primary: '#2563eb',
      color_primary_hover: '#1d4ed8',
      color_secondary: '#0284c7',
      color_btn_primary_bg: '#2563eb',
      color_btn_primary_text: '#ffffff',
      color_btn_primary_hover: '#1d4ed8',
      color_btn_secondary_bg: '#ffffff',
      color_btn_secondary_text: '#1e293b',
      color_bg_canvas: '#f8fafc',
      color_bg_hero: '#eff6ff',
      color_bg_navbar: '#ffffff',
      color_bg_footer: '#0f172a',
      color_text_heading: '#0f172a',
      color_text_body: '#334155',
      top_announcement_bg: '#1e40af',
      top_announcement_text_color: '#ffffff',
    },
  },
  {
    name: 'Imperial Purple',
    colors: {
      color_primary: '#7c3aed',
      color_primary_hover: '#6d28d9',
      color_secondary: '#ec4899',
      color_btn_primary_bg: '#7c3aed',
      color_btn_primary_text: '#ffffff',
      color_btn_primary_hover: '#6d28d9',
      color_btn_secondary_bg: '#ffffff',
      color_btn_secondary_text: '#3b0764',
      color_bg_canvas: '#faf5ff',
      color_bg_hero: '#f5f3ff',
      color_bg_navbar: '#ffffff',
      color_bg_footer: '#1e1b4b',
      color_text_heading: '#1e1b4b',
      color_text_body: '#4c1d95',
      top_announcement_bg: '#5b21b6',
      top_announcement_text_color: '#ffffff',
    },
  },
  {
    name: 'Crimson Academic',
    colors: {
      color_primary: '#dc2626',
      color_primary_hover: '#b91c1c',
      color_secondary: '#ea580c',
      color_btn_primary_bg: '#dc2626',
      color_btn_primary_text: '#ffffff',
      color_btn_primary_hover: '#b91c1c',
      color_btn_secondary_bg: '#ffffff',
      color_btn_secondary_text: '#450a0a',
      color_bg_canvas: '#fff5f5',
      color_bg_hero: '#fef2f2',
      color_bg_navbar: '#ffffff',
      color_bg_footer: '#1c1917',
      color_text_heading: '#1c1917',
      color_text_body: '#44403c',
      top_announcement_bg: '#991b1b',
      top_announcement_text_color: '#ffffff',
    },
  },
  {
    name: 'Dark Obsidian',
    colors: {
      color_primary: '#0f172a',
      color_primary_hover: '#1e293b',
      color_secondary: '#0284c7',
      color_btn_primary_bg: '#0f172a',
      color_btn_primary_text: '#ffffff',
      color_btn_primary_hover: '#1e293b',
      color_btn_secondary_bg: '#ffffff',
      color_btn_secondary_text: '#0f172a',
      color_bg_canvas: '#f1f5f9',
      color_bg_hero: '#e2e8f0',
      color_bg_navbar: '#ffffff',
      color_bg_footer: '#020617',
      color_text_heading: '#020617',
      color_text_body: '#334155',
      top_announcement_bg: '#0f172a',
      top_announcement_text_color: '#ffffff',
    },
  },
];

// Curated Sign In Portal Color Schemes
const LOGIN_PORTAL_PRESETS = [
  {
    name: 'Emerald Night (Default)',
    from: '#064e3b',
    via: '#022c22',
    to: '#030712',
    glow: '#047857',
    title: '#ffffff',
    quote: '#a7f3d0',
    quoteBorder: '#10b981',
    desc: '#9ca3af',
  },
  {
    name: 'Deep Midnight Navy',
    from: '#1e3a8a',
    via: '#172554',
    to: '#020617',
    glow: '#2563eb',
    title: '#ffffff',
    quote: '#bfdbfe',
    quoteBorder: '#3b82f6',
    desc: '#94a3b8',
  },
  {
    name: 'Royal Amethyst',
    from: '#581c87',
    via: '#3b0764',
    to: '#090514',
    glow: '#9333ea',
    title: '#ffffff',
    quote: '#e9d5ff',
    quoteBorder: '#a855f7',
    desc: '#cbd5e1',
  },
  {
    name: 'Obsidian Slate',
    from: '#1e293b',
    via: '#0f172a',
    to: '#020617',
    glow: '#38bdf8',
    title: '#ffffff',
    quote: '#bae6fd',
    quoteBorder: '#0284c7',
    desc: '#94a3b8',
  },
  {
    name: 'Ruby Academic',
    from: '#881337',
    via: '#4c0519',
    to: '#0f0206',
    glow: '#e11d48',
    title: '#ffffff',
    quote: '#fecdd3',
    quoteBorder: '#f43f5e',
    desc: '#cbd5e1',
  },
];

// Premium, Tactile Toggle Switch Component
function ToggleSwitch({ label, description, checked, onChange }) {
  return (
    <div
      onClick={() => onChange(!checked)}
      className={`group relative flex items-center justify-between p-4 rounded-xl border transition-all duration-200 cursor-pointer select-none ${
        checked
          ? 'bg-emerald-50/50 border-emerald-300 shadow-xs hover:border-emerald-400'
          : 'bg-white border-gray-200 hover:border-gray-300 hover:bg-gray-50/60'
      }`}
    >
      <div className="pr-4 space-y-1">
        <div className="flex items-center gap-2">
          <p className="font-bold text-gray-900 text-xs sm:text-sm">{label}</p>
          {checked ? (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-200">
              <Eye className="w-3 h-3 text-emerald-700" />
              Shown
            </span>
          ) : (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-medium bg-gray-100 text-gray-500 border border-gray-200">
              <EyeOff className="w-3 h-3 text-gray-400" />
              Hidden
            </span>
          )}
        </div>
        {description && (
          <p className="text-[11px] text-gray-500 leading-snug">{description}</p>
        )}
      </div>

      <div className="relative inline-flex items-center flex-shrink-0">
        <div
          className={`w-12 h-6 rounded-full transition-colors duration-200 ease-in-out relative flex items-center px-0.5 ${
            checked ? 'bg-emerald-600' : 'bg-gray-300'
          }`}
        >
          <div
            className={`w-5 h-5 rounded-full bg-white shadow-md transform transition-transform duration-200 ease-in-out flex items-center justify-center ${
              checked ? 'translate-x-6' : 'translate-x-0.5'
            }`}
          >
            {checked ? (
              <Check className="w-3 h-3 text-emerald-600 stroke-[3]" />
            ) : (
              <X className="w-3 h-3 text-gray-400 stroke-[2]" />
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

export default function AdminSettingsPage() {
  const [activeTab, setActiveTab] = useState('visual'); // 'visual' | 'home' | 'courses' | 'pricing' | 'about' | 'contact' | 'header_footer' | 'system'
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [savedSuccess, setSavedSuccess] = useState(false);
  const [saveError, setSaveError] = useState('');

  const { updateLocalConfig, reloadConfig } = useSiteConfig();

  // Settings State Map
  const [settings, setSettings] = useState(DEFAULT_SITE_CONFIG);
  const [livePlans, setLivePlans] = useState([]);
  const [liveCourses, setLiveCourses] = useState([]);

  const loadSettings = async () => {
    setLoading(true);
    try {
      const [settingsRes, plansRes, coursesRes] = await Promise.allSettled([
        api.request('/settings', { method: 'GET', cache: 'no-store' }),
        api.request('/subscription-plans', { method: 'GET', cache: 'no-store' }),
        api.request('/courses?scope=GLOBAL', { method: 'GET', cache: 'no-store' }),
      ]);
      if (settingsRes.status === 'fulfilled' && settingsRes.value?.success && settingsRes.value?.data) {
        setSettings((prev) => ({ ...prev, ...settingsRes.value.data }));
      }
      if (plansRes.status === 'fulfilled' && plansRes.value?.success && Array.isArray(plansRes.value?.data)) {
        setLivePlans(plansRes.value.data);
      } else {
        setLivePlans([]);
      }
      if (coursesRes.status === 'fulfilled' && coursesRes.value?.success && Array.isArray(coursesRes.value?.data)) {
        setLiveCourses(coursesRes.value.data.filter((c) => c.scope === 'GLOBAL' || !c.branchId));
      } else {
        setLiveCourses([]);
      }
    } catch (err) {
      console.error('Failed to load system settings:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadSettings();
  }, []);

  const handleChange = (key, value) => {
    setSettings((prev) => {
      const updated = { ...prev, [key]: value };
      updateLocalConfig({ [key]: value });
      return updated;
    });
    setSavedSuccess(false);
  };

  const handleToggle = (key, checked) => {
    handleChange(key, checked ? 'true' : 'false');
  };

  const isChecked = (key, defaultVal = true) => {
    if (settings[key] === undefined) return defaultVal;
    return settings[key] === 'true' || settings[key] === true;
  };

  const applyPreset = (preset) => {
    setSettings((prev) => {
      const updated = { ...prev, ...preset.colors };
      updateLocalConfig(preset.colors);
      return updated;
    });
    setSavedSuccess(false);
  };

  const applyLoginPreset = (preset) => {
    const patch = {
      login_bg_gradient_from: preset.from,
      login_bg_gradient_via: preset.via,
      login_bg_gradient_to: preset.to,
      login_glow_color: preset.glow,
      login_title_color: preset.title,
      login_quote_color: preset.quote,
      login_quote_border_color: preset.quoteBorder,
      login_description_color: preset.desc,
    };
    setSettings((prev) => {
      const updated = { ...prev, ...patch };
      updateLocalConfig(patch);
      return updated;
    });
    setSavedSuccess(false);
  };

  const handleLogoUpload = async (e, settingKey) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const formData = new FormData();
    formData.append('logoImage', file);
    formData.append('settingKey', settingKey);

    try {
      setSaveError('');
      const res = await api.post('/settings/upload-logo', formData);
      if (res.success && res.data?.url) {
        handleChange(settingKey, res.data.url);
        await reloadConfig();
      } else {
        setSaveError(res.message || 'Failed to upload logo.');
      }
    } catch (err) {
      setSaveError(err.message || 'Error uploading logo.');
    }
  };

  const [resetConfirmOpen, setResetConfirmOpen] = useState(false);

  const resetToDefaults = () => {
    setResetConfirmOpen(true);
  };

  const handleConfirmResetDefaults = () => {
    setSettings(DEFAULT_SITE_CONFIG);
    updateLocalConfig(DEFAULT_SITE_CONFIG);
    setSavedSuccess(false);
    setSaveError('');
    setResetConfirmOpen(false);
  };

  const extractMapEmbedSrc = (raw) => {
    const trimmed = String(raw || '').trim();
    if (!trimmed) return '';
    if (/<iframe/i.test(trimmed)) {
      const m = trimmed.match(/\bsrc\s*=\s*["']([^"']+)["']/i);
      if (m && m[1]) return m[1].trim();
    }
    return trimmed;
  };

  const handleSave = async (e) => {
    if (e) e.preventDefault();
    setSaveError('');

    const payloadToSave = {
      ...settings,
      contact_map_embed_url: extractMapEmbedSrc(settings.contact_map_embed_url),
    };

    for (const [key, val] of Object.entries(payloadToSave || {})) {
      if (typeof val !== 'string' || !val.trim()) continue;
      const isUrlKey = /(url|link|website|qr)/i.test(key);
      const check = isUrlKey ? analyzeLinkSafety(val) : inspectTextForVulgarLinks(val);
      if (!check.safe) {
        const msg = `Setting "${key}" rejected: ${check.reason || 'Vulgar or inappropriate link detected.'}`;
        setSaveError(msg);
        notify(msg);
        return;
      }
    }
    setSaving(true);
    setSavedSuccess(false);

    try {
      const res = await api.put('/settings', { settings: payloadToSave });
      if (res?.success) {
        setSettings(payloadToSave);
        setSavedSuccess(true);
        await reloadConfig();
        setTimeout(() => setSavedSuccess(false), 4000);
      } else {
        const msg = res?.message || 'Settings update did not complete.';
        setSaveError(msg);
        notify(msg);
      }
    } catch (err) {
      const msg = err.message || 'Failed to update system settings.';
      setSaveError(msg);
      notify(msg);
    } finally {
      setSaving(false);
    }
  };

  const normalizedEmbedSrc = extractMapEmbedSrc(settings.contact_map_embed_url);
  const mapSrc = normalizedEmbedSrc
    ? normalizedEmbedSrc
    : `https://maps.google.com/maps?q=${encodeURIComponent(settings.contact_map_query || settings.address || 'Kolkata, West Bengal')}&t=&z=14&ie=UTF8&iwloc=&output=embed`;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 tracking-tight flex items-center gap-2">
            <Settings className="w-6 h-6 text-emerald-700" />
            Superuser Customizer & Site CMS
          </h1>
          <p className="text-xs text-gray-500 mt-0.5">
            Full superuser control over website frontend text, button colors, page backgrounds, section toggles, header/footer, and interactive Google Map.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {saveError && (
            <span className="flex items-center gap-1.5 text-xs font-bold text-red-700 bg-red-50 px-3 py-1.5 rounded-lg border border-red-200">
              <X className="w-4 h-4" />
              {saveError}
            </span>
          )}
          {savedSuccess && (
            <span className="flex items-center gap-1.5 text-xs font-bold text-emerald-700 bg-emerald-50 px-3 py-1.5 rounded-lg border border-emerald-200 animate-fade-in">
              <CheckCircle2 className="w-4 h-4" />
              Settings Saved Live!
            </span>
          )}
          <Button
            size="sm"
            loading={saving}
            onClick={handleSave}
            className="flex items-center gap-1.5 shadow-md"
          >
            <Save className="w-4 h-4" />
            Save All Changes
          </Button>
        </div>
      </div>

      {/* Navigation Tabs */}
      <div className="flex flex-wrap items-center gap-1.5 bg-white p-1.5 rounded-xl border border-gray-200 text-xs">
        {[
          { id: 'visual', label: '🎨 Theme & Colors' },
          { id: 'home', label: '🏠 Home Page CMS' },
          { id: 'login', label: '🔐 Sign In Portal CMS' },
          { id: 'courses', label: '📚 Courses CMS' },
          { id: 'pricing', label: '💎 Pricing Plans CMS' },
          { id: 'about', label: '🏛️ About Us CMS' },
          { id: 'contact', label: '📍 Contact & Map CMS' },
          { id: 'header_footer', label: '🏷️ Header & Footer' },
          { id: 'system', label: '⚙️ Rules & System' },
        ].map((tab) => (
          <button
            key={tab.id}
            onClick={() => setActiveTab(tab.id)}
            className={`flex items-center gap-1.5 px-3.5 py-2 rounded-lg font-medium tab-btn-smooth transition-all ${
              activeTab === tab.id
                ? 'bg-emerald-700 text-white font-bold shadow-xs'
                : 'text-gray-600 hover:text-gray-900 hover:bg-gray-100'
            }`}
          >
            <span>{tab.label}</span>
          </button>
        ))}
      </div>

      {/* Form Content */}
      <form key={activeTab} onSubmit={handleSave} className="space-y-6 animate-tab-fade">
        {/* ============================================================ */}
        {/* TAB 1: VISUAL THEME & COLORS */}
        {/* ============================================================ */}
        {activeTab === 'visual' && (
          <div className="space-y-6">
            {/* Theme Presets & Reset */}
            <Card className="p-5 bg-white border-gray-200 space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h3 className="text-sm font-bold text-gray-900 flex items-center gap-1.5">
                    <Palette className="w-4 h-4 text-amber-500" />
                    One-Click Theme Presets
                  </h3>
                  <p className="text-[11px] text-gray-500 mt-0.5">
                    Select a curated institutional color scheme or fine-tune individual button and background colors below.
                  </p>
                </div>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={resetToDefaults}
                  type="button"
                  className="text-xs flex items-center gap-1 self-start sm:self-auto"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Reset to Factory Defaults
                </Button>
              </div>

              <div className="flex flex-wrap gap-2 pt-1">
                {THEME_PRESETS.map((preset) => (
                  <button
                    key={preset.name}
                    type="button"
                    onClick={() => applyPreset(preset)}
                    className="flex items-center gap-2 px-3 py-1.5 rounded-lg border border-gray-200 bg-gray-50 hover:bg-gray-100 text-xs font-semibold text-gray-800 transition-all hover:border-gray-300"
                  >
                    <span
                      className="w-3.5 h-3.5 rounded-full border border-black/10 shadow-xs"
                      style={{ backgroundColor: preset.colors.color_btn_primary_bg }}
                    ></span>
                    {preset.name}
                  </button>
                ))}
              </div>
            </Card>

            {/* Live Interactive Preview */}
            <Card className="p-5 bg-white border-gray-200">
              <div className="flex items-center justify-between mb-3 border-b border-gray-100 pb-2">
                <span className="text-xs font-bold text-gray-700 uppercase tracking-wider flex items-center gap-1.5">
                  <Eye className="w-3.5 h-3.5 text-emerald-600" />
                  Live Preview (Updates Instantly in Real Time)
                </span>
                <span className="text-[11px] text-gray-400">
                  Reflects instantly across all pages
                </span>
              </div>

              <div
                className="p-6 rounded-xl border border-gray-200 space-y-4 transition-all"
                style={{ backgroundColor: settings.color_bg_canvas }}
              >
                <div
                  className="p-5 rounded-xl border border-gray-100 space-y-3"
                  style={{ backgroundColor: settings.color_bg_hero }}
                >
                  <span
                    className="inline-block text-[10px] font-bold px-2 py-0.5 rounded-full"
                    style={{
                      backgroundColor: settings.color_btn_primary_bg,
                      color: settings.color_btn_primary_text,
                    }}
                  >
                    PREVIEW BADGE
                  </span>
                  <h4
                    className="text-lg font-bold"
                    style={{ color: settings.color_text_heading }}
                  >
                    Dynamic Platform Typography & Styling
                  </h4>
                  <p className="text-xs" style={{ color: settings.color_text_body }}>
                    This preview shows how your chosen button colors, hero background, and body typography harmonize together.
                  </p>

                  <div className="flex flex-wrap gap-3 pt-2">
                    <button
                      type="button"
                      className="px-4 py-2 text-xs font-bold shadow-sm transition-all cursor-default"
                      style={{
                        backgroundColor: settings.color_btn_primary_bg,
                        color: settings.color_btn_primary_text,
                        border: `${settings.btn_primary_border_width || '1px'} solid ${settings.btn_primary_border_color || settings.color_btn_primary_bg}`,
                        borderRadius: settings.btn_border_radius || '8px',
                      }}
                    >
                      Primary Button Text
                    </button>
                    <button
                      type="button"
                      className="px-4 py-2 text-xs font-semibold transition-all cursor-default"
                      style={{
                        backgroundColor: settings.color_btn_secondary_bg || '#ffffff',
                        color: settings.color_btn_secondary_text || '#374151',
                        border: `${settings.btn_secondary_border_width || '1px'} solid ${settings.btn_secondary_border_color || '#d1d5db'}`,
                        borderRadius: settings.btn_border_radius || '8px',
                      }}
                    >
                      Secondary Button Text
                    </button>
                  </div>
                </div>
              </div>
            </Card>

            {/* Button Geometry, Borders & Colors (Full Admin Control) */}
            <Card className="p-5 bg-white border-gray-200 space-y-5">
              <div className="border-b border-gray-100 pb-3">
                <h3 className="text-sm font-bold text-gray-900 flex items-center gap-2">
                  <Palette className="w-4 h-4 text-emerald-700" />
                  Site-Wide Button Properties (Colors, Borders & Radius)
                </h3>
                <p className="text-[11px] text-gray-500 mt-0.5">
                  Customize corner radius, border thickness, border colors, background colors, and hover behavior across all site buttons.
                </p>
              </div>

              {/* Global Border Radius Quick-Selector */}
              <div className="p-4 bg-gray-50 rounded-xl border border-gray-200/80 space-y-2.5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <label className="block font-bold text-gray-800 text-xs">Button Corner Radius (Border Radius)</label>
                    <p className="text-[11px] text-gray-500">Pick a preset or specify a custom CSS unit (e.g. 0px, 6px, 12px, 9999px).</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      value={settings.btn_border_radius || '8px'}
                      onChange={(e) => handleChange('btn_border_radius', e.target.value)}
                      className="w-24 p-1.5 rounded-lg border border-gray-300 font-mono text-xs text-center font-bold"
                      placeholder="8px"
                    />
                  </div>
                </div>
                <div className="flex flex-wrap gap-2 pt-1">
                  {[
                    { label: 'Square (0px)', val: '0px' },
                    { label: 'Subtle (4px)', val: '4px' },
                    { label: 'Standard (8px)', val: '8px' },
                    { label: 'Smooth (12px)', val: '12px' },
                    { label: 'Pill (9999px)', val: '9999px' },
                  ].map((preset) => (
                    <button
                      key={preset.val}
                      type="button"
                      onClick={() => handleChange('btn_border_radius', preset.val)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-all cursor-pointer ${
                        (settings.btn_border_radius || '8px') === preset.val
                          ? 'bg-emerald-700 text-white border-emerald-700 shadow-xs'
                          : 'bg-white text-gray-700 border-gray-200 hover:bg-gray-100'
                      }`}
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Two Column Grid: Primary Buttons vs Secondary Buttons */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6 text-xs">
                {/* Primary Button Properties */}
                <div className="p-4 rounded-xl border border-emerald-200 bg-emerald-50/25 space-y-3.5">
                  <div className="flex items-center gap-2 pb-2 border-b border-emerald-100">
                    <span className="w-2.5 h-2.5 rounded-full bg-emerald-600"></span>
                    <h4 className="font-bold text-gray-900 text-xs">Primary Buttons</h4>
                  </div>

                  <div>
                    <label className="block font-bold text-gray-700 mb-1">Background Color</label>
                    <div className="flex items-center gap-2">
                      <input
                        type="color"
                        value={settings.color_btn_primary_bg}
                        onChange={(e) => handleChange('color_btn_primary_bg', e.target.value)}
                        className="w-9 h-9 rounded border border-gray-300 cursor-pointer p-0.5"
                      />
                      <input
                        type="text"
                        value={settings.color_btn_primary_bg}
                        onChange={(e) => handleChange('color_btn_primary_bg', e.target.value)}
                        className="flex-1 min-w-0 p-2 rounded-lg border border-gray-300 font-mono text-xs"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block font-bold text-gray-700 mb-1">Text Color</label>
                    <div className="flex items-center gap-2">
                      <input
                        type="color"
                        value={settings.color_btn_primary_text}
                        onChange={(e) => handleChange('color_btn_primary_text', e.target.value)}
                        className="w-9 h-9 rounded border border-gray-300 cursor-pointer p-0.5"
                      />
                      <input
                        type="text"
                        value={settings.color_btn_primary_text}
                        onChange={(e) => handleChange('color_btn_primary_text', e.target.value)}
                        className="flex-1 min-w-0 p-2 rounded-lg border border-gray-300 font-mono text-xs"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block font-bold text-gray-700 mb-1">Hover Background</label>
                    <div className="flex items-center gap-2">
                      <input
                        type="color"
                        value={settings.color_btn_primary_hover}
                        onChange={(e) => handleChange('color_btn_primary_hover', e.target.value)}
                        className="w-9 h-9 rounded border border-gray-300 cursor-pointer p-0.5"
                      />
                      <input
                        type="text"
                        value={settings.color_btn_primary_hover}
                        onChange={(e) => handleChange('color_btn_primary_hover', e.target.value)}
                        className="flex-1 min-w-0 p-2 rounded-lg border border-gray-300 font-mono text-xs"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block font-bold text-gray-700 mb-1">Border Color</label>
                    <div className="flex items-center gap-2">
                      <input
                        type="color"
                        value={settings.btn_primary_border_color || settings.color_btn_primary_bg}
                        onChange={(e) => handleChange('btn_primary_border_color', e.target.value)}
                        className="w-9 h-9 rounded border border-gray-300 cursor-pointer p-0.5"
                      />
                      <input
                        type="text"
                        value={settings.btn_primary_border_color || settings.color_btn_primary_bg}
                        onChange={(e) => handleChange('btn_primary_border_color', e.target.value)}
                        className="flex-1 min-w-0 p-2 rounded-lg border border-gray-300 font-mono text-xs"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block font-bold text-gray-700 mb-1">Border Width</label>
                    <select
                      value={settings.btn_primary_border_width || '1px'}
                      onChange={(e) => handleChange('btn_primary_border_width', e.target.value)}
                      className="w-full p-2 rounded-lg border border-gray-300 text-xs bg-white font-medium"
                    >
                      <option value="0px">None (0px)</option>
                      <option value="1px">Thin (1px)</option>
                      <option value="2px">Medium (2px)</option>
                      <option value="3px">Thick (3px)</option>
                      <option value="4px">Extra Thick (4px)</option>
                    </select>
                  </div>
                </div>

                {/* Secondary / Outline Button Properties */}
                <div className="p-4 rounded-xl border border-gray-200 bg-gray-50/50 space-y-3.5">
                  <div className="flex items-center gap-2 pb-2 border-b border-gray-200">
                    <span className="w-2.5 h-2.5 rounded-full bg-gray-500"></span>
                    <h4 className="font-bold text-gray-900 text-xs">Secondary & Outline Buttons</h4>
                  </div>

                  <div>
                    <label className="block font-bold text-gray-700 mb-1">Background Color</label>
                    <div className="flex items-center gap-2">
                      <input
                        type="color"
                        value={settings.color_btn_secondary_bg || '#ffffff'}
                        onChange={(e) => handleChange('color_btn_secondary_bg', e.target.value)}
                        className="w-9 h-9 rounded border border-gray-300 cursor-pointer p-0.5"
                      />
                      <input
                        type="text"
                        value={settings.color_btn_secondary_bg || '#ffffff'}
                        onChange={(e) => handleChange('color_btn_secondary_bg', e.target.value)}
                        className="flex-1 min-w-0 p-2 rounded-lg border border-gray-300 font-mono text-xs"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block font-bold text-gray-700 mb-1">Text Color</label>
                    <div className="flex items-center gap-2">
                      <input
                        type="color"
                        value={settings.color_btn_secondary_text || '#374151'}
                        onChange={(e) => handleChange('color_btn_secondary_text', e.target.value)}
                        className="w-9 h-9 rounded border border-gray-300 cursor-pointer p-0.5"
                      />
                      <input
                        type="text"
                        value={settings.color_btn_secondary_text || '#374151'}
                        onChange={(e) => handleChange('color_btn_secondary_text', e.target.value)}
                        className="flex-1 min-w-0 p-2 rounded-lg border border-gray-300 font-mono text-xs"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block font-bold text-gray-700 mb-1">Hover Background</label>
                    <div className="flex items-center gap-2">
                      <input
                        type="color"
                        value={settings.color_btn_secondary_hover || '#f3f4f6'}
                        onChange={(e) => handleChange('color_btn_secondary_hover', e.target.value)}
                        className="w-9 h-9 rounded border border-gray-300 cursor-pointer p-0.5"
                      />
                      <input
                        type="text"
                        value={settings.color_btn_secondary_hover || '#f3f4f6'}
                        onChange={(e) => handleChange('color_btn_secondary_hover', e.target.value)}
                        className="flex-1 min-w-0 p-2 rounded-lg border border-gray-300 font-mono text-xs"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block font-bold text-gray-700 mb-1">Hover Text Color</label>
                    <div className="flex items-center gap-2">
                      <input
                        type="color"
                        value={settings.color_btn_secondary_hover_text || '#111827'}
                        onChange={(e) => handleChange('color_btn_secondary_hover_text', e.target.value)}
                        className="w-9 h-9 rounded border border-gray-300 cursor-pointer p-0.5"
                      />
                      <input
                        type="text"
                        value={settings.color_btn_secondary_hover_text || '#111827'}
                        onChange={(e) => handleChange('color_btn_secondary_hover_text', e.target.value)}
                        className="flex-1 min-w-0 p-2 rounded-lg border border-gray-300 font-mono text-xs"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block font-bold text-gray-700 mb-1">Border Color</label>
                    <div className="flex items-center gap-2">
                      <input
                        type="color"
                        value={settings.btn_secondary_border_color || '#d1d5db'}
                        onChange={(e) => handleChange('btn_secondary_border_color', e.target.value)}
                        className="w-9 h-9 rounded border border-gray-300 cursor-pointer p-0.5"
                      />
                      <input
                        type="text"
                        value={settings.btn_secondary_border_color || '#d1d5db'}
                        onChange={(e) => handleChange('btn_secondary_border_color', e.target.value)}
                        className="flex-1 min-w-0 p-2 rounded-lg border border-gray-300 font-mono text-xs"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block font-bold text-gray-700 mb-1">Border Width</label>
                    <select
                      value={settings.btn_secondary_border_width || '1px'}
                      onChange={(e) => handleChange('btn_secondary_border_width', e.target.value)}
                      className="w-full p-2 rounded-lg border border-gray-300 text-xs bg-white font-medium"
                    >
                      <option value="0px">None (0px)</option>
                      <option value="1px">Thin (1px)</option>
                      <option value="2px">Medium (2px)</option>
                      <option value="3px">Thick (3px)</option>
                      <option value="4px">Extra Thick (4px)</option>
                    </select>
                  </div>
                </div>
              </div>
            </Card>

            {/* Color Controls Grid */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 text-xs">

              {/* Background Colors */}
              <Card className="p-5 bg-white border-gray-200 space-y-4">
                <h3 className="text-sm font-bold text-gray-900 border-b border-gray-100 pb-2 flex items-center gap-2">
                  <Palette className="w-4 h-4 text-emerald-700" />
                  Background Colors Customization
                </h3>

                <div className="space-y-3">
                  <div>
                    <label className="block font-bold text-gray-700 mb-1">
                      Page Canvas / Body Background
                    </label>
                    <div className="flex flex-wrap items-center gap-3">
                      <input
                        type="color"
                        value={settings.color_bg_canvas}
                        onChange={(e) => handleChange('color_bg_canvas', e.target.value)}
                        className="w-10 h-10 rounded border border-gray-300 cursor-pointer p-0.5"
                      />
                      <input
                        type="text"
                        value={settings.color_bg_canvas}
                        onChange={(e) => handleChange('color_bg_canvas', e.target.value)}
                        className="flex-1 min-w-0 p-2 rounded-lg border border-gray-300 font-mono text-xs"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block font-bold text-gray-700 mb-1">
                      Hero Section Background
                    </label>
                    <div className="flex flex-wrap items-center gap-3">
                      <input
                        type="color"
                        value={settings.color_bg_hero}
                        onChange={(e) => handleChange('color_bg_hero', e.target.value)}
                        className="w-10 h-10 rounded border border-gray-300 cursor-pointer p-0.5"
                      />
                      <input
                        type="text"
                        value={settings.color_bg_hero}
                        onChange={(e) => handleChange('color_bg_hero', e.target.value)}
                        className="flex-1 min-w-0 p-2 rounded-lg border border-gray-300 font-mono text-xs"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block font-bold text-gray-700 mb-1">
                      Navbar Header Background
                    </label>
                    <div className="flex flex-wrap items-center gap-3">
                      <input
                        type="color"
                        value={settings.color_bg_navbar}
                        onChange={(e) => handleChange('color_bg_navbar', e.target.value)}
                        className="w-10 h-10 rounded border border-gray-300 cursor-pointer p-0.5"
                      />
                      <input
                        type="text"
                        value={settings.color_bg_navbar}
                        onChange={(e) => handleChange('color_bg_navbar', e.target.value)}
                        className="flex-1 min-w-0 p-2 rounded-lg border border-gray-300 font-mono text-xs"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block font-bold text-gray-700 mb-1">
                      Footer Background
                    </label>
                    <div className="flex flex-wrap items-center gap-3">
                      <input
                        type="color"
                        value={settings.color_bg_footer}
                        onChange={(e) => handleChange('color_bg_footer', e.target.value)}
                        className="w-10 h-10 rounded border border-gray-300 cursor-pointer p-0.5"
                      />
                      <input
                        type="text"
                        value={settings.color_bg_footer}
                        onChange={(e) => handleChange('color_bg_footer', e.target.value)}
                        className="flex-1 min-w-0 p-2 rounded-lg border border-gray-300 font-mono text-xs"
                      />
                    </div>
                  </div>
                </div>
              </Card>

              {/* Typography Colors */}
              <Card className="p-5 bg-white border-gray-200 space-y-4 md:col-span-2">
                <div className="border-b border-gray-100 pb-2">
                  <h3 className="text-sm font-bold text-gray-900 flex items-center gap-2">
                    <Palette className="w-4 h-4 text-emerald-700" />
                    Site-Wide & Section Typography Colors
                  </h3>
                  <p className="text-[11px] text-gray-500 mt-0.5">
                    Fine-tune font colors for headings, body copy, hero headers, badge chips, and feature titles across the entire portal.
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                  <div>
                    <label className="block font-bold text-gray-700 mb-1">Primary Brand Accent</label>
                    <div className="flex items-center gap-2">
                      <input
                        type="color"
                        value={settings.color_primary}
                        onChange={(e) => handleChange('color_primary', e.target.value)}
                        className="w-8 h-8 rounded border border-gray-300 cursor-pointer p-0.5"
                      />
                      <input
                        type="text"
                        value={settings.color_primary}
                        onChange={(e) => handleChange('color_primary', e.target.value)}
                        className="flex-1 min-w-0 p-1.5 rounded-lg border border-gray-300 font-mono text-xs"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block font-bold text-gray-700 mb-1">Secondary Brand Accent</label>
                    <div className="flex items-center gap-2">
                      <input
                        type="color"
                        value={settings.color_secondary}
                        onChange={(e) => handleChange('color_secondary', e.target.value)}
                        className="w-8 h-8 rounded border border-gray-300 cursor-pointer p-0.5"
                      />
                      <input
                        type="text"
                        value={settings.color_secondary}
                        onChange={(e) => handleChange('color_secondary', e.target.value)}
                        className="flex-1 min-w-0 p-1.5 rounded-lg border border-gray-300 font-mono text-xs"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block font-bold text-gray-700 mb-1">Global Headings Color</label>
                    <div className="flex items-center gap-2">
                      <input
                        type="color"
                        value={settings.color_text_heading}
                        onChange={(e) => handleChange('color_text_heading', e.target.value)}
                        className="w-8 h-8 rounded border border-gray-300 cursor-pointer p-0.5"
                      />
                      <input
                        type="text"
                        value={settings.color_text_heading}
                        onChange={(e) => handleChange('color_text_heading', e.target.value)}
                        className="flex-1 min-w-0 p-1.5 rounded-lg border border-gray-300 font-mono text-xs"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block font-bold text-gray-700 mb-1">Global Body Text Color</label>
                    <div className="flex items-center gap-2">
                      <input
                        type="color"
                        value={settings.color_text_body}
                        onChange={(e) => handleChange('color_text_body', e.target.value)}
                        className="w-8 h-8 rounded border border-gray-300 cursor-pointer p-0.5"
                      />
                      <input
                        type="text"
                        value={settings.color_text_body}
                        onChange={(e) => handleChange('color_text_body', e.target.value)}
                        className="flex-1 min-w-0 p-1.5 rounded-lg border border-gray-300 font-mono text-xs"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block font-bold text-gray-700 mb-1">Hero Title Color</label>
                    <div className="flex items-center gap-2">
                      <input
                        type="color"
                        value={settings.color_hero_title || '#0f172a'}
                        onChange={(e) => handleChange('color_hero_title', e.target.value)}
                        className="w-8 h-8 rounded border border-gray-300 cursor-pointer p-0.5"
                      />
                      <input
                        type="text"
                        value={settings.color_hero_title || '#0f172a'}
                        onChange={(e) => handleChange('color_hero_title', e.target.value)}
                        className="flex-1 min-w-0 p-1.5 rounded-lg border border-gray-300 font-mono text-xs"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block font-bold text-gray-700 mb-1">Hero Subtitle Color</label>
                    <div className="flex items-center gap-2">
                      <input
                        type="color"
                        value={settings.color_hero_subtitle || '#475569'}
                        onChange={(e) => handleChange('color_hero_subtitle', e.target.value)}
                        className="w-8 h-8 rounded border border-gray-300 cursor-pointer p-0.5"
                      />
                      <input
                        type="text"
                        value={settings.color_hero_subtitle || '#475569'}
                        onChange={(e) => handleChange('color_hero_subtitle', e.target.value)}
                        className="flex-1 min-w-0 p-1.5 rounded-lg border border-gray-300 font-mono text-xs"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block font-bold text-gray-700 mb-1">Hero Badge Text Color</label>
                    <div className="flex items-center gap-2">
                      <input
                        type="color"
                        value={settings.color_hero_badge_text || '#047857'}
                        onChange={(e) => handleChange('color_hero_badge_text', e.target.value)}
                        className="w-8 h-8 rounded border border-gray-300 cursor-pointer p-0.5"
                      />
                      <input
                        type="text"
                        value={settings.color_hero_badge_text || '#047857'}
                        onChange={(e) => handleChange('color_hero_badge_text', e.target.value)}
                        className="flex-1 min-w-0 p-1.5 rounded-lg border border-gray-300 font-mono text-xs"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block font-bold text-gray-700 mb-1">Hero Badge Background</label>
                    <div className="flex items-center gap-2">
                      <input
                        type="color"
                        value={settings.color_hero_badge_bg || '#ffffff'}
                        onChange={(e) => handleChange('color_hero_badge_bg', e.target.value)}
                        className="w-8 h-8 rounded border border-gray-300 cursor-pointer p-0.5"
                      />
                      <input
                        type="text"
                        value={settings.color_hero_badge_bg || '#ffffff'}
                        onChange={(e) => handleChange('color_hero_badge_bg', e.target.value)}
                        className="flex-1 min-w-0 p-1.5 rounded-lg border border-gray-300 font-mono text-xs"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block font-bold text-gray-700 mb-1">Features Title Color</label>
                    <div className="flex items-center gap-2">
                      <input
                        type="color"
                        value={settings.color_features_title || '#0f172a'}
                        onChange={(e) => handleChange('color_features_title', e.target.value)}
                        className="w-8 h-8 rounded border border-gray-300 cursor-pointer p-0.5"
                      />
                      <input
                        type="text"
                        value={settings.color_features_title || '#0f172a'}
                        onChange={(e) => handleChange('color_features_title', e.target.value)}
                        className="flex-1 min-w-0 p-1.5 rounded-lg border border-gray-300 font-mono text-xs"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block font-bold text-gray-700 mb-1">Features Subtitle Color</label>
                    <div className="flex items-center gap-2">
                      <input
                        type="color"
                        value={settings.color_features_subtitle || '#475569'}
                        onChange={(e) => handleChange('color_features_subtitle', e.target.value)}
                        className="w-8 h-8 rounded border border-gray-300 cursor-pointer p-0.5"
                      />
                      <input
                        type="text"
                        value={settings.color_features_subtitle || '#475569'}
                        onChange={(e) => handleChange('color_features_subtitle', e.target.value)}
                        className="flex-1 min-w-0 p-1.5 rounded-lg border border-gray-300 font-mono text-xs"
                      />
                    </div>
                  </div>
                </div>
              </Card>
            </div>
          </div>
        )}

        {/* ============================================================ */}
        {/* TAB 2: HOME PAGE CMS & TOGGLES */}
        {/* ============================================================ */}
        {activeTab === 'home' && (
          <div className="space-y-6 text-xs">
            {/* Instant Live Home Page Preview */}
            <Card className="p-4 bg-white border-emerald-200 shadow-sm space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Eye className="w-4 h-4 text-emerald-700" />
                  <h3 className="font-bold text-gray-900">Instant Live Home Page Preview</h3>
                </div>
                <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                  Updates as you type
                </span>
              </div>

              <div className="rounded-xl border border-gray-200 overflow-hidden" style={{ backgroundColor: settings.color_bg_canvas || '#f9fafb' }}>
                {isChecked('show_home_hero') ? (
                  <div className="p-4 text-center space-y-2 border-b border-gray-200" style={{ backgroundColor: settings.color_bg_hero || '#f0fdf4' }}>
                    {settings.hero_badge_text && (
                      <span
                        className="inline-block px-2.5 py-0.5 rounded-full text-[10px] font-bold border border-emerald-200"
                        style={{
                          backgroundColor: settings.color_hero_badge_bg || '#ffffff',
                          color: settings.color_hero_badge_text || '#047857',
                        }}
                      >
                        {settings.hero_badge_text}
                      </span>
                    )}
                    <h4 className="text-sm font-extrabold leading-snug" style={{ color: settings.color_hero_title || '#0f172a' }}>
                      {settings.hero_title || 'Empowering Students Through Unified Digital Examinations'}
                    </h4>
                    <p className="text-[11px] max-w-xl mx-auto leading-relaxed" style={{ color: settings.color_hero_subtitle || '#475569' }}>
                      {settings.hero_subtitle || 'Comprehensive practice modules, live mock exams, and real-time analytics.'}
                    </p>
                    <div className="flex items-center justify-center gap-2 pt-1 flex-wrap">
                      <span
                        className="px-3 py-1 text-[10px] font-bold shadow-sm"
                        style={{
                          backgroundColor: settings.color_btn_primary_bg || '#047857',
                          color: settings.color_btn_primary_text || '#ffffff',
                          borderRadius: settings.btn_border_radius || '8px',
                        }}
                      >
                        {settings.hero_cta_primary_text || 'Explore Courses'}
                      </span>
                      <span
                        className="px-3 py-1 text-[10px] font-semibold"
                        style={{
                          backgroundColor: settings.color_btn_secondary_bg || '#ffffff',
                          color: settings.color_btn_secondary_text || '#374151',
                          border: `1px solid ${settings.btn_secondary_border_color || '#d1d5db'}`,
                          borderRadius: settings.btn_border_radius || '8px',
                        }}
                      >
                        {settings.hero_cta_secondary_text || 'Student Login'}
                      </span>
                    </div>
                    {isChecked('show_home_hero_stats') && (
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 max-w-md mx-auto pt-2">
                        {[
                          settings.hero_trust_1 ?? 'Role-Based Security',
                          settings.hero_trust_2 ?? 'Government Registered',
                          settings.hero_trust_3 ?? '1,000+ Students',
                        ]
                          .filter((t) => String(t).trim())
                          .map((t, idx) => (
                            <div key={idx} className="bg-white/80 rounded-lg p-1.5 border border-gray-200 text-[10px] font-semibold text-gray-800 truncate">
                              {t}
                            </div>
                          ))}
                      </div>
                    )}
                    {isChecked('show_home_hero_card') && (
                      <div className="max-w-sm mx-auto mt-3 p-3 rounded-xl bg-white border border-gray-200 text-center space-y-1.5 shadow-xs">
                        <p className="font-bold text-xs text-gray-900">
                          {settings.hero_card_title || settings.organization_name || 'Learn Study Center'}
                        </p>
                        <p className="text-[10px] text-emerald-700 font-semibold uppercase">
                          {settings.hero_card_subtitle || settings.system_name || 'LSC ExamHub'}
                        </p>
                        {(settings.hero_card_quote || settings.site_motto) && (
                          <p className="text-[10px] italic text-gray-500 line-clamp-1">
                            &quot;{settings.hero_card_quote || settings.site_motto}&quot;
                          </p>
                        )}
                        {isChecked('show_home_hero_card_stats') && (
                          <div className="grid grid-cols-2 gap-2 pt-1 text-center">
                            <div className="p-1.5 rounded bg-gray-50 border border-gray-100">
                              <span className="text-[9px] text-gray-400 uppercase block">{settings.hero_card_box1_label ?? 'Next Exam'}</span>
                              <span className="text-[10px] font-bold text-gray-900 block truncate">{settings.hero_card_box1_title ?? 'Computer Science 101'}</span>
                              <span className="text-[9px] text-emerald-600 block truncate">{settings.hero_card_box1_tag ?? 'Live Assessment'}</span>
                            </div>
                            <div className="p-1.5 rounded bg-gray-50 border border-gray-100">
                              <span className="text-[9px] text-gray-400 uppercase block">{settings.hero_card_box2_label ?? 'Avg Accuracy'}</span>
                              <span className="text-[10px] font-bold text-gray-900 block truncate">{settings.hero_card_box2_title ?? '88.4% Top Tier'}</span>
                              <span className="text-[9px] text-blue-600 block truncate">{settings.hero_card_box2_tag ?? 'Verified Results'}</span>
                            </div>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="p-2.5 text-center text-[11px] bg-gray-100 text-gray-500 border-b border-gray-200">
                    Hero Section Hidden
                  </div>
                )}

                {isChecked('show_home_featured_courses') && (
                  <div className="px-4 py-2.5 border-b border-gray-200 bg-white flex items-center justify-between text-[11px]">
                    <span className="font-bold text-gray-800">Featured Courses Grid</span>
                    <span className={liveCourses.length > 0 ? 'text-emerald-700 font-semibold' : 'text-gray-500'}>
                      {liveCourses.length > 0 ? `${liveCourses.length} course(s) visible on Home` : 'Hidden until you add a course'}
                    </span>
                  </div>
                )}

                {isChecked('show_home_features') && (
                  <div className="px-4 py-3 border-b border-gray-200 text-center bg-white">
                    <p className="font-bold text-xs" style={{ color: settings.color_features_title || '#0f172a' }}>
                      {settings.features_title || 'Why Choose Our Platform?'}
                    </p>
                    <p className="text-[11px] mt-0.5" style={{ color: settings.color_features_subtitle || '#475569' }}>
                      {settings.features_subtitle || 'Designed for modern academic excellence and seamless exam delivery.'}
                    </p>
                  </div>
                )}

                {isChecked('show_home_cta_banner') ? (
                  <div className="p-3 text-center" style={{ backgroundColor: settings.color_cta_banner_bg || '#047857' }}>
                    <p className="font-bold text-xs" style={{ color: settings.color_cta_banner_title || '#ffffff' }}>
                      {settings.cta_banner_title || 'Ready to Begin Your Educational Journey?'}
                    </p>
                    <p className="text-[10px] mt-0.5 line-clamp-1" style={{ color: settings.color_cta_banner_subtitle || '#f0fdf4' }}>
                      {settings.cta_banner_subtitle || 'Join Learn Study Center today.'}
                    </p>
                  </div>
                ) : (
                  <div className="p-2 text-center text-[11px] bg-gray-100 text-gray-500">
                    Bottom CTA Banner Hidden
                  </div>
                )}
              </div>
            </Card>

            {/* Granular Section Toggles */}
            <Card className="p-5 bg-white border-gray-200 space-y-4">
              <div>
                <h3 className="text-sm font-bold text-gray-900 flex items-center gap-2">
                  <ToggleLeft className="w-4 h-4 text-emerald-700" />
                  Home Page Section Show/Hide Toggles
                </h3>
                <p className="text-[11px] text-gray-500 mt-0.5">
                  Click any toggle switch to instantly show or hide that section on the public Home page.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                <ToggleSwitch
                  label="Hero Banner Section"
                  description="Top presentation area with headline and primary CTAs."
                  checked={isChecked('show_home_hero')}
                  onChange={(val) => handleToggle('show_home_hero', val)}
                />
                <ToggleSwitch
                  label="Hero Trust Badges Bar"
                  description="Role-Based Security, Government Registered & Student count strip."
                  checked={isChecked('show_home_hero_stats')}
                  onChange={(val) => handleToggle('show_home_hero_stats', val)}
                />
                <ToggleSwitch
                  label="Hero Right Visual Card"
                  description="Show or hide the front showcase card on the right side of Hero."
                  checked={isChecked('show_home_hero_card')}
                  onChange={(val) => handleToggle('show_home_hero_card', val)}
                />
                <ToggleSwitch
                  label="Hero Card Stat Boxes"
                  description="Next Exam & Avg Accuracy mini cards inside Hero Showcase Card."
                  checked={isChecked('show_home_hero_card_stats')}
                  onChange={(val) => handleToggle('show_home_hero_card_stats', val)}
                />
                <ToggleSwitch
                  label="Featured Courses"
                  description="Grid of latest 3 academic courses and quick enroll buttons."
                  checked={isChecked('show_home_featured_courses')}
                  onChange={(val) => handleToggle('show_home_featured_courses', val)}
                />
                <ToggleSwitch
                  label="Core Features Grid"
                  description="Integrated learning, anti-cheat, and OMR highlights."
                  checked={isChecked('show_home_features')}
                  onChange={(val) => handleToggle('show_home_features', val)}
                />
                <ToggleSwitch
                  label="Bottom CTA Banner"
                  description="Action banner prompting visitor registration."
                  checked={isChecked('show_home_cta_banner')}
                  onChange={(val) => handleToggle('show_home_cta_banner', val)}
                />
              </div>
            </Card>

            {/* Hero Section Content */}
            <Card className="p-5 bg-white border-gray-200 space-y-4">
              <h3 className="text-sm font-bold text-gray-900 border-b border-gray-100 pb-2 flex items-center gap-2">
                <Type className="w-4 h-4 text-emerald-700" />
                Hero Section Content
              </h3>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="md:col-span-2">
                  <label className="block text-gray-700 font-bold mb-1">Hero Pill / Badge Text</label>
                  <input
                    type="text"
                    value={settings.hero_badge_text}
                    onChange={(e) => handleChange('hero_badge_text', e.target.value)}
                    className="w-full p-2.5 rounded-lg border border-gray-300 text-xs focus:ring-1 focus:ring-emerald-600"
                  />
                </div>

                <div className="md:col-span-2">
                  <label className="block text-gray-700 font-bold mb-1">Main Hero Headline (H1)</label>
                  <input
                    type="text"
                    value={settings.hero_title}
                    onChange={(e) => handleChange('hero_title', e.target.value)}
                    className="w-full p-2.5 rounded-lg border border-gray-300 text-xs font-bold focus:ring-1 focus:ring-emerald-600"
                  />
                </div>

                <div className="md:col-span-2">
                  <label className="block text-gray-700 font-bold mb-1">Hero Subtitle Paragraph</label>
                  <textarea
                    rows={3}
                    value={settings.hero_subtitle}
                    onChange={(e) => handleChange('hero_subtitle', e.target.value)}
                    className="w-full p-2.5 rounded-lg border border-gray-300 text-xs focus:ring-1 focus:ring-emerald-600"
                  />
                </div>

                <div>
                  <label className="block text-gray-700 font-bold mb-1">Primary CTA Button Text</label>
                  <input
                    type="text"
                    value={settings.hero_cta_primary_text}
                    onChange={(e) => handleChange('hero_cta_primary_text', e.target.value)}
                    className="w-full p-2.5 rounded-lg border border-gray-300 text-xs focus:ring-1 focus:ring-emerald-600"
                  />
                </div>

                <div>
                  <label className="block text-gray-700 font-bold mb-1">Primary CTA Button Link</label>
                  <input
                    type="text"
                    value={settings.hero_cta_primary_link}
                    onChange={(e) => handleChange('hero_cta_primary_link', e.target.value)}
                    className="w-full p-2.5 rounded-lg border border-gray-300 text-xs font-mono focus:ring-1 focus:ring-emerald-600"
                  />
                </div>

                <div>
                  <label className="block text-gray-700 font-bold mb-1">Secondary CTA Button Text</label>
                  <input
                    type="text"
                    value={settings.hero_cta_secondary_text}
                    onChange={(e) => handleChange('hero_cta_secondary_text', e.target.value)}
                    className="w-full p-2.5 rounded-lg border border-gray-300 text-xs focus:ring-1 focus:ring-emerald-600"
                  />
                </div>

                <div>
                  <label className="block text-gray-700 font-bold mb-1">Secondary CTA Button Link</label>
                  <input
                    type="text"
                    value={settings.hero_cta_secondary_link}
                    onChange={(e) => handleChange('hero_cta_secondary_link', e.target.value)}
                    className="w-full p-2.5 rounded-lg border border-gray-300 text-xs font-mono focus:ring-1 focus:ring-emerald-600"
                  />
                </div>
              </div>

              <div className="pt-3 border-t border-gray-100 space-y-2">
                <p className="font-bold text-gray-800">Hero Trust Badges Strip (Clear text to hide an item):</p>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-gray-600 mb-1">Trust Badge 1</label>
                    <input
                      type="text"
                      placeholder="Role-Based Security"
                      value={settings.hero_trust_1 ?? ''}
                      onChange={(e) => handleChange('hero_trust_1', e.target.value)}
                      className="w-full p-2 rounded-lg border border-gray-300 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-gray-600 mb-1">Trust Badge 2</label>
                    <input
                      type="text"
                      placeholder="Government Registered"
                      value={settings.hero_trust_2 ?? ''}
                      onChange={(e) => handleChange('hero_trust_2', e.target.value)}
                      className="w-full p-2 rounded-lg border border-gray-300 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-gray-600 mb-1">Trust Badge 3</label>
                    <input
                      type="text"
                      placeholder="1,000+ Students"
                      value={settings.hero_trust_3 ?? ''}
                      onChange={(e) => handleChange('hero_trust_3', e.target.value)}
                      className="w-full p-2 rounded-lg border border-gray-300 text-xs"
                    />
                  </div>
                </div>
              </div>
            </Card>

            {/* Hero Right Showcase Card Editor */}
            <Card className="p-5 bg-white border-gray-200 space-y-4">
              <h3 className="text-sm font-bold text-gray-900 border-b border-gray-100 pb-2 flex items-center gap-2">
                <LayoutTemplate className="w-4 h-4 text-emerald-700" />
                Hero Right Visual Showcase Card
              </h3>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="md:col-span-2">
                  <label className="block text-gray-700 font-bold mb-1">Card Logo URL (Optional — uses Header Logo if blank)</label>
                  <div className="flex flex-wrap items-center gap-3">
                    <input
                      type="text"
                      placeholder="/logo/logo.png or leave empty to inherit Header Logo"
                      value={settings.hero_card_logo_url ?? ''}
                      onChange={(e) => handleChange('hero_card_logo_url', e.target.value)}
                      className="w-full sm:w-auto sm:flex-1 sm:min-w-[200px] min-w-0 p-2.5 rounded-lg border border-gray-300 text-base md:text-xs font-mono"
                    />
                    <label className="cursor-pointer inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 font-semibold text-xs">
                      <Upload className="w-3.5 h-3.5" />
                      <span>Upload Logo</span>
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(e) => handleLogoUpload(e, 'hero_card_logo_url')}
                      />
                    </label>
                  </div>
                </div>

                <div>
                  <label className="block text-gray-700 font-bold mb-1">Card Title (Uses Organization Name if blank)</label>
                  <input
                    type="text"
                    placeholder={settings.organization_name || 'Learn Study Center'}
                    value={settings.hero_card_title ?? ''}
                    onChange={(e) => handleChange('hero_card_title', e.target.value)}
                    className="w-full p-2.5 rounded-lg border border-gray-300 text-xs"
                  />
                </div>

                <div>
                  <label className="block text-gray-700 font-bold mb-1">Card Subtitle (Uses System Name if blank)</label>
                  <input
                    type="text"
                    placeholder={settings.system_name || 'LSC ExamHub'}
                    value={settings.hero_card_subtitle ?? ''}
                    onChange={(e) => handleChange('hero_card_subtitle', e.target.value)}
                    className="w-full p-2.5 rounded-lg border border-gray-300 text-xs"
                  />
                </div>

                <div className="md:col-span-2">
                  <label className="block text-gray-700 font-bold mb-1">Card Quote (Uses Site Motto if blank)</label>
                  <input
                    type="text"
                    placeholder={settings.site_motto || 'Your education is an investment in yourself and your future.'}
                    value={settings.hero_card_quote ?? ''}
                    onChange={(e) => handleChange('hero_card_quote', e.target.value)}
                    className="w-full p-2.5 rounded-lg border border-gray-300 text-xs"
                  />
                </div>

                <div className="p-3 bg-gray-50 rounded-xl border border-gray-200 space-y-2">
                  <p className="font-bold text-gray-800">Card Stat Box 1 (Left)</p>
                  <input
                    type="text"
                    placeholder="Small Label (e.g. Next Exam)"
                    value={settings.hero_card_box1_label ?? ''}
                    onChange={(e) => handleChange('hero_card_box1_label', e.target.value)}
                    className="w-full p-2 rounded-lg border border-gray-300 text-xs"
                  />
                  <input
                    type="text"
                    placeholder="Main Value (clear to hide box)"
                    value={settings.hero_card_box1_title ?? ''}
                    onChange={(e) => handleChange('hero_card_box1_title', e.target.value)}
                    className="w-full p-2 rounded-lg border border-gray-300 text-xs font-semibold"
                  />
                  <input
                    type="text"
                    placeholder="Sub Tag (e.g. Live Assessment)"
                    value={settings.hero_card_box1_tag ?? ''}
                    onChange={(e) => handleChange('hero_card_box1_tag', e.target.value)}
                    className="w-full p-2 rounded-lg border border-gray-300 text-xs"
                  />
                </div>

                <div className="p-3 bg-gray-50 rounded-xl border border-gray-200 space-y-2">
                  <p className="font-bold text-gray-800">Card Stat Box 2 (Right)</p>
                  <input
                    type="text"
                    placeholder="Small Label (e.g. Avg Accuracy)"
                    value={settings.hero_card_box2_label ?? ''}
                    onChange={(e) => handleChange('hero_card_box2_label', e.target.value)}
                    className="w-full p-2 rounded-lg border border-gray-300 text-xs"
                  />
                  <input
                    type="text"
                    placeholder="Main Value (clear to hide box)"
                    value={settings.hero_card_box2_title ?? ''}
                    onChange={(e) => handleChange('hero_card_box2_title', e.target.value)}
                    className="w-full p-2 rounded-lg border border-gray-300 text-xs font-semibold"
                  />
                  <input
                    type="text"
                    placeholder="Sub Tag (e.g. Verified Results)"
                    value={settings.hero_card_box2_tag ?? ''}
                    onChange={(e) => handleChange('hero_card_box2_tag', e.target.value)}
                    className="w-full p-2 rounded-lg border border-gray-300 text-xs"
                  />
                </div>
              </div>
            </Card>

            {/* Featured Programs & Features Section Content */}
            <Card className="p-5 bg-white border-gray-200 space-y-4">
              <h3 className="text-sm font-bold text-gray-900 border-b border-gray-100 pb-2 flex items-center gap-2">
                <Type className="w-4 h-4 text-emerald-700" />
                Featured Programs &amp; Features Grid Content
              </h3>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-gray-700 font-bold mb-1">Featured Programs Badge Text</label>
                  <input
                    type="text"
                    value={settings.home_courses_badge ?? ''}
                    onChange={(e) => handleChange('home_courses_badge', e.target.value)}
                    className="w-full p-2.5 rounded-lg border border-gray-300 text-xs"
                  />
                </div>

                <div>
                  <label className="block text-gray-700 font-bold mb-1">Featured Programs Button Text</label>
                  <input
                    type="text"
                    value={settings.home_courses_btn_text ?? ''}
                    onChange={(e) => handleChange('home_courses_btn_text', e.target.value)}
                    className="w-full p-2.5 rounded-lg border border-gray-300 text-xs"
                  />
                </div>

                <div className="md:col-span-2">
                  <label className="block text-gray-700 font-bold mb-1">Features Section Pill Badge Text</label>
                  <input
                    type="text"
                    value={settings.features_badge ?? ''}
                    onChange={(e) => handleChange('features_badge', e.target.value)}
                    className="w-full p-2.5 rounded-lg border border-gray-300 text-xs"
                  />
                </div>

                <div>
                  <label className="block text-gray-700 font-bold mb-1">Features Section Title</label>
                  <input
                    type="text"
                    value={settings.features_title}
                    onChange={(e) => handleChange('features_title', e.target.value)}
                    className="w-full p-2.5 rounded-lg border border-gray-300 text-xs focus:ring-1 focus:ring-emerald-600"
                  />
                </div>

                <div>
                  <label className="block text-gray-700 font-bold mb-1">Features Section Subtitle</label>
                  <input
                    type="text"
                    value={settings.features_subtitle}
                    onChange={(e) => handleChange('features_subtitle', e.target.value)}
                    className="w-full p-2.5 rounded-lg border border-gray-300 text-xs focus:ring-1 focus:ring-emerald-600"
                  />
                </div>
              </div>

              <div className="pt-3 border-t border-gray-100 space-y-2">
                <p className="font-bold text-gray-800">6 Feature Cards (Clear Title to hide any card):</p>
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                  {[1, 2, 3, 4, 5, 6].map((num) => (
                    <div key={num} className="p-3 bg-gray-50 rounded-xl border border-gray-200 space-y-2">
                      <label className="block font-bold text-gray-700">Feature Card {num}</label>
                      <input
                        type="text"
                        placeholder={`Feature ${num} Title`}
                        value={settings[`feature${num}_title`] ?? ''}
                        onChange={(e) => handleChange(`feature${num}_title`, e.target.value)}
                        className="w-full p-2 rounded-lg border border-gray-300 text-xs font-semibold"
                      />
                      <textarea
                        rows={2}
                        placeholder={`Feature ${num} Description`}
                        value={settings[`feature${num}_desc`] ?? ''}
                        onChange={(e) => handleChange(`feature${num}_desc`, e.target.value)}
                        className="w-full p-2 rounded-lg border border-gray-300 text-xs"
                      />
                    </div>
                  ))}
                </div>
              </div>
            </Card>

            {/* Bottom Call-to-Action (CTA) Banner & Button Styling */}
            <Card className="p-5 bg-white border-gray-200 space-y-5">
              <div className="border-b border-gray-100 pb-3">
                <h3 className="text-sm font-bold text-gray-900 flex items-center gap-2">
                  <LayoutTemplate className="w-4 h-4 text-emerald-700" />
                  Bottom Call-to-Action (CTA) Banner &amp; Button Customizer
                </h3>
                <p className="text-[11px] text-gray-500 mt-0.5">
                  Complete superuser control over banner background, headline typography, subtitle colors, and all button styling (colors, borders, width, and radius).
                </p>
              </div>

              {/* Live Interactive CTA Banner Preview */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-gray-700 uppercase tracking-wider flex items-center gap-1.5">
                    <Eye className="w-3.5 h-3.5 text-emerald-600" />
                    Live CTA Banner Preview
                  </span>
                  <span className="text-[11px] text-gray-400">
                    Matches your live website home page banner
                  </span>
                </div>

                <div
                  className="p-8 sm:p-10 rounded-2xl text-center space-y-4 shadow-sm border transition-all"
                  style={{
                    backgroundColor: settings.color_cta_banner_bg || '#047857',
                    borderColor: 'rgba(0,0,0,0.1)',
                  }}
                >
                  <h3
                    className="text-xl sm:text-2xl font-extrabold tracking-tight transition-colors"
                    style={{ color: settings.color_cta_banner_title || '#ffffff' }}
                  >
                    {settings.cta_banner_title || 'Ready to Begin Your Educational Journey?'}
                  </h3>
                  <p
                    className="text-xs sm:text-sm max-w-xl mx-auto leading-relaxed transition-colors"
                    style={{ color: settings.color_cta_banner_subtitle || '#f0fdf4' }}
                  >
                    {settings.cta_banner_subtitle || 'Join Learn Study Center today. Register online to receive your official Student ID and get access to expert course notes and exams.'}
                  </p>
                  <div className="flex flex-wrap items-center justify-center gap-3 pt-3">
                    <button
                      type="button"
                      className="px-6 py-2.5 text-xs sm:text-sm font-bold transition-all shadow-sm cursor-default"
                      style={{
                        backgroundColor: settings.color_cta_btn_primary_bg || '#ffffff',
                        color: settings.color_cta_btn_primary_text || '#047857',
                        border: `${settings.cta_btn_primary_border_width || '1px'} solid ${settings.color_cta_btn_primary_border || '#ffffff'}`,
                        borderRadius: settings.cta_btn_border_radius || settings.btn_border_radius || '8px',
                      }}
                    >
                      {settings.cta_banner_btn_text || 'Get Started Today'}
                    </button>
                    <button
                      type="button"
                      className="px-6 py-2.5 text-xs sm:text-sm font-bold transition-all cursor-default"
                      style={{
                        backgroundColor: settings.color_cta_btn_secondary_bg || 'transparent',
                        color: settings.color_cta_btn_secondary_text || '#ffffff',
                        border: `${settings.cta_btn_secondary_border_width || '2px'} solid ${settings.color_cta_btn_secondary_border || '#ffffff'}`,
                        borderRadius: settings.cta_btn_border_radius || settings.btn_border_radius || '8px',
                      }}
                    >
                      {settings.cta_banner_btn_secondary_text || 'Browse Courses'}
                    </button>
                  </div>
                </div>
              </div>

              {/* Banner Background & Text Colors */}
              <div className="p-4 bg-gray-50 rounded-xl border border-gray-200/80 space-y-4">
                <h4 className="font-bold text-gray-900 text-xs flex items-center gap-1.5 pb-1 border-b border-gray-200">
                  <Palette className="w-3.5 h-3.5 text-emerald-700" />
                  Banner Background & Headline Typography
                </h4>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div>
                    <label className="block text-gray-700 font-bold mb-1">Banner Background Color</label>
                    <div className="flex items-center gap-2">
                      <input
                        type="color"
                        value={settings.color_cta_banner_bg || '#047857'}
                        onChange={(e) => handleChange('color_cta_banner_bg', e.target.value)}
                        className="w-9 h-9 rounded border border-gray-300 cursor-pointer p-0.5"
                      />
                      <input
                        type="text"
                        value={settings.color_cta_banner_bg || '#047857'}
                        onChange={(e) => handleChange('color_cta_banner_bg', e.target.value)}
                        className="flex-1 min-w-0 p-2 rounded-lg border border-gray-300 font-mono text-xs"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-gray-700 font-bold mb-1">Headline Text Color</label>
                    <div className="flex items-center gap-2">
                      <input
                        type="color"
                        value={settings.color_cta_banner_title || '#ffffff'}
                        onChange={(e) => handleChange('color_cta_banner_title', e.target.value)}
                        className="w-9 h-9 rounded border border-gray-300 cursor-pointer p-0.5"
                      />
                      <input
                        type="text"
                        value={settings.color_cta_banner_title || '#ffffff'}
                        onChange={(e) => handleChange('color_cta_banner_title', e.target.value)}
                        className="flex-1 min-w-0 p-2 rounded-lg border border-gray-300 font-mono text-xs"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-gray-700 font-bold mb-1">Subtitle Text Color</label>
                    <div className="flex items-center gap-2">
                      <input
                        type="color"
                        value={settings.color_cta_banner_subtitle || '#f0fdf4'}
                        onChange={(e) => handleChange('color_cta_banner_subtitle', e.target.value)}
                        className="w-9 h-9 rounded border border-gray-300 cursor-pointer p-0.5"
                      />
                      <input
                        type="text"
                        value={settings.color_cta_banner_subtitle || '#f0fdf4'}
                        onChange={(e) => handleChange('color_cta_banner_subtitle', e.target.value)}
                        className="flex-1 min-w-0 p-2 rounded-lg border border-gray-300 font-mono text-xs"
                      />
                    </div>
                  </div>

                  <div className="md:col-span-3">
                    <label className="block text-gray-700 font-bold mb-1">Banner Headline Text</label>
                    <input
                      type="text"
                      value={settings.cta_banner_title}
                      onChange={(e) => handleChange('cta_banner_title', e.target.value)}
                      className="w-full p-2.5 rounded-lg border border-gray-300 text-xs font-bold focus:ring-1 focus:ring-emerald-600"
                    />
                  </div>

                  <div className="md:col-span-3">
                    <label className="block text-gray-700 font-bold mb-1">Banner Subtitle Paragraph</label>
                    <textarea
                      rows={2}
                      value={settings.cta_banner_subtitle}
                      onChange={(e) => handleChange('cta_banner_subtitle', e.target.value)}
                      className="w-full p-2.5 rounded-lg border border-gray-300 text-xs focus:ring-1 focus:ring-emerald-600"
                    />
                  </div>
                </div>
              </div>

              {/* Button Corner Radius Quick-Selector for CTA */}
              <div className="p-4 bg-gray-50 rounded-xl border border-gray-200/80 space-y-2">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <label className="block font-bold text-gray-800 text-xs">CTA Buttons Corner Radius</label>
                    <p className="text-[11px] text-gray-500">Overrides corner curvature for both CTA banner buttons.</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      value={settings.cta_btn_border_radius || settings.btn_border_radius || '8px'}
                      onChange={(e) => handleChange('cta_btn_border_radius', e.target.value)}
                      className="w-24 p-1.5 rounded-lg border border-gray-300 font-mono text-xs text-center font-bold"
                    />
                  </div>
                </div>
                <div className="flex flex-wrap gap-2 pt-1">
                  {[
                    { label: 'Square (0px)', val: '0px' },
                    { label: 'Subtle (4px)', val: '4px' },
                    { label: 'Standard (8px)', val: '8px' },
                    { label: 'Smooth (12px)', val: '12px' },
                    { label: 'Pill (9999px)', val: '9999px' },
                  ].map((preset) => (
                    <button
                      key={preset.val}
                      type="button"
                      onClick={() => handleChange('cta_btn_border_radius', preset.val)}
                      className={`px-3 py-1 rounded-lg text-xs font-semibold border transition-all cursor-pointer ${
                        (settings.cta_btn_border_radius || settings.btn_border_radius || '8px') === preset.val
                          ? 'bg-emerald-700 text-white border-emerald-700 shadow-xs'
                          : 'bg-white text-gray-700 border-gray-200 hover:bg-gray-100'
                      }`}
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Two Column Grid: Primary CTA Button vs Secondary CTA Button */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                {/* Primary Button ("Get Started Today") */}
                <div className="p-4 rounded-xl border border-emerald-200 bg-emerald-50/25 space-y-3.5">
                  <div className="flex items-center gap-2 pb-2 border-b border-emerald-100">
                    <span className="w-2.5 h-2.5 rounded-full bg-emerald-600"></span>
                    <h4 className="font-bold text-gray-900 text-xs">Primary CTA Button (&quot;Get Started Today&quot;)</h4>
                  </div>

                  <div>
                    <label className="block text-gray-700 font-bold mb-1">Button Text</label>
                    <input
                      type="text"
                      value={settings.cta_banner_btn_text}
                      onChange={(e) => handleChange('cta_banner_btn_text', e.target.value)}
                      className="w-full p-2 rounded-lg border border-gray-300 text-xs font-bold"
                    />
                  </div>

                  <div>
                    <label className="block text-gray-700 font-bold mb-1">Background Color</label>
                    <div className="flex items-center gap-2">
                      <input
                        type="color"
                        value={settings.color_cta_btn_primary_bg || '#ffffff'}
                        onChange={(e) => handleChange('color_cta_btn_primary_bg', e.target.value)}
                        className="w-9 h-9 rounded border border-gray-300 cursor-pointer p-0.5"
                      />
                      <input
                        type="text"
                        value={settings.color_cta_btn_primary_bg || '#ffffff'}
                        onChange={(e) => handleChange('color_cta_btn_primary_bg', e.target.value)}
                        className="flex-1 min-w-0 p-2 rounded-lg border border-gray-300 font-mono text-xs"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-gray-700 font-bold mb-1">Text Color</label>
                    <div className="flex items-center gap-2">
                      <input
                        type="color"
                        value={settings.color_cta_btn_primary_text || '#047857'}
                        onChange={(e) => handleChange('color_cta_btn_primary_text', e.target.value)}
                        className="w-9 h-9 rounded border border-gray-300 cursor-pointer p-0.5"
                      />
                      <input
                        type="text"
                        value={settings.color_cta_btn_primary_text || '#047857'}
                        onChange={(e) => handleChange('color_cta_btn_primary_text', e.target.value)}
                        className="flex-1 min-w-0 p-2 rounded-lg border border-gray-300 font-mono text-xs"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-gray-700 font-bold mb-1">Border Color</label>
                    <div className="flex items-center gap-2">
                      <input
                        type="color"
                        value={settings.color_cta_btn_primary_border || '#ffffff'}
                        onChange={(e) => handleChange('color_cta_btn_primary_border', e.target.value)}
                        className="w-9 h-9 rounded border border-gray-300 cursor-pointer p-0.5"
                      />
                      <input
                        type="text"
                        value={settings.color_cta_btn_primary_border || '#ffffff'}
                        onChange={(e) => handleChange('color_cta_btn_primary_border', e.target.value)}
                        className="flex-1 min-w-0 p-2 rounded-lg border border-gray-300 font-mono text-xs"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-gray-700 font-bold mb-1">Border Width</label>
                    <select
                      value={settings.cta_btn_primary_border_width || '1px'}
                      onChange={(e) => handleChange('cta_btn_primary_border_width', e.target.value)}
                      className="w-full p-2 rounded-lg border border-gray-300 text-xs bg-white font-medium"
                    >
                      <option value="0px">None (0px)</option>
                      <option value="1px">Thin (1px)</option>
                      <option value="2px">Medium (2px)</option>
                      <option value="3px">Thick (3px)</option>
                      <option value="4px">Extra Thick (4px)</option>
                    </select>
                  </div>
                </div>

                {/* Secondary Button ("Browse Courses") */}
                <div className="p-4 rounded-xl border border-gray-200 bg-gray-50/50 space-y-3.5">
                  <div className="flex items-center gap-2 pb-2 border-b border-gray-200">
                    <span className="w-2.5 h-2.5 rounded-full bg-gray-500"></span>
                    <h4 className="font-bold text-gray-900 text-xs">Secondary CTA Button (&quot;Browse Courses&quot;)</h4>
                  </div>

                  <div>
                    <label className="block text-gray-700 font-bold mb-1">Button Text</label>
                    <input
                      type="text"
                      value={settings.cta_banner_btn_secondary_text || 'Browse Courses'}
                      onChange={(e) => handleChange('cta_banner_btn_secondary_text', e.target.value)}
                      className="w-full p-2 rounded-lg border border-gray-300 text-xs font-bold"
                    />
                  </div>

                  <div>
                    <label className="block text-gray-700 font-bold mb-1">Button Destination Link</label>
                    <input
                      type="text"
                      value={settings.cta_banner_btn_secondary_link || '/courses'}
                      onChange={(e) => handleChange('cta_banner_btn_secondary_link', e.target.value)}
                      className="w-full p-2 rounded-lg border border-gray-300 text-xs font-mono"
                    />
                  </div>

                  <div>
                    <label className="block text-gray-700 font-bold mb-1">Background Color</label>
                    <div className="flex items-center gap-2">
                      <input
                        type="color"
                        value={settings.color_cta_btn_secondary_bg === 'transparent' ? '#000000' : (settings.color_cta_btn_secondary_bg || '#000000')}
                        onChange={(e) => handleChange('color_cta_btn_secondary_bg', e.target.value)}
                        className="w-9 h-9 rounded border border-gray-300 cursor-pointer p-0.5"
                      />
                      <input
                        type="text"
                        value={settings.color_cta_btn_secondary_bg || 'transparent'}
                        onChange={(e) => handleChange('color_cta_btn_secondary_bg', e.target.value)}
                        className="flex-1 min-w-0 p-2 rounded-lg border border-gray-300 font-mono text-xs"
                      />
                      <button
                        type="button"
                        onClick={() => handleChange('color_cta_btn_secondary_bg', 'transparent')}
                        className="px-2 py-1.5 text-[11px] bg-gray-200 hover:bg-gray-300 rounded border border-gray-300"
                        title="Set to Transparent"
                      >
                        Clear
                      </button>
                    </div>
                  </div>

                  <div>
                    <label className="block text-gray-700 font-bold mb-1">Text Color</label>
                    <div className="flex items-center gap-2">
                      <input
                        type="color"
                        value={settings.color_cta_btn_secondary_text || '#ffffff'}
                        onChange={(e) => handleChange('color_cta_btn_secondary_text', e.target.value)}
                        className="w-9 h-9 rounded border border-gray-300 cursor-pointer p-0.5"
                      />
                      <input
                        type="text"
                        value={settings.color_cta_btn_secondary_text || '#ffffff'}
                        onChange={(e) => handleChange('color_cta_btn_secondary_text', e.target.value)}
                        className="flex-1 min-w-0 p-2 rounded-lg border border-gray-300 font-mono text-xs"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-gray-700 font-bold mb-1">Border Color</label>
                    <div className="flex items-center gap-2">
                      <input
                        type="color"
                        value={settings.color_cta_btn_secondary_border || '#ffffff'}
                        onChange={(e) => handleChange('color_cta_btn_secondary_border', e.target.value)}
                        className="w-9 h-9 rounded border border-gray-300 cursor-pointer p-0.5"
                      />
                      <input
                        type="text"
                        value={settings.color_cta_btn_secondary_border || '#ffffff'}
                        onChange={(e) => handleChange('color_cta_btn_secondary_border', e.target.value)}
                        className="flex-1 min-w-0 p-2 rounded-lg border border-gray-300 font-mono text-xs"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-gray-700 font-bold mb-1">Border Width</label>
                    <select
                      value={settings.cta_btn_secondary_border_width || '2px'}
                      onChange={(e) => handleChange('cta_btn_secondary_border_width', e.target.value)}
                      className="w-full p-2 rounded-lg border border-gray-300 text-xs bg-white font-medium"
                    >
                      <option value="0px">None (0px)</option>
                      <option value="1px">Thin (1px)</option>
                      <option value="2px">Medium (2px)</option>
                      <option value="3px">Thick (3px)</option>
                      <option value="4px">Extra Thick (4px)</option>
                    </select>
                  </div>
                </div>
              </div>
            </Card>
          </div>
        )}

        {/* ============================================================ */}
        {/* TAB 3: COURSES PAGE CMS & TOGGLES */}
        {/* ============================================================ */}
        {activeTab === 'courses' && (
          <div className="space-y-6 text-xs">
            <Card className="p-5 bg-white border-gray-200 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-gray-100 pb-3">
                <div>
                  <h3 className="text-sm font-bold text-gray-900 flex items-center gap-2">
                    <BookOpen className="w-4 h-4 text-emerald-700" />
                    Courses Catalog Page CMS
                  </h3>
                  <p className="text-[11px] text-gray-500 mt-0.5">
                    Customize titles and header presentation for the public courses catalog.
                  </p>
                </div>
                <Link href="/admin/courses">
                  <Button size="sm" variant="outline" className="flex items-center gap-1.5 text-xs">
                    <BookOpen className="w-3.5 h-3.5 text-emerald-600" />
                    Manage &amp; Add Courses (CRUD)
                  </Button>
                </Link>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <ToggleSwitch
                  label="Show Courses Page Header Banner"
                  description="Top title and subtitle on the /courses catalog page."
                  checked={isChecked('show_courses_header')}
                  onChange={(val) => handleToggle('show_courses_header', val)}
                />
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
                <div>
                  <label className="block text-gray-700 font-bold mb-1">Courses Page Title</label>
                  <input
                    type="text"
                    value={settings.courses_section_title}
                    onChange={(e) => handleChange('courses_section_title', e.target.value)}
                    className="w-full p-2.5 rounded-lg border border-gray-300 text-xs focus:ring-1 focus:ring-emerald-600"
                  />
                </div>

                <div>
                  <label className="block text-gray-700 font-bold mb-1">Courses Page Subtitle</label>
                  <input
                    type="text"
                    value={settings.courses_section_subtitle}
                    onChange={(e) => handleChange('courses_section_subtitle', e.target.value)}
                    className="w-full p-2.5 rounded-lg border border-gray-300 text-xs focus:ring-1 focus:ring-emerald-600"
                  />
                </div>
              </div>
            </Card>

            {/* Instant Live Courses Page Preview */}
            <Card className="p-4 bg-white border-emerald-200 shadow-sm space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <BookOpen className="w-4 h-4 text-emerald-700" />
                  <h3 className="font-bold text-gray-900">Instant Live Courses Header Preview</h3>
                </div>
                <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                  Updates as you type
                </span>
              </div>
              <div className="rounded-xl border border-gray-200 p-4 space-y-3" style={{ backgroundColor: settings.color_bg_canvas || '#f9fafb' }}>
                {isChecked('show_courses_header') ? (
                  <div className="text-center space-y-1">
                    <h4 className="text-sm font-extrabold" style={{ color: settings.color_text_heading || '#0f172a' }}>
                      {settings.courses_section_title || 'Our Academic Courses'}
                    </h4>
                    <p className="text-[11px] max-w-lg mx-auto" style={{ color: settings.color_text_body || '#475569' }}>
                      {settings.courses_section_subtitle || 'Explore structured academic programs tailored for your success.'}
                    </p>
                  </div>
                ) : (
                  <div className="p-2.5 rounded-lg bg-gray-100 text-center text-[11px] text-gray-500">
                    Courses Page Header Section Hidden
                  </div>
                )}
                {liveCourses.length > 0 ? (
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-1">
                    {liveCourses.slice(0, 6).map((course) => (
                      <div key={course.id} className="p-2.5 rounded-lg bg-white border border-gray-200 text-center space-y-1">
                        <p className="text-[11px] font-bold text-gray-900 truncate">{course.name}</p>
                        <PriceDisplay
                          item={course}
                          size="xs"
                          align="center"
                          priceClassName="text-emerald-700"
                          suffix={course.duration ? `• ${course.duration}` : ''}
                        />
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="p-3 rounded-lg bg-white border border-dashed border-gray-300 text-center text-[11px] text-gray-500">
                    No courses added yet. Add courses in <strong>Manage &amp; Add Courses</strong> to display course cards here.
                  </div>
                )}
              </div>
            </Card>
          </div>
        )}

        {/* ============================================================ */}
        {/* TAB 4: SUBSCRIPTION PLANS CMS & TOGGLES */}
        {/* ============================================================ */}
        {activeTab === 'pricing' && (
          <div className="space-y-6 text-xs">
            {/* Quick Action: Database Subscription Plans CRUD */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-4 rounded-xl border border-emerald-200 bg-emerald-50/50">
              <div className="flex flex-wrap items-center gap-3">
                <div className="w-10 h-10 rounded-lg bg-emerald-700 text-white flex items-center justify-center flex-shrink-0 shadow-xs">
                  <CreditCard className="w-5 h-5" />
                </div>
                <div>
                  <h4 className="font-bold text-gray-900 text-sm">Need to Add or Manage Subscription Plans?</h4>
                  <p className="text-xs text-gray-600 mt-0.5">
                    Create new membership tiers, edit fees, duration, exam quotas, and LMS note access integrated live across the platform.
                  </p>
                </div>
              </div>
              <Link href="/admin/plans">
                <Button size="sm" className="whitespace-nowrap flex items-center gap-1.5 shadow-xs">
                  <ExternalLink className="w-3.5 h-3.5" />
                  Open Subscription Plans Manager
                </Button>
              </Link>
            </div>

            {/* Toggles */}
            <Card className="p-5 bg-white border-gray-200 space-y-4">
              <div>
                <h3 className="text-sm font-bold text-gray-900 flex items-center gap-2">
                  <ToggleLeft className="w-4 h-4 text-emerald-700" />
                  Subscription Plans Section Show/Hide Toggles
                </h3>
                <p className="text-[11px] text-gray-500 mt-0.5">
                  Click any toggle switch to instantly show or hide that section on the /pricing page.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <ToggleSwitch
                  label="Header Banner"
                  description="Page title and subtitle on /pricing."
                  checked={isChecked('show_pricing_header')}
                  onChange={(val) => handleToggle('show_pricing_header', val)}
                />
                <ToggleSwitch
                  label="Subscription Cards Grid"
                  description="Tiers 1, 2, and 3 comparison cards."
                  checked={isChecked('show_pricing_cards')}
                  onChange={(val) => handleToggle('show_pricing_cards', val)}
                />
                <ToggleSwitch
                  label="Manual Payment Guide Card"
                  description="Step-by-step instructions for offline UPI payments."
                  checked={isChecked('show_pricing_upi_card')}
                  onChange={(val) => handleToggle('show_pricing_upi_card', val)}
                />
              </div>
            </Card>

            {/* Header Content */}
            <Card className="p-5 bg-white border-gray-200 space-y-4">
              <h3 className="text-sm font-bold text-gray-900 border-b border-gray-100 pb-2 flex items-center gap-2">
                <Type className="w-4 h-4 text-emerald-700" />
                Pricing Header Content
              </h3>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div>
                  <label className="block text-gray-700 font-bold mb-1">Badge Text</label>
                  <input
                    type="text"
                    value={settings.pricing_badge}
                    onChange={(e) => handleChange('pricing_badge', e.target.value)}
                    className="w-full p-2.5 rounded-lg border border-gray-300 text-xs focus:ring-1 focus:ring-emerald-600"
                  />
                </div>
                <div className="md:col-span-2">
                  <label className="block text-gray-700 font-bold mb-1">Main Heading</label>
                  <input
                    type="text"
                    value={settings.pricing_title}
                    onChange={(e) => handleChange('pricing_title', e.target.value)}
                    className="w-full p-2.5 rounded-lg border border-gray-300 text-xs focus:ring-1 focus:ring-emerald-600"
                  />
                </div>
                <div className="md:col-span-3">
                  <label className="block text-gray-700 font-bold mb-1">Subtitle</label>
                  <input
                    type="text"
                    value={settings.pricing_subtitle}
                    onChange={(e) => handleChange('pricing_subtitle', e.target.value)}
                    className="w-full p-2.5 rounded-lg border border-gray-300 text-xs focus:ring-1 focus:ring-emerald-600"
                  />
                </div>
              </div>
            </Card>

            {/* Live Subscription Plans Summary (Database-Driven Only) */}
            <Card className="p-5 bg-white border-gray-200 space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-gray-100 pb-2">
                <div>
                  <h4 className="text-xs font-bold text-gray-900 uppercase tracking-wider">
                    Published Subscription Plans ({livePlans.length})
                  </h4>
                  <p className="text-[11px] text-gray-500 mt-0.5">
                    Subscription pricing cards only appear on the website when plans are added in the Subscription Plans Manager.
                  </p>
                </div>
                <Link href="/admin/plans" className="text-emerald-700 hover:underline font-semibold text-xs">
                  {livePlans.length > 0 ? 'Edit Plans →' : 'Add Subscription Plan →'}
                </Link>
              </div>
              {livePlans.length > 0 ? (
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  {livePlans.map((plan) => (
                    <div key={plan.id} className="p-4 rounded-xl border border-gray-200 bg-gray-50/60 space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <p className="font-bold text-gray-900 text-xs truncate">{plan.name}</p>
                        {plan.badge && (
                          <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-bold">
                            {plan.badge}
                          </span>
                        )}
                      </div>
                      <PriceDisplay
                        item={plan}
                        suffix={`/ ${plan.durationDays ? `${plan.durationDays} Days` : 'Term'}`}
                        size="md"
                        priceClassName="text-emerald-700"
                      />
                      <p className="text-[11px] text-gray-600 line-clamp-2">
                        {plan.description || 'Structured academic subscription plan.'}
                      </p>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="p-4 rounded-xl border border-dashed border-gray-300 bg-gray-50 text-center text-xs text-gray-500">
                  No subscription plans have been added yet. Pricing cards will not be shown until you add a subscription plan.
                </div>
              )}
            </Card>

            {/* Instant Live Pricing Preview */}
            <Card className="p-4 bg-white border-emerald-200 shadow-sm space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <CreditCard className="w-4 h-4 text-emerald-700" />
                  <h3 className="font-bold text-gray-900">Instant Live Pricing Page Preview</h3>
                </div>
                <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                  Synced with Added Plans
                </span>
              </div>
              <div className="rounded-xl border border-gray-200 p-4 space-y-3" style={{ backgroundColor: settings.color_bg_canvas || '#f9fafb' }}>
                {isChecked('show_pricing_header') ? (
                  <div className="text-center space-y-1">
                    {settings.pricing_badge && (
                      <span className="inline-block px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-bold">
                        {settings.pricing_badge}
                      </span>
                    )}
                    <h4 className="text-sm font-extrabold" style={{ color: settings.color_text_heading || '#0f172a' }}>
                      {settings.pricing_title || 'Simple, Transparent Pricing'}
                    </h4>
                    <p className="text-[11px] max-w-lg mx-auto" style={{ color: settings.color_text_body || '#475569' }}>
                      {settings.pricing_subtitle || 'Choose a subscription plan that fits your preparation goals.'}
                    </p>
                  </div>
                ) : (
                  <div className="p-2 rounded-lg bg-gray-100 text-center text-[11px] text-gray-500">Pricing Header Hidden</div>
                )}

                {isChecked('show_pricing_cards') ? (
                  livePlans.length > 0 ? (
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                      {livePlans.map((plan) => (
                        <div
                          key={plan.id}
                          className={`p-3 rounded-lg border bg-white ${
                            plan.badge ? 'border-emerald-500 ring-1 ring-emerald-500/20' : 'border-gray-200'
                          }`}
                        >
                          <p className="font-bold text-gray-900 text-xs">{plan.name}</p>
                          <div className="mt-1">
                            <PriceDisplay
                              item={plan}
                              suffix={`/ ${plan.durationDays ? `${plan.durationDays} Days` : 'Term'}`}
                              size="sm"
                              priceClassName="text-emerald-700"
                            />
                          </div>
                          <p className="text-[10px] text-gray-600 mt-1 line-clamp-2">
                            {plan.description || 'Structured academic subscription plan.'}
                          </p>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="p-4 rounded-lg bg-white border border-dashed border-gray-300 text-center text-[11px] text-gray-500">
                      No subscription plans added yet — subscription pricing cards are hidden until you add plans.
                    </div>
                  )
                ) : (
                  <div className="p-2 rounded-lg bg-gray-100 text-center text-[11px] text-gray-500">Pricing Cards Hidden</div>
                )}

                {isChecked('show_pricing_upi_card') && (
                  <div className="p-2.5 rounded-lg bg-emerald-50 border border-emerald-200 flex items-center justify-between text-[11px] text-emerald-900">
                    <span className="font-bold">UPI Payment Card Visible</span>
                    <span className="font-mono">{settings.upi_id || 'Not configured'}</span>
                  </div>
                )}
              </div>
            </Card>
          </div>
        )}

        {/* ============================================================ */}
        {/* TAB 5: ABOUT US PAGE CMS & TOGGLES */}
        {/* ============================================================ */}
        {activeTab === 'about' && (
          <div className="space-y-6 text-xs">
            {/* Toggles */}
            <Card className="p-5 bg-white border-gray-200 space-y-4">
              <div>
                <h3 className="text-sm font-bold text-gray-900 flex items-center gap-2">
                  <ToggleLeft className="w-4 h-4 text-emerald-700" />
                  About Us Section Show/Hide Toggles
                </h3>
                <p className="text-[11px] text-gray-500 mt-0.5">
                  Click any toggle switch to instantly show or hide that section on the /about page.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <ToggleSwitch
                  label="Header Banner"
                  description="Top title & mission badge."
                  checked={isChecked('show_about_header')}
                  onChange={(val) => handleToggle('show_about_header', val)}
                />
                <ToggleSwitch
                  label="Philosophy & Story"
                  description="Emblem, institutional quote, and story narrative."
                  checked={isChecked('show_about_philosophy')}
                  onChange={(val) => handleToggle('show_about_philosophy', val)}
                />
                <ToggleSwitch
                  label="Statistics Counters"
                  description="3 key metrics numbers & labels."
                  checked={isChecked('show_about_stats')}
                  onChange={(val) => handleToggle('show_about_stats', val)}
                />
                <ToggleSwitch
                  label="Academic Core Values"
                  description="3 pillars of institutional integrity."
                  checked={isChecked('show_about_values')}
                  onChange={(val) => handleToggle('show_about_values', val)}
                />
              </div>
            </Card>

            {/* Header & Story Content */}
            <Card className="p-5 bg-white border-gray-200 space-y-4">
              <h3 className="text-sm font-bold text-gray-900 border-b border-gray-100 pb-2 flex items-center gap-2">
                <Type className="w-4 h-4 text-emerald-700" />
                About Us Narrative & Story
              </h3>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-gray-700 font-bold mb-1">Badge Text</label>
                  <input
                    type="text"
                    value={settings.about_badge}
                    onChange={(e) => handleChange('about_badge', e.target.value)}
                    className="w-full p-2.5 rounded-lg border border-gray-300 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-gray-700 font-bold mb-1">Page Headline</label>
                  <input
                    type="text"
                    value={settings.about_title}
                    onChange={(e) => handleChange('about_title', e.target.value)}
                    className="w-full p-2.5 rounded-lg border border-gray-300 text-xs"
                  />
                </div>
                <div className="md:col-span-2">
                  <label className="block text-gray-700 font-bold mb-1">Subtitle</label>
                  <input
                    type="text"
                    value={settings.about_subtitle}
                    onChange={(e) => handleChange('about_subtitle', e.target.value)}
                    className="w-full p-2.5 rounded-lg border border-gray-300 text-xs"
                  />
                </div>
                <div className="md:col-span-2">
                  <label className="block text-gray-700 font-bold mb-1">Story Section Title</label>
                  <input
                    type="text"
                    value={settings.about_story_title}
                    onChange={(e) => handleChange('about_story_title', e.target.value)}
                    className="w-full p-2.5 rounded-lg border border-gray-300 text-xs"
                  />
                </div>
                <div className="md:col-span-2">
                  <label className="block text-gray-700 font-bold mb-1">Featured Quote</label>
                  <input
                    type="text"
                    value={settings.about_quote}
                    onChange={(e) => handleChange('about_quote', e.target.value)}
                    className="w-full p-2.5 rounded-lg border border-gray-300 text-xs"
                  />
                </div>
                <div className="md:col-span-2">
                  <label className="block text-gray-700 font-bold mb-1">Story Body Paragraph</label>
                  <textarea
                    rows={3}
                    value={settings.about_story}
                    onChange={(e) => handleChange('about_story', e.target.value)}
                    className="w-full p-2.5 rounded-lg border border-gray-300 text-xs"
                  />
                </div>
              </div>
            </Card>

            {/* 3 Metric Counters */}
            <Card className="p-5 bg-white border-gray-200 space-y-4">
              <h3 className="text-sm font-bold text-gray-900 border-b border-gray-100 pb-2 flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-700" />
                Statistics Counters
              </h3>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="p-3 bg-gray-50 rounded-xl space-y-2 border border-gray-200">
                  <label className="block font-bold text-gray-700">Counter 1</label>
                  <input
                    type="text"
                    placeholder="Value (e.g. 100%)"
                    value={settings.about_stat1_val}
                    onChange={(e) => handleChange('about_stat1_val', e.target.value)}
                    className="w-full p-2 rounded-lg border border-gray-300 text-xs font-bold"
                  />
                  <input
                    type="text"
                    placeholder="Label"
                    value={settings.about_stat1_lbl}
                    onChange={(e) => handleChange('about_stat1_lbl', e.target.value)}
                    className="w-full p-2 rounded-lg border border-gray-300 text-xs"
                  />
                </div>

                <div className="p-3 bg-gray-50 rounded-xl space-y-2 border border-gray-200">
                  <label className="block font-bold text-gray-700">Counter 2</label>
                  <input
                    type="text"
                    placeholder="Value (e.g. 50K+)"
                    value={settings.about_stat2_val}
                    onChange={(e) => handleChange('about_stat2_val', e.target.value)}
                    className="w-full p-2 rounded-lg border border-gray-300 text-xs font-bold"
                  />
                  <input
                    type="text"
                    placeholder="Label"
                    value={settings.about_stat2_lbl}
                    onChange={(e) => handleChange('about_stat2_lbl', e.target.value)}
                    className="w-full p-2 rounded-lg border border-gray-300 text-xs"
                  />
                </div>

                <div className="p-3 bg-gray-50 rounded-xl space-y-2 border border-gray-200">
                  <label className="block font-bold text-gray-700">Counter 3</label>
                  <input
                    type="text"
                    placeholder="Value (e.g. 99.8%)"
                    value={settings.about_stat3_val}
                    onChange={(e) => handleChange('about_stat3_val', e.target.value)}
                    className="w-full p-2 rounded-lg border border-gray-300 text-xs font-bold"
                  />
                  <input
                    type="text"
                    placeholder="Label"
                    value={settings.about_stat3_lbl}
                    onChange={(e) => handleChange('about_stat3_lbl', e.target.value)}
                    className="w-full p-2 rounded-lg border border-gray-300 text-xs"
                  />
                </div>
              </div>
            </Card>

            {/* Core Values Cards */}
            <Card className="p-5 bg-white border-gray-200 space-y-4">
              <h3 className="text-sm font-bold text-gray-900 border-b border-gray-100 pb-2 flex items-center gap-2">
                <Shield className="w-4 h-4 text-emerald-700" />
                Three Core Values Cards
              </h3>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="space-y-2">
                  <label className="block font-bold text-gray-700">Value 1</label>
                  <input
                    type="text"
                    placeholder="Title"
                    value={settings.about_val1_title}
                    onChange={(e) => handleChange('about_val1_title', e.target.value)}
                    className="w-full p-2 rounded-lg border border-gray-300 text-xs font-bold"
                  />
                  <textarea
                    rows={2}
                    placeholder="Description"
                    value={settings.about_val1_desc}
                    onChange={(e) => handleChange('about_val1_desc', e.target.value)}
                    className="w-full p-2 rounded-lg border border-gray-300 text-xs"
                  />
                </div>

                <div className="space-y-2">
                  <label className="block font-bold text-gray-700">Value 2</label>
                  <input
                    type="text"
                    placeholder="Title"
                    value={settings.about_val2_title}
                    onChange={(e) => handleChange('about_val2_title', e.target.value)}
                    className="w-full p-2 rounded-lg border border-gray-300 text-xs font-bold"
                  />
                  <textarea
                    rows={2}
                    placeholder="Description"
                    value={settings.about_val2_desc}
                    onChange={(e) => handleChange('about_val2_desc', e.target.value)}
                    className="w-full p-2 rounded-lg border border-gray-300 text-xs"
                  />
                </div>

                <div className="space-y-2">
                  <label className="block font-bold text-gray-700">Value 3</label>
                  <input
                    type="text"
                    placeholder="Title"
                    value={settings.about_val3_title}
                    onChange={(e) => handleChange('about_val3_title', e.target.value)}
                    className="w-full p-2 rounded-lg border border-gray-300 text-xs font-bold"
                  />
                  <textarea
                    rows={2}
                    placeholder="Description"
                    value={settings.about_val3_desc}
                    onChange={(e) => handleChange('about_val3_desc', e.target.value)}
                    className="w-full p-2 rounded-lg border border-gray-300 text-xs"
                  />
                </div>
              </div>
            </Card>

            {/* Instant Live About Page Preview */}
            <Card className="p-4 bg-white border-emerald-200 shadow-sm space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Eye className="w-4 h-4 text-emerald-700" />
                  <h3 className="font-bold text-gray-900">Instant Live About Page Preview</h3>
                </div>
                <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                  Updates as you type
                </span>
              </div>
              <div className="rounded-xl border border-gray-200 p-4 space-y-3" style={{ backgroundColor: settings.color_bg_canvas || '#f9fafb' }}>
                {isChecked('show_about_header') ? (
                  <div className="text-center space-y-1 pb-2 border-b border-gray-200">
                    {settings.about_badge && (
                      <span className="inline-block px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-bold">
                        {settings.about_badge}
                      </span>
                    )}
                    <h4 className="text-sm font-extrabold" style={{ color: settings.color_text_heading || '#0f172a' }}>
                      {settings.about_title || 'About Learn Study Center'}
                    </h4>
                    <p className="text-[11px] max-w-lg mx-auto" style={{ color: settings.color_text_body || '#475569' }}>
                      {settings.about_subtitle || 'Dedicated to accessible quality education and disciplined exam preparation.'}
                    </p>
                  </div>
                ) : (
                  <div className="p-2 rounded-lg bg-gray-100 text-center text-[11px] text-gray-500">About Header Hidden</div>
                )}

                {isChecked('show_about_philosophy') && (
                  <div className="p-3 rounded-lg bg-white border border-gray-200 space-y-1">
                    <p className="font-bold text-gray-900 text-xs">{settings.about_story_title || 'Our Educational Philosophy'}</p>
                    {settings.about_quote && (
                      <p className="text-[11px] italic text-emerald-800 border-l-2 border-emerald-500 pl-2">&quot;{settings.about_quote}&quot;</p>
                    )}
                    <p className="text-[10px] text-gray-600 line-clamp-2">{settings.about_story || 'Our story and academic mission appear here.'}</p>
                  </div>
                )}

                {isChecked('show_about_stats') && (
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    {[
                      { val: settings.about_stat1_val || '10+', lbl: settings.about_stat1_lbl || 'Years Experience' },
                      { val: settings.about_stat2_val || '5,000+', lbl: settings.about_stat2_lbl || 'Students Trained' },
                      { val: settings.about_stat3_val || '98%', lbl: settings.about_stat3_lbl || 'Success Rate' },
                    ].map((st, idx) => (
                      <div key={idx} className="p-2 rounded-lg bg-white border border-gray-200 text-center">
                        <p className="font-extrabold text-emerald-700 text-xs">{st.val}</p>
                        <p className="text-[10px] text-gray-500">{st.lbl}</p>
                      </div>
                    ))}
                  </div>
                )}

                {isChecked('show_about_values') && (
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    {[
                      { t: settings.about_val1_title || 'Excellence', d: settings.about_val1_desc || 'High academic standards' },
                      { t: settings.about_val2_title || 'Integrity', d: settings.about_val2_desc || 'Fair exam evaluation' },
                      { t: settings.about_val3_title || 'Innovation', d: settings.about_val3_desc || 'Modern LMS tools' },
                    ].map((v, idx) => (
                      <div key={idx} className="p-2 rounded-lg bg-white border border-gray-200">
                        <p className="font-bold text-gray-900 text-[11px]">{v.t}</p>
                        <p className="text-[10px] text-gray-500 line-clamp-1">{v.d}</p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </Card>
          </div>
        )}

        {/* ============================================================ */}
        {/* TAB 6: CONTACT PAGE & GOOGLE MAP CMS */}
        {/* ============================================================ */}
        {activeTab === 'contact' && (
          <div className="space-y-6 text-xs">
            {/* Toggles */}
            <Card className="p-5 bg-white border-gray-200 space-y-4">
              <div>
                <h3 className="text-sm font-bold text-gray-900 flex items-center gap-2">
                  <ToggleLeft className="w-4 h-4 text-emerald-700" />
                  Contact Page Section Show/Hide Toggles
                </h3>
                <p className="text-[11px] text-gray-500 mt-0.5">
                  Click any toggle switch to instantly show or hide that section on the /contact page.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                <ToggleSwitch
                  label="Header Banner"
                  description="Top title & campus badge."
                  checked={isChecked('show_contact_header')}
                  onChange={(val) => handleToggle('show_contact_header', val)}
                />
                <ToggleSwitch
                  label="Campus Contact Info"
                  description="Address, phone, and official email cards."
                  checked={isChecked('show_contact_info')}
                  onChange={(val) => handleToggle('show_contact_info', val)}
                />
                <ToggleSwitch
                  label="Offline UPI Instructions"
                  description="Manual fee submission instructions card."
                  checked={isChecked('show_contact_upi')}
                  onChange={(val) => handleToggle('show_contact_upi', val)}
                />
                <ToggleSwitch
                  label="Inquiry Form"
                  description="Interactive visitor message submission form."
                  checked={isChecked('show_contact_form')}
                  onChange={(val) => handleToggle('show_contact_form', val)}
                />
                <ToggleSwitch
                  label="Interactive Google Map"
                  description="Responsive interactive location map embed."
                  checked={isChecked('show_contact_map')}
                  onChange={(val) => handleToggle('show_contact_map', val)}
                />
              </div>
            </Card>

            {/* Contact Details */}
            <Card className="p-5 bg-white border-gray-200 space-y-4">
              <h3 className="text-sm font-bold text-gray-900 border-b border-gray-100 pb-2 flex items-center gap-2">
                <Type className="w-4 h-4 text-emerald-700" />
                Contact Details & Hours
              </h3>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-gray-700 font-bold mb-1">Badge Text</label>
                  <input
                    type="text"
                    value={settings.contact_badge}
                    onChange={(e) => handleChange('contact_badge', e.target.value)}
                    className="w-full p-2.5 rounded-lg border border-gray-300 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-gray-700 font-bold mb-1">Page Title</label>
                  <input
                    type="text"
                    value={settings.contact_title}
                    onChange={(e) => handleChange('contact_title', e.target.value)}
                    className="w-full p-2.5 rounded-lg border border-gray-300 text-xs"
                  />
                </div>
                <div className="md:col-span-2">
                  <label className="block text-gray-700 font-bold mb-1">Subtitle</label>
                  <input
                    type="text"
                    value={settings.contact_subtitle}
                    onChange={(e) => handleChange('contact_subtitle', e.target.value)}
                    className="w-full p-2.5 rounded-lg border border-gray-300 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-gray-700 font-bold mb-1">Helpline Phone</label>
                  <input
                    type="text"
                    value={settings.support_phone}
                    onChange={(e) => handleChange('support_phone', e.target.value)}
                    className="w-full p-2.5 rounded-lg border border-gray-300 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-gray-700 font-bold mb-1">Support Email</label>
                  <input
                    type="text"
                    value={settings.support_email}
                    onChange={(e) => handleChange('support_email', e.target.value)}
                    className="w-full p-2.5 rounded-lg border border-gray-300 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-gray-700 font-bold mb-1">Working Hours Title</label>
                  <input
                    type="text"
                    value={settings.contact_hours_title}
                    onChange={(e) => handleChange('contact_hours_title', e.target.value)}
                    className="w-full p-2.5 rounded-lg border border-gray-300 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-gray-700 font-bold mb-1">Working Hours Details</label>
                  <input
                    type="text"
                    value={settings.contact_hours_text}
                    onChange={(e) => handleChange('contact_hours_text', e.target.value)}
                    className="w-full p-2.5 rounded-lg border border-gray-300 text-xs"
                  />
                </div>
                <div className="md:col-span-2">
                  <label className="block text-gray-700 font-bold mb-1">Campus Physical Address</label>
                  <textarea
                    rows={2}
                    value={settings.address}
                    onChange={(e) => handleChange('address', e.target.value)}
                    className="w-full p-2.5 rounded-lg border border-gray-300 text-xs"
                  />
                </div>
              </div>
            </Card>

            {/* Google Map Configuration */}
            <Card className="p-5 bg-white border-gray-200 space-y-4">
              <h3 className="text-sm font-bold text-gray-900 border-b border-gray-100 pb-2 flex items-center gap-2">
                <MapPin className="w-4 h-4 text-emerald-700" />
                Google Map Configuration & Real-Time Preview
              </h3>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-gray-700 font-bold mb-1">
                    Google Maps Search Query / Address
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. Salt Lake Sector V, Kolkata, West Bengal"
                    value={settings.contact_map_query}
                    onChange={(e) => handleChange('contact_map_query', e.target.value)}
                    className="w-full p-2.5 rounded-lg border border-gray-300 text-xs"
                  />
                  <p className="text-[10px] text-gray-400 mt-1">
                    Standard search query used to automatically generate Google Maps embed without needing an API key.
                  </p>
                </div>

                <div>
                  <label className="block text-gray-700 font-bold mb-1">
                    Custom Embed Iframe URL (Optional)
                  </label>
                  <input
                    type="text"
                    placeholder="https://www.google.com/maps/embed?..."
                    value={settings.contact_map_embed_url}
                    onChange={(e) => handleChange('contact_map_embed_url', e.target.value)}
                    className="w-full p-2.5 rounded-lg border border-gray-300 text-xs font-mono"
                  />
                  <p className="text-[10px] text-gray-400 mt-1">
                    If you prefer a custom iframe embed URL from Google Maps &quot;Share &gt; Embed a map&quot;, paste it here.
                  </p>
                </div>
              </div>

              {/* Instant Live Contact Page & Map Preview */}
              <div className="pt-3 border-t border-gray-200 space-y-3">
                <div className="flex items-center justify-between">
                  <p className="font-bold text-gray-800">Instant Live Contact Page Preview</p>
                  <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                    Updates as you type
                  </span>
                </div>

                <div className="rounded-xl border border-gray-200 p-4 space-y-3 bg-gray-50">
                  {isChecked('show_contact_header') ? (
                    <div className="text-center space-y-1 pb-2 border-b border-gray-200">
                      {settings.contact_badge && (
                        <span className="inline-block px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-bold">
                          {settings.contact_badge}
                        </span>
                      )}
                      <h4 className="text-sm font-extrabold text-gray-900">{settings.contact_title || 'Get in Touch'}</h4>
                      <p className="text-[11px] text-gray-600">{settings.contact_subtitle || 'Have questions about admissions or exams? Reach out to our team.'}</p>
                    </div>
                  ) : (
                    <div className="p-2 rounded bg-gray-200/70 text-center text-[11px] text-gray-500">Contact Header Hidden</div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {isChecked('show_contact_info') ? (
                      <div className="p-3 rounded-lg bg-white border border-gray-200 space-y-1 text-[11px]">
                        <p className="font-bold text-gray-900">Support & Address</p>
                        <p className="text-gray-600"><strong>Phone:</strong> {settings.support_phone || 'Not set'}</p>
                        <p className="text-gray-600"><strong>Email:</strong> {settings.support_email || 'Not set'}</p>
                        <p className="text-gray-600"><strong>{settings.contact_hours_title || 'Office Hours'}:</strong> {settings.contact_hours_text || 'Mon - Sat, 9 AM - 6 PM'}</p>
                        <p className="text-gray-600"><strong>Address:</strong> {settings.address || 'Not set'}</p>
                        {isChecked('show_contact_upi') && (
                          <p className="text-emerald-700 font-semibold pt-1">UPI Card Enabled ({settings.upi_id || 'configure in System'})</p>
                        )}
                      </div>
                    ) : (
                      <div className="p-3 rounded-lg bg-gray-100 border border-gray-200 text-center text-[11px] text-gray-500 flex items-center justify-center">
                        Contact Info Hidden
                      </div>
                    )}

                    {isChecked('show_contact_form') ? (
                      <div className="p-3 rounded-lg bg-white border border-gray-200 space-y-1.5 text-[11px]">
                        <p className="font-bold text-gray-900">Inquiry Form Preview</p>
                        <div className="h-6 rounded bg-gray-100 border border-gray-200 px-2 flex items-center text-gray-400">Your Name &amp; Email</div>
                        <div className="h-10 rounded bg-gray-100 border border-gray-200 px-2 py-1 text-gray-400">Message...</div>
                      </div>
                    ) : (
                      <div className="p-3 rounded-lg bg-gray-100 border border-gray-200 text-center text-[11px] text-gray-500 flex items-center justify-center">
                        Inquiry Form Hidden
                      </div>
                    )}
                  </div>

                  {isChecked('show_contact_map') ? (
                    <div className="w-full h-56 rounded-xl overflow-hidden border border-gray-200 bg-gray-100">
                      <iframe
                        title="Map Preview"
                        src={mapSrc}
                        width="100%"
                        height="100%"
                        style={{ border: 0 }}
                        loading="lazy"
                      ></iframe>
                    </div>
                  ) : (
                    <div className="p-3 rounded-lg bg-gray-100 border border-gray-200 text-center text-[11px] text-gray-500">
                      Google Map Embed Hidden
                    </div>
                  )}
                </div>
              </div>
            </Card>
          </div>
        )}

        {/* ============================================================ */}
        {/* TAB 7: HEADER & FOOTER CMS & LOGOS */}
        {/* ============================================================ */}
        {activeTab === 'header_footer' && (
          <div className="space-y-6 text-xs">
            {/* Header Customization */}
            <Card className="p-5 bg-white border-gray-200 space-y-4">
              <h3 className="text-sm font-bold text-gray-900 border-b border-gray-100 pb-2 flex items-center gap-2">
                <LayoutTemplate className="w-4 h-4 text-emerald-700" />
                Website Header & Logo Customization
              </h3>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="md:col-span-2">
                  <label className="block text-gray-700 font-bold mb-1">Header Custom Logo URL</label>
                  <div className="flex flex-wrap items-center gap-3">
                    <input
                      type="text"
                      placeholder="/logo/logo.png or https://example.com/logo.png"
                      value={settings.header_logo_url}
                      onChange={(e) => handleChange('header_logo_url', e.target.value)}
                      className="w-full sm:w-auto sm:flex-1 sm:min-w-[200px] min-w-0 p-2.5 rounded-lg border border-gray-300 text-base md:text-xs font-mono"
                    />
                    <label className="cursor-pointer inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 font-semibold text-xs">
                      <Upload className="w-3.5 h-3.5" />
                      <span>Upload Logo</span>
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(e) => handleLogoUpload(e, 'header_logo_url')}
                      />
                    </label>
                    <div className="w-12 h-12 rounded-lg border border-gray-200 p-1 flex items-center justify-center bg-gray-50 flex-shrink-0">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={settings.header_logo_url || '/logo/logo.png'}
                        alt="Header Logo"
                        className="max-h-10 max-w-10 object-contain"
                      />
                    </div>
                  </div>
                </div>

                <div className="md:col-span-2 grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <ToggleSwitch
                    label="Show Top Announcement Bar"
                    description="Pill banner above navigation."
                    checked={isChecked('show_header_announcement') && isChecked('top_announcement_enabled')}
                    onChange={(val) => {
                      handleToggle('show_header_announcement', val);
                      handleToggle('top_announcement_enabled', val);
                    }}
                  />
                  <ToggleSwitch
                    label="Show Navigation Links"
                    description="Home, Courses, Pricing, About, Contact."
                    checked={isChecked('show_header_links')}
                    onChange={(val) => handleToggle('show_header_links', val)}
                  />
                  <ToggleSwitch
                    label="Show Action Buttons"
                    description="Sign In & Register Student buttons."
                    checked={isChecked('show_header_buttons')}
                    onChange={(val) => handleToggle('show_header_buttons', val)}
                  />
                </div>

                <div>
                  <label className="block text-gray-700 font-bold mb-1">Sign In Button Text</label>
                  <input
                    type="text"
                    value={settings.header_signin_text}
                    onChange={(e) => handleChange('header_signin_text', e.target.value)}
                    className="w-full p-2.5 rounded-lg border border-gray-300 text-xs"
                  />
                </div>

                <div>
                  <label className="block text-gray-700 font-bold mb-1">Sign In Button Link</label>
                  <input
                    type="text"
                    value={settings.header_signin_link}
                    onChange={(e) => handleChange('header_signin_link', e.target.value)}
                    className="w-full p-2.5 rounded-lg border border-gray-300 text-xs font-mono"
                  />
                </div>

                <div>
                  <label className="block text-gray-700 font-bold mb-1">Register Button Text</label>
                  <input
                    type="text"
                    value={settings.header_register_text}
                    onChange={(e) => handleChange('header_register_text', e.target.value)}
                    className="w-full p-2.5 rounded-lg border border-gray-300 text-xs"
                  />
                </div>

                <div>
                  <label className="block text-gray-700 font-bold mb-1">Register Button Link</label>
                  <input
                    type="text"
                    value={settings.header_register_link}
                    onChange={(e) => handleChange('header_register_link', e.target.value)}
                    className="w-full p-2.5 rounded-lg border border-gray-300 text-xs font-mono"
                  />
                </div>
              </div>

              {/* Announcement Bar Details */}
              <div className="pt-3 border-t border-gray-100 space-y-3">
                <p className="font-bold text-gray-800">Announcement Bar Content & Colors:</p>
                <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
                  <div className="md:col-span-2">
                    <label className="block text-gray-600 mb-1">Message Text</label>
                    <input
                      type="text"
                      value={settings.top_announcement_text}
                      onChange={(e) => handleChange('top_announcement_text', e.target.value)}
                      className="w-full p-2 rounded-lg border border-gray-300 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-gray-600 mb-1">Bar Background Color</label>
                    <div className="flex items-center gap-2">
                      <input
                        type="color"
                        value={settings.top_announcement_bg || '#065f46'}
                        onChange={(e) => handleChange('top_announcement_bg', e.target.value)}
                        className="w-7 h-7 rounded border border-gray-300 cursor-pointer p-0.5"
                      />
                      <input
                        type="text"
                        value={settings.top_announcement_bg || '#065f46'}
                        onChange={(e) => handleChange('top_announcement_bg', e.target.value)}
                        className="flex-1 p-1.5 rounded-lg border border-gray-300 font-mono text-[11px]"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-gray-600 mb-1">Bar Text Color</label>
                    <div className="flex items-center gap-2">
                      <input
                        type="color"
                        value={settings.top_announcement_text_color || '#ffffff'}
                        onChange={(e) => handleChange('top_announcement_text_color', e.target.value)}
                        className="w-7 h-7 rounded border border-gray-300 cursor-pointer p-0.5"
                      />
                      <input
                        type="text"
                        value={settings.top_announcement_text_color || '#ffffff'}
                        onChange={(e) => handleChange('top_announcement_text_color', e.target.value)}
                        className="flex-1 p-1.5 rounded-lg border border-gray-300 font-mono text-[11px]"
                      />
                    </div>
                  </div>
                </div>
              </div>
            </Card>

            {/* Footer Customization */}
            <Card className="p-5 bg-white border-gray-200 space-y-4">
              <h3 className="text-sm font-bold text-gray-900 border-b border-gray-100 pb-2 flex items-center gap-2">
                <LayoutTemplate className="w-4 h-4 text-emerald-700" />
                Website Footer & Legal Details
              </h3>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="md:col-span-2">
                  <label className="block text-gray-700 font-bold mb-1">Footer Custom Logo URL</label>
                  <div className="flex flex-wrap items-center gap-3">
                    <input
                      type="text"
                      placeholder="/logo/logo.png or https://example.com/logo.png"
                      value={settings.footer_logo_url}
                      onChange={(e) => handleChange('footer_logo_url', e.target.value)}
                      className="w-full sm:w-auto sm:flex-1 sm:min-w-[200px] min-w-0 p-2.5 rounded-lg border border-gray-300 text-base md:text-xs font-mono"
                    />
                    <label className="cursor-pointer inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 font-semibold text-xs">
                      <Upload className="w-3.5 h-3.5" />
                      <span>Upload Logo</span>
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(e) => handleLogoUpload(e, 'footer_logo_url')}
                      />
                    </label>
                    <div className="w-12 h-12 rounded-lg border border-gray-200 p-1 flex items-center justify-center bg-gray-900 flex-shrink-0">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={settings.footer_logo_url || '/logo/logo.png'}
                        alt="Footer Logo"
                        className="max-h-10 max-w-10 object-contain"
                      />
                    </div>
                  </div>
                </div>

                <div className="md:col-span-2 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  <ToggleSwitch
                    label="Show Brand Column"
                    description="Logo, motto, & about blurb."
                    checked={isChecked('show_footer_brand')}
                    onChange={(val) => handleToggle('show_footer_brand', val)}
                  />
                  <ToggleSwitch
                    label="Show Academic Portal"
                    description="Quick links column."
                    checked={isChecked('show_footer_links')}
                    onChange={(val) => handleToggle('show_footer_links', val)}
                  />
                  <ToggleSwitch
                    label="Show Features List"
                    description="Platform feature bullet list."
                    checked={isChecked('show_footer_features')}
                    onChange={(val) => handleToggle('show_footer_features', val)}
                  />
                  <ToggleSwitch
                    label="Show Campus Contact"
                    description="Address, phone, & email."
                    checked={isChecked('show_footer_contact')}
                    onChange={(val) => handleToggle('show_footer_contact', val)}
                  />
                  <ToggleSwitch
                    label="Show Copyright Line"
                    description="Bottom copyright notice."
                    checked={isChecked('show_footer_copyright')}
                    onChange={(val) => handleToggle('show_footer_copyright', val)}
                  />
                </div>

                <div>
                  <label className="block text-gray-700 font-bold mb-1">Organization Name</label>
                  <input
                    type="text"
                    value={settings.organization_name}
                    onChange={(e) => handleChange('organization_name', e.target.value)}
                    className="w-full p-2.5 rounded-lg border border-gray-300 text-xs"
                  />
                </div>

                <div>
                  <label className="block text-gray-700 font-bold mb-1">System Name</label>
                  <input
                    type="text"
                    value={settings.system_name}
                    onChange={(e) => handleChange('system_name', e.target.value)}
                    className="w-full p-2.5 rounded-lg border border-gray-300 text-xs"
                  />
                </div>

                <div className="md:col-span-2">
                  <label className="block text-gray-700 font-bold mb-1">Institutional Motto</label>
                  <input
                    type="text"
                    value={settings.site_motto}
                    onChange={(e) => handleChange('site_motto', e.target.value)}
                    className="w-full p-2.5 rounded-lg border border-gray-300 text-xs"
                  />
                </div>

                <div className="md:col-span-2">
                  <label className="block text-gray-700 font-bold mb-1">Government Registered Badge Text</label>
                  <input
                    type="text"
                    value={settings.footer_registered_badge}
                    onChange={(e) => handleChange('footer_registered_badge', e.target.value)}
                    className="w-full p-2.5 rounded-lg border border-gray-300 text-xs"
                  />
                </div>

                <div className="md:col-span-2">
                  <label className="block text-gray-700 font-bold mb-1">Footer About Description</label>
                  <textarea
                    rows={2}
                    value={settings.footer_about_text}
                    onChange={(e) => handleChange('footer_about_text', e.target.value)}
                    className="w-full p-2.5 rounded-lg border border-gray-300 text-xs"
                  />
                </div>

                <div className="md:col-span-2">
                  <label className="block text-gray-700 font-bold mb-1">Copyright Line</label>
                  <input
                    type="text"
                    value={settings.footer_copyright}
                    onChange={(e) => handleChange('footer_copyright', e.target.value)}
                    className="w-full p-2.5 rounded-lg border border-gray-300 text-xs"
                  />
                </div>
              </div>
            </Card>

            {/* Instant Live Header & Footer Preview */}
            <Card className="p-4 bg-white border-emerald-200 shadow-sm space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <LayoutTemplate className="w-4 h-4 text-emerald-700" />
                  <h3 className="font-bold text-gray-900">Instant Live Header &amp; Footer Preview</h3>
                </div>
                <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                  Updates as you type
                </span>
              </div>
              <div className="rounded-xl border border-gray-200 overflow-hidden space-y-3 bg-gray-50 p-3">
                {/* Navbar Preview */}
                <div className="rounded-lg border border-gray-200 overflow-hidden bg-white">
                  {isChecked('show_header_announcement') && isChecked('top_announcement_enabled') && (
                    <div
                      className="px-3 py-1 text-center text-[10px] font-semibold text-white"
                      style={{ backgroundColor: settings.top_announcement_bg || '#047857' }}
                    >
                      {settings.top_announcement_text || 'Welcome to ExamHub!'}
                    </div>
                  )}
                  <div
                    className="px-3 py-2 flex items-center justify-between gap-2 border-b border-gray-200"
                    style={{ backgroundColor: settings.color_bg_navbar || '#ffffff' }}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <img
                        src={settings.header_logo_url || '/logo/logo.png'}
                        alt="Header Logo Preview"
                        className="h-6 w-6 object-contain"
                        onError={(e) => { e.target.src = '/logo/logo.png'; }}
                      />
                      <div className="truncate">
                        <p className="font-bold text-[11px] text-gray-900 truncate">{settings.organization_name || 'Learn Study Center'}</p>
                        <p className="text-[9px] text-emerald-700 font-semibold truncate">{settings.system_name || 'LSC ExamHub'}</p>
                      </div>
                    </div>
                    {isChecked('show_header_links') && (
                      <div className="hidden sm:flex items-center gap-2 text-[10px] text-gray-600">
                        <span>Home</span>
                        <span>Courses</span>
                        <span>Pricing</span>
                        <span>About</span>
                        <span>Contact</span>
                      </div>
                    )}
                    {isChecked('show_header_buttons') && (
                      <div className="flex items-center gap-1.5">
                        <span className="px-2 py-0.5 rounded border border-gray-300 text-[10px] font-semibold text-gray-700 bg-white">
                          {settings.header_signin_text || 'Sign In'}
                        </span>
                        <span
                          className="px-2 py-0.5 rounded text-[10px] font-bold text-white"
                          style={{ backgroundColor: settings.color_btn_primary_bg || '#047857' }}
                        >
                          {settings.header_register_text || 'Register'}
                        </span>
                      </div>
                    )}
                  </div>
                </div>

                {/* Footer Preview */}
                <div
                  className="rounded-lg p-3 text-white space-y-2"
                  style={{ backgroundColor: settings.color_bg_footer || '#111827' }}
                >
                  <div className="grid grid-cols-1 sm:grid-cols-4 gap-2 text-[10px]">
                    {isChecked('show_footer_brand') && (
                      <div className="space-y-1">
                        <div className="flex items-center gap-1.5">
                          <img
                            src={settings.footer_logo_url || '/logo/logo.png'}
                            alt="Footer Logo Preview"
                            className="h-5 w-5 object-contain rounded bg-white/10 p-0.5"
                            onError={(e) => { e.target.src = '/logo/logo.png'; }}
                          />
                          <span className="font-bold">{settings.organization_name || 'Learn Study Center'}</span>
                        </div>
                        {settings.site_motto && <p className="text-emerald-300 italic">{settings.site_motto}</p>}
                        {settings.footer_registered_badge && (
                          <span className="inline-block px-1.5 py-0.5 rounded bg-white/10 text-[9px]">{settings.footer_registered_badge}</span>
                        )}
                        <p className="text-gray-300 line-clamp-2">{settings.footer_about_text || 'Official institutional learning portal.'}</p>
                      </div>
                    )}
                    {isChecked('show_footer_links') && (
                      <div>
                        <p className="font-bold text-gray-200">Quick Links</p>
                        <p className="text-gray-400">Courses • Pricing • Contact</p>
                      </div>
                    )}
                    {isChecked('show_footer_features') && (
                      <div>
                        <p className="font-bold text-gray-200">Portal Features</p>
                        <p className="text-gray-400">Mock Exams • Results • Notes</p>
                      </div>
                    )}
                    {isChecked('show_footer_contact') && (
                      <div>
                        <p className="font-bold text-gray-200">Contact</p>
                        <p className="text-gray-400 truncate">{settings.support_email || 'support@example.com'}</p>
                      </div>
                    )}
                  </div>
                  {isChecked('show_footer_copyright') && (
                    <div className="pt-2 border-t border-white/10 text-[10px] text-gray-400 text-center">
                      {settings.footer_copyright || `© ${new Date().getFullYear()} Learn Study Center. All rights reserved.`}
                    </div>
                  )}
                </div>
              </div>
            </Card>
          </div>
        )}

        {/* ============================================================ */}
        {/* TAB: SIGN IN PORTAL CMS & DEVELOPER TEST ACCOUNTS */}
        {/* ============================================================ */}
        {activeTab === 'login' && (
          <div className="space-y-6 text-xs">
            {/* Primary Control: Developer Test Accounts Control */}
            <Card className="p-6 bg-white border-gray-200 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-gray-100 pb-3">
                <div>
                  <h2 className="text-base font-bold text-gray-900 flex items-center gap-2">
                    <ShieldCheck className="w-5 h-5 text-emerald-700" />
                    Development Test Accounts Section Control
                  </h2>
                  <p className="text-[11px] text-gray-500 mt-0.5">
                    Control the visibility of the one-click demo login buttons (Student, Admin, Super Admin, Controller) on the Sign In page.
                  </p>
                </div>
                <Badge variant={isChecked('login_show_dev_accounts', false) ? 'success' : 'default'} size="sm">
                  {isChecked('login_show_dev_accounts', false) ? 'Status: Section Shown' : 'Status: Section Removed / Hidden'}
                </Badge>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <ToggleSwitch
                  label="Show Developer Test Accounts on Login Page"
                  description="When switched OFF, the developer test account section is completely removed and hidden from the login portal."
                  checked={isChecked('login_show_dev_accounts', false)}
                  onChange={(val) => handleToggle('login_show_dev_accounts', val)}
                />

                <ToggleSwitch
                  label="Default State: Expanded with Buttons"
                  description="When switched ON, the test account buttons are open by default. Users can always use the Hide/Show button on the page."
                  checked={isChecked('login_dev_accounts_default_expanded', false)}
                  onChange={(val) => handleToggle('login_dev_accounts_default_expanded', val)}
                />
              </div>
            </Card>

            {/* Left Panel Layout & Visibility Toggles */}
            <Card className="p-6 bg-white border-gray-200 space-y-4">
              <h2 className="text-base font-bold text-gray-900 border-b border-gray-100 pb-3 flex items-center gap-2">
                <LayoutTemplate className="w-5 h-5 text-emerald-700" />
                Left Column Layout & Section Visibility
              </h2>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <ToggleSwitch
                  label="Show Left Institutional Column"
                  description="Toggle the entire left side identity column on the Sign In portal."
                  checked={isChecked('show_login_left_panel', true)}
                  onChange={(val) => handleToggle('show_login_left_panel', val)}
                />
                <ToggleSwitch
                  label="Show Center Large Logo"
                  description="Display the prominent institutional badge in the middle of the left panel."
                  checked={isChecked('login_show_main_logo', true)}
                  onChange={(val) => handleToggle('login_show_main_logo', val)}
                />
                <ToggleSwitch
                  label="Show Institutional Quote"
                  description="Display the stylized motto blockquote with left border accent."
                  checked={isChecked('login_show_quote', true)}
                  onChange={(val) => handleToggle('login_show_quote', val)}
                />
              </div>
            </Card>

            {/* Institutional Brand Identity & Logos */}
            <Card className="p-6 bg-white border-gray-200 space-y-4">
              <h2 className="text-base font-bold text-gray-900 border-b border-gray-100 pb-3 flex items-center gap-2">
                <Building className="w-5 h-5 text-emerald-700" />
                Branding, Titles & Custom Logos
              </h2>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-gray-700 font-bold mb-1">Brand Main Title</label>
                  <input
                    type="text"
                    value={settings.login_brand_title || ''}
                    onChange={(e) => handleChange('login_brand_title', e.target.value)}
                    placeholder="e.g. LEARN STUDY CENTER"
                    className="w-full p-2.5 rounded-lg border border-gray-300 text-xs focus:ring-1 focus:ring-emerald-600"
                  />
                </div>

                <div>
                  <label className="block text-gray-700 font-bold mb-1">Brand Subtitle / System Tag</label>
                  <input
                    type="text"
                    value={settings.login_brand_subtitle || ''}
                    onChange={(e) => handleChange('login_brand_subtitle', e.target.value)}
                    placeholder="e.g. LSC ExamHub"
                    className="w-full p-2.5 rounded-lg border border-gray-300 text-xs focus:ring-1 focus:ring-emerald-600"
                  />
                </div>

                {/* Top Mini Logo */}
                <div>
                  <label className="block text-gray-700 font-bold mb-1">Top Mini Logo URL</label>
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      value={settings.login_top_logo_url || ''}
                      onChange={(e) => handleChange('login_top_logo_url', e.target.value)}
                      placeholder="/logo/logo.png"
                      className="flex-1 p-2.5 rounded-lg border border-gray-300 text-xs font-mono focus:ring-1 focus:ring-emerald-600"
                    />
                    <label className="px-3 py-2.5 rounded-lg bg-gray-100 hover:bg-gray-200 text-gray-700 font-semibold cursor-pointer border border-gray-300 flex items-center gap-1">
                      <Upload className="w-3.5 h-3.5" />
                      <span>Upload</span>
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(e) => handleLogoUpload(e, 'login_top_logo_url')}
                      />
                    </label>
                  </div>
                </div>

                {/* Main Showcase Logo */}
                <div>
                  <label className="block text-gray-700 font-bold mb-1">Center Showcase Logo URL</label>
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      value={settings.login_main_logo_url || ''}
                      onChange={(e) => handleChange('login_main_logo_url', e.target.value)}
                      placeholder="/logo/logo.png"
                      className="flex-1 p-2.5 rounded-lg border border-gray-300 text-xs font-mono focus:ring-1 focus:ring-emerald-600"
                    />
                    <label className="px-3 py-2.5 rounded-lg bg-gray-100 hover:bg-gray-200 text-gray-700 font-semibold cursor-pointer border border-gray-300 flex items-center gap-1">
                      <Upload className="w-3.5 h-3.5" />
                      <span>Upload</span>
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(e) => handleLogoUpload(e, 'login_main_logo_url')}
                      />
                    </label>
                  </div>
                </div>
              </div>
            </Card>

            {/* Portal Headlines & Editorial Text */}
            <Card className="p-6 bg-white border-gray-200 space-y-4">
              <h2 className="text-base font-bold text-gray-900 border-b border-gray-100 pb-3 flex items-center gap-2">
                <Type className="w-5 h-5 text-emerald-700" />
                Portal Editorial & Typography Content
              </h2>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="md:col-span-2">
                  <label className="block text-gray-700 font-bold mb-1">Main Heading / Title</label>
                  <input
                    type="text"
                    value={settings.login_title || ''}
                    onChange={(e) => handleChange('login_title', e.target.value)}
                    placeholder="e.g. Unified Portal for Students, Teachers & Examination Officers"
                    className="w-full p-2.5 rounded-lg border border-gray-300 text-xs focus:ring-1 focus:ring-emerald-600"
                  />
                </div>

                <div className="md:col-span-2">
                  <label className="block text-gray-700 font-bold mb-1">Motivational Quote / Tagline</label>
                  <input
                    type="text"
                    value={settings.login_quote || ''}
                    onChange={(e) => handleChange('login_quote', e.target.value)}
                    placeholder="e.g. Your education is an investment in yourself and your future."
                    className="w-full p-2.5 rounded-lg border border-gray-300 text-xs focus:ring-1 focus:ring-emerald-600"
                  />
                </div>

                <div className="md:col-span-2">
                  <label className="block text-gray-700 font-bold mb-1">Description / Guidance Paragraph</label>
                  <textarea
                    rows={3}
                    value={settings.login_description || ''}
                    onChange={(e) => handleChange('login_description', e.target.value)}
                    placeholder="Instructions for students on logging in..."
                    className="w-full p-2.5 rounded-lg border border-gray-300 text-xs focus:ring-1 focus:ring-emerald-600"
                  />
                </div>
              </div>
            </Card>

            {/* Palette & Color Customization */}
            <Card className="p-6 bg-white border-gray-200 space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-gray-100 pb-3">
                <div>
                  <h2 className="text-base font-bold text-gray-900 flex items-center gap-2">
                    <Palette className="w-5 h-5 text-emerald-700" />
                    Left Column Colors, Gradients & Glow Accent
                  </h2>
                  <p className="text-[11px] text-gray-500 mt-0.5">
                    Customize background gradient stops, ambient glow color, and typography colors.
                  </p>
                </div>

                {/* Quick Color Presets */}
                <div className="flex flex-wrap gap-2">
                  {LOGIN_PORTAL_PRESETS.map((preset) => (
                    <button
                      key={preset.name}
                      type="button"
                      onClick={() => applyLoginPreset(preset)}
                      className="px-2.5 py-1 rounded-lg border border-gray-200 bg-gray-50 hover:bg-gray-100 text-[11px] font-semibold text-gray-800 flex items-center gap-1.5 transition-all"
                    >
                      <span
                        className="w-3 h-3 rounded-full border border-black/10"
                        style={{ backgroundColor: preset.from }}
                      ></span>
                      <span>{preset.name}</span>
                    </button>
                  ))}
                </div>
              </div>

              {/* Gradient Color Pickers */}
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
                <div>
                  <label className="block font-bold text-gray-700 mb-1">Gradient Start Color</label>
                  <div className="flex items-center gap-2">
                    <input
                      type="color"
                      value={settings.login_bg_gradient_from || '#064e3b'}
                      onChange={(e) => handleChange('login_bg_gradient_from', e.target.value)}
                      className="w-9 h-9 rounded border border-gray-300 cursor-pointer p-0.5"
                    />
                    <input
                      type="text"
                      value={settings.login_bg_gradient_from || '#064e3b'}
                      onChange={(e) => handleChange('login_bg_gradient_from', e.target.value)}
                      className="flex-1 min-w-0 p-2 rounded-lg border border-gray-300 font-mono text-xs"
                    />
                  </div>
                </div>

                <div>
                  <label className="block font-bold text-gray-700 mb-1">Gradient Mid Color</label>
                  <div className="flex items-center gap-2">
                    <input
                      type="color"
                      value={settings.login_bg_gradient_via || '#022c22'}
                      onChange={(e) => handleChange('login_bg_gradient_via', e.target.value)}
                      className="w-9 h-9 rounded border border-gray-300 cursor-pointer p-0.5"
                    />
                    <input
                      type="text"
                      value={settings.login_bg_gradient_via || '#022c22'}
                      onChange={(e) => handleChange('login_bg_gradient_via', e.target.value)}
                      className="flex-1 min-w-0 p-2 rounded-lg border border-gray-300 font-mono text-xs"
                    />
                  </div>
                </div>

                <div>
                  <label className="block font-bold text-gray-700 mb-1">Gradient End Color</label>
                  <div className="flex items-center gap-2">
                    <input
                      type="color"
                      value={settings.login_bg_gradient_to || '#030712'}
                      onChange={(e) => handleChange('login_bg_gradient_to', e.target.value)}
                      className="w-9 h-9 rounded border border-gray-300 cursor-pointer p-0.5"
                    />
                    <input
                      type="text"
                      value={settings.login_bg_gradient_to || '#030712'}
                      onChange={(e) => handleChange('login_bg_gradient_to', e.target.value)}
                      className="flex-1 min-w-0 p-2 rounded-lg border border-gray-300 font-mono text-xs"
                    />
                  </div>
                </div>

                <div>
                  <label className="block font-bold text-gray-700 mb-1">Ambient Glow Orb</label>
                  <div className="flex items-center gap-2">
                    <input
                      type="color"
                      value={settings.login_glow_color || '#047857'}
                      onChange={(e) => handleChange('login_glow_color', e.target.value)}
                      className="w-9 h-9 rounded border border-gray-300 cursor-pointer p-0.5"
                    />
                    <input
                      type="text"
                      value={settings.login_glow_color || '#047857'}
                      onChange={(e) => handleChange('login_glow_color', e.target.value)}
                      className="flex-1 min-w-0 p-2 rounded-lg border border-gray-300 font-mono text-xs"
                    />
                  </div>
                </div>
              </div>

              {/* Typography Colors */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2 border-t border-gray-100">
                <div>
                  <label className="block font-bold text-gray-700 mb-1">Title Text Color</label>
                  <div className="flex items-center gap-2">
                    <input
                      type="color"
                      value={settings.login_title_color || '#ffffff'}
                      onChange={(e) => handleChange('login_title_color', e.target.value)}
                      className="w-9 h-9 rounded border border-gray-300 cursor-pointer p-0.5"
                    />
                    <input
                      type="text"
                      value={settings.login_title_color || '#ffffff'}
                      onChange={(e) => handleChange('login_title_color', e.target.value)}
                      className="flex-1 min-w-0 p-2 rounded-lg border border-gray-300 font-mono text-xs"
                    />
                  </div>
                </div>

                <div>
                  <label className="block font-bold text-gray-700 mb-1">Quote Text Color</label>
                  <div className="flex items-center gap-2">
                    <input
                      type="color"
                      value={settings.login_quote_color || '#a7f3d0'}
                      onChange={(e) => handleChange('login_quote_color', e.target.value)}
                      className="w-9 h-9 rounded border border-gray-300 cursor-pointer p-0.5"
                    />
                    <input
                      type="text"
                      value={settings.login_quote_color || '#a7f3d0'}
                      onChange={(e) => handleChange('login_quote_color', e.target.value)}
                      className="flex-1 min-w-0 p-2 rounded-lg border border-gray-300 font-mono text-xs"
                    />
                  </div>
                </div>

                <div>
                  <label className="block font-bold text-gray-700 mb-1">Quote Left Border Accent</label>
                  <div className="flex items-center gap-2">
                    <input
                      type="color"
                      value={settings.login_quote_border_color || '#10b981'}
                      onChange={(e) => handleChange('login_quote_border_color', e.target.value)}
                      className="w-9 h-9 rounded border border-gray-300 cursor-pointer p-0.5"
                    />
                    <input
                      type="text"
                      value={settings.login_quote_border_color || '#10b981'}
                      onChange={(e) => handleChange('login_quote_border_color', e.target.value)}
                      className="flex-1 min-w-0 p-2 rounded-lg border border-gray-300 font-mono text-xs"
                    />
                  </div>
                </div>

                <div>
                  <label className="block font-bold text-gray-700 mb-1">Description Text Color</label>
                  <div className="flex items-center gap-2">
                    <input
                      type="color"
                      value={settings.login_description_color || '#9ca3af'}
                      onChange={(e) => handleChange('login_description_color', e.target.value)}
                      className="w-9 h-9 rounded border border-gray-300 cursor-pointer p-0.5"
                    />
                    <input
                      type="text"
                      value={settings.login_description_color || '#9ca3af'}
                      onChange={(e) => handleChange('login_description_color', e.target.value)}
                      className="flex-1 min-w-0 p-2 rounded-lg border border-gray-300 font-mono text-xs"
                    />
                  </div>
                </div>

                <div>
                  <label className="block font-bold text-gray-700 mb-1">Brand Title Color</label>
                  <div className="flex items-center gap-2">
                    <input
                      type="color"
                      value={settings.login_brand_title_color || '#ffffff'}
                      onChange={(e) => handleChange('login_brand_title_color', e.target.value)}
                      className="w-9 h-9 rounded border border-gray-300 cursor-pointer p-0.5"
                    />
                    <input
                      type="text"
                      value={settings.login_brand_title_color || '#ffffff'}
                      onChange={(e) => handleChange('login_brand_title_color', e.target.value)}
                      className="flex-1 min-w-0 p-2 rounded-lg border border-gray-300 font-mono text-xs"
                    />
                  </div>
                </div>

                <div>
                  <label className="block font-bold text-gray-700 mb-1">Brand Subtitle Color</label>
                  <div className="flex items-center gap-2">
                    <input
                      type="color"
                      value={settings.login_brand_subtitle_color || '#34d399'}
                      onChange={(e) => handleChange('login_brand_subtitle_color', e.target.value)}
                      className="w-9 h-9 rounded border border-gray-300 cursor-pointer p-0.5"
                    />
                    <input
                      type="text"
                      value={settings.login_brand_subtitle_color || '#34d399'}
                      onChange={(e) => handleChange('login_brand_subtitle_color', e.target.value)}
                      className="flex-1 min-w-0 p-2 rounded-lg border border-gray-300 font-mono text-xs"
                    />
                  </div>
                </div>
              </div>
            </Card>

            {/* Session Security & Inactivity Timeout */}
            <Card className="p-6 bg-white border-gray-200 space-y-4">
              <h2 className="text-base font-bold text-gray-900 border-b border-gray-100 pb-3 flex items-center gap-2">
                <Clock className="w-5 h-5 text-emerald-700" />
                Session Security, Inactivity & Browser Close Policies
              </h2>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-gray-700 font-bold mb-1">
                    Automatic Inactivity Logout Threshold (Minutes)
                  </label>
                  <div className="flex items-center gap-2">
                    <input
                      type="number"
                      min={5}
                      max={720}
                      value={settings.session_inactivity_timeout_minutes || '60'}
                      onChange={(e) => handleChange('session_inactivity_timeout_minutes', e.target.value)}
                      className="w-full p-2.5 rounded-lg border border-gray-300 text-xs font-bold focus:ring-1 focus:ring-emerald-600"
                    />
                    <span className="text-gray-500 font-bold text-xs whitespace-nowrap">Minutes (Default: 60)</span>
                  </div>
                  <p className="text-[11px] text-gray-500 mt-1">
                    If no keyboard, mouse, or touch activity is detected within this period, the system logs the user out.
                  </p>
                </div>

                <ToggleSwitch
                  label="Auto-Logout on Browser / Tab Close"
                  description="Automatically end user session credentials whenever the browser window or all tabs are closed."
                  checked={isChecked('session_logout_on_browser_close', true)}
                  onChange={(val) => handleToggle('session_logout_on_browser_close', val)}
                />
              </div>
            </Card>

            {/* Real-Time Live Preview of the Sign In Left Column */}
            <Card className="p-6 bg-white border-gray-200 space-y-4">
              <div className="flex items-center justify-between border-b border-gray-100 pb-2">
                <h3 className="text-sm font-bold text-gray-900 flex items-center gap-1.5">
                  <Eye className="w-4 h-4 text-emerald-700" />
                  Live Left Column Preview (Updates Instantly in Real Time)
                </h3>
                <span className="text-[11px] text-gray-400">
                  Exact preview of what visitors see on /login
                </span>
              </div>

              <div className="max-w-xl mx-auto rounded-2xl overflow-hidden shadow-xl border border-gray-300">
                <div
                  className="p-8 text-white relative overflow-hidden"
                  style={{
                    background: `linear-gradient(135deg, ${settings.login_bg_gradient_from || '#064e3b'} 0%, ${settings.login_bg_gradient_via || '#022c22'} 50%, ${settings.login_bg_gradient_to || '#030712'} 100%)`,
                  }}
                >
                  <div
                    className="absolute top-0 right-0 w-64 h-64 rounded-full blur-2xl pointer-events-none"
                    style={{
                      backgroundColor: settings.login_glow_color || '#047857',
                      opacity: 0.2,
                    }}
                  ></div>

                  {/* Brand Header */}
                  <div className="flex flex-wrap items-center gap-3">
                    <div className="w-9 h-9 bg-white/95 rounded-lg p-1 flex-shrink-0 flex items-center justify-center">
                      <img
                        src={settings.login_top_logo_url || '/logo/logo.png'}
                        alt="Logo"
                        className="w-full h-full object-contain"
                        onError={(e) => {
                          e.currentTarget.src = '/logo/logo.png';
                        }}
                      />
                    </div>
                    <div>
                      <span
                        className="font-extrabold text-sm block"
                        style={{ color: settings.login_brand_title_color || '#ffffff' }}
                      >
                        {settings.login_brand_title || settings.organization_name || 'LEARN STUDY CENTER'}
                      </span>
                      <span
                        className="text-[10px] font-bold uppercase tracking-wider block"
                        style={{ color: settings.login_brand_subtitle_color || '#34d399' }}
                      >
                        {settings.login_brand_subtitle || settings.system_name || 'LSC ExamHub'}
                      </span>
                    </div>
                  </div>

                  {/* Body Content */}
                  <div className="my-6 space-y-4">
                    {isChecked('login_show_main_logo', true) && (
                      <div className="w-16 h-16 bg-white/15 rounded-xl p-2 border border-white/25 flex items-center justify-center">
                        <img
                          src={settings.login_main_logo_url || '/logo/logo.png'}
                          alt="Main Logo"
                          className="w-full h-full object-contain drop-shadow"
                          onError={(e) => {
                            e.currentTarget.src = '/logo/logo.png';
                          }}
                        />
                      </div>
                    )}

                    <h3
                      className="text-lg font-extrabold leading-snug"
                      style={{ color: settings.login_title_color || '#ffffff' }}
                    >
                      {settings.login_title || 'Unified Portal for Students, Teachers & Examination Officers'}
                    </h3>

                    {isChecked('login_show_quote', true) && (
                      <blockquote
                        className="border-l-4 pl-3 text-xs italic font-serif leading-relaxed"
                        style={{
                          color: settings.login_quote_color || '#a7f3d0',
                          borderLeftColor: settings.login_quote_border_color || '#10b981',
                        }}
                      >
                        &quot;{settings.login_quote || 'Your education is an investment in yourself and your future.'}&quot;
                      </blockquote>
                    )}

                    <p
                      className="text-[11px] leading-relaxed"
                      style={{ color: settings.login_description_color || '#9ca3af' }}
                    >
                      {settings.login_description || 'Log in using your registered Student ID or email address.'}
                    </p>
                  </div>

                  {/* Test Accounts Section in Preview */}
                  {isChecked('login_show_dev_accounts', false) ? (
                    <div className="pt-4 border-t border-white/15">
                      <div className="flex items-center justify-between mb-2">
                        <span className="text-[10px] font-bold text-emerald-300 uppercase tracking-wider flex items-center gap-1">
                          <ShieldCheck className="w-3 h-3" />
                          <span>Development Test Accounts</span>
                        </span>
                        <span className="text-[9px] px-1.5 py-0.5 rounded bg-white/10 text-emerald-200 border border-white/10">
                          Toggle Button Enabled
                        </span>
                      </div>
                      <div className="flex flex-wrap gap-1.5 text-[10px]">
                        <span className="px-2 py-0.5 rounded bg-white/10 border border-white/10 text-white">🎓 Student</span>
                        <span className="px-2 py-0.5 rounded bg-emerald-600/50 border border-emerald-400/40 text-white">⚙️ Admin</span>
                        <span className="px-2 py-0.5 rounded bg-purple-600/50 border border-purple-400/40 text-white">👑 Super Admin</span>
                        <span className="px-2 py-0.5 rounded bg-blue-600/50 border border-blue-400/40 text-white">📋 Controller</span>
                      </div>
                    </div>
                  ) : (
                    <div className="pt-3 border-t border-white/10 text-[10px] text-white/40 italic">
                      [Developer Test Accounts Section is completely REMOVED / HIDDEN from the portal]
                    </div>
                  )}
                </div>
              </div>
            </Card>
          </div>
        )}

        {/* ============================================================ */}
        {/* TAB 8: EXAMS / PAYMENTS / SYSTEM RULES */}
        {/* ============================================================ */}
        {activeTab === 'system' && (
          <div className="space-y-6 text-xs">
            {/* Examination Policies */}
            <Card className="p-6 bg-white border-gray-200 space-y-4">
              <h2 className="text-base font-bold text-gray-900 border-b border-gray-100 pb-3">
                Examination Policies & Anti-Cheat Thresholds
              </h2>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-gray-700 font-bold mb-1">Default Passing Percentage (%)</label>
                  <input
                    type="number"
                    min={1}
                    max={100}
                    value={settings.default_passing_percentage}
                    onChange={(e) => handleChange('default_passing_percentage', e.target.value)}
                    className="w-full p-2.5 rounded-lg border border-gray-300 text-xs focus:ring-1 focus:ring-emerald-600"
                  />
                </div>

                <div>
                  <label className="block text-gray-700 font-bold mb-1">
                    Max Allowed Tab Switch Violations
                  </label>
                  <select
                    value={settings.max_tab_switches_allowed}
                    onChange={(e) => handleChange('max_tab_switches_allowed', e.target.value)}
                    className="w-full p-2.5 rounded-lg border border-gray-300 text-xs focus:ring-1 focus:ring-emerald-600"
                  >
                    <option value="1">1 Tab Switch (Strict / Immediate Disqualification)</option>
                    <option value="2">2 Tab Switches</option>
                    <option value="3">3 Tab Switches (Default Standard)</option>
                    <option value="5">5 Tab Switches (Lenient)</option>
                    <option value="999">Unlimited (Disable Auto-Termination)</option>
                  </select>
                </div>

                <div className="md:col-span-2 grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2">
                  <ToggleSwitch
                    label="Fullscreen Lockdown"
                    description="Force students into browser fullscreen mode before starting."
                    checked={isChecked('strict_fullscreen_required')}
                    onChange={(val) => handleToggle('strict_fullscreen_required', val)}
                  />
                  <ToggleSwitch
                    label="Instant MCQ Results"
                    description="Publish automated evaluation scores immediately upon submit."
                    checked={isChecked('instant_mcq_results')}
                    onChange={(val) => handleToggle('instant_mcq_results', val)}
                  />
                  <ToggleSwitch
                    label="Retake Appeals"
                    description="Allow students to submit structured appeals for extra attempts."
                    checked={isChecked('allow_retake_requests')}
                    onChange={(val) => handleToggle('allow_retake_requests', val)}
                  />
                </div>
              </div>
            </Card>

            {/* UPI & Payments */}
            <Card className="p-6 bg-white border-gray-200 space-y-4">
              <h2 className="text-base font-bold text-gray-900 border-b border-gray-100 pb-3">
                Institutional Manual Payment & UPI Configuration
              </h2>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-gray-700 font-bold mb-1">Official UPI ID / VPA</label>
                  <input
                    type="text"
                    value={settings.payment_upi_id || settings.upi_id}
                    onChange={(e) => {
                      handleChange('upi_id', e.target.value);
                      handleChange('payment_upi_id', e.target.value);
                    }}
                    className="w-full p-2.5 rounded-lg border border-gray-300 text-xs font-mono focus:ring-1 focus:ring-emerald-600"
                  />
                </div>

                <div>
                  <label className="block text-gray-700 font-bold mb-1">UPI Account Holder Name</label>
                  <input
                    type="text"
                    value={settings.payment_account_name || settings.upi_account_name}
                    onChange={(e) => {
                      handleChange('upi_account_name', e.target.value);
                      handleChange('payment_account_name', e.target.value);
                    }}
                    className="w-full p-2.5 rounded-lg border border-gray-300 text-xs focus:ring-1 focus:ring-emerald-600"
                  />
                </div>

                <div className="md:col-span-2 grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                  <ToggleSwitch
                    label="Dynamic Auto-Amount UPI QR"
                    description="Turn ON to generate live QR codes pre-filled with the selected course & subscription fee; turn OFF to use your uploaded static QR image."
                    checked={isChecked('payment_dynamic_qr_enabled')}
                    onChange={(val) => handleToggle('payment_dynamic_qr_enabled', val)}
                  />
                  <ToggleSwitch
                    label="Show Payment QR Code"
                    description="Turn ON to display the active QR code (dynamic or static) during student admission & subscription payments."
                    checked={isChecked('payment_qr_code_enabled')}
                    onChange={(val) => handleToggle('payment_qr_code_enabled', val)}
                  />
                </div>

                <div className="md:col-span-2">
                  <label className="block text-gray-700 font-bold mb-1">
                    Instructions for Offline / UPI Fee Submission
                  </label>
                  <textarea
                    rows={3}
                    value={settings.payment_instructions}
                    onChange={(e) => handleChange('payment_instructions', e.target.value)}
                    className="w-full p-2.5 rounded-lg border border-gray-300 text-xs focus:ring-1 focus:ring-emerald-600"
                  />
                </div>
              </div>
            </Card>

            {/* Automated Email (SMTP) & WhatsApp API Gateway */}
            <Card className="p-6 bg-white border-gray-200 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-gray-100 pb-3">
                <div>
                  <h2 className="text-base font-bold text-gray-900">
                    Automated Email (SMTP) &amp; WhatsApp Webhook Dispatch (Optional)
                  </h2>
                  <p className="text-[11px] text-gray-500 mt-0.5">
                    Configure private server SMTP credentials to dispatch certificates automatically without opening Gmail/Mail. Credentials remain strictly hidden from public endpoints.
                  </p>
                </div>
                <span className="text-[10px] font-bold px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200">
                  Private Server Config
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div>
                  <label className="block text-gray-700 font-bold mb-1">SMTP Host</label>
                  <input
                    type="text"
                    placeholder="e.g. smtp.hostinger.com"
                    value={settings.smtp_host || ''}
                    onChange={(e) => handleChange('smtp_host', e.target.value)}
                    className="w-full p-2.5 rounded-lg border border-gray-300 text-xs font-mono focus:ring-1 focus:ring-emerald-600"
                  />
                </div>
                <div>
                  <label className="block text-gray-700 font-bold mb-1">SMTP Port</label>
                  <input
                    type="number"
                    placeholder="465 or 587"
                    value={settings.smtp_port || ''}
                    onChange={(e) => handleChange('smtp_port', e.target.value)}
                    className="w-full p-2.5 rounded-lg border border-gray-300 text-xs font-mono focus:ring-1 focus:ring-emerald-600"
                  />
                </div>
                <div>
                  <label className="block text-gray-700 font-bold mb-1">TLS / SSL Security</label>
                  <select
                    value={settings.smtp_secure || 'false'}
                    onChange={(e) => handleChange('smtp_secure', e.target.value)}
                    className="w-full p-2.5 rounded-lg border border-gray-300 text-xs bg-white focus:ring-1 focus:ring-emerald-600"
                  >
                    <option value="false">STARTTLS / Standard (Port 587)</option>
                    <option value="true">Implicit SSL/TLS (Port 465)</option>
                  </select>
                </div>

                <div>
                  <label className="block text-gray-700 font-bold mb-1">SMTP Username</label>
                  <input
                    type="text"
                    placeholder="e.g. certificates@yourdomain.com"
                    value={settings.smtp_user || ''}
                    onChange={(e) => handleChange('smtp_user', e.target.value)}
                    className="w-full p-2.5 rounded-lg border border-gray-300 text-xs focus:ring-1 focus:ring-emerald-600"
                  />
                </div>
                <div>
                  <label className="block text-gray-700 font-bold mb-1">SMTP Password / App Key</label>
                  <input
                    type="password"
                    autoComplete="new-password"
                    placeholder="Stored encrypted/private on server"
                    value={settings.smtp_pass || ''}
                    onChange={(e) => handleChange('smtp_pass', e.target.value)}
                    className="w-full p-2.5 rounded-lg border border-gray-300 text-xs focus:ring-1 focus:ring-emerald-600"
                  />
                </div>
                <div>
                  <label className="block text-gray-700 font-bold mb-1">From Email Address</label>
                  <input
                    type="email"
                    placeholder="e.g. Learn Study Center <noreply@domain.com>"
                    value={settings.smtp_from || ''}
                    onChange={(e) => handleChange('smtp_from', e.target.value)}
                    className="w-full p-2.5 rounded-lg border border-gray-300 text-xs focus:ring-1 focus:ring-emerald-600"
                  />
                </div>

                <div className="md:col-span-2">
                  <label className="block text-gray-700 font-bold mb-1">WhatsApp Webhook / Cloud API URL (Optional)</label>
                  <input
                    type="url"
                    placeholder="https://your-whatsapp-gateway.example/send"
                    value={settings.whatsapp_webhook_url || ''}
                    onChange={(e) => handleChange('whatsapp_webhook_url', e.target.value)}
                    className="w-full p-2.5 rounded-lg border border-gray-300 text-xs font-mono focus:ring-1 focus:ring-emerald-600"
                  />
                </div>
                <div>
                  <label className="block text-gray-700 font-bold mb-1">WhatsApp API Bearer Token</label>
                  <input
                    type="password"
                    autoComplete="new-password"
                    placeholder="Optional bearer token"
                    value={settings.whatsapp_api_token || ''}
                    onChange={(e) => handleChange('whatsapp_api_token', e.target.value)}
                    className="w-full p-2.5 rounded-lg border border-gray-300 text-xs focus:ring-1 focus:ring-emerald-600"
                  />
                </div>
              </div>
            </Card>

            {/* System Access & Maintenance */}
            <Card className="p-6 bg-white border-gray-200 space-y-4">
              <h2 className="text-base font-bold text-gray-900 border-b border-gray-100 pb-3">
                System Access & Maintenance Control
              </h2>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <ToggleSwitch
                  label="Student Registration"
                  description="Allow new students to register accounts on the public portal."
                  checked={isChecked('allow_student_registration')}
                  onChange={(val) => handleToggle('allow_student_registration', val)}
                />
                <ToggleSwitch
                  label="Maintenance Mode"
                  description="Temporarily lock student examination engines during upgrades."
                  checked={isChecked('maintenance_mode', false)}
                  onChange={(val) => handleToggle('maintenance_mode', val)}
                />
              </div>
            </Card>

            {/* Instant Live System, Exam Rules & Portal State Preview */}
            <Card className="p-4 bg-white border-emerald-200 shadow-sm space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Shield className="w-4 h-4 text-emerald-700" />
                  <h3 className="font-bold text-gray-900">Instant Live System &amp; Rules Preview</h3>
                </div>
                <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                  Updates live
                </span>
              </div>
              <div className="rounded-xl border border-gray-200 bg-gray-50 p-3 space-y-2.5 text-[11px]">
                {isChecked('maintenance_mode', false) && (
                  <div className="p-2.5 rounded-lg bg-red-50 border border-red-300 text-red-800 font-semibold">
                    Maintenance Mode Active — Student portal login and exams are temporarily paused.
                  </div>
                )}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  <div className="p-2 rounded-lg bg-white border border-gray-200">
                    <p className="text-[10px] text-gray-500">Default Pass %</p>
                    <p className="font-bold text-gray-900">{settings.default_passing_percentage || '40'}%</p>
                  </div>
                  <div className="p-2 rounded-lg bg-white border border-gray-200">
                    <p className="text-[10px] text-gray-500">Max Tab Switches</p>
                    <p className="font-bold text-gray-900">{settings.max_tab_switches_allowed || '3'}</p>
                  </div>
                  <div className="p-2 rounded-lg bg-white border border-gray-200">
                    <p className="text-[10px] text-gray-500">Fullscreen Lock</p>
                    <p className="font-bold text-gray-900">{isChecked('strict_fullscreen_required') ? 'Required' : 'Optional'}</p>
                  </div>
                  <div className="p-2 rounded-lg bg-white border border-gray-200">
                    <p className="text-[10px] text-gray-500">Public Registration</p>
                    <p className="font-bold text-gray-900">{isChecked('allow_student_registration') ? 'Open' : 'Closed'}</p>
                  </div>
                </div>
                <div className="p-2.5 rounded-lg bg-white border border-gray-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <p className="font-bold text-gray-900">
                      UPI Checkout Card: {settings.payment_account_name || settings.upi_account_name || 'Organization Account'}
                      {' • '}
                      <span className="text-emerald-700">
                        {isChecked('payment_qr_code_enabled')
                          ? (isChecked('payment_dynamic_qr_enabled') ? 'Dynamic Auto-Amount QR ON' : 'Static Uploaded QR Active')
                          : 'QR Hidden'}
                      </span>
                    </p>
                    <p className="text-[10px] text-gray-600">{settings.payment_instructions || 'Students follow manual verification instructions shown at checkout.'}</p>
                  </div>
                  <span className="font-mono text-xs font-bold text-emerald-700 bg-emerald-50 px-2.5 py-1 rounded border border-emerald-200">
                    {settings.payment_upi_id || settings.upi_id || 'No UPI ID set'}
                  </span>
                </div>
              </div>
            </Card>
          </div>
        )}

        {/* Bottom Save Action Bar (Clears Mobile Bottom Nav Dock cleanly) */}
        <div className="sticky bottom-[4.25rem] md:bottom-3 z-20 flex flex-wrap items-center justify-between gap-2.5 sm:gap-3 rounded-xl border border-gray-200 bg-white md:bg-white/95 md:backdrop-blur px-3.5 sm:px-4 py-2.5 sm:py-3 shadow-md">
          <p className="text-xs text-gray-600">
            Click <strong>Save All Changes</strong> to publish your updates live to the public website.
          </p>
          <div className="flex flex-wrap items-center gap-2">
            {saveError && (
              <span className="flex items-center gap-1.5 text-xs font-bold text-red-700 bg-red-50 px-3 py-1.5 rounded-lg border border-red-200">
                <X className="w-4 h-4" />
                {saveError}
              </span>
            )}
            {savedSuccess && (
              <span className="flex items-center gap-1.5 text-xs font-bold text-emerald-700 bg-emerald-50 px-3 py-1.5 rounded-lg border border-emerald-200">
                <CheckCircle2 className="w-4 h-4" />
                Settings Saved Live!
              </span>
            )}
            <Button type="submit" size="sm" loading={saving} className="flex items-center gap-1.5 shadow-sm">
              <Save className="w-4 h-4" />
              Save All Changes
            </Button>
          </div>
        </div>
      </form>

      <ConfirmModal
        isOpen={resetConfirmOpen}
        onClose={() => setResetConfirmOpen(false)}
        onConfirm={handleConfirmResetDefaults}
        title="Reset Settings to Factory Defaults"
        message="Reset all theme colors, texts, and toggles back to factory defaults? You can still review before clicking Save All Changes."
        confirmLabel="Reset Defaults"
        tone="warning"
      />
    </div>
  );
}
