// ============================================================
// LSC ExamHub - Student Notifications Center
// ============================================================

'use client';

import React, { useState, useEffect } from 'react';
import api from '../../../lib/api';
import notify from '../../../lib/notify';
import Card from '../../../components/ui/Card';
import Button from '../../../components/ui/Button';
import Badge from '../../../components/ui/Badge';
import { ResultListSkeleton } from '../../../components/ui/Skeleton';
import { Bell, CheckCheck } from 'lucide-react';

export default function StudentNotificationsPage() {
  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(true);

  const loadNotifications = async () => {
    try {
      const res = await api.get('/notifications');
      if (res.success && res.data) {
        setNotifications(res.data.notifications || []);
        setUnreadCount(res.data.unreadCount || 0);
      }
    } catch (err) {
      console.error('Failed to load notifications:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadNotifications();
  }, []);

  const handleMarkAllRead = async () => {
    const prevNotifications = notifications;
    const prevUnread = unreadCount;
    // Optimistic update (0ms feedback)
    setNotifications((curr) => curr.map((item) => ({ ...item, isRead: true })));
    setUnreadCount(0);
    try {
      await api.post('/notifications/read-all');
      notify.success('All notifications marked as read.');
    } catch (err) {
      // Rollback on server rejection
      setNotifications(prevNotifications);
      setUnreadCount(prevUnread);
      notify.error(err?.message || 'Unable to mark notifications read. Changes reverted.');
    }
  };

  const handleMarkRead = async (id) => {
    const prevNotifications = notifications;
    const prevUnread = unreadCount;
    // Optimistic update
    setNotifications((curr) => curr.map((item) => (item.id === id ? { ...item, isRead: true } : item)));
    setUnreadCount((c) => Math.max(0, c - 1));
    try {
      await api.post(`/notifications/${id}/read`);
      notify.success('Notification marked as read.');
    } catch (err) {
      // Rollback on server rejection
      setNotifications(prevNotifications);
      setUnreadCount(prevUnread);
      notify.error(err?.message || 'Could not update notification status. Reverted.');
    }
  };

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 tracking-tight">Notification Center</h1>
          <p className="text-xs text-gray-500 mt-0.5">
            System updates, exam assignment notices, and payment verifications
          </p>
        </div>

        {unreadCount > 0 && (
          <Button variant="outline" size="sm" onClick={handleMarkAllRead}>
            <CheckCheck className="w-4 h-4 mr-1.5" />
            Mark All Read
          </Button>
        )}
      </div>

      {loading ? (
        <ResultListSkeleton count={4} />
      ) : notifications.length === 0 ? (
        <Card className="text-center py-12 bg-white">
          <Bell className="w-10 h-10 text-gray-300 mx-auto mb-2" />
          <p className="text-sm font-semibold text-gray-800">You&apos;re All Caught Up</p>
          <p className="text-xs text-gray-500 mt-0.5">No new notifications in your mailbox.</p>
        </Card>
      ) : (
        <div className="space-y-3">
          {notifications.map((n) => (
            <Card
              key={n.id}
              className={`p-4 border transition-all ${
                !n.isRead ? 'bg-emerald-50/40 border-emerald-200 shadow-xs' : 'bg-white border-gray-200'
              }`}
            >
              <div className="flex items-start justify-between gap-4">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <Badge variant={n.type === 'SUCCESS' ? 'success' : n.type === 'WARNING' ? 'warning' : 'info'} size="sm">
                      {n.type}
                    </Badge>
                    <span className="text-xs font-bold text-gray-900">{n.title}</span>
                  </div>
                  <p className="text-xs text-gray-600 leading-relaxed">{n.message}</p>
                  <span className="text-[10px] text-gray-400 block pt-1">
                    {new Date(n.createdAt).toLocaleString()}
                  </span>
                </div>

                {!n.isRead && (
                  <button
                    onClick={() => handleMarkRead(n.id)}
                    className="text-[11px] font-semibold text-emerald-700 hover:underline flex-shrink-0"
                  >
                    Mark Read
                  </button>
                )}
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
