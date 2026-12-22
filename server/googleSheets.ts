import fs from 'fs';
import path from 'path';

import { TARGET_FOLDER_ID, SCHEMA_TABS, DATABASE_NAME } from '../src/constants/database.ts';
export { TARGET_FOLDER_ID, SCHEMA_TABS, DATABASE_NAME };

const CONFIG_FILE = path.resolve(process.cwd(), 'db-config.json');

export interface DbConfig {
  spreadsheetId: string | null;
  spreadsheetUrl: string | null;
  folderId: string;
  sheetTitle: string;
}

export function loadDbConfig(): DbConfig {
  try {
    if (fs.existsSync(CONFIG_FILE)) {
      const data = JSON.parse(fs.readFileSync(CONFIG_FILE, 'utf-8'));
      return {
        spreadsheetId: data.spreadsheetId || null,
        spreadsheetUrl: data.spreadsheetUrl || null,
        folderId: data.folderId || TARGET_FOLDER_ID,
        sheetTitle: data.sheetTitle || DATABASE_NAME,
      };
    }
  } catch (err) {
    console.error('Error loading db config:', err);
  }
  return {
    spreadsheetId: null,
    spreadsheetUrl: null,
    folderId: TARGET_FOLDER_ID,
    sheetTitle: DATABASE_NAME,
  };
}

export function saveDbConfig(config: Partial<DbConfig>) {
  const current = loadDbConfig();
  const updated = { ...current, ...config };
  fs.writeFileSync(CONFIG_FILE, JSON.stringify(updated, null, 2), 'utf-8');
  return updated;
}

// Google Sheets API Helpers
export async function googleApiFetch(
  url: string,
  token: string,
  options: RequestInit = {}
): Promise<any> {
  const headers = {
    Authorization: `Bearer ${token}`,
    'Content-Type': 'application/json',
    ...(options.headers || {}),
  };

  const res = await fetch(url, { ...options, headers });
  const text = await res.text();
  let json;
  try {
    json = JSON.parse(text);
  } catch {
    json = { raw: text };
  }

  if (!res.ok) {
    const errorMsg = json?.error?.message || `Google API error: ${res.status} ${res.statusText}`;
    const err = new Error(errorMsg);
    (err as any).status = res.status;
    (err as any).details = json;
    throw err;
  }
  return json;
}

// Read all values from a sheet tab
export async function getSheetValues(
  spreadsheetId: string,
  tabName: string,
  token: string
): Promise<string[][]> {
  const encodedTab = encodeURIComponent(tabName);
  const data = await googleApiFetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/${encodedTab}!A1:Z5000`,
    token
  );
  return data.values || [];
}

// Map 2D array of sheet values into objects with header keys
export async function getTabObjects<T>(
  spreadsheetId: string,
  tabName: string,
  token: string
): Promise<T[]> {
  const rows = await getSheetValues(spreadsheetId, tabName, token);
  if (rows.length <= 1) return [];
  const headers = rows[0];
  const items: T[] = [];
  for (let i = 1; i < rows.length; i++) {
    const row = rows[i];
    if (!row || row.length === 0 || row.every((c) => !c || c.trim() === '')) continue;
    const obj: any = {};
    headers.forEach((header, index) => {
      let val: any = row[index] !== undefined ? row[index] : '';
      if (val === 'TRUE') val = true;
      else if (val === 'FALSE') val = false;
      obj[header] = val;
    });
    items.push(obj as T);
  }
  return items;
}

const syncedHeaderKeys = new Set<string>();
const verifiedTabsCache = new Set<string>();

export async function ensureTabExists(
  spreadsheetId: string,
  tabName: string,
  expectedHeaders: string[],
  token: string
) {
  const tabKey = `${spreadsheetId}:${tabName}`;
  if (verifiedTabsCache.has(tabKey)) return;

  const meta = await googleApiFetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}?fields=sheets.properties.title`,
    token
  );
  const existingTitles = new Set(
    (meta.sheets || []).map((s: any) => s.properties?.title).filter(Boolean)
  );

  if (!existingTitles.has(tabName)) {
    await googleApiFetch(
      `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}:batchUpdate`,
      token,
      {
        method: 'POST',
        body: JSON.stringify({
          requests: [
            {
              addSheet: {
                properties: {
                  title: tabName,
                  gridProperties: { frozenRowCount: 1 },
                },
              },
            },
          ],
        }),
      }
    );
  }

  await ensureTabHeaders(spreadsheetId, tabName, expectedHeaders, token);
  verifiedTabsCache.add(tabKey);
}

