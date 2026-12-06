import React, { useRef, useState } from 'react';
import {
  Check,
  ArrowRight,
  MousePointerClick,
  Lock,
  CheckCircle2,
} from 'lucide-react';
import {
  CuanState,
  DAILY_ACCESS_FEE_IDR,
  DAILY_CLICK_LIMIT,
  FloatingClickIndicator,
  REWARD_PER_CYCLE_IDR,
  TARGET_CLICKS_PER_CYCLE,
  VALUE_PER_CLICK_IDR,
} from '../types';
import { formatDateKeyId, formatNumber, formatRupiah } from '../utils/format';

interface ClickerArenaProps {
  state: CuanState;
  todayDateKey: string;
  isTodayPaid: boolean;
  todayClicks: number;
  cps: number;
  floatingIndicators: FloatingClickIndicator[];
  recentBanner: string | null;
  onManualClick: (clientX?: number, clientY?: number) => void;
  onClaimCycleReward: () => void;
  onPayDailyFromBalance: () => void;
  onNavigateTopUp: () => void;
  onNavigateWithdraw: () => void;
}

export function ClickerArena({
  state,
  todayDateKey,
  isTodayPaid,
  todayClicks,
  cps,
  floatingIndicators,
  recentBanner,
  onManualClick,
  onClaimCycleReward,
  onPayDailyFromBalance,
  onNavigateTopUp,
  onNavigateWithdraw,
}: ClickerArenaProps) {
  const [isPressed, setIsPressed] = useState(false);
  const [imgFailed, setImgFailed] = useState(false);
  const buttonContainerRef = useRef<HTMLDivElement>(null);

  const clampedTodayClicks = Math.min(todayClicks, DAILY_CLICK_LIMIT);
  const progressPercent = (clampedTodayClicks / DAILY_CLICK_LIMIT) * 100;
  const remainingTodayClicks = Math.max(0, DAILY_CLICK_LIMIT - todayClicks);
  const isDailyLimitReached = todayClicks >= DAILY_CLICK_LIMIT;
  const readyCycles = Math.floor(state.currentCycleClicks / TARGET_CLICKS_PER_CYCLE);
  const estimatedTodayValue = Math.min(
    REWARD_PER_CYCLE_IDR,
    Math.floor(clampedTodayClicks * VALUE_PER_CLICK_IDR)
  );
  const canPayFromBalance = state.balanceIdr >= DAILY_ACCESS_FEE_IDR;
  const canClickNow = isTodayPaid && !isDailyLimitReached;
  const hasPendingDailyPayment = state.history.some(
    (item) => item.type === 'DAILY_FEE' && item.status === 'Menunggu Verifikasi'
  );

  const handlePointerDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (!canClickNow) {
      onManualClick();
      return;
    }
    setIsPressed(true);
    const rect = buttonContainerRef.current?.getBoundingClientRect();
    if (rect) {
      onManualClick(e.clientX - rect.left, e.clientY - rect.top);
    } else {
      onManualClick();
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>) => {
    if (e.key === ' ' || e.key === 'Enter') {
      if (e.repeat) return;
      e.preventDefault();
      if (!canClickNow) {
        onManualClick();
        return;
      }
      setIsPressed(true);
      const rect = buttonContainerRef.current?.getBoundingClientRect();
      if (rect) {
        onManualClick(rect.width / 2, rect.height / 2 - 20);
      } else {
        onManualClick();
      }
    }
  };

  return (
    <div className="space-y-8">
      {/* Hero Summary */}
      <div className="border-b border-slate-200 pb-6">
        <div className="space-y-2">
          <p className="text-xs font-medium text-slate-500">
            Maksimal 5 klik per hari · Bayaran Rp 30.000 · Wajib bayar Rp 20.000 setiap hari
          </p>
          <h1 className="max-w-2xl text-balance font-display text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">
            5 Klik Sehari, Raih Rp 30.000
          </h1>
        </div>
      </div>

      {/* Daily Access Obligation Gate Banner */}
      {!isTodayPaid ? (
        <section
          aria-label="Pembayaran Wajib Harian"
          className="flex flex-col gap-4 rounded-2xl border border-amber-300 bg-amber-50 p-5 sm:flex-row sm:items-center sm:justify-between"
        >
          <div className="flex items-start gap-3">
            <Lock className="mt-0.5 h-5 w-5 shrink-0 text-amber-700" />
            <div className="space-y-1">
              <p className="text-sm font-bold text-amber-950">
                Wajib Bayar Harian Rp 20.000 · {formatDateKeyId(todayDateKey)}
              </p>
              <p className="text-xs leading-relaxed text-amber-900">
                Untuk membuka kuota 5 kali klik hari ini (berlaku 1 hari, diperbarui setiap hari), selesaikan pembayaran wajib Rp 20.000 melalui QRIS atau potong dari saldo Anda.
              </p>
              {hasPendingDailyPayment && (
                <p className="text-xs font-semibold text-amber-800">
                  Pengajuan pembayaran wajib harian Anda sedang menunggu verifikasi admin.
                </p>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {canPayFromBalance && (
              <button
                type="button"
                onClick={onPayDailyFromBalance}
                className="min-h-[42px] rounded-lg border border-amber-700 bg-white px-4 py-2 text-xs font-bold text-amber-900 whitespace-nowrap transition-colors hover:bg-amber-100"
              >
                Bayar dari Saldo ({formatRupiah(DAILY_ACCESS_FEE_IDR)})
              </button>
            )}
            <button
              type="button"
              onClick={onNavigateTopUp}
              className="min-h-[42px] rounded-lg bg-amber-600 px-4 py-2 text-xs font-bold text-white whitespace-nowrap transition-colors hover:bg-amber-700"
            >
              Bayar Rp 20.000 via QRIS
            </button>
          </div>
        </section>
      ) : (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50/70 px-4 py-3 text-xs text-emerald-900">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
            <span className="font-semibold">
              Akses Harian Aktif ({formatDateKeyId(todayDateKey)})
            </span>
            <span className="text-emerald-700">
              · Lunas Rp 20.000 · Kuota tersisa {formatNumber(remainingTodayClicks)} dari {DAILY_CLICK_LIMIT} klik hari ini
            </span>
          </div>
        </div>
      )}

      {/* Transient Reward Banner */}
      {recentBanner && (
        <div
          role="status"
          className="flex items-center justify-between gap-4 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-900"
        >
          <span>{recentBanner}</span>
          <button
            type="button"
            onClick={onNavigateWithdraw}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 hover:text-emerald-900 whitespace-nowrap shrink-0"
          >
            <span>Tarik Saldo</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Main 2-Column Workspace */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 items-stretch">
        {/* Left 7 Cols: Dominant Tactile Clicker Arena */}
        <section
          aria-label="Tombol Klik Utama"
          className="lg:col-span-7 flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-6 sm:p-8"
        >
          {/* Progress Header */}
          <div className="space-y-4">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <div>
                <p className="text-xs font-medium text-slate-500">Kuota Klik Hari Ini</p>
                <div className="mt-1 flex items-baseline gap-2">
                  <span className="font-mono text-3xl font-bold tabular-nums text-slate-900 sm:text-4xl">
                    {formatNumber(clampedTodayClicks)}
                  </span>
                  <span className="font-mono text-base font-medium tabular-nums text-slate-400">
                    / {formatNumber(DAILY_CLICK_LIMIT)} klik
                  </span>
                </div>
              </div>
              <div className="text-right">
                <p className="text-xs font-medium text-slate-500">Nilai Klik Hari Ini</p>
                <p className="mt-1 font-mono text-xl font-bold tabular-nums text-emerald-700">
                  {formatRupiah(estimatedTodayValue)}
                </p>
              </div>
            </div>

            {/* Linear Progress Bar */}
            <div className="space-y-2">
              <div
                role="progressbar"
                aria-valuenow={clampedTodayClicks}
                aria-valuemin={0}
                aria-valuemax={DAILY_CLICK_LIMIT}
                className="h-3.5 w-full overflow-hidden rounded-full bg-slate-100"
              >
                <div
                  className="h-full rounded-full bg-emerald-600 transition-transform duration-150 ease-out origin-left"
                  style={{ width: `${progressPercent}%` }}
                />
              </div>
              <div className="flex items-center justify-between text-xs text-slate-500">
                <span className="font-mono tabular-nums">
                  {progressPercent.toFixed(0)}% tercapai
                </span>
                <span className="font-mono tabular-nums">
                  {remainingTodayClicks === 0
                    ? 'Kuota 5 klik hari ini selesai!'
                    : `Sisa ${formatNumber(remainingTodayClicks)} klik hari ini`}
                </span>
              </div>
            </div>
          </div>

          {/* Center Tactile Click Pad */}
          <div
            ref={buttonContainerRef}
            className="relative my-8 flex flex-col items-center justify-center py-4 select-none"
          >
            {/* Floating indicators */}
            <div className="pointer-events-none absolute inset-0 overflow-hidden">
              {floatingIndicators.map((ind) => (
                <span
                  key={ind.id}
                  style={{ left: `${ind.x}px`, top: `${ind.y}px` }}
                  className={`animate-float-click absolute font-mono text-sm font-bold tabular-nums ${
                    ind.isBonus ? 'text-amber-600' : 'text-emerald-600'
                  }`}
                >
                  {ind.text}
                </span>
              ))}
            </div>

            <button
              type="button"
              onPointerDown={handlePointerDown}
              onPointerUp={() => setIsPressed(false)}
              onPointerLeave={() => setIsPressed(false)}
              onKeyDown={handleKeyDown}
              onKeyUp={() => setIsPressed(false)}
              aria-label={
                !isTodayPaid
                  ? 'Terkunci: selesaikan pembayaran wajib harian Rp 20.000 terlebih dahulu'
                  : isDailyLimitReached
                    ? 'Kuota 5 klik hari ini sudah selesai, kembali lagi besok'
                    : 'Klik koin emas untuk menambah 1 klik menuju target 5 klik hari ini'
              }
              className={`group relative flex h-56 w-56 flex-col items-center justify-end overflow-hidden rounded-full border-4 pb-6 text-white transition-transform duration-75 focus-visible:outline-4 focus-visible:outline-offset-4 focus-visible:outline-amber-600 sm:h-60 sm:w-60 ${
                !canClickNow
                  ? 'border-slate-400 bg-gradient-to-b from-slate-300 to-slate-500 opacity-85 shadow-[0_6px_0_0_#64748b]'
                  : isPressed
                    ? 'border-amber-700 bg-gradient-to-b from-amber-300 via-amber-400 to-amber-600 translate-y-1.5 scale-[0.97] shadow-[0_2px_0_0_#92400e]'
                    : 'border-amber-700 bg-gradient-to-b from-amber-300 via-amber-400 to-amber-600 shadow-[0_10px_0_0_#92400e,0_18px_32px_-8px_rgba(180,83,9,0.42)]'
              }`}
            >
              {!imgFailed ? (
                <img
                  src="/src/assets/images/gold_coin_clicker_1796489360071.jpg"
                  alt="Koin emas 24K tombol Klik Cuan"
                  referrerPolicy="no-referrer"
                  draggable={false}
                  onError={() => setImgFailed(true)}
                  className={`pointer-events-none absolute inset-0 h-full w-full scale-[1.68] object-cover object-center ${
                    !canClickNow ? 'grayscale' : ''
                  }`}
                />
              ) : (
                <div className="pointer-events-none absolute inset-0 flex items-center justify-center pb-10">
                  <MousePointerClick className="h-12 w-12 text-amber-950/75" />
                </div>
              )}

              {/* Measured bottom contrast scrim for WCAG AA text legibility over metallic gold */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 bg-gradient-to-t from-stone-950/85 via-stone-950/30 to-transparent"
              />
              <div className="pointer-events-none absolute inset-1.5 rounded-full border border-amber-200/45" />

              <div className="relative z-10 flex flex-col items-center">
                <span className="font-display text-xl font-extrabold tracking-tight text-white drop-shadow-xs">
                  {!isTodayPaid
                    ? 'BAYAR DULU'
                    : isDailyLimitReached
                      ? 'SELESAI HARI INI'
                      : 'KLIK CUAN'}
                </span>
                <span className="mt-1 font-mono text-xs font-semibold tabular-nums text-amber-200">
                  {!isTodayPaid
                    ? `Wajib ${formatRupiah(DAILY_ACCESS_FEE_IDR)} / hari`
                    : isDailyLimitReached
                      ? 'Kuota 5/5 klik · Kembali besok'
                      : `+1 klik · +${formatRupiah(VALUE_PER_CLICK_IDR)}`}
                </span>
              </div>
            </button>

            <p className="mt-5 text-xs text-slate-500 text-center">
              {!isTodayPaid ? (
                'Selesaikan pembayaran wajib Rp 20.000 untuk mengaktifkan 5 kali klik hari ini'
              ) : isDailyLimitReached ? (
                'Kuota 5 kali klik untuk hari ini sudah habis. Kembali besok dan bayar Rp 20.000 untuk 5 klik berikutnya.'
              ) : (
                <>
                  Ketuk tombol atau tekan tombol{' '}
                  <kbd className="rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5 font-mono text-[11px] text-slate-700">
                    Spasi
                  </kbd>{' '}
                  (maks. 5 kali klik hari ini)
                </>
              )}
            </p>
          </div>

          {/* Claim Action Bar or Daily Status Row */}
          {readyCycles > 0 ? (
            <div className="flex flex-col gap-3 rounded-xl border border-amber-300 bg-amber-50 p-4 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <p className="text-sm font-bold text-amber-950">
                  Target 5 Klik Hari Ini Tercapai ({readyCycles}x Siap Diklaim)
                </p>
                <p className="text-xs text-amber-800">
                  Ambil bayaran {formatRupiah(readyCycles * REWARD_PER_CYCLE_IDR)} sekarang ke saldo utama Anda.
                </p>
              </div>
              <button
                type="button"
                onClick={onClaimCycleReward}
                className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-lg bg-amber-600 px-5 py-2.5 text-sm font-bold text-white whitespace-nowrap shrink-0 transition-colors hover:bg-amber-700"
              >
                <Check className="h-4 w-4" />
                <span>Klaim {formatRupiah(readyCycles * REWARD_PER_CYCLE_IDR)}</span>
              </button>
            </div>
          ) : isDailyLimitReached ? (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs text-emerald-900">
              <span className="font-semibold">
                Hadiah Rp 30.000 hari ini sudah diklaim.
              </span>
              <span className="text-emerald-700">
                Kuota 5 klik baru tersedia besok setelah bayar Rp 20.000.
              </span>
            </div>
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-4 border-t border-slate-100 pt-4 text-xs text-slate-600">
              <span>
                Kecepatan saat ini:{' '}
                <strong className="font-mono font-semibold tabular-nums text-slate-900">
                  {cps} klik/detik
                </strong>
              </span>
              <span>
                Status hari ini:{' '}
                <strong
                  className={`font-semibold ${
                    isTodayPaid ? 'text-emerald-700' : 'text-amber-700'
                  }`}
                >
                  {isTodayPaid
                    ? `Aktif (${remainingTodayClicks} klik tersisa)`
                    : 'Belum bayar Rp 20.000'}
                </strong>
              </span>
            </div>
          )}
        </section>

        {/* Right 5 Cols: Cara Kerja */}
        <aside className="lg:col-span-5 flex flex-col gap-6">
          <div className="flex-1 rounded-2xl border border-slate-200 bg-white p-6">
            <h2 className="font-display text-base font-bold text-slate-900">
              Cara Kerja Cuan Terus
            </h2>
            <ol className="mt-3 space-y-2.5 text-xs leading-relaxed text-slate-600">
              <li>
                1. Wajib bayar Rp 20.000 setiap hari (berlaku 1 hari) melalui Top Up QRIS atau potong saldo untuk membuka kuota klik harian.
              </li>
              <li>
                2. Setiap hari dibatasi maksimal 5 kali klik dengan bayaran Rp 30.000 setelah 5 klik selesai.
              </li>
              <li>
                3. Klaim hadiah ke saldo, ajukan pencairan di Tarik Saldo, lalu lihat kembali besok untuk siklus harian berikutnya.
              </li>
            </ol>
          </div>
        </aside>
      </div>

      {/* Full-Width 4-Column KPI Strip */}
      <section aria-label="Ringkasan Statistik" className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <p className="text-xs font-medium text-slate-500">Total Klik Sepanjang Masa</p>
          <p className="mt-1.5 font-mono text-2xl font-bold tabular-nums text-slate-900">
            {formatNumber(state.totalLifetimeClicks)}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <p className="text-xs font-medium text-slate-500">Total Penghasilan</p>
          <p className="mt-1.5 font-mono text-2xl font-bold tabular-nums text-emerald-700">
            {formatRupiah(state.totalEarnedIdr)}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <p className="text-xs font-medium text-slate-500">Total Sudah Ditarik</p>
          <p className="mt-1.5 font-mono text-2xl font-bold tabular-nums text-slate-900">
            {formatRupiah(state.totalWithdrawnIdr)}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <p className="text-xs font-medium text-slate-500">Rekor Kecepatan</p>
          <p className="mt-1.5 font-mono text-2xl font-bold tabular-nums text-slate-900">
            {state.bestCps} klik/detik
          </p>
        </div>
      </section>
    </div>
  );
}
