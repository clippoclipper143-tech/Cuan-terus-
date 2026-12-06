import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import type { NextFunction, Request, Response } from 'express';

const PORT = Number(process.env.PORT) || 3000;
const DATA_DIR = path.resolve(process.cwd(), 'data');
const USERS_FILE = path.join(DATA_DIR, 'users.json');
const ACCOUNTS_FILE = path.join(DATA_DIR, 'accounts.json');
const ADMIN_FILE = path.join(DATA_DIR, 'admin.json');
const SUBMISSIONS_FILE = path.join(DATA_DIR, 'submissions.json');

const SESSION_SECRET = process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex');
const SESSION_TTL_MS = 12 * 60 * 60 * 1000; // 12 jam
const USER_SESSION_TTL_MS = 24 * 60 * 60 * 1000; // 24 jam

type SubmissionKind = 'DAILY_FEE' | 'TOPUP' | 'WITHDRAW';
type SubmissionStatus = 'Menunggu Verifikasi' | 'Disetujui' | 'Ditolak';

interface AdminCredentialStore {
  saltHex: string;
  hashHex: string;
  createdAt: string;
}

interface VerificationSubmission {
  id: string;
  referenceCode: string;
  clientId: string;
  kind: SubmissionKind;
  method: string;
  accountName: string;
  destination?: string;
  amountIdr: number;
  dateKey?: string;
  proofFileName?: string;
  proofImageUrl?: string;
  status: SubmissionStatus;
  createdAt: string;
  reviewedAt?: string;
  reviewNote?: string;
}

interface UsersStore {
  clientIds: string[];
  balancesByClient: Record<string, number>;
}

interface UserAccount {
  id: string;
  name: string;
  nameKey: string;
  saltHex: string;
  passwordHashHex: string;
  bankName: string;
  accountNumber: string;
  accountHolderName: string;
  balanceIdr: number;
  createdAt: string;
}

interface AuthenticatedUserRequest extends Request {
  userId?: string;
}

function ensureDataDir(): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

