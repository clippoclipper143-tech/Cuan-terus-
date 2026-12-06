export const TARGET_CLICKS_PER_CYCLE = 5;
export const DAILY_CLICK_LIMIT = 5;
export const REWARD_PER_CYCLE_IDR = 30000;
export const VALUE_PER_CLICK_IDR = REWARD_PER_CYCLE_IDR / TARGET_CLICKS_PER_CYCLE; // Rp 6.000 per klik
export const DAILY_ACCESS_FEE_IDR = 20000;
export const MIN_TOPUP_IDR = 20000;

export type ActiveSection = 'arena' | 'topup' | 'withdraw' | 'history';

export type LedgerEntryType = 'CLAIM' | 'DAILY_FEE' | 'TOPUP' | 'WITHDRAW';

export type LedgerEntryStatus =
  | 'Berhasil'
  | 'Menunggu Verifikasi'
  | 'Disetujui'
  | 'Ditolak';

export interface UserProfile {
  id: string;
  name: string;
  bankName: string;
  accountNumber: string;
  accountHolderName: string;
  balanceIdr: number;
  createdAt: string;
}

export interface LedgerEntry {
  id: string;
  submissionId?: string;
  referenceCode: string;
  type: LedgerEntryType;
  title: string;
  detail: string;
  amountIdr: number;
  createdAt: string;
  status: LedgerEntryStatus;
  senderName?: string;
  recipientName?: string;
  proofFileName?: string;
  proofImageUrl?: string;
}

export interface ServerSubmission {
  id: string;
  referenceCode: string;
  clientId: string;
  kind: 'DAILY_FEE' | 'TOPUP' | 'WITHDRAW';
  method: string;
  accountName: string;
  destination?: string;
  amountIdr: number;
  dateKey?: string;
  proofFileName?: string;
  proofImageUrl?: string;
  status: 'Menunggu Verifikasi' | 'Disetujui' | 'Ditolak';
  createdAt: string;
  reviewedAt?: string;
  reviewNote?: string;
}

export interface CuanState {
  currentCycleClicks: number;
  totalLifetimeClicks: number;
  balanceIdr: number;
  totalEarnedIdr: number;
  totalWithdrawnIdr: number;
  totalTopUpIdr: number;
  totalDailyFeesIdr: number;
  completedCycles: number;
  bestCps: number;
  paidDailyDates: string[];
  dailyClicksByDate: Record<string, number>;
  settledSubmissionIds: string[];
  history: LedgerEntry[];
  soundEnabled: boolean;
  autoClaim: boolean;
}

export interface FloatingClickIndicator {
  id: number;
  x: number;
  y: number;
  text: string;
  isBonus: boolean;
}

export const WITHDRAW_METHODS = [
  { id: 'dana', label: 'DANA', placeholder: '08xxxxxxxxxx', hint: 'Nomor HP terdaftar di DANA' },
  { id: 'gopay', label: 'GoPay', placeholder: '08xxxxxxxxxx', hint: 'Nomor HP terdaftar di GoPay' },
  { id: 'ovo', label: 'OVO', placeholder: '08xxxxxxxxxx', hint: 'Nomor HP terdaftar di OVO' },
  { id: 'shopeepay', label: 'ShopeePay', placeholder: '08xxxxxxxxxx', hint: 'Nomor HP terdaftar di ShopeePay' },
  { id: 'bca', label: 'Bank BCA', placeholder: '1234567890', hint: 'Nomor rekening BCA (10 digit)' },
  { id: 'mandiri', label: 'Bank Mandiri', placeholder: '13000xxxxxxxx', hint: 'Nomor rekening Mandiri' },
] as const;
