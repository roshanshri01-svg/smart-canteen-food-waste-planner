import React, { useState } from 'react';
import {
  AlertTriangle,
  Calendar,
  Check,
  CloudRain,
  Edit3,
  Plus,
  RotateCcw,
  ShieldAlert,
  Sparkles,
  Sun,
  Trash2,
  X,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useCanteen } from '../context/useCanteen';
import type { DayType, EventFlag, MealSlot, WeatherCondition } from '../types/canteen';

export const ForecastingView: React.FC = () => {
  const {
    forecasts,
    config,
    plannedEvents,
    overrides,
    updateConfig,
    setManagerOverride,
    clearManagerOverride,
    clearAllOverrides,
    toggleEventStatus,
    addPlannedEvent,
    deletePlannedEvent,
  } = useCanteen();

  // Inline Manager Override state
  const [editingItemId, setEditingItemId] = useState<string | null>(null);
  const [overrideInput, setOverrideInput] = useState<string>('');
  const [overrideReason, setOverrideReason] = useState<string>('');
  const [overrideError, setOverrideError] = useState<string>('');

  // Add Planned Event state
  const [showEventForm, setShowEventForm] = useState(false);
  const [eventTitle, setEventTitle] = useState('');
  const [eventDate, setEventDate] = useState(config.target_date);
  const [eventFlag, setEventFlag] = useState<Exclude<EventFlag, 'None'>>('GuestLecture');
  const [eventBoost, setEventBoost] = useState('20');
  const [eventSlots, setEventSlots] = useState<MealSlot[]>(['Lunch', 'Snacks']);
  const [eventFormError, setEventFormError] = useState('');

  const startEditOverride = (itemId: string, currentQty: number, existingReason?: string) => {
    setEditingItemId(itemId);
    setOverrideInput(String(currentQty));
    setOverrideReason(existingReason || '');
    setOverrideError('');
  };

  const handleSaveOverride = (itemId: string, maxSafeBatch: number) => {
    const parsed = Number(overrideInput);
    if (!Number.isFinite(parsed) || !Number.isInteger(parsed) || parsed < 0) {
      setOverrideError('Enter a valid non-negative whole number.');
      return;
    }
    if (parsed > maxSafeBatch) {
      setOverrideError(
        `NFR-01 Block: Cannot exceed ${maxSafeBatch} units shelf-life holding capacity in a single batch.`
      );
      return;
    }
    if (overrideReason.trim().length < 3) {
      setOverrideError('Provide a brief manager reason (min 3 characters).');
      return;
    }
    setManagerOverride(itemId, parsed, overrideReason.trim());
    setEditingItemId(null);
    setOverrideError('');
  };

  const handleCreateEvent = (e: React.FormEvent) => {
    e.preventDefault();
    if (eventTitle.trim().length < 3) {
      setEventFormError('Event title must be at least 3 characters.');
      return;
    }
    if (!eventDate) {
      setEventFormError('Select a valid event date.');
      return;
    }
    const boost = Number(eventBoost);
    if (!Number.isFinite(boost) || boost < 1 || boost > 150) {
      setEventFormError('Boost percentage must be between 1 and 150.');
      return;
    }
    if (eventSlots.length === 0) {
      setEventFormError('Select at least one meal slot.');
      return;
    }
    addPlannedEvent({
      title: eventTitle.trim(),
      event_date: eventDate,
      event_flag: eventFlag,
      expected_boost_pct: boost,
      status: 'Active',
      affected_slots: eventSlots,
      notes: `Added manually (+${boost}% expected footfall).`,
    });
    setEventTitle('');
    setEventFormError('');
    setShowEventForm(false);
  };

  const toggleSlotChoice = (slot: MealSlot) => {
    setEventSlots((prev) =>
      prev.includes(slot) ? prev.filter((s) => s !== slot) : [...prev, slot]
    );
  };

  const chartData = forecasts.map((f) => ({
    name: f.item.name.split(' ').slice(0, 2).join(' '),
    baseline: f.baseline_forecast,
    candidate: f.candidate_forecast,
    planned: f.effective_qty,
  }));

  const totalRecommended = forecasts.reduce((s, f) => s + f.recommended_qty, 0);
  const totalEffective = forecasts.reduce((s, f) => s + f.effective_qty, 0);
  const activeEventsToday = plannedEvents.filter(
    (e) => e.event_date === config.target_date && e.status === 'Active'
  );

  return (
    <div className="space-y-6">
      {/* Scenario & Seasonal Controls */}
      <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-[#0B1F2A]">
              Seasonal, Weather & Service Scenario Controls
            </h2>
            <p className="text-xs text-slate-500">
              Adjust next-service conditions to inspect item-wise demand & uncertainty intervals (FR-02, FR-05, NFR-03)
            </p>
          </div>
          <div className="flex items-center gap-3">
            <label className="flex cursor-pointer items-center gap-2 rounded-xl border border-slate-200 bg-[#F8FAFC] px-3 py-1.5 text-xs font-medium text-[#0B1F2A]">
              <input
                type="checkbox"
                checked={config.exclude_closure_days}
                onChange={(e) => updateConfig({ exclude_closure_days: e.target.checked })}
                className="h-3.5 w-3.5 accent-[#10B981]"
              />
              Exclude Closure Days (NFR-03)
            </label>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-600">
              Target Forecast Date
            </label>
            <div className="relative">
              <Calendar className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
              <input
                type="date"
                value={config.target_date}
                onChange={(e) => updateConfig({ target_date: e.target.value })}
                className="w-full rounded-xl border border-slate-200 bg-[#F8FAFC] py-2 pl-9 pr-3 text-xs font-medium text-[#0B1F2A] outline-none focus:border-[#10B981]"
              />
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-600">
              Campus Day Type
            </label>
            <select
              value={config.day_type}
              onChange={(e) => updateConfig({ day_type: e.target.value as DayType })}
              className="w-full rounded-xl border border-slate-200 bg-[#F8FAFC] px-3 py-2 text-xs font-medium text-[#0B1F2A] outline-none focus:border-[#10B981]"
            >
              <option value="Regular">Regular Academic Day</option>
              <option value="Exam">Exam Schedule</option>
              <option value="Weekend">Weekend</option>
              <option value="Holiday">Campus Holiday</option>
              <option value="Closure">Closure Day (Zero Prep)</option>
            </select>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-600">
              Expected Weather
            </label>
            <div className="grid grid-cols-4 gap-1 rounded-xl border border-slate-200 bg-[#F8FAFC] p-1">
              {(['Pleasant', 'Clear', 'Rainy', 'Hot'] as WeatherCondition[]).map((w) => (
                <button
                  key={w}
                  type="button"
                  onClick={() => updateConfig({ weather: w })}
                  className={`flex items-center justify-center gap-1 rounded-lg py-1 text-[11px] font-medium transition ${
                    config.weather === w
                      ? 'bg-[#0B1F2A] text-white shadow-xs'
                      : 'text-slate-600 hover:text-[#0B1F2A]'
                  }`}
                >
                  {w === 'Rainy' && <CloudRain className="h-3 w-3" />}
                  {w === 'Hot' && <Sun className="h-3 w-3" />}
                  <span>{w}</span>
                </button>
              ))}
            </div>
          </div>

          <div>
            <div className="mb-1.5 flex items-center justify-between text-xs font-semibold text-slate-600">
              <span>Censoring Uplift (FR-03)</span>
              <span className="font-mono text-[#10B981]">
                +{Math.round(config.censoring_uplift_factor * 100)}%
              </span>
            </div>
            <input
              type="range"
              min={0.05}
              max={0.35}
              step={0.05}
              value={config.censoring_uplift_factor}
              onChange={(e) =>
                updateConfig({ censoring_uplift_factor: Number(e.target.value) })
              }
              className="mt-2 w-full accent-[#10B981]"
            />
            <div className="flex justify-between text-[10px] text-slate-400">
              <span>+5% conservative</span>
              <span>+35% early sellout</span>
            </div>
          </div>
        </div>
      </div>

      {/* Planned Events & AT-02 Cancellation Simulator */}
      <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <Sparkles className="h-4.5 w-4.5 text-[#10B981]" />
              <h2 className="text-base font-semibold text-[#0B1F2A]">
                Event-Based Demand Prediction Calendar
              </h2>
            </div>
            <p className="text-xs text-slate-500">
              Toggle an event to Cancelled (Acceptance Test AT-02) to observe immediate prep quantity recalculation.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowEventForm((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#0B1F2A] px-3 py-2 text-xs font-semibold text-white transition hover:bg-[#132F3F]"
          >
            <Plus className="h-3.5 w-3.5" />
            Add Planned Event
          </button>
        </div>

        {showEventForm && (
          <form
            onSubmit={handleCreateEvent}
            className="mb-4 rounded-xl border border-slate-200 bg-[#F8FAFC] p-4 space-y-3"
          >
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <input
                type="text"
                placeholder="Event title (e.g. Coding Hackathon)"
                value={eventTitle}
                onChange={(e) => setEventTitle(e.target.value)}
                className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs outline-none focus:border-[#10B981]"
              />
              <input
                type="date"
                value={eventDate}
                onChange={(e) => setEventDate(e.target.value)}
                className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs outline-none focus:border-[#10B981]"
              />
              <select
                value={eventFlag}
                onChange={(e) => setEventFlag(e.target.value as Exclude<EventFlag, 'None'>)}
                className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs outline-none focus:border-[#10B981]"
              >
                <option value="TechFest">TechFest (+38%)</option>
                <option value="SportsMeet">SportsMeet (+30%)</option>
                <option value="GuestLecture">GuestLecture (+18–24%)</option>
                <option value="ExamPrep">ExamPrep (+6%)</option>
              </select>
              <input
                type="number"
                min={1}
                max={150}
                value={eventBoost}
                onChange={(e) => setEventBoost(e.target.value)}
                placeholder="Expected boost %"
                className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs outline-none focus:border-[#10B981]"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-xs">
                <span className="font-medium text-slate-600">Affected Slots:</span>
                {(['Breakfast', 'Lunch', 'Snacks'] as MealSlot[]).map((slot) => (
                  <button
                    key={slot}
                    type="button"
                    onClick={() => toggleSlotChoice(slot)}
                    className={`rounded-lg px-2.5 py-1 text-xs font-medium border ${
                      eventSlots.includes(slot)
                        ? 'border-[#10B981] bg-emerald-50 text-emerald-800'
                        : 'border-slate-200 bg-white text-slate-500'
                    }`}
                  >
                    {slot}
                  </button>
                ))}
              </div>
              <div className="flex items-center gap-2">
                {eventFormError && <span className="text-xs text-amber-700">{eventFormError}</span>}
                <button
                  type="button"
                  onClick={() => setShowEventForm(false)}
                  className="rounded-lg px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-200"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-[#10B981] px-3.5 py-1.5 text-xs font-semibold text-[#0B1F2A] hover:bg-emerald-400"
                >
                  Save Event
                </button>
              </div>
            </div>
          </form>
        )}

        <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
          {plannedEvents.map((ev) => {
            const isTargetDay = ev.event_date === config.target_date;
            const isActive = ev.status === 'Active';
            return (
              <div
                key={ev.id}
                className={`flex flex-col justify-between rounded-xl border p-4 transition ${
                  isTargetDay && isActive
                    ? 'border-[#10B981] bg-emerald-50/40'
                    : isActive
                      ? 'border-slate-200 bg-white'
                      : 'border-amber-200 bg-amber-50/30 opacity-85'
                }`}
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <span className="font-mono text-[11px] font-semibold text-slate-500">
                        {ev.event_date} · {ev.event_flag}
                      </span>
                      <h3 className="mt-0.5 text-sm font-semibold text-[#0B1F2A]">{ev.title}</h3>
                    </div>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                        isActive
                          ? 'bg-emerald-100 text-emerald-800'
                          : 'bg-amber-100 text-amber-800'
                      }`}
                    >
                      {ev.status}
                    </span>
                  </div>
                  <p className="mt-1.5 text-xs text-slate-600">{ev.notes}</p>
                  <div className="mt-2 flex flex-wrap gap-1">
                    {ev.affected_slots.map((s) => (
                      <span
                        key={s}
                        className="rounded-md bg-slate-100 px-2 py-0.5 text-[10px] font-medium text-slate-600"
                      >
                        {s}
                      </span>
                    ))}
                  </div>
                </div>

                <div className="mt-3 flex items-center justify-between border-t border-slate-200/70 pt-3">
                  <span className="text-xs font-medium text-slate-600">
                    {isTargetDay ? 'Impacts Current Forecast' : 'Scheduled Future'}
                  </span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => toggleEventStatus(ev.id)}
                      className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                        isActive
                          ? 'border border-amber-300 bg-amber-50 text-amber-800 hover:bg-amber-100'
                          : 'bg-[#10B981] text-[#0B1F2A] hover:bg-emerald-400'
                      }`}
                    >
                      {isActive ? 'Cancel Event (AT-02)' : 'Restore Event'}
                    </button>
                    <button
                      type="button"
                      onClick={() => deletePlannedEvent(ev.id)}
                      title="Remove event"
                      aria-label={`Delete event ${ev.title}`}
                      className="rounded-lg border border-slate-200 p-1.5 text-slate-400 transition hover:border-amber-300 hover:bg-amber-50 hover:text-amber-800"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Baseline vs Candidate Forecast Comparison Chart */}
      <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold text-[#0B1F2A]">
              Rolling Baseline vs Censoring-Aware Candidate Model
            </h2>
            <p className="text-xs text-slate-500">
              {activeEventsToday.length > 0
                ? `Active event factor applied (${activeEventsToday[0].title}) for ${config.target_date}`
                : `No active event on ${config.target_date} — baseline seasonal & weather factors applied`}
            </p>
          </div>
          <div className="flex items-center gap-4 text-xs">
            <div>
              <span className="text-slate-500">Model Total Prep: </span>
              <span className="font-mono font-bold text-[#0B1F2A] tabular-nums">
                {totalRecommended} units
              </span>
            </div>
            <div>
              <span className="text-slate-500">Effective Plan (w/ Overrides): </span>
              <span className="font-mono font-bold text-[#10B981] tabular-nums">
                {totalEffective} units
              </span>
            </div>
          </div>
        </div>

        <div className="h-72 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={chartData} margin={{ top: 8, right: 12, left: -12, bottom: 0 }}>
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
              <Bar
                dataKey="baseline"
                name="Naive Rolling Baseline"
                fill="#94A3B8"
                radius={[4, 4, 0, 0]}
              />
              <Bar
                dataKey="candidate"
                name="ML Candidate Forecast (P50)"
                fill="#0B1F2A"
                radius={[4, 4, 0, 0]}
              />
              <Bar
                dataKey="planned"
                name="Recommended / Override Prep"
                fill="#10B981"
                radius={[4, 4, 0, 0]}
              />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Item-wise Forecast, Censoring Proof & Manager Override Table (FR-03, FR-05, NFR-01) */}
      <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold text-[#0B1F2A]">
              Item-Wise Forecast, Uncertainty & Manager Override (FR-05)
            </h2>
            <p className="text-xs text-slate-500">
              Censored items (AT-01) adjust observed sales upward. Overrides validate strictly against NFR-01 shelf-life batch limits.
            </p>
          </div>
          {Object.keys(overrides).length > 0 && (
            <button
              type="button"
              onClick={clearAllOverrides}
              className="inline-flex items-center gap-1.5 rounded-xl border border-amber-300 bg-amber-50 px-3 py-1.5 text-xs font-semibold text-amber-900 transition hover:bg-amber-100"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Reset All Overrides ({Object.keys(overrides).length})
            </button>
          )}
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                <th className="py-2.5 pr-4">Menu Item</th>
                <th className="py-2.5 pr-4 text-right">Obs vs Uncensored</th>
                <th className="py-2.5 pr-4 text-right">Baseline / ML</th>
                <th className="py-2.5 pr-4 text-right">P10–P90 (±σ)</th>
                <th className="py-2.5 pr-4 text-right">NFR-01 Cap</th>
                <th className="py-2.5 pr-4 text-right">Effective Prep</th>
                <th className="py-2.5 text-right">Manager Override</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {forecasts.map((f) => {
                const isEditing = editingItemId === f.item.item_id;
                return (
                  <React.Fragment key={f.item.item_id}>
                    <tr className="hover:bg-slate-50/70">
                      <td className="py-3.5 pr-4">
                        <div className="font-semibold text-[#0B1F2A]">{f.item.name}</div>
                        <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500">
                          <span>{f.item.meal_slot}</span>
                          <span>·</span>
                          <span>Shelf-life {f.item.shelf_life_hours}h</span>
                          {f.censoring_rate > 0 && (
                            <span className="inline-flex items-center gap-0.5 rounded-full bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800">
                              <AlertTriangle className="h-2.5 w-2.5" />
                              {f.censored_days_count}d stock-out
                            </span>
                          )}
                        </div>
                      </td>

                      <td className="py-3.5 pr-4 text-right font-mono tabular-nums">
                        <div className="text-slate-600">{f.observed_avg} obs</div>
                        <div
                          className={`text-[11px] font-semibold ${
                            f.uncensored_avg > f.observed_avg
                              ? 'text-[#10B981]'
                              : 'text-slate-400'
                          }`}
                        >
                          {f.uncensored_avg} true est.
                        </div>
                      </td>

                      <td className="py-3.5 pr-4 text-right font-mono tabular-nums">
                        <div className="text-slate-400">{f.baseline_forecast} base</div>
                        <div className="font-bold text-[#0B1F2A]">{f.candidate_forecast} ML</div>
                      </td>

                      <td className="py-3.5 pr-4 text-right font-mono tabular-nums">
                        <div className="text-slate-700">
                          {f.p10} – {f.p90}
                        </div>
                        <div className="text-[11px] text-slate-400">±{f.std_dev} u</div>
                      </td>

                      <td className="py-3.5 pr-4 text-right font-mono tabular-nums">
                        <span
                          className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-semibold ${
                            f.safety_capped
                              ? 'bg-amber-100 text-amber-800'
                              : 'bg-slate-100 text-slate-600'
                          }`}
                        >
                          {f.safety_capped && <ShieldAlert className="h-3 w-3" />}
                          Max {f.item.max_safe_batch}
                        </span>
                      </td>

                      <td className="py-3.5 pr-4 text-right">
                        <div className="inline-flex flex-col items-end">
                          <span
                            className={`rounded-lg px-2.5 py-1 font-mono font-bold tabular-nums ${
                              f.has_override
                                ? 'bg-amber-100 text-amber-900'
                                : 'bg-emerald-50 text-emerald-700'
                            }`}
                          >
                            {f.effective_qty} u
                          </span>
                          {f.has_override && (
                            <span className="mt-0.5 text-[10px] text-slate-500">
                              Model: {f.recommended_qty} u
                            </span>
                          )}
                        </div>
                      </td>

                      <td className="py-3.5 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() =>
                              startEditOverride(
                                f.item.item_id,
                                f.effective_qty,
                                f.override?.reason
                              )
                            }
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-[#0B1F2A] hover:bg-slate-100"
                          >
                            <Edit3 className="h-3.5 w-3.5" />
                            Override
                          </button>
                          {f.has_override && (
                            <button
                              type="button"
                              onClick={() => clearManagerOverride(f.item.item_id)}
                              title="Revert to model recommendation"
                              className="rounded-lg border border-slate-200 p-1.5 text-slate-500 hover:bg-slate-100 hover:text-[#0B1F2A]"
                            >
                              <RotateCcw className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>

                    {isEditing && (
                      <tr className="bg-emerald-50/40">
                        <td colSpan={7} className="p-3">
                          <div className="flex flex-wrap items-center justify-between gap-3">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-xs font-semibold text-[#0B1F2A]">
                                Override {f.item.name} (Max safe: {f.item.max_safe_batch}):
                              </span>
                              <input
                                type="number"
                                min={0}
                                max={f.item.max_safe_batch}
                                value={overrideInput}
                                onChange={(e) => setOverrideInput(e.target.value)}
                                className="w-24 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs outline-none focus:border-[#10B981]"
                                aria-label="Override prep quantity"
                              />
                              <input
                                type="text"
                                placeholder="Reason (e.g. Hostel wing excursion)"
                                value={overrideReason}
                                onChange={(e) => setOverrideReason(e.target.value)}
                                className="w-64 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs outline-none focus:border-[#10B981]"
                                aria-label="Override reason"
                              />
                            </div>
                            <div className="flex items-center gap-2">
                              {overrideError && (
                                <span className="text-xs font-medium text-amber-800">
                                  {overrideError}
                                </span>
                              )}
                              <button
                                type="button"
                                onClick={() => setEditingItemId(null)}
                                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-600 hover:bg-slate-100"
                              >
                                <X className="h-3.5 w-3.5" /> Cancel
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  handleSaveOverride(f.item.item_id, f.item.max_safe_batch)
                                }
                                className="inline-flex items-center gap-1 rounded-lg bg-[#10B981] px-3 py-1.5 text-xs font-semibold text-[#0B1F2A] hover:bg-emerald-400"
                              >
                                <Check className="h-3.5 w-3.5" /> Apply Override
                              </button>
                            </div>
                          </div>
                        </td>
                      </tr>
                    )}
                  </React.Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
