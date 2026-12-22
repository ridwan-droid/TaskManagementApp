import express, { Request, Response } from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import {
  SCHEMA_TABS,
  TARGET_FOLDER_ID,
  loadDbConfig,
  saveDbConfig,
  googleApiFetch,
  setupOrConnectSpreadsheet,
  getSheetValues,
  getTabObjects,
  appendSheetRows,
  overwriteSheetTab,
  ensureTabExists,
  ensureTabHeaders,
} from './server/googleSheets.ts';
import {
  hasServiceAccountEnv,
  isServiceAccountConfigured,
  getServiceAccountEmail,
  getServiceAccountConfigError,
  getServiceAccountAccessToken,
  clearServiceAccountTokenCache,
} from './server/serviceAccountAuth.ts';
import {
  getGmailSenderEmail,
  isGmailSmtpConfigured,
  sendMailViaGmailSmtp,
} from './server/gmailSmtp.ts';
import {
  Project,
  Epic,
  Sprint,
  WorkItem,
  SubTask,
  LinkedWorkItem,
  UserProfile,
  ProjectMember,
  Comment,
  SprintScopeLog,
  STATUS_PROGRESS_MAP,
  WorkItemStatus,
  normalizeWorkItemStatus,
  normalizeTaskEstimation,
  getTaskEstimationMandays,
  formatAssigneeIds,
} from './src/types/index.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
app.use(express.json({ limit: '10mb' }));

// Helper to extract bearer token
function getBearerToken(req: Request): string | null {
  const authHeader = req.headers.authorization;
  if (!authHeader) return null;
  return authHeader.replace(/^Bearer\s+/i, '').trim();
}

// Middleware to ensure token (supports user Bearer token OR permanent server-side Service Account)
async function requireAuth(req: Request, res: Response, next: Function) {
  const userToken = getBearerToken(req);
  if (userToken) {
    (req as any).token = userToken;
    (req as any).authMode = 'oauth';
    return next();
  }

  if (isServiceAccountConfigured()) {
    try {
      const saToken = await getServiceAccountAccessToken();
      (req as any).token = saToken;
      (req as any).authMode = 'service_account';
      return next();
    } catch (err: any) {
      clearServiceAccountTokenCache();
      return res.status(401).json({
        error: `Service Account authentication failed: ${err.message}`,
      });
    }
  }

  return res.status(401).json({
    error: 'Google Authentication required. Please connect your Google account or configure GOOGLE_SERVICE_ACCOUNT_JSON.',
  });
}

// In-memory counter cache to assist atomic sequential ID generation
const idLocks: Record<string, number> = {};

function workItemToRow(w: WorkItem): (string | number | boolean)[] {
  return [
    w.WorkItemID,
    w.ProjectID,
    w.Type,
    w.Summary,
    w.Description,
    w.EpicID,
    w.Priority,
    w.AssigneeID,
    w.StartDate,
    w.DueDate,
    w.StoryPoints,
    w.ReporterID,
    w.Status,
    w.Progress,
    w.SprintID,
    w.CreatedAt,
    w.UpdatedAt,
    w.IsArchived,
    normalizeTaskEstimation(w.Estimation),
    w.StartedAt || '',
    w.DoneAt || '',
    getTaskEstimationMandays(w.Estimation),
  ];
}

function subTaskToRow(s: SubTask): (string | number | boolean)[] {
  return [
    s.SubTaskID,
    s.ParentTaskID,
    s.ProjectID,
    s.SubTaskName,
    s.Description,
    s.AssigneeID,
    s.Priority,
    s.StartDate,
    s.DueDate,
    s.Status,
    s.Progress,
    s.ReporterID,
    s.CreatedAt,
    s.UpdatedAt,
    normalizeTaskEstimation(s.Estimation),
    s.StartedAt || '',
    s.DoneAt || '',
    getTaskEstimationMandays(s.Estimation),
  ];
}

function computeLifecycleTimestamps(
  current: { Status?: string; CreatedAt?: string; StartedAt?: string; DoneAt?: string },
  nextStatus: WorkItemStatus,
  now: string
): { CreatedAt: string; StartedAt: string; DoneAt: string } {
  const prevStatus = normalizeWorkItemStatus(current.Status);
  const createdAt = (current.CreatedAt || now).trim();
  let startedAt = (current.StartedAt || '').trim();
  let doneAt = (current.DoneAt || '').trim();

  // Save timestamp when card transitions from To Do to another status
  if (prevStatus === 'To Do' && nextStatus !== 'To Do' && !startedAt) {
    startedAt = now;
  }

  // Save timestamp when status becomes Done; clear if reopened from Done
  if (nextStatus === 'Done') {
    if (prevStatus !== 'Done' || !doneAt) {
      doneAt = now;
    }
  } else {
    doneAt = '';
  }

  return {
    CreatedAt: createdAt,
    StartedAt: startedAt,
    DoneAt: doneAt,
  };
}

function sprintScopeLogToRow(log: SprintScopeLog): (string | number | boolean)[] {
  return [
    log.LogID,
    log.ProjectID,
    log.SprintID,
    log.SprintName,
    log.WorkItemID,
    log.WorkItemType,
    log.Summary,
    Number(log.StoryPoints) || 0,
    normalizeTaskEstimation(log.Estimation),
    log.PreviousSprintID || '',
    log.SprintStatusAtAdd,
    log.Source,
    log.AddedBy,
    log.AddedAt,
  ];
}

async function recordSprintScopeAdditions(
  spreadsheetId: string,
  token: string,
  entries: Array<{
    workItem: WorkItem;
    targetSprintId: string;
    previousSprintId: string;
    source: string;
    addedBy: string;
  }>
) {
  const validEntries = entries.filter(
    (e) => e.targetSprintId && e.targetSprintId !== e.previousSprintId
  );
  if (validEntries.length === 0) return;

  try {
    await ensureTabExists(spreadsheetId, 'SprintScopeLogs', SCHEMA_TABS.SprintScopeLogs, token);
    const sprints = await getTabObjects<Sprint>(spreadsheetId, 'Sprints', token);
    const now = new Date().toISOString();

    const rows: (string | number | boolean)[][] = [];
    for (const entry of validEntries) {
      const targetSprint = sprints.find((s) => s.SprintID === entry.targetSprintId);
      if (!targetSprint) continue;
      const log: SprintScopeLog = {
        LogID: `SLOG-${Date.now().toString(36).toUpperCase()}-${Math.random()
          .toString(36)
          .slice(2, 6)
          .toUpperCase()}`,
        ProjectID: entry.workItem.ProjectID,
        SprintID: targetSprint.SprintID,
        SprintName: targetSprint.SprintName,
        WorkItemID: entry.workItem.WorkItemID,
        WorkItemType: entry.workItem.Type,
        Summary: entry.workItem.Summary,
        StoryPoints: Number(entry.workItem.StoryPoints) || 0,
        Estimation: normalizeTaskEstimation(entry.workItem.Estimation),
        PreviousSprintID: entry.previousSprintId || '',
        SprintStatusAtAdd: targetSprint.Status,
        Source: entry.source,
        AddedBy: entry.addedBy || 'PMO System',
        AddedAt: now,
      };
      rows.push(sprintScopeLogToRow(log));
    }

    if (rows.length > 0) {
      await appendSheetRows(spreadsheetId, 'SprintScopeLogs', rows, token);
    }
  } catch (err) {
    console.warn('Failed to record sprint scope addition:', err);
  }
}

// -------------------------------------------------------------
// Database Health & Setup Endpoints
// -------------------------------------------------------------

app.get('/api/db/health', async (req: Request, res: Response) => {
  const config = loadDbConfig();
  const userToken = getBearerToken(req);
  const saConfigured = isServiceAccountConfigured();
  const saEmail = getServiceAccountEmail();
  const saConfigError = hasServiceAccountEnv() ? getServiceAccountConfigError() : null;

  let token: string | null = userToken;
  let authMode: 'oauth' | 'service_account' | 'none' = userToken ? 'oauth' : 'none';

  if (!token && saConfigured) {
    try {
      token = await getServiceAccountAccessToken();
      authMode = 'service_account';
    } catch (err: any) {
      clearServiceAccountTokenCache();
      return res.json({
        isConnected: false,
        isConfigured: Boolean(config.spreadsheetId),
        requiresAuth: true,
        authMode: 'service_account',
        serviceAccountConfigured: true,
        serviceAccountEmail: saEmail,
        spreadsheetId: config.spreadsheetId,
        spreadsheetUrl: config.spreadsheetUrl,
        folderId: config.folderId,
        sheetTitle: config.sheetTitle,
        lastChecked: new Date().toISOString(),
        tabsFound: [],
        missingTabs: [],
        counts: {},
        error: err.message,
        message: `Gagal autentikasi Service Account (${saEmail}): ${err.message}`,
      });
    }
  }

  if (!config.spreadsheetId) {
    return res.json({
      isConnected: false,
      isConfigured: false,
      requiresAuth: !token,
      authMode,
      serviceAccountConfigured: saConfigured,
      serviceAccountEmail: saEmail,
      spreadsheetId: null,
      spreadsheetUrl: null,
      folderId: config.folderId,
      sheetTitle: config.sheetTitle,
      lastChecked: new Date().toISOString(),
      tabsFound: [],
      missingTabs: Object.keys(SCHEMA_TABS),
      counts: {},
      error: saConfigError,
      message: saConfigError || 'No Google Spreadsheet connected yet. Please run the Database Setup Wizard.',
    });
  }

  if (!token) {
    return res.json({
      isConnected: false,
      isConfigured: true,
      requiresAuth: true,
      authMode: 'none',
      serviceAccountConfigured: saConfigured,
      serviceAccountEmail: saEmail,
      spreadsheetId: config.spreadsheetId,
      spreadsheetUrl: config.spreadsheetUrl,
      folderId: config.folderId,
      sheetTitle: config.sheetTitle,
      lastChecked: new Date().toISOString(),
      tabsFound: [],
      missingTabs: [],
      counts: {},
      error: saConfigError,
      message: saConfigError || 'Spreadsheet sudah terhubung. Silakan login akun Google atau aktifkan Service Account permanen.',
    });
  }

  try {
    const meta = await googleApiFetch(
      `https://sheets.googleapis.com/v4/spreadsheets/${config.spreadsheetId}`,
      token
    );
    let tabsFound = (meta.sheets || []).map((s: any) => s.properties?.title);
    const requiredTabs = Object.keys(SCHEMA_TABS);
    let missingTabs = requiredTabs.filter((t) => !tabsFound.includes(t));

    // Seamlessly auto-create newly introduced SprintScopeLogs tab on already-initialized spreadsheets
    if (
      missingTabs.length === 1 &&
      missingTabs[0] === 'SprintScopeLogs' &&
      tabsFound.includes('Projects') &&
      tabsFound.includes('WorkItems')
    ) {
      try {
        await ensureTabExists(
          config.spreadsheetId,
          'SprintScopeLogs',
          SCHEMA_TABS.SprintScopeLogs,
          token
        );
        tabsFound = [...tabsFound, 'SprintScopeLogs'];
        missingTabs = [];
      } catch (err) {
        console.warn('Could not auto-create SprintScopeLogs tab:', err);
      }
    }

    // Ensure new WorkItems / SubTasks lifecycle columns (StartedAt, DoneAt) exist in existing spreadsheets
    if (tabsFound.includes('WorkItems')) {
      await ensureTabHeaders(config.spreadsheetId, 'WorkItems', SCHEMA_TABS.WorkItems, token);
    }
    if (tabsFound.includes('SubTasks')) {
      await ensureTabHeaders(config.spreadsheetId, 'SubTasks', SCHEMA_TABS.SubTasks, token);
    }

    // Sample counts
    const counts: Record<string, number> = {};
    for (const tab of ['Projects', 'WorkItems', 'Sprints', 'Users']) {
      if (tabsFound.includes(tab)) {
        try {
          const rows = await getSheetValues(config.spreadsheetId, tab, token);
          counts[tab] = Math.max(0, rows.length - 1);
        } catch {
          counts[tab] = 0;
        }
      }
    }

    return res.json({
      isConnected: missingTabs.length === 0,
      isConfigured: true,
      requiresAuth: false,
      authMode,
      serviceAccountConfigured: saConfigured,
      serviceAccountEmail: saEmail,
      spreadsheetId: config.spreadsheetId,
      spreadsheetUrl: config.spreadsheetUrl,
      folderId: config.folderId,
      sheetTitle: meta.properties?.title || config.sheetTitle,
      lastChecked: new Date().toISOString(),
      tabsFound,
      missingTabs,
      counts,
    });
  } catch (err: any) {
    const isAuthErr = err.status === 401 || err.status === 403 || /invalid authentication|credentials|unauthorized|permission/i.test(err.message || '');
    const isSaPermissionErr = authMode === 'service_account' && err.status === 403;
    return res.status(200).json({
      isConnected: false,
      isConfigured: true,
      requiresAuth: isAuthErr && authMode !== 'service_account',
      authMode,
      serviceAccountConfigured: saConfigured,
      serviceAccountEmail: saEmail,
      spreadsheetId: config.spreadsheetId,
      spreadsheetUrl: config.spreadsheetUrl,
      folderId: config.folderId,
      sheetTitle: config.sheetTitle,
      lastChecked: new Date().toISOString(),
      tabsFound: [],
      missingTabs: isAuthErr ? [] : Object.keys(SCHEMA_TABS),
      counts: {},
      error: err.message,
      message: isSaPermissionErr
        ? `Service Account (${saEmail}) belum punya akses ke spreadsheet DB_Project. Klik Share di Google Sheets dan tambahkan ${saEmail} sebagai Editor.`
        : isAuthErr
        ? 'Sesi otorisasi Google telah berakhir. Silakan Sign in dengan Google kembali untuk mengakses spreadsheet.'
        : err.message,
    });
  }
});

