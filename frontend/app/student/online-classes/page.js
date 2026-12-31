// ============================================================
// LSC ExamHub - Student Online Live Classes Portal
// Displays Scheduled Classes & Unlocks Join Link Exactly When
// Configured Pre-Class Time Remains (Default: 5 Minutes)
// ============================================================

'use client';

import React, { useState, useEffect, useCallback } from 'react';
import api from '../../../lib/api';
import Card from '../../../components/ui/Card';
import Badge from '../../../components/ui/Badge';
import Button from '../../../components/ui/Button';
import { isSafeUrlForUse } from '../../../lib/linkSafety';
import {
  Video,
  Calendar,
  Clock,
  Lock,
  ExternalLink,
  BookOpen,
  User,
  Timer,
  RefreshCw,
  Layers,
} from 'lucide-react';

function formatCountdown(totalSeconds) {
  if (totalSeconds <= 0) return '00s';
  const days = Math.floor(totalSeconds / 86400);
  const hrs = Math.floor((totalSeconds % 86400) / 3600);
  const mins = Math.floor((totalSeconds % 3600) / 60);
  const secs = totalSeconds % 60;
  if (days > 0) return `${days}d ${hrs}h ${mins}m`;
  if (hrs > 0) return `${hrs}h ${mins}m ${secs}s`;
  if (mins > 0) return `${mins}m ${secs}s`;
  return `${secs}s`;
}

