import React, { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react';
import {
  Project,
  Epic,
  Sprint,
  WorkItem,
  SubTask,
  LinkedWorkItem,
  UserProfile,
  DatabaseStatus,
  SprintScopeLog,
  normalizeWorkItemStatus,
  normalizeTaskEstimation,
  getTaskEstimationMandays,
} from '../types/index.ts';
import { api } from '../services/api.ts';

export type ActiveView =
  | 'daily-job'
  | 'backlog'
  | 'board'
  | 'epics'
  | 'team'
  | 'reports'
  | 'settings';

interface Toast {
  id: string;
  type: 'success' | 'error' | 'info';
  message: string;
}

interface SystemUser {
  displayName: string;
  email: string;
}

interface AppContextType {
  // Active system user
  user: SystemUser | null;

  // DB
  dbStatus: DatabaseStatus | null;
  isLoadingDb: boolean;
  setupDatabase: (folderId?: string, customSpreadsheetId?: string, sheetName?: string) => Promise<boolean>;
  reconnectDatabase: (spreadsheetId: string) => Promise<boolean>;
  refreshDbHealth: () => Promise<DatabaseStatus | null>;

  // Navigation
  currentView: ActiveView;
  setCurrentView: (view: ActiveView) => void;

  // Selected project
  activeProjectId: string;
  setActiveProjectId: (id: string) => void;
  switchProject: (id: string) => void;
  activeProject: Project | null;

  // Data
  projects: Project[];
  epics: Epic[];
  sprints: Sprint[];
  workItems: WorkItem[];
  subtasks: SubTask[];
  linkedItems: LinkedWorkItem[];
  users: UserProfile[];
  sprintScopeLogs: SprintScopeLog[];

  // Loading
  isLoadingData: boolean;
  isSwitchingProject: boolean;
  refreshData: () => Promise<void>;

  // Drawer
  selectedWorkItemId: string | null;
  setSelectedWorkItemId: (id: string | null) => void;

  // Actions
  createProject: (data: Partial<Project>) => Promise<Project | null>;
  updateProject: (id: string, data: Partial<Project>) => Promise<void>;
  deleteProject: (id: string) => Promise<void>;
  createEpic: (data: { ProjectID: string; EpicName: string }) => Promise<Epic | null>;
  updateEpic: (id: string, data: { EpicName: string }) => Promise<void>;
  deleteEpic: (id: string) => Promise<void>;
  createSprint: (data: Partial<Sprint>) => Promise<Sprint | null>;
  updateSprint: (id: string, data: Partial<Sprint>) => Promise<void>;
  completeSprint: (id: string, unfinishedAction: 'backlog' | 'sprint', targetSprintId?: string) => Promise<void>;
  createWorkItem: (data: Partial<WorkItem>) => Promise<WorkItem | null>;
  updateWorkItem: (id: string, data: Partial<WorkItem>) => Promise<void>;
  moveWorkItemSprint: (id: string, targetSprintId: string) => Promise<void>;
  deleteWorkItem: (id: string) => Promise<void>;
  createSubTask: (data: Partial<SubTask>) => Promise<SubTask | null>;
  updateSubTask: (id: string, data: Partial<SubTask>) => Promise<void>;
  deleteSubTask: (id: string) => Promise<void>;
  createLink: (data: Partial<LinkedWorkItem>) => Promise<void>;
  deleteLink: (id: string) => Promise<void>;
  createUser: (data: Partial<UserProfile>) => Promise<void>;
  updateUser: (id: string, data: Partial<UserProfile>) => Promise<void>;
  deleteUser: (id: string) => Promise<void>;

  // Toast
  toasts: Toast[];
  showToast: (message: string, type?: 'success' | 'error' | 'info') => void;
  removeToast: (id: string) => void;
}

const AppContext = createContext<AppContextType | undefined>(undefined);

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [dbStatus, setDbStatus] = useState<DatabaseStatus | null>(null);
  const [isLoadingDb, setIsLoadingDb] = useState<boolean>(true);
  const [currentView, setCurrentView] = useState<ActiveView>('backlog');

  const [activeProjectId, setActiveProjectId] = useState<string>('');
  const [projects, setProjects] = useState<Project[]>([]);
  const [epics, setEpics] = useState<Epic[]>([]);
  const [sprints, setSprints] = useState<Sprint[]>([]);
  const [workItems, setWorkItems] = useState<WorkItem[]>([]);
  const [subtasks, setSubtasks] = useState<SubTask[]>([]);
  const [linkedItems, setLinkedItems] = useState<LinkedWorkItem[]>([]);
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [sprintScopeLogs, setSprintScopeLogs] = useState<SprintScopeLog[]>([]);
  const [isLoadingData, setIsLoadingData] = useState<boolean>(false);
  const [isSwitchingProject, setIsSwitchingProject] = useState<boolean>(false);
  const switchStartedAtRef = useRef<number | null>(null);

  const [selectedWorkItemId, setSelectedWorkItemId] = useState<string | null>(null);
  const [toasts, setToasts] = useState<Toast[]>([]);

  const showToast = useCallback((message: string, type: 'success' | 'error' | 'info' = 'info') => {
    const id = Date.now().toString(36) + Math.random().toString(36).substr(2, 4);
    setToasts((prev) => [...prev, { id, type, message }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4500);
  }, []);

  const removeToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const user: SystemUser | null = dbStatus?.isConnected
    ? {
        displayName: 'PMO Admin',
        email: dbStatus.serviceAccountEmail || 'pmo@system',
      }
    : null;

  // Check DB health via permanent server Service Account
  const refreshDbHealth = useCallback(async () => {
    try {
      setIsLoadingDb(true);
      const res = await api.getDbHealth();
      setDbStatus(res);
      return res;
    } catch (err: any) {
      console.error('Failed to get DB health:', err);
      return null;
    } finally {
      setIsLoadingDb(false);
    }
  }, []);

  // Fetch all data for current active project
  const refreshData = useCallback(async () => {
    if (!dbStatus?.isConnected) return;
    try {
      setIsLoadingData(true);
      const [projs, allUsers] = await Promise.all([
        api.getProjects(),
        api.getUsers(),
      ]);

      setProjects(projs || []);
      setUsers(allUsers || []);

      // Determine active project (reset if deleted or empty)
      let currentProjId = activeProjectId;
      const exists = projs && projs.some((p: Project) => p.ProjectID === currentProjId);
      if ((!currentProjId || !exists) && projs && projs.length > 0) {
        currentProjId = projs[0].ProjectID;
        setActiveProjectId(currentProjId);
      } else if (!exists) {
        currentProjId = '';
        setActiveProjectId('');
      }

      if (currentProjId) {
        const [projEpics, projSprints, projItems, projSubtasks, projLinks, projScopeLogs] = await Promise.all([
          api.getEpics(currentProjId),
          api.getSprints(currentProjId),
          api.getWorkItems(currentProjId),
          api.getSubtasks(undefined, currentProjId),
          api.getLinkedItems(),
          api.getSprintScopeLogs(currentProjId).catch(() => []),
        ]);
        setEpics(projEpics || []);
        setSprints(projSprints || []);
        setWorkItems(
          (projItems || []).map((w: WorkItem) => ({
            ...w,
            Status: normalizeWorkItemStatus(w.Status),
            StoryPoints: Number(w.StoryPoints) || 0,
            Progress: Number(w.Progress) || 0,
            Estimation: normalizeTaskEstimation(w.Estimation),
            EstimationMandays: getTaskEstimationMandays(w.Estimation),
            StartedAt: w.StartedAt ? String(w.StartedAt) : '',
            DoneAt: w.DoneAt ? String(w.DoneAt) : '',
          }))
        );
        setSubtasks(
          (projSubtasks || []).map((s: SubTask) => ({
            ...s,
            Status: normalizeWorkItemStatus(s.Status),
            Progress: Number(s.Progress) || 0,
            Estimation: normalizeTaskEstimation(s.Estimation),
            EstimationMandays: getTaskEstimationMandays(s.Estimation),
            StartedAt: s.StartedAt ? String(s.StartedAt) : '',
            DoneAt: s.DoneAt ? String(s.DoneAt) : '',
          }))
        );
        setLinkedItems(projLinks || []);
        setSprintScopeLogs(projScopeLogs || []);
      } else {
        setEpics([]);
        setSprints([]);
        setWorkItems([]);
        setSubtasks([]);
        setLinkedItems([]);
        setSprintScopeLogs([]);
      }
    } catch (err: any) {
      console.error('Failed to load project data:', err);
      showToast(err.message || 'Gagal memuat data dari Google Spreadsheet.', 'error');
    } finally {
      if (switchStartedAtRef.current !== null) {
        const elapsed = Date.now() - switchStartedAtRef.current;
        const remaining = Math.max(0, 750 - elapsed);
        switchStartedAtRef.current = null;
        if (remaining > 0) {
          await new Promise((resolve) => setTimeout(resolve, remaining));
        }
        setIsSwitchingProject(false);
      }
      setIsLoadingData(false);
    }
  }, [dbStatus?.isConnected, activeProjectId, showToast]);

  const switchProject = useCallback(
    (id: string) => {
      if (!id || id === activeProjectId) return;
      switchStartedAtRef.current = Date.now();
      setIsSwitchingProject(true);
      setSelectedWorkItemId(null);
      setActiveProjectId(id);
    },
    [activeProjectId]
  );

  // Initial DB health check on mount
  useEffect(() => {
    refreshDbHealth();
  }, [refreshDbHealth]);

  // Load project data once DB is connected
  useEffect(() => {
    if (dbStatus?.isConnected) {
      refreshData();
    }
  }, [dbStatus?.isConnected, activeProjectId, refreshData]);

  const setupDatabase = async (folderId?: string, customSpreadsheetId?: string, sheetName: string = 'DB_Project') => {
    try {
      setIsLoadingDb(true);
      const res = await api.setupDatabase(folderId, customSpreadsheetId, sheetName);
      if (res.success) {
        showToast(`Google Spreadsheet "${sheetName}" ready and verified!`, 'success');
        await refreshDbHealth();
        await refreshData();
        return true;
      }
      return false;
    } catch (err: any) {
      showToast(err.message || 'Database setup failed', 'error');
      return false;
    } finally {
      setIsLoadingDb(false);
    }
  };

  const reconnectDatabase = async (spreadsheetId: string) => {
    try {
      setIsLoadingDb(true);
      const res = await api.reconnectDatabase(spreadsheetId);
      if (res.success) {
        showToast('Successfully reconnected to spreadsheet!', 'success');
        await refreshDbHealth();
        await refreshData();
        return true;
      }
      return false;
    } catch (err: any) {
      showToast(err.message || 'Failed to reconnect database', 'error');
      return false;
    } finally {
      setIsLoadingDb(false);
    }
  };

  // CRUD actions
  const createProject = async (data: Partial<Project>): Promise<Project | null> => {
    try {
      const created = await api.createProject(data);
      showToast(`Project ${created.ProjectName} [${created.ProjectInitial}] created!`, 'success');
      await refreshData();
      setActiveProjectId(created.ProjectID);
      return created;
    } catch (err: any) {
      showToast(err.message, 'error');
      return null;
    }
  };

  const updateProject = async (id: string, data: Partial<Project>) => {
    try {
      await api.updateProject(id, data);
      showToast('Project updated successfully.', 'success');
      await refreshData();
    } catch (err: any) {
      showToast(err.message, 'error');
    }
  };

  const deleteProject = async (id: string) => {
    try {
      await api.deleteProject(id);
      if (selectedWorkItemId) setSelectedWorkItemId(null);
      showToast('Project berhasil dihapus dari Google Spreadsheet.', 'info');
      await refreshData();
    } catch (err: any) {
      showToast(err.message, 'error');
    }
  };

  const createEpic = async (data: { ProjectID: string; EpicName: string }): Promise<Epic | null> => {
    try {
      const created = await api.createEpic(data);
      showToast(`Epic "${created.EpicName}" created!`, 'success');
      await refreshData();
      return created;
    } catch (err: any) {
      showToast(err.message, 'error');
      return null;
    }
  };

  const updateEpic = async (id: string, data: { EpicName: string }) => {
    try {
      await api.updateEpic(id, data);
      showToast('Epic updated.', 'success');
      await refreshData();
    } catch (err: any) {
      showToast(err.message, 'error');
    }
  };

  const deleteEpic = async (id: string) => {
    try {
      await api.deleteEpic(id);
      showToast('Epic deleted. Associated items retained.', 'info');
      await refreshData();
    } catch (err: any) {
      showToast(err.message, 'error');
    }
  };

  const createSprint = async (data: Partial<Sprint>): Promise<Sprint | null> => {
    try {
      const created = await api.createSprint({ ...data, ProjectID: activeProjectId });
      showToast(`Sprint "${created.SprintName}" created!`, 'success');
      await refreshData();
      return created;
    } catch (err: any) {
      showToast(err.message, 'error');
      return null;
    }
  };

  const updateSprint = async (id: string, data: Partial<Sprint>) => {
    try {
      await api.updateSprint(id, data);
      showToast('Sprint updated.', 'success');
      await refreshData();
    } catch (err: any) {
      showToast(err.message, 'error');
    }
  };

  const completeSprint = async (
    id: string,
    unfinishedAction: 'backlog' | 'sprint',
    targetSprintId?: string
  ) => {
    try {
      const res = await api.completeSprint(id, unfinishedAction, targetSprintId);
      showToast(res.message || 'Sprint completed!', 'success');
      await refreshData();
    } catch (err: any) {
      showToast(err.message, 'error');
    }
  };

  const actorId = user?.email || user?.displayName || 'PMO System';

  const createWorkItem = async (data: Partial<WorkItem>): Promise<WorkItem | null> => {
    try {
      const created = await api.createWorkItem({
        ...data,
        ProjectID: activeProjectId,
        ReporterID: actorId,
      });
      showToast(`${created.WorkItemID} created in Backlog!`, 'success');
      await refreshData();
      return created;
    } catch (err: any) {
      showToast(err.message, 'error');
      return null;
    }
  };

  const updateWorkItem = async (id: string, data: Partial<WorkItem>) => {
    try {
      await api.updateWorkItem(id, data, actorId);
      showToast(`${id} updated.`, 'success');
      await refreshData();
    } catch (err: any) {
      showToast(err.message, 'error');
    }
  };

  const moveWorkItemSprint = async (id: string, targetSprintId: string) => {
    setWorkItems((prev) =>
      prev.map((w) => (w.WorkItemID === id ? { ...w, SprintID: targetSprintId } : w))
    );
    try {
      await api.moveWorkItemSprint(id, targetSprintId, actorId);
      showToast(
        `${id} moved to ${targetSprintId ? 'Sprint' : 'Backlog'}.`,
        'success'
      );
      await refreshData();
    } catch (err: any) {
      showToast(err.message, 'error');
      await refreshData();
    }
  };

  const deleteWorkItem = async (id: string) => {
    try {
      await api.deleteWorkItem(id);
      showToast(`${id} berhasil dihapus.`, 'info');
      if (selectedWorkItemId === id) setSelectedWorkItemId(null);
      await refreshData();
    } catch (err: any) {
      showToast(err.message, 'error');
    }
  };

  const createSubTask = async (data: Partial<SubTask>): Promise<SubTask | null> => {
    try {
      const created = await api.createSubtask({
        ...data,
        ProjectID: activeProjectId,
        ReporterID: actorId,
      });
      showToast(`Sub-task ${created.SubTaskID} created!`, 'success');
      await refreshData();
      return created;
    } catch (err: any) {
      showToast(err.message, 'error');
      return null;
    }
  };

  const updateSubTask = async (id: string, data: Partial<SubTask>) => {
    try {
      await api.updateSubtask(id, data, actorId);
      showToast('Sub-task updated.', 'success');
      await refreshData();
    } catch (err: any) {
      showToast(err.message, 'error');
    }
  };

  const deleteSubTask = async (id: string) => {
    try {
      await api.deleteSubtask(id);
      showToast('Sub-task removed.', 'info');
      await refreshData();
    } catch (err: any) {
      showToast(err.message, 'error');
    }
  };

  const createLink = async (data: Partial<LinkedWorkItem>) => {
    try {
      await api.createLink({ ...data, CreatedBy: actorId });
      showToast('Dependency link established.', 'success');
      await refreshData();
    } catch (err: any) {
      showToast(err.message, 'error');
    }
  };

  const deleteLink = async (id: string) => {
    try {
      await api.deleteLink(id);
      showToast('Dependency link removed.', 'info');
      await refreshData();
    } catch (err: any) {
      showToast(err.message, 'error');
    }
  };

  const createUser = async (data: Partial<UserProfile>) => {
    try {
      await api.createUser(data);
      showToast(`Team member ${data.FullName} added!`, 'success');
      await refreshData();
    } catch (err: any) {
      showToast(err.message, 'error');
    }
  };

  const updateUser = async (id: string, data: Partial<UserProfile>) => {
    try {
      const updated = await api.updateUser(id, data);
      showToast(
        data.Status === 'Inactive'
          ? `${updated.FullName} telah dinonaktifkan.`
          : data.Status === 'Active'
          ? `${updated.FullName} telah diaktifkan kembali.`
          : `Data ${updated.FullName} diperbarui.`,
        'success'
      );
      await refreshData();
    } catch (err: any) {
      showToast(err.message, 'error');
    }
  };

  const deleteUser = async (id: string) => {
    try {
      const res = await api.deleteUser(id);
      showToast(res.message || 'Team member berhasil dihapus.', 'info');
      await refreshData();
    } catch (err: any) {
      showToast(err.message, 'error');
    }
  };

  const activeProject = projects.find((p) => p.ProjectID === activeProjectId) || null;

  return (
    <AppContext.Provider
      value={{
        user,
        dbStatus,
        isLoadingDb,
        setupDatabase,
        reconnectDatabase,
        refreshDbHealth,
        currentView,
        setCurrentView,
        activeProjectId,
        setActiveProjectId,
        switchProject,
        activeProject,
        projects,
        epics,
        sprints,
        workItems,
        subtasks,
        linkedItems,
        users,
        sprintScopeLogs,
        isLoadingData,
        isSwitchingProject,
        refreshData,
        selectedWorkItemId,
        setSelectedWorkItemId,
        createProject,
        updateProject,
        deleteProject,
        createEpic,
        updateEpic,
        deleteEpic,
        createSprint,
        updateSprint,
        completeSprint,
        createWorkItem,
        updateWorkItem,
        moveWorkItemSprint,
        deleteWorkItem,
        createSubTask,
        updateSubTask,
        deleteSubTask,
        createLink,
        deleteLink,
        createUser,
        updateUser,
        deleteUser,
        toasts,
        showToast,
        removeToast,
      }}
    >
      {children}
    </AppContext.Provider>
  );
};

export const useApp = () => {
  const context = useContext(AppContext);
  if (!context) {
    throw new Error('useApp must be used within an AppProvider');
  }
  return context;
};
