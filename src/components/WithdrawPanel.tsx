import React, { useMemo, useState } from 'react';
import { CheckCircle2, AlertCircle } from 'lucide-react';
import {
  CuanState,
  LedgerEntry,
  REWARD_PER_CYCLE_IDR,
  UserProfile,
  WITHDRAW_METHODS,
} from '../types';
import { formatDateTimeId, formatRupiah } from '../utils/format';

interface WithdrawPanelProps {
  state: CuanState;
  user: UserProfile;
  onWithdraw: (
    methodLabel: string,
    destination: string,
    recipientName: string,
    amountIdr: number
  ) => Promise<LedgerEntry | null>;
  onBackToArena: () => void;
}

const PRESET_AMOUNTS = [30000, 60000, 150000, 300000];

export function WithdrawPanel({ state, user, onWithdraw, onBackToArena }: WithdrawPanelProps) {
  const availableMethods = useMemo(() => {
    const userBankLower = user.bankName.trim().toLowerCase();
    const matched = WITHDRAW_METHODS.find(
      (m) =>
        m.label.toLowerCase() === userBankLower ||
        m.id.toLowerCase() === userBankLower ||
        m.label.toLowerCase().includes(userBankLower)
    );
    if (matched) return [...WITHDRAW_METHODS];
    return [
      {
        id: 'registered-bank',
        label: user.bankName.trim(),
        placeholder: 'Nomor rekening terdaftar',
        hint: `Rekening ${user.bankName.trim()} terdaftar saat pendaftaran`,
      },
      ...WITHDRAW_METHODS,
    ];
  }, [user.bankName]);

  const initialMethodId = useMemo(() => {
    const userBankLower = user.bankName.trim().toLowerCase();
    const matched = availableMethods.find(
      (m) =>
        m.label.toLowerCase() === userBankLower ||
        m.id.toLowerCase() === userBankLower ||
        m.label.toLowerCase().includes(userBankLower)
    );
    return matched ? matched.id : availableMethods[0].id;
  }, [availableMethods, user.bankName]);

  const [selectedMethodId, setSelectedMethodId] = useState<string>(initialMethodId);
  const [destination, setDestination] = useState(user.accountNumber);
  const [recipientName, setRecipientName] = useState(user.accountHolderName);
  const [amountInput, setAmountInput] = useState<number>(REWARD_PER_CYCLE_IDR);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [lastReceipt, setLastReceipt] = useState<LedgerEntry | null>(null);

  const selectedMethod =
    availableMethods.find((m) => m.id === selectedMethodId) ?? availableMethods[0];

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    const trimmedDest = destination.trim();
    const trimmedName = recipientName.trim();
    if (trimmedDest.length < 8) {
      setErrorMsg('Masukkan nomor e-wallet atau rekening tujuan minimal 8 digit.');
      return;
    }

    if (!/^[0-9+\-\s]+$/.test(trimmedDest)) {
      setErrorMsg('Nomor tujuan hanya boleh berisi angka.');
      return;
    }

    if (trimmedName.length < 2) {
      setErrorMsg('Masukkan nama lengkap pemilik akun tujuan (Atas Nama).');
      return;
    }

    if (amountInput < REWARD_PER_CYCLE_IDR) {
      setErrorMsg(`Minimal penarikan adalah ${formatRupiah(REWARD_PER_CYCLE_IDR)}.`);
      return;
    }

    if (amountInput > state.balanceIdr) {
      setErrorMsg('Saldo Anda belum mencukupi untuk nominal penarikan tersebut.');
      return;
    }

    setSubmitting(true);
    try {
      const entry = await onWithdraw(selectedMethod.label, trimmedDest, trimmedName, amountInput);
      if (entry) {
        setLastReceipt(entry);
        setDestination('');
        setRecipientName('');
      } else {
        setErrorMsg('Gagal mengajukan penarikan. Silakan coba kembali.');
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
            Minimal penarikan Rp 30.000 · Pencatatan simulasi instan
          </p>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
            Tarik Saldo Cuan Terus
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
        {/* Form Penarikan */}
        <form
          onSubmit={handleSubmit}
          className="lg:col-span-7 space-y-6 rounded-2xl border border-slate-200 bg-white p-6 sm:p-8"
        >
          <div className="flex items-baseline justify-between border-b border-slate-100 pb-4">
            <span className="text-sm font-medium text-slate-600">Saldo Tersedia</span>
            <span className="font-mono text-2xl font-bold tabular-nums text-emerald-700">
              {formatRupiah(state.balanceIdr)}
            </span>
          </div>

          {/* Method Selection */}
          <div className="space-y-2.5">
            <label className="block text-sm font-semibold text-slate-900">
              Pilih Metode Tujuan
            </label>
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
              {availableMethods.map((method) => {
                const isSelected = method.id === selectedMethodId;
                return (
                  <button
                    key={method.id}
                    type="button"
                    onClick={() => setSelectedMethodId(method.id)}
                    className={`min-h-[44px] rounded-lg border px-3 py-2.5 text-left text-xs font-semibold whitespace-nowrap truncate transition-colors ${
                      isSelected
                        ? 'border-emerald-600 bg-emerald-50 text-emerald-800'
                        : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    {method.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Destination Account */}
          <div className="space-y-2">
            <label htmlFor="withdraw-dest" className="block text-sm font-semibold text-slate-900">
              Nomor {selectedMethod.label}
            </label>
            <input
              id="withdraw-dest"
              type="text"
              inputMode="numeric"
              value={destination}
              onChange={(e) => setDestination(e.target.value)}
              placeholder={selectedMethod.placeholder}
              className="w-full rounded-lg border border-slate-300 bg-white px-4 py-2.5 font-mono text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/15"
            />
            <p className="text-xs text-slate-500">{selectedMethod.hint}</p>
          </div>

          {/* Atas Nama Penerima */}
          <div className="space-y-2">
            <label htmlFor="withdraw-name" className="block text-sm font-semibold text-slate-900">
              Atas Nama Penerima
            </label>
            <input
              id="withdraw-name"
              type="text"
              value={recipientName}
              onChange={(e) => setRecipientName(e.target.value)}
              placeholder="Contoh: Budi Santoso"
              className="w-full rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/15"
            />
            <p className="text-xs text-slate-500">
              Nama lengkap sesuai akun {selectedMethod.label} penerima.
            </p>
          </div>

          {/* Nominal */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <label htmlFor="withdraw-amount" className="block text-sm font-semibold text-slate-900">
                Nominal Penarikan
              </label>
              {state.balanceIdr >= REWARD_PER_CYCLE_IDR && (
                <button
                  type="button"
                  onClick={() => setAmountInput(state.balanceIdr)}
                  className="text-xs font-semibold text-emerald-700 hover:text-emerald-800"
                >
                  Pakai Semua Saldo
                </button>
              )}
            </div>

            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {PRESET_AMOUNTS.map((amt) => {
                const isSelected = amountInput === amt;
                const affordable = state.balanceIdr >= amt;
                return (
                  <button
                    key={amt}
                    type="button"
                    onClick={() => setAmountInput(amt)}
                    className={`min-h-[40px] rounded-lg border px-3 py-2 font-mono text-xs font-semibold tabular-nums whitespace-nowrap transition-colors ${
                      isSelected
                        ? 'border-emerald-600 bg-emerald-50 text-emerald-800'
                        : affordable
                          ? 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                          : 'border-slate-200 bg-slate-50 text-slate-400'
                    }`}
                  >
                    {formatRupiah(amt)}
                  </button>
                );
              })}
            </div>

            <input
              id="withdraw-amount"
              type="number"
              min={REWARD_PER_CYCLE_IDR}
              step={1000}
              value={amountInput}
              onChange={(e) => setAmountInput(Math.max(0, Number(e.target.value)))}
              className="w-full rounded-lg border border-slate-300 bg-white px-4 py-2.5 font-mono text-sm tabular-nums text-slate-900 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/15"
            />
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
            disabled={submitting || state.balanceIdr < REWARD_PER_CYCLE_IDR}
            className={`w-full min-h-[44px] rounded-lg px-5 py-3 text-sm font-bold whitespace-nowrap transition-colors ${
              state.balanceIdr >= REWARD_PER_CYCLE_IDR && !submitting
                ? 'bg-emerald-600 text-white hover:bg-emerald-700'
                : 'cursor-not-allowed bg-slate-100 text-slate-400'
            }`}
          >
            {submitting
              ? 'Mengirim Pengajuan...'
              : state.balanceIdr >= REWARD_PER_CYCLE_IDR
                ? `Ajukan Penarikan ${formatRupiah(amountInput)}`
                : 'Saldo Belum Mencapai Rp 30.000'}
          </button>
        </form>

        {/* Right: Receipt / Guide */}
        <aside className="lg:col-span-5 space-y-5">
          {lastReceipt ? (
            <div className="rounded-2xl border border-amber-200 bg-white p-6">
              <div className="flex items-center gap-2.5 text-amber-700">
                <CheckCircle2 className="h-5 w-5" />
                <h2 className="font-display text-base font-bold text-slate-900">
                  Pengajuan Penarikan Terkirim
                </h2>
              </div>
              <p className="mt-1.5 text-xs text-slate-600">
                Penarikan Anda sedang menunggu verifikasi admin sesuai nama dan tujuan rekening.
              </p>
              <dl className="mt-5 divide-y divide-slate-100 text-xs">
                <div className="flex justify-between py-2.5">
                  <dt className="text-slate-500">Kode Referensi</dt>
                  <dd className="font-mono font-semibold text-slate-900">{lastReceipt.referenceCode}</dd>
                </div>
                <div className="flex justify-between py-2.5">
                  <dt className="text-slate-500">Keterangan</dt>
                  <dd className="font-medium text-slate-900">{lastReceipt.title}</dd>
                </div>
                <div className="flex justify-between py-2.5">
                  <dt className="text-slate-500">Tujuan</dt>
                  <dd className="font-mono text-slate-900">{lastReceipt.detail}</dd>
                </div>
                {lastReceipt.recipientName && (
                  <div className="flex justify-between py-2.5">
                    <dt className="text-slate-500">Atas Nama</dt>
                    <dd className="font-semibold text-slate-900">{lastReceipt.recipientName}</dd>
                  </div>
                )}
                <div className="flex justify-between py-2.5">
                  <dt className="text-slate-500">Nominal</dt>
                  <dd className="font-mono font-bold tabular-nums text-emerald-700">
                    {formatRupiah(lastReceipt.amountIdr)}
                  </dd>
                </div>
                <div className="flex justify-between py-2.5">
                  <dt className="text-slate-500">Status</dt>
                  <dd className="font-semibold text-amber-700">{lastReceipt.status}</dd>
                </div>
                <div className="flex justify-between py-2.5">
                  <dt className="text-slate-500">Waktu</dt>
                  <dd className="font-mono tabular-nums text-slate-700">
                    {formatDateTimeId(lastReceipt.createdAt)}
                  </dd>
                </div>
              </dl>
            </div>
          ) : (
            <div className="rounded-2xl border border-slate-200 bg-white p-6">
              <h2 className="font-display text-base font-bold text-slate-900">
                Ketentuan Penarikan
              </h2>
              <ul className="mt-3 space-y-2.5 text-xs leading-relaxed text-slate-600">
                <li>1. Setiap 5 kali klik menghasilkan saldo Rp 30.000.</li>
                <li>2. Penarikan dapat dilakukan mulai dari nominal Rp 30.000.</li>
                <li>3. Semua riwayat klaim dan penarikan tersimpan otomatis di peramban Anda.</li>
                <li>4. Saldo dan bukti penarikan merupakan simulasi aplikasi klik berhadiah lokal.</li>
              </ul>
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}
