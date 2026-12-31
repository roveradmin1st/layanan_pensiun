import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis
} from "recharts";
import { rp } from "../../lib/format";
import { Empty } from "../common";

export default function FinancialTrendChart({ data, showGrossFee = true }) {
  if (!data?.length) return <Empty text="Belum ada data riwayat keuangan" />;
  const series = [
    { key: "booking", label: "Realisasi Booking", color: "#351080" },
    ...(showGrossFee ? [{ key: "revenue", label: "Gross Fee Perusahaan (4%)", color: "#64748B" }] : []),
    { key: "insentif", label: "Insentif Terbayar (PAID)", color: "#046C4E" },
  ];
  return (
    <div className="w-full min-w-0">
      <div className="mb-3 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs font-medium text-slate-700">
        {series.map((s) => (
          <span key={s.key} className="inline-flex items-center gap-2">
            <span className="h-2.5 w-2.5 rounded-sm shrink-0" style={{ backgroundColor: s.color }} />
            <span>{s.label}</span>
          </span>
        ))}
      </div>
      <div className="h-[250px] sm:h-[280px] w-full min-w-0">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} margin={{ left: -10, right: 8, top: 10 }}>
            <CartesianGrid stroke="#E2E8F0" vertical={false} />
            <XAxis dataKey="bulan" tick={{ fontSize: 12, fill: "#475569" }} axisLine={false} tickLine={false} />
            <YAxis
              tickFormatter={(v) => `Rp${Math.round(v / 1000000)}jt`}
              tick={{ fontSize: 11, fill: "#475569" }}
              axisLine={false}
              tickLine={false}
            />
            <Tooltip
              formatter={(val) => rp(val)}
              contentStyle={{ borderRadius: 10, border: "1px solid #cbd5e1", fontSize: 12, boxShadow: "0 2px 6px rgb(23 34 59 / 0.08)" }}
            />
            <Bar dataKey="booking" name="Realisasi Booking" fill="#351080" radius={[4, 4, 0, 0]} maxBarSize={30} isAnimationActive={false} />
            {showGrossFee && (
              <Bar dataKey="revenue" name="Gross Fee Perusahaan (4%)" fill="#64748B" radius={[4, 4, 0, 0]} maxBarSize={30} isAnimationActive={false} />
            )}
            <Bar dataKey="insentif" name="Insentif Terbayar (PAID)" fill="#046C4E" radius={[4, 4, 0, 0]} maxBarSize={30} isAnimationActive={false} />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
