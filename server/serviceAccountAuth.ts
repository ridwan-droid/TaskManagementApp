import crypto from 'crypto';
import fs from 'fs';

interface ServiceAccountKey {
  type?: string;
  project_id?: string;
  private_key_id?: string;
  private_key: string;
  client_email: string;
  client_id?: string;
  token_uri?: string;
}

interface CachedToken {
  accessToken: string;
  expiresAtMs: number;
}

const SCOPES = [
  'https://www.googleapis.com/auth/spreadsheets',
  'https://www.googleapis.com/auth/drive',
].join(' ');

let cachedToken: CachedToken | null = null;
let lastParseError: string | null = null;

function parseServiceAccountKey(): ServiceAccountKey | null {
  lastParseError = null;
  const rawEnv = process.env.GOOGLE_SERVICE_ACCOUNT_JSON?.trim();
  const credPath = process.env.GOOGLE_APPLICATION_CREDENTIALS?.trim();

  let jsonString: string | null = null;

  if (rawEnv) {
    if (rawEnv.startsWith('{')) {
      jsonString = rawEnv;
    } else {
      try {
        const decoded = Buffer.from(rawEnv, 'base64').toString('utf-8').trim();
        if (decoded.startsWith('{')) {
          jsonString = decoded;
        }
      } catch {
        // Ignore base64 decode failure and try raw
      }
      if (!jsonString) {
        jsonString = rawEnv;
      }
    }
  } else if (credPath && fs.existsSync(credPath)) {
    try {
      jsonString = fs.readFileSync(credPath, 'utf-8');
    } catch (err: any) {
      lastParseError = `Gagal membaca file kredensial Service Account: ${err.message}`;
      return null;
    }
  }

  if (!jsonString) return null;

  try {
    const parsed = JSON.parse(jsonString) as ServiceAccountKey;
    if (!parsed.client_email || !parsed.private_key) {
      lastParseError = 'JSON Service Account tidak valid (membutuhkan client_email dan private_key).';
      return null;
    }
    parsed.private_key = parsed.private_key.replace(/\\n/g, '\n');
    return parsed;
  } catch (err: any) {
    lastParseError = `Format GOOGLE_SERVICE_ACCOUNT_JSON bukan JSON yang valid: ${err.message}`;
    return null;
  }
}

function base64UrlEncode(input: Buffer | string): string {
  const buf = typeof input === 'string' ? Buffer.from(input, 'utf-8') : input;
  return buf
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/g, '');
}

export function hasServiceAccountEnv(): boolean {
  return Boolean(
    process.env.GOOGLE_SERVICE_ACCOUNT_JSON?.trim() ||
      (process.env.GOOGLE_APPLICATION_CREDENTIALS?.trim() &&
        fs.existsSync(process.env.GOOGLE_APPLICATION_CREDENTIALS.trim()))
  );
}

export function isServiceAccountConfigured(): boolean {
  return parseServiceAccountKey() !== null;
}

export function getServiceAccountEmail(): string | null {
  return parseServiceAccountKey()?.client_email || null;
}

export function getServiceAccountConfigError(): string | null {
  parseServiceAccountKey();
  return lastParseError;
}

export function clearServiceAccountTokenCache(): void {
  cachedToken = null;
}

export async function getServiceAccountAccessToken(): Promise<string> {
  const nowMs = Date.now();
  if (cachedToken && cachedToken.expiresAtMs - 5 * 60 * 1000 > nowMs) {
    return cachedToken.accessToken;
  }

  const key = parseServiceAccountKey();
  if (!key) {
    throw new Error(
      lastParseError ||
        'GOOGLE_SERVICE_ACCOUNT_JSON belum dikonfigurasi pada environment server.'
    );
  }

  const tokenUri = key.token_uri || 'https://oauth2.googleapis.com/token';
  const iat = Math.floor(nowMs / 1000);
  const exp = iat + 3600;

  const header = base64UrlEncode(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const payload = base64UrlEncode(
    JSON.stringify({
      iss: key.client_email,
      scope: SCOPES,
      aud: tokenUri,
      iat,
      exp,
    })
  );

  const signingInput = `${header}.${payload}`;
  const signer = crypto.createSign('RSA-SHA256');
  signer.update(signingInput);
  signer.end();
  const signature = base64UrlEncode(signer.sign(key.private_key));
  const assertion = `${signingInput}.${signature}`;

  const body = new URLSearchParams({
    grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
    assertion,
  });

  const res = await fetch(tokenUri, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: body.toString(),
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.access_token) {
    throw new Error(
      data.error_description ||
        data.error ||
        `Gagal menukar JWT Service Account dengan token Google (${res.status}).`
    );
  }

  const expiresInSec = Number(data.expires_in) || 3600;
  cachedToken = {
    accessToken: data.access_token,
    expiresAtMs: nowMs + expiresInSec * 1000,
  };

  return cachedToken.accessToken;
}
