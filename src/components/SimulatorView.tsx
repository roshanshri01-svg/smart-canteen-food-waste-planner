import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  FileText,
  IndianRupee,
  ShieldCheck,
  SlidersHorizontal,
  TrendingDown,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useCanteen } from '../context/useCanteen';
import type { PolicyId } from '../types/canteen';
import {
  estimateUncensoredDemand,
  evaluateQuantityPolicy,
  isStockOutCensored,
} from '../utils/forecastEngine';

const POLICY_META: Array<{
  id: PolicyId;
  title: string;
  tagline: string;
}> = [
  {
    id: 'Conservative',
    title: 'Policy A · Conservative',
    tagline: 'Prioritizes minimal leftover waste & tight perishable exposure',
  },
  {
    id: 'Balanced',
    title: 'Policy B · Balanced Newsvendor',
    tagline: 'Minimizes expected waste cost + lost-sales cost via critical fractile',
  },
  {
    id: 'HighService',
    title: 'Policy C · High-Service',
    tagline: 'Maximizes student availability within NFR-01 shelf-life batch cap',
  },
];

export const SimulatorView: React.FC = () => {
  const { menuItems, records, forecasts, config, updateConfig } = useCanteen();
  const [focusItemId, setFocusItemId] = useState<string>(
    forecasts[3]?.item.item_id || forecasts[0]?.item.item_id || 'ITM-04'
  );

  const horizon = config.planning_horizon_days;

  // Historical Cost Analysis (Waste Cost vs Lost-Sales Cost from ledger)
  const historicalCostSummary = useMemo(() => {
    const valid = records.filter((r) =>
      config.exclude_closure_days ? r.day_type !== 'Closure' : true
    );
    let totalWasteCost = 0;
    let totalLostSalesCost = 0;
    let totalPreparedCost = 0;
    let totalRevenue = 0;

    const byItem = menuItems.map((item) => {
      const recs = valid.filter((r) => r.item_id === item.item_id);
      let wasteUnits = 0;
      let unmetUnits = 0;
      let soldUnits = 0;
      let prepUnits = 0;

      recs.forEach((rec) => {
        prepUnits += rec.units_prepared;
        soldUnits += rec.units_sold;
        wasteUnits += rec.leftover_units;
        if (isStockOutCensored(rec)) {
          const uncensored = estimateUncensoredDemand(rec, config.censoring_uplift_factor);
          unmetUnits += Math.max(0, uncensored - rec.units_sold);
        }
      });

      const wasteCost = Math.round(wasteUnits * item.unit_cost);
      const lostSalesCost = Math.round(
        unmetUnits *
          ((item.selling_price - item.unit_cost) +
            item.shortage_penalty * config.shortage_penalty_multiplier)
      );
      totalWasteCost += wasteCost;
      totalLostSalesCost += lostSalesCost;
      totalPreparedCost += prepUnits * item.unit_cost;
      totalRevenue += soldUnits * item.selling_price;

      return {
        name: item.name.split(' ').slice(0, 2).join(' '),
        wasteCost,
        lostSalesCost,
        wasteUnits,
        unmetUnits,
      };
    });

    return {
      totalWasteCost: Math.round(totalWasteCost),
      totalLostSalesCost: Math.round(totalLostSalesCost),
      combinedImpact: Math.round(totalWasteCost + totalLostSalesCost),
      totalPreparedCost: Math.round(totalPreparedCost),
      totalRevenue: Math.round(totalRevenue),
      byItem,
    };
  }, [
    menuItems,
    records,
    config.exclude_closure_days,
    config.censoring_uplift_factor,
    config.shortage_penalty_multiplier,
  ]);

  // Aggregate 3 policies across all menu items scaled by planning horizon
  const policyAggregates = useMemo(() => {
    return POLICY_META.map((meta) => {
      let totalPrep = 0;
      let wasteCostDaily = 0;
      let lostSalesDaily = 0;
      let serviceSum = 0;
      let cappedCount = 0;

      forecasts.forEach((f) => {
        const evalPolicy = f.policy_breakdown[meta.id];
        totalPrep += evalPolicy.recommended_qty;
        wasteCostDaily += evalPolicy.waste_cost;
        lostSalesDaily += evalPolicy.lost_sales_cost;
        serviceSum += evalPolicy.service_level;
        if (evalPolicy.safety_capped) cappedCount += 1;
      });

      const wasteHorizon = Math.round(wasteCostDaily * horizon);
      const lostHorizon = Math.round(lostSalesDaily * horizon);
      const totalHorizon = wasteHorizon + lostHorizon;
      const avgService = forecasts.length ? (serviceSum / forecasts.length) * 100 : 0;

      return {
        ...meta,
        totalPrep,
        wasteCostDaily,
        lostSalesDaily,
        wasteHorizon,
        lostHorizon,
        totalHorizon,
        avgService: Number(avgService.toFixed(1)),
        cappedCount,
      };
    });
  }, [forecasts, horizon]);

  const policyChartData = policyAggregates.map((p) => ({
    name: p.id,
    'Waste Cost (₹)': p.wasteHorizon,
    'Lost-Sales Cost (₹)': p.lostHorizon,
    'Total Cost (₹)': p.totalHorizon,
  }));

  // Trade-off curve for selected item (AT-03 visual proof)
  const focusForecast = useMemo(
    () => forecasts.find((f) => f.item.item_id === focusItemId) || forecasts[0],
    [forecasts, focusItemId]
  );

  const tradeoffCurveData = useMemo(() => {
    if (!focusForecast) return [];
    const base = Math.max(20, focusForecast.candidate_forecast);
    const points = [];
    const seenQty = new Set<number>();
    for (let mult = 0.65; mult <= 1.36; mult += 0.07) {
      const q = Math.min(
        focusForecast.item.max_safe_batch,
        Math.max(10, Math.round(base * mult))
      );
      if (seenQty.has(q)) continue;
      seenQty.add(q);
      const ev = evaluateQuantityPolicy(
        'Balanced',
        'Sweep',
        '',
        q,
        focusForecast.candidate_forecast,
        focusForecast.std_dev,
        focusForecast.item,
        config.shortage_penalty_multiplier,
        q >= focusForecast.item.max_safe_batch
      );
      points.push({
        qty: q,
        wasteCost: ev.waste_cost,
        lostSalesCost: ev.lost_sales_cost,
        totalCost: ev.total_expected_cost,
      });
    }
    return points;
  }, [focusForecast, config.shortage_penalty_multiplier]);

  return (
    <div className="space-y-6">
      {/* Interactive Penalty & Horizon Controls (AT-03 & NFR-02) */}
      <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <SlidersHorizontal className="h-4.5 w-4.5 text-[#10B981]" />
              <h2 className="text-base font-semibold text-[#0B1F2A]">
                Shortage Penalty & Time Horizon Controls (AT-03 · NFR-02)
              </h2>
            </div>
            <p className="text-xs text-slate-500">
              Vary shortage penalty multiplier to inspect optimal prep quantity shifts and expected waste vs lost-sales trade-offs.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Clock className="h-4 w-4 text-slate-400" />
            <span className="text-xs font-medium text-slate-600">Horizon:</span>
            {([1, 7, 30] as const).map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => updateConfig({ planning_horizon_days: d })}
                className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
                  horizon === d
                    ? 'bg-[#0B1F2A] text-white'
                    : 'border border-slate-200 bg-[#F8FAFC] text-slate-600 hover:text-[#0B1F2A]'
                }`}
              >
                {d} {d === 1 ? 'Day' : 'Days'}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <div className="rounded-xl border border-slate-200 bg-[#F8FAFC] p-4">
            <div className="flex items-center justify-between text-xs font-semibold">
              <span className="text-[#0B1F2A]">Shortage Penalty Multiplier (Mentor Control)</span>
              <span className="rounded-md bg-[#0B1F2A] px-2 py-0.5 font-mono text-emerald-400">
                {config.shortage_penalty_multiplier.toFixed(2)}×
              </span>
            </div>
            <input
              type="range"
              min={0.5}
              max={2.5}
              step={0.1}
              value={config.shortage_penalty_multiplier}
              onChange={(e) =>
                updateConfig({ shortage_penalty_multiplier: Number(e.target.value) })
              }
              className="mt-3 w-full accent-[#10B981]"
              aria-label="Shortage penalty multiplier"
            />
            <div className="mt-1.5 flex justify-between text-[11px] text-slate-500">
              <span>0.5× (Tolerate Stock-Outs)</span>
              <span>1.0× (Baseline)</span>
              <span>2.5× (Strict Availability)</span>
            </div>
          </div>

          {/* NFR-02 Explicit Assumptions Box */}
          <div className="rounded-xl border border-emerald-200 bg-emerald-50/50 p-4 text-xs text-slate-700">
            <div className="flex items-center gap-2 font-semibold text-[#0B1F2A]">
              <FileText className="h-4 w-4 text-[#10B981]" />
              <span>Declared Cost Assumptions & Time Horizon (NFR-02)</span>
            </div>
            <ul className="mt-2 space-y-1 text-[11px] leading-relaxed">
              <li>
                • <span className="font-semibold">Time Horizon:</span> {horizon}-day projected cost
                window starting <span className="font-mono">{config.target_date}</span>.
              </li>
              <li>
                • <span className="font-semibold">Waste Cost (C₀):</span> 100% of item unit
                preparation cost (zero overnight salvage due to perishability).
              </li>
              <li>
                • <span className="font-semibold">Lost-Sales Cost (Cᵤ):</span> Unit gross margin +
                (item goodwill penalty × {config.shortage_penalty_multiplier.toFixed(2)}).
              </li>
              <li>
                • <span className="font-semibold">Safety Constraint (NFR-01):</span> Prep capped at
                item holding capacity (`max_safe_batch`) for shelf-life compliance.
              </li>
            </ul>
          </div>
        </div>
      </div>

      {/* Three Policies Comparison Cards (FR-04) */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        {policyAggregates.map((p) => {
          const isSelected = config.selected_policy === p.id;
          return (
            <div
              key={p.id}
              onClick={() => updateConfig({ selected_policy: p.id })}
              className={`cursor-pointer rounded-2xl border p-5 transition ${
                isSelected
                  ? 'border-[#10B981] bg-white ring-2 ring-[#10B981]/20 shadow-sm'
                  : 'border-slate-200/80 bg-white hover:border-slate-300 shadow-xs'
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h3 className="text-sm font-bold text-[#0B1F2A]">{p.title}</h3>
                  <p className="mt-0.5 text-xs text-slate-500">{p.tagline}</p>
                </div>
                {isSelected && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-800">
                    <CheckCircle2 className="h-3 w-3" /> Active
                  </span>
                )}
              </div>

              <div className="mt-4 grid grid-cols-2 gap-3 rounded-xl bg-[#F8FAFC] p-3 text-xs">
                <div>
                  <span className="text-[11px] text-slate-500">Daily Prep Qty</span>
                  <div className="font-mono text-base font-bold text-[#0B1F2A] tabular-nums">
                    {p.totalPrep} u
                  </div>
                </div>
                <div>
                  <span className="text-[11px] text-slate-500">Avg Service Level</span>
                  <div className="font-mono text-base font-bold text-[#10B981] tabular-nums">
                    {p.avgService}%
                  </div>
                </div>
                <div>
                  <span className="text-[11px] text-slate-500">Waste ({horizon}d)</span>
                  <div className="font-mono font-semibold text-amber-700 tabular-nums">
                    ₹{p.wasteHorizon.toLocaleString()}
                  </div>
                </div>
                <div>
                  <span className="text-[11px] text-slate-500">Lost Sales ({horizon}d)</span>
                  <div className="font-mono font-semibold text-[#0B1F2A] tabular-nums">
                    ₹{p.lostHorizon.toLocaleString()}
                  </div>
                </div>
              </div>

              <div className="mt-3 flex items-center justify-between text-xs">
                <span className="font-medium text-slate-500">
                  Total Expected Cost ({horizon}d):
                </span>
                <span className="font-mono text-sm font-bold text-[#0B1F2A] tabular-nums">
                  ₹{p.totalHorizon.toLocaleString()}
                </span>
              </div>
            </div>
          );
        })}
      </div>

      {/* Charts: 3-Policy Cost Breakdown & Item Cost Trade-off Curve */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs">
          <h3 className="text-base font-semibold text-[#0B1F2A]">
            Policy Cost Simulation ({horizon}-Day Horizon)
          </h3>
          <p className="mb-4 text-xs text-slate-500">
            Comparing expected waste cost vs lost-sales penalty across all 3 policies
          </p>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={policyChartData} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis dataKey="name" tick={{ fontSize: 12, fill: '#475569' }} />
                <YAxis tick={{ fontSize: 11, fill: '#64748B' }} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#0B1F2A',
                    border: 'none',
                    borderRadius: '10px',
                    color: '#F8FAFC',
                    fontSize: '12px',
                  }}
                />
                <Legend wrapperStyle={{ fontSize: '12px' }} />
                <Bar dataKey="Waste Cost (₹)" fill="#F59E0B" radius={[4, 4, 0, 0]} />
                <Bar dataKey="Lost-Sales Cost (₹)" fill="#0B1F2A" radius={[4, 4, 0, 0]} />
                <Bar dataKey="Total Cost (₹)" fill="#10B981" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Item Cost vs Prep Quantity Trade-off Curve */}
        <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-base font-semibold text-[#0B1F2A]">
                Quantity vs Expected Cost Trade-Off
              </h3>
              <p className="text-xs text-slate-500">
                U-curve showing daily cost impact as prep quantity scales (capped at NFR-01 max batch)
              </p>
            </div>
            <select
              value={focusItemId}
              onChange={(e) => setFocusItemId(e.target.value)}
              className="rounded-xl border border-slate-200 bg-[#F8FAFC] px-3 py-1.5 text-xs font-medium text-[#0B1F2A] outline-none focus:border-[#10B981]"
              aria-label="Select item for cost curve"
            >
              {forecasts.map((f) => (
                <option key={f.item.item_id} value={f.item.item_id}>
                  {f.item.name}
                </option>
              ))}
            </select>
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={tradeoffCurveData} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis
                  dataKey="qty"
                  tick={{ fontSize: 11, fill: '#475569' }}
                  label={{ value: 'Prep Qty (units)', position: 'insideBottom', offset: -2, fontSize: 11 }}
                />
                <YAxis tick={{ fontSize: 11, fill: '#64748B' }} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#0B1F2A',
                    border: 'none',
                    borderRadius: '10px',
                    color: '#F8FAFC',
                    fontSize: '12px',
                  }}
                />
                <Legend wrapperStyle={{ fontSize: '12px' }} />
                <Line
                  type="monotone"
                  dataKey="wasteCost"
                  name="Waste Cost (₹)"
                  stroke="#F59E0B"
                  strokeWidth={2}
                  dot={{ r: 3 }}
                />
                <Line
                  type="monotone"
                  dataKey="lostSalesCost"
                  name="Lost-Sales Cost (₹)"
                  stroke="#0B1F2A"
                  strokeWidth={2}
                  dot={{ r: 3 }}
                />
                <Line
                  type="monotone"
                  dataKey="totalCost"
                  name="Total Expected Cost (₹)"
                  stroke="#10B981"
                  strokeWidth={2.5}
                  dot={{ r: 3.5 }}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Historical Cost Analysis Summary & Per-Item Chart */}
      <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <TrendingDown className="h-4.5 w-4.5 text-[#10B981]" />
              <h2 className="text-base font-semibold text-[#0B1F2A]">
                Historical Cost Analysis: Waste Cost vs Lost Sales
              </h2>
            </div>
            <p className="text-xs text-slate-500">
              Realized leftover disposal cost alongside estimated lost-sales penalty across recorded canteen service days
            </p>
          </div>
          <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-[#0B1F2A]">
            Combined Loss: ₹{historicalCostSummary.combinedImpact.toLocaleString()}
          </span>
        </div>

        <div className="mb-5 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4 text-xs">
          <div className="rounded-xl border border-slate-200 bg-[#F8FAFC] p-3.5">
            <div className="text-slate-500">Total Revenue (Sold)</div>
            <div className="mt-1 font-mono text-lg font-bold text-[#10B981] tabular-nums">
              ₹{historicalCostSummary.totalRevenue.toLocaleString()}
            </div>
          </div>
          <div className="rounded-xl border border-slate-200 bg-[#F8FAFC] p-3.5">
            <div className="text-slate-500">Total Prep Cost</div>
            <div className="mt-1 font-mono text-lg font-bold text-[#0B1F2A] tabular-nums">
              ₹{historicalCostSummary.totalPreparedCost.toLocaleString()}
            </div>
          </div>
          <div className="rounded-xl border border-amber-200 bg-amber-50/50 p-3.5">
            <div className="text-slate-600">Food Waste Cost</div>
            <div className="mt-1 font-mono text-lg font-bold text-amber-800 tabular-nums">
              ₹{historicalCostSummary.totalWasteCost.toLocaleString()}
            </div>
          </div>
          <div className="rounded-xl border border-slate-200 bg-[#F8FAFC] p-3.5">
            <div className="text-slate-500">Est. Lost-Sales Cost</div>
            <div className="mt-1 font-mono text-lg font-bold text-[#0B1F2A] tabular-nums">
              ₹{historicalCostSummary.totalLostSalesCost.toLocaleString()}
            </div>
          </div>
        </div>

        <div className="h-60 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={historicalCostSummary.byItem}
              margin={{ top: 8, right: 12, left: 0, bottom: 0 }}
            >
              <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
              <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#475569' }} />
              <YAxis tick={{ fontSize: 11, fill: '#64748B' }} />
              <Tooltip
                contentStyle={{
                  backgroundColor: '#0B1F2A',
                  border: 'none',
                  borderRadius: '10px',
                  color: '#F8FAFC',
                  fontSize: '12px',
                }}
              />
              <Legend wrapperStyle={{ fontSize: '12px' }} />
              <Bar dataKey="wasteCost" name="Food Waste Cost (₹)" fill="#F59E0B" radius={[4, 4, 0, 0]} />
              <Bar
                dataKey="lostSalesCost"
                name="Est. Lost-Sales Cost (₹)"
                fill="#0B1F2A"
                radius={[4, 4, 0, 0]}
              />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Item-wise Cost Matrix & Policy Quantities Table */}
      <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs">
        <div className="mb-4 flex items-center justify-between">
          <div>
            <h3 className="text-base font-semibold text-[#0B1F2A]">
              Per-Item Cost Matrix & 3-Policy Recommendations
            </h3>
            <p className="text-xs text-slate-500">
              Critical fractile and daily expected costs under penalty multiplier {config.shortage_penalty_multiplier.toFixed(2)}×
            </p>
          </div>
          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700">
            <IndianRupee className="h-3.5 w-3.5" /> Currency: INR (₹)
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                <th className="py-2.5 pr-4">Item</th>
                <th className="py-2.5 pr-4 text-right">Unit Cost / Price</th>
                <th className="py-2.5 pr-4 text-right">Eff. Shortage Cost</th>
                <th className="py-2.5 pr-4 text-right">Crit. Fractile</th>
                <th className="py-2.5 pr-4 text-right">Conservative</th>
                <th className="py-2.5 pr-4 text-right">Balanced</th>
                <th className="py-2.5 pr-4 text-right">High-Service</th>
                <th className="py-2.5 text-right">Active Daily Cost</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {forecasts.map((f) => {
                const effShortage = Math.round(
                  (f.item.selling_price - f.item.unit_cost) +
                    f.item.shortage_penalty * config.shortage_penalty_multiplier
                );
                return (
                  <tr key={f.item.item_id} className="hover:bg-slate-50/70">
                    <td className="py-3 pr-4">
                      <div className="font-semibold text-[#0B1F2A]">{f.item.name}</div>
                      <div className="text-[11px] text-slate-500 flex items-center gap-1">
                        <ShieldCheck className="h-3 w-3 text-[#10B981]" />
                        Cap: {f.item.max_safe_batch} u ({f.item.shelf_life_hours}h)
                      </div>
                    </td>
                    <td className="py-3 pr-4 text-right font-mono tabular-nums">
                      ₹{f.item.unit_cost} / ₹{f.item.selling_price}
                    </td>
                    <td className="py-3 pr-4 text-right font-mono text-amber-700 tabular-nums">
                      ₹{effShortage}
                    </td>
                    <td className="py-3 pr-4 text-right font-mono font-semibold tabular-nums">
                      {(f.critical_fractile * 100).toFixed(0)}%
                    </td>
                    <td className="py-3 pr-4 text-right font-mono tabular-nums">
                      {f.policy_breakdown.Conservative.recommended_qty} u
                    </td>
                    <td className="py-3 pr-4 text-right font-mono font-bold text-[#10B981] tabular-nums">
                      {f.policy_breakdown.Balanced.recommended_qty} u
                    </td>
                    <td className="py-3 pr-4 text-right font-mono tabular-nums">
                      {f.policy_breakdown.HighService.recommended_qty} u
                    </td>
                    <td className="py-3 text-right font-mono font-semibold text-[#0B1F2A] tabular-nums">
                      ₹{f.active_evaluation.total_expected_cost}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
