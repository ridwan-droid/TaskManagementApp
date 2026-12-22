import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  Mail,
  X,
  Send,
  AlertTriangle,
  CheckCircle2,
  XCircle,
  ChevronDown,
  ChevronRight,
  Users,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react';
import { UserProfile, Project, Priority } from '../../types/index.ts';
import {
  api,
  SendDailyJobRecipientPayload,
  SendDailyJobEmailResult,
} from '../../services/api.ts';
import { StatusBadge, UserAvatar } from '../Common/Badges.tsx';

export interface DailyJobForEmail {
  id: string;
  parentWorkItemId: string;
  parentTaskName?: string;
  projectId: string;
  kind: 'Story' | 'Task' | 'Bug' | 'Sub-task';
  name: string;
  assigneeIds: string[];
  startDate: string;
  endDate: string;
  status: any;
  priority: Priority;
}

interface GroupedPicEmail {
  assigneeId: string;
  assigneeName: string;
  assigneeEmail: string;
  assigneeRole: string;
  assigneeAvatar?: string;
  hasValidEmail: boolean;
  jobs: DailyJobForEmail[];
}

interface SendDailyJobEmailModalProps {
  isOpen: boolean;
  onClose: () => void;
  targetDate: string;
  selectedAssigneeId?: string;
  jobs: DailyJobForEmail[];
  users: UserProfile[];
  projects: Project[];
  onSentSuccess?: (message: string) => void;
  onSentError?: (message: string) => void;
}

const isValidEmail = (email?: string): boolean => {
  if (!email) return false;
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
};

const getJobKey = (assigneeId: string, job: DailyJobForEmail): string =>
  `${assigneeId}::${job.kind}-${job.id}`;