function readJsonFile<T>(filePath: string, fallback: T): T {
  try {
    if (!fs.existsSync(filePath)) return fallback;
    const raw = fs.readFileSync(filePath, 'utf-8');
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeJsonFile<T>(filePath: string, data: T): void {
  try {
    ensureDataDir();
    fs.writeFileSync(filePath, JSON.stringify(data, null, 2), 'utf-8');
  } catch {
    // Ignore disk write errors in read-only environments
  }
}

function readUsersStore(): UsersStore {
  const parsed = readJsonFile<Partial<UsersStore>>(USERS_FILE, {
    clientIds: [],
    balancesByClient: {},
  });
  const clientIds = Array.isArray(parsed.clientIds)
    ? parsed.clientIds.filter((id): id is string => typeof id === 'string' && id.length > 0)
    : [];
  const balancesByClient: Record<string, number> = {};
  if (parsed.balancesByClient && typeof parsed.balancesByClient === 'object') {
    for (const [k, v] of Object.entries(parsed.balancesByClient)) {
      if (typeof k === 'string' && k.length > 0 && typeof v === 'number' && Number.isFinite(v) && v >= 0) {
        balancesByClient[k] = Math.round(v);
      }
    }
  }
  return { clientIds, balancesByClient };
}

function computeTotalUserBalance(store: UsersStore): number {
  let total = 0;
  for (const val of Object.values(store.balancesByClient)) {
    if (typeof val === 'number' && Number.isFinite(val) && val > 0) {
      total += val;
    }
  }
  return total;
}

function readAdminCreds(): AdminCredentialStore | null {
  const parsed = readJsonFile<Partial<AdminCredentialStore> | null>(ADMIN_FILE, null);
  if (
    parsed &&
    typeof parsed.saltHex === 'string' &&
    typeof parsed.hashHex === 'string' &&
    parsed.saltHex.length >= 16 &&
    parsed.hashHex.length >= 64
  ) {
    return {
      saltHex: parsed.saltHex,
      hashHex: parsed.hashHex,
      createdAt: typeof parsed.createdAt === 'string' ? parsed.createdAt : new Date().toISOString(),
    };
  }
  return null;
}

function readSubmissions(): VerificationSubmission[] {
  const parsed = readJsonFile<unknown>(SUBMISSIONS_FILE, []);
  return Array.isArray(parsed) ? (parsed as VerificationSubmission[]) : [];
}

function getEnvPasscode(): string {
  return (process.env.ADMIN_PASSCODE ?? '').trim();
}

function hashPasscode(passcode: string, saltHex: string): Buffer {
  return crypto.scryptSync(passcode, saltHex, 64);
}

function verifyPasscodeConstantTime(input: string, target: string): boolean {
  const a = Buffer.from(input, 'utf-8');
  const b = Buffer.from(target, 'utf-8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

function signAdminToken(): string {
  const payload = Buffer.from(
    JSON.stringify({ role: 'admin', exp: Date.now() + SESSION_TTL_MS }),
    'utf-8'
  ).toString('base64url');
  const sig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(payload)
    .digest('base64url');
  return `${payload}.${sig}`;
}

function verifyAdminToken(token: string): boolean {
  const parts = token.split('.');
  if (parts.length !== 2) return false;
  const [payload, sig] = parts;
  if (!payload || !sig) return false;

  const expectedSig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(payload)
    .digest('base64url');

  const sigBuf = Buffer.from(sig, 'utf-8');
  const expectedBuf = Buffer.from(expectedSig, 'utf-8');
  if (sigBuf.length !== expectedBuf.length) return false;
  if (!crypto.timingSafeEqual(sigBuf, expectedBuf)) return false;

  try {
    const decoded = JSON.parse(Buffer.from(payload, 'base64url').toString('utf-8')) as {
      role?: string;
      exp?: number;
    };
    return decoded.role === 'admin' && typeof decoded.exp === 'number' && decoded.exp > Date.now();
  } catch {
    return false;
  }
}

function readAccounts(): UserAccount[] {
  const parsed = readJsonFile<unknown>(ACCOUNTS_FILE, []);
  return Array.isArray(parsed) ? (parsed as UserAccount[]) : [];
}

function toPublicUser(account: UserAccount) {
  return {
    id: account.id,
    name: account.name,
    bankName: account.bankName,
    accountNumber: account.accountNumber,
    accountHolderName: account.accountHolderName,
    balanceIdr: account.balanceIdr,
    createdAt: account.createdAt,
  };
}

function signUserToken(userId: string): string {
  const payload = Buffer.from(
    JSON.stringify({ role: 'user', uid: userId, exp: Date.now() + USER_SESSION_TTL_MS }),
    'utf-8'
  ).toString('base64url');
  const sig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(payload)
    .digest('base64url');
  return `${payload}.${sig}`;
}

function verifyUserToken(token: string): string | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [payload, sig] = parts;
  if (!payload || !sig) return null;

  const expectedSig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(payload)
    .digest('base64url');

  const sigBuf = Buffer.from(sig, 'utf-8');
  const expectedBuf = Buffer.from(expectedSig, 'utf-8');
  if (sigBuf.length !== expectedBuf.length) return null;
  if (!crypto.timingSafeEqual(sigBuf, expectedBuf)) return null;

  try {
    const decoded = JSON.parse(Buffer.from(payload, 'base64url').toString('utf-8')) as {
      role?: string;
      uid?: string;
      exp?: number;
    };
    if (
      decoded.role === 'user' &&
      typeof decoded.uid === 'string' &&
      decoded.uid.length > 0 &&
      typeof decoded.exp === 'number' &&
      decoded.exp > Date.now()
    ) {
      return decoded.uid;
    }
    return null;
  } catch {
    return null;
  }
}

function requireUserAuth(req: AuthenticatedUserRequest, res: Response, next: NextFunction): void {
  const authHeader = req.headers.authorization ?? '';
  if (!authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Silakan login terlebih dahulu.' });
    return;
  }
  const token = authHeader.slice(7).trim();
  const uid = verifyUserToken(token);
  if (!uid) {
    res.status(401).json({ error: 'Sesi login Anda berakhir. Silakan login kembali.' });
    return;
  }
  req.userId = uid;
  next();
}

function requireAdminAuth(req: Request, res: Response, next: NextFunction): void {
  const authHeader = req.headers.authorization ?? '';
  if (!authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Autentikasi admin diperlukan.' });
    return;
  }
  const token = authHeader.slice(7).trim();
  if (!verifyAdminToken(token)) {
    res.status(401).json({ error: 'Sesi admin tidak valid atau sudah berakhir.' });
    return;
  }
  next();
}

function isSafeProofDataUrl(url: string): boolean {
  if (url.length > 500_000) return false;
  return /^data:image\/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$/.test(url);
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  // Real unique user count endpoint
  app.get('/api/users/count', (_req: Request, res: Response) => {
    const store = readUsersStore();
    const accounts = readAccounts();
    res.json({ totalUsers: Math.max(store.clientIds.length, accounts.length) });
  });

  // Mandatory Registration & Login endpoints
  app.post('/api/auth/register', (req: Request, res: Response) => {
    const body = req.body as Record<string, unknown> | undefined;
    const name = typeof body?.name === 'string' ? body.name.trim().slice(0, 60) : '';
    const password = typeof body?.password === 'string' ? body.password.trim() : '';
    const bankName = typeof body?.bankName === 'string' ? body.bankName.trim().slice(0, 60) : '';
    const accountNumber =
      typeof body?.accountNumber === 'string' ? body.accountNumber.trim().slice(0, 30) : '';
    const accountHolderName =
      typeof body?.accountHolderName === 'string'
        ? body.accountHolderName.trim().slice(0, 100)
        : '';

    if (name.length < 2) {
      res.status(400).json({ error: 'Nama minimal 2 karakter.' });
      return;
    }
    if (password.length < 4 || password.length > 100) {
      res.status(400).json({ error: 'Kata sandi minimal 4 karakter.' });
      return;
    }
    if (bankName.length < 2) {
      res.status(400).json({ error: 'Nama bank wajib diisi.' });
      return;
    }
    if (accountNumber.length < 6 || !/^[0-9+\-\s]+$/.test(accountNumber)) {
      res.status(400).json({ error: 'Nomor rekening minimal 6 digit angka.' });
      return;
    }
    if (accountHolderName.length < 2) {
      res.status(400).json({ error: 'Nama rekening wajib diisi.' });
      return;
    }

    const nameKey = name.toLowerCase();
    const accounts = readAccounts();
    if (accounts.some((acc) => acc.nameKey === nameKey)) {
      res.status(409).json({ error: 'Nama sudah terdaftar. Silakan masuk melalui menu Login.' });
      return;
    }

    const saltHex = crypto.randomBytes(16).toString('hex');
    const passwordHashHex = hashPasscode(password, saltHex).toString('hex');
    const newAccount: UserAccount = {
      id: crypto.randomUUID(),
      name,
      nameKey,
      saltHex,
      passwordHashHex,
      bankName,
      accountNumber,
      accountHolderName,
      balanceIdr: 0,
      createdAt: new Date().toISOString(),
    };

    writeJsonFile(ACCOUNTS_FILE, [newAccount, ...accounts]);

    const store = readUsersStore();
    if (!store.clientIds.includes(newAccount.id)) {
      store.clientIds.push(newAccount.id);
    }
    store.balancesByClient[newAccount.id] = 0;
    writeJsonFile(USERS_FILE, store);

    const token = signUserToken(newAccount.id);
    res.status(201).json({
      token,
      user: toPublicUser(newAccount),
      totalUsers: Math.max(store.clientIds.length, accounts.length + 1),
    });
  });

  app.post('/api/auth/login', (req: Request, res: Response) => {
    const body = req.body as Record<string, unknown> | undefined;
    const name = typeof body?.name === 'string' ? body.name.trim() : '';
    const password = typeof body?.password === 'string' ? body.password.trim() : '';

    if (!name || !password) {
      res.status(400).json({ error: 'Masukkan nama dan kata sandi.' });
      return;
    }

    const nameKey = name.toLowerCase();
    const accounts = readAccounts();
    const account = accounts.find((acc) => acc.nameKey === nameKey);
    if (!account) {
      res.status(401).json({ error: 'Nama atau kata sandi salah.' });
      return;
    }

    const computed = hashPasscode(password, account.saltHex);
    const stored = Buffer.from(account.passwordHashHex, 'hex');
    if (computed.length !== stored.length || !crypto.timingSafeEqual(computed, stored)) {
      res.status(401).json({ error: 'Nama atau kata sandi salah.' });
      return;
    }

    const store = readUsersStore();
    if (!store.clientIds.includes(account.id)) {
      store.clientIds.push(account.id);
      if (store.balancesByClient[account.id] === undefined) {
        store.balancesByClient[account.id] = account.balanceIdr;
      }
      writeJsonFile(USERS_FILE, store);
    }

    const token = signUserToken(account.id);
    res.json({
      token,
      user: toPublicUser(account),
      totalUsers: Math.max(store.clientIds.length, accounts.length),
    });
  });

  app.get('/api/auth/me', requireUserAuth, (req: AuthenticatedUserRequest, res: Response) => {
    const accounts = readAccounts();
    const account = accounts.find((acc) => acc.id === req.userId);
    if (!account) {
      res.status(404).json({ error: 'Akun tidak ditemukan.' });
      return;
    }
    res.json({ user: toPublicUser(account) });
  });

  app.post('/api/users/balance', requireUserAuth, (req: AuthenticatedUserRequest, res: Response) => {
    const uid = req.userId!;
    const body = req.body as { balanceIdr?: unknown } | undefined;
    const parsedBalance = Number(body?.balanceIdr);

    if (!Number.isFinite(parsedBalance) || parsedBalance < 0 || parsedBalance > 1_000_000_000) {
      res.status(400).json({ error: 'Saldo tidak valid.' });
      return;
    }

    const cleanBalance = Math.round(parsedBalance);
    const store = readUsersStore();
    if (!store.clientIds.includes(uid)) {
      store.clientIds.push(uid);
    }
    store.balancesByClient[uid] = cleanBalance;
    writeJsonFile(USERS_FILE, store);

    const accounts = readAccounts();
    const accIdx = accounts.findIndex((acc) => acc.id === uid);
    if (accIdx !== -1 && accounts[accIdx].balanceIdr !== cleanBalance) {
      accounts[accIdx] = { ...accounts[accIdx], balanceIdr: cleanBalance };
      writeJsonFile(ACCOUNTS_FILE, accounts);
    }

    res.json({ totalUsers: Math.max(store.clientIds.length, accounts.length) });
  });

  // Authenticated user submission creation (Top Up QRIS & Tarik Saldo)
  app.post('/api/submissions', requireUserAuth, (req: AuthenticatedUserRequest, res: Response) => {
    const body = req.body as Record<string, unknown> | undefined;
    const clientId = req.userId!;
    const referenceCode =
      typeof body?.referenceCode === 'string' ? body.referenceCode.trim().slice(0, 24) : '';
    const kind = body?.kind;
    const method = typeof body?.method === 'string' ? body.method.trim().slice(0, 40) : '';
    const accountName =
      typeof body?.accountName === 'string' ? body.accountName.trim().slice(0, 100) : '';
    const destination =
      typeof body?.destination === 'string' ? body.destination.trim().slice(0, 40) : undefined;
    const dateKey =
      typeof body?.dateKey === 'string' ? body.dateKey.trim().slice(0, 16) : undefined;
    const amountIdr = Number(body?.amountIdr);
    const proofFileName =
      typeof body?.proofFileName === 'string' ? body.proofFileName.trim().slice(0, 120) : undefined;
    const proofImageUrl =
      typeof body?.proofImageUrl === 'string' ? body.proofImageUrl.trim() : undefined;

    if (kind !== 'DAILY_FEE' && kind !== 'TOPUP' && kind !== 'WITHDRAW') {
      res.status(400).json({ error: 'Jenis pengajuan tidak valid.' });
      return;
    }
    if (!method || accountName.length < 2) {
      res.status(400).json({ error: 'Metode dan atas nama wajib diisi.' });
      return;
    }
    if (!Number.isFinite(amountIdr) || amountIdr < 20000 || amountIdr > 100_000_000) {
      res.status(400).json({ error: 'Nominal tidak valid.' });
      return;
    }

    if (kind === 'DAILY_FEE' || kind === 'TOPUP') {
      if (!proofImageUrl || !isSafeProofDataUrl(proofImageUrl)) {
        res.status(400).json({ error: 'Bukti transaksi pembayaran gambar wajib dilampirkan.' });
        return;
      }
    } else if (kind === 'WITHDRAW') {
      if (!destination || destination.length < 6) {
        res.status(400).json({ error: 'Nomor tujuan penarikan tidak valid.' });
        return;
      }
    }

    const entry: VerificationSubmission = {
      id: `${Date.now()}-${crypto.randomBytes(4).toString('hex')}`,
      referenceCode: referenceCode || `TX-${crypto.randomBytes(3).toString('hex').toUpperCase()}`,
      clientId,
      kind,
      method,
      accountName,
      destination,
      amountIdr: Math.round(amountIdr),
      dateKey,
      proofFileName,
      proofImageUrl,
      status: 'Menunggu Verifikasi',
      createdAt: new Date().toISOString(),
    };

    const existing = readSubmissions();
    writeJsonFile(SUBMISSIONS_FILE, [entry, ...existing]);
    res.status(201).json({ submission: entry });
  });

  // Authenticated client-scoped submission polling
  app.get('/api/submissions/mine', requireUserAuth, (req: AuthenticatedUserRequest, res: Response) => {
    const mine = readSubmissions().filter((item) => item.clientId === req.userId);
    res.json({ submissions: mine });
  });

  // Admin status & first-run passcode setup / login
  app.get('/api/admin/status', (req: Request, res: Response) => {
    const envPasscode = getEnvPasscode();
    const savedCreds = readAdminCreds();
    const configured = envPasscode.length > 0 || savedCreds !== null;

    const authHeader = req.headers.authorization ?? '';
    const authenticated = authHeader.startsWith('Bearer ')
      ? verifyAdminToken(authHeader.slice(7).trim())
      : false;

    res.json({
      configured,
      authenticated,
    });
  });

  app.post('/api/admin/setup', (req: Request, res: Response) => {
    const envPasscode = getEnvPasscode();
    const savedCreds = readAdminCreds();
    if (envPasscode.length > 0 || savedCreds !== null) {
      res.status(409).json({ error: 'Kata sandi admin sudah diatur.' });
      return;
    }

    const body = req.body as { passcode?: unknown } | undefined;
    const passcode = typeof body?.passcode === 'string' ? body.passcode.trim() : '';
    if (passcode.length < 4 || passcode.length > 64) {
      res.status(400).json({ error: 'Kata sandi minimal 4 karakter.' });
      return;
    }

    const saltHex = crypto.randomBytes(16).toString('hex');
    const hashHex = hashPasscode(passcode, saltHex).toString('hex');
    writeJsonFile(ADMIN_FILE, {
      saltHex,
      hashHex,
      createdAt: new Date().toISOString(),
    });

    const token = signAdminToken();
    res.status(201).json({ token });
  });

  app.post('/api/admin/login', (req: Request, res: Response) => {
    const body = req.body as { passcode?: unknown } | undefined;
    const passcode = typeof body?.passcode === 'string' ? body.passcode.trim() : '';
    if (!passcode) {
      res.status(400).json({ error: 'Masukkan kata sandi admin.' });
      return;
    }

    const envPasscode = getEnvPasscode();
    if (envPasscode.length > 0) {
      if (!verifyPasscodeConstantTime(passcode, envPasscode)) {
        res.status(401).json({ error: 'Kata sandi admin salah.' });
        return;
      }
      res.json({ token: signAdminToken() });
      return;
    }

    const savedCreds = readAdminCreds();
    if (!savedCreds) {
      res.status(400).json({ error: 'Kata sandi admin belum diatur.' });
      return;
    }

    const computed = hashPasscode(passcode, savedCreds.saltHex);
    const stored = Buffer.from(savedCreds.hashHex, 'hex');
    if (computed.length !== stored.length || !crypto.timingSafeEqual(computed, stored)) {
      res.status(401).json({ error: 'Kata sandi admin salah.' });
      return;
    }

    res.json({ token: signAdminToken() });
  });

  // Protected Admin verification queue routes
  app.get('/api/admin/submissions', requireAdminAuth, (_req: Request, res: Response) => {
    const all = readSubmissions();
    const store = readUsersStore();
    const accounts = readAccounts();
    res.json({
      submissions: all,
      totalUsers: Math.max(store.clientIds.length, accounts.length),
      totalUserBalanceIdr: computeTotalUserBalance(store),
    });
  });

  app.post(
    '/api/admin/submissions/:id/review',
    requireAdminAuth,
    (req: Request, res: Response) => {
      const id = typeof req.params.id === 'string' ? req.params.id.trim() : '';
      const body = req.body as { action?: unknown; note?: unknown } | undefined;
      const action = body?.action;
      const note = typeof body?.note === 'string' ? body.note.trim().slice(0, 200) : undefined;

      if (action !== 'APPROVE' && action !== 'REJECT') {
        res.status(400).json({ error: 'Aksi verifikasi tidak valid.' });
        return;
      }

      const submissions = readSubmissions();
      const idx = submissions.findIndex((item) => item.id === id);
      if (idx === -1) {
        res.status(404).json({ error: 'Pengajuan tidak ditemukan.' });
        return;
      }

      const target = submissions[idx];
      if (target.status !== 'Menunggu Verifikasi') {
        res.status(409).json({ error: 'Pengajuan ini sudah diverifikasi sebelumnya.' });
        return;
      }

      const nextStatus: SubmissionStatus = action === 'APPROVE' ? 'Disetujui' : 'Ditolak';
      const updated: VerificationSubmission = {
        ...target,
        status: nextStatus,
        reviewedAt: new Date().toISOString(),
        reviewNote: note,
      };
      submissions[idx] = updated;
      writeJsonFile(SUBMISSIONS_FILE, submissions);

      res.json({ submission: updated });
    }
  );

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (req: Request, res: Response) => {
      if (req.path.startsWith('/api/')) {
        res.status(404).json({ error: 'Endpoint tidak ditemukan.' });
        return;
      }
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
