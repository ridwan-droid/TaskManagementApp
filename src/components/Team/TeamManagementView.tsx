import React, { useState, useEffect } from 'react';
import { useApp } from '../../context/AppContext.tsx';
import { api } from '../../services/api.ts';
import {
  Users2,
  UserPlus,
  Briefcase,
  AlertTriangle,
  CheckCircle,
  Clock,
  Mail,
  Shield,
  Activity,
  UserX,
  UserCheck,
  Trash2,
} from 'lucide-react';
import {
  UserProfile,
  UserRole,
  WorkItem,
  Sprint,
  hasAssigneeId,
  normalizeWorkItemStatus,
  getOverdueWorkingDaysInfo,
  getWorkingDaysRemaining,
} from '../../types/index.ts';
import { UserAvatar } from '../Common/Badges.tsx';
import { ConfirmDeleteModal } from '../Modals/ConfirmDeleteModal.tsx';

export const TeamManagementView: React.FC = () => {
  const { users, workItems, sprints, createUser, updateUser, deleteUser, showToast } = useApp();

  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<UserRole>('Team Member');
  const [status, setStatus] = useState<'Active' | 'Inactive'>('Active');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'Active' | 'Inactive'>('ALL');
  const [togglingUserId, setTogglingUserId] = useState<string | null>(null);
  const [userToDelete, setUserToDelete] = useState<UserProfile | null>(null);
  const [allWorkItems, setAllWorkItems] = useState<WorkItem[]>(workItems);
  const [allSprints, setAllSprints] = useState<Sprint[]>(sprints);

  useEffect(() => {
    let isCancelled = false;
    const loadCrossProjectData = async () => {
      try {
        const [itemsRes, sprintsRes] = await Promise.all([
          api.getWorkItems(),
          api.getSprints(),
        ]);
        if (!isCancelled) {
          setAllWorkItems(itemsRes || []);
          setAllSprints(sprintsRes || []);
        }
      } catch (err) {
        console.error('Failed to load cross-project team workload data:', err);
        if (!isCancelled) {
          setAllWorkItems(workItems);
          setAllSprints(sprints);
        }
      }
    };
    loadCrossProjectData();
    return () => {
      isCancelled = true;
    };
  }, [workItems, sprints]);

  const now = new Date();
  const todayStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(
    now.getDate()
  ).padStart(2, '0')}`;

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!fullName.trim() || !email.trim()) return;

    setIsSubmitting(true);
    await createUser({
      FullName: fullName.trim(),
      Email: email.trim().toLowerCase(),
      Role: role,
      Status: status,
    });
    setIsSubmitting(false);
    setIsAddModalOpen(false);
    setFullName('');
    setEmail('');
  };

  const handleToggleUserStatus = async (targetUser: UserProfile) => {
    const nextStatus: 'Active' | 'Inactive' =
      targetUser.Status === 'Active' ? 'Inactive' : 'Active';
    try {
      setTogglingUserId(targetUser.UserID);
      await updateUser(targetUser.UserID, { Status: nextStatus });
    } finally {
      setTogglingUserId(null);
    }
  };

  // Active sprint IDs across all projects
  const activeSprintIds = new Set(
    allSprints.filter((s) => s.Status === 'Active').map((s) => s.SprintID)
  );

  // Compute workload metrics per team member
  const memberWorkloads = users.map((user) => {
    const assignedItems = workItems.filter(
      (w) => hasAssigneeId(w.AssigneeID, user.UserID) && !w.IsArchived
    );

    const activeItems = assignedItems.filter((w) => normalizeWorkItemStatus(w.Status) !== 'Done');
    const activePoints = activeItems.reduce((acc, w) => acc + (Number(w.StoryPoints) || 0), 0);

    // IN PROG: jumlah task yang berjalan pada Active Sprint di semua project dengan status selain Done
    const inProgressItems = allWorkItems.filter(
      (w) =>
        hasAssigneeId(w.AssigneeID, user.UserID) &&
        !w.IsArchived &&
        Boolean(w.SprintID && activeSprintIds.has(w.SprintID)) &&
        normalizeWorkItemStatus(w.Status) !== 'Done'
    ).length;

    const completedItems = assignedItems.filter((w) => normalizeWorkItemStatus(w.Status) === 'Done').length;

    const overdueItems = assignedItems.filter((w) => {
      if (!w.DueDate || normalizeWorkItemStatus(w.Status) === 'Done') return false;
      return getOverdueWorkingDaysInfo(w.DueDate, todayStr).isOverdue;
    }).length;

    const dueSoonItems = assignedItems.filter((w) => {
      if (!w.DueDate || normalizeWorkItemStatus(w.Status) === 'Done') return false;
      const workingRemaining = getWorkingDaysRemaining(w.DueDate, todayStr);
      return workingRemaining !== null && workingRemaining >= 0 && workingRemaining <= 3;
    }).length;

    // Workload score based on active (non-Done) items only (0-5: light, 6-20: optimal, >20: high load)
    let workloadLevel: 'Light' | 'Optimal' | 'High' = 'Optimal';
    let workloadColor = 'bg-blue-500';
    if (activePoints > 20 || activeItems.length > 8) {
      workloadLevel = 'High';
      workloadColor = 'bg-red-500';
    } else if (activePoints <= 5 && activeItems.length <= 2) {
      workloadLevel = 'Light';
      workloadColor = 'bg-emerald-500';
    }

    return {
      user,
      assignedItems,
      totalCount: assignedItems.length,
      activeCount: activeItems.length,
      activePoints,
      inProgressItems,
      completedItems,
      overdueItems,
      dueSoonItems,
      workloadLevel,
      workloadColor,
    };
  });

  const activeUsersCount = users.filter((u) => u.Status === 'Active').length;
  const inactiveUsersCount = users.filter((u) => u.Status === 'Inactive').length;

  const filteredMemberWorkloads = memberWorkloads.filter((mw) => {
    if (statusFilter === 'ALL') return true;
    return mw.user.Status === statusFilter;
  });

  return (
    <div className="flex-1 overflow-y-auto bg-slate-50/50 p-6 space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2 text-xs font-semibold text-blue-600 uppercase tracking-wider">
            <span>Resource Management</span>
          </div>
          <h1 className="text-xl font-bold text-slate-900 mt-1">
            Team Management &amp; Workload
          </h1>
          <p className="text-xs text-slate-500">
            Monitor developer capacity, active allocations, story point loads, and task distribution.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
          <div className="flex bg-slate-200/80 p-1 rounded-lg text-xs font-semibold">
            <button
              type="button"
              onClick={() => setStatusFilter('ALL')}
              className={`px-2.5 py-1 rounded-md transition-colors cursor-pointer ${
                statusFilter === 'ALL'
                  ? 'bg-white text-slate-900 shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Semua ({users.length})
            </button>
            <button
              type="button"
              onClick={() => setStatusFilter('Active')}
              className={`px-2.5 py-1 rounded-md transition-colors cursor-pointer ${
                statusFilter === 'Active'
                  ? 'bg-white text-emerald-700 shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Active ({activeUsersCount})
            </button>
            <button
              type="button"
              onClick={() => setStatusFilter('Inactive')}
              className={`px-2.5 py-1 rounded-md transition-colors cursor-pointer ${
                statusFilter === 'Inactive'
                  ? 'bg-white text-slate-700 shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Inactive ({inactiveUsersCount})
            </button>
          </div>

          <button
            onClick={() => setIsAddModalOpen(true)}
            className="px-3.5 py-2 bg-blue-600 hover:bg-blue-700 text-white font-semibold text-xs rounded-md shadow-2xs flex items-center gap-2 transition-colors cursor-pointer"
          >
            <UserPlus size={15} />
            Add Team Member
          </button>
        </div>
      </div>

      {/* TEAM WORKLOAD DASHBOARD CARDS */}
      {filteredMemberWorkloads.length === 0 ? (
        <div className="p-10 text-center text-xs text-slate-400 bg-white rounded-xl border border-slate-200">
          Tidak ada team member dengan status {statusFilter}.
        </div>
      ) : (
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {filteredMemberWorkloads.map((mw) => {
          const { user, totalCount, activePoints, inProgressItems, completedItems, overdueItems, dueSoonItems, workloadLevel, workloadColor } = mw;
          const isInactive = user.Status === 'Inactive';
          const isToggling = togglingUserId === user.UserID;

          return (
            <div
              key={user.UserID}
              className={`rounded-xl border shadow-2xs p-5 space-y-4 transition-all ${
                isInactive
                  ? 'bg-slate-50/90 border-slate-200 opacity-80'
                  : 'bg-white border-slate-200 hover:shadow-md'
              }`}
            >
              {/* Member Profile */}
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <UserAvatar name={user.FullName} avatarText={user.Avatar} size="md" />
                  <div>
                    <h3 className="font-bold text-slate-900 text-sm leading-tight">
                      {user.FullName}
                    </h3>
                    <div className="flex items-center gap-1.5 text-[11px] text-slate-500 mt-0.5">
                      <Shield size={12} className="text-slate-400" />
                      <span>{user.Role}</span>
                    </div>
                  </div>
                </div>

                <span
                  className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                    user.Status === 'Active'
                      ? 'bg-emerald-50 text-emerald-800 border-emerald-300'
                      : 'bg-slate-100 text-slate-600 border-slate-300'
                  }`}
                >
                  {user.Status}
                </span>
              </div>

              {/* Workload Indicator Meter */}
              <div className="space-y-1.5 pt-1">
                <div className="flex justify-between text-xs font-semibold">
                  <span className="text-slate-600 flex items-center gap-1">
                    <Activity size={13} className="text-blue-500" />
                    Capacity Load:
                  </span>
                  <span
                    className={`text-[11px] font-bold ${
                      workloadLevel === 'High'
                        ? 'text-red-600'
                        : workloadLevel === 'Light'
                        ? 'text-emerald-600'
                        : 'text-blue-600'
                    }`}
                  >
                    {workloadLevel} ({activePoints} SP)
                  </span>
                </div>
                <div
                  className="w-full bg-slate-100 h-2 rounded-full overflow-hidden border border-slate-200"
                  title="Dihitung hanya dari task aktif (status selain Done)"
                >
                  <div
                    className={`h-full ${workloadColor} transition-all`}
                    style={{ width: `${Math.min(100, (activePoints / 25) * 100)}%` }}
                  />
                </div>
              </div>

              {/* Workload Metric Badges */}
              <div className="grid grid-cols-4 gap-2 text-center pt-2 border-t border-slate-100 text-xs">
                <div className="p-1.5 bg-slate-50 rounded">
                  <div className="font-mono font-bold text-slate-800">{totalCount}</div>
                  <div className="text-[10px] text-slate-400 uppercase">Total</div>
                </div>

                <div
                  className="p-1.5 bg-blue-50 rounded"
                  title="Jumlah task pada Active Sprint di semua project dengan status selain Done"
                >
                  <div className="font-mono font-bold text-blue-700">{inProgressItems}</div>
                  <div className="text-[10px] text-blue-500 uppercase">In Prog</div>
                </div>

                <div className="p-1.5 bg-emerald-50 rounded">
                  <div className="font-mono font-bold text-emerald-700">{completedItems}</div>
                  <div className="text-[10px] text-emerald-500 uppercase">Done</div>
                </div>

                <div className={`p-1.5 rounded ${overdueItems > 0 ? 'bg-red-50 text-red-700' : 'bg-slate-50 text-slate-500'}`}>
                  <div className="font-mono font-bold">{overdueItems}</div>
                  <div className="text-[10px] uppercase">Overdue</div>
                </div>
              </div>

              {/* Email */}
              <div className="text-[11px] text-slate-400 flex items-center gap-1.5 truncate pt-1">
                <Mail size={12} className="shrink-0" />
                <span className="truncate">{user.Email}</span>
              </div>

              {/* Member Actions */}
              <div className="flex items-center justify-between gap-2 pt-2.5 border-t border-slate-100">
                <button
                  type="button"
                  disabled={isToggling}
                  onClick={() => handleToggleUserStatus(user)}
                  className={`flex-1 px-2.5 py-1.5 rounded-md text-[11px] font-semibold border flex items-center justify-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50 ${
                    isInactive
                      ? 'bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border-emerald-200'
                      : 'bg-amber-50 hover:bg-amber-100 text-amber-800 border-amber-200'
                  }`}
                  title={isInactive ? 'Aktifkan kembali anggota tim' : 'Nonaktifkan anggota tim'}
                >
                  {isInactive ? (
                    <>
                      <UserCheck size={13} />
                      <span>{isToggling ? 'Memproses...' : 'Aktifkan'}</span>
                    </>
                  ) : (
                    <>
                      <UserX size={13} />
                      <span>{isToggling ? 'Memproses...' : 'Nonaktifkan'}</span>
                    </>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => setUserToDelete(user)}
                  className="px-2.5 py-1.5 rounded-md text-[11px] font-semibold border border-red-200 bg-white hover:bg-red-50 text-red-600 flex items-center justify-center gap-1 transition-colors cursor-pointer"
                  title="Hapus anggota tim"
                >
                  <Trash2 size={13} />
                  <span>Hapus</span>
                </button>
              </div>
            </div>
          );
        })}
      </div>
      )}

      {/* Confirm Delete Team Member Modal */}
      <ConfirmDeleteModal
        isOpen={!!userToDelete}
        title="Hapus Team Member"
        itemCode={userToDelete?.UserID}
        itemName={userToDelete?.FullName || ''}
        description="Anggota tim ini akan dihapus dari Google Spreadsheet (tab Users & ProjectMembers) dan otomatis dilepas dari assignment task atau sub-task terkait."
        confirmLabel="Hapus Member"
        onConfirm={async () => {
          if (userToDelete) {
            await deleteUser(userToDelete.UserID);
          }
        }}
        onClose={() => setUserToDelete(null)}
      />

      {/* Add User Modal */}
      {isAddModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4">
          <div className="bg-white rounded-xl shadow-2xl border border-slate-200 max-w-md w-full overflow-hidden animate-in fade-in zoom-in-95 duration-150">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between bg-slate-50">
              <div className="flex items-center gap-2 font-bold text-slate-900 text-sm">
                <UserPlus size={18} className="text-blue-600" />
                Add Team Member
              </div>
              <button
                onClick={() => setIsAddModalOpen(false)}
                className="text-slate-400 hover:text-slate-600 p-1 cursor-pointer"
              >
                &times;
              </button>
            </div>

            <form onSubmit={handleCreateUser} className="p-6 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Full Name <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="e.g. Budi Santoso"
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-md focus:ring-1 focus:ring-blue-500 focus:outline-hidden"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Email Address <span className="text-red-500">*</span>
                </label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="e.g. budi@company.com"
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-md focus:ring-1 focus:ring-blue-500 focus:outline-hidden"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Role
                </label>
                <select
                  value={role}
                  onChange={(e) => setRole(e.target.value as UserRole)}
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-md bg-white"
                >
                  <option value="Administrator">Administrator</option>
                  <option value="PMO">PMO</option>
                  <option value="Project Manager">Project Manager</option>
                  <option value="Team Member">Team Member</option>
                  <option value="Viewer">Viewer</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Status
                </label>
                <select
                  value={status}
                  onChange={(e) => setStatus(e.target.value as any)}
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-md bg-white"
                >
                  <option value="Active">Active</option>
                  <option value="Inactive">Inactive</option>
                </select>
              </div>

              <div className="pt-2 flex items-center justify-end gap-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setIsAddModalOpen(false)}
                  className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-md cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="px-4 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-md shadow-xs cursor-pointer disabled:opacity-50"
                >
                  {isSubmitting ? 'Adding...' : 'Add Member'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