export const SendDailyJobEmailModal: React.FC<SendDailyJobEmailModalProps> = ({
  isOpen,
  onClose,
  targetDate,
  selectedAssigneeId = 'ALL',
  jobs,
  users,
  projects,
  onSentSuccess,
  onSentError,
}) => {
  const [smtpConfigured, setSmtpConfigured] = useState<boolean>(false);
  const [senderEmail, setSenderEmail] = useState<string>('ahmad.ridwan1982@gmail.com');
  const [isCheckingStatus, setIsCheckingStatus] = useState<boolean>(false);
  const [isSending, setIsSending] = useState<boolean>(false);
  const [customNote, setCustomNote] = useState('');
  const [selectedJobKeys, setSelectedJobKeys] = useState<Set<string>>(new Set());
  const [expandedPicIds, setExpandedPicIds] = useState<Set<string>>(new Set());
  const [deliveryResults, setDeliveryResults] = useState<SendDailyJobEmailResult[] | null>(null);
  const [sendError, setSendError] = useState<string | null>(null);

  const checkSmtpStatus = useCallback(async () => {
    try {
      setIsCheckingStatus(true);
      const status = await api.getGmailStatus();
      setSmtpConfigured(Boolean(status.configured));
      if (status.senderEmail) setSenderEmail(status.senderEmail);
    } catch (err) {
      console.error('Failed to check Gmail SMTP status:', err);
    } finally {
      setIsCheckingStatus(false);
    }
  }, []);

  // Group displayed daily jobs by PIC (tasks with 2 PICs appear for each PIC)
  const { sendableGroups, missingEmailGroups } = useMemo(() => {
    const map = new Map<string, DailyJobForEmail[]>();
    jobs.forEach((job) => {
      const targetIds =
        selectedAssigneeId && selectedAssigneeId !== 'ALL'
          ? job.assigneeIds.filter((id) => id === selectedAssigneeId)
          : job.assigneeIds;

      const keys = targetIds.length > 0 ? targetIds : ['__UNASSIGNED__'];
      keys.forEach((key) => {
        const existing = map.get(key) || [];
        existing.push(job);
        map.set(key, existing);
      });
    });

    const sendable: GroupedPicEmail[] = [];
    const missing: GroupedPicEmail[] = [];

    map.forEach((picJobs, assigneeId) => {
      if (assigneeId === '__UNASSIGNED__') {
        missing.push({
          assigneeId,
          assigneeName: 'Unassigned (Belum ada PIC)',
          assigneeEmail: '',
          assigneeRole: '-',
          hasValidEmail: false,
          jobs: picJobs,
        });
        return;
      }

      const user = users.find((u) => u.UserID === assigneeId);
      const email = user?.Email?.trim() || '';
      const group: GroupedPicEmail = {
        assigneeId,
        assigneeName: user?.FullName || assigneeId,
        assigneeEmail: email,
        assigneeRole: user?.Role || 'Team Member',
        assigneeAvatar: user?.Avatar,
        hasValidEmail: isValidEmail(email),
        jobs: picJobs,
      };

      if (group.hasValidEmail) {
        sendable.push(group);
      } else {
        missing.push(group);
      }
    });

    sendable.sort((a, b) => a.assigneeName.localeCompare(b.assigneeName));
    return { sendableGroups: sendable, missingEmailGroups: missing };
  }, [jobs, users, selectedAssigneeId]);

  const allSendableJobKeys = useMemo(
    () =>
      sendableGroups.flatMap((g) => g.jobs.map((job) => getJobKey(g.assigneeId, job))),
    [sendableGroups]
  );

  useEffect(() => {
    if (isOpen) {
      checkSmtpStatus();
      setSelectedJobKeys(new Set(allSendableJobKeys));
      setExpandedPicIds(new Set(sendableGroups.map((g) => g.assigneeId)));
      setDeliveryResults(null);
      setSendError(null);
    }
  }, [isOpen, sendableGroups, allSendableJobKeys, checkSmtpStatus]);

  if (!isOpen) return null;

  const togglePicSelection = (group: GroupedPicEmail) => {
    const groupKeys = group.jobs.map((job) => getJobKey(group.assigneeId, job));
    setSelectedJobKeys((prev) => {
      const next = new Set(prev);
      const allGroupSelected = groupKeys.every((key) => next.has(key));
      if (allGroupSelected) {
        groupKeys.forEach((key) => next.delete(key));
      } else {
        groupKeys.forEach((key) => next.add(key));
      }
      return next;
    });
  };

  const toggleJobSelection = (jobKey: string) => {
    setSelectedJobKeys((prev) => {
      const next = new Set(prev);
      if (next.has(jobKey)) next.delete(jobKey);
      else next.add(jobKey);
      return next;
    });
  };

  const toggleExpandPic = (assigneeId: string) => {
    setExpandedPicIds((prev) => {
      const next = new Set(prev);
      if (next.has(assigneeId)) next.delete(assigneeId);
      else next.add(assigneeId);
      return next;
    });
  };

  const handleSelectAll = () => {
    if (selectedJobKeys.size === allSendableJobKeys.length && allSendableJobKeys.length > 0) {
      setSelectedJobKeys(new Set());
    } else {
      setSelectedJobKeys(new Set(allSendableJobKeys));
    }
  };

  const selectedGroups = sendableGroups
    .map((g) => ({
      ...g,
      selectedJobs: g.jobs.filter((job) => selectedJobKeys.has(getJobKey(g.assigneeId, job))),
    }))
    .filter((g) => g.selectedJobs.length > 0);
  const totalSelectedJobs = selectedGroups.reduce((sum, g) => sum + g.selectedJobs.length, 0);

  const handleConfirmSend = async () => {
    if (!smtpConfigured || selectedGroups.length === 0) return;

    try {
      setIsSending(true);
      setSendError(null);

      const recipients: SendDailyJobRecipientPayload[] = selectedGroups.map((g) => ({
        assigneeId: g.assigneeId,
        assigneeName: g.assigneeName,
        assigneeEmail: g.assigneeEmail,
        jobs: g.selectedJobs.map((job) => {
          const proj = projects.find((p) => p.ProjectID === job.projectId);
          return {
            id: job.id,
            kind: job.kind,
            projectInitial: proj?.ProjectInitial || '',
            projectName: proj?.ProjectName || '',
            name: job.name,
            status: String(job.status),
            priority: job.priority,
            startDate: job.startDate,
            endDate: job.endDate,
            parentTaskName: job.parentTaskName,
          };
        }),
      }));

      const res = await api.sendDailyJobEmails({
        targetDate,
        customNote: customNote.trim(),
        recipients,
      });

      setDeliveryResults(res.results || []);

      if (res.totalSent > 0 && res.totalFailed === 0) {
        onSentSuccess?.(
          `Berhasil mengirim ${res.totalSent} email My Daily Job ke masing-masing PIC.`
        );
      } else if (res.totalSent > 0 && res.totalFailed > 0) {
        onSentError?.(
          `${res.totalSent} email terkirim, ${res.totalFailed} gagal dikirim. Periksa detail hasil pengiriman.`
        );
      } else {
        onSentError?.('Gagal mengirim email ke PIC.');
      }
    } catch (err: any) {
      const msg = err?.message || 'Terjadi kesalahan saat mengirim email.';
      setSendError(msg);
      onSentError?.(msg);
    } finally {
      setIsSending(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4 overflow-y-auto">
      <div className="bg-white rounded-xl shadow-2xl border border-slate-200 max-w-2xl w-full overflow-hidden animate-in fade-in zoom-in-95 duration-150 my-auto">
        {/* Header */}
        <div className="px-6 py-4 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-lg bg-blue-100 text-blue-700 flex items-center justify-center">
              <Mail size={18} />
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-900">
                Kirim Email My Daily Job ke PIC
              </h3>
              <p className="text-[11px] text-slate-500">
                Tanggal Pekerjaan:{' '}
                <span className="font-mono font-semibold text-slate-700">{targetDate}</span>
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={isSending}
            className="p-1.5 text-slate-400 hover:text-slate-700 rounded-md hover:bg-slate-200/60 cursor-pointer disabled:opacity-50"
          >
            <X size={18} />
          </button>
        </div>

        {/* Body */}
        <div className="p-6 space-y-5 max-h-[75vh] overflow-y-auto">
          {/* Permanent Gmail SMTP Status Card */}
          <div
            className={`p-4 rounded-xl border space-y-3 ${
              smtpConfigured
                ? 'border-emerald-200 bg-emerald-50/60'
                : 'border-amber-200 bg-amber-50/70'
            }`}
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <div className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                  Pengirim Gmail Permanen (Tanpa Login Google)
                </div>
                <div className="flex items-center gap-2 mt-1">
                  {smtpConfigured ? (
                    <>
                      <ShieldCheck size={16} className="text-emerald-600 shrink-0" />
                      <span className="text-xs font-bold text-slate-900">{senderEmail}</span>
                      <span className="px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 text-[10px] font-bold">
                        Siap Mengirim Permanen
                      </span>
                    </>
                  ) : (
                    <>
                      <AlertTriangle size={16} className="text-amber-600 shrink-0" />
                      <span className="text-xs font-bold text-amber-950">
                        Menunggu App Password untuk {senderEmail}
                      </span>
                    </>
                  )}
                </div>
              </div>

              <button
                type="button"
                onClick={checkSmtpStatus}
                disabled={isCheckingStatus || isSending}
                className="px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 bg-white hover:bg-slate-100 border border-slate-300 rounded-lg inline-flex items-center gap-1.5 cursor-pointer self-start sm:self-auto disabled:opacity-50"
              >
                <RefreshCw size={12} className={isCheckingStatus ? 'animate-spin' : ''} />
                <span>Cek Status</span>
              </button>
            </div>

            {!smtpConfigured && (
              <div className="bg-white border border-amber-200 rounded-lg p-3 text-xs text-slate-700 space-y-1.5">
                <div className="font-bold text-slate-900">
                  Langkah Setup Permanen (Cukup 1 Kali):
                </div>
                <ol className="list-decimal pl-4 space-y-1 text-[11px] leading-relaxed">
                  <li>
                    Buka pengaturan akun Google <strong>{senderEmail}</strong> &rarr;{' '}
                    <strong>Security</strong> &rarr; pastikan{' '}
                    <strong>2-Step Verification</strong> aktif.
                  </li>
                  <li>
                    Masuk ke menu <strong>App passwords</strong> (atau buka{' '}
                    <span className="font-mono text-blue-700">myaccount.google.com/apppasswords</span>
                    ), buat App Password baru (misal nama: <em>PMO Daily Job</em>) lalu salin 16 karakter sandinya.
                  </li>
                  <li>
                    Pada AI Studio, buka panel <strong>Secrets</strong>, tambahkan Secret bernama{' '}
                    <code className="px-1 py-0.5 bg-slate-100 rounded font-mono font-bold text-slate-900">
                      GMAIL_APP_PASSWORD
                    </code>{' '}
                    berisi 16 karakter App Password tersebut, lalu refresh aplikasi.
                  </li>
                </ol>
              </div>
            )}

            {sendError && (
              <div className="p-2.5 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800 flex items-start gap-2">
                <XCircle size={15} className="text-red-600 shrink-0 mt-0.5" />
                <span>{sendError}</span>
              </div>
            )}
          </div>

          {/* Delivery Result View */}
          {deliveryResults ? (
            <div className="space-y-3">
              <div className="text-xs font-bold text-slate-800 uppercase tracking-wider">
                Hasil Pengiriman Email
              </div>
              <div className="divide-y divide-slate-200 border border-slate-200 rounded-xl overflow-hidden">
                {deliveryResults.map((res) => (
                  <div
                    key={res.assigneeEmail}
                    className="p-3.5 bg-white flex items-center justify-between gap-3 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="font-bold text-slate-900">{res.assigneeName}</div>
                      <div className="text-[11px] text-slate-500 font-mono truncate">
                        {res.assigneeEmail} &bull; {res.jobCount} pekerjaan
                      </div>
                      {res.error && (
                        <div className="text-[11px] text-red-600 mt-1">{res.error}</div>
                      )}
                    </div>
                    {res.status === 'sent' ? (
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-emerald-100 text-emerald-800 text-[11px] font-bold shrink-0">
                        <CheckCircle2 size={13} />
                        Terkirim
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-red-100 text-red-800 text-[11px] font-bold shrink-0">
                        <XCircle size={13} />
                        Gagal
                      </span>
                    )}
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <>
              {/* Summary confirmation notice */}
              <div className="p-3.5 rounded-lg bg-blue-50 border border-blue-200 text-xs text-blue-900 space-y-1">
                <div className="font-bold flex items-center gap-1.5">
                  <Users size={14} className="text-blue-600" />
                  Ringkasan Pengiriman Email
                </div>
                <p>
                  Subject: <strong>Your Task Today</strong> &bull; Setiap PIC yang dicentang akan
                  menerima <strong>1 email</strong> berisi daftar pekerjaannya pada tanggal{' '}
                  <strong className="font-mono">{targetDate}</strong> (diurutkan dari prioritas
                  tertinggi). Saat ini terpilih <strong>{selectedGroups.length} PIC</strong> (
                  {totalSelectedJobs} pekerjaan).
                </p>
              </div>

              {/* Sendable PIC List */}
              {sendableGroups.length > 0 ? (
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-slate-800">
                      Daftar Penerima PIC ({selectedGroups.length}/{sendableGroups.length}) &bull;{' '}
                      {totalSelectedJobs}/{allSendableJobKeys.length} pekerjaan
                    </span>
                    <button
                      type="button"
                      onClick={handleSelectAll}
                      className="text-xs font-semibold text-blue-600 hover:text-blue-800 cursor-pointer"
                    >
                      {selectedJobKeys.size === allSendableJobKeys.length &&
                      allSendableJobKeys.length > 0
                        ? 'Batal Pilih Semua'
                        : 'Pilih Semua'}
                    </button>
                  </div>

                  <div className="border border-slate-200 rounded-xl divide-y divide-slate-200 overflow-hidden">
                    {sendableGroups.map((group) => {
                      const checkedJobsCount = group.jobs.filter((job) =>
                        selectedJobKeys.has(getJobKey(group.assigneeId, job))
                      ).length;
                      const isAllChecked =
                        group.jobs.length > 0 && checkedJobsCount === group.jobs.length;
                      const isPartiallyChecked =
                        checkedJobsCount > 0 && checkedJobsCount < group.jobs.length;
                      const isExpanded = expandedPicIds.has(group.assigneeId);

                      return (
                        <div key={group.assigneeId} className="bg-white">
                          <div className="p-3 flex items-center justify-between gap-3">
                            <div className="flex items-center gap-3 min-w-0">
                              <input
                                type="checkbox"
                                checked={isAllChecked}
                                ref={(el) => {
                                  if (el) el.indeterminate = isPartiallyChecked;
                                }}
                                onChange={() => togglePicSelection(group)}
                                className="w-4 h-4 text-blue-600 rounded border-slate-300 cursor-pointer shrink-0"
                              />
                              <UserAvatar
                                name={group.assigneeName}
                                avatarText={group.assigneeAvatar}
                                size="sm"
                              />
                              <div className="min-w-0">
                                <div className="text-xs font-bold text-slate-900 truncate">
                                  {group.assigneeName}
                                </div>
                                <div className="text-[11px] text-slate-500 font-mono truncate">
                                  {group.assigneeEmail}
                                </div>
                              </div>
                            </div>

                            <button
                              type="button"
                              onClick={() => toggleExpandPic(group.assigneeId)}
                              className="px-2.5 py-1 rounded bg-slate-100 hover:bg-slate-200 text-slate-700 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer shrink-0"
                            >
                              <span>
                                {checkedJobsCount}/{group.jobs.length} pekerjaan
                              </span>
                              {isExpanded ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
                            </button>
                          </div>

                          {isExpanded && (
                            <div className="bg-slate-50 border-t border-slate-100 px-4 py-2 space-y-1">
                              {group.jobs.map((job) => {
                                const jobKey = getJobKey(group.assigneeId, job);
                                const isJobChecked = selectedJobKeys.has(jobKey);
                                const otherPicNames = job.assigneeIds
                                  .filter((id) => id !== group.assigneeId)
                                  .map(
                                    (id) => users.find((u) => u.UserID === id)?.FullName || id
                                  );

                                return (
                                  <label
                                    key={jobKey}
                                    className={`flex items-center justify-between gap-2.5 text-[11px] py-1.5 px-2 rounded-md border-b border-slate-200/60 last:border-b-0 cursor-pointer transition-colors hover:bg-white ${
                                      isJobChecked ? 'opacity-100' : 'opacity-55 bg-slate-100/70'
                                    }`}
                                  >
                                    <div className="flex items-center gap-2.5 min-w-0 flex-1">
                                      <input
                                        type="checkbox"
                                        checked={isJobChecked}
                                        onChange={() => toggleJobSelection(jobKey)}
                                        className="w-3.5 h-3.5 text-blue-600 rounded border-slate-300 cursor-pointer shrink-0"
                                      />
                                      <div className="min-w-0 flex-1">
                                        <span className="font-mono font-bold text-slate-600 mr-1.5">
                                          {job.id}
                                        </span>
                                        <span
                                          className={`font-medium text-slate-800 ${
                                            isJobChecked ? '' : 'line-through text-slate-500'
                                          }`}
                                        >
                                          {job.name}
                                        </span>
                                        {otherPicNames.length > 0 && (
                                          <span className="ml-1.5 text-[10px] text-blue-600 font-semibold">
                                            (Bersama: {otherPicNames.join(', ')})
                                          </span>
                                        )}
                                      </div>
                                    </div>
                                    <div className="flex items-center gap-2 shrink-0">
                                      <StatusBadge status={job.status} showProgress={true} />
                                      <span className="font-semibold text-slate-700 w-14 text-right">
                                        {job.priority}
                                      </span>
                                    </div>
                                  </label>
                                );
                              })}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              ) : (
                <div className="p-4 rounded-xl border border-amber-200 bg-amber-50 text-xs text-amber-900">
                  Tidak ada PIC dengan alamat email valid pada daftar pekerjaan saat ini.
                </div>
              )}

              {/* Missing Email / Unassigned Warning */}
              {missingEmailGroups.length > 0 && (
                <div className="p-3.5 rounded-xl border border-amber-200 bg-amber-50/80 space-y-1.5 text-xs text-amber-900">
                  <div className="font-bold flex items-center gap-1.5">
                    <AlertTriangle size={14} className="text-amber-600 shrink-0" />
                    Tidak Dapat Dikirim (Email Belum Terisi / Unassigned)
                  </div>
                  <ul className="list-disc pl-5 space-y-0.5 text-[11px]">
                    {missingEmailGroups.map((g) => (
                      <li key={g.assigneeId}>
                        <strong>{g.assigneeName}</strong> ({g.jobs.length} pekerjaan) — lengkapi
                        email di menu Team Management atau tetapkan Assignee terlebih dahulu.
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {/* Optional note */}
              {sendableGroups.length > 0 && (
                <div className="space-y-1">
                  <label className="block text-xs font-semibold text-slate-700">
                    Catatan Tambahan untuk PIC (Opsional)
                  </label>
                  <textarea
                    rows={2}
                    value={customNote}
                    onChange={(e) => setCustomNote(e.target.value)}
                    placeholder="Contoh: Mohon update status pekerjaan sebelum pukul 17:00 WIB."
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg focus:ring-1 focus:ring-blue-500 focus:outline-hidden"
                  />
                </div>
              )}
            </>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-4 bg-slate-50 border-t border-slate-200 flex items-center justify-end gap-2.5">
          {deliveryResults ? (
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold rounded-lg cursor-pointer"
            >
              Selesai &amp; Tutup
            </button>
          ) : (
            <>
              <button
                type="button"
                onClick={onClose}
                disabled={isSending}
                className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-200/70 rounded-lg transition-colors cursor-pointer disabled:opacity-50"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={handleConfirmSend}
                disabled={isSending || !smtpConfigured || selectedGroups.length === 0}
                className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold rounded-lg shadow-xs flex items-center gap-2 transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {isSending ? (
                  <>
                    <RefreshCw size={14} className="animate-spin" />
                    <span>Mengirim Email...</span>
                  </>
                ) : (
                  <>
                    <Send size={14} />
                    <span>Konfirmasi &amp; Kirim Email ({selectedGroups.length} PIC)</span>
                  </>
                )}
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