export async function ensureTabHeaders(
  spreadsheetId: string,
  tabName: string,
  expectedHeaders: string[],
  token: string
) {
  const cacheKey = `${spreadsheetId}:${tabName}:${expectedHeaders.join(',')}`;
  if (syncedHeaderKeys.has(cacheKey)) return;

  try {
    const encodedTab = encodeURIComponent(tabName);
    const data = await googleApiFetch(
      `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/${encodedTab}!1:1`,
      token
    );
    const existingHeaders: string[] = (data.values && data.values[0]) || [];
    if (existingHeaders.length === 0) {
      await googleApiFetch(
        `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/${encodedTab}!A1?valueInputOption=USER_ENTERED`,
        token,
        {
          method: 'PUT',
          body: JSON.stringify({ values: [expectedHeaders] }),
        }
      );
    } else {
      const missing = expectedHeaders.filter((h) => !existingHeaders.includes(h));
      if (missing.length > 0) {
        const mergedHeaders = [...existingHeaders, ...missing];
        await googleApiFetch(
          `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/${encodedTab}!A1?valueInputOption=USER_ENTERED`,
          token,
          {
            method: 'PUT',
            body: JSON.stringify({ values: [mergedHeaders] }),
          }
        );
      }
    }
    syncedHeaderKeys.add(cacheKey);
  } catch (err) {
    console.warn(`Could not sync headers for ${tabName}:`, err);
  }
}

