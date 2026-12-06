import { useMemo, useState } from 'react';
import { Search, X } from 'lucide-react';
import { LedgerEntry, LedgerEntryType } from '../types';
import { formatDateTimeId, formatRupiah } from '../utils/format';

interface HistoryLedgerProps {
  history: LedgerEntry[];
  onBackToArena: () => void;
}

type FilterType = 'ALL' | LedgerEntryType;

const FILTER_TABS: { id: FilterType; label: string }[] = [
  { id: 'ALL', label: 'Semua' },
  { id: 'DAILY_FEE', label: 'Wajib Harian' },
  { id: 'CLAIM', label: 'Klaim Siklus' },
  { id: 'TOPUP', label: 'Top Up QRIS' },
  { id: 'WITHDRAW', label: 'Penarikan' },
];

export function HistoryLedger({ history, onBackToArena }: HistoryLedgerProps) {
  const [filter, setFilter] = useState<FilterType>('ALL');
  const [query, setQuery] = useState('');
  const [selectedProofEntry, setSelectedProofEntry] = useState<LedgerEntry | null>(null);

  const filteredRows = useMemo(() => {
    const q = query.trim().toLowerCase();
    return history.filter((item) => {
      if (filter !== 'ALL' && item.type !== filter) return false;
      if (!q) return true;
      return (
        item.title.toLowerCase().includes(q) ||
        item.detail.toLowerCase().includes(q) ||
        item.referenceCode.toLowerCase().includes(q) ||
        (item.senderName ?? '').toLowerCase().includes(q)
      );
    });
  }, [history, filter, query]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 border-b border-slate-200 pb-6 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-1.5">
          <p className="text-xs font-medium text-slate-500">
            Total catatan: <span className="font-mono font-semibold tabular-nums text-slate-700">{history.length}</span> transaksi
          </p>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
            Riwayat Transaksi & Bukti Pembayaran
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

      {/* Filter & Search Toolbar */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="inline-flex flex-wrap items-center gap-1 rounded-lg bg-slate-100 p-1 self-start">
          {FILTER_TABS.map((tab) => {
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
              </button>
            );
          })}
        </div>

        <div className="relative w-full sm:w-72">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Cari kode, nama, atau keterangan..."
            className="w-full rounded-lg border border-slate-200 bg-white py-2 pl-9 pr-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none"
          />
        </div>
      </div>

      {/* Ledger Table or Empty State */}
      {filteredRows.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-slate-200 bg-white px-6 py-14 text-center">
          <p className="font-display text-base font-bold text-slate-900">
            {history.length === 0 ? 'Belum ada riwayat transaksi' : 'Tidak ada transaksi yang cocok'}
          </p>
          <p className="mt-1.5 max-w-md text-xs leading-relaxed text-slate-600">
            {history.length === 0
              ? 'Lakukan pembayaran wajib harian Rp 20.000 via QRIS dan selesaikan 5 kali klik untuk mencatat transaksi pertama Anda.'
              : 'Coba ubah filter kategori atau hapus kata kunci pencarian Anda.'}
          </p>
          <button
            type="button"
            onClick={() => {
              if (history.length === 0) {
                onBackToArena();
              } else {
                setFilter('ALL');
                setQuery('');
              }
            }}
            className="mt-5 min-h-[40px] rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white whitespace-nowrap transition-colors hover:bg-emerald-700"
          >
            {history.length === 0 ? 'Kembali ke Arena Klik' : 'Tampilkan Semua'}
          </button>
        </div>
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 text-slate-500">
                <th className="px-4 py-3 font-semibold whitespace-nowrap">Kode</th>
                <th className="px-4 py-3 font-semibold whitespace-nowrap">Aktivitas</th>
                <th className="px-4 py-3 font-semibold whitespace-nowrap">Keterangan</th>
                <th className="px-4 py-3 font-semibold whitespace-nowrap">Waktu</th>
                <th className="px-4 py-3 font-semibold whitespace-nowrap">Bukti</th>
                <th className="px-4 py-3 text-right font-semibold whitespace-nowrap">Nominal</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredRows.map((row) => {
                const isCredit = row.type === 'CLAIM' || row.type === 'TOPUP';
                return (
                  <tr key={row.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3 font-mono font-medium text-slate-600 whitespace-nowrap">
                      {row.referenceCode}
                    </td>
                    <td className="px-4 py-3 font-semibold text-slate-900 whitespace-nowrap">
                      {row.title}
                    </td>
                    <td className="px-4 py-3 text-slate-600 max-w-xs truncate">
                      {row.senderName
                        ? `${row.detail} · ${row.senderName}`
                        : row.detail}
                    </td>
                    <td className="px-4 py-3 font-mono tabular-nums text-slate-500 whitespace-nowrap">
                      {formatDateTimeId(row.createdAt)}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <div className="flex items-center gap-2">
                        <span
                          className={`font-semibold ${
                            row.status === 'Menunggu Verifikasi'
                              ? 'text-amber-700'
                              : row.status === 'Ditolak'
                                ? 'text-red-700'
                                : 'text-emerald-700'
                          }`}
                        >
                          {row.status}
                        </span>
                        {row.proofImageUrl && (
                          <button
                            type="button"
                            onClick={() => setSelectedProofEntry(row)}
                            className="font-semibold text-slate-700 hover:text-slate-900 underline underline-offset-2"
                          >
                            Lihat Bukti
                          </button>
                        )}
                      </div>
                    </td>
                    <td
                      className={`px-4 py-3 text-right font-mono font-bold tabular-nums whitespace-nowrap ${
                        isCredit ? 'text-emerald-700' : 'text-slate-900'
                      }`}
                    >
                      {isCredit ? '+' : '-'}{formatRupiah(row.amountIdr)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* Modal Pratinjau Bukti Pembayaran */}
      {selectedProofEntry && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Detail Bukti Transaksi Pembayaran"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4"
        >
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6">
            <div className="flex items-start justify-between gap-4 border-b border-slate-100 pb-3">
              <div>
                <h2 className="font-display text-base font-bold text-slate-900">
                  Bukti Transaksi Pembayaran
                </h2>
                <p className="mt-0.5 font-mono text-xs text-slate-500">
                  {selectedProofEntry.referenceCode} · {formatDateTimeId(selectedProofEntry.createdAt)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedProofEntry(null)}
                aria-label="Tutup detail bukti"
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <dl className="mt-4 divide-y divide-slate-100 text-xs">
              <div className="flex justify-between py-2">
                <dt className="text-slate-500">Aktivitas</dt>
                <dd className="font-semibold text-slate-900">{selectedProofEntry.title}</dd>
              </div>
              {selectedProofEntry.senderName && (
                <div className="flex justify-between py-2">
                  <dt className="text-slate-500">Atas Nama</dt>
                  <dd className="font-semibold text-slate-900">{selectedProofEntry.senderName}</dd>
                </div>
              )}
              <div className="flex justify-between py-2">
                <dt className="text-slate-500">Nominal</dt>
                <dd className="font-mono font-bold tabular-nums text-emerald-700">
                  {formatRupiah(selectedProofEntry.amountIdr)}
                </dd>
              </div>
            </dl>

            {selectedProofEntry.proofImageUrl && (
              <div className="mt-4">
                <img
                  src={selectedProofEntry.proofImageUrl}
                  alt={`Bukti transaksi ${selectedProofEntry.referenceCode}`}
                  className="max-h-72 w-full rounded-xl border border-slate-200 bg-slate-50 object-contain"
                />
              </div>
            )}

            <button
              type="button"
              onClick={() => setSelectedProofEntry(null)}
              className="mt-5 w-full min-h-[40px] rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800"
            >
              Tutup
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
