import React, { useEffect, useMemo, useState } from 'react';
import {
  Badge,
  Button,
  ErrorBanner,
  Field,
  Input,
  Modal,
  NoticeBanner,
  Select,
} from '../../components/portal-ui';
import {
  describeCronPublishWindow,
  formatSastDateTime,
  getSastDateKey,
  parseResourceScheduleToUtcIso,
  ResourceArticleSummaryDTO,
  toSastDateAndTimeInputs,
} from '../../../shared/resources';
import { bulkScheduleAdminResources } from './resourcesApi';
import { Calendar, CheckCircle2, Clock, Sparkles } from 'lucide-react';

interface BulkScheduleModalProps {
  open: boolean;
  onClose: () => void;
  token: string;
  selectedArticles: ResourceArticleSummaryDTO[];
  onScheduled: (message: string) => void;
}

interface RowSchedule {
  articleId: string;
  date: string;
  time: string;
}

function addDaysToYmd(ymd: string, daysToAdd: number): string {
  const d = new Date(`${ymd}T08:00:00+02:00`);
  if (Number.isNaN(d.getTime())) return ymd;
  d.setUTCDate(d.getUTCDate() + daysToAdd);
  return getSastDateKey(d);
}

export function BulkScheduleModal({
  open,
  onClose,
  token,
  selectedArticles,
  onScheduled,
}: BulkScheduleModalProps) {
  const [step, setStep] = useState<'assign' | 'review'>('assign');
  const [rows, setRows] = useState<RowSchedule[]>([]);
  const [cadenceStartDate, setCadenceStartDate] = useState('');
  const [cadenceIntervalDays, setCadenceIntervalDays] = useState('3');
  const [cadenceTime, setCadenceTime] = useState('08:00');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    setStep('assign');
    setError('');
    const tomorrow = addDaysToYmd(getSastDateKey(new Date()), 1);
    setCadenceStartDate(tomorrow);
    setRows(
      selectedArticles.map((art, index) => {
        if (art.scheduledAt) {
          const parsed = toSastDateAndTimeInputs(art.scheduledAt);
          return { articleId: art.id, date: parsed.date, time: parsed.time };
        }
        return {
          articleId: art.id,
          date: addDaysToYmd(tomorrow, index * 2),
          time: '08:00',
        };
      })
    );
  }, [open, selectedArticles]);

  const rowMap = useMemo(() => {
    const map = new Map<string, RowSchedule>();
    for (const r of rows) map.set(r.articleId, r);
    return map;
  }, [rows]);

  const updateRow = (articleId: string, patch: Partial<RowSchedule>) => {
    setRows((prev) =>
      prev.map((row) => (row.articleId === articleId ? { ...row, ...patch } : row))
    );
  };

  const applyStaggeredCadence = () => {
    if (!cadenceStartDate) return;
    const stepDays = Math.max(0, Number(cadenceIntervalDays) || 0);
    setRows((prev) =>
      prev.map((row, idx) => ({
        ...row,
        date: addDaysToYmd(cadenceStartDate, idx * stepDays),
        time: cadenceTime || '08:00',
      }))
    );
    setError('');
  };

  const validateAllRows = (): Array<{ article: ResourceArticleSummaryDTO; date: string; time: string; utcIso: string }> | null => {
    const validated: Array<{ article: ResourceArticleSummaryDTO; date: string; time: string; utcIso: string }> = [];
    const nowMs = Date.now();

    for (const article of selectedArticles) {
      const row = rowMap.get(article.id);
      if (!row || !row.date || !row.time) {
        setError(`Please select both a date and time (SAST) for "${article.title}".`);
        return null;
      }
      const utcIso = parseResourceScheduleToUtcIso({
        scheduledDate: row.date,
        scheduledTime: row.time,
      });
      if (!utcIso || new Date(utcIso).getTime() <= nowMs) {
        setError(`Scheduled time for "${article.title}" must be in the future (Africa/Johannesburg).`);
        return null;
      }
      validated.push({ article, date: row.date, time: row.time, utcIso });
    }
    return validated;
  };

  const handleContinueToReview = () => {
    setError('');
    const validated = validateAllRows();
    if (!validated) return;
    setStep('review');
  };

  const handleConfirmSubmit = async () => {
    setError('');
    const validated = validateAllRows();
    if (!validated) return;

    setSubmitting(true);
    try {
      const res = await bulkScheduleAdminResources(
        token,
        validated.map((v) => ({
          articleId: v.article.id,
          scheduledDate: v.date,
          scheduledTime: v.time,
        }))
      );
      onScheduled(res.message);
      onClose();
    } catch (err: any) {
      setError(err?.message || 'Unable to save bulk schedule.');
      setStep('assign');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="lg"
      preventClose={submitting}
      title={
        step === 'assign'
          ? `Bulk Schedule Articles (${selectedArticles.length})`
          : 'Review Scheduled Dates (SAST)'
      }
      description={
        step === 'assign'
          ? 'Assign an individual publication date and time (Africa/Johannesburg) for each selected article.'
          : 'Confirm the target publication dates before saving.'
      }
      footer={
        step === 'assign' ? (
          <>
            <Button variant="secondary" onClick={onClose} disabled={submitting}>
              Cancel
            </Button>
            <Button
              variant="primary"
              onClick={handleContinueToReview}
              disabled={selectedArticles.length === 0}
            >
              Review Schedule ({selectedArticles.length})
            </Button>
          </>
        ) : (
          <>
            <Button variant="secondary" onClick={() => setStep('assign')} disabled={submitting}>
              Back to Edit Dates
            </Button>
            <Button
              variant="primary"
              isLoading={submitting}
              leftIcon={<CheckCircle2 className="w-3.5 h-3.5" />}
              onClick={handleConfirmSubmit}
            >
              Confirm & Schedule {selectedArticles.length} Articles
            </Button>
          </>
        )
      }
    >
      <div className="flex flex-col gap-4">
        {error && <ErrorBanner message={error} />}

        <NoticeBanner
          tone="info"
          title="Daily Auto-Publish Schedule (Africa/Johannesburg)"
          message={
            <>
              Automated publishing executes once daily at <strong>08:00 SAST (06:00 UTC)</strong>. Articles scheduled at or before 08:00 SAST publish on that day&apos;s automated run; later times go live on the next daily run unless published manually.
            </>
          }
        />

        {step === 'assign' ? (
          <>
            <div className="rounded-xl border border-[var(--portal-border)] bg-[var(--portal-surface-subtle)]/70 p-3.5 flex flex-col gap-3">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--portal-text)]">
                <Sparkles className="w-3.5 h-3.5 text-[var(--portal-accent)]" />
                <span>Optional Quick Stagger Helper</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5 items-end">
                <Field label="Start Date (SAST)">
                  <Input
                    type="date"
                    value={cadenceStartDate}
                    onChange={(e) => setCadenceStartDate(e.target.value)}
                  />
                </Field>
                <Field label="Interval">
                  <Select
                    value={cadenceIntervalDays}
                    onChange={(e) => setCadenceIntervalDays(e.target.value)}
                  >
                    <option value="1">Every 1 day</option>
                    <option value="2">Every 2 days</option>
                    <option value="3">Every 3 days</option>
                    <option value="7">Weekly (+7 days)</option>
                    <option value="0">Same date for all</option>
                  </Select>
                </Field>
                <Field label="Target Time (SAST)">
                  <Input
                    type="time"
                    value={cadenceTime}
                    onChange={(e) => setCadenceTime(e.target.value)}
                  />
                </Field>
                <Button variant="secondary" size="md" onClick={applyStaggeredCadence}>
                  Fill Rows
                </Button>
              </div>
            </div>

            <div className="flex flex-col divide-y divide-[var(--portal-border)] border border-[var(--portal-border)] rounded-xl overflow-hidden">
              {selectedArticles.map((article) => {
                const row = rowMap.get(article.id) || {
                  articleId: article.id,
                  date: cadenceStartDate,
                  time: '08:00',
                };
                const utcPreview = parseResourceScheduleToUtcIso({
                  scheduledDate: row.date,
                  scheduledTime: row.time,
                });
                return (
                  <div
                    key={article.id}
                    className="p-3.5 bg-[var(--portal-surface)] flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-xs sm:text-sm font-semibold text-[var(--portal-text)] truncate">
                          {article.title}
                        </span>
                        <Badge tone={article.status === 'scheduled' ? 'accent' : 'neutral'} size="sm">
                          {article.status}
                        </Badge>
                      </div>
                      <p className="text-[11px] text-[var(--portal-text-muted)] mt-0.5 truncate">
                        /resources/{article.slug} · {article.category}
                      </p>
                      {utcPreview && (
                        <p className="text-[11px] text-[var(--portal-text-secondary)] mt-1">
                          {describeCronPublishWindow(utcPreview)}
                        </p>
                      )}
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <Input
                        type="date"
                        aria-label={`Schedule date for ${article.title}`}
                        value={row.date}
                        onChange={(e) => updateRow(article.id, { date: e.target.value })}
                        className="w-36"
                      />
                      <Input
                        type="time"
                        aria-label={`Schedule time for ${article.title}`}
                        value={row.time}
                        onChange={(e) => updateRow(article.id, { time: e.target.value })}
                        className="w-28"
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </>
        ) : (
          <div className="flex flex-col divide-y divide-[var(--portal-border)] border border-[var(--portal-border)] rounded-xl overflow-hidden">
            {selectedArticles.map((article) => {
              const row = rowMap.get(article.id);
              const utcIso = row
                ? parseResourceScheduleToUtcIso({ scheduledDate: row.date, scheduledTime: row.time })
                : null;
              return (
                <div
                  key={article.id}
                  className="p-3.5 bg-[var(--portal-surface)] flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <p className="text-xs sm:text-sm font-semibold text-[var(--portal-text)]">
                      {article.title}
                    </p>
                    <p className="text-[11px] text-[var(--portal-text-muted)]">
                      {utcIso ? describeCronPublishWindow(utcIso) : 'Invalid date'}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0 text-xs font-mono tabular-nums text-[var(--portal-text)]">
                    <Calendar className="w-3.5 h-3.5 text-[var(--portal-accent)]" />
                    <span>{utcIso ? formatSastDateTime(utcIso) : `${row?.date} ${row?.time}`}</span>
                    <Clock className="w-3.5 h-3.5 text-[var(--portal-text-muted)] ml-1" />
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </Modal>
  );
}
