import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Check,
  Eye,
  EyeOff,
  Lock,
  LogOut,
  RefreshCw,
  Search,
  ShieldCheck,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { ServerSubmission } from '../types';
import { formatDateTimeId, formatNumber, formatRupiah } from '../utils/format';

interface AdminVerificationPanelProps {
  adminToken: string | null;
  onSetAdminToken: (token: string | null) => void;
  onSyncSubmissions?: () => void;
  onBackToArena?: () => void;
}

type AdminFilter = 'Menunggu Verifikasi' | 'Disetujui' | 'Ditolak' | 'ALL';

const FILTER_OPTIONS: { id: AdminFilter; label: string }[] = [
  { id: 'Menunggu Verifikasi', label: 'Menunggu' },
  { id: 'Disetujui', label: 'Disetujui' },
  { id: 'Ditolak', label: 'Ditolak' },
  { id: 'ALL', label: 'Semua' },
];

export function AdminVerificationPanel({
  adminToken,
  onSetAdminToken,
  onSyncSubmissions,
  onBackToArena,
}: AdminVerificationPanelProps) {
  const [configured, setConfigured] = useState<boolean | null>(null);
  const [passcode, setPasscode] = useState('');
  const [showPasscode, setShowPasscode] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [authLoading, setAuthLoading] = useState(false);

  const [submissions, setSubmissions] = useState<ServerSubmission[]>([]);
  const [totalUsers, setTotalUsers] = useState<number | null>(null);
  const [totalUserBalanceIdr, setTotalUserBalanceIdr] = useState<number | null>(null);
  const [loadingList, setLoadingList] = useState(false);
  const [listError, setListError] = useState<string | null>(null);
  const [filter, setFilter] = useState<AdminFilter>('Menunggu Verifikasi');
  const [query, setQuery] = useState('');
  const [reviewingId, setReviewingId] = useState<string | null>(null);
  const [previewProof, setPreviewProof] = useState<ServerSubmission | null>(null);

  const checkStatus = useCallback(async () => {
    try {
      const headers: Record<string, string> = {};
      if (adminToken) {
        headers.Authorization = `Bearer ${adminToken}`;
      }
      const res = await fetch('/api/admin/status', { headers });
      if (!res.ok) return;
      const data = (await res.json()) as { configured?: boolean; authenticated?: boolean };
      setConfigured(Boolean(data.configured));
      if (adminToken && !data.authenticated) {
        onSetAdminToken(null);
      }
    } catch {
      setConfigured(true);
    }
  }, [adminToken, onSetAdminToken]);

  useEffect(() => {
    checkStatus();
  }, [checkStatus]);

  const fetchSubmissions = useCallback(
    async (silent = false) => {
      if (!adminToken) return;
      if (!silent) setLoadingList(true);
      setListError(null);
      try {
        const res = await fetch('/api/admin/submissions', {
          headers: { Authorization: `Bearer ${adminToken}` },
        });
        if (res.status === 401) {
          onSetAdminToken(null);
          setAuthError('Sesi admin berakhir. Silakan masukkan kata sandi kembali.');
          return;
        }
        if (!res.ok) {
          if (!silent) setListError('Gagal memuat daftar verifikasi.');
          return;
        }
        const data = (await res.json()) as {
          submissions?: ServerSubmission[];
          totalUsers?: number;
          totalUserBalanceIdr?: number;
        };
        setSubmissions(Array.isArray(data.submissions) ? data.submissions : []);
        if (typeof data.totalUsers === 'number') {
          setTotalUsers(data.totalUsers);
        }
        if (typeof data.totalUserBalanceIdr === 'number') {
          setTotalUserBalanceIdr(data.totalUserBalanceIdr);
        }
      } catch {
        if (!silent) setListError('Tidak dapat terhubung ke server.');
      } finally {
        if (!silent) setLoadingList(false);
      }
    },
    [adminToken, onSetAdminToken]
  );

  useEffect(() => {
    if (!adminToken) return;
    fetchSubmissions();
    const interval = window.setInterval(() => {
      fetchSubmissions(true);
    }, 8000);
    return () => window.clearInterval(interval);
  }, [adminToken, fetchSubmissions]);

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);

    const trimmed = passcode.trim();
    if (trimmed.length < 4) {
      setAuthError('Masukkan kata sandi minimal 4 karakter.');
      return;
    }

    setAuthLoading(true);
    try {
      const endpoint = configured === false ? '/api/admin/setup' : '/api/admin/login';
      let res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ passcode: trimmed }),
      });
      let data = (await res.json()) as { token?: string; error?: string };

      // Jika sudah diatur di server saat pengguna masih di form setup, otomatis lanjut login
      if (endpoint === '/api/admin/setup' && res.status === 409) {
        setConfigured(true);
        res = await fetch('/api/admin/login', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ passcode: trimmed }),
        });
        data = (await res.json()) as { token?: string; error?: string };
      }

      if (!res.ok || !data.token) {
        setAuthError(data.error ?? 'Verifikasi kata sandi gagal.');
        return;
      }

      setPasscode('');
      setConfigured(true);
      onSetAdminToken(data.token);
    } catch {
      setAuthError('Gagal menghubungi server verifikasi.');
    } finally {
      setAuthLoading(false);
    }
  };

  const handleReview = async (id: string, action: 'APPROVE' | 'REJECT') => {
    if (!adminToken) return;
    setReviewingId(id);
    setListError(null);
    try {
      const res = await fetch(`/api/admin/submissions/${encodeURIComponent(id)}/review`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({ action }),
      });
      if (res.status === 401) {
        onSetAdminToken(null);
        return;
      }
      const data = (await res.json()) as { submission?: ServerSubmission; error?: string };
      if (!res.ok || !data.submission) {
        setListError(data.error ?? 'Gagal memproses verifikasi.');
        return;
      }
      setSubmissions((prev) =>
        prev.map((item) => (item.id === id ? data.submission! : item))
      );
      onSyncSubmissions?.();
    } catch {
      setListError('Gagal menghubungi server saat memproses verifikasi.');
    } finally {
      setReviewingId(null);
    }
  };

  const filteredSubmissions = useMemo(() => {
    const q = query.trim().toLowerCase();
    return submissions.filter((item) => {
      if (filter !== 'ALL' && item.status !== filter) return false;
      if (!q) return true;
      return (
        item.referenceCode.toLowerCase().includes(q) ||
        item.accountName.toLowerCase().includes(q) ||
        item.method.toLowerCase().includes(q) ||
        (item.destination ?? '').toLowerCase().includes(q)
      );
    });
  }, [submissions, filter, query]);

  const pendingCount = submissions.filter((s) => s.status === 'Menunggu Verifikasi').length;

  const getKindLabel = (item: ServerSubmission) => {
    if (item.kind === 'DAILY_FEE') return 'Bayar Wajib Harian QRIS';
    if (item.kind === 'TOPUP') return 'Top Up Saldo QRIS';
    return `Tarik Saldo · ${item.method}`;
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-col gap-4 border-b border-slate-200 pb-6 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-1.5">
          <p className="text-xs font-medium text-slate-500">
            Verifikasi Top Up QRIS (atas nama & bukti pembayaran) dan Tarik Saldo (atas nama)
          </p>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
            Panel Verifikasi Admin
          </h1>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {adminToken && (
            <button
              type="button"
              onClick={() => onSetAdminToken(null)}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span>Keluar Admin</span>
            </button>
          )}
          {onBackToArena && (
            <button
              type="button"
              onClick={onBackToArena}
              className="min-h-[40px] rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 whitespace-nowrap transition-colors hover:bg-slate-50"
            >
              Kembali ke Arena Klik
            </button>
          )}
        </div>
      </div>

      {!adminToken ? (
        <div className="mx-auto max-w-md rounded-2xl border border-slate-200 bg-white p-6 sm:p-8">
          <div className="flex items-center gap-2.5 text-slate-900">
            {configured === false ? (
              <ShieldCheck className="h-5 w-5 text-emerald-600" />
            ) : (
              <Lock className="h-5 w-5 text-slate-700" />
            )}
            <h2 className="font-display text-lg font-bold">
              {configured === false ? 'Atur Kata Sandi Admin' : 'Masuk Verifikasi Admin'}
            </h2>
          </div>

          <p className="mt-2 text-xs leading-relaxed text-slate-600">
            {configured === false
              ? 'Kata sandi admin belum diatur. Masukkan kata sandi admin baru Anda untuk mengaktifkan dan mengamankan panel verifikasi.'
              : 'Masukkan kata sandi admin untuk memverifikasi pengajuan Top Up QRIS dan Tarik Saldo pengguna.'}
          </p>

          <form onSubmit={handleAuthSubmit} className="mt-5 space-y-4">
            <div className="space-y-1.5">
              <label htmlFor="admin-passcode" className="block text-xs font-semibold text-slate-800">
                Kata Sandi Admin
              </label>
              <div className="relative">
                <input
                  id="admin-passcode"
                  type={showPasscode ? 'text' : 'password'}
                  autoComplete="current-password"
                  value={passcode}
                  onChange={(e) => setPasscode(e.target.value)}
                  placeholder="Masukkan kata sandi"
                  className="w-full rounded-lg border border-slate-300 bg-white py-2.5 pl-4 pr-11 font-mono text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/15"
                />
                <button
                  type="button"
                  onClick={() => setShowPasscode((prev) => !prev)}
                  aria-label={showPasscode ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi'}
                  className="absolute right-2 top-1/2 -translate-y-1/2 rounded-md p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-800"
                >
                  {showPasscode ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            {authError && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2.5 text-xs font-medium text-red-800"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
                <span>{authError}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={authLoading || configured === null}
              className="w-full min-h-[42px] rounded-lg bg-emerald-600 px-4 py-2.5 text-sm font-bold text-white transition-colors hover:bg-emerald-700 disabled:opacity-60"
            >
              {authLoading
                ? 'Memproses...'
                : configured === false
                  ? 'Simpan & Masuk Admin'
                  : 'Masuk Verifikasi Admin'}
            </button>
          </form>
        </div>
      ) : (
        <div className="space-y-6">
          {/* Total Pengguna & Total Saldo Pengguna */}
          <section
            aria-label="Ringkasan Pengguna Admin"
            className="grid grid-cols-2 gap-3 sm:gap-4"
          >
            <div className="rounded-xl border border-slate-200 bg-white px-4 py-3.5 sm:px-5 sm:py-4">
              <div className="flex items-center gap-1.5 text-xs font-medium text-slate-500">
                <Users className="h-3.5 w-3.5 text-slate-400" />
                <span>Total Pengguna</span>
              </div>
              <p className="mt-1 font-mono text-xl font-bold tabular-nums text-slate-900 sm:text-2xl">
                {totalUsers !== null ? formatNumber(totalUsers) : '—'}
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white px-4 py-3.5 sm:px-5 sm:py-4">
              <div className="flex items-center gap-1.5 text-xs font-medium text-slate-500">
                <Wallet className="h-3.5 w-3.5 text-emerald-600" />
                <span>Total Saldo Pengguna</span>
              </div>
              <p className="mt-1 font-mono text-xl font-bold tabular-nums text-emerald-700 sm:text-2xl">
                {totalUserBalanceIdr !== null ? formatRupiah(totalUserBalanceIdr) : '—'}
              </p>
            </div>
          </section>

          {/* Toolbar */}
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex flex-wrap items-center gap-1 rounded-lg bg-slate-100 p-1">
                {FILTER_OPTIONS.map((tab) => {
                  const isActive = filter === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setFilter(tab.id)}
                      className={`rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-colors ${
                        isActive
                          ? 'bg-white text-slate-900 shadow-xs font-semibold'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {tab.label}
                      {tab.id === 'Menunggu Verifikasi' && pendingCount > 0
                        ? ` (${pendingCount})`
                        : ''}
                    </button>
                  );
                })}
              </div>

              <button
                type="button"
                onClick={() => fetchSubmissions(false)}
                disabled={loadingList}
                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${loadingList ? 'animate-spin' : ''}`} />
                <span>Muat Ulang</span>
              </button>
            </div>

            <div className="relative w-full sm:w-72">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Cari kode atau atas nama..."
                className="w-full rounded-lg border border-slate-200 bg-white py-2 pl-9 pr-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none"
              />
            </div>
          </div>

          {listError && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3.5 py-3 text-xs font-medium text-red-800"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
              <span>{listError}</span>
            </div>
          )}

          {filteredSubmissions.length === 0 ? (
            <div className="rounded-2xl border border-slate-200 bg-white px-6 py-12 text-center">
              <p className="font-display text-base font-bold text-slate-900">
                Tidak ada pengajuan verifikasi
              </p>
              <p className="mt-1.5 text-xs text-slate-600">
                Pengajuan Top Up QRIS maupun Tarik Saldo dari pengguna akan muncul di sini untuk diverifikasi.
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {filteredSubmissions.map((item) => {
                const isPending = item.status === 'Menunggu Verifikasi';
                const isProcessing = reviewingId === item.id;
                return (
                  <div
                    key={item.id}
                    className="flex flex-col gap-4 rounded-2xl border border-slate-200 bg-white p-5 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="flex items-start gap-4 min-w-0">
                      {item.proofImageUrl && (
                        <button
                          type="button"
                          onClick={() => setPreviewProof(item)}
                          aria-label={`Lihat bukti transaksi ${item.referenceCode}`}
                          className="shrink-0 overflow-hidden rounded-xl border border-slate-200 bg-slate-50"
                        >
                          <img
                            src={item.proofImageUrl}
                            alt={`Bukti ${item.accountName}`}
                            className="h-20 w-20 object-cover"
                          />
                        </button>
                      )}

                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                          <span className="font-mono font-semibold text-slate-700">
                            {item.referenceCode}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>{formatDateTimeId(item.createdAt)}</span>
                          <span aria-hidden="true">·</span>
                          <span
                            className={`font-semibold ${
                              item.status === 'Disetujui'
                                ? 'text-emerald-700'
                                : item.status === 'Ditolak'
                                  ? 'text-red-700'
                                  : 'text-amber-700'
                            }`}
                          >
                            {item.status}
                          </span>
                        </div>

                        <h3 className="font-display text-sm font-bold text-slate-900">
                          {getKindLabel(item)}
                        </h3>

                        <p className="text-xs text-slate-700">
                          Atas Nama: <strong className="font-semibold">{item.accountName}</strong>
                          {item.destination ? (
                            <>
                              {' '}
                              · Tujuan:{' '}
                              <span className="font-mono font-semibold">{item.destination}</span>
                            </>
                          ) : null}
                        </p>

                        <p className="font-mono text-base font-bold tabular-nums text-emerald-700">
                          {formatRupiah(item.amountIdr)}
                        </p>

                        {item.proofImageUrl && (
                          <button
                            type="button"
                            onClick={() => setPreviewProof(item)}
                            className="text-xs font-semibold text-emerald-700 underline underline-offset-2 hover:text-emerald-900"
                          >
                            Perbesar Bukti Transaksi Pembayaran
                          </button>
                        )}
                      </div>
                    </div>

                    {isPending && (
                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <button
                          type="button"
                          disabled={isProcessing}
                          onClick={() => handleReview(item.id, 'REJECT')}
                          className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-red-200 bg-white px-4 py-2 text-xs font-semibold text-red-700 hover:bg-red-50 disabled:opacity-50"
                        >
                          <X className="h-3.5 w-3.5" />
                          <span>Tolak</span>
                        </button>
                        <button
                          type="button"
                          disabled={isProcessing}
                          onClick={() => handleReview(item.id, 'APPROVE')}
                          className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                        >
                          <Check className="h-3.5 w-3.5" />
                          <span>Setujui</span>
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Modal Pratinjau Bukti Pembayaran */}
      {previewProof && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Detail Bukti Transaksi Pembayaran"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4"
        >
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6">
            <div className="flex items-start justify-between gap-4 border-b border-slate-100 pb-3">
              <div>
                <h2 className="font-display text-base font-bold text-slate-900">
                  Bukti Transaksi Pembayaran
                </h2>
                <p className="mt-0.5 font-mono text-xs text-slate-500">
                  {previewProof.referenceCode} · Atas nama {previewProof.accountName}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPreviewProof(null)}
                aria-label="Tutup pratinjau bukti"
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {previewProof.proofImageUrl && (
              <div className="mt-4">
                <img
                  src={previewProof.proofImageUrl}
                  alt={`Bukti pembayaran ${previewProof.accountName}`}
                  className="max-h-[65vh] w-full rounded-xl border border-slate-200 bg-slate-50 object-contain"
                />
              </div>
            )}

            <div className="mt-4 flex justify-end gap-2">
              {previewProof.status === 'Menunggu Verifikasi' && (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      const id = previewProof.id;
                      setPreviewProof(null);
                      handleReview(id, 'REJECT');
                    }}
                    className="min-h-[40px] rounded-lg border border-red-200 px-4 py-2 text-xs font-semibold text-red-700 hover:bg-red-50"
                  >
                    Tolak
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const id = previewProof.id;
                      setPreviewProof(null);
                      handleReview(id, 'APPROVE');
                    }}
                    className="min-h-[40px] rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
                  >
                    Setujui
                  </button>
                </>
              )}
              <button
                type="button"
                onClick={() => setPreviewProof(null)}
                className="min-h-[40px] rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800"
              >
                Tutup
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
