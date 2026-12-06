import { useCallback, useEffect, useRef, useState } from 'react';
import { MessageCircle, Users } from 'lucide-react';
import { AuthGate } from './components/AuthGate';
import { ClickerArena } from './components/ClickerArena';
import { Header } from './components/Header';
import { HistoryLedger } from './components/HistoryLedger';
import { TopUpPanel } from './components/TopUpPanel';
import { WithdrawPanel } from './components/WithdrawPanel';
import {
  ActiveSection,
  CuanState,
  DAILY_ACCESS_FEE_IDR,
  DAILY_CLICK_LIMIT,
  FloatingClickIndicator,
  LedgerEntry,
  MIN_TOPUP_IDR,
  REWARD_PER_CYCLE_IDR,
  ServerSubmission,
  TARGET_CLICKS_PER_CYCLE,
  UserProfile,
} from './types';
import {
  formatDateKeyId,
  formatNumber,
  formatRupiah,
  generateReferenceCode,
  getTodayDateKey,
} from './utils/format';
import { soundEngine } from './utils/sound';

const USER_STATE_KEY_PREFIX = 'cuan_terus_state_v3_';

const INITIAL_STATE: CuanState = {
  currentCycleClicks: 0,
  totalLifetimeClicks: 0,
  balanceIdr: 0,
  totalEarnedIdr: 0,
  totalWithdrawnIdr: 0,
  totalTopUpIdr: 0,
  totalDailyFeesIdr: 0,
  completedCycles: 0,
  bestCps: 0,
  paidDailyDates: [],
  dailyClicksByDate: {},
  settledSubmissionIds: [],
  history: [],
  soundEnabled: true,
  autoClaim: false,
};

function loadUserState(userId: string, serverBalanceIdr: number): CuanState {
  if (typeof window === 'undefined') return { ...INITIAL_STATE, balanceIdr: serverBalanceIdr };
  try {
    const raw = window.localStorage.getItem(`${USER_STATE_KEY_PREFIX}${userId}`);
    if (!raw) return { ...INITIAL_STATE, balanceIdr: serverBalanceIdr };
    const parsed = JSON.parse(raw) as Partial<CuanState>;
    const cleanHistory = Array.isArray(parsed.history)
      ? parsed.history.filter(
          (item) =>
            item &&
            (item.type === 'CLAIM' ||
              item.type === 'DAILY_FEE' ||
              item.type === 'TOPUP' ||
              item.type === 'WITHDRAW')
        )
      : [];
    const localBalance = typeof parsed.balanceIdr === 'number' ? parsed.balanceIdr : 0;
    return {
      ...INITIAL_STATE,
      ...parsed,
      balanceIdr: Math.max(localBalance, serverBalanceIdr),
      paidDailyDates: Array.isArray(parsed.paidDailyDates) ? parsed.paidDailyDates : [],
      dailyClicksByDate:
        parsed.dailyClicksByDate && typeof parsed.dailyClicksByDate === 'object'
          ? parsed.dailyClicksByDate
          : {},
      settledSubmissionIds: Array.isArray(parsed.settledSubmissionIds)
        ? parsed.settledSubmissionIds
        : [],
      history: cleanHistory,
    };
  } catch {
    return { ...INITIAL_STATE, balanceIdr: serverBalanceIdr };
  }
}