export default function StudentOnlineClassesPage() {
  const [classes, setClasses] = useState([]);
  const [loading, setLoading] = useState(true);
  const [nowMs, setNowMs] = useState(Date.now());
  const [serverOffsetMs, setServerOffsetMs] = useState(0);

  const loadClasses = useCallback(async () => {
    try {
      const res = await api.get('/online-classes');
      if (res?.success && Array.isArray(res.data)) {
        setClasses(res.data);
        if (res.data[0]?.serverNow) {
          setServerOffsetMs(new Date(res.data[0].serverNow).getTime() - Date.now());
        }
      }
    } catch (err) {
      console.error('Failed to load online classes:', err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadClasses();
  }, [loadClasses]);

  const lastUnlockFetchRef = React.useRef(0);

  // 1-second live countdown tick + throttled auto-refresh when a class reaches its unlock boundary
  useEffect(() => {
    const timer = setInterval(() => {
      const adjustedNow = Date.now() + serverOffsetMs;
      setNowMs(adjustedNow);

      const needsFetch = classes.some(
        (c) =>
          c.status === 'SCHEDULED' &&
          !c.meetingLink &&
          c.unlockAt &&
          adjustedNow >= new Date(c.unlockAt).getTime() &&
          adjustedNow <= new Date(c.endAt).getTime()
      );
      if (needsFetch && Date.now() - lastUnlockFetchRef.current >= 10000) {
        lastUnlockFetchRef.current = Date.now();
        loadClasses();
      }
    }, 1000);

    return () => clearInterval(timer);
  }, [classes, serverOffsetMs, loadClasses]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 tracking-tight flex items-center gap-2">
            <Video className="w-6 h-6 text-emerald-700" />
            Online Live Classes
          </h1>
          <p className="text-xs text-gray-500 mt-0.5">
            Join scheduled live classes directly here. The join link becomes clickable automatically when the scheduled pre-class window begins.
          </p>
        </div>

        <Button variant="outline" size="sm" onClick={loadClasses}>
          <RefreshCw className="w-3.5 h-3.5 mr-1.5" />
          Refresh Schedule
        </Button>
      </div>

      {loading ? (
        <div className="py-16 text-center text-xs text-gray-400">Loading scheduled live classes...</div>
      ) : classes.length === 0 ? (
        <Card className="p-12 text-center border-gray-200 bg-white">
          <Video className="w-10 h-10 text-gray-300 mx-auto mb-2" />
          <p className="font-bold text-sm text-gray-800">No Online Classes Scheduled</p>
          <p className="text-xs text-gray-500 mt-1">
            When your instructor or administrator schedules an online class, it will appear here with a live countdown.
          </p>
        </Card>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {classes.map((cls) => {
            const unlockAtMs = cls.unlockAt ? new Date(cls.unlockAt).getTime() : 0;
            const endAtMs = cls.endAt ? new Date(cls.endAt).getTime() : 0;
            const schedAtMs = new Date(cls.scheduledAt).getTime();

            const isEnded = cls.status === 'COMPLETED' || nowMs > endAtMs;
            const isInWindow = cls.status === 'SCHEDULED' && nowMs >= unlockAtMs && nowMs <= endAtMs;
            const isLiveNow = cls.status === 'SCHEDULED' && nowMs >= schedAtMs && nowMs <= endAtMs;
            const secsUntilUnlock = Math.max(0, Math.ceil((unlockAtMs - nowMs) / 1000));
            const unlockMins = cls.unlockBeforeMinutes ?? 5;

            return (
              <Card key={cls.id} className="p-5 bg-white border-gray-200 flex flex-col justify-between space-y-4">
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <Badge
                      variant={isLiveNow ? 'success' : isInWindow ? 'success' : isEnded ? 'default' : 'warning'}
                      size="sm"
                    >
                      {isLiveNow
                        ? 'LIVE NOW'
                        : isInWindow
                        ? 'LINK READY TO JOIN'
                        : isEnded
                        ? 'CLASS ENDED'
                        : 'UPCOMING'}
                    </Badge>
                    <span className="text-[11px] font-semibold text-purple-800 bg-purple-50 px-2.5 py-0.5 rounded-full border border-purple-200 flex items-center gap-1">
                      <Timer className="w-3 h-3" />
                      Link unlocks {unlockMins} min before class
                    </span>
                  </div>

                  <div>
                    <h3 className="text-base font-bold text-gray-900">{cls.title}</h3>
                    {cls.description && (
                      <p className="text-xs text-gray-600 mt-1">{cls.description}</p>
                    )}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs bg-gray-50 p-3 rounded-xl border border-gray-100">
                    <div>
                      <span className="text-[10px] font-bold uppercase text-gray-400 block">Scheduled Start</span>
                      <span className="font-semibold text-gray-800 flex items-center gap-1 mt-0.5">
                        <Calendar className="w-3.5 h-3.5 text-emerald-700" />
                        {new Date(cls.scheduledAt).toLocaleString()}
                      </span>
                    </div>
                    <div>
                      <span className="text-[10px] font-bold uppercase text-gray-400 block">Duration</span>
                      <span className="font-semibold text-gray-800 flex items-center gap-1 mt-0.5">
                        <Clock className="w-3.5 h-3.5 text-emerald-700" />
                        {cls.durationMinutes} Minutes
                      </span>
                    </div>
                    <div>
                      <span className="text-[10px] font-bold uppercase text-gray-400 block">Course & Batch</span>
                      <span className="font-medium text-gray-700 flex items-center gap-1 mt-0.5">
                        <BookOpen className="w-3.5 h-3.5 text-blue-600" />
                        {cls.course?.name || 'All Courses'}{cls.batch?.name ? ` • ${cls.batch.name}` : ''}
                      </span>
                    </div>
                    <div>
                      <span className="text-[10px] font-bold uppercase text-gray-400 block">Instructor</span>
                      <span className="font-medium text-gray-700 flex items-center gap-1 mt-0.5">
                        <User className="w-3.5 h-3.5 text-purple-600" />
                        {cls.instructorName || 'Faculty'}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Timed Join Link Gate */}
                <div className="pt-2 border-t border-gray-100">
                  {cls.meetingLinkBlocked || (cls.meetingLink && !isSafeUrlForUse(cls.meetingLink)) ? (
                    <button
                      type="button"
                      disabled
                      className="w-full py-2.5 px-4 rounded-xl bg-red-50 text-red-700 font-bold text-xs flex items-center justify-center gap-2 cursor-not-allowed border border-red-200"
                    >
                      <Lock className="w-4 h-4 text-red-500" />
                      <span>Link Blocked by Safety Policy</span>
                    </button>
                  ) : isInWindow && cls.meetingLink ? (
                    <a
                      href={cls.meetingLink}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="w-full py-2.5 px-4 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-xs flex items-center justify-center gap-2 transition shadow-sm"
                    >
                      <Video className="w-4 h-4" />
                      <span>Join Online Class Now</span>
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  ) : isEnded ? (
                    <button
                      type="button"
                      disabled
                      className="w-full py-2.5 px-4 rounded-xl bg-gray-100 text-gray-400 font-bold text-xs flex items-center justify-center gap-2 cursor-not-allowed border border-gray-200"
                    >
                      <Clock className="w-4 h-4" />
                      <span>Session Has Ended</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled
                      className="w-full py-2.5 px-4 rounded-xl bg-amber-50 text-amber-800 font-bold text-xs flex items-center justify-center gap-2 cursor-not-allowed border border-amber-200"
                    >
                      <Lock className="w-4 h-4 text-amber-600" />
                      <span>
                        Link opens {unlockMins} min before class (in {formatCountdown(secsUntilUnlock)})
                      </span>
                    </button>
                  )}
                </div>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
