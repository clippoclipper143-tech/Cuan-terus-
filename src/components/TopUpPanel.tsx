import React, { useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Download,
  ImagePlus,
  Trash2,
  ZoomIn,
  X,
} from 'lucide-react';
import { CuanState, DAILY_ACCESS_FEE_IDR, LedgerEntry, MIN_TOPUP_IDR } from '../types';
import { formatDateKeyId, formatDateTimeId, formatRupiah } from '../utils/format';

interface TopUpPanelProps {
  state: CuanState;
  todayDateKey: string;
  isTodayPaid: boolean;
  onSubmitTopUp: (
    purpose: 'DAILY_FEE' | 'TOPUP',
    senderName: string,
    amountIdr: number,
    proofFileName: string,
    proofImageUrl: string
  ) => Promise<LedgerEntry | null>;
  onBackToArena: () => void;
}

const TOPUP_PRESETS = [20000, 30000, 50000, 100000];
const QRIS_IMAGE_PATH =
  '/assets/aistudio/qr_ID1026545645826_01.12.26_1796113377_1796113377332_02eb3aef.jpeg';

function compressImageToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Gagal membaca file gambar.'));
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      if (!result) {
        reject(new Error('File gambar tidak valid.'));
        return;
      }
      const img = new Image();
      img.onerror = () => resolve(result);
      img.onload = () => {
        const maxDim = 640;
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
        const width = Math.max(1, Math.round(img.width * scale));
        const height = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(result);
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        try {
          resolve(canvas.toDataURL('image/jpeg', 0.72));
        } catch {
          resolve(result);
        }
      };
      img.src = result;
    };
    reader.readAsDataURL(file);
  });
}

