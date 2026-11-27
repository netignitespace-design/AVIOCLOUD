import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  EmptyState,
  ErrorBanner,
  Field,
  Input,
  Modal,
  NoticeBanner,
  Select,
  SkeletonCard,
} from '../../components/portal-ui';
import {
  describeCronPublishWindow,
  formatSastDateTime,
  getSastDateKey,
  getSastMonthKey,
  ResourceArticleSummaryDTO,
} from '../../../shared/resources';
import {
  AdminResourceCalendarResponse,
  cancelAdminResourceSchedule,
  fetchAdminResourceCalendar,
  scheduleAdminResource,
} from './resourcesApi';
import {
  AlertTriangle,
  Calendar as CalendarIcon,
  ChevronLeft,
  ChevronRight,
  Clock,
  Edit3,
  List,
  Plus,
  XCircle,
} from 'lucide-react';

interface EditorialCalendarViewProps {
  token: string;
  onEditArticle: (articleId: string) => void;
  onRefreshDashboard: () => void;
}

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

function shiftMonthKey(monthKey: string, delta: number): string {
  const [yStr, mStr] = monthKey.split('-');
  const y = Number(yStr) || 2026;
  const m = Number(mStr) || 1;
  const d = new Date(Date.UTC(y, m - 1 + delta, 15));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
}

