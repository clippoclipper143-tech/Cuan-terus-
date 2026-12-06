import React, { useState } from 'react';
import { AlertCircle, Eye, EyeOff, LogIn, UserPlus } from 'lucide-react';
import { UserProfile } from '../types';

interface AuthGateProps {
  onAuthenticated: (token: string, user: UserProfile, totalUsers?: number) => void;
}

const BANK_SUGGESTIONS = [
  'BCA',
  'BRI',
  'BNI',
  'Mandiri',
  'DANA',
  'GoPay',
  'OVO',
  'ShopeePay',
];

export function AuthGate({ onAuthenticated }: AuthGateProps) {
  const [mode, setMode] = useState<'register' | 'login'>('register');

  // Login & Register shared fields
  const [name, setName] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  // Register-only bank fields
  const [bankName, setBankName] = useState('');
  const [accountNumber, setAccountNumber] = useState('');
  const [accountHolderName, setAccountHolderName] = useState('');

  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const switchMode = (nextMode: 'register' | 'login') => {
    setMode(nextMode);
    setErrorMsg(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    const trimmedName = name.trim();
    const trimmedPassword = password.trim();

    if (trimmedName.length < 2) {
      setErrorMsg('Masukkan nama minimal 2 karakter.');
      return;
    }
    if (trimmedPassword.length < 4) {
      setErrorMsg('Kata sandi minimal 4 karakter.');
      return;
    }

    if (mode === 'register') {
      const trimmedBank = bankName.trim();
      const trimmedAccNum = accountNumber.trim();
      const trimmedHolder = accountHolderName.trim();

      if (trimmedBank.length < 2) {
        setErrorMsg('Nama bank wajib diisi.');
        return;
      }
      if (trimmedAccNum.length < 6 || !/^[0-9+\-\s]+$/.test(trimmedAccNum)) {
        setErrorMsg('Nomor rekening wajib diisi minimal 6 digit angka.');
        return;
      }
      if (trimmedHolder.length < 2) {
        setErrorMsg('Nama rekening wajib diisi.');
        return;
      }
    }

    setSubmitting(true);
    try {
      const endpoint = mode === 'register' ? '/api/auth/register' : '/api/auth/login';
      const payload =
        mode === 'register'
          ? {
              name: trimmedName,
              password: trimmedPassword,
              bankName: bankName.trim(),
              accountNumber: accountNumber.trim(),
              accountHolderName: accountHolderName.trim(),
            }
          : {
              name: trimmedName,
              password: trimmedPassword,
            };

      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      const data = (await res.json()) as {
        token?: string;
        user?: UserProfile;
        totalUsers?: number;
        error?: string;
      };

      if (!res.ok || !data.token || !data.user) {
        setErrorMsg(
          data.error ??
            (mode === 'register' ? 'Pendaftaran gagal. Silakan periksa data Anda.' : 'Login gagal.')
        );
        return;
      }

      onAuthenticated(data.token, data.user, data.totalUsers);
    } catch {
      setErrorMsg('Tidak dapat terhubung ke server. Silakan coba lagi.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto w-full max-w-md space-y-6 py-2">
      <div className="space-y-2 text-center">
        <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
          {mode === 'register' ? 'Daftar Akun' : 'Masuk ke Akun Anda'}
        </h1>
        <p className="text-xs leading-relaxed text-slate-600">
          {mode === 'register'
            ? 'Lengkapi nama, kata sandi, dan data rekening bank Anda untuk mulai bermain dan menarik saldo.'
            : 'Masukkan nama dan kata sandi yang sudah Anda daftarkan untuk melanjutkan.'}
        </p>
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white p-6 sm:p-7">
        {/* Mode Switcher Tabs */}
        <div
          role="tablist"
          aria-label="Pilih Daftar atau Login"
          className="mb-6 grid grid-cols-2 gap-1 rounded-xl bg-slate-100 p-1"
        >
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'register'}
            onClick={() => switchMode('register')}
            className={`inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-lg text-xs font-semibold transition-colors ${
              mode === 'register'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <UserPlus className="h-3.5 w-3.5" />
            <span>Daftar</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'login'}
            onClick={() => switchMode('login')}
            className={`inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-lg text-xs font-semibold transition-colors ${
              mode === 'login'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <LogIn className="h-3.5 w-3.5" />
            <span>Login</span>
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {/* Nama */}
          <div className="space-y-1.5">
            <label htmlFor="auth-name" className="block text-xs font-semibold text-slate-800">
              Nama
            </label>
            <input
              id="auth-name"
              type="text"
              autoComplete="username"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Contoh: Budi Santoso"
              className="w-full rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/15"
            />
          </div>

          {/* Kata sandi */}
          <div className="space-y-1.5">
            <label htmlFor="auth-password" className="block text-xs font-semibold text-slate-800">
              Kata Sandi
            </label>
            <div className="relative">
              <input
                id="auth-password"
                type={showPassword ? 'text' : 'password'}
                autoComplete={mode === 'register' ? 'new-password' : 'current-password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Minimal 4 karakter"
                className="w-full rounded-lg border border-slate-300 bg-white py-2.5 pl-4 pr-11 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/15"
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi'}
                className="absolute right-2 top-1/2 -translate-y-1/2 rounded-md p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-800"
              >
                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>

          {/* Field Rekening Wajib saat Daftar */}
          {mode === 'register' && (
            <>
              <div className="space-y-1.5">
                <label htmlFor="auth-bank" className="block text-xs font-semibold text-slate-800">
                  Nama Bank
                </label>
                <div className="flex flex-wrap gap-1.5 pb-1">
                  {BANK_SUGGESTIONS.map((bank) => (
                    <button
                      key={bank}
                      type="button"
                      onClick={() => setBankName(bank)}
                      className={`rounded-md border px-2.5 py-1 text-[11px] font-medium transition-colors ${
                        bankName.toLowerCase() === bank.toLowerCase()
                          ? 'border-emerald-600 bg-emerald-50 text-emerald-800'
                          : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      {bank}
                    </button>
                  ))}
                </div>
                <input
                  id="auth-bank"
                  type="text"
                  value={bankName}
                  onChange={(e) => setBankName(e.target.value)}
                  placeholder="Contoh: Bank BCA / Mandiri / DANA"
                  className="w-full rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/15"
                />
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="auth-account-number"
                  className="block text-xs font-semibold text-slate-800"
                >
                  Nomor Rekening
                </label>
                <input
                  id="auth-account-number"
                  type="text"
                  inputMode="numeric"
                  value={accountNumber}
                  onChange={(e) => setAccountNumber(e.target.value)}
                  placeholder="Contoh: 1234567890"
                  className="w-full rounded-lg border border-slate-300 bg-white px-4 py-2.5 font-mono text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/15"
                />
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="auth-account-holder"
                  className="block text-xs font-semibold text-slate-800"
                >
                  Nama Rekening
                </label>
                <input
                  id="auth-account-holder"
                  type="text"
                  value={accountHolderName}
                  onChange={(e) => setAccountHolderName(e.target.value)}
                  placeholder="Nama pemilik rekening"
                  className="w-full rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/15"
                />
              </div>
            </>
          )}

          {errorMsg && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-800"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
              <span>{errorMsg}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full min-h-[44px] rounded-lg bg-emerald-600 px-4 py-2.5 text-sm font-bold text-white transition-colors hover:bg-emerald-700 disabled:opacity-60"
          >
            {submitting
              ? 'Memproses...'
              : mode === 'register'
                ? 'Daftar & Masuk'
                : 'Masuk'}
          </button>
        </form>
      </div>
    </div>
  );
}