export function TopUpPanel({
  state,
  todayDateKey,
  isTodayPaid,
  onSubmitTopUp,
  onBackToArena,
}: TopUpPanelProps) {
  const [purpose, setPurpose] = useState<'DAILY_FEE' | 'TOPUP'>(
    isTodayPaid ? 'TOPUP' : 'DAILY_FEE'
  );
  const [amountInput, setAmountInput] = useState<number>(DAILY_ACCESS_FEE_IDR);
  const [senderName, setSenderName] = useState('');
  const [proofFileName, setProofFileName] = useState('');
  const [proofImageUrl, setProofImageUrl] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [lastReceipt, setLastReceipt] = useState<LedgerEntry | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [qrisImgFailed, setQrisImgFailed] = useState(false);
  const [showZoomQris, setShowZoomQris] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const effectivePurpose: 'DAILY_FEE' | 'TOPUP' = isTodayPaid ? 'TOPUP' : purpose;

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    setErrorMsg(null);
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      setErrorMsg('Bukti transaksi pembayaran harus berupa file gambar (JPG, PNG, atau WebP).');
      return;
    }

    try {
      const dataUrl = await compressImageToDataUrl(file);
      setProofFileName(file.name);
      setProofImageUrl(dataUrl);
    } catch {
      setErrorMsg('Gagal memproses gambar bukti transaksi. Silakan coba gambar lain.');
    }
  };

  const handleRemoveProof = () => {
    setProofFileName('');
    setProofImageUrl('');
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    const trimmedName = senderName.trim();
    if (trimmedName.length < 2) {
      setErrorMsg('Masukkan nama lengkap pengirim (Atas Nama) minimal 2 karakter.');
      return;
    }

    const minRequired =
      effectivePurpose === 'DAILY_FEE' ? DAILY_ACCESS_FEE_IDR : MIN_TOPUP_IDR;
    if (amountInput < minRequired) {
      setErrorMsg(
        effectivePurpose === 'DAILY_FEE'
          ? `Pembayaran wajib harian minimal ${formatRupiah(DAILY_ACCESS_FEE_IDR)}.`
          : `Minimal top up QRIS adalah ${formatRupiah(MIN_TOPUP_IDR)}.`
      );
      return;
    }

    if (!proofImageUrl) {
      setErrorMsg('Unggah foto atau tangkapan layar bukti transaksi pembayaran terlebih dahulu.');
      return;
    }

    setSubmitting(true);
    try {
      const entry = await onSubmitTopUp(
        effectivePurpose,
        trimmedName,
        amountInput,
        proofFileName,
        proofImageUrl
      );
      if (entry) {
        setLastReceipt(entry);
        setSenderName('');
        handleRemoveProof();
      } else {
        setErrorMsg('Gagal mengirim bukti pembayaran. Silakan periksa kembali data Anda.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-col gap-4 border-b border-slate-200 pb-6 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-1.5">
          <p className="text-xs font-medium text-slate-500">
            Metode pembayaran QRIS · Wajib bayar harian {formatRupiah(DAILY_ACCESS_FEE_IDR)} / hari · Atas nama & bukti wajib diisi
          </p>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
            Pembayaran & Top Up QRIS
          </h1>
        </div>
        <button
          type="button"
          onClick={onBackToArena}
          className="min-h-[40px] self-start rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 whitespace-nowrap transition-colors hover:bg-slate-50 sm:self-auto"
        >
          Kembali ke Arena Klik
        </button>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 items-start">
        {/* Left: QRIS Code + Form Atas Nama & Bukti Transaksi */}
        <form
          onSubmit={handleSubmit}
          className="lg:col-span-7 space-y-6 rounded-2xl border border-slate-200 bg-white p-6 sm:p-8"
        >
          {/* Status Harian & Saldo Header */}
          <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-slate-100 pb-4">
            <div>
              <span className="text-xs font-medium text-slate-500">
                Status Hari Ini ({formatDateKeyId(todayDateKey)})
              </span>
              <p
                className={`mt-0.5 text-sm font-bold ${
                  isTodayPaid ? 'text-emerald-700' : 'text-amber-700'
                }`}
              >
                {isTodayPaid
                  ? 'Akses Harian Lunas (Aktif)'
                  : 'Belum Bayar Wajib Harian Rp 20.000'}
              </p>
            </div>
            <div className="text-right">
              <span className="text-xs font-medium text-slate-500">Saldo Saat Ini</span>
              <p className="font-mono text-xl font-bold tabular-nums text-emerald-700">
                {formatRupiah(state.balanceIdr)}
              </p>
            </div>
          </div>

          {/* Tujuan Pembayaran (jika belum bayar hari ini) */}
          {!isTodayPaid && (
            <div className="space-y-2.5">
              <label className="block text-sm font-semibold text-slate-900">
                Tujuan Pembayaran
              </label>
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                <button
                  type="button"
                  onClick={() => {
                    setPurpose('DAILY_FEE');
                    if (amountInput < DAILY_ACCESS_FEE_IDR) {
                      setAmountInput(DAILY_ACCESS_FEE_IDR);
                    }
                  }}
                  className={`rounded-xl border p-3.5 text-left transition-colors ${
                    effectivePurpose === 'DAILY_FEE'
                      ? 'border-emerald-600 bg-emerald-50 text-emerald-950'
                      : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <p className="text-xs font-bold">Bayar Wajib Harian (1 Hari)</p>
                  <p className="mt-0.5 text-[11px] text-slate-600">
                    Aktifkan 5 klik hari ini ({formatRupiah(DAILY_ACCESS_FEE_IDR)}). Kelebihan nominal masuk saldo.
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => setPurpose('TOPUP')}
                  className={`rounded-xl border p-3.5 text-left transition-colors ${
                    effectivePurpose === 'TOPUP'
                      ? 'border-emerald-600 bg-emerald-50 text-emerald-950'
                      : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <p className="text-xs font-bold">Top Up Saldo Biasa</p>
                  <p className="mt-0.5 text-[11px] text-slate-600">
                    Seluruh nominal ditambahkan ke saldo akun Anda.
                  </p>
                </button>
              </div>
            </div>
          )}

          {/* Nominal Pembayaran / Top Up */}
          <div className="space-y-2.5">
            <label htmlFor="topup-amount" className="block text-sm font-semibold text-slate-900">
              {effectivePurpose === 'DAILY_FEE'
                ? 'Nominal Pembayaran Wajib Harian'
                : 'Nominal Top Up QRIS'}
            </label>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {TOPUP_PRESETS.map((amt) => {
                const isSelected = amountInput === amt;
                return (
                  <button
                    key={amt}
                    type="button"
                    onClick={() => setAmountInput(amt)}
                    className={`min-h-[40px] rounded-lg border px-3 py-2 font-mono text-xs font-semibold tabular-nums whitespace-nowrap transition-colors ${
                      isSelected
                        ? 'border-emerald-600 bg-emerald-50 text-emerald-800'
                        : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    {formatRupiah(amt)}
                  </button>
                );
              })}
            </div>
            <input
              id="topup-amount"
              type="number"
              min={effectivePurpose === 'DAILY_FEE' ? DAILY_ACCESS_FEE_IDR : MIN_TOPUP_IDR}
              step={1000}
              value={amountInput}
              onChange={(e) => setAmountInput(Math.max(0, Number(e.target.value)))}
              className="w-full rounded-lg border border-slate-300 bg-white px-4 py-2.5 font-mono text-sm tabular-nums text-slate-900 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/15"
            />
          </div>

          {/* QRIS Display Box */}
          <div className="flex flex-col items-center gap-5 rounded-xl border border-slate-200 bg-slate-50/70 p-5 sm:flex-row sm:items-center">
            <div className="shrink-0 overflow-hidden rounded-xl border border-slate-200 bg-white p-2">
              {!qrisImgFailed ? (
                <button
                  type="button"
                  onClick={() => setShowZoomQris(true)}
                  aria-label="Perbesar gambar QRIS"
                  className="group relative block overflow-hidden rounded-lg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600"
                >
                  <img
                    src={QRIS_IMAGE_PATH}
                    alt="QRIS Pembayaran Toko NMID ID1026545645826"
                    referrerPolicy="no-referrer"
                    onError={() => setQrisImgFailed(true)}
                    className="h-56 w-auto max-w-[220px] object-contain"
                  />
                </button>
              ) : (
                <div className="flex h-48 w-40 flex-col items-center justify-center rounded-lg bg-slate-100 p-4 text-center text-xs text-slate-600">
                  <span className="font-semibold text-slate-800">QRIS Toko</span>
                  <span className="mt-1 font-mono text-[11px]">ID1026545645826</span>
                </div>
              )}
            </div>

            <div className="flex-1 space-y-2 text-center sm:text-left">
              <p className="font-display text-sm font-bold text-slate-900">
                QRIS Toko · Cuan Terus
              </p>
              <p className="font-mono text-xs text-slate-500">
                NMID: ID1026545645826
              </p>
              <p className="font-mono text-base font-bold tabular-nums text-emerald-700">
                Tagihan: {formatRupiah(amountInput)}
              </p>
              <p className="text-xs leading-relaxed text-slate-600">
                Pindai kode QRIS dengan aplikasi bank atau e-wallet, lalu isi nama pengirim dan unggah bukti pembayaran di bawah ini.
              </p>

              <div className="flex flex-wrap items-center justify-center gap-2 pt-1 sm:justify-start">
                <button
                  type="button"
                  onClick={() => setShowZoomQris(true)}
                  className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  <ZoomIn className="h-3.5 w-3.5" />
                  <span>Perbesar QRIS</span>
                </button>
                <a
                  href={QRIS_IMAGE_PATH}
                  download="QRIS-Cuan-Terus.jpeg"
                  className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>Simpan QRIS</span>
                </a>
              </div>
            </div>
          </div>

          {/* Atas Nama Pengirim */}
          <div className="space-y-2">
            <label htmlFor="topup-sender-name" className="block text-sm font-semibold text-slate-900">
              Atas Nama Pengirim
            </label>
            <input
              id="topup-sender-name"
              type="text"
              value={senderName}
              onChange={(e) => setSenderName(e.target.value)}
              placeholder="Contoh: Budi Santoso"
              className="w-full rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/15"
            />
            <p className="text-xs text-slate-500">
              Sesuaikan dengan nama akun bank atau e-wallet yang melakukan pembayaran QRIS.
            </p>
          </div>

          {/* Upload Bukti Transaksi Pembayaran */}
          <div className="space-y-2">
            <label htmlFor="topup-proof-file" className="block text-sm font-semibold text-slate-900">
              Bukti Transaksi Pembayaran
            </label>

            <input
              ref={fileInputRef}
              id="topup-proof-file"
              type="file"
              accept="image/*"
              onChange={handleFileChange}
              className="sr-only"
            />

            {!proofImageUrl ? (
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="flex w-full flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-slate-300 bg-slate-50/70 px-4 py-6 text-center transition-colors hover:border-emerald-500 hover:bg-emerald-50/40"
              >
                <ImagePlus className="h-6 w-6 text-emerald-600" />
                <span className="text-xs font-semibold text-slate-800">
                  Pilih Foto / Screenshot Bukti Pembayaran
                </span>
                <span className="text-[11px] text-slate-500">
                  Format JPG, PNG, atau WebP
                </span>
              </button>
            ) : (
              <div className="flex items-center justify-between gap-4 rounded-xl border border-slate-200 bg-slate-50 p-3">
                <div className="flex items-center gap-3 min-w-0">
                  <img
                    src={proofImageUrl}
                    alt="Pratinjau bukti transaksi pembayaran"
                    className="h-14 w-14 shrink-0 rounded-lg border border-slate-200 object-cover"
                  />
                  <div className="min-w-0">
                    <p className="truncate text-xs font-semibold text-slate-900">
                      {proofFileName || 'Bukti pembayaran terlampir'}
                    </p>
                    <p className="text-[11px] text-emerald-700 font-medium">
                      Bukti transaksi siap dikirim
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                  >
                    Ganti
                  </button>
                  <button
                    type="button"
                    onClick={handleRemoveProof}
                    aria-label="Hapus bukti transaksi"
                    className="rounded-lg border border-red-200 bg-white p-1.5 text-red-600 hover:bg-red-50"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            )}
          </div>

          {errorMsg && (
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-lg border border-red-200 bg-red-50 px-3.5 py-3 text-xs font-medium text-red-800"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
              <span>{errorMsg}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full min-h-[44px] rounded-lg bg-emerald-600 px-5 py-3 text-sm font-bold text-white whitespace-nowrap transition-colors hover:bg-emerald-700 disabled:opacity-60"
          >
            {submitting
              ? 'Mengirim untuk Verifikasi...'
              : effectivePurpose === 'DAILY_FEE'
                ? `Kirim Bukti Bayar Harian ${formatRupiah(amountInput)}`
                : `Kirim Bukti Top Up ${formatRupiah(amountInput)}`}
          </button>
        </form>

        {/* Right: Receipt / Guide */}
        <aside className="lg:col-span-5 space-y-5">
          {lastReceipt ? (
            <div className="rounded-2xl border border-amber-200 bg-white p-6">
              <div className="flex items-center gap-2.5 text-amber-700">
                <CheckCircle2 className="h-5 w-5" />
                <h2 className="font-display text-base font-bold text-slate-900">
                  Bukti Pembayaran Terkirim
                </h2>
              </div>
              <p className="mt-1.5 text-xs text-slate-600">
                Pengajuan Anda sedang menunggu verifikasi admin. Akses atau saldo otomatis aktif setelah disetujui.
              </p>

              <dl className="mt-5 divide-y divide-slate-100 text-xs">
                <div className="flex justify-between py-2.5">
                  <dt className="text-slate-500">Kode Transaksi</dt>
                  <dd className="font-mono font-semibold text-slate-900">
                    {lastReceipt.referenceCode}
                  </dd>
                </div>
                <div className="flex justify-between py-2.5">
                  <dt className="text-slate-500">Jenis Pembayaran</dt>
                  <dd className="font-semibold text-slate-900">{lastReceipt.title}</dd>
                </div>
                <div className="flex justify-between py-2.5">
                  <dt className="text-slate-500">Metode Pembayaran</dt>
                  <dd className="font-semibold text-slate-900">QRIS</dd>
                </div>
                <div className="flex justify-between py-2.5">
                  <dt className="text-slate-500">Atas Nama</dt>
                  <dd className="font-semibold text-slate-900">
                    {lastReceipt.senderName}
                  </dd>
                </div>
                <div className="flex justify-between py-2.5">
                  <dt className="text-slate-500">Nominal</dt>
                  <dd className="font-mono font-bold tabular-nums text-emerald-700">
                    {formatRupiah(lastReceipt.amountIdr)}
                  </dd>
                </div>
                <div className="flex justify-between py-2.5">
                  <dt className="text-slate-500">Waktu</dt>
                  <dd className="font-mono tabular-nums text-slate-700">
                    {formatDateTimeId(lastReceipt.createdAt)}
                  </dd>
                </div>
                <div className="flex justify-between py-2.5">
                  <dt className="text-slate-500">Status</dt>
                  <dd className="font-semibold text-amber-700">{lastReceipt.status}</dd>
                </div>
              </dl>

              {lastReceipt.proofImageUrl && (
                <div className="mt-4 space-y-2 border-t border-slate-100 pt-4">
                  <p className="text-xs font-semibold text-slate-700">
                    Lampiran Bukti Pembayaran
                  </p>
                  <img
                    src={lastReceipt.proofImageUrl}
                    alt={`Bukti pembayaran atas nama ${lastReceipt.senderName}`}
                    className="max-h-56 w-full rounded-xl border border-slate-200 object-contain bg-slate-50"
                  />
                </div>
              )}

              <button
                type="button"
                onClick={onBackToArena}
                className="mt-5 w-full min-h-[40px] rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
              >
                Lanjut ke Arena Klik
              </button>
            </div>
          ) : (
            <div className="rounded-2xl border border-slate-200 bg-white p-6">
              <h2 className="font-display text-base font-bold text-slate-900">
                Aturan Pembayaran Harian & QRIS
              </h2>
              <ol className="mt-3 space-y-2.5 text-xs leading-relaxed text-slate-600">
                <li>
                  1. Setiap hari wajib membayar biaya akses harian {formatRupiah(DAILY_ACCESS_FEE_IDR)} (berlaku 1 hari penuh hingga pukul 23:59).
                </li>
                <li>
                  2. Pindai kode QRIS Toko (NMID: ID1026545645826) melalui aplikasi bank atau e-wallet Anda.
                </li>
                <li>
                  3. Isi kolom Atas Nama Pengirim sesuai nama akun pembayaran Anda dan unggah bukti transaksi pembayaran.
                </li>
                <li>
                  4. Setelah terkonfirmasi, akses 5 kali klik hari ini langsung aktif.
                </li>
              </ol>
            </div>
          )}
        </aside>
      </div>

      {/* Modal Perbesar QRIS */}
      {showZoomQris && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Perbesar Gambar QRIS"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4"
        >
          <div className="w-full max-w-sm rounded-2xl border border-slate-200 bg-white p-5">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h2 className="font-display text-sm font-bold text-slate-900">
                  QRIS Pembayaran
                </h2>
                <p className="font-mono text-xs text-slate-500">
                  NMID: ID1026545645826
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowZoomQris(false)}
                aria-label="Tutup tampilan QRIS"
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 flex justify-center rounded-xl border border-slate-100 bg-slate-50 p-2">
              <img
                src={QRIS_IMAGE_PATH}
                alt="QRIS Pembayaran Toko NMID ID1026545645826"
                referrerPolicy="no-referrer"
                className="max-h-[65vh] w-auto rounded-lg object-contain"
              />
            </div>

            <div className="mt-4 flex gap-2">
              <a
                href={QRIS_IMAGE_PATH}
                download="QRIS-Cuan-Terus.jpeg"
                className="inline-flex flex-1 min-h-[40px] items-center justify-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
              >
                <Download className="h-3.5 w-3.5" />
                <span>Simpan QRIS</span>
              </a>
              <button
                type="button"
                onClick={() => setShowZoomQris(false)}
                className="min-h-[40px] rounded-lg border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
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