export default function App() {
  const [userToken, setUserToken] = useState<string | null>(null);
  const [currentUser, setCurrentUser] = useState<UserProfile | null>(null);
  const [state, setState] = useState<CuanState>(INITIAL_STATE);
  const [activeSection, setActiveSection] = useState<ActiveSection>('arena');
  const [todayDateKey, setTodayDateKey] = useState<string>(getTodayDateKey);
  const [totalUsers, setTotalUsers] = useState<number | null>(null);
  const [cps, setCps] = useState(0);
  const [floatingIndicators, setFloatingIndicators] = useState<FloatingClickIndicator[]>([]);
  const [recentBanner, setRecentBanner] = useState<string | null>(null);

  const stateRef = useRef<CuanState>(state);
  stateRef.current = state;

  const clickTimestampsRef = useRef<number[]>([]);
  const bannerTimerRef = useRef<number | null>(null);
  const indicatorIdRef = useRef(0);

  const isTodayPaid = state.paidDailyDates.includes(todayDateKey);
  const todayClicks = state.dailyClicksByDate[todayDateKey] ?? 0;

  // Persist user gameplay state to localStorage scoped per user ID (never stores tokens)
  useEffect(() => {
    if (!currentUser) return;
    try {
      window.localStorage.setItem(
        `${USER_STATE_KEY_PREFIX}${currentUser.id}`,
        JSON.stringify(state)
      );
    } catch {
      // Ignore storage quota errors
    }
  }, [state, currentUser]);

  // Fetch real total user count periodically
  useEffect(() => {
    let cancelled = false;
    const fetchCount = async () => {
      try {
        const res = await fetch('/api/users/count');
        if (!res.ok) return;
        const data = (await res.json()) as { totalUsers?: number };
        if (!cancelled && typeof data.totalUsers === 'number') {
          setTotalUsers(data.totalUsers);
        }
      } catch {
        // Ignore transient network errors
      }
    };

    fetchCount();
    const countInterval = window.setInterval(fetchCount, 30000);
    return () => {
      cancelled = true;
      window.clearInterval(countInterval);
    };
  }, []);

  // Sync authenticated user balance changes to server for Admin reporting
  useEffect(() => {
    if (!userToken || !currentUser) return;
    const timer = window.setTimeout(() => {
      fetch('/api/users/balance', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${userToken}`,
        },
        body: JSON.stringify({ balanceIdr: state.balanceIdr }),
      }).catch(() => {
        // Ignore transient network errors
      });
    }, 400);
    return () => window.clearTimeout(timer);
  }, [state.balanceIdr, userToken, currentUser]);

  const handleAuthenticated = useCallback(
    (token: string, user: UserProfile, updatedTotalUsers?: number) => {
      setUserToken(token);
      setCurrentUser(user);
      setState(loadUserState(user.id, user.balanceIdr));
      setActiveSection('arena');
      if (typeof updatedTotalUsers === 'number') {
        setTotalUsers(updatedTotalUsers);
      }
    },
    []
  );

  const handleLogout = useCallback(() => {
    setUserToken(null);
    setCurrentUser(null);
    setState(INITIAL_STATE);
    setActiveSection('arena');
    setCps(0);
    clickTimestampsRef.current = [];
  }, []);

  // Keep todayDateKey synced across midnight automatically
  useEffect(() => {
    const interval = window.setInterval(() => {
      const nextKey = getTodayDateKey();
      setTodayDateKey((prev) => (prev !== nextKey ? nextKey : prev));
    }, 30000);
    return () => window.clearInterval(interval);
  }, []);

  const showBanner = useCallback((message: string) => {
    setRecentBanner(message);
    if (bannerTimerRef.current) {
      window.clearTimeout(bannerTimerRef.current);
    }
    bannerTimerRef.current = window.setTimeout(() => {
      setRecentBanner(null);
    }, 5000);
  }, []);

  // Poll and settle admin verification decisions for this authenticated user
  const syncMySubmissions = useCallback(async () => {
    if (!userToken) return;
    try {
      const res = await fetch('/api/submissions/mine', {
        headers: { Authorization: `Bearer ${userToken}` },
      });
      if (res.status === 401) {
        handleLogout();
        return;
      }
      if (!res.ok) return;
      const data = (await res.json()) as { submissions?: ServerSubmission[] };
      const subs = Array.isArray(data.submissions) ? data.submissions : [];
      if (subs.length === 0) return;

      const subMap = new Map<string, ServerSubmission>();
      for (const s of subs) {
        subMap.set(s.id, s);
      }

      let newlyApprovedCount = 0;

      setState((prev) => {
        let changed = false;
        let nextBalance = prev.balanceIdr;
        let nextTotalTopUp = prev.totalTopUpIdr;
        let nextTotalDailyFees = prev.totalDailyFeesIdr;
        let nextTotalWithdrawn = prev.totalWithdrawnIdr;
        const nextPaidDates = [...prev.paidDailyDates];
        const nextSettled = [...prev.settledSubmissionIds];

        const nextHistory = prev.history.map((entry) => {
          if (!entry.submissionId) return entry;
          const match = subMap.get(entry.submissionId);
          if (!match) return entry;
          if (entry.status !== match.status) {
            changed = true;
            return { ...entry, status: match.status };
          }
          return entry;
        });

        for (const sub of subs) {
          if (sub.status === 'Menunggu Verifikasi') continue;
          if (nextSettled.includes(sub.id)) continue;

          changed = true;
          nextSettled.push(sub.id);

          if (sub.status === 'Disetujui') {
            newlyApprovedCount += 1;
            if (sub.kind === 'DAILY_FEE') {
              const dateToUnlock = sub.dateKey || getTodayDateKey();
              if (!nextPaidDates.includes(dateToUnlock)) {
                nextPaidDates.push(dateToUnlock);
              }
              const extraBalance = Math.max(0, sub.amountIdr - DAILY_ACCESS_FEE_IDR);
              nextBalance += extraBalance;
              nextTotalTopUp += extraBalance;
              nextTotalDailyFees += DAILY_ACCESS_FEE_IDR;
            } else if (sub.kind === 'TOPUP') {
              nextBalance += sub.amountIdr;
              nextTotalTopUp += sub.amountIdr;
            } else if (sub.kind === 'WITHDRAW') {
              nextTotalWithdrawn += sub.amountIdr;
            }
          } else if (sub.status === 'Ditolak') {
            if (sub.kind === 'WITHDRAW') {
              nextBalance += sub.amountIdr;
            }
          }
        }

        if (!changed) return prev;
        return {
          ...prev,
          balanceIdr: nextBalance,
          totalTopUpIdr: nextTotalTopUp,
          totalDailyFeesIdr: nextTotalDailyFees,
          totalWithdrawnIdr: nextTotalWithdrawn,
          paidDailyDates: nextPaidDates,
          settledSubmissionIds: nextSettled,
          history: nextHistory,
        };
      });

      if (newlyApprovedCount > 0 && stateRef.current.soundEnabled) {
        soundEngine.playRewardClaim();
      }
    } catch {
      // Ignore transient network errors
    }
  }, [userToken, handleLogout]);

  useEffect(() => {
    syncMySubmissions();
  }, [syncMySubmissions, activeSection]);

  useEffect(() => {
    const interval = window.setInterval(() => {
      syncMySubmissions();
    }, 8000);
    return () => window.clearInterval(interval);
  }, [syncMySubmissions]);

  const spawnFloatingIndicator = useCallback(
    (x: number, y: number, text: string, isBonus = false) => {
      const id = ++indicatorIdRef.current;
      setFloatingIndicators((prev) => [...prev.slice(-14), { id, x, y, text, isBonus }]);
      window.setTimeout(() => {
        setFloatingIndicators((prev) => prev.filter((item) => item.id !== id));
      }, 560);
    },
    []
  );

  // Apply auto-claim helper inside state transitions
  const applyCyclesIfAutoClaim = useCallback(
    (nextState: CuanState): { updated: CuanState; claimedCount: number } => {
      if (!nextState.autoClaim) {
        return { updated: nextState, claimedCount: 0 };
      }
      const readyCycles = Math.floor(nextState.currentCycleClicks / TARGET_CLICKS_PER_CYCLE);
      if (readyCycles <= 0) {
        return { updated: nextState, claimedCount: 0 };
      }
      const rewardAmount = readyCycles * REWARD_PER_CYCLE_IDR;
      const entry: LedgerEntry = {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        referenceCode: generateReferenceCode('CT'),
        type: 'CLAIM',
        title: `Klaim Target ${formatNumber(readyCycles * TARGET_CLICKS_PER_CYCLE)} Klik`,
        detail: `${readyCycles} siklus selesai otomatis`,
        amountIdr: rewardAmount,
        createdAt: new Date().toISOString(),
        status: 'Berhasil',
      };
      return {
        claimedCount: readyCycles,
        updated: {
          ...nextState,
          currentCycleClicks: nextState.currentCycleClicks - readyCycles * TARGET_CLICKS_PER_CYCLE,
          balanceIdr: nextState.balanceIdr + rewardAmount,
          totalEarnedIdr: nextState.totalEarnedIdr + rewardAmount,
          completedCycles: nextState.completedCycles + readyCycles,
          history: [entry, ...nextState.history],
        },
      };
    },
    []
  );

  // CPS tracker interval
  useEffect(() => {
    const interval = window.setInterval(() => {
      const now = Date.now();
      clickTimestampsRef.current = clickTimestampsRef.current.filter((t) => now - t <= 1000);
      const currentCps = clickTimestampsRef.current.length;
      setCps(currentCps);
      setState((prev) => (currentCps > prev.bestCps ? { ...prev, bestCps: currentCps } : prev));
    }, 200);
    return () => window.clearInterval(interval);
  }, []);

  // Cleanup timers on unmount
  useEffect(() => {
    return () => {
      if (bannerTimerRef.current) window.clearTimeout(bannerTimerRef.current);
    };
  }, []);

  const handleManualClick = useCallback(
    (clientX = 140, clientY = 90) => {
      const current = stateRef.current;
      const currentDayKey = getTodayDateKey();
      if (!current.paidDailyDates.includes(currentDayKey)) {
        showBanner(
          `Wajib bayar ${formatRupiah(DAILY_ACCESS_FEE_IDR)} terlebih dahulu untuk membuka 5 klik hari ini.`
        );
        return;
      }

      const currentTodayClicks = current.dailyClicksByDate[currentDayKey] ?? 0;
      if (currentTodayClicks >= DAILY_CLICK_LIMIT) {
        showBanner(
          'Kuota 5 kali klik untuk hari ini sudah selesai. Kembali lagi besok untuk 5 klik berikutnya.'
        );
        return;
      }

      const now = Date.now();
      clickTimestampsRef.current.push(now);

      if (current.soundEnabled) {
        soundEngine.playClick(currentTodayClicks % DAILY_CLICK_LIMIT);
      }

      spawnFloatingIndicator(
        clientX + (Math.random() * 24 - 12),
        clientY - 12,
        '+1'
      );

      const predictedAutoClaims = current.autoClaim
        ? Math.floor((current.currentCycleClicks + 1) / TARGET_CLICKS_PER_CYCLE)
        : 0;

      setState((prev) => {
        const prevTodayClicks = prev.dailyClicksByDate[currentDayKey] ?? 0;
        if (
          !prev.paidDailyDates.includes(currentDayKey) ||
          prevTodayClicks >= DAILY_CLICK_LIMIT
        ) {
          return prev;
        }
        const rawNext: CuanState = {
          ...prev,
          currentCycleClicks: prev.currentCycleClicks + 1,
          totalLifetimeClicks: prev.totalLifetimeClicks + 1,
          dailyClicksByDate: {
            ...prev.dailyClicksByDate,
            [currentDayKey]: prevTodayClicks + 1,
          },
        };
        return applyCyclesIfAutoClaim(rawNext).updated;
      });

      if (predictedAutoClaims > 0) {
        if (current.soundEnabled) soundEngine.playRewardClaim();
        showBanner(
          `Selamat! ${formatRupiah(predictedAutoClaims * REWARD_PER_CYCLE_IDR)} dari target 5 klik hari ini masuk ke saldo Anda.`
        );
      }
    },
    [spawnFloatingIndicator, applyCyclesIfAutoClaim, showBanner]
  );

  const handleClaimCycleReward = useCallback(() => {
    const current = stateRef.current;
    const currentDayKey = getTodayDateKey();
    if (!current.paidDailyDates.includes(currentDayKey)) {
      showBanner(
        `Selesaikan pembayaran wajib harian ${formatRupiah(DAILY_ACCESS_FEE_IDR)} untuk mengklaim hadiah hari ini.`
      );
      return;
    }

    const readyCycles = Math.floor(current.currentCycleClicks / TARGET_CLICKS_PER_CYCLE);
    if (readyCycles <= 0) return;

    const claimedAmount = readyCycles * REWARD_PER_CYCLE_IDR;
    setState((prev) => {
      const prevCycles = Math.floor(prev.currentCycleClicks / TARGET_CLICKS_PER_CYCLE);
      if (prevCycles <= 0) return prev;
      const amount = prevCycles * REWARD_PER_CYCLE_IDR;
      const entry: LedgerEntry = {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        referenceCode: generateReferenceCode('CT'),
        type: 'CLAIM',
        title: `Klaim Target ${formatNumber(prevCycles * TARGET_CLICKS_PER_CYCLE)} Klik`,
        detail: `${prevCycles} siklus selesai`,
        amountIdr: amount,
        createdAt: new Date().toISOString(),
        status: 'Berhasil',
      };
      return {
        ...prev,
        currentCycleClicks: prev.currentCycleClicks - prevCycles * TARGET_CLICKS_PER_CYCLE,
        balanceIdr: prev.balanceIdr + amount,
        totalEarnedIdr: prev.totalEarnedIdr + amount,
        completedCycles: prev.completedCycles + prevCycles,
        history: [entry, ...prev.history],
      };
    });

    if (current.soundEnabled) soundEngine.playRewardClaim();
    showBanner(`Berhasil klaim ${formatRupiah(claimedAmount)} ke Saldo Cuan Terus.`);
  }, [showBanner]);

  const handlePayDailyFromBalance = useCallback(() => {
    const current = stateRef.current;
    const currentDayKey = getTodayDateKey();
    if (current.paidDailyDates.includes(currentDayKey)) return;
    if (current.balanceIdr < DAILY_ACCESS_FEE_IDR) {
      showBanner('Saldo tidak mencukupi. Silakan bayar Rp 20.000 melalui Top Up QRIS.');
      return;
    }

    const entry: LedgerEntry = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      referenceCode: generateReferenceCode('HR'),
      type: 'DAILY_FEE',
      title: 'Bayar Wajib Harian (Saldo)',
      detail: formatDateKeyId(currentDayKey),
      amountIdr: DAILY_ACCESS_FEE_IDR,
      createdAt: new Date().toISOString(),
      status: 'Berhasil',
    };

    setState((prev) => {
      if (prev.paidDailyDates.includes(currentDayKey) || prev.balanceIdr < DAILY_ACCESS_FEE_IDR) {
        return prev;
      }
      return {
        ...prev,
        balanceIdr: prev.balanceIdr - DAILY_ACCESS_FEE_IDR,
        totalDailyFeesIdr: prev.totalDailyFeesIdr + DAILY_ACCESS_FEE_IDR,
        paidDailyDates: [...prev.paidDailyDates, currentDayKey],
        history: [entry, ...prev.history],
      };
    });

    if (current.soundEnabled) soundEngine.playRewardClaim();
    showBanner('Pembayaran wajib harian Rp 20.000 berhasil! Akses 5 klik hari ini sudah aktif.');
  }, [showBanner]);

  const handleSubmitTopUp = useCallback(
    async (
      purpose: 'DAILY_FEE' | 'TOPUP',
      senderName: string,
      amountIdr: number,
      proofFileName: string,
      proofImageUrl: string
    ): Promise<LedgerEntry | null> => {
      const currentDayKey = getTodayDateKey();
      const minRequired =
        purpose === 'DAILY_FEE' ? DAILY_ACCESS_FEE_IDR : MIN_TOPUP_IDR;
      if (amountIdr < minRequired || !senderName.trim() || !proofImageUrl || !userToken) {
        return null;
      }

      const referenceCode = generateReferenceCode(purpose === 'DAILY_FEE' ? 'HR' : 'QR');

      try {
        const res = await fetch('/api/submissions', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${userToken}`,
          },
          body: JSON.stringify({
            referenceCode,
            kind: purpose,
            method: 'QRIS',
            accountName: senderName.trim(),
            amountIdr,
            dateKey: purpose === 'DAILY_FEE' ? currentDayKey : undefined,
            proofFileName,
            proofImageUrl,
          }),
        });
        if (res.status === 401) {
          handleLogout();
          return null;
        }
        if (!res.ok) return null;
        const data = (await res.json()) as { submission?: ServerSubmission };
        const sub = data.submission;
        if (!sub) return null;

        const entry: LedgerEntry = {
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          submissionId: sub.id,
          referenceCode: sub.referenceCode,
          type: purpose,
          title: purpose === 'DAILY_FEE' ? 'Bayar Wajib Harian QRIS' : 'Top Up QRIS',
          detail:
            purpose === 'DAILY_FEE'
              ? formatDateKeyId(currentDayKey)
              : 'Tambah saldo via QRIS',
          amountIdr: sub.amountIdr,
          createdAt: sub.createdAt,
          status: 'Menunggu Verifikasi',
          senderName: sub.accountName,
          proofFileName: sub.proofFileName,
          proofImageUrl: sub.proofImageUrl,
        };

        setState((prev) => ({
          ...prev,
          history: [entry, ...prev.history],
        }));

        showBanner(
          'Bukti pembayaran QRIS terkirim dan sedang menunggu verifikasi admin.'
        );
        return entry;
      } catch {
        return null;
      }
    },
    [showBanner, userToken, handleLogout]
  );

  const handleWithdraw = useCallback(
    async (
      methodLabel: string,
      destination: string,
      recipientName: string,
      amountIdr: number
    ): Promise<LedgerEntry | null> => {
      const current = stateRef.current;
      if (amountIdr < REWARD_PER_CYCLE_IDR || amountIdr > current.balanceIdr || !userToken) {
        return null;
      }

      const referenceCode = generateReferenceCode('WD');

      try {
        const res = await fetch('/api/submissions', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${userToken}`,
          },
          body: JSON.stringify({
            referenceCode,
            kind: 'WITHDRAW',
            method: methodLabel,
            accountName: recipientName.trim(),
            destination: destination.trim(),
            amountIdr,
          }),
        });
        if (res.status === 401) {
          handleLogout();
          return null;
        }
        if (!res.ok) return null;
        const data = (await res.json()) as { submission?: ServerSubmission };
        const sub = data.submission;
        if (!sub) return null;

        const entry: LedgerEntry = {
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          submissionId: sub.id,
          referenceCode: sub.referenceCode,
          type: 'WITHDRAW',
          title: `Penarikan ${methodLabel}`,
          detail: `${destination.trim()} · a.n. ${recipientName.trim()}`,
          amountIdr: sub.amountIdr,
          createdAt: sub.createdAt,
          status: 'Menunggu Verifikasi',
          recipientName: sub.accountName,
        };

        setState((prev) => {
          if (sub.amountIdr > prev.balanceIdr) return prev;
          return {
            ...prev,
            balanceIdr: prev.balanceIdr - sub.amountIdr,
            history: [entry, ...prev.history],
          };
        });

        showBanner(
          'Pengajuan penarikan saldo terkirim dan sedang menunggu verifikasi admin.'
        );
        return entry;
      } catch {
        return null;
      }
    },
    [showBanner, userToken, handleLogout]
  );

  return (
    <div className="flex min-h-screen flex-col bg-[#F6F8F7] text-slate-900">
      <Header
        activeSection={activeSection}
        totalUsers={totalUsers}
        user={currentUser}
        onSelectSection={setActiveSection}
        onLogout={handleLogout}
      />

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8 sm:px-6 sm:py-10">
        {!currentUser || !userToken ? (
          <AuthGate onAuthenticated={handleAuthenticated} />
        ) : (
          <>
            {activeSection === 'arena' && (
              <ClickerArena
                state={state}
                todayDateKey={todayDateKey}
                isTodayPaid={isTodayPaid}
                todayClicks={todayClicks}
                cps={cps}
                floatingIndicators={floatingIndicators}
                recentBanner={recentBanner}
                onManualClick={handleManualClick}
                onClaimCycleReward={handleClaimCycleReward}
                onPayDailyFromBalance={handlePayDailyFromBalance}
                onNavigateTopUp={() => setActiveSection('topup')}
                onNavigateWithdraw={() => setActiveSection('withdraw')}
              />
            )}

            {activeSection === 'topup' && (
              <TopUpPanel
                state={state}
                todayDateKey={todayDateKey}
                isTodayPaid={isTodayPaid}
                onSubmitTopUp={handleSubmitTopUp}
                onBackToArena={() => setActiveSection('arena')}
              />
            )}

            {activeSection === 'withdraw' && (
              <WithdrawPanel
                state={state}
                user={currentUser}
                onWithdraw={handleWithdraw}
                onBackToArena={() => setActiveSection('arena')}
              />
            )}

            {activeSection === 'history' && (
              <HistoryLedger
                history={state.history}
                onBackToArena={() => setActiveSection('arena')}
              />
            )}
          </>
        )}
      </main>

      {/* Bantuan Admin & Grup WhatsApp (tampil setelah login) */}
      {currentUser && userToken && (
        <section
          aria-label="Chat Admin dan Grup WhatsApp"
          className="mx-auto w-full max-w-6xl px-4 pb-6 sm:px-6"
        >
          <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="space-y-0.5">
              <p className="font-display text-sm font-bold text-slate-900">
                Butuh Bantuan atau Gabung Komunitas?
              </p>
              <p className="text-xs text-slate-600">
                Hubungi Admin WhatsApp{' '}
                <span className="font-mono font-semibold text-slate-900">0838-2758-8101</span>{' '}
                atau masuk ke Grup WhatsApp resmi Cuan Terus.
              </p>
            </div>
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center shrink-0">
              <a
                href="https://wa.me/6283827588101"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-[40px] items-center justify-center gap-2 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white whitespace-nowrap transition-colors hover:bg-emerald-700"
              >
                <MessageCircle className="h-4 w-4 shrink-0" />
                <span>Chat Admin (0838-2758-8101)</span>
              </a>
              <a
                href="https://chat.whatsapp.com/FNxvqmJdsgZCO39zCHoVn1?s=cl&p=a&iam=2"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-[40px] items-center justify-center gap-2 rounded-lg border border-emerald-600 bg-white px-4 py-2 text-xs font-semibold text-emerald-700 whitespace-nowrap transition-colors hover:bg-emerald-50"
              >
                <Users className="h-4 w-4 shrink-0" />
                <span>Grup WhatsApp</span>
              </a>
            </div>
          </div>
        </section>
      )}
    </div>
  );
}