// Setup Wizard: Create or verify spreadsheet in target folder and initialize schema
app.post('/api/db/setup', requireAuth, async (req: Request, res: Response) => {
  const token = (req as any).token;
  const { folderId = TARGET_FOLDER_ID, customSpreadsheetId, sheetName = 'DB_Project' } = req.body;

  try {
    const result = await setupOrConnectSpreadsheet(token, folderId, customSpreadsheetId, sheetName);

    // Check if initial users or sample project should be seeded
    const users = await getTabObjects<UserProfile>(result.spreadsheetId, 'Users', token);
    if (users.length === 0) {
      const now = new Date().toISOString();
      const initialUsers: (string | boolean)[][] = [
        ['USR-1', 'PMO Lead', 'pmo@example.com', 'PMO', 'PL', 'Active', now],
        ['USR-2', 'Andri Wijaya', 'andri@example.com', 'Project Manager', 'AW', 'Active', now],
        ['USR-3', 'Budi Santoso', 'budi@example.com', 'Team Member', 'BS', 'Active', now],
        ['USR-4', 'Citra Dewi', 'citra@example.com', 'Team Member', 'CD', 'Active', now],
        ['USR-5', 'Dedi Pratama', 'dedi@example.com', 'Viewer', 'DP', 'Active', now],
      ];
      await appendSheetRows(result.spreadsheetId, 'Users', initialUsers, token);
    }

    // Check if projects tab is empty, seed initial sample project
    const projects = await getTabObjects<Project>(result.spreadsheetId, 'Projects', token);
    if (projects.length === 0) {
      const now = new Date().toISOString();
      const initialProject: (string | boolean)[][] = [
        [
          'PRJ-1',
          'Core Banking Transformation',
          'CBT',
          'Enterprise core banking platform upgrade and modern API migration.',
          'Andri Wijaya',
          '2026-11-01',
          '2026-12-31',
          'Active',
          now,
          now,
        ],
      ];
      await appendSheetRows(result.spreadsheetId, 'Projects', initialProject, token);

      // Seed initial Epics
      const initialEpics: (string | boolean)[][] = [
        ['EPIC-CBT-1', 'PRJ-1', 'Identity & Auth Modernization', now, now],
        ['EPIC-CBT-2', 'PRJ-1', 'Payment Gateway Integration', now, now],
        ['EPIC-CBT-3', 'PRJ-1', 'Customer Onboarding Flow', now, now],
      ];
      await appendSheetRows(result.spreadsheetId, 'Epics', initialEpics, token);

      // Seed initial Active Sprint (14 days)
      const startDate = '2026-11-09';
      const endDate = '2026-11-23';
      const initialSprint: (string | boolean)[][] = [
        [
          'SPR-CBT-1',
          'PRJ-1',
          'CBT Sprint 10',
          'Semua Development Selesai & Ready UAT',
          startDate,
          endDate,
          'Active',
          now,
          now,
        ],
      ];
      await appendSheetRows(result.spreadsheetId, 'Sprints', initialSprint, token);

      // Seed sample WorkItems
      const initialWorkItems: (string | number | boolean)[][] = [
        [
          'CBT2026-1',
          'PRJ-1',
          'Story',
          'Implement OAuth2 PKCE login flow for web app',
          'Implement secure authorization code flow with PKCE compliant with RFC 7636.',
          'EPIC-CBT-1',
          'Highest',
          'USR-2',
          '2026-11-09',
          '2026-11-15',
          5,
          'USR-1',
          'In Progress 50%',
          50,
          'SPR-CBT-1',
          now,
          now,
          false,
          'M',
          now,
          '',
          4,
        ],
        [
          'CBT2026-2',
          'PRJ-1',
          'Task',
          'Configure Google Drive & Sheets API sync service',
          'Set up bidirectional batch sync and sequential ID locks.',
          'EPIC-CBT-1',
          'High',
          'USR-3',
          '2026-11-09',
          '2026-11-16',
          3,
          'USR-1',
          'Ready UAT',
          85,
          'SPR-CBT-1',
          now,
          now,
          false,
          'S',
          now,
          '',
          2,
        ],
        [
          'CBT2026-3',
          'PRJ-1',
          'Bug',
          'Fix token expiration glitch on prolonged idle session',
          'User session token fails to refresh quietly in background when tab is hidden.',
          'EPIC-CBT-1',
          'Medium',
          'USR-4',
          '2026-11-10',
          '2026-11-14',
          2,
          'USR-2',
          'In Progress 20%',
          20,
          'SPR-CBT-1',
          now,
          now,
          false,
          'S',
          now,
          '',
          2,
        ],
        [
          'CBT2026-4',
          'PRJ-1',
          'Story',
          'Payment callback webhook signature verification',
          'Validate HMAC SHA256 signatures for payment webhooks.',
          'EPIC-CBT-2',
          'Highest',
          'USR-3',
          '2026-11-11',
          '2026-11-20',
          8,
          'USR-1',
          'To Do',
          0,
          '', // Backlog
          now,
          now,
          false,
          'L',
          '',
          '',
          7,
        ],
        [
          'CBT2026-5',
          'PRJ-1',
          'Task',
          'Refactor transaction history query pagination',
          'Implement cursor-based pagination for large transaction logs.',
          'EPIC-CBT-2',
          'Medium',
          'USR-4',
          '2026-11-12',
          '2026-11-22',
          3,
          'USR-2',
          'Hold',
          50,
          '', // Backlog
          now,
          now,
          false,
          'M',
          now,
          '',
          4,
        ],
      ];
      await appendSheetRows(result.spreadsheetId, 'WorkItems', initialWorkItems, token);

      // Seed SubTasks for Task CBT2026-2
      const initialSubTasks: (string | number | boolean)[][] = [
        [
          'SUB-CBT2026-2-1',
          'CBT2026-2',
          'PRJ-1',
          'Design schema and column headers',
          'Verify all 11 tabs matching master spec.',
          'USR-3',
          'High',
          '2026-11-09',
          '2026-11-11',
          'Done',
          100,
          'USR-1',
          now,
          now,
          'XS',
          now,
          now,
          0.5,
        ],
        [
          'SUB-CBT2026-2-2',
          'CBT2026-2',
          'PRJ-1',
          'Write batch update endpoints',
          'Implement efficient append and overwrite methods.',
          'USR-3',
          'Medium',
          '2026-11-11',
          '2026-11-14',
          'Ready UAT',
          85,
          'USR-1',
          now,
          now,
          'S',
          now,
          '',
          2,
        ],
      ];
      await appendSheetRows(result.spreadsheetId, 'SubTasks', initialSubTasks, token);

      // Seed Linked Work Item (CBT2026-1 Blocks CBT2026-3)
      const initialLinks: (string | boolean)[][] = [
        ['LNK-1', 'CBT2026-1', 'CBT2026-3', 'Blocks', now, 'USR-1'],
      ];
      await appendSheetRows(result.spreadsheetId, 'LinkedWorkItems', initialLinks, token);
    }

    return res.json({
      success: true,
      message: 'Database initialized successfully!',
      ...result,
    });
  } catch (err: any) {
    console.error('Setup error:', err);
    return res.status(500).json({
      error: `Failed to set up Google Sheets database: ${err.message}`,
      details: err.details || null,
    });
  }
});

