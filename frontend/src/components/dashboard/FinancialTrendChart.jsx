import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis
} from "recharts";
import { pct, rp } from "../../lib/format";
import { Empty } from "../common";

const axisAmount = new Intl.NumberFormat("id-ID", { notation: "compact", maximumFractionDigits: 1 });

export default function FinancialTrendChart({ data, showGrossFee = false, feeRatePct }) {
  if (!data?.some((row) => row.booking || row.insentif)) {
    return <Empty text="Belum ada pencairan atau pembayaran insentif dalam 6 bulan terakhir" />;
  }
  const series = [
    { key: "booking", label: "Pencairan", color: "#351080" },
    ...(showGrossFee ? [{ key: "revenue", label: `Estimasi imbal jasa (${pct(feeRatePct)})`, color: "#64748B" }] : []),
    { key: "insentif", label: "Insentif dibayar", color: "#046C4E" }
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
              width={78}
              tickFormatter={(v) => `Rp${axisAmount.format(v)}`}
              tick={{ fontSize: 11, fill: "#475569" }}
              axisLine={false}
              tickLine={false}
            />
            <Tooltip
              formatter={(val) => rp(val)}
              contentStyle={{ borderRadius: 10, border: "1px solid #cbd5e1", fontSize: 12, boxShadow: "0 2px 6px rgb(23 34 59 / 0.08)" }}
            />
            {series.map((s) => (
              <Bar key={s.key} dataKey={s.key} name={s.label} fill={s.color} radius={[4, 4, 0, 0]} maxBarSize={30} isAnimationActive={false} />
            ))}
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