function formatMonthHeading(monthKey: string): string {
  const [yStr, mStr] = monthKey.split('-');
  const d = new Date(Date.UTC(Number(yStr) || 2026, (Number(mStr) || 1) - 1, 15));
  return new Intl.DateTimeFormat('en-ZA', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(d);
}

export function EditorialCalendarView({
  token,
  onEditArticle,
  onRefreshDashboard,
}: EditorialCalendarViewProps) {
  const [month, setMonth] = useState(() => getSastMonthKey(new Date()));
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [data, setData] = useState<AdminResourceCalendarResponse | null>(null);
  const [selectedDay, setSelectedDay] = useState<string>(() => getSastDateKey(new Date()));

  // Schedule / Reschedule modal state
  const [scheduleModalOpen, setScheduleModalOpen] = useState(false);
  const [targetArticleId, setTargetArticleId] = useState('');
  const [targetArticleTitle, setTargetArticleTitle] = useState('');
  const [targetDate, setTargetDate] = useState('');
  const [targetTime, setTargetTime] = useState('08:00');
  const [actionBusy, setActionBusy] = useState(false);
  const [actionError, setActionError] = useState('');

  const loadCalendar = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    setError('');
    try {
      const res = await fetchAdminResourceCalendar(token, month);
      setData(res);
    } catch (err: any) {
      setError(err?.message || 'Unable to load editorial calendar.');
    } finally {
      setLoading(false);
    }
  }, [token, month]);

  useEffect(() => {
    void loadCalendar();
  }, [loadCalendar]);

  const calendarCells = useMemo(() => {
    const [yStr, mStr] = month.split('-');
    const year = Number(yStr) || 2026;
    const monthNum = Number(mStr) || 1;
    const firstDay = new Date(Date.UTC(year, monthNum - 1, 1));
    const daysInMonth = new Date(Date.UTC(year, monthNum, 0)).getUTCDate();
    // Convert JS getUTCDay (0=Sun..6=Sat) to Monday-first (0=Mon..6=Sun)
    const startOffset = (firstDay.getUTCDay() + 6) % 7;

    const cells: Array<{ dateKey: string | null; dayNumber: number | null }> = [];
    for (let i = 0; i < startOffset; i++) {
      cells.push({ dateKey: null, dayNumber: null });
    }
    for (let day = 1; day <= daysInMonth; day++) {
      const key = `${month}-${String(day).padStart(2, '0')}`;
      cells.push({ dateKey: key, dayNumber: day });
    }
    while (cells.length % 7 !== 0) {
      cells.push({ dateKey: null, dayNumber: null });
    }
    return cells;
  }, [month]);

  const eventsByDay = useMemo(() => {
    const map = new Map<string, AdminResourceCalendarResponse['events']>();
    for (const ev of data?.events || []) {
      const existing = map.get(ev.dateKey) || [];
      existing.push(ev);
      map.set(ev.dateKey, existing);
    }
    return map;
  }, [data]);

  const selectedDayEvents = useMemo(
    () => (selectedDay ? eventsByDay.get(selectedDay) || [] : []),
    [eventsByDay, selectedDay]
  );

  const todayKey = getSastDateKey(new Date());

  const openScheduleModal = (articleId: string, title: string, prefillDate?: string) => {
    setTargetArticleId(articleId);
    setTargetArticleTitle(title);
    setTargetDate(prefillDate || selectedDay || todayKey);
    setTargetTime('08:00');
    setActionError('');
    setScheduleModalOpen(true);
  };

  const handleSaveSchedule = async () => {
    if (!targetArticleId || !targetDate) {
      setActionError('Select an article and target date.');
      return;
    }
    setActionBusy(true);
    setActionError('');
    try {
      await scheduleAdminResource(token, targetArticleId, {
        scheduledDate: targetDate,
        scheduledTime: targetTime || '08:00',
      });
      setScheduleModalOpen(false);
      await loadCalendar();
      onRefreshDashboard();
    } catch (err: any) {
      setActionError(err?.message || 'Unable to schedule article.');
    } finally {
      setActionBusy(false);
    }
  };

  const handleCancelSchedule = async (articleId: string) => {
    setActionBusy(true);
    setError('');
    try {
      await cancelAdminResourceSchedule(token, articleId);
      await loadCalendar();
      onRefreshDashboard();
    } catch (err: any) {
      setError(err?.message || 'Unable to cancel scheduled publication.');
    } finally {
      setActionBusy(false);
    }
  };

  return (
    <div className="flex flex-col gap-5">
      <NoticeBanner
        tone="info"
        title="Editorial Timezone & Daily Auto-Publish Window"
        message={
          <>
            All calendar dates are displayed in <strong>Africa/Johannesburg (SAST)</strong>. Scheduled articles are automatically published once daily at <strong>08:00 SAST (06:00 UTC)</strong>.
          </>
        }
      />

      {error && <ErrorBanner message={error} onRetry={() => void loadCalendar()} />}

      <Card padding="md">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Button
              variant="secondary"
              size="sm"
              aria-label="Previous month"
              onClick={() => setMonth((prev) => shiftMonthKey(prev, -1))}
            >
              <ChevronLeft className="w-4 h-4" />
            </Button>
            <h2 className="text-sm sm:text-base font-bold text-[var(--portal-text)] min-w-[155px] text-center">
              {formatMonthHeading(month)}
            </h2>
            <Button
              variant="secondary"
              size="sm"
              aria-label="Next month"
              onClick={() => setMonth((prev) => shiftMonthKey(prev, 1))}
            >
              <ChevronRight className="w-4 h-4" />
            </Button>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                const nowKey = getSastDateKey(new Date());
                setMonth(nowKey.slice(0, 7));
                setSelectedDay(nowKey);
              }}
            >
              Today
            </Button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex items-center rounded-lg border border-[var(--portal-border)] bg-[var(--portal-surface-subtle)] p-0.5">
              <button
                type="button"
                onClick={() => setViewMode('grid')}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium cursor-pointer transition-colors ${
                  viewMode === 'grid'
                    ? 'bg-[var(--portal-surface)] text-[var(--portal-text)] shadow-xs'
                    : 'text-[var(--portal-text-secondary)]'
                }`}
              >
                <CalendarIcon className="w-3.5 h-3.5" />
                <span>Month Grid</span>
              </button>
              <button
                type="button"
                onClick={() => setViewMode('list')}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium cursor-pointer transition-colors ${
                  viewMode === 'list'
                    ? 'bg-[var(--portal-surface)] text-[var(--portal-text)] shadow-xs'
                    : 'text-[var(--portal-text-secondary)]'
                }`}
              >
                <List className="w-3.5 h-3.5" />
                <span>Timeline</span>
              </button>
            </div>

            {data && data.unscheduledDrafts.length > 0 && (
              <Button
                variant="primary"
                size="sm"
                leftIcon={<Plus className="w-3.5 h-3.5" />}
                onClick={() =>
                  openScheduleModal(
                    data.unscheduledDrafts[0].id,
                    data.unscheduledDrafts[0].title,
                    selectedDay
                  )
                }
              >
                Schedule Draft
              </Button>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-4 mt-3 pt-3 border-t border-[var(--portal-border)] text-[11px] text-[var(--portal-text-secondary)]">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-xs bg-[var(--portal-accent)]" />
            Scheduled
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-xs bg-emerald-500" />
            Published
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-xs bg-rose-500" />
            Cron Issue
          </span>
        </div>
      </Card>

      {loading ? (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          <SkeletonCard />
          <SkeletonCard />
          <SkeletonCard />
        </div>
      ) : viewMode === 'grid' ? (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
          <Card padding="none" className="xl:col-span-8 overflow-x-auto">
            <div className="min-w-[560px]">
              <div className="grid grid-cols-7 border-b border-[var(--portal-border)] bg-[var(--portal-surface-subtle)]">
                {WEEKDAYS.map((wd) => (
                  <div
                    key={wd}
                    className="py-2 text-center text-[11px] font-semibold uppercase tracking-wider text-[var(--portal-text-muted)]"
                  >
                    {wd}
                  </div>
                ))}
              </div>

              <div className="grid grid-cols-7 divide-x divide-y divide-[var(--portal-border)]">
                {calendarCells.map((cell, idx) => {
                  if (!cell.dateKey) {
                    return (
                      <div
                        key={`empty-${idx}`}
                        className="min-h-[86px] sm:min-h-[104px] bg-[var(--portal-surface-subtle)]/35"
                      />
                    );
                  }
                  const dayEvents = eventsByDay.get(cell.dateKey) || [];
                  const isToday = cell.dateKey === todayKey;
                  const isSelected = cell.dateKey === selectedDay;

                  return (
                    <button
                      key={cell.dateKey}
                      type="button"
                      onClick={() => setSelectedDay(cell.dateKey!)}
                      className={`min-h-[86px] sm:min-h-[104px] p-1.5 sm:p-2 text-left flex flex-col gap-1 transition-colors cursor-pointer ${
                        isSelected
                          ? 'bg-[var(--portal-accent-soft)]/50 ring-1 ring-inset ring-[var(--portal-accent)]'
                          : 'bg-[var(--portal-surface)] hover:bg-[var(--portal-surface-hover)]'
                      }`}
                    >
                      <div className="flex items-center justify-between w-full">
                        <span
                          className={`text-xs font-mono tabular-nums inline-flex items-center justify-center w-6 h-6 rounded-md ${
                            isToday
                              ? 'bg-[var(--portal-accent)] text-white font-bold'
                              : 'text-[var(--portal-text)] font-medium'
                          }`}
                        >
                          {cell.dayNumber}
                        </span>
                        {dayEvents.length > 0 && (
                          <span className="text-[10px] font-mono tabular-nums text-[var(--portal-text-muted)]">
                            {dayEvents.length}
                          </span>
                        )}
                      </div>

                      <div className="flex flex-col gap-1 w-full overflow-hidden">
                        {dayEvents.slice(0, 2).map((ev) => (
                          <div
                            key={ev.id}
                            className={`px-1.5 py-0.5 rounded-sm text-[10px] font-medium truncate border ${
                              ev.eventType === 'published'
                                ? 'bg-emerald-500/12 border-emerald-500/30 text-emerald-700 dark:text-emerald-300'
                                : ev.eventType === 'failed'
                                ? 'bg-rose-500/12 border-rose-500/30 text-rose-700 dark:text-rose-300'
                                : 'bg-sky-500/12 border-sky-500/30 text-sky-700 dark:text-sky-300'
                            }`}
                          >
                            {ev.title}
                          </div>
                        ))}
                        {dayEvents.length > 2 && (
                          <span className="text-[10px] text-[var(--portal-text-muted)] px-1">
                            +{dayEvents.length - 2} more
                          </span>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          </Card>

          {/* Selected Day Detail & Quick Actions */}
          <Card padding="md" className="xl:col-span-4 flex flex-col gap-4">
            <CardHeader>
              <div className="flex items-center justify-between gap-2">
                <CardTitle>Selected Day · {selectedDay || month}</CardTitle>
                {data && data.unscheduledDrafts.length > 0 && selectedDay && (
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() =>
                      openScheduleModal(
                        data.unscheduledDrafts[0].id,
                        data.unscheduledDrafts[0].title,
                        selectedDay
                      )
                    }
                  >
                    Schedule Here
                  </Button>
                )}
              </div>
            </CardHeader>

            <CardContent className="flex flex-col gap-3">
              {selectedDayEvents.length === 0 ? (
                <div className="py-6 text-center text-xs text-[var(--portal-text-muted)]">
                  No scheduled or published entries on this date.
                </div>
              ) : (
                selectedDayEvents.map((ev) => (
                  <div
                    key={ev.id}
                    className="p-3 rounded-xl border border-[var(--portal-border)] bg-[var(--portal-surface-subtle)]/50 flex flex-col gap-2"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <span className="text-xs font-semibold text-[var(--portal-text)] leading-snug">
                        {ev.title}
                      </span>
                      <Badge
                        tone={
                          ev.eventType === 'published'
                            ? 'success'
                            : ev.eventType === 'failed'
                            ? 'danger'
                            : 'accent'
                        }
                        size="sm"
                      >
                        {ev.eventType === 'published'
                          ? 'Published'
                          : ev.eventType === 'failed'
                          ? 'Failed'
                          : 'Scheduled'}
                      </Badge>
                    </div>
                    <div className="flex items-center gap-1.5 text-[11px] font-mono text-[var(--portal-text-muted)]">
                      <Clock className="w-3 h-3" />
                      <span>{formatSastDateTime(ev.timestamp)}</span>
                    </div>
                    {ev.errorMessage && (
                      <p className="text-[11px] text-rose-600 dark:text-rose-400 flex items-center gap-1">
                        <AlertTriangle className="w-3 h-3 shrink-0" />
                        <span>{ev.errorMessage}</span>
                      </p>
                    )}
                    <div className="flex flex-wrap items-center gap-1.5 pt-1">
                      <Button
                        variant="secondary"
                        size="sm"
                        leftIcon={<Edit3 className="w-3 h-3" />}
                        onClick={() => onEditArticle(ev.articleId)}
                      >
                        Edit
                      </Button>
                      {ev.eventType === 'scheduled' && (
                        <>
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => openScheduleModal(ev.articleId, ev.title, ev.dateKey)}
                          >
                            Reschedule
                          </Button>
                          <Button
                            variant="ghost"
                            size="sm"
                            disabled={actionBusy}
                            leftIcon={<XCircle className="w-3 h-3" />}
                            onClick={() => void handleCancelSchedule(ev.articleId)}
                          >
                            Cancel
                          </Button>
                        </>
                      )}
                    </div>
                  </div>
                ))
              )}

              {data && data.unscheduledDrafts.length > 0 && (
                <div className="pt-3 border-t border-[var(--portal-border)] flex flex-col gap-2">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--portal-text-muted)]">
                    Unscheduled Drafts ({data.unscheduledDrafts.length})
                  </span>
                  <div className="flex flex-col gap-1.5 max-h-56 overflow-y-auto">
                    {data.unscheduledDrafts.map((draft) => (
                      <div
                        key={draft.id}
                        className="flex items-center justify-between gap-2 p-2 rounded-lg border border-[var(--portal-border)] bg-[var(--portal-surface)]"
                      >
                        <span className="text-xs text-[var(--portal-text)] truncate">
                          {draft.title}
                        </span>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => openScheduleModal(draft.id, draft.title, selectedDay)}
                        >
                          Schedule
                        </Button>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      ) : (
        <Card padding="md">
          {!data || data.events.length === 0 ? (
            <EmptyState
              icon={<CalendarIcon className="w-5 h-5" />}
              title={`No editorial activity in ${formatMonthHeading(month)}`}
              description="Schedule drafts or move across months to review upcoming and published guides."
            />
          ) : (
            <div className="flex flex-col divide-y divide-[var(--portal-border)]">
              {data.events.map((ev) => (
                <div
                  key={ev.id}
                  className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="flex flex-col gap-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <Badge
                        tone={
                          ev.eventType === 'published'
                            ? 'success'
                            : ev.eventType === 'failed'
                            ? 'danger'
                            : 'accent'
                        }
                        size="sm"
                      >
                        {ev.eventType}
                      </Badge>
                      <span className="text-sm font-semibold text-[var(--portal-text)]">
                        {ev.title}
                      </span>
                    </div>
                    <span className="text-xs font-mono text-[var(--portal-text-muted)]">
                      {formatSastDateTime(ev.timestamp)} · {ev.category}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <Button variant="secondary" size="sm" onClick={() => onEditArticle(ev.articleId)}>
                      Open Editor
                    </Button>
                    {ev.eventType === 'scheduled' && (
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => openScheduleModal(ev.articleId, ev.title, ev.dateKey)}
                      >
                        Reschedule
                      </Button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>
      )}

      {/* Quick Schedule / Reschedule Modal */}
      <Modal
        open={scheduleModalOpen}
        onClose={() => setScheduleModalOpen(false)}
        title="Schedule Publication (Africa/Johannesburg)"
        description={targetArticleTitle}
        size="sm"
        preventClose={actionBusy}
        footer={
          <>
            <Button variant="secondary" onClick={() => setScheduleModalOpen(false)} disabled={actionBusy}>
              Cancel
            </Button>
            <Button variant="primary" isLoading={actionBusy} onClick={() => void handleSaveSchedule()}>
              Save Schedule
            </Button>
          </>
        }
      >
        <div className="flex flex-col gap-3">
          {actionError && <ErrorBanner message={actionError} />}
          {data && data.unscheduledDrafts.length > 0 && (
            <Field label="Article">
              <Select
                value={targetArticleId}
                onChange={(e) => {
                  const nextId = e.target.value;
                  setTargetArticleId(nextId);
                  const found = data.unscheduledDrafts.find((d) => d.id === nextId);
                  if (found) setTargetArticleTitle(found.title);
                }}
              >
                {!data.unscheduledDrafts.some((d) => d.id === targetArticleId) && targetArticleId && (
                  <option value={targetArticleId}>{targetArticleTitle}</option>
                )}
                {data.unscheduledDrafts.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.title}
                  </option>
                ))}
              </Select>
            </Field>
          )}
          <div className="grid grid-cols-2 gap-3">
            <Field label="Date (SAST)" required>
              <Input type="date" value={targetDate} onChange={(e) => setTargetDate(e.target.value)} />
            </Field>
            <Field label="Time (SAST)" required>
              <Input type="time" value={targetTime} onChange={(e) => setTargetTime(e.target.value)} />
            </Field>
          </div>
          {targetDate && (
            <p className="text-[11px] text-[var(--portal-text-secondary)]">
              {describeCronPublishWindow(
                new Date(`${targetDate}T${targetTime || '08:00'}:00+02:00`).toISOString()
              )}
            </p>
          )}
        </div>
      </Modal>
    </div>
  );
}