// Reconnect to a specific spreadsheet ID
app.post('/api/db/reconnect', requireAuth, async (req: Request, res: Response) => {
  const token = (req as any).token;
  const { spreadsheetId } = req.body;
  if (!spreadsheetId) {
    return res.status(400).json({ error: 'Spreadsheet ID is required.' });
  }

  try {
    const result = await setupOrConnectSpreadsheet(token, TARGET_FOLDER_ID, spreadsheetId);
    return res.json({
      success: true,
      message: 'Reconnected to Google Spreadsheet successfully!',
      ...result,
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// -------------------------------------------------------------
// Projects CRUD
// -------------------------------------------------------------

app.get('/api/projects', requireAuth, async (req: Request, res: Response) => {
  const token = (req as any).token;
  const config = loadDbConfig();
  if (!config.spreadsheetId) return res.json([]);

  try {
    const projects = await getTabObjects<Project>(config.spreadsheetId, 'Projects', token);
    return res.json(projects);
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

app.post('/api/projects', requireAuth, async (req: Request, res: Response) => {
  const token = (req as any).token;
  const config = loadDbConfig();
  if (!config.spreadsheetId) return res.status(400).json({ error: 'Database not connected.' });

  const { ProjectName, ProjectInitial, Description, ProjectOwner, StartDate, DueDate, Status } =
    req.body;

  // Validate ProjectInitial: exactly 3 uppercase letters
  const initialRegex = /^[A-Z]{3}$/;
  if (!ProjectInitial || !initialRegex.test(ProjectInitial.trim())) {
    return res.status(400).json({
      error: 'Project Initial must contain exactly 3 uppercase letters (e.g. ABC, PRJ).',
    });
  }

  const cleanInitial = ProjectInitial.trim();

  // Validate uniqueness
  const projects = await getTabObjects<Project>(config.spreadsheetId, 'Projects', token);
  if (projects.some((p) => p.ProjectInitial === cleanInitial)) {
    return res.status(400).json({
      error: `Project Initial '${cleanInitial}' is already used. Must be unique.`,
    });
  }

  const now = new Date().toISOString();
  let maxProjNum = 0;
  projects.forEach((p) => {
    const match = /^PRJ-(\d+)$/.exec(p.ProjectID || '');
    if (match) {
      const n = parseInt(match[1], 10);
      if (n > maxProjNum) maxProjNum = n;
    }
  });
  const lockKey = 'PROJECT_SEQ';
  if (idLocks[lockKey] && idLocks[lockKey] > maxProjNum) {
    maxProjNum = idLocks[lockKey];
  }
  const nextNum = maxProjNum + 1;
  idLocks[lockKey] = nextNum;

  const newProject: Project = {
    ProjectID: `PRJ-${nextNum}`,
    ProjectName: ProjectName.trim(),
    ProjectInitial: cleanInitial,
    Description: Description || '',
    ProjectOwner: ProjectOwner || '',
    StartDate: StartDate || now.split('T')[0],
    DueDate: DueDate || '',
    Status: Status || 'Planning',
    CreatedAt: now,
    UpdatedAt: now,
  };

  const row = [
    newProject.ProjectID,
    newProject.ProjectName,
    newProject.ProjectInitial,
    newProject.Description,
    newProject.ProjectOwner,
    newProject.StartDate,
    newProject.DueDate,
    newProject.Status,
    newProject.CreatedAt,
    newProject.UpdatedAt,
  ];

  await appendSheetRows(config.spreadsheetId, 'Projects', [row], token);
  return res.json(newProject);
});

app.put('/api/projects/:id', requireAuth, async (req: Request, res: Response) => {
  const token = (req as any).token;
  const config = loadDbConfig();
  if (!config.spreadsheetId) return res.status(400).json({ error: 'Database not connected.' });

  const projectId = req.params.id;
  const updates = req.body;
  const projects = await getTabObjects<Project>(config.spreadsheetId, 'Projects', token);
  const index = projects.findIndex((p) => p.ProjectID === projectId);
  if (index === -1) return res.status(404).json({ error: 'Project not found' });

  const now = new Date().toISOString();
  const updatedProject = {
    ...projects[index],
    ...updates,
    ProjectID: projectId,
    UpdatedAt: now,
  };

  projects[index] = updatedProject;
  const rows = projects.map((p) => [
    p.ProjectID,
    p.ProjectName,
    p.ProjectInitial,
    p.Description,
    p.ProjectOwner,
    p.StartDate,
    p.DueDate,
    p.Status,
    p.CreatedAt,
    p.UpdatedAt,
  ]);

  await overwriteSheetTab(config.spreadsheetId, 'Projects', SCHEMA_TABS.Projects, rows, token);
  return res.json(updatedProject);
});

app.delete('/api/projects/:id', requireAuth, async (req: Request, res: Response) => {
  const token = (req as any).token;
  const config = loadDbConfig();
  if (!config.spreadsheetId) return res.status(400).json({ error: 'Database not connected.' });

  const projectId = req.params.id;

  try {
    const projects = await getTabObjects<Project>(config.spreadsheetId, 'Projects', token);
    const target = projects.find((p) => p.ProjectID === projectId);
    if (!target) return res.status(404).json({ error: 'Project not found.' });

    const remainingProjects = projects.filter((p) => p.ProjectID !== projectId);
    const projRows = remainingProjects.map((p) => [
      p.ProjectID,
      p.ProjectName,
      p.ProjectInitial,
      p.Description,
      p.ProjectOwner,
      p.StartDate,
      p.DueDate,
      p.Status,
      p.CreatedAt,
      p.UpdatedAt,
    ]);
    await overwriteSheetTab(config.spreadsheetId, 'Projects', SCHEMA_TABS.Projects, projRows, token);

    // Cascade clean Epics
    const epics = await getTabObjects<Epic>(config.spreadsheetId, 'Epics', token);
    const remainingEpics = epics.filter((e) => e.ProjectID !== projectId);
    if (remainingEpics.length !== epics.length) {
      const epicRows = remainingEpics.map((e) => [
        e.EpicID,
        e.ProjectID,
        e.EpicName,
        e.CreatedAt,
        e.UpdatedAt,
      ]);
      await overwriteSheetTab(config.spreadsheetId, 'Epics', SCHEMA_TABS.Epics, epicRows, token);
    }

    // Cascade clean Sprints
    const sprints = await getTabObjects<Sprint>(config.spreadsheetId, 'Sprints', token);
    const remainingSprints = sprints.filter((s) => s.ProjectID !== projectId);
    if (remainingSprints.length !== sprints.length) {
      const sprintRows = remainingSprints.map((s) => [
        s.SprintID,
        s.ProjectID,
        s.SprintName,
        s.SprintGoal,
        s.StartDate,
        s.EndDate,
        s.Status,
        s.CreatedAt,
        s.UpdatedAt,
      ]);
      await overwriteSheetTab(config.spreadsheetId, 'Sprints', SCHEMA_TABS.Sprints, sprintRows, token);
    }

    // Cascade clean WorkItems (collect deleted IDs to clean links & comments)
    const workItems = await getTabObjects<WorkItem>(config.spreadsheetId, 'WorkItems', token);
    const deletedWorkItemIds = new Set(
      workItems.filter((w) => w.ProjectID === projectId).map((w) => w.WorkItemID)
    );
    const remainingItems = workItems.filter((w) => w.ProjectID !== projectId);
    if (remainingItems.length !== workItems.length) {
      const wiRows = remainingItems.map(workItemToRow);
      await overwriteSheetTab(config.spreadsheetId, 'WorkItems', SCHEMA_TABS.WorkItems, wiRows, token);
    }

    // Cascade clean SubTasks
    const subtasks = await getTabObjects<SubTask>(config.spreadsheetId, 'SubTasks', token);
    const remainingSubtasks = subtasks.filter(
      (s) => s.ProjectID !== projectId && !deletedWorkItemIds.has(s.ParentTaskID)
    );
    if (remainingSubtasks.length !== subtasks.length) {
      const subRows = remainingSubtasks.map(subTaskToRow);
      await overwriteSheetTab(config.spreadsheetId, 'SubTasks', SCHEMA_TABS.SubTasks, subRows, token);
    }

    // Cascade clean LinkedWorkItems
    if (deletedWorkItemIds.size > 0) {
      const links = await getTabObjects<LinkedWorkItem>(config.spreadsheetId, 'LinkedWorkItems', token);
      const remainingLinks = links.filter(
        (l) =>
          !deletedWorkItemIds.has(l.SourceWorkItemID) &&
          !deletedWorkItemIds.has(l.TargetWorkItemID)
      );
      if (remainingLinks.length !== links.length) {
        const linkRows = remainingLinks.map((l) => [
          l.LinkID,
          l.SourceWorkItemID,
          l.TargetWorkItemID,
          l.RelationshipType,
          l.CreatedAt,
          l.CreatedBy,
        ]);
        await overwriteSheetTab(
          config.spreadsheetId,
          'LinkedWorkItems',
          SCHEMA_TABS.LinkedWorkItems,
          linkRows,
          token
        );
      }

      const comments = await getTabObjects<Comment>(config.spreadsheetId, 'Comments', token);
      const remainingComments = comments.filter((c) => !deletedWorkItemIds.has(c.WorkItemID));
      if (remainingComments.length !== comments.length) {
        const cmtRows = remainingComments.map((c) => [
          c.CommentID,
          c.WorkItemID,
          c.UserID,
          c.CommentText,
          c.CreatedAt,
          c.UpdatedAt,
        ]);
        await overwriteSheetTab(config.spreadsheetId, 'Comments', SCHEMA_TABS.Comments, cmtRows, token);
      }
    }

    // Cascade clean ProjectMembers
    const members = await getTabObjects<ProjectMember>(config.spreadsheetId, 'ProjectMembers', token);
    const remainingMembers = members.filter((m) => m.ProjectID !== projectId);
    if (remainingMembers.length !== members.length) {
      const memRows = remainingMembers.map((m) => [
        m.ProjectMemberID,
        m.ProjectID,
        m.UserID,
        m.ProjectRole,
        m.CreatedAt,
      ]);
      await overwriteSheetTab(
        config.spreadsheetId,
        'ProjectMembers',
        SCHEMA_TABS.ProjectMembers,
        memRows,
        token
      );
    }

    // Cascade clean SprintScopeLogs
    try {
      await ensureTabExists(config.spreadsheetId, 'SprintScopeLogs', SCHEMA_TABS.SprintScopeLogs, token);
      const scopeLogs = await getTabObjects<SprintScopeLog>(config.spreadsheetId, 'SprintScopeLogs', token);
      const remainingLogs = scopeLogs.filter((l) => l.ProjectID !== projectId);
      if (remainingLogs.length !== scopeLogs.length) {
        await overwriteSheetTab(
          config.spreadsheetId,
          'SprintScopeLogs',
          SCHEMA_TABS.SprintScopeLogs,
          remainingLogs.map(sprintScopeLogToRow),
          token
        );
      }
    } catch (err) {
      console.warn('Could not cascade clean SprintScopeLogs:', err);
    }

    return res.json({
      success: true,
      message: `Project "${target.ProjectName}" and associated data deleted.`,
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// -------------------------------------------------------------
// Epic Management (Simplified: EpicID & EpicName)
// -------------------------------------------------------------

app.get('/api/epics', requireAuth, async (req: Request, res: Response) => {
  const token = (req as any).token;
  const config = loadDbConfig();
  if (!config.spreadsheetId) return res.json([]);

  const { projectId } = req.query;
  const epics = await getTabObjects<Epic>(config.spreadsheetId, 'Epics', token);
  const filtered = projectId ? epics.filter((e) => e.ProjectID === projectId) : epics;
  return res.json(filtered);
});

app.post('/api/epics', requireAuth, async (req: Request, res: Response) => {
  const token = (req as any).token;
  const config = loadDbConfig();
  if (!config.spreadsheetId) return res.status(400).json({ error: 'Database not connected.' });

  const { ProjectID, EpicName } = req.body;
  if (!ProjectID || !EpicName?.trim()) {
    return res.status(400).json({ error: 'Project ID and Epic Name are required.' });
  }

  const epics = await getTabObjects<Epic>(config.spreadsheetId, 'Epics', token);
  const now = new Date().toISOString();
  const newEpic: Epic = {
    EpicID: `EPIC-${Date.now().toString(36).toUpperCase()}`,
    ProjectID,
    EpicName: EpicName.trim(),
    CreatedAt: now,
    UpdatedAt: now,
  };

  const row = [newEpic.EpicID, newEpic.ProjectID, newEpic.EpicName, newEpic.CreatedAt, newEpic.UpdatedAt];
  await appendSheetRows(config.spreadsheetId, 'Epics', [row], token);
  return res.json(newEpic);
});

app.put('/api/epics/:id', requireAuth, async (req: Request, res: Response) => {
  const token = (req as any).token;
  const config = loadDbConfig();
  if (!config.spreadsheetId) return res.status(400).json({ error: 'Database not connected.' });

  const epicId = req.params.id;
  const { EpicName } = req.body;
  const epics = await getTabObjects<Epic>(config.spreadsheetId, 'Epics', token);
  const index = epics.findIndex((e) => e.EpicID === epicId);
  if (index === -1) return res.status(404).json({ error: 'Epic not found' });

  epics[index].EpicName = EpicName.trim();
  epics[index].UpdatedAt = new Date().toISOString();

  const rows = epics.map((e) => [e.EpicID, e.ProjectID, e.EpicName, e.CreatedAt, e.UpdatedAt]);
  await overwriteSheetTab(config.spreadsheetId, 'Epics', SCHEMA_TABS.Epics, rows, token);
  return res.json(epics[index]);
});

app.delete('/api/epics/:id', requireAuth, async (req: Request, res: Response) => {
  const token = (req as any).token;
  const config = loadDbConfig();
  if (!config.spreadsheetId) return res.status(400).json({ error: 'Database not connected.' });

  const epicId = req.params.id;
  const epics = await getTabObjects<Epic>(config.spreadsheetId, 'Epics', token);
  const updatedEpics = epics.filter((e) => e.EpicID !== epicId);
  const epicRows = updatedEpics.map((e) => [e.EpicID, e.ProjectID, e.EpicName, e.CreatedAt, e.UpdatedAt]);
  await overwriteSheetTab(config.spreadsheetId, 'Epics', SCHEMA_TABS.Epics, epicRows, token);

  // Clear epic reference on work items without deleting them!
  const workItems = await getTabObjects<WorkItem>(config.spreadsheetId, 'WorkItems', token);
  let changed = false;
  workItems.forEach((w) => {
    if (w.EpicID === epicId) {
      w.EpicID = '';
      w.UpdatedAt = new Date().toISOString();
      changed = true;
    }
  });

  if (changed) {
    const wiRows = workItems.map(workItemToRow);
    await overwriteSheetTab(config.spreadsheetId, 'WorkItems', SCHEMA_TABS.WorkItems, wiRows, token);
  }

  return res.json({ success: true, message: 'Epic deleted and associated work item references cleared.' });
});

// -------------------------------------------------------------
// Sprints CRUD & Actions
// -------------------------------------------------------------

app.get('/api/sprints', requireAuth, async (req: Request, res: Response) => {
  const token = (req as any).token;
  const config = loadDbConfig();
  if (!config.spreadsheetId) return res.json([]);

  const { projectId } = req.query;
  const sprints = await getTabObjects<Sprint>(config.spreadsheetId, 'Sprints', token);
  const filtered = projectId ? sprints.filter((s) => s.ProjectID === projectId) : sprints;
  return res.json(filtered);
});

app.post('/api/sprints', requireAuth, async (req: Request, res: Response) => {
  const token = (req as any).token;
  const config = loadDbConfig();
  if (!config.spreadsheetId) return res.status(400).json({ error: 'Database not connected.' });

  const { ProjectID, SprintName, SprintGoal, StartDate, EndDate } = req.body;

  if (!SprintGoal || !String(SprintGoal).trim()) {
    return res.status(400).json({ error: 'Sprint Goal is required.' });
  }

  // Default dates: start today, end 14 days later
  const now = new Date();
  const start = StartDate ? new Date(StartDate) : now;
  const end = EndDate ? new Date(EndDate) : new Date(start.getTime() + 14 * 24 * 60 * 60 * 1000);

  if (end < start) {
    return res.status(400).json({ error: 'End Date cannot be earlier than Start Date.' });
  }

  const sprints = await getTabObjects<Sprint>(config.spreadsheetId, 'Sprints', token);
  const newSprint: Sprint = {
    SprintID: `SPR-${Date.now().toString(36).toUpperCase()}`,
    ProjectID,
    SprintName: SprintName || `Sprint ${sprints.filter((s) => s.ProjectID === ProjectID).length + 1}`,
    SprintGoal: String(SprintGoal).trim(),
    StartDate: start.toISOString().split('T')[0],
    EndDate: end.toISOString().split('T')[0],
    Status: 'Future',
    CreatedAt: new Date().toISOString(),
    UpdatedAt: new Date().toISOString(),
  };

  const row = [
    newSprint.SprintID,
    newSprint.ProjectID,
    newSprint.SprintName,
    newSprint.SprintGoal,
    newSprint.StartDate,
    newSprint.EndDate,
    newSprint.Status,
    newSprint.CreatedAt,
    newSprint.UpdatedAt,
  ];

  await appendSheetRows(config.spreadsheetId, 'Sprints', [row], token);
  return res.json(newSprint);
});

app.put('/api/sprints/:id', requireAuth, async (req: Request, res: Response) => {
  const token = (req as any).token;
  const config = loadDbConfig();
  if (!config.spreadsheetId) return res.status(400).json({ error: 'Database not connected.' });

  const sprintId = req.params.id;
  const updates = req.body;
  const sprints = await getTabObjects<Sprint>(config.spreadsheetId, 'Sprints', token);
  const index = sprints.findIndex((s) => s.SprintID === sprintId);
  if (index === -1) return res.status(404).json({ error: 'Sprint not found' });

  // If status is being set to Active, ensure no other Active Sprint exists for this project
  if (updates.Status === 'Active') {
    const hasOtherActive = sprints.some(
      (s) => s.ProjectID === sprints[index].ProjectID && s.SprintID !== sprintId && s.Status === 'Active'
    );
    if (hasOtherActive) {
      return res.status(400).json({
        error: 'Only one Active Sprint is permitted per project. Complete the current active sprint first.',
      });
    }
    if (!updates.SprintGoal && !sprints[index].SprintGoal) {
      return res.status(400).json({ error: 'A sprint must have a valid goal before starting.' });
    }
  }

  sprints[index] = {
    ...sprints[index],
    ...updates,
    SprintID: sprintId,
    UpdatedAt: new Date().toISOString(),
  };

  const rows = sprints.map((s) => [
    s.SprintID,
    s.ProjectID,
    s.SprintName,
    s.SprintGoal,
    s.StartDate,
    s.EndDate,
    s.Status,
    s.CreatedAt,
    s.UpdatedAt,
  ]);
  await overwriteSheetTab(config.spreadsheetId, 'Sprints', SCHEMA_TABS.Sprints, rows, token);
  return res.json(sprints[index]);
});

// Complete sprint with decision for unfinished items
app.post('/api/sprints/:id/complete', requireAuth, async (req: Request, res: Response) => {
  const token = (req as any).token;
  const config = loadDbConfig();
  if (!config.spreadsheetId) return res.status(400).json({ error: 'Database not connected.' });

  const sprintId = req.params.id;
  const { unfinishedAction, targetSprintId } = req.body; // unfinishedAction: 'backlog' | 'sprint'

  const sprints = await getTabObjects<Sprint>(config.spreadsheetId, 'Sprints', token);
  const sprintIndex = sprints.findIndex((s) => s.SprintID === sprintId);
  if (sprintIndex === -1) return res.status(404).json({ error: 'Sprint not found' });

  sprints[sprintIndex].Status = 'Completed';
  sprints[sprintIndex].UpdatedAt = new Date().toISOString();

  // Handle work items in this sprint
  const workItems = await getTabObjects<WorkItem>(config.spreadsheetId, 'WorkItems', token);
  const unfinishedItems = workItems.filter(
    (w) => w.SprintID === sprintId && w.Status !== 'Done' && !w.IsArchived
  );

  const destinationSprintId = unfinishedAction === 'sprint' ? targetSprintId || '' : '';

  unfinishedItems.forEach((item) => {
    item.SprintID = destinationSprintId;
    item.UpdatedAt = new Date().toISOString();
  });

  // Save Sprints
  const sprintRows = sprints.map((s) => [
    s.SprintID,
    s.ProjectID,
    s.SprintName,
    s.SprintGoal,
    s.StartDate,
    s.EndDate,
    s.Status,
    s.CreatedAt,
    s.UpdatedAt,
  ]);
  await overwriteSheetTab(config.spreadsheetId, 'Sprints', SCHEMA_TABS.Sprints, sprintRows, token);

  // Save Work Items
  const wiRows = workItems.map(workItemToRow);
  await overwriteSheetTab(config.spreadsheetId, 'WorkItems', SCHEMA_TABS.WorkItems, wiRows, token);

  if (destinationSprintId && unfinishedItems.length > 0) {
    await recordSprintScopeAdditions(
      config.spreadsheetId,
      token,
      unfinishedItems.map((item) => ({
        workItem: item,
        targetSprintId: destinationSprintId,
        previousSprintId: sprintId,
        source: 'Sprint Carryover',
        addedBy: req.body?.currentUserId || 'PMO System',
      }))
    );
  }

  return res.json({
    success: true,
    message: `Sprint completed. ${unfinishedItems.length} unfinished items moved to ${
      destinationSprintId ? 'target sprint' : 'Backlog'
    }.`,
  });
});

// -------------------------------------------------------------
// Work Items CRUD & Safe Sequential ID Generation
// -------------------------------------------------------------

// Helper to safely generate [INITIAL][YEAR]-[SEQ]
async function generateNextWorkItemId(
  spreadsheetId: string,
  projectInitial: string,
  token: string
): Promise<string> {
  const currentYear = new Date().getFullYear();
  const prefix = `${projectInitial}${currentYear}-`;

  // Read all WorkItems to find the maximum existing sequence number
  const workItems = await getTabObjects<WorkItem>(spreadsheetId, 'WorkItems', token);
  let maxSeq = 0;

  workItems.forEach((w) => {
    if (w.WorkItemID && w.WorkItemID.startsWith(prefix)) {
      const numPart = parseInt(w.WorkItemID.replace(prefix, ''), 10);
      if (!isNaN(numPart) && numPart > maxSeq) {
        maxSeq = numPart;
      }
    }
  });

  // Also check memory lock to prevent fast-concurrent collision
  const lockKey = `${projectInitial}-${currentYear}`;
  if (idLocks[lockKey] && idLocks[lockKey] > maxSeq) {
    maxSeq = idLocks[lockKey];
  }

  const nextSeq = maxSeq + 1;
  idLocks[lockKey] = nextSeq;

  return `${prefix}${nextSeq}`;
}

app.get('/api/work-items', requireAuth, async (req: Request, res: Response) => {
  const token = (req as any).token;
  const config = loadDbConfig();
  if (!config.spreadsheetId) return res.json([]);

  const { projectId } = req.query;
  const items = await getTabObjects<WorkItem>(config.spreadsheetId, 'WorkItems', token);
  const activeItems = items
    .filter((w) => !w.IsArchived)
    .map((w) => ({
      ...w,
      Status: normalizeWorkItemStatus(w.Status),
      StoryPoints: Number(w.StoryPoints) || 0,
      Progress: Number(w.Progress) || 0,
      Estimation: normalizeTaskEstimation(w.Estimation),
      EstimationMandays: getTaskEstimationMandays(w.Estimation),
      StartedAt: w.StartedAt ? String(w.StartedAt) : '',
      DoneAt: w.DoneAt ? String(w.DoneAt) : '',
    }));
  const filtered = projectId ? activeItems.filter((w) => w.ProjectID === projectId) : activeItems;
  return res.json(filtered);
});

app.post('/api/work-items', requireAuth, async (req: Request, res: Response) => {
  const token = (req as any).token;
  const config = loadDbConfig();
  if (!config.spreadsheetId) return res.status(400).json({ error: 'Database not connected.' });

  const {
    ProjectID,
    Type = 'Story',
    Summary,
    Description = '',
    EpicID = '',
    Priority = 'Medium',
    AssigneeID = '',
    StartDate = '',
    DueDate = '',
    StoryPoints = 0,
    ReporterID = '',
    Status = 'To Do',
    Estimation = '',
  } = req.body;

  if (!ProjectID || !Summary?.trim()) {
    return res.status(400).json({ error: 'Project ID and Summary are required.' });
  }

  // Look up project initial
  const projects = await getTabObjects<Project>(config.spreadsheetId, 'Projects', token);
  const project = projects.find((p) => p.ProjectID === ProjectID);
  if (!project) return res.status(404).json({ error: 'Project not found.' });

  const normalizedStatus = normalizeWorkItemStatus(Status);
  const normalizedAssigneeId = formatAssigneeIds(AssigneeID);
  const normalizedEstimation = normalizeTaskEstimation(Estimation);
  if (!normalizedEstimation) {
    return res.status(400).json({
      error: 'Estimasi pengerjaan wajib dipilih (XS, S, M, L, atau XL).',
    });
  }
  const workItemId = await generateNextWorkItemId(config.spreadsheetId, project.ProjectInitial, token);
  const progress = STATUS_PROGRESS_MAP[normalizedStatus] ?? 0;
  const now = new Date().toISOString();

  const newItem: WorkItem = {
    WorkItemID: workItemId,
    ProjectID,
    Type,
    Summary: Summary.trim(),
    Description,
    EpicID,
    Priority,
    AssigneeID: normalizedAssigneeId,
    StartDate,
    DueDate,
    StoryPoints: Number(StoryPoints) || 0,
    ReporterID,
    Status: normalizedStatus,
    Progress: progress,
    SprintID: '', // Every newly created work item automatically enters Backlog!
    CreatedAt: now,
    UpdatedAt: now,
    IsArchived: false,
    Estimation: normalizedEstimation,
    EstimationMandays: getTaskEstimationMandays(normalizedEstimation),
    StartedAt: normalizedStatus !== 'To Do' ? now : '',
    DoneAt: normalizedStatus === 'Done' ? now : '',
  };

  await appendSheetRows(config.spreadsheetId, 'WorkItems', [workItemToRow(newItem)], token);

  return res.json(newItem);
});

app.put('/api/work-items/:id', requireAuth, async (req: Request, res: Response) => {
  const token = (req as any).token;
  const config = loadDbConfig();
  if (!config.spreadsheetId) return res.status(400).json({ error: 'Database not connected.' });

  const workItemId = req.params.id;
  const updates = req.body;

  const items = await getTabObjects<WorkItem>(config.spreadsheetId, 'WorkItems', token);
  const index = items.findIndex((w) => w.WorkItemID === workItemId);
  if (index === -1) return res.status(404).json({ error: 'Work item not found.' });

  const current = items[index];
  const now = new Date().toISOString();

  // Calculate new progress strictly from status
  const nextStatus = normalizeWorkItemStatus(updates.Status || current.Status);
  const nextProgress = STATUS_PROGRESS_MAP[nextStatus] ?? current.Progress;
  const nextAssigneeId =
    updates.AssigneeID !== undefined
      ? formatAssigneeIds(updates.AssigneeID)
      : formatAssigneeIds(current.AssigneeID);
  const nextEstimation =
    updates.Estimation !== undefined
      ? normalizeTaskEstimation(updates.Estimation)
      : normalizeTaskEstimation(current.Estimation);
  if (updates.Estimation !== undefined && !nextEstimation) {
    return res.status(400).json({
      error: 'Estimasi pengerjaan wajib dipilih (XS, S, M, L, atau XL).',
    });
  }
  const lifecycle = computeLifecycleTimestamps(current, nextStatus, now);

  const updatedItem: WorkItem = {
    ...current,
    ...updates,
    WorkItemID: workItemId,
    AssigneeID: nextAssigneeId,
    Status: nextStatus,
    Progress: nextProgress,
    Estimation: nextEstimation,
    EstimationMandays: getTaskEstimationMandays(nextEstimation),
    CreatedAt: lifecycle.CreatedAt,
    StartedAt: lifecycle.StartedAt,
    DoneAt: lifecycle.DoneAt,
    UpdatedAt: now,
  };

  items[index] = updatedItem;

  const rows = items.map(workItemToRow);

  await overwriteSheetTab(config.spreadsheetId, 'WorkItems', SCHEMA_TABS.WorkItems, rows, token);

  const nextSprintId = updatedItem.SprintID || '';
  const prevSprintId = current.SprintID || '';
  if (nextSprintId && nextSprintId !== prevSprintId) {
    await recordSprintScopeAdditions(config.spreadsheetId, token, [
      {
        workItem: updatedItem,
        targetSprintId: nextSprintId,
        previousSprintId: prevSprintId,
        source: 'Edit Details',
        addedBy: updates.currentUserId || current.ReporterID || 'PMO System',
      },
    ]);
  }

  return res.json(updatedItem);
});

// Drag and drop sprint move endpoint
app.post('/api/work-items/:id/move-sprint', requireAuth, async (req: Request, res: Response) => {
  const token = (req as any).token;
  const config = loadDbConfig();
  if (!config.spreadsheetId) return res.status(400).json({ error: 'Database not connected.' });

  const workItemId = req.params.id;
  const { targetSprintId, currentUserId } = req.body; // '' means Backlog

  const items = await getTabObjects<WorkItem>(config.spreadsheetId, 'WorkItems', token);
  const index = items.findIndex((w) => w.WorkItemID === workItemId);
  if (index === -1) return res.status(404).json({ error: 'Work item not found.' });

  const previousSprintId = items[index].SprintID || '';
  const nextSprintId = targetSprintId || '';
  const now = new Date().toISOString();

  items[index].SprintID = nextSprintId;
  items[index].UpdatedAt = now;

  const rows = items.map(workItemToRow);
  await overwriteSheetTab(config.spreadsheetId, 'WorkItems', SCHEMA_TABS.WorkItems, rows, token);

  if (nextSprintId && nextSprintId !== previousSprintId) {
    await recordSprintScopeAdditions(config.spreadsheetId, token, [
      {
        workItem: items[index],
        targetSprintId: nextSprintId,
        previousSprintId,
        source: previousSprintId ? 'Moved Between Sprints' : 'Added from Backlog',
        addedBy: currentUserId || items[index].ReporterID || 'PMO System',
      },
    ]);
  }

  return res.json(items[index]);
});

app.get('/api/sprint-scope-logs', requireAuth, async (req: Request, res: Response) => {
  const token = (req as any).token;
  const config = loadDbConfig();
  if (!config.spreadsheetId) return res.json([]);

  try {
    await ensureTabExists(config.spreadsheetId, 'SprintScopeLogs', SCHEMA_TABS.SprintScopeLogs, token);
    const { projectId, sprintId } = req.query;
    const logs = await getTabObjects<SprintScopeLog>(config.spreadsheetId, 'SprintScopeLogs', token);
    let filtered = logs.map((l) => ({
      ...l,
      StoryPoints: Number(l.StoryPoints) || 0,
      Estimation: normalizeTaskEstimation(l.Estimation),
    }));
    if (projectId) filtered = filtered.filter((l) => l.ProjectID === projectId);
    if (sprintId) filtered = filtered.filter((l) => l.SprintID === sprintId);
    filtered.sort((a, b) => new Date(b.AddedAt).getTime() - new Date(a.AddedAt).getTime());
    return res.json(filtered);
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

app.delete('/api/work-items/:id', requireAuth, async (req: Request, res: Response) => {
  const token = (req as any).token;
  const config = loadDbConfig();
  if (!config.spreadsheetId) return res.status(400).json({ error: 'Database not connected.' });

  const workItemId = req.params.id;
  const items = await getTabObjects<WorkItem>(config.spreadsheetId, 'WorkItems', token);
  const index = items.findIndex((w) => w.WorkItemID === workItemId);
  if (index === -1) return res.status(404).json({ error: 'Work item not found.' });

  const now = new Date().toISOString();

  // Archive instead of removing row so sequential ID is strictly never reused
  items[index].IsArchived = true;
  items[index].SprintID = '';
  items[index].UpdatedAt = now;

  const rows = items.map(workItemToRow);

  await overwriteSheetTab(config.spreadsheetId, 'WorkItems', SCHEMA_TABS.WorkItems, rows, token);

  // Clean associated SubTasks
  const subtasks = await getTabObjects<SubTask>(config.spreadsheetId, 'SubTasks', token);
  const remainingSubtasks = subtasks.filter((s) => s.ParentTaskID !== workItemId);
  if (remainingSubtasks.length !== subtasks.length) {
    const subRows = remainingSubtasks.map(subTaskToRow);
    await overwriteSheetTab(config.spreadsheetId, 'SubTasks', SCHEMA_TABS.SubTasks, subRows, token);
  }

  // Clean associated LinkedWorkItems
  const links = await getTabObjects<LinkedWorkItem>(config.spreadsheetId, 'LinkedWorkItems', token);
  const remainingLinks = links.filter(
    (l) => l.SourceWorkItemID !== workItemId && l.TargetWorkItemID !== workItemId
  );
  if (remainingLinks.length !== links.length) {
    const linkRows = remainingLinks.map((l) => [
      l.LinkID,
      l.SourceWorkItemID,
      l.TargetWorkItemID,
      l.RelationshipType,
      l.CreatedAt,
      l.CreatedBy,
    ]);
    await overwriteSheetTab(
      config.spreadsheetId,
      'LinkedWorkItems',
      SCHEMA_TABS.LinkedWorkItems,
      linkRows,
      token
    );
  }

  return res.json({ success: true, message: 'Work item deleted.' });
});

// -------------------------------------------------------------
// Sub-tasks Management (only Task work items)
// -------------------------------------------------------------

app.get('/api/subtasks', requireAuth, async (req: Request, res: Response) => {
  const token = (req as any).token;
  const config = loadDbConfig();
  if (!config.spreadsheetId) return res.json([]);

  const { parentTaskId, projectId } = req.query;
  const subtasks = await getTabObjects<SubTask>(config.spreadsheetId, 'SubTasks', token);

  let filtered = subtasks.map((s) => ({
    ...s,
    Status: normalizeWorkItemStatus(s.Status),
    Progress: Number(s.Progress) || 0,
    Estimation: normalizeTaskEstimation(s.Estimation),
    EstimationMandays: getTaskEstimationMandays(s.Estimation),
    StartedAt: s.StartedAt ? String(s.StartedAt) : '',
    DoneAt: s.DoneAt ? String(s.DoneAt) : '',
  }));
  if (parentTaskId) filtered = filtered.filter((s) => s.ParentTaskID === parentTaskId);
  if (projectId) filtered = filtered.filter((s) => s.ProjectID === projectId);
  return res.json(filtered);
});

app.post('/api/subtasks', requireAuth, async (req: Request, res: Response) => {
  const token = (req as any).token;
  const config = loadDbConfig();
  if (!config.spreadsheetId) return res.status(400).json({ error: 'Database not connected.' });

  const {
    ParentTaskID,
    ProjectID,
    SubTaskName,
    Description = '',
    AssigneeID = '',
    Priority = 'Medium',
    StartDate = '',
    DueDate = '',
    Status = 'To Do',
    ReporterID = '',
    Estimation = '',
  } = req.body;

  if (!ParentTaskID || !SubTaskName?.trim()) {
    return res.status(400).json({ error: 'Parent Task ID and Sub-task Name are required.' });
  }

  // Ensure parent is a Task
  const items = await getTabObjects<WorkItem>(config.spreadsheetId, 'WorkItems', token);
  const parent = items.find((w) => w.WorkItemID === ParentTaskID);
  if (!parent || parent.Type !== 'Task') {
    return res.status(400).json({ error: 'Only Task work items can contain Sub-tasks.' });
  }

  const subtasks = await getTabObjects<SubTask>(config.spreadsheetId, 'SubTasks', token);
  const count = subtasks.filter((s) => s.ParentTaskID === ParentTaskID).length;
  const subTaskId = `SUB-${ParentTaskID}-${count + 1}`;
  const now = new Date().toISOString();
  const normalizedStatus = normalizeWorkItemStatus(Status);
  const normalizedAssigneeId = formatAssigneeIds(AssigneeID);
  const normalizedEstimation = normalizeTaskEstimation(Estimation);
  if (!normalizedEstimation) {
    return res.status(400).json({
      error: 'Estimasi pengerjaan wajib dipilih (XS, S, M, L, atau XL).',
    });
  }
  const progress = STATUS_PROGRESS_MAP[normalizedStatus] ?? 0;

  const newSubTask: SubTask = {
    SubTaskID: subTaskId,
    ParentTaskID,
    ProjectID: ProjectID || parent.ProjectID,
    SubTaskName: SubTaskName.trim(),
    Description,
    AssigneeID: normalizedAssigneeId,
    Priority,
    StartDate,
    DueDate,
    Status: normalizedStatus,
    Progress: progress,
    ReporterID,
    CreatedAt: now,
    UpdatedAt: now,
    Estimation: normalizedEstimation,
    EstimationMandays: getTaskEstimationMandays(normalizedEstimation),
    StartedAt: normalizedStatus !== 'To Do' ? now : '',
    DoneAt: normalizedStatus === 'Done' ? now : '',
  };

  await appendSheetRows(config.spreadsheetId, 'SubTasks', [subTaskToRow(newSubTask)], token);

  return res.json(newSubTask);
});

app.put('/api/subtasks/:id', requireAuth, async (req: Request, res: Response) => {
  const token = (req as any).token;
  const config = loadDbConfig();
  if (!config.spreadsheetId) return res.status(400).json({ error: 'Database not connected.' });

  const subTaskId = req.params.id;
  const updates = req.body;
  const subtasks = await getTabObjects<SubTask>(config.spreadsheetId, 'SubTasks', token);
  const index = subtasks.findIndex((s) => s.SubTaskID === subTaskId);
  if (index === -1) return res.status(404).json({ error: 'Sub-task not found.' });

  const current = subtasks[index];
  const nextStatus = normalizeWorkItemStatus(updates.Status || current.Status);
  const nextProgress = STATUS_PROGRESS_MAP[nextStatus] ?? current.Progress;
  const nextAssigneeId =
    updates.AssigneeID !== undefined
      ? formatAssigneeIds(updates.AssigneeID)
      : formatAssigneeIds(current.AssigneeID);
  const nextEstimation =
    updates.Estimation !== undefined
      ? normalizeTaskEstimation(updates.Estimation)
      : normalizeTaskEstimation(current.Estimation);
  if (updates.Estimation !== undefined && !nextEstimation) {
    return res.status(400).json({
      error: 'Estimasi pengerjaan wajib dipilih (XS, S, M, L, atau XL).',
    });
  }
  const now = new Date().toISOString();
  const lifecycle = computeLifecycleTimestamps(current, nextStatus, now);

  subtasks[index] = {
    ...current,
    ...updates,
    SubTaskID: subTaskId,
    AssigneeID: nextAssigneeId,
    Status: nextStatus,
    Progress: nextProgress,
    Estimation: nextEstimation,
    EstimationMandays: getTaskEstimationMandays(nextEstimation),
    CreatedAt: lifecycle.CreatedAt,
    StartedAt: lifecycle.StartedAt,
    DoneAt: lifecycle.DoneAt,
    UpdatedAt: now,
  };

  const rows = subtasks.map(subTaskToRow);

  await overwriteSheetTab(config.spreadsheetId, 'SubTasks', SCHEMA_TABS.SubTasks, rows, token);

  return res.json(subtasks[index]);
});

app.delete('/api/subtasks/:id', requireAuth, async (req: Request, res: Response) => {
  const token = (req as any).token;
  const config = loadDbConfig();
  if (!config.spreadsheetId) return res.status(400).json({ error: 'Database not connected.' });

  const subTaskId = req.params.id;
  const subtasks = await getTabObjects<SubTask>(config.spreadsheetId, 'SubTasks', token);
  const filtered = subtasks.filter((s) => s.SubTaskID !== subTaskId);

  const rows = filtered.map(subTaskToRow);

  await overwriteSheetTab(config.spreadsheetId, 'SubTasks', SCHEMA_TABS.SubTasks, rows, token);
  return res.json({ success: true, message: 'Sub-task deleted.' });
});

// -------------------------------------------------------------
// Linked Work Items (Blocks / Blocked By)
// -------------------------------------------------------------

app.get('/api/linked-items', requireAuth, async (req: Request, res: Response) => {
  const token = (req as any).token;
  const config = loadDbConfig();
  if (!config.spreadsheetId) return res.json([]);

  const { workItemId } = req.query;
  const links = await getTabObjects<LinkedWorkItem>(config.spreadsheetId, 'LinkedWorkItems', token);
  if (workItemId) {
    const relevant = links.filter(
      (l) => l.SourceWorkItemID === workItemId || l.TargetWorkItemID === workItemId
    );
    return res.json(relevant);
  }
  return res.json(links);
});

app.post('/api/linked-items', requireAuth, async (req: Request, res: Response) => {
  const token = (req as any).token;
  const config = loadDbConfig();
  if (!config.spreadsheetId) return res.status(400).json({ error: 'Database not connected.' });

  const { SourceWorkItemID, TargetWorkItemID, RelationshipType, CreatedBy = 'system' } = req.body;

  if (SourceWorkItemID === TargetWorkItemID) {
    return res.status(400).json({ error: 'Cannot link a work item to itself.' });
  }

  const links = await getTabObjects<LinkedWorkItem>(config.spreadsheetId, 'LinkedWorkItems', token);

  // Check duplicate link
  const duplicate = links.some(
    (l) =>
      (l.SourceWorkItemID === SourceWorkItemID &&
        l.TargetWorkItemID === TargetWorkItemID &&
        l.RelationshipType === RelationshipType) ||
      (l.SourceWorkItemID === TargetWorkItemID &&
        l.TargetWorkItemID === SourceWorkItemID &&
        l.RelationshipType !== RelationshipType)
  );

  if (duplicate) {
    return res.status(400).json({ error: 'This dependency relationship already exists.' });
  }

  const now = new Date().toISOString();
  const newLink: LinkedWorkItem = {
    LinkID: `LNK-${Date.now().toString(36)}`,
    SourceWorkItemID,
    TargetWorkItemID,
    RelationshipType,
    CreatedAt: now,
    CreatedBy,
  };

  const row = [
    newLink.LinkID,
    newLink.SourceWorkItemID,
    newLink.TargetWorkItemID,
    newLink.RelationshipType,
    newLink.CreatedAt,
    newLink.CreatedBy,
  ];

  await appendSheetRows(config.spreadsheetId, 'LinkedWorkItems', [row], token);
  return res.json(newLink);
});

app.delete('/api/linked-items/:id', requireAuth, async (req: Request, res: Response) => {
  const token = (req as any).token;
  const config = loadDbConfig();
  if (!config.spreadsheetId) return res.status(400).json({ error: 'Database not connected.' });

  const linkId = req.params.id;
  const links = await getTabObjects<LinkedWorkItem>(config.spreadsheetId, 'LinkedWorkItems', token);
  const filtered = links.filter((l) => l.LinkID !== linkId);

  const rows = filtered.map((l) => [
    l.LinkID,
    l.SourceWorkItemID,
    l.TargetWorkItemID,
    l.RelationshipType,
    l.CreatedAt,
    l.CreatedBy,
  ]);

  await overwriteSheetTab(config.spreadsheetId, 'LinkedWorkItems', SCHEMA_TABS.LinkedWorkItems, rows, token);
  return res.json({ success: true, message: 'Link removed.' });
});

// -------------------------------------------------------------
// Comments
// -------------------------------------------------------------

app.get('/api/comments', requireAuth, async (req: Request, res: Response) => {
  const token = (req as any).token;
  const config = loadDbConfig();
  if (!config.spreadsheetId) return res.json([]);

  const { workItemId } = req.query;
  const comments = await getTabObjects<Comment>(config.spreadsheetId, 'Comments', token);
  const filtered = workItemId ? comments.filter((c) => c.WorkItemID === workItemId) : comments;
  filtered.sort((a, b) => new Date(a.CreatedAt).getTime() - new Date(b.CreatedAt).getTime());
  return res.json(filtered);
});

app.post('/api/comments', requireAuth, async (req: Request, res: Response) => {
  const token = (req as any).token;
  const config = loadDbConfig();
  if (!config.spreadsheetId) return res.status(400).json({ error: 'Database not connected.' });

  const { WorkItemID, UserID = 'system', CommentText } = req.body;
  if (!WorkItemID || !CommentText?.trim()) {
    return res.status(400).json({ error: 'Work Item ID and Comment Text are required.' });
  }

  const now = new Date().toISOString();
  const newComment: Comment = {
    CommentID: `CMT-${Date.now().toString(36)}`,
    WorkItemID,
    UserID,
    CommentText: CommentText.trim(),
    CreatedAt: now,
    UpdatedAt: now,
  };

  const row = [
    newComment.CommentID,
    newComment.WorkItemID,
    newComment.UserID,
    newComment.CommentText,
    newComment.CreatedAt,
    newComment.UpdatedAt,
  ];

  await appendSheetRows(config.spreadsheetId, 'Comments', [row], token);

  return res.json(newComment);
});

// -------------------------------------------------------------
// Team / Users CRUD
// -------------------------------------------------------------

app.get('/api/users', requireAuth, async (req: Request, res: Response) => {
  const token = (req as any).token;
  const config = loadDbConfig();
  if (!config.spreadsheetId) return res.json([]);

  const users = await getTabObjects<UserProfile>(config.spreadsheetId, 'Users', token);
  return res.json(users);
});

function userToRow(u: UserProfile): (string | number | boolean)[] {
  return [
    u.UserID,
    u.FullName,
    u.Email,
    u.Role,
    u.Avatar,
    u.Status,
    u.CreatedAt,
  ];
}

app.post('/api/users', requireAuth, async (req: Request, res: Response) => {
  const token = (req as any).token;
  const config = loadDbConfig();
  if (!config.spreadsheetId) return res.status(400).json({ error: 'Database not connected.' });

  const { FullName, Email, Role = 'Team Member', Status = 'Active' } = req.body;
  if (!FullName?.trim() || !Email?.trim()) {
    return res.status(400).json({ error: 'Full Name and Email are required.' });
  }

  const users = await getTabObjects<UserProfile>(config.spreadsheetId, 'Users', token);
  let maxUserNum = 0;
  users.forEach((u) => {
    const match = /^USR-(\d+)$/.exec(u.UserID || '');
    if (match) {
      const n = parseInt(match[1], 10);
      if (n > maxUserNum) maxUserNum = n;
    }
  });
  const lockKey = 'USER_SEQ';
  if (idLocks[lockKey] && idLocks[lockKey] > maxUserNum) {
    maxUserNum = idLocks[lockKey];
  }
  const nextUserNum = maxUserNum + 1;
  idLocks[lockKey] = nextUserNum;

  const initials = FullName.trim()
    .split(/\s+/)
    .map((w: string) => w[0])
    .join('')
    .toUpperCase()
    .slice(0, 2);

  const newUser: UserProfile = {
    UserID: `USR-${nextUserNum}`,
    FullName: FullName.trim(),
    Email: Email.trim().toLowerCase(),
    Role,
    Avatar: initials,
    Status: Status === 'Inactive' ? 'Inactive' : 'Active',
    CreatedAt: new Date().toISOString(),
  };

  await appendSheetRows(config.spreadsheetId, 'Users', [userToRow(newUser)], token);
  return res.json(newUser);
});

app.put('/api/users/:id', requireAuth, async (req: Request, res: Response) => {
  const token = (req as any).token;
  const config = loadDbConfig();
  if (!config.spreadsheetId) return res.status(400).json({ error: 'Database not connected.' });

  const userId = req.params.id;
  const updates = req.body || {};

  try {
    const users = await getTabObjects<UserProfile>(config.spreadsheetId, 'Users', token);
    const index = users.findIndex((u) => u.UserID === userId);
    if (index === -1) return res.status(404).json({ error: 'Team member not found.' });

    const current = users[index];
    const nextFullName =
      updates.FullName !== undefined && String(updates.FullName).trim()
        ? String(updates.FullName).trim()
        : current.FullName;
    const nextEmail =
      updates.Email !== undefined && String(updates.Email).trim()
        ? String(updates.Email).trim().toLowerCase()
        : current.Email;
    const nextStatus =
      updates.Status === 'Inactive'
        ? 'Inactive'
        : updates.Status === 'Active'
        ? 'Active'
        : current.Status;
    const nextAvatar =
      updates.FullName !== undefined
        ? nextFullName
            .split(/\s+/)
            .map((w: string) => w[0])
            .join('')
            .toUpperCase()
            .slice(0, 2)
        : current.Avatar;

    const updatedUser: UserProfile = {
      ...current,
      FullName: nextFullName,
      Email: nextEmail,
      Role: updates.Role || current.Role,
      Avatar: nextAvatar,
      Status: nextStatus,
      UserID: userId,
    };

    users[index] = updatedUser;
    await overwriteSheetTab(
      config.spreadsheetId,
      'Users',
      SCHEMA_TABS.Users,
      users.map(userToRow),
      token
    );

    return res.json(updatedUser);
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

app.delete('/api/users/:id', requireAuth, async (req: Request, res: Response) => {
  const token = (req as any).token;
  const config = loadDbConfig();
  if (!config.spreadsheetId) return res.status(400).json({ error: 'Database not connected.' });

  const userId = req.params.id;

  try {
    const users = await getTabObjects<UserProfile>(config.spreadsheetId, 'Users', token);
    const target = users.find((u) => u.UserID === userId);
    if (!target) return res.status(404).json({ error: 'Team member not found.' });

    const remainingUsers = users.filter((u) => u.UserID !== userId);
    await overwriteSheetTab(
      config.spreadsheetId,
      'Users',
      SCHEMA_TABS.Users,
      remainingUsers.map(userToRow),
      token
    );

    // Cascade clean ProjectMembers
    const members = await getTabObjects<ProjectMember>(config.spreadsheetId, 'ProjectMembers', token);
    const remainingMembers = members.filter((m) => m.UserID !== userId);
    if (remainingMembers.length !== members.length) {
      await overwriteSheetTab(
        config.spreadsheetId,
        'ProjectMembers',
        SCHEMA_TABS.ProjectMembers,
        remainingMembers.map((m) => [
          m.ProjectMemberID,
          m.ProjectID,
          m.UserID,
          m.ProjectRole,
          m.CreatedAt,
        ]),
        token
      );
    }

    // Remove deleted user from WorkItems AssigneeID
    const workItems = await getTabObjects<WorkItem>(config.spreadsheetId, 'WorkItems', token);
    let wiChanged = false;
    workItems.forEach((w) => {
      const ids = String(w.AssigneeID || '')
        .split(',')
        .map((id) => id.trim())
        .filter(Boolean);
      if (ids.includes(userId)) {
        w.AssigneeID = formatAssigneeIds(ids.filter((id) => id !== userId));
        w.UpdatedAt = new Date().toISOString();
        wiChanged = true;
      }
    });
    if (wiChanged) {
      await overwriteSheetTab(
        config.spreadsheetId,
        'WorkItems',
        SCHEMA_TABS.WorkItems,
        workItems.map(workItemToRow),
        token
      );
    }

    // Remove deleted user from SubTasks AssigneeID
    const subtasks = await getTabObjects<SubTask>(config.spreadsheetId, 'SubTasks', token);
    let stChanged = false;
    subtasks.forEach((s) => {
      const ids = String(s.AssigneeID || '')
        .split(',')
        .map((id) => id.trim())
        .filter(Boolean);
      if (ids.includes(userId)) {
        s.AssigneeID = formatAssigneeIds(ids.filter((id) => id !== userId));
        s.UpdatedAt = new Date().toISOString();
        stChanged = true;
      }
    });
    if (stChanged) {
      await overwriteSheetTab(
        config.spreadsheetId,
        'SubTasks',
        SCHEMA_TABS.SubTasks,
        subtasks.map(subTaskToRow),
        token
      );
    }

    return res.json({
      success: true,
      message: `Team member "${target.FullName}" berhasil dihapus.`,
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// -------------------------------------------------------------
// Gmail Daily Job Email Notification (Permanent SMTP App Password)
// -------------------------------------------------------------

function escapeHtml(str: string): string {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

app.get('/api/gmail/status', (_req: Request, res: Response) => {
  return res.json({
    configured: isGmailSmtpConfigured(),
    senderEmail: getGmailSenderEmail(),
    mode: 'smtp_app_password',
  });
});

app.post('/api/gmail/send-daily-jobs', async (req: Request, res: Response) => {
  if (!isGmailSmtpConfigured()) {
    return res.status(400).json({
      error: `GMAIL_APP_PASSWORD belum dikonfigurasi pada Secrets server. Tambahkan App Password 16 digit untuk akun ${getGmailSenderEmail()} agar pengiriman email berjalan permanen tanpa login Google.`,
    });
  }

  const { targetDate, customNote, recipients } = req.body || {};
  if (!targetDate || !Array.isArray(recipients) || recipients.length === 0) {
    return res.status(400).json({
      error: 'Tanggal target dan minimal satu penerima PIC wajib diisi.',
    });
  }

  const results: Array<{
    assigneeName: string;
    assigneeEmail: string;
    jobCount: number;
    status: 'sent' | 'failed';
    messageId?: string;
    error?: string;
  }> = [];

  const safeSenderEmail = getGmailSenderEmail();

  for (const recipient of recipients) {
    const toEmail = String(recipient?.assigneeEmail || '')
      .replace(/[\r\n]+/g, '')
      .trim();
    const toName = String(recipient?.assigneeName || toEmail || 'PIC').trim();
    const jobs = Array.isArray(recipient?.jobs) ? recipient.jobs : [];

    if (!toEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(toEmail) || jobs.length === 0) {
      results.push({
        assigneeName: toName,
        assigneeEmail: toEmail || '-',
        jobCount: jobs.length,
        status: 'failed',
        error: 'Alamat email PIC tidak valid atau daftar pekerjaan kosong.',
      });
      continue;
    }

    const getPriorityBadgeStyle = (priority: string) => {
      switch (priority) {
        case 'Highest':
          return 'background-color:#fef2f2;color:#b91c1c;border:1px solid #fecaca;';
        case 'High':
          return 'background-color:#fff7ed;color:#c2410c;border:1px solid #fed7aa;';
        case 'Medium':
          return 'background-color:#fffbeb;color:#b45309;border:1px solid #fde68a;';
        case 'Low':
          return 'background-color:#eff6ff;color:#1d4ed8;border:1px solid #bfdbfe;';
        default:
          return 'background-color:#f1f5f9;color:#475569;border:1px solid #cbd5e1;';
      }
    };

    const getStatusBadgeStyle = (st: string) => {
      if (st === 'Done') return 'background-color:#ecfdf5;color:#047857;border:1px solid #a7f3d0;';
      if (st === 'Hold') return 'background-color:#fffbeb;color:#b45309;border:1px solid #fde68a;';
      if (st.startsWith('In Progress')) return 'background-color:#eff6ff;color:#1d4ed8;border:1px solid #bfdbfe;';
      if (st === 'Ready UAT' || st === 'UAT & Fixing') return 'background-color:#faf5ff;color:#7e22ce;border:1px solid #e9d5ff;';
      return 'background-color:#f8fafc;color:#475569;border:1px solid #cbd5e1;';
    };

    const rowsHtml = jobs
      .map((job: any, idx: number) => {
        const projBadge = job.projectInitial ? `[${escapeHtml(job.projectInitial)}] ` : '';
        const parentNote = job.parentTaskName
          ? `<div style="font-size:11px;color:#64748b;margin-top:3px;">Parent Task: ${escapeHtml(job.parentTaskName)}</div>`
          : '';
        const schedule = `${escapeHtml(job.startDate || '-')} &ndash; ${escapeHtml(job.endDate || '-')}`;
        const normalizedJobStatus = normalizeWorkItemStatus(job.status);
        const jobProgress = STATUS_PROGRESS_MAP[normalizedJobStatus] ?? 0;
        const statusDisplay = `${normalizedJobStatus} (${jobProgress}%)`;
        const rowBg = idx % 2 === 1 ? '#f8fafc' : '#ffffff';
        return `
          <tr style="background-color:${rowBg};">
            <td style="padding:12px 14px;border-bottom:1px solid #e2e8f0;color:#64748b;font-size:12px;font-weight:600;vertical-align:top;text-align:center;width:36px;">${idx + 1}</td>
            <td style="padding:12px 14px;border-bottom:1px solid #e2e8f0;vertical-align:top;">
              <div style="font-size:11px;color:#64748b;font-family:'Courier New',Courier,monospace;">
                ${projBadge}${escapeHtml(job.id)} &bull; <span style="font-weight:700;color:#334155;">${escapeHtml(job.kind)}</span>
              </div>
              <div style="font-size:13px;font-weight:600;color:#0f172a;margin-top:3px;line-height:1.4;">${escapeHtml(job.name)}</div>
              ${parentNote}
              <div style="font-size:11px;color:#64748b;margin-top:4px;">Schedule: <span style="font-family:'Courier New',Courier,monospace;color:#475569;">${schedule}</span></div>
            </td>
            <td style="padding:12px 14px;border-bottom:1px solid #e2e8f0;vertical-align:top;white-space:nowrap;">
              <span style="display:inline-block;padding:3px 8px;border-radius:4px;font-size:11px;font-weight:600;${getStatusBadgeStyle(normalizedJobStatus)}">${escapeHtml(statusDisplay)}</span>
            </td>
            <td style="padding:12px 14px;border-bottom:1px solid #e2e8f0;vertical-align:top;white-space:nowrap;">
              <span style="display:inline-block;padding:3px 8px;border-radius:4px;font-size:11px;font-weight:700;${getPriorityBadgeStyle(job.priority)}">${escapeHtml(job.priority)}</span>
            </td>
          </tr>
        `;
      })
      .join('');

    const textList = jobs
      .map((job: any, idx: number) => {
        const projBadge = job.projectInitial ? `[${job.projectInitial}] ` : '';
        const normalizedJobStatus = normalizeWorkItemStatus(job.status);
        const jobProgress = STATUS_PROGRESS_MAP[normalizedJobStatus] ?? 0;
        return `${idx + 1}. ${projBadge}${job.id} (${job.kind}) - ${job.name} | Status: ${normalizedJobStatus} (${jobProgress}%) | Priority: ${job.priority}`;
      })
      .join('\n');

    const noteHtml = customNote
      ? `<div style="margin:0 0 18px 0;padding:12px 14px;background-color:#eff6ff;border-left:4px solid #2563eb;border-radius:4px;font-size:13px;color:#1e3a8a;line-height:1.5;"><strong>Note:</strong><br/>${escapeHtml(customNote).replace(/\n/g, '<br/>')}</div>`
      : '';

    const htmlBody = `
      <!DOCTYPE html>
      <html>
        <body style="margin:0;padding:24px 12px;background-color:#f1f5f9;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Arial,Helvetica,sans-serif;color:#1e293b;">
          <table role="presentation" cellpadding="0" cellspacing="0" width="100%" style="max-width:720px;margin:0 auto;background-color:#ffffff;border:1px solid #e2e8f0;border-radius:10px;overflow:hidden;">
            <tr>
              <td style="height:5px;background-color:#2563eb;font-size:0;line-height:0;">&nbsp;</td>
            </tr>
            <tr>
              <td style="padding:28px 28px 24px 28px;">
                <p style="margin:0 0 14px 0;font-size:15px;font-weight:700;color:#0f172a;">
                  Hallo ${escapeHtml(toName)}
                </p>
                <p style="margin:0 0 18px 0;font-size:14px;color:#334155;line-height:1.5;">
                  Here's Your task today <span style="display:inline-block;margin-left:6px;padding:2px 8px;background-color:#f1f5f9;border:1px solid #cbd5e1;border-radius:4px;font-size:11px;font-family:'Courier New',Courier,monospace;font-weight:600;color:#475569;">${escapeHtml(targetDate)}</span>
                </p>

                ${noteHtml}

                <table role="presentation" cellpadding="0" cellspacing="0" width="100%" style="width:100%;border-collapse:collapse;border:1px solid #cbd5e1;border-radius:8px;overflow:hidden;margin-bottom:20px;">
                  <thead>
                    <tr style="background-color:#f8fafc;text-align:left;">
                      <th style="padding:11px 14px;border-bottom:1px solid #cbd5e1;font-size:11px;font-weight:700;color:#475569;text-transform:uppercase;letter-spacing:0.04em;text-align:center;width:36px;">No</th>
                      <th style="padding:11px 14px;border-bottom:1px solid #cbd5e1;font-size:11px;font-weight:700;color:#475569;text-transform:uppercase;letter-spacing:0.04em;">Task</th>
                      <th style="padding:11px 14px;border-bottom:1px solid #cbd5e1;font-size:11px;font-weight:700;color:#475569;text-transform:uppercase;letter-spacing:0.04em;">Status</th>
                      <th style="padding:11px 14px;border-bottom:1px solid #cbd5e1;font-size:11px;font-weight:700;color:#475569;text-transform:uppercase;letter-spacing:0.04em;">Priority</th>
                    </tr>
                  </thead>
                  <tbody>
                    ${rowsHtml}
                  </tbody>
                </table>

                <p style="margin:0;font-size:14px;font-weight:600;color:#0f172a;line-height:1.5;">
                  Please do your best to finish the target
                </p>
              </td>
            </tr>
            <tr>
              <td style="padding:14px 28px;background-color:#f8fafc;border-top:1px solid #e2e8f0;font-size:11px;color:#64748b;">
                Sent from My Daily Job &bull; ${escapeHtml(safeSenderEmail)}
              </td>
            </tr>
          </table>
        </body>
      </html>
    `.trim();

    const textBody =
      `Hallo ${toName}\n\n` +
      `Here's Your task today (${targetDate})\n\n` +
      (customNote ? `Note: ${customNote}\n\n` : '') +
      `${textList}\n\n` +
      `Please do your best to finish the target`;

    try {
      const sent = await sendMailViaGmailSmtp({
        to: toEmail,
        subject: 'Your Task Today',
        text: textBody,
        html: htmlBody,
      });

      results.push({
        assigneeName: toName,
        assigneeEmail: toEmail,
        jobCount: jobs.length,
        status: 'sent',
        messageId: sent.messageId,
      });
    } catch (err: any) {
      results.push({
        assigneeName: toName,
        assigneeEmail: toEmail,
        jobCount: jobs.length,
        status: 'failed',
        error: err?.message || 'Gagal mengirim email melalui Gmail SMTP.',
      });
    }
  }

  const totalSent = results.filter((r) => r.status === 'sent').length;
  const totalFailed = results.filter((r) => r.status === 'failed').length;
  return res.json({ totalSent, totalFailed, results });
});

// -------------------------------------------------------------
// Vite dev server or static files
// -------------------------------------------------------------

async function startServer() {
  const isProduction = process.env.NODE_ENV === 'production';
  const PORT = 3000;

  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(path.resolve(__dirname, 'dist')));
    app.get('*', (_req, res) => {
      res.sendFile(path.resolve(__dirname, 'dist', 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Jira & PMO Control Center server running on http://0.0.0.0:${PORT}`);
  });
}

if (!process.env.VERCEL) {
  startServer().catch((err) => {
    console.error('Failed to start server:', err);
    process.exit(1);
  });
}

export default app;
