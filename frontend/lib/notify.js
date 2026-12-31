// ============================================================
// LSC ExamHub - Centralized Non-Blocking Notification Utility
// Replaces blocking browser alert() dialogs with accessible
// branded banners rendered via ToastHost.
// ============================================================

const listeners = new Set();
let nextToastId = 1;

function inferTone(message) {
  const s = String(message || '').toLowerCase();
  if (
    /\b(fail|failed|error|invalid|denied|cannot|blocked|rejected|unauthorized|violation|unable|mismatch|corrupt)\b/.test(s)
  ) {
    return 'error';
  }
  if (
    /\b(please|must|required|select|enter|provide|cannot exceed|cannot be greater|already)\b/.test(s)
  ) {
    return 'warning';
  }
  if (
    /\b(success|successfully|saved|created|updated|deleted|uploaded|approved|verified|issued|submitted|processed|copied|sent|done)\b/.test(s)
  ) {
    return 'success';
  }
  return 'info';
}

export function subscribeNotifications(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function emitNotification(message, toneOrOptions = {}) {
  const text = String(message || '').trim();
  if (!text) return null;

  const opts =
    typeof toneOrOptions === 'string'
      ? { tone: toneOrOptions }
      : (toneOrOptions || {});

  const item = {
    id: `lsc-toast-${nextToastId++}`,
    message: text,
    tone: opts.tone || inferTone(text),
    title: opts.title || '',
    durationMs: opts.persistent ? 0 : (opts.durationMs || 5500),
    createdAt: Date.now(),
  };

  listeners.forEach((fn) => {
    try {
      fn({ type: 'ADD', item });
    } catch (_) {
      // Ignore individual subscriber errors
    }
  });

  return item.id;
}

export function dismissNotification(id) {
  listeners.forEach((fn) => {
    try {
      fn({ type: 'REMOVE', id });
    } catch (_) {
      // Ignore subscriber errors
    }
  });
}

export function notify(message, toneOrOptions) {
  return emitNotification(message, toneOrOptions);
}

notify.success = (message, opts = {}) => emitNotification(message, { ...opts, tone: 'success' });
notify.error = (message, opts = {}) => emitNotification(message, { ...opts, tone: 'error', durationMs: opts.durationMs || 7000 });
notify.warning = (message, opts = {}) => emitNotification(message, { ...opts, tone: 'warning', durationMs: opts.durationMs || 6500 });
notify.info = (message, opts = {}) => emitNotification(message, { ...opts, tone: 'info' });
notify.dismiss = dismissNotification;

export default notify;