// Append rows to a tab
export async function appendSheetRows(
  spreadsheetId: string,
  tabName: string,
  rows: (string | number | boolean)[][],
  token: string
) {
  const expectedHeaders = SCHEMA_TABS[tabName];
  if (expectedHeaders) {
    await ensureTabHeaders(spreadsheetId, tabName, expectedHeaders, token);
  }
  const encodedTab = encodeURIComponent(tabName);
  return googleApiFetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/${encodedTab}!A1:append?valueInputOption=USER_ENTERED`,
    token,
    {
      method: 'POST',
      body: JSON.stringify({
        values: rows,
      }),
    }
  );
}

// Overwrite all rows in a tab (headers + data)
export async function overwriteSheetTab(
  spreadsheetId: string,
  tabName: string,
  headers: string[],
  rows: (string | number | boolean)[][],
  token: string
) {
  const encodedTab = encodeURIComponent(tabName);
  // Clear first
  await googleApiFetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/${encodedTab}!A1:Z5000:clear`,
    token,
    { method: 'POST' }
  );

  // Write new values
  const allValues = [headers, ...rows];
  const res = await googleApiFetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/${encodedTab}!A1?valueInputOption=USER_ENTERED`,
    token,
    {
      method: 'PUT',
      body: JSON.stringify({
        values: allValues,
      }),
    }
  );
  syncedHeaderKeys.add(`${spreadsheetId}:${tabName}:${headers.join(',')}`);
  return res;
}

// Setup & verify spreadsheet
export async function setupOrConnectSpreadsheet(
  token: string,
  targetFolderId: string = TARGET_FOLDER_ID,
  customSpreadsheetId?: string,
  spreadsheetName: string = DATABASE_NAME
) {
  const savedConfig = loadDbConfig();
  let spreadsheetId = customSpreadsheetId || savedConfig.spreadsheetId || undefined;
  let spreadsheetUrl = '';

  // If specific or already-saved spreadsheetId exists, verify it first
  if (spreadsheetId) {
    try {
      const meta = await googleApiFetch(
        `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}`,
        token
      );
      spreadsheetUrl =
        meta.spreadsheetUrl || `https://docs.google.com/spreadsheets/d/${spreadsheetId}`;
    } catch (err: any) {
      // Only fall back to folder search/create if explicitly not custom and spreadsheet was deleted (404)
      if (!customSpreadsheetId && err.status === 404) {
        spreadsheetId = undefined;
      } else {
        throw err;
      }
    }
  }

  if (!spreadsheetId) {
    // Check if one already exists in target folder
    const searchRes = await googleApiFetch(
      `https://www.googleapis.com/drive/v3/files?q='${targetFolderId}'+in+parents+and+mimeType='application/vnd.google-apps.spreadsheet'+and+trashed=false&fields=files(id,name,webViewLink)`,
      token
    );

    const existingFile = searchRes.files?.find(
      (f: any) =>
        f.name === spreadsheetName ||
        f.name === 'DB_Project' ||
        f.name === 'Jira_PMO_Database' ||
        f.name.includes('PMO')
    );

    if (existingFile) {
      spreadsheetId = existingFile.id;
      spreadsheetUrl =
        existingFile.webViewLink || `https://docs.google.com/spreadsheets/d/${spreadsheetId}`;
    } else {
      // Create new spreadsheet in target folder with requested name (DB_Project)
      const createRes = await googleApiFetch(
        'https://www.googleapis.com/drive/v3/files?fields=id,name,webViewLink',
        token,
        {
          method: 'POST',
          body: JSON.stringify({
            name: spreadsheetName || DATABASE_NAME,
            mimeType: 'application/vnd.google-apps.spreadsheet',
            parents: [targetFolderId],
          }),
        }
      );
      spreadsheetId = createRes.id;
      spreadsheetUrl =
        createRes.webViewLink || `https://docs.google.com/spreadsheets/d/${spreadsheetId}`;
    }
  }

  // Get current sheets inside the spreadsheet
  const meta = await googleApiFetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}`,
    token
  );

  const existingSheetTitles = new Set(meta.sheets?.map((s: any) => s.properties?.title) || []);

  // Prepare batch requests to add missing tabs
  const requests: any[] = [];
  const requiredTabNames = Object.keys(SCHEMA_TABS);

  for (const tab of requiredTabNames) {
    if (!existingSheetTitles.has(tab)) {
      requests.push({
        addSheet: {
          properties: {
            title: tab,
            gridProperties: {
              frozenRowCount: 1,
            },
          },
        },
      });
    }
  }

  // Also remove default "Sheet1" if other tabs exist
  const sheet1 = meta.sheets?.find((s: any) => s.properties?.title === 'Sheet1');
  if (sheet1 && (meta.sheets.length > 1 || requests.length > 0)) {
    // Note: We can only delete Sheet1 if at least one other sheet exists.
    // If we're adding new sheets, execute adding first.
  }

  if (requests.length > 0) {
    await googleApiFetch(
      `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}:batchUpdate`,
      token,
      {
        method: 'POST',
        body: JSON.stringify({ requests }),
      }
    );
  }

  // Delete default Sheet1 if present now
  const updatedMeta = await googleApiFetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}`,
    token
  );
  const updatedSheet1 = updatedMeta.sheets?.find((s: any) => s.properties?.title === 'Sheet1');
  if (updatedSheet1 && updatedMeta.sheets.length > 1) {
    try {
      await googleApiFetch(
        `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}:batchUpdate`,
        token,
        {
          method: 'POST',
          body: JSON.stringify({
            requests: [{ deleteSheet: { sheetId: updatedSheet1.properties.sheetId } }],
          }),
        }
      );
    } catch (e) {
      console.warn('Could not delete default Sheet1:', e);
    }
  }

  // Write or sync headers to all tabs
  for (const tab of requiredTabNames) {
    const headers = SCHEMA_TABS[tab];
    await ensureTabHeaders(spreadsheetId!, tab, headers, token);
  }

  // Save config
  saveDbConfig({
    spreadsheetId: spreadsheetId!,
    spreadsheetUrl,
    folderId: targetFolderId,
    sheetTitle: spreadsheetName || DATABASE_NAME,
  });

  return {
    spreadsheetId: spreadsheetId!,
    spreadsheetUrl,
    folderId: targetFolderId,
    sheetTitle: spreadsheetName || DATABASE_NAME,
  };
}
